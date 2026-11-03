import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';
import { logAuditEvent } from '../audit/workspace-audit.routes';

const router = Router();
router.use(requireAuth);

// GET /spaces — list spaces with folders + boards tree
router.get('/', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as Record<string, string>;
  if (!workspace_id) return badRequest(res, 'workspace_id is required');

  try {
    const { rows: spaces } = await query(`
      SELECT s.*
      FROM spaces s
      WHERE s.tenant_id = $1 AND s.workspace_id = $2
        AND s.archived_at IS NULL
        AND (s.is_private = false OR EXISTS (
          SELECT 1 FROM space_members sm WHERE sm.space_id = s.id AND sm.user_id = $3
        ))
      ORDER BY s.position ASC
    `, [req.user!.tenantId, workspace_id, req.user!.id]);

    for (const space of spaces) {
      const { rows: folders } = await query(`
        SELECT * FROM folders
        WHERE space_id = $1 AND tenant_id = $2 AND archived_at IS NULL
        ORDER BY position ASC
      `, [space.id, req.user!.tenantId]);

      const { rows: boards } = await query(`
        SELECT b.*
        FROM boards b
        WHERE b.space_id = $1 AND b.tenant_id = $2 AND b.archived_at IS NULL
          AND (b.is_private = false OR b.created_by = $3 OR EXISTS (
            SELECT 1 FROM board_members bm WHERE bm.board_id = b.id AND bm.user_id = $3
          ))
        ORDER BY b.position ASC
      `, [space.id, req.user!.tenantId, req.user!.id]);

      space.folders = folders;
      space.boards = boards;
    }

    return ok(res, spaces);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /spaces — create space
router.post('/', async (req: AuthRequest, res: Response) => {
  const { workspace_id, name, icon, color, is_private } = req.body as {
    workspace_id: string; name: string; icon?: string; color?: string; is_private?: boolean;
  };
  if (!workspace_id || !name?.trim()) return badRequest(res, 'workspace_id and name are required');
  if (!['owner','admin'].includes(req.user!.role)) return forbidden(res, 'Admin required');

  try {
    const { rows: [maxRow] } = await query(
      `SELECT COALESCE(MAX(position), 0) AS max FROM spaces WHERE tenant_id = $1 AND workspace_id = $2`,
      [req.user!.tenantId, workspace_id]
    );
    const { rows } = await query(`
      INSERT INTO spaces (tenant_id, workspace_id, name, icon, color, is_private, position)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [req.user!.tenantId, workspace_id, name.trim(), icon || null, color || null,
        is_private || false, (maxRow.max as number) + 1000]);

    await logAuditEvent(req.user!.tenantId, req.user!.id, 'space.created', 'space', rows[0].id, { name });
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /spaces/:id
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  if (!['owner','admin'].includes(req.user!.role)) return forbidden(res, 'Admin required');
  const { name, icon, color, is_private, position } = req.body as Record<string, unknown>;

  try {
    const { rows: existing } = await query(
      `SELECT * FROM spaces WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, req.user!.tenantId]
    );
    if (!existing.length) return notFound(res, 'Space not found');

    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (name !== undefined) { sets.push(`name = $${idx++}`); params.push(name); }
    if (icon !== undefined) { sets.push(`icon = $${idx++}`); params.push(icon); }
    if (color !== undefined) { sets.push(`color = $${idx++}`); params.push(color); }
    if (is_private !== undefined) { sets.push(`is_private = $${idx++}`); params.push(is_private); }
    if (position !== undefined) { sets.push(`position = $${idx++}`); params.push(position); }
    if (!sets.length) return badRequest(res, 'No fields to update');
    sets.push('updated_at = NOW()');
    params.push(req.params.id, req.user!.tenantId);

    const { rows } = await query(
      `UPDATE spaces SET ${sets.join(', ')} WHERE id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /spaces/:id — archive
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  if (!['owner','admin'].includes(req.user!.role)) return forbidden(res, 'Admin required');
  try {
    const { rows } = await query(
      `UPDATE spaces SET archived_at = NOW() WHERE id = $1 AND tenant_id = $2 RETURNING id`,
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Space not found');
    return ok(res, null, 'Space archived');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /spaces/:id/members
router.post('/:id/members', async (req: AuthRequest, res: Response) => {
  if (!['owner','admin'].includes(req.user!.role)) return forbidden(res, 'Admin required');
  const { user_id, role = 'member' } = req.body as { user_id: string; role?: string };
  if (!user_id) return badRequest(res, 'user_id is required');
  try {
    await query(
      `INSERT INTO space_members (space_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT (space_id, user_id) DO UPDATE SET role = $3`,
      [req.params.id, user_id, role]
    );
    return ok(res, null, 'Member added');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /spaces/:id/members/:userId
router.delete('/:id/members/:userId', async (req: AuthRequest, res: Response) => {
  if (!['owner','admin'].includes(req.user!.role)) return forbidden(res, 'Admin required');
  try {
    await query(`DELETE FROM space_members WHERE space_id = $1 AND user_id = $2`, [req.params.id, req.params.userId]);
    return ok(res, null, 'Member removed');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /folders — create folder
router.post('/folders', async (req: AuthRequest, res: Response) => {
  const { space_id, name } = req.body as { space_id: string; name: string };
  if (!space_id || !name?.trim()) return badRequest(res, 'space_id and name are required');
  try {
    const { rows: [maxRow] } = await query(
      `SELECT COALESCE(MAX(position), 0) AS max FROM folders WHERE space_id = $1`,
      [space_id]
    );
    const { rows } = await query(`
      INSERT INTO folders (tenant_id, space_id, name, position)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [req.user!.tenantId, space_id, name.trim(), (maxRow.max as number) + 1000]);
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /folders/:id
router.patch('/folders/:id', async (req: AuthRequest, res: Response) => {
  const { name, position } = req.body as { name?: string; position?: number };
  try {
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (name !== undefined) { sets.push(`name = $${idx++}`); params.push(name); }
    if (position !== undefined) { sets.push(`position = $${idx++}`); params.push(position); }
    sets.push('updated_at = NOW()');
    params.push(req.params.id, req.user!.tenantId);
    const { rows } = await query(
      `UPDATE folders SET ${sets.join(', ')} WHERE id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );
    if (!rows.length) return notFound(res, 'Folder not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /folders/:id
router.delete('/folders/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `UPDATE folders SET archived_at = NOW() WHERE id = $1 AND tenant_id = $2 RETURNING id`,
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Folder not found');
    return ok(res, null, 'Folder archived');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
