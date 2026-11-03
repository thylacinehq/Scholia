import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

// Ensure priority column exists on notifications table
(async () => {
  try {
    await query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS priority VARCHAR(10) DEFAULT 'normal'`);
  } catch (err) {
    console.error('Failed to add priority column to notifications:', err);
  }
})();

/**
 * Determine notification priority based on type.
 * - urgent: direct @mention by name, DM messages
 * - normal: channel messages in channels user is member of, thread replies
 * - low: reactions, channel joins, bot messages
 */
export function determineNotificationPriority(type: string): string {
  switch (type) {
    case 'mention':
    case 'direct':
    case 'dm':
      return 'urgent';
    case 'thread_reply':
    case 'channel_activity':
      return 'normal';
    case 'reaction':
    case 'channel_join':
    case 'bot':
      return 'low';
    default:
      return 'normal';
  }
}

// GET /notifications
router.get('/', async (req: AuthRequest, res: Response) => {
  const { priority, unread, limit = '50' } = req.query as Record<string, string>;
  try {
    let where = 'WHERE n.user_id = $1';
    const params: unknown[] = [req.user!.id];

    if (unread === 'true') { where += ` AND n.is_read = false`; }
    if (priority) { where += ` AND n.priority = $${params.length + 1}`; params.push(priority); }

    const { rows } = await query(`
      SELECT n.*,
        u.display_name AS source_user_name, u.avatar_url AS source_user_avatar,
        c.name AS channel_name
      FROM notifications n
      LEFT JOIN users u ON u.id = n.source_user_id
      LEFT JOIN channels c ON c.id = n.source_channel_id
      ${where}
      ORDER BY n.created_at DESC
      LIMIT $${params.length + 1}
    `, [...params, parseInt(limit)]);

    const { rows: counts } = await query(`
      SELECT
        COUNT(*) FILTER (WHERE is_read = false) AS unread_total,
        COUNT(*) FILTER (WHERE is_read = false AND priority IN ('urgent','direct')) AS unread_important
      FROM notifications WHERE user_id = $1
    `, [req.user!.id]);

    return ok(res, { items: rows, ...counts[0] });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /notifications/urgent-count — count of unread urgent notifications
router.get('/urgent-count', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT COUNT(*) AS count
      FROM notifications
      WHERE user_id = $1 AND is_read = false AND priority IN ('urgent', 'direct')
    `, [req.user!.id]);

    return ok(res, { urgent_count: parseInt(rows[0].count) });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /notifications/:id/read
router.patch('/:id/read', async (req: AuthRequest, res: Response) => {
  try {
    await query(
      'UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.id]
    );
    return ok(res, null);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /notifications/read-all
router.post('/read-all', async (req: AuthRequest, res: Response) => {
  try {
    await query(
      'UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false',
      [req.user!.id]
    );
    return ok(res, null, 'All notifications marked as read');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
