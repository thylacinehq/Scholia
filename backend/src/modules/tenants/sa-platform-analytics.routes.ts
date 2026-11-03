import { Router, Response, Request } from 'express';
import { requireSuperAdmin } from '../../middleware/auth';
import pool from '../../database/db';
import { ok, serverError } from '../../utils/response';

const router = Router();
router.use(requireSuperAdmin);

// GET /api/super-admin/platform-analytics — platform-wide stats
router.get('/', async (_req: Request, res: Response) => {
  try {
    const [tenants, users, messages, activeTenants, growth, topTenants, planDist, msgTrend] = await Promise.all([
      pool.query(`SELECT COUNT(*) AS total,
                  COUNT(*) FILTER (WHERE status = 'active') AS active,
                  COUNT(*) FILTER (WHERE status = 'suspended') AS suspended,
                  COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days') AS new_30d
                  FROM tenants`),

      pool.query(`SELECT COUNT(*) AS total,
                  COUNT(*) FILTER (WHERE is_active = true) AS active,
                  COUNT(*) FILTER (WHERE last_active_at >= NOW() - INTERVAL '1 day') AS active_today,
                  COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days') AS new_30d
                  FROM users`),

      pool.query(`SELECT COUNT(*) AS total,
                  COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE) AS today,
                  COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') AS week
                  FROM messages WHERE is_deleted = false`),

      // Tenants with activity in the last 7 days
      pool.query(`SELECT COUNT(DISTINCT tenant_id) AS count
                  FROM messages WHERE created_at >= NOW() - INTERVAL '7 days'`),

      // Tenant growth (last 30 days)
      pool.query(`SELECT DATE(created_at) AS date, COUNT(*) AS count
                  FROM tenants
                  WHERE created_at >= NOW() - INTERVAL '30 days'
                  GROUP BY DATE(created_at)
                  ORDER BY date ASC`),

      // Top tenants by message volume
      pool.query(`SELECT t.id, t.organisation_name, t.plan, t.status,
                  COUNT(m.id) AS message_count,
                  (SELECT COUNT(*) FROM users u WHERE u.tenant_id = t.id AND u.is_active = true) AS user_count
                  FROM tenants t
                  LEFT JOIN messages m ON m.tenant_id = t.id AND m.created_at >= NOW() - INTERVAL '7 days'
                  GROUP BY t.id, t.organisation_name, t.plan, t.status
                  ORDER BY message_count DESC
                  LIMIT 10`),

      // Plan distribution
      pool.query(`SELECT plan, COUNT(*) AS count FROM tenants GROUP BY plan ORDER BY count DESC`),

      // Message trend (14 days across all tenants)
      pool.query(`SELECT DATE(created_at) AS date, COUNT(*) AS count
                  FROM messages
                  WHERE is_deleted = false AND created_at >= NOW() - INTERVAL '14 days'
                  GROUP BY DATE(created_at)
                  ORDER BY date ASC`),
    ]);

    return ok(res, {
      tenants: tenants.rows[0],
      users: users.rows[0],
      messages: messages.rows[0],
      activeTenantsLast7d: parseInt(activeTenants.rows[0].count),
      tenantGrowth: growth.rows,
      topTenants: topTenants.rows,
      planDistribution: planDist.rows,
      messageTrend: msgTrend.rows,
    });
  } catch (err) {
    console.error('SA platform analytics error:', err);
    return serverError(res);
  }
});

export default router;
