import { useState, useEffect, useCallback, DragEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, isPast, isToday } from 'date-fns';
import api from '../../services/api';
import { useAuthStore } from '../../stores/authStore';
import { useWorkspaceStore } from '../../stores/workspaceStore';
import toast from 'react-hot-toast';

interface Task {
  id: string;
  title: string;
  description?: string;
  status: 'todo' | 'in_progress' | 'done';
  priority: 'urgent' | 'normal' | 'low';
  assignee_id?: string;
  assignee_name?: string;
  assignee_avatar_url?: string;
  created_by_name?: string;
  due_date?: string;
  created_at: string;
  updated_at: string;
}

type TaskStatus = 'todo' | 'in_progress' | 'done';

const COLUMNS: { key: TaskStatus; label: string; color: string; bgColor: string }[] = [
  { key: 'todo', label: 'To Do', color: 'text-dark-400', bgColor: 'border-dark-600' },
  { key: 'in_progress', label: 'In Progress', color: 'text-amber-400', bgColor: 'border-amber-500/30' },
  { key: 'done', label: 'Done', color: 'text-emerald-400', bgColor: 'border-emerald-500/30' },
];

const PRIORITY_COLORS: Record<string, string> = {
  urgent: 'bg-red-500/15 text-red-400 border border-red-500/20',
  normal: 'bg-blue-500/15 text-blue-400 border border-blue-500/20',
  low: 'bg-dark-700 text-dark-500 border border-dark-600',
};

