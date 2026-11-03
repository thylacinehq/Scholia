import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

// GET /templates?workspace_id= — list templates (global + tenant's own)
router.get('/templates', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as { workspace_id?: string };
  try {
    const { rows } = await query(`
      SELECT bt.*, u.display_name AS created_by_name
      FROM board_templates bt
      LEFT JOIN users u ON u.id = bt.created_by
      WHERE bt.is_global = true
        OR (bt.tenant_id = $1 ${workspace_id ? 'AND bt.workspace_id = $2' : ''})
      ORDER BY bt.is_global DESC, bt.created_at DESC
    `, workspace_id ? [req.user!.tenantId, workspace_id] : [req.user!.tenantId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /boards/:boardId/save-as-template — snapshot current board structure
router.post('/boards/:boardId/save-as-template', async (req: AuthRequest, res: Response) => {
  const { name, description, include_sample_tasks = false } = req.body as {
    name?: string; description?: string; include_sample_tasks?: boolean;
  };

  try {
    // Fetch board
    const { rows: boardRows } = await query(
      `SELECT b.*, s.workspace_id FROM boards b JOIN spaces s ON s.id = b.space_id WHERE b.id = $1 AND b.tenant_id = $2`,
      [req.params.boardId, req.user!.tenantId]
    );
    if (!boardRows.length) return notFound(res, 'Board not found');
    const board = boardRows[0];

    // Fetch structure
    const [statusRes, groupRes, fieldRes, viewRes] = await Promise.all([
      query(`SELECT * FROM board_statuses WHERE board_id = $1 ORDER BY position ASC`, [req.params.boardId]),
      query(`SELECT * FROM board_groups WHERE board_id = $1 ORDER BY position ASC`, [req.params.boardId]),
      query(`SELECT * FROM custom_fields WHERE scope_type = 'board' AND scope_id = $1 AND archived_at IS NULL ORDER BY position ASC`, [req.params.boardId]),
      query(`SELECT * FROM board_views WHERE board_id = $1 ORDER BY position ASC`, [req.params.boardId]),
    ]);

    let sampleTasks: unknown[] = [];
    if (include_sample_tasks) {
      const { rows: taskRows } = await query(
        `SELECT id, title, description, priority, status_id, group_id FROM tasks WHERE board_id = $1 AND archived_at IS NULL ORDER BY position ASC LIMIT 20`,
        [req.params.boardId]
      );
      sampleTasks = taskRows;
    }

    const snapshot = {
      board_name: board.name,
      board_icon: board.icon,
      board_description: board.description,
      statuses: statusRes.rows,
      groups: groupRes.rows,
      fields: fieldRes.rows,
      views: viewRes.rows,
      sample_tasks: sampleTasks,
    };

    const templateName = name?.trim() || `${board.name} Template`;

    const { rows } = await query(`
      INSERT INTO board_templates (tenant_id, workspace_id, name, description, snapshot, created_by)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [req.user!.tenantId, board.workspace_id, templateName, description || null,
        JSON.stringify(snapshot), req.user!.id]);

    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /templates/:id/apply — instantiate a board from template
router.post('/templates/:id/apply', async (req: AuthRequest, res: Response) => {
  const { space_id, name } = req.body as { space_id: string; name?: string };
  if (!space_id) return badRequest(res, 'space_id is required');

  try {
    // Fetch template
    const { rows: tplRows } = await query(`
      SELECT * FROM board_templates
      WHERE id = $1 AND (is_global = true OR tenant_id = $2)
    `, [req.params.id, req.user!.tenantId]);
    if (!tplRows.length) return notFound(res, 'Template not found');
    const tpl = tplRows[0];

    // Verify space belongs to tenant
    const { rows: spaceRows } = await query(
      `SELECT id FROM spaces WHERE id = $1 AND tenant_id = $2`,
      [space_id, req.user!.tenantId]
    );
    if (!spaceRows.length) return notFound(res, 'Space not found');

    const snapshot = tpl.snapshot as {
      board_name?: string;
      board_icon?: string;
      board_description?: string;
      statuses?: Array<Record<string, unknown>>;
      groups?: Array<Record<string, unknown>>;
      fields?: Array<Record<string, unknown>>;
      views?: Array<Record<string, unknown>>;
      sample_tasks?: Array<Record<string, unknown>>;
    };

    const boardName = name?.trim() || snapshot.board_name || 'New Board';

    // Create new board
    const { rows: boardRows } = await query(`
      INSERT INTO boards (tenant_id, space_id, name, icon, description, created_by)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [req.user!.tenantId, space_id, boardName, snapshot.board_icon || null,
        snapshot.board_description || null, req.user!.id]);
    const newBoard = boardRows[0];

    // Map old IDs to new IDs for cross-referencing
    const statusIdMap = new Map<string, string>();
    const groupIdMap = new Map<string, string>();
    const fieldIdMap = new Map<string, string>();

    // Create statuses
    for (const s of snapshot.statuses || []) {
      const { rows } = await query(`
        INSERT INTO board_statuses (tenant_id, board_id, name, color, category, position)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
      `, [req.user!.tenantId, newBoard.id, s.name, s.color || '#6366f1',
          s.category || 'active', s.position || 1000]);
      statusIdMap.set(String(s.id), rows[0].id);
    }

    // Create groups
    for (const g of snapshot.groups || []) {
      const { rows } = await query(`
        INSERT INTO board_groups (tenant_id, board_id, name, color, position)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
      `, [req.user!.tenantId, newBoard.id, g.name, g.color || null, g.position || 1000]);
      groupIdMap.set(String(g.id), rows[0].id);
    }

    // Create fields
    for (const f of snapshot.fields || []) {
      const { rows } = await query(`
        INSERT INTO custom_fields (tenant_id, scope_type, scope_id, name, field_type, config, is_required, position, created_by)
        VALUES ($1, 'board', $2, $3, $4, $5, $6, $7, $8)
        RETURNING id
      `, [req.user!.tenantId, newBoard.id, f.name, f.field_type, JSON.stringify(f.config || {}),
          f.is_required || false, f.position || 1000, req.user!.id]);
      fieldIdMap.set(String(f.id), rows[0].id);
    }

    // Create views
    for (const v of snapshot.views || []) {
      await query(`
        INSERT INTO board_views (tenant_id, board_id, name, view_type, is_default, config, position)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [req.user!.tenantId, newBoard.id, v.name, v.view_type || 'table',
          v.is_default || false, JSON.stringify(v.config || {}), v.position || 1000]);
    }

    // Create sample tasks if any
    for (const t of snapshot.sample_tasks || []) {
      const newStatusId = t.status_id ? (statusIdMap.get(String(t.status_id)) || null) : null;
      const newGroupId = t.group_id ? (groupIdMap.get(String(t.group_id)) || null) : null;
      await query(`
        INSERT INTO tasks (tenant_id, board_id, group_id, status_id, title, description, priority, position, created_by, created_by_v2)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 1000, $8, $8)
      `, [req.user!.tenantId, newBoard.id, newGroupId, newStatusId,
          t.title || 'Sample Task', t.description || null, t.priority || 'normal', req.user!.id]);
    }

    return created(res, {
      ...newBoard,
      _applied_template: tpl.name,
    });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /templates/:id
router.delete('/templates/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT id, created_by, is_global FROM board_templates WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Template not found');
    const tpl = rows[0];

    // Only creator or admin can delete; global templates require admin
    const isAdmin = ['owner', 'admin'].includes(req.user!.role);
    if (!isAdmin && tpl.created_by !== req.user!.id) {
      return forbidden(res, 'Only the creator or an admin can delete this template');
    }
    if (tpl.is_global && !isAdmin) {
      return forbidden(res, 'Admin required to delete global templates');
    }

    await query(`DELETE FROM board_templates WHERE id = $1`, [req.params.id]);
    return ok(res, null, 'Template deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
