import { Router, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

async function ensureTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS channel_sections (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL,
      workspace_id UUID NOT NULL,
      name TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      is_collapsed BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS channel_section_items (
      section_id UUID NOT NULL REFERENCES channel_sections(id) ON DELETE CASCADE,
      channel_id UUID NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (section_id, channel_id)
    )
  `);
}
ensureTables().catch(console.error);

// GET /workspaces/:workspaceId/sections
router.get('/workspaces/:workspaceId/sections', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT s.*,
        COALESCE(
          json_agg(csi.channel_id ORDER BY csi.position) FILTER (WHERE csi.channel_id IS NOT NULL),
          '[]'
        ) AS channel_ids
      FROM channel_sections s
      LEFT JOIN channel_section_items csi ON csi.section_id = s.id
      WHERE s.user_id = $1 AND s.workspace_id = $2
      GROUP BY s.id ORDER BY s.position ASC
    `, [req.user!.id, req.params.workspaceId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /workspaces/:workspaceId/sections
router.post('/workspaces/:workspaceId/sections', async (req: AuthRequest, res: Response) => {
  const { name } = req.body as { name: string };
  if (!name?.trim()) return badRequest(res, 'name required');

  try {
    const { rows: existing } = await query(
      'SELECT MAX(position) AS max_pos FROM channel_sections WHERE user_id = $1 AND workspace_id = $2',
      [req.user!.id, req.params.workspaceId]
    );
    const nextPos = (existing[0]?.max_pos ?? -1) + 1;

    const { rows } = await query(`
      INSERT INTO channel_sections (user_id, workspace_id, name, position)
      VALUES ($1, $2, $3, $4) RETURNING *
    `, [req.user!.id, req.params.workspaceId, name.trim(), nextPos]);
    return created(res, { ...rows[0], channel_ids: [] });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /sections/:id
router.patch('/sections/:id', async (req: AuthRequest, res: Response) => {
  const { name, is_collapsed, position } = req.body as {
    name?: string; is_collapsed?: boolean; position?: number;
  };
  try {
    const { rows } = await query(`
      UPDATE channel_sections SET
        name = COALESCE($1, name),
        is_collapsed = COALESCE($2, is_collapsed),
        position = COALESCE($3, position)
      WHERE id = $4 AND user_id = $5
      RETURNING *
    `, [name || null, is_collapsed ?? null, position ?? null, req.params.id, req.user!.id]);
    if (!rows.length) return notFound(res, 'Section not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /sections/:id
router.delete('/sections/:id', async (req: AuthRequest, res: Response) => {
  try {
    await query('DELETE FROM channel_sections WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.id]);
    return ok(res, null, 'Deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PUT /sections/:id/channels — set channels in section
router.put('/sections/:id/channels', async (req: AuthRequest, res: Response) => {
  const { channel_ids } = req.body as { channel_ids: string[] };
  if (!Array.isArray(channel_ids)) return badRequest(res, 'channel_ids array required');

  try {
    const { rows: section } = await query(
      'SELECT id FROM channel_sections WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.id]
    );
    if (!section.length) return notFound(res, 'Section not found');

    await query('DELETE FROM channel_section_items WHERE section_id = $1', [req.params.id]);

    if (channel_ids.length) {
      const vals = channel_ids.map((cid, i) => `($1, $${i + 2}, ${i})`).join(', ');
      await query(
        `INSERT INTO channel_section_items (section_id, channel_id, position) VALUES ${vals}`,
        [req.params.id, ...channel_ids]
      );
    }
    return ok(res, { channel_ids });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
