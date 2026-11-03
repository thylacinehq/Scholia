// OpenAPI 3.0.3 specification for the Pulse API

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'Pulse API',
    version: '1.0.0',
    description: `
## Pulse — Team Communication Platform API

Pulse is a multi-tenant Slack-competitor platform. This document covers every REST endpoint.

### Authentication
Most endpoints require a **Bearer token** obtained from \`POST /auth/login\`.
Pass it as: \`Authorization: Bearer <token>\`

Access tokens expire in **15 minutes**. Use \`POST /auth/refresh\` to obtain a new one.

### Multi-Tenancy
Every request is scoped to the tenant derived from the authenticated user's JWT. Super-admin
endpoints use a separate token obtained from \`POST /super-admin/auth/login\`.

### Semantic Search
Message search supports \`mode=semantic\` (vector similarity via pgvector) in addition to the
default \`mode=keyword\` (PostgreSQL full-text search). Requires an AI provider to be configured.
    `.trim(),
    contact: { name: 'Pulse Support' },
    license: { name: 'Proprietary' },
  },
  servers: [
    { url: 'http://localhost:9900/api', description: 'Development' },
  ],
  security: [{ bearerAuth: [] }],
  tags: [
    { name: 'Auth',           description: 'User authentication and session management' },
    { name: 'TOTP',           description: 'Two-factor authentication (TOTP/2FA)' },
    { name: 'Workspaces',     description: 'Workspace management and invites' },
    { name: 'Channels',       description: 'Channel CRUD and membership' },
    { name: 'Messages',       description: 'Send, edit, delete, pin, react, forward messages' },
    { name: 'Threads',        description: 'Thread replies and read tracking' },
    { name: 'Reactions',      description: 'Emoji reactions on messages' },
    { name: 'Drafts',         description: 'Auto-saved message drafts' },
    { name: 'Scheduled',      description: 'Schedule messages for future delivery' },
    { name: 'Reminders',      description: 'Time-based message reminders' },
    { name: 'Saved',          description: 'Save / bookmark messages' },
    { name: 'Files',          description: 'File upload, retrieval and management' },
    { name: 'Search',         description: 'Full-text and semantic search' },
    { name: 'Notifications',  description: 'Notification feed and preferences' },
    { name: 'Users',          description: 'User profiles, presence and quiet hours' },
    { name: 'Focus',          description: 'Focus mode sessions and AI catch-up' },
    { name: 'Digest',         description: 'AI-powered morning digest' },
    { name: 'Polls',          description: 'In-channel interactive polls' },
    { name: 'Tasks',          description: 'Task management and Kanban' },
    { name: 'Automations',    description: 'Trigger-action workflow automations' },
    { name: 'Webhooks',       description: 'Outgoing webhooks for external integrations' },
    { name: 'Custom Emojis',  description: 'Workspace-scoped custom emoji' },
    { name: 'Analytics',      description: 'Workspace, channel and user analytics' },
    { name: 'Audit Log',      description: 'Workspace audit trail' },
    { name: 'Health',         description: 'Server health checks' },
    // ── Projects (PM Suite) ──────────────────────────────────────────────────
    { name: 'Projects',       description: 'Spaces and folders for organizing boards' },
    { name: 'Boards',         description: 'Boards with statuses, groups, views and export' },
    { name: 'Tasks v2',       description: 'Full task CRUD with assignees, tags, subtasks, dependencies' },
    { name: 'Views',          description: 'Board views (table, kanban, calendar, timeline, workload, chart, form)' },
    { name: 'Custom Fields',  description: '15 custom field types with per-task values' },
    { name: 'Forms',          description: 'Public form builder and submissions' },
    { name: 'Sprints',        description: 'Sprint CRUD, start/complete, burndown' },
    { name: 'Time Tracking',  description: 'Timer start/stop, manual entries, reports' },
    { name: 'Templates',      description: 'Save and apply board templates' },
    { name: 'Dashboards',     description: 'Widget dashboards with batched data' },
    { name: 'Goals',          description: 'Goals and OKR targets with progress tracking' },
    { name: 'AI — Projects',  description: 'AI-powered task features (breakdown, NL parse, standup, sprint report, field autofill)' },
    // ── Super Admin ──────────────────────────────────────────────────────────
    { name: 'Super Admin — Auth',       description: 'Platform super-admin authentication' },
    { name: 'Super Admin — Tenants',    description: 'Tenant (customer) management' },
    { name: 'Super Admin — AI',         description: 'AI provider configuration' },
    { name: 'Super Admin — Email',      description: 'Platform email settings' },
    { name: 'Super Admin — Analytics',  description: 'Platform-wide analytics' },
    { name: 'Super Admin — Audit',      description: 'Platform audit log' },
    { name: 'Zoom',                     description: 'Zoom OAuth integration — connect account and create instant meetings' },
    { name: 'Jitsi',                    description: 'Jitsi quick-mode integration — instant video calls with no account required' },
    { name: 'Google Meet',              description: 'Google Meet OAuth integration — connect account and create instant meetings' },
  ],

  // ──────────────────────────────────────────────────────────────────────────
  // Reusable components
  // ──────────────────────────────────────────────────────────────────────────
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      superAdminAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Super-admin token' },
    },
    schemas: {
      // ── core models ────────────────────────────────────────────────────────
      User: {
        type: 'object',
        properties: {
          id:              { type: 'string', format: 'uuid' },
          email:           { type: 'string', format: 'email' },
          display_name:    { type: 'string' },
          first_name:      { type: 'string' },
          last_name:       { type: 'string' },
          username:        { type: 'string' },
          avatar_url:      { type: 'string', nullable: true },
          status_text:     { type: 'string', nullable: true },
          status_emoji:    { type: 'string', nullable: true },
          presence:        { type: 'string', enum: ['online', 'away', 'dnd', 'offline'] },
          timezone:        { type: 'string' },
          role:            { type: 'string', enum: ['owner', 'admin', 'member', 'guest'] },
          is_active:       { type: 'boolean' },
          email_verified:  { type: 'boolean' },
          last_active_at:  { type: 'string', format: 'date-time', nullable: true },
          created_at:      { type: 'string', format: 'date-time' },
        },
      },
      Workspace: {
        type: 'object',
        properties: {
          id:          { type: 'string', format: 'uuid' },
          tenant_id:   { type: 'string', format: 'uuid' },
          name:        { type: 'string' },
          slug:        { type: 'string' },
          icon_url:    { type: 'string', nullable: true },
          description: { type: 'string', nullable: true },
          settings:    { type: 'object' },
          created_at:  { type: 'string', format: 'date-time' },
        },
      },
      Channel: {
        type: 'object',
        properties: {
          id:             { type: 'string', format: 'uuid' },
          name:           { type: 'string' },
          description:    { type: 'string', nullable: true },
          topic:          { type: 'string', nullable: true },
          type:           { type: 'string', enum: ['public', 'private', 'dm', 'group_dm'] },
          is_archived:    { type: 'boolean' },
          member_count:   { type: 'integer' },
          unread_count:   { type: 'integer' },
          is_muted:       { type: 'boolean' },
          notification_pref: { type: 'string', enum: ['all', 'mentions', 'nothing', 'smart'] },
          created_at:     { type: 'string', format: 'date-time' },
        },
      },
      Message: {
        type: 'object',
        properties: {
          id:           { type: 'string', format: 'uuid' },
          channel_id:   { type: 'string', format: 'uuid' },
          user_id:      { type: 'string', format: 'uuid' },
          content:      { type: 'string' },
          thread_id:    { type: 'string', format: 'uuid', nullable: true },
          thread_count: { type: 'integer' },
          priority:     { type: 'string', enum: ['urgent', 'normal'] },
          is_edited:    { type: 'boolean' },
          is_deleted:   { type: 'boolean' },
          is_pinned:    { type: 'boolean' },
          metadata:     { type: 'object' },
          display_name: { type: 'string' },
          avatar_url:   { type: 'string', nullable: true },
          reactions:    { type: 'array', items: { $ref: '#/components/schemas/ReactionGroup' }, nullable: true },
          files:        { type: 'array', items: { $ref: '#/components/schemas/File' }, nullable: true },
          created_at:   { type: 'string', format: 'date-time' },
          updated_at:   { type: 'string', format: 'date-time' },
        },
      },
      ReactionGroup: {
        type: 'object',
        properties: {
          emoji: { type: 'string' },
          count: { type: 'integer' },
          users: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                user_id:      { type: 'string', format: 'uuid' },
                display_name: { type: 'string' },
              },
            },
          },
        },
      },
      File: {
        type: 'object',
        properties: {
          id:                { type: 'string', format: 'uuid' },
          filename:          { type: 'string' },
          original_filename: { type: 'string' },
          mime_type:         { type: 'string' },
          size_bytes:        { type: 'integer' },
          storage_url:       { type: 'string' },
          thumbnail_url:     { type: 'string', nullable: true },
          created_at:        { type: 'string', format: 'date-time' },
        },
      },
      Notification: {
        type: 'object',
        properties: {
          id:                { type: 'string', format: 'uuid' },
          type:              { type: 'string', enum: ['mention', 'thread_reply', 'dm', 'reaction', 'channel_activity', 'system'] },
          priority:          { type: 'string', enum: ['urgent', 'direct', 'relevant', 'low'] },
          source_message_id: { type: 'string', format: 'uuid', nullable: true },
          source_channel_id: { type: 'string', format: 'uuid', nullable: true },
          source_user_id:    { type: 'string', format: 'uuid', nullable: true },
          preview:           { type: 'string', nullable: true },
          is_read:           { type: 'boolean' },
          created_at:        { type: 'string', format: 'date-time' },
        },
      },
      Task: {
        type: 'object',
        properties: {
          id:          { type: 'string', format: 'uuid' },
          title:       { type: 'string' },
          description: { type: 'string', nullable: true },
          status:      { type: 'string', enum: ['todo', 'in_progress', 'done'] },
          priority:    { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
          assignee_id: { type: 'string', format: 'uuid', nullable: true },
          due_date:    { type: 'string', format: 'date-time', nullable: true },
          created_at:  { type: 'string', format: 'date-time' },
        },
      },
      Poll: {
        type: 'object',
        properties: {
          id:         { type: 'string', format: 'uuid' },
          question:   { type: 'string' },
          options:    { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, votes: { type: 'integer' }, percentage: { type: 'number' } } } },
          is_closed:  { type: 'boolean' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      Automation: {
        type: 'object',
        properties: {
          id:               { type: 'string', format: 'uuid' },
          name:             { type: 'string' },
          trigger_type:     { type: 'string', enum: ['message_contains', 'message_in_channel', 'user_joins_channel', 'reaction_added'] },
          trigger_config:   { type: 'object' },
          action_type:      { type: 'string', enum: ['send_message', 'notify_channel', 'create_task'] },
          action_config:    { type: 'object' },
          is_active:        { type: 'boolean' },
          created_at:       { type: 'string', format: 'date-time' },
        },
      },
      Webhook: {
        type: 'object',
        properties: {
          id:         { type: 'string', format: 'uuid' },
          name:       { type: 'string' },
          url:        { type: 'string', format: 'uri' },
          events:     { type: 'array', items: { type: 'string' } },
          is_active:  { type: 'boolean' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      InviteLink: {
        type: 'object',
        properties: {
          id:        { type: 'string', format: 'uuid' },
          token:     { type: 'string' },
          label:     { type: 'string' },
          expires_at: { type: 'string', format: 'date-time', nullable: true },
          max_uses:  { type: 'integer', nullable: true },
          use_count: { type: 'integer' },
          is_active: { type: 'boolean' },
          created_at:{ type: 'string', format: 'date-time' },
        },
      },
      Tenant: {
        type: 'object',
        properties: {
          id:                { type: 'string', format: 'uuid' },
          organisation_name: { type: 'string' },
          slug:              { type: 'string' },
          organisation_email:{ type: 'string', format: 'email' },
          plan:              { type: 'string', enum: ['free', 'starter', 'pro', 'business', 'enterprise'] },
          status:            { type: 'string', enum: ['active', 'inactive', 'suspended', 'pending'] },
          created_at:        { type: 'string', format: 'date-time' },
        },
      },
      AiProvider: {
        type: 'object',
        properties: {
          id:              { type: 'string', format: 'uuid' },
          name:            { type: 'string' },
          provider_format: { type: 'string', enum: ['openai', 'google', 'anthropic'] },
          model_id:        { type: 'string' },
          base_url:        { type: 'string', nullable: true },
          chat_priority:   { type: 'integer' },
          is_active:       { type: 'boolean' },
          last_latency_ms: { type: 'integer', nullable: true },
          created_at:      { type: 'string', format: 'date-time' },
        },
      },
      // ── common responses ────────────────────────────────────────────────────
      ApiResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          data:    { },
          message: { type: 'string' },
        },
      },
      Error: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          error:   { type: 'string' },
        },
      },
    },
    responses: {
      Unauthorized: {
        description: 'Missing or invalid authentication token',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
      },
      Forbidden: {
        description: 'Insufficient permissions',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
      },
      NotFound: {
        description: 'Resource not found',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
      },
      BadRequest: {
        description: 'Invalid request parameters',
        content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
      },
    },
    parameters: {
      workspaceId: { name: 'workspaceId', in: 'path' as const, required: true, schema: { type: 'string', format: 'uuid' } },
      channelId:   { name: 'channelId',   in: 'path' as const, required: true, schema: { type: 'string', format: 'uuid' } },
      messageId:   { name: 'id',          in: 'path' as const, required: true, schema: { type: 'string', format: 'uuid' } },
      tenantId:    { name: 'id',          in: 'path' as const, required: true, schema: { type: 'string', format: 'uuid' } },
    },
  },

  // ──────────────────────────────────────────────────────────────────────────
  // Paths
  // ──────────────────────────────────────────────────────────────────────────
  paths: {
    // ── Health ──────────────────────────────────────────────────────────────
    '/health': {
      get: {
        tags: ['Health'], summary: 'Basic health check', security: [],
        responses: { '200': { description: 'Server is up' } },
      },
    },
    '/health/detailed': {
      get: {
        tags: ['Health'], summary: 'Detailed health with DB and Redis latency', security: [],
        responses: {
          '200': {
            description: 'Health details',
            content: { 'application/json': { schema: { type: 'object', properties: {
              status:    { type: 'string' },
              postgres:  { type: 'object', properties: { ok: { type: 'boolean' }, latency_ms: { type: 'integer' } } },
              redis:     { type: 'object', properties: { ok: { type: 'boolean' }, latency_ms: { type: 'integer' } } },
              ws_connections: { type: 'integer' },
            } } } },
          },
        },
      },
    },

    // ── Auth ─────────────────────────────────────────────────────────────────
    '/auth/login': {
      post: {
        tags: ['Auth'], summary: 'Log in', security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['email', 'password', 'slug'], properties: {
            email:    { type: 'string', format: 'email' },
            password: { type: 'string' },
            slug:     { type: 'string', description: 'Tenant slug' },
            totp_code:{ type: 'string', description: '6-digit TOTP code (required when 2FA is enabled)' },
          } } } },
        },
        responses: {
          '200': { description: 'Login successful', content: { 'application/json': { schema: { type: 'object', properties: {
            token:        { type: 'string' },
            refreshToken: { type: 'string' },
            user:         { $ref: '#/components/schemas/User' },
          } } } } },
          '401': { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'], summary: 'Refresh access token', security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['refreshToken'], properties: { refreshToken: { type: 'string' } } } } },
        },
        responses: {
          '200': { description: 'New tokens issued', content: { 'application/json': { schema: { type: 'object', properties: { token: { type: 'string' }, refreshToken: { type: 'string' } } } } } },
          '401': { $ref: '#/components/responses/Unauthorized' },
        },
      },
    },
    '/auth/logout': {
      post: { tags: ['Auth'], summary: 'Revoke refresh token and log out',
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Auth'], summary: 'Request a password reset email', security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['email', 'slug'], properties: { email: { type: 'string', format: 'email' }, slug: { type: 'string' } } } } },
        },
        responses: { '200': { description: 'Reset email sent if account exists' } },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Auth'], summary: 'Reset password using token from email', security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['token', 'password'], properties: { token: { type: 'string' }, password: { type: 'string' } } } } },
        },
        responses: { '200': { description: 'Password reset successful' }, '400': { $ref: '#/components/responses/BadRequest' } },
      },
    },
    '/auth/onboarding': {
      post: {
        tags: ['Auth'], summary: 'Set password via onboarding link', security: [],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['token', 'password', 'display_name'], properties: { token: { type: 'string' }, password: { type: 'string' }, display_name: { type: 'string' } } } } },
        },
        responses: { '200': { description: 'Account activated' }, '400': { $ref: '#/components/responses/BadRequest' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'], summary: 'Get current authenticated user',
        responses: { '200': { description: 'Current user', content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } } } },
      },
    },

    // ── TOTP ─────────────────────────────────────────────────────────────────
    '/auth/totp/setup': {
      post: {
        tags: ['TOTP'], summary: 'Generate TOTP secret and QR code',
        responses: { '200': { description: 'Secret and otpauth URI', content: { 'application/json': { schema: { type: 'object', properties: { secret: { type: 'string' }, qr_code: { type: 'string', description: 'Data URL of QR code image' }, otpauth_url: { type: 'string' } } } } } } },
      },
    },
    '/auth/totp/enable': {
      post: {
        tags: ['TOTP'], summary: 'Enable TOTP after verifying a code',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['code'], properties: { code: { type: 'string' } } } } } },
        responses: { '200': { description: '2FA enabled' }, '400': { description: 'Invalid code' } },
      },
    },
    '/auth/totp': {
      delete: {
        tags: ['TOTP'], summary: 'Disable TOTP',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['code'], properties: { code: { type: 'string' } } } } } },
        responses: { '200': { description: '2FA disabled' }, '400': { description: 'Invalid code' } },
      },
    },
    '/auth/totp/status': {
      get: {
        tags: ['TOTP'], summary: 'Check whether TOTP is enabled for the current user',
        responses: { '200': { description: 'TOTP status', content: { 'application/json': { schema: { type: 'object', properties: { totp_enabled: { type: 'boolean' } } } } } } },
      },
    },

    // ── Workspaces ────────────────────────────────────────────────────────────
    '/workspaces/me': {
      get: {
        tags: ['Workspaces'], summary: "Get current user's workspace",
        responses: { '200': { description: 'Workspace details', content: { 'application/json': { schema: { $ref: '#/components/schemas/Workspace' } } } } },
      },
    },
    '/workspaces/{id}': {
      patch: {
        tags: ['Workspaces'], summary: 'Update workspace branding',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, icon_url: { type: 'string' }, welcome_message: { type: 'string' } } } } } },
        responses: { '200': { description: 'Workspace updated' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },
    '/workspaces/me/onboarding': {
      patch: {
        tags: ['Workspaces'], summary: 'Mark workspace onboarding as complete',
        responses: { '200': { description: 'Onboarding marked complete' } },
      },
    },
    '/workspaces/{id}/members': {
      get: {
        tags: ['Workspaces'], summary: 'List workspace members',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Member list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/User' } } } } } },
      },
    },

    // ── Workspace Invites ─────────────────────────────────────────────────────
    '/workspaces/{workspaceId}/invites': {
      get: {
        tags: ['Workspaces'], summary: 'List active invite links',
        parameters: [{ $ref: '#/components/parameters/workspaceId' }],
        responses: { '200': { description: 'Invite links', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/InviteLink' } } } } } },
      },
      post: {
        tags: ['Workspaces'], summary: 'Create an invite link',
        parameters: [{ $ref: '#/components/parameters/workspaceId' }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', properties: {
            label:     { type: 'string' },
            expiresIn: { type: 'string', enum: ['1d', '7d', '30d', 'never'] },
            maxUses:   { type: 'integer', nullable: true },
          } } } },
        },
        responses: { '201': { description: 'Invite created', content: { 'application/json': { schema: { $ref: '#/components/schemas/InviteLink' } } } } },
      },
    },
    '/workspaces/{workspaceId}/invites/{inviteId}': {
      delete: {
        tags: ['Workspaces'], summary: 'Revoke an invite link',
        parameters: [
          { $ref: '#/components/parameters/workspaceId' },
          { name: 'inviteId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ],
        responses: { '200': { description: 'Invite revoked' } },
      },
    },
    '/join/{token}': {
      get: {
        tags: ['Workspaces'], summary: 'Preview invite info (public)', security: [],
        parameters: [{ name: 'token', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Workspace name and slug' }, '404': { $ref: '#/components/responses/NotFound' } },
      },
      post: {
        tags: ['Workspaces'], summary: 'Consume invite and join workspace',
        parameters: [{ name: 'token', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Joined workspace' }, '404': { description: 'Invalid or expired invite' } },
      },
    },

    // ── Channels ──────────────────────────────────────────────────────────────
    '/channels': {
      get: {
        tags: ['Channels'], summary: 'List channels the current user is a member of',
        parameters: [
          { name: 'workspace_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
        ],
        responses: { '200': { description: 'Channel list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Channel' } } } } } },
      },
      post: {
        tags: ['Channels'], summary: 'Create a new channel',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['name', 'type', 'workspace_id'], properties: {
            name:         { type: 'string' },
            type:         { type: 'string', enum: ['public', 'private'] },
            description:  { type: 'string' },
            workspace_id: { type: 'string', format: 'uuid' },
            member_ids:   { type: 'array', items: { type: 'string', format: 'uuid' } },
          } } } },
        },
        responses: { '201': { description: 'Channel created', content: { 'application/json': { schema: { $ref: '#/components/schemas/Channel' } } } } },
      },
    },
    '/channels/browse': {
      get: {
        tags: ['Channels'], summary: 'Browse and discover public channels',
        parameters: [
          { name: 'workspace_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'q', in: 'query', schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Browseable channels' } },
      },
    },
    '/channels/dm': {
      post: {
        tags: ['Channels'], summary: 'Open a DM or group DM',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['user_ids', 'workspace_id'], properties: {
            user_ids:     { type: 'array', items: { type: 'string', format: 'uuid' }, minItems: 1 },
            workspace_id: { type: 'string', format: 'uuid' },
          } } } },
        },
        responses: { '200': { description: 'DM channel', content: { 'application/json': { schema: { $ref: '#/components/schemas/Channel' } } } } },
      },
    },
    '/channels/threads': {
      get: {
        tags: ['Threads'], summary: 'All threads with unread indicators across a workspace',
        parameters: [{ name: 'workspace_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Thread list' } },
      },
    },
    '/channels/{id}': {
      get: {
        tags: ['Channels'], summary: 'Get channel details',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        responses: { '200': { description: 'Channel', content: { 'application/json': { schema: { $ref: '#/components/schemas/Channel' } } } }, '404': { $ref: '#/components/responses/NotFound' } },
      },
      patch: {
        tags: ['Channels'], summary: 'Update channel topic or archive status',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { topic: { type: 'string' }, is_archived: { type: 'boolean' } } } } } },
        responses: { '200': { description: 'Updated' } },
      },
    },
    '/channels/{id}/join': {
      post: {
        tags: ['Channels'], summary: 'Join a public channel',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        responses: { '200': { description: 'Joined channel' } },
      },
    },
    '/channels/{id}/leave': {
      post: {
        tags: ['Channels'], summary: 'Leave a channel',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        responses: { '200': { description: 'Left channel' } },
      },
    },
    '/channels/{id}/archive': {
      post: {
        tags: ['Channels'], summary: 'Archive a channel',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        responses: { '200': { description: 'Channel archived' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },
    '/channels/{id}/topic': {
      patch: {
        tags: ['Channels'], summary: 'Set channel topic',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['topic'], properties: { topic: { type: 'string' } } } } } },
        responses: { '200': { description: 'Topic updated' } },
      },
    },
    '/channels/{id}/notifications': {
      patch: {
        tags: ['Channels'], summary: 'Update personal notification preference for a channel',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['preference'], properties: { preference: { type: 'string', enum: ['all', 'mentions', 'nothing', 'smart'] } } } } } },
        responses: { '200': { description: 'Preference updated' } },
      },
    },
    '/channels/{id}/members': {
      get: {
        tags: ['Channels'], summary: 'List channel members',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        responses: { '200': { description: 'Member list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/User' } } } } } },
      },
    },
    '/channels/{id}/pins': {
      get: {
        tags: ['Channels'], summary: 'List pinned messages in a channel',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        responses: { '200': { description: 'Pinned messages', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Message' } } } } } },
      },
    },
    '/channels/{id}/export': {
      get: {
        tags: ['Channels'], summary: 'Export channel messages as JSON or CSV',
        parameters: [
          { $ref: '#/components/parameters/channelId' },
          { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'csv'], default: 'json' } },
        ],
        responses: { '200': { description: 'Channel export data' } },
      },
    },
    '/channels/{id}/analytics': {
      get: {
        tags: ['Analytics'], summary: 'Channel-level analytics (message volume, peak hours, active members)',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        responses: { '200': { description: 'Channel analytics', content: { 'application/json': { schema: { type: 'object', properties: {
          messages_today:       { type: 'integer' },
          messages_week:        { type: 'integer' },
          messages_month:       { type: 'integer' },
          messages_total:       { type: 'integer' },
          most_active_members:  { type: 'array', items: { type: 'object' } },
          peak_hours:           { type: 'array', items: { type: 'integer' }, description: '24-entry array, one per hour' },
          avg_response_time_minutes: { type: 'number' },
        } } } } } },
      },
    },

    // ── Channel Bookmarks ─────────────────────────────────────────────────────
    '/channels/{channelId}/bookmarks': {
      get: {
        tags: ['Channels'], summary: 'List channel bookmarks',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        responses: { '200': { description: 'Bookmarks list' } },
      },
      post: {
        tags: ['Channels'], summary: 'Add a bookmark',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['title', 'url'], properties: { title: { type: 'string' }, url: { type: 'string', format: 'uri' }, emoji: { type: 'string' } } } } } },
        responses: { '201': { description: 'Bookmark added' } },
      },
    },
    '/channels/{channelId}/bookmarks/{id}': {
      delete: {
        tags: ['Channels'], summary: 'Remove a bookmark',
        parameters: [{ $ref: '#/components/parameters/channelId' }, { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Bookmark removed' } },
      },
    },

    // ── Channel Sections ──────────────────────────────────────────────────────
    '/workspaces/{workspaceId}/sections': {
      get: {
        tags: ['Channels'], summary: 'List personal channel sections',
        parameters: [{ $ref: '#/components/parameters/workspaceId' }],
        responses: { '200': { description: 'Sections list' } },
      },
      post: {
        tags: ['Channels'], summary: 'Create a channel section',
        parameters: [{ $ref: '#/components/parameters/workspaceId' }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } } } } },
        responses: { '201': { description: 'Section created' } },
      },
    },
    '/sections/{id}': {
      patch: {
        tags: ['Channels'], summary: 'Update a section (name, collapsed, position)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, is_collapsed: { type: 'boolean' }, position: { type: 'integer' } } } } } },
        responses: { '200': { description: 'Updated' } },
      },
      delete: {
        tags: ['Channels'], summary: 'Delete a channel section',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Section deleted' } },
      },
    },
    '/sections/{id}/channels': {
      put: {
        tags: ['Channels'], summary: 'Set channels in a section (with ordering)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['channel_ids'], properties: { channel_ids: { type: 'array', items: { type: 'string', format: 'uuid' } } } } } } },
        responses: { '200': { description: 'Channels updated' } },
      },
    },

    // ── Messages ──────────────────────────────────────────────────────────────
    '/channels/{channelId}/messages': {
      get: {
        tags: ['Messages'], summary: 'Paginated channel messages (cursor-based)',
        parameters: [
          { $ref: '#/components/parameters/channelId' },
          { name: 'before', in: 'query', description: 'Cursor: message ID to load messages before', schema: { type: 'string', format: 'uuid' } },
          { name: 'after',  in: 'query', description: 'Cursor: message ID to load messages after',  schema: { type: 'string', format: 'uuid' } },
          { name: 'limit',  in: 'query', schema: { type: 'integer', default: 50, maximum: 100 } },
        ],
        responses: { '200': { description: 'Messages', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Message' } } } } }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
      post: {
        tags: ['Messages'], summary: 'Send a message',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', properties: {
            content:   { type: 'string', description: 'Message text (Markdown supported)' },
            thread_id: { type: 'string', format: 'uuid', description: 'Parent message ID to reply in a thread' },
            priority:  { type: 'string', enum: ['urgent', 'normal'] },
            file_ids:  { type: 'array', items: { type: 'string', format: 'uuid' } },
          } } } },
        },
        responses: { '201': { description: 'Message sent', content: { 'application/json': { schema: { $ref: '#/components/schemas/Message' } } } } },
      },
    },
    '/messages/{id}': {
      patch: {
        tags: ['Messages'], summary: 'Edit a message',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['content'], properties: { content: { type: 'string' } } } } } },
        responses: { '200': { description: 'Updated message' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
      delete: {
        tags: ['Messages'], summary: 'Soft-delete a message',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Message deleted' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },
    '/messages/{id}/pin': {
      post: {
        tags: ['Messages'], summary: 'Pin / unpin a message',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Pin toggled' } },
      },
    },
    '/messages/{id}/forward': {
      post: {
        tags: ['Messages'], summary: 'Forward a message to another channel',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['channel_id'], properties: { channel_id: { type: 'string', format: 'uuid' }, note: { type: 'string' } } } } } },
        responses: { '201': { description: 'Message forwarded' } },
      },
    },
    '/messages/{id}/edits': {
      get: {
        tags: ['Messages'], summary: 'Get edit history for a message',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Edit history' } },
      },
    },
    '/channels/{channelId}/summarize': {
      post: {
        tags: ['Messages'], summary: 'AI summary of recent channel messages',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { limit: { type: 'integer', enum: [50, 100], default: 50 } } } } } },
        responses: { '200': { description: 'AI-generated summary', content: { 'application/json': { schema: { type: 'object', properties: { summary: { type: 'string' } } } } } } },
      },
    },
    '/messages/{id}/summarize': {
      post: {
        tags: ['Threads'], summary: 'AI summary of thread replies',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Thread summary', content: { 'application/json': { schema: { type: 'object', properties: { summary: { type: 'string' } } } } } } },
      },
    },

    // ── Read Receipts ─────────────────────────────────────────────────────────
    '/channels/{channelId}/read-receipt': {
      post: {
        tags: ['Messages'], summary: 'Post a DM read receipt',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['message_id'], properties: { message_id: { type: 'string', format: 'uuid' } } } } } },
        responses: { '200': { description: 'Receipt saved' } },
      },
    },
    '/channels/{channelId}/read-receipts': {
      get: {
        tags: ['Messages'], summary: 'Get DM read receipts for a channel',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        responses: { '200': { description: 'Read receipts' } },
      },
    },

    // ── Threads ───────────────────────────────────────────────────────────────
    '/messages/{id}/thread': {
      get: {
        tags: ['Threads'], summary: 'Get all replies in a thread',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Thread replies', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Message' } } } } } },
      },
    },
    '/messages/{id}/thread-read': {
      post: {
        tags: ['Threads'], summary: 'Mark a thread as read',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Marked as read' } },
      },
    },

    // ── Reactions ─────────────────────────────────────────────────────────────
    '/messages/{id}/reactions': {
      get: {
        tags: ['Reactions'], summary: 'Get grouped reactions for a message',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Grouped reactions', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/ReactionGroup' } } } } } },
      },
      post: {
        tags: ['Reactions'], summary: 'Add a reaction',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['emoji'], properties: { emoji: { type: 'string' } } } } } },
        responses: { '201': { description: 'Reaction added' } },
      },
    },
    '/messages/{id}/reactions/{emoji}': {
      delete: {
        tags: ['Reactions'], summary: 'Remove a reaction',
        parameters: [
          { $ref: '#/components/parameters/messageId' },
          { name: 'emoji', in: 'path', required: true, schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'Reaction removed' } },
      },
    },

    // ── Drafts ────────────────────────────────────────────────────────────────
    '/drafts': {
      get: {
        tags: ['Drafts'], summary: 'List all message drafts',
        responses: { '200': { description: 'Drafts list' } },
      },
      put: {
        tags: ['Drafts'], summary: 'Upsert (create or replace) a draft for a channel',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['channel_id', 'content'], properties: { channel_id: { type: 'string', format: 'uuid' }, content: { type: 'string' } } } } } },
        responses: { '200': { description: 'Draft saved' } },
      },
    },
    '/drafts/{channelId}': {
      delete: {
        tags: ['Drafts'], summary: 'Delete a draft',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        responses: { '200': { description: 'Draft deleted' } },
      },
    },

    // ── Scheduled Messages ────────────────────────────────────────────────────
    '/scheduled': {
      get: {
        tags: ['Scheduled'], summary: 'List scheduled messages',
        responses: { '200': { description: 'Scheduled messages' } },
      },
      post: {
        tags: ['Scheduled'], summary: 'Schedule a message for future delivery',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['channel_id', 'content', 'scheduled_at'], properties: { channel_id: { type: 'string', format: 'uuid' }, content: { type: 'string' }, scheduled_at: { type: 'string', format: 'date-time' } } } } } },
        responses: { '201': { description: 'Scheduled' } },
      },
    },
    '/scheduled/{id}': {
      delete: {
        tags: ['Scheduled'], summary: 'Cancel a scheduled message',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Cancelled' } },
      },
    },

    // ── Reminders ─────────────────────────────────────────────────────────────
    '/reminders': {
      get: {
        tags: ['Reminders'], summary: 'List active reminders',
        responses: { '200': { description: 'Reminders' } },
      },
      post: {
        tags: ['Reminders'], summary: 'Create a reminder',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['remind_at'], properties: { message_id: { type: 'string', format: 'uuid', description: 'Optional message to remind about' }, remind_at: { type: 'string', format: 'date-time' }, note: { type: 'string' } } } } } },
        responses: { '201': { description: 'Reminder set' } },
      },
    },
    '/reminders/{id}': {
      delete: {
        tags: ['Reminders'], summary: 'Delete a reminder',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Reminder deleted' } },
      },
    },

    // ── Saved Messages ────────────────────────────────────────────────────────
    '/saved': {
      get: {
        tags: ['Saved'], summary: 'List saved (bookmarked) messages',
        responses: { '200': { description: 'Saved messages', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Message' } } } } } },
      },
    },
    '/messages/{id}/save': {
      post: {
        tags: ['Saved'], summary: 'Toggle save on a message',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Save toggled', content: { 'application/json': { schema: { type: 'object', properties: { saved: { type: 'boolean' } } } } } } },
      },
    },

    // ── Files ─────────────────────────────────────────────────────────────────
    '/files/upload': {
      post: {
        tags: ['Files'], summary: 'Upload one or more files (max 10, 50 MB each)',
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: { type: 'object', properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } } } } },
        },
        responses: { '201': { description: 'Files uploaded', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/File' } } } } } },
      },
    },
    '/files/{id}': {
      get: {
        tags: ['Files'], summary: 'Get file metadata',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'File details', content: { 'application/json': { schema: { $ref: '#/components/schemas/File' } } } }, '404': { $ref: '#/components/responses/NotFound' } },
      },
      delete: {
        tags: ['Files'], summary: 'Delete a file',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'File deleted' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },
    '/files/{id}/attach': {
      patch: {
        tags: ['Files'], summary: 'Attach an uploaded file to a message',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['message_id'], properties: { message_id: { type: 'string', format: 'uuid' }, channel_id: { type: 'string', format: 'uuid' } } } } } },
        responses: { '200': { description: 'File attached' } },
      },
    },

    // ── Search ────────────────────────────────────────────────────────────────
    '/search': {
      get: {
        tags: ['Search'], summary: 'Search messages, channels, users or files',
        parameters: [
          { name: 'q',         in: 'query', required: true, schema: { type: 'string', minLength: 2 } },
          { name: 'type',      in: 'query', schema: { type: 'string', enum: ['messages', 'channels', 'users', 'files'], default: 'messages' } },
          { name: 'mode',      in: 'query', schema: { type: 'string', enum: ['keyword', 'semantic'], default: 'keyword' }, description: '`semantic` uses pgvector cosine similarity. Requires AI provider.' },
          { name: 'channelId', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'from',      in: 'query', description: 'Filter by author display name (partial match)', schema: { type: 'string' } },
          { name: 'before',    in: 'query', description: 'ISO date-time upper bound', schema: { type: 'string', format: 'date-time' } },
          { name: 'after',     in: 'query', description: 'ISO date-time lower bound', schema: { type: 'string', format: 'date-time' } },
          { name: 'limit',     in: 'query', schema: { type: 'integer', default: 20, maximum: 50 } },
        ],
        responses: {
          '200': { description: 'Search results', content: { 'application/json': { schema: { type: 'object', properties: {
            type:    { type: 'string' },
            mode:    { type: 'string' },
            query:   { type: 'string' },
            results: { type: 'array' },
          } } } } },
          '400': { $ref: '#/components/responses/BadRequest' },
        },
      },
    },
    '/search/status': {
      get: {
        tags: ['Search'], summary: 'Check whether semantic search is available',
        responses: { '200': { description: 'Status', content: { 'application/json': { schema: { type: 'object', properties: { semantic_search_available: { type: 'boolean' } } } } } } },
      },
    },
    '/search/backfill': {
      post: {
        tags: ['Search'], summary: 'Generate embeddings for existing messages (admin only)',
        responses: { '200': { description: 'Backfill started' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },

    // ── Notifications ─────────────────────────────────────────────────────────
    '/notifications': {
      get: {
        tags: ['Notifications'], summary: 'List notifications',
        parameters: [
          { name: 'unread_only', in: 'query', schema: { type: 'boolean' } },
          { name: 'priority',    in: 'query', schema: { type: 'string', enum: ['urgent', 'direct', 'relevant', 'low'] } },
          { name: 'limit',       in: 'query', schema: { type: 'integer', default: 30 } },
        ],
        responses: { '200': { description: 'Notification list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Notification' } } } } } },
      },
    },
    '/notifications/urgent-count': {
      get: {
        tags: ['Notifications'], summary: 'Get unread urgent notification count',
        responses: { '200': { description: 'Count', content: { 'application/json': { schema: { type: 'object', properties: { count: { type: 'integer' } } } } } } },
      },
    },
    '/notifications/{id}/read': {
      patch: {
        tags: ['Notifications'], summary: 'Mark a notification as read',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Marked as read' } },
      },
    },
    '/notifications/read-all': {
      post: {
        tags: ['Notifications'], summary: 'Mark all notifications as read',
        responses: { '200': { description: 'All marked as read' } },
      },
    },

    // ── Users ─────────────────────────────────────────────────────────────────
    '/users/me': {
      patch: {
        tags: ['Users'], summary: 'Update current user profile',
        requestBody: {
          content: { 'application/json': { schema: { type: 'object', properties: {
            display_name:    { type: 'string' },
            status_text:     { type: 'string' },
            status_emoji:    { type: 'string' },
            status_duration: { type: 'string', enum: ['30m', '1h', '4h', 'today', 'this_week'] },
            presence:        { type: 'string', enum: ['online', 'away', 'dnd', 'offline'] },
            timezone:        { type: 'string' },
            avatar_url:      { type: 'string' },
          } } } },
        },
        responses: { '200': { description: 'Profile updated', content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } } } },
      },
    },
    '/users/me/quiet-hours': {
      get:   { tags: ['Users'], summary: 'Get quiet hours / DND schedule', responses: { '200': { description: 'Quiet hours config' } } },
      patch: {
        tags: ['Users'], summary: 'Update quiet hours schedule',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { quiet_hours_enabled: { type: 'boolean' }, quiet_hours_start: { type: 'string', example: '22:00' }, quiet_hours_end: { type: 'string', example: '08:00' } } } } } },
        responses: { '200': { description: 'Updated' } },
      },
    },
    '/users/me/check-status-expiry': {
      get: {
        tags: ['Users'], summary: 'Check and clear expired status',
        responses: { '200': { description: 'Status checked; cleared if expired' } },
      },
    },
    '/users': {
      get: {
        tags: ['Users'], summary: 'Search workspace users',
        parameters: [{ name: 'q', in: 'query', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'User list', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/User' } } } } } },
      },
    },

    // ── Focus ─────────────────────────────────────────────────────────────────
    '/focus/current': {
      get: { tags: ['Focus'], summary: 'Get active focus session', responses: { '200': { description: 'Current focus session or null' } } },
    },
    '/focus/start': {
      post: {
        tags: ['Focus'], summary: 'Start a focus session',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['duration_minutes'], properties: { duration_minutes: { type: 'integer', enum: [15, 25, 45, 60, 120] } } } } } },
        responses: { '201': { description: 'Focus session started' } },
      },
    },
    '/focus/end': {
      post: { tags: ['Focus'], summary: 'End the current focus session', responses: { '200': { description: 'Session ended' } } },
    },
    '/focus/history': {
      get: { tags: ['Focus'], summary: 'Get focus session history (last 30)', responses: { '200': { description: 'Session history' } } },
    },
    '/focus/catchup': {
      post: { tags: ['Focus'], summary: 'Generate AI catch-up summary of missed messages', responses: { '200': { description: 'AI catch-up summary', content: { 'application/json': { schema: { type: 'object', properties: { summary: { type: 'string' } } } } } } },
      },
    },

    // ── Digest ────────────────────────────────────────────────────────────────
    '/digest/morning': {
      get: {
        tags: ['Digest'], summary: 'Get AI-powered morning digest',
        responses: { '200': { description: 'Morning digest', content: { 'application/json': { schema: { type: 'object', properties: { digest: { type: 'string' }, channels: { type: 'array' } } } } } } },
      },
    },

    // ── Polls ─────────────────────────────────────────────────────────────────
    '/polls/channels/{channelId}': {
      post: {
        tags: ['Polls'], summary: 'Create a poll in a channel',
        parameters: [{ $ref: '#/components/parameters/channelId' }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['question', 'options'], properties: { question: { type: 'string' }, options: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 10 } } } } } },
        responses: { '201': { description: 'Poll created' } },
      },
    },
    '/polls/{id}': {
      get: {
        tags: ['Polls'], summary: 'Get poll with vote counts and percentages',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Poll', content: { 'application/json': { schema: { $ref: '#/components/schemas/Poll' } } } } },
      },
    },
    '/polls/{id}/vote': {
      post: {
        tags: ['Polls'], summary: 'Vote on a poll option',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['option_index'], properties: { option_index: { type: 'integer' } } } } } },
        responses: { '200': { description: 'Vote recorded' } },
      },
      delete: {
        tags: ['Polls'], summary: 'Remove vote from a poll',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Vote removed' } },
      },
    },

    // ── Tasks ─────────────────────────────────────────────────────────────────
    '/tasks': {
      get: {
        tags: ['Tasks'], summary: 'List tasks',
        parameters: [
          { name: 'status',      in: 'query', schema: { type: 'string', enum: ['todo', 'in_progress', 'done'] } },
          { name: 'assignee_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'workspace_id',in: 'query', schema: { type: 'string', format: 'uuid' } },
        ],
        responses: { '200': { description: 'Tasks', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Task' } } } } } },
      },
      post: {
        tags: ['Tasks'], summary: 'Create a task',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['title', 'workspace_id'], properties: { title: { type: 'string' }, description: { type: 'string' }, assignee_id: { type: 'string', format: 'uuid' }, priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] }, due_date: { type: 'string', format: 'date-time' }, workspace_id: { type: 'string', format: 'uuid' } } } } } },
        responses: { '201': { description: 'Task created', content: { 'application/json': { schema: { $ref: '#/components/schemas/Task' } } } } },
      },
    },
    '/tasks/{id}': {
      get: {
        tags: ['Tasks'], summary: 'Get task details',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Task', content: { 'application/json': { schema: { $ref: '#/components/schemas/Task' } } } } },
      },
      patch: {
        tags: ['Tasks'], summary: 'Update a task',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, status: { type: 'string', enum: ['todo', 'in_progress', 'done'] }, priority: { type: 'string' }, assignee_id: { type: 'string', format: 'uuid' }, due_date: { type: 'string', format: 'date-time' } } } } } },
        responses: { '200': { description: 'Updated task', content: { 'application/json': { schema: { $ref: '#/components/schemas/Task' } } } } },
      },
      delete: {
        tags: ['Tasks'], summary: 'Delete a task',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Deleted' } },
      },
    },
    '/messages/{messageId}/task': {
      post: {
        tags: ['Tasks'], summary: 'Create a task from a message',
        parameters: [{ name: 'messageId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['title'], properties: { title: { type: 'string' }, assignee_id: { type: 'string', format: 'uuid' }, due_date: { type: 'string', format: 'date-time' } } } } } },
        responses: { '201': { description: 'Task created from message' } },
      },
    },

    // ── Automations ───────────────────────────────────────────────────────────
    '/automations': {
      get: {
        tags: ['Automations'], summary: 'List workspace automations',
        responses: { '200': { description: 'Automations', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Automation' } } } } } },
      },
      post: {
        tags: ['Automations'], summary: 'Create an automation (admin only)',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name', 'trigger_type', 'action_type', 'workspace_id'], properties: {
          name:           { type: 'string' },
          trigger_type:   { type: 'string', enum: ['message_contains', 'message_in_channel', 'user_joins_channel', 'reaction_added'] },
          trigger_config: { type: 'object', description: 'e.g. { keyword: "deploy" } or { channel_id: "..." }' },
          action_type:    { type: 'string', enum: ['send_message', 'notify_channel', 'create_task'] },
          action_config:  { type: 'object' },
          workspace_id:   { type: 'string', format: 'uuid' },
        } } } } },
        responses: { '201': { description: 'Automation created', content: { 'application/json': { schema: { $ref: '#/components/schemas/Automation' } } } }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },
    '/automations/{id}': {
      patch: {
        tags: ['Automations'], summary: 'Update an automation (admin only)',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, is_active: { type: 'boolean' }, trigger_config: { type: 'object' }, action_config: { type: 'object' } } } } } },
        responses: { '200': { description: 'Updated' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
      delete: {
        tags: ['Automations'], summary: 'Delete an automation (admin only)',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Deleted' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },

    // ── Webhooks ──────────────────────────────────────────────────────────────
    '/webhooks': {
      get: {
        tags: ['Webhooks'], summary: 'List webhooks',
        parameters: [{ name: 'workspace_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Webhooks', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Webhook' } } } } } },
      },
      post: {
        tags: ['Webhooks'], summary: 'Create a webhook',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name', 'url', 'events', 'workspace_id'], properties: {
          name:         { type: 'string' },
          url:          { type: 'string', format: 'uri' },
          events:       { type: 'array', items: { type: 'string', enum: ['message.created', 'message.updated', 'message.deleted', 'channel.created', 'channel.updated', 'member.joined', 'member.left', 'reaction.added', 'reaction.removed', 'file.uploaded'] } },
          secret:       { type: 'string', description: 'HMAC signing secret' },
          workspace_id: { type: 'string', format: 'uuid' },
        } } } } },
        responses: { '201': { description: 'Webhook created', content: { 'application/json': { schema: { $ref: '#/components/schemas/Webhook' } } } } },
      },
    },
    '/webhooks/{id}': {
      patch: {
        tags: ['Webhooks'], summary: 'Update a webhook',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, url: { type: 'string' }, events: { type: 'array', items: { type: 'string' } }, is_active: { type: 'boolean' } } } } } },
        responses: { '200': { description: 'Updated' } },
      },
      delete: {
        tags: ['Webhooks'], summary: 'Delete a webhook',
        parameters: [{ $ref: '#/components/parameters/messageId' }],
        responses: { '200': { description: 'Deleted' } },
      },
    },

    // ── Custom Emojis ─────────────────────────────────────────────────────────
    '/emojis': {
      get: {
        tags: ['Custom Emojis'], summary: 'List custom workspace emojis',
        responses: { '200': { description: 'Custom emojis' } },
      },
      post: {
        tags: ['Custom Emojis'], summary: 'Upload a custom emoji (admin only, max 512 KB)',
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: { type: 'object', required: ['file', 'name'], properties: { file: { type: 'string', format: 'binary' }, name: { type: 'string', description: 'Emoji shortcode (no colons)' } } } } },
        },
        responses: { '201': { description: 'Emoji uploaded' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },
    '/emojis/{name}': {
      delete: {
        tags: ['Custom Emojis'], summary: 'Delete a custom emoji (admin only)',
        parameters: [{ name: 'name', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Deleted' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },

    // ── Analytics ─────────────────────────────────────────────────────────────
    '/analytics/overview': {
      get: {
        tags: ['Analytics'], summary: 'Workspace-level analytics',
        parameters: [{ name: 'workspace_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Workspace analytics', content: { 'application/json': { schema: { type: 'object', properties: {
          total_members:   { type: 'integer' },
          total_messages:  { type: 'integer' },
          active_today:    { type: 'integer' },
          messages_trend:  { type: 'array' },
        } } } } } },
      },
    },
    '/analytics/user/{id}': {
      get: {
        tags: ['Analytics'], summary: 'Individual user statistics',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'User analytics' } },
      },
    },

    // ── Audit Log ─────────────────────────────────────────────────────────────
    '/audit': {
      get: {
        tags: ['Audit Log'], summary: 'Workspace audit log (admin only)',
        parameters: [
          { name: 'workspace_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'action',       in: 'query', schema: { type: 'string' } },
          { name: 'user_id',      in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'start_date',   in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'end_date',     in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'limit',        in: 'query', schema: { type: 'integer', default: 50 } },
          { name: 'offset',       in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: { '200': { description: 'Audit events' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },
    '/audit/workspace': {
      get: {
        tags: ['Audit Log'], summary: 'Workspace-scoped audit events',
        parameters: [
          { name: 'workspace_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } },
          { name: 'limit',  in: 'query', schema: { type: 'integer', default: 50 } },
          { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: { '200': { description: 'Workspace audit events' }, '403': { $ref: '#/components/responses/Forbidden' } },
      },
    },

    // ── Super Admin — Auth ────────────────────────────────────────────────────
    '/super-admin/auth/login': {
      post: {
        tags: ['Super Admin — Auth'], summary: 'Super-admin login via passphrase', security: [],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['passphrase'], properties: { passphrase: { type: 'string' } } } } } },
        responses: { '200': { description: 'Super-admin token', content: { 'application/json': { schema: { type: 'object', properties: { token: { type: 'string' } } } } } }, '401': { $ref: '#/components/responses/Unauthorized' } },
      },
    },

    // ── Super Admin — Tenants ─────────────────────────────────────────────────
    '/super-admin/tenants': {
      get: {
        tags: ['Super Admin — Tenants'], summary: 'List all tenants',
        security: [{ superAdminAuth: [] }],
        responses: { '200': { description: 'Tenants', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/Tenant' } } } } } },
      },
      post: {
        tags: ['Super Admin — Tenants'], summary: 'Create a new tenant with an initial admin user',
        security: [{ superAdminAuth: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['organisation_name', 'slug', 'organisation_email', 'admin_email', 'admin_name'], properties: {
          organisation_name: { type: 'string' },
          slug:              { type: 'string' },
          organisation_email:{ type: 'string', format: 'email' },
          plan:              { type: 'string', enum: ['free', 'starter', 'pro', 'business', 'enterprise'] },
          admin_email:       { type: 'string', format: 'email' },
          admin_name:        { type: 'string' },
        } } } } },
        responses: { '201': { description: 'Tenant created' } },
      },
    },
    '/super-admin/tenants/stats': {
      get: {
        tags: ['Super Admin — Tenants'], summary: 'Platform-level statistics',
        security: [{ superAdminAuth: [] }],
        responses: { '200': { description: 'Stats' } },
      },
    },
    '/super-admin/tenants/{id}': {
      get: {
        tags: ['Super Admin — Tenants'], summary: 'Get tenant details',
        security: [{ superAdminAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/tenantId' }],
        responses: { '200': { description: 'Tenant', content: { 'application/json': { schema: { $ref: '#/components/schemas/Tenant' } } } } },
      },
      patch: {
        tags: ['Super Admin — Tenants'], summary: 'Update tenant settings',
        security: [{ superAdminAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/tenantId' }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { plan: { type: 'string' }, status: { type: 'string' }, notes: { type: 'string' } } } } } },
        responses: { '200': { description: 'Updated' } },
      },
    },
    '/super-admin/tenants/{id}/disable': {
      post: {
        tags: ['Super Admin — Tenants'], summary: 'Disable a tenant',
        security: [{ superAdminAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/tenantId' }],
        responses: { '200': { description: 'Tenant disabled' } },
      },
    },

    // ── Super Admin — AI Providers ────────────────────────────────────────────
    '/super-admin/ai-providers': {
      get: {
        tags: ['Super Admin — AI'], summary: 'List AI providers',
        security: [{ superAdminAuth: [] }],
        responses: { '200': { description: 'Providers', content: { 'application/json': { schema: { type: 'array', items: { $ref: '#/components/schemas/AiProvider' } } } } } },
      },
      post: {
        tags: ['Super Admin — AI'], summary: 'Create an AI provider',
        security: [{ superAdminAuth: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name', 'provider_format', 'model_id', 'api_key'], properties: {
          name:            { type: 'string' },
          provider_format: { type: 'string', enum: ['openai', 'google', 'anthropic'] },
          model_id:        { type: 'string' },
          api_key:         { type: 'string' },
          base_url:        { type: 'string', nullable: true },
          chat_priority:   { type: 'integer', default: 1 },
        } } } } },
        responses: { '201': { description: 'Provider created' } },
      },
    },
    '/super-admin/ai-providers/{id}': {
      patch: {
        tags: ['Super Admin — AI'], summary: 'Update an AI provider',
        security: [{ superAdminAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/tenantId' }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { model_id: { type: 'string' }, api_key: { type: 'string' }, is_active: { type: 'boolean' }, chat_priority: { type: 'integer' } } } } } },
        responses: { '200': { description: 'Updated' } },
      },
      delete: {
        tags: ['Super Admin — AI'], summary: 'Delete an AI provider',
        security: [{ superAdminAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/tenantId' }],
        responses: { '200': { description: 'Deleted' } },
      },
    },
    '/super-admin/ai-providers/{id}/ping': {
      post: {
        tags: ['Super Admin — AI'], summary: 'Ping a single AI provider to check latency',
        security: [{ superAdminAuth: [] }],
        parameters: [{ $ref: '#/components/parameters/tenantId' }],
        responses: { '200': { description: 'Latency result' } },
      },
    },
    '/super-admin/ai-providers/ping-all': {
      post: {
        tags: ['Super Admin — AI'], summary: 'Ping all AI providers',
        security: [{ superAdminAuth: [] }],
        responses: { '200': { description: 'Latency results for all providers' } },
      },
    },

    // ── Super Admin — Email Settings ──────────────────────────────────────────
    '/super-admin/email-settings': {
      get: {
        tags: ['Super Admin — Email'], summary: 'Get platform email configuration',
        security: [{ superAdminAuth: [] }],
        responses: { '200': { description: 'Email settings' } },
      },
      put: {
        tags: ['Super Admin — Email'], summary: 'Update email settings (SMTP or Gmail OAuth2)',
        security: [{ superAdminAuth: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['provider'], properties: {
          provider:        { type: 'string', enum: ['smtp', 'gmail_oauth2'] },
          smtp_host:       { type: 'string' },
          smtp_port:       { type: 'integer' },
          smtp_username:   { type: 'string' },
          smtp_password:   { type: 'string' },
          smtp_encryption: { type: 'string', enum: ['TLS', 'SSL', 'NONE'] },
          from_name:       { type: 'string' },
          from_email:      { type: 'string', format: 'email' },
          is_enabled:      { type: 'boolean' },
        } } } } },
        responses: { '200': { description: 'Settings updated' } },
      },
    },
    '/super-admin/email-settings/test': {
      post: {
        tags: ['Super Admin — Email'], summary: 'Send a test email',
        security: [{ superAdminAuth: [] }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['to'], properties: { to: { type: 'string', format: 'email' } } } } } },
        responses: { '200': { description: 'Test email sent' } },
      },
    },

    // ── Super Admin — Analytics ───────────────────────────────────────────────
    '/super-admin/platform-analytics': {
      get: {
        tags: ['Super Admin — Analytics'], summary: 'Platform-wide analytics',
        security: [{ superAdminAuth: [] }],
        responses: { '200': { description: 'Platform analytics' } },
      },
    },

    // ── Projects (PM Suite) ───────────────────────────────────────────────────
    '/spaces': {
      get:  { tags: ['Projects'], summary: 'List spaces for a workspace', parameters: [{ name: 'workspace_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { description: 'Space list with folders and boards' } } },
      post: { tags: ['Projects'], summary: 'Create a space', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['workspace_id','name'], properties: { workspace_id: { type: 'string' }, name: { type: 'string' }, icon: { type: 'string' }, color: { type: 'string' }, is_private: { type: 'boolean' } } } } } }, responses: { '201': { description: 'Space created' } } },
    },
    '/spaces/{spaceId}': {
      patch:  { tags: ['Projects'], summary: 'Update a space', parameters: [{ name: 'spaceId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated space' } } },
      delete: { tags: ['Projects'], summary: 'Delete a space', parameters: [{ name: 'spaceId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '204': { description: 'Deleted' } } },
    },
    '/spaces/{spaceId}/folders': {
      post: { tags: ['Projects'], summary: 'Create a folder in a space', parameters: [{ name: 'spaceId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Folder created' } } },
    },
    '/boards': {
      get:  { tags: ['Boards'], summary: 'List boards for a space', parameters: [{ name: 'space_id', in: 'query', schema: { type: 'string' } }], responses: { '200': { description: 'Board list' } } },
      post: { tags: ['Boards'], summary: 'Create a board', responses: { '201': { description: 'Board created' } } },
    },
    '/boards/{boardId}': {
      get:    { tags: ['Boards'], summary: 'Get board with statuses, groups, fields, views', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Board detail' } } },
      patch:  { tags: ['Boards'], summary: 'Update board', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated board' } } },
      delete: { tags: ['Boards'], summary: 'Delete board', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '204': { description: 'Deleted' } } },
    },
    '/boards/{boardId}/statuses': {
      post: { tags: ['Boards'], summary: 'Add a status to a board', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Status created' } } },
    },
    '/boards/{boardId}/groups': {
      post: { tags: ['Boards'], summary: 'Add a group to a board', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Group created' } } },
    },
    '/boards/{boardId}/views': {
      post: { tags: ['Views'], summary: 'Add a view to a board', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'View created' } } },
    },
    '/boards/{boardId}/export': {
      get: { tags: ['Boards'], summary: 'Export board tasks (json or csv)', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'format', in: 'query', schema: { type: 'string', enum: ['json','csv'] } }], responses: { '200': { description: 'Exported data' } } },
    },
    '/boards/{boardId}/duplicate': {
      post: { tags: ['Boards'], summary: 'Duplicate a board (structure + optionally tasks)', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string', description: 'Name for the new board (defaults to "<original> (copy)")' }, withTasks: { type: 'boolean', description: 'Copy top-level tasks into the new board', default: false } } } } } }, responses: { '201': { description: 'Newly created board with tasksCopied count' } } },
    },
    '/boards/{boardId}/tasks': {
      get:  { tags: ['Tasks v2'], summary: 'List tasks for a board', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'groupId', in: 'query', schema: { type: 'string' } }, { name: 'statusId', in: 'query', schema: { type: 'string' } }], responses: { '200': { description: 'Task list' } } },
    },
    '/tasks/{taskId}': {
      get:    { tags: ['Tasks v2'], summary: 'Get task detail', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Task detail with assignees, tags, field values' } } },
      patch:  { tags: ['Tasks v2'], summary: 'Update task', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated task' } } },
      delete: { tags: ['Tasks v2'], summary: 'Delete task', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '204': { description: 'Deleted' } } },
    },
    '/tasks/{taskId}/move': {
      post: { tags: ['Tasks v2'], summary: 'Move task to a different group or status', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Moved' } } },
    },
    '/tasks/{taskId}/assignees': {
      put: { tags: ['Tasks v2'], summary: 'Set task assignees', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Assignees updated' } } },
    },
    '/tasks/{taskId}/dependencies': {
      get:  { tags: ['Tasks v2'], summary: 'Get task dependencies', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Dependencies' } } },
      post: { tags: ['Tasks v2'], summary: 'Add a dependency (with cycle guard)', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Dependency added' }, '409': { description: 'Cycle detected' } } },
    },
    '/tasks/{taskId}/checklist': {
      get:  { tags: ['Tasks v2'], summary: 'List checklist items', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Checklist items' } } },
      post: { tags: ['Tasks v2'], summary: 'Add checklist item', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Item added' } } },
    },
    '/tasks/{taskId}/comments': {
      get:  { tags: ['Tasks v2'], summary: 'List task comments', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Comments' } } },
      post: { tags: ['Tasks v2'], summary: 'Add a comment', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Comment added' } } },
    },
    '/tasks/{taskId}/time': {
      get: { tags: ['Time Tracking'], summary: 'List time entries for a task', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Time entries and total seconds' } } },
    },
    '/tasks/bulk': {
      post: { tags: ['Tasks v2'], summary: 'Bulk update/delete tasks (max 100)', responses: { '200': { description: 'Bulk result' } } },
    },
    '/projects/my-work': {
      get: { tags: ['Tasks v2'], summary: 'Cross-board My Work view (tasks assigned to me)', responses: { '200': { description: 'Tasks grouped by date/status' } } },
    },
    '/boards/{boardId}/fields': {
      get:  { tags: ['Custom Fields'], summary: 'List custom fields for a board', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Fields list' } } },
      post: { tags: ['Custom Fields'], summary: 'Create a custom field', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Field created' } } },
    },
    '/tasks/{taskId}/fields/{fieldId}': {
      put: { tags: ['Custom Fields'], summary: 'Set a field value on a task', parameters: [{ name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'fieldId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Value upserted' } } },
    },
    '/boards/{boardId}/forms': {
      get:  { tags: ['Forms'], summary: 'List forms for a board', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Forms list' } } },
      post: { tags: ['Forms'], summary: 'Create a form', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Form created' } } },
    },
    '/forms/{formId}': {
      patch:  { tags: ['Forms'], summary: 'Update form config', parameters: [{ name: 'formId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
      delete: { tags: ['Forms'], summary: 'Delete form', parameters: [{ name: 'formId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '204': { description: 'Deleted' } } },
    },
    '/forms/{formId}/submissions': {
      get: { tags: ['Forms'], summary: 'List form submissions', parameters: [{ name: 'formId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Submissions list' } } },
    },
    '/f/{slug}': {
      get:  { tags: ['Forms'], summary: 'Get public form by slug (unauthenticated)', security: [], parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Form config for rendering' } } },
      post: { tags: ['Forms'], summary: 'Submit public form → creates task', security: [], parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Submission recorded, task created' } } },
    },
    '/boards/{boardId}/sprints': {
      get:  { tags: ['Sprints'], summary: 'List sprints for a board', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Sprint list' } } },
      post: { tags: ['Sprints'], summary: 'Create a sprint', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Sprint created' } } },
    },
    '/sprints/{sprintId}': {
      patch: { tags: ['Sprints'], summary: 'Update sprint', parameters: [{ name: 'sprintId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
    },
    '/sprints/{sprintId}/start': {
      post: { tags: ['Sprints'], summary: 'Start sprint (marks active)', parameters: [{ name: 'sprintId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Sprint started' } } },
    },
    '/sprints/{sprintId}/complete': {
      post: { tags: ['Sprints'], summary: 'Complete sprint (move incomplete tasks)', parameters: [{ name: 'sprintId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Sprint report with velocity and carryover' } } },
    },
    '/sprints/{sprintId}/burndown': {
      get: { tags: ['Sprints'], summary: 'Burndown series for a sprint', parameters: [{ name: 'sprintId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Daily remaining/ideal series' } } },
    },
    '/time/running': {
      get: { tags: ['Time Tracking'], summary: 'Get the current user\'s running timer', responses: { '200': { description: 'Running entry or null' } } },
    },
    '/time/start': {
      post: { tags: ['Time Tracking'], summary: 'Start a timer on a task (stops any existing)', responses: { '200': { description: 'Time entry started' } } },
    },
    '/time/stop': {
      post: { tags: ['Time Tracking'], summary: 'Stop the running timer', responses: { '200': { description: 'Time entry completed with duration_seconds' } } },
    },
    '/time/entries': {
      post: { tags: ['Time Tracking'], summary: 'Log a manual time entry', responses: { '201': { description: 'Entry created' } } },
    },
    '/time/report': {
      get: { tags: ['Time Tracking'], summary: 'Time report grouped by user and task', parameters: [{ name: 'board_id', in: 'query', schema: { type: 'string' } }, { name: 'start', in: 'query', schema: { type: 'string', format: 'date' } }, { name: 'end', in: 'query', schema: { type: 'string', format: 'date' } }], responses: { '200': { description: 'Grouped totals' } } },
    },
    '/templates': {
      get: { tags: ['Templates'], summary: 'List board templates (global + tenant)', responses: { '200': { description: 'Template list' } } },
    },
    '/boards/{boardId}/save-as-template': {
      post: { tags: ['Templates'], summary: 'Save board as a template (snapshot)', parameters: [{ name: 'boardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Template created' } } },
    },
    '/templates/{templateId}/apply': {
      post: { tags: ['Templates'], summary: 'Create a new board from a template', parameters: [{ name: 'templateId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Board created from template' } } },
    },
    '/dashboards': {
      get:  { tags: ['Dashboards'], summary: 'List dashboards (own + non-private)', responses: { '200': { description: 'Dashboard list' } } },
      post: { tags: ['Dashboards'], summary: 'Create a dashboard', responses: { '201': { description: 'Dashboard created' } } },
    },
    '/dashboards/{dashboardId}': {
      patch:  { tags: ['Dashboards'], summary: 'Update dashboard name/layout', parameters: [{ name: 'dashboardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
      delete: { tags: ['Dashboards'], summary: 'Delete dashboard', parameters: [{ name: 'dashboardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '204': { description: 'Deleted' } } },
    },
    '/dashboards/{dashboardId}/widgets': {
      post: { tags: ['Dashboards'], summary: 'Add a widget to a dashboard', parameters: [{ name: 'dashboardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Widget added' } } },
    },
    '/dashboards/{dashboardId}/widgets/{widgetId}': {
      patch:  { tags: ['Dashboards'], summary: 'Update widget config/position', parameters: [{ name: 'dashboardId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'widgetId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
      delete: { tags: ['Dashboards'], summary: 'Remove a widget', parameters: [{ name: 'dashboardId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'widgetId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '204': { description: 'Removed' } } },
    },
    '/dashboards/{dashboardId}/data': {
      get: { tags: ['Dashboards'], summary: 'Batched widget data (60s in-process cache)', parameters: [{ name: 'dashboardId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Widget datasets keyed by widget ID' } } },
    },
    '/goals': {
      get:  { tags: ['Goals'], summary: 'List goals for a workspace', parameters: [{ name: 'workspace_id', in: 'query', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Goals with targets and progress' } } },
      post: { tags: ['Goals'], summary: 'Create a goal', responses: { '201': { description: 'Goal created' } } },
    },
    '/goals/{goalId}': {
      patch:  { tags: ['Goals'], summary: 'Update goal', parameters: [{ name: 'goalId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
      delete: { tags: ['Goals'], summary: 'Delete goal', parameters: [{ name: 'goalId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '204': { description: 'Deleted' } } },
    },
    '/goals/{goalId}/targets': {
      post: { tags: ['Goals'], summary: 'Add a target to a goal', parameters: [{ name: 'goalId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Target added' } } },
    },
    '/goals/{goalId}/targets/{targetId}': {
      patch:  { tags: ['Goals'], summary: 'Update target value (manual) or recompute (task_completion)', parameters: [{ name: 'goalId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'targetId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
      delete: { tags: ['Goals'], summary: 'Delete a target', parameters: [{ name: 'goalId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'targetId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '204': { description: 'Deleted' } } },
    },
    '/goals/{goalId}/progress': {
      get: { tags: ['Goals'], summary: 'Computed progress for goal and each target', parameters: [{ name: 'goalId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Progress data' } } },
    },
    '/ai/task-breakdown': {
      post: { tags: ['AI — Projects'], summary: 'Suggest subtasks for a task (user confirms before creation)', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { taskId: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' } } } } } }, responses: { '200': { description: 'Suggested subtasks array' }, '503': { description: 'AI unavailable' } } },
    },
    '/ai/parse-task': {
      post: { tags: ['AI — Projects'], summary: 'Parse natural-language text into a structured task draft', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['text'], properties: { text: { type: 'string', example: 'Buy domain by friday @sara #marketing' }, boardId: { type: 'string' } } } } } }, responses: { '200': { description: 'Task draft (title, dueDate, assigneeIds, tagIds, priority)' }, '503': { description: 'AI unavailable' } } },
    },
    '/ai/standup': {
      post: { tags: ['AI — Projects'], summary: 'Generate standup summary for a board (last 24h)', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['boardId'], properties: { boardId: { type: 'string' }, since: { type: 'string', format: 'date-time' } } } } } }, responses: { '200': { description: 'Markdown summary + per-member breakdown' }, '503': { description: 'AI unavailable' } } },
    },
    '/ai/sprint-report': {
      post: { tags: ['AI — Projects'], summary: 'Generate narrative sprint report with velocity stats', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['sprintId'], properties: { sprintId: { type: 'string' } } } } } }, responses: { '200': { description: 'Narrative, velocity, carryover, highlights' }, '503': { description: 'AI unavailable' } } },
    },
    '/ai/field-autofill': {
      post: { tags: ['AI — Projects'], summary: 'Suggest a value for an empty field (always user-confirmed)', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['taskId','fieldId'], properties: { taskId: { type: 'string' }, fieldId: { type: 'string' } } } } } }, responses: { '200': { description: 'Suggestion with value and explanation' }, '503': { description: 'AI unavailable' } } },
    },
    '/ai/channel-action-items': {
      post: { tags: ['AI — Projects'], summary: 'Extract actionable tasks from a channel\'s recent messages', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['channelId'], properties: { channelId: { type: 'string' }, limit: { type: 'integer', default: 50 } } } } } }, responses: { '200': { description: 'Array of task drafts (title, description, priority, assigneeHint)' }, '503': { description: 'AI unavailable' } } },
    },
    '/analytics/pm': {
      get: { tags: ['Analytics'], summary: 'PM metrics: tasks created/completed per day, automation runs, time logged, top boards', parameters: [{ name: 'workspace_id', in: 'query', schema: { type: 'string' } }, { name: 'days', in: 'query', schema: { type: 'integer', default: 30 } }], responses: { '200': { description: 'PM analytics data' } } },
    },
    '/search/backfill-tasks': {
      post: { tags: ['Search'], summary: 'Admin: backfill task embeddings for semantic search (batches of 50)', responses: { '200': { description: 'Backfill progress' } } },
    },

// ── Zoom Integration ─────────────────────────────────────────────────────
    '/integrations/zoom/status': {
      get: {
        tags: ['Zoom'], summary: 'Get Zoom connection status for the authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Connection status', content: { 'application/json': { schema: { type: 'object', properties: { connected: { type: 'boolean' }, email: { type: 'string', nullable: true } } } } } },
        },
      },
    },
    '/integrations/zoom/connect': {
      get: {
        tags: ['Zoom'], summary: 'Redirect user to Zoom OAuth authorization page',
        security: [{ bearerAuth: [] }],
        responses: {
          '302': { description: 'Redirect to Zoom OAuth' },
          '422': { description: 'Zoom not configured on this platform' },
        },
      },
    },
    '/integrations/zoom/meeting': {
      post: {
        tags: ['Zoom'], summary: 'Create an instant Zoom meeting',
        security: [{ bearerAuth: [] }],
        requestBody: { required: false, content: { 'application/json': { schema: { type: 'object', properties: { topic: { type: 'string', example: 'Team Standup' } } } } } },
        responses: {
          '201': { description: 'Meeting created', content: { 'application/json': { schema: { type: 'object', properties: { join_url: { type: 'string' }, meeting_id: { type: 'string' }, password: { type: 'string' }, topic: { type: 'string' } } } } } },
          '422': { description: 'Zoom account not connected', content: { 'application/json': { schema: { type: 'object', properties: { notConnected: { type: 'boolean' } } } } } },
        },
      },
    },
    '/integrations/zoom/disconnect': {
      delete: {
        tags: ['Zoom'], summary: 'Disconnect the Zoom account for the authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Zoom disconnected successfully' },
          '404': { description: 'Zoom account not connected' },
        },
      },
    },

// ── Jitsi Integration ─────────────────────────────────────────────────────
    '/integrations/jitsi/meeting': {
      post: {
        tags: ['Jitsi'], summary: 'Create an instant Jitsi video call (no account needed)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { topic: { type: 'string', example: 'Weekly standup' } },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Jitsi room URL',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    url:   { type: 'string', example: 'https://meet.jit.si/pulse-weekly-standup-x4f2' },
                    room:  { type: 'string', example: 'pulse-weekly-standup-x4f2' },
                    topic: { type: 'string', nullable: true },
                  },
                },
              },
            },
          },
        },
      },
    },

// ── Google Meet Integration ───────────────────────────────────────────────
    '/integrations/google-meet/status': {
      get: {
        tags: ['Google Meet'], summary: 'Get Google Meet connection status for the authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Connection status',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    connected: { type: 'boolean' },
                    email:     { type: 'string', nullable: true },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/integrations/google-meet/connect': {
      get: {
        tags: ['Google Meet'], summary: 'Redirect user to Google OAuth authorization page',
        security: [{ bearerAuth: [] }],
        responses: {
          '302': { description: 'Redirect to Google OAuth' },
          '422': { description: 'Google Meet not configured on this platform' },
        },
      },
    },
    '/integrations/google-meet/callback': {
      get: {
        tags: ['Google Meet'], summary: 'Handle Google OAuth callback, store tokens',
        responses: {
          '302': { description: 'Redirect to /google-meet-connected on the frontend' },
        },
      },
    },
    '/integrations/google-meet/meeting': {
      post: {
        tags: ['Google Meet'], summary: 'Create an instant Google Meet',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': {
            description: 'Google Meet space details',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    meetingUri:  { type: 'string' },
                    meetingCode: { type: 'string' },
                    name:        { type: 'string' },
                  },
                },
              },
            },
          },
          '422': { description: 'Google Meet account not connected', content: { 'application/json': { schema: { type: 'object', properties: { notConnected: { type: 'boolean' } } } } } },
        },
      },
    },
    '/integrations/google-meet/disconnect': {
      delete: {
        tags: ['Google Meet'], summary: 'Disconnect the Google Meet account for the authenticated user',
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Google Meet disconnected successfully' },
          '404': { description: 'Google Meet account not connected' },
        },
      },
    },

// ── Super Admin — Audit ───────────────────────────────────────────────────
    '/super-admin/audit': {
      get: {
        tags: ['Super Admin — Audit'], summary: 'Platform-wide audit log',
        security: [{ superAdminAuth: [] }],
        parameters: [
          { name: 'action',     in: 'query', schema: { type: 'string' } },
          { name: 'tenant_id',  in: 'query', schema: { type: 'string', format: 'uuid' } },
          { name: 'start_date', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'end_date',   in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'limit',      in: 'query', schema: { type: 'integer', default: 50 } },
          { name: 'offset',     in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: { '200': { description: 'Audit events' } },
      },
    },
  },
};

export default spec;
