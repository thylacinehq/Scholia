import axios from 'axios';
import { query } from '../database/db';

const DEFAULT_BASE_URLS: Record<string, string> = {
  anthropic: 'https://api.anthropic.com',
  google:    'https://generativelanguage.googleapis.com/v1beta/openai',
  openai:    'https://api.openai.com/v1',
};

export async function callAI(prompt: string, maxTokens = 600): Promise<string | null> {
  const { rows } = await query(
    'SELECT * FROM ai_providers WHERE is_active = true ORDER BY chat_priority ASC LIMIT 1'
  );
  if (!rows.length) return null;
  const p = rows[0];

  try {
    if (p.provider_format === 'anthropic') {
      const base = (p.base_url as string | null)?.replace(/\/$/, '') || DEFAULT_BASE_URLS.anthropic;
      const r = await axios.post(
        `${base}/v1/messages`,
        { model: p.model_id, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] },
        { headers: { 'x-api-key': p.api_key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' } }
      );
      return r.data.content[0]?.text || null;
    } else {
      // Google (via OpenAI-compatible endpoint) and OpenAI both use /chat/completions + Bearer
      const defaultBase = p.provider_format === 'google'
        ? DEFAULT_BASE_URLS.google
        : DEFAULT_BASE_URLS.openai;
      const base = (p.base_url as string | null)?.replace(/\/$/, '') || defaultBase;
      // If stored base_url doesn't already end with openai-compat path, append it for google
      const url = p.provider_format === 'google' && !base.includes('/openai')
        ? `${base}/openai/chat/completions`
        : `${base}/chat/completions`;
      const r = await axios.post(
        url,
        { model: p.model_id, messages: [{ role: 'user', content: prompt }], max_tokens: maxTokens },
        { headers: { Authorization: `Bearer ${p.api_key}`, 'Content-Type': 'application/json' } }
      );
      return r.data.choices[0]?.message?.content || null;
    }
  } catch (err) {
    console.error('AI call failed:', (err as { message?: string })?.message || err);
    return null;
  }
}
