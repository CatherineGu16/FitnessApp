import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { db } from '../db/db'
import { useActiveSession, useNow, useSettings } from '../hooks/data'
import { formatDuration, formatTime } from '../lib/format'
import { useUI } from '../store/ui'
import { FinishSessionSheet } from './FinishSessionSheet'
import { ChartIcon, DumbbellIcon, GearIcon, HistoryIcon, PlayIcon } from './Icons'
import { Toasts } from './ui'

const TABS = [
  { to: '/', label: 'Today', icon: PlayIcon, match: (p: string) => p === '/' },
  { to: '/exercises', label: 'Exercises', icon: DumbbellIcon, match: (p: string) => p.startsWith('/exercises') },
  { to: '/sessions', label: 'History', icon: HistoryIcon, match: (p: string) => p.startsWith('/sessions') },
  { to: '/progress', label: 'Progress', icon: ChartIcon, match: (p: string) => p.startsWith('/progress') },
  { to: '/settings', label: 'Settings', icon: GearIcon, match: (p: string) => p.startsWith('/settings') },
]

const IDLE_MS = 4 * 60 * 60 * 1000

export function Layout() {
  const { pathname } = useLocation()
  const active = useActiveSession()

  return (
    <div className="flex h-full">
      {/* Desktop sidebar */}
      <nav aria-label="Main" className="hidden w-56 shrink-0 flex-col gap-1 border-r border-line bg-surface p-3 lg:flex">
        <div className="mb-4 px-3 pt-2 text-xl font-bold">Rep Tracker</div>
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={`flex min-h-12 items-center gap-3 rounded-xl px-3 font-medium ${t.match(pathname) ? 'bg-surface-2 text-accent' : 'text-muted hover:text-fg'}`}
          >
            <t.icon /> {t.label}
          </NavLink>
        ))}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <main className="min-h-0 flex-1 overflow-y-auto">
          {active && <IdlePrompt sessionId={active.id} startedAt={active.startedAt} />}
          <Outlet />
          {/* Room for the fixed session bar + tab bar on phones */}
          <div className={active && pathname !== '/' ? 'h-36 lg:h-20' : 'h-20 lg:h-0'} />
        </main>
        {active && pathname !== '/' && <ActiveSessionBar />}
        <nav aria-label="Tabs" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur lg:hidden">
          <div className="flex">
            {TABS.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${t.match(pathname) ? 'text-accent' : 'text-muted'}`}
              >
                <t.icon width={22} height={22} />
                {t.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
      <Toasts />
    </div>
  )
}

function ActiveSessionBar() {
  const session = useActiveSession()
  const settings = useSettings()
  const now = useNow()
  const navigate = useNavigate()
  const [finishing, setFinishing] = useState(false)
  const setCount = useLiveQuery(
    async () => (session ? (await db.sets.where('sessionId').equals(session.id).toArray()).filter((s) => !s.deleted).length : 0),
    [session?.id],
  )
  if (!session) return null
  return (
    <>
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 px-3 pb-2 lg:bottom-4 lg:left-56">
        <div className="mx-auto flex max-w-2xl items-center gap-2 rounded-2xl border border-accent/40 bg-surface-2 p-2 shadow-xl">
          <button className="flex min-h-12 flex-1 items-center gap-3 px-2 text-left" onClick={() => navigate('/')}>
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-accent" />
            </span>
            <span>
              <span className="block font-bold tabular-nums">{formatDuration(now - session.startedAt)}</span>
              <span className="text-xs text-muted">
                {session.exerciseOrder.length} {session.exerciseOrder.length === 1 ? 'exercise' : 'exercises'} · {setCount ?? 0} {setCount === 1 ? 'set' : 'sets'}
              </span>
            </span>
          </button>
          <button className="btn-primary min-h-11" onClick={() => setFinishing(true)}>
            Finish
          </button>
        </div>
      </div>
      {finishing && <FinishSessionSheet open session={session} settings={settings} onClose={() => setFinishing(false)} />}
    </>
  )
}

/** A session left open for 4h+ (forgot to tap Finish) gets a gentle prompt. */
function IdlePrompt({ sessionId, startedAt }: { sessionId: string; startedAt: number }) {
  const { dismissedIdleFor, dismissIdle } = useUI()
  const settings = useSettings()
  const session = useActiveSession()
  const now = useNow(60_000)
  const [finishing, setFinishing] = useState(false)
  const lastActivity = useLiveQuery(async () => {
    const sets = (await db.sets.where('sessionId').equals(sessionId).toArray()).filter((s) => !s.deleted)
    return Math.max(startedAt, ...sets.map((s) => s.performedAt))
  }, [sessionId, startedAt])
  if (!session || lastActivity === undefined || now - lastActivity < IDLE_MS || dismissedIdleFor === sessionId) return null
  return (
    <div className="m-3 rounded-2xl border border-gold/50 bg-gold/10 p-3">
      <p className="font-semibold">Your session from {formatTime(startedAt)} is still open.</p>
      <p className="text-sm text-muted">Finish it, or keep going if you're still training.</p>
      <div className="mt-2 flex gap-2">
        <button className="btn-primary min-h-11 flex-1" onClick={() => setFinishing(true)}>
          Finish
        </button>
        <button className="btn-ghost min-h-11 flex-1" onClick={() => dismissIdle(sessionId)}>
          Keep going
        </button>
      </div>
      {finishing && <FinishSessionSheet open session={session} settings={settings} onClose={() => setFinishing(false)} />}
    </div>
  )
}
