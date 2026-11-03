import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';
import { broadcastToTenant, broadcastToBoard } from '../../websocket/ws-server';
import { logAuditEvent } from '../audit/workspace-audit.routes';
import { processPMAutomations } from './automations-v2';
import { evaluateFormula } from '../../utils/formula';
import { generateEmbedding } from '../../utils/embeddings';
import crypto from 'crypto';

function storeTaskEmbedding(taskId: string, tenantId: string, title: string, description: string | null): void {
  const content = `${title} ${description || ''}`;
  generateEmbedding(content).then(embedding => {
    if (embedding) {
      const hash = crypto.createHash('md5').update(content).digest('hex');
      query(
        `INSERT INTO task_embeddings (task_id, tenant_id, embedding, content_hash, updated_at)
         VALUES ($1, $2, $3::vector, $4, NOW())
         ON CONFLICT (task_id) DO UPDATE SET embedding=$3::vector, content_hash=$4, updated_at=NOW()
         WHERE task_embeddings.content_hash != $4`,
        [taskId, tenantId, JSON.stringify(embedding), hash]
      ).catch(() => {});
    }
  }).catch(() => {});
}

const router = Router();
router.use(requireAuth);

// Helper: emit task WS event + log activity
async function emitTaskEvent(
  tenantId: string, taskId: string, actorId: string,
  eventType: string, payload: Record<string, unknown>,
  action: string, details: Record<string, unknown>,
  boardId?: string
) {
  const event = { type: eventType, payload: { ...payload, taskId, actorId } };
  if (boardId) {
    broadcastToBoard(tenantId, boardId, event, actorId);
  } else {
    broadcastToTenant(tenantId, event);
  }
  await query(
    `INSERT INTO task_activity (tenant_id, task_id, actor_id, action, details) VALUES ($1, $2, $3, $4, $5)`,
    [tenantId, taskId, actorId, action, JSON.stringify(details)]
  ).catch(console.error);
}

// Helper: send task notification
async function notifyTaskEvent(
  tenantId: string, taskId: string, actorId: string,
  type: string, userIds: string[], preview: string
) {
  for (const uid of userIds) {
    if (uid === actorId) continue;
    const priority = type === 'task_assigned' || type === 'task_mention' ? 'urgent' : 'normal';
    await query(`
      INSERT INTO notifications (user_id, tenant_id, type, priority, source_user_id, preview, is_read)
      VALUES ($1, $2, $3, $4, $5, $6, false)
    `, [uid, tenantId, type, priority, actorId, preview.substring(0, 200)]).catch(console.error);
    broadcastToTenant(tenantId, { type: 'notification', payload: { userId: uid } });
  }
}

