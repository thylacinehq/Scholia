import { Router, Response } from 'express';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { query } from '../../database/db';
import { ok, created, notFound, badRequest, serverError } from '../../utils/response';

const router = Router({ mergeParams: true });
router.use(requireAuth);

// GET /channels/:channelId/bookmarks
router.get('/', async (req: AuthRequest, res: Response) => {
  const { channelId } = req.params;
  try {
    const { rows } = await query(
      `SELECT b.*, u.display_name AS added_by_name
       FROM channel_bookmarks b
       LEFT JOIN users u ON b.added_by = u.id
       WHERE b.channel_id = $1
       ORDER BY b.created_at ASC`,
      [channelId]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /channels/:channelId/bookmarks
router.post('/', async (req: AuthRequest, res: Response) => {
  const { channelId } = req.params;
  const { title, url, emoji } = req.body;

  if (!title?.trim() || !url?.trim()) return badRequest(res, 'title and url required');

  try { new URL(url); } catch {
    return badRequest(res, 'Invalid URL');
  }

  try {
    const { rows } = await query(
      `INSERT INTO channel_bookmarks (channel_id, title, url, emoji, added_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [channelId, title.trim(), url.trim(), emoji || null, req.user!.id]
    );
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /channels/:channelId/bookmarks/:id
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const { channelId, id } = req.params;
  try {
    const result = await query(
      'DELETE FROM channel_bookmarks WHERE id = $1 AND channel_id = $2',
      [id, channelId]
    );
    if (!result.rowCount) return notFound(res, 'Bookmark not found');
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
