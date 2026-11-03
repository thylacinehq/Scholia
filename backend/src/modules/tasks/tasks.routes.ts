import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

// Ensure tasks table exists
async function ensureTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      channel_id UUID,
      message_id UUID,
      title TEXT NOT NULL,
      description TEXT,
      status VARCHAR(20) DEFAULT 'todo',
      priority VARCHAR(10) DEFAULT 'normal',
      assignee_id UUID,
      created_by UUID NOT NULL,
      due_date TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}
ensureTables().catch(console.error);

// POST /tasks — create a task
router.post('/', async (req: AuthRequest, res: Response) => {
  const { title, description, channel_id, message_id, assignee_id, priority, due_date } = req.body as {
    title: string; description?: string; channel_id?: string; message_id?: string;
    assignee_id?: string; priority?: string; due_date?: string;
  };

  if (!title?.trim()) return badRequest(res, 'Title is required');

  try {
    const { rows } = await query(`
      INSERT INTO tasks (tenant_id, channel_id, message_id, title, description, assignee_id, priority, due_date, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [
      req.user!.tenantId,
      channel_id || null,
      message_id || null,
      title.trim(),
      description || null,
      assignee_id || null,
      priority || 'normal',
      due_date || null,
      req.user!.id,
    ]);

    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /tasks — list tasks for current user's tenant
router.get('/', async (req: AuthRequest, res: Response) => {
  const { status = 'all', assignee, limit = '50', offset = '0' } = req.query as Record<string, string>;

  try {
    let where = 'WHERE t.tenant_id = $1';
    const params: unknown[] = [req.user!.tenantId];

    if (status && status !== 'all') {
      params.push(status);
      where += ` AND t.status = $${params.length}`;
    }

    if (assignee === 'me') {
      params.push(req.user!.id);
      where += ` AND t.assignee_id = $${params.length}`;
    } else if (assignee) {
      params.push(assignee);
      where += ` AND t.assignee_id = $${params.length}`;
    }

    const pageLimit = Math.min(parseInt(limit) || 50, 100);
    const pageOffset = parseInt(offset) || 0;

    const { rows } = await query(`
      SELECT t.*,
        a.display_name AS assignee_name,
        c.display_name AS creator_name
      FROM tasks t
      LEFT JOIN users a ON a.id = t.assignee_id
      LEFT JOIN users c ON c.id = t.created_by
      ${where}
      ORDER BY
        CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 WHEN 'low' THEN 3 ELSE 4 END,
        t.created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `, [...params, pageLimit, pageOffset]);

    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /tasks/:id — single task with display names
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT t.*,
        a.display_name AS assignee_name,
        c.display_name AS creator_name
      FROM tasks t
      LEFT JOIN users a ON a.id = t.assignee_id
      LEFT JOIN users c ON c.id = t.created_by
      WHERE t.id = $1 AND t.tenant_id = $2
    `, [req.params.id, req.user!.tenantId]);

    if (!rows.length) return notFound(res, 'Task not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /tasks/:id — update task
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  const { title, description, status, priority, assignee_id, due_date } = req.body as {
    title?: string; description?: string; status?: string; priority?: string;
    assignee_id?: string; due_date?: string;
  };

  try {
    const { rows: existing } = await query(
      'SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2',
      [req.params.id, req.user!.tenantId]
    );
    if (!existing.length) return notFound(res, 'Task not found');

    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;

    if (title !== undefined) { sets.push(`title = $${idx++}`); params.push(title.trim()); }
    if (description !== undefined) { sets.push(`description = $${idx++}`); params.push(description); }
    if (status !== undefined) {
      sets.push(`status = $${idx++}`);
      params.push(status);
      if (status === 'done' && existing[0].status !== 'done') {
        sets.push(`completed_at = NOW()`);
      } else if (status !== 'done') {
        sets.push(`completed_at = NULL`);
      }
    }
    if (priority !== undefined) { sets.push(`priority = $${idx++}`); params.push(priority); }
    if (assignee_id !== undefined) { sets.push(`assignee_id = $${idx++}`); params.push(assignee_id || null); }
    if (due_date !== undefined) { sets.push(`due_date = $${idx++}`); params.push(due_date || null); }

    if (!sets.length) return badRequest(res, 'No fields to update');

    sets.push('updated_at = NOW()');
    params.push(req.params.id, req.user!.tenantId);

    const { rows } = await query(`
      UPDATE tasks SET ${sets.join(', ')}
      WHERE id = $${idx++} AND tenant_id = $${idx}
      RETURNING *
    `, params);

    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /tasks/:id — delete task (creator or admin only)
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      'SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2',
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Task not found');

    const isCreator = rows[0].created_by === req.user!.id;
    const isAdmin = ['admin', 'owner'].includes(req.user!.role);
    if (!isCreator && !isAdmin) return forbidden(res, 'Only the creator or an admin can delete this task');

    await query('DELETE FROM tasks WHERE id = $1', [req.params.id]);
    return ok(res, null, 'Task deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /messages/:messageId/task — create task from a message
router.post('/messages/:messageId/task', async (req: AuthRequest, res: Response) => {
  try {
    const { rows: messages } = await query(
      'SELECT m.*, c.name AS channel_name FROM messages m LEFT JOIN channels c ON c.id = m.channel_id WHERE m.id = $1 AND m.tenant_id = $2',
      [req.params.messageId, req.user!.tenantId]
    );
    if (!messages.length) return notFound(res, 'Message not found');

    const msg = messages[0];
    const { assignee_id, priority, due_date } = req.body as {
      assignee_id?: string; priority?: string; due_date?: string;
    };

    const title = msg.content.substring(0, 200).trim();

    const { rows } = await query(`
      INSERT INTO tasks (tenant_id, channel_id, message_id, title, assignee_id, priority, due_date, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [
      req.user!.tenantId,
      msg.channel_id,
      msg.id,
      title,
      assignee_id || null,
      priority || 'normal',
      due_date || null,
      req.user!.id,
    ]);

    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
