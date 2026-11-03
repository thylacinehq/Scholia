import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireSuperAdmin } from '../../middleware/auth';
import { ok, badRequest, serverError } from '../../utils/response';
import { sendTestEmail } from './email.service';

const router = Router();
router.use(requireSuperAdmin);

// GET /super-admin/email-settings
router.get('/', async (_req, res: Response) => {
  try {
    const { rows } = await query('SELECT * FROM email_settings ORDER BY created_at DESC LIMIT 1');
    return ok(res, rows[0] || null);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PUT /super-admin/email-settings - upsert settings
router.put('/', async (req, res: Response) => {
  const {
    provider, gmail_address, gmail_app_password, oauth_client_id, oauth_client_secret,
    oauth_refresh_token, oauth_redirect_uri, smtp_host, smtp_port, smtp_username,
    smtp_password, smtp_encryption, from_name, from_email, is_enabled,
  } = req.body as Record<string, string | boolean | number>;

  if (!provider) return badRequest(res, 'Provider is required');

  try {
    const { rows: existing } = await query('SELECT id FROM email_settings LIMIT 1');

    if (existing.length > 0) {
      const { rows } = await query(`
        UPDATE email_settings SET
          provider = $1, gmail_address = $2, gmail_app_password = $3,
          oauth_client_id = $4, oauth_client_secret = $5, oauth_refresh_token = $6,
          oauth_redirect_uri = $7, smtp_host = $8, smtp_port = $9,
          smtp_username = $10, smtp_password = $11, smtp_encryption = $12,
          from_name = $13, from_email = $14, is_enabled = $15, updated_at = NOW()
        WHERE id = $16
        RETURNING *
      `, [provider, gmail_address, gmail_app_password, oauth_client_id, oauth_client_secret,
          oauth_refresh_token, oauth_redirect_uri, smtp_host, smtp_port || 587, smtp_username,
          smtp_password, smtp_encryption || 'TLS', from_name || 'Pulse', from_email,
          is_enabled ?? false, existing[0].id]);
      return ok(res, rows[0], 'Email settings updated');
    } else {
      const { rows } = await query(`
        INSERT INTO email_settings (
          provider, gmail_address, gmail_app_password, oauth_client_id, oauth_client_secret,
          oauth_refresh_token, oauth_redirect_uri, smtp_host, smtp_port, smtp_username,
          smtp_password, smtp_encryption, from_name, from_email, is_enabled
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        RETURNING *
      `, [provider, gmail_address, gmail_app_password, oauth_client_id, oauth_client_secret,
          oauth_refresh_token, oauth_redirect_uri, smtp_host, smtp_port || 587, smtp_username,
          smtp_password, smtp_encryption || 'TLS', from_name || 'Pulse', from_email,
          is_enabled ?? false]);
      return ok(res, rows[0], 'Email settings saved');
    }
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /super-admin/email-settings/test
router.post('/test', async (req, res: Response) => {
  const { to_email } = req.body as { to_email: string };
  if (!to_email) return badRequest(res, 'Test email address required');

  try {
    const { rows } = await query('SELECT * FROM email_settings LIMIT 1');
    if (!rows.length) return badRequest(res, 'Email settings not configured');

    const result = await sendTestEmail(rows[0], to_email);
    if (result.success) {
      return ok(res, null, 'Test email sent successfully');
    } else {
      return badRequest(res, result.error || 'Failed to send test email');
    }
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
