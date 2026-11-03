import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import http from 'http';
import path from 'path';
import fs from 'fs';
import swaggerUi from 'swagger-ui-express';
import swaggerSpec from './swagger/spec';

dotenv.config();

import superAdminAuthRoutes from './modules/auth/super-admin.routes';
import tenantRoutes from './modules/tenants/tenants.routes';
import emailSettingsRoutes from './modules/email-settings/email-settings.routes';
import aiProvidersRoutes from './modules/ai-providers/ai-providers.routes';
import saAuditRoutes from './modules/tenants/sa-audit.routes';
import saPlatformAnalyticsRoutes from './modules/tenants/sa-platform-analytics.routes';
import platformSettingsRoutes from './modules/tenants/platform-settings.routes';
import authRoutes from './modules/auth/auth.routes';
import workspaceRoutes from './modules/workspace/workspace.routes';
import channelRoutes from './modules/channels/channels.routes';
import messageRoutes from './modules/messages/messages.routes';
import userRoutes from './modules/users/users.routes';
import notificationRoutes from './modules/notifications/notifications.routes';
import fileRoutes from './modules/files/files.routes';
import searchRoutes from './modules/search/search.routes';
import focusRoutes from './modules/focus/focus.routes';
import analyticsRoutes from './modules/analytics/analytics.routes';
import auditRoutes from './modules/audit/audit.routes';
import webhooksRoutes from './modules/webhooks/webhooks.routes';
import bookmarksRoutes from './modules/channels/bookmarks.routes';
import scheduledRoutes, { processScheduledMessages } from './modules/messages/scheduled.routes';
import draftsRoutes from './modules/messages/drafts.routes';
import remindersRoutes, { processReminders } from './modules/messages/reminders.routes';
import summarizeRoutes from './modules/messages/summarize.routes';
import pollsRoutes from './modules/polls/polls.routes';
import sectionsRoutes from './modules/channels/sections.routes';
import invitesRoutes, { getInviteInfo, consumeInvite } from './modules/workspace/invites.routes';
import totpRoutes from './modules/auth/totp.routes';
import emojisRoutes from './modules/emojis/emojis.routes';
import savedRoutes from './modules/messages/saved.routes';
import tasksRoutes from './modules/tasks/tasks.routes';
import spacesRoutes from './modules/projects/spaces.routes';
import boardsRoutes from './modules/projects/boards.routes';
import fieldsRoutes from './modules/projects/fields.routes';
import tasksV2Routes from './modules/projects/tasks-v2.routes';
import sprintsRoutes from './modules/projects/sprints.routes';
import timeRoutes from './modules/projects/time.routes';
import { ensurePMTables } from './modules/projects/pm-schema';
import { processPMNotifications } from './modules/projects/pm-scheduler';
import formsRoutes from './modules/projects/forms.routes';
import templatesRoutes from './modules/projects/templates.routes';
import digestRoutes from './modules/digest/digest.routes';
import channelAnalyticsRoutes from './modules/analytics/channel-analytics.routes';
import workspaceAuditRoutes from './modules/audit/workspace-audit.routes';
import automationsRoutes from './modules/automations/automations.routes';
import dashboardsRoutes from './modules/projects/dashboard.routes';
import goalsRoutes from './modules/projects/goals.routes';
import aiProjectsRoutes from './modules/projects/ai-projects.routes';
import zoomRoutes from './modules/integrations/zoom.routes';
import jitsiRoutes from './modules/integrations/jitsi.routes';
import googleMeetRoutes from './modules/integrations/google-meet.routes';
import { setupWebSocket, getConnectionCount } from './websocket/ws-server';
import { query as dbQuery } from './database/db';
import { ensureIndexes } from './database/indexes';
import { ensureEmbeddingsTable } from './utils/embeddings';

const app = express();
const server = http.createServer(app);

// Security
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: false,
}));

// CORS
app.use(cors({
  origin: [
    process.env.FRONTEND_URL || 'http://localhost:9901',
    'http://localhost:9901',
    'http://127.0.0.1:9901',
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Slug'],
}));

app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/auth', authLimiter);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'pulse-api', version: '1.0.0' });
});

const startTime = Date.now();

// Detailed health dashboard
app.get('/health/detailed', async (_req, res) => {
  const result: {
    status: string;
    postgres: { ok: boolean; latency_ms: number };
    redis: { ok: boolean; latency_ms: number };
    websocket: { connections: number };
    uptime_seconds: number;
  } = {
    status: 'ok',
    postgres: { ok: false, latency_ms: 0 },
    redis: { ok: false, latency_ms: 0 },
    websocket: { connections: getConnectionCount() },
    uptime_seconds: Math.floor((Date.now() - startTime) / 1000),
  };

  // Check PostgreSQL
  try {
    const pgStart = Date.now();
    await dbQuery('SELECT 1');
    result.postgres = { ok: true, latency_ms: Date.now() - pgStart };
  } catch {
    result.status = 'degraded';
    result.postgres = { ok: false, latency_ms: 0 };
  }

  // Check Redis
  try {
    const { createClient } = await import('redis');
    const redisClient = createClient({ url: process.env.REDIS_URL || 'redis://localhost:9903' });
    const redisStart = Date.now();
    await redisClient.connect();
    await redisClient.ping();
    result.redis = { ok: true, latency_ms: Date.now() - redisStart };
    await redisClient.disconnect();
  } catch {
    result.status = 'degraded';
    result.redis = { ok: false, latency_ms: 0 };
  }

  const statusCode = result.status === 'ok' ? 200 : 503;
  return res.status(statusCode).json(result);
});

