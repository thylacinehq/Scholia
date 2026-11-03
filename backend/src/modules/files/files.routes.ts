import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../../middleware/auth';
import pool from '../../database/db';
import { ok, badRequest, notFound, forbidden, serverError } from '../../utils/response';
import { AuthRequest } from '../../types';

const router = Router();

const uploadsDir = path.join(__dirname, '..', '..', '..', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
      'application/pdf',
      'text/plain', 'text/csv', 'text/markdown',
      'application/json',
      'application/zip', 'application/x-zip-compressed',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'video/mp4', 'video/webm',
      'audio/mpeg', 'audio/wav', 'audio/ogg',
    ];
    if (allowed.includes(file.mimetype)) return cb(null, true);
    cb(new Error('File type not allowed'));
  },
});

// POST /api/files/upload
router.post('/upload', requireAuth, upload.array('files', 10), async (req: AuthRequest, res) => {
  const files = req.files as Express.Multer.File[];
  if (!files?.length) return badRequest(res, 'No files uploaded');

  const { channelId, messageId } = req.body;
  const tenantId = req.user!.tenantId;
  const userId = req.user!.id;

  try {
    const inserted = await Promise.all(files.map(async (file) => {
      const storageUrl = `/uploads/${file.filename}`;
      const result = await pool.query(
        `INSERT INTO files (channel_id, message_id, tenant_id, user_id, filename, original_filename, mime_type, size_bytes, storage_path, storage_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, filename, original_filename, mime_type, size_bytes, storage_url, created_at`,
        [channelId || null, messageId || null, tenantId, userId,
         file.filename, file.originalname, file.mimetype,
         file.size, file.path, storageUrl]
      );
      return result.rows[0];
    }));

    return ok(res, inserted);
  } catch (err) {
    console.error('File upload error:', err);
    return serverError(res);
  }
});

// PATCH /api/files/:id/attach — attach file to a message after posting
router.patch('/:id/attach', requireAuth, async (req: AuthRequest, res) => {
  const { messageId } = req.body;
  const { id } = req.params;
  const tenantId = req.user!.tenantId;

  try {
    const result = await pool.query(
      `UPDATE files SET message_id = $1
       WHERE id = $2 AND tenant_id = $3 AND message_id IS NULL
       RETURNING *`,
      [messageId, id, tenantId]
    );
    if (!result.rows.length) return notFound(res);
    return ok(res, result.rows[0]);
  } catch {
    return serverError(res);
  }
});

// GET /api/files/:id
router.get('/:id', requireAuth, async (req: AuthRequest, res) => {
  const { id } = req.params;
  const tenantId = req.user!.tenantId;

  try {
    const result = await pool.query(
      'SELECT * FROM files WHERE id = $1 AND tenant_id = $2',
      [id, tenantId]
    );
    if (!result.rows.length) return notFound(res);
    return ok(res, result.rows[0]);
  } catch {
    return serverError(res);
  }
});

// DELETE /api/files/:id
router.delete('/:id', requireAuth, async (req: AuthRequest, res) => {
  const { id } = req.params;
  const userId = req.user!.id;
  const tenantId = req.user!.tenantId;

  try {
    const result = await pool.query(
      'SELECT * FROM files WHERE id = $1 AND tenant_id = $2',
      [id, tenantId]
    );
    if (!result.rows.length) return notFound(res);
    const file = result.rows[0];
    if (file.user_id !== userId) return forbidden(res);

    // Remove from disk
    if (fs.existsSync(file.storage_path)) {
      fs.unlinkSync(file.storage_path);
    }
    await pool.query('DELETE FROM files WHERE id = $1', [id]);
    return ok(res, { deleted: true });
  } catch {
    return serverError(res);
  }
});

export default router;
