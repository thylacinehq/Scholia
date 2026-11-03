import { useState } from 'react';
import { motion } from 'framer-motion';
import api from '../../services/api';
import { useChannelStore } from '../../stores/channelStore';
import toast from 'react-hot-toast';

interface Message {
  id: string;
  content: string;
  display_name: string;
}

interface Props {
  message: Message;
  onClose: () => void;
}

export default function ForwardMessageModal({ message, onClose }: Props) {
  const { channels } = useChannelStore();
  const [selectedChannelId, setSelectedChannelId] = useState('');
  const [note, setNote] = useState('');
  const [forwarding, setForwarding] = useState(false);
  const [q, setQ] = useState('');

  const filtered = channels.filter(c => {
    const name = c.type === 'dm' ? (c.display_name || c.name || '') : (c.name || '');
    return name.toLowerCase().includes(q.toLowerCase());
  });

  const handleForward = async () => {
    if (!selectedChannelId) return;
    setForwarding(true);
    try {
      await api.post(`/messages/${message.id}/forward`, {
        channel_id: selectedChannelId,
        note: note.trim() || undefined,
      });
      toast.success('Message forwarded');
      onClose();
    } catch {
      toast.error('Failed to forward message');
    } finally {
      setForwarding(false);
    }
  };

  const preview = message.content.slice(0, 120) + (message.content.length > 120 ? '…' : '');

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
        className="bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-dark-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Forward Message</h2>
          <button onClick={onClose} className="btn-ghost p-1 text-dark-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Original message preview */}
          <div className="bg-dark-800 border-l-2 border-dark-600 rounded-r-lg px-3 py-2">
            <p className="text-[10px] text-dark-500 mb-0.5">From {message.display_name}</p>
            <p className="text-xs text-dark-300 line-clamp-2">{preview}</p>
          </div>

          {/* Optional note */}
          <div>
            <label className="text-[10px] font-semibold text-dark-500 uppercase tracking-wider block mb-1.5">
              Add a note (optional)
            </label>
            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              placeholder="Say something about this..."
              rows={2}
              className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-600 focus:outline-none focus:ring-1 focus:ring-pulse-500 resize-none"
            />
          </div>

          {/* Channel selector */}
          <div>
            <label className="text-[10px] font-semibold text-dark-500 uppercase tracking-wider block mb-1.5">
              Forward to
            </label>
            <input
              autoFocus
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Search channels..."
              className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-600 focus:outline-none focus:ring-1 focus:ring-pulse-500 mb-2"
            />
            <div className="max-h-40 overflow-y-auto space-y-0.5">
              {filtered.map(ch => {
                const name = ch.type === 'dm' ? (ch.display_name || ch.name || 'DM') : ch.name;
                return (
                  <button
                    key={ch.id}
                    onClick={() => setSelectedChannelId(ch.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${
                      selectedChannelId === ch.id
                        ? 'bg-pulse-500/15 text-white'
                        : 'text-dark-300 hover:bg-dark-800'
                    }`}
                  >
                    <span className="text-dark-500 text-sm">{ch.type === 'dm' ? '💬' : '#'}</span>
                    <span className="text-sm font-medium truncate">{name}</span>
                    {selectedChannelId === ch.id && <span className="ml-auto text-pulse-400">✓</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            onClick={handleForward}
            disabled={!selectedChannelId || forwarding}
            className="btn-primary w-full disabled:opacity-50"
          >
            {forwarding ? 'Forwarding...' : '↗ Forward'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
