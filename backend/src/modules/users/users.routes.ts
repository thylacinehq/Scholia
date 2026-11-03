import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, badRequest, notFound, serverError } from '../../utils/response';
import { broadcastToTenant } from '../../websocket/ws-server';
import { logAuditEvent } from '../audit/workspace-audit.routes';

// Ensure quiet-hours and status-expiry columns exist
(async () => {
  try {
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS quiet_hours_start TIME`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS quiet_hours_end TIME`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS quiet_hours_enabled BOOLEAN DEFAULT FALSE`);
    await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS status_expires_at TIMESTAMPTZ`);
  } catch (err) {
    console.error('Failed to ensure user columns:', err);
  }
})();

const router = Router();
router.use(requireAuth);

// GET /users/me — already in auth.routes, but also here for workspace context
router.get('/me', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT u.id, u.email, u.username, u.display_name, u.first_name, u.last_name,
             u.avatar_url, u.status_text, u.status_emoji, u.presence, u.timezone,
             u.role, u.is_active, u.notification_preferences, u.focus_schedule,
             u.last_active_at, u.created_at,
             t.organisation_name, t.slug AS workspace_slug, t.plan
      FROM users u JOIN tenants t ON t.id = u.tenant_id
      WHERE u.id = $1
    `, [req.user!.id]);
    if (!rows.length) return notFound(res, 'User not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /users/me
router.patch('/me', async (req: AuthRequest, res: Response) => {
  const { display_name, first_name, last_name, status_text, status_emoji, timezone, notification_preferences, status_duration } =
    req.body as Record<string, unknown>;

  // Calculate status_expires_at if status_duration provided
  let statusExpiresAt: string | null = null;
  if (status_duration && (status_text || status_emoji)) {
    const now = new Date();
    switch (status_duration as string) {
      case '30m': statusExpiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString(); break;
      case '1h': statusExpiresAt = new Date(now.getTime() + 60 * 60 * 1000).toISOString(); break;
      case '4h': statusExpiresAt = new Date(now.getTime() + 4 * 60 * 60 * 1000).toISOString(); break;
      case 'today': {
        const endOfDay = new Date(now);
        endOfDay.setHours(23, 59, 59, 999);
        statusExpiresAt = endOfDay.toISOString();
        break;
      }
      case 'this_week': {
        const endOfWeek = new Date(now);
        endOfWeek.setDate(endOfWeek.getDate() + (7 - endOfWeek.getDay()));
        endOfWeek.setHours(23, 59, 59, 999);
        statusExpiresAt = endOfWeek.toISOString();
        break;
      }
    }
  }

  try {
    const { rows } = await query(`
      UPDATE users SET
        display_name = COALESCE($1, display_name),
        first_name = COALESCE($2, first_name),
        last_name = COALESCE($3, last_name),
        status_text = COALESCE($4, status_text),
        status_emoji = COALESCE($5, status_emoji),
        timezone = COALESCE($6, timezone),
        notification_preferences = COALESCE($7, notification_preferences),
        status_expires_at = COALESCE($8, status_expires_at),
        updated_at = NOW()
      WHERE id = $9
      RETURNING id, email, display_name, first_name, last_name, status_text, status_emoji, timezone, avatar_url, presence, role, status_expires_at
    `, [display_name, first_name, last_name, status_text, status_emoji, timezone,
        notification_preferences ? JSON.stringify(notification_preferences) : null,
        statusExpiresAt,
        req.user!.id]);
    if (!rows.length) return notFound(res, 'User not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /users/me/presence
router.patch('/me/presence', async (req: AuthRequest, res: Response) => {
  const { presence } = req.body as { presence: string };
  if (!['online', 'away', 'dnd', 'offline'].includes(presence)) {
    return badRequest(res, 'Invalid presence value');
  }
  try {
    await query(
      'UPDATE users SET presence = $1, last_active_at = NOW() WHERE id = $2',
      [presence, req.user!.id]
    );
    broadcastToTenant(req.user!.tenantId, {
      type: 'presence.update',
      payload: { user_id: req.user!.id, status: presence },
    }, req.user!.id);
    return ok(res, { presence });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /users — list workspace members
router.get('/', async (req: AuthRequest, res: Response) => {
  const { q } = req.query as { q?: string };
  try {
    const { rows } = await query(`
      SELECT id, email, username, display_name, first_name, last_name,
             avatar_url, status_text, status_emoji, presence, role, last_active_at
      FROM users
      WHERE tenant_id = $1 AND is_active = true
        ${q ? `AND (display_name ILIKE $2 OR email ILIKE $2)` : ''}
      ORDER BY display_name ASC
      LIMIT 100
    `, q ? [req.user!.tenantId, `%${q}%`] : [req.user!.tenantId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /users/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT id, email, username, display_name, first_name, last_name,
             avatar_url, status_text, status_emoji, presence, role, last_active_at, created_at
      FROM users
      WHERE id = $1 AND tenant_id = $2
    `, [req.params.id, req.user!.tenantId]);
    if (!rows.length) return notFound(res, 'User not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /users/invite — admin only: create a new user in the workspace
router.post('/invite', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) {
    return badRequest(res, 'Admin access required');
  }
  const { email, display_name, first_name, last_name, role } =
    req.body as { email: string; display_name?: string; first_name: string; last_name: string; role?: string };

  if (!email || !first_name || !last_name) return badRequest(res, 'email, first_name, last_name required');

  try {
    const existing = await query(
      'SELECT id FROM users WHERE email = $1 AND tenant_id = $2',
      [email.toLowerCase(), req.user!.tenantId]
    );
    if (existing.rows.length) return badRequest(res, 'User already exists in this workspace');

    const tempPassword = Math.random().toString(36).slice(-10) + 'Aa1!';
    const passwordHash = await bcrypt.hash(tempPassword, 12);
    const onboardingToken = uuidv4().replace(/-/g, '');
    const onboardingExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const fullName = display_name || `${first_name} ${last_name}`;

    const userId = uuidv4();
    await query(`
      INSERT INTO users (id, tenant_id, email, display_name, first_name, last_name,
        role, password_hash, onboarding_token, onboarding_expires)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    `, [userId, req.user!.tenantId, email.toLowerCase(), fullName,
        first_name, last_name, role || 'member', passwordHash, onboardingToken, onboardingExpires]);

    // Add to workspace
    const { rows: ws } = await query(
      'SELECT id FROM workspaces WHERE tenant_id = $1 LIMIT 1', [req.user!.tenantId]
    );
    if (ws.length) {
      await query(
        'INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, $3)',
        [ws[0].id, userId, role || 'member']
      );
    }

    // Send onboarding email
    const { sendOnboardingEmail } = await import('../email-settings/email.service');
    const { rows: tenant } = await query('SELECT slug, organisation_name FROM tenants WHERE id = $1', [req.user!.tenantId]);
    sendOnboardingEmail({
      to: email, displayName: fullName, organisationName: tenant[0]?.organisation_name || 'Pulse',
      tempPassword, onboardingToken, slug: tenant[0]?.slug || '',
    }).catch(console.error);

    broadcastToTenant(req.user!.tenantId, {
      type: 'user.joined',
      payload: { user_id: userId, display_name: fullName },
    });

    // Audit log
    logAuditEvent(req.user!.tenantId, req.user!.id, 'user.invited', 'user', userId,
      { email, display_name: fullName, role: role || 'member' }, req.ip || undefined);

    return ok(res, { id: userId, email, display_name: fullName }, 'User invited. Onboarding email sent.');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /users/me/quiet-hours — update quiet hours settings
router.patch('/me/quiet-hours', async (req: AuthRequest, res: Response) => {
  const { enabled, start, end } = req.body as { enabled?: boolean; start?: string; end?: string };
  try {
    const { rows } = await query(`
      UPDATE users SET
        quiet_hours_enabled = COALESCE($1, quiet_hours_enabled),
        quiet_hours_start = COALESCE($2::TIME, quiet_hours_start),
        quiet_hours_end = COALESCE($3::TIME, quiet_hours_end),
        updated_at = NOW()
      WHERE id = $4
      RETURNING quiet_hours_enabled, quiet_hours_start, quiet_hours_end
    `, [enabled ?? null, start ?? null, end ?? null, req.user!.id]);
    if (!rows.length) return notFound(res, 'User not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /users/me/quiet-hours — get quiet hours settings
router.get('/me/quiet-hours', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT quiet_hours_enabled, quiet_hours_start, quiet_hours_end
      FROM users WHERE id = $1
    `, [req.user!.id]);
    if (!rows.length) return notFound(res, 'User not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /users/me/check-status-expiry — clear expired statuses
router.get('/me/check-status-expiry', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      UPDATE users SET
        status_text = NULL,
        status_emoji = NULL,
        status_expires_at = NULL,
        updated_at = NOW()
      WHERE id = $1 AND status_expires_at IS NOT NULL AND status_expires_at <= NOW()
      RETURNING id, status_text, status_emoji, status_expires_at
    `, [req.user!.id]);
    if (rows.length) {
      return ok(res, { expired: true, status_text: null, status_emoji: null });
    }
    return ok(res, { expired: false });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
