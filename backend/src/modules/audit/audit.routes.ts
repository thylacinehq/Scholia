import { Router, Response } from 'express';
import { requireAuth } from '../../middleware/auth';
import pool from '../../database/db';
import { ok, forbidden, serverError } from '../../utils/response';
import { AuthRequest } from '../../types';

const router = Router();
router.use(requireAuth);

// GET /api/audit?limit=50&offset=0&action=&userId=
router.get('/', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) return forbidden(res);

  const { limit = '50', offset = '0', action, user_id, resource_type } =
    req.query as Record<string, string>;
  const tenantId = req.user!.tenantId;
  const take = Math.min(parseInt(limit) || 50, 200);

  const filters: string[] = ['al.tenant_id = $1'];
  const params: unknown[] = [tenantId];
  let idx = 2;

  if (action) { filters.push(`al.action ILIKE $${idx++}`); params.push(`%${action}%`); }
  if (user_id) { filters.push(`al.user_id = $${idx++}`); params.push(user_id); }
  if (resource_type) { filters.push(`al.resource_type = $${idx++}`); params.push(resource_type); }

  params.push(take, parseInt(offset) || 0);

  try {
    const result = await pool.query(`
      SELECT al.*, u.display_name AS actor_name, u.email AS actor_email
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.user_id
      WHERE ${filters.join(' AND ')}
      ORDER BY al.created_at DESC
      LIMIT $${idx} OFFSET $${idx + 1}
    `, params);

    const total = await pool.query(
      `SELECT COUNT(*) FROM audit_logs al WHERE ${filters.slice(0, -0).join(' AND ')}`,
      params.slice(0, -2)
    );

    return ok(res, { logs: result.rows, total: parseInt(total.rows[0].count) });
  } catch (err) {
    console.error('Audit log error:', err);
    return serverError(res);
  }
});

// POST /api/audit — internal logging helper (called by other routes)
export async function logAudit(
  tenantId: string,
  userId: string | null,
  action: string,
  resourceType?: string,
  resourceId?: string,
  details?: Record<string, unknown>,
  ipAddress?: string
) {
  try {
    await pool.query(
      `INSERT INTO audit_logs (tenant_id, user_id, action, resource_type, resource_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [tenantId, userId, action, resourceType || null, resourceId || null,
       details ? JSON.stringify(details) : '{}', ipAddress || null]
    );
  } catch (err) {
    console.error('Audit log write error:', err);
  }
}

export default router;
