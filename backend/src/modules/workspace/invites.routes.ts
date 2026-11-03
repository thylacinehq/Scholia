import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, notFound, forbidden, badRequest, serverError } from '../../utils/response';
import crypto from 'crypto';

const router = Router({ mergeParams: true });
router.use(requireAuth);

async function ensureTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS workspace_invites (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      tenant_id UUID NOT NULL,
      token VARCHAR(64) UNIQUE NOT NULL,
      label VARCHAR(100),
      created_by UUID NOT NULL REFERENCES users(id),
      expires_at TIMESTAMPTZ,
      max_uses INT,
      use_count INT NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT now()
    )
  `);
}
ensureTables().catch(console.error);

// GET /api/workspaces/:workspaceId/invites
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT wi.*, u.display_name AS created_by_name
      FROM workspace_invites wi
      JOIN users u ON u.id = wi.created_by
      WHERE wi.workspace_id = $1
        AND wi.tenant_id = $2
        AND wi.is_active = true
      ORDER BY wi.created_at DESC
    `, [req.params.workspaceId, req.user!.tenantId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /api/workspaces/:workspaceId/invites
router.post('/', async (req: AuthRequest, res: Response) => {
  const { label, expiresIn, maxUses } = req.body as {
    label?: string;
    expiresIn?: string; // '1d', '7d', '30d', 'never'
    maxUses?: number;
  };

  if (!['admin', 'owner'].includes(req.user!.role)) {
    return forbidden(res, 'Only admins can create invite links');
  }

  const token = crypto.randomBytes(24).toString('base64url');
  let expiresAt: string | null = null;
  if (expiresIn && expiresIn !== 'never') {
    const days = expiresIn === '1d' ? 1 : expiresIn === '7d' ? 7 : 30;
    const d = new Date();
    d.setDate(d.getDate() + days);
    expiresAt = d.toISOString();
  }

  try {
    const { rows } = await query(`
      INSERT INTO workspace_invites (workspace_id, tenant_id, token, label, created_by, expires_at, max_uses)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [req.params.workspaceId, req.user!.tenantId, token, label || null, req.user!.id, expiresAt, maxUses || null]);
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /api/workspaces/:workspaceId/invites/:inviteId
router.delete('/:inviteId', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) {
    return forbidden(res, 'Only admins can revoke invite links');
  }
  try {
    const { rows } = await query(
      `UPDATE workspace_invites SET is_active = false
       WHERE id = $1 AND workspace_id = $2 AND tenant_id = $3
       RETURNING id`,
      [req.params.inviteId, req.params.workspaceId, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Invite not found');
    return ok(res, { revoked: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;

// Public join endpoint (not on this router — separate)
export async function getInviteInfo(token: string) {
  const { rows } = await query(`
    SELECT wi.id, wi.workspace_id, wi.expires_at, wi.max_uses, wi.use_count,
           w.name AS workspace_name, t.name AS tenant_name, t.slug AS tenant_slug
    FROM workspace_invites wi
    JOIN workspaces w ON w.id = wi.workspace_id
    JOIN tenants t ON t.id = wi.tenant_id
    WHERE wi.token = $1
      AND wi.is_active = true
      AND (wi.expires_at IS NULL OR wi.expires_at > now())
      AND (wi.max_uses IS NULL OR wi.use_count < wi.max_uses)
  `, [token]);
  return rows[0] || null;
}

export async function consumeInvite(token: string, userId: string): Promise<boolean> {
  const invite = await getInviteInfo(token);
  if (!invite) return false;

  // Add to workspace_members if not already
  await query(`
    INSERT INTO workspace_members (workspace_id, user_id, role)
    VALUES ($1, $2, 'member')
    ON CONFLICT DO NOTHING
  `, [invite.workspace_id, userId]);

  // Increment use count
  await query(`UPDATE workspace_invites SET use_count = use_count + 1 WHERE token = $1`, [token]);
  return true;
}
