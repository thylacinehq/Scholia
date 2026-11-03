import { Router, Response } from 'express';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { query } from '../../database/db';
import { ok, created, notFound, badRequest, serverError } from '../../utils/response';
import { broadcastToUser } from '../../websocket/ws-server';

const router = Router();
router.use(requireAuth);

// GET /time/running — current user's running timer
router.get('/time/running', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT te.*, t.title AS task_title, t.board_id
       FROM time_entries te
       LEFT JOIN tasks t ON t.id = te.task_id
       WHERE te.user_id = $1 AND te.tenant_id = $2 AND te.ended_at IS NULL
       LIMIT 1`,
      [req.user!.id, req.user!.tenantId]
    );
    return ok(res, rows[0] || null);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /time/start
router.post('/time/start', async (req: AuthRequest, res: Response) => {
  const { task_id, description } = req.body;
  if (!task_id) return badRequest(res, 'task_id required');
  try {
    // Stop any existing running timer
    const running = await query(
      `SELECT id FROM time_entries WHERE user_id = $1 AND tenant_id = $2 AND ended_at IS NULL`,
      [req.user!.id, req.user!.tenantId]
    );
    if (running.rows.length) {
      const now = new Date();
      for (const entry of running.rows) {
        const startedAt = await query(`SELECT started_at FROM time_entries WHERE id = $1`, [entry.id]);
        const dur = Math.floor((now.getTime() - new Date(startedAt.rows[0].started_at).getTime()) / 1000);
        await query(
          `UPDATE time_entries SET ended_at = $1, duration_seconds = $2 WHERE id = $3`,
          [now, dur, entry.id]
        );
      }
    }

    const { rows } = await query(
      `INSERT INTO time_entries (tenant_id, task_id, user_id, description, started_at)
       VALUES ($1, $2, $3, $4, NOW()) RETURNING *`,
      [req.user!.tenantId, task_id, req.user!.id, description || null]
    );
    const entry = rows[0];
    // Fetch task title
    const task = await query(`SELECT title, board_id FROM tasks WHERE id = $1`, [task_id]);
    const result = { ...entry, task_title: task.rows[0]?.title, board_id: task.rows[0]?.board_id };
    broadcastToUser(req.user!.tenantId, req.user!.id, { type: 'time.started', payload: result });
    return created(res, result);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /time/stop
router.post('/time/stop', async (req: AuthRequest, res: Response) => {
  try {
    const { rows: running } = await query(
      `SELECT * FROM time_entries WHERE user_id = $1 AND tenant_id = $2 AND ended_at IS NULL`,
      [req.user!.id, req.user!.tenantId]
    );
    if (!running.length) return badRequest(res, 'No running timer');
    const entry = running[0];
    const now = new Date();
    const dur = Math.floor((now.getTime() - new Date(entry.started_at).getTime()) / 1000);
    const { rows } = await query(
      `UPDATE time_entries SET ended_at = $1, duration_seconds = $2 WHERE id = $3 RETURNING *`,
      [now, dur, entry.id]
    );
    broadcastToUser(req.user!.tenantId, req.user!.id, { type: 'time.stopped', payload: rows[0] });
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /time/entries — manual entry
router.post('/time/entries', async (req: AuthRequest, res: Response) => {
  const { task_id, started_at, duration_seconds, description } = req.body;
  if (!task_id || !started_at || !duration_seconds) {
    return badRequest(res, 'task_id, started_at, duration_seconds required');
  }
  try {
    const endedAt = new Date(new Date(started_at).getTime() + duration_seconds * 1000);
    const { rows } = await query(
      `INSERT INTO time_entries (tenant_id, task_id, user_id, description, started_at, ended_at, duration_seconds, is_manual)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true) RETURNING *`,
      [req.user!.tenantId, task_id, req.user!.id, description || null, started_at, endedAt, duration_seconds]
    );
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /tasks/:taskId/time
router.get('/tasks/:taskId/time', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT te.*, u.display_name AS user_name
       FROM time_entries te
       JOIN users u ON u.id = te.user_id
       WHERE te.task_id = $1 AND te.tenant_id = $2
       ORDER BY te.started_at DESC`,
      [req.params.taskId, req.user!.tenantId]
    );
    const total = rows.reduce((sum, r) => sum + (r.duration_seconds || 0), 0);
    return ok(res, { entries: rows, total_seconds: total });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /time/entries/:id
router.delete('/time/entries/:id', async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      `DELETE FROM time_entries WHERE id = $1 AND user_id = $2 AND tenant_id = $3`,
      [req.params.id, req.user!.id, req.user!.tenantId]
    );
    if (!result.rowCount) return notFound(res, 'Entry not found');
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /time/report?boardId=&userId=&from=&to=
router.get('/time/report', async (req: AuthRequest, res: Response) => {
  const { boardId, userId, from, to } = req.query as Record<string, string>;
  try {
    let filterSql = `te.tenant_id = $1`;
    const params: unknown[] = [req.user!.tenantId];
    let idx = 2;

    if (boardId) {
      filterSql += ` AND t.board_id = $${idx++}`;
      params.push(boardId);
    }
    if (userId) {
      filterSql += ` AND te.user_id = $${idx++}`;
      params.push(userId);
    }
    if (from) {
      filterSql += ` AND te.started_at >= $${idx++}`;
      params.push(from);
    }
    if (to) {
      filterSql += ` AND te.started_at <= $${idx++}`;
      params.push(to);
    }

    const { rows } = await query(
      `SELECT te.user_id, u.display_name AS user_name,
              t.id AS task_id, t.title AS task_title,
              SUM(te.duration_seconds) AS total_seconds,
              COUNT(te.id) AS entry_count
       FROM time_entries te
       JOIN tasks t ON t.id = te.task_id
       JOIN users u ON u.id = te.user_id
       WHERE ${filterSql} AND te.ended_at IS NOT NULL
       GROUP BY te.user_id, u.display_name, t.id, t.title
       ORDER BY total_seconds DESC`,
      params
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
