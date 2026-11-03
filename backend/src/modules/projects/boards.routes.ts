import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';
import { broadcastToTenant } from '../../websocket/ws-server';
import { logAuditEvent } from '../audit/workspace-audit.routes';
import { runLegacyTasksMigration } from './migration';

const router = Router();
router.use(requireAuth);

// Helper: check board visibility for current user
async function canAccessBoard(boardId: string, tenantId: string, userId: string): Promise<boolean> {
  const { rows } = await query(`
    SELECT id FROM boards
    WHERE id = $1 AND tenant_id = $2 AND archived_at IS NULL
      AND (is_private = false OR created_by = $3 OR EXISTS (
        SELECT 1 FROM board_members bm WHERE bm.board_id = boards.id AND bm.user_id = $3
      ))
  `, [boardId, tenantId, userId]);
  return rows.length > 0;
}

// GET /boards/:id — full board detail
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    if (!(await canAccessBoard(req.params.id, req.user!.tenantId, req.user!.id))) {
      return notFound(res, 'Board not found');
    }

    const [boardRes, statusRes, groupRes, fieldRes, viewRes] = await Promise.all([
      query(`SELECT b.*, s.name AS space_name FROM boards b LEFT JOIN spaces s ON s.id = b.space_id
             WHERE b.id = $1 AND b.tenant_id = $2`, [req.params.id, req.user!.tenantId]),
      query(`SELECT * FROM board_statuses WHERE board_id = $1 AND tenant_id = $2 ORDER BY position ASC`,
             [req.params.id, req.user!.tenantId]),
      query(`SELECT * FROM board_groups WHERE board_id = $1 AND tenant_id = $2 ORDER BY position ASC`,
             [req.params.id, req.user!.tenantId]),
      query(`SELECT * FROM custom_fields WHERE scope_id = $1 AND tenant_id = $2 AND archived_at IS NULL ORDER BY position ASC`,
             [req.params.id, req.user!.tenantId]),
      query(`SELECT * FROM board_views WHERE board_id = $1 AND tenant_id = $2
             AND (owner_id IS NULL OR owner_id = $3) ORDER BY position ASC`,
             [req.params.id, req.user!.tenantId, req.user!.id]),
    ]);

    if (!boardRes.rows.length) return notFound(res, 'Board not found');

    return ok(res, {
      ...boardRes.rows[0],
      statuses: statusRes.rows,
      groups: groupRes.rows,
      fields: fieldRes.rows,
      views: viewRes.rows,
    });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /boards — create board
