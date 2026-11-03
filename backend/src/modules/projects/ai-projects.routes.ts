import { Router, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, badRequest, serverError } from '../../utils/response';
import { callAI } from '../../utils/ai';
import { logAuditEvent } from '../audit/workspace-audit.routes';

const router = Router();
router.use(requireAuth);

// 30 req / 15 min per user
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => {
    const r = req as AuthRequest;
    return r.user?.id || req.ip || 'unknown';
  },
  standardHeaders: true,
  legacyHeaders: false,
});
router.use(aiLimiter);

async function parseJsonWithRetry(raw: string, prompt: string, maxTokens: number): Promise<unknown> {
  // Try to extract JSON from the response
  const jsonMatch = raw.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (jsonMatch) {
    try { return JSON.parse(jsonMatch[0]); } catch { /* continue to retry */ }
  }
  try { return JSON.parse(raw); } catch { /* retry */ }

  // Retry once with stricter prompt
  const retryRaw = await callAI(`${prompt}\n\nIMPORTANT: Respond with ONLY valid JSON, no explanation.`, maxTokens);
  if (!retryRaw) return null;
  const m2 = retryRaw.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (m2) {
    try { return JSON.parse(m2[0]); } catch { return null; }
  }
  try { return JSON.parse(retryRaw); } catch { return null; }
}

