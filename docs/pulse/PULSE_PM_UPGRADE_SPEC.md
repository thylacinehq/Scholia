# Pulse Work Management Upgrade — Technical Specification

**Document:** Product Upgrade Spec — "Pulse Projects" (Monday.com + ClickUp feature parity)
**Version:** 1.0
**Date:** June 10, 2026
**Audience:** Claude (implementation agent) + engineering reviewers
**Baseline:** Pulse Product Document v1.1 (all 11 phases complete)

---

## 0. Instructions to the Implementing Agent (Claude)

Read this section first. It defines how to work inside the existing Pulse codebase.

1. **Follow existing conventions.** New backend code goes in `backend/src/modules/<feature>/` as route modules, mirroring the structure of `tasks/`, `automations/`, `analytics/`. Use the existing patterns: Zod schemas for request validation, the shared response helpers in `utils/`, the auth + tenant middleware, and the existing DB pool in `database/`.
2. **Multi-tenancy is non-negotiable.** Every new table gets a `tenant_id UUID NOT NULL` column and every query filters on it. Follow the pattern used by `messages` and `channels`.
3. **Real-time via the existing WebSocket server.** Do not introduce Socket.IO or a second realtime channel. Add new event types to `websocket/` handlers and broadcast through the existing tenant-scoped fan-out (Redis pub/sub if multi-instance support exists; otherwise the in-process broadcaster).
4. **Reuse the AI layer.** All AI features must go through the existing multi-provider utility in `utils/` (OpenAI / Gemini / Anthropic with priority routing + fallback). Never call a provider SDK directly from a feature module.
5. **Update Swagger.** Every new endpoint must be added to the OpenAPI 3.0.3 spec in `swagger/` with request/response schemas, grouped under new tags: `Projects`, `Boards`, `Tasks v2`, `Views`, `Forms`, `Dashboards`, `Goals`, `Time Tracking`, `Sprints`.
6. **Migrations are additive and idempotent.** Follow the existing "ensure on startup" pattern (like the embeddings table init) OR add numbered migration files if a migration runner exists — inspect `backend/src/database/` first and match what is there. Never drop the legacy `tasks` columns until the data migration (§13) has run and been verified.
7. **Frontend conventions.** React 18 + Zustand + Tailwind + the existing `pulse-*` / `dark-*` color scales. New stores in `frontend/src/stores/`, components under `frontend/src/components/projects/`. Use existing primitives (modals, EmojiPicker, member pickers) rather than rebuilding them. No new heavyweight UI libraries — the Gantt and Table views are built in-house per §12. Allowed new deps: `@tanstack/react-virtual` (list virtualization), `date-fns` (if not already present).
8. **Ship in phases.** Implement in the order defined in §14. Each phase must leave the app fully working (build passes, legacy redirects intact, no dead UI).
9. **When ambiguous, prefer ClickUp's data semantics and Monday's UI presentation.** That is the deliberate design stance of this document.

---

## 1. Executive Summary

Pulse currently ships a minimal task module (fixed 3-status Kanban, single assignee, due date, priority, message-to-task). This upgrade replaces it with a full work-management suite — **Pulse Projects** — providing functional parity with the core of Monday.com and ClickUp:

- **Structure:** Spaces → Folders → Boards → Groups → Tasks → Subtasks → Checklists
- **Custom fields** (15 types incl. formula and relationship) and **custom status pipelines**
- **Seven views** over the same data: Table, Kanban, Calendar, Timeline (Gantt), Workload, Chart, Form — plus a cross-board **My Work** view
- **Planning:** dependencies, milestones, recurring tasks, sprints, time estimates + time tracking
- **Workflow:** an expanded automation engine (task triggers/conditions/actions), public forms that create tasks, board & task templates
- **Insight:** widget-based dashboards, Goals/OKRs with measurable targets
- **AI (differentiator):** task breakdown, natural-language task creation from chat, AI standups/sprint reports, AI field autofill — all on the existing multi-provider AI system

**Strategic decision (approved):** the legacy Tasks module is **replaced, not duplicated**. Existing tasks migrate into a default board per workspace; `/app/tasks` redirects to it. Message-to-task, the Kanban board, and the `create_task` automation action all carry forward onto the new model.

The unique selling point after this upgrade: **the only self-hosted platform where chat (Slack-class) and work management (Monday/ClickUp-class) are one product**, with messages, tasks, automations, search, and AI sharing a single data plane.

---

## 2. Scope

### In scope
| Cluster | Features |
|---|---|
| Structure | Spaces, folders, boards, groups, custom statuses, task hierarchy (subtasks, checklists), tags, multiple assignees, watchers |
| Custom fields | 15 field types, per-board/per-space scope, formula fields, relationship fields, field permissions (admin-managed) |
| Views | Table, Kanban, Calendar, Timeline/Gantt, Workload, Chart, Form view; saved personal + shared views; My Work |
| Planning | Dependencies, milestones, recurring tasks, start dates, time estimates, time tracking, sprints with points |
| Workflow | Automation engine v2 (task domain), forms → tasks, templates |
| Insight | Dashboards + widgets, Goals/OKRs, board export, sprint reports |
| AI | Task breakdown, NL task creation, standup/sprint summaries, field autofill, chat→task suggestions |
| Platform | Search integration (keyword + semantic), notifications, audit, RBAC, WebSocket events, Swagger |

### Out of scope (future)
Whiteboards/mind maps, native docs editor (Monday Docs/ClickUp Docs class — tracked as a follow-up project), portfolio management across workspaces, external guest portals for boards, mobile push notifications, billing/plan gating of PM features.

---

## 3. Domain Model

