import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { useMessageStore, Message } from '../../stores/messageStore';
import { useChannelStore } from '../../stores/channelStore';
import { useAuthStore } from '../../stores/authStore';
import api from '../../services/api';
import MessageInput from '../messaging/MessageInput';
import toast from 'react-hot-toast';
import { motion } from 'framer-motion';

function Avatar({ name }: { name: string }) {
  return (
    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pulse-500/50 to-violet-600/50 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
      {name[0]?.toUpperCase()}
    </div>
  );
}

function renderContent(content: string) {
  return content
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code class="bg-dark-800 text-pulse-300 px-1 rounded text-[0.85em] font-mono">$1</code>')
    .replace(/@(\w+)/g, '<span class="text-pulse-300 font-medium">@$1</span>');
}

export default function ThreadPanel() {
  const { activeThread, setActiveThread, messagesByChannel } = useMessageStore();
  const { activeChannelId } = useChannelStore();
  const [parentMessage, setParentMessage] = useState<Message | null>(null);
  const [replies, setReplies] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  const allMessages = activeChannelId ? (messagesByChannel[activeChannelId] || []) : [];

  useEffect(() => {
    if (!activeThread || !activeChannelId) return;
    const parent = allMessages.find(m => m.id === activeThread);
    if (parent) setParentMessage(parent);
    loadReplies();
  }, [activeThread, activeChannelId]);

  const loadReplies = async () => {
    if (!activeThread) return;
    setLoading(true);
    try {
      const res = await api.get(`/messages/${activeThread}/thread`);
      setReplies(res.data.data || []);
    } catch {
      toast.error('Failed to load thread');
    } finally {
      setLoading(false);
    }
  };

  if (!activeThread || !activeChannelId) return null;

  return (
    <motion.div
      initial={{ x: 20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 20, opacity: 0 }}
      className="flex flex-col border-l border-dark-800 bg-dark-950 overflow-hidden flex-shrink-0"
      style={{ width: '340px' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 border-b border-dark-800 flex-shrink-0" style={{ height: '48px' }}>
        <h3 className="font-bold text-dark-100 text-sm">Thread</h3>
        <button onClick={() => setActiveThread(null)} className="btn-ghost p-1.5 text-dark-500">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Parent message */}
        {parentMessage && (
          <div className="p-4 border-b border-dark-800/50">
            <div className="flex gap-3">
              <Avatar name={parentMessage.display_name} />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2 mb-1">
                  <span className="font-semibold text-dark-100 text-sm">{parentMessage.display_name}</span>
                  <span className="text-xs text-dark-600">{format(new Date(parentMessage.created_at), 'MMM d, h:mm a')}</span>
                </div>
                <div className="text-sm text-dark-300 leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: renderContent(parentMessage.content) }} />
                <div className="mt-2 text-xs text-dark-600">
                  {parentMessage.thread_count} {parentMessage.thread_count === 1 ? 'reply' : 'replies'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Replies */}
        {loading ? (
          <div className="flex items-center justify-center py-8 text-dark-600 text-sm">
            Loading replies...
          </div>
        ) : replies.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center px-6">
            <div className="text-3xl mb-3">💬</div>
            <p className="text-dark-500 text-sm font-medium">No replies yet</p>
            <p className="text-dark-700 text-xs mt-1">Be the first to reply to this thread</p>
          </div>
        ) : (
          <div className="py-2">
            {replies.map((reply, idx) => {
              const prev = replies[idx - 1];
              const grouped = prev && prev.user_id === reply.user_id &&
                (new Date(reply.created_at).getTime() - new Date(prev.created_at).getTime()) < 5 * 60 * 1000;
              return (
                <div key={reply.id} className={`px-4 ${grouped ? 'py-0.5' : 'pt-3 pb-0.5'}`}>
                  <div className="flex gap-3">
                    <div className="w-8 flex-shrink-0">
                      {!grouped ? (
                        <Avatar name={reply.display_name} />
                      ) : (
                        <span className="text-[10px] text-dark-700 leading-6 opacity-0 group-hover:opacity-100">
                          {format(new Date(reply.created_at), 'h:mm')}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      {!grouped && (
                        <div className="flex items-baseline gap-2 mb-0.5">
                          <span className="font-semibold text-dark-100 text-sm">{reply.display_name}</span>
                          <span className="text-xs text-dark-600">{format(new Date(reply.created_at), 'h:mm a')}</span>
                          {reply.is_edited && <span className="text-[10px] text-dark-700">(edited)</span>}
                        </div>
                      )}
                      <div className="text-sm text-dark-300 leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: renderContent(reply.content) }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Reply input */}
      <MessageInput
        channelId={activeChannelId}
        channelName="thread"
        threadId={activeThread}
        placeholder="Reply in thread..."
        onMessageSent={loadReplies}
      />
    </motion.div>
  );
}
