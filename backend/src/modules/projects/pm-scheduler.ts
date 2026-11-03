import { query } from '../../database/db';
import { processPMAutomations } from './automations-v2';

// Runs every 30s via index.ts setInterval
export async function processPMNotifications(): Promise<void> {
  try {
    await processTaskDueSoon();
    await processTaskOverdue();
    await processRecurringTasks();
    await processDueDateArrivesAutomations();
    await processRecurringScheduleAutomations();
  } catch (err) {
    console.error('processPMNotifications error:', err);
  }
}

// Notify assignees 24h before due date (once per task per due date)
async function processTaskDueSoon(): Promise<void> {
  const { rows: dueSoon } = await query(
    `SELECT t.id, t.title, t.due_date, t.board_id,
            ta.user_id, t.tenant_id
     FROM tasks t
     JOIN task_assignees ta ON ta.task_id = t.id
     WHERE t.due_date IS NOT NULL
       AND t.archived_at IS NULL
       AND t.completed_at IS NULL
       AND t.due_date BETWEEN NOW() + INTERVAL '23 hours 50 minutes'
                          AND NOW() + INTERVAL '24 hours 10 minutes'
       AND NOT EXISTS (
         SELECT 1 FROM notifications n
         WHERE n.reference_id = t.id::text
           AND n.type = 'task_due_soon'
           AND n.user_id = ta.user_id
           AND n.created_at > NOW() - INTERVAL '25 hours'
       )`,
    []
  );

  for (const row of dueSoon) {
    await query(
      `INSERT INTO notifications (tenant_id, user_id, type, title, body, priority, reference_id, reference_type)
       VALUES ($1, $2, 'task_due_soon', $3, $4, 'normal', $5, 'task')
       ON CONFLICT DO NOTHING`,
      [
        row.tenant_id,
        row.user_id,
        'Task due soon',
        `"${row.title}" is due in 24 hours`,
        row.id,
      ]
    ).catch(() => {});
  }
}

// Notify assignees once when task becomes overdue
async function processTaskOverdue(): Promise<void> {
  const { rows: overdue } = await query(
    `SELECT t.id, t.title, t.due_date, t.board_id,
            ta.user_id, t.tenant_id
     FROM tasks t
     JOIN task_assignees ta ON ta.task_id = t.id
     WHERE t.due_date IS NOT NULL
       AND t.archived_at IS NULL
       AND t.completed_at IS NULL
       AND t.due_date < NOW()
       AND NOT EXISTS (
         SELECT 1 FROM notifications n
         WHERE n.reference_id = t.id::text
           AND n.type = 'task_overdue'
           AND n.user_id = ta.user_id
       )`,
    []
  );

  for (const row of overdue) {
    await query(
      `INSERT INTO notifications (tenant_id, user_id, type, title, body, priority, reference_id, reference_type)
       VALUES ($1, $2, 'task_overdue', $3, $4, 'urgent', $5, 'task')
       ON CONFLICT DO NOTHING`,
      [
        row.tenant_id,
        row.user_id,
        'Task overdue',
        `"${row.title}" is past its due date`,
        row.id,
      ]
    ).catch(() => {});
  }
}

// Clone recurring tasks when they reach done-category status
async function processRecurringTasks(): Promise<void> {
  // Find tasks that were just completed and have recurrence with on_complete mode
  const { rows: recurring } = await query(
    `SELECT t.*, bs.category AS status_category
     FROM tasks t
     JOIN board_statuses bs ON bs.id = t.status_id
     WHERE t.recurrence IS NOT NULL
       AND t.archived_at IS NULL
       AND (t.recurrence->>'mode' = 'on_complete' OR t.recurrence->>'mode' IS NULL)
       AND bs.category IN ('done','closed')
       AND t.completed_at > NOW() - INTERVAL '35 seconds'
       AND NOT EXISTS (
         SELECT 1 FROM tasks child
         WHERE child.recurrence IS NOT NULL
           AND child.recurrence->>'recurred_from' = t.id::text
           AND child.created_at > NOW() - INTERVAL '35 seconds'
       )`,
    []
  );

  for (const task of recurring) {
    try {
      const rec = task.recurrence as { freq: string; interval?: number; endDate?: string; mode?: string };
      if (!rec || !rec.freq) continue;

      // Calculate next due date
      const interval = rec.interval || 1;
      const currentDue = task.due_date ? new Date(task.due_date) : new Date();
      const nextDue = new Date(currentDue);

      if (rec.freq === 'daily') nextDue.setDate(nextDue.getDate() + interval);
      else if (rec.freq === 'weekly') nextDue.setDate(nextDue.getDate() + 7 * interval);
      else if (rec.freq === 'monthly') nextDue.setMonth(nextDue.getMonth() + interval);

      // Check end date
      if (rec.endDate && nextDue > new Date(rec.endDate)) continue;

      // Find the first not_started status on this board
      const statusRes = await query(
        `SELECT id FROM board_statuses WHERE board_id = $1 AND category = 'not_started' ORDER BY position ASC LIMIT 1`,
        [task.board_id]
      );
      const newStatusId = statusRes.rows[0]?.id || task.status_id;

      // Clone task
      const { rows: newTask } = await query(
        `INSERT INTO tasks (tenant_id, title, description, board_id, group_id, status_id,
           priority, due_date, time_estimate_minutes, sprint_points, is_milestone,
           recurrence, position, created_by_v2)
         SELECT tenant_id, title, description, board_id, group_id, $3,
           priority, $4, time_estimate_minutes, sprint_points, is_milestone,
           jsonb_set(recurrence, '{recurred_from}', to_jsonb($5::text)), 9999999, created_by_v2
         FROM tasks WHERE id = $1 AND tenant_id = $2
         RETURNING id`,
        [task.id, task.tenant_id, newStatusId, nextDue, task.id]
      );

      if (!newTask.length) continue;
      const newTaskId = newTask[0].id;

      // Copy assignees
      await query(
        `INSERT INTO task_assignees (task_id, user_id, tenant_id)
         SELECT $2, user_id, tenant_id FROM task_assignees WHERE task_id = $1
         ON CONFLICT DO NOTHING`,
        [task.id, newTaskId]
      );

      // Copy unchecked checklist items
      await query(
        `INSERT INTO checklist_items (tenant_id, task_id, content, position)
         SELECT tenant_id, $2, content, position FROM checklist_items WHERE task_id = $1
         ON CONFLICT DO NOTHING`,
        [task.id, newTaskId]
      );

      // Log activity
      await query(
        `INSERT INTO task_activity (tenant_id, task_id, actor_id, action, details)
         VALUES ($1, $2, NULL, 'recurred_from', $3)`,
        [task.tenant_id, newTaskId, JSON.stringify({ source_task_id: task.id, freq: rec.freq })]
      );
    } catch (err) {
      console.error('Failed to clone recurring task', task.id, err);
    }
  }
}

