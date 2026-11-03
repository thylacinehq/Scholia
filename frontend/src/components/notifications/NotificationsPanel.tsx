import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { useChannelStore } from '../../stores/channelStore';

interface Notification {
  id: string;
  type: string;
  priority: string;
  preview: string;
  is_read: boolean;
  created_at: string;
  source_channel_id: string;
  source_user_id: string;
  source_channel_name?: string;
  source_display_name?: string;
}

const PRIORITY_COLORS: Record<string, string> = {
  urgent: 'text-red-400 bg-red-500/10 border-red-500/20',
  direct: 'text-pulse-300 bg-pulse-500/10 border-pulse-500/20',
  relevant: 'text-blue-300 bg-blue-500/10 border-blue-500/20',
  low: 'text-dark-500 bg-dark-800 border-dark-700',
};

const TYPE_ICONS: Record<string, string> = {
  mention: '@',
  thread_reply: '💬',
  dm: '✉',
  reaction: '👍',
  channel_activity: '#',
  system: '⚙',
};

interface Props {
  onClose: () => void;
}

export default function NotificationsPanel({ onClose }: Props) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'unread'>('unread');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'urgent' | 'direct' | 'low'>('all');
  const [urgentTotal, setUrgentTotal] = useState(0);
  const { setActiveChannel } = useChannelStore();

  useEffect(() => {
    loadNotifications();
    loadUrgentCount();
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [priorityFilter]);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (priorityFilter !== 'all') params.set('priority', priorityFilter);
      const res = await api.get(`/notifications?${params.toString()}`);
      setNotifications(res.data.data || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const loadUrgentCount = async () => {
    try {
      const res = await api.get('/notifications/urgent-count');
      setUrgentTotal(res.data.data?.count || 0);
    } catch {
      // ignore
    }
  };

  const markRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));
    } catch { /* ignore */ }
  };

  const markAllRead = async () => {
    try {
      await api.post('/notifications/read-all');
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    } catch { /* ignore */ }
  };

  const handleClick = (n: Notification) => {
    markRead(n.id);
    if (n.source_channel_id) {
      setActiveChannel(n.source_channel_id);
      onClose();
    }
  };

  const displayed = filter === 'unread' ? notifications.filter(n => !n.is_read) : notifications;
  const unreadCount = notifications.filter(n => !n.is_read).length;

  return (
    <div className="fixed inset-0 z-50 flex"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <motion.div
        initial={{ x: -280, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: -280, opacity: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="relative w-96 max-w-full h-full bg-dark-900 border-r border-dark-800 flex flex-col shadow-2xl ml-[68px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-dark-800 flex-shrink-0">
          <div>
            <h2 className="font-bold text-dark-100 text-base">Notifications</h2>
            {unreadCount > 0 && (
              <p className="text-xs text-dark-500 mt-0.5">{unreadCount} unread</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button onClick={markAllRead} className="text-xs text-pulse-400 hover:text-pulse-300 font-medium">
                Mark all read
              </button>
            )}
            <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Read/unread filter tabs */}
        <div className="flex gap-1 px-4 py-2 border-b border-dark-800 flex-shrink-0">
          {(['unread', 'all'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors capitalize ${
                filter === f
                  ? 'bg-pulse-500/20 text-pulse-300 border border-pulse-500/30'
                  : 'text-dark-500 hover:text-dark-300 hover:bg-dark-800'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Priority filter tabs */}
        <div className="flex gap-1 px-4 py-2 border-b border-dark-800 flex-shrink-0">
          {(['all', 'urgent', 'direct', 'low'] as const).map(p => (
            <button
              key={p}
              onClick={() => setPriorityFilter(p)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                priorityFilter === p
                  ? p === 'urgent'
                    ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                    : 'bg-dark-700 text-dark-200 border border-dark-600'
                  : 'text-dark-600 hover:text-dark-400 hover:bg-dark-800'
              }`}
            >
              {p === 'all' ? 'All' : p === 'urgent' ? `Urgent${urgentTotal > 0 ? ` (${urgentTotal})` : ''}` : p === 'direct' ? 'Normal' : 'Low'}
            </button>
          ))}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-20 text-dark-600 text-sm">
              Loading...
            </div>
          ) : displayed.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center px-6">
              <div className="text-4xl mb-3">🔔</div>
              <p className="text-dark-500 text-sm font-medium">
                {filter === 'unread' ? 'All caught up!' : 'No notifications yet'}
              </p>
              <p className="text-dark-700 text-xs mt-1">You're up to date</p>
            </div>
          ) : (
            displayed.map(n => (
              <button
                key={n.id}
                onClick={() => handleClick(n)}
                className={`w-full text-left px-4 py-3 border-b border-dark-800/50 transition-colors hover:bg-dark-800/50 ${
                  !n.is_read ? 'bg-pulse-500/[0.03]' : ''
                } ${n.priority === 'urgent' ? 'border-l-2 border-l-red-500' : ''}`}
              >
                <div className="flex gap-3">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold border flex-shrink-0 mt-0.5 ${PRIORITY_COLORS[n.priority]}`}>
                    {TYPE_ICONS[n.type] || '•'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <div className="flex items-center gap-1.5">
                        {!n.is_read && <div className="w-1.5 h-1.5 rounded-full bg-pulse-400 flex-shrink-0" />}
                        <span className="text-xs font-semibold text-dark-300 capitalize">{n.type.replace('_', ' ')}</span>
                        {n.priority === 'urgent' && (
                          <span className="text-[9px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wide">
                            Urgent
                          </span>
                        )}
                        {n.source_channel_name && (
                          <span className="text-xs text-dark-600">· #{n.source_channel_name}</span>
                        )}
                      </div>
                      <span className="text-[10px] text-dark-700 flex-shrink-0">
                        {format(new Date(n.created_at), 'h:mm a')}
                      </span>
                    </div>
                    {n.preview && (
                      <p className="text-xs text-dark-500 leading-relaxed line-clamp-2">{n.preview}</p>
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
}
