import { useEffect } from 'react';
import { useTimeStore } from '../../stores/timeStore';

function formatElapsed(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export default function TimerWidget() {
  const { runningEntry, elapsedSeconds, loading, fetchRunning, stopTimer } = useTimeStore();

  useEffect(() => {
    fetchRunning();
  }, []);

  if (!runningEntry) return null;

  return (
    <div className="fixed top-3 right-4 z-50 flex items-center gap-2 bg-dark-900 border border-emerald-500/30 rounded-full px-3 py-1.5 shadow-lg text-xs">
      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
      <span className="text-emerald-400 font-mono font-bold">{formatElapsed(elapsedSeconds)}</span>
      <span className="text-dark-400 truncate max-w-[120px]">{runningEntry.task_title || 'Tracking'}</span>
      <button
        onClick={stopTimer}
        disabled={loading}
        className="ml-1 text-dark-500 hover:text-red-400 transition-colors"
        title="Stop timer"
      >
        ■
      </button>
    </div>
  );
}
