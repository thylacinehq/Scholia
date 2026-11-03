import { useState, useCallback, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useTaskStore, Task } from '../../../stores/taskStore';
import { useProjectStore, BoardGroup, BoardStatus, CustomField } from '../../../stores/projectStore';
import { useViewStore } from '../../../stores/viewStore';
import { formatFieldValue } from '../fields/registry';
import { format } from 'date-fns';
import api from '../../../services/api';

interface Props {
  boardId: string;
  onTaskClick: (taskId: string) => void;
}

const PRIORITY_COLORS: Record<string, string> = {
  urgent: 'text-red-400',
  high: 'text-orange-400',
  normal: 'text-dark-400',
  low: 'text-dark-600',
};

const ROW_HEIGHT = 36;

function StatusChip({ status }: { status: { name: string; color: string } | undefined }) {
  if (!status) return <span className="text-dark-600 text-xs">—</span>;
  return (
    <span
      className="text-xs px-2 py-0.5 rounded-full font-medium"
      style={{ backgroundColor: status.color + '22', color: status.color, border: `1px solid ${status.color}44` }}
    >
      {status.name}
    </span>
  );
}

interface EditState { taskId: string; field: string; value: unknown }

// Mobile card view for small screens
function MobileTaskCard({ task, statusMap, onClick }: { task: Task; statusMap: Record<string, BoardStatus>; onClick: () => void }) {
  const status = task.status_id ? statusMap[task.status_id] : undefined;
  return (
    <div
      onClick={onClick}
      className="mx-3 mb-2 p-3 bg-dark-800 border border-dark-700 rounded-lg cursor-pointer hover:border-pulse-600 transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm text-dark-100 flex-1">{task.title}</span>
        {status && (
          <span
            className="text-xs px-1.5 py-0.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: status.color + '22', color: status.color }}
          >
            {status.name}
          </span>
        )}
      </div>
      <div className="flex items-center gap-3 mt-2">
        {task.priority && task.priority !== 'normal' && (
          <span className={`text-xs capitalize ${PRIORITY_COLORS[task.priority]}`}>{task.priority}</span>
        )}
        {task.due_date && (
          <span className={`text-xs ${new Date(task.due_date) < new Date() && task.status_category !== 'done' ? 'text-red-400' : 'text-dark-500'}`}>
            {format(new Date(task.due_date), 'MMM d')}
          </span>
        )}
        {task.assignees.length > 0 && (
          <div className="flex -space-x-1">
            {task.assignees.slice(0, 3).map(a => (
              <div key={a.user_id} title={a.display_name} className="w-4 h-4 rounded-full bg-pulse-700 border border-dark-800 flex items-center justify-center text-[8px] font-bold text-white">
                {a.display_name?.[0]?.toUpperCase()}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Virtualized group rows
function VirtualGroupRows({
  tasks,
  fields,
  statusMap,
  editing,
  selectedIds,
  onSelect,
  onTaskClick,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
}: {
  tasks: Task[];
  fields: CustomField[];
  statusMap: Record<string, BoardStatus>;
  editing: EditState | null;
  selectedIds: Set<string>;
  onSelect: (id: string) => void;
  onTaskClick: (id: string) => void;
  onStartEdit: (taskId: string, field: string, value: unknown) => void;
  onCommitEdit: (taskId: string, field: string, value: unknown) => void;
  onCancelEdit: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: tasks.length,
    getScrollElement: () => containerRef.current?.closest('.table-scroll-container') as HTMLElement | null,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
    getItemKey: i => tasks[i].id,
  });

  const items = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();

  return (
    <div ref={containerRef} style={{ height: totalSize, position: 'relative' }}>
      {items.map(vRow => {
        const task = tasks[vRow.index];
        return (
          <div
            key={task.id}
            style={{ position: 'absolute', top: vRow.start, width: '100%', height: ROW_HEIGHT }}
          >
            <TableRow
              task={task}
              fields={fields}
              statusMap={statusMap}
              editing={editing}
              selected={selectedIds.has(task.id)}
              onSelect={() => onSelect(task.id)}
              onClick={() => onTaskClick(task.id)}
              onStartEdit={(field, value) => onStartEdit(task.id, field, value)}
              onCommitEdit={(field, value) => onCommitEdit(task.id, field, value)}
              onCancelEdit={onCancelEdit}
              isEven={vRow.index % 2 === 0}
            />
          </div>
        );
      })}
    </div>
  );
}

export default function TableView({ boardId, onTaskClick }: Props) {
  const { tasksByBoard, updateTask, createTask } = useTaskStore();
  const { currentBoard } = useProjectStore();
  const { searchQuery, filters } = useViewStore();

  const tasks = tasksByBoard[boardId] || [];
  const groups: BoardGroup[] = currentBoard?.groups || [];
  const statuses: BoardStatus[] = currentBoard?.statuses || [];
  const fields: CustomField[] = (currentBoard?.fields || []).filter(f => !f.archived_at);

  const [editing, setEditing] = useState<EditState | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [newTaskInGroup, setNewTaskInGroup] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  const statusMap = Object.fromEntries(statuses.map(s => [s.id, s]));

  const filteredTasks = tasks.filter(t => {
    if (t.parent_task_id) return false;
    if (searchQuery && !t.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    for (const f of filters) {
      if (f.field === 'status' && t.status_id !== f.value) return false;
      if (f.field === 'priority' && t.priority !== f.value) return false;
    }
    return true;
  });

  const tasksByGroup = groups.reduce((acc, g) => {
    acc[g.id] = filteredTasks.filter(t => t.group_id === g.id);
    return acc;
  }, {} as Record<string, Task[]>);

  const handleInlineEdit = useCallback(async (taskId: string, field: string, value: unknown) => {
    setEditing(null);
    try {
      if (field.startsWith('field:')) {
        const fieldId = field.slice(6);
        await api.put(`/tasks/${taskId}/fields/${fieldId}`, { value });
      } else {
        await updateTask(taskId, { [field]: value } as Partial<Task>);
      }
    } catch {
      // rollback optimistic would go here
    }
  }, [updateTask]);

  const handleQuickCreate = async (groupId: string) => {
    if (!newTaskTitle.trim()) return;
    await createTask({
      board_id: boardId,
      title: newTaskTitle.trim(),
      group_id: groupId,
    });
    setNewTaskTitle('');
    setNewTaskInGroup(null);
  };

  const toggleSelect = (taskId: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId); else next.add(taskId);
      return next;
    });
  };

  // Mobile: card list
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  if (isMobile) {
    return (
      <div className="flex-1 overflow-y-auto py-2">
        {groups.map(group => {
          const groupTasks = tasksByGroup[group.id] || [];
          const isCollapsed = collapsed[group.id];
          return (
            <div key={group.id}>
              <button
                onClick={() => setCollapsed(prev => ({ ...prev, [group.id]: !prev[group.id] }))}
                className="w-full flex items-center gap-2 px-3 py-2 bg-dark-900 border-b border-dark-800"
              >
                <div className="w-2 h-2 rounded-sm" style={{ backgroundColor: group.color || '#6366f1' }} />
                <span className="text-sm font-medium text-dark-200">{group.name}</span>
                <span className="text-xs text-dark-500">({groupTasks.length})</span>
                <span className="ml-auto text-dark-500 text-xs">{isCollapsed ? '▶' : '▼'}</span>
              </button>
              {!isCollapsed && groupTasks.map(task => (
                <MobileTaskCard key={task.id} task={task} statusMap={statusMap} onClick={() => onTaskClick(task.id)} />
              ))}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="table-scroll-container flex-1 overflow-auto">
      {/* Column headers */}
      <div className="sticky top-0 z-10 bg-dark-900 border-b border-dark-700">
        <div className="flex items-center h-9 min-w-[800px]">
          <div className="w-8 flex-shrink-0" />
          <div className="flex-1 min-w-[300px] px-3 text-xs font-medium text-dark-500 uppercase tracking-wider">Task</div>
          <div className="w-32 px-3 text-xs font-medium text-dark-500 uppercase tracking-wider">Status</div>
          <div className="w-24 px-3 text-xs font-medium text-dark-500 uppercase tracking-wider">Priority</div>
          <div className="w-32 px-3 text-xs font-medium text-dark-500 uppercase tracking-wider">Assignees</div>
          <div className="w-28 px-3 text-xs font-medium text-dark-500 uppercase tracking-wider">Due Date</div>
          {fields.slice(0, 4).map(f => (
            <div key={f.id} className="w-28 px-3 text-xs font-medium text-dark-500 uppercase tracking-wider truncate">{f.name}</div>
          ))}
        </div>
      </div>

      {/* Groups */}
      {groups.map(group => {
        const groupTasks = tasksByGroup[group.id] || [];
        const isCollapsed = collapsed[group.id];

        return (
          <div key={group.id} className="min-w-[800px]">
            {/* Group header */}
            <div className="flex items-center gap-2 px-3 py-2 bg-dark-900 border-b border-dark-800 sticky top-9 z-10">
              <button
                onClick={() => setCollapsed(prev => ({ ...prev, [group.id]: !prev[group.id] }))}
                className="text-dark-500 hover:text-dark-300 text-xs w-4 transition-colors"
              >
                {isCollapsed ? '▶' : '▼'}
              </button>
              <div className="w-2 h-2 rounded-sm" style={{ backgroundColor: group.color || '#6366f1' }} />
              <span className="text-sm font-medium text-dark-200">{group.name}</span>
              <span className="text-xs text-dark-500">({groupTasks.length})</span>
            </div>

            {!isCollapsed && (
              <>
                {groupTasks.length > 50 ? (
                  <VirtualGroupRows
                    tasks={groupTasks}
                    fields={fields.slice(0, 4)}
                    statusMap={statusMap}
                    editing={editing}
                    selectedIds={selectedIds}
                    onSelect={toggleSelect}
                    onTaskClick={onTaskClick}
                    onStartEdit={(taskId, field, value) => setEditing({ taskId, field, value })}
                    onCommitEdit={handleInlineEdit}
                    onCancelEdit={() => setEditing(null)}
                  />
                ) : (
                  groupTasks.map((task, index) => (
                    <TableRow
                      key={task.id}
                      task={task}
                      fields={fields.slice(0, 4)}
                      statusMap={statusMap}
                      editing={editing}
                      selected={selectedIds.has(task.id)}
                      onSelect={() => toggleSelect(task.id)}
                      onClick={() => onTaskClick(task.id)}
                      onStartEdit={(field, value) => setEditing({ taskId: task.id, field, value })}
                      onCommitEdit={(field, value) => handleInlineEdit(task.id, field, value)}
                      onCancelEdit={() => setEditing(null)}
                      isEven={index % 2 === 0}
                    />
                  ))
                )}

                {/* Quick add row */}
                {newTaskInGroup === group.id ? (
                  <div className="flex items-center h-9 border-b border-dark-800 hover:bg-dark-850">
                    <div className="w-8 flex-shrink-0" />
                    <div className="flex-1 px-2">
                      <input
                        autoFocus
                        type="text"
                        placeholder="New task title..."
                        value={newTaskTitle}
                        onChange={e => setNewTaskTitle(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') handleQuickCreate(group.id);
                          if (e.key === 'Escape') setNewTaskInGroup(null);
                        }}
                        className="w-full bg-transparent text-sm text-dark-100 placeholder-dark-600 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1 pr-2">
                      <button onClick={() => handleQuickCreate(group.id)} className="text-xs bg-pulse-600 hover:bg-pulse-500 text-white px-2 py-0.5 rounded">Add</button>
                      <button onClick={() => setNewTaskInGroup(null)} className="text-xs text-dark-500 hover:text-dark-300 px-1">✕</button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => { setNewTaskInGroup(group.id); setNewTaskTitle(''); }}
                    className="flex items-center gap-1.5 px-10 py-2 text-xs text-dark-600 hover:text-dark-400 hover:bg-dark-850 w-full text-left border-b border-dark-800 transition-colors"
                  >
                    + Add task
                  </button>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface RowProps {
  task: Task;
  fields: CustomField[];
  statusMap: Record<string, BoardStatus>;
  editing: EditState | null;
  selected: boolean;
  isEven: boolean;
  onSelect: () => void;
  onClick: () => void;
  onStartEdit: (field: string, value: unknown) => void;
  onCommitEdit: (field: string, value: unknown) => void;
  onCancelEdit: () => void;
}

function TableRow({ task, fields, statusMap, editing, selected, isEven, onSelect, onClick, onStartEdit, onCommitEdit, onCancelEdit }: RowProps) {
  const isEditingThis = (field: string) => editing?.taskId === task.id && editing?.field === field;
  const { statuses } = useProjectStore(s => s.currentBoard || { statuses: [] as BoardStatus[] });

  return (
    <div
      className={`flex items-center h-9 border-b border-dark-800 group cursor-pointer transition-colors ${
        selected ? 'bg-pulse-900/20' : isEven ? 'bg-dark-900 hover:bg-dark-850' : 'bg-dark-900/50 hover:bg-dark-850'
      }`}
    >
      {/* Checkbox */}
      <div className="w-8 flex-shrink-0 flex items-center justify-center">
        <input
          type="checkbox"
          checked={selected}
          onChange={onSelect}
          onClick={e => e.stopPropagation()}
          className="w-3.5 h-3.5 rounded accent-pulse-500 opacity-0 group-hover:opacity-100 transition-opacity"
        />
      </div>

      {/* Title */}
      <div
        className="flex-1 min-w-[300px] px-3 flex items-center gap-2"
        onClick={onClick}
      >
        {task.is_milestone && <span className="text-amber-400 text-xs">◆</span>}
        <span className="text-sm text-dark-100 truncate hover:text-pulse-300 transition-colors">{task.title}</span>
        {task.subtask_count > 0 && (
          <span className="text-[10px] text-dark-600">{task.subtask_count} sub</span>
        )}
      </div>

      {/* Status */}
      <div className="w-32 px-3" onClick={e => { e.stopPropagation(); onStartEdit('status_id', task.status_id); }}>
        {isEditingThis('status_id') ? (
          <select
            autoFocus
            value={editing?.value as string || ''}
            onChange={e => onCommitEdit('status_id', e.target.value)}
            onBlur={onCancelEdit}
            className="bg-dark-800 border border-pulse-500 rounded px-1.5 py-0.5 text-xs focus:outline-none w-full"
          >
            {(statuses || []).map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        ) : (
          <StatusChip status={task.status_id ? statusMap[task.status_id] : undefined} />
        )}
      </div>

      {/* Priority */}
      <div
        className="w-24 px-3"
        onClick={e => { e.stopPropagation(); onStartEdit('priority', task.priority); }}
      >
        {isEditingThis('priority') ? (
          <select
            autoFocus
            value={editing?.value as string || 'normal'}
            onChange={e => onCommitEdit('priority', e.target.value)}
            onBlur={onCancelEdit}
            className="bg-dark-800 border border-pulse-500 rounded px-1.5 py-0.5 text-xs focus:outline-none"
          >
            {['urgent','high','normal','low'].map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        ) : (
          <span className={`text-xs capitalize ${PRIORITY_COLORS[task.priority]}`}>{task.priority}</span>
        )}
      </div>

      {/* Assignees */}
      <div className="w-32 px-3 flex -space-x-1" onClick={onClick}>
        {task.assignees.slice(0, 4).map(a => (
          <div
            key={a.user_id}
            title={a.display_name}
            className="w-5 h-5 rounded-full bg-pulse-700 border border-dark-900 flex items-center justify-center text-[9px] font-bold text-white"
          >
            {a.display_name?.[0]?.toUpperCase()}
          </div>
        ))}
        {task.assignees.length === 0 && <span className="text-dark-600 text-xs">—</span>}
      </div>

      {/* Due date */}
      <div
        className="w-28 px-3"
        onClick={e => { e.stopPropagation(); onStartEdit('due_date', task.due_date ? format(new Date(task.due_date), 'yyyy-MM-dd') : ''); }}
      >
        {isEditingThis('due_date') ? (
          <input
            autoFocus
            type="date"
            value={editing?.value as string || ''}
            onChange={e => onCommitEdit('due_date', e.target.value)}
            onBlur={onCancelEdit}
            className="bg-dark-800 border border-pulse-500 rounded px-1 py-0.5 text-xs focus:outline-none"
          />
        ) : task.due_date ? (
          <span className={`text-xs ${new Date(task.due_date) < new Date() && task.status_category !== 'done' ? 'text-red-400' : 'text-dark-400'}`}>
            {format(new Date(task.due_date), 'MMM d')}
          </span>
        ) : (
          <span className="text-dark-700 text-xs">—</span>
        )}
      </div>

      {/* Custom fields */}
      {fields.map(field => {
        const fv = task.field_values.find(v => v.field_id === field.id);
        const fieldKey = `field:${field.id}`;
        return (
          <div
            key={field.id}
            className="w-28 px-3"
            onClick={e => { e.stopPropagation(); onStartEdit(fieldKey, fv?.value); }}
          >
            {isEditingThis(fieldKey) ? (
              <input
                autoFocus
                type={field.field_type === 'number' ? 'number' : 'text'}
                defaultValue={String(fv?.value ?? '')}
                onBlur={e => onCommitEdit(fieldKey, e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') onCancelEdit(); }}
                className="bg-dark-800 border border-pulse-500 rounded px-1 py-0.5 text-xs focus:outline-none w-full"
              />
            ) : (
              <span className="text-xs text-dark-400 truncate block">{formatFieldValue(field, fv?.value)}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
