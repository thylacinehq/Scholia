import { Router, Response } from 'express';
import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, badRequest, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

async function ensureColumns() {
  await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret VARCHAR(64)`);
  await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT false`);
}
ensureColumns().catch(console.error);

// POST /auth/totp/setup
router.post('/setup', async (req: AuthRequest, res: Response) => {
  try {
    const secret = speakeasy.generateSecret({ name: 'Pulse', length: 20 });
    const { rows } = await query(`SELECT email FROM users WHERE id = $1`, [req.user!.id]);
    const email = rows[0]?.email || 'user';

    const otpauthUrl = speakeasy.otpauthURL({
      secret: secret.base32,
      label: email,
      issuer: 'Pulse',
      encoding: 'base32',
    });

    await query(
      `UPDATE users SET totp_secret = $1, totp_enabled = false WHERE id = $2`,
      [secret.base32, req.user!.id]
    );

    const qrDataUrl = await QRCode.toDataURL(otpauthUrl);
    return ok(res, { secret: secret.base32, qrDataUrl, otpauthUrl });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /auth/totp/enable
router.post('/enable', async (req: AuthRequest, res: Response) => {
  const { code } = req.body as { code: string };
  if (!code) return badRequest(res, 'TOTP code required');
  try {
    const { rows } = await query(`SELECT totp_secret FROM users WHERE id = $1`, [req.user!.id]);
    if (!rows[0]?.totp_secret) return badRequest(res, 'Run setup first');
    const valid = speakeasy.totp.verify({
      secret: rows[0].totp_secret,
      encoding: 'base32',
      token: code,
      window: 1,
    });
    if (!valid) return badRequest(res, 'Invalid code');
    await query(`UPDATE users SET totp_enabled = true WHERE id = $1`, [req.user!.id]);
    return ok(res, { enabled: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /auth/totp
router.delete('/', async (req: AuthRequest, res: Response) => {
  const { code } = req.body as { code?: string };
  try {
    const { rows } = await query(
      `SELECT totp_secret, totp_enabled FROM users WHERE id = $1`, [req.user!.id]
    );
    if (rows[0]?.totp_enabled) {
      if (!code) return badRequest(res, 'TOTP code required to disable');
      const valid = speakeasy.totp.verify({
        secret: rows[0].totp_secret,
        encoding: 'base32',
        token: code,
        window: 1,
      });
      if (!valid) return badRequest(res, 'Invalid code');
    }
    await query(
      `UPDATE users SET totp_secret = NULL, totp_enabled = false WHERE id = $1`,
      [req.user!.id]
    );
    return ok(res, { disabled: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /auth/totp/status
router.get('/status', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`SELECT totp_enabled FROM users WHERE id = $1`, [req.user!.id]);
    return ok(res, { enabled: rows[0]?.totp_enabled || false });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
