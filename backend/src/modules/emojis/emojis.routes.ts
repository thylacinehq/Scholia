import { Router, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, notFound, forbidden, badRequest, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

async function ensureTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS custom_emojis (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      tenant_id UUID NOT NULL,
      name VARCHAR(50) NOT NULL,
      storage_url TEXT NOT NULL,
      created_by UUID NOT NULL REFERENCES users(id),
      created_at TIMESTAMPTZ DEFAULT now(),
      UNIQUE (workspace_id, name)
    )
  `);
}
ensureTables().catch(console.error);

const uploadsDir = path.join(process.cwd(), 'uploads', 'emoji');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.png';
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 512 * 1024 }, // 512KB max for emoji
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/png', 'image/gif', 'image/webp', 'image/jpeg'];
    cb(null, allowed.includes(file.mimetype));
  },
});

// GET /emojis — list custom emoji for workspace
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT ce.id, ce.name, ce.storage_url, ce.created_at, u.display_name AS created_by_name
      FROM custom_emojis ce
      JOIN workspaces w ON w.id = ce.workspace_id
      JOIN workspace_members wm ON wm.workspace_id = w.id AND wm.user_id = $1
      LEFT JOIN users u ON u.id = ce.created_by
      WHERE ce.tenant_id = $2
      ORDER BY ce.name ASC
    `, [req.user!.id, req.user!.tenantId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /emojis — upload custom emoji
router.post('/', upload.single('file'), async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) {
    return forbidden(res, 'Only admins can add custom emoji');
  }
  const { name, workspaceId } = req.body as { name: string; workspaceId: string };
  if (!name || !workspaceId || !req.file) return badRequest(res, 'name, workspaceId, and file required');

  const emojiName = name.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!emojiName || emojiName.length > 50) return badRequest(res, 'Invalid emoji name');

  const storageUrl = `/uploads/emoji/${req.file.filename}`;
  try {
    const { rows } = await query(`
      INSERT INTO custom_emojis (workspace_id, tenant_id, name, storage_url, created_by)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (workspace_id, name) DO UPDATE SET storage_url = EXCLUDED.storage_url
      RETURNING *
    `, [workspaceId, req.user!.tenantId, emojiName, storageUrl, req.user!.id]);
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /emojis/:name
router.delete('/:name', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) {
    return forbidden(res, 'Only admins can delete custom emoji');
  }
  try {
    const { rows } = await query(`
      DELETE FROM custom_emojis
      WHERE name = $1 AND tenant_id = $2
      RETURNING storage_url
    `, [req.params.name, req.user!.tenantId]);
    if (!rows.length) return notFound(res, 'Emoji not found');
    // Delete file
    const filePath = path.join(process.cwd(), rows[0].storage_url);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
