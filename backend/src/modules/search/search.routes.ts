import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import pool from '../../database/db';
import { ok, badRequest, serverError } from '../../utils/response';
import { AuthRequest } from '../../types';
import { generateEmbedding, isPgvectorAvailable, processEmbeddingBackfill } from '../../utils/embeddings';

const router = Router();

// GET /api/search?q=...&type=tasks&boardId=&assigneeId=&statusCategory=&tagId=&dueBefore=&dueAfter=&mode=keyword|semantic
async function doTaskSearch(
  tenantId: string, searchTerm: string, take: number,
  boardId?: string, assigneeId?: string, statusCategory?: string,
  tagId?: string, dueBefore?: string, dueAfter?: string
): Promise<unknown[]> {
  let q = `
    SELECT t.id, t.title, t.description, t.priority, t.due_date, t.created_at,
      bs.name AS status_name, bs.color AS status_color, bs.category AS status_category,
      b.name AS board_name, b.id AS board_id,
      COALESCE(json_agg(DISTINCT jsonb_build_object('display_name', u.display_name)) FILTER (WHERE u.id IS NOT NULL), '[]') AS assignees
    FROM tasks t
    LEFT JOIN board_statuses bs ON bs.id = t.status_id
    LEFT JOIN boards b ON b.id = t.board_id
    LEFT JOIN task_assignees ta ON ta.task_id = t.id
    LEFT JOIN users u ON u.id = ta.user_id
    WHERE t.tenant_id = $1 AND t.archived_at IS NULL
      AND (t.title ILIKE $2 OR t.description ILIKE $2)
  `;
  const params: unknown[] = [tenantId, `%${searchTerm}%`];
  let idx = 3;

  if (boardId) { q += ` AND t.board_id = $${idx++}`; params.push(boardId); }
  if (assigneeId) {
    q += ` AND EXISTS (SELECT 1 FROM task_assignees ta2 WHERE ta2.task_id = t.id AND ta2.user_id = $${idx++})`;
    params.push(assigneeId);
  }
  if (statusCategory) { q += ` AND bs.category = $${idx++}`; params.push(statusCategory); }
  if (tagId) {
    q += ` AND EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = t.id AND tt.tag_id = $${idx++})`;
    params.push(tagId);
  }
  if (dueBefore) { q += ` AND t.due_date < $${idx++}`; params.push(dueBefore); }
  if (dueAfter) { q += ` AND t.due_date > $${idx++}`; params.push(dueAfter); }

  q += ` GROUP BY t.id, bs.name, bs.color, bs.category, b.name, b.id ORDER BY t.updated_at DESC LIMIT $${idx}`;
  params.push(take);

  const { rows } = await pool.query(q, params);
  return rows;
}

