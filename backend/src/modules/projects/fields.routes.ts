import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';
import { broadcastToTenant } from '../../websocket/ws-server';
import { processPMAutomations } from './automations-v2';

const router = Router();
router.use(requireAuth);

const VALID_TYPES = [
  'text','long_text','number','currency','dropdown','labels','date',
  'person','checkbox','rating','progress','url','email','phone',
  'formula','relationship',
];

// GET /boards/:boardId/fields — effective fields (board + space-scoped)
router.get('/boards/:boardId/fields', async (req: AuthRequest, res: Response) => {
  try {
    const { rows: boardRow } = await query(
      `SELECT space_id FROM boards WHERE id = $1 AND tenant_id = $2`,
      [req.params.boardId, req.user!.tenantId]
    );
    if (!boardRow.length) return notFound(res, 'Board not found');
    const spaceId = boardRow[0].space_id;

    const { rows } = await query(`
      SELECT * FROM custom_fields
      WHERE tenant_id = $1 AND archived_at IS NULL
        AND (
          (scope_type = 'board' AND scope_id = $2)
          OR (scope_type = 'space' AND scope_id = $3)
        )
      ORDER BY scope_type DESC, position ASC
    `, [req.user!.tenantId, req.params.boardId, spaceId]);

    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /fields — create custom field
router.post('/', async (req: AuthRequest, res: Response) => {
  const { scope_type, scope_id, name, field_type, config, is_required } = req.body as {
    scope_type: string; scope_id: string; name: string; field_type: string;
    config?: Record<string, unknown>; is_required?: boolean;
  };

  if (!scope_type || !scope_id || !name?.trim() || !field_type) {
    return badRequest(res, 'scope_type, scope_id, name, and field_type are required');
  }
  if (!VALID_TYPES.includes(field_type)) return badRequest(res, `Invalid field_type: ${field_type}`);
  if (!['board','space'].includes(scope_type)) return badRequest(res, 'scope_type must be board or space');

  const isAdmin = ['owner','admin'].includes(req.user!.role);
  if (!isAdmin) return forbidden(res, 'Admin required to create fields');

  try {
    const { rows: [maxRow] } = await query(
      `SELECT COALESCE(MAX(position), 0) AS max FROM custom_fields WHERE scope_id = $1 AND tenant_id = $2`,
      [scope_id, req.user!.tenantId]
    );
    const { rows } = await query(`
      INSERT INTO custom_fields (tenant_id, scope_type, scope_id, name, field_type, config, is_required, position, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [req.user!.tenantId, scope_type, scope_id, name.trim(), field_type,
        JSON.stringify(config || {}), is_required || false,
        (maxRow.max as number) + 1000, req.user!.id]);

    broadcastToTenant(req.user!.tenantId, { type: 'board.fields_changed', payload: { scopeId: scope_id } });
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /fields/:id — update config / rename
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  if (!['owner','admin'].includes(req.user!.role)) return forbidden(res, 'Admin required');
  const { name, config, is_required, position } = req.body as Record<string, unknown>;
  try {
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (name !== undefined) { sets.push(`name = $${idx++}`); params.push(name); }
    if (config !== undefined) { sets.push(`config = $${idx++}`); params.push(JSON.stringify(config)); }
    if (is_required !== undefined) { sets.push(`is_required = $${idx++}`); params.push(is_required); }
    if (position !== undefined) { sets.push(`position = $${idx++}`); params.push(position); }
    if (!sets.length) return badRequest(res, 'No fields to update');
    sets.push('updated_at = NOW()');
    params.push(req.params.id, req.user!.tenantId);
    const { rows } = await query(
      `UPDATE custom_fields SET ${sets.join(', ')} WHERE id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );
    if (!rows.length) return notFound(res, 'Field not found');
    broadcastToTenant(req.user!.tenantId, { type: 'board.fields_changed', payload: { fieldId: req.params.id } });
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /fields/:id — archive (values retained)
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  if (!['owner','admin'].includes(req.user!.role)) return forbidden(res, 'Admin required');
  try {
    const { rows } = await query(
      `UPDATE custom_fields SET archived_at = NOW() WHERE id = $1 AND tenant_id = $2 RETURNING id, scope_id`,
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Field not found');
    broadcastToTenant(req.user!.tenantId, { type: 'board.fields_changed', payload: { fieldId: req.params.id } });
    return ok(res, null, 'Field archived');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PUT /tasks/:taskId/fields/:fieldId — set field value
router.put('/tasks/:taskId/fields/:fieldId', async (req: AuthRequest, res: Response) => {
  const { value } = req.body as { value: unknown };
  try {
    // Verify task belongs to tenant
    const { rows: taskRows } = await query(
      `SELECT id, board_id FROM tasks WHERE id = $1 AND tenant_id = $2`,
      [req.params.taskId, req.user!.tenantId]
    );
    if (!taskRows.length) return notFound(res, 'Task not found');

    // Verify field exists and is not archived
    const { rows: fieldRows } = await query(
      `SELECT * FROM custom_fields WHERE id = $1 AND tenant_id = $2 AND archived_at IS NULL`,
      [req.params.fieldId, req.user!.tenantId]
    );
    if (!fieldRows.length) return notFound(res, 'Field not found');

    const field = fieldRows[0];

    // Basic type validation
    if (field.is_required && (value === null || value === undefined || value === '')) {
      return badRequest(res, `Field "${field.name}" is required`);
    }

    const { rows } = await query(`
      INSERT INTO field_values (task_id, field_id, tenant_id, value, updated_by, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (task_id, field_id) DO UPDATE SET value = $4, updated_by = $5, updated_at = NOW()
      RETURNING *
    `, [req.params.taskId, req.params.fieldId, req.user!.tenantId,
        value !== undefined ? JSON.stringify(value) : null, req.user!.id]);

    broadcastToTenant(req.user!.tenantId, {
      type: 'task.field_changed',
      payload: { taskId: req.params.taskId, fieldId: req.params.fieldId, value, actorId: req.user!.id },
    });

    // Fire PM automations (fire-and-forget)
    processPMAutomations(req.user!.tenantId, 'task_field_changed', {
      boardId: taskRows[0].board_id as string,
      task: { id: req.params.taskId, board_id: taskRows[0].board_id } as Record<string, unknown>,
      fieldId: req.params.fieldId,
      fieldValue: value,
      actorId: req.user!.id,
    }).catch(console.error);

    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
