import { create } from 'zustand';
import api from '../services/api';

export interface Space {
  id: string;
  workspace_id: string;
  name: string;
  icon?: string;
  color?: string;
  is_private: boolean;
  position: number;
  archived_at?: string;
  folders: Folder[];
  boards: Board[];
}

export interface Folder {
  id: string;
  space_id: string;
  name: string;
  position: number;
}

export interface Board {
  id: string;
  space_id: string;
  folder_id?: string;
  name: string;
  description?: string;
  icon?: string;
  is_private: boolean;
  default_view_type: string;
  sprints_enabled: boolean;
  is_default: boolean;
  settings: Record<string, unknown>;
  position: number;
  archived_at?: string;
}

export interface BoardDetail extends Board {
  statuses: BoardStatus[];
  groups: BoardGroup[];
  fields: CustomField[];
  views: BoardView[];
}

export interface BoardStatus {
  id: string;
  board_id: string;
  name: string;
  color: string;
  category: 'not_started' | 'active' | 'done' | 'closed';
  position: number;
}

export interface BoardGroup {
  id: string;
  board_id: string;
  name: string;
  color?: string;
  is_collapsed: boolean;
  position: number;
}

export interface CustomField {
  id: string;
  scope_type: 'board' | 'space';
  scope_id: string;
  name: string;
  field_type: string;
  config: Record<string, unknown>;
  is_required: boolean;
  position: number;
  archived_at?: string;
}

export interface BoardView {
  id: string;
  board_id: string;
  name: string;
  view_type: 'table' | 'kanban' | 'calendar' | 'timeline' | 'workload' | 'chart' | 'form';
  owner_id?: string;
  is_default: boolean;
  config: Record<string, unknown>;
  position: number;
}

interface ProjectState {
  spaces: Space[];
  currentBoard: BoardDetail | null;
  loadingSpaces: boolean;
  loadingBoard: boolean;

  fetchSpaces: (workspaceId: string) => Promise<void>;
  fetchBoard: (boardId: string) => Promise<void>;
  setCurrentBoard: (board: BoardDetail | null) => void;

  createSpace: (workspaceId: string, name: string, icon?: string) => Promise<Space>;
  createBoard: (spaceId: string, name: string, folderId?: string) => Promise<Board>;

  createStatus: (boardId: string, data: Partial<BoardStatus>) => Promise<void>;
  updateStatus: (boardId: string, statusId: string, data: Partial<BoardStatus>) => Promise<void>;
  deleteStatus: (boardId: string, statusId: string, reassignTo: string) => Promise<void>;

  createGroup: (boardId: string, name: string) => Promise<BoardGroup>;
  updateGroup: (boardId: string, groupId: string, data: Partial<BoardGroup>) => Promise<void>;
  deleteGroup: (boardId: string, groupId: string) => Promise<void>;

  createView: (boardId: string, name: string, viewType: string, config?: Record<string, unknown>) => Promise<BoardView>;
  updateView: (viewId: string, data: Partial<BoardView>) => Promise<void>;
  deleteView: (viewId: string) => Promise<void>;

  applyBoardUpdate: (board: Partial<BoardDetail>) => void;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  spaces: [],
  currentBoard: null,
  loadingSpaces: false,
  loadingBoard: false,

  fetchSpaces: async (workspaceId) => {
    set({ loadingSpaces: true });
    try {
      const res = await api.get(`/spaces?workspace_id=${workspaceId}`);
      set({ spaces: res.data.data || [] });
    } finally {
      set({ loadingSpaces: false });
    }
  },

  fetchBoard: async (boardId) => {
    set({ loadingBoard: true });
    try {
      const res = await api.get(`/boards/${boardId}`);
      set({ currentBoard: res.data.data });
    } finally {
      set({ loadingBoard: false });
    }
  },

  setCurrentBoard: (board) => set({ currentBoard: board }),

  createSpace: async (workspaceId, name, icon) => {
    const res = await api.post('/spaces', { workspace_id: workspaceId, name, icon });
    const space = { ...res.data.data, folders: [], boards: [] };
    set(s => ({ spaces: [...s.spaces, space] }));
    return space;
  },

  createBoard: async (spaceId, name, folderId) => {
    const res = await api.post('/boards', { space_id: spaceId, name, folder_id: folderId });
    const board = res.data.data;
    set(s => ({
      spaces: s.spaces.map(sp =>
        sp.id === spaceId ? { ...sp, boards: [...sp.boards, board] } : sp
      ),
    }));
    return board;
  },

  createStatus: async (boardId, data) => {
    await api.post(`/boards/${boardId}/statuses`, data);
    await get().fetchBoard(boardId);
  },

  updateStatus: async (boardId, statusId, data) => {
    await api.patch(`/boards/${boardId}/statuses/${statusId}`, data);
    set(s => ({
      currentBoard: s.currentBoard ? {
        ...s.currentBoard,
        statuses: s.currentBoard.statuses.map(st => st.id === statusId ? { ...st, ...data } : st),
      } : null,
    }));
  },

  deleteStatus: async (boardId, statusId, reassignTo) => {
    await api.delete(`/boards/${boardId}/statuses/${statusId}?reassign_to=${reassignTo}`);
    set(s => ({
      currentBoard: s.currentBoard ? {
        ...s.currentBoard,
        statuses: s.currentBoard.statuses.filter(st => st.id !== statusId),
      } : null,
    }));
  },

  createGroup: async (boardId, name) => {
    const res = await api.post(`/boards/${boardId}/groups`, { name });
    const group = res.data.data;
    set(s => ({
      currentBoard: s.currentBoard ? {
        ...s.currentBoard,
        groups: [...s.currentBoard.groups, group],
      } : null,
    }));
    return group;
  },

  updateGroup: async (boardId, groupId, data) => {
    await api.patch(`/boards/${boardId}/groups/${groupId}`, data);
    set(s => ({
      currentBoard: s.currentBoard ? {
        ...s.currentBoard,
        groups: s.currentBoard.groups.map(g => g.id === groupId ? { ...g, ...data } : g),
      } : null,
    }));
  },

  deleteGroup: async (boardId, groupId) => {
    await api.delete(`/boards/${boardId}/groups/${groupId}`);
    set(s => ({
      currentBoard: s.currentBoard ? {
        ...s.currentBoard,
        groups: s.currentBoard.groups.filter(g => g.id !== groupId),
      } : null,
    }));
  },

  createView: async (boardId, name, viewType, config) => {
    const res = await api.post(`/boards/${boardId}/views`, { name, view_type: viewType, config });
    const view = res.data.data;
    set(s => ({
      currentBoard: s.currentBoard ? {
        ...s.currentBoard,
        views: [...s.currentBoard.views, view],
      } : null,
    }));
    return view;
  },

  updateView: async (viewId, data) => {
    await api.patch(`/boards/views/${viewId}`, data);
    set(s => ({
      currentBoard: s.currentBoard ? {
        ...s.currentBoard,
        views: s.currentBoard.views.map(v => v.id === viewId ? { ...v, ...data } : v),
      } : null,
    }));
  },

  deleteView: async (viewId) => {
    await api.delete(`/boards/views/${viewId}`);
    set(s => ({
      currentBoard: s.currentBoard ? {
        ...s.currentBoard,
        views: s.currentBoard.views.filter(v => v.id !== viewId),
      } : null,
    }));
  },

  applyBoardUpdate: (board) => {
    set(s => ({
      currentBoard: s.currentBoard ? { ...s.currentBoard, ...board } : null,
    }));
  },
}));
