import { query } from '../../database/db';

export async function ensurePMTables(): Promise<void> {
  // Spaces
  await query(`
    CREATE TABLE IF NOT EXISTS spaces (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      workspace_id UUID NOT NULL,
      name TEXT NOT NULL,
      icon TEXT,
      color TEXT,
      is_private BOOLEAN NOT NULL DEFAULT false,
      position DOUBLE PRECISION NOT NULL DEFAULT 1000,
      archived_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS space_members (
      space_id UUID NOT NULL,
      user_id UUID NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      PRIMARY KEY (space_id, user_id)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS folders (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      space_id UUID NOT NULL,
      name TEXT NOT NULL,
      position DOUBLE PRECISION NOT NULL DEFAULT 1000,
      archived_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Boards
  await query(`
    CREATE TABLE IF NOT EXISTS boards (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      space_id UUID NOT NULL,
      folder_id UUID,
      name TEXT NOT NULL,
      description TEXT,
      icon TEXT,
      is_private BOOLEAN NOT NULL DEFAULT false,
      default_view_type TEXT NOT NULL DEFAULT 'table',
      sprints_enabled BOOLEAN NOT NULL DEFAULT false,
      is_default BOOLEAN NOT NULL DEFAULT false,
      settings JSONB NOT NULL DEFAULT '{}',
      position DOUBLE PRECISION NOT NULL DEFAULT 1000,
      created_by UUID,
      archived_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS board_members (
      board_id UUID NOT NULL,
      user_id UUID NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      PRIMARY KEY (board_id, user_id)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS board_statuses (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      board_id UUID NOT NULL,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#6366f1',
      category TEXT NOT NULL DEFAULT 'active'
        CHECK (category IN ('not_started','active','done','closed')),
      position DOUBLE PRECISION NOT NULL DEFAULT 1000,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_board_statuses_name
      ON board_statuses (board_id, name)
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS board_groups (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      board_id UUID NOT NULL,
      name TEXT NOT NULL,
      color TEXT,
      is_collapsed BOOLEAN NOT NULL DEFAULT false,
      position DOUBLE PRECISION NOT NULL DEFAULT 1000,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Tasks v2 — additive columns on existing tasks table
  const alterCols = [
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS board_id UUID`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS group_id UUID`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS status_id UUID`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS parent_task_id UUID`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS sprint_id UUID`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS start_date TIMESTAMPTZ`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS time_estimate_minutes INTEGER`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS sprint_points NUMERIC(6,2)`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS is_milestone BOOLEAN NOT NULL DEFAULT false`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS recurrence JSONB`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS position DOUBLE PRECISION NOT NULL DEFAULT 1000`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS created_by_v2 UUID`,
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ`,
  ];
  for (const sql of alterCols) {
    await query(sql).catch(() => {}); // ignore if column already exists
  }

  await query(`
    CREATE TABLE IF NOT EXISTS task_assignees (
      task_id UUID NOT NULL,
      user_id UUID NOT NULL,
      tenant_id UUID NOT NULL,
      PRIMARY KEY (task_id, user_id)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS task_watchers (
      task_id UUID NOT NULL,
      user_id UUID NOT NULL,
      tenant_id UUID NOT NULL,
      PRIMARY KEY (task_id, user_id)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS checklist_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      task_id UUID NOT NULL,
      content TEXT NOT NULL,
      is_done BOOLEAN NOT NULL DEFAULT false,
      assignee_id UUID,
      position DOUBLE PRECISION NOT NULL DEFAULT 1000,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS task_dependencies (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      predecessor_id UUID NOT NULL,
      successor_id UUID NOT NULL,
      dep_type TEXT NOT NULL DEFAULT 'blocks'
        CHECK (dep_type IN ('blocks','related','duplicates')),
      created_by UUID,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_task_deps_unique
      ON task_dependencies (predecessor_id, successor_id, dep_type)
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS tags (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      workspace_id UUID NOT NULL,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#8b5cf6',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_tags_workspace_name
      ON tags (workspace_id, name)
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS task_tags (
      task_id UUID NOT NULL,
      tag_id UUID NOT NULL,
      PRIMARY KEY (task_id, tag_id)
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS task_comments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      task_id UUID NOT NULL,
      author_id UUID NOT NULL,
      content TEXT NOT NULL,
      is_resolved BOOLEAN NOT NULL DEFAULT false,
      assigned_to UUID,
      edited_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS task_activity (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      task_id UUID NOT NULL,
      actor_id UUID,
      action TEXT NOT NULL,
      details JSONB NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Custom fields
  await query(`
    CREATE TABLE IF NOT EXISTS custom_fields (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      scope_type TEXT NOT NULL CHECK (scope_type IN ('board','space')),
      scope_id UUID NOT NULL,
      name TEXT NOT NULL,
      field_type TEXT NOT NULL CHECK (field_type IN (
        'text','long_text','number','currency','dropdown','labels','date',
        'person','checkbox','rating','progress','url','email','phone',
        'formula','relationship'
      )),
      config JSONB NOT NULL DEFAULT '{}',
      is_required BOOLEAN NOT NULL DEFAULT false,
      position DOUBLE PRECISION NOT NULL DEFAULT 1000,
      created_by UUID,
      archived_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS field_values (
      task_id UUID NOT NULL,
      field_id UUID NOT NULL,
      tenant_id UUID NOT NULL,
      value JSONB,
      updated_by UUID,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (task_id, field_id)
    )
  `);

  // Views
  await query(`
    CREATE TABLE IF NOT EXISTS board_views (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      board_id UUID NOT NULL,
      name TEXT NOT NULL,
      view_type TEXT NOT NULL CHECK (view_type IN
        ('table','kanban','calendar','timeline','workload','chart','form')),
      owner_id UUID,
      is_default BOOLEAN NOT NULL DEFAULT false,
      config JSONB NOT NULL DEFAULT '{}',
      position DOUBLE PRECISION NOT NULL DEFAULT 1000,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Sprints
  await query(`
    CREATE TABLE IF NOT EXISTS sprints (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      board_id UUID NOT NULL,
      name TEXT NOT NULL,
      goal TEXT,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      status TEXT NOT NULL DEFAULT 'planned'
        CHECK (status IN ('planned','active','completed')),
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Time tracking
  await query(`
    CREATE TABLE IF NOT EXISTS time_entries (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      task_id UUID NOT NULL,
      user_id UUID NOT NULL,
      description TEXT,
      started_at TIMESTAMPTZ NOT NULL,
      ended_at TIMESTAMPTZ,
      duration_seconds INTEGER,
      is_manual BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Additional task columns for Phase 2
  const phase2Cols = [
    `ALTER TABLE tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ`,
  ];
  for (const sql of phase2Cols) {
    await query(sql).catch(() => {});
  }

  // Indexes
  await query(`CREATE INDEX IF NOT EXISTS idx_tasks_board ON tasks (board_id, archived_at)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_tasks_status_id ON tasks (status_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_tasks_parent ON tasks (parent_task_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_tasks_due_pm ON tasks (tenant_id, due_date) WHERE archived_at IS NULL`);
  await query(`CREATE INDEX IF NOT EXISTS idx_task_assignees_user ON task_assignees (user_id, tenant_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_field_values_field ON field_values (field_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_activity_task ON task_activity (task_id, created_at DESC)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_comments_task ON task_comments (task_id, created_at)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_boards_space ON boards (space_id, archived_at)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_spaces_workspace ON spaces (workspace_id, archived_at)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_time_entries_task ON time_entries (task_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_time_entries_running ON time_entries (user_id) WHERE ended_at IS NULL`);
  await query(`CREATE INDEX IF NOT EXISTS idx_sprints_board ON sprints (board_id, status)`);

  // Forms
  await query(`
    CREATE TABLE IF NOT EXISTS forms (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      board_id UUID NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      slug TEXT NOT NULL UNIQUE,
      is_active BOOLEAN NOT NULL DEFAULT true,
      config JSONB NOT NULL DEFAULT '{}',
      created_by UUID,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS form_submissions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      form_id UUID NOT NULL,
      task_id UUID,
      payload JSONB NOT NULL,
      submitter_meta JSONB NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await query(`
    CREATE TABLE IF NOT EXISTS board_templates (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL,
      workspace_id UUID NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      snapshot JSONB NOT NULL,
      is_global BOOLEAN NOT NULL DEFAULT false,
      created_by UUID,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await query(`CREATE INDEX IF NOT EXISTS idx_forms_board ON forms (board_id, tenant_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_form_subs_form ON form_submissions (form_id, created_at DESC)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_board_templates_workspace ON board_templates (workspace_id, tenant_id)`);

  // Phase 4: Dashboards
  await query(`
    CREATE TABLE IF NOT EXISTS dashboards (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL, workspace_id UUID NOT NULL,
      name TEXT NOT NULL, description TEXT, is_private BOOLEAN DEFAULT false,
      layout JSONB NOT NULL DEFAULT '[]',
      created_by UUID, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS dashboard_widgets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL, dashboard_id UUID NOT NULL,
      widget_type TEXT NOT NULL CHECK (widget_type IN (
        'task_counter','status_chart','assignee_chart','priority_chart',
        'burndown','velocity','time_logged','overdue_list','recent_activity',
        'goal_progress','completion_trend'
      )),
      title TEXT NOT NULL,
      config JSONB NOT NULL DEFAULT '{}',
      position JSONB NOT NULL DEFAULT '{"x":0,"y":0,"w":4,"h":3}',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Phase 4: Goals
  await query(`
    CREATE TABLE IF NOT EXISTS goals (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL, workspace_id UUID NOT NULL,
      title TEXT NOT NULL, description TEXT,
      owner_id UUID, due_date DATE,
      status TEXT NOT NULL DEFAULT 'on_track' CHECK (status IN ('on_track','at_risk','off_track','completed')),
      position DOUBLE PRECISION NOT NULL DEFAULT 1000,
      created_by UUID, created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS goal_targets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL, goal_id UUID NOT NULL,
      title TEXT NOT NULL,
      target_type TEXT NOT NULL CHECK (target_type IN ('number','percentage','boolean','task_completion')),
      start_value NUMERIC DEFAULT 0, target_value NUMERIC NOT NULL, current_value NUMERIC DEFAULT 0,
      board_id UUID, status_category TEXT,
      unit TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Phase 4: Task embeddings (semantic search)
  await query(`
    CREATE TABLE IF NOT EXISTS task_embeddings (
      task_id UUID PRIMARY KEY,
      tenant_id UUID NOT NULL,
      embedding vector(1536),
      content_hash TEXT,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `).catch(() => {}); // ignore if pgvector not available
  await query(`CREATE INDEX IF NOT EXISTS idx_task_embeddings_tenant ON task_embeddings (tenant_id)`).catch(() => {});

  await query(`CREATE INDEX IF NOT EXISTS idx_dashboards_workspace ON dashboards (workspace_id, tenant_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_dashboard_widgets_dashboard ON dashboard_widgets (dashboard_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_goals_workspace ON goals (workspace_id, tenant_id)`);
  await query(`CREATE INDEX IF NOT EXISTS idx_goal_targets_goal ON goal_targets (goal_id)`);

  // Extend automations table for PM v2
  const automationAlters = [
    `ALTER TABLE automations ADD COLUMN IF NOT EXISTS conditions JSONB NOT NULL DEFAULT '[]'`,
    `ALTER TABLE automations ADD COLUMN IF NOT EXISTS scope_board_id UUID`,
    `ALTER TABLE automations ADD COLUMN IF NOT EXISTS trigger_config JSONB NOT NULL DEFAULT '{}'`,
    `ALTER TABLE automations ADD COLUMN IF NOT EXISTS action_config JSONB NOT NULL DEFAULT '{}'`,
    `ALTER TABLE automations ADD COLUMN IF NOT EXISTS run_count INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE automations ADD COLUMN IF NOT EXISTS last_run_at TIMESTAMPTZ`,
  ];
  for (const sql of automationAlters) {
    await query(sql).catch(() => {});
  }
}
