import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import { useChannelStore } from '../../stores/channelStore';
import toast from 'react-hot-toast';

interface BrowseChannel {
  id: string;
  name: string;
  description?: string;
  member_count: string;
  is_member: boolean;
  created_at: string;
}

interface Props {
  onClose: () => void;
  onJoin?: (channelId: string) => void;
}

export default function ChannelBrowser({ onClose, onJoin }: Props) {
  const { workspace } = useWorkspaceStore();
  const { addChannel, setActiveChannel } = useChannelStore();
  const [channels, setChannels] = useState<BrowseChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [joining, setJoining] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!workspace?.id) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => load(q), 250);
  }, [q, workspace?.id]);

  async function load(query: string) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ workspace_id: workspace!.id });
      if (query) params.set('q', query);
      const r = await api.get(`/channels/browse?${params}`);
      setChannels(r.data.data || []);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }

  async function joinChannel(ch: BrowseChannel) {
    setJoining(ch.id);
    try {
      const r = await api.post(`/channels/${ch.id}/join`, {});
      addChannel({ ...r.data.data, member_count: parseInt(ch.member_count) + 1 });
      setActiveChannel(ch.id);
      setChannels(prev => prev.map(c => c.id === ch.id ? { ...c, is_member: true, member_count: String(parseInt(c.member_count) + 1) } : c));
      toast.success(`Joined #${ch.name}`);
      onJoin?.(ch.id);
    } catch {
      toast.error('Failed to join channel');
    } finally {
      setJoining(null);
    }
  }

  function openChannel(ch: BrowseChannel) {
    setActiveChannel(ch.id);
    onClose();
  }

  const total = channels.length;
  const joined = channels.filter(c => c.is_member).length;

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
        className="bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden"
        style={{ maxHeight: '80vh' }}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-dark-800">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-white">All Channels</h2>
              <p className="text-xs text-dark-500 mt-0.5">{total} channels · {joined} joined</p>
            </div>
            <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              autoFocus
              className="input-dark w-full pl-9 text-sm"
              placeholder="Search channels..."
              value={q}
              onChange={e => setQ(e.target.value)}
            />
          </div>
        </div>

        {/* Channel list */}
        <div className="flex-1 overflow-y-auto divide-y divide-dark-800">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-5 h-5 rounded-full border-2 border-pulse-500 border-t-transparent animate-spin" />
            </div>
          ) : channels.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-dark-500">
              <div className="text-3xl mb-2">#</div>
              <p className="text-sm">{q ? `No channels matching "${q}"` : 'No public channels yet'}</p>
            </div>
          ) : (
            channels.map(ch => (
              <div key={ch.id} className="flex items-start gap-4 px-6 py-4 hover:bg-dark-800/50 transition-colors">
                <div className="w-9 h-9 rounded-xl bg-dark-800 border border-dark-700 flex items-center justify-center text-sm font-bold text-dark-400 flex-shrink-0 mt-0.5">
                  #
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{ch.name}</span>
                    {ch.is_member && (
                      <span className="text-[10px] bg-pulse-500/15 text-pulse-400 px-1.5 py-0.5 rounded-full font-medium">Joined</span>
                    )}
                  </div>
                  {ch.description && (
                    <p className="text-xs text-dark-400 mt-0.5 line-clamp-1">{ch.description}</p>
                  )}
                  <p className="text-[10px] text-dark-600 mt-1">{parseInt(ch.member_count).toLocaleString()} members</p>
                </div>
                <div className="flex-shrink-0">
                  {ch.is_member ? (
                    <button
                      onClick={() => openChannel(ch)}
                      className="text-xs px-3 py-1.5 bg-dark-800 hover:bg-dark-700 text-dark-300 rounded-lg transition-colors"
                    >
                      Open
                    </button>
                  ) : (
                    <button
                      onClick={() => joinChannel(ch)}
                      disabled={joining === ch.id}
                      className="text-xs px-3 py-1.5 bg-pulse-500/15 hover:bg-pulse-500/25 text-pulse-400 rounded-lg transition-colors disabled:opacity-50 font-medium"
                    >
                      {joining === ch.id ? 'Joining...' : 'Join'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
