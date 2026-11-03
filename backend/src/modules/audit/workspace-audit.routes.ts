import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, forbidden, badRequest, serverError } from '../../utils/response';

// Ensure workspace_audit_log table exists
(async () => {
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS workspace_audit_log (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL,
        actor_id UUID NOT NULL,
        action VARCHAR(50) NOT NULL,
        target_type VARCHAR(30),
        target_id UUID,
        details JSONB,
        ip_address VARCHAR(45),
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
  } catch (err) {
    console.error('Failed to ensure workspace_audit_log table:', err);
  }
})();

// Helper function to log audit events — exported for use by other modules
export async function logAuditEvent(
  tenantId: string,
  actorId: string,
  action: string,
  targetType?: string,
  targetId?: string,
  details?: Record<string, unknown>,
  ipAddress?: string
): Promise<void> {
  try {
    await query(`
      INSERT INTO workspace_audit_log (tenant_id, actor_id, action, target_type, target_id, details, ip_address)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, [
      tenantId,
      actorId,
      action,
      targetType || null,
      targetId || null,
      details ? JSON.stringify(details) : null,
      ipAddress || null,
    ]);
  } catch (err) {
    console.error('Workspace audit log write error:', err);
  }
}

const router = Router();
router.use(requireAuth);

// GET /audit/workspace — list audit events (admin only)
router.get('/workspace', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) return forbidden(res);

  const {
    limit = '50',
    offset = '0',
    action,
    start_date,
    end_date,
  } = req.query as Record<string, string>;

  const take = Math.min(parseInt(limit) || 50, 200);
  const skip = parseInt(offset) || 0;

  const filters: string[] = ['wal.tenant_id = $1'];
  const params: unknown[] = [req.user!.tenantId];
  let idx = 2;

  if (action) {
    filters.push(`wal.action = $${idx++}`);
    params.push(action);
  }
  if (start_date) {
    filters.push(`wal.created_at >= $${idx++}`);
    params.push(start_date);
  }
  if (end_date) {
    filters.push(`wal.created_at <= $${idx++}`);
    params.push(end_date);
  }

  try {
    const whereClause = filters.join(' AND ');

    const [result, total] = await Promise.all([
      query(`
        SELECT wal.*, u.display_name AS actor_name, u.email AS actor_email
        FROM workspace_audit_log wal
        LEFT JOIN users u ON u.id = wal.actor_id
        WHERE ${whereClause}
        ORDER BY wal.created_at DESC
        LIMIT $${idx} OFFSET $${idx + 1}
      `, [...params, take, skip]),
      query(
        `SELECT COUNT(*) FROM workspace_audit_log wal WHERE ${whereClause}`,
        params
      ),
    ]);

    return ok(res, {
      events: result.rows,
      total: parseInt(total.rows[0].count),
      limit: take,
      offset: skip,
    });
  } catch (err) {
    console.error('Workspace audit query error:', err);
    return serverError(res);
  }
});

export default router;
