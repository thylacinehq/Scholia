import { useState, useEffect, useRef } from 'react';
import api from '../../../services/api';

interface LinkedTask {
  id: string;
  title: string;
  status_name?: string;
  status_color?: string;
  board_name?: string;
}

interface Props {
  value: string[] | null | undefined;  // array of task IDs
  boardId?: string;
  onChange?: (ids: string[]) => void;
  readOnly?: boolean;
}

export function RelationshipFieldCell({ value, readOnly, boardId, onChange }: Props) {
  const [tasks, setTasks] = useState<LinkedTask[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const ids = Array.isArray(value) ? value : [];
    if (!ids.length) { setTasks([]); return; }
    Promise.all(ids.map(id => api.get(`/tasks/${id}`).then(r => r.data.data).catch(() => null)))
      .then(results => setTasks(results.filter(Boolean) as LinkedTask[]));
  }, [JSON.stringify(value)]);

  if (readOnly || !onChange) {
    if (!tasks.length) return <span className="text-dark-600 text-xs">—</span>;
    return (
      <div className="flex flex-wrap gap-1">
        {tasks.map(t => (
          <span key={t.id} className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-dark-700 rounded text-xs text-dark-200 max-w-[120px]">
            {t.status_color && <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: t.status_color }} />}
            <span className="truncate">{t.title}</span>
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        className="flex flex-wrap gap-1 min-h-[24px] cursor-pointer"
        onClick={() => setOpen(true)}
      >
        {tasks.map(t => (
          <span key={t.id} className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-dark-700 rounded text-xs text-dark-200">
            {t.status_color && <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: t.status_color }} />}
            <span className="truncate max-w-[100px]">{t.title}</span>
            <button
              onClick={e => { e.stopPropagation(); onChange((Array.isArray(value) ? value : []).filter(id => id !== t.id)); }}
              className="ml-0.5 text-dark-500 hover:text-dark-200"
            >×</button>
          </span>
        ))}
        {!tasks.length && <span className="text-dark-600 text-xs">Link tasks...</span>}
      </div>
      {open && (
        <RelationshipPicker
          selectedIds={Array.isArray(value) ? value : []}
          boardId={boardId}
          onSelect={id => {
            const ids = Array.isArray(value) ? value : [];
            if (!ids.includes(id)) onChange([...ids, id]);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

function RelationshipPicker({ selectedIds, boardId, onSelect, onClose }: {
  selectedIds: string[];
  boardId?: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<LinkedTask[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  useEffect(() => {
    if (!q.trim()) { setResults([]); return; }
    setLoading(true);
    const params = new URLSearchParams({ q, type: 'tasks', limit: '10' });
    if (boardId) params.set('boardId', boardId);
    api.get(`/search?${params}`)
      .then(r => setResults((r.data.data?.tasks || r.data.data || []) as LinkedTask[]))
      .catch(() => setResults([]))
      .finally(() => setLoading(false));
  }, [q]);

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div className="absolute z-50 top-full mt-1 left-0 w-72 bg-dark-900 border border-dark-700 rounded-lg shadow-2xl">
        <div className="p-2 border-b border-dark-700">
          <input
            ref={inputRef}
            type="text"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search tasks..."
            className="w-full bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded px-2 py-1.5 text-sm text-dark-100 placeholder-dark-500 focus:outline-none"
          />
        </div>
        <div className="max-h-48 overflow-y-auto">
          {loading && <div className="px-3 py-2 text-xs text-dark-500">Searching...</div>}
          {!loading && q && !results.length && (
            <div className="px-3 py-2 text-xs text-dark-500">No tasks found</div>
          )}
          {!loading && !q && (
            <div className="px-3 py-2 text-xs text-dark-500">Type to search tasks</div>
          )}
          {results.map(task => (
            <button
              key={task.id}
              onClick={() => { onSelect(task.id); onClose(); }}
              disabled={selectedIds.includes(task.id)}
              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-dark-800 text-left disabled:opacity-40 disabled:cursor-default"
            >
              {task.status_color && (
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: task.status_color }} />
              )}
              <div className="flex-1 min-w-0">
                <div className="text-sm text-dark-200 truncate">{task.title}</div>
                {task.board_name && (
                  <div className="text-xs text-dark-500 truncate">{task.board_name}</div>
                )}
              </div>
              {selectedIds.includes(task.id) && <span className="text-xs text-pulse-500">✓</span>}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
