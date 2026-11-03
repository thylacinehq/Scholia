import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';
import { broadcastToChannel, broadcastToUser } from '../../websocket/ws-server';
import { unfurlMessage } from './link-unfurl';
import { generateEmbedding, storeEmbedding } from '../../utils/embeddings';

const router = Router();
router.use(requireAuth);

// Ensure message_edits table exists
(async () => {
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS message_edits (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        edited_by UUID NOT NULL REFERENCES users(id),
        edited_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await query(`
      CREATE TABLE IF NOT EXISTS dm_read_receipts (
        channel_id UUID NOT NULL,
        user_id UUID NOT NULL,
        last_read_message_id UUID,
        read_at TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (channel_id, user_id)
      )
    `);
  } catch (err) {
    console.error('Failed to ensure message tables:', err);
  }
})();

// GET /channels/:channelId/messages — paginated, cursor-based
router.get('/channels/:channelId/messages', async (req: AuthRequest, res: Response) => {
  const { before, after, limit = '50' } = req.query as Record<string, string>;
  const pageLimit = Math.min(parseInt(limit), 100);

  try {
    // Verify user has access
    const { rows: membership } = await query(
      `SELECT 1 FROM channel_members WHERE channel_id = $1 AND user_id = $2
       UNION SELECT 1 FROM channels WHERE id = $1 AND type = 'public' AND tenant_id = $3`,
      [req.params.channelId, req.user!.id, req.user!.tenantId]
    );
    if (!membership.length) return forbidden(res, 'Not a channel member');

    let whereClause = 'WHERE m.channel_id = $1 AND m.is_deleted = false';
    const params: unknown[] = [req.params.channelId];

    if (before) {
      whereClause += ` AND m.created_at < (SELECT created_at FROM messages WHERE id = $${params.length + 1})`;
      params.push(before);
    } else if (after) {
      whereClause += ` AND m.created_at > (SELECT created_at FROM messages WHERE id = $${params.length + 1})`;
      params.push(after);
    }

    const { rows } = await query(`
      SELECT
        m.*,
        u.display_name, u.avatar_url, u.status_emoji, u.presence,
        (
          SELECT json_agg(json_build_object(
            'emoji', r.emoji,
            'count', r.cnt,
            'users', r.users
          ))
          FROM (
            SELECT rx.emoji, COUNT(*) as cnt,
              json_agg(json_build_object('user_id', rx.user_id, 'display_name', ru.display_name)) as users
            FROM reactions rx
            JOIN users ru ON ru.id = rx.user_id
            WHERE rx.message_id = m.id
            GROUP BY rx.emoji
          ) r
        ) AS reactions,
        (
          SELECT json_agg(json_build_object(
            'id', f.id, 'filename', f.filename, 'mime_type', f.mime_type,
            'size_bytes', f.size_bytes, 'storage_url', f.storage_url, 'thumbnail_url', f.thumbnail_url
          ))
          FROM files f WHERE f.message_id = m.id
        ) AS files
      FROM messages m
      JOIN users u ON u.id = m.user_id
      ${whereClause}
      ORDER BY m.created_at ${after ? 'ASC' : 'DESC'}
      LIMIT $${params.length + 1}
    `, [...params, pageLimit]);

    // Mark as read
    await query(`
      UPDATE channel_members SET last_read_at = NOW()
      WHERE channel_id = $1 AND user_id = $2
    `, [req.params.channelId, req.user!.id]);

    const ordered = after ? rows : rows.reverse();

    // Inline thread preview data: for messages with replies, include preview info
    const parentIds = ordered.filter((m: { thread_count?: number }) => m.thread_count && m.thread_count > 0).map((m: { id: string }) => m.id);
    if (parentIds.length) {
      const { rows: threadPreviews } = await query(`
        SELECT DISTINCT ON (sub.parent_id, sub.user_id)
          sub.parent_id, sub.user_id, sub.display_name, sub.last_reply_at
        FROM (
          SELECT m.thread_id AS parent_id, m.user_id, u.display_name,
            MAX(m.created_at) OVER (PARTITION BY m.thread_id) AS last_reply_at,
            ROW_NUMBER() OVER (PARTITION BY m.thread_id ORDER BY MAX(m.created_at) OVER (PARTITION BY m.thread_id, m.user_id) DESC) AS rn
          FROM messages m
          JOIN users u ON u.id = m.user_id
          WHERE m.thread_id = ANY($1::uuid[]) AND m.is_deleted = false
        ) sub
        WHERE sub.rn <= 3
      `, [parentIds]);

      const previewMap: Record<string, { reply_count: number; last_reply_at: string; participants: { user_id: string; display_name: string }[] }> = {};
      for (const tp of threadPreviews) {
        if (!previewMap[tp.parent_id]) {
          previewMap[tp.parent_id] = { reply_count: 0, last_reply_at: tp.last_reply_at, participants: [] };
        }
        previewMap[tp.parent_id].participants.push({ user_id: tp.user_id, display_name: tp.display_name });
        if (tp.last_reply_at > previewMap[tp.parent_id].last_reply_at) {
          previewMap[tp.parent_id].last_reply_at = tp.last_reply_at;
        }
      }

      for (const msg of ordered) {
        if (msg.thread_count && msg.thread_count > 0 && previewMap[msg.id]) {
          previewMap[msg.id].reply_count = msg.thread_count;
          (msg as Record<string, unknown>).thread_preview = previewMap[msg.id];
        }
      }
    }

    return ok(res, ordered, undefined);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /channels/:channelId/messages
router.post('/channels/:channelId/messages', async (req: AuthRequest, res: Response) => {
  const { content, thread_id, priority, file_ids } = req.body as {
    content: string; thread_id?: string; priority?: string; file_ids?: string[];
  };

  if (!content?.trim() && (!file_ids || !file_ids.length)) return badRequest(res, 'Message content required');

  try {
    const { rows: membership } = await query(
      'SELECT 1 FROM channel_members WHERE channel_id = $1 AND user_id = $2',
      [req.params.channelId, req.user!.id]
    );
    if (!membership.length) return forbidden(res, 'Not a channel member');

    const { rows } = await query(`
      INSERT INTO messages (channel_id, tenant_id, user_id, content, thread_id, priority)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [req.params.channelId, req.user!.tenantId, req.user!.id, (content || '').trim(),
        thread_id || null, priority || 'normal']);

    const message = rows[0];

    // Link any uploaded files to this message
    if (file_ids?.length) {
      await query(
        `UPDATE files SET message_id = $1, channel_id = $2
         WHERE id = ANY($3::uuid[]) AND tenant_id = $4 AND user_id = $5`,
        [message.id, req.params.channelId, file_ids, req.user!.tenantId, req.user!.id]
      );
    }

    // If this is a thread reply, update parent
    if (thread_id) {
      await query(`
        UPDATE messages
        SET thread_count = thread_count + 1, last_reply_at = NOW(), updated_at = NOW()
        WHERE id = $1
      `, [thread_id]);
    }

    // Get full message with user info and files
    const { rows: full } = await query(`
      SELECT m.*, u.display_name, u.avatar_url, u.status_emoji, u.presence,
        (SELECT json_agg(json_build_object('id', f.id, 'filename', f.filename, 'original_filename', f.original_filename,
          'mime_type', f.mime_type, 'size_bytes', f.size_bytes, 'storage_url', f.storage_url))
         FROM files f WHERE f.message_id = m.id) AS files
      FROM messages m JOIN users u ON u.id = m.user_id
      WHERE m.id = $1
    `, [message.id]);

    const fullMsg = { ...full[0], reactions: null };

    // Broadcast to channel
    await broadcastToChannel(req.user!.tenantId, req.params.channelId, {
      type: thread_id ? 'thread.new_reply' : 'message.new',
      payload: {
        message: fullMsg,
        channel_id: req.params.channelId,
        thread_id: thread_id || null,
      },
    });

    // Create notifications for mentions — supports @[Name](userId) and @username formats
    const mentionUserIds = [...content.matchAll(/@\[([^\]]+)\]\(([^)]+)\)/g)].map(m => m[2]);
    const mentionUsernames = (content.match(/@([a-zA-Z0-9_]+)/g) || []).map(m => m.slice(1));

    if (mentionUserIds.length || mentionUsernames.length) {
      const { rows: mentionedUsers } = await query(`
        SELECT id FROM users
        WHERE tenant_id = $1 AND id != $2
          AND (id = ANY($3::uuid[]) OR username = ANY($4::text[]))
      `, [req.user!.tenantId, req.user!.id, mentionUserIds.length ? mentionUserIds : ['00000000-0000-0000-0000-000000000000'], mentionUsernames]);

      for (const mu of mentionedUsers) {
        await query(`
          INSERT INTO notifications (user_id, tenant_id, type, priority, source_message_id, source_channel_id, source_user_id, preview)
          VALUES ($1, $2, 'mention', 'direct', $3, $4, $5, $6)
          ON CONFLICT DO NOTHING
        `, [mu.id, req.user!.tenantId, message.id, req.params.channelId, req.user!.id, content.substring(0, 100)]);

        broadcastToUser(req.user!.tenantId, mu.id, {
          type: 'notification.new',
          payload: {
            type: 'mention', priority: 'direct',
            source_message_id: message.id, source_channel_id: req.params.channelId,
            preview: content.substring(0, 100),
          },
        });
      }
    }

    // Async embedding generation for semantic search
    generateEmbedding((content || '').trim()).then(async emb => {
      if (emb) await storeEmbedding(message.id, emb);
    }).catch(() => {});

    // Async link unfurl — update message and broadcast when ready
    unfurlMessage(content).then(async previews => {
      if (!previews.length) return;
      await query('UPDATE messages SET link_previews = $1 WHERE id = $2', [JSON.stringify(previews), message.id]);
      broadcastToChannel(req.user!.tenantId, req.params.channelId, {
        type: 'message.link_previews',
        payload: { message_id: message.id, link_previews: previews },
      });
    }).catch(() => {});

    return created(res, fullMsg);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /messages/:id/thread
router.get('/messages/:id/thread', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT m.*, u.display_name, u.avatar_url, u.status_emoji, u.presence,
        (
          SELECT json_agg(json_build_object('emoji', r.emoji, 'count', r.cnt, 'users', r.users))
          FROM (SELECT rx.emoji, COUNT(*) as cnt,
                  json_agg(json_build_object('user_id', rx.user_id, 'display_name', ru.display_name)) as users
                FROM reactions rx
                JOIN users ru ON ru.id = rx.user_id
                WHERE rx.message_id = m.id GROUP BY rx.emoji) r
        ) AS reactions
      FROM messages m
      JOIN users u ON u.id = m.user_id
      WHERE m.thread_id = $1 AND m.is_deleted = false
      ORDER BY m.created_at ASC
    `, [req.params.id]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /messages/:id
router.patch('/messages/:id', async (req: AuthRequest, res: Response) => {
  const { content } = req.body as { content: string };
  if (!content?.trim()) return badRequest(res, 'Content required');

  try {
    const { rows } = await query(
      'SELECT * FROM messages WHERE id = $1 AND tenant_id = $2',
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Message not found');
    if (rows[0].user_id !== req.user!.id) return forbidden(res, 'Cannot edit others messages');

    // Save old content to edit history
    await query(`
      INSERT INTO message_edits (message_id, content, edited_by)
      VALUES ($1, $2, $3)
    `, [req.params.id, rows[0].content, req.user!.id]);

    const { rows: updated } = await query(`
      UPDATE messages SET content = $1, is_edited = true, edited_at = NOW(), updated_at = NOW()
      WHERE id = $2 RETURNING *
    `, [content.trim(), req.params.id]);

    await broadcastToChannel(req.user!.tenantId, rows[0].channel_id, {
      type: 'message.updated',
      payload: { message_id: req.params.id, content: content.trim(), edited_at: updated[0].edited_at },
    });

    // Update embedding for edited content
    generateEmbedding(content.trim()).then(async emb => {
      if (emb) await storeEmbedding(req.params.id, emb);
    }).catch(() => {});

    return ok(res, updated[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /messages/:id/edits — edit history for a message
router.get('/messages/:id/edits', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT me.id, me.message_id, me.content, me.edited_by, me.edited_at,
             u.display_name
      FROM message_edits me
      JOIN users u ON u.id = me.edited_by
      WHERE me.message_id = $1
      ORDER BY me.edited_at DESC
    `, [req.params.id]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /messages/:id
router.delete('/messages/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      'SELECT * FROM messages WHERE id = $1 AND tenant_id = $2',
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Message not found');
    const isOwner = rows[0].user_id === req.user!.id;
    const isAdmin = ['admin', 'owner'].includes(req.user!.role);
    if (!isOwner && !isAdmin) return forbidden(res);

    await query(
      'UPDATE messages SET is_deleted = true, deleted_at = NOW() WHERE id = $1',
      [req.params.id]
    );

    await broadcastToChannel(req.user!.tenantId, rows[0].channel_id, {
      type: 'message.deleted',
      payload: { message_id: req.params.id, channel_id: rows[0].channel_id },
    });

    return ok(res, null, 'Message deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /messages/:id/reactions — grouped reactions with user lists
router.get('/messages/:id/reactions', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT r.emoji, COUNT(*) AS count,
        json_agg(json_build_object('user_id', r.user_id, 'display_name', u.display_name)) AS users
      FROM reactions r
      JOIN users u ON u.id = r.user_id
      WHERE r.message_id = $1
      GROUP BY r.emoji
      ORDER BY count DESC
    `, [req.params.id]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /messages/:id/reactions
router.post('/messages/:id/reactions', async (req: AuthRequest, res: Response) => {
  const { emoji } = req.body as { emoji: string };
  if (!emoji) return badRequest(res, 'Emoji required');

  try {
    await query(`
      INSERT INTO reactions (message_id, user_id, emoji) VALUES ($1, $2, $3)
      ON CONFLICT (message_id, user_id, emoji) DO NOTHING
    `, [req.params.id, req.user!.id, emoji]);

    const { rows: msg } = await query(
      'SELECT channel_id FROM messages WHERE id = $1', [req.params.id]
    );
    if (msg.length) {
      await broadcastToChannel(req.user!.tenantId, msg[0].channel_id, {
        type: 'reaction.added',
        payload: { message_id: req.params.id, emoji, user_id: req.user!.id },
      });
    }
    return ok(res, null, 'Reaction added');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /messages/:id/reactions/:emoji
router.delete('/messages/:id/reactions/:emoji', async (req: AuthRequest, res: Response) => {
  try {
    await query(
      'DELETE FROM reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3',
      [req.params.id, req.user!.id, req.params.emoji]
    );

    const { rows: msg } = await query(
      'SELECT channel_id FROM messages WHERE id = $1', [req.params.id]
    );
    if (msg.length) {
      await broadcastToChannel(req.user!.tenantId, msg[0].channel_id, {
        type: 'reaction.removed',
        payload: { message_id: req.params.id, emoji: req.params.emoji, user_id: req.user!.id },
      });
    }
    return ok(res, null);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /messages/:id/forward
router.post('/messages/:id/forward', async (req: AuthRequest, res: Response) => {
  const { channel_id, note } = req.body as { channel_id: string; note?: string };
  if (!channel_id) return badRequest(res, 'channel_id required');

  try {
    const { rows: original } = await query(`
      SELECT m.*, u.display_name FROM messages m JOIN users u ON u.id = m.user_id
      WHERE m.id = $1 AND m.tenant_id = $2 AND m.is_deleted = false
    `, [req.params.id, req.user!.tenantId]);
    if (!original.length) return notFound(res, 'Message not found');

    const { rows: membership } = await query(
      'SELECT 1 FROM channel_members WHERE channel_id = $1 AND user_id = $2',
      [channel_id, req.user!.id]
    );
    if (!membership.length) return forbidden(res, 'Not a member of target channel');

    const orig = original[0];
    const forwardContent = note
      ? `${note}\n\n> **Forwarded from ${orig.display_name}:** ${orig.content}`
      : `> **Forwarded from ${orig.display_name}:** ${orig.content}`;

    const { rows } = await query(`
      INSERT INTO messages (channel_id, tenant_id, user_id, content, metadata)
      VALUES ($1, $2, $3, $4, $5) RETURNING *
    `, [channel_id, req.user!.tenantId, req.user!.id, forwardContent,
        JSON.stringify({ type: 'forward', original_id: orig.id, original_author: orig.display_name })]);

    const { rows: full } = await query(`
      SELECT m.*, u.display_name, u.avatar_url, u.status_emoji, u.presence
      FROM messages m JOIN users u ON u.id = m.user_id WHERE m.id = $1
    `, [rows[0].id]);

    const fullMsg = { ...full[0], reactions: null };
    broadcastToChannel(req.user!.tenantId, channel_id, {
      type: 'message.new',
      payload: { message: fullMsg, channel_id },
    });

    return created(res, fullMsg);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /messages/:id/thread-read — mark a thread as read
router.post('/messages/:id/thread-read', async (req: AuthRequest, res: Response) => {
  try {
    await query(`
      INSERT INTO thread_reads (user_id, thread_id, last_read_at)
      VALUES ($1, $2, NOW())
      ON CONFLICT (user_id, thread_id) DO UPDATE SET last_read_at = NOW()
    `, [req.user!.id, req.params.id]);
    return ok(res, null);
  } catch (err) {
    // Table might not exist yet — create it inline
    if ((err as { code?: string }).code === '42P01') {
      await query(`
        CREATE TABLE IF NOT EXISTS thread_reads (
          user_id UUID NOT NULL,
          thread_id UUID NOT NULL,
          last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (user_id, thread_id)
        )
      `);
      await query(`
        INSERT INTO thread_reads (user_id, thread_id, last_read_at) VALUES ($1, $2, NOW())
        ON CONFLICT (user_id, thread_id) DO UPDATE SET last_read_at = NOW()
      `, [req.user!.id, req.params.id]);
      return ok(res, null);
    }
    console.error(err);
    return serverError(res);
  }
});

// POST /messages/:id/pin
router.post('/messages/:id/pin', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      UPDATE messages SET is_pinned = NOT is_pinned,
        pinned_by = CASE WHEN NOT is_pinned THEN $1 ELSE NULL END,
        pinned_at = CASE WHEN NOT is_pinned THEN NOW() ELSE NULL END
      WHERE id = $2 AND tenant_id = $3
      RETURNING *
    `, [req.user!.id, req.params.id, req.user!.tenantId]);
    if (!rows.length) return notFound(res, 'Message not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /channels/:channelId/read-receipt — upsert DM read receipt
router.post('/channels/:channelId/read-receipt', async (req: AuthRequest, res: Response) => {
  const { message_id } = req.body as { message_id: string };
  if (!message_id) return badRequest(res, 'message_id required');

  try {
    // Verify channel is a DM
    const { rows: channel } = await query(
      `SELECT type FROM channels WHERE id = $1 AND tenant_id = $2`,
      [req.params.channelId, req.user!.tenantId]
    );
    if (!channel.length) return notFound(res, 'Channel not found');
    if (channel[0].type !== 'dm') return badRequest(res, 'Read receipts only available for DM channels');

    // Verify user is a member
    const { rows: membership } = await query(
      `SELECT 1 FROM channel_members WHERE channel_id = $1 AND user_id = $2`,
      [req.params.channelId, req.user!.id]
    );
    if (!membership.length) return forbidden(res, 'Not a channel member');

    await query(`
      INSERT INTO dm_read_receipts (channel_id, user_id, last_read_message_id, read_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (channel_id, user_id) DO UPDATE SET
        last_read_message_id = $3,
        read_at = NOW()
    `, [req.params.channelId, req.user!.id, message_id]);

    return ok(res, { channel_id: req.params.channelId, last_read_message_id: message_id });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /channels/:channelId/read-receipts — get DM read receipts
router.get('/channels/:channelId/read-receipts', async (req: AuthRequest, res: Response) => {
  try {
    // Verify channel is a DM
    const { rows: channel } = await query(
      `SELECT type FROM channels WHERE id = $1 AND tenant_id = $2`,
      [req.params.channelId, req.user!.tenantId]
    );
    if (!channel.length) return notFound(res, 'Channel not found');
    if (channel[0].type !== 'dm') return badRequest(res, 'Read receipts only available for DM channels');

    // Verify user is a member
    const { rows: membership } = await query(
      `SELECT 1 FROM channel_members WHERE channel_id = $1 AND user_id = $2`,
      [req.params.channelId, req.user!.id]
    );
    if (!membership.length) return forbidden(res, 'Not a channel member');

    const { rows } = await query(`
      SELECT rr.channel_id, rr.user_id, rr.last_read_message_id, rr.read_at,
             u.display_name
      FROM dm_read_receipts rr
      JOIN users u ON u.id = rr.user_id
      WHERE rr.channel_id = $1
    `, [req.params.channelId]);

    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
