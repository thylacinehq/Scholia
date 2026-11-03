import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, notFound, forbidden, serverError } from '../../utils/response';

const router = Router();
router.use(requireAuth);

// GET /channels/:id/analytics — channel-level analytics
router.get('/channels/:id/analytics', async (req: AuthRequest, res: Response) => {
  const channelId = req.params.id;
  const tenantId = req.user!.tenantId;

  try {
    // Verify channel exists and user has access (admin or member)
    const { rows: channel } = await query(
      `SELECT id FROM channels WHERE id = $1 AND tenant_id = $2`,
      [channelId, tenantId]
    );
    if (!channel.length) return notFound(res, 'Channel not found');

    const isAdmin = ['admin', 'owner'].includes(req.user!.role);
    if (!isAdmin) {
      const { rows: membership } = await query(
        `SELECT 1 FROM channel_members WHERE channel_id = $1 AND user_id = $2`,
        [channelId, req.user!.id]
      );
      if (!membership.length) return forbidden(res, 'Not a channel member');
    }

    const [
      messageCounts,
      mostActiveMembers,
      peakHours,
      avgResponseTime,
      memberCount,
    ] = await Promise.all([
      // Message counts: today, this week, this month, total
      query(`
        SELECT
          COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE) AS messages_today,
          COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('week', CURRENT_DATE)) AS messages_this_week,
          COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('month', CURRENT_DATE)) AS messages_this_month,
          COUNT(*) AS total_messages
        FROM messages
        WHERE channel_id = $1 AND tenant_id = $2 AND is_deleted = false
      `, [channelId, tenantId]),

      // Top 5 most active members
      query(`
        SELECT u.display_name, COUNT(m.id) AS message_count
        FROM messages m
        JOIN users u ON u.id = m.user_id
        WHERE m.channel_id = $1 AND m.tenant_id = $2 AND m.is_deleted = false
        GROUP BY u.id, u.display_name
        ORDER BY message_count DESC
        LIMIT 5
      `, [channelId, tenantId]),

      // Peak hours: message count per hour (0-23)
      query(`
        SELECT EXTRACT(HOUR FROM created_at)::int AS hour, COUNT(*) AS message_count
        FROM messages
        WHERE channel_id = $1 AND tenant_id = $2 AND is_deleted = false
        GROUP BY hour
        ORDER BY hour ASC
      `, [channelId, tenantId]),

      // Average response time (avg time between consecutive messages in minutes)
      query(`
        SELECT COALESCE(
          ROUND(AVG(EXTRACT(EPOCH FROM (created_at - prev_created_at)) / 60)::numeric, 2),
          0
        ) AS avg_response_time_minutes
        FROM (
          SELECT created_at,
            LAG(created_at) OVER (ORDER BY created_at) AS prev_created_at
          FROM messages
          WHERE channel_id = $1 AND tenant_id = $2 AND is_deleted = false
        ) sub
        WHERE prev_created_at IS NOT NULL
      `, [channelId, tenantId]),

      // Member count
      query(`
        SELECT COUNT(*) AS member_count
        FROM channel_members
        WHERE channel_id = $1
      `, [channelId]),
    ]);

    // Build peak_hours array with all 24 hours
    const peakHoursMap: Record<number, number> = {};
    for (const row of peakHours.rows) {
      peakHoursMap[row.hour] = parseInt(row.message_count);
    }
    const peakHoursArray = Array.from({ length: 24 }, (_, i) => ({
      hour: i,
      message_count: peakHoursMap[i] || 0,
    }));

    const counts = messageCounts.rows[0];

    return ok(res, {
      messages_today: parseInt(counts.messages_today),
      messages_this_week: parseInt(counts.messages_this_week),
      messages_this_month: parseInt(counts.messages_this_month),
      total_messages: parseInt(counts.total_messages),
      most_active_members: mostActiveMembers.rows.map(r => ({
        display_name: r.display_name,
        message_count: parseInt(r.message_count),
      })),
      peak_hours: peakHoursArray,
      avg_response_time_minutes: parseFloat(avgResponseTime.rows[0].avg_response_time_minutes),
      member_count: parseInt(memberCount.rows[0].member_count),
    });
  } catch (err) {
    console.error('Channel analytics error:', err);
    return serverError(res);
  }
});

export default router;