```
Tenant (existing)
└── Workspace (existing)
    └── Space                      ← top-level PM container (e.g., "Engineering", "Marketing")
        ├── Folder (optional)      ← grouping of boards (e.g., "Q3 Campaigns")
        └── Board                  ← the unit of work management (≈ ClickUp List / Monday Board)
            ├── BoardStatus[]      ← custom status pipeline (ordered, colored, categorized)
            ├── Group[]            ← horizontal sections within a board (Monday groups)
            ├── CustomField[]      ← board-scoped fields (space-scoped fields inherited)
            ├── View[]             ← saved configurations (table/kanban/calendar/…)
            ├── Sprint[]           ← optional, if sprints enabled on the board
            └── Task
                ├── Subtask (Task with parent_task_id)
                ├── ChecklistItem[]
                ├── FieldValue[]   ← one per custom field
                ├── Assignee[] / Watcher[]
                ├── Comment[] / Activity[]
                ├── Dependency[]   ← blocks / blocked-by / related
                ├── TimeEntry[]
                └── Tag[]
Workspace-level (cross-board):
    Dashboards → Widgets
    Goals → Targets
    Tags (shared pool)
    Forms (attached to a board, publicly submittable)
```

**Key semantics**
- A **board** is the canonical container of tasks (ClickUp's "List"). Groups are display sections; a task belongs to exactly one board and one group.
- **Statuses are per-board** with a `category` (`not_started` | `active` | `done` | `closed`) so cross-board features (My Work, dashboards, goals, workload) can reason about completion without knowing board-specific names.
- **Subtasks are tasks** (`parent_task_id`), max nesting depth **3** (task → subtask → sub-subtask). Checklists are lightweight rows, not tasks.
- **Custom fields** can be scoped to a board or a space (inherited by all boards in the space). Values are stored as JSONB, typed by the field definition.
- **Ordering** everywhere (groups, tasks, statuses, fields, widgets) uses fractional `position DOUBLE PRECISION` with periodic rebalancing (see §15.3).

---

## 4. Database Schema (PostgreSQL)

All tables include `tenant_id UUID NOT NULL`, `created_at TIMESTAMPTZ DEFAULT now()`, `updated_at TIMESTAMPTZ DEFAULT now()` unless noted. FKs cascade as indicated. UUIDs via `uuid_generate_v4()`.

### 4.1 Structure

```sql
CREATE TABLE spaces (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  icon TEXT,                          -- emoji or icon key
  color TEXT,
  is_private BOOLEAN NOT NULL DEFAULT false,
  position DOUBLE PRECISION NOT NULL DEFAULT 1000,
  archived_at TIMESTAMPTZ
);

CREATE TABLE space_members (          -- only used when spaces.is_private
  space_id UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  user_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',          -- 'admin' | 'member' | 'viewer'
  PRIMARY KEY (space_id, user_id)
);

CREATE TABLE folders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  space_id UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position DOUBLE PRECISION NOT NULL DEFAULT 1000,
  archived_at TIMESTAMPTZ
);

CREATE TABLE boards (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  space_id UUID NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  folder_id UUID REFERENCES folders(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  is_private BOOLEAN NOT NULL DEFAULT false,
  default_view_type TEXT NOT NULL DEFAULT 'table',
  sprints_enabled BOOLEAN NOT NULL DEFAULT false,
  is_default BOOLEAN NOT NULL DEFAULT false,     -- the migrated legacy "Tasks" board
  settings JSONB NOT NULL DEFAULT '{}',          -- e.g. { "pointsEnabled": true }
  position DOUBLE PRECISION NOT NULL DEFAULT 1000,
  created_by UUID REFERENCES users(id),
  archived_at TIMESTAMPTZ
);

CREATE TABLE board_members (          -- only used when boards.is_private
  board_id UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  user_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  PRIMARY KEY (board_id, user_id)
);

CREATE TABLE board_statuses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  board_id UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#6366f1',
  category TEXT NOT NULL DEFAULT 'active'
    CHECK (category IN ('not_started','active','done','closed')),
  position DOUBLE PRECISION NOT NULL DEFAULT 1000,
  UNIQUE (board_id, name)
);

CREATE TABLE board_groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  board_id UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT,
  is_collapsed BOOLEAN NOT NULL DEFAULT false,
  position DOUBLE PRECISION NOT NULL DEFAULT 1000
);
```

### 4.2 Tasks (v2)

Strategy: **evolve the existing `tasks` table in place** (additive columns), then migrate data (§13). Legacy columns `status` (text) and `assignee_id` remain until migration verification, then are dropped in a later cleanup migration.

```sql
ALTER TABLE tasks
  ADD COLUMN board_id UUID REFERENCES boards(id) ON DELETE CASCADE,
  ADD COLUMN group_id UUID REFERENCES board_groups(id) ON DELETE SET NULL,
  ADD COLUMN status_id UUID REFERENCES board_statuses(id) ON DELETE SET NULL,
  ADD COLUMN parent_task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
  ADD COLUMN sprint_id UUID,                       -- FK added after sprints table
  ADD COLUMN start_date TIMESTAMPTZ,
  ADD COLUMN time_estimate_minutes INTEGER,
  ADD COLUMN sprint_points NUMERIC(6,2),
  ADD COLUMN is_milestone BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN recurrence JSONB,                     -- §8.4 recurrence rule, null = not recurring
  ADD COLUMN position DOUBLE PRECISION NOT NULL DEFAULT 1000,
  ADD COLUMN completed_at TIMESTAMPTZ,
  ADD COLUMN created_by UUID REFERENCES users(id),
  ADD COLUMN archived_at TIMESTAMPTZ;

CREATE TABLE task_assignees (
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL,
  PRIMARY KEY (task_id, user_id)
);

CREATE TABLE task_watchers (
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL,
  PRIMARY KEY (task_id, user_id)
);

CREATE TABLE checklist_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  is_done BOOLEAN NOT NULL DEFAULT false,
  assignee_id UUID REFERENCES users(id),
  position DOUBLE PRECISION NOT NULL DEFAULT 1000
);

CREATE TABLE task_dependencies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  predecessor_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, -- "blocks"
  successor_id   UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, -- "is blocked by"
  dep_type TEXT NOT NULL DEFAULT 'blocks'
    CHECK (dep_type IN ('blocks','related','duplicates')),
  created_by UUID REFERENCES users(id),
  UNIQUE (predecessor_id, successor_id, dep_type),
  CHECK (predecessor_id <> successor_id)
);
-- Cycle prevention enforced in application code (graph walk on insert, max depth 200).

CREATE TABLE tags (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#8b5cf6',
  UNIQUE (workspace_id, name)
);

CREATE TABLE task_tags (
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  tag_id  UUID NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, tag_id)
);

CREATE TABLE task_comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id),
  content TEXT NOT NULL,                -- Markdown; rendered with existing marked→hljs→DOMPurify pipeline
  is_resolved BOOLEAN NOT NULL DEFAULT false,
  assigned_to UUID REFERENCES users(id), -- ClickUp "assigned comment"
  edited_at TIMESTAMPTZ
);

CREATE TABLE task_activity (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id),    -- null = automation/system
  action TEXT NOT NULL,                  -- 'created','status_changed','field_changed','assigned', ...
  details JSONB NOT NULL DEFAULT '{}',   -- { field, from, to } etc.
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 4.3 Custom Fields

```sql
CREATE TABLE custom_fields (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  scope_type TEXT NOT NULL CHECK (scope_type IN ('board','space')),
  scope_id UUID NOT NULL,                -- boards.id or spaces.id
  name TEXT NOT NULL,
  field_type TEXT NOT NULL CHECK (field_type IN (
    'text','long_text','number','currency','dropdown','labels','date',
    'person','checkbox','rating','progress','url','email','phone',
    'formula','relationship'
  )),
  config JSONB NOT NULL DEFAULT '{}',
  /* config by type:
     dropdown/labels: { options: [{id, label, color}] }
     currency:        { code: 'USD', precision: 2 }
     rating:          { max: 5 }
     number:          { precision, prefix, suffix }
     formula:         { expression: 'field("Estimate") * 1.2', returnType: 'number' }
     relationship:    { targetBoardId: UUID, allowMultiple: true }
  */
  is_required BOOLEAN NOT NULL DEFAULT false,
  position DOUBLE PRECISION NOT NULL DEFAULT 1000,
  created_by UUID REFERENCES users(id),
  archived_at TIMESTAMPTZ
);

CREATE TABLE field_values (
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  field_id UUID NOT NULL REFERENCES custom_fields(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL,
  value JSONB,            -- typed by field: "text", 42, {"optionId":...}, ["uuid",...], "2026-06-10", ...
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (task_id, field_id)
);
```

**Formula fields** are computed server-side at read time (never stored). Implement a small safe expression evaluator (whitelisted functions: `field()`, arithmetic, `if`, `concat`, `daysBetween`, `round`, `sum` over subtasks). **Do not** use `eval` or a general JS sandbox. **Relationship fields** store arrays of task UUIDs; resolve titles in the API layer with a batched lookup.

### 4.4 Views, Sprints, Time

```sql
CREATE TABLE board_views (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  board_id UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  view_type TEXT NOT NULL CHECK (view_type IN
    ('table','kanban','calendar','timeline','workload','chart','form')),
  owner_id UUID REFERENCES users(id),    -- null = shared/board-level view
  is_default BOOLEAN NOT NULL DEFAULT false,
  config JSONB NOT NULL DEFAULT '{}',
  /* config: { filters: [{field, op, value}], sorts: [{field, dir}],
               groupBy: 'status'|'assignee'|'group'|fieldId,
               visibleFields: [...], colorBy, calendarDateField, timelineZoom } */
  position DOUBLE PRECISION NOT NULL DEFAULT 1000
);

CREATE TABLE sprints (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  board_id UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  goal TEXT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','completed')),
  completed_at TIMESTAMPTZ
);
ALTER TABLE tasks ADD CONSTRAINT fk_tasks_sprint
  FOREIGN KEY (sprint_id) REFERENCES sprints(id) ON DELETE SET NULL;

CREATE TABLE time_entries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  description TEXT,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,                  -- null = timer currently running
  duration_seconds INTEGER,              -- computed on stop; manual entries set directly
  is_manual BOOLEAN NOT NULL DEFAULT false
);
-- Constraint in app code: max one running timer (ended_at IS NULL) per user per tenant.
```

### 4.5 Forms, Dashboards, Goals, Templates

```sql
CREATE TABLE forms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  board_id UUID NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  slug TEXT NOT NULL UNIQUE,             -- 24-byte base64url token for the public URL
  is_active BOOLEAN NOT NULL DEFAULT true,
  config JSONB NOT NULL DEFAULT '{}',
  /* config: { questions: [{ id, label, required, mapsTo: 'title'|'description'|fieldId,
                             inputType }], submitLabel, successMessage,
               defaults: { groupId, statusId, assigneeIds, tagIds } } */
  created_by UUID REFERENCES users(id)
);

