import { Router, Response } from 'express';
import { query } from '../../database/db';
import { requireAuth } from '../../middleware/auth';
import { AuthRequest } from '../../types';
import { ok, created, badRequest, notFound, forbidden, serverError } from '../../utils/response';

// Ensure automations table exists
(async () => {
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS automations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id UUID NOT NULL,
        name VARCHAR(100) NOT NULL,
        trigger_type VARCHAR(30) NOT NULL,
        trigger_channel_id UUID,
        trigger_keyword TEXT,
        action_type VARCHAR(30) NOT NULL,
        action_channel_id UUID,
        action_message TEXT,
        is_enabled BOOLEAN DEFAULT TRUE,
        created_by UUID NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
  } catch (err) {
    console.error('Failed to ensure automations table:', err);
  }
})();

const VALID_TRIGGER_TYPES = ['message_contains', 'message_in_channel', 'user_joins_channel', 'reaction_added'];
const VALID_ACTION_TYPES = ['send_message', 'notify_channel', 'create_task'];

// Helper to process automations — exported for use by other modules
export async function processAutomations(
  tenantId: string,
  triggerType: string,
  context: {
    channel_id?: string;
    message_content?: string;
    user_id?: string;
    emoji?: string;
  }
): Promise<void> {
  try {
    // Build query to find matching automations
    const filters: string[] = ['tenant_id = $1', 'trigger_type = $2', 'is_enabled = true'];
    const params: unknown[] = [tenantId, triggerType];
    let idx = 3;

    if (context.channel_id && (triggerType === 'message_in_channel' || triggerType === 'user_joins_channel')) {
      filters.push(`trigger_channel_id = $${idx++}`);
      params.push(context.channel_id);
    }

    const { rows: automations } = await query(
      `SELECT * FROM automations WHERE ${filters.join(' AND ')}`,
      params
    );

    for (const auto of automations) {
      // Check keyword match for message_contains
      if (triggerType === 'message_contains' && auto.trigger_keyword) {
        if (!context.message_content || !context.message_content.toLowerCase().includes(auto.trigger_keyword.toLowerCase())) {
          continue;
        }
      }

      // Execute action
      switch (auto.action_type) {
        case 'send_message': {
          if (auto.action_channel_id && auto.action_message) {
            await query(`
              INSERT INTO messages (channel_id, tenant_id, user_id, content)
              VALUES ($1, $2, $3, $4)
            `, [auto.action_channel_id, tenantId, auto.created_by, auto.action_message]);
          }
          break;
        }
        case 'notify_channel': {
          if (auto.action_channel_id && auto.action_message) {
            await query(`
              INSERT INTO messages (channel_id, tenant_id, user_id, content, metadata)
              VALUES ($1, $2, $3, $4, $5)
            `, [
              auto.action_channel_id, tenantId, auto.created_by,
              auto.action_message,
              JSON.stringify({ type: 'automation', automation_id: auto.id }),
            ]);
          }
          break;
        }
        case 'create_task': {
          // Create a task in the tasks table if it exists
          try {
            await query(`
              INSERT INTO tasks (tenant_id, title, created_by, channel_id, status)
              VALUES ($1, $2, $3, $4, 'open')
            `, [tenantId, auto.action_message || 'Automated task', auto.created_by, context.channel_id || null]);
          } catch {
            // tasks table may not exist, skip silently
          }
          break;
        }
      }
    }
  } catch (err) {
    console.error('processAutomations error:', err);
  }
}

const router = Router();
router.use(requireAuth);

// GET /automations — list automations for this tenant
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { rows } = await query(`
      SELECT a.*, u.display_name AS created_by_name
      FROM automations a
      LEFT JOIN users u ON u.id = a.created_by
      WHERE a.tenant_id = $1
      ORDER BY a.created_at DESC
    `, [req.user!.tenantId]);
    return ok(res, rows);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// POST /automations — create a new automation (admin only)
router.post('/', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) return forbidden(res, 'Admin access required');

  const { name, trigger_type, trigger_channel_id, trigger_keyword, action_type, action_channel_id, action_message } =
    req.body as {
      name: string; trigger_type: string; trigger_channel_id?: string; trigger_keyword?: string;
      action_type: string; action_channel_id?: string; action_message?: string;
    };

  if (!name || !trigger_type || !action_type) {
    return badRequest(res, 'name, trigger_type, and action_type are required');
  }
  if (!VALID_TRIGGER_TYPES.includes(trigger_type)) {
    return badRequest(res, `Invalid trigger_type. Must be one of: ${VALID_TRIGGER_TYPES.join(', ')}`);
  }
  if (!VALID_ACTION_TYPES.includes(action_type)) {
    return badRequest(res, `Invalid action_type. Must be one of: ${VALID_ACTION_TYPES.join(', ')}`);
  }

  try {
    const { rows } = await query(`
      INSERT INTO automations (tenant_id, name, trigger_type, trigger_channel_id, trigger_keyword,
                               action_type, action_channel_id, action_message, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [
      req.user!.tenantId, name, trigger_type,
      trigger_channel_id || null, trigger_keyword || null,
      action_type, action_channel_id || null, action_message || null,
      req.user!.id,
    ]);
    return created(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// PATCH /automations/:id — update an automation (admin only)
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) return forbidden(res, 'Admin access required');

  const { name, trigger_type, trigger_channel_id, trigger_keyword, action_type, action_channel_id, action_message, is_enabled } =
    req.body as {
      name?: string; trigger_type?: string; trigger_channel_id?: string; trigger_keyword?: string;
      action_type?: string; action_channel_id?: string; action_message?: string; is_enabled?: boolean;
    };

  if (trigger_type && !VALID_TRIGGER_TYPES.includes(trigger_type)) {
    return badRequest(res, `Invalid trigger_type. Must be one of: ${VALID_TRIGGER_TYPES.join(', ')}`);
  }
  if (action_type && !VALID_ACTION_TYPES.includes(action_type)) {
    return badRequest(res, `Invalid action_type. Must be one of: ${VALID_ACTION_TYPES.join(', ')}`);
  }

  try {
    const { rows } = await query(`
      UPDATE automations SET
        name = COALESCE($1, name),
        trigger_type = COALESCE($2, trigger_type),
        trigger_channel_id = COALESCE($3, trigger_channel_id),
        trigger_keyword = COALESCE($4, trigger_keyword),
        action_type = COALESCE($5, action_type),
        action_channel_id = COALESCE($6, action_channel_id),
        action_message = COALESCE($7, action_message),
        is_enabled = COALESCE($8, is_enabled)
      WHERE id = $9 AND tenant_id = $10
      RETURNING *
    `, [
      name ?? null, trigger_type ?? null, trigger_channel_id ?? null,
      trigger_keyword ?? null, action_type ?? null, action_channel_id ?? null,
      action_message ?? null, is_enabled ?? null,
      req.params.id, req.user!.tenantId,
    ]);
    if (!rows.length) return notFound(res, 'Automation not found');
    return ok(res, rows[0]);
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

// DELETE /automations/:id — delete an automation (admin only)
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  if (!['admin', 'owner'].includes(req.user!.role)) return forbidden(res, 'Admin access required');

  try {
    const { rows } = await query(
      `DELETE FROM automations WHERE id = $1 AND tenant_id = $2 RETURNING id`,
      [req.params.id, req.user!.tenantId]
    );
    if (!rows.length) return notFound(res, 'Automation not found');
    return ok(res, null, 'Automation deleted');
  } catch (err) {
    console.error(err);
    return serverError(res);
  }
});

export default router;