// GET /api/search?q=...&type=messages|channels|users|files&mode=keyword|semantic
router.get('/', requireAuth, async (req: AuthRequest, res) => {
  const {
    q, type = 'messages', mode = 'keyword',
    channelId, before, after, from, limit = '20',
  } = req.query as Record<string, string>;

  if (!q || q.trim().length < 2) return badRequest(res, 'Query must be at least 2 characters');

  const tenantId  = req.user!.tenantId;
  const userId    = req.user!.id;
  const take      = Math.min(parseInt(limit) || 20, 50);
  const searchTerm = q.trim();

  try {
    if (type === 'messages') {
      // ── Semantic search ────────────────────────────────────────────────────
      if (mode === 'semantic') {
        if (!isPgvectorAvailable()) {
          return badRequest(res, 'Semantic search unavailable (pgvector not installed)');
        }

        const embedding = await generateEmbedding(searchTerm);
        if (!embedding) {
          // No embedding provider — graceful fallback to keyword
          return doKeywordSearch(res, tenantId, userId, searchTerm, take, channelId, from, before, after);
        }

        const vectorStr = `[${embedding.join(',')}]`;
        let semQuery = `
          SELECT
            m.id, m.content, m.created_at, m.is_edited, m.thread_id,
            u.display_name, u.avatar_url,
            c.id AS channel_id, c.name AS channel_name, c.type AS channel_type,
            ROUND((1 - (me.embedding <=> $2::vector))::numeric, 4) AS similarity,
            LEFT(m.content, 200) AS excerpt
          FROM messages m
          JOIN message_embeddings me ON me.message_id = m.id
          JOIN users u ON u.id = m.user_id
          JOIN channels c ON c.id = m.channel_id
          JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = $3
          WHERE m.tenant_id = $1
            AND m.is_deleted = false
            AND m.thread_id IS NULL
            AND (1 - (me.embedding <=> $2::vector)) > 0.25
        `;
        const semParams: (string | number)[] = [tenantId, vectorStr, userId];
        let idx = 4;

        if (channelId) { semQuery += ` AND m.channel_id = $${idx++}`; semParams.push(channelId); }
        if (from)      { semQuery += ` AND u.display_name ILIKE $${idx++}`; semParams.push(`%${from}%`); }
        if (before)    { semQuery += ` AND m.created_at < $${idx++}`; semParams.push(before); }
        if (after)     { semQuery += ` AND m.created_at > $${idx++}`; semParams.push(after); }

        semQuery += ` ORDER BY me.embedding <=> $2::vector LIMIT $${idx}`;
        semParams.push(take);

        const result = await pool.query(semQuery, semParams);
        return ok(res, { type: 'messages', mode: 'semantic', results: result.rows, query: searchTerm });
      }

      // ── Keyword search (default) ───────────────────────────────────────────
      return doKeywordSearch(res, tenantId, userId, searchTerm, take, channelId, from, before, after);

    } else if (type === 'channels') {
      const result = await pool.query(
        `SELECT c.id, c.name, c.description, c.type, c.topic,
                COUNT(cm2.user_id) AS member_count
         FROM channels c
         JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = $1
         LEFT JOIN channel_members cm2 ON cm2.channel_id = c.id
         WHERE c.tenant_id = $2
           AND c.is_archived = false
           AND (c.name ILIKE $3 OR c.description ILIKE $3)
         GROUP BY c.id
         ORDER BY c.name ASC
         LIMIT $4`,
        [userId, tenantId, `%${searchTerm}%`, take]
      );
      return ok(res, { type: 'channels', results: result.rows, query: searchTerm });

    } else if (type === 'users') {
      const result = await pool.query(
        `SELECT id, display_name, first_name, last_name, email, avatar_url, status_text, status_emoji, presence, role
         FROM users
         WHERE tenant_id = $1
           AND is_active = true
           AND (display_name ILIKE $2 OR email ILIKE $2 OR username ILIKE $2 OR first_name ILIKE $2 OR last_name ILIKE $2)
         ORDER BY display_name ASC
         LIMIT $3`,
        [tenantId, `%${searchTerm}%`, take]
      );
      return ok(res, { type: 'users', results: result.rows, query: searchTerm });

    } else if (type === 'files') {
      const result = await pool.query(
        `SELECT f.id, f.original_filename, f.mime_type, f.size_bytes, f.storage_url, f.created_at,
                u.display_name AS uploader_name,
                c.name AS channel_name, c.id AS channel_id
         FROM files f
         JOIN users u ON u.id = f.user_id
         LEFT JOIN channels c ON c.id = f.channel_id
         JOIN channel_members cm ON cm.channel_id = f.channel_id AND cm.user_id = $3
         WHERE f.tenant_id = $1
           AND f.original_filename ILIKE $2
         ORDER BY f.created_at DESC
         LIMIT $4`,
        [tenantId, `%${searchTerm}%`, userId, take]
      );
      return ok(res, { type: 'files', results: result.rows, query: searchTerm });

    } else if (type === 'tasks') {
      const { boardId, assigneeId, statusCategory, tagId, dueBefore, dueAfter } = req.query as Record<string, string>;
      if (mode === 'semantic' && isPgvectorAvailable()) {
        const embedding = await generateEmbedding(searchTerm);
        if (embedding) {
          const vectorStr = `[${embedding.join(',')}]`;
          let semQ = `
            SELECT t.id, t.title, t.description, t.priority, t.due_date, t.created_at,
              bs.name AS status_name, bs.color AS status_color, bs.category AS status_category,
              b.name AS board_name, b.id AS board_id,
              ROUND((1 - (te.embedding <=> $2::vector))::numeric, 4) AS similarity
            FROM tasks t
            JOIN task_embeddings te ON te.task_id = t.id
            LEFT JOIN board_statuses bs ON bs.id = t.status_id
            LEFT JOIN boards b ON b.id = t.board_id
            WHERE t.tenant_id = $1 AND t.archived_at IS NULL
              AND (1 - (te.embedding <=> $2::vector)) > 0.25
          `;
          const semParams: unknown[] = [tenantId, vectorStr];
          let semIdx = 3;
          if (boardId) { semQ += ` AND t.board_id = $${semIdx++}`; semParams.push(boardId); }
          semQ += ` ORDER BY te.embedding <=> $2::vector LIMIT $${semIdx}`;
          semParams.push(take);
          const result = await pool.query(semQ, semParams);
          return ok(res, { type: 'tasks', mode: 'semantic', results: result.rows, query: searchTerm });
        }
      }
      const results = await doTaskSearch(tenantId, searchTerm, take, boardId, assigneeId, statusCategory, tagId, dueBefore, dueAfter);
      return ok(res, { type: 'tasks', mode: 'keyword', results, query: searchTerm });
    }

    return badRequest(res, 'Invalid search type');
  } catch (err) {
    console.error('Search error:', err);
    return serverError(res);
  }
});

