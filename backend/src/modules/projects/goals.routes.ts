import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, notFound, badRequest, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

async function computeTargetProgress(target: Record<string, unknown>, tenantId: string): Promise<number> {
  if (target.target_type === 'task_completion' && target.board_id) {
    const category = (target.status_category as string) || 'done';
    const { rows } = await query(
      `SELECT COUNT(t.id)::int AS count
       FROM tasks t
       JOIN board_statuses bs ON bs.id = t.status_id
       WHERE t.board_id = $1 AND t.tenant_id = $2
         AND bs.category = $3 AND t.archived_at IS NULL`,
      [target.board_id, tenantId, category]
    );
    return Number(rows[0]?.count) || 0;
  }
  return Number(target.current_value) || 0;
}

// GET /goals?workspace_id=
router.get('/', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as Record<string, string>;
  if (!workspace_id) return badRequest(res, 'workspace_id required');
  const { tenantId } = req.user!;
  try {
    const { rows } = await query(
      `SELECT g.*,
         json_agg(gt ORDER BY gt.created_at) FILTER (WHERE gt.id IS NOT NULL) AS targets,
         u.display_name AS owner_name
       FROM goals g
       LEFT JOIN goal_targets gt ON gt.goal_id = g.id
       LEFT JOIN users u ON u.id = g.owner_id
       WHERE g.workspace_id = $1 AND g.tenant_id = $2
       GROUP BY g.id, u.display_name
       ORDER BY g.position ASC, g.created_at DESC`,
      [workspace_id, tenantId]
    );

    // Compute progress for each goal
    const goalsWithProgress = await Promise.all(rows.map(async (g) => {
      const targets = (g.targets || []) as Array<Record<string, unknown>>;
      const progresses = await Promise.all(targets.map(async (t) => {
        const current = await computeTargetProgress(t, tenantId);
        const targetVal = Number(t.target_value) || 1;
        return Math.min(100, Math.max(0, (current / targetVal) * 100));
      }));
      const overall = progresses.length ? progresses.reduce((a, b) => a + b, 0) / progresses.length : 0;
      return { ...g, progress: Math.round(overall) };
    }));

    return ok(res, goalsWithProgress);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /goals
router.post('/', async (req: AuthRequest, res: Response) => {
  const { title, description, workspace_id, owner_id, due_date, status } = req.body;
  if (!title?.trim() || !workspace_id) return badRequest(res, 'title and workspace_id required');
  const { tenantId, id: userId } = req.user!;
  try {
    const { rows } = await query(
      `INSERT INTO goals (tenant_id, workspace_id, title, description, owner_id, due_date, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [tenantId, workspace_id, title.trim(), description || null,
       owner_id || null, due_date || null, status || 'on_track', userId]
    );
    return created(res, { ...rows[0], targets: [], progress: 0 });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /goals/:id
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  const { title, description, owner_id, due_date, status, position } = req.body;
  const { tenantId } = req.user!;
  try {
    const { rows } = await query(
      `UPDATE goals SET
         title = COALESCE($3, title),
         description = COALESCE($4, description),
         owner_id = COALESCE($5, owner_id),
         due_date = COALESCE($6, due_date),
         status = COALESCE($7, status),
         position = COALESCE($8, position),
         updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2 RETURNING *`,
      [req.params.id, tenantId, title ?? null, description ?? null,
       owner_id ?? null, due_date ?? null, status ?? null, position ?? null]
    );
    if (!rows.length) return notFound(res, 'Goal not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /goals/:id
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const { tenantId } = req.user!;
  try {
    await query(`DELETE FROM goal_targets WHERE goal_id = $1 AND tenant_id = $2`, [req.params.id, tenantId]);
    const { rows } = await query(
      `DELETE FROM goals WHERE id = $1 AND tenant_id = $2 RETURNING id`,
      [req.params.id, tenantId]
    );
    if (!rows.length) return notFound(res, 'Goal not found');
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /goals/:id/targets
router.post('/:id/targets', async (req: AuthRequest, res: Response) => {
  const { title, target_type, start_value, target_value, current_value, board_id, status_category, unit } = req.body;
  if (!title?.trim() || !target_type || target_value == null) {
    return badRequest(res, 'title, target_type and target_value required');
  }
  const { tenantId } = req.user!;
  try {
    const { rows: g } = await query(
      `SELECT id FROM goals WHERE id = $1 AND tenant_id = $2`, [req.params.id, tenantId]
    );
    if (!g.length) return notFound(res, 'Goal not found');
    const { rows } = await query(
      `INSERT INTO goal_targets (tenant_id, goal_id, title, target_type, start_value, target_value, current_value, board_id, status_category, unit)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [tenantId, req.params.id, title.trim(), target_type,
       start_value ?? 0, target_value, current_value ?? 0,
       board_id || null, status_category || null, unit || null]
    );
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /goals/:id/targets/:targetId
router.patch('/:id/targets/:targetId', async (req: AuthRequest, res: Response) => {
  const { title, current_value, target_value, unit } = req.body;
  const { tenantId } = req.user!;
  try {
    // Check target exists
    const { rows: t } = await query(
      `SELECT * FROM goal_targets WHERE id = $1 AND tenant_id = $2`,
      [req.params.targetId, tenantId]
    );
    if (!t.length) return notFound(res, 'Target not found');

    let newCurrentValue = current_value ?? t[0].current_value;
    // For task_completion, recompute
    if (t[0].target_type === 'task_completion' && t[0].board_id) {
      newCurrentValue = await computeTargetProgress(t[0], tenantId);
    }

    const { rows } = await query(
      `UPDATE goal_targets SET
         title = COALESCE($3, title),
         current_value = $4,
         target_value = COALESCE($5, target_value),
         unit = COALESCE($6, unit),
         updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2 RETURNING *`,
      [req.params.targetId, tenantId, title ?? null, newCurrentValue,
       target_value ?? null, unit ?? null]
    );
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /goals/:id/targets/:targetId
router.delete('/:id/targets/:targetId', async (req: AuthRequest, res: Response) => {
  const { tenantId } = req.user!;
  try {
    await query(
      `DELETE FROM goal_targets WHERE id = $1 AND tenant_id = $2`,
      [req.params.targetId, tenantId]
    );
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /goals/:id/progress
router.get('/:id/progress', async (req: AuthRequest, res: Response) => {
  const { tenantId } = req.user!;
  try {
    const { rows } = await query(
      `SELECT g.*, json_agg(gt ORDER BY gt.created_at) FILTER (WHERE gt.id IS NOT NULL) AS targets
       FROM goals g
       LEFT JOIN goal_targets gt ON gt.goal_id = g.id
       WHERE g.id = $1 AND g.tenant_id = $2
       GROUP BY g.id`,
      [req.params.id, tenantId]
    );
    if (!rows.length) return notFound(res, 'Goal not found');

    const goal = rows[0];
    const targets = (goal.targets || []) as Array<Record<string, unknown>>;

    const targetProgress = await Promise.all(targets.map(async (t) => {
      const current = await computeTargetProgress(t, tenantId);
      const targetVal = Number(t.target_value) || 1;
      const pct = Math.min(100, Math.max(0, (current / targetVal) * 100));
      return { ...t, current_value: current, progress_pct: Math.round(pct) };
    }));

    const overall = targetProgress.length
      ? targetProgress.reduce((a, b) => a + b.progress_pct, 0) / targetProgress.length
      : 0;

    return ok(res, {
      ...goal,
      targets: targetProgress,
      overall_progress: Math.round(overall),
    });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
