import { useState } from 'react';
import { useProjectStore, BoardView } from '../../stores/projectStore';
import { useViewStore } from '../../stores/viewStore';

interface Props {
  boardId: string;
  activeViewId: string | null;
  onViewChange: (view: BoardView) => void;
}

const VIEW_ICONS: Record<BoardView['view_type'], string> = {
  table: '⊞',
  kanban: '⬡',
  calendar: '📅',
  timeline: '⟶',
  workload: '👥',
  chart: '📊',
  form: '📋',
};

export default function ViewSwitcher({ boardId, activeViewId, onViewChange }: Props) {
  const { currentBoard, createView } = useProjectStore();
  const views: BoardView[] = currentBoard?.views || [];
  const [showAdd, setShowAdd] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const [newViewType, setNewViewType] = useState<BoardView['view_type']>('table');

  const handleAdd = async () => {
    if (!newViewName.trim()) return;
    const view = await createView(boardId, newViewName.trim(), newViewType);
    onViewChange(view);
    setShowAdd(false);
    setNewViewName('');
  };

  return (
    <div className="flex items-center gap-1">
      {views.map(v => (
        <button
          key={v.id}
          onClick={() => onViewChange(v)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-colors ${
            activeViewId === v.id
              ? 'bg-dark-800 text-dark-100'
              : 'text-dark-500 hover:text-dark-300 hover:bg-dark-800/50'
          }`}
        >
          <span className="text-base leading-none">{VIEW_ICONS[v.view_type]}</span>
          <span>{v.name}</span>
        </button>
      ))}

      {showAdd ? (
        <div className="flex items-center gap-1.5 bg-dark-800 border border-dark-700 rounded-lg px-2 py-1">
          <input
            autoFocus
            type="text"
            placeholder="View name"
            value={newViewName}
            onChange={e => setNewViewName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleAdd(); if (e.key === 'Escape') setShowAdd(false); }}
            className="bg-transparent text-sm text-dark-100 placeholder-dark-500 focus:outline-none w-24"
          />
          <select
            value={newViewType}
            onChange={e => setNewViewType(e.target.value as BoardView['view_type'])}
            className="bg-dark-700 text-xs text-dark-300 rounded px-1 py-0.5 focus:outline-none"
          >
            <option value="table">Table</option>
            <option value="kanban">Kanban</option>
            <option value="calendar">Calendar</option>
            <option value="timeline">Timeline</option>
            <option value="workload">Workload</option>
            <option value="chart">Chart</option>
          </select>
          <button onClick={handleAdd} className="text-xs text-pulse-400 hover:text-pulse-300">Add</button>
          <button onClick={() => setShowAdd(false)} className="text-xs text-dark-500 hover:text-dark-300">✕</button>
        </div>
      ) : (
        <button
          onClick={() => setShowAdd(true)}
          className="px-2 py-1.5 text-dark-500 hover:text-dark-300 hover:bg-dark-800/50 rounded-lg text-sm transition-colors"
        >
          + View
        </button>
      )}
    </div>
  );
}
