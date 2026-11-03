import { useEffect, useRef, useState, useCallback } from 'react';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { useChannelStore } from '../../stores/channelStore';
import { useAuthStore } from '../../stores/authStore';

interface SearchResult {
  id: string;
  content?: string;
  excerpt?: string;
  display_name?: string;
  channel_name?: string;
  channel_id?: string;
  channel_type?: string;
  created_at?: string;
  // channels
  name?: string;
  description?: string;
  type?: string;
  member_count?: number;
  // users
  email?: string;
  avatar_url?: string;
  presence?: string;
  status_emoji?: string;
  status_text?: string;
  // files
  original_filename?: string;
  mime_type?: string;
  size_bytes?: number;
  storage_url?: string;
  // tasks
  title?: string;
  board_id?: string;
  board_name?: string;
  status_name?: string;
  status_color?: string;
  status_category?: string;
  priority?: string;
  due_date?: string;
}

interface Props {
  onClose: () => void;
}

const TYPES = [
  { key: 'messages', label: 'Messages', icon: '💬' },
  { key: 'channels', label: 'Channels', icon: '#' },
  { key: 'users', label: 'People', icon: '👤' },
  { key: 'files', label: 'Files', icon: '📎' },
  { key: 'tasks', label: 'Tasks', icon: '✓' },
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1048576).toFixed(1)}MB`;
}

export default function SearchModal({ onClose }: Props) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [type, setType] = useState('messages');
  const [mode, setMode] = useState<'keyword' | 'semantic'>('keyword');
  const [semanticAvailable, setSemanticAvailable] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [taskResults, setTaskResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  // Filter state
  const [filterFrom, setFilterFrom] = useState('');
  const [filterChannel, setFilterChannel] = useState('');
  const [filterBefore, setFilterBefore] = useState('');
  const [filterAfter, setFilterAfter] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);
  const { channels, setActiveChannel } = useChannelStore();
  const { user } = useAuthStore();
  const publicChannels = channels.filter(c => c.type !== 'dm');

  const hasFilters = !!(filterFrom || filterChannel || filterBefore || filterAfter);

  useEffect(() => {
    inputRef.current?.focus();
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    // Check semantic search availability
    api.get('/search/status').then(r => setSemanticAvailable(!!r.data.data?.semantic_search_available)).catch(() => {});
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const search = useCallback(async (
    q: string, t: string, m: string,
    from: string, channel: string, before: string, after: string
  ) => {
    if (q.trim().length < 2) { setResults([]); setTaskResults([]); return; }
    setLoading(true);
    try {
      const params: Record<string, string> = { q: q.trim(), type: t, mode: m };
      if (t === 'messages') {
        if (from) params.from = from;
        if (channel) params.channelId = channel;
        if (before) params.before = new Date(before).toISOString();
        if (after) params.after = new Date(after).toISOString();
      }
      const res = await api.get('/search', { params });
      setResults(res.data.data?.results || []);

      // Always fetch task results for global view (unless already searching tasks)
      if (t !== 'tasks') {
        try {
          const taskRes = await api.get('/search', { params: { q: q.trim(), type: 'tasks', limit: '5' } });
          setTaskResults(taskRes.data.data?.results || []);
        } catch {
          setTaskResults([]);
        }
      } else {
        setTaskResults([]);
      }
    } catch {
      setResults([]);
      setTaskResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => search(query, type, mode, filterFrom, filterChannel, filterBefore, filterAfter), 300);
    return () => clearTimeout(t);
  }, [query, type, mode, filterFrom, filterChannel, filterBefore, filterAfter, search]);

  const clearFilters = () => {
    setFilterFrom('');
    setFilterChannel('');
    setFilterBefore('');
    setFilterAfter('');
  };

  const goToChannel = (channelId: string) => {
    setActiveChannel(channelId);
    onClose();
  };

  const goToTask = (boardId: string, taskId: string) => {
    navigate(`/app/projects/board/${boardId}?task=${taskId}`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh]"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <motion.div
        initial={{ opacity: 0, y: -20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -20, scale: 0.97 }}
        transition={{ duration: 0.15 }}
        className="relative w-full max-w-2xl bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden"
        style={{ maxHeight: '76vh' }}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-dark-800">
          <svg className="w-5 h-5 text-dark-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search messages, channels, people, files..."
            className="flex-1 bg-transparent text-dark-100 placeholder-dark-600 outline-none text-sm"
          />
          <button
            onClick={() => setShowFilters(f => !f)}
            title="Filters"
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium transition-colors ${
              showFilters || hasFilters
                ? 'bg-pulse-500/15 text-pulse-300 border border-pulse-500/30'
                : 'text-dark-500 hover:text-dark-300 hover:bg-dark-800'
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4h18M7 12h10M11 20h2" />
            </svg>
            {hasFilters ? 'Filtered' : 'Filters'}
            {hasFilters && (
              <button
                onClick={(e) => { e.stopPropagation(); clearFilters(); }}
                className="ml-1 text-dark-400 hover:text-dark-200"
              >×</button>
            )}
          </button>
          {loading && (
            <svg className="animate-spin w-4 h-4 text-pulse-400 flex-shrink-0" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          )}
          <kbd className="text-xs text-dark-600 bg-dark-800 px-1.5 py-0.5 rounded border border-dark-700 flex-shrink-0">ESC</kbd>
        </div>

        {/* Type selector + semantic toggle */}
        <div className="flex items-center gap-1 px-4 py-2 border-b border-dark-800">
          {TYPES.map(t => (
            <button
              key={t.key}
              onClick={() => setType(t.key)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                type === t.key
                  ? 'bg-pulse-500/20 text-pulse-300 border border-pulse-500/30'
                  : 'text-dark-500 hover:text-dark-300 hover:bg-dark-800'
              }`}
            >
              <span>{t.icon}</span>
              {t.label}
            </button>
          ))}
          {/* Semantic search toggle — messages only */}
          {type === 'messages' && semanticAvailable && (
            <button
              onClick={() => setMode(m => m === 'semantic' ? 'keyword' : 'semantic')}
              title={mode === 'semantic' ? 'Switch to keyword search' : 'Switch to AI semantic search'}
              className={`ml-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                mode === 'semantic'
                  ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30'
                  : 'text-dark-600 hover:text-dark-400 hover:bg-dark-800 border border-transparent'
              }`}
            >
              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2a7 7 0 017 7c0 2.5-1.3 4.7-3.3 6L17 21H7l1.3-6A7 7 0 0112 2z"/>
              </svg>
              AI
            </button>
          )}
          {/* Backfill button for admins when semantic is available but not enabled */}
          {type === 'messages' && !semanticAvailable && user && ['admin', 'owner'].includes(user.role || '') && (
            <button
              onClick={() => api.post('/search/backfill').then(() => setSemanticAvailable(true)).catch(() => {})}
              title="Generate embeddings to enable semantic search"
              className="ml-auto text-xs text-dark-600 hover:text-dark-400 px-2 py-1 rounded"
            >
              Enable AI Search
            </button>
          )}
        </div>

        {/* Filter panel (messages only) */}
        <AnimatePresence>
          {showFilters && type === 'messages' && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="overflow-hidden border-b border-dark-800"
            >
              <div className="grid grid-cols-2 gap-3 px-4 py-3">
                <div>
                  <label className="block text-[10px] font-semibold text-dark-500 uppercase tracking-wider mb-1">From user</label>
                  <input
                    value={filterFrom}
                    onChange={e => setFilterFrom(e.target.value)}
                    placeholder="Display name..."
                    className="w-full bg-dark-800 border border-dark-700 text-dark-200 placeholder-dark-600 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-pulse-500/50"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-dark-500 uppercase tracking-wider mb-1">In channel</label>
                  <select
                    value={filterChannel}
                    onChange={e => setFilterChannel(e.target.value)}
                    className="w-full bg-dark-800 border border-dark-700 text-dark-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-pulse-500/50"
                  >
                    <option value="">Any channel</option>
                    {publicChannels.map(c => (
                      <option key={c.id} value={c.id}>#{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-dark-500 uppercase tracking-wider mb-1">After date</label>
                  <input
                    type="date"
                    value={filterAfter}
                    onChange={e => setFilterAfter(e.target.value)}
                    className="w-full bg-dark-800 border border-dark-700 text-dark-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-pulse-500/50"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-dark-500 uppercase tracking-wider mb-1">Before date</label>
                  <input
                    type="date"
                    value={filterBefore}
                    onChange={e => setFilterBefore(e.target.value)}
                    className="w-full bg-dark-800 border border-dark-700 text-dark-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-pulse-500/50"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Results */}
        <div className="overflow-y-auto" style={{ maxHeight: 'calc(76vh - 140px)' }}>
          {query.trim().length < 2 ? (
            <div className="py-10 text-center">
              <div className="text-3xl mb-2">🔍</div>
              <p className="text-dark-500 text-sm">Type at least 2 characters to search</p>
              {type === 'messages' && (
                <p className="text-dark-700 text-xs mt-1">Use filters to narrow by date, channel, or user</p>
              )}
            </div>
          ) : results.length === 0 && !loading ? (
            <div className="py-10 text-center">
              <div className="text-3xl mb-2">😶</div>
              <p className="text-dark-500 text-sm">No results found for "{query}"</p>
            </div>
          ) : (
            <div className="py-2">
              {results.map((r) => (
                <div key={r.id}>
                  {type === 'messages' && (
                    <button
                      onClick={() => r.channel_id && goToChannel(r.channel_id)}
                      className="w-full px-4 py-3 hover:bg-dark-800 transition-colors text-left group"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-pulse-500/40 to-violet-600/40 flex items-center justify-center text-xs font-bold text-white flex-shrink-0 mt-0.5">
                          {r.display_name?.[0]?.toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-2 mb-0.5">
                            <span className="text-sm font-semibold text-dark-200">{r.display_name}</span>
                            <span className="text-xs text-dark-600">#{r.channel_name}</span>
                            <span className="text-xs text-dark-700 ml-auto">
                              {r.created_at && format(new Date(r.created_at), 'MMM d, yyyy')}
                            </span>
                          </div>
                                          <p className="text-xs text-dark-400 leading-relaxed line-clamp-2"
                            dangerouslySetInnerHTML={{ __html: r.excerpt || r.content || '' }} />
                          {mode === 'semantic' && (r as any).similarity !== undefined && (
                            <span className="text-[10px] text-violet-500/70 mt-0.5 inline-block">
                              {Math.round((r as any).similarity * 100)}% match
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  )}

                  {type === 'channels' && (
                    <button
                      onClick={() => goToChannel(r.id)}
                      className="w-full px-4 py-3 hover:bg-dark-800 transition-colors text-left"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-dark-800 flex items-center justify-center text-dark-400 font-bold text-sm">
                          {r.type === 'private' ? '🔒' : '#'}
                        </div>
                        <div>
                          <div className="text-sm font-semibold text-dark-200">{r.name}</div>
                          {r.description && <div className="text-xs text-dark-500 truncate">{r.description}</div>}
                        </div>
                        <span className="ml-auto text-xs text-dark-600">{r.member_count} members</span>
                      </div>
                    </button>
                  )}

                  {type === 'users' && (
                    <div className="px-4 py-3 flex items-center gap-3 hover:bg-dark-800 transition-colors cursor-default">
                      <div className="relative">
                        <div className="w-9 h-9 rounded-full bg-gradient-to-br from-pulse-500/40 to-violet-600/40 flex items-center justify-center text-sm font-bold text-white">
                          {r.display_name?.[0]?.toUpperCase()}
                        </div>
                        <div className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-dark-900 ${
                          r.presence === 'online' ? 'bg-emerald-400' :
                          r.presence === 'away' ? 'bg-amber-400' :
                          r.presence === 'dnd' ? 'bg-red-400' : 'bg-dark-600'
                        }`} />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-dark-200">
                          {r.status_emoji} {r.display_name}
                        </div>
                        <div className="text-xs text-dark-500">{r.email}</div>
                      </div>
                    </div>
                  )}

                  {type === 'files' && (
                    <a
                      href={r.storage_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-3 flex items-center gap-3 hover:bg-dark-800 transition-colors"
                    >
                      <div className="w-9 h-9 rounded-lg bg-dark-800 border border-dark-700 flex items-center justify-center text-lg">
                        {r.mime_type?.startsWith('image/') ? '🖼' :
                         r.mime_type === 'application/pdf' ? '📄' :
                         r.mime_type?.includes('video') ? '🎥' :
                         r.mime_type?.includes('audio') ? '🎵' : '📎'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-dark-200 truncate">{r.original_filename}</div>
                        <div className="text-xs text-dark-500">
                          {r.mime_type} · {r.size_bytes && formatBytes(r.size_bytes)}
                          {r.channel_name && ` · #${r.channel_name}`}
                        </div>
                      </div>
                    </a>
                  )}

                  {type === 'tasks' && (
                    <button
                      onClick={() => r.board_id && goToTask(r.board_id, r.id)}
                      className="w-full px-4 py-3 hover:bg-dark-800 transition-colors text-left"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-lg bg-dark-800 flex items-center justify-center text-dark-400 text-xs flex-shrink-0">✓</div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm text-dark-200 truncate">{r.title}</div>
                          <div className="flex items-center gap-2 mt-0.5">
                            {r.status_name && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded" style={{ backgroundColor: `${r.status_color}20`, color: r.status_color }}>
                                {r.status_name}
                              </span>
                            )}
                            {r.board_name && <span className="text-xs text-dark-600">{r.board_name}</span>}
                            {r.due_date && <span className="text-xs text-dark-600">{format(new Date(r.due_date), 'MMM d')}</span>}
                          </div>
                        </div>
                      </div>
                    </button>
                  )}
                </div>
              ))}

              {/* Task results section for non-task searches */}
              {type !== 'tasks' && taskResults.length > 0 && (
                <div className="border-t border-dark-800 mt-2 pt-2">
                  <div className="px-4 py-1.5">
                    <span className="text-[10px] font-semibold text-dark-600 uppercase tracking-wider">Tasks</span>
                  </div>
                  {taskResults.map(r => (
                    <button
                      key={r.id}
                      onClick={() => r.board_id && goToTask(r.board_id, r.id)}
                      className="w-full px-4 py-2 hover:bg-dark-800 transition-colors text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-dark-500 text-xs">✓</span>
                        <span className="flex-1 text-sm text-dark-300 truncate">{r.title}</span>
                        {r.status_name && (
                          <span className="text-[10px] px-1 py-0.5 rounded shrink-0" style={{ backgroundColor: `${r.status_color}20`, color: r.status_color }}>
                            {r.status_name}
                          </span>
                        )}
                        {r.board_name && <span className="text-xs text-dark-600 shrink-0">{r.board_name}</span>}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