// POST /ai/task-breakdown
router.post('/task-breakdown', async (req: AuthRequest, res: Response) => {
  const { taskId, title: inputTitle, description: inputDesc, boardId } = req.body;
  const { tenantId, id: userId } = req.user!;

  let taskTitle = inputTitle || '';
  let taskDescription = inputDesc || '';
  let fieldNames: string[] = [];

  try {
    if (taskId) {
      const { rows } = await query(
        `SELECT t.title, t.description, t.board_id FROM tasks t WHERE t.id = $1 AND t.tenant_id = $2`,
        [taskId, tenantId]
      );
      if (rows.length) {
        taskTitle = rows[0].title;
        taskDescription = rows[0].description || '';
        const bid = boardId || rows[0].board_id;
        if (bid) {
          const { rows: fields } = await query(
            `SELECT name FROM custom_fields WHERE scope_id = $1 AND tenant_id = $2 AND archived_at IS NULL`,
            [bid, tenantId]
          );
          fieldNames = fields.map((f: Record<string, string>) => f.name);
        }
      }
    }

    if (!taskTitle) return badRequest(res, 'title is required');

    const prompt = `You are a project manager. Given this task: "${taskTitle}"${taskDescription ? ` — ${taskDescription}` : ''}.
Board fields available: ${fieldNames.length ? fieldNames.join(', ') : 'none'}.
Suggest 3-8 subtasks to break it down. Use low creativity (temperature 0.3).
Return strict JSON: { "subtasks": [{"title": string, "estimateMinutes": number|null}] }. Max 10 subtasks.`;

    const raw = await callAI(prompt, 800);
    if (!raw) return res.status(503).json({ success: false, aiUnavailable: true });

    const parsed = await parseJsonWithRetry(raw, prompt, 800) as Record<string, unknown> | null;
    if (!parsed) return res.status(422).json({ success: false, error: 'Failed to parse AI response' });

    await logAuditEvent(tenantId, userId, 'ai.requested', 'ai', undefined, { feature: 'task-breakdown' });
    return ok(res, { subtasks: (parsed as { subtasks?: unknown[] }).subtasks || [] });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /ai/parse-task
router.post('/parse-task', async (req: AuthRequest, res: Response) => {
  const { text, boardId, workspaceId } = req.body;
  if (!text?.trim()) return badRequest(res, 'text is required');
  const { tenantId, id: userId } = req.user!;

  try {
    let statusContext = '';
    let memberMap = '{}';
    let tagMap = '{}';

    if (boardId) {
      const { rows: statuses } = await query(
        `SELECT name FROM board_statuses WHERE board_id = $1 AND tenant_id = $2 ORDER BY position`,
        [boardId, tenantId]
      );
      statusContext = statuses.map((s: Record<string, string>) => s.name).join(', ');
    }

    if (workspaceId) {
      const { rows: members } = await query(
        `SELECT u.id, u.display_name FROM users u
         JOIN workspace_members wm ON wm.user_id = u.id
         WHERE wm.workspace_id = $1 AND u.tenant_id = $2 AND u.is_active = true`,
        [workspaceId, tenantId]
      );
      const mMap: Record<string, string> = {};
      members.forEach((m: Record<string, string>) => { mMap[m.display_name] = m.id; });
      memberMap = JSON.stringify(mMap);

      const { rows: tags } = await query(
        `SELECT id, name FROM tags WHERE workspace_id = $1 AND tenant_id = $2`,
        [workspaceId, tenantId]
      );
      const tMap: Record<string, string> = {};
      tags.forEach((t: Record<string, string>) => { tMap[t.name] = t.id; });
      tagMap = JSON.stringify(tMap);
    }

    const today = new Date().toISOString().slice(0, 10);
    const prompt = `Parse this natural language task request into a structured task. Use low creativity (temperature 0.3).
Text: "${text}"
Workspace members (name→id): ${memberMap}.
Available tags (name→id): ${tagMap}.
${statusContext ? `Available statuses: ${statusContext}.` : ''}
Today is ${today}.
Return strict JSON: { "title": string, "description": string|null, "dueDate": "YYYY-MM-DD"|null, "priority": "low"|"medium"|"high"|"urgent"|null, "assigneeIds": string[], "tagIds": string[] }.
Resolve @mentions to user IDs, #tags to tag IDs.`;

    const raw = await callAI(prompt, 600);
    if (!raw) return res.status(503).json({ success: false, aiUnavailable: true });

    const parsed = await parseJsonWithRetry(raw, prompt, 600);
    if (!parsed) return res.status(422).json({ success: false, error: 'Failed to parse AI response' });

    await logAuditEvent(tenantId, userId, 'ai.requested', 'ai', undefined, { feature: 'parse-task' });
    return ok(res, parsed);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /ai/standup
router.post('/standup', async (req: AuthRequest, res: Response) => {
  const { boardId, since } = req.body;
  if (!boardId) return badRequest(res, 'boardId is required');
  const { tenantId, id: userId } = req.user!;

  const sinceDate = since ? new Date(since) : new Date(Date.now() - 24 * 60 * 60 * 1000);

  try {
    const { rows: activity } = await query(
      `SELECT ta.action, ta.details, ta.created_at,
         t.id AS task_id, t.title AS task_title, t.due_date, t.status_id,
         bs.category AS status_category,
         u.id AS actor_id, u.display_name AS actor_name,
         COALESCE(
           json_agg(DISTINCT jsonb_build_object('id', au.id, 'display_name', au.display_name)) FILTER (WHERE au.id IS NOT NULL), '[]'
         ) AS assignees
       FROM task_activity ta
       JOIN tasks t ON t.id = ta.task_id
       LEFT JOIN board_statuses bs ON bs.id = t.status_id
       LEFT JOIN users u ON u.id = ta.actor_id
       LEFT JOIN task_assignees ass ON ass.task_id = t.id
       LEFT JOIN users au ON au.id = ass.user_id
       WHERE t.board_id = $1 AND ta.tenant_id = $2 AND ta.created_at >= $3
       GROUP BY ta.id, t.id, bs.category, u.id
       ORDER BY ta.created_at DESC LIMIT 200`,
      [boardId, tenantId, sinceDate.toISOString()]
    );

    // Also get overdue tasks for blocked detection
    const { rows: overdue } = await query(
      `SELECT t.id, t.title, ta2.task_id IS NOT NULL AS has_blocks
       FROM tasks t
       LEFT JOIN task_dependencies ta2 ON ta2.successor_id = t.id AND ta2.dep_type = 'blocks'
       LEFT JOIN board_statuses bs ON bs.id = t.status_id
       WHERE t.board_id = $1 AND t.tenant_id = $2 AND t.archived_at IS NULL
         AND t.due_date < CURRENT_DATE
         AND (bs.category IS NULL OR bs.category NOT IN ('done','closed'))`,
      [boardId, tenantId]
    );

    const dataForAI = { activity: activity.slice(0, 100), overdueTasks: overdue };

    const prompt = `Generate a concise standup summary from this data. ONLY use the data provided, do not invent tasks. Use low creativity (temperature 0.3).
Data: ${JSON.stringify(dataForAI)}
Format as markdown sections per member: **[Name]**: ✅ Done: [tasks], 🔄 Doing: [tasks], 🚧 Blocked: [tasks if any]. If no activity for a member, omit them.
Return strict JSON: { "summary": string (full markdown), "members": [{"name": string, "done": string[], "doing": string[], "blocked": string[]}] }`;

    const raw = await callAI(prompt, 1200);
    if (!raw) return res.status(503).json({ success: false, aiUnavailable: true });

    const parsed = await parseJsonWithRetry(raw, prompt, 1200);
    if (!parsed) return res.status(422).json({ success: false, error: 'Failed to parse AI response' });

    await logAuditEvent(tenantId, userId, 'ai.requested', 'ai', undefined, { feature: 'standup' });
    return ok(res, parsed);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /ai/sprint-report
router.post('/sprint-report', async (req: AuthRequest, res: Response) => {
  const { sprintId } = req.body;
  if (!sprintId) return badRequest(res, 'sprintId is required');
  const { tenantId, id: userId } = req.user!;

  try {
    const { rows: sprints } = await query(
      `SELECT * FROM sprints WHERE id = $1 AND tenant_id = $2`,
      [sprintId, tenantId]
    );
    if (!sprints.length) return res.status(404).json({ success: false, error: 'Sprint not found' });
    const sprint = sprints[0];

    const { rows: tasks } = await query(
      `SELECT t.id, t.title, t.sprint_points, t.completed_at, t.created_at,
         bs.category AS status_category, bs.name AS status_name,
         COALESCE(json_agg(DISTINCT jsonb_build_object('display_name', u.display_name)) FILTER (WHERE u.id IS NOT NULL), '[]') AS assignees
       FROM tasks t
       LEFT JOIN board_statuses bs ON bs.id = t.status_id
       LEFT JOIN task_assignees ta ON ta.task_id = t.id
       LEFT JOIN users u ON u.id = ta.user_id
       WHERE t.sprint_id = $1 AND t.tenant_id = $2
       GROUP BY t.id, bs.category, bs.name`,
      [sprintId, tenantId]
    );

    const completed = tasks.filter(t => t.status_category === 'done' || t.completed_at);
    const incomplete = tasks.filter(t => t.status_category !== 'done' && !t.completed_at);
    const velocity = completed.reduce((sum: number, t: Record<string, unknown>) => sum + (Number(t.sprint_points) || 0), 0);
    // Scope changes: tasks added after sprint start_date
    const scopeChanges = tasks.filter(t => new Date(t.created_at) > new Date(sprint.start_date));

    const dataForAI = {
      sprint: { name: sprint.name, goal: sprint.goal, start: sprint.start_date, end: sprint.end_date },
      completed: completed.map(t => ({ title: t.title, points: t.sprint_points })),
      incomplete: incomplete.map(t => ({ title: t.title, points: t.sprint_points })),
      velocity,
      carryoverCount: incomplete.length,
      scopeChanges: scopeChanges.length,
    };

    const prompt = `Write a brief sprint report. Use low creativity (temperature 0.3).
Data: ${JSON.stringify(dataForAI)}
Return strict JSON: { "narrative": string (3 bullet points in markdown), "velocity": number, "carryoverCount": number, "highlights": string[] }`;

    const raw = await callAI(prompt, 800);
    if (!raw) return res.status(503).json({ success: false, aiUnavailable: true });

    const parsed = await parseJsonWithRetry(raw, prompt, 800);
    if (!parsed) return res.status(422).json({ success: false, error: 'Failed to parse AI response' });

    await logAuditEvent(tenantId, userId, 'ai.requested', 'ai', undefined, { feature: 'sprint-report' });
    return ok(res, parsed);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /ai/field-autofill
router.post('/field-autofill', async (req: AuthRequest, res: Response) => {
  const { taskId, fieldId } = req.body;
  if (!taskId || !fieldId) return badRequest(res, 'taskId and fieldId required');
  const { tenantId, id: userId } = req.user!;

  try {
    const { rows: tasks } = await query(
      `SELECT t.title, t.description,
         COALESCE(json_agg(DISTINCT jsonb_build_object('field_id', fv.field_id, 'value', fv.value)) FILTER (WHERE fv.field_id IS NOT NULL), '[]') AS field_values
       FROM tasks t
       LEFT JOIN field_values fv ON fv.task_id = t.id
       WHERE t.id = $1 AND t.tenant_id = $2
       GROUP BY t.id`,
      [taskId, tenantId]
    );
    if (!tasks.length) return res.status(404).json({ success: false, error: 'Task not found' });

    const { rows: fields } = await query(
      `SELECT * FROM custom_fields WHERE id = $1 AND tenant_id = $2`,
      [fieldId, tenantId]
    );
    if (!fields.length) return res.status(404).json({ success: false, error: 'Field not found' });

    const task = tasks[0];
    const field = fields[0];
    const cfg = field.config as Record<string, unknown>;

    let fieldHint = '';
    if (field.field_type === 'dropdown' && cfg.options) {
      const opts = (cfg.options as Array<{ id: string; label: string }>).map(o => o.label).join(', ');
      fieldHint = `Choose one of: ${opts}`;
    } else if (field.field_type === 'number' || field.field_type === 'currency') {
      fieldHint = 'Suggest a numeric value';
    } else if (field.field_type === 'text' || field.field_type === 'long_text') {
      fieldHint = 'Suggest a text value';
    }

    const prompt = `You are a project manager. Suggest a value for the field "${field.name}" (type: ${field.field_type}) for this task.
Task: "${task.title}"${task.description ? ` — ${task.description}` : ''}.
${fieldHint}
Use low creativity (temperature 0.3).
Return strict JSON: { "suggestion": { "value": any, "explanation": string } }`;

    const raw = await callAI(prompt, 400);
    if (!raw) return res.status(503).json({ success: false, aiUnavailable: true });

    const parsed = await parseJsonWithRetry(raw, prompt, 400);
    if (!parsed) return res.status(422).json({ success: false, error: 'Failed to parse AI response' });

    await logAuditEvent(tenantId, userId, 'ai.requested', 'ai', undefined, { feature: 'field-autofill' });
    return ok(res, parsed);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /ai/channel-action-items — extract actionable tasks from a channel's recent messages
router.post('/channel-action-items', async (req: AuthRequest, res: Response) => {
  const { channelId, limit = 50 } = req.body;
  if (!channelId) return badRequest(res, 'channelId is required');
  const { tenantId, id: userId } = req.user!;

  try {
    const { rows: messages } = await query(
      `SELECT m.content, u.display_name AS author
       FROM messages m
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.channel_id = $1 AND m.tenant_id = $2
         AND m.deleted_at IS NULL
         AND m.content IS NOT NULL
         AND length(m.content) > 5
       ORDER BY m.created_at DESC LIMIT $3`,
      [channelId, tenantId, Math.min(Number(limit), 100)]
    );

    if (!messages.length) return ok(res, { tasks: [] });

    const text = messages.reverse().map((m: { author: string; content: string }) =>
      `${m.author || 'Someone'}: ${m.content}`
    ).join('\n');

    const prompt = `Read these chat messages and extract any actionable tasks or to-dos. Ignore casual conversation — only extract clear action items.
Messages:
${text.slice(0, 4000)}

Return strict JSON: { "tasks": [{ "title": string, "description": string|null, "priority": "low"|"medium"|"high"|null, "assigneeHint": string|null }] }
Maximum 10 tasks. If no clear action items exist, return { "tasks": [] }.`;

    const raw = await callAI(prompt, 800);
    if (!raw) return res.status(503).json({ success: false, aiUnavailable: true });

    const parsed = await parseJsonWithRetry(raw, prompt, 800) as { tasks: unknown[] } | null;
    if (!parsed) return res.status(422).json({ success: false, error: 'Failed to parse AI response' });

    await logAuditEvent(tenantId, userId, 'ai.requested', 'ai', undefined, { feature: 'channel-action-items' });
    return ok(res, parsed);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
