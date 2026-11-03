import { Router, Response, Request } from 'express';
import axios from 'axios';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, serverError } from '../../utils/response';

const router = Router();

// ── helpers ────────────────────────────────────────────────────────────────

async function getZoomCredentials(): Promise<{ clientId: string; clientSecret: string } | null> {
  const { rows } = await query(
    `SELECT key, value FROM platform_settings WHERE key IN ('zoom_client_id', 'zoom_client_secret')`
  );
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value?.value ?? '';
  }
  if (!map.zoom_client_id || !map.zoom_client_secret) return null;
  return { clientId: map.zoom_client_id, clientSecret: map.zoom_client_secret };
}

async function refreshZoomToken(
  userId: string,
  refreshToken: string,
  clientId: string,
  clientSecret: string
): Promise<{ access_token: string; refresh_token: string; expires_at: Date }> {
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const { data } = await axios.post(
    `https://zoom.us/oauth/token?grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`,
    null,
    { headers: { Authorization: `Basic ${basic}` } }
  );
  const expires_at = new Date(Date.now() + data.expires_in * 1000);
  await query(
    `UPDATE zoom_tokens
     SET access_token = $1, refresh_token = $2, expires_at = $3, updated_at = NOW()
     WHERE user_id = $4`,
    [data.access_token, data.refresh_token, expires_at.toISOString(), userId]
  );
  return { access_token: data.access_token, refresh_token: data.refresh_token, expires_at };
}

async function getValidToken(userId: string): Promise<string | null> {
  const { rows } = await query(
    `SELECT access_token, refresh_token, expires_at FROM zoom_tokens WHERE user_id = $1`,
    [userId]
  );
  if (!rows.length) return null;

  const row = rows[0];
  const expiresAt = new Date(row.expires_at);
  const soon = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

  if (expiresAt > soon) return row.access_token;

  // Need to refresh
  const creds = await getZoomCredentials();
  if (!creds) return null;
  try {
    const refreshed = await refreshZoomToken(userId, row.refresh_token, creds.clientId, creds.clientSecret);
    return refreshed.access_token;
  } catch {
    return null;
  }
}

// ── GET /api/integrations/zoom/status ─────────────────────────────────────

router.get('/status', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT zoom_email FROM zoom_tokens WHERE user_id = $1`,
      [req.user!.id]
    );
    if (!rows.length) return ok(res, { connected: false });
    return ok(res, { connected: true, email: rows[0].zoom_email });
  } catch {
    return serverError(res);
  }
});

// ── GET /api/integrations/zoom/connect ────────────────────────────────────

router.get('/connect', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const creds = await getZoomCredentials();
    if (!creds) {
      return res.status(422).json({ success: false, error: 'Zoom is not configured. Ask your platform administrator to add Zoom credentials in the Super Admin panel.' });
    }
    const state = Buffer.from(`${req.user!.id}:${req.user!.tenantId}`).toString('base64');
    const redirectUri = encodeURIComponent('http://localhost:9900/api/integrations/zoom/callback');
    const url = `https://zoom.us/oauth/authorize?response_type=code&client_id=${encodeURIComponent(creds.clientId)}&redirect_uri=${redirectUri}&state=${encodeURIComponent(state)}`;
    return res.redirect(url);
  } catch {
    return serverError(res);
  }
});

// ── GET /api/integrations/zoom/callback ───────────────────────────────────

router.get('/callback', async (req: Request, res: Response) => {
  const { code, state, error: oauthError } = req.query as Record<string, string>;

  if (oauthError) {
    return res.redirect(`http://localhost:9901/zoom-connected?error=${encodeURIComponent(oauthError)}`);
  }

  if (!code || !state) {
    return res.redirect('http://localhost:9901/zoom-connected?error=missing_params');
  }

  let userId: string;
  let tenantId: string;
  try {
    const decoded = Buffer.from(state, 'base64').toString('utf8');
    [userId, tenantId] = decoded.split(':');
    if (!userId || !tenantId) throw new Error('Invalid state');
  } catch {
    return res.redirect('http://localhost:9901/zoom-connected?error=invalid_state');
  }

  try {
    const creds = await getZoomCredentials();
    if (!creds) {
      return res.redirect('http://localhost:9901/zoom-connected?error=not_configured');
    }

    const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString('base64');
    const redirectUri = 'http://localhost:9900/api/integrations/zoom/callback';

    const { data: tokenData } = await axios.post(
      `https://zoom.us/oauth/token?grant_type=authorization_code&code=${encodeURIComponent(code)}&redirect_uri=${encodeURIComponent(redirectUri)}`,
      null,
      { headers: { Authorization: `Basic ${basic}` } }
    );

    const expires_at = new Date(Date.now() + tokenData.expires_in * 1000);

    // Get Zoom user info
    let zoomUserId: string | null = null;
    let zoomEmail: string | null = null;
    try {
      const { data: meData } = await axios.get('https://api.zoom.us/v2/users/me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      zoomUserId = meData.id ?? null;
      zoomEmail = meData.email ?? null;
    } catch {
      // non-fatal
    }

    await query(
      `INSERT INTO zoom_tokens (user_id, tenant_id, access_token, refresh_token, expires_at, zoom_user_id, zoom_email)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id) DO UPDATE SET
         access_token = EXCLUDED.access_token,
         refresh_token = EXCLUDED.refresh_token,
         expires_at = EXCLUDED.expires_at,
         zoom_user_id = EXCLUDED.zoom_user_id,
         zoom_email = EXCLUDED.zoom_email,
         updated_at = NOW()`,
      [userId, tenantId, tokenData.access_token, tokenData.refresh_token, expires_at.toISOString(), zoomUserId, zoomEmail]
    );

    return res.redirect('http://localhost:9901/zoom-connected');
  } catch {
    return res.redirect('http://localhost:9901/zoom-connected?error=token_exchange_failed');
  }
});

// ── POST /api/integrations/zoom/meeting ───────────────────────────────────

router.post('/meeting', requireAuth, async (req: AuthRequest, res: Response) => {
  const { topic } = req.body as { topic?: string };

  try {
    const accessToken = await getValidToken(req.user!.id);
    if (!accessToken) {
      return res.status(422).json({ success: false, notConnected: true, error: 'Zoom account not connected' });
    }

    const { data: meeting } = await axios.post(
      'https://api.zoom.us/v2/users/me/meetings',
      {
        type: 1,
        topic: topic || 'Meeting',
        settings: {
          join_before_host: true,
          waiting_room: false,
        },
      },
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    return created(res, {
      join_url: meeting.join_url,
      meeting_id: meeting.id,
      password: meeting.password,
      topic: meeting.topic,
    });
  } catch {
    return serverError(res);
  }
});

// ── DELETE /api/integrations/zoom/disconnect ──────────────────────────────

router.delete('/disconnect', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { rowCount } = await query(
      `DELETE FROM zoom_tokens WHERE user_id = $1`,
      [req.user!.id]
    );
    if (!rowCount) return notFound(res, 'Zoom account not connected');
    return ok(res, null, 'Zoom disconnected');
  } catch {
    return serverError(res);
  }
});

export default router;
