import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';
import { processPMAutomations } from './automations-v2';

const router = Router();

// ── Rate limiter for public form submissions ──────────────────────────────────
const formSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) =>
    (req.headers['x-forwarded-for'] as string || req.socket.remoteAddress || 'unknown'),
  message: { success: false, error: 'Too many submissions, please try again later' },
});

// ══ Authenticated routes ══════════════════════════════════════════════════════

// GET /boards/:boardId/forms
router.get('/boards/:boardId/forms', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT * FROM forms WHERE board_id = $1 AND tenant_id = $2 ORDER BY created_at DESC`,
      [req.params.boardId, req.user!.tenantId]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /boards/:boardId/forms
router.post('/boards/:boardId/forms', requireAuth, async (req: AuthRequest, res: Response) => {
  const { title, description, config } = req.body as {
    title: string; description?: string; config?: Record<string, unknown>;
  };
  if (!title?.trim()) return badRequest(res, 'title is required');

  try {
    const slug = crypto.randomBytes(18).toString('base64url');
    const { rows } = await query(`
      INSERT INTO forms (tenant_id, board_id, title, description, slug, config, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `, [req.user!.tenantId, req.params.boardId, title.trim(), description || null, slug,
        JSON.stringify(config || {}), req.user!.id]);
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /forms/:id
router.patch('/forms/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const { title, description, config, is_active } = req.body as Record<string, unknown>;
  try {
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (title !== undefined) { sets.push(`title = $${idx++}`); params.push(title); }
    if (description !== undefined) { sets.push(`description = $${idx++}`); params.push(description); }
    if (config !== undefined) { sets.push(`config = $${idx++}`); params.push(JSON.stringify(config)); }
    if (is_active !== undefined) { sets.push(`is_active = $${idx++}`); params.push(is_active); }
    if (!sets.length) return badRequest(res, 'No fields to update');
    sets.push('updated_at = NOW()');
    params.push(req.params.id, req.user!.tenantId);
    const { rows } = await query(
      `UPDATE forms SET ${sets.join(', ')} WHERE id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );
    if (!rows.length) return notFound(res, 'Form not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /forms/:id
router.delete('/forms/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `DELETE FROM forms WHERE id = $1 AND tenant_id = $2 RETURNING id`,
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Form not found');
    return ok(res, null, 'Form deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /forms/:id/submissions
router.get('/forms/:id/submissions', requireAuth, async (req: AuthRequest, res: Response) => {
  const { limit = '50', cursor } = req.query as Record<string, string>;
  try {
    // Verify form belongs to tenant
    const { rows: formRows } = await query(
      `SELECT id FROM forms WHERE id = $1 AND tenant_id = $2`, [req.params.id, req.user!.tenantId]
    );
    if (!formRows.length) return notFound(res, 'Form not found');

    let where = `form_id = $1`;
    const params: unknown[] = [req.params.id];
    if (cursor) { where += ` AND created_at < $2`; params.push(cursor); }
    const { rows } = await query(
      `SELECT * FROM form_submissions WHERE ${where} ORDER BY created_at DESC LIMIT $${params.length + 1}`,
      [...params, Math.min(parseInt(limit) || 50, 200)]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ══ Public routes ═════════════════════════════════════════════════════════════

// GET /f/:slug — return form config (no auth)
router.get('/f/:slug', async (req: Request, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT id, title, description, config, is_active, board_id FROM forms WHERE slug = $1`,
      [req.params.slug]
    );
    if (!rows.length) return notFound(res, 'Form not found');
    const form = rows[0];
    if (!form.is_active) return notFound(res, 'Form is not active');
    // Return safe public config (no tenant_id etc.)
    return ok(res, {
      id: form.id,
      title: form.title,
      description: form.description,
      config: form.config,
    });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /f/:slug — submit form (no auth)
router.post('/f/:slug', formSubmitLimiter, async (req: Request, res: Response) => {
  // Honeypot check
  const body = req.body as Record<string, unknown>;
  if (body._hp || body.website) {
    return ok(res, { message: 'Submission received' }); // silent reject
  }

  // Size guard
  const bodySize = JSON.stringify(body).length;
  if (bodySize > 64 * 1024) return badRequest(res, 'Payload too large');

  try {
    const { rows: formRows } = await query(
      `SELECT * FROM forms WHERE slug = $1 AND is_active = true`,
      [req.params.slug]
    );
    if (!formRows.length) return notFound(res, 'Form not found');
    const form = formRows[0];

    const config = (form.config || {}) as {
      questions?: Array<{ id: string; label: string; mapsTo: string; required?: boolean }>;
      defaults?: { groupId?: string; statusId?: string };
    };
    const questions = config.questions || [];
    const defaults = config.defaults || {};

    // Validate required fields
    for (const q of questions) {
      if (q.required && !body[q.id]) {
        return badRequest(res, `Field "${q.label}" is required`);
      }
    }

    // Resolve default group / status for the board
    let groupId = defaults.groupId || null;
    let statusId = defaults.statusId || null;

    if (!groupId) {
      const { rows } = await query(
        `SELECT id FROM board_groups WHERE board_id = $1 ORDER BY position ASC LIMIT 1`,
        [form.board_id]
      );
      groupId = rows[0]?.id || null;
    }
    if (!statusId) {
      const { rows } = await query(
        `SELECT id FROM board_statuses WHERE board_id = $1 AND category = 'not_started' ORDER BY position ASC LIMIT 1`,
        [form.board_id]
      );
      statusId = rows[0]?.id || null;
    }

    // Extract title and description from mapped fields
    let taskTitle = `Form Submission - ${form.title}`;
    let taskDescription = '';
    const fieldValues: Array<{ fieldId: string; value: unknown }> = [];

    for (const q of questions) {
      const val = body[q.id];
      if (val === undefined || val === null) continue;

      if (q.mapsTo === 'title') taskTitle = String(val);
      else if (q.mapsTo === 'description') taskDescription = String(val);
      else fieldValues.push({ fieldId: q.mapsTo, value: val });
    }

    // Create task
    const { rows: [maxRow] } = await query(
      `SELECT COALESCE(MAX(position), 0) AS max FROM tasks WHERE board_id = $1 AND group_id IS NOT DISTINCT FROM $2 AND tenant_id = $3`,
      [form.board_id, groupId, form.tenant_id]
    );

    const { rows: taskRows } = await query(`
      INSERT INTO tasks (
        tenant_id, board_id, group_id, status_id, title, description, priority, position
      ) VALUES ($1, $2, $3, $4, $5, $6, 'normal', $7)
      RETURNING *
    `, [form.tenant_id, form.board_id, groupId, statusId,
        taskTitle.substring(0, 500), taskDescription || null,
        (maxRow.max as number) + 1000]);

    const task = taskRows[0];

    // Save custom field values
    for (const fv of fieldValues) {
      await query(`
        INSERT INTO field_values (task_id, field_id, tenant_id, value, updated_at)
        VALUES ($1, $2, $3, $4, NOW())
        ON CONFLICT (task_id, field_id) DO UPDATE SET value = $4, updated_at = NOW()
      `, [task.id, fv.fieldId, form.tenant_id, JSON.stringify(fv.value)]).catch(() => {});
    }

    // Record submission
    const submitterMeta: Record<string, unknown> = {
      ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown',
      user_agent: req.headers['user-agent'] || '',
    };

    const { rows: subRows } = await query(`
      INSERT INTO form_submissions (tenant_id, form_id, task_id, payload, submitter_meta)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id
    `, [form.tenant_id, form.id, task.id, JSON.stringify(body), JSON.stringify(submitterMeta)]);

    // Fire automations
    processPMAutomations(form.tenant_id as string, 'form_submitted', {
      boardId: form.board_id as string,
      formId: form.id as string,
      task: task as Record<string, unknown>,
      actorId: undefined,
    }).catch(console.error);

    return created(res, {
      submission_id: subRows[0].id,
      task_id: task.id,
      message: 'Your response has been submitted successfully.',
    });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
