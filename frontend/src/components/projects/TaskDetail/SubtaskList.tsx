import { useState } from 'react';
import { useTaskStore, Task } from '../../../stores/taskStore';
import { useProjectStore } from '../../../stores/projectStore';

interface Props {
  parentTask: Task;
  onTaskClick: (taskId: string) => void;
}

export default function SubtaskList({ parentTask, onTaskClick }: Props) {
  const { tasksByBoard, createTask } = useTaskStore();
  const { currentBoard } = useProjectStore();
  const [newTitle, setNewTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Find subtasks across the board cache
  const allTasks = Object.values(tasksByBoard).flat() as Task[];
  const subtasks = allTasks.filter(t => t.parent_task_id === parentTask.id);

  const handleCreate = async () => {
    if (!newTitle.trim() || !parentTask.board_id) return;
    setSubmitting(true);
    try {
      await createTask({
        board_id: parentTask.board_id,
        group_id: parentTask.group_id,
        title: newTitle.trim(),
        parent_task_id: parentTask.id,
      });
      setNewTitle('');
      setAdding(false);
    } finally {
      setSubmitting(false);
    }
  };

  const doneCount = subtasks.filter(t => t.completed_at).length;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-dark-400 uppercase tracking-wider">
          Subtasks {subtasks.length > 0 && `(${doneCount}/${subtasks.length})`}
        </span>
        {subtasks.length > 0 && (
          <div className="flex-1 mx-3 h-1 rounded-full bg-dark-700 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${subtasks.length > 0 ? (doneCount / subtasks.length) * 100 : 0}%` }}
            />
          </div>
        )}
        <button
          onClick={() => setAdding(true)}
          className="text-xs text-dark-500 hover:text-pulse-400 transition-colors"
        >
          + Add
        </button>
      </div>

      <div className="space-y-1">
        {subtasks.map(subtask => {
          const status = currentBoard?.statuses?.find(s => s.id === subtask.status_id);
          const isDone = status?.category === 'done' || !!subtask.completed_at;
          return (
            <div
              key={subtask.id}
              onClick={() => onTaskClick(subtask.id)}
              className="flex items-center gap-2 p-2 rounded-lg hover:bg-dark-800/50 cursor-pointer group"
            >
              <div
                className="w-3 h-3 rounded-full flex-shrink-0 border-2"
                style={{
                  backgroundColor: isDone ? (status?.color || '#10b981') : 'transparent',
                  borderColor: status?.color || '#64748b',
                }}
              />
              <span className={`flex-1 text-sm truncate ${isDone ? 'line-through text-dark-600' : 'text-dark-300'}`}>
                {subtask.title}
              </span>
              {status && (
                <span className="text-[10px] text-dark-600 group-hover:text-dark-400">{status.name}</span>
              )}
            </div>
          );
        })}
      </div>

      {adding && (
        <div className="flex gap-2">
          <input
            autoFocus
            value={newTitle}
            onChange={e => setNewTitle(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') handleCreate();
              if (e.key === 'Escape') setAdding(false);
            }}
            placeholder="Subtask title..."
            className="flex-1 bg-dark-800 border border-dark-700 focus:border-pulse-500 rounded-lg px-3 py-1.5 text-sm text-dark-100 placeholder-dark-600 focus:outline-none"
          />
          <button
            onClick={handleCreate}
            disabled={submitting || !newTitle.trim()}
            className="px-3 py-1.5 bg-pulse-600 hover:bg-pulse-500 text-white text-xs rounded-lg disabled:opacity-50 transition-colors"
          >
            Add
          </button>
          <button onClick={() => setAdding(false)} className="px-2 text-dark-500 hover:text-dark-300">✕</button>
        </div>
      )}
    </div>
  );
}
