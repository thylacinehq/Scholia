import { create } from 'zustand';
import api from '../services/api';

export interface GoalTarget {
  id: string;
  goal_id: string;
  title: string;
  target_type: 'number' | 'percentage' | 'boolean' | 'task_completion';
  start_value: number;
  target_value: number;
  current_value: number;
  unit?: string;
  board_id?: string;
  status_category?: string;
  progress_pct?: number;
}

export interface Goal {
  id: string;
  workspace_id: string;
  title: string;
  description?: string;
  owner_id?: string;
  owner_name?: string;
  due_date?: string;
  status: 'on_track' | 'at_risk' | 'off_track' | 'completed';
  position: number;
  targets: GoalTarget[];
  progress?: number;
  overall_progress?: number;
}

interface GoalStore {
  goals: Goal[];
  loading: boolean;

  fetchGoals: (workspaceId: string) => Promise<void>;
  createGoal: (data: { title: string; workspace_id: string; description?: string; owner_id?: string; due_date?: string; status?: string }) => Promise<Goal>;
  updateGoal: (id: string, data: Partial<Goal>) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  addTarget: (goalId: string, data: Omit<GoalTarget, 'id' | 'goal_id'>) => Promise<GoalTarget>;
  updateTarget: (goalId: string, targetId: string, data: Partial<GoalTarget>) => Promise<void>;
  deleteTarget: (goalId: string, targetId: string) => Promise<void>;
  fetchProgress: (goalId: string) => Promise<Goal | null>;
}

export const useGoalStore = create<GoalStore>((set, get) => ({
  goals: [],
  loading: false,

  fetchGoals: async (workspaceId) => {
    set({ loading: true });
    try {
      const res = await api.get('/goals', { params: { workspace_id: workspaceId } });
      set({ goals: res.data.data || [] });
    } finally {
      set({ loading: false });
    }
  },

  createGoal: async (data) => {
    const res = await api.post('/goals', data);
    const goal = res.data.data as Goal;
    set(s => ({ goals: [...s.goals, goal] }));
    return goal;
  },

  updateGoal: async (id, data) => {
    await api.patch(`/goals/${id}`, data);
    set(s => ({
      goals: s.goals.map(g => g.id === id ? { ...g, ...data } : g),
    }));
  },

  deleteGoal: async (id) => {
    await api.delete(`/goals/${id}`);
    set(s => ({ goals: s.goals.filter(g => g.id !== id) }));
  },

  addTarget: async (goalId, data) => {
    const res = await api.post(`/goals/${goalId}/targets`, data);
    const target = res.data.data as GoalTarget;
    set(s => ({
      goals: s.goals.map(g =>
        g.id === goalId ? { ...g, targets: [...(g.targets || []), target] } : g
      ),
    }));
    return target;
  },

  updateTarget: async (goalId, targetId, data) => {
    await api.patch(`/goals/${goalId}/targets/${targetId}`, data);
    set(s => ({
      goals: s.goals.map(g =>
        g.id === goalId
          ? { ...g, targets: (g.targets || []).map(t => t.id === targetId ? { ...t, ...data } : t) }
          : g
      ),
    }));
  },

  deleteTarget: async (goalId, targetId) => {
    await api.delete(`/goals/${goalId}/targets/${targetId}`);
    set(s => ({
      goals: s.goals.map(g =>
        g.id === goalId
          ? { ...g, targets: (g.targets || []).filter(t => t.id !== targetId) }
          : g
      ),
    }));
  },

  fetchProgress: async (goalId) => {
    try {
      const res = await api.get(`/goals/${goalId}/progress`);
      const goal = res.data.data as Goal;
      set(s => ({
        goals: s.goals.map(g => g.id === goalId ? { ...g, ...goal } : g),
      }));
      return goal;
    } catch {
      return null;
    }
  },
}));
