import { create } from 'zustand';

interface Member {
  id: string;
  email: string;
  display_name: string;
  avatar_url?: string;
  status_text?: string;
  status_emoji?: string;
  presence: 'online' | 'away' | 'dnd' | 'offline';
  role: string;
  last_active_at?: string;
}

interface Workspace {
  id: string;
  name: string;
  slug: string;
  icon_url?: string;
  description?: string;
  welcome_message?: string;
  plan: string;
  member_count: number;
  created_at?: string;
  onboarding_completed?: boolean;
}

interface WorkspaceState {
  workspace: Workspace | null;
  members: Member[];
  setWorkspace: (ws: Workspace) => void;
  setMembers: (members: Member[]) => void;
  updatePresence: (userId: string, presence: string) => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  workspace: null,
  members: [],
  setWorkspace: (workspace) => set({ workspace }),
  setMembers: (members) => set({ members }),
  updatePresence: (userId, presence) =>
    set(s => ({
      members: s.members.map(m => m.id === userId ? { ...m, presence: presence as Member['presence'] } : m),
    })),
}));
