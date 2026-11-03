import { query } from '../../database/db';
import { broadcastToTenant } from '../../websocket/ws-server';
import { logAuditEvent } from '../audit/workspace-audit.routes';
import { deliverWebhook } from '../webhooks/webhooks.routes';
import { callAI } from '../../utils/ai';

export interface PMAutoContext {
  boardId?: string;
  task?: Record<string, unknown>;
  fieldId?: string;
  fieldValue?: unknown;
  statusId?: string;
  actorId?: string;
  formId?: string;
}

const MAX_CHAIN_DEPTH = 3;

// ─── Template rendering ───────────────────────────────────────────────────────

function renderTemplate(
  template: string,
  ctx: PMAutoContext,
  actorName?: string
): string {
  let out = template;
  const task = ctx.task || {};

  out = out.replace(/\{\{task\.title\}\}/g, String(task.title || ''));
  out = out.replace(/\{\{task\.id\}\}/g, String(task.id || ''));
  out = out.replace(/\{\{actor\.name\}\}/g, actorName || 'System');
  out = out.replace(/\{\{field:([^}]+)\}\}/g, (_m, fname) => {
    const fvs = (task.field_values || []) as Array<{ field_id: string; value: unknown }>;
    // fname may be a field name — do best-effort match
    const found = fvs.find(fv => fv.field_id === fname);
    return found ? String(found.value ?? '') : '';
  });

  return out;
}

// ─── Condition evaluation ─────────────────────────────────────────────────────

interface Condition {
  subject: string;
  op: 'eq' | 'neq' | 'in' | 'gt' | 'lt' | 'contains' | 'is_empty';
  value: unknown;
}

function evaluateCondition(cond: Condition, ctx: PMAutoContext): boolean {
  const task = ctx.task || {};
  let subject: unknown;

  switch (cond.subject) {
    case 'status':
      subject = task.status_id ?? ctx.statusId;
      break;
    case 'priority':
      subject = task.priority;
      break;
    case 'assignee': {
      const assignees = (task.assignees || []) as Array<{ user_id: string }>;
      subject = assignees.map(a => a.user_id);
      break;
    }
    default: {
      // It's a fieldId
      const fvs = (task.field_values || []) as Array<{ field_id: string; value: unknown }>;
      const fv = fvs.find(f => f.field_id === cond.subject);
      subject = fv?.value ?? null;
    }
  }

  switch (cond.op) {
    case 'eq':
      return String(subject) === String(cond.value);
    case 'neq':
      return String(subject) !== String(cond.value);
    case 'in': {
      const vals = Array.isArray(cond.value) ? cond.value : [cond.value];
      if (Array.isArray(subject)) {
        return subject.some(s => vals.includes(s));
      }
      return vals.map(String).includes(String(subject));
    }
    case 'gt':
      return Number(subject) > Number(cond.value);
    case 'lt':
      return Number(subject) < Number(cond.value);
    case 'contains':
      return String(subject ?? '').includes(String(cond.value));
    case 'is_empty':
      return subject === null || subject === undefined || subject === '' ||
        (Array.isArray(subject) && subject.length === 0);
    default:
      return false;
  }
}

function evaluateConditions(conditions: Condition[], ctx: PMAutoContext): boolean {
  if (!conditions || conditions.length === 0) return true;
  return conditions.every(c => evaluateCondition(c, ctx));
}

// ─── Loop guard ───────────────────────────────────────────────────────────────

async function checkLoopGuard(
  tenantId: string,
  taskId: string,
  automationId: string
): Promise<boolean> {
  // Check if this automation fired for this task in the last 5 seconds
  const { rows } = await query(`
    SELECT id FROM task_activity
    WHERE tenant_id = $1
      AND task_id = $2
      AND action = 'automation_loop_guard'
      AND details->>'automation_id' = $3
      AND created_at > NOW() - INTERVAL '5 seconds'
    LIMIT 1
  `, [tenantId, taskId, automationId]);
  return rows.length > 0; // true = guard triggered (already ran recently)
}

async function recordLoopGuard(
  tenantId: string,
  taskId: string,
  automationId: string,
  actorId: string
): Promise<void> {
  await query(`
    INSERT INTO task_activity (tenant_id, task_id, actor_id, action, details)
    VALUES ($1, $2, $3, 'automation_loop_guard', $4)
  `, [tenantId, taskId, actorId || null, JSON.stringify({ automation_id: automationId })]).catch(() => {});
}

// ─── Action executors ─────────────────────────────────────────────────────────

async function execSetStatus(
  tenantId: string, taskId: string, actionConfig: Record<string, unknown>
): Promise<void> {
  const { statusId } = actionConfig as { statusId: string };
  if (!statusId) return;
  await query(`UPDATE tasks SET status_id = $1, updated_at = NOW() WHERE id = $2 AND tenant_id = $3`,
    [statusId, taskId, tenantId]);
}

