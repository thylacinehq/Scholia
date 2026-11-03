import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format, isPast, isToday, formatDistanceToNow } from 'date-fns';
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
  message_id?: string;
  message_preview?: string;
  due_date?: string;
  created_at: string;
  updated_at: string;
}

const STATUS_LABELS: Record<string, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  done: 'Done',
};

const STATUS_COLORS: Record<string, string> = {
  todo: 'bg-dark-700 text-dark-300',
  in_progress: 'bg-amber-500/15 text-amber-400 border border-amber-500/20',
  done: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20',
};

const PRIORITY_COLORS: Record<string, string> = {
  urgent: 'bg-red-500/15 text-red-400',
  normal: 'bg-blue-500/15 text-blue-400',
  low: 'bg-dark-700 text-dark-500',
};

const STATUS_CYCLE: Record<string, string> = {
  todo: 'in_progress',
  in_progress: 'done',
  done: 'todo',
};

interface Props {
  onClose: () => void;
}

export default function TasksPanel({ onClose }: Props) {
  const { user } = useAuthStore();
  const { members } = useWorkspaceStore();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'my' | 'all'>('my');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [expandedTask, setExpandedTask] = useState<string | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);

  // New task form state
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newAssignee, setNewAssignee] = useState('');
  const [newPriority, setNewPriority] = useState<'urgent' | 'normal' | 'low'>('normal');
  const [newDueDate, setNewDueDate] = useState('');

  useEffect(() => {
    loadTasks();
  }, [tab, statusFilter]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (tab === 'my') params.set('assignee', 'me');
      const res = await api.get(`/tasks?${params.toString()}`);
      setTasks(res.data.data || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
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

  const toggleStatus = async (task: Task) => {
    const nextStatus = STATUS_CYCLE[task.status] as Task['status'];
    try {
      await api.patch(`/tasks/${task.id}`, { status: nextStatus });
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: nextStatus } : t));
    } catch {
      toast.error('Failed to update task');
    }
  };

  const deleteTask = async (taskId: string) => {
    try {
      await api.delete(`/tasks/${taskId}`);
      setTasks(prev => prev.filter(t => t.id !== taskId));
      toast.success('Task deleted');
    } catch {
      toast.error('Failed to delete task');
    }
  };

  const isDueDateOverdue = (dueDate: string) => {
    const d = new Date(dueDate);
    return isPast(d) && !isToday(d);
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="fixed right-4 top-4 bottom-4 w-96 bg-dark-900 border border-dark-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden z-40"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-dark-800 flex-shrink-0">
        <div>
          <h2 className="font-bold text-dark-100 text-base">Tasks</h2>
          <p className="text-xs text-dark-500 mt-0.5">{tasks.length} task{tasks.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowNewForm(true)}
            className="text-xs bg-pulse-500/20 text-pulse-300 hover:bg-pulse-500/30 px-3 py-1.5 rounded-lg font-medium transition-colors"
          >
            + New Task
          </button>
          <button onClick={onClose} className="btn-ghost p-1.5 text-dark-500">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 px-4 py-2 border-b border-dark-800 flex-shrink-0">
        {([['my', 'My Tasks'], ['all', 'All Tasks']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
              tab === key
                ? 'bg-pulse-500/20 text-pulse-300 border border-pulse-500/30'
                : 'text-dark-500 hover:text-dark-300 hover:bg-dark-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Status filter */}
      <div className="flex gap-1 px-4 py-2 border-b border-dark-800 flex-shrink-0">
        {(['all', 'todo', 'in_progress', 'done'] as const).map(s => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
              statusFilter === s
                ? 'bg-dark-700 text-dark-200 border border-dark-600'
                : 'text-dark-600 hover:text-dark-400 hover:bg-dark-800'
            }`}
          >
            {s === 'all' ? 'All' : STATUS_LABELS[s]}
          </button>
        ))}
      </div>

      {/* New task form */}
      <AnimatePresence>
        {showNewForm && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-dark-800"
          >
            <div className="px-4 py-3 space-y-2.5">
              <input
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="Task title..."
                className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-sm text-dark-100 placeholder-dark-600 focus:outline-none focus:ring-1 focus:ring-pulse-500"
                autoFocus
              />
              <textarea
                value={newDescription}
                onChange={e => setNewDescription(e.target.value)}
                placeholder="Description (optional)"
                className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-2 text-xs text-dark-100 placeholder-dark-600 focus:outline-none focus:ring-1 focus:ring-pulse-500 resize-none"
                rows={2}
              />
              <div className="flex gap-2">
                <select
                  value={newAssignee}
                  onChange={e => setNewAssignee(e.target.value)}
                  className="flex-1 bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-xs text-dark-300 focus:outline-none focus:ring-1 focus:ring-pulse-500"
                >
                  <option value="">Unassigned</option>
                  {members.map(m => (
                    <option key={m.id} value={m.id}>{m.display_name}</option>
                  ))}
                </select>
                <select
                  value={newPriority}
                  onChange={e => setNewPriority(e.target.value as Task['priority'])}
                  className="bg-dark-800 border border-dark-700 rounded-lg px-2 py-1.5 text-xs text-dark-300 focus:outline-none focus:ring-1 focus:ring-pulse-500"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <input
                type="date"
                value={newDueDate}
                onChange={e => setNewDueDate(e.target.value)}
                className="w-full bg-dark-800 border border-dark-700 rounded-lg px-3 py-1.5 text-xs text-dark-300 focus:outline-none focus:ring-1 focus:ring-pulse-500"
              />
              <div className="flex gap-2 pt-1">
                <button
                  onClick={createTask}
                  className="flex-1 bg-pulse-500 hover:bg-pulse-600 text-white text-xs font-medium py-1.5 rounded-lg transition-colors"
                >
                  Create Task
                </button>
                <button
                  onClick={resetForm}
                  className="px-3 py-1.5 text-xs text-dark-500 hover:text-dark-300 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Task list */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center py-20 text-dark-600 text-sm">
            Loading...
          </div>
        ) : tasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center px-6">
            <div className="text-4xl mb-3">&#9989;</div>
            <p className="text-dark-500 text-sm font-medium">No tasks yet</p>
            <p className="text-dark-700 text-xs mt-1">Create a task or turn a message into one</p>
          </div>
        ) : (
          <div className="py-1">
            {tasks.map(task => (
              <div key={task.id} className="border-b border-dark-800/50">
                <button
                  onClick={() => setExpandedTask(expandedTask === task.id ? null : task.id)}
                  className="w-full text-left px-4 py-3 hover:bg-dark-800/30 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    {/* Status toggle */}
                    <button
                      onClick={e => { e.stopPropagation(); toggleStatus(task); }}
                      className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center text-[10px] flex-shrink-0 border transition-colors ${
                        task.status === 'done'
                          ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400'
                          : task.status === 'in_progress'
                          ? 'bg-amber-500/20 border-amber-500/30 text-amber-400'
                          : 'bg-dark-800 border-dark-700 text-dark-500 hover:border-dark-500'
                      }`}
                      title={`Status: ${STATUS_LABELS[task.status]}. Click to advance.`}
                    >
                      {task.status === 'done' ? (
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      ) : task.status === 'in_progress' ? (
                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                          <circle cx="12" cy="12" r="4" />
                        </svg>
                      ) : null}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-sm font-medium truncate ${task.status === 'done' ? 'text-dark-600 line-through' : 'text-dark-200'}`}>
                          {task.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Priority badge */}
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${PRIORITY_COLORS[task.priority]}`}>
                          {task.priority}
                        </span>
                        {/* Status chip */}
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${STATUS_COLORS[task.status]}`}>
                          {STATUS_LABELS[task.status]}
                        </span>
                        {/* Due date */}
                        {task.due_date && (
                          <span className={`text-[10px] ${isDueDateOverdue(task.due_date) ? 'text-red-400' : 'text-dark-500'}`}>
                            Due {format(new Date(task.due_date), 'MMM d')}
                          </span>
                        )}
                        {/* Assignee */}
                        {task.assignee_name && (
                          <span className="flex items-center gap-1 text-[10px] text-dark-500">
                            <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-pulse-500/40 to-violet-600/40 flex items-center justify-center text-[8px] font-bold text-white">
                              {task.assignee_name[0]?.toUpperCase()}
                            </span>
                            {task.assignee_name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>

                {/* Expanded detail */}
                <AnimatePresence>
                  {expandedTask === task.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-3 pl-12 space-y-2">
                        {task.description && (
                          <p className="text-xs text-dark-400 leading-relaxed">{task.description}</p>
                        )}
                        {task.message_preview && (
                          <div className="bg-dark-800/50 rounded-lg px-3 py-2 border-l-2 border-pulse-500/30">
                            <p className="text-[10px] text-dark-600 mb-0.5">Linked message</p>
                            <p className="text-xs text-dark-400 line-clamp-2">{task.message_preview}</p>
                          </div>
                        )}
                        <div className="flex items-center gap-3 text-[10px] text-dark-600">
                          {task.created_by_name && <span>Created by {task.created_by_name}</span>}
                          <span>Created {formatDistanceToNow(new Date(task.created_at), { addSuffix: true })}</span>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => toggleStatus(task)}
                            className="text-[11px] text-pulse-400 hover:text-pulse-300 font-medium transition-colors"
                          >
                            Mark as {STATUS_LABELS[STATUS_CYCLE[task.status]]}
                          </button>
                          <span className="text-dark-800">|</span>
                          <button
                            onClick={() => deleteTask(task.id)}
                            className="text-[11px] text-red-400/70 hover:text-red-400 font-medium transition-colors"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
