import axios from 'axios';
import { query } from '../database/db';

export const EMBEDDING_DIM = 1536;

let pgvectorAvailable = false;

export function isPgvectorAvailable(): boolean {
  return pgvectorAvailable;
}

export async function ensureEmbeddingsTable(): Promise<void> {
  try {
    await query('CREATE EXTENSION IF NOT EXISTS vector');
    await query(`
      CREATE TABLE IF NOT EXISTS message_embeddings (
        message_id UUID PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
        embedding vector(${EMBEDDING_DIM}),
        model_used VARCHAR(100) DEFAULT 'text-embedding-3-small',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    // HNSW index for fast approximate nearest-neighbour cosine search
    await query(`
      CREATE INDEX IF NOT EXISTS idx_message_embeddings_hnsw
      ON message_embeddings USING hnsw (embedding vector_cosine_ops)
    `);
    pgvectorAvailable = true;
    console.log('✓ pgvector enabled — semantic search active');
  } catch (err: any) {
    console.warn('pgvector unavailable, semantic search disabled:', err.message);
  }
}

export async function generateEmbedding(text: string): Promise<number[] | null> {
  if (!text?.trim()) return null;

  // Prefer OpenAI-compatible providers (consistent 1536-dim output)
  const { rows } = await query(
    "SELECT * FROM ai_providers WHERE is_active = true AND provider_format = 'openai' ORDER BY chat_priority ASC LIMIT 1"
  );

  if (rows.length) {
    const p = rows[0];
    try {
      const r = await axios.post(
        `${p.base_url || 'https://api.openai.com'}/v1/embeddings`,
        { model: 'text-embedding-3-small', input: text.slice(0, 8000) },
        { headers: { Authorization: `Bearer ${p.api_key}`, 'Content-Type': 'application/json' }, timeout: 10000 }
      );
      return r.data.data[0]?.embedding || null;
    } catch (err) {
      console.error('Embedding (openai) failed:', (err as any)?.message);
    }
  }

  // Fallback: Google text-embedding-004 (768 dims — pad to 1536 for consistency)
  const { rows: gRows } = await query(
    "SELECT * FROM ai_providers WHERE is_active = true AND provider_format = 'google' ORDER BY chat_priority ASC LIMIT 1"
  );

  if (gRows.length) {
    const p = gRows[0];
    try {
      // Normalize: strip trailing /v1beta or /openai so we control the path
      const rawBase = (p.base_url as string | null) || 'https://generativelanguage.googleapis.com';
      const base = rawBase.replace(/\/(v1beta|openai)\/?$/, '');
      const r = await axios.post(
        `${base}/v1beta/models/text-embedding-004:embedContent?key=${p.api_key}`,
        { content: { parts: [{ text: text.slice(0, 8000) }] } },
        { timeout: 10000 }
      );
      const raw: number[] = r.data.embedding?.values || [];
      // Pad or truncate to EMBEDDING_DIM
      if (raw.length < EMBEDDING_DIM) {
        return [...raw, ...new Array(EMBEDDING_DIM - raw.length).fill(0)];
      }
      return raw.slice(0, EMBEDDING_DIM);
    } catch (err) {
      console.error('Embedding (google) failed:', (err as any)?.message);
    }
  }

  return null;
}

export async function storeEmbedding(messageId: string, embedding: number[]): Promise<void> {
  await query(
    `INSERT INTO message_embeddings (message_id, embedding)
     VALUES ($1, $2::vector)
     ON CONFLICT (message_id) DO UPDATE SET embedding = $2::vector, updated_at = NOW()`,
    [messageId, `[${embedding.join(',')}]`]
  );
}

export async function processEmbeddingBackfill(tenantId: string): Promise<number> {
  const batchSize = 50;
  let offset = 0;
  let total = 0;

  while (true) {
    const { rows } = await query(
      `SELECT m.id, m.content FROM messages m
       LEFT JOIN message_embeddings me ON me.message_id = m.id
       WHERE m.tenant_id = $1 AND m.is_deleted = false AND me.message_id IS NULL
       ORDER BY m.created_at DESC
       LIMIT $2 OFFSET $3`,
      [tenantId, batchSize, offset]
    );

    if (!rows.length) break;

    for (const msg of rows) {
      const embedding = await generateEmbedding(msg.content);
      if (embedding) {
        await storeEmbedding(msg.id, embedding);
        total++;
      }
      // Avoid rate-limit bursts
      await new Promise(r => setTimeout(r, 50));
    }

    offset += batchSize;
  }

  return total;
}
