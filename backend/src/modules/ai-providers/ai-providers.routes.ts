import { Router, Response } from 'express';
import axios from 'axios';
import { query } from '../../database/db';
import { requireSuperAdmin } from '../../middleware/auth';
import { ok, created, badRequest, notFound, serverError } from '../../utils/response';

const router = Router();
router.use(requireSuperAdmin);

// GET /super-admin/ai-providers
router.get('/', async (_req, res: Response) => {
  try {
    const { rows } = await query('SELECT * FROM ai_providers ORDER BY chat_priority ASC');
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /super-admin/ai-providers
router.post('/', async (req, res: Response) => {
  const { name, provider_format, model_id, api_key, base_url,
          chat_priority, template_priority, voice_priority } =
    req.body as Record<string, string | number>;

  if (!name || !provider_format || !model_id) {
    return badRequest(res, 'name, provider_format, and model_id are required');
  }

  try {
    const { rows } = await query(`
      INSERT INTO ai_providers (name, provider_format, model_id, api_key, base_url,
        chat_priority, template_priority, voice_priority)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [name, provider_format, model_id, api_key || null, base_url || null,
        chat_priority || 1, template_priority || 1, voice_priority || 1]);
    return created(res, rows[0], 'AI provider added');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /super-admin/ai-providers/:id
router.patch('/:id', async (req, res: Response) => {
  const { name, model_id, api_key, base_url, chat_priority,
          template_priority, voice_priority, is_active } =
    req.body as Record<string, string | number | boolean>;

  try {
    const { rows } = await query(`
      UPDATE ai_providers SET
        name = COALESCE($1, name),
        model_id = COALESCE($2, model_id),
        api_key = COALESCE($3, api_key),
        base_url = COALESCE($4, base_url),
        chat_priority = COALESCE($5, chat_priority),
        template_priority = COALESCE($6, template_priority),
        voice_priority = COALESCE($7, voice_priority),
        is_active = COALESCE($8, is_active),
        updated_at = NOW()
      WHERE id = $9
      RETURNING *
    `, [name, model_id, api_key, base_url, chat_priority,
        template_priority, voice_priority, is_active, req.params.id]);
    if (!rows.length) return notFound(res, 'Provider not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /super-admin/ai-providers/:id
router.delete('/:id', async (req, res: Response) => {
  try {
    const { rows } = await query(
      'DELETE FROM ai_providers WHERE id = $1 RETURNING id', [req.params.id]
    );
    if (!rows.length) return notFound(res, 'Provider not found');
    return ok(res, null, 'Provider removed');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /super-admin/ai-providers/:id/ping - test provider connectivity
router.post('/:id/ping', async (req, res: Response) => {
  try {
    const { rows } = await query('SELECT * FROM ai_providers WHERE id = $1', [req.params.id]);
    if (!rows.length) return notFound(res, 'Provider not found');

    const provider = rows[0];
    const start = Date.now();
    let latency: number | null = null;
    let status = 'error';

    try {
      const baseUrl = provider.base_url || getDefaultBaseUrl(provider.provider_format);
      await axios.post(`${baseUrl}/chat/completions`, {
        model: provider.model_id,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 1,
      }, {
        headers: {
          'Authorization': `Bearer ${provider.api_key}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      });
      latency = Date.now() - start;
      status = 'active';
    } catch {
      latency = Date.now() - start;
    }

    await query(`
      UPDATE ai_providers SET last_latency_ms = $1, last_pinged_at = NOW(), is_active = $2
      WHERE id = $3
    `, [latency, status === 'active', provider.id]);

    return ok(res, { status, latency_ms: latency });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /super-admin/ai-providers/ping-all
router.post('/ping-all', async (_req, res: Response) => {
  try {
    const { rows } = await query('SELECT * FROM ai_providers');
    const results = await Promise.allSettled(
      rows.map(async (provider) => {
        const start = Date.now();
        try {
          const baseUrl = provider.base_url || getDefaultBaseUrl(provider.provider_format);
          await axios.post(`${baseUrl}/chat/completions`, {
            model: provider.model_id,
            messages: [{ role: 'user', content: 'ping' }],
            max_tokens: 1,
          }, {
            headers: { 'Authorization': `Bearer ${provider.api_key}` },
            timeout: 10000,
          });
          const latency = Date.now() - start;
          await query(
            'UPDATE ai_providers SET last_latency_ms = $1, last_pinged_at = NOW(), is_active = true WHERE id = $2',
            [latency, provider.id]
          );
          return { id: provider.id, name: provider.name, status: 'active', latency_ms: latency };
        } catch {
          const latency = Date.now() - start;
          await query(
            'UPDATE ai_providers SET last_latency_ms = $1, last_pinged_at = NOW() WHERE id = $2',
            [latency, provider.id]
          );
          return { id: provider.id, name: provider.name, status: 'error', latency_ms: latency };
        }
      })
    );
    const data = results.map(r => r.status === 'fulfilled' ? r.value : null).filter(Boolean);
    return ok(res, data);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

function getDefaultBaseUrl(format: string): string {
  switch (format) {
    case 'google': return 'https://generativelanguage.googleapis.com/v1beta/openai';
    case 'anthropic': return 'https://api.anthropic.com/v1';
    default: return 'https://api.openai.com/v1';
  }
}

export default router;
