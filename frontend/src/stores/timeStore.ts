import { create } from 'zustand';
import api from '../services/api';

export interface TimeEntry {
  id: string;
  task_id: string;
  user_id: string;
  description?: string;
  started_at: string;
  ended_at?: string;
  duration_seconds?: number;
  is_manual: boolean;
  task_title?: string;
  board_id?: string;
  user_name?: string;
}

interface TimeState {
  runningEntry: TimeEntry | null;
  elapsedSeconds: number;
  loading: boolean;
  fetchRunning: () => Promise<void>;
  startTimer: (taskId: string, description?: string) => Promise<void>;
  stopTimer: () => Promise<void>;
  tick: () => void;
}

let tickInterval: ReturnType<typeof setInterval> | null = null;

export const useTimeStore = create<TimeState>((set, get) => ({
  runningEntry: null,
  elapsedSeconds: 0,
  loading: false,

  fetchRunning: async () => {
    try {
      const res = await api.get('/time/running');
      const entry = res.data.data;
      if (entry) {
        const elapsed = Math.floor((Date.now() - new Date(entry.started_at).getTime()) / 1000);
        set({ runningEntry: entry, elapsedSeconds: elapsed });
        if (!tickInterval) {
          tickInterval = setInterval(() => get().tick(), 1000);
        }
      } else {
        set({ runningEntry: null, elapsedSeconds: 0 });
        if (tickInterval) { clearInterval(tickInterval); tickInterval = null; }
      }
    } catch {
      // ignore
    }
  },

  startTimer: async (taskId, description) => {
    set({ loading: true });
    try {
      const res = await api.post('/time/start', { task_id: taskId, description });
      const entry = res.data.data;
      set({ runningEntry: entry, elapsedSeconds: 0 });
      if (!tickInterval) {
        tickInterval = setInterval(() => get().tick(), 1000);
      }
    } finally {
      set({ loading: false });
    }
  },

  stopTimer: async () => {
    set({ loading: true });
    try {
      await api.post('/time/stop');
      set({ runningEntry: null, elapsedSeconds: 0 });
      if (tickInterval) { clearInterval(tickInterval); tickInterval = null; }
    } finally {
      set({ loading: false });
    }
  },

  tick: () => {
    const { runningEntry } = get();
    if (!runningEntry) return;
    set(s => ({ elapsedSeconds: s.elapsedSeconds + 1 }));
  },
}));
