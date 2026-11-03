import { useState } from 'react';
import { useViewStore } from '../../stores/viewStore';
import { useProjectStore, BoardStatus } from '../../stores/projectStore';

export default function FilterBar() {
  const { filters, removeFilter, clearFilters, setGroupBy, groupBy, addFilter, setSearchQuery, searchQuery } = useViewStore();
  const { currentBoard } = useProjectStore();
  const statuses: BoardStatus[] = currentBoard?.statuses || [];
  const [showFilters, setShowFilters] = useState(false);

  return (
    <div className="flex items-center gap-2 px-4 py-2 border-b border-dark-700 bg-dark-900/50 flex-wrap">
      {/* Search */}
      <div className="flex items-center gap-1.5 bg-dark-800 border border-dark-700 rounded-lg px-2.5 py-1.5">
        <span className="text-dark-500 text-xs">🔍</span>
        <input
          type="text"
          placeholder="Search tasks..."
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          className="bg-transparent text-sm text-dark-200 placeholder-dark-500 focus:outline-none w-36"
        />
        {searchQuery && (
          <button onClick={() => setSearchQuery('')} className="text-dark-500 hover:text-dark-300 text-xs">✕</button>
        )}
      </div>

      {/* Group by */}
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-dark-500">Group by:</span>
        <select
          value={groupBy}
          onChange={e => setGroupBy(e.target.value)}
          className="bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-sm text-dark-200 focus:outline-none"
        >
          <option value="status">Status</option>
          <option value="group">Group</option>
          <option value="assignee">Assignee</option>
          <option value="priority">Priority</option>
        </select>
      </div>

      {/* Active filters chips */}
      {filters.map((f, i) => (
        <div key={i} className="flex items-center gap-1 bg-pulse-900/30 border border-pulse-800 rounded-full px-2.5 py-1 text-xs text-pulse-300">
          <span>{f.field}: {String(f.value)}</span>
          <button onClick={() => removeFilter(i)} className="text-pulse-400 hover:text-white">✕</button>
        </div>
      ))}

      {/* Filter button */}
      <button
        onClick={() => setShowFilters(!showFilters)}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm transition-colors ${
          showFilters || filters.length > 0
            ? 'bg-pulse-900/30 text-pulse-300 border border-pulse-800'
            : 'text-dark-500 hover:text-dark-300 hover:bg-dark-800 border border-transparent'
        }`}
      >
        <span>⚙</span>
        <span>Filter</span>
        {filters.length > 0 && <span className="bg-pulse-600 text-white text-[10px] rounded-full w-4 h-4 flex items-center justify-center">{filters.length}</span>}
      </button>

      {filters.length > 0 && (
        <button onClick={clearFilters} className="text-xs text-dark-500 hover:text-dark-300 transition-colors">
          Clear all
        </button>
      )}

      {/* Filter panel */}
      {showFilters && (
        <div className="w-full mt-1 bg-dark-800 border border-dark-700 rounded-lg p-3 flex flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-dark-500">Status:</span>
            <select
              className="bg-dark-700 border border-dark-600 rounded px-2 py-1 text-xs text-dark-200 focus:outline-none"
              onChange={e => { if (e.target.value) addFilter({ field: 'status', op: 'eq', value: e.target.value }); }}
              defaultValue=""
            >
              <option value="">— Any —</option>
              {statuses.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-dark-500">Priority:</span>
            <select
              className="bg-dark-700 border border-dark-600 rounded px-2 py-1 text-xs text-dark-200 focus:outline-none"
              onChange={e => { if (e.target.value) addFilter({ field: 'priority', op: 'eq', value: e.target.value }); }}
              defaultValue=""
            >
              <option value="">— Any —</option>
              {['urgent','high','normal','low'].map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
