import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, serverError } from '../../utils/response';
import { callAI } from '../../utils/ai';

const router = Router();
router.use(requireAuth);

// GET /digest/morning — AI-powered morning digest
router.get('/morning', async (req: AuthRequest, res: Response) => {
  try {
    // 1. Get user's last_active_at
    const { rows: userRows } = await query(
      'SELECT last_active_at FROM users WHERE id = $1',
      [req.user!.id]
    );

    const since = userRows[0]?.last_active_at || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // 2. Get all messages across user's channels since that timestamp
    const { rows: messages } = await query(`
      SELECT m.content, m.created_at,
        u.display_name AS author,
        c.name AS channel_name, c.id AS channel_id
      FROM messages m
      JOIN users u ON u.id = m.user_id
      JOIN channels c ON c.id = m.channel_id
      JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = $1
      WHERE m.tenant_id = $2
        AND m.is_deleted = false
        AND m.thread_id IS NULL
        AND m.created_at > $3
      ORDER BY m.created_at ASC
      LIMIT 200
    `, [req.user!.id, req.user!.tenantId, since]);

    if (!messages.length) {
      return ok(res, {
        summary: 'No new activity since your last visit. You are all caught up!',
        channels_active: 0,
        messages_since: 0,
        since,
      });
    }

    // 3. Group by channel_name
    const channelGroups: Record<string, typeof messages> = {};
    for (const msg of messages) {
      if (!channelGroups[msg.channel_name]) channelGroups[msg.channel_name] = [];
      channelGroups[msg.channel_name].push(msg);
    }

    const channelsActive = Object.keys(channelGroups).length;

    // 4. Try AI summary
    const transcript = messages.map(m =>
      `[#${m.channel_name}] ${m.author}: ${m.content}`
    ).join('\n');

    const prompt = `Generate a concise morning briefing from these conversations. Highlight: key decisions, action items assigned to people, important announcements, and questions that need answers. Group by channel. Keep it brief and scannable with bullet points.\n\nMessages:\n${transcript}`;

    const aiSummary = await callAI(prompt, 800);

    if (aiSummary) {
      return ok(res, {
        summary: aiSummary,
        channels_active: channelsActive,
        messages_since: messages.length,
        since,
      });
    }

    // 5. Fallback: non-AI digest (counts per channel + most recent message per channel)
    const channelSummaries = Object.entries(channelGroups).map(([name, msgs]) => {
      const last = msgs[msgs.length - 1];
      return `**#${name}** — ${msgs.length} message${msgs.length !== 1 ? 's' : ''}. Latest: "${last.author}: ${last.content.substring(0, 100)}"`;
    });

    return ok(res, {
      summary: channelSummaries.join('\n\n'),
      channels_active: channelsActive,
      messages_since: messages.length,
      since,
    });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
