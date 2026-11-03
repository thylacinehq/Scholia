import { useEffect, useState } from 'react';
import api from '../../../services/api';

interface Dependency {
  id: string;
  predecessor_id: string;
  successor_id: string;
  dep_type: 'blocks' | 'related' | 'duplicates';
  predecessor_title: string;
  successor_title: string;
}

interface Props {
  taskId: string;
}

const DEP_LABELS: Record<string, { label: string; color: string }> = {
  blocks: { label: 'blocks', color: 'text-red-400' },
  related: { label: 'related to', color: 'text-blue-400' },
  duplicates: { label: 'duplicates', color: 'text-amber-400' },
};

export default function DependencyList({ taskId }: Props) {
  const [deps, setDeps] = useState<Dependency[]>([]);
  const [adding, setAdding] = useState(false);
  const [targetId, setTargetId] = useState('');
  const [depType, setDepType] = useState<string>('blocks');
  const [direction, setDirection] = useState<string>('outgoing');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get(`/tasks/${taskId}/dependencies`)
      .then(r => setDeps(r.data.data || []))
      .catch(() => {});
  }, [taskId]);

  const handleAdd = async () => {
    if (!targetId.trim()) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await api.post(`/tasks/${taskId}/dependencies`, {
        target_task_id: targetId.trim(),
        dep_type: depType,
        direction,
      });
      if (res.data.data && !res.data.data.exists) {
        setDeps(prev => [...prev, res.data.data]);
      }
      setTargetId('');
      setAdding(false);
      // Refresh
      const fresh = await api.get(`/tasks/${taskId}/dependencies`);
      setDeps(fresh.data.data || []);
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setError(msg || 'Failed to add dependency');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (depId: string) => {
    try {
      await api.delete(`/tasks/dependencies/${depId}`);
      setDeps(prev => prev.filter(d => d.id !== depId));
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-dark-400 uppercase tracking-wider">
          Dependencies {deps.length > 0 && `(${deps.length})`}
        </span>
        <button
          onClick={() => setAdding(true)}
          className="text-xs text-dark-500 hover:text-pulse-400 transition-colors"
        >
          + Add
        </button>
      </div>

      <div className="space-y-1">
        {deps.map(dep => {
          const isOutgoing = dep.predecessor_id === taskId;
          const otherTitle = isOutgoing ? dep.successor_title : dep.predecessor_title;
          const meta = DEP_LABELS[dep.dep_type];
          return (
            <div key={dep.id} className="flex items-center gap-2 p-2 rounded-lg hover:bg-dark-800/40 group">
              <span className={`text-[10px] font-semibold ${meta.color} w-14 flex-shrink-0`}>
                {isOutgoing ? meta.label : `← ${meta.label}`}
              </span>
              <span className="flex-1 text-sm text-dark-300 truncate">{otherTitle}</span>
              <button
                onClick={() => handleRemove(dep.id)}
                className="opacity-0 group-hover:opacity-100 text-dark-600 hover:text-red-400 transition-all text-xs"
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>

      {adding && (
        <div className="space-y-2 p-3 bg-dark-800/50 rounded-lg border border-dark-700">
          <div className="flex gap-2">
            <select
              value={depType}
              onChange={e => setDepType(e.target.value)}
              className="bg-dark-800 border border-dark-700 text-dark-300 rounded-lg px-2 py-1 text-xs focus:outline-none"
            >
              <option value="blocks">blocks</option>
              <option value="related">related to</option>
              <option value="duplicates">duplicates</option>
            </select>
            <select
              value={direction}
              onChange={e => setDirection(e.target.value)}
              className="bg-dark-800 border border-dark-700 text-dark-300 rounded-lg px-2 py-1 text-xs focus:outline-none"
            >
              <option value="outgoing">outgoing</option>
              <option value="incoming">incoming</option>
            </select>
          </div>
          <input
            autoFocus
            value={targetId}
            onChange={e => setTargetId(e.target.value)}
            placeholder="Task ID..."
            className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-1.5 text-sm text-dark-100 placeholder-dark-600 focus:outline-none"
          />
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={handleAdd}
              disabled={submitting || !targetId.trim()}
              className="px-3 py-1.5 bg-pulse-600 hover:bg-pulse-500 text-white text-xs rounded-lg disabled:opacity-50 transition-colors"
            >
              Add
            </button>
            <button onClick={() => setAdding(false)} className="text-xs text-dark-500 hover:text-dark-300">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
