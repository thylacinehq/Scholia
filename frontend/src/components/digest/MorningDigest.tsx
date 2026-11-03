import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';

interface DigestData {
  channels_active: number;
  messages_since: number;
  since: string;
  summary: string;
}

function renderMarkdown(content: string): string {
  const rawHtml = marked.parse(content) as string;
  return DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'em', 'code', 'pre', 'blockquote',
      'ul', 'ol', 'li', 'a', 'span', 'del', 'h1', 'h2', 'h3', 'h4',
    ],
    ALLOWED_ATTR: ['href', 'class', 'target', 'rel'],
  });
}

function formatSinceTime(dateStr: string): string {
  const d = new Date(dateStr);
  return format(d, 'h:mm a');
}

interface Props {
  onClose: () => void;
}

export default function MorningDigest({ onClose }: Props) {
  const { user } = useAuthStore();
  const [digest, setDigest] = useState<DigestData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    api.get('/digest/morning')
      .then(res => setDigest(res.data.data || null))
      .catch(() => setError(true))
      .finally(() => setLoading(false));

    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleDismiss = () => {
    const today = format(new Date(), 'yyyy-MM-dd');
    localStorage.setItem(`pulse_digest_${today}`, 'dismissed');
    onClose();
  };

  const displayName = user?.display_name?.split(' ')[0] || 'there';
  const todayFormatted = format(new Date(), 'EEEE, MMMM d');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={(e) => { if (e.target === e.currentTarget) handleDismiss(); }}
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={handleDismiss} />
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.97 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="relative w-full max-w-lg mx-4 bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header gradient */}
        <div className="bg-gradient-to-br from-pulse-500/20 via-violet-600/10 to-transparent px-6 pt-6 pb-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-lg font-bold text-dark-100">
                Good morning, {displayName}
              </h2>
              <p className="text-xs text-dark-500 mt-0.5">{todayFormatted}</p>
            </div>
            <button onClick={handleDismiss} className="btn-ghost p-1.5 text-dark-500 hover:text-dark-300">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Stats row */}
          {!loading && !error && digest && digest.messages_since > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-dark-400">
              <span className="font-semibold text-dark-300">{digest.channels_active}</span>
              <span>active channel{digest.channels_active !== 1 ? 's' : ''}</span>
              <span className="text-dark-700 mx-1">&middot;</span>
              <span className="font-semibold text-dark-300">{digest.messages_since}</span>
              <span>message{digest.messages_since !== 1 ? 's' : ''} since {formatSinceTime(digest.since)}</span>
            </div>
          )}
        </div>

        {/* Content */}
        <div className="px-6 py-4 max-h-80 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <svg className="animate-spin w-5 h-5 text-pulse-400" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            </div>
          ) : error ? (
            <div className="text-center py-8">
              <p className="text-dark-500 text-sm">Could not load your digest right now.</p>
            </div>
          ) : !digest || digest.messages_since === 0 ? (
            <div className="text-center py-8">
              <div className="text-3xl mb-3">&#9996;</div>
              <p className="text-dark-400 text-sm font-medium">All quiet!</p>
              <p className="text-dark-600 text-xs mt-1">No new messages since you were last here.</p>
            </div>
          ) : (
            <div
              className="prose prose-sm prose-invert max-w-none
                prose-p:my-1 prose-p:leading-relaxed prose-p:text-dark-300
                prose-strong:text-dark-100
                prose-ul:my-1 prose-li:my-0.5 prose-li:text-dark-300
                prose-h3:text-sm prose-h3:font-semibold prose-h3:text-dark-200 prose-h3:mt-3 prose-h3:mb-1
                prose-h4:text-xs prose-h4:font-semibold prose-h4:text-dark-300 prose-h4:mt-2 prose-h4:mb-1
                prose-code:bg-dark-700 prose-code:text-pulse-300 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-xs
                prose-a:text-pulse-400 prose-a:no-underline hover:prose-a:underline"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(digest.summary) }}
            />
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-dark-800 flex justify-end">
          <button
            onClick={handleDismiss}
            className="bg-pulse-500/20 text-pulse-300 hover:bg-pulse-500/30 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
          >
            Dismiss
          </button>
        </div>
      </motion.div>
    </div>
  );
}
