import { Router, Response } from 'express';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { query } from '../../database/db';
import { ok, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

// GET /messages/drafts — all drafts for current user
router.get('/drafts', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT d.*, c.name AS channel_name, c.type AS channel_type
       FROM message_drafts d
       JOIN channels c ON c.id = d.channel_id
       WHERE d.user_id = $1 AND d.content != ''
       ORDER BY d.updated_at DESC`,
      [req.user!.id]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PUT /messages/drafts — upsert draft for a channel
router.put('/drafts', async (req: AuthRequest, res: Response) => {
  const { channel_id, thread_id, content } = req.body;
  if (!channel_id) return ok(res, {});

  try {
    if (!content?.trim()) {
      // Delete empty draft
      await query(
        `DELETE FROM message_drafts
         WHERE user_id = $1 AND channel_id = $2 AND COALESCE(thread_id::text, '') = COALESCE($3::text, '')`,
        [req.user!.id, channel_id, thread_id || null]
      );
      return ok(res, { deleted: true });
    }

    const { rows } = await query(
      `INSERT INTO message_drafts (user_id, channel_id, thread_id, content, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT ON CONSTRAINT idx_message_drafts_pk
       DO UPDATE SET content = EXCLUDED.content, updated_at = NOW()
       RETURNING *`,
      [req.user!.id, channel_id, thread_id || null, content.trim()]
    );
    return ok(res, rows[0] || {});
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /messages/drafts/:channelId — clear draft
router.delete('/drafts/:channelId', async (req: AuthRequest, res: Response) => {
  const { threadId } = req.query as { threadId?: string };
  try {
    await query(
      `DELETE FROM message_drafts
       WHERE user_id = $1 AND channel_id = $2 AND COALESCE(thread_id::text, '') = COALESCE($3::text, '')`,
      [req.user!.id, req.params.channelId, threadId || null]
    );
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
