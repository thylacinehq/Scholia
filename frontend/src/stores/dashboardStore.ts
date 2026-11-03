import { create } from 'zustand';
import api from '../services/api';

export interface WidgetPosition { x: number; y: number; w: number; h: number }

export interface Widget {
  id: string;
  widget_type: string;
  title: string;
  config: Record<string, unknown>;
  position: WidgetPosition;
  created_at?: string;
  data?: unknown;
}

export interface Dashboard {
  id: string;
  name: string;
  description?: string;
  is_private: boolean;
  layout: unknown[];
  workspace_id: string;
  created_by?: string;
  widget_count?: number;
  updated_at?: string;
  widgets?: Widget[];
}

interface DashboardStore {
  dashboards: Dashboard[];
  currentDashboard: Dashboard | null;
  loading: boolean;
  widgetData: Record<string, unknown>;

  fetchDashboards: (workspaceId: string) => Promise<void>;
  fetchDashboard: (id: string) => Promise<void>;
  createDashboard: (data: { name: string; workspace_id: string; description?: string; is_private?: boolean }) => Promise<Dashboard>;
  updateDashboard: (id: string, data: Partial<Dashboard>) => Promise<void>;
  deleteDashboard: (id: string) => Promise<void>;
  addWidget: (dashboardId: string, data: { widget_type: string; title: string; config: Record<string, unknown>; position?: WidgetPosition }) => Promise<Widget>;
  updateWidget: (dashboardId: string, widgetId: string, data: { title?: string; config?: Record<string, unknown>; position?: WidgetPosition }) => Promise<void>;
  deleteWidget: (dashboardId: string, widgetId: string) => Promise<void>;
  fetchDashboardData: (id: string) => Promise<void>;
}

export const useDashboardStore = create<DashboardStore>((set, get) => ({
  dashboards: [],
  currentDashboard: null,
  loading: false,
  widgetData: {},

  fetchDashboards: async (workspaceId) => {
    set({ loading: true });
    try {
      const res = await api.get('/dashboards', { params: { workspace_id: workspaceId } });
      set({ dashboards: res.data.data || [] });
    } finally {
      set({ loading: false });
    }
  },

  fetchDashboard: async (id) => {
    set({ loading: true });
    try {
      // Fetch widgets via data endpoint which also returns the dashboard
      const res = await api.get(`/dashboards/${id}/data`);
      const { dashboard, widgetData } = res.data.data || {};
      if (dashboard) {
        set({
          currentDashboard: dashboard,
          widgetData: widgetData || {},
        });
      }
    } finally {
      set({ loading: false });
    }
  },

  createDashboard: async (data) => {
    const res = await api.post('/dashboards', data);
    const dashboard = res.data.data as Dashboard;
    set(s => ({ dashboards: [dashboard, ...s.dashboards] }));
    return dashboard;
  },

  updateDashboard: async (id, data) => {
    await api.patch(`/dashboards/${id}`, data);
    set(s => ({
      dashboards: s.dashboards.map(d => d.id === id ? { ...d, ...data } : d),
      currentDashboard: s.currentDashboard?.id === id ? { ...s.currentDashboard, ...data } : s.currentDashboard,
    }));
  },

  deleteDashboard: async (id) => {
    await api.delete(`/dashboards/${id}`);
    set(s => ({ dashboards: s.dashboards.filter(d => d.id !== id) }));
  },

  addWidget: async (dashboardId, data) => {
    const res = await api.post(`/dashboards/${dashboardId}/widgets`, data);
    const widget = res.data.data as Widget;
    set(s => ({
      currentDashboard: s.currentDashboard ? {
        ...s.currentDashboard,
        widgets: [...(s.currentDashboard.widgets || []), widget],
      } : null,
    }));
    return widget;
  },

  updateWidget: async (dashboardId, widgetId, data) => {
    await api.patch(`/dashboards/${dashboardId}/widgets/${widgetId}`, data);
    set(s => ({
      currentDashboard: s.currentDashboard ? {
        ...s.currentDashboard,
        widgets: (s.currentDashboard.widgets || []).map(w =>
          w.id === widgetId ? { ...w, ...data } : w
        ),
      } : null,
    }));
  },

  deleteWidget: async (dashboardId, widgetId) => {
    await api.delete(`/dashboards/${dashboardId}/widgets/${widgetId}`);
    set(s => ({
      currentDashboard: s.currentDashboard ? {
        ...s.currentDashboard,
        widgets: (s.currentDashboard.widgets || []).filter(w => w.id !== widgetId),
      } : null,
    }));
    set(s => {
      const wd = { ...s.widgetData };
      delete wd[widgetId];
      return { widgetData: wd };
    });
  },

  fetchDashboardData: async (id) => {
    try {
      const res = await api.get(`/dashboards/${id}/data`);
      const { dashboard, widgetData } = res.data.data || {};
      if (dashboard) {
        set({ currentDashboard: dashboard, widgetData: widgetData || {} });
      }
    } catch (err) {
      console.error('fetchDashboardData error', err);
    }
  },
}));