// GET /api/search/status — check whether semantic search is available
router.get('/status', requireAuth, (_req, res) => {
  return ok(res, { semantic_search_available: isPgvectorAvailable() });
});

// POST /api/search/backfill-tasks — generate task embeddings (admin only)
router.post('/backfill-tasks', requireAuth, async (req: AuthRequest, res) => {
  if (!['admin', 'owner'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  if (!isPgvectorAvailable()) {
    return badRequest(res, 'pgvector is not installed — semantic search unavailable');
  }
  const tenantId = req.user!.tenantId;

  // Fire and forget
  (async () => {
    let offset = 0;
    const batchSize = 50;
    while (true) {
      const { rows } = await pool.query(
        `SELECT t.id, t.title, t.description FROM tasks t
         LEFT JOIN task_embeddings te ON te.task_id = t.id
         WHERE t.tenant_id = $1 AND t.archived_at IS NULL AND te.task_id IS NULL
         ORDER BY t.created_at DESC LIMIT $2 OFFSET $3`,
        [tenantId, batchSize, offset]
      );
      if (!rows.length) break;
      const crypto = require('crypto');
      for (const task of rows) {
        const content = `${task.title} ${task.description || ''}`;
        const embedding = await generateEmbedding(content);
        if (embedding) {
          const hash = crypto.createHash('md5').update(content).digest('hex');
          await pool.query(
            `INSERT INTO task_embeddings (task_id, tenant_id, embedding, content_hash, updated_at)
             VALUES ($1, $2, $3::vector, $4, NOW())
             ON CONFLICT (task_id) DO UPDATE SET embedding=$3::vector, content_hash=$4, updated_at=NOW()
             WHERE task_embeddings.content_hash != $4`,
            [task.id, tenantId, JSON.stringify(embedding), hash]
          ).catch(() => {});
        }
        await new Promise(r => setTimeout(r, 50));
      }
      offset += batchSize;
    }
    console.log(`Task embedding backfill done for tenant ${tenantId}`);
  })().catch(err => console.error('Task backfill error:', err));

  return ok(res, { message: 'Task embedding backfill started in background' });
});

// POST /api/search/backfill — generate embeddings for all existing messages (admin only)
router.post('/backfill', requireAuth, async (req: AuthRequest, res) => {
  if (!['admin', 'owner'].includes(req.user!.role)) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  if (!isPgvectorAvailable()) {
    return badRequest(res, 'pgvector is not installed — semantic search unavailable');
  }

  const tenantId = req.user!.tenantId;
  processEmbeddingBackfill(tenantId)
    .then(n => console.log(`Backfill done: ${n} embeddings for tenant ${tenantId}`))
    .catch(err => console.error('Backfill error:', err));

  return ok(res, { message: 'Embedding backfill started in background' });
});

export default router;

// ── helpers ───────────────────────────────────────────────────────────────────

async function doKeywordSearch(
  res: any, tenantId: string, userId: string, searchTerm: string,
  take: number, channelId?: string, from?: string, before?: string, after?: string
) {
  let q = `
    SELECT
      m.id, m.content, m.created_at, m.is_edited, m.thread_id,
      u.display_name, u.avatar_url,
      c.id AS channel_id, c.name AS channel_name, c.type AS channel_type,
      ts_headline('english', m.content, plainto_tsquery('english', $2),
        'MaxFragments=1,MaxWords=20,MinWords=5') AS excerpt
    FROM messages m
    JOIN users u ON u.id = m.user_id
    JOIN channels c ON c.id = m.channel_id
    JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = $3
    WHERE m.tenant_id = $1
      AND m.is_deleted = false
      AND m.thread_id IS NULL
      AND to_tsvector('english', m.content) @@ plainto_tsquery('english', $2)
  `;
  const params: (string | number)[] = [tenantId, searchTerm, userId];
  let idx = 4;

  if (channelId) { q += ` AND m.channel_id = $${idx++}`; params.push(channelId); }
  if (from)      { q += ` AND u.display_name ILIKE $${idx++}`; params.push(`%${from}%`); }
  if (before)    { q += ` AND m.created_at < $${idx++}`; params.push(before); }
  if (after)     { q += ` AND m.created_at > $${idx++}`; params.push(after); }

  q += ` ORDER BY ts_rank(to_tsvector('english', m.content), plainto_tsquery('english', $2)) DESC, m.created_at DESC LIMIT $${idx}`;
  params.push(take);

  const result = await pool.query(q, params);
  return ok(res, { type: 'messages', mode: 'keyword', results: result.rows, query: searchTerm });
}
