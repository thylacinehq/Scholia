import { useState, useRef } from 'react';
import { useTaskStore, Task } from '../../../stores/taskStore';
import { useProjectStore, BoardStatus, BoardGroup } from '../../../stores/projectStore';
import { format } from 'date-fns';

interface Props {
  boardId: string;
  onTaskClick: (taskId: string) => void;
  onCreateTask: (groupId: string, statusId: string) => void;
  groupBy?: string; // 'status' | 'group'
}

function TaskCard({ task, onClick, onDragStart }: {
  task: Task;
  onClick: () => void;
  onDragStart: (e: React.DragEvent) => void;
}) {
  const isOverdue = task.due_date && new Date(task.due_date) < new Date() && task.status_category !== 'done';

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={onClick}
      className="bg-dark-800 border border-dark-700 rounded-lg p-3 cursor-pointer hover:border-dark-600 hover:bg-dark-750 active:opacity-70 transition-all group"
    >
      {task.is_milestone && (
        <div className="flex items-center gap-1 mb-1.5">
          <span className="text-xs text-amber-400">◆ Milestone</span>
        </div>
      )}
      <p className="text-sm text-dark-100 font-medium leading-snug mb-2">{task.title}</p>

      <div className="flex items-center flex-wrap gap-1.5 mt-2">
        {task.priority !== 'normal' && (
          <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
            task.priority === 'urgent' ? 'bg-red-500/20 text-red-400' :
            task.priority === 'high' ? 'bg-orange-500/20 text-orange-400' :
            'bg-dark-700 text-dark-500'
          }`}>{task.priority}</span>
        )}
        {task.tags.map(t => (
          <span key={t.id} className="text-[10px] px-1.5 py-0.5 rounded" style={{ backgroundColor: t.color + '33', color: t.color }}>{t.name}</span>
        ))}
        {task.due_date && (
          <span className={`text-[10px] px-1.5 py-0.5 rounded ${isOverdue ? 'bg-red-500/20 text-red-400' : 'bg-dark-700 text-dark-500'}`}>
            📅 {format(new Date(task.due_date), 'MMM d')}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between mt-2">
        <div className="flex items-center gap-1">
          {task.checklist_total > 0 && (
            <span className="text-[10px] text-dark-500">{task.checklist_done}/{task.checklist_total} ✓</span>
          )}
          {task.comment_count > 0 && (
            <span className="text-[10px] text-dark-500">💬 {task.comment_count}</span>
          )}
          {task.subtask_count > 0 && (
            <span className="text-[10px] text-dark-500">⊞ {task.subtask_count}</span>
          )}
        </div>
        <div className="flex -space-x-1">
          {task.assignees.slice(0, 3).map(a => (
            <div
              key={a.user_id}
              className="w-5 h-5 rounded-full bg-pulse-700 border border-dark-800 flex items-center justify-center text-[9px] font-bold text-white"
              title={a.display_name}
            >
              {a.display_name?.[0]?.toUpperCase()}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function KanbanView({ boardId, onTaskClick, onCreateTask, groupBy = 'status' }: Props) {
  const { tasksByBoard, updateTask, moveTask } = useTaskStore();
  const { currentBoard } = useProjectStore();
  const tasks = tasksByBoard[boardId] || [];
  const [dragging, setDragging] = useState<{ taskId: string; sourceColId: string } | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState<Record<string, string>>({});
  const [addingInCol, setAddingInCol] = useState<string | null>(null);

  const statuses: BoardStatus[] = currentBoard?.statuses || [];
  const groups: BoardGroup[] = currentBoard?.groups || [];

  const columns = groupBy === 'status' ? statuses : groups;

  const tasksForCol = (colId: string): Task[] => {
    if (groupBy === 'status') {
      return tasks.filter(t => t.status_id === colId && !t.parent_task_id);
    }
    return tasks.filter(t => t.group_id === colId && !t.parent_task_id);
  };

  const handleDrop = async (e: React.DragEvent, targetColId: string) => {
    e.preventDefault();
    if (!dragging || dragging.sourceColId === targetColId) {
      setDragging(null);
      setDragOverCol(null);
      return;
    }
    const targetTasks = tasksForCol(targetColId);
    const newPosition = targetTasks.length > 0
      ? targetTasks[targetTasks.length - 1].position + 1000
      : 1000;

    if (groupBy === 'status') {
      await updateTask(dragging.taskId, { status_id: targetColId, position: newPosition } as Partial<Task>);
    } else {
      await moveTask(dragging.taskId, { group_id: targetColId, position: newPosition });
    }
    setDragging(null);
    setDragOverCol(null);
  };

  const handleQuickCreate = async (colId: string) => {
    const title = newTaskTitle[colId]?.trim();
    if (!title) return;
    const params: Record<string, unknown> = { board_id: boardId, title };
    if (groupBy === 'status') {
      params.status_id = colId;
      params.group_id = groups[0]?.id;
    } else {
      params.group_id = colId;
      params.status_id = statuses[0]?.id;
    }
    await useTaskStore.getState().createTask(params as Partial<import('../../../stores/taskStore').Task> & { board_id: string; title: string });
    setNewTaskTitle(prev => ({ ...prev, [colId]: '' }));
    setAddingInCol(null);
  };

  return (
    <div className="flex gap-4 h-full overflow-x-auto px-6 py-4 pb-6">
      {columns.map(col => {
        const colTasks = tasksForCol(col.id);
        const isDoneCol = groupBy === 'status' && (col as BoardStatus).category === 'done';

        return (
          <div
            key={col.id}
            className={`flex-shrink-0 w-72 flex flex-col rounded-xl border transition-colors ${
              dragOverCol === col.id
                ? 'border-pulse-500 bg-dark-800'
                : 'border-dark-700 bg-dark-850'
            }`}
            onDragOver={e => { e.preventDefault(); setDragOverCol(col.id); }}
            onDragLeave={() => setDragOverCol(null)}
            onDrop={e => handleDrop(e, col.id)}
          >
            {/* Column header */}
            <div className="flex items-center justify-between px-3 py-2.5 border-b border-dark-700">
              <div className="flex items-center gap-2">
                {groupBy === 'status' && (
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: (col as BoardStatus).color }} />
                )}
                <span className="text-sm font-medium text-dark-200">{col.name}</span>
                <span className="text-xs text-dark-500 bg-dark-800 rounded-full px-1.5 py-0.5">{colTasks.length}</span>
              </div>
              <button
                onClick={() => setAddingInCol(addingInCol === col.id ? null : col.id)}
                className="text-dark-500 hover:text-dark-300 text-lg leading-none transition-colors"
              >+</button>
            </div>

            {/* Tasks */}
            <div className="flex-1 overflow-y-auto p-2 space-y-2 min-h-[80px]">
              {colTasks.map(task => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onClick={() => onTaskClick(task.id)}
                  onDragStart={(e) => {
                    setDragging({ taskId: task.id, sourceColId: col.id });
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                />
              ))}

              {colTasks.length === 0 && !addingInCol && (
                <div className="text-xs text-dark-600 text-center py-4">
                  {isDoneCol ? 'No completed tasks' : 'Drop tasks here'}
                </div>
              )}
            </div>

            {/* Quick add */}
            {addingInCol === col.id ? (
              <div className="p-2 border-t border-dark-700">
                <input
                  autoFocus
                  type="text"
                  placeholder="Task title..."
                  value={newTaskTitle[col.id] || ''}
                  onChange={e => setNewTaskTitle(prev => ({ ...prev, [col.id]: e.target.value }))}
                  onKeyDown={e => { if (e.key === 'Enter') handleQuickCreate(col.id); if (e.key === 'Escape') setAddingInCol(null); }}
                  className="w-full bg-dark-800 border border-dark-600 rounded-lg px-2.5 py-1.5 text-sm text-dark-100 placeholder-dark-500 focus:outline-none focus:border-pulse-500"
                />
                <div className="flex gap-2 mt-1.5">
                  <button onClick={() => handleQuickCreate(col.id)} className="text-xs bg-pulse-600 hover:bg-pulse-500 text-white px-3 py-1 rounded transition-colors">Add</button>
                  <button onClick={() => setAddingInCol(null)} className="text-xs text-dark-400 hover:text-dark-200 px-2 py-1">Cancel</button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setAddingInCol(col.id)}
                className="px-3 py-2 text-xs text-dark-500 hover:text-dark-300 hover:bg-dark-800 text-left border-t border-dark-700/50 rounded-b-xl transition-colors"
              >+ Add task</button>
            )}
          </div>
        );
      })}

      {/* Add column button */}
      <button
        onClick={() => onCreateTask('', '')}
        className="flex-shrink-0 w-72 h-14 rounded-xl border border-dashed border-dark-700 hover:border-dark-500 text-dark-500 hover:text-dark-300 text-sm flex items-center justify-center gap-2 transition-colors"
      >
        + Add group
      </button>
    </div>
  );
}
