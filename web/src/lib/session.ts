import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Role = 'employee' | 'admin'

interface SessionState {
  role: Role | null
  name: string
  login: (role: Role, name: string) => void
  logout: () => void
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      role: null,
      name: '',
      login: (role, name) => set({ role, name }),
      logout: () => set({ role: null, name: '' }),
    }),
    { name: 'session-v1' }
  )
)