// Fire due_date_arrives automations for tasks matching the configured offset window
async function processDueDateArrivesAutomations(): Promise<void> {
  // Find active due_date_arrives automations
  const { rows: automations } = await query(
    `SELECT a.*, b.tenant_id
     FROM automations a
     JOIN boards b ON b.id = a.scope_board_id
     WHERE a.trigger_type = 'due_date_arrives'
       AND a.is_enabled = true
       AND a.scope_board_id IS NOT NULL`,
    []
  ).catch(() => ({ rows: [] }));

  for (const auto of automations) {
    const cfg = (auto.trigger_config || {}) as { offsetMinutes?: number };
    const offsetMs = (cfg.offsetMinutes || -1440) * 60 * 1000; // default: 1 day before
    const targetTime = new Date(Date.now() - offsetMs); // if offset is negative (before), target is in the future
    const windowStart = new Date(targetTime.getTime() - 5 * 60 * 1000); // ±5 min window
    const windowEnd = new Date(targetTime.getTime() + 5 * 60 * 1000);

    const { rows: tasks } = await query(
      `SELECT t.* FROM tasks t
       WHERE t.board_id = $1 AND t.tenant_id = $2
         AND t.due_date BETWEEN $3 AND $4
         AND t.archived_at IS NULL
         AND t.completed_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM task_activity ta
           WHERE ta.task_id = t.id
             AND ta.action = 'automation_due_date_trigger'
             AND (ta.details->>'automation_id') = $5
             AND ta.created_at > NOW() - INTERVAL '23 hours'
         )`,
      [auto.scope_board_id, auto.tenant_id, windowStart.toISOString(), windowEnd.toISOString(), auto.id]
    ).catch(() => ({ rows: [] }));

    for (const task of tasks) {
      // Mark as fired to prevent re-trigger
      await query(
        `INSERT INTO task_activity (tenant_id, task_id, action, details)
         VALUES ($1, $2, 'automation_due_date_trigger', $3)`,
        [auto.tenant_id, task.id, JSON.stringify({ automation_id: auto.id })]
      ).catch(() => {});

      processPMAutomations(auto.tenant_id, 'due_date_arrives', {
        boardId: auto.scope_board_id,
        task,
        actorId: 'system',
      }).catch(console.error);
    }
  }
}

// Fire recurring_schedule automations based on cron-lite config (daily/weekly/monthly at HH:MM)
async function processRecurringScheduleAutomations(): Promise<void> {
  const { rows: automations } = await query(
    `SELECT a.*, b.tenant_id
     FROM automations a
     JOIN boards b ON b.id = a.scope_board_id
     WHERE a.trigger_type = 'recurring_schedule'
       AND a.is_enabled = true`,
    []
  ).catch(() => ({ rows: [] }));

  const now = new Date();
  const nowH = now.getUTCHours();
  const nowM = now.getUTCMinutes();
  const nowDay = now.getUTCDay(); // 0=Sun
  const nowDate = now.getUTCDate();

  for (const auto of automations) {
    const cfg = (auto.trigger_config || {}) as {
      freq?: 'daily' | 'weekly' | 'monthly';
      hour?: number;
      minute?: number;
      weekday?: number;
      monthDay?: number;
    };

    const hour = cfg.hour ?? 9;
    const minute = cfg.minute ?? 0;

    // Check if we're in the right minute window (within 30s scheduler tick)
    if (nowH !== hour || nowM !== minute) continue;

    const freq = cfg.freq || 'daily';
    if (freq === 'weekly' && cfg.weekday !== undefined && nowDay !== cfg.weekday) continue;
    if (freq === 'monthly' && cfg.monthDay !== undefined && nowDate !== cfg.monthDay) continue;

    // Dedup: don't fire more than once per hour
    const lastRun = auto.last_run_at ? new Date(auto.last_run_at) : null;
    if (lastRun && now.getTime() - lastRun.getTime() < 55 * 60 * 1000) continue;

    processPMAutomations(auto.tenant_id, 'recurring_schedule', {
      boardId: auto.scope_board_id || undefined,
      actorId: 'system',
    }).catch(console.error);

    // Update last_run_at
    await query(`UPDATE automations SET last_run_at = NOW(), run_count = run_count + 1 WHERE id = $1`, [auto.id])
      .catch(console.error);
  }
}
