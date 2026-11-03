import { useEffect, useState } from 'react';
import { useTimeStore, TimeEntry } from '../../../stores/timeStore';
import api from '../../../services/api';
import { format } from 'date-fns';

interface Props {
  taskId: string;
}

function formatDuration(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function formatElapsed(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export default function TimePanel({ taskId }: Props) {
  const { runningEntry, elapsedSeconds, startTimer, stopTimer, loading } = useTimeStore();
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [showManual, setShowManual] = useState(false);
  const [manualDuration, setManualDuration] = useState('');
  const [manualDesc, setManualDesc] = useState('');

  const isTracking = runningEntry?.task_id === taskId;

  const loadEntries = async () => {
    try {
      const res = await api.get(`/tasks/${taskId}/time`);
      setEntries(res.data.data?.entries || []);
      setTotalSeconds(res.data.data?.total_seconds || 0);
    } catch { /* ignore */ }
  };

  useEffect(() => { loadEntries(); }, [taskId]);

  const handleStartStop = async () => {
    if (isTracking) {
      await stopTimer();
    } else {
      await startTimer(taskId);
    }
    loadEntries();
  };

  const handleManualAdd = async () => {
    const parts = manualDuration.trim().split(':');
    let seconds = 0;
    if (parts.length === 2) seconds = parseInt(parts[0]) * 60 + parseInt(parts[1]);
    else if (parts.length === 3) seconds = parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseInt(parts[2]);
    else seconds = parseInt(manualDuration) * 60;

    if (!seconds || isNaN(seconds)) return;
    try {
      await api.post('/time/entries', {
        task_id: taskId,
        started_at: new Date(Date.now() - seconds * 1000).toISOString(),
        duration_seconds: seconds,
        description: manualDesc || undefined,
      });
      setManualDuration('');
      setManualDesc('');
      setShowManual(false);
      loadEntries();
    } catch { /* ignore */ }
  };

  const handleDelete = async (entryId: string) => {
    try {
      await api.delete(`/time/entries/${entryId}`);
      loadEntries();
    } catch { /* ignore */ }
  };

  return (
    <div className="space-y-3">
      {/* Header with total + timer button */}
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-semibold text-dark-400 uppercase tracking-wider">Time Tracked</span>
          {totalSeconds > 0 && (
            <span className="ml-2 text-sm font-bold text-dark-200">{formatDuration(totalSeconds)}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowManual(!showManual)}
            className="text-xs text-dark-500 hover:text-dark-300 px-2 py-1 rounded hover:bg-dark-800 transition-colors"
          >
            + Manual
          </button>
          <button
            onClick={handleStartStop}
            disabled={loading}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              isTracking
                ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30'
                : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 border border-emerald-500/30'
            }`}
          >
            {isTracking ? (
              <>■ {formatElapsed(elapsedSeconds)}</>
            ) : (
              <>▶ Start</>
            )}
          </button>
        </div>
      </div>

      {/* Manual entry form */}
      {showManual && (
        <div className="p-3 bg-dark-800/50 rounded-lg border border-dark-700 space-y-2">
          <input
            value={manualDuration}
            onChange={e => setManualDuration(e.target.value)}
            placeholder="Duration (e.g. 30, 1:30, 2:30:00)"
            className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-1.5 text-sm text-dark-100 placeholder-dark-600 focus:outline-none"
          />
          <input
            value={manualDesc}
            onChange={e => setManualDesc(e.target.value)}
            placeholder="Description (optional)"
            className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-1.5 text-sm text-dark-100 placeholder-dark-600 focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              onClick={handleManualAdd}
              disabled={!manualDuration.trim()}
              className="px-3 py-1.5 bg-pulse-600 hover:bg-pulse-500 text-white text-xs rounded-lg disabled:opacity-50 transition-colors"
            >
              Add
            </button>
            <button onClick={() => setShowManual(false)} className="text-xs text-dark-500 hover:text-dark-300">Cancel</button>
          </div>
        </div>
      )}

      {/* Entry list */}
      <div className="space-y-1">
        {entries.map(entry => (
          <div key={entry.id} className="flex items-center gap-2 p-2 rounded-lg hover:bg-dark-800/40 group text-sm">
            <span className="text-dark-400 font-mono text-xs w-12">
              {entry.duration_seconds ? formatDuration(entry.duration_seconds) : '—'}
            </span>
            <span className="flex-1 text-dark-400 text-xs truncate">
              {entry.description || format(new Date(entry.started_at), 'MMM d, h:mma')}
            </span>
            <span className="text-dark-600 text-[10px]">{entry.user_name}</span>
            <button
              onClick={() => handleDelete(entry.id)}
              className="opacity-0 group-hover:opacity-100 text-dark-600 hover:text-red-400 transition-all text-xs ml-1"
            >
              ✕
            </button>
          </div>
        ))}
        {!entries.length && (
          <p className="text-xs text-dark-600 py-2">No time logged yet.</p>
        )}
      </div>
    </div>
  );
}
