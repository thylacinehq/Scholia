import { query } from './db';

export async function ensureIndexes(): Promise<void> {
  const indexes = [
    'CREATE INDEX IF NOT EXISTS idx_messages_channel_created ON messages (channel_id, created_at)',
    'CREATE INDEX IF NOT EXISTS idx_messages_user_id ON messages (user_id)',
    'CREATE INDEX IF NOT EXISTS idx_messages_tenant_created ON messages (tenant_id, created_at)',
    'CREATE INDEX IF NOT EXISTS idx_channel_members_channel_id ON channel_members (channel_id)',
    'CREATE INDEX IF NOT EXISTS idx_channel_members_user_id ON channel_members (user_id)',
    'CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at)',
    'CREATE INDEX IF NOT EXISTS idx_reactions_message_id ON reactions (message_id)',
    'CREATE INDEX IF NOT EXISTS idx_users_tenant_email ON users (tenant_id, email)',
  ];

  for (const sql of indexes) {
    try {
      await query(sql);
    } catch (err) {
      console.error('Index creation failed:', sql, err);
    }
  }

  console.log('Database indexes ensured');
}
