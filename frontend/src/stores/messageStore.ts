import { create } from 'zustand';

export interface Reaction {
  emoji: string;
  count: number;
  user_ids: string[];
}

export interface FileAttachment {
  id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  storage_url: string;
  thumbnail_url?: string;
}

export interface Message {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  thread_id?: string;
  thread_count: number;
  last_reply_at?: string;
  priority: 'urgent' | 'normal';
  is_edited: boolean;
  is_deleted: boolean;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
  // Joined fields
  display_name: string;
  avatar_url?: string;
  status_emoji?: string;
  presence?: string;
  reactions?: Reaction[] | null;
  files?: FileAttachment[] | null;
  link_previews?: { url: string; title?: string; description?: string; image?: string; site_name?: string; favicon?: string }[];
  metadata?: Record<string, unknown>;
  // Local UI state
  _threadMessages?: Message[];
  _threadLoaded?: boolean;
}

interface MessageState {
  messagesByChannel: Record<string, Message[]>;
  activeThread: string | null;
  typingUsers: Record<string, { userId: string; displayName: string; ts: number }[]>;
  setMessages: (channelId: string, messages: Message[]) => void;
  prependMessages: (channelId: string, messages: Message[]) => void;
  addMessage: (message: Message) => void;
  updateMessage: (id: string, updates: Partial<Message>) => void;
  deleteMessage: (id: string, channelId: string) => void;
  addReaction: (messageId: string, emoji: string, userId: string) => void;
  removeReaction: (messageId: string, emoji: string, userId: string) => void;
  setThreadMessages: (parentId: string, channelId: string, messages: Message[]) => void;
  setActiveThread: (messageId: string | null) => void;
  setTyping: (channelId: string, userId: string, displayName: string, active: boolean) => void;
}

export const useMessageStore = create<MessageState>((set) => ({
  messagesByChannel: {},
  activeThread: null,
  typingUsers: {},

  setMessages: (channelId, messages) =>
    set(s => ({ messagesByChannel: { ...s.messagesByChannel, [channelId]: messages } })),

  prependMessages: (channelId, messages) =>
    set(s => ({
      messagesByChannel: {
        ...s.messagesByChannel,
        [channelId]: [...messages, ...(s.messagesByChannel[channelId] || [])],
      },
    })),

  addMessage: (message) =>
    set(s => {
      const existing = s.messagesByChannel[message.channel_id] || [];
      if (existing.find(m => m.id === message.id)) return s;
      return {
        messagesByChannel: {
          ...s.messagesByChannel,
          [message.channel_id]: [...existing, message],
        },
      };
    }),

  updateMessage: (id, updates) =>
    set(s => {
      const newMap = { ...s.messagesByChannel };
      for (const channelId in newMap) {
        const msgs = newMap[channelId];
        const idx = msgs.findIndex(m => m.id === id);
        if (idx !== -1) {
          newMap[channelId] = msgs.map(m => m.id === id ? { ...m, ...updates } : m);
          break;
        }
      }
      return { messagesByChannel: newMap };
    }),

  deleteMessage: (id, channelId) =>
    set(s => ({
      messagesByChannel: {
        ...s.messagesByChannel,
        [channelId]: (s.messagesByChannel[channelId] || []).map(m =>
          m.id === id ? { ...m, is_deleted: true, content: '[Message deleted]' } : m
        ),
      },
    })),

  addReaction: (messageId, emoji, userId) =>
    set(s => {
      const newMap = { ...s.messagesByChannel };
      for (const channelId in newMap) {
        const msgs = newMap[channelId];
        const idx = msgs.findIndex(m => m.id === messageId);
        if (idx !== -1) {
          const msg = msgs[idx];
          const reactions = [...(msg.reactions || [])];
          const r = reactions.find(r => r.emoji === emoji);
          if (r) {
            if (!r.user_ids.includes(userId)) {
              r.count++; r.user_ids.push(userId);
            }
          } else {
            reactions.push({ emoji, count: 1, user_ids: [userId] });
          }
          newMap[channelId] = msgs.map((m, i) => i === idx ? { ...m, reactions } : m);
          break;
        }
      }
      return { messagesByChannel: newMap };
    }),

  removeReaction: (messageId, emoji, userId) =>
    set(s => {
      const newMap = { ...s.messagesByChannel };
      for (const channelId in newMap) {
        const msgs = newMap[channelId];
        const idx = msgs.findIndex(m => m.id === messageId);
        if (idx !== -1) {
          const msg = msgs[idx];
          const reactions = (msg.reactions || [])
            .map(r => r.emoji === emoji
              ? { ...r, count: r.count - 1, user_ids: r.user_ids.filter(id => id !== userId) }
              : r
            ).filter(r => r.count > 0);
          newMap[channelId] = msgs.map((m, i) => i === idx ? { ...m, reactions } : m);
          break;
        }
      }
      return { messagesByChannel: newMap };
    }),

  setThreadMessages: (parentId, channelId, messages) =>
    set(s => ({
      messagesByChannel: {
        ...s.messagesByChannel,
        [channelId]: (s.messagesByChannel[channelId] || []).map(m =>
          m.id === parentId ? { ...m, _threadMessages: messages, _threadLoaded: true } : m
        ),
      },
    })),

  setActiveThread: (messageId) => set({ activeThread: messageId }),

  setTyping: (channelId, userId, displayName, active) =>
    set(s => {
      const existing = (s.typingUsers[channelId] || []).filter(t => t.userId !== userId);
      const updated = active
        ? [...existing, { userId, displayName, ts: Date.now() }]
        : existing;
      return { typingUsers: { ...s.typingUsers, [channelId]: updated } };
    }),
}));
