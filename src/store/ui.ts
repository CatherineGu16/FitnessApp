import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AreaKey } from '../db/types'

export type Theme = 'dark' | 'light'

interface UIState {
  /** Device-local view preferences (not synced). */
  collapsed: Record<string, boolean>
  theme: Theme
  /** Home list filter: one body area, or null for all. */
  areaFilter: AreaKey | null
  toggleCollapsed: (key: string) => void
  setTheme: (t: Theme) => void
  setAreaFilter: (a: AreaKey | null) => void
}

export const useUI = create<UIState>()(
  persist(
    (set) => ({
      collapsed: {},
      theme: 'dark',
      areaFilter: null,
      toggleCollapsed: (key) => set((s) => ({ collapsed: { ...s.collapsed, [key]: !s.collapsed[key] } })),
      setTheme: (theme) => set({ theme }),
      setAreaFilter: (areaFilter) => set({ areaFilter }),
    }),
    { name: 'ui' },
  ),
)

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('light', theme === 'light')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f5f6f8' : '#0b0d10')
}

// ---------- Toasts ----------

export interface Toast {
  id: number
  text: string
  tone: 'info' | 'pr' | 'error'
}

interface ToastState {
  toasts: Toast[]
  push: (text: string, tone?: Toast['tone']) => void
  dismiss: (id: number) => void
}

let nextToast = 1

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (text, tone = 'info') => {
    const id = nextToast++
    set({ toasts: [...get().toasts, { id, text, tone }] })
    setTimeout(() => get().dismiss(id), tone === 'pr' ? 4000 : 2500)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

export const toast = (text: string, tone?: Toast['tone']) => useToasts.getState().push(text, tone)

/** Run an async action and surface failures as a toast instead of an unhandled rejection. */
export async function attempt<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn()
  } catch (e) {
    toast(e instanceof Error ? e.message : 'Something went wrong', 'error')
    return undefined
  }
}