// Build tasks query with all enrichments
async function fetchTasksForBoard(
  boardId: string, tenantId: string, userId: string,
  filters: {
    groupId?: string; statusId?: string; assigneeId?: string;
    parentTaskId?: string | null; limit?: number; cursor?: string;
  }
): Promise<unknown[]> {
  let where = `t.board_id = $1 AND t.tenant_id = $2 AND t.archived_at IS NULL`;
  const params: unknown[] = [boardId, tenantId];
  let idx = 3;

  if (filters.groupId) { where += ` AND t.group_id = $${idx++}`; params.push(filters.groupId); }
  if (filters.statusId) { where += ` AND t.status_id = $${idx++}`; params.push(filters.statusId); }
  if (filters.assigneeId) {
    where += ` AND EXISTS (SELECT 1 FROM task_assignees ta WHERE ta.task_id = t.id AND ta.user_id = $${idx++})`;
    params.push(filters.assigneeId);
  }
  if (filters.parentTaskId !== undefined) {
    if (filters.parentTaskId === null) {
      where += ` AND t.parent_task_id IS NULL`;
    } else {
      where += ` AND t.parent_task_id = $${idx++}`;
      params.push(filters.parentTaskId);
    }
  }
  if (filters.cursor) { where += ` AND t.position > $${idx++}`; params.push(Number(filters.cursor)); }

  const limit = Math.min(filters.limit || 200, 500);

  const { rows } = await query(`
    SELECT
      t.*,
      bs.name AS status_name, bs.color AS status_color, bs.category AS status_category,
      bg.name AS group_name,
      u.display_name AS creator_name,
      (SELECT COUNT(*)::int FROM tasks st WHERE st.parent_task_id = t.id AND st.archived_at IS NULL) AS subtask_count,
      (SELECT COUNT(*)::int FROM task_comments tc WHERE tc.task_id = t.id) AS comment_count,
      (SELECT COUNT(*)::int FROM checklist_items ci WHERE ci.task_id = t.id) AS checklist_total,
      (SELECT COUNT(*)::int FROM checklist_items ci WHERE ci.task_id = t.id AND ci.is_done = true) AS checklist_done,
      COALESCE(
        json_agg(DISTINCT jsonb_build_object('user_id', ta.user_id, 'display_name', u2.display_name, 'avatar_url', u2.avatar_url))
        FILTER (WHERE ta.user_id IS NOT NULL), '[]'
      ) AS assignees,
      COALESCE(
        json_agg(DISTINCT jsonb_build_object('id', tg.id, 'name', tg.name, 'color', tg.color))
        FILTER (WHERE tg.id IS NOT NULL), '[]'
      ) AS tags,
      COALESCE(
        json_agg(DISTINCT jsonb_build_object('field_id', fv.field_id, 'value', fv.value))
        FILTER (WHERE fv.field_id IS NOT NULL), '[]'
      ) AS field_values
    FROM tasks t
    LEFT JOIN board_statuses bs ON bs.id = t.status_id
    LEFT JOIN board_groups bg ON bg.id = t.group_id
    LEFT JOIN users u ON u.id = t.created_by_v2
    LEFT JOIN task_assignees ta ON ta.task_id = t.id
    LEFT JOIN users u2 ON u2.id = ta.user_id
    LEFT JOIN task_tags tt ON tt.task_id = t.id
    LEFT JOIN tags tg ON tg.id = tt.tag_id
    LEFT JOIN field_values fv ON fv.task_id = t.id
    WHERE ${where}
    GROUP BY t.id, bs.name, bs.color, bs.category, bg.name, u.display_name
    ORDER BY t.group_id, t.position ASC
    LIMIT $${idx}
  `, [...params, limit]);

  // Compute formula fields
  try {
    const { rows: formulaFields } = await query(`
      SELECT id, name, config FROM custom_fields
      WHERE field_type = 'formula' AND archived_at IS NULL
        AND (scope_type = 'board' AND scope_id = $1)
    `, [boardId]);

    if (formulaFields.length > 0) {
      for (const task of rows as Array<Record<string, unknown>>) {
        const fvs = (task.field_values || []) as Array<{ field_id: string; value: unknown }>;
        const fieldContext: Record<string, unknown> = {};
        for (const fv of fvs) fieldContext[fv.field_id] = fv.value;
        // also expose common task fields
        fieldContext['title'] = task.title;
        fieldContext['priority'] = task.priority;
        fieldContext['due_date'] = task.due_date;
        fieldContext['time_estimate_minutes'] = task.time_estimate_minutes;
        fieldContext['sprint_points'] = task.sprint_points;

        for (const ff of formulaFields) {
          const expression = String((ff.config as Record<string, unknown>)?.expression || '');
          if (!expression) continue;
          const { result } = evaluateFormula(expression, { fields: fieldContext });
          fvs.push({ field_id: ff.id, value: result });
        }
        task.field_values = fvs;
      }
    }
  } catch {
    // formula evaluation failure is non-fatal
  }

  return rows;
}

