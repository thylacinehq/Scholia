import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import api from '../../services/api';
import toast from 'react-hot-toast';

interface FocusSession {
  id: string;
  started_at: string;
  ends_at: string;
  duration_minutes: number;
}

const DURATIONS = [
  { label: '15 min', value: 15 },
  { label: '25 min', value: 25 },
  { label: '45 min', value: 45 },
  { label: '1 hour', value: 60 },
  { label: '2 hours', value: 120 },
];

interface Props {
  onClose: () => void;
}

export default function FocusMode({ onClose }: Props) {
  const [session, setSession] = useState<FocusSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDuration, setSelectedDuration] = useState(25);
  const [timeLeft, setTimeLeft] = useState(0);
  const [catchup, setCatchup] = useState<string | null>(null);
  const [loadingCatchup, setLoadingCatchup] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    loadCurrentSession();
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  useEffect(() => {
    if (session?.ends_at) {
      const tick = () => {
        const remaining = Math.max(0, Math.floor((new Date(session.ends_at).getTime() - Date.now()) / 1000));
        setTimeLeft(remaining);
        if (remaining === 0) endSession(true);
      };
      tick();
      timerRef.current = setInterval(tick, 1000);
      return () => { if (timerRef.current) clearInterval(timerRef.current); };
    }
  }, [session]);

  const loadCurrentSession = async () => {
    try {
      const res = await api.get('/focus/current');
      setSession(res.data.data);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const startSession = async () => {
    try {
      const res = await api.post('/focus/start', { durationMinutes: selectedDuration });
      setSession(res.data.data);
      setCatchup(null);
      toast.success(`Focus mode started — ${selectedDuration} minutes 🎯`);
    } catch {
      toast.error('Failed to start focus mode');
    }
  };

  const endSession = async (auto = false) => {
    if (timerRef.current) clearInterval(timerRef.current);
    try {
      const ended = await api.post('/focus/end');
      const prevSession = session;
      setSession(null);
      setTimeLeft(0);
      if (!auto) toast.success('Focus session ended');

      // Load catchup summary
      if (prevSession) {
        setLoadingCatchup(true);
        try {
          const res = await api.post('/focus/catchup', { sessionId: prevSession.id });
          setCatchup(res.data.data?.summary || null);
        } catch { /* ignore */ }
        finally { setLoadingCatchup(false); }
      }
    } catch {
      toast.error('Failed to end session');
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const progress = session
    ? 1 - timeLeft / (session.duration_minutes * 60)
    : 0;

  const circumference = 2 * Math.PI * 54;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.2 }}
        className="relative w-full max-w-md bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-dark-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-violet-500/20 border border-violet-500/30 flex items-center justify-center text-lg">
              🎯
            </div>
            <div>
              <h2 className="font-bold text-dark-100 text-sm">Focus Mode</h2>
              <p className="text-xs text-dark-600">Block distractions, stay in flow</p>
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-dark-600 text-sm">Loading...</div>
          ) : session ? (
            /* Active session */
            <div className="text-center">
              <div className="relative w-36 h-36 mx-auto mb-6">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="54" fill="none" stroke="#1e293b" strokeWidth="8" />
                  <circle
                    cx="60" cy="60" r="54"
                    fill="none"
                    stroke="url(#focusGrad)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - progress)}
                    style={{ transition: 'stroke-dashoffset 1s linear' }}
                  />
                  <defs>
                    <linearGradient id="focusGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#8b5cf6" />
                      <stop offset="100%" stopColor="#6366f1" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-3xl font-black text-white tabular-nums">{formatTime(timeLeft)}</span>
                  <span className="text-xs text-dark-500">remaining</span>
                </div>
              </div>
              <div className="mb-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/20">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                  <span className="text-xs font-medium text-red-300">Focus Active</span>
                </div>
              </div>
              <p className="text-sm text-dark-400 mb-6">
                Notifications are paused. You're in flow.
              </p>
              <button
                onClick={() => endSession()}
                className="w-full py-2.5 rounded-xl border border-dark-700 text-dark-400 hover:text-dark-200 hover:bg-dark-800 text-sm font-medium transition-colors"
              >
                End Focus Session
              </button>
            </div>
          ) : (
            /* Start session */
            <div>
              <p className="text-sm text-dark-400 mb-5">
                Activate focus mode to pause notifications and set your status to Do Not Disturb.
              </p>
              <div className="grid grid-cols-3 gap-2 mb-5">
                {DURATIONS.map(d => (
                  <button
                    key={d.value}
                    onClick={() => setSelectedDuration(d.value)}
                    className={`py-2.5 rounded-xl text-xs font-semibold transition-all border ${
                      selectedDuration === d.value
                        ? 'bg-violet-500/20 border-violet-500/40 text-violet-300'
                        : 'bg-dark-800 border-dark-700 text-dark-400 hover:border-dark-600 hover:text-dark-300'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <button
                onClick={startSession}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-violet-600 to-pulse-600 text-white font-bold text-sm hover:opacity-90 transition-opacity"
              >
                Start {selectedDuration}-min Focus Session
              </button>
            </div>
          )}

          {/* Catchup summary */}
          <AnimatePresence>
            {(catchup || loadingCatchup) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="mt-5 p-4 bg-dark-800 rounded-xl border border-dark-700"
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm">✨</span>
                  <span className="text-xs font-bold text-dark-300">Catch-up Summary</span>
                </div>
                {loadingCatchup ? (
                  <div className="flex items-center gap-2 text-xs text-dark-500">
                    <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Generating AI summary...
                  </div>
                ) : (
                  <p className="text-xs text-dark-400 leading-relaxed whitespace-pre-line">{catchup}</p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