// ===== SUPER ADMIN ROUTES =====
app.use('/api/super-admin/auth', superAdminAuthRoutes);
app.use('/api/super-admin/tenants', tenantRoutes);
app.use('/api/super-admin/email-settings', emailSettingsRoutes);
app.use('/api/super-admin/ai-providers', aiProvidersRoutes);
app.use('/api/super-admin/audit', saAuditRoutes);
app.use('/api/super-admin/platform-analytics', saPlatformAnalyticsRoutes);
app.use('/api/super-admin/platform-settings', platformSettingsRoutes);

// ===== API DOCUMENTATION =====
app.get('/api/docs/openapi.json', (_req, res) => res.json(swaggerSpec));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customSiteTitle: 'Pulse API Docs',
  swaggerOptions: { persistAuthorization: true },
}));

// ===== TENANT APP ROUTES =====
app.use('/api/auth', authRoutes);
app.use('/api/workspaces', workspaceRoutes);
app.use('/api/channels', channelRoutes);
app.use('/api', messageRoutes);
app.use('/api/users', userRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/focus', focusRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/webhooks', webhooksRoutes);
app.use('/api/channels/:channelId/bookmarks', bookmarksRoutes);
app.use('/api/messages', scheduledRoutes);
app.use('/api/messages', draftsRoutes);
app.use('/api/messages', remindersRoutes);
app.use('/api/messages', summarizeRoutes);
app.use('/api/polls', pollsRoutes);
app.use('/api', sectionsRoutes);
app.use('/api/workspaces/:workspaceId/invites', invitesRoutes);
app.use('/api/auth/totp', totpRoutes);
app.use('/api/emojis', emojisRoutes);
app.use('/api/messages', savedRoutes);
app.use('/api/tasks', tasksRoutes);
app.use('/api', tasksRoutes);
app.use('/api/digest', digestRoutes);
app.use('/api', channelAnalyticsRoutes);
app.use('/api/audit', workspaceAuditRoutes);
app.use('/api/automations', automationsRoutes);

// ===== PROJECTS (PM SUITE) =====
app.use('/api/spaces', spacesRoutes);
app.use('/api/boards', boardsRoutes);
app.use('/api/fields', fieldsRoutes);
app.use('/api', fieldsRoutes); // for /api/boards/:boardId/fields and /api/tasks/:taskId/fields/:fieldId
app.use('/api/tasks', tasksV2Routes);
app.use('/api/projects', tasksV2Routes); // aliased: /api/projects/my-work, /api/projects/tags
app.use('/api', sprintsRoutes); // /api/boards/:boardId/sprints, /api/sprints/:id/*
app.use('/api', timeRoutes);   // /api/time/*, /api/tasks/:taskId/time
app.use('/api', formsRoutes);  // /api/boards/:boardId/forms, /api/forms/:id/*, /api/forms/:id/submissions
app.use('/f', formsRoutes);    // public: /f/:slug GET/POST
app.use('/api', templatesRoutes); // /api/templates, /api/boards/:boardId/save-as-template, /api/templates/:id/apply
app.use('/api/dashboards', dashboardsRoutes);
app.use('/api/goals', goalsRoutes);
app.use('/api/ai', aiProjectsRoutes);
app.use('/api/integrations/zoom', zoomRoutes);
app.use('/api/integrations/jitsi', jitsiRoutes);
app.use('/api/integrations/google-meet', googleMeetRoutes);

// Public invite join endpoint
app.get('/api/join/:token', async (req, res) => {
  try {
    const invite = await getInviteInfo(req.params.token);
    if (!invite) return res.status(404).json({ success: false, error: 'Invite not found or expired' });
    return res.json({ success: true, data: {
      workspace_name: invite.workspace_name,
      tenant_name: invite.tenant_name,
      tenant_slug: invite.tenant_slug,
    }});
  } catch { return res.status(500).json({ success: false, error: 'Server error' }); }
});

app.post('/api/join/:token', async (req: express.Request & { user?: { id: string } }, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }
  // Extract userId from JWT (simple decode for workspace join)
  try {
    const jwt = await import('jsonwebtoken');
    const payload = jwt.default.verify(authHeader.slice(7), process.env.JWT_SECRET || 'secret') as { sub: string };
    const success = await consumeInvite(req.params.token, payload.sub);
    if (!success) return res.status(400).json({ success: false, error: 'Invalid or expired invite' });
    return res.json({ success: true });
  } catch {
    return res.status(401).json({ success: false, error: 'Invalid token' });
  }
});

// File uploads directories
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
const emojiDir = path.join(uploadsDir, 'emoji');
if (!fs.existsSync(emojiDir)) fs.mkdirSync(emojiDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

// WebSocket setup
setupWebSocket(server);

// Scheduled messages worker
setInterval(processScheduledMessages, 30_000);
setInterval(processReminders, 30_000);
setInterval(processPMNotifications, 30_000);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// Global error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, error: 'Internal server error' });
});

const PORT = parseInt(process.env.PORT || '9900', 10);
server.listen(PORT, () => {
  console.log(`
  ╔═══════════════════════════════════════╗
  ║   PULSE API SERVER                    ║
  ║   Running on http://localhost:${PORT}  ║
  ║   Environment: ${(process.env.NODE_ENV || 'development').padEnd(21)}║
  ╚═══════════════════════════════════════╝
  `);

  // Ensure database indexes after server starts
  ensureIndexes().catch((err) => console.error('ensureIndexes failed:', err));
  ensureEmbeddingsTable().catch((err) => console.error('ensureEmbeddingsTable failed:', err));
  ensurePMTables().catch((err) => console.error('ensurePMTables failed:', err));
});

export default server;
