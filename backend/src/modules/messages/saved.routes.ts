import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

async function ensureTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS saved_messages (
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
      saved_at TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (user_id, message_id)
    )
  `);
}
ensureTables().catch(console.error);

// GET /messages/saved
router.get('/saved', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT m.id, m.content, m.created_at, m.channel_id, m.metadata,
             u.display_name, u.avatar_url,
             c.name AS channel_name, c.type AS channel_type,
             sm.saved_at
      FROM saved_messages sm
      JOIN messages m ON m.id = sm.message_id
      JOIN users u ON u.id = m.user_id
      JOIN channels c ON c.id = m.channel_id
      WHERE sm.user_id = $1
        AND m.is_deleted = false
      ORDER BY sm.saved_at DESC
    `, [req.user!.id]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /messages/:id/save — toggle save
router.post('/:id/save', async (req: AuthRequest, res: Response) => {
  try {
    const { rows: existing } = await query(
      `SELECT 1 FROM saved_messages WHERE user_id = $1 AND message_id = $2`,
      [req.user!.id, req.params.id]
    );
    if (existing.length) {
      await query(`DELETE FROM saved_messages WHERE user_id = $1 AND message_id = $2`,
        [req.user!.id, req.params.id]);
      return ok(res, { saved: false });
    } else {
      await query(`INSERT INTO saved_messages (user_id, message_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [req.user!.id, req.params.id]);
      return ok(res, { saved: true });
    }
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
