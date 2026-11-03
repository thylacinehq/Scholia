import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { format, isToday, isYesterday } from 'date-fns';
import api from '../../services/api';
import { useChannelStore } from '../../stores/channelStore';

interface SavedMessage {
  id: string;
  content: string;
  channel_id: string;
  channel_name: string;
  channel_type: string;
  display_name: string;
  avatar_url?: string;
  created_at: string;
  saved_at: string;
  metadata?: Record<string, unknown>;
}

function formatTime(d: string) {
  const date = new Date(d);
  if (isToday(date)) return format(date, 'h:mm a');
  if (isYesterday(date)) return 'Yesterday';
  return format(date, 'MMM d');
}

interface Props {
  onClose: () => void;
}

export default function SavedItemsPanel({ onClose }: Props) {
  const [items, setItems] = useState<SavedMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const { setActiveChannel } = useChannelStore();

  useEffect(() => {
    api.get('/messages/saved')
      .then(r => setItems(r.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const unsave = async (messageId: string) => {
    await api.post(`/messages/${messageId}/save`).catch(() => {});
    setItems(items => items.filter(i => i.id !== messageId));
  };

  const goToMessage = (item: SavedMessage) => {
    setActiveChannel(item.channel_id);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="fixed right-4 top-4 bottom-4 w-80 bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden z-40"
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-dark-800">
        <div>
          <h2 className="font-bold text-dark-100 text-sm">Saved Items</h2>
          <p className="text-xs text-dark-500 mt-0.5">Messages you've bookmarked</p>
        </div>
        <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <svg className="animate-spin w-5 h-5 text-pulse-400" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
            </svg>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            <div className="text-3xl mb-3">🔖</div>
            <p className="text-sm font-semibold text-dark-400">No saved items yet</p>
            <p className="text-xs text-dark-600 mt-1">
              Hover over any message and click the bookmark icon to save it here.
            </p>
          </div>
        ) : (
          <div className="py-2">
            {items.map(item => (
              <div
                key={item.id}
                className="group px-4 py-3 hover:bg-dark-800/50 transition-colors"
              >
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-pulse-500/40 to-violet-600/40 flex items-center justify-center text-xs font-bold text-white flex-shrink-0 mt-0.5">
                    {item.display_name?.[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-1.5 mb-0.5">
                      <span className="text-xs font-semibold text-dark-300">{item.display_name}</span>
                      <span className="text-[10px] text-dark-600">
                        {item.channel_type !== 'dm' ? `#${item.channel_name}` : item.channel_name}
                      </span>
                      <span className="text-[10px] text-dark-700 ml-auto">{formatTime(item.created_at)}</span>
                    </div>
                    <p className="text-xs text-dark-400 line-clamp-2 leading-relaxed">{item.content}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => goToMessage(item)}
                    className="flex items-center gap-1 text-[10px] text-dark-500 hover:text-pulse-400 px-2 py-1 rounded-lg hover:bg-dark-700 transition-colors"
                  >
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                    Jump to message
                  </button>
                  <button
                    onClick={() => unsave(item.id)}
                    className="flex items-center gap-1 text-[10px] text-dark-500 hover:text-red-400 px-2 py-1 rounded-lg hover:bg-dark-700 transition-colors"
                  >
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                    </svg>
                    Unsave
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