export default function TasksPage() {
  const { members } = useWorkspaceStore();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewForm, setShowNewForm] = useState(false);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

  // New task form
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newAssignee, setNewAssignee] = useState('');
  const [newPriority, setNewPriority] = useState<Task['priority']>('normal');
  const [newDueDate, setNewDueDate] = useState('');

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/tasks');
      setTasks(res.data.data || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const tasksByStatus = (status: TaskStatus) => tasks.filter(t => t.status === status);

  const isDueDateOverdue = (dueDate: string) => {
    const d = new Date(dueDate);
    return isPast(d) && !isToday(d);
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>, taskId: string) => {
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>, column: TaskStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverColumn(column);
  };

  const handleDragLeave = () => {
    setDragOverColumn(null);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>, newStatus: TaskStatus) => {
    e.preventDefault();
    setDragOverColumn(null);
    const taskId = e.dataTransfer.getData('text/plain');
    const task = tasks.find(t => t.id === taskId);
    if (!task || task.status === newStatus) return;

    // Optimistic update
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
    try {
      await api.patch(`/tasks/${taskId}`, { status: newStatus });
    } catch {
      // Revert on failure
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: task.status } : t));
      toast.error('Failed to update task');
    }
  };

  const createTask = async () => {
    if (!newTitle.trim()) {
      toast.error('Title is required');
      return;
    }
    try {
      const payload: Record<string, unknown> = {
        title: newTitle.trim(),
        description: newDescription.trim() || undefined,
        priority: newPriority,
        assignee_id: newAssignee || undefined,
        due_date: newDueDate || undefined,
      };
      const res = await api.post('/tasks', payload);
      setTasks(prev => [res.data.data, ...prev]);
      toast.success('Task created');
      resetForm();
    } catch {
      toast.error('Failed to create task');
    }
  };

  const resetForm = () => {
    setNewTitle('');
    setNewDescription('');
    setNewAssignee('');
    setNewPriority('normal');
    setNewDueDate('');
    setShowNewForm(false);
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-dark-950 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-dark-800 flex-shrink-0">
        <div>
          <h1 className="text-lg font-bold text-dark-100">Tasks</h1>
          <p className="text-xs text-dark-500">{tasks.length} task{tasks.length !== 1 ? 's' : ''} total</p>
        </div>
        <button
          onClick={() => setShowNewForm(true)}
          className="btn-primary text-sm px-4 py-2"
        >
          + New Task
        </button>
      </div>

      {/* New Task Form */}
      <AnimatePresence>
        {showNewForm && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-dark-800"
          >
            <div className="px-6 py-4 space-y-3 bg-dark-900/50">
              <input
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="Task title..."
                className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-2.5 text-sm text-dark-100 placeholder-dark-600 focus:outline-none focus:ring-1 focus:ring-pulse-500"
                autoFocus
              />
              <textarea
                value={newDescription}
                onChange={e => setNewDescription(e.target.value)}
                placeholder="Description (optional)"
                className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-2 text-xs text-dark-100 placeholder-dark-600 focus:outline-none focus:ring-1 focus:ring-pulse-500 resize-none"
                rows={2}
              />
              <div className="flex gap-3">
                <select
                  value={newAssignee}
                  onChange={e => setNewAssignee(e.target.value)}
                  className="flex-1 bg-dark-800 border border-dark-700 rounded-xl px-3 py-2 text-xs text-dark-300 focus:outline-none focus:ring-1 focus:ring-pulse-500"
                >
                  <option value="">Unassigned</option>
                  {members.map(m => (
                    <option key={m.id} value={m.id}>{m.display_name}</option>
                  ))}
                </select>
                <select
                  value={newPriority}
                  onChange={e => setNewPriority(e.target.value as Task['priority'])}
                  className="bg-dark-800 border border-dark-700 rounded-xl px-3 py-2 text-xs text-dark-300 focus:outline-none focus:ring-1 focus:ring-pulse-500"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                </select>
                <input
                  type="date"
                  value={newDueDate}
                  onChange={e => setNewDueDate(e.target.value)}
                  className="bg-dark-800 border border-dark-700 rounded-xl px-3 py-2 text-xs text-dark-300 focus:outline-none focus:ring-1 focus:ring-pulse-500"
                />
              </div>
              <div className="flex gap-2 pt-1">
                <button onClick={createTask} className="btn-primary text-sm flex-1">
                  Create Task
                </button>
                <button onClick={resetForm} className="btn-ghost text-sm px-4">
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Kanban Board */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center text-dark-600 text-sm">Loading tasks...</div>
      ) : (
        <div className="flex-1 flex gap-4 p-6 overflow-x-auto overflow-y-hidden min-h-0">
          {COLUMNS.map(col => (
            <div
              key={col.key}
              className={`flex-1 min-w-[280px] flex flex-col rounded-2xl border-t-2 ${col.bgColor} bg-dark-900/50 overflow-hidden transition-colors ${
                dragOverColumn === col.key ? 'ring-2 ring-pulse-500/30 bg-dark-800/50' : ''
              }`}
              onDragOver={e => handleDragOver(e, col.key)}
              onDragLeave={handleDragLeave}
              onDrop={e => handleDrop(e, col.key)}
            >
              {/* Column header */}
              <div className="flex items-center justify-between px-4 py-3 flex-shrink-0">
                <div className="flex items-center gap-2">
                  <h3 className={`text-sm font-semibold ${col.color}`}>{col.label}</h3>
                  <span className="text-[11px] text-dark-600 bg-dark-800 px-1.5 py-0.5 rounded-full font-medium">
                    {tasksByStatus(col.key).length}
                  </span>
                </div>
              </div>

              {/* Column body */}
              <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-2">
                {tasksByStatus(col.key).length === 0 ? (
                  <div className="flex items-center justify-center h-24 text-dark-700 text-xs">
                    No tasks here yet
                  </div>
                ) : (
                  tasksByStatus(col.key).map(task => (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={e => handleDragStart(e, task.id)}
                      className="bg-dark-800 border border-dark-700 rounded-xl p-3.5 cursor-grab active:cursor-grabbing hover:border-dark-600 transition-colors group"
                    >
                      <p className={`text-sm font-medium mb-2 ${task.status === 'done' ? 'text-dark-600 line-through' : 'text-dark-200'}`}>
                        {task.title}
                      </p>
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Priority badge */}
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${PRIORITY_COLORS[task.priority]}`}>
                          {task.priority}
                        </span>
                        {/* Due date */}
                        {task.due_date && (
                          <span className={`text-[10px] ${isDueDateOverdue(task.due_date) ? 'text-red-400 font-semibold' : 'text-dark-500'}`}>
                            {isDueDateOverdue(task.due_date) ? 'Overdue: ' : 'Due '}
                            {format(new Date(task.due_date), 'MMM d')}
                          </span>
                        )}
                      </div>
                      {/* Assignee */}
                      {task.assignee_name && (
                        <div className="flex items-center gap-1.5 mt-2">
                          {task.assignee_avatar_url ? (
                            <img src={task.assignee_avatar_url} alt={task.assignee_name} className="w-5 h-5 rounded-full object-cover" />
                          ) : (
                            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-pulse-500/50 to-violet-600/50 flex items-center justify-center text-[8px] font-bold text-white">
                              {task.assignee_name[0]?.toUpperCase()}
                            </div>
                          )}
                          <span className="text-[11px] text-dark-500">{task.assignee_name}</span>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
