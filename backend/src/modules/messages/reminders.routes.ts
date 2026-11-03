import { Router, Response } from 'express';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { query } from '../../database/db';
import { ok, created, notFound, badRequest, serverError } from '../../utils/response';
import { broadcastToUser } from '../../websocket/ws-server';

const router = Router();
router.use(requireAuth);

// GET /messages/reminders
router.get('/reminders', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT r.*, m.content AS message_preview, c.name AS channel_name
       FROM reminders r
       LEFT JOIN messages m ON m.id = r.message_id
       LEFT JOIN channels c ON c.id = r.channel_id
       WHERE r.user_id = $1 AND r.sent = false
       ORDER BY r.remind_at ASC`,
      [req.user!.id]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /messages/reminders
router.post('/reminders', async (req: AuthRequest, res: Response) => {
  const { message_id, channel_id, note, remind_at } = req.body;
  if (!remind_at) return badRequest(res, 'remind_at required');

  const remindDate = new Date(remind_at);
  if (isNaN(remindDate.getTime()) || remindDate <= new Date()) {
    return badRequest(res, 'remind_at must be a future date');
  }

  try {
    const { rows } = await query(
      `INSERT INTO reminders (user_id, tenant_id, message_id, channel_id, note, remind_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [req.user!.id, req.user!.tenantId, message_id || null, channel_id || null, note || null, remindDate]
    );
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /messages/reminders/:id
router.delete('/reminders/:id', async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      'DELETE FROM reminders WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.id]
    );
    if (!result.rowCount) return notFound(res, 'Reminder not found');
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// Background worker
export async function processReminders(): Promise<void> {
  try {
    const { rows } = await query(
      `UPDATE reminders SET sent = true
       WHERE sent = false AND remind_at <= NOW()
       RETURNING *`,
      []
    );

    for (const r of rows) {
      let preview = r.note || 'You have a reminder';
      if (r.message_id) {
        const { rows: msg } = await query(
          'SELECT content FROM messages WHERE id = $1',
          [r.message_id]
        );
        if (msg.length) preview = msg[0].content.substring(0, 80);
      }

      broadcastToUser(r.tenant_id, r.user_id, {
        type: 'reminder.due',
        payload: {
          id: r.id,
          note: r.note,
          message_id: r.message_id,
          channel_id: r.channel_id,
          preview,
        },
      });

      // Also create a notification
      await query(
        `INSERT INTO notifications (user_id, tenant_id, type, priority, source_message_id, source_channel_id, preview)
         VALUES ($1, $2, 'system', 'direct', $3, $4, $5)`,
        [r.user_id, r.tenant_id, r.message_id || null, r.channel_id || null, `Reminder: ${preview}`]
      ).catch(() => {});
    }
  } catch (err) {
    console.error('processReminders error:', err);
  }
}

export default router;
