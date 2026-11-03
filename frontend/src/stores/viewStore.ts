import { create } from 'zustand';
import type { BoardView } from './projectStore';

interface Filter {
  field: string;
  op: 'eq' | 'neq' | 'in' | 'gt' | 'lt' | 'contains' | 'is_empty';
  value: unknown;
}

interface Sort {
  field: string;
  dir: 'asc' | 'desc';
}

interface ViewState {
  activeViewId: string | null;
  activeViewType: BoardView['view_type'];
  groupBy: string; // 'status' | 'assignee' | 'group' | fieldId
  filters: Filter[];
  sorts: Sort[];
  visibleFields: string[];
  searchQuery: string;

  setActiveView: (view: BoardView) => void;
  setGroupBy: (groupBy: string) => void;
  addFilter: (filter: Filter) => void;
  removeFilter: (index: number) => void;
  clearFilters: () => void;
  addSort: (sort: Sort) => void;
  removeSort: (index: number) => void;
  setVisibleFields: (fields: string[]) => void;
  setSearchQuery: (q: string) => void;
  reset: () => void;
}

export const useViewStore = create<ViewState>((set) => ({
  activeViewId: null,
  activeViewType: 'kanban',
  groupBy: 'status',
  filters: [],
  sorts: [],
  visibleFields: [],
  searchQuery: '',

  setActiveView: (view) => set({ activeViewId: view.id, activeViewType: view.view_type, groupBy: 'status', filters: [], sorts: [] }),
  setGroupBy: (groupBy) => set({ groupBy }),
  addFilter: (filter) => set(s => ({ filters: [...s.filters, filter] })),
  removeFilter: (index) => set(s => ({ filters: s.filters.filter((_, i) => i !== index) })),
  clearFilters: () => set({ filters: [] }),
  addSort: (sort) => set(s => ({ sorts: [...s.sorts, sort] })),
  removeSort: (index) => set(s => ({ sorts: s.sorts.filter((_, i) => i !== index) })),
  setVisibleFields: (fields) => set({ visibleFields: fields }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  reset: () => set({ activeViewId: null, activeViewType: 'kanban', groupBy: 'status', filters: [], sorts: [], visibleFields: [], searchQuery: '' }),
}));
