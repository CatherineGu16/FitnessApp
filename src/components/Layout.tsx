import { Outlet } from 'react-router'
import { Toasts } from './ui'

/** App shell: a single scrolling page (no tab bar). Settings is reached from the gear in the home header. */
export function Layout() {
  return (
    <div className="flex h-full flex-col">
      <main className="pb-safe min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </main>
      <Toasts />
    </div>
  )
}
