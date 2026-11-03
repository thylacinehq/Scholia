import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, notFound, forbidden, badRequest, serverError } from '../../utils/response';
import { logAuditEvent } from '../audit/workspace-audit.routes';

async function ensureWorkspaceCols() {
  await query(`ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS icon_url TEXT`);
  await query(`ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS welcome_message TEXT`);
  await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT false`);
}
ensureWorkspaceCols().catch(console.error);

const router = Router();
router.use(requireAuth);

// GET /workspaces/me — get current user's workspace
router.get('/me', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT w.*, wm.role AS member_role,
        (SELECT COUNT(*) FROM workspace_members WHERE workspace_id = w.id) AS member_count
      FROM workspaces w
      JOIN workspace_members wm ON wm.workspace_id = w.id AND wm.user_id = $1
      WHERE w.tenant_id = $2
      LIMIT 1
    `, [req.user!.id, req.user!.tenantId]);
    if (!rows.length) return notFound(res, 'Workspace not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /workspaces/:id — update branding
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) {
    return forbidden(res, 'Only admins can update workspace settings');
  }
  const { icon_url, welcome_message, name } = req.body as {
    icon_url?: string; welcome_message?: string; name?: string;
  };
  if (!icon_url && welcome_message === undefined && !name) {
    return badRequest(res, 'Nothing to update');
  }
  try {
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (icon_url !== undefined) { sets.push(`icon_url = $${idx++}`); params.push(icon_url); }
    if (welcome_message !== undefined) { sets.push(`welcome_message = $${idx++}`); params.push(welcome_message); }
    if (name !== undefined) { sets.push(`name = $${idx++}`); params.push(name); }
    params.push(req.params.id, req.user!.tenantId);
    const { rows } = await query(
      `UPDATE workspaces SET ${sets.join(', ')} WHERE id = $${idx++} AND tenant_id = $${idx++} RETURNING *`,
      params
    );
    if (!rows.length) return notFound(res, 'Workspace not found');

    // Audit log
    logAuditEvent(req.user!.tenantId, req.user!.id, 'workspace.settings_changed', 'workspace', req.params.id,
      { changes: { icon_url, welcome_message, name } }, req.ip || undefined);

    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /workspaces/me/onboarding — mark onboarding complete
router.patch('/me/onboarding', async (req: AuthRequest, res: Response) => {
  try {
    await query(`UPDATE users SET onboarding_completed = true WHERE id = $1`, [req.user!.id]);
    return ok(res, { completed: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /workspaces/:id/members
router.get('/:id/members', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT u.id, u.email, u.display_name, u.first_name, u.last_name,
             u.avatar_url, u.status_text, u.status_emoji, u.presence,
             u.timezone, u.role, u.last_active_at, wm.role AS workspace_role
      FROM workspace_members wm
      JOIN users u ON u.id = wm.user_id
      WHERE wm.workspace_id = $1 AND u.tenant_id = $2 AND u.is_active = true
      ORDER BY u.display_name ASC
    `, [req.params.id, req.user!.tenantId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