// GET /boards/:boardId/tasks
router.get('/boards/:boardId/tasks', async (req: AuthRequest, res: Response) => {
  const { group_id, status_id, assignee_id, parent_task_id, limit, cursor } = req.query as Record<string, string>;
  try {
    const tasks = await fetchTasksForBoard(req.params.boardId, req.user!.tenantId, req.user!.id, {
      groupId: group_id,
      statusId: status_id,
      assigneeId: assignee_id,
      parentTaskId: parent_task_id === 'null' ? null : parent_task_id,
      limit: limit ? parseInt(limit) : 200,
      cursor,
    });
    return ok(res, tasks);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /tasks — create task
router.post('/', async (req: AuthRequest, res: Response) => {
  const {
    board_id, group_id, title, description, status_id, priority,
    due_date, start_date, assignee_ids, tag_ids, parent_task_id,
    time_estimate_minutes, is_milestone,
  } = req.body as {
    board_id: string; group_id?: string; title: string; description?: string;
    status_id?: string; priority?: string; due_date?: string; start_date?: string;
    assignee_ids?: string[]; tag_ids?: string[]; parent_task_id?: string;
    time_estimate_minutes?: number; is_milestone?: boolean;
  };

  if (!board_id || !title?.trim()) return badRequest(res, 'board_id and title are required');

  try {
    // Get default group + status if not provided
    let resolvedGroupId = group_id;
    let resolvedStatusId = status_id;

    if (!resolvedGroupId) {
      const { rows } = await query(
        `SELECT id FROM board_groups WHERE board_id = $1 AND tenant_id = $2 ORDER BY position ASC LIMIT 1`,
        [board_id, req.user!.tenantId]
      );
      resolvedGroupId = rows[0]?.id;
    }
    if (!resolvedStatusId) {
      const { rows } = await query(
        `SELECT id FROM board_statuses WHERE board_id = $1 AND tenant_id = $2 AND category = 'not_started' ORDER BY position ASC LIMIT 1`,
        [board_id, req.user!.tenantId]
      );
      resolvedStatusId = rows[0]?.id;
    }

    const { rows: [maxRow] } = await query(
      `SELECT COALESCE(MAX(position), 0) AS max FROM tasks WHERE board_id = $1 AND group_id = $2 AND tenant_id = $3`,
      [board_id, resolvedGroupId, req.user!.tenantId]
    );

    const { rows } = await query(`
      INSERT INTO tasks (
        tenant_id, board_id, group_id, status_id, title, description, priority,
        due_date, start_date, parent_task_id, time_estimate_minutes, is_milestone,
        position, created_by, created_by_v2
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14)
      RETURNING *
    `, [
      req.user!.tenantId, board_id, resolvedGroupId || null, resolvedStatusId || null,
      title.trim(), description || null, priority || 'normal',
      due_date || null, start_date || null, parent_task_id || null,
      time_estimate_minutes || null, is_milestone || false,
      (maxRow.max as number) + 1000, req.user!.id,
    ]);

    const taskId = rows[0].id;

    // Insert assignees
    if (assignee_ids?.length) {
      for (const uid of assignee_ids) {
        await query(
          `INSERT INTO task_assignees (task_id, user_id, tenant_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [taskId, uid, req.user!.tenantId]
        );
      }
      await notifyTaskEvent(req.user!.tenantId, taskId, req.user!.id, 'task_assigned', assignee_ids, `New task: ${title}`);
    }

    // Insert tags
    if (tag_ids?.length) {
      for (const tid of tag_ids) {
        await query(
          `INSERT INTO task_tags (task_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [taskId, tid]
        );
      }
    }

    await emitTaskEvent(
      req.user!.tenantId, taskId, req.user!.id,
      'task.created', { boardId: board_id, task: rows[0] },
      'created', { title },
      board_id
    );

    // Return enriched task
    const [enriched] = await fetchTasksForBoard(board_id, req.user!.tenantId, req.user!.id, {
      parentTaskId: parent_task_id || null,
    }).then(tasks => (tasks as Array<{id: string}>).filter(t => t.id === taskId));

    // Fire PM automations (fire-and-forget)
    processPMAutomations(req.user!.tenantId, 'task_created', {
      boardId: board_id,
      task: enriched as Record<string, unknown> || rows[0] as Record<string, unknown>,
      actorId: req.user!.id,
    }).catch(console.error);

    // Store embedding (fire-and-forget)
    storeTaskEmbedding(taskId, req.user!.tenantId, title.trim(), description || null);

    return created(res, enriched || rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /tasks/:id — full task detail
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT
        t.*,
        bs.name AS status_name, bs.color AS status_color, bs.category AS status_category,
        bg.name AS group_name,
        b.name AS board_name,
        COALESCE(json_agg(DISTINCT jsonb_build_object('user_id', ta.user_id, 'display_name', u2.display_name, 'avatar_url', u2.avatar_url)) FILTER (WHERE ta.user_id IS NOT NULL), '[]') AS assignees,
        COALESCE(json_agg(DISTINCT jsonb_build_object('user_id', tw.user_id, 'display_name', u3.display_name)) FILTER (WHERE tw.user_id IS NOT NULL), '[]') AS watchers,
        COALESCE(json_agg(DISTINCT jsonb_build_object('id', tg.id, 'name', tg.name, 'color', tg.color)) FILTER (WHERE tg.id IS NOT NULL), '[]') AS tags,
        COALESCE(json_agg(DISTINCT jsonb_build_object('field_id', fv.field_id, 'value', fv.value)) FILTER (WHERE fv.field_id IS NOT NULL), '[]') AS field_values,
        (SELECT COUNT(*)::int FROM tasks st WHERE st.parent_task_id = t.id AND st.archived_at IS NULL) AS subtask_count,
        (SELECT COALESCE(SUM(duration_seconds), 0)::int FROM time_entries te WHERE te.task_id = t.id) AS time_logged_seconds
      FROM tasks t
      LEFT JOIN board_statuses bs ON bs.id = t.status_id
      LEFT JOIN board_groups bg ON bg.id = t.group_id
      LEFT JOIN boards b ON b.id = t.board_id
      LEFT JOIN task_assignees ta ON ta.task_id = t.id
      LEFT JOIN users u2 ON u2.id = ta.user_id
      LEFT JOIN task_watchers tw ON tw.task_id = t.id
      LEFT JOIN users u3 ON u3.id = tw.user_id
      LEFT JOIN task_tags tt ON tt.task_id = t.id
      LEFT JOIN tags tg ON tg.id = tt.tag_id
      LEFT JOIN field_values fv ON fv.task_id = t.id
      WHERE t.id = $1 AND t.tenant_id = $2
      GROUP BY t.id, bs.name, bs.color, bs.category, bg.name, b.name
    `, [req.params.id, req.user!.tenantId]);

    if (!rows.length) return notFound(res, 'Task not found');

    // Fetch checklist
    const { rows: checklist } = await query(
      `SELECT ci.*, u.display_name AS assignee_name FROM checklist_items ci LEFT JOIN users u ON u.id = ci.assignee_id WHERE ci.task_id = $1 AND ci.tenant_id = $2 ORDER BY ci.position ASC`,
      [req.params.id, req.user!.tenantId]
    );

    return ok(res, { ...rows[0], checklist });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /tasks/:id
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows: existing } = await query(
      `SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, req.user!.tenantId]
    );
    if (!existing.length) return notFound(res, 'Task not found');
    const task = existing[0];

    const {
      title, description, status_id, priority, due_date, start_date,
      group_id, position, time_estimate_minutes, sprint_points,
      is_milestone, recurrence,
    } = req.body as Record<string, unknown>;

    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    const activityDetails: Record<string, unknown> = {};

    const addField = (col: string, val: unknown) => {
      sets.push(`${col} = $${idx++}`);
      params.push(val);
    };

    if (title !== undefined) { addField('title', title); activityDetails.title = { from: task.title, to: title }; }
    if (description !== undefined) { addField('description', description); }
    if (status_id !== undefined && status_id !== task.status_id) {
      addField('status_id', status_id);
      // Fetch category to set completed_at
      const { rows: sRows } = await query(`SELECT category FROM board_statuses WHERE id = $1`, [status_id]);
      if (sRows[0]?.category === 'done') {
        sets.push(`completed_at = NOW()`);
      } else if (task.status_id) {
        const { rows: oldS } = await query(`SELECT category FROM board_statuses WHERE id = $1`, [task.status_id]);
        if (oldS[0]?.category === 'done') sets.push(`completed_at = NULL`);
      }
      activityDetails.status_changed = { from: task.status_id, to: status_id };
    }
    if (priority !== undefined) { addField('priority', priority); activityDetails.priority = { from: task.priority, to: priority }; }
    if (due_date !== undefined) { addField('due_date', due_date || null); }
    if (start_date !== undefined) { addField('start_date', start_date || null); }
    if (group_id !== undefined) { addField('group_id', group_id); }
    if (position !== undefined) { addField('position', position); }
    if (time_estimate_minutes !== undefined) { addField('time_estimate_minutes', time_estimate_minutes); }
    if (sprint_points !== undefined) { addField('sprint_points', sprint_points); }
    if (is_milestone !== undefined) { addField('is_milestone', is_milestone); }
    if (recurrence !== undefined) { addField('recurrence', recurrence ? JSON.stringify(recurrence) : null); }

    if (!sets.length) return badRequest(res, 'No fields to update');
    sets.push('updated_at = NOW()');
    params.push(req.params.id, req.user!.tenantId);

    const { rows } = await query(
      `UPDATE tasks SET ${sets.join(', ')} WHERE id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );

    await emitTaskEvent(
      req.user!.tenantId, req.params.id, req.user!.id,
      'task.updated', { task: rows[0] },
      'updated', activityDetails,
      rows[0].board_id as string
    );

    // Store embedding if title/description changed (fire-and-forget)
    if (title !== undefined || description !== undefined) {
      storeTaskEmbedding(req.params.id, req.user!.tenantId,
        String(title ?? rows[0].title), String(description ?? rows[0].description ?? ''));
    }

    // Fire PM automations (fire-and-forget)
    if (activityDetails.status_changed) {
      processPMAutomations(req.user!.tenantId, 'task_status_changed', {
        boardId: rows[0].board_id as string,
        task: rows[0] as Record<string, unknown>,
        statusId: status_id as string,
        actorId: req.user!.id,
      }).catch(console.error);
    } else if (Object.keys(activityDetails).length > 0) {
      processPMAutomations(req.user!.tenantId, 'task_field_changed', {
        boardId: rows[0].board_id as string,
        task: rows[0] as Record<string, unknown>,
        actorId: req.user!.id,
      }).catch(console.error);
    }

    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /tasks/:id/move
router.post('/:id/move', async (req: AuthRequest, res: Response) => {
  const { board_id, group_id, position } = req.body as { board_id?: string; group_id?: string; position?: number };
  try {
    const { rows: existing } = await query(
      `SELECT * FROM tasks WHERE id = $1 AND tenant_id = $2`,
      [req.params.id, req.user!.tenantId]
    );
    if (!existing.length) return notFound(res, 'Task not found');

    const sets: string[] = ['updated_at = NOW()'];
    const params: unknown[] = [];
    let idx = 1;

    if (board_id && board_id !== existing[0].board_id) {
      sets.push(`board_id = $${idx++}`); params.push(board_id);
      // Remap status by category
      const { rows: oldStatus } = await query(`SELECT category FROM board_statuses WHERE id = $1`, [existing[0].status_id]);
      if (oldStatus[0]) {
        const { rows: newStatus } = await query(
          `SELECT id FROM board_statuses WHERE board_id = $1 AND category = $2 ORDER BY position ASC LIMIT 1`,
          [board_id, oldStatus[0].category]
        );
        if (newStatus[0]) { sets.push(`status_id = $${idx++}`); params.push(newStatus[0].id); }
      }
    }
    if (group_id) { sets.push(`group_id = $${idx++}`); params.push(group_id); }
    if (position !== undefined) { sets.push(`position = $${idx++}`); params.push(position); }

    params.push(req.params.id, req.user!.tenantId);
    const { rows } = await query(
      `UPDATE tasks SET ${sets.join(', ')} WHERE id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );

    broadcastToTenant(req.user!.tenantId, { type: 'task.moved', payload: { task: rows[0], actorId: req.user!.id } });

    // Fire PM automations (fire-and-forget)
    if (group_id) {
      processPMAutomations(req.user!.tenantId, 'task_moved_to_group', {
        boardId: (board_id || rows[0].board_id) as string,
        task: rows[0] as Record<string, unknown>,
        actorId: req.user!.id,
      }).catch(console.error);
    }

    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /tasks/:id — archive
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `UPDATE tasks SET archived_at = NOW() WHERE id = $1 AND tenant_id = $2 RETURNING id, board_id`,
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Task not found');
    broadcastToBoard(req.user!.tenantId, rows[0].board_id as string, { type: 'task.deleted', payload: { taskId: req.params.id } });
    return ok(res, null, 'Task archived');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /tasks/:id/restore
router.post('/:id/restore', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `UPDATE tasks SET archived_at = NULL WHERE id = $1 AND tenant_id = $2 RETURNING id`,
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Task not found');
    return ok(res, null, 'Task restored');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PUT /tasks/:id/assignees
router.put('/:id/assignees', async (req: AuthRequest, res: Response) => {
  const { user_ids } = req.body as { user_ids: string[] };
  if (!Array.isArray(user_ids)) return badRequest(res, 'user_ids array is required');
  try {
    const { rows: task } = await query(`SELECT id, title FROM tasks WHERE id = $1 AND tenant_id = $2`, [req.params.id, req.user!.tenantId]);
    if (!task.length) return notFound(res, 'Task not found');

    await query(`DELETE FROM task_assignees WHERE task_id = $1 AND tenant_id = $2`, [req.params.id, req.user!.tenantId]);
    for (const uid of user_ids) {
      await query(`INSERT INTO task_assignees (task_id, user_id, tenant_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [req.params.id, uid, req.user!.tenantId]);
    }

    if (user_ids.length) {
      await notifyTaskEvent(req.user!.tenantId, req.params.id, req.user!.id, 'task_assigned', user_ids, `Assigned to task: ${task[0].title}`);
    }

    broadcastToTenant(req.user!.tenantId, { type: 'task.assignees_changed', payload: { taskId: req.params.id, userIds: user_ids, actorId: req.user!.id } });

    // Fire PM automations (fire-and-forget)
    processPMAutomations(req.user!.tenantId, 'task_assigned', {
      task: { id: req.params.id, ...task[0] } as Record<string, unknown>,
      actorId: req.user!.id,
    }).catch(console.error);

    return ok(res, { user_ids }, 'Assignees updated');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /tasks/:id/watchers/:userId
router.post('/:id/watchers/:userId', async (req: AuthRequest, res: Response) => {
  try {
    await query(`INSERT INTO task_watchers (task_id, user_id, tenant_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [req.params.id, req.params.userId, req.user!.tenantId]);
    broadcastToTenant(req.user!.tenantId, { type: 'task.watchers_changed', payload: { taskId: req.params.id, actorId: req.user!.id } });
    return ok(res, null, 'Watching');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /tasks/:id/watchers/:userId
router.delete('/:id/watchers/:userId', async (req: AuthRequest, res: Response) => {
  try {
    await query(`DELETE FROM task_watchers WHERE task_id = $1 AND user_id = $2 AND tenant_id = $3`, [req.params.id, req.params.userId, req.user!.tenantId]);
    return ok(res, null, 'Unwatched');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ===== CHECKLIST =====
router.post('/:id/checklist', async (req: AuthRequest, res: Response) => {
  const { content, assignee_id } = req.body as { content: string; assignee_id?: string };
  if (!content?.trim()) return badRequest(res, 'content is required');
  try {
    const { rows: [maxRow] } = await query(`SELECT COALESCE(MAX(position), 0) AS max FROM checklist_items WHERE task_id = $1`, [req.params.id]);
    const { rows } = await query(`
      INSERT INTO checklist_items (tenant_id, task_id, content, assignee_id, position)
      VALUES ($1, $2, $3, $4, $5) RETURNING *
    `, [req.user!.tenantId, req.params.id, content.trim(), assignee_id || null, (maxRow.max as number) + 1000]);
    broadcastToTenant(req.user!.tenantId, { type: 'task.checklist_changed', payload: { taskId: req.params.id } });
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

router.patch('/:id/checklist/:itemId', async (req: AuthRequest, res: Response) => {
  const { content, is_done, position } = req.body as { content?: string; is_done?: boolean; position?: number };
  try {
    const sets: string[] = [];
    const params: unknown[] = [];
    let idx = 1;
    if (content !== undefined) { sets.push(`content = $${idx++}`); params.push(content); }
    if (is_done !== undefined) { sets.push(`is_done = $${idx++}`); params.push(is_done); }
    if (position !== undefined) { sets.push(`position = $${idx++}`); params.push(position); }
    if (!sets.length) return badRequest(res, 'No fields to update');
    params.push(req.params.itemId, req.params.id, req.user!.tenantId);
    const { rows } = await query(
      `UPDATE checklist_items SET ${sets.join(', ')} WHERE id = $${idx++} AND task_id = $${idx++} AND tenant_id = $${idx} RETURNING *`,
      params
    );
    if (!rows.length) return notFound(res, 'Checklist item not found');
    broadcastToTenant(req.user!.tenantId, { type: 'task.checklist_changed', payload: { taskId: req.params.id } });
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

router.delete('/:id/checklist/:itemId', async (req: AuthRequest, res: Response) => {
  try {
    await query(`DELETE FROM checklist_items WHERE id = $1 AND task_id = $2 AND tenant_id = $3`, [req.params.itemId, req.params.id, req.user!.tenantId]);
    broadcastToTenant(req.user!.tenantId, { type: 'task.checklist_changed', payload: { taskId: req.params.id } });
    return ok(res, null, 'Item deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ===== COMMENTS =====
router.post('/:id/comments', async (req: AuthRequest, res: Response) => {
  const { content, assigned_to } = req.body as { content: string; assigned_to?: string };
  if (!content?.trim()) return badRequest(res, 'content is required');
  try {
    const { rows } = await query(`
      INSERT INTO task_comments (tenant_id, task_id, author_id, content, assigned_to)
      VALUES ($1, $2, $3, $4, $5) RETURNING *
    `, [req.user!.tenantId, req.params.id, req.user!.id, content.trim(), assigned_to || null]);

    // Notify: assignees + watchers
    const { rows: stakeholders } = await query(`
      SELECT user_id FROM task_assignees WHERE task_id = $1
      UNION SELECT user_id FROM task_watchers WHERE task_id = $1
    `, [req.params.id]);
    await notifyTaskEvent(req.user!.tenantId, req.params.id, req.user!.id, 'task_comment',
      stakeholders.map((r: { user_id: string }) => r.user_id), content.substring(0, 100));

    // Notify assigned_to comment
    if (assigned_to) {
      await notifyTaskEvent(req.user!.tenantId, req.params.id, req.user!.id, 'task_comment',
        [assigned_to], `Assigned comment: ${content.substring(0, 100)}`);
    }

    // Check @mentions
    const mentions = content.match(/@([a-zA-Z0-9_. ]+)/g) || [];
    if (mentions.length) {
      const { rows: mentioned } = await query(`
        SELECT id FROM users WHERE tenant_id = $1 AND display_name = ANY($2)
      `, [req.user!.tenantId, mentions.map(m => m.slice(1))]);
      if (mentioned.length) {
        await notifyTaskEvent(req.user!.tenantId, req.params.id, req.user!.id, 'task_mention',
          mentioned.map((r: { id: string }) => r.id), content.substring(0, 100));
      }
    }

    broadcastToTenant(req.user!.tenantId, { type: 'task.comment_created', payload: { comment: rows[0], taskId: req.params.id } });
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

router.patch('/:id/comments/:commentId', async (req: AuthRequest, res: Response) => {
  const { content, is_resolved } = req.body as { content?: string; is_resolved?: boolean };
  try {
    const sets: string[] = ['edited_at = NOW()'];
    const params: unknown[] = [];
    let idx = 1;
    if (content !== undefined) { sets.push(`content = $${idx++}`); params.push(content); }
    if (is_resolved !== undefined) { sets.push(`is_resolved = $${idx++}`); params.push(is_resolved); }
    params.push(req.params.commentId, req.params.id, req.user!.id);
    const { rows } = await query(
      `UPDATE task_comments SET ${sets.join(', ')} WHERE id = $${idx++} AND task_id = $${idx++} AND author_id = $${idx} RETURNING *`,
      params
    );
    if (!rows.length) return notFound(res, 'Comment not found');
    broadcastToTenant(req.user!.tenantId, { type: 'task.comment_updated', payload: { comment: rows[0] } });
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

router.delete('/:id/comments/:commentId', async (req: AuthRequest, res: Response) => {
  try {
    await query(`DELETE FROM task_comments WHERE id = $1 AND task_id = $2 AND (author_id = $3 OR $4 = ANY(ARRAY['owner','admin']))`,
      [req.params.commentId, req.params.id, req.user!.id, req.user!.role]);
    return ok(res, null, 'Comment deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /tasks/:id/activity
router.get('/:id/activity', async (req: AuthRequest, res: Response) => {
  const { limit = '50', cursor } = req.query as Record<string, string>;
  try {
    let where = `ta.task_id = $1 AND ta.tenant_id = $2`;
    const params: unknown[] = [req.params.id, req.user!.tenantId];
    if (cursor) { where += ` AND ta.created_at < $3`; params.push(cursor); }
    const { rows } = await query(`
      SELECT ta.*, u.display_name AS actor_name, u.avatar_url AS actor_avatar
      FROM task_activity ta
      LEFT JOIN users u ON u.id = ta.actor_id
      WHERE ${where}
      ORDER BY ta.created_at DESC
      LIMIT $${params.length + 1}
    `, [...params, parseInt(limit) || 50]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /tasks/:id/comments
router.get('/:id/comments', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT tc.*, u.display_name AS author_name, u.avatar_url AS author_avatar,
        u2.display_name AS assigned_to_name
      FROM task_comments tc
      LEFT JOIN users u ON u.id = tc.author_id
      LEFT JOIN users u2 ON u2.id = tc.assigned_to
      WHERE tc.task_id = $1 AND tc.tenant_id = $2
      ORDER BY tc.created_at ASC
    `, [req.params.id, req.user!.tenantId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PUT /tasks/:id/tags
router.put('/:id/tags', async (req: AuthRequest, res: Response) => {
  const { tag_ids } = req.body as { tag_ids: string[] };
  if (!Array.isArray(tag_ids)) return badRequest(res, 'tag_ids array required');
  try {
    await query(`DELETE FROM task_tags WHERE task_id = $1`, [req.params.id]);
    for (const tid of tag_ids) {
      await query(`INSERT INTO task_tags (task_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [req.params.id, tid]);
    }
    broadcastToTenant(req.user!.tenantId, { type: 'task.updated', payload: { taskId: req.params.id, actorId: req.user!.id } });
    return ok(res, { tag_ids });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /tasks/bulk — bulk operations
router.post('/bulk', async (req: AuthRequest, res: Response) => {
  const { task_ids, op, payload } = req.body as {
    task_ids: string[]; op: string; payload: Record<string, unknown>;
  };
  if (!Array.isArray(task_ids) || task_ids.length === 0) return badRequest(res, 'task_ids required');
  if (task_ids.length > 100) return badRequest(res, 'Max 100 tasks per bulk operation');

  try {
    switch (op) {
      case 'status':
        await query(`UPDATE tasks SET status_id = $1, updated_at = NOW() WHERE id = ANY($2) AND tenant_id = $3`,
          [payload.status_id, task_ids, req.user!.tenantId]);
        break;
      case 'assign':
        for (const tid of task_ids) {
          await query(`DELETE FROM task_assignees WHERE task_id = $1`, [tid]);
          if ((payload.user_ids as string[])?.length) {
            for (const uid of payload.user_ids as string[]) {
              await query(`INSERT INTO task_assignees (task_id, user_id, tenant_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`, [tid, uid, req.user!.tenantId]);
            }
          }
        }
        break;
      case 'move':
        await query(`UPDATE tasks SET group_id = $1, updated_at = NOW() WHERE id = ANY($2) AND tenant_id = $3`,
          [payload.group_id, task_ids, req.user!.tenantId]);
        break;
      case 'archive':
        await query(`UPDATE tasks SET archived_at = NOW() WHERE id = ANY($1) AND tenant_id = $2`,
          [task_ids, req.user!.tenantId]);
        break;
      default:
        return badRequest(res, `Unknown operation: ${op}`);
    }

    await logAuditEvent(req.user!.tenantId, req.user!.id, 'task.bulk_op', 'tasks', undefined,
      { op, count: task_ids.length });
    broadcastToTenant(req.user!.tenantId, { type: 'task.updated', payload: { bulk: true, taskIds: task_ids } });
    return ok(res, { affected: task_ids.length });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /my-work — cross-board tasks for current user
router.get('/my-work', async (req: AuthRequest, res: Response) => {
  const { group_by = 'status' } = req.query as { group_by?: string };
  try {
    const { rows } = await query(`
      SELECT
        t.*,
        bs.name AS status_name, bs.color AS status_color, bs.category AS status_category,
        b.name AS board_name,
        bg.name AS group_name
      FROM tasks t
      JOIN task_assignees ta ON ta.task_id = t.id AND ta.user_id = $1
      LEFT JOIN board_statuses bs ON bs.id = t.status_id
      LEFT JOIN boards b ON b.id = t.board_id
      LEFT JOIN board_groups bg ON bg.id = t.group_id
      WHERE t.tenant_id = $2 AND t.archived_at IS NULL
      ORDER BY
        CASE WHEN t.due_date < NOW() AND bs.category != 'done' THEN 0 ELSE 1 END,
        t.due_date ASC NULLS LAST,
        t.position ASC
      LIMIT 500
    `, [req.user!.id, req.user!.tenantId]);

    // Group by requested dimension
    const grouped: Record<string, unknown[]> = {};
    for (const task of rows) {
      let key = 'Unscheduled';
      if (group_by === 'status') {
        key = (task as Record<string, string>).status_category === 'done' ? 'Done' : (task as Record<string, string>).status_name || 'No Status';
      } else if (group_by === 'date') {
        const due = (task as { due_date?: string }).due_date;
        if (!due) key = 'Unscheduled';
        else {
          const d = new Date(due);
          const now = new Date();
          if (d < now) key = 'Overdue';
          else if (d.toDateString() === now.toDateString()) key = 'Today';
          else key = 'Upcoming';
        }
      } else if (group_by === 'board') {
        key = (task as Record<string, string>).board_name || 'Unknown Board';
      }
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(task);
    }

    return ok(res, grouped);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ===== DEPENDENCIES =====

// Cycle detection: BFS to see if targetTaskId is reachable from taskId via blocks chain
async function hasCycle(tenantId: string, fromId: string, toId: string): Promise<boolean> {
  const visited = new Set<string>();
  const queue = [fromId];
  while (queue.length) {
    const current = queue.shift()!;
    if (current === toId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const { rows } = await query(
      `SELECT successor_id FROM task_dependencies WHERE predecessor_id = $1 AND tenant_id = $2 AND dep_type = 'blocks'`,
      [current, tenantId]
    );
    for (const r of rows) queue.push(r.successor_id);
    if (visited.size > 200) break; // safety cap
  }
  return false;
}

// POST /tasks/:id/dependencies
router.post('/:id/dependencies', async (req: AuthRequest, res: Response) => {
  const { target_task_id, dep_type = 'blocks', direction = 'outgoing' } = req.body as {
    target_task_id: string; dep_type?: string; direction?: string;
  };
  if (!target_task_id) return badRequest(res, 'target_task_id required');
  if (target_task_id === req.params.id) return badRequest(res, 'Cannot depend on itself');
  if (!['blocks', 'related', 'duplicates'].includes(dep_type)) return badRequest(res, 'Invalid dep_type');

  try {
    // Only check cycles for blocks deps
    if (dep_type === 'blocks') {
      const predId = direction === 'outgoing' ? req.params.id : target_task_id;
      const succId = direction === 'outgoing' ? target_task_id : req.params.id;
      const cycle = await hasCycle(req.user!.tenantId, succId, predId);
      if (cycle) return badRequest(res, 'Dependency would create a cycle');
      const { rows } = await query(
        `INSERT INTO task_dependencies (tenant_id, predecessor_id, successor_id, dep_type, created_by)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING *`,
        [req.user!.tenantId, predId, succId, dep_type, req.user!.id]
      );
      return created(res, rows[0] || { exists: true });
    } else {
      const { rows } = await query(
        `INSERT INTO task_dependencies (tenant_id, predecessor_id, successor_id, dep_type, created_by)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING *`,
        [req.user!.tenantId, req.params.id, target_task_id, dep_type, req.user!.id]
      );
      return created(res, rows[0] || { exists: true });
    }
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// GET /tasks/:id/dependencies
router.get('/:id/dependencies', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(
      `SELECT td.*,
         pt.title AS predecessor_title, pt.status_id AS predecessor_status_id,
         st.title AS successor_title, st.status_id AS successor_status_id
       FROM task_dependencies td
       JOIN tasks pt ON pt.id = td.predecessor_id
       JOIN tasks st ON st.id = td.successor_id
       WHERE (td.predecessor_id = $1 OR td.successor_id = $1) AND td.tenant_id = $2`,
      [req.params.id, req.user!.tenantId]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /dependencies/:id
router.delete('/dependencies/:depId', async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      `DELETE FROM task_dependencies WHERE id = $1 AND tenant_id = $2`,
      [req.params.depId, req.user!.tenantId]
    );
    if (!result.rowCount) return notFound(res, 'Dependency not found');
    return ok(res, { deleted: true });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// ===== TAGS CRUD =====
router.get('/tags', async (req: AuthRequest, res: Response) => {
  const { workspace_id } = req.query as { workspace_id?: string };
  try {
    const { rows } = await query(
      `SELECT * FROM tags WHERE tenant_id = $1 ${workspace_id ? 'AND workspace_id = $2' : ''} ORDER BY name ASC`,
      workspace_id ? [req.user!.tenantId, workspace_id] : [req.user!.tenantId]
    );
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

router.post('/tags', async (req: AuthRequest, res: Response) => {
  const { workspace_id, name, color } = req.body as { workspace_id: string; name: string; color?: string };
  if (!workspace_id || !name?.trim()) return badRequest(res, 'workspace_id and name required');
  try {
    const { rows } = await query(`
      INSERT INTO tags (tenant_id, workspace_id, name, color) VALUES ($1, $2, $3, $4)
      ON CONFLICT (workspace_id, name) DO UPDATE SET color = $4
      RETURNING *
    `, [req.user!.tenantId, workspace_id, name.trim(), color || '#8b5cf6']);
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
