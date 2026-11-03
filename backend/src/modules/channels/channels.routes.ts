import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';
import { broadcastToTenant, getHuddleParticipants } from '../../websocket/ws-server';
import { logAuditEvent } from '../audit/workspace-audit.routes';

const router = Router();
router.use(requireAuth);

// GET /channels — list channels user is member of + all public ones
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { workspace_id } = req.query as { workspace_id?: string };

    const { rows } = await query(`
      SELECT c.*,
        cm.notification_pref,
        cm.last_read_at,
        cm.is_muted,
        cm.role AS member_role,
        (SELECT COUNT(*) FROM channel_members WHERE channel_id = c.id) AS member_count,
        (SELECT COUNT(*) FROM messages m
          WHERE m.channel_id = c.id AND m.is_deleted = false
          AND m.created_at > COALESCE(cm.last_read_at, '1970-01-01')
        ) AS unread_count,
        (SELECT m.content FROM messages m
          WHERE m.channel_id = c.id AND m.is_deleted = false
          ORDER BY m.created_at DESC LIMIT 1
        ) AS last_message_preview,
        (SELECT m.created_at FROM messages m
          WHERE m.channel_id = c.id AND m.is_deleted = false
          ORDER BY m.created_at DESC LIMIT 1
        ) AS last_message_at,
        CASE WHEN c.type = 'dm' THEN (
          SELECT u.display_name FROM channel_members cm2
          JOIN users u ON u.id = cm2.user_id
          WHERE cm2.channel_id = c.id AND cm2.user_id != $1 LIMIT 1
        ) END AS display_name,
        CASE WHEN c.type = 'dm' THEN (
          SELECT cm2.user_id FROM channel_members cm2
          WHERE cm2.channel_id = c.id AND cm2.user_id != $1 LIMIT 1
        ) END AS dm_user_id
      FROM channels c
      LEFT JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = $1
      WHERE c.tenant_id = $2
        AND c.is_archived = false
        AND (c.type IN ('public') OR cm.user_id IS NOT NULL)
        ${workspace_id ? 'AND c.workspace_id = $3' : ''}
      ORDER BY
        CASE WHEN cm.user_id IS NOT NULL THEN 0 ELSE 1 END,
        COALESCE(
          (SELECT m.created_at FROM messages m WHERE m.channel_id = c.id AND m.is_deleted = false ORDER BY m.created_at DESC LIMIT 1),
          c.created_at
        ) DESC
    `, workspace_id ? [req.user!.id, req.user!.tenantId, workspace_id]
                    : [req.user!.id, req.user!.tenantId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /channels
router.post('/', async (req: AuthRequest, res: Response) => {
  const { name, description, type, workspace_id } = req.body as {
    name: string; description?: string; type: string; workspace_id: string;
  };

  if (!name || !type || !workspace_id) return badRequest(res, 'name, type, workspace_id required');
  if (!['public', 'private'].includes(type)) return badRequest(res, 'Invalid channel type');

  const cleanName = name.toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/--+/g, '-').substring(0, 80);

  try {
    const existing = await query(
      'SELECT id FROM channels WHERE workspace_id = $1 AND name = $2',
      [workspace_id, cleanName]
    );
    if (existing.rows.length) return badRequest(res, 'Channel name already in use');

    const channelId = uuidv4();
    const { rows } = await query(`
      INSERT INTO channels (id, workspace_id, tenant_id, name, description, type, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [channelId, workspace_id, req.user!.tenantId, cleanName, description || null, type, req.user!.id]);

    await query(
      `INSERT INTO channel_members (channel_id, user_id, role) VALUES ($1, $2, 'admin')`,
      [channelId, req.user!.id]
    );

    broadcastToTenant(req.user!.tenantId, {
      type: 'channel.created',
      payload: { channel: rows[0] },
    });

    // Audit log
    logAuditEvent(req.user!.tenantId, req.user!.id, 'channel.created', 'channel', channelId,
      { name: cleanName, type }, req.ip || undefined);

    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /channels/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT c.*,
        cm.notification_pref, cm.last_read_at, cm.is_muted, cm.role AS member_role,
        (SELECT COUNT(*) FROM channel_members WHERE channel_id = c.id) AS member_count
      FROM channels c
      LEFT JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = $1
      WHERE c.id = $2 AND c.tenant_id = $3
    `, [req.user!.id, req.params.id, req.user!.tenantId]);
    if (!rows.length) return notFound(res, 'Channel not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /channels/:id
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  const { name, description, topic } = req.body as Record<string, string>;
  try {
    const { rows } = await query(`
      UPDATE channels SET
        name = COALESCE($1, name),
        description = COALESCE($2, description),
        topic = COALESCE($3, topic),
        updated_at = NOW()
      WHERE id = $4 AND tenant_id = $5
      RETURNING *
    `, [name, description, topic, req.params.id, req.user!.tenantId]);
    if (!rows.length) return notFound(res, 'Channel not found');

    broadcastToTenant(req.user!.tenantId, {
      type: 'channel.updated',
      payload: { channel_id: req.params.id, changes: { name, description, topic } },
    });

    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /channels/:id/join
router.post('/:id/join', async (req: AuthRequest, res: Response) => {
  try {
    const { rows: chan } = await query(
      'SELECT * FROM channels WHERE id = $1 AND tenant_id = $2',
      [req.params.id, req.user!.tenantId]
    );
    if (!chan.length) return notFound(res, 'Channel not found');
    if (chan[0].type !== 'public') return forbidden(res, 'Cannot join private channel');

    await query(`
      INSERT INTO channel_members (channel_id, user_id)
      VALUES ($1, $2)
      ON CONFLICT DO NOTHING
    `, [req.params.id, req.user!.id]);

    return ok(res, null, 'Joined channel');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /channels/:id/leave
router.post('/:id/leave', async (req: AuthRequest, res: Response) => {
  try {
    await query(
      'DELETE FROM channel_members WHERE channel_id = $1 AND user_id = $2',
      [req.params.id, req.user!.id]
    );
    return ok(res, null, 'Left channel');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /channels/:id/members
router.get('/:id/members', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT u.id, u.display_name, u.first_name, u.last_name, u.avatar_url,
             u.status_text, u.status_emoji, u.presence, u.role,
             cm.role AS channel_role, cm.joined_at
      FROM channel_members cm
      JOIN users u ON u.id = cm.user_id
      WHERE cm.channel_id = $1 AND u.tenant_id = $2 AND u.is_active = true
      ORDER BY u.display_name ASC
    `, [req.params.id, req.user!.tenantId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /channels/:id/export — export all messages in a channel
router.get('/:id/export', async (req: AuthRequest, res: Response) => {
  const format = (req.query.format as string) || 'json';
  if (!['json', 'csv'].includes(format)) return badRequest(res, 'format must be json or csv');

  try {
    // Verify membership
    const { rows: membership } = await query(
      `SELECT 1 FROM channel_members WHERE channel_id = $1 AND user_id = $2
       UNION SELECT 1 FROM channels WHERE id = $1 AND type = 'public' AND tenant_id = $3`,
      [req.params.id, req.user!.id, req.user!.tenantId]
    );
    if (!membership.length) return forbidden(res, 'Not a channel member');

    const { rows } = await query(`
      SELECT m.id, m.content, m.created_at, m.thread_id, m.is_edited,
             u.display_name, u.email
      FROM messages m
      JOIN users u ON u.id = m.user_id
      WHERE m.channel_id = $1 AND m.is_deleted = false AND m.tenant_id = $2
      ORDER BY m.created_at ASC
    `, [req.params.id, req.user!.tenantId]);

    if (format === 'csv') {
      const escapeCsv = (val: string) => {
        if (val.includes(',') || val.includes('"') || val.includes('\n')) {
          return '"' + val.replace(/"/g, '""') + '"';
        }
        return val;
      };
      const header = 'timestamp,user,message';
      const lines = rows.map(r =>
        `${r.created_at},${escapeCsv(r.display_name)},${escapeCsv(r.content || '')}`
      );
      const csv = [header, ...lines].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="channel-export.csv"`);
      return res.send(csv);
    }

    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /channels/:id/notifications
router.patch('/:id/notifications', async (req: AuthRequest, res: Response) => {
  const { notification_pref, is_muted, muted_until } = req.body as {
    notification_pref?: string; is_muted?: boolean; muted_until?: string;
  };
  try {
    await query(`
      UPDATE channel_members SET
        notification_pref = COALESCE($1, notification_pref),
        is_muted = COALESCE($2, is_muted),
        muted_until = $3
      WHERE channel_id = $4 AND user_id = $5
    `, [notification_pref, is_muted, muted_until || null, req.params.id, req.user!.id]);
    return ok(res, null, 'Updated');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /channels/:id/archive
router.post('/:id/archive', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) return forbidden(res);
  try {
    const { rows } = await query(
      `UPDATE channels SET is_archived = true, updated_at = NOW() WHERE id = $1 AND tenant_id = $2 RETURNING *`,
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Channel not found');
    return ok(res, rows[0], 'Channel archived');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /channels/:id/pins
router.get('/:id/pins', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT m.*, u.display_name, u.avatar_url
      FROM messages m
      JOIN users u ON u.id = m.user_id
      WHERE m.channel_id = $1 AND m.is_pinned = true AND m.is_deleted = false
      ORDER BY m.pinned_at DESC
    `, [req.params.id]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /channels/dm — create or get DM channel
router.post('/dm', async (req: AuthRequest, res: Response) => {
  const { user_id, workspace_id } = req.body as { user_id: string; workspace_id: string };
  if (!user_id || !workspace_id) return badRequest(res, 'user_id and workspace_id required');

  try {
    // Check if DM already exists between these two users
    const { rows: existing } = await query(`
      SELECT c.* FROM channels c
      JOIN channel_members cm1 ON cm1.channel_id = c.id AND cm1.user_id = $1
      JOIN channel_members cm2 ON cm2.channel_id = c.id AND cm2.user_id = $2
      WHERE c.type = 'dm' AND c.workspace_id = $3
        AND (SELECT COUNT(*) FROM channel_members WHERE channel_id = c.id) = 2
      LIMIT 1
    `, [req.user!.id, user_id, workspace_id]);

    if (existing.length) return ok(res, existing[0]);

    const channelId = uuidv4();
    const { rows } = await query(`
      INSERT INTO channels (id, workspace_id, tenant_id, name, type, created_by)
      VALUES ($1, $2, $3, $4, 'dm', $5)
      RETURNING *
    `, [channelId, workspace_id, req.user!.tenantId, `dm-${uuidv4().slice(0, 8)}`, req.user!.id]);

    await query(`
      INSERT INTO channel_members (channel_id, user_id)
      VALUES ($1, $2), ($1, $3)
    `, [channelId, req.user!.id, user_id]);

    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /channels/browse — all public channels the user can join
router.get('/browse', async (req: AuthRequest, res: Response) => {
  const { workspace_id, q } = req.query as { workspace_id?: string; q?: string };
  if (!workspace_id) return badRequest(res, 'workspace_id required');

  try {
    const { rows } = await query(`
      SELECT c.id, c.name, c.description, c.type, c.created_at,
        (SELECT COUNT(*) FROM channel_members cm WHERE cm.channel_id = c.id) AS member_count,
        EXISTS(SELECT 1 FROM channel_members cm WHERE cm.channel_id = c.id AND cm.user_id = $3) AS is_member
      FROM channels c
      WHERE c.workspace_id = $1 AND c.tenant_id = $2 AND c.type = 'public' AND c.is_archived = false
        ${q ? `AND (c.name ILIKE $4 OR c.description ILIKE $4)` : ''}
      ORDER BY member_count DESC, c.name ASC
      LIMIT 100
    `, q ? [workspace_id, req.user!.tenantId, req.user!.id, `%${q}%`] : [workspace_id, req.user!.tenantId, req.user!.id]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /channels/:id/join — join a public channel
router.post('/:id/join', async (req: AuthRequest, res: Response) => {
  try {
    const { rows: ch } = await query(
      `SELECT * FROM channels WHERE id = $1 AND tenant_id = $2 AND type = 'public' AND is_archived = false`,
      [req.params.id, req.user!.tenantId]
    );
    if (!ch.length) return notFound(res, 'Channel not found');

    await query(
      `INSERT INTO channel_members (channel_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [req.params.id, req.user!.id]
    );

    broadcastToTenant(req.user!.tenantId, {
      type: 'channel.member_joined',
      payload: { channel_id: req.params.id, user_id: req.user!.id },
    });

    return ok(res, ch[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /channels/:id/leave — leave a channel
router.post('/:id/leave', async (req: AuthRequest, res: Response) => {
  try {
    await query(
      `DELETE FROM channel_members WHERE channel_id = $1 AND user_id = $2`,
      [req.params.id, req.user!.id]
    );
    return ok(res, { left: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /channels/:id/topic — set channel topic
router.patch('/:id/topic', async (req: AuthRequest, res: Response) => {
  const { topic } = req.body;
  try {
    const { rows } = await query(
      `UPDATE channels SET topic = $1, updated_at = NOW() WHERE id = $2 AND tenant_id = $3 RETURNING *`,
      [topic || null, req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Channel not found');

    broadcastToTenant(req.user!.tenantId, {
      type: 'channel.updated',
      payload: { channel_id: req.params.id, topic: topic || null },
    });

    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /channels/threads — all threads the user participates in (unread-first)
router.get('/threads', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as { workspace_id?: string };
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS thread_reads (
        user_id UUID NOT NULL, thread_id UUID NOT NULL,
        last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, thread_id)
      )
    `);

    const { rows } = await query(`
      SELECT m.id, m.content, m.thread_count, m.last_reply_at, m.created_at,
        m.channel_id, c.name AS channel_name, c.workspace_id,
        u.display_name AS author,
        tr.last_read_at AS thread_last_read,
        CASE WHEN tr.last_read_at IS NULL OR m.last_reply_at > tr.last_read_at
          THEN true ELSE false END AS has_unread
      FROM messages m
      JOIN channels c ON c.id = m.channel_id
      JOIN users u ON u.id = m.user_id
      JOIN channel_members cm ON cm.channel_id = m.channel_id AND cm.user_id = $1
      LEFT JOIN thread_reads tr ON tr.thread_id = m.id AND tr.user_id = $1
      WHERE m.tenant_id = $2 AND m.thread_count > 0 AND m.is_deleted = false
        ${workspace_id ? 'AND c.workspace_id = $3' : ''}
      ORDER BY COALESCE(m.last_reply_at, m.created_at) DESC
      LIMIT 50
    `, workspace_id
        ? [req.user!.id, req.user!.tenantId, workspace_id]
        : [req.user!.id, req.user!.tenantId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /channels/:id/huddle — current huddle participants
router.get('/:id/huddle', async (req: AuthRequest, res: Response) => {
  const participants = getHuddleParticipants(req.user!.tenantId, req.params.id);
  return ok(res, participants);
});

// GET /channels/:id/pins — pinned messages in channel
router.get('/:id/pins', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT m.*, u.display_name, u.avatar_url, u.status_emoji,
              pu.display_name AS pinned_by_name
       FROM messages m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN users pu ON pu.id = m.pinned_by
       WHERE m.channel_id = $1 AND m.is_pinned = true AND m.is_deleted = false
       ORDER BY m.pinned_at DESC`,
      [req.params.id]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
