import { useMemo, useState } from 'react'
import { Link, Outlet, useNavigate, useParams } from 'react-router'
import { EditExerciseSheet } from '../components/EditExerciseSheet'
import { ExercisePicker } from '../components/ExercisePicker'
import { ExerciseRow } from '../components/ExerciseRow'
import { ChevronIcon, GearIcon, PlusIcon } from '../components/Icons'
import { Empty, Flyout, PageHeader, SyncPill } from '../components/ui'
import { AREA_BY_KEY, SPLIT_BY_KEY, SPLITS, SUB_GROUP_LABELS, type SplitKey } from '../db/taxonomy'
import type { AreaKey, Exercise } from '../db/types'
import { useAllSets, useExercises, useSettings, useSummaries } from '../hooks/data'
import { OPENED_FROM_LIST, useCloseExercise } from '../hooks/navigation'
import { formatDaysAgo } from '../lib/format'
import { doneByGroup, untried } from '../lib/history'
import { useUI } from '../store/ui'

const headerButton = 'tap grid place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg'
const BODY_AREAS = SPLIT_BY_KEY.bodyPart.groups

/**
 * Home = pinned exercises, then every exercise you've done, most recent first, with your last
 * workout and best on each row. The split selector (Body part, Push/Pull/Legs, Upper/Lower, Arnold)
 * and its chips narrow the list to one training day: "All" shows a section per group; a chip shows
 * that group by body area, plus its exercises you haven't tried. Tapping a row, or picking any
 * exercise from search, opens its details in a flyout over this list.
 */
export function HomeScreen() {
  const navigate = useNavigate()
  const { id } = useParams()
  const close = useCloseExercise()
  const exercises = useExercises()
  const sets = useAllSets()
  const settings = useSettings()
  const summaries = useSummaries(exercises, sets, settings)
  const { split: splitKey, group: groupKey, setSplit, setGroup } = useUI()
  const [adding, setAdding] = useState(false)

  const split = SPLIT_BY_KEY[splitKey] ?? SPLIT_BY_KEY.bodyPart
  const group = split.groups.find((g) => g.key === groupKey)

  const view = useMemo(() => {
    const all = exercises ?? []
    const lastAt = (exId: string) => summaries.get(exId)?.usage.lastAt || undefined
    if (!group) return { sections: doneByGroup(all, split.groups, lastAt), untried: [] as Exercise[] }
    // One group: show it by body area, plus what you haven't tried in it yet.
    return { sections: doneByGroup(all.filter(group.matches), BODY_AREAS, lastAt), untried: untried(all, group.matches, lastAt) }
  }, [exercises, summaries, split, group])
  const pinned = useMemo(
    () => (exercises ?? []).filter((e) => e.isFavorite && (!group || group.matches(e))).sort((a, b) => a.name.localeCompare(b.name)),
    [exercises, group],
  )

  if (!exercises || !sets) return <div className="p-4 text-muted">Loading…</div>

  const open = (exId: string) => navigate(`/exercises/${encodeURIComponent(exId)}`, { state: OPENED_FROM_LIST })
  // Every row names its general group, unless the section heading already does.
  const rows = (list: Exercise[], heading?: string) =>
    list.map((ex) => {
      const general = SUB_GROUP_LABELS[ex.subGroup]
      return <ExerciseRow key={ex.id} ex={ex} summary={summaries.get(ex.id)} unit={settings.unit} group={general === heading ? undefined : general} />
    })
  const defaultSubGroup = split.key === 'bodyPart' && group ? AREA_BY_KEY[group.key as AreaKey].subGroups[0] : undefined
  const chips = [{ key: null as string | null, label: 'All' }, ...split.groups.map((g) => ({ key: g.key as string | null, label: g.label }))]

  return (
    // The header (title, search, chips) stays put; only the exercise list below it scrolls.
    <div className="flex h-full flex-col px-4 lg:mx-auto lg:max-w-2xl">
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
        <div className="no-scrollbar -mx-4 mt-2 flex items-center gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1">
          <label className="relative shrink-0">
            <select
              aria-label="Split"
              value={split.key}
              onChange={(e) => setSplit(e.target.value as SplitKey)}
              className="min-h-9 appearance-none rounded-full border border-line bg-surface py-0 pr-8 pl-3 text-sm font-semibold transition-colors hover:bg-surface-2"
            >
              {SPLITS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
            <ChevronIcon dir="down" width={14} height={14} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
          </label>
          <div role="radiogroup" aria-label="Show" className="flex gap-2">
            {chips.map((c) => (
              <button
                key={c.label}
                role="radio"
                aria-checked={(group?.key ?? null) === c.key}
                onClick={() => setGroup(c.key)}
                className={`min-h-9 shrink-0 rounded-full px-3 text-sm font-semibold transition-colors ${
                  (group?.key ?? null) === c.key ? 'bg-accent text-on-accent' : 'bg-surface-2 text-muted hover:bg-line hover:text-fg'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </PageHeader>

      <div className="-mx-4 min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {pinned.length > 0 && (
          <section aria-label="Pinned" className="mb-4">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-gold">Pinned</h2>
            <div className="card overflow-hidden">{rows(pinned)}</div>
          </section>
        )}

        {view.sections.map((s) => (
          <section key={s.key} aria-label={s.label} className="mb-4">
            <h2 className="mb-2 flex items-baseline justify-between text-xs font-bold uppercase tracking-wider text-muted">
              <span>{s.label}</span>
              <span className="font-normal normal-case tracking-normal">{formatDaysAgo(s.lastAt)}</span>
            </h2>
            <div className="card overflow-hidden">{rows(s.exercises, s.label)}</div>
          </section>
        ))}

        {view.untried.length > 0 && (
          <section aria-label="Not tried yet" className="mb-4">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Not tried yet</h2>
            {/* Under a body-part chip the group is already chosen, so rows don't repeat it. */}
              <div className="card overflow-hidden">{rows(view.untried, split.key === 'bodyPart' ? group?.label : undefined)}</div>
          </section>
        )}

        {!group && view.sections.length === 0 && <Empty title="No workouts yet">Search above for any exercise and log your first set.</Empty>}

      </div>

      <EditExerciseSheet open={adding} onClose={() => setAdding(false)} defaultSubGroup={defaultSubGroup} />
      {id && (
        <Flyout label={exercises.find((e) => e.id === id)?.name ?? 'Exercise'} onClose={close}>
          <Outlet />
        </Flyout>
      )}
    </div>
  )
}
