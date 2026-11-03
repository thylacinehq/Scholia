import { create } from 'zustand';
import api from '../services/api';

export interface TaskAssignee {
  user_id: string;
  display_name: string;
  avatar_url?: string;
}

export interface TaskTag {
  id: string;
  name: string;
  color: string;
}

export interface FieldValue {
  field_id: string;
  value: unknown;
}

export interface Task {
  id: string;
  tenant_id: string;
  board_id: string;
  group_id: string;
  status_id?: string;
  status_name?: string;
  status_color?: string;
  status_category?: string;
  group_name?: string;
  board_name?: string;
  parent_task_id?: string;
  title: string;
  description?: string;
  priority: string;
  due_date?: string;
  start_date?: string;
  time_estimate_minutes?: number;
  sprint_points?: number;
  is_milestone: boolean;
  recurrence?: Record<string, unknown>;
  position: number;
  archived_at?: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
  assignees: TaskAssignee[];
  watchers?: TaskAssignee[];
  tags: TaskTag[];
  field_values: FieldValue[];
  subtask_count: number;
  comment_count: number;
  checklist_total: number;
  checklist_done: number;
  time_logged_seconds?: number;
}

export interface ChecklistItem {
  id: string;
  task_id: string;
  content: string;
  is_done: boolean;
  assignee_id?: string;
  assignee_name?: string;
  position: number;
}

export interface TaskComment {
  id: string;
  task_id: string;
  author_id: string;
  author_name: string;
  author_avatar?: string;
  content: string;
  is_resolved: boolean;
  assigned_to?: string;
  assigned_to_name?: string;
  edited_at?: string;
  created_at: string;
}

export interface TaskActivity {
  id: string;
  actor_id?: string;
  actor_name?: string;
  actor_avatar?: string;
  action: string;
  details: Record<string, unknown>;
  created_at: string;
}

interface TaskState {
  // tasks by boardId
  tasksByBoard: Record<string, Task[]>;
  loadingBoards: Record<string, boolean>;

  // selected task detail
  selectedTask: Task | null;
  selectedTaskChecklist: ChecklistItem[];
  selectedTaskComments: TaskComment[];
  selectedTaskActivity: TaskActivity[];
  loadingDetail: boolean;

  fetchBoardTasks: (boardId: string, params?: Record<string, string>) => Promise<Task[]>;
  fetchTaskDetail: (taskId: string) => Promise<void>;
  fetchTaskComments: (taskId: string) => Promise<void>;
  fetchTaskActivity: (taskId: string) => Promise<void>;

  createTask: (data: Partial<Task> & { board_id: string; title: string }) => Promise<Task>;
  updateTask: (taskId: string, data: Partial<Task>) => Promise<Task>;
  moveTask: (taskId: string, data: { board_id?: string; group_id?: string; position?: number }) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;

  setAssignees: (taskId: string, userIds: string[]) => Promise<void>;
  setTags: (taskId: string, tagIds: string[]) => Promise<void>;
  setFieldValue: (taskId: string, fieldId: string, value: unknown) => Promise<void>;

  addChecklistItem: (taskId: string, content: string) => Promise<void>;
  updateChecklistItem: (taskId: string, itemId: string, data: Partial<ChecklistItem>) => Promise<void>;
  deleteChecklistItem: (taskId: string, itemId: string) => Promise<void>;

  addComment: (taskId: string, content: string, assignedTo?: string) => Promise<void>;
  updateComment: (taskId: string, commentId: string, data: { content?: string; is_resolved?: boolean }) => Promise<void>;
  deleteComment: (taskId: string, commentId: string) => Promise<void>;

  setSelectedTask: (task: Task | null) => void;
  updateTaskInBoard: (task: Task) => void;
  removeTaskFromBoard: (boardId: string, taskId: string) => void;
  addTaskToBoard: (task: Task) => void;
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasksByBoard: {},
  loadingBoards: {},
  selectedTask: null,
  selectedTaskChecklist: [],
  selectedTaskComments: [],
  selectedTaskActivity: [],
  loadingDetail: false,

  fetchBoardTasks: async (boardId, params = {}) => {
    set(s => ({ loadingBoards: { ...s.loadingBoards, [boardId]: true } }));
    try {
      const query = new URLSearchParams(params as Record<string, string>).toString();
      const res = await api.get(`/boards/${boardId}/tasks${query ? '?' + query : ''}`);
      const tasks: Task[] = res.data.data || [];
      set(s => ({
        tasksByBoard: { ...s.tasksByBoard, [boardId]: tasks },
        loadingBoards: { ...s.loadingBoards, [boardId]: false },
      }));
      return tasks;
    } catch {
      set(s => ({ loadingBoards: { ...s.loadingBoards, [boardId]: false } }));
      return [];
    }
  },

  fetchTaskDetail: async (taskId) => {
    set({ loadingDetail: true });
    try {
      const res = await api.get(`/tasks/${taskId}`);
      const task = res.data.data;
      set({ selectedTask: task, selectedTaskChecklist: task.checklist || [], loadingDetail: false });
    } catch {
      set({ loadingDetail: false });
    }
  },

  fetchTaskComments: async (taskId) => {
    const res = await api.get(`/tasks/${taskId}/comments`);
    set({ selectedTaskComments: res.data.data || [] });
  },

