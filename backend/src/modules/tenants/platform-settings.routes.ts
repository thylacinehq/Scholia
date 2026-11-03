import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireSuperAdmin } from '../../middleware/auth';
import { ok, serverError } from '../../utils/response';

const router = Router();
router.use(requireSuperAdmin);

// GET /super-admin/platform-settings
router.get('/', async (_req, res: Response) => {
  try {
    const { rows } = await query('SELECT key, value FROM platform_settings ORDER BY key ASC');
    const settings: Record<string, string> = {};
    for (const row of rows) {
      settings[row.key] = row.value?.value ?? '';
    }
    return ok(res, settings);
  } catch {
    return serverError(res);
  }
});

// PATCH /super-admin/platform-settings
router.patch('/', async (req, res: Response) => {
  const body = req.body as Record<string, string>;
  try {
    for (const [key, value] of Object.entries(body)) {
      await query(
        `INSERT INTO platform_settings (key, value)
         VALUES ($1, $2::jsonb)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [key, JSON.stringify({ value })]
      );
    }
    return ok(res, null, 'Platform settings saved');
  } catch {
    return serverError(res);
  }
});

export default router;
