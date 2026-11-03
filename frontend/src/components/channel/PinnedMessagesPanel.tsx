import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import api from '../../services/api';
import MessageRenderer from '../messaging/MessageRenderer';

interface PinnedMessage {
  id: string;
  content: string;
  display_name: string;
  avatar_url?: string;
  pinned_by_name?: string;
  pinned_at: string;
  created_at: string;
  files?: { id: string; original_filename: string; mime_type: string }[];
}

interface Props {
  channelId: string;
  channelName: string;
  onClose: () => void;
}

export default function PinnedMessagesPanel({ channelId, channelName, onClose }: Props) {
  const [pins, setPins] = useState<PinnedMessage[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get(`/channels/${channelId}/pins`)
      .then(r => setPins(r.data.data || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [channelId]);

  return (
    <motion.div
      initial={{ x: '100%', opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: '100%', opacity: 0 }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="w-80 flex-shrink-0 border-l border-dark-800 bg-dark-950 flex flex-col h-full"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-dark-800">
        <div>
          <h3 className="text-sm font-bold text-white">Pinned Messages</h3>
          <p className="text-xs text-dark-500">#{channelName}</p>
        </div>
        <button onClick={onClose} className="w-7 h-7 rounded-lg flex items-center justify-center text-dark-500 hover:text-dark-200 hover:bg-dark-800 transition-colors">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <div className="w-5 h-5 rounded-full border-2 border-pulse-500 border-t-transparent animate-spin" />
          </div>
        ) : pins.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-dark-500 px-6 text-center">
            <div className="text-3xl mb-2">📌</div>
            <p className="text-sm font-medium text-dark-400">No pinned messages</p>
            <p className="text-xs mt-1">Pin important messages using the message menu</p>
          </div>
        ) : (
          <div className="divide-y divide-dark-800">
            {pins.map(pin => (
              <div key={pin.id} className="p-4 hover:bg-dark-900/50 transition-colors">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-br from-pulse-500/50 to-violet-600/50 flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0">
                    {pin.display_name[0]?.toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-semibold text-dark-200">{pin.display_name}</span>
                    <span className="text-[10px] text-dark-600 ml-1.5">{format(new Date(pin.created_at), 'MMM d')}</span>
                  </div>
                </div>
                <div className="text-xs text-dark-300 leading-relaxed line-clamp-4 ml-8">
                  <MessageRenderer content={pin.content} />
                </div>
                {pin.pinned_by_name && (
                  <p className="text-[10px] text-dark-600 mt-1.5 ml-8">
                    Pinned by {pin.pinned_by_name}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
