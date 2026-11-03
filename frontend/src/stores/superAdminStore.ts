import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SuperAdminState {
  token: string | null;
  setToken: (token: string) => void;
  logout: () => void;
}

export const useSuperAdminStore = create<SuperAdminState>()(
  persist(
    (set) => ({
      token: null,
      setToken: (token) => {
        localStorage.setItem('pulse_sa_token', token);
        set({ token });
      },
      logout: () => {
        localStorage.removeItem('pulse_sa_token');
        set({ token: null });
      },
    }),
    { name: 'pulse-super-admin' }
  )
);
