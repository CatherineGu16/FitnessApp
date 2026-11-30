import { useMemo, useState } from 'react'
import { Link, Outlet, useNavigate, useParams } from 'react-router'
import { EditExerciseSheet } from '../components/EditExerciseSheet'
import { ExercisePicker } from '../components/ExercisePicker'
import { ExerciseRow } from '../components/ExerciseRow'
import { GearIcon, PlusIcon } from '../components/Icons'
import { Empty, Flyout, PageHeader, SyncPill } from '../components/ui'
import { AREA_BY_KEY, AREAS } from '../db/taxonomy'
import type { Exercise } from '../db/types'
import { useAllSets, useExercises, useSettings, useSummaries } from '../hooks/data'
import { OPENED_FROM_LIST, useCloseExercise } from '../hooks/navigation'
import { formatDaysAgo } from '../lib/format'
import { areaExercises, doneByArea } from '../lib/history'
import { useUI } from '../store/ui'

const headerButton = 'tap grid place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg'

/**
 * Home = pinned exercises, then every exercise you've done, grouped by body area, most recent first,
 * with your last workout and best on each row. The area chips narrow the page to one area (and then
 * also list that area's exercises you haven't tried). Tapping a row, or picking any exercise from
 * search, opens its details in a flyout over this list.
 */
export function HomeScreen() {
  const navigate = useNavigate()
  const { id } = useParams()
  const close = useCloseExercise()
  const exercises = useExercises()
  const sets = useAllSets()
  const settings = useSettings()
  const summaries = useSummaries(exercises, sets, settings)
  const { areaFilter, setAreaFilter } = useUI()
  const [adding, setAdding] = useState(false)

  const lastAt = (exId: string) => summaries.get(exId)?.usage.lastAt || undefined
  const areas = useMemo(
    () => doneByArea(exercises ?? [], (exId) => summaries.get(exId)?.usage.lastAt || undefined).filter((a) => !areaFilter || a.key === areaFilter),
    [exercises, summaries, areaFilter],
  )
  const pinned = useMemo(() => {
    const inView = (e: Exercise) => !areaFilter || AREA_BY_KEY[areaFilter].subGroups.includes(e.subGroup)
    return (exercises ?? []).filter((e) => e.isFavorite && inView(e)).sort((a, b) => a.name.localeCompare(b.name))
  }, [exercises, areaFilter])

  if (!exercises || !sets) return <div className="p-4 text-muted">Loading…</div>

  const untried = areaFilter ? areaExercises(exercises, areaFilter, lastAt).untried : []
  const open = (exId: string) => navigate(`/exercises/${encodeURIComponent(exId)}`, { state: OPENED_FROM_LIST })
  const rows = (list: Exercise[]) => list.map((ex) => <ExerciseRow key={ex.id} ex={ex} summary={summaries.get(ex.id)} unit={settings.unit} />)

  return (
    <div className="px-4 lg:mx-auto lg:max-w-2xl">
      <PageHeader
        title="Exercises"
        right={
          <>
            <SyncPill />
            <button aria-label="Add exercise" className={headerButton} onClick={() => setAdding(true)}>
              <PlusIcon />
            </button>
            <Link to="/settings" aria-label="Settings" className={`${headerButton} -mr-3`}>
              <GearIcon />
            </Link>
          </>
        }
      >
        <ExercisePicker exercises={exercises} onPick={open} />
        <div role="radiogroup" aria-label="Show" className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1">
          {[{ key: null, label: 'All' }, ...AREAS.map((a) => ({ key: a.key, label: a.label.split(' / ')[0] }))].map((c) => (
            <button
              key={c.label}
              role="radio"
              aria-checked={areaFilter === c.key}
              onClick={() => setAreaFilter(c.key)}
              className={`min-h-9 shrink-0 rounded-full px-3 text-sm font-semibold transition-colors ${
                areaFilter === c.key ? 'bg-accent text-on-accent' : 'bg-surface-2 text-muted hover:bg-line hover:text-fg'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </PageHeader>

      {pinned.length > 0 && (
        <section aria-label="Pinned" className="mb-4">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-gold">Pinned</h2>
          <div className="card overflow-hidden">{rows(pinned)}</div>
        </section>
      )}

      {areas.map((a) => (
        <section key={a.key} aria-label={a.label} className="mb-4">
          <h2 className="mb-2 flex items-baseline justify-between text-xs font-bold uppercase tracking-wider text-muted">
            <span>{a.label}</span>
            <span className="font-normal normal-case tracking-normal">{formatDaysAgo(a.lastAt)}</span>
          </h2>
          <div className="card overflow-hidden">{rows(a.exercises)}</div>
        </section>
      ))}

      {untried.length > 0 && (
        <section aria-label="Not tried yet" className="mb-4">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Not tried yet</h2>
          <div className="card overflow-hidden">{rows(untried)}</div>
        </section>
      )}

      {!areaFilter && areas.length === 0 && <Empty title="No workouts yet">Search above for any exercise and log your first set.</Empty>}

      <EditExerciseSheet open={adding} onClose={() => setAdding(false)} defaultSubGroup={areaFilter ? AREA_BY_KEY[areaFilter].subGroups[0] : undefined} />
      {id && (
        <Flyout label={exercises.find((e) => e.id === id)?.name ?? 'Exercise'} onClose={close}>
          <Outlet />
        </Flyout>
      )}
    </div>
  )
}
