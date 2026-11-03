import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { query } from '../../database/db';
import { requireSuperAdmin } from '../../middleware/auth';
import { SuperAdminRequest } from '../../types';
import { ok, created, badRequest, notFound, serverError } from '../../utils/response';
import { sendOnboardingEmail } from '../email-settings/email.service';

const router = Router();
router.use(requireSuperAdmin);

// GET /super-admin/tenants - list all tenants
router.get('/', async (_req, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT t.*,
        COUNT(DISTINCT u.id) AS user_count
      FROM tenants t
      LEFT JOIN users u ON u.tenant_id = t.id
      GROUP BY t.id
      ORDER BY t.created_at DESC
    `);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /super-admin/tenants/stats - dashboard stats
router.get('/stats', async (_req, res: Response) => {
  try {
    const { rows: tenantStats } = await query(`
      SELECT
        COUNT(*) AS total_tenants,
        COUNT(*) FILTER (WHERE status = 'active') AS active_tenants,
        COUNT(*) FILTER (WHERE status IN ('inactive','suspended')) AS inactive_tenants,
        COUNT(*) FILTER (WHERE created_at >= date_trunc('month', NOW())) AS new_this_month
      FROM tenants
    `);
    const { rows: userStats } = await query(`SELECT COUNT(*) AS total_users FROM users`);
    return ok(res, {
      ...tenantStats[0],
      total_users: userStats[0].total_users,
    });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /super-admin/tenants - create tenant
router.post('/', async (req: SuperAdminRequest, res: Response) => {
  const {
    organisation_name, legal_name, slug, organisation_email,
    country_code, currency_code, plan, notes,
    admin_first_name, admin_last_name, admin_email, admin_phone,
  } = req.body as {
    organisation_name: string; legal_name?: string; slug: string;
    organisation_email: string; country_code?: string; currency_code?: string;
    plan?: string; notes?: string;
    admin_first_name: string; admin_last_name: string;
    admin_email: string; admin_phone?: string;
  };

  if (!organisation_name || !slug || !organisation_email || !admin_first_name || !admin_last_name || !admin_email) {
    return badRequest(res, 'Missing required fields');
  }

  // Validate slug format
  if (!/^[a-z0-9-]+$/.test(slug)) {
    return badRequest(res, 'Slug must be lowercase alphanumeric with hyphens only');
  }

  const client = await (await import('../../database/db')).getClient();
  try {
    await client.query('BEGIN');

    // Check slug uniqueness
    const existing = await client.query('SELECT id FROM tenants WHERE slug = $1', [slug]);
    if (existing.rows.length > 0) {
      await client.query('ROLLBACK');
      return badRequest(res, 'Slug already in use');
    }

    // Create tenant
    const tenantId = uuidv4();
    await client.query(`
      INSERT INTO tenants (id, organisation_name, legal_name, slug, organisation_email,
        country_code, currency_code, plan, notes, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active')
    `, [tenantId, organisation_name, legal_name || organisation_name,
        slug, organisation_email, country_code || 'US',
        currency_code || 'USD', plan || 'free', notes || null]);

    // Create workspace
    const workspaceId = uuidv4();
    await client.query(`
      INSERT INTO workspaces (id, tenant_id, name, slug, plan)
      VALUES ($1, $2, $3, $4, $5)
    `, [workspaceId, tenantId, organisation_name, slug, plan || 'free']);

    // Generate temp password
    const tempPassword = Math.random().toString(36).slice(-10) + 'Aa1!';
    const passwordHash = await bcrypt.hash(tempPassword, 12);
    const onboardingToken = uuidv4().replace(/-/g, '');
    const onboardingExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

    // Create admin user
    const userId = uuidv4();
    const displayName = `${admin_first_name} ${admin_last_name}`;
    await client.query(`
      INSERT INTO users (id, tenant_id, email, display_name, first_name, last_name, phone,
        role, is_active, password_hash, onboarding_token, onboarding_expires, email_verified)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'admin', true, $8, $9, $10, false)
    `, [userId, tenantId, admin_email, displayName, admin_first_name, admin_last_name,
        admin_phone || null, passwordHash, onboardingToken, onboardingExpires]);

    // Add to workspace
    await client.query(`
      INSERT INTO workspace_members (workspace_id, user_id, role)
      VALUES ($1, $2, 'admin')
    `, [workspaceId, userId]);

    // Update workspace owner
    await client.query('UPDATE workspaces SET owner_id = $1 WHERE id = $2', [userId, workspaceId]);

    // Create default channels
    const generalId = uuidv4();
    const randomId = uuidv4();
    await client.query(`
      INSERT INTO channels (id, workspace_id, tenant_id, name, description, type, created_by)
      VALUES
        ($1, $2, $3, 'general', 'Company-wide announcements and work-based matters', 'public', $4),
        ($5, $2, $3, 'random', 'Non-work banter and water cooler conversation', 'public', $4)
    `, [generalId, workspaceId, tenantId, userId, randomId]);

    // Add admin to default channels
    await client.query(`
      INSERT INTO channel_members (channel_id, user_id, role)
      VALUES ($1, $2, 'admin'), ($3, $2, 'admin')
    `, [generalId, userId, randomId]);

    await client.query('COMMIT');

    // Send onboarding email (async, don't block)
    sendOnboardingEmail({
      to: admin_email,
      displayName,
      organisationName: organisation_name,
      tempPassword,
      onboardingToken,
      slug,
    }).catch(err => console.error('Failed to send onboarding email:', err));

    const { rows } = await query('SELECT * FROM tenants WHERE id = $1', [tenantId]);
    return created(res, { tenant: rows[0], admin_email, temp_password_sent: true },
      'Tenant created successfully. Onboarding email sent.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    return serverError(res);
  } finally {
    client.release();
  }
});

// GET /super-admin/tenants/:id
router.get('/:id', async (req, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT t.*, COUNT(DISTINCT u.id) AS user_count
      FROM tenants t
      LEFT JOIN users u ON u.tenant_id = t.id
      WHERE t.id = $1
      GROUP BY t.id
    `, [req.params.id]);
    if (!rows.length) return notFound(res, 'Tenant not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /super-admin/tenants/:id
router.patch('/:id', async (req, res: Response) => {
  const { organisation_name, legal_name, organisation_email, country_code, plan, notes, status } =
    req.body as Record<string, string>;
  try {
    const { rows } = await query(`
      UPDATE tenants SET
        organisation_name = COALESCE($1, organisation_name),
        legal_name = COALESCE($2, legal_name),
        organisation_email = COALESCE($3, organisation_email),
        country_code = COALESCE($4, country_code),
        plan = COALESCE($5, plan),
        notes = COALESCE($6, notes),
        status = COALESCE($7, status),
        updated_at = NOW()
      WHERE id = $8
      RETURNING *
    `, [organisation_name, legal_name, organisation_email, country_code, plan, notes, status, req.params.id]);
    if (!rows.length) return notFound(res, 'Tenant not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /super-admin/tenants/:id/disable
router.post('/:id/disable', async (req, res: Response) => {
  try {
    const { rows } = await query(
      `UPDATE tenants SET status = 'inactive', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    if (!rows.length) return notFound(res, 'Tenant not found');
    return ok(res, rows[0], 'Tenant disabled');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /super-admin/tenants/:id/enable
router.post('/:id/enable', async (req, res: Response) => {
  try {
    const { rows } = await query(
      `UPDATE tenants SET status = 'active', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    if (!rows.length) return notFound(res, 'Tenant not found');
    return ok(res, rows[0], 'Tenant enabled');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
