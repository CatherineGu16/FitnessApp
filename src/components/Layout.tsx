import { Outlet } from 'react-router'
import { Toasts } from './ui'

/**
 * App shell: one screen at a time (no tab bar). The shell itself doesn't scroll; each screen decides
 * what scrolls (on home, only the exercise list). Settings is reached from the gear in the home header.
 */
export function Layout() {
  return (
    <div className="flex h-full flex-col">
      <main className="min-h-0 flex-1 overflow-y-auto overscroll-none">
        <Outlet />
      </main>
      <Toasts />
    </div>
  )
}
