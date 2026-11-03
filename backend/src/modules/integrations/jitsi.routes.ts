import { Router, Response } from 'express';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok } from '../../utils/response';

const router = Router();

// ── helpers ────────────────────────────────────────────────────────────────

function randomAlphaNum(length: number): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

// ── POST /api/integrations/jitsi/meeting ──────────────────────────────────

router.post('/meeting', requireAuth, async (req: AuthRequest, res: Response) => {
  const { topic } = req.body as { topic?: string };

  let room: string;
  if (topic) {
    const slug = slugify(topic);
    const suffix = randomAlphaNum(4);
    room = `pulse-${slug}-${suffix}`;
  } else {
    room = `pulse-meeting-${randomAlphaNum(6)}`;
  }

  const url = `https://meet.jit.si/${room}`;

  return ok(res, { url, room, topic: topic || null });
});

export default router;
