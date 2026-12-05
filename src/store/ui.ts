import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { SplitKey } from '../db/taxonomy'

export type Theme = 'dark' | 'light'
export type HoldMode = 'manual' | 'timer'

interface UIState {
  /** Device-local view preferences (not synced). */
  collapsed: Record<string, boolean>
  theme: Theme
  /** Home list view: which workout split, and one of its groups (null = all). */
  split: SplitKey
  group: string | null
  /** How timed holds are logged: typed in, or with the Start/Stop timer. */
  holdMode: HoldMode
  toggleCollapsed: (key: string) => void
  setTheme: (t: Theme) => void
  setSplit: (split: SplitKey) => void
  setGroup: (group: string | null) => void
  setHoldMode: (mode: HoldMode) => void
}

export const useUI = create<UIState>()(
  persist(
    (set) => ({
      collapsed: {},
      theme: 'dark',
      split: 'bodyPart',
      group: null,
      holdMode: 'manual',
      toggleCollapsed: (key) => set((s) => ({ collapsed: { ...s.collapsed, [key]: !s.collapsed[key] } })),
      setTheme: (theme) => set({ theme }),
      // Groups differ per split, so switching split shows all of it.
      setSplit: (split) => set({ split, group: null }),
      setGroup: (group) => set({ group }),
      setHoldMode: (holdMode) => set({ holdMode }),
    }),
    {
      name: 'ui',
      version: 1,
      // v0 stored a body-area filter (`areaFilter`); it becomes that group of the Body part split.
      migrate: (old, version) => {
        const s = (old ?? {}) as Record<string, unknown>
        if (version < 1) {
          const { areaFilter, ...rest } = s
          return { ...rest, split: 'bodyPart', group: typeof areaFilter === 'string' ? areaFilter : null }
        }
        return s
      },
    },
  ),
)

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle('light', theme === 'light')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f5f6f8' : '#0b0d10')
}

// ---------- Toasts ----------

/** A button on a toast, e.g. Undo. */
export interface ToastAction {
  label: string
  run: () => void
}

export interface Toast {
  id: number
  text: string
  tone: 'info' | 'pr' | 'error'
  action?: ToastAction
}

interface ToastState {
  toasts: Toast[]
  push: (text: string, tone?: Toast['tone'], action?: ToastAction) => void
  dismiss: (id: number) => void
}

let nextToast = 1

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (text, tone = 'info', action) => {
    const id = nextToast++
    // Only the latest Undo is offered; an older one is superseded by the newer action.
    const kept = action ? get().toasts.filter((t) => !t.action) : get().toasts
    set({ toasts: [...kept, { id, text, tone, action }] })
    // Leave time to reach an action button.
    setTimeout(() => get().dismiss(id), action ? 6000 : tone === 'pr' ? 4000 : 2500)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

export const toast = (text: string, tone?: Toast['tone'], action?: ToastAction) => useToasts.getState().push(text, tone, action)

/** Run an async action and surface failures as a toast instead of an unhandled rejection. */
export async function attempt<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn()
  } catch (e) {
    toast(e instanceof Error ? e.message : 'Something went wrong', 'error')
    return undefined
  }
}
