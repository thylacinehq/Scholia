import { useState } from 'react';
import { motion } from 'framer-motion';
import api from '../../services/api';

interface Props {
  channelId: string;
  channelName: string;
  onClose: () => void;
}

export default function AISummaryPanel({ channelId, channelName, onClose }: Props) {
  const [summary, setSummary] = useState('');
  const [loading, setLoading] = useState(false);
  const [messageCount, setMessageCount] = useState(0);
  const [loaded, setLoaded] = useState(false);

  const load = async (limit = 100) => {
    setLoading(true);
    try {
      const r = await api.post(`/messages/channels/${channelId}/summarize`, { limit });
      setSummary(r.data.data.summary);
      setMessageCount(r.data.data.messageCount || 0);
      setLoaded(true);
    } catch {
      setSummary('Failed to generate summary. Please try again.');
      setLoaded(true);
    } finally {
      setLoading(false);
    }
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
        className="bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-dark-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500/30 to-pulse-500/30 border border-violet-500/20 flex items-center justify-center text-sm">
              ✨
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">AI Summary</h2>
              <p className="text-[11px] text-dark-500">#{channelName}</p>
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5">
          {!loaded && !loading && (
            <div className="space-y-3">
              <p className="text-sm text-dark-300">Summarize recent channel activity using AI.</p>
              <div className="flex gap-2">
                <button
                  onClick={() => load(50)}
                  className="flex-1 py-2.5 rounded-xl bg-dark-800 border border-dark-700 text-sm font-medium text-dark-300 hover:border-dark-600 hover:text-white transition-all"
                >
                  Last 50 messages
                </button>
                <button
                  onClick={() => load(100)}
                  className="flex-1 py-2.5 rounded-xl bg-pulse-500/15 border border-pulse-500/20 text-sm font-medium text-pulse-300 hover:bg-pulse-500/25 transition-all"
                >
                  Last 100 messages
                </button>
              </div>
            </div>
          )}

          {loading && (
            <div className="flex flex-col items-center py-8 gap-3">
              <div className="w-8 h-8 rounded-full border-2 border-pulse-500 border-t-transparent animate-spin" />
              <p className="text-sm text-dark-400">Analyzing messages with AI...</p>
            </div>
          )}

          {loaded && !loading && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-[11px] text-dark-500">
                <span>Based on {messageCount} messages</span>
                <span>·</span>
                <button onClick={() => { setLoaded(false); setSummary(''); }} className="text-pulse-400 hover:text-pulse-300">
                  Regenerate
                </button>
              </div>
              <div className="bg-dark-800 border border-dark-700 rounded-xl p-4">
                <div className="prose prose-sm max-w-none text-dark-200 text-sm leading-relaxed whitespace-pre-wrap">
                  {summary}
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
