import { create } from 'zustand'

/**
 * UI session mirror — source of truth is httpOnly cookie + GET /api/auth/me.
 * No JWT stored in localStorage (finance-grade).
 */
export const useAuthStore = create((set) => ({
  user: null,
  hydrated: false,
  setUser: (user) => set({ user }),
  setHydrated: (hydrated) => set({ hydrated }),
  logout: () => set({ user: null }),
}))
