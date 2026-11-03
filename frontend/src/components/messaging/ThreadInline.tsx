import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Message } from '../../stores/messageStore';
import { useMessageStore } from '../../stores/messageStore';
import { useAuthStore } from '../../stores/authStore';
import api from '../../services/api';
import toast from 'react-hot-toast';

function Avatar({ name, size = 'sm' }: { name: string; size?: 'sm' }) {
  return (
    <div className="w-6 h-6 rounded-full bg-gradient-to-br from-pulse-500/50 to-violet-600/50 flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0">
      {name[0]?.toUpperCase()}
    </div>
  );
}

function renderContent(content: string) {
  return content
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code class="bg-dark-800 text-pulse-300 px-1 rounded text-[0.82em] font-mono">$1</code>')
    .replace(/@(\w+)/g, '<span class="text-pulse-300 font-medium">@$1</span>');
}

export default function ThreadInline({ parentMessage }: { parentMessage: Message }) {
  const { user } = useAuthStore();
  const { setThreadMessages } = useMessageStore();
  const [replies, setReplies] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyContent, setReplyContent] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    loadThread();
  }, [parentMessage.id]);

  const loadThread = async () => {
    try {
      const res = await api.get(`/messages/${parentMessage.id}/thread`);
      const msgs = res.data.data || [];
      setReplies(msgs);
      setThreadMessages(parentMessage.id, parentMessage.channel_id, msgs);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyContent.trim()) return;
    setSending(true);
    try {
      const res = await api.post(`/channels/${parentMessage.channel_id}/messages`, {
        content: replyContent.trim(),
        thread_id: parentMessage.id,
      });
      setReplies(prev => [...prev, res.data.data]);
      setReplyContent('');
    } catch {
      toast.error('Failed to send reply');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="ml-0 pl-4 border-l-2 border-dark-700/60 bg-dark-800/20 rounded-r-xl py-2 pr-2">
      {loading ? (
        <p className="text-xs text-dark-600 py-1 pl-1">Loading replies...</p>
      ) : (
        <div className="space-y-2">
          {replies.map(reply => (
            <div key={reply.id} className="flex gap-2">
              <Avatar name={reply.display_name} />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-1.5 mb-0.5">
                  <span className="text-xs font-semibold text-dark-200">{reply.display_name}</span>
                  <span className="text-[10px] text-dark-700">{format(new Date(reply.created_at), 'h:mm a')}</span>
                  {reply.is_edited && <span className="text-[9px] text-dark-700">(edited)</span>}
                </div>
                <div className="text-xs text-dark-300 leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: renderContent(reply.content) }} />
              </div>
            </div>
          ))}

          {/* Reply input */}
          <form onSubmit={handleReply} className="flex gap-2 mt-2">
            <Avatar name={user?.display_name || 'U'} />
            <div className="flex-1 flex gap-2">
              <input
                value={replyContent}
                onChange={e => setReplyContent(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleReply(e); } }}
                placeholder="Reply..."
                className="flex-1 bg-dark-800 border border-dark-700 rounded-lg px-2.5 py-1.5 text-xs text-dark-200
                  placeholder-dark-600 focus:outline-none focus:ring-1 focus:ring-pulse-500"
              />
              <button type="submit" disabled={sending || !replyContent.trim()}
                className="px-2.5 py-1.5 rounded-lg bg-pulse-500/20 text-pulse-400 text-xs font-semibold
                  hover:bg-pulse-500/30 disabled:opacity-50 transition-all">
                {sending ? '...' : '↑'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
