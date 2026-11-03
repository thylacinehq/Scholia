import { create } from 'zustand';

export interface Channel {
  id: string;
  name: string;
  description?: string;
  topic?: string;
  type: 'public' | 'private' | 'dm' | 'group_dm';
  is_archived: boolean;
  member_count: number;
  unread_count: number;
  last_message_preview?: string;
  last_message_at?: string;
  notification_pref?: string;
  is_muted?: boolean;
  member_role?: string;
  workspace_id: string;
  created_by?: string;
  dm_user_id?: string;
  display_name?: string;
}

interface ChannelState {
  channels: Channel[];
  activeChannelId: string | null;
  setChannels: (channels: Channel[]) => void;
  setActiveChannel: (id: string) => void;
  updateChannel: (id: string, updates: Partial<Channel>) => void;
  addChannel: (channel: Channel) => void;
  markRead: (channelId: string) => void;
  incrementUnread: (channelId: string) => void;
}

export const useChannelStore = create<ChannelState>((set) => ({
  channels: [],
  activeChannelId: null,
  setChannels: (channels) => set({ channels }),
  setActiveChannel: (id) => set({ activeChannelId: id }),
  updateChannel: (id, updates) =>
    set(s => ({ channels: s.channels.map(c => c.id === id ? { ...c, ...updates } : c) })),
  addChannel: (channel) =>
    set(s => ({ channels: [channel, ...s.channels] })),
  markRead: (channelId) =>
    set(s => ({ channels: s.channels.map(c => c.id === channelId ? { ...c, unread_count: 0 } : c) })),
  incrementUnread: (channelId) =>
    set(s => ({ channels: s.channels.map(c => c.id === channelId ? { ...c, unread_count: (c.unread_count || 0) + 1 } : c) })),
}));
