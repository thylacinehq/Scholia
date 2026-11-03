import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, badRequest, notFound, serverError } from '../../utils/response';
import { callAI } from '../../utils/ai';

const router = Router();
router.use(requireAuth);

// POST /messages/channels/:channelId/summarize — summarize last N channel messages
router.post('/channels/:channelId/summarize', async (req: AuthRequest, res: Response) => {
  const limit = Math.min(parseInt(String(req.body.limit || '100')), 200);

  try {
    const { rows: membership } = await query(
      'SELECT 1 FROM channel_members WHERE channel_id = $1 AND user_id = $2',
      [req.params.channelId, req.user!.id]
    );
    if (!membership.length) return notFound(res, 'Channel not found');

    const channelRes = await query(
      'SELECT name FROM channels WHERE id = $1', [req.params.channelId]
    );

    const { rows: messages } = await query(`
      SELECT m.content, u.display_name, m.created_at
      FROM messages m JOIN users u ON u.id = m.user_id
      WHERE m.channel_id = $1 AND m.is_deleted = false AND m.thread_id IS NULL
        AND m.metadata->>'type' IS NULL
      ORDER BY m.created_at DESC LIMIT $2
    `, [req.params.channelId, limit]);

    if (!messages.length) return ok(res, { summary: 'No messages to summarize.' });

    const transcript = messages.reverse().map(m =>
      `${m.display_name}: ${m.content}`
    ).join('\n');

    const prompt = `Summarize the following conversation from the #${channelRes.rows[0]?.name || 'channel'} channel. Be concise and highlight key decisions, action items, and important updates. Use bullet points.\n\nConversation:\n${transcript}\n\nSummary:`;

    const summary = await callAI(prompt, 500) ||
      `${messages.length} messages in this channel. No AI provider configured.`;

    return ok(res, { summary, messageCount: messages.length });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /messages/:id/summarize — summarize a thread
router.post('/messages/:id/summarize', async (req: AuthRequest, res: Response) => {
  try {
    const { rows: parent } = await query(`
      SELECT m.*, u.display_name FROM messages m JOIN users u ON u.id = m.user_id
      WHERE m.id = $1 AND m.tenant_id = $2 AND m.is_deleted = false
    `, [req.params.id, req.user!.tenantId]);

    if (!parent.length) return notFound(res, 'Message not found');

    const { rows: replies } = await query(`
      SELECT m.content, u.display_name FROM messages m JOIN users u ON u.id = m.user_id
      WHERE m.thread_id = $1 AND m.is_deleted = false ORDER BY m.created_at ASC
    `, [req.params.id]);

    if (!replies.length) return ok(res, { summary: 'No replies to summarize.' });

    const transcript = [
      `${parent[0].display_name}: ${parent[0].content}`,
      ...replies.map(r => `${r.display_name}: ${r.content}`),
    ].join('\n');

    const prompt = `Summarize this thread discussion. Be concise, highlight conclusions, decisions, and action items.\n\nThread:\n${transcript}\n\nSummary:`;

    const summary = await callAI(prompt, 400) ||
      `Thread with ${replies.length} replies. No AI provider configured.`;

    return ok(res, { summary, replyCount: replies.length });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
