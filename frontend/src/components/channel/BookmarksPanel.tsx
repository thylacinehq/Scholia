import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import api from '../../services/api';
import toast from 'react-hot-toast';

interface Bookmark {
  id: string;
  title: string;
  url: string;
  emoji?: string;
  added_by_name?: string;
  created_at: string;
}

interface Props {
  channelId: string;
  channelName: string;
  onClose: () => void;
}

const DEFAULT_EMOJIS = ['🔗', '📌', '📄', '🌐', '⭐', '📎', '🛠', '📊', '🎯', '💡', '🔖', '📝'];

export default function BookmarksPanel({ channelId, channelName, onClose }: Props) {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ title: '', url: '', emoji: '🔗' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    load();
  }, [channelId]);

  async function load() {
    try {
      const r = await api.get(`/channels/${channelId}/bookmarks`);
      setBookmarks(r.data.data || []);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }

  async function handleAdd() {
    if (!form.title.trim() || !form.url.trim()) return;
    try { new URL(form.url); } catch { toast.error('Invalid URL'); return; }
    setSaving(true);
    try {
      await api.post(`/channels/${channelId}/bookmarks`, form);
      setForm({ title: '', url: '', emoji: '🔗' });
      setShowAdd(false);
      load();
      toast.success('Bookmark added');
    } catch {
      toast.error('Failed to add bookmark');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    await api.delete(`/channels/${channelId}/bookmarks/${id}`);
    setBookmarks(prev => prev.filter(b => b.id !== id));
    toast.success('Bookmark removed');
  }

  function getDomain(url: string) {
    try { return new URL(url).hostname.replace('www.', ''); } catch { return url; }
  }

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
          <h3 className="text-sm font-bold text-white">Bookmarks</h3>
          <p className="text-xs text-dark-500">#{channelName}</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowAdd(!showAdd)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-dark-500 hover:text-dark-200 hover:bg-dark-800 transition-colors text-lg"
            title="Add bookmark"
          >
            +
          </button>
          <button onClick={onClose} className="w-7 h-7 rounded-lg flex items-center justify-center text-dark-500 hover:text-dark-200 hover:bg-dark-800 transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Add bookmark form */}
      {showAdd && (
        <div className="p-4 border-b border-dark-800 space-y-2.5 bg-dark-900">
          <div className="flex items-center gap-2">
            <select
              value={form.emoji}
              onChange={e => setForm(f => ({ ...f, emoji: e.target.value }))}
              className="input-dark text-base w-14 px-1 text-center"
            >
              {DEFAULT_EMOJIS.map(e => <option key={e} value={e}>{e}</option>)}
            </select>
            <input
              className="input-dark flex-1 text-sm"
              placeholder="Title"
              value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            />
          </div>
          <input
            className="input-dark w-full text-sm font-mono"
            placeholder="https://..."
            value={form.url}
            onChange={e => setForm(f => ({ ...f, url: e.target.value }))}
            onKeyDown={e => e.key === 'Enter' && handleAdd()}
          />
          <div className="flex gap-2">
            <button onClick={() => setShowAdd(false)} className="btn-ghost flex-1 text-xs py-1.5">Cancel</button>
            <button onClick={handleAdd} disabled={saving} className="btn-primary flex-1 text-xs py-1.5">
              {saving ? 'Adding...' : 'Add Bookmark'}
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <div className="w-5 h-5 rounded-full border-2 border-pulse-500 border-t-transparent animate-spin" />
          </div>
        ) : bookmarks.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-dark-500 px-6 text-center">
            <div className="text-3xl mb-2">🔖</div>
            <p className="text-sm font-medium text-dark-400">No bookmarks yet</p>
            <p className="text-xs mt-1">Add links to keep important resources handy</p>
            <button onClick={() => setShowAdd(true)} className="btn-ghost text-xs mt-3 px-3 py-1.5">
              + Add bookmark
            </button>
          </div>
        ) : (
          <div className="divide-y divide-dark-800">
            {bookmarks.map(bm => (
              <div key={bm.id} className="group flex items-start gap-3 px-4 py-3 hover:bg-dark-900/50 transition-colors">
                <span className="text-xl flex-shrink-0 mt-0.5">{bm.emoji || '🔗'}</span>
                <div className="flex-1 min-w-0">
                  <a
                    href={bm.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-dark-200 hover:text-pulse-400 transition-colors line-clamp-1"
                  >
                    {bm.title}
                  </a>
                  <p className="text-[10px] text-dark-600 mt-0.5 truncate">{getDomain(bm.url)}</p>
                  <p className="text-[10px] text-dark-700 mt-0.5">
                    Added by {bm.added_by_name} · {format(new Date(bm.created_at), 'MMM d')}
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(bm.id)}
                  className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded flex items-center justify-center text-dark-600 hover:text-red-400 hover:bg-red-500/10 transition-all flex-shrink-0"
                >
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
