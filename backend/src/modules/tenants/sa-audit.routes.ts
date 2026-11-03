import { Router, Response, Request } from 'express';
import { requireSuperAdmin } from '../../middleware/auth';
import pool from '../../database/db';
import { ok, serverError } from '../../utils/response';

const router = Router();
router.use(requireSuperAdmin);

// GET /api/super-admin/audit?tenant_id=&action=&limit=50&offset=0
router.get('/', async (req: Request, res: Response) => {
  const { limit = '50', offset = '0', action, tenant_id } =
    req.query as Record<string, string>;
  const take = Math.min(parseInt(limit) || 50, 200);

  const filters: string[] = [];
  const params: unknown[] = [];
  let idx = 1;

  if (tenant_id) { filters.push(`al.tenant_id = $${idx++}`); params.push(tenant_id); }
  if (action) { filters.push(`al.action ILIKE $${idx++}`); params.push(`%${action}%`); }

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  params.push(take, parseInt(offset) || 0);

  try {
    const result = await pool.query(`
      SELECT al.*, u.display_name AS actor_name, u.email AS actor_email, t.organisation_name AS tenant_name
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.user_id
      LEFT JOIN tenants t ON t.id = al.tenant_id
      ${whereClause}
      ORDER BY al.created_at DESC
      LIMIT $${idx} OFFSET $${idx + 1}
    `, params);

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM audit_logs al ${whereClause}`,
      params.slice(0, -2)
    );

    return ok(res, { logs: result.rows, total: parseInt(countResult.rows[0].count) });
  } catch (err) {
    console.error('SA audit error:', err);
    return serverError(res);
  }
});

export default router;
