import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';
import { broadcastToTenant } from '../../websocket/ws-server';

const router = Router();
router.use(requireAuth);

async function ensureTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS polls (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      message_id UUID,
      channel_id UUID NOT NULL,
      tenant_id UUID NOT NULL,
      question TEXT NOT NULL,
      options JSONB NOT NULL DEFAULT '[]',
      created_by UUID NOT NULL,
      ends_at TIMESTAMPTZ,
      is_closed BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS poll_votes (
      poll_id UUID NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
      user_id UUID NOT NULL,
      option_index INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (poll_id, user_id)
    )
  `);
}
ensureTables().catch(console.error);

// POST /polls/channels/:channelId — create a poll (also creates a message)
router.post('/channels/:channelId', async (req: AuthRequest, res: Response) => {
  const { question, options, ends_at } = req.body as {
    question: string; options: string[]; ends_at?: string;
  };

  if (!question?.trim()) return badRequest(res, 'question required');
  if (!options || options.length < 2 || options.length > 10) {
    return badRequest(res, '2–10 options required');
  }

  try {
    const { rows: membership } = await query(
      'SELECT 1 FROM channel_members WHERE channel_id = $1 AND user_id = $2',
      [req.params.channelId, req.user!.id]
    );
    if (!membership.length) return forbidden(res, 'Not a channel member');

    // Create message first
    const msgId = uuidv4();
    const pollId = uuidv4();

    const pollContent = `📊 **${question}**\n${options.map((o, i) => `${i + 1}. ${o}`).join('\n')}`;

    await query(`
      INSERT INTO messages (id, channel_id, tenant_id, user_id, content, metadata)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [msgId, req.params.channelId, req.user!.tenantId, req.user!.id, pollContent,
        JSON.stringify({ type: 'poll', poll_id: pollId })]);

    await query(`
      INSERT INTO polls (id, message_id, channel_id, tenant_id, question, options, created_by, ends_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [pollId, msgId, req.params.channelId, req.user!.tenantId,
        question.trim(), JSON.stringify(options.map(o => o.trim())),
        req.user!.id, ends_at || null]);

    // Get full message with user info
    const { rows: full } = await query(`
      SELECT m.*, u.display_name, u.avatar_url, u.status_emoji, u.presence
      FROM messages m JOIN users u ON u.id = m.user_id WHERE m.id = $1
    `, [msgId]);

    const pollData = {
      id: pollId, question: question.trim(),
      options: options.map(o => o.trim()),
      votes: [], userVote: null, is_closed: false,
    };

    const fullMsg = { ...full[0], reactions: null, poll: pollData };

    broadcastToTenant(req.user!.tenantId, {
      type: 'message.new',
      payload: { message: fullMsg, channel_id: req.params.channelId },
    });

    return created(res, fullMsg);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /polls/:id — get poll with vote counts
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows: poll } = await query(
      'SELECT * FROM polls WHERE id = $1 AND tenant_id = $2',
      [req.params.id, req.user!.tenantId]
    );
    if (!poll.length) return notFound(res, 'Poll not found');

    const { rows: votes } = await query(
      'SELECT option_index, COUNT(*) as count FROM poll_votes WHERE poll_id = $1 GROUP BY option_index',
      [req.params.id]
    );

    const { rows: userVote } = await query(
      'SELECT option_index FROM poll_votes WHERE poll_id = $1 AND user_id = $2',
      [req.params.id, req.user!.id]
    );

    const totalVotes = votes.reduce((s, v) => s + parseInt(v.count), 0);
    const voteCounts = (poll[0].options as string[]).map((_: string, i: number) => {
      const v = votes.find(v => v.option_index === i);
      const count = v ? parseInt(v.count) : 0;
      return { count, pct: totalVotes > 0 ? Math.round(count / totalVotes * 100) : 0 };
    });

    return ok(res, {
      ...poll[0],
      votes: voteCounts,
      totalVotes,
      userVote: userVote[0]?.option_index ?? null,
    });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /polls/:id/vote — cast or change vote
router.post('/:id/vote', async (req: AuthRequest, res: Response) => {
  const { option_index } = req.body as { option_index: number };

  try {
    const { rows: poll } = await query(
      'SELECT * FROM polls WHERE id = $1 AND tenant_id = $2',
      [req.params.id, req.user!.tenantId]
    );
    if (!poll.length) return notFound(res, 'Poll not found');
    if (poll[0].is_closed) return badRequest(res, 'Poll is closed');
    if (option_index < 0 || option_index >= (poll[0].options as string[]).length) {
      return badRequest(res, 'Invalid option');
    }

    await query(`
      INSERT INTO poll_votes (poll_id, user_id, option_index)
      VALUES ($1, $2, $3)
      ON CONFLICT (poll_id, user_id) DO UPDATE SET option_index = $3, created_at = NOW()
    `, [req.params.id, req.user!.id, option_index]);

    // Broadcast poll update
    broadcastToTenant(req.user!.tenantId, {
      type: 'poll.updated',
      payload: { poll_id: req.params.id, channel_id: poll[0].channel_id, message_id: poll[0].message_id },
    });

    return ok(res, { voted: true, option_index });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /polls/:id/vote — remove vote
router.delete('/:id/vote', async (req: AuthRequest, res: Response) => {
  try {
    await query('DELETE FROM poll_votes WHERE poll_id = $1 AND user_id = $2',
      [req.params.id, req.user!.id]);

    const { rows: poll } = await query('SELECT channel_id, message_id FROM polls WHERE id = $1', [req.params.id]);
    if (poll.length) {
      broadcastToTenant(req.user!.tenantId, {
        type: 'poll.updated',
        payload: { poll_id: req.params.id, channel_id: poll[0].channel_id, message_id: poll[0].message_id },
      });
    }

    return ok(res, { voted: false });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