async function execSetField(
  tenantId: string, taskId: string, actorId: string,
  actionConfig: Record<string, unknown>
): Promise<void> {
  const { fieldId, value } = actionConfig as { fieldId: string; value: unknown };
  if (!fieldId) return;
  await query(`
    INSERT INTO field_values (task_id, field_id, tenant_id, value, updated_by, updated_at)
    VALUES ($1, $2, $3, $4, $5, NOW())
    ON CONFLICT (task_id, field_id) DO UPDATE SET value = $4, updated_by = $5, updated_at = NOW()
  `, [taskId, fieldId, tenantId, value !== undefined ? JSON.stringify(value) : null, actorId || null]);
}

async function execAssignUser(
  tenantId: string, taskId: string,
  actionConfig: Record<string, unknown>,
  ctx: PMAutoContext
): Promise<void> {
  const cfg = actionConfig as { userId?: string; source?: string };
  let userId = cfg.userId;
  if (cfg.source === 'creator' && ctx.task) {
    userId = String(ctx.task.created_by_v2 || ctx.task.created_by || '');
  }
  if (!userId) return;
  await query(`INSERT INTO task_assignees (task_id, user_id, tenant_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [taskId, userId, tenantId]);
}

async function execUnassignUser(
  tenantId: string, taskId: string,
  actionConfig: Record<string, unknown>
): Promise<void> {
  const { userId } = actionConfig as { userId: string };
  if (!userId) return;
  await query(`DELETE FROM task_assignees WHERE task_id = $1 AND user_id = $2 AND tenant_id = $3`,
    [taskId, userId, tenantId]);
}

async function execMoveToGroup(
  tenantId: string, taskId: string,
  actionConfig: Record<string, unknown>
): Promise<void> {
  const { groupId } = actionConfig as { groupId: string };
  if (!groupId) return;
  await query(`UPDATE tasks SET group_id = $1, updated_at = NOW() WHERE id = $2 AND tenant_id = $3`,
    [groupId, taskId, tenantId]);
}

async function execCreateSubtask(
  tenantId: string, taskId: string, actorId: string,
  actionConfig: Record<string, unknown>,
  ctx: PMAutoContext
): Promise<void> {
  const cfg = actionConfig as { titleTemplate: string };
  const title = renderTemplate(cfg.titleTemplate || 'Subtask', ctx, actorId);
  const task = ctx.task || {};
  await query(`
    INSERT INTO tasks (tenant_id, board_id, group_id, status_id, title, parent_task_id, position, created_by, created_by_v2)
    VALUES ($1, $2, $3, $4, $5, $6, 1000, $7, $7)
  `, [tenantId, task.board_id || null, task.group_id || null, task.status_id || null,
      title, taskId, actorId || null]);
}

async function execAddTag(
  tenantId: string, taskId: string,
  actionConfig: Record<string, unknown>
): Promise<void> {
  const { tagId } = actionConfig as { tagId: string };
  if (!tagId) return;
  await query(`INSERT INTO task_tags (task_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [taskId, tagId]);
  void tenantId;
}

async function execRemoveTag(
  tenantId: string, taskId: string,
  actionConfig: Record<string, unknown>
): Promise<void> {
  const { tagId } = actionConfig as { tagId: string };
  if (!tagId) return;
  await query(`DELETE FROM task_tags WHERE task_id = $1 AND tag_id = $2`, [taskId, tagId]);
  void tenantId;
}

async function execAddComment(
  tenantId: string, taskId: string, actorId: string,
  actionConfig: Record<string, unknown>,
  ctx: PMAutoContext
): Promise<void> {
  const cfg = actionConfig as { contentTemplate: string };
  const content = renderTemplate(cfg.contentTemplate || '', ctx, actorId);
  if (!content) return;
  await query(`
    INSERT INTO task_comments (tenant_id, task_id, author_id, content)
    VALUES ($1, $2, $3, $4)
  `, [tenantId, taskId, actorId || null, content]);
}

async function execSendChannelMessage(
  tenantId: string, taskId: string, actorId: string,
  actionConfig: Record<string, unknown>,
  ctx: PMAutoContext
): Promise<void> {
  const cfg = actionConfig as { channelId: string; contentTemplate: string };
  const content = renderTemplate(cfg.contentTemplate || '', ctx, actorId);
  if (!cfg.channelId || !content) return;
  await query(`
    INSERT INTO messages (channel_id, tenant_id, user_id, content, metadata)
    VALUES ($1, $2, $3, $4, $5)
  `, [cfg.channelId, tenantId, actorId || null, content,
      JSON.stringify({ type: 'automation', task_id: taskId })]);
  void taskId;
}

async function execNotifyUser(
  tenantId: string, taskId: string, actorId: string,
  actionConfig: Record<string, unknown>,
  ctx: PMAutoContext
): Promise<void> {
  const cfg = actionConfig as { userId?: string; source?: string };
  let userIds: string[] = [];

  if (cfg.source === 'assignees' && ctx.task) {
    const assignees = (ctx.task.assignees || []) as Array<{ user_id: string }>;
    userIds = assignees.map(a => a.user_id);
  } else if (cfg.userId) {
    userIds = [cfg.userId];
  }

  const task = ctx.task || {};
  const preview = `Automation update: ${String(task.title || taskId).substring(0, 100)}`;

  for (const uid of userIds) {
    if (uid === actorId) continue;
    await query(`
      INSERT INTO notifications (user_id, tenant_id, type, priority, source_user_id, preview, is_read)
      VALUES ($1, $2, 'task_automation', 'normal', $3, $4, false)
    `, [uid, tenantId, actorId || null, preview]).catch(() => {});
    broadcastToTenant(tenantId, { type: 'notification', payload: { userId: uid } });
  }
}

async function execCallWebhook(
  tenantId: string, taskId: string,
  actionConfig: Record<string, unknown>,
  ctx: PMAutoContext
): Promise<void> {
  const { webhookId } = actionConfig as { webhookId: string };
  if (!webhookId) return;
  const { rows } = await query(
    `SELECT * FROM webhooks WHERE id = $1 AND tenant_id = $2 AND is_active = true LIMIT 1`,
    [webhookId, tenantId]
  );
  if (!rows.length) return;
  const task = ctx.task || {};
  await deliverWebhook(rows[0], 'automation.triggered', {
    task_id: taskId,
    task_title: task.title,
    board_id: ctx.boardId,
    trigger_type: 'automation',
    actor_id: ctx.actorId,
  });
}

async function execPostStandup(
  tenantId: string,
  actionConfig: Record<string, unknown>,
  ctx: PMAutoContext
): Promise<void> {
  const cfg = actionConfig as { channelId: string; boardId?: string };
  const boardId = cfg.boardId || ctx.boardId;
  if (!cfg.channelId || !boardId) return;

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const { rows: activity } = await query(
    `SELECT ta.action, ta.created_at,
       t.id AS task_id, t.title AS task_title,
       u.display_name AS actor_name,
       COALESCE(
         json_agg(DISTINCT jsonb_build_object('display_name', au.display_name)) FILTER (WHERE au.id IS NOT NULL), '[]'
       ) AS assignees
     FROM task_activity ta
     JOIN tasks t ON t.id = ta.task_id
     LEFT JOIN users u ON u.id = ta.actor_id
     LEFT JOIN task_assignees ass ON ass.task_id = t.id
     LEFT JOIN users au ON au.id = ass.user_id
     WHERE t.board_id = $1 AND ta.tenant_id = $2 AND ta.created_at >= $3
     GROUP BY ta.id, t.id, u.id
     ORDER BY ta.created_at DESC LIMIT 100`,
    [boardId, tenantId, since.toISOString()]
  ).catch(() => ({ rows: [] }));

  if (!activity.length) return;

  const prompt = `Generate a brief daily standup from this board activity. ONLY use data provided, never invent tasks.
Data: ${JSON.stringify(activity.slice(0, 80))}
Format: **[Name]**: ✅ Done: ..., 🔄 Doing: ... Return plain markdown text, no JSON wrapper.`;

  const summary = await callAI(prompt, 800).catch(() => null);
  if (!summary) return;

  await query(
    `INSERT INTO messages (channel_id, tenant_id, user_id, content, metadata)
     VALUES ($1, $2, $3, $4, $5)`,
    [cfg.channelId, tenantId, ctx.actorId || null,
     `📋 **Daily Standup**\n\n${summary}`,
     JSON.stringify({ type: 'automation_standup', board_id: boardId })]
  ).catch(() => {});
}

// ─── Main export ──────────────────────────────────────────────────────────────

export async function processPMAutomations(
  tenantId: string,
  triggerType: string,
  ctx: PMAutoContext,
  chainDepth = 0
): Promise<void> {
  if (chainDepth >= MAX_CHAIN_DEPTH) {
    // Log loop guard halt
    const taskId = String(ctx.task?.id || '');
    if (taskId) {
      await query(`
        INSERT INTO task_activity (tenant_id, task_id, actor_id, action, details)
        VALUES ($1, $2, $3, 'automation_loop_halted', $4)
      `, [tenantId, taskId, ctx.actorId || null,
          JSON.stringify({ trigger_type: triggerType, depth: chainDepth })]).catch(() => {});

      await logAuditEvent(tenantId, ctx.actorId || '', 'automation.loop_halted', 'task', taskId,
        { trigger_type: triggerType, depth: chainDepth }).catch(() => {});
    }
    return;
  }

  try {
    // Build query: match automations for this tenant + trigger + board scope
    const { rows: automations } = await query(`
      SELECT * FROM automations
      WHERE tenant_id = $1
        AND trigger_type = $2
        AND is_enabled = true
        AND (scope_board_id IS NULL OR scope_board_id = $3)
      ORDER BY created_at ASC
    `, [tenantId, triggerType, ctx.boardId || null]);

    const taskId = String(ctx.task?.id || '');
    const actorId = ctx.actorId || '';

    // Look up actor name for templates
    let actorName = 'System';
    if (actorId) {
      const { rows: userRows } = await query(`SELECT display_name FROM users WHERE id = $1`, [actorId]).catch(() => ({ rows: [] }));
      if (userRows[0]) actorName = userRows[0].display_name;
    }

    for (const auto of automations) {
      // Evaluate conditions (AND logic)
      const conditions: Condition[] = Array.isArray(auto.conditions) ? auto.conditions : [];
      if (!evaluateConditions(conditions, ctx)) continue;

      // Loop guard check
      if (taskId) {
        const guarded = await checkLoopGuard(tenantId, taskId, auto.id);
        if (guarded) continue;
        await recordLoopGuard(tenantId, taskId, auto.id, actorId);
      }

      const actionCfg = (auto.action_config || {}) as Record<string, unknown>;

      try {
        switch (auto.action_type) {
          case 'set_status':
            if (taskId) await execSetStatus(tenantId, taskId, actionCfg);
            break;
          case 'set_field':
            if (taskId) await execSetField(tenantId, taskId, actorId, actionCfg);
            break;
          case 'assign_user':
            if (taskId) await execAssignUser(tenantId, taskId, actionCfg, ctx);
            break;
          case 'unassign_user':
            if (taskId) await execUnassignUser(tenantId, taskId, actionCfg);
            break;
          case 'move_to_group':
            if (taskId) await execMoveToGroup(tenantId, taskId, actionCfg);
            break;
          case 'create_subtask':
            if (taskId) await execCreateSubtask(tenantId, taskId, actorId, actionCfg, ctx);
            break;
          case 'add_tag':
            if (taskId) await execAddTag(tenantId, taskId, actionCfg);
            break;
          case 'remove_tag':
            if (taskId) await execRemoveTag(tenantId, taskId, actionCfg);
            break;
          case 'add_comment':
            if (taskId) await execAddComment(tenantId, taskId, actorId, actionCfg, ctx);
            break;
          case 'send_channel_message':
            await execSendChannelMessage(tenantId, taskId, actorId, actionCfg, ctx);
            break;
          case 'notify_user':
            if (taskId) await execNotifyUser(tenantId, taskId, actorId, actionCfg, ctx);
            break;
          case 'call_webhook':
            await execCallWebhook(tenantId, taskId, actionCfg, ctx);
            break;
          case 'post_standup':
            await execPostStandup(tenantId, actionCfg, ctx);
            break;
          // Legacy channel actions
          case 'send_message': {
            const legacyChannel = auto.action_channel_id as string;
            const legacyMsg = auto.action_message as string;
            if (legacyChannel && legacyMsg) {
              await query(`INSERT INTO messages (channel_id, tenant_id, user_id, content) VALUES ($1, $2, $3, $4)`,
                [legacyChannel, tenantId, actorId || null, legacyMsg]);
            }
            break;
          }
        }

        // Update run stats
        await query(`UPDATE automations SET run_count = run_count + 1, last_run_at = NOW() WHERE id = $1`,
          [auto.id]).catch(console.error);

        // If the action changed a task field/status, chain-fire downstream automations
        if (taskId && (auto.action_type === 'set_status' || auto.action_type === 'set_field')) {
          const newCtx: PMAutoContext = {
            ...ctx,
            actorId: 'system',
          };
          if (auto.action_type === 'set_status') {
            newCtx.statusId = (actionCfg as { statusId?: string }).statusId;
            processPMAutomations(tenantId, 'task_status_changed', newCtx, chainDepth + 1).catch(console.error);
          } else {
            newCtx.fieldId = (actionCfg as { fieldId?: string }).fieldId;
            newCtx.fieldValue = (actionCfg as { value?: unknown }).value;
            processPMAutomations(tenantId, 'task_field_changed', newCtx, chainDepth + 1).catch(console.error);
          }
        }
      } catch (actionErr) {
        console.error(`Automation action failed (id=${auto.id}):`, actionErr);
      }
    }
  } catch (err) {
    console.error('processPMAutomations error:', err);
  }
}