CREATE TABLE form_submissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  form_id UUID NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
  task_id UUID REFERENCES tasks(id) ON DELETE SET NULL,
  payload JSONB NOT NULL,
  submitter_meta JSONB NOT NULL DEFAULT '{}',   -- ip hash, user agent; no PII beyond form answers
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE dashboards (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_private BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES users(id)
);

CREATE TABLE dashboard_widgets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  dashboard_id UUID NOT NULL REFERENCES dashboards(id) ON DELETE CASCADE,
  widget_type TEXT NOT NULL CHECK (widget_type IN (
    'counter','bar_chart','pie_chart','line_chart','workload',
    'overdue_list','upcoming_list','burndown','time_logged','goal_progress','text'
  )),
  title TEXT,
  config JSONB NOT NULL DEFAULT '{}',
  /* config: { source: { boardIds|spaceIds|all }, filters: [...],
               metric: 'count'|'sum'|'avg', metricField, groupBy, dateRange,
               sprintId (burndown), goalId (goal_progress) } */
  layout JSONB NOT NULL DEFAULT '{}'     -- { x, y, w, h } on a 12-column grid
);

CREATE TABLE goals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  owner_id UUID REFERENCES users(id),
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'on_track'
    CHECK (status IN ('on_track','at_risk','off_track','completed','archived')),
  created_by UUID REFERENCES users(id)
);

CREATE TABLE goal_targets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  goal_id UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('number','currency','percentage','boolean','task')),
  start_value NUMERIC NOT NULL DEFAULT 0,
  target_value NUMERIC NOT NULL DEFAULT 100,
  current_value NUMERIC NOT NULL DEFAULT 0,    -- manual for number types; computed for 'task'
  task_filter JSONB,                            -- for 'task': { boardIds, filters } → % of matching tasks done
  position DOUBLE PRECISION NOT NULL DEFAULT 1000
);

