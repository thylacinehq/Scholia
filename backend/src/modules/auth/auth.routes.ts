import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import speakeasy from 'speakeasy';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt';
import { ok, created, badRequest, unauthorized, notFound, serverError } from '../../utils/response';
import { sendPasswordResetEmail } from '../email-settings/email.service';

const router = Router();

// POST /auth/login
router.post('/login', async (req: Request, res: Response) => {
  const { email, password, slug, totp_code } = req.body as { email: string; password: string; slug: string; totp_code?: string };

  if (!email || !password || !slug) {
    return badRequest(res, 'Email, password, and workspace slug are required');
  }

  try {
    const { rows } = await query(`
      SELECT u.*, t.slug AS tenant_slug, t.status AS tenant_status
      FROM users u
      JOIN tenants t ON t.id = u.tenant_id
      WHERE u.email = $1 AND t.slug = $2
    `, [email.toLowerCase(), slug]);

    if (!rows.length) return unauthorized(res, 'Invalid credentials');

    const user = rows[0];
    if (!user.is_active) return unauthorized(res, 'Account is disabled');
    if (user.tenant_status !== 'active') return unauthorized(res, 'Workspace is inactive');

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return unauthorized(res, 'Invalid credentials');

    // TOTP check
    if (user.totp_enabled && user.totp_secret) {
      if (!totp_code) {
        return res.status(401).json({ success: false, error: 'TOTP code required', totp_required: true });
      }
      const totpValid = speakeasy.totp.verify({ secret: user.totp_secret, encoding: 'base32', token: totp_code, window: 1 });
      if (!totpValid) return unauthorized(res, 'Invalid authenticator code');
    }

    const accessToken = signAccessToken({
      id: user.id,
      tenantId: user.tenant_id,
      email: user.email,
      role: user.role,
    });
    const refreshToken = signRefreshToken({ id: user.id, tenantId: user.tenant_id });
    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

    await query(`
      INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
      VALUES ($1, $2, NOW() + INTERVAL '30 days')
    `, [user.id, tokenHash]);

    await query('UPDATE users SET last_active_at = NOW() WHERE id = $1', [user.id]);

    const { password_hash, onboarding_token, password_reset_token, totp_secret, ...safeUser } = user;
    void password_hash; void onboarding_token; void password_reset_token; void totp_secret;

    return ok(res, { access_token: accessToken, refresh_token: refreshToken, user: safeUser });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /auth/refresh
router.post('/refresh', async (req: Request, res: Response) => {
  const { refresh_token } = req.body as { refresh_token: string };
  if (!refresh_token) return badRequest(res, 'Refresh token required');

  try {
    const payload = verifyRefreshToken(refresh_token) as { id: string; tenantId: string };
    const tokenHash = crypto.createHash('sha256').update(refresh_token).digest('hex');

    const { rows } = await query(`
      SELECT * FROM refresh_tokens
      WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()
    `, [tokenHash]);

    if (!rows.length) return unauthorized(res, 'Invalid refresh token');

    // Rotate token
    await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1', [rows[0].id]);

    const { rows: userRows } = await query(
      'SELECT * FROM users WHERE id = $1 AND is_active = true', [payload.id]
    );
    if (!userRows.length) return unauthorized(res);

    const user = userRows[0];
    const accessToken = signAccessToken({
      id: user.id, tenantId: user.tenant_id, email: user.email, role: user.role,
    });
    const newRefreshToken = signRefreshToken({ id: user.id, tenantId: user.tenant_id });
    const newTokenHash = crypto.createHash('sha256').update(newRefreshToken).digest('hex');

    await query(`
      INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
      VALUES ($1, $2, NOW() + INTERVAL '30 days')
    `, [user.id, newTokenHash]);

    return ok(res, { access_token: accessToken, refresh_token: newRefreshToken });
  } catch {
    return unauthorized(res, 'Invalid or expired refresh token');
  }
});

// POST /auth/logout
router.post('/logout', requireAuth, async (req: AuthRequest, res: Response) => {
  const { refresh_token } = req.body as { refresh_token?: string };
  if (refresh_token) {
    const tokenHash = crypto.createHash('sha256').update(refresh_token).digest('hex');
    await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1', [tokenHash]);
  }
  return ok(res, null, 'Logged out');
});

// POST /auth/forgot-password
router.post('/forgot-password', async (req: Request, res: Response) => {
  const { email, slug } = req.body as { email: string; slug: string };
  if (!email || !slug) return badRequest(res, 'Email and workspace slug required');

  try {
    const { rows } = await query(`
      SELECT u.* FROM users u
      JOIN tenants t ON t.id = u.tenant_id
      WHERE u.email = $1 AND t.slug = $2 AND u.is_active = true
    `, [email.toLowerCase(), slug]);

    // Always return success to prevent email enumeration
    if (rows.length) {
      const user = rows[0];
      const resetToken = crypto.randomBytes(32).toString('hex');
      const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await query(`
        UPDATE users SET password_reset_token = $1, password_reset_expires = $2
        WHERE id = $3
      `, [resetToken, resetExpires, user.id]);

      sendPasswordResetEmail({
        to: user.email,
        displayName: user.display_name,
        resetToken,
        slug,
      }).catch(console.error);
    }

    return ok(res, null, 'If that email exists, a reset link has been sent');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /auth/reset-password
router.post('/reset-password', async (req: Request, res: Response) => {
  const { token, new_password } = req.body as { token: string; new_password: string };
  if (!token || !new_password) return badRequest(res, 'Token and new password required');
  if (new_password.length < 8) return badRequest(res, 'Password must be at least 8 characters');

  try {
    const { rows } = await query(`
      SELECT * FROM users
      WHERE password_reset_token = $1 AND password_reset_expires > NOW()
    `, [token]);

    if (!rows.length) return badRequest(res, 'Invalid or expired reset token');

    const passwordHash = await bcrypt.hash(new_password, 12);
    await query(`
      UPDATE users SET
        password_hash = $1,
        password_reset_token = NULL,
        password_reset_expires = NULL,
        email_verified = true,
        updated_at = NOW()
      WHERE id = $2
    `, [passwordHash, rows[0].id]);

    return ok(res, null, 'Password reset successfully');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /auth/onboarding - set password from onboarding link
router.post('/onboarding', async (req: Request, res: Response) => {
  const { token, new_password } = req.body as { token: string; new_password: string };
  if (!token || !new_password) return badRequest(res, 'Token and new password required');
  if (new_password.length < 8) return badRequest(res, 'Password must be at least 8 characters');

  try {
    const { rows } = await query(`
      SELECT u.*, t.slug AS tenant_slug FROM users u
      JOIN tenants t ON t.id = u.tenant_id
      WHERE u.onboarding_token = $1 AND u.onboarding_expires > NOW()
    `, [token]);

    if (!rows.length) return badRequest(res, 'Invalid or expired onboarding link');

    const passwordHash = await bcrypt.hash(new_password, 12);
    await query(`
      UPDATE users SET
        password_hash = $1,
        onboarding_token = NULL,
        onboarding_expires = NULL,
        email_verified = true,
        updated_at = NOW()
      WHERE id = $2
    `, [passwordHash, rows[0].id]);

    return ok(res, { slug: rows[0].tenant_slug }, 'Account activated successfully');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /auth/me
router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT u.id, u.email, u.username, u.display_name, u.first_name, u.last_name,
             u.avatar_url, u.status_text, u.status_emoji, u.presence, u.timezone,
             u.role, u.is_active, u.email_verified, u.notification_preferences,
             u.focus_schedule, u.last_active_at, u.created_at,
             t.organisation_name, t.slug AS workspace_slug, t.plan
      FROM users u
      JOIN tenants t ON t.id = u.tenant_id
      WHERE u.id = $1
    `, [req.user!.id]);

    if (!rows.length) return notFound(res, 'User not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
