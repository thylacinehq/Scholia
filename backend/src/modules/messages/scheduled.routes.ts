import { Router, Response } from 'express';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { query } from '../../database/db';
import { ok, created, notFound, badRequest, serverError } from '../../utils/response';
import { broadcastToChannel } from '../../websocket/ws-server';
import { unfurlMessage } from './link-unfurl';

const router = Router();
router.use(requireAuth);

// GET /messages/scheduled — list pending scheduled messages for user
router.get('/scheduled', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT s.*, c.name AS channel_name
       FROM scheduled_messages s
       JOIN channels c ON c.id = s.channel_id
       WHERE s.user_id = $1 AND s.tenant_id = $2 AND s.sent = false
       ORDER BY s.scheduled_at ASC`,
      [req.user!.id, req.user!.tenantId]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /messages/scheduled — create a scheduled message
router.post('/scheduled', async (req: AuthRequest, res: Response) => {
  const { channel_id, content, scheduled_at, thread_id } = req.body;

  if (!channel_id || !content?.trim() || !scheduled_at) {
    return badRequest(res, 'channel_id, content, scheduled_at required');
  }

  const scheduledDate = new Date(scheduled_at);
  if (isNaN(scheduledDate.getTime()) || scheduledDate <= new Date()) {
    return badRequest(res, 'scheduled_at must be a future date');
  }

  try {
    const { rows } = await query(
      `INSERT INTO scheduled_messages (channel_id, tenant_id, user_id, content, thread_id, scheduled_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [channel_id, req.user!.tenantId, req.user!.id, content.trim(), thread_id || null, scheduledDate]
    );
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /messages/scheduled/:id — cancel
router.delete('/scheduled/:id', async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      'DELETE FROM scheduled_messages WHERE id = $1 AND user_id = $2 AND sent = false',
      [req.params.id, req.user!.id]
    );
    if (!result.rowCount) return notFound(res, 'Scheduled message not found');
    return ok(res, { cancelled: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// Background worker — runs every 30 seconds to send due messages
export async function processScheduledMessages(): Promise<void> {
  try {
    const { rows } = await query(
      `SELECT s.*, u.tenant_id AS user_tenant_id
       FROM scheduled_messages s
       JOIN users u ON u.id = s.user_id
       WHERE s.sent = false AND s.scheduled_at <= NOW()
       LIMIT 50`,
      []
    );

    for (const sm of rows) {
      try {
        const { rows: inserted } = await query(
          `INSERT INTO messages (channel_id, tenant_id, user_id, content, thread_id)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id, created_at`,
          [sm.channel_id, sm.tenant_id, sm.user_id, sm.content, sm.thread_id || null]
        );

        await query(
          'UPDATE scheduled_messages SET sent = true, sent_at = NOW() WHERE id = $1',
          [sm.id]
        );

        const { rows: full } = await query(
          `SELECT m.*, u.display_name, u.avatar_url, u.status_emoji, u.presence
           FROM messages m JOIN users u ON u.id = m.user_id
           WHERE m.id = $1`,
          [inserted[0].id]
        );

        await broadcastToChannel(sm.tenant_id, sm.channel_id, {
          type: 'message.new',
          payload: { message: full[0], channel_id: sm.channel_id },
        });

        // Async link unfurl
        unfurlMessage(sm.content).then(async previews => {
          if (!previews.length) return;
          await query(
            'UPDATE messages SET link_previews = $1 WHERE id = $2',
            [JSON.stringify(previews), inserted[0].id]
          );
        }).catch(() => {});
      } catch (err) {
        console.error('Failed to send scheduled message', sm.id, err);
      }
    }
  } catch (err) {
    console.error('processScheduledMessages error:', err);
  }
}

export default router;
