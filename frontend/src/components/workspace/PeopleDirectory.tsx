import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { useChannelStore } from '../../stores/channelStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import toast from 'react-hot-toast';
import { formatLastSeen } from '../../utils/formatLastSeen';

interface Person {
  id: string;
  email: string;
  username?: string;
  display_name: string;
  first_name?: string;
  last_name?: string;
  avatar_url?: string;
  status_text?: string;
  status_emoji?: string;
  presence: string;
  role: string;
  last_active_at?: string;
}

interface Props {
  onClose: () => void;
}

const PRESENCE_COLORS: Record<string, string> = {
  online: 'bg-emerald-400',
  away: 'bg-amber-400',
  dnd: 'bg-red-500',
  offline: 'bg-dark-600',
};

const PRESENCE_LABELS: Record<string, string> = {
  online: 'Active',
  away: 'Away',
  dnd: 'Do not disturb',
  offline: 'Offline',
};

export default function PeopleDirectory({ onClose }: Props) {
  const { user } = useAuthStore();
  const { workspace } = useWorkspaceStore();
  const { setActiveChannel, addChannel } = useChannelStore();
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'online' | 'admin'>('all');
  const [profileId, setProfileId] = useState<string | null>(null);
  const [dmLoading, setDmLoading] = useState<string | null>(null);

  useEffect(() => {
    api.get('/users')
      .then(r => setPeople(r.data.data || []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const filtered = people.filter(p => {
    const matchQ = !q || p.display_name.toLowerCase().includes(q.toLowerCase()) || p.email.toLowerCase().includes(q.toLowerCase());
    const matchFilter = filter === 'all' || (filter === 'online' && p.presence !== 'offline') || (filter === 'admin' && ['admin', 'owner'].includes(p.role));
    return matchQ && matchFilter;
  });

  const selectedPerson = profileId ? people.find(p => p.id === profileId) : null;

  async function openDM(personId: string) {
    if (!workspace?.id) return;
    setDmLoading(personId);
    try {
      const r = await api.post('/channels/dm', { user_id: personId, workspace_id: workspace.id });
      const ch = r.data.data;
      addChannel(ch);
      setActiveChannel(ch.id);
      onClose();
    } catch {
      toast.error('Failed to open DM');
    } finally {
      setDmLoading(null);
    }
  }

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
        className="bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl w-full max-w-3xl flex overflow-hidden"
        style={{ maxHeight: '80vh' }}
      >
        {/* Left: directory list */}
        <div className="w-80 flex-shrink-0 border-r border-dark-800 flex flex-col">
          <div className="px-4 py-4 border-b border-dark-800">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white">People</h2>
              <button onClick={onClose} className="btn-ghost p-1 text-dark-500">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <input
              autoFocus
              className="input-dark w-full text-sm mb-3"
              placeholder="Search people..."
              value={q}
              onChange={e => setQ(e.target.value)}
            />
            <div className="flex gap-1">
              {(['all', 'online', 'admin'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`flex-1 py-1 text-xs font-medium rounded-lg transition-all capitalize ${
                    filter === f ? 'bg-pulse-500/20 text-pulse-300' : 'text-dark-500 hover:text-dark-300 hover:bg-dark-800'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div className="w-5 h-5 rounded-full border-2 border-pulse-500 border-t-transparent animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-8 text-dark-500 text-sm">No people found</div>
            ) : (
              filtered.map(p => (
                <button
                  key={p.id}
                  onClick={() => setProfileId(p.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 hover:bg-dark-800/50 transition-colors text-left ${
                    profileId === p.id ? 'bg-pulse-500/10' : ''
                  }`}
                >
                  <div className="relative flex-shrink-0">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pulse-500/40 to-violet-600/40 flex items-center justify-center text-xs font-bold text-white">
                      {p.display_name[0]?.toUpperCase()}
                    </div>
                    <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-dark-900 ${PRESENCE_COLORS[p.presence] || 'bg-dark-600'}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold text-dark-200 truncate">{p.display_name}</span>
                      {p.id === user?.id && <span className="text-[10px] bg-dark-700 text-dark-500 px-1 rounded">you</span>}
                    </div>
                    <p className="text-xs text-dark-500 truncate">
                      {p.status_emoji} {p.status_text || (
                        p.presence === 'offline' && p.last_active_at
                          ? `Last seen ${formatLastSeen(p.last_active_at)}`
                          : PRESENCE_LABELS[p.presence]
                      )}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="px-4 py-3 border-t border-dark-800">
            <p className="text-xs text-dark-600">{filtered.length} of {people.length} members</p>
          </div>
        </div>

        {/* Right: profile detail */}
        <div className="flex-1 overflow-y-auto">
          {!selectedPerson ? (
            <div className="flex flex-col items-center justify-center h-full text-dark-500 p-8 text-center">
              <div className="text-4xl mb-3">👥</div>
              <p className="text-sm font-medium text-dark-400">Select someone to view their profile</p>
            </div>
          ) : (
            <div className="p-6 space-y-5">
              {/* Avatar + name */}
              <div className="flex items-start gap-4">
                <div className="relative flex-shrink-0">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-pulse-500/50 to-violet-600/50 flex items-center justify-center text-2xl font-bold text-white">
                    {selectedPerson.display_name[0]?.toUpperCase()}
                  </div>
                  <span className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-dark-900 ${PRESENCE_COLORS[selectedPerson.presence]}`} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">{selectedPerson.display_name}</h3>
                  {selectedPerson.username && (
                    <p className="text-sm text-dark-400">@{selectedPerson.username}</p>
                  )}
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${
                      selectedPerson.role === 'owner' ? 'bg-amber-500/20 text-amber-400' :
                      selectedPerson.role === 'admin' ? 'bg-pulse-500/20 text-pulse-400' :
                      'bg-dark-700 text-dark-400'
                    }`}>{selectedPerson.role}</span>
                    <span className="text-xs text-dark-500">
                      {selectedPerson.presence === 'offline' && selectedPerson.last_active_at
                        ? `Last seen ${formatLastSeen(selectedPerson.last_active_at)}`
                        : PRESENCE_LABELS[selectedPerson.presence]}
                    </span>
                  </div>
                </div>
              </div>

              {/* Status */}
              {(selectedPerson.status_text || selectedPerson.status_emoji) && (
                <div className="bg-dark-800 border border-dark-700 rounded-xl px-4 py-3">
                  <p className="text-sm text-dark-300">
                    {selectedPerson.status_emoji && <span className="mr-1.5">{selectedPerson.status_emoji}</span>}
                    {selectedPerson.status_text || 'No status set'}
                  </p>
                </div>
              )}

              {/* Info grid */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-3 text-sm">
                  <span className="text-dark-500 w-20 flex-shrink-0 text-xs">Email</span>
                  <span className="text-dark-200">{selectedPerson.email}</span>
                </div>
                {selectedPerson.last_active_at && (
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-dark-500 w-20 flex-shrink-0 text-xs">Last active</span>
                    <span className="text-dark-200">{formatDistanceToNow(new Date(selectedPerson.last_active_at), { addSuffix: true })}</span>
                  </div>
                )}
              </div>

              {/* Actions */}
              {selectedPerson.id !== user?.id && (
                <div className="space-y-2 pt-2">
                  <button
                    onClick={() => openDM(selectedPerson.id)}
                    disabled={!!dmLoading}
                    className="btn-primary w-full text-sm disabled:opacity-50"
                  >
                    {dmLoading === selectedPerson.id ? 'Opening...' : '💬 Send Message'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