  fetchTaskActivity: async (taskId) => {
    const res = await api.get(`/tasks/${taskId}/activity`);
    set({ selectedTaskActivity: res.data.data || [] });
  },

  createTask: async (data) => {
    const res = await api.post('/tasks', data);
    const task: Task = res.data.data;
    get().addTaskToBoard(task);
    return task;
  },

  updateTask: async (taskId, data) => {
    const res = await api.patch(`/tasks/${taskId}`, data);
    const updated: Task = res.data.data;
    get().updateTaskInBoard(updated);
    set(s => ({ selectedTask: s.selectedTask?.id === taskId ? { ...s.selectedTask, ...updated } : s.selectedTask }));
    return updated;
  },

  moveTask: async (taskId, data) => {
    await api.post(`/tasks/${taskId}/move`, data);
    // Refetch the affected board
    const task = get().tasksByBoard[Object.keys(get().tasksByBoard).find(bid =>
      get().tasksByBoard[bid].some(t => t.id === taskId)
    ) || '']?.find(t => t.id === taskId);
    if (task?.board_id) get().fetchBoardTasks(task.board_id);
  },

  deleteTask: async (taskId) => {
    const boardId = Object.keys(get().tasksByBoard).find(bid =>
      get().tasksByBoard[bid].some(t => t.id === taskId)
    );
    await api.delete(`/tasks/${taskId}`);
    if (boardId) get().removeTaskFromBoard(boardId, taskId);
    set(s => ({ selectedTask: s.selectedTask?.id === taskId ? null : s.selectedTask }));
  },

  setAssignees: async (taskId, userIds) => {
    await api.put(`/tasks/${taskId}/assignees`, { user_ids: userIds });
    set(s => ({
      selectedTask: s.selectedTask?.id === taskId
        ? { ...s.selectedTask, assignees: userIds.map(uid => ({ user_id: uid, display_name: uid })) }
        : s.selectedTask,
    }));
  },

  setTags: async (taskId, tagIds) => {
    await api.put(`/tasks/${taskId}/tags`, { tag_ids: tagIds });
  },

  setFieldValue: async (taskId, fieldId, value) => {
    await api.put(`/tasks/${taskId}/fields/${fieldId}`, { value });
    set(s => {
      if (!s.selectedTask || s.selectedTask.id !== taskId) return s;
      const fvs = s.selectedTask.field_values.filter(f => f.field_id !== fieldId);
      return { selectedTask: { ...s.selectedTask, field_values: [...fvs, { field_id: fieldId, value }] } };
    });
  },

  addChecklistItem: async (taskId, content) => {
    const res = await api.post(`/tasks/${taskId}/checklist`, { content });
    set(s => ({ selectedTaskChecklist: [...s.selectedTaskChecklist, res.data.data] }));
  },

  updateChecklistItem: async (taskId, itemId, data) => {
    const res = await api.patch(`/tasks/${taskId}/checklist/${itemId}`, data);
    set(s => ({
      selectedTaskChecklist: s.selectedTaskChecklist.map(i => i.id === itemId ? { ...i, ...res.data.data } : i),
    }));
  },

  deleteChecklistItem: async (taskId, itemId) => {
    await api.delete(`/tasks/${taskId}/checklist/${itemId}`);
    set(s => ({ selectedTaskChecklist: s.selectedTaskChecklist.filter(i => i.id !== itemId) }));
  },

  addComment: async (taskId, content, assignedTo) => {
    const res = await api.post(`/tasks/${taskId}/comments`, { content, assigned_to: assignedTo });
    set(s => ({ selectedTaskComments: [...s.selectedTaskComments, res.data.data] }));
  },

  updateComment: async (taskId, commentId, data) => {
    const res = await api.patch(`/tasks/${taskId}/comments/${commentId}`, data);
    set(s => ({
      selectedTaskComments: s.selectedTaskComments.map(c => c.id === commentId ? { ...c, ...res.data.data } : c),
    }));
  },

  deleteComment: async (taskId, commentId) => {
    await api.delete(`/tasks/${taskId}/comments/${commentId}`);
    set(s => ({ selectedTaskComments: s.selectedTaskComments.filter(c => c.id !== commentId) }));
  },

  setSelectedTask: (task) => set({ selectedTask: task, selectedTaskChecklist: [], selectedTaskComments: [], selectedTaskActivity: [] }),

  updateTaskInBoard: (task) => {
    set(s => {
      const boardId = task.board_id;
      const tasks = s.tasksByBoard[boardId] || [];
      const idx = tasks.findIndex(t => t.id === task.id);
      if (idx === -1) return s;
      const updated = [...tasks];
      updated[idx] = { ...updated[idx], ...task };
      return { tasksByBoard: { ...s.tasksByBoard, [boardId]: updated } };
    });
  },

  removeTaskFromBoard: (boardId, taskId) => {
    set(s => ({
      tasksByBoard: {
        ...s.tasksByBoard,
        [boardId]: (s.tasksByBoard[boardId] || []).filter(t => t.id !== taskId),
      },
    }));
  },

  addTaskToBoard: (task) => {
    set(s => ({
      tasksByBoard: {
        ...s.tasksByBoard,
        [task.board_id]: [...(s.tasksByBoard[task.board_id] || []), task],
      },
    }));
  },
}));
