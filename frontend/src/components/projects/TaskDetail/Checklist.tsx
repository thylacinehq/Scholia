import { useState } from 'react';
import { useTaskStore, ChecklistItem } from '../../../stores/taskStore';

interface Props {
  taskId: string;
}

export default function Checklist({ taskId }: Props) {
  const { selectedTaskChecklist, addChecklistItem, updateChecklistItem, deleteChecklistItem } = useTaskStore();
  const [newContent, setNewContent] = useState('');
  const [adding, setAdding] = useState(false);

  const done = selectedTaskChecklist.filter(i => i.is_done).length;
  const total = selectedTaskChecklist.length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  const handleAdd = async () => {
    if (!newContent.trim()) return;
    await addChecklistItem(taskId, newContent.trim());
    setNewContent('');
  };

  return (
    <div className="space-y-2">
      {total > 0 && (
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xs text-dark-400">{done}/{total}</span>
          <div className="flex-1 h-1.5 bg-dark-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-pulse-500 rounded-full transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs text-dark-400">{pct}%</span>
        </div>
      )}

      {selectedTaskChecklist.map((item: ChecklistItem) => (
        <div key={item.id} className="flex items-start gap-2 group">
          <button
            onClick={() => updateChecklistItem(taskId, item.id, { is_done: !item.is_done })}
            className={`mt-0.5 w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center transition-colors ${
              item.is_done
                ? 'bg-pulse-600 border-pulse-600 text-white'
                : 'border-dark-600 hover:border-pulse-500'
            }`}
          >
            {item.is_done && <span className="text-[10px]">✓</span>}
          </button>
          <span className={`flex-1 text-sm ${item.is_done ? 'line-through text-dark-500' : 'text-dark-200'}`}>
            {item.content}
          </span>
          <button
            onClick={() => deleteChecklistItem(taskId, item.id)}
            className="opacity-0 group-hover:opacity-100 text-dark-500 hover:text-red-400 text-xs transition-opacity"
          >✕</button>
        </div>
      ))}

      {adding ? (
        <div className="flex gap-2">
          <input
            type="text"
            value={newContent}
            onChange={e => setNewContent(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleAdd(); if (e.key === 'Escape') setAdding(false); }}
            placeholder="Add item..."
            autoFocus
            className="flex-1 bg-dark-800 border border-dark-600 rounded px-2 py-1 text-sm text-dark-100 placeholder-dark-500 focus:outline-none focus:border-pulse-500"
          />
          <button onClick={handleAdd} className="text-xs bg-pulse-600 hover:bg-pulse-500 text-white px-2 py-1 rounded">Add</button>
          <button onClick={() => setAdding(false)} className="text-xs text-dark-400 hover:text-dark-200 px-2 py-1">Cancel</button>
        </div>
      ) : (
        <button
          onClick={() => setAdding(true)}
          className="text-sm text-dark-500 hover:text-dark-300 flex items-center gap-1.5 transition-colors"
        >
          <span>+</span> Add item
        </button>
      )}
    </div>
  );
}
