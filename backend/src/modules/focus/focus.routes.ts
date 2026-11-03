import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import pool from '../../database/db';
import { ok, badRequest, serverError } from '../../utils/response';
import { AuthRequest } from '../../types';
import axios from 'axios';

const router = Router();

// GET /api/focus/current
router.get('/current', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  try {
    const result = await pool.query(
      `SELECT * FROM focus_sessions WHERE user_id = $1 AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1`,
      [userId]
    );
    return ok(res, result.rows[0] || null);
  } catch {
    return serverError(res);
  }
});

// POST /api/focus/start
router.post('/start', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const tenantId = req.user!.tenantId;
  const { durationMinutes = 25 } = req.body;

  try {
    // End any existing session
    await pool.query(
      `UPDATE focus_sessions SET ended_at = NOW() WHERE user_id = $1 AND ended_at IS NULL`,
      [userId]
    );

    const endsAt = new Date(Date.now() + durationMinutes * 60 * 1000);
    const result = await pool.query(
      `INSERT INTO focus_sessions (user_id, tenant_id, duration_minutes, ends_at)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [userId, tenantId, durationMinutes, endsAt]
    );

    // Update user presence to dnd
    await pool.query(
      `UPDATE users SET presence = 'dnd', status_text = 'In focus mode', updated_at = NOW()
       WHERE id = $1`,
      [userId]
    );

    return ok(res, result.rows[0]);
  } catch {
    return serverError(res);
  }
});

// POST /api/focus/end
router.post('/end', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user!.id;

  try {
    const session = await pool.query(
      `UPDATE focus_sessions SET ended_at = NOW()
       WHERE user_id = $1 AND ended_at IS NULL
       RETURNING *`,
      [userId]
    );

    // Restore presence
    await pool.query(
      `UPDATE users SET presence = 'online', status_text = NULL, updated_at = NOW()
       WHERE id = $1`,
      [userId]
    );

    return ok(res, session.rows[0] || null);
  } catch {
    return serverError(res);
  }
});

// GET /api/focus/history
router.get('/history', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  try {
    const result = await pool.query(
      `SELECT * FROM focus_sessions WHERE user_id = $1 ORDER BY started_at DESC LIMIT 30`,
      [userId]
    );
    return ok(res, result.rows);
  } catch {
    return serverError(res);
  }
});

// POST /api/focus/catchup — AI-generated summary of what happened while in focus
router.post('/catchup', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.user!.id;
  const tenantId = req.user!.tenantId;
  const { sessionId, channelIds } = req.body;

  try {
    // Get messages during the focus session
    let sinceTime: Date;
    if (sessionId) {
      const sess = await pool.query('SELECT started_at FROM focus_sessions WHERE id = $1 AND user_id = $2', [sessionId, userId]);
      sinceTime = sess.rows[0]?.started_at || new Date(Date.now() - 3600000);
    } else {
      sinceTime = new Date(Date.now() - 3600000); // last hour default
    }

    const channelFilter = channelIds?.length
      ? `AND m.channel_id = ANY($4::uuid[])`
      : '';
    const params: unknown[] = [tenantId, userId, sinceTime];
    if (channelIds?.length) params.push(channelIds);

    const messages = await pool.query(
      `SELECT m.content, u.display_name, c.name AS channel_name, m.created_at
       FROM messages m
       JOIN users u ON u.id = m.user_id
       JOIN channels c ON c.id = m.channel_id
       JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = $2
       WHERE m.tenant_id = $1
         AND m.is_deleted = false
         AND m.thread_id IS NULL
         AND m.created_at > $3
         ${channelFilter}
       ORDER BY m.created_at ASC
       LIMIT 200`,
      params
    );

    if (!messages.rows.length) {
      return ok(res, { summary: 'No new messages during your focus session.', sessionId });
    }

    // Get active AI provider
    const provider = await pool.query(
      `SELECT * FROM ai_providers WHERE is_active = true ORDER BY chat_priority ASC LIMIT 1`
    );

    if (!provider.rows.length) {
      // Fallback: simple rule-based summary
      const channelGroups: Record<string, string[]> = {};
      for (const msg of messages.rows) {
        if (!channelGroups[msg.channel_name]) channelGroups[msg.channel_name] = [];
        channelGroups[msg.channel_name].push(`${msg.display_name}: ${msg.content.substring(0, 100)}`);
      }
      const lines = Object.entries(channelGroups).map(([ch, msgs]) =>
        `**#${ch}** — ${msgs.length} message${msgs.length > 1 ? 's' : ''}${msgs.length <= 3 ? ': ' + msgs.join(' | ') : ''}`
      );
      return ok(res, { summary: lines.join('\n'), sessionId, messageCount: messages.rows.length });
    }

    const p = provider.rows[0];
    const transcript = messages.rows.map(m =>
      `[#${m.channel_name}] ${m.display_name}: ${m.content}`
    ).join('\n');

    const prompt = `You are a workspace assistant. Summarize the following messages that arrived during a focus session. Be concise, highlight important decisions, action items, and anything that needs attention. Group by channel.\n\nMessages:\n${transcript}\n\nProvide a brief, scannable summary:`;

    let summary = '';
    try {
      if (p.provider_format === 'anthropic') {
        const response = await axios.post(
          `${p.base_url || 'https://api.anthropic.com'}/v1/messages`,
          { model: p.model_id, max_tokens: 500, messages: [{ role: 'user', content: prompt }] },
          { headers: { 'x-api-key': p.api_key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' } }
        );
        summary = response.data.content[0]?.text || '';
      } else if (p.provider_format === 'google') {
        const response = await axios.post(
          `${p.base_url || 'https://generativelanguage.googleapis.com'}/v1beta/models/${p.model_id}:generateContent?key=${p.api_key}`,
          { contents: [{ parts: [{ text: prompt }] }] }
        );
        summary = response.data.candidates[0]?.content?.parts[0]?.text || '';
      } else {
        // openai-compatible
        const response = await axios.post(
          `${p.base_url || 'https://api.openai.com'}/v1/chat/completions`,
          { model: p.model_id, messages: [{ role: 'user', content: prompt }], max_tokens: 500 },
          { headers: { Authorization: `Bearer ${p.api_key}` } }
        );
        summary = response.data.choices[0]?.message?.content || '';
      }
    } catch (aiErr) {
      console.error('AI summary error:', aiErr);
      // Fallback
      summary = `${messages.rows.length} messages arrived across ${Object.keys(messages.rows.reduce((a: Record<string, boolean>, m) => { a[m.channel_name] = true; return a; }, {})).length} channels.`;
    }

    // Save summary to session
    if (sessionId) {
      await pool.query(
        `UPDATE focus_sessions SET summary_generated = true, summary_text = $1 WHERE id = $2`,
        [summary, sessionId]
      );
    }

    return ok(res, { summary, sessionId, messageCount: messages.rows.length });
  } catch (err) {
    console.error('Catchup error:', err);
    return serverError(res);
  }
});

export default router;
