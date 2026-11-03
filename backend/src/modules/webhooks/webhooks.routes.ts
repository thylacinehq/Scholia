import { Router, Response } from 'express';
import crypto from 'crypto';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { query } from '../../database/db';
import { ok, created, notFound, badRequest, serverError, forbidden } from '../../utils/response';

const router = Router();

const ALLOWED_EVENTS = [
  'message.created',
  'message.updated',
  'message.deleted',
  'channel.created',
  'channel.updated',
  'member.joined',
  'member.left',
  'reaction.added',
  'reaction.removed',
  'file.uploaded',
];

// All webhook management routes require auth + admin
router.use('/bots', requireAuth, requireRole(['owner', 'admin']));
router.use('/', requireAuth, requireRole(['owner', 'admin']));

// List webhooks
router.get('/', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as { workspace_id?: string };
  if (!workspace_id) return badRequest(res, 'workspace_id required');

  try {
    const { rows } = await query(
      `SELECT w.id, w.name, w.url, w.events, w.is_active, w.last_triggered_at,
              w.failure_count, w.created_at,
              u.display_name AS created_by_name
       FROM webhooks w
       LEFT JOIN users u ON w.created_by = u.id
       WHERE w.workspace_id = $1 AND w.tenant_id = $2
       ORDER BY w.created_at DESC`,
      [workspace_id, req.user!.tenantId]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// Create webhook
router.post('/', async (req: AuthRequest, res: Response) => {
  const { name, url, events, secret, workspace_id } = req.body;

  if (!name?.trim() || !url?.trim() || !workspace_id) {
    return badRequest(res, 'name, url, workspace_id required');
  }

  try { new URL(url); } catch {
    return badRequest(res, 'Invalid URL');
  }

  const filteredEvents = (events || []).filter((e: string) => ALLOWED_EVENTS.includes(e));

  try {
    const { rows } = await query(
      `INSERT INTO webhooks (workspace_id, tenant_id, name, url, secret, events, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, name, url, events, is_active, created_at`,
      [workspace_id, req.user!.tenantId, name.trim(), url.trim(), secret || null, filteredEvents, req.user!.id]
    );
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// Update webhook
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { name, url, events, secret, is_active, workspace_id } = req.body;

  if (!workspace_id) return badRequest(res, 'workspace_id required');

  const existing = await query(
    'SELECT id FROM webhooks WHERE id = $1 AND workspace_id = $2 AND tenant_id = $3',
    [id, workspace_id, req.user!.tenantId]
  );
  if (!existing.rows.length) return notFound(res, 'Webhook not found');

  const updates: string[] = [];
  const vals: unknown[] = [];
  let i = 1;

  if (name !== undefined) { updates.push(`name = $${i++}`); vals.push(name.trim()); }
  if (url !== undefined) { updates.push(`url = $${i++}`); vals.push(url.trim()); }
  if (secret !== undefined) { updates.push(`secret = $${i++}`); vals.push(secret || null); }
  if (events !== undefined) {
    const filtered = (events as string[]).filter(e => ALLOWED_EVENTS.includes(e));
    updates.push(`events = $${i++}`); vals.push(filtered);
  }
  if (is_active !== undefined) { updates.push(`is_active = $${i++}`); vals.push(!!is_active); }
  updates.push('updated_at = NOW()');
  vals.push(id);

  try {
    const { rows } = await query(
      `UPDATE webhooks SET ${updates.join(', ')} WHERE id = $${i} RETURNING *`,
      vals
    );
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// Delete webhook
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as { workspace_id?: string };
  const { id } = req.params;

  if (!workspace_id) return badRequest(res, 'workspace_id required');

  try {
    const result = await query(
      'DELETE FROM webhooks WHERE id = $1 AND workspace_id = $2 AND tenant_id = $3',
      [id, workspace_id, req.user!.tenantId]
    );
    if (!result.rowCount) return notFound(res, 'Webhook not found');
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// Delivery history
router.get('/:id/deliveries', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as { workspace_id?: string };
  const { id } = req.params;
  const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);

  if (!workspace_id) return badRequest(res, 'workspace_id required');

  const wh = await query(
    'SELECT id FROM webhooks WHERE id = $1 AND workspace_id = $2 AND tenant_id = $3',
    [id, workspace_id, req.user!.tenantId]
  );
  if (!wh.rows.length) return notFound(res, 'Webhook not found');

  try {
    const { rows } = await query(
      `SELECT id, event, response_status, duration_ms, success, delivered_at
       FROM webhook_deliveries WHERE webhook_id = $1 ORDER BY delivered_at DESC LIMIT $2`,
      [id, limit]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// Test webhook
router.post('/:id/test', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.body;
  const { id } = req.params;

  if (!workspace_id) return badRequest(res, 'workspace_id required');

  const wh = await query(
    'SELECT * FROM webhooks WHERE id = $1 AND workspace_id = $2 AND tenant_id = $3',
    [id, workspace_id, req.user!.tenantId]
  );
  if (!wh.rows.length) return notFound(res, 'Webhook not found');

  try {
    const payload = { timestamp: new Date().toISOString(), webhook_id: id };
    const result = await deliverWebhook(wh.rows[0], 'ping', payload);
    return ok(res, result);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ---- Bot Tokens ----

router.get('/bots', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as { workspace_id?: string };
  if (!workspace_id) return badRequest(res, 'workspace_id required');

  try {
    const { rows } = await query(
      `SELECT b.id, b.name, b.scopes, b.is_active, b.last_used_at, b.created_at,
              u.display_name AS created_by_name,
              LEFT(b.token, 8) || '...' AS token_preview
       FROM bot_tokens b
       LEFT JOIN users u ON b.created_by = u.id
       WHERE b.workspace_id = $1 AND b.tenant_id = $2
       ORDER BY b.created_at DESC`,
      [workspace_id, req.user!.tenantId]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

router.post('/bots', async (req: AuthRequest, res: Response) => {
  const { name, scopes, workspace_id } = req.body;

  if (!name?.trim() || !workspace_id) return badRequest(res, 'name and workspace_id required');

  const token = `pb_${crypto.randomBytes(32).toString('hex')}`;

  try {
    const { rows } = await query(
      `INSERT INTO bot_tokens (workspace_id, tenant_id, name, token, scopes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, name, token, scopes, is_active, created_at`,
      [workspace_id, req.user!.tenantId, name.trim(), token, scopes || [], req.user!.id]
    );
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

router.delete('/bots/:id', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as { workspace_id?: string };
  const { id } = req.params;

  if (!workspace_id) return badRequest(res, 'workspace_id required');

  try {
    const result = await query(
      'DELETE FROM bot_tokens WHERE id = $1 AND workspace_id = $2 AND tenant_id = $3',
      [id, workspace_id, req.user!.tenantId]
    );
    if (!result.rowCount) return notFound(res, 'Bot token not found');
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ---- Inbound webhook: bot posts a message ----
// NOTE: This is public (no auth middleware), authenticated via bot token
router.post('/inbound/:token', async (req: AuthRequest, res: Response) => {
  const { token } = req.params;
  const { channel_id, content, username } = req.body;

  if (!channel_id || !content?.trim()) {
    return badRequest(res, 'channel_id and content required');
  }

  const bot = await query(
    `SELECT b.*, w.tenant_id AS ws_tenant_id FROM bot_tokens b
     JOIN workspaces w ON b.workspace_id = w.id
     WHERE b.token = $1 AND b.is_active = true`,
    [token]
  );
  if (!bot.rows.length) {
    return res.status(401).json({ success: false, error: 'Invalid or inactive token' });
  }

  const { workspace_id, ws_tenant_id, name: botName } = bot.rows[0];

  try {
    const ch = await query(
      'SELECT id FROM channels WHERE id = $1 AND workspace_id = $2 AND tenant_id = $3',
      [channel_id, workspace_id, ws_tenant_id]
    );
    if (!ch.rows.length) return notFound(res, 'Channel not found');

    const { rows } = await query(
      `INSERT INTO messages (channel_id, tenant_id, content, metadata)
       VALUES ($1, $2, $3, $4)
       RETURNING id, created_at`,
      [channel_id, ws_tenant_id, content.trim(), JSON.stringify({ bot: true, bot_name: username || botName })]
    );

    await query('UPDATE bot_tokens SET last_used_at = NOW() WHERE token = $1', [token]);

    return created(res, { message_id: rows[0].id });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ---- Delivery helper ----
export async function deliverWebhook(webhook: Record<string, unknown>, event: string, payload: object): Promise<{ success: boolean; status: number | null; duration: number }> {
  const start = Date.now();
  const body = JSON.stringify({ event, ...payload });
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Pulse-Event': event,
    'X-Pulse-Delivery': crypto.randomUUID(),
  };

  if (webhook.secret) {
    const sig = crypto.createHmac('sha256', webhook.secret as string).update(body).digest('hex');
    headers['X-Pulse-Signature'] = `sha256=${sig}`;
  }

  let responseStatus: number | null = null;
  let responseBody: string | null = null;
  let success = false;

  try {
    const response = await fetch(webhook.url as string, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(10000),
    });
    responseStatus = response.status;
    responseBody = await response.text().catch(() => '');
    success = response.ok;
  } catch (err) {
    responseBody = (err as Error).message;
  }

  const duration = Date.now() - start;

  await query(
    `INSERT INTO webhook_deliveries (webhook_id, event, payload, response_status, response_body, duration_ms, success)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [webhook.id, event, JSON.stringify(payload), responseStatus, responseBody, duration, success]
  ).catch(console.error);

  if (!success) {
    await query(
      `UPDATE webhooks SET failure_count = failure_count + 1, last_triggered_at = NOW() WHERE id = $1`,
      [webhook.id]
    ).catch(console.error);
  } else {
    await query(
      `UPDATE webhooks SET last_triggered_at = NOW(), failure_count = 0 WHERE id = $1`,
      [webhook.id]
    ).catch(console.error);
  }

  return { success, status: responseStatus, duration };
}

// Fire webhooks for a workspace event (called by other modules)
export async function fireWebhooks(tenantId: string, workspaceId: string, event: string, payload: object): Promise<void> {
  try {
    const { rows } = await query(
      `SELECT * FROM webhooks
       WHERE workspace_id = $1 AND tenant_id = $2 AND is_active = true AND $3 = ANY(events)`,
      [workspaceId, tenantId, event]
    );
    await Promise.allSettled(rows.map(wh => deliverWebhook(wh, event, payload)));
  } catch { /* non-critical */ }
}

export default router;
