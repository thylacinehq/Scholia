import { query } from '../../database/db';
import { logAuditEvent } from '../audit/workspace-audit.routes';

/**
 * Migrate legacy tasks (status text + single assignee_id) into the Projects model.
 * Idempotent — guarded by is_default board check.
 * Run once per tenant on first project access.
 */
export async function runLegacyTasksMigration(
  tenantId: string,
  workspaceId: string,
  actorId: string
): Promise<{ migrated: number; boardId: string }> {
  // Guard: if default board already exists, skip
  const { rows: existing } = await query(
    `SELECT id FROM boards WHERE tenant_id = $1 AND workspace_id = $2 AND is_default = true`,
    [tenantId, workspaceId]
  );
  if (existing.length) {
    return { migrated: 0, boardId: existing[0].id };
  }

  // 1. Create "General" space
  const { rows: spaceRows } = await query(`
    INSERT INTO spaces (tenant_id, workspace_id, name, icon, position)
    VALUES ($1, $2, 'General', '🏠', 1000)
    RETURNING id
  `, [tenantId, workspaceId]);
  const spaceId = spaceRows[0].id;

  // 2. Create default "Tasks" board
  const { rows: boardRows } = await query(`
    INSERT INTO boards (tenant_id, space_id, name, is_default, default_view_type, created_by, position)
    VALUES ($1, $2, 'Tasks', true, 'kanban', $3, 1000)
    RETURNING id
  `, [tenantId, spaceId, actorId]);
  const boardId = boardRows[0].id;

  // 3. Seed statuses
  const statuses = [
    { name: 'To Do',       category: 'not_started', color: '#64748b', position: 1000 },
    { name: 'In Progress', category: 'active',      color: '#6366f1', position: 2000 },
    { name: 'Done',        category: 'done',        color: '#10b981', position: 3000 },
  ];
  const statusMap: Record<string, string> = {};
  for (const s of statuses) {
    const { rows } = await query(`
      INSERT INTO board_statuses (tenant_id, board_id, name, category, color, position)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id
    `, [tenantId, boardId, s.name, s.category, s.color, s.position]);
    statusMap[s.name === 'To Do' ? 'todo' : s.name === 'In Progress' ? 'in_progress' : 'done'] = rows[0].id;
  }

  // 4. Create default group
  const { rows: groupRows } = await query(`
    INSERT INTO board_groups (tenant_id, board_id, name, position)
    VALUES ($1, $2, 'Tasks', 1000)
    RETURNING id
  `, [tenantId, boardId]);
  const groupId = groupRows[0].id;

  // 5. Seed default views
  await query(`
    INSERT INTO board_views (tenant_id, board_id, name, view_type, is_default, position)
    VALUES ($1, $2, 'Board', 'kanban', true, 1000),
           ($1, $2, 'Table', 'table', false, 2000)
  `, [tenantId, boardId]);

  // 6. Migrate legacy tasks
  const { rows: legacyTasks } = await query(`
    SELECT * FROM tasks
    WHERE tenant_id = $1 AND board_id IS NULL
    ORDER BY created_at ASC
  `, [tenantId]);

  let position = 1000;
  for (const t of legacyTasks) {
    const statusId = statusMap[t.status] || statusMap['todo'];
    const completedAt = t.status === 'done' ? (t.completed_at || t.updated_at) : null;

    await query(`
      UPDATE tasks
      SET board_id = $1,
          group_id = $2,
          status_id = $3,
          position = $4,
          created_by_v2 = $5,
          completed_at = $6,
          updated_at = NOW()
      WHERE id = $7 AND tenant_id = $8
    `, [boardId, groupId, statusId, position, t.created_by, completedAt, t.id, tenantId]);

    // Migrate single assignee → task_assignees
    if (t.assignee_id) {
      await query(`
        INSERT INTO task_assignees (task_id, user_id, tenant_id)
        VALUES ($1, $2, $3)
        ON CONFLICT DO NOTHING
      `, [t.id, t.assignee_id, tenantId]);
    }

    position += 1000;
  }

  await logAuditEvent(
    tenantId, actorId, 'board.created', 'board', boardId,
    { name: 'Tasks', migrated_tasks: legacyTasks.length, is_default: true }
  );

  return { migrated: legacyTasks.length, boardId };
}
