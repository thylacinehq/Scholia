import { Router, Response, Request } from 'express';
import axios from 'axios';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, notFound, serverError } from '../../utils/response';

const router = Router();

// ── helpers ────────────────────────────────────────────────────────────────

async function getGoogleMeetCredentials(): Promise<{ clientId: string; clientSecret: string } | null> {
  const { rows } = await query(
    `SELECT key, value FROM platform_settings WHERE key IN ('google_meet_client_id', 'google_meet_client_secret')`
  );
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value?.value ?? '';
  }
  if (!map.google_meet_client_id || !map.google_meet_client_secret) return null;
  return { clientId: map.google_meet_client_id, clientSecret: map.google_meet_client_secret };
}

async function refreshGoogleToken(
  userId: string,
  refreshToken: string,
  clientId: string,
  clientSecret: string
): Promise<string> {
  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });
  const { data } = await axios.post('https://oauth2.googleapis.com/token', params.toString(), {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  const expires_at = new Date(Date.now() + data.expires_in * 1000);
  await query(
    `UPDATE google_meet_tokens
     SET access_token = $1, expires_at = $2, updated_at = NOW()
     WHERE user_id = $3`,
    [data.access_token, expires_at.toISOString(), userId]
  );
  return data.access_token;
}

async function getValidToken(userId: string): Promise<string | null> {
  const { rows } = await query(
    `SELECT access_token, refresh_token, expires_at FROM google_meet_tokens WHERE user_id = $1`,
    [userId]
  );
  if (!rows.length) return null;

  const row = rows[0];
  const expiresAt = new Date(row.expires_at);
  const soon = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

  if (expiresAt > soon) return row.access_token;

  const creds = await getGoogleMeetCredentials();
  if (!creds) return null;
  try {
    return await refreshGoogleToken(userId, row.refresh_token, creds.clientId, creds.clientSecret);
  } catch {
    return null;
  }
}

// ── GET /api/integrations/google-meet/status ──────────────────────────────

router.get('/status', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT google_email FROM google_meet_tokens WHERE user_id = $1`,
      [req.user!.id]
    );
    if (!rows.length) return ok(res, { connected: false });
    return ok(res, { connected: true, email: rows[0].google_email });
  } catch {
    return serverError(res);
  }
});

// ── GET /api/integrations/google-meet/connect ─────────────────────────────

router.get('/connect', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const creds = await getGoogleMeetCredentials();
    if (!creds) {
      return res.status(422).json({ success: false, error: 'Google Meet is not configured. Ask your platform administrator to add Google Meet credentials in the Super Admin panel.' });
    }
    const state = Buffer.from(`${req.user!.id}:${req.user!.tenantId}`).toString('base64');
    const redirectUri = encodeURIComponent('http://localhost:9900/api/integrations/google-meet/callback');
    const scope = encodeURIComponent('https://www.googleapis.com/auth/meetings.space.created openid email');
    const url = `https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=${encodeURIComponent(creds.clientId)}&redirect_uri=${redirectUri}&scope=${scope}&access_type=offline&prompt=consent&state=${encodeURIComponent(state)}`;
    return res.redirect(url);
  } catch {
    return serverError(res);
  }
});

// ── GET /api/integrations/google-meet/callback ────────────────────────────

router.get('/callback', async (req: Request, res: Response) => {
  const { code, state, error: oauthError } = req.query as Record<string, string>;

  if (oauthError) {
    return res.redirect(`http://localhost:9901/google-meet-connected?error=${encodeURIComponent(oauthError)}`);
  }

  if (!code || !state) {
    return res.redirect('http://localhost:9901/google-meet-connected?error=missing_params');
  }

  let userId: string;
  let tenantId: string;
  try {
    const decoded = Buffer.from(state, 'base64').toString('utf8');
    [userId, tenantId] = decoded.split(':');
    if (!userId || !tenantId) throw new Error('Invalid state');
  } catch {
    return res.redirect('http://localhost:9901/google-meet-connected?error=invalid_state');
  }

  try {
    const creds = await getGoogleMeetCredentials();
    if (!creds) {
      return res.redirect('http://localhost:9901/google-meet-connected?error=not_configured');
    }

    const redirectUri = 'http://localhost:9900/api/integrations/google-meet/callback';
    const params = new URLSearchParams({
      code,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });

    const { data: tokenData } = await axios.post('https://oauth2.googleapis.com/token', params.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });

    const expires_at = new Date(Date.now() + tokenData.expires_in * 1000);

    // Get Google user info
    let googleUserId: string | null = null;
    let googleEmail: string | null = null;
    try {
      const { data: userInfo } = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      googleUserId = userInfo.sub ?? null;
      googleEmail = userInfo.email ?? null;
    } catch {
      // non-fatal
    }

    await query(
      `INSERT INTO google_meet_tokens (user_id, tenant_id, access_token, refresh_token, expires_at, google_user_id, google_email)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id) DO UPDATE SET
         access_token = EXCLUDED.access_token,
         refresh_token = EXCLUDED.refresh_token,
         expires_at = EXCLUDED.expires_at,
         google_user_id = EXCLUDED.google_user_id,
         google_email = EXCLUDED.google_email,
         updated_at = NOW()`,
      [userId, tenantId, tokenData.access_token, tokenData.refresh_token, expires_at.toISOString(), googleUserId, googleEmail]
    );

    return res.redirect('http://localhost:9901/google-meet-connected');
  } catch {
    return res.redirect('http://localhost:9901/google-meet-connected?error=token_exchange_failed');
  }
});

// ── POST /api/integrations/google-meet/meeting ────────────────────────────

router.post('/meeting', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const accessToken = await getValidToken(req.user!.id);
    if (!accessToken) {
      return res.status(422).json({ success: false, notConnected: true, error: 'Google Meet account not connected' });
    }

    const { data: space } = await axios.post(
      'https://meet.googleapis.com/v2/spaces',
      {},
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    return ok(res, {
      meetingUri: space.meetingUri,
      meetingCode: space.meetingCode,
      name: space.name,
    });
  } catch {
    return serverError(res);
  }
});

// ── DELETE /api/integrations/google-meet/disconnect ───────────────────────

router.delete('/disconnect', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { rowCount } = await query(
      `DELETE FROM google_meet_tokens WHERE user_id = $1`,
      [req.user!.id]
    );
    if (!rowCount) return notFound(res, 'Google Meet account not connected');
    return ok(res, null, 'Google Meet disconnected');
  } catch {
    return serverError(res);
  }
});

export default router;
