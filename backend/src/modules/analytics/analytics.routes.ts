import { Router, Response } from 'express';
import { requireAuth } from '../../middleware/auth';
import pool from '../../database/db';
import { ok, forbidden, serverError } from '../../utils/response';
import { AuthRequest } from '../../types';

const router = Router();
router.use(requireAuth);

// GET /api/analytics/overview — workspace-level stats for admins
router.get('/overview', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) return forbidden(res);
  const tenantId = req.user!.tenantId;

  try {
    const [members, messages, channels, activeToday, msgTrend, topChannels, growth] = await Promise.all([
      // Total members
      pool.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE presence != 'offline') AS online
                  FROM users WHERE tenant_id = $1 AND is_active = true`, [tenantId]),

      // Messages total + today
      pool.query(`SELECT COUNT(*) AS total,
                  COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE) AS today,
                  COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') AS week
                  FROM messages WHERE tenant_id = $1 AND is_deleted = false`, [tenantId]),

      // Channels
      pool.query(`SELECT COUNT(*) AS total,
                  COUNT(*) FILTER (WHERE type = 'public') AS public_count,
                  COUNT(*) FILTER (WHERE type = 'dm') AS dm_count
                  FROM channels WHERE tenant_id = $1 AND is_archived = false`, [tenantId]),

      // Active users today
      pool.query(`SELECT COUNT(DISTINCT user_id) AS count
                  FROM messages WHERE tenant_id = $1 AND created_at >= CURRENT_DATE`, [tenantId]),

      // Message trend: last 14 days
      pool.query(`SELECT DATE(created_at) AS date, COUNT(*) AS count
                  FROM messages
                  WHERE tenant_id = $1 AND is_deleted = false
                    AND created_at >= NOW() - INTERVAL '14 days'
                  GROUP BY DATE(created_at)
                  ORDER BY date ASC`, [tenantId]),

      // Top channels by messages (last 7 days)
      pool.query(`SELECT c.name, c.type, COUNT(m.id) AS message_count,
                  COUNT(DISTINCT m.user_id) AS active_users
                  FROM messages m JOIN channels c ON c.id = m.channel_id
                  WHERE m.tenant_id = $1 AND m.is_deleted = false
                    AND m.created_at >= NOW() - INTERVAL '7 days'
                    AND m.thread_id IS NULL
                  GROUP BY c.id, c.name, c.type
                  ORDER BY message_count DESC LIMIT 8`, [tenantId]),

      // Member growth: last 30 days
      pool.query(`SELECT DATE(created_at) AS date, COUNT(*) AS new_members
                  FROM users
                  WHERE tenant_id = $1 AND created_at >= NOW() - INTERVAL '30 days'
                  GROUP BY DATE(created_at)
                  ORDER BY date ASC`, [tenantId]),
    ]);

    return ok(res, {
      members: {
        total: parseInt(members.rows[0].total),
        online: parseInt(members.rows[0].online),
      },
      messages: {
        total: parseInt(messages.rows[0].total),
        today: parseInt(messages.rows[0].today),
        week: parseInt(messages.rows[0].week),
      },
      channels: {
        total: parseInt(channels.rows[0].total),
        public: parseInt(channels.rows[0].public_count),
        dms: parseInt(channels.rows[0].dm_count),
      },
      activeToday: parseInt(activeToday.rows[0].count),
      messageTrend: msgTrend.rows,
      topChannels: topChannels.rows,
      memberGrowth: growth.rows,
    });
  } catch (err) {
    console.error('Analytics error:', err);
    return serverError(res);
  }
});

// GET /api/analytics/user/:id — individual user stats
router.get('/user/:id', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role) && req.params.id !== req.user!.id) {
    return forbidden(res);
  }
  const tenantId = req.user!.tenantId;
  const userId = req.params.id;

  try {
    const [stats, recentChannels] = await Promise.all([
      pool.query(`SELECT
        COUNT(*) AS total_messages,
        COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE) AS messages_today,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') AS messages_week,
        COUNT(*) FILTER (WHERE thread_id IS NOT NULL) AS thread_replies,
        (SELECT COUNT(*) FROM reactions WHERE user_id = $1) AS reactions_given
        FROM messages WHERE user_id = $1 AND tenant_id = $2 AND is_deleted = false`, [userId, tenantId]),

      pool.query(`SELECT c.name, c.type, COUNT(m.id) AS message_count
        FROM messages m JOIN channels c ON c.id = m.channel_id
        WHERE m.user_id = $1 AND m.tenant_id = $2 AND m.is_deleted = false
          AND m.created_at >= NOW() - INTERVAL '30 days'
        GROUP BY c.id, c.name, c.type
        ORDER BY message_count DESC LIMIT 5`, [userId, tenantId]),
    ]);

    return ok(res, { stats: stats.rows[0], topChannels: recentChannels.rows });
  } catch {
    return serverError(res);
  }
});

// GET /api/analytics/pm — PM suite metrics: tasks, automations, time tracking
router.get('/pm', async (req: AuthRequest, res: Response) => {
  const { tenantId } = req.user!;
  const { workspace_id, days = '30' } = req.query as { workspace_id?: string; days?: string };
  const lookback = `${Math.min(parseInt(days, 10) || 30, 90)} days`;

  try {
    const [tasksCreated, tasksCompleted, automationRuns, timeLogged, topBoards] = await Promise.all([
      // Tasks created per day (last N days)
      pool.query(`
        SELECT DATE(created_at) AS day, COUNT(*) AS count
        FROM tasks
        WHERE tenant_id = $1
          AND created_at >= NOW() - INTERVAL '${lookback}'
        GROUP BY day ORDER BY day ASC
      `, [tenantId]),

      // Tasks completed per day
      pool.query(`
        SELECT DATE(completed_at) AS day, COUNT(*) AS count
        FROM tasks
        WHERE tenant_id = $1
          AND completed_at IS NOT NULL
          AND completed_at >= NOW() - INTERVAL '${lookback}'
        GROUP BY day ORDER BY day ASC
      `, [tenantId]),

      // Automation runs per day
      pool.query(`
        SELECT DATE(last_run_at) AS day, SUM(run_count) AS count
        FROM automations
        WHERE tenant_id = $1
          AND last_run_at IS NOT NULL
          AND last_run_at >= NOW() - INTERVAL '${lookback}'
        GROUP BY day ORDER BY day ASC
      `, [tenantId]),

      // Time logged per day (hours)
      pool.query(`
        SELECT DATE(started_at) AS day,
               ROUND(SUM(COALESCE(duration_seconds, 0)) / 3600.0, 1) AS hours
        FROM time_entries
        WHERE tenant_id = $1
          AND started_at >= NOW() - INTERVAL '${lookback}'
        GROUP BY day ORDER BY day ASC
      `, [tenantId]),

      // Top boards by task activity
      pool.query(`
        SELECT b.id, b.name,
               COUNT(DISTINCT t.id) AS task_count,
               COUNT(DISTINCT t.id) FILTER (WHERE t.completed_at IS NOT NULL) AS completed_count,
               ROUND(SUM(COALESCE(te.duration_seconds, 0)) / 3600.0, 1) AS hours_logged
        FROM boards b
        LEFT JOIN tasks t ON t.board_id = b.id AND t.archived_at IS NULL
        LEFT JOIN time_entries te ON te.task_id = t.id
        WHERE b.tenant_id = $1
          AND b.archived_at IS NULL
          ${workspace_id ? 'AND b.space_id IN (SELECT id FROM spaces WHERE workspace_id = $2)' : ''}
        GROUP BY b.id, b.name
        ORDER BY task_count DESC
        LIMIT 10
      `, workspace_id ? [tenantId, workspace_id] : [tenantId]),
    ]);

    return ok(res, {
      tasksCreatedPerDay: tasksCreated.rows,
      tasksCompletedPerDay: tasksCompleted.rows,
      automationRunsPerDay: automationRuns.rows,
      timeLoggedPerDay: timeLogged.rows,
      topBoards: topBoards.rows,
    });
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
