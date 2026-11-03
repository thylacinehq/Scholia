import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, notFound, badRequest, forbidden, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

// Simple in-process widget data cache (60s TTL)
interface CacheEntry { data: unknown; expiresAt: number }
const widgetCache = new Map<string, CacheEntry>();

function getCached(key: string): unknown | null {
  const entry = widgetCache.get(key);
  if (!entry || entry.expiresAt < Date.now()) { widgetCache.delete(key); return null; }
  return entry.data;
}
function setCache(key: string, data: unknown): void {
  widgetCache.set(key, { data, expiresAt: Date.now() + 60_000 });
}

// GET /dashboards?workspace_id=
router.get('/', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as Record<string, string>;
  if (!workspace_id) return badRequest(res, 'workspace_id required');
  const { tenantId, id: userId } = req.user!;
  try {
    const { rows } = await query(
      `SELECT d.*, COUNT(dw.id)::int AS widget_count
       FROM dashboards d
       LEFT JOIN dashboard_widgets dw ON dw.dashboard_id = d.id
       WHERE d.workspace_id = $1 AND d.tenant_id = $2
         AND (d.is_private = false OR d.created_by = $3)
       GROUP BY d.id
       ORDER BY d.updated_at DESC`,
      [workspace_id, tenantId, userId]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /dashboards
router.post('/', async (req: AuthRequest, res: Response) => {
  const { name, description, workspace_id, is_private } = req.body;
  if (!name?.trim() || !workspace_id) return badRequest(res, 'name and workspace_id required');
  const { tenantId, id: userId } = req.user!;
  try {
    const { rows } = await query(
      `INSERT INTO dashboards (tenant_id, workspace_id, name, description, is_private, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [tenantId, workspace_id, name.trim(), description || null, !!is_private, userId]
    );
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /dashboards/:id
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  const { name, description, is_private, layout } = req.body;
  const { tenantId } = req.user!;
  try {
    const { rows } = await query(
      `UPDATE dashboards SET
         name = COALESCE($3, name),
         description = COALESCE($4, description),
         is_private = COALESCE($5, is_private),
         layout = COALESCE($6, layout),
         updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2 RETURNING *`,
      [req.params.id, tenantId, name ?? null, description ?? null, is_private ?? null, layout ? JSON.stringify(layout) : null]
    );
    if (!rows.length) return notFound(res, 'Dashboard not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /dashboards/:id
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const { tenantId, id: userId, role } = req.user!;
  try {
    const { rows } = await query(
      `SELECT * FROM dashboards WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, tenantId]
    );
    if (!rows.length) return notFound(res, 'Dashboard not found');
    if (rows[0].created_by !== userId && !['admin', 'owner'].includes(role)) {
      return forbidden(res, 'Only creator or admin can delete');
    }
    await query(`DELETE FROM dashboard_widgets WHERE dashboard_id = $1`, [req.params.id]);
    await query(`DELETE FROM dashboards WHERE id = $1 AND tenant_id = $2`, [req.params.id, tenantId]);
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /dashboards/:id/widgets
router.post('/:id/widgets', async (req: AuthRequest, res: Response) => {
  const { widget_type, title, config, position } = req.body;
  if (!widget_type || !title) return badRequest(res, 'widget_type and title required');
  const { tenantId } = req.user!;
  try {
    const { rows: d } = await query(
      `SELECT id FROM dashboards WHERE id = $1 AND tenant_id = $2`, [req.params.id, tenantId]
    );
    if (!d.length) return notFound(res, 'Dashboard not found');
    const { rows } = await query(
      `INSERT INTO dashboard_widgets (tenant_id, dashboard_id, widget_type, title, config, position)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [tenantId, req.params.id, widget_type, title,
       JSON.stringify(config || {}),
       JSON.stringify(position || { x: 0, y: 0, w: 4, h: 3 })]
    );
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /dashboards/:id/widgets/:widgetId
router.patch('/:id/widgets/:widgetId', async (req: AuthRequest, res: Response) => {
  const { title, config, position } = req.body;
  const { tenantId } = req.user!;
  try {
    const { rows } = await query(
      `UPDATE dashboard_widgets SET
         title = COALESCE($3, title),
         config = COALESCE($4, config),
         position = COALESCE($5, position)
       WHERE id = $1 AND tenant_id = $2 RETURNING *`,
      [req.params.widgetId, tenantId,
       title ?? null,
       config ? JSON.stringify(config) : null,
       position ? JSON.stringify(position) : null]
    );
    if (!rows.length) return notFound(res, 'Widget not found');
    // Invalidate cache
    widgetCache.delete(`${req.params.widgetId}:${tenantId}`);
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /dashboards/:id/widgets/:widgetId
router.delete('/:id/widgets/:widgetId', async (req: AuthRequest, res: Response) => {
  const { tenantId } = req.user!;
  try {
    await query(
      `DELETE FROM dashboard_widgets WHERE id = $1 AND tenant_id = $2`,
      [req.params.widgetId, tenantId]
    );
    widgetCache.delete(`${req.params.widgetId}:${tenantId}`);
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /dashboards/:id/data  — batched widget data
router.get('/:id/data', async (req: AuthRequest, res: Response) => {
  const { tenantId } = req.user!;
  try {
    const { rows: dRows } = await query(
      `SELECT d.*, json_agg(dw ORDER BY dw.created_at) FILTER (WHERE dw.id IS NOT NULL) AS widgets
       FROM dashboards d
       LEFT JOIN dashboard_widgets dw ON dw.dashboard_id = d.id
       WHERE d.id = $1 AND d.tenant_id = $2
       GROUP BY d.id`,
      [req.params.id, tenantId]
    );
    if (!dRows.length) return notFound(res, 'Dashboard not found');

    const dashboard = dRows[0];
    const widgets: Array<Record<string, unknown>> = dashboard.widgets || [];
    const widgetData: Record<string, unknown> = {};

    await Promise.all(widgets.map(async (w) => {
      const cacheKey = `${w.id}:${tenantId}`;
      const cached = getCached(cacheKey);
      if (cached !== null) { widgetData[w.id as string] = cached; return; }

      const cfg = (w.config as Record<string, unknown>) || {};
      let data: unknown = null;

      try {
        switch (w.widget_type) {
          case 'task_counter': {
            let q = `SELECT COUNT(*)::int AS count FROM tasks WHERE tenant_id = $1 AND archived_at IS NULL`;
            const params: unknown[] = [tenantId];
            let idx = 2;
            if (cfg.boardId) { q += ` AND board_id = $${idx++}`; params.push(cfg.boardId); }
            if (cfg.statusIds && Array.isArray(cfg.statusIds) && cfg.statusIds.length) {
              q += ` AND status_id = ANY($${idx++}::uuid[])`;
              params.push(cfg.statusIds);
            }
            const { rows } = await query(q, params);
            data = { count: rows[0].count };
            break;
          }
          case 'status_chart': {
            if (!cfg.boardId) { data = []; break; }
            const { rows } = await query(
              `SELECT bs.name, bs.color, COUNT(t.id)::int AS count
               FROM board_statuses bs
               LEFT JOIN tasks t ON t.status_id = bs.id AND t.archived_at IS NULL
               WHERE bs.board_id = $1 AND bs.tenant_id = $2
               GROUP BY bs.id ORDER BY bs.position`,
              [cfg.boardId, tenantId]
            );
            data = rows;
            break;
          }
          case 'assignee_chart': {
            if (!cfg.boardId) { data = []; break; }
            const { rows } = await query(
              `SELECT u.display_name, COUNT(DISTINCT ta.task_id)::int AS count
               FROM task_assignees ta
               JOIN users u ON u.id = ta.user_id
               JOIN tasks t ON t.id = ta.task_id
               WHERE t.board_id = $1 AND t.tenant_id = $2 AND t.archived_at IS NULL
               GROUP BY u.id ORDER BY count DESC LIMIT 10`,
              [cfg.boardId, tenantId]
            );
            data = rows;
            break;
          }
          case 'priority_chart': {
            if (!cfg.boardId) { data = []; break; }
            const { rows } = await query(
              `SELECT priority, COUNT(*)::int AS count
               FROM tasks WHERE board_id = $1 AND tenant_id = $2 AND archived_at IS NULL
               GROUP BY priority ORDER BY count DESC`,
              [cfg.boardId, tenantId]
            );
            data = rows;
            break;
          }
          case 'burndown': {
            if (!cfg.sprintId) { data = []; break; }
            const { rows: sprint } = await query(
              `SELECT * FROM sprints WHERE id = $1 AND tenant_id = $2`,
              [cfg.sprintId, tenantId]
            );
            if (!sprint.length) { data = []; break; }
            const s = sprint[0];
            const { rows } = await query(
              `SELECT DATE(ta.created_at) AS day, COUNT(DISTINCT ta.task_id)::int AS completed
               FROM task_activity ta
               JOIN tasks t ON t.id = ta.task_id
               WHERE t.sprint_id = $1 AND t.tenant_id = $2
                 AND ta.action = 'status_changed'
                 AND ta.details->>'category' = 'done'
                 AND ta.created_at >= $3 AND ta.created_at <= $4
               GROUP BY day ORDER BY day`,
              [cfg.sprintId, tenantId, s.start_date, s.end_date]
            );
            const { rows: total } = await query(
              `SELECT COUNT(*)::int AS count FROM tasks WHERE sprint_id = $1 AND tenant_id = $2 AND archived_at IS NULL`,
              [cfg.sprintId, tenantId]
            );
            data = { totalTasks: total[0]?.count || 0, dailyCompleted: rows, sprint: s };
            break;
          }
          case 'velocity': {
            if (!cfg.boardId) { data = []; break; }
            const n = Number(cfg.sprintCount) || 6;
            const { rows } = await query(
              `SELECT s.name, s.end_date,
                 COALESCE(SUM(t.sprint_points) FILTER (WHERE t.completed_at IS NOT NULL), 0) AS completed_points,
                 COUNT(t.id) FILTER (WHERE t.completed_at IS NOT NULL) AS completed_tasks
               FROM sprints s
               LEFT JOIN tasks t ON t.sprint_id = s.id AND t.tenant_id = $2
               WHERE s.board_id = $1 AND s.tenant_id = $2 AND s.status = 'completed'
               GROUP BY s.id ORDER BY s.end_date DESC LIMIT $3`,
              [cfg.boardId, tenantId, n]
            );
            data = rows.reverse();
            break;
          }
          case 'time_logged': {
            const dateRange = cfg.dateRange as string || '7d';
            const days = dateRange === '30d' ? 30 : dateRange === '14d' ? 14 : 7;
            let q2 = `SELECT DATE(started_at) AS day, SUM(duration_seconds)::int AS total_seconds
               FROM time_entries WHERE tenant_id = $1 AND started_at >= NOW() - INTERVAL '${days} days'`;
            const params2: unknown[] = [tenantId];
            let idx2 = 2;
            if (cfg.boardId) {
              q2 += ` AND task_id IN (SELECT id FROM tasks WHERE board_id = $${idx2++})`;
              params2.push(cfg.boardId);
            }
            q2 += ` GROUP BY day ORDER BY day`;
            const { rows } = await query(q2, params2);
            data = rows;
            break;
          }
          case 'overdue_list': {
            let q3 = `SELECT t.id, t.title, t.due_date, t.priority,
                 COALESCE(json_agg(DISTINCT jsonb_build_object('display_name', u.display_name)) FILTER (WHERE u.id IS NOT NULL), '[]') AS assignees
               FROM tasks t
               LEFT JOIN task_assignees ta ON ta.task_id = t.id
               LEFT JOIN users u ON u.id = ta.user_id
               LEFT JOIN board_statuses bs ON bs.id = t.status_id
               WHERE t.tenant_id = $1 AND t.archived_at IS NULL
                 AND t.due_date < CURRENT_DATE
                 AND (bs.category IS NULL OR bs.category NOT IN ('done','closed'))`;
            const params3: unknown[] = [tenantId];
            let idx3 = 2;
            if (cfg.boardId) { q3 += ` AND t.board_id = $${idx3++}`; params3.push(cfg.boardId); }
            q3 += ` GROUP BY t.id ORDER BY t.due_date ASC LIMIT 20`;
            const { rows } = await query(q3, params3);
            data = rows;
            break;
          }
          case 'recent_activity': {
            if (!cfg.boardId) { data = []; break; }
            const { rows } = await query(
              `SELECT ta.id, ta.action, ta.details, ta.created_at,
                 t.title AS task_title, t.id AS task_id,
                 u.display_name AS actor_name
               FROM task_activity ta
               JOIN tasks t ON t.id = ta.task_id
               LEFT JOIN users u ON u.id = ta.actor_id
               WHERE t.board_id = $1 AND ta.tenant_id = $2
               ORDER BY ta.created_at DESC LIMIT 20`,
              [cfg.boardId, tenantId]
            );
            data = rows;
            break;
          }
          case 'goal_progress': {
            if (!cfg.goalId) { data = null; break; }
            const { rows: goals } = await query(
              `SELECT g.*, json_agg(gt ORDER BY gt.created_at) FILTER (WHERE gt.id IS NOT NULL) AS targets
               FROM goals g
               LEFT JOIN goal_targets gt ON gt.goal_id = g.id
               WHERE g.id = $1 AND g.tenant_id = $2
               GROUP BY g.id`,
              [cfg.goalId, tenantId]
            );
            if (!goals.length) { data = null; break; }
            const goal = goals[0];
            const targets = (goal.targets || []) as Array<Record<string, unknown>>;
            const progresses = targets.map(t => {
              const cur = Number(t.current_value) || 0;
              const tar = Number(t.target_value) || 1;
              return Math.min(100, Math.max(0, (cur / tar) * 100));
            });
            const overall = progresses.length ? progresses.reduce((a, b) => a + b, 0) / progresses.length : 0;
            data = { ...goal, overall_progress: Math.round(overall) };
            break;
          }
          case 'completion_trend': {
            let q4 = `SELECT DATE(completed_at) AS day, COUNT(*)::int AS count
               FROM tasks WHERE tenant_id = $1 AND completed_at IS NOT NULL
                 AND completed_at >= NOW() - INTERVAL '30 days'`;
            const params4: unknown[] = [tenantId];
            let idx4 = 2;
            if (cfg.boardId) { q4 += ` AND board_id = $${idx4++}`; params4.push(cfg.boardId); }
            q4 += ` GROUP BY day ORDER BY day`;
            const { rows } = await query(q4, params4);
            data = rows;
            break;
          }
        }
      } catch (e) {
        console.error(`Widget ${w.id} data error:`, e);
        data = null;
      }

      setCache(cacheKey, data);
      widgetData[w.id as string] = data;
    }));

    return ok(res, { dashboard, widgetData });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
