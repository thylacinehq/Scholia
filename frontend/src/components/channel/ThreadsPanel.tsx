import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import api from '../../services/api';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useChannelStore } from '../../stores/channelStore';

interface ThreadItem {
  id: string;
  content: string;
  thread_count: number;
  last_reply_at: string;
  created_at: string;
  channel_id: string;
  channel_name: string;
  author: string;
  has_unread: boolean;
}

interface Props {
  onClose: () => void;
}

export default function ThreadsPanel({ onClose }: Props) {
  const { workspace } = useWorkspaceStore();
  const { setActiveChannel } = useChannelStore();
  const [threads, setThreads] = useState<ThreadItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!workspace?.id) return;
    api.get(`/channels/threads?workspace_id=${workspace.id}`)
      .then(r => setThreads(r.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [workspace?.id]);

  const openThread = (thread: ThreadItem) => {
    setActiveChannel(thread.channel_id);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        initial={{ scale: 0.95, y: 8 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95 }}
        className="bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden"
        style={{ maxHeight: '80vh' }}
      >
        <div className="px-5 py-4 border-b border-dark-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">Threads</h2>
            <p className="text-xs text-dark-500 mt-0.5">Active discussions across channels</p>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-dark-800">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-5 h-5 rounded-full border-2 border-pulse-500 border-t-transparent animate-spin" />
            </div>
          ) : threads.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-dark-500">
              <div className="text-4xl mb-3">🧵</div>
              <p className="text-sm font-medium text-dark-400">No active threads</p>
              <p className="text-xs text-dark-600 mt-1">Start a thread by replying to any message</p>
            </div>
          ) : (
            threads.map(thread => (
              <button
                key={thread.id}
                onClick={() => openThread(thread)}
                className="w-full text-left px-5 py-4 hover:bg-dark-800/50 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs text-dark-500"># {thread.channel_name}</span>
                      {thread.has_unread && (
                        <span className="w-2 h-2 rounded-full bg-pulse-500 flex-shrink-0" />
                      )}
                    </div>
                    <p className="text-sm text-dark-200 line-clamp-2 mb-1.5">{thread.content}</p>
                    <div className="flex items-center gap-3 text-[11px] text-dark-500">
                      <span>{thread.author}</span>
                      <span>·</span>
                      <span className={thread.has_unread ? 'text-pulse-400 font-medium' : ''}>
                        {thread.thread_count} {thread.thread_count === 1 ? 'reply' : 'replies'}
                      </span>
                      <span>·</span>
                      <span>{formatDistanceToNow(new Date(thread.last_reply_at || thread.created_at), { addSuffix: true })}</span>
                    </div>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
