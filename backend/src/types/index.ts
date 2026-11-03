import { Request } from 'express';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    tenantId: string;
    email: string;
    role: string;
  };
}

export interface SuperAdminRequest extends Request {
  superAdmin?: {
    authenticated: boolean;
  };
}

export interface Tenant {
  id: string;
  organisation_name: string;
  legal_name?: string;
  slug: string;
  organisation_email: string;
  country_code: string;
  currency_code: string;
  plan: 'free' | 'starter' | 'pro' | 'business' | 'enterprise';
  status: 'active' | 'inactive' | 'suspended' | 'pending';
  notes?: string;
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string;
  tenant_id: string;
  email: string;
  username?: string;
  display_name: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  avatar_url?: string;
  status_text?: string;
  status_emoji?: string;
  presence: 'online' | 'away' | 'dnd' | 'offline';
  timezone: string;
  role: 'owner' | 'admin' | 'member' | 'guest';
  is_active: boolean;
  email_verified: boolean;
  last_active_at?: string;
  created_at: string;
}

export interface Channel {
  id: string;
  workspace_id: string;
  tenant_id: string;
  name: string;
  description?: string;
  topic?: string;
  type: 'public' | 'private' | 'dm' | 'group_dm';
  is_archived: boolean;
  created_by: string;
  created_at: string;
}

export interface Message {
  id: string;
  channel_id: string;
  tenant_id: string;
  user_id: string;
  content: string;
  content_html?: string;
  thread_id?: string;
  thread_count: number;
  last_reply_at?: string;
  priority: 'urgent' | 'normal';
  is_edited: boolean;
  is_deleted: boolean;
  is_pinned: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  tenant_id: string;
  type: 'mention' | 'thread_reply' | 'dm' | 'reaction' | 'channel_activity' | 'system';
  priority: 'urgent' | 'direct' | 'relevant' | 'low';
  source_message_id?: string;
  source_channel_id?: string;
  source_user_id?: string;
  preview?: string;
  is_read: boolean;
  created_at: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  meta?: {
    total?: number;
    page?: number;
    limit?: number;
    cursor?: string;
  };
}

export interface WsEvent {
  type: string;
  payload: Record<string, unknown>;
  tenantId?: string;
}
