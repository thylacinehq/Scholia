import { Router, Response } from 'express';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { query } from '../../database/db';
import { ok, created, notFound, badRequest, serverError } from '../../utils/response';
import { broadcastToTenant } from '../../websocket/ws-server';
import { logAuditEvent } from '../audit/workspace-audit.routes';

const router = Router();
router.use(requireAuth);

// GET /boards/:boardId/sprints
router.get('/boards/:boardId/sprints', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT s.*, COUNT(t.id) FILTER (WHERE t.sprint_id = s.id) AS task_count,
              COALESCE(SUM(t.sprint_points) FILTER (WHERE t.sprint_id = s.id), 0) AS total_points,
              COALESCE(SUM(t.sprint_points) FILTER (WHERE t.sprint_id = s.id AND t.completed_at IS NOT NULL), 0) AS done_points
       FROM sprints s
       LEFT JOIN tasks t ON t.sprint_id = s.id AND t.tenant_id = $2
       WHERE s.board_id = $1 AND s.tenant_id = $2
       GROUP BY s.id
       ORDER BY s.start_date DESC`,
      [req.params.boardId, req.user!.tenantId]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /boards/:boardId/sprints
router.post('/boards/:boardId/sprints', async (req: AuthRequest, res: Response) => {
  const { name, goal, start_date, end_date } = req.body;
  if (!name?.trim() || !start_date || !end_date) {
    return badRequest(res, 'name, start_date, end_date required');
  }
  try {
    const { rows } = await query(
      `INSERT INTO sprints (tenant_id, board_id, name, goal, start_date, end_date)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.user!.tenantId, req.params.boardId, name.trim(), goal || null, start_date, end_date]
    );
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /sprints/:id
router.patch('/sprints/:id', async (req: AuthRequest, res: Response) => {
  const { name, goal, start_date, end_date } = req.body;
  try {
    const { rows } = await query(
      `UPDATE sprints SET
         name = COALESCE($3, name),
         goal = COALESCE($4, goal),
         start_date = COALESCE($5, start_date),
         end_date = COALESCE($6, end_date),
         updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2 RETURNING *`,
      [req.params.id, req.user!.tenantId, name, goal, start_date, end_date]
    );
    if (!rows.length) return notFound(res, 'Sprint not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /sprints/:id/start
router.post('/sprints/:id/start', async (req: AuthRequest, res: Response) => {
  try {
    // Complete any active sprint on this board first
    const sprint = await query(
      `SELECT * FROM sprints WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, req.user!.tenantId]
    );
    if (!sprint.rows.length) return notFound(res, 'Sprint not found');
    const s = sprint.rows[0];
    if (s.status !== 'planned') return badRequest(res, 'Sprint is not in planned status');

    await query(
      `UPDATE sprints SET status = 'active', updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2`,
      [s.id, req.user!.tenantId]
    );
    broadcastToTenant(req.user!.tenantId, { type: 'sprint.started', payload: { sprintId: s.id, boardId: s.board_id } });
    return ok(res, { started: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /sprints/:id/complete
router.post('/sprints/:id/complete', async (req: AuthRequest, res: Response) => {
  const { moveIncompleteTo } = req.body; // 'backlog' | sprintId
  try {
    const sprint = await query(
      `SELECT * FROM sprints WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, req.user!.tenantId]
    );
    if (!sprint.rows.length) return notFound(res, 'Sprint not found');
    const s = sprint.rows[0];
    if (s.status !== 'active') return badRequest(res, 'Sprint is not active');

    // Get incomplete tasks
    const incomplete = await query(
      `SELECT t.id FROM tasks t
       JOIN board_statuses bs ON bs.id = t.status_id
       WHERE t.sprint_id = $1 AND t.tenant_id = $2 AND bs.category <> 'done' AND bs.category <> 'closed'
         AND t.archived_at IS NULL`,
      [s.id, req.user!.tenantId]
    );
    const incompleteIds = incomplete.rows.map(r => r.id);

    // Move incomplete tasks
    if (incompleteIds.length > 0) {
      if (moveIncompleteTo && moveIncompleteTo !== 'backlog') {
        await query(
          `UPDATE tasks SET sprint_id = $1 WHERE id = ANY($2::uuid[]) AND tenant_id = $3`,
          [moveIncompleteTo, incompleteIds, req.user!.tenantId]
        );
      } else {
        await query(
          `UPDATE tasks SET sprint_id = NULL WHERE id = ANY($1::uuid[]) AND tenant_id = $2`,
          [incompleteIds, req.user!.tenantId]
        );
      }
    }

    // Get burndown/velocity stats
    const stats = await query(
      `SELECT
         COUNT(t.id) AS total_tasks,
         COUNT(t.id) FILTER (WHERE t.completed_at IS NOT NULL) AS completed_tasks,
         COALESCE(SUM(t.sprint_points), 0) AS committed_points,
         COALESCE(SUM(t.sprint_points) FILTER (WHERE t.completed_at IS NOT NULL), 0) AS done_points
       FROM tasks t WHERE t.sprint_id = $1 AND t.tenant_id = $2`,
      [s.id, req.user!.tenantId]
    );

    await query(
      `UPDATE sprints SET status = 'completed', completed_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2`,
      [s.id, req.user!.tenantId]
    );

    logAuditEvent(req.user!.tenantId, req.user!.id, 'sprint.completed', 'sprint', s.id, { boardId: s.board_id });
    broadcastToTenant(req.user!.tenantId, { type: 'sprint.completed', payload: { sprintId: s.id, boardId: s.board_id } });

    return ok(res, { completed: true, stats: stats.rows[0], incompleteCount: incompleteIds.length });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /sprints/:id/burndown
router.get('/sprints/:id/burndown', async (req: AuthRequest, res: Response) => {
  try {
    const sprint = await query(
      `SELECT * FROM sprints WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, req.user!.tenantId]
    );
    if (!sprint.rows.length) return notFound(res, 'Sprint not found');
    const s = sprint.rows[0];

    // Total committed points
    const totals = await query(
      `SELECT COALESCE(SUM(sprint_points), 0) AS total_points, COUNT(id) AS total_tasks
       FROM tasks WHERE sprint_id = $1 AND tenant_id = $2`,
      [s.id, req.user!.tenantId]
    );

    // Daily completed points (cumulative)
    const daily = await query(
      `SELECT DATE(completed_at) AS day,
              SUM(sprint_points) AS points_completed,
              COUNT(id) AS tasks_completed
       FROM tasks
       WHERE sprint_id = $1 AND tenant_id = $2 AND completed_at IS NOT NULL
         AND DATE(completed_at) BETWEEN $3 AND $4
       GROUP BY DATE(completed_at)
       ORDER BY day ASC`,
      [s.id, req.user!.tenantId, s.start_date, s.end_date]
    );

    const totalPoints = parseFloat(totals.rows[0].total_points);
    let remaining = totalPoints;
    const series: Array<{ day: string; remaining: number; ideal: number }> = [];

    // Generate ideal line
    const start = new Date(s.start_date);
    const end = new Date(s.end_date);
    const totalDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86400000));
    const dailyBurnMap: Record<string, number> = {};
    for (const row of daily.rows) {
      dailyBurnMap[row.day] = parseFloat(row.points_completed) || 0;
    }

    for (let d = 0; d <= totalDays; d++) {
      const day = new Date(start);
      day.setDate(start.getDate() + d);
      const dayStr = day.toISOString().split('T')[0];
      remaining -= dailyBurnMap[dayStr] || 0;
      series.push({
        day: dayStr,
        remaining: Math.max(0, remaining),
        ideal: totalPoints * (1 - d / totalDays),
      });
    }

    return ok(res, { sprint: s, totalPoints, totalTasks: parseInt(totals.rows[0].total_tasks), series });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