router.post('/', async (req: AuthRequest, res: Response) => {
  const { space_id, folder_id, name, description, icon, is_private, default_view_type, workspace_id } = req.body as {
    space_id: string; folder_id?: string; name: string; description?: string; icon?: string;
    is_private?: boolean; default_view_type?: string; workspace_id?: string;
  };
  if (!space_id || !name?.trim()) return badRequest(res, 'space_id and name are required');

  try {
    const { rows: [maxRow] } = await query(
      `SELECT COALESCE(MAX(position), 0) AS max FROM boards WHERE tenant_id = $1 AND space_id = $2`,
      [req.user!.tenantId, space_id]
    );

    const { rows } = await query(`
      INSERT INTO boards (tenant_id, space_id, folder_id, name, description, icon, is_private,
                          default_view_type, created_by, position)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `, [req.user!.tenantId, space_id, folder_id || null, name.trim(), description || null,
        icon || null, is_private || false, default_view_type || 'table',
        req.user!.id, (maxRow.max as number) + 1000]);

    const boardId = rows[0].id;

    // Seed default statuses
    await query(`
      INSERT INTO board_statuses (tenant_id, board_id, name, category, color, position) VALUES
        ($1, $2, 'To Do', 'not_started', '#64748b', 1000),
        ($1, $2, 'In Progress', 'active', '#6366f1', 2000),
        ($1, $2, 'Done', 'done', '#10b981', 3000)
    `, [req.user!.tenantId, boardId]);

    // Seed default group
    await query(`
      INSERT INTO board_groups (tenant_id, board_id, name, position)
      VALUES ($1, $2, 'Tasks', 1000)
    `, [req.user!.tenantId, boardId]);

    // Seed default views
    await query(`
      INSERT INTO board_views (tenant_id, board_id, name, view_type, is_default, position) VALUES
        ($1, $2, 'Board', 'kanban', true, 1000),
        ($1, $2, 'Table', 'table', false, 2000)
    `, [req.user!.tenantId, boardId]);

    await logAuditEvent(req.user!.tenantId, req.user!.id, 'board.created', 'board', boardId, { name });
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /boards/:id
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows: existing } = await query(
      `SELECT * FROM boards WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, req.user!.tenantId]
    );
    if (!existing.length) return notFound(res, 'Board not found');

    const isAdmin = ['owner','admin'].includes(req.user!.role);
    const isCreator = existing[0].created_by === req.user!.id;
    if (!isAdmin && !isCreator) return forbidden(res, 'Insufficient permissions');

    const { name, description, icon, is_private, default_view_type, sprints_enabled, settings, position } = req.body as Record<string, unknown>;
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (name !== undefined) { sets.push(`name = $${idx++}`); params.push(name); }
    if (description !== undefined) { sets.push(`description = $${idx++}`); params.push(description); }
    if (icon !== undefined) { sets.push(`icon = $${idx++}`); params.push(icon); }
    if (is_private !== undefined) { sets.push(`is_private = $${idx++}`); params.push(is_private); }
    if (default_view_type !== undefined) { sets.push(`default_view_type = $${idx++}`); params.push(default_view_type); }
    if (sprints_enabled !== undefined) { sets.push(`sprints_enabled = $${idx++}`); params.push(sprints_enabled); }
    if (settings !== undefined) { sets.push(`settings = $${idx++}`); params.push(JSON.stringify(settings)); }
    if (position !== undefined) { sets.push(`position = $${idx++}`); params.push(position); }
    if (!sets.length) return badRequest(res, 'No fields to update');
    sets.push('updated_at = NOW()');
    params.push(req.params.id, req.user!.tenantId);
    const { rows } = await query(
      `UPDATE boards SET ${sets.join(', ')} WHERE id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );
    broadcastToTenant(req.user!.tenantId, { type: 'board.updated', payload: rows[0] });
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /boards/:id — archive
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  if (!['owner','admin'].includes(req.user!.role)) return forbidden(res, 'Admin required');
  try {
    const { rows } = await query(
      `UPDATE boards SET archived_at = NOW() WHERE id = $1 AND tenant_id = $2 RETURNING id, name`,
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Board not found');
    await logAuditEvent(req.user!.tenantId, req.user!.id, 'board.archived', 'board', rows[0].id, { name: rows[0].name });
    return ok(res, null, 'Board archived');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ===== STATUSES =====

// POST /boards/:id/statuses
router.post('/:id/statuses', async (req: AuthRequest, res: Response) => {
  const { name, color, category, position } = req.body as { name: string; color?: string; category?: string; position?: number };
  if (!name?.trim()) return badRequest(res, 'name is required');
  try {
    const { rows: [maxRow] } = await query(
      `SELECT COALESCE(MAX(position), 0) AS max FROM board_statuses WHERE board_id = $1`,
      [req.params.id]
    );
    const { rows } = await query(`
      INSERT INTO board_statuses (tenant_id, board_id, name, color, category, position)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [req.user!.tenantId, req.params.id, name.trim(), color || '#6366f1',
        category || 'active', position ?? (maxRow.max as number) + 1000]);
    broadcastToTenant(req.user!.tenantId, { type: 'board.statuses_changed', payload: { boardId: req.params.id } });
    return created(res, rows[0]);
  } catch (err: unknown) {
    if ((err as { code?: string }).code === '23505') return badRequest(res, 'Status name already exists on this board');
    console.error(err);
    return serverError(res);
  }
});

// PATCH /boards/:id/statuses/:statusId
router.patch('/:id/statuses/:statusId', async (req: AuthRequest, res: Response) => {
  const { name, color, category, position } = req.body as Record<string, unknown>;
  try {
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (name !== undefined) { sets.push(`name = $${idx++}`); params.push(name); }
    if (color !== undefined) { sets.push(`color = $${idx++}`); params.push(color); }
    if (category !== undefined) { sets.push(`category = $${idx++}`); params.push(category); }
    if (position !== undefined) { sets.push(`position = $${idx++}`); params.push(position); }
    if (!sets.length) return badRequest(res, 'No fields to update');
    params.push(req.params.statusId, req.params.id, req.user!.tenantId);
    const { rows } = await query(
      `UPDATE board_statuses SET ${sets.join(', ')} WHERE id = $${idx++} AND board_id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );
    if (!rows.length) return notFound(res, 'Status not found');
    broadcastToTenant(req.user!.tenantId, { type: 'board.statuses_changed', payload: { boardId: req.params.id } });
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /boards/:id/statuses/:statusId
router.delete('/:id/statuses/:statusId', async (req: AuthRequest, res: Response) => {
  const { reassign_to } = req.query as { reassign_to?: string };
  if (!reassign_to) return badRequest(res, 'reassign_to is required when deleting a status');
  try {
    await query(`UPDATE tasks SET status_id = $1 WHERE status_id = $2 AND tenant_id = $3`,
      [reassign_to, req.params.statusId, req.user!.tenantId]);
    await query(`DELETE FROM board_statuses WHERE id = $1 AND board_id = $2 AND tenant_id = $3`,
      [req.params.statusId, req.params.id, req.user!.tenantId]);
    broadcastToTenant(req.user!.tenantId, { type: 'board.statuses_changed', payload: { boardId: req.params.id } });
    return ok(res, null, 'Status deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ===== GROUPS =====

// POST /boards/:id/groups
router.post('/:id/groups', async (req: AuthRequest, res: Response) => {
  const { name, color } = req.body as { name: string; color?: string };
  if (!name?.trim()) return badRequest(res, 'name is required');
  try {
    const { rows: [maxRow] } = await query(
      `SELECT COALESCE(MAX(position), 0) AS max FROM board_groups WHERE board_id = $1`,
      [req.params.id]
    );
    const { rows } = await query(`
      INSERT INTO board_groups (tenant_id, board_id, name, color, position)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [req.user!.tenantId, req.params.id, name.trim(), color || null, (maxRow.max as number) + 1000]);
    broadcastToTenant(req.user!.tenantId, { type: 'board.groups_changed', payload: { boardId: req.params.id } });
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /boards/:id/groups/:groupId
router.patch('/:id/groups/:groupId', async (req: AuthRequest, res: Response) => {
  const { name, color, is_collapsed, position } = req.body as Record<string, unknown>;
  try {
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (name !== undefined) { sets.push(`name = $${idx++}`); params.push(name); }
    if (color !== undefined) { sets.push(`color = $${idx++}`); params.push(color); }
    if (is_collapsed !== undefined) { sets.push(`is_collapsed = $${idx++}`); params.push(is_collapsed); }
    if (position !== undefined) { sets.push(`position = $${idx++}`); params.push(position); }
    if (!sets.length) return badRequest(res, 'No fields to update');
    params.push(req.params.groupId, req.params.id, req.user!.tenantId);
    const { rows } = await query(
      `UPDATE board_groups SET ${sets.join(', ')} WHERE id = $${idx++} AND board_id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );
    if (!rows.length) return notFound(res, 'Group not found');
    broadcastToTenant(req.user!.tenantId, { type: 'board.groups_changed', payload: { boardId: req.params.id } });
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /boards/:id/groups/:groupId
router.delete('/:id/groups/:groupId', async (req: AuthRequest, res: Response) => {
  try {
    await query(`DELETE FROM board_groups WHERE id = $1 AND board_id = $2 AND tenant_id = $3`,
      [req.params.groupId, req.params.id, req.user!.tenantId]);
    broadcastToTenant(req.user!.tenantId, { type: 'board.groups_changed', payload: { boardId: req.params.id } });
    return ok(res, null, 'Group deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ===== VIEWS =====

// GET /boards/:id/views
router.get('/:id/views', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT * FROM board_views
      WHERE board_id = $1 AND tenant_id = $2
        AND (owner_id IS NULL OR owner_id = $3)
      ORDER BY position ASC
    `, [req.params.id, req.user!.tenantId, req.user!.id]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /boards/:id/views
router.post('/:id/views', async (req: AuthRequest, res: Response) => {
  const { name, view_type, config, is_shared } = req.body as {
    name: string; view_type: string; config?: Record<string, unknown>; is_shared?: boolean;
  };
  if (!name?.trim() || !view_type) return badRequest(res, 'name and view_type are required');
  try {
    const { rows: [maxRow] } = await query(
      `SELECT COALESCE(MAX(position), 0) AS max FROM board_views WHERE board_id = $1`,
      [req.params.id]
    );
    const ownerId = is_shared && ['owner','admin'].includes(req.user!.role) ? null : req.user!.id;
    const { rows } = await query(`
      INSERT INTO board_views (tenant_id, board_id, name, view_type, owner_id, config, position)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [req.user!.tenantId, req.params.id, name.trim(), view_type, ownerId,
        JSON.stringify(config || {}), (maxRow.max as number) + 1000]);
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /views/:viewId
router.patch('/views/:viewId', async (req: AuthRequest, res: Response) => {
  const { name, config, is_default, position } = req.body as Record<string, unknown>;
  try {
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (name !== undefined) { sets.push(`name = $${idx++}`); params.push(name); }
    if (config !== undefined) { sets.push(`config = $${idx++}`); params.push(JSON.stringify(config)); }
    if (is_default !== undefined) { sets.push(`is_default = $${idx++}`); params.push(is_default); }
    if (position !== undefined) { sets.push(`position = $${idx++}`); params.push(position); }
    sets.push('updated_at = NOW()');
    params.push(req.params.viewId, req.user!.tenantId);
    const { rows } = await query(
      `UPDATE board_views SET ${sets.join(', ')} WHERE id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );
    if (!rows.length) return notFound(res, 'View not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /views/:viewId
router.delete('/views/:viewId', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `DELETE FROM board_views WHERE id = $1 AND tenant_id = $2 AND (owner_id = $3 OR $4 = ANY(ARRAY['owner','admin']))  RETURNING id`,
      [req.params.viewId, req.user!.tenantId, req.user!.id, req.user!.role]
    );
    if (!rows.length) return notFound(res, 'View not found');
    return ok(res, null, 'View deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ===== MIGRATION TRIGGER =====

// POST /boards/migrate — trigger legacy tasks migration for current workspace
router.post('/migrate', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.body as { workspace_id: string };
  if (!workspace_id) return badRequest(res, 'workspace_id is required');
  try {
    const result = await runLegacyTasksMigration(req.user!.tenantId, workspace_id, req.user!.id);
    return ok(res, result, result.migrated > 0 ? `Migrated ${result.migrated} tasks` : 'Already migrated');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /boards/:id/duplicate
router.post('/:id/duplicate', async (req: AuthRequest, res: Response) => {
  const { name, withTasks = false } = req.body as { name?: string; withTasks?: boolean };
  try {
    if (!(await canAccessBoard(req.params.id, req.user!.tenantId, req.user!.id))) {
      return notFound(res, 'Board not found');
    }

    // Fetch source board + all structure
    const [boardRes, statusRes, groupRes, fieldRes, viewRes, autoRes] = await Promise.all([
      query(`SELECT * FROM boards WHERE id = $1 AND tenant_id = $2`, [req.params.id, req.user!.tenantId]),
      query(`SELECT * FROM board_statuses WHERE board_id = $1 AND tenant_id = $2 ORDER BY position ASC`, [req.params.id, req.user!.tenantId]),
      query(`SELECT * FROM board_groups WHERE board_id = $1 AND tenant_id = $2 ORDER BY position ASC`, [req.params.id, req.user!.tenantId]),
      query(`SELECT * FROM custom_fields WHERE scope_id = $1 AND tenant_id = $2 AND archived_at IS NULL ORDER BY position ASC`, [req.params.id, req.user!.tenantId]),
      query(`SELECT * FROM board_views WHERE board_id = $1 AND tenant_id = $2 AND owner_id IS NULL ORDER BY position ASC`, [req.params.id, req.user!.tenantId]),
      query(`SELECT * FROM automations WHERE tenant_id = $1 AND scope_board_id = $2`, [req.user!.tenantId, req.params.id]),
    ]);

    if (!boardRes.rows.length) return notFound(res, 'Board not found');
    const src = boardRes.rows[0] as Record<string, unknown>;

    // Create new board
    const { rows: [maxPos] } = await query(
      `SELECT COALESCE(MAX(position), 0) AS max FROM boards WHERE tenant_id = $1 AND space_id = $2`,
      [req.user!.tenantId, src.space_id]
    );
    const newName = name?.trim() || `${src.name} (copy)`;
    const { rows: [newBoard] } = await query(`
      INSERT INTO boards (tenant_id, space_id, folder_id, name, description, icon, is_private,
                          default_view_type, sprints_enabled, created_by, position)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `, [req.user!.tenantId, src.space_id, src.folder_id, newName, src.description,
        src.icon, src.is_private, src.default_view_type, src.sprints_enabled,
        req.user!.id, (maxPos.max as number) + 1000]);

    const newBoardId = newBoard.id as string;

    // Copy statuses — track old→new ID mapping for task copy
    const statusMap: Record<string, string> = {};
    for (const s of statusRes.rows) {
      const { rows: [ns] } = await query(`
        INSERT INTO board_statuses (tenant_id, board_id, name, color, category, position)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
      `, [req.user!.tenantId, newBoardId, s.name, s.color, s.category, s.position]);
      statusMap[s.id as string] = ns.id as string;
    }

    // Copy groups — track old→new ID mapping for task copy
    const groupMap: Record<string, string> = {};
    for (const g of groupRes.rows) {
      const { rows: [ng] } = await query(`
        INSERT INTO board_groups (tenant_id, board_id, name, color, position)
        VALUES ($1, $2, $3, $4, $5) RETURNING id
      `, [req.user!.tenantId, newBoardId, g.name, g.color, g.position]);
      groupMap[g.id as string] = ng.id as string;
    }

    // Copy custom fields
    for (const f of fieldRes.rows) {
      await query(`
        INSERT INTO custom_fields (tenant_id, scope_type, scope_id, name, field_type, config, position)
        VALUES ($1, 'board', $2, $3, $4, $5, $6)
      `, [req.user!.tenantId, newBoardId, f.name, f.field_type, JSON.stringify(f.config || {}), f.position]);
    }

    // Copy shared views (owner_id IS NULL = shared)
    for (const v of viewRes.rows) {
      await query(`
        INSERT INTO board_views (tenant_id, board_id, name, view_type, is_default, config, position)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [req.user!.tenantId, newBoardId, v.name, v.view_type, v.is_default,
          JSON.stringify(v.config || {}), v.position]);
    }

    // Copy automations (re-scoped to new board)
    for (const a of autoRes.rows) {
      await query(`
        INSERT INTO automations (tenant_id, name, trigger_type, trigger_config, conditions,
                                 actions, action_config, scope_board_id, is_enabled)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false)
      `, [req.user!.tenantId, a.name, a.trigger_type,
          JSON.stringify(a.trigger_config || {}), JSON.stringify(a.conditions || []),
          JSON.stringify(a.actions || []), JSON.stringify(a.action_config || {}), newBoardId]);
    }

    // Optionally copy tasks (top-level only, no subtasks/comments/time)
    let tasksCopied = 0;
    if (withTasks) {
      const { rows: tasks } = await query(`
        SELECT * FROM tasks
        WHERE board_id = $1 AND tenant_id = $2 AND archived_at IS NULL AND parent_task_id IS NULL
        ORDER BY position ASC
      `, [req.params.id, req.user!.tenantId]);

      for (const t of tasks) {
        const newGroupId = groupMap[t.group_id as string] || null;
        const newStatusId = statusMap[t.status_id as string] || null;
        await query(`
          INSERT INTO tasks (tenant_id, board_id, group_id, status_id, title, description,
                             priority, due_date, start_date, time_estimate_minutes,
                             sprint_points, is_milestone, position, created_by_v2)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        `, [req.user!.tenantId, newBoardId, newGroupId, newStatusId,
            t.title, t.description, t.priority, t.due_date, t.start_date,
            t.time_estimate_minutes, t.sprint_points, t.is_milestone,
            t.position, req.user!.id]);
        tasksCopied++;
      }
    }

    await logAuditEvent(req.user!.tenantId, req.user!.id, 'board.duplicated', 'board', newBoardId,
      { source_board_id: req.params.id, name: newName, tasks_copied: tasksCopied });

    broadcastToTenant(req.user!.tenantId, { type: 'board.created', payload: { boardId: newBoardId } });

    return created(res, { ...newBoard, tasksCopied });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /boards/:id/export
router.get('/:id/export', async (req: AuthRequest, res: Response) => {
  const { format = 'json' } = req.query as { format?: string };
  try {
    if (!(await canAccessBoard(req.params.id, req.user!.tenantId, req.user!.id))) {
      return notFound(res, 'Board not found');
    }

    const { rows: tasks } = await query(`
      SELECT t.*,
        json_agg(DISTINCT jsonb_build_object('user_id', ta.user_id, 'display_name', u.display_name)) FILTER (WHERE ta.user_id IS NOT NULL) AS assignees,
        bs.name AS status_name, bs.category AS status_category,
        bg.name AS group_name
      FROM tasks t
      LEFT JOIN task_assignees ta ON ta.task_id = t.id
      LEFT JOIN users u ON u.id = ta.user_id
      LEFT JOIN board_statuses bs ON bs.id = t.status_id
      LEFT JOIN board_groups bg ON bg.id = t.group_id
      WHERE t.board_id = $1 AND t.tenant_id = $2 AND t.archived_at IS NULL
      GROUP BY t.id, bs.name, bs.category, bg.name
      ORDER BY t.position ASC
    `, [req.params.id, req.user!.tenantId]);

    await logAuditEvent(req.user!.tenantId, req.user!.id, 'export.requested', 'board', req.params.id, { format });

    if (format === 'csv') {
      const cols = ['id','title','description','status_name','priority','due_date','created_at'];
      const header = cols.join(',');
      const csvRows = tasks.map(t =>
        cols.map(c => {
          const v = (t as Record<string, unknown>)[c];
          if (v == null) return '';
          const s = String(v);
          return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g,'""')}"` : s;
        }).join(',')
      );
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="board-${req.params.id}.csv"`);
      return res.send([header, ...csvRows].join('\n'));
    }

    return ok(res, tasks);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
