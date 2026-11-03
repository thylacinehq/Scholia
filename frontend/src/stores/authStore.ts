import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface User {
  id: string;
  email: string;
  display_name: string;
  first_name?: string;
  last_name?: string;
  avatar_url?: string;
  status_text?: string;
  status_emoji?: string;
  timezone?: string;
  role: string;
  presence: string;
  tenant_id: string;
  organisation_name?: string;
  workspace_slug?: string;
  plan?: string;
}

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  user: User | null;
  setAuth: (token: string, refreshToken: string, user: User) => void;
  setUser: (user: User) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      refreshToken: null,
      user: null,
      setAuth: (token, refreshToken, user) => {
        localStorage.setItem('pulse_access_token', token);
        localStorage.setItem('pulse_refresh_token', refreshToken);
        set({ token, refreshToken, user });
      },
      setUser: (user) => set({ user }),
      logout: () => {
        localStorage.removeItem('pulse_access_token');
        localStorage.removeItem('pulse_refresh_token');
        set({ token: null, refreshToken: null, user: null });
      },
    }),
    { name: 'pulse-auth' }
  )
);