CREATE TABLE board_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id UUID NOT NULL,
  workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  snapshot JSONB NOT NULL,   -- statuses, groups, fields, views, automations, sample tasks
  created_by UUID REFERENCES users(id)
);
```

### 4.6 Search embeddings

```sql
CREATE TABLE task_embeddings (
  task_id UUID PRIMARY KEY REFERENCES tasks(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL,
  embedding vector(1536),
  model_used TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_task_embeddings_hnsw ON task_embeddings
  USING hnsw (embedding vector_cosine_ops);
```

### 4.7 Indexes

```sql
CREATE INDEX idx_tasks_board       ON tasks (board_id, archived_at);
CREATE INDEX idx_tasks_status      ON tasks (status_id);
CREATE INDEX idx_tasks_parent      ON tasks (parent_task_id);
CREATE INDEX idx_tasks_sprint      ON tasks (sprint_id);
CREATE INDEX idx_tasks_due         ON tasks (tenant_id, due_date) WHERE archived_at IS NULL;
CREATE INDEX idx_task_assignees_u  ON task_assignees (user_id, tenant_id);
CREATE INDEX idx_field_values_f    ON field_values (field_id);
CREATE INDEX idx_activity_task     ON task_activity (task_id, created_at DESC);
CREATE INDEX idx_time_entries_task ON time_entries (task_id);
CREATE INDEX idx_time_entries_run  ON time_entries (user_id) WHERE ended_at IS NULL;
CREATE INDEX idx_comments_task     ON task_comments (task_id, created_at);
CREATE INDEX idx_boards_space      ON boards (space_id, archived_at);
```

---

## 5. API Design (REST, `/api`)

All endpoints require Bearer auth + tenant scoping (existing middleware) unless marked public. Validation via Zod. Pagination: `?limit=&cursor=` (cursor = `position` or `created_at` keyset). Responses use existing helpers.

### 5.1 Structure

| Method & Path | Description |
|---|---|
| `GET /spaces` | List spaces (with folders + boards tree, member-visible only) |
| `POST /spaces` · `PATCH /spaces/:id` · `DELETE /spaces/:id` | CRUD (delete = archive) |
| `POST /spaces/:id/members` · `DELETE /spaces/:id/members/:userId` | Private space membership |
| `POST /folders` · `PATCH /folders/:id` · `DELETE /folders/:id` | Folder CRUD |
| `GET /boards/:id` | Board detail: statuses, groups, fields, views, member info |
| `POST /boards` | Create board (optionally `templateId`) — seeds default statuses & a default table+kanban view |
| `PATCH /boards/:id` · `DELETE /boards/:id` | Update / archive |
| `POST /boards/:id/duplicate` | Duplicate structure (+`withTasks` flag) |
| `GET /boards/:id/export?format=json|csv` | Export tasks incl. field values |
| `POST/PATCH/DELETE /boards/:id/statuses(/:statusId)` | Status pipeline management (deleting a status requires `reassignTo`) |
| `POST/PATCH/DELETE /boards/:id/groups(/:groupId)` | Group management |

### 5.2 Custom fields

| Method & Path | Description |
|---|---|
| `GET /boards/:id/fields` | Effective fields (board + inherited space fields) |
| `POST /fields` | Create (scope_type, scope_id, type, config) — admin or board admin |
| `PATCH /fields/:id` · `DELETE /fields/:id` | Update config / archive (values retained) |
| `PUT /tasks/:id/fields/:fieldId` | Set a value `{ value }` (validated against field type) |

### 5.3 Tasks v2

| Method & Path | Description |
|---|---|
| `GET /boards/:id/tasks` | Query: `view` config inline or `viewId`; returns tasks + field values + assignees + counts (subtasks, comments, checklist done/total). Supports `groupBy`, filters, sorts, cursor pagination (default 200/page) |
| `POST /tasks` | Create `{ boardId, groupId?, title, statusId?, parentTaskId?, ... }` |
| `GET /tasks/:id` | Full detail: values, assignees, watchers, deps (resolved), checklist, tags, time totals, sprint |
| `PATCH /tasks/:id` | Partial update (title, desc, status, dates, estimate, points, milestone, recurrence) |
| `POST /tasks/:id/move` | `{ boardId?, groupId?, position }` — cross-board move remaps status by category & drops unmapped field values (warning returned) |
| `DELETE /tasks/:id` | Archive (restore via `POST /tasks/:id/restore`) |
| `PUT /tasks/:id/assignees` | Replace assignee set `{ userIds: [] }` |
| `POST/DELETE /tasks/:id/watchers/:userId` | Watch/unwatch |
| `POST/PATCH/DELETE /tasks/:id/checklist(/:itemId)` | Checklist CRUD |
| `POST /tasks/:id/dependencies` | `{ targetTaskId, depType, direction }` (cycle-checked) |
| `DELETE /dependencies/:id` | Remove dependency |
| `POST/PATCH/DELETE /tasks/:id/comments(/:commentId)` | Comments (mentions → notifications) |
| `GET /tasks/:id/activity` | Paginated activity log |
| `PUT /tasks/:id/tags` | Replace tag set |
| `POST /tasks/bulk` | Bulk ops: `{ taskIds, op: 'status'|'assign'|'move'|'tag'|'archive', payload }` (max 100) |
| `GET /my-work` | Cross-board tasks for current user, grouped by `date|board|priority|status`; includes assigned comments and watched-task updates |

### 5.4 Views, sprints, time

| Method & Path | Description |
|---|---|
| `GET/POST /boards/:id/views` · `PATCH/DELETE /views/:id` | Saved views; `ownerId=null` = shared (admin only) |
| `GET/POST /boards/:id/sprints` · `PATCH /sprints/:id` | Sprint CRUD |
| `POST /sprints/:id/start` · `POST /sprints/:id/complete` | Complete prompts `{ moveIncompleteTo: 'backlog'|'nextSprintId' }`; returns sprint report data |
| `GET /sprints/:id/burndown` | Daily remaining points/tasks series |
| `POST /time/start` | `{ taskId, description? }` — stops any running timer first |
| `POST /time/stop` | Stops current user's running timer |
| `GET /time/running` | Current running timer (for the global timer widget) |
| `POST /time/entries` | Manual entry `{ taskId, startedAt, durationSeconds, description }` |
| `GET /tasks/:id/time` · `DELETE /time/entries/:id` | List / delete |
| `GET /time/report` | Query: user, board, date range → grouped totals |

### 5.5 Forms (public submission)

| Method & Path | Auth | Description |
|---|---|---|
| `GET/POST /boards/:id/forms` · `PATCH/DELETE /forms/:id` | Yes | Form CRUD |
| `GET /f/:slug` | **Public** | Form definition for rendering (rate-limited 60/15min/IP) |
| `POST /f/:slug` | **Public** | Submit → creates task, maps answers to fields, fires `form_submitted` automation trigger (rate-limited 10/15min/IP, honeypot field, max 64KB payload) |
| `GET /forms/:id/submissions` | Yes | Submission list |

### 5.6 Dashboards & goals

| Method & Path | Description |
|---|---|
| `GET/POST /dashboards` · `PATCH/DELETE /dashboards/:id` | Dashboard CRUD |
| `POST/PATCH/DELETE /dashboards/:id/widgets(/:widgetId)` | Widget CRUD (incl. layout) |
| `GET /dashboards/:id/data` | Batched: computes all widget datasets in one call (per-widget cache 60s in Redis) |
| `GET/POST /goals` · `PATCH/DELETE /goals/:id` | Goals CRUD |
| `POST/PATCH/DELETE /goals/:id/targets(/:targetId)` | Targets; `PATCH` with `{ currentValue }` for manual update |
| `GET /goals/:id/progress` | Computed progress (task-type targets evaluated live) |

### 5.7 AI

| Method & Path | Description |
|---|---|
| `POST /ai/task-breakdown` | `{ taskId }` or `{ title, description }` → suggested subtasks `[{title, estimateMinutes?}]`; user confirms before creation |
| `POST /ai/parse-task` | `{ text, boardId? }` → structured task draft (title, dueDate, assignees matched by name, priority, tags) |
| `POST /ai/standup` | `{ boardId, since }` → summary: completed / in progress / blocked / overdue, grouped by member |
| `POST /ai/sprint-report` | `{ sprintId }` → narrative sprint report (velocity, carryover, highlights) |
| `POST /ai/field-autofill` | `{ taskId, fieldId }` → suggested value from task context (user confirms) |

AI responses must use the existing provider-priority routing with graceful degradation: if no provider is configured, endpoints return `503 { aiUnavailable: true }` and the UI hides AI affordances (same pattern as semantic search).

---

## 6. WebSocket Events (additions)

Clients subscribe to board rooms: client sends `board.subscribe { boardId }` / `board.unsubscribe`. Server validates visibility, then scopes broadcasts to subscribers (fall back to tenant-wide broadcast with client-side filtering only if room support is impractical — prefer rooms).

| Event | Direction | Payload (summary) |
|---|---|---|
| `task.created` / `task.updated` / `task.deleted` / `task.moved` | S→C | task (with changed fields), boardId, actorId |
| `task.field_changed` | S→C | taskId, fieldId, value, actorId |
| `task.assignees_changed` / `task.watchers_changed` | S→C | taskId, userIds |
| `task.comment_created` / `task.comment_updated` | S→C | comment |
| `task.checklist_changed` | S→C | taskId, items summary |
| `board.updated` / `board.statuses_changed` / `board.groups_changed` / `board.fields_changed` | S→C | board structures |
| `sprint.started` / `sprint.completed` | S→C | sprint |
| `time.started` / `time.stopped` | S→C (user-scoped) | entry |
| `automation.executed` | S→C | automationId, taskId (for toast/debug feed) |

All task mutations from REST handlers must emit the corresponding event after commit. Use optimistic updates client-side (existing pattern from messaging).

---

## 7. Automation Engine v2

Extend the existing `automations` module — same table, new `trigger_type` / `action_type` values, plus a `conditions JSONB` column:

```sql
ALTER TABLE automations
  ADD COLUMN conditions JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN scope_board_id UUID REFERENCES boards(id) ON DELETE CASCADE,
  ADD COLUMN run_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN last_run_at TIMESTAMPTZ;
```

### Triggers (new)
| Trigger | Config | Fired from |
|---|---|---|
| `task_created` | boardId | task create handler + form submission |
| `task_status_changed` | boardId, fromStatusId?, toStatusId? | status update |
| `task_assigned` | boardId, userId? | assignee change |
| `task_field_changed` | boardId, fieldId, toValue? | field value update |
| `task_moved_to_group` | boardId, groupId | move handler |
| `due_date_arrives` | boardId, offsetMinutes (e.g. -1440 = 1 day before) | scheduler |
| `task_overdue` | boardId | scheduler |
| `recurring_schedule` | cron-lite: every day/week/month at HH:MM | scheduler |
| `form_submitted` | formId | form handler |

### Actions (new)
| Action | Config |
|---|---|
| `set_status` | statusId |
| `set_field` | fieldId, value |
| `assign_user` / `unassign_user` | userId or `{ source: 'creator' }` |
| `move_to_group` | groupId |
| `create_subtask` | titleTemplate |
| `add_tag` / `remove_tag` | tagId |
| `add_comment` | contentTemplate |
| `send_channel_message` | channelId, contentTemplate (bridges PM → chat; templates support `{{task.title}}`, `{{task.url}}`, `{{actor.name}}`, `{{field:Name}}`) |
| `notify_user` | userId or `{ source: 'assignees' }` |
| `create_task` (existing, upgraded) | boardId, titleTemplate, statusId, assignee source |
| `call_webhook` | webhookId (reuses existing webhooks module signing) |

### Conditions
`conditions: [{ subject: 'status'|'priority'|'assignee'|fieldId, op: 'eq'|'neq'|'in'|'gt'|'lt'|'contains'|'is_empty', value }]` — all must pass (AND). UI offers an OR by allowing duplicate automations.

### Execution rules
- Evaluated synchronously-after-commit, executed async (fire-and-forget with error logging to `task_activity` as `automation_failed`).
- **Loop guard:** each automation-initiated mutation carries an execution context with a chain counter; max chain depth **3**, and the same automation cannot fire twice within one chain.
- Scheduler triggers run inside the existing 30-second background processor loop (extend it; don't add a second scheduler). Date triggers are deduplicated via a `last_fired_key` on the automation (e.g. `taskId:date`)— store in Redis with TTL 48h.
- Per-tenant execution budget: 1,000 automation runs/hour (configurable), audit-logged when exceeded.

### Recurrence (`tasks.recurrence`)
```json
{ "freq": "daily|weekly|monthly", "interval": 1, "byWeekday": [1,3,5],
  "byMonthDay": 15, "mode": "on_complete|on_schedule", "endDate": null }
```
- `on_complete` (ClickUp default): when the task reaches a `done`-category status, clone it (resetting status to first `not_started`, shifting dates by the recurrence delta).
- `on_schedule`: the 30s processor materializes the next instance when its start date arrives.
- Clones copy: title, description, field values, assignees, checklist (unchecked), estimate. Activity logs `recurred_from`.

---

## 8. AI Features (detailed)

| Feature | UX entry points | Prompt contract (summary) |
|---|---|---|
| **Task breakdown** | "✨ Break down" button in task detail | Input: title+description+board field names. Output: strict JSON `{ subtasks: [{title, estimateMinutes}] }` (≤10). UI shows checklist of suggestions; user selects → bulk create subtasks |
| **NL task creation** | New slash command `/task buy domain by friday @sara #marketing`; also "Create task with AI" in message context menu (replaces plain message-to-task as the smart default, plain remains) | Output: strict JSON task draft; resolve @names against workspace members, #tags against tags; preview card before creation |
| **AI standup** | Board header "Standup" button; optional daily automation action `post_standup` to a channel | Summarize last 24h activity per member: done / doing / blocked (blocked = has unresolved `blocks` deps or overdue). Cite task titles, never invent |
| **Sprint report** | Auto-offered on sprint complete | Velocity (points done vs committed), carryover list, scope changes (tasks added mid-sprint), 3-bullet narrative |
| **Field autofill** | "✨" affordance on empty AI-enabled fields | Suggest value from task context; always user-confirmed; never auto-writes |
| **Chat→task suggestion** | When a channel message matches actionable patterns AND the user opens the message menu, show "Create task (AI)" prefilled | Reuses `parse-task` endpoint |

Guardrails: temperature low (≤0.3), JSON-mode/structured outputs where the provider supports it, strict Zod parsing of model output with one retry on parse failure, then graceful error. All AI calls audit-logged (`ai.requested`, feature, tokens if available). No AI output is ever written without explicit user confirmation, except channel-posted standups created by an admin-configured automation.

---

## 9. Search Integration

- **Keyword:** extend the existing search module with `type=tasks` — match task title, description, and comments; filters: board, assignee, status category, tag, due range. Add tasks to the global `Cmd+K` results (new "Tasks" section with status chip + board breadcrumb).
- **Semantic:** mirror the message pipeline — fire-and-forget embedding on task create/edit (title + description), stored in `task_embeddings`; admin backfill endpoint `POST /search/backfill-tasks` (batches of 50); same 0.25 similarity threshold and graceful fallback.
- **Relationship-field pickers** and the global search both use the same task search endpoint (`q` + boardId filter) for consistency.

## 10. Notifications Integration

New notification types (existing priority triage applies):

| Type | Trigger | Default priority |
|---|---|---|
| `task_assigned` | added as assignee | urgent |
| `task_comment` | comment on task you're assigned to / watching; assigned comments | urgent (assigned comment) / normal |
| `task_mention` | @mention in a task comment | urgent |
| `task_due_soon` | 24h before due (scheduler) | normal |
| `task_overdue` | due date passed (scheduler, once) | urgent |
| `task_status_changed` | watched task status change | low |
| `form_submission` | board admins, new submission | normal |
| `goal_update` | goal status change (owner + watchers) | low |

All respect quiet hours / focus mode / per-channel-style preferences. Add a per-user "Projects notifications" preference group (all / assigned-only / none) in settings.

## 11. Permissions (RBAC)

| Capability | owner | admin | member | guest |
|---|---|---|---|---|
| Create/manage spaces | ✓ | ✓ | configurable (workspace setting, default ✓ for boards, ✗ for spaces) | ✗ |
| Manage board structure (statuses, groups, fields, shared views, forms, automations) | ✓ | ✓ | board creator or board-admin | ✗ |
| Create/edit tasks, comment, track time | ✓ | ✓ | ✓ | only on boards explicitly shared |
| Bulk operations / export | ✓ | ✓ | ✓ | ✗ |
| Dashboards & goals manage | ✓ | ✓ | own private dashboards | ✗ |
| View workspace audit of PM actions | ✓ | ✓ | ✗ | ✗ |

Private spaces/boards: visibility restricted to `space_members` / `board_members`. Every list endpoint must filter by visibility (write a shared `visibleBoardsFor(userId)` helper and use it everywhere — including search, My Work, dashboards, and automations targeting).

**Audit log additions:** `board.created/archived`, `field.created/changed`, `automation.created/changed`, `form.created`, `sprint.completed`, `task.bulk_op`, `export.requested`, `goal.created`. Use the existing workspace audit module.

---

## 12. Frontend Architecture

### 12.1 Routes
| Route | Page |
|---|---|
| `/app/projects` | Projects home: spaces tree + recent boards + "My Work" shortcut |
| `/app/projects/board/:boardId` | Board shell (view switcher; `?view=<viewId>`) |
| `/app/projects/task/:taskId` | Deep link → opens TaskDetail over the board |
| `/app/my-work` | Cross-board My Work |
| `/app/dashboards` · `/app/dashboards/:id` | Dashboards |
| `/app/goals` | Goals |
| `/app/tasks` | **Redirect** to the workspace default board (Kanban view) |
| `/f/:slug` | Public form page (unauthenticated layout) |

Sidebar: add a collapsible **Projects** section (spaces tree) below channel sections; mobile bottom nav gains a Projects tab (replacing one of the four existing slots — recommend merging Search into the top bar on mobile).

### 12.2 Stores (Zustand)
- `projectStore` — spaces/folders/boards tree, current board structure (statuses, groups, fields, views)
- `taskStore` — normalized task cache per board (`Map<taskId, Task>` + per-view ordered id lists), optimistic mutations, WebSocket reconciliation
- `viewStore` — active view config, unsaved filter state
- `timeStore` — running timer (global), elapsed ticker
- `dashboardStore`, `goalStore`

### 12.3 Component map (`components/projects/`)
```
BoardShell.tsx            header (name, members, sprint chip, Standup ✨, view tabs, + View)
ViewSwitcher.tsx          tabs + view CRUD menu
FilterBar.tsx             filters / sort / group-by / field visibility (writes viewStore)
views/
  TableView.tsx           virtualized rows (@tanstack/react-virtual), inline cell editing,
                          column resize/reorder, group sections, footer aggregates (sum/avg
                          for number fields), bulk-select checkboxes
  KanbanView.tsx          upgrade existing Kanban: columns = statuses (or groupBy field),
                          DnD via existing HTML5 pattern, WIP count per column, swimlanes opt.
  CalendarView.tsx        month/week; tasks on due (or configured date field); drag to reschedule
  TimelineView.tsx        in-house Gantt: SVG bars on a virtualized time grid; drag move/resize
                          updates start/due; dependency arrows (SVG paths); milestone diamonds;
                          zoom day/week/month; today line. No external gantt lib.
  WorkloadView.tsx        rows = members, columns = days/weeks; capacity bars from
                          time_estimate sums vs configurable hrs/day; over-capacity highlight
  ChartView.tsx           single chart from view config (reuse existing chart components)
  FormView.tsx            form builder: question list ↔ field mapping, preview, share URL
TaskDetail/
  TaskDetailPanel.tsx     side panel (desktop) / full screen (mobile): title, description
                          (markdown editor reusing MessageInput core), status & priority pickers,
                          assignees, dates, estimate, points, milestone toggle, recurrence editor
  FieldList.tsx           renders all fields via the field renderer registry
  SubtaskList.tsx / Checklist.tsx / DependencyList.tsx / CommentThread.tsx
  ActivityFeed.tsx / TimePanel.tsx (entries + start/stop)
fields/
  registry.ts             fieldType → { CellRenderer, EditorRenderer, FilterRenderer, format() }
  (one file per type: TextField, NumberField, DropdownField, LabelsField, DateField,
   PersonField, CheckboxField, RatingField, ProgressField, UrlField, CurrencyField,
   FormulaField (read-only), RelationshipField (task picker + chips), …)
automations/              extend existing builder: trigger/condition/action pickers driven by
                          a declarative catalog (so new types are config, not new UI code)
dashboards/
  DashboardGrid.tsx       12-col grid, drag/resize (persist layout), WidgetRenderer registry
goals/GoalsPage.tsx       goal list + target progress bars + manual update modal
TimerWidget.tsx           persistent header chip when a timer runs (elapsed, task link, stop)
MyWork.tsx                grouped sections: Today / Overdue / Upcoming / Unscheduled /
                          Assigned comments — Monday "My Work" semantics
```

### 12.4 UX rules
- Every mutation is optimistic with rollback on error (toast on failure) — same pattern as messaging.
- Inline editing everywhere in Table view (click cell → editor; Esc cancels, Enter commits, Tab moves right).
- Keyboard: `Q` quick-create task in current group, `Cmd+Shift+T` global quick-add (NL input → `/ai/parse-task` when AI available), arrows + Enter navigate Table view.
- Empty states must offer template picker + "Start from chat" (import action items from a channel via AI parse — Phase 4).
- All new UI respects the 6 accent themes and dark palette via existing CSS variables; mobile breakpoints follow §25 of the product doc (Table view collapses to a card list under `md`).

---

## 13. Migration Plan (legacy Tasks → Projects)

Run once per tenant, idempotent (guard on `boards.is_default`):

1. Create space **"General"** (if absent) and board **"Tasks"** (`is_default=true`, kanban default view).
2. Seed statuses: `To Do` (not_started, gray) ← legacy `todo`; `In Progress` (active, blue) ← `in_progress`; `Done` (done, green) ← `done`. Create one group **"Tasks"**.
3. For each legacy task: set `board_id`, `group_id`, `status_id` (mapped), `position` (preserve current ordering), `created_by` (fallback: assignee or workspace owner); copy `assignee_id` → `task_assignees`; set `completed_at=updated_at` for done tasks.
4. Rewire **message-to-task** and the **`create_task` automation action** to require/target a board (default: the default board).
5. Verification query: legacy row count == migrated count per tenant; log a migration report to the platform audit log.
6. **Cleanup migration (separate, later release):** drop `tasks.status`, `tasks.assignee_id` after two stable releases.
7. Frontend: `/app/tasks` route renders a redirect; old Tasks panel component is deleted in Phase 1.

Rollback: additive schema means rollback = feature-flag off (`PROJECTS_ENABLED`) and the legacy UI path restored from the previous release tag; no destructive change occurs before step 6.

---

## 14. Phased Delivery Plan

Each phase is independently shippable. Acceptance criteria are the definition of done.

### Phase 1 — Foundation (structure, fields, core views)
**Build:** schema (§4.1–4.3, 4.7), spaces/folders/boards/groups/statuses CRUD, tasks v2 API, migration (§13), custom fields (all types except formula & relationship), Table + Kanban views, saved views, TaskDetail (description, status, priority, dates, multiple assignees, tags, checklist, comments, activity), board rooms + WebSocket events, notifications (`task_assigned`, `task_comment`, `task_mention`), RBAC + audit, Swagger.
**Accept when:** a workspace member can create a space → board from scratch; add a dropdown + person + date field; see the same tasks in Table and Kanban; inline-edit cells; two browsers see each other's changes live in <1s; legacy tasks appear migrated in the default board and `/app/tasks` redirects; all endpoints validated + documented.

### Phase 2 — Planning (time, structure depth, more views)
**Build:** subtasks (depth 3) + rollup counts, dependencies (+cycle guard), milestones, recurring tasks, start dates, estimates + sprint points, time tracking (timer + manual + report), sprints (CRUD/start/complete/burndown data), Calendar, Timeline/Gantt, Workload views, My Work, `task_due_soon`/`task_overdue` scheduler notifications.
**Accept when:** Gantt drag updates dates with dependency arrows rendered; completing a recurring task spawns the next instance correctly in both modes; one running timer per user enforced; My Work shows correct cross-board grouping including a private board the user belongs to (and excludes one they don't); burndown series matches manual computation on a seeded sprint.

### Phase 3 — Workflow (automations, forms, advanced fields, templates)
**Build:** automation engine v2 (all triggers/conditions/actions, loop guard, scheduler triggers, run stats in UI), forms builder + public pages + submission→task, formula fields (safe evaluator) + relationship fields, board & task templates (save-as + instantiate), bulk operations, board export.
**Accept when:** "when status → Done, post to #releases and set field Released=today" works end-to-end; an unauthenticated form submission creates a correctly field-mapped task and fires `form_submitted`; a formula `field("Estimate")*1.2` renders and re-sorts correctly; automation loop A→B→A halts at depth 3 with an audit entry; rate limits on public form endpoints verified.

### Phase 4 — Insight & AI (dashboards, goals, search, AI suite)
**Build:** dashboards (all widget types, batched data endpoint with Redis cache, grid layout), goals/OKRs (incl. task-type computed targets), task search (keyword + semantic + backfill), all §8 AI features incl. `/task` slash command and AI standup automation action, sprint AI report, "import action items from channel".
**Accept when:** a dashboard mixing counter/bar/burndown/goal widgets loads in one request <1.5s on 10k seeded tasks; a task-type goal target updates when matching tasks complete; semantic task search returns conceptually-related results post-backfill; with zero AI providers configured every ✨ affordance is hidden and endpoints return the standard 503 shape.

---

## 15. Non-Functional Requirements

1. **Performance targets:** board load (200 tasks + values) p95 < 500ms; Table view smooth at 5,000 tasks (virtualized); task mutation round-trip p95 < 250ms; dashboard batched data p95 < 1.5s at 10k tasks.
2. **Query shape:** never N+1 — fetch field values, assignees, and counts with aggregated joins (`jsonb_agg`) or batched `IN` queries per page of tasks.
3. **Ordering:** fractional positions; on insert-between use midpoint; when gap < 1e-6, rebalance the affected group in one transaction (`position = row_number() * 1000`).
4. **Limits (validated, configurable):** 100 boards/space, 50 fields/board, 500 statuses total/board… use: 25 statuses/board, 10 options ≤ dropdown ≤ 100, subtask depth 3, 100 tasks/bulk op, checklist 100 items, automation chain depth 3, 10 widgets/dashboard initial.
5. **Security:** public form endpoints rate-limited + honeypot + payload cap; formula evaluator is a whitelist parser (no eval); relationship/person field values validated against tenant membership; exports audit-logged; all inputs Zod-validated; field `config` JSONB schema-validated per type.
6. **Rate limits:** reuse global limiter; add `/f/:slug` (above) and `/ai/*` at 30 req/15min/user.
7. **Testing:** unit tests for formula evaluator, recurrence engine, dependency cycle guard, automation loop guard, permission helper; integration tests for migration idempotency and each phase's acceptance scenario. These five units are the highest-risk logic — do not skip them.
8. **Telemetry:** extend analytics module with PM metrics (tasks created/completed per day, automation runs, time logged) feeding the existing workspace analytics dashboard.

---

## 16. Open Items (decide during implementation, defaults given)

| Item | Default decision |
|---|---|
| Gantt dependency drag-to-create | Defer to post-Phase 2 polish; create via TaskDetail first |
| Form file-upload question type | Defer (public unauthenticated upload is a security surface; revisit with S3 storage work) |
| Per-field permissions (hide field from members) | Defer; admin-only field *management* is enough for v1 |
| Docs module (Monday Docs / ClickUp Docs) | Separate follow-up spec |
| Board-level guest sharing links | Defer to the security-hardening workstream |

---

## Appendix A — Feature Parity Map

| Capability | Monday.com | ClickUp | Pulse Projects (this spec) |
|---|---|---|---|
| Hierarchy | Workspace→Board→Group | Space→Folder→List→Task | Space→Folder→Board→Group→Task ✓ |
| Custom fields | Columns (~30 types) | 15+ types incl. formula/relationship | 15 types incl. formula/relationship ✓ |
| Custom statuses | Status column labels | Per-list pipelines + categories | Per-board pipelines + categories ✓ |
| Views | Table, Kanban, Calendar, Timeline, Gantt, Workload, Chart | 15+ views | 7 core views + My Work ✓ |
| My Work | ✓ | Home/My Tasks | ✓ |
| Subtasks/checklists | Subitems | Subtasks + checklists | Both ✓ (depth 3) |
| Dependencies | ✓ | ✓ | ✓ with cycle guard |
| Recurring tasks | ✓ | ✓ (on-complete model) | Both modes ✓ |
| Sprints + points + burndown | Via dev product | ✓ | ✓ |
| Time tracking | ✓ | ✓ native | ✓ timer + manual + reports |
| Automations | Recipe-based, condition support | Trigger/condition/action + field-based | ✓ full trigger/condition/action |
| Forms → tasks | WorkForms | Form view | ✓ public forms |
| Dashboards | ✓ widgets | ✓ cards | ✓ 11 widget types |
| Goals/OKRs | Limited | ✓ Goals & Targets | ✓ ClickUp-style targets |
| AI | AI agents/blocks (2026 platform) | Brain / Autopilot agents | ✓ multi-provider: breakdown, NL create, standup, sprint report, autofill |
| Chat-native | ✗ (integrates with Slack) | ClickUp Chat (separate module) | ✓ **native** — same platform as messaging |
| Self-hosted | ✗ | ✗ | ✓ |

---

*End of specification. Implementation begins with Phase 1, §14.*
