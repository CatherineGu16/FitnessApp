import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Outlet, useNavigate, useParams } from 'react-router'
import { EditExerciseSheet } from '../components/EditExerciseSheet'
import { ExercisePicker } from '../components/ExercisePicker'
import { ExerciseRow } from '../components/ExerciseRow'
import { ChevronIcon, GearIcon, PlusIcon } from '../components/Icons'
import { Flyout, PageHeader, SyncPill } from '../components/ui'
import { AREA_BY_KEY, SPLIT_BY_KEY, SPLITS, SUB_GROUP_LABELS, type SplitKey } from '../db/taxonomy'
import type { AreaKey, Exercise } from '../db/types'
import { useAllSets, useExercises, useSettings, useSummaries } from '../hooks/data'
import { useHorizontalSwipe } from '../hooks/gestures'
import { useCloseExercise } from '../hooks/navigation'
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
  // Which side the list slides in from after a chip change (matches where the new chip sits).
  const [enterFrom, setEnterFrom] = useState<'left' | 'right' | null>(null)
  const chipRowRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const split = SPLIT_BY_KEY[splitKey] ?? SPLIT_BY_KEY.bodyPart
  const group = split.groups.find((g) => g.key === groupKey)
  const chips = [{ key: null as string | null, label: 'All' }, ...split.groups.map((g) => ({ key: g.key as string | null, label: g.label }))]
  const current = chips.findIndex((c) => c.key === (group?.key ?? null))

  /** Show another chip's list: tapped, or swiped to (left = next chip, right = previous; no wrap-around). */
  const selectChip = (index: number) => {
    if (index < 0 || index >= chips.length || index === current) return
    setEnterFrom(index > current ? 'right' : 'left')
    setGroup(chips[index].key)
  }
  const swipe = useHorizontalSwipe((dir) => selectChip(current + (dir === 'left' ? 1 : -1)))

  // Keep the selected chip in view, and start the new list at the top.
  useEffect(() => {
    chipRowRef.current?.querySelector('[aria-checked="true"]')?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' })
    if (listRef.current) listRef.current.scrollTop = 0
  }, [groupKey, splitKey])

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

  const unpinned = (list: Exercise[]) => list.filter((e) => !e.isFavorite)
  const sections = view.sections.map((s) => ({ ...s, exercises: unpinned(s.exercises) })).filter((s) => s.exercises.length > 0)
  const untriedRows = unpinned(view.untried)

  const open = (exId: string) => navigate(`/exercises/${encodeURIComponent(exId)}`)
  // Every row names its general group, unless the section heading already does.
  const rows = (list: Exercise[], heading?: string) =>
    list.map((ex) => {
      const general = SUB_GROUP_LABELS[ex.subGroup]
      return <ExerciseRow key={ex.id} ex={ex} summary={summaries.get(ex.id)} unit={settings.unit} group={general === heading ? undefined : general} />
    })
  const defaultSubGroup = split.key === 'bodyPart' && group ? AREA_BY_KEY[group.key as AreaKey].subGroups[0] : undefined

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
        {/* The split dropdown stays put; only the chips beside it scroll sideways. */}
        <div className="mt-2 flex items-center gap-2 pb-1">
          <label className="relative shrink-0">
            <select
              aria-label="Split"
              value={split.key}
              onChange={(e) => {
                setEnterFrom(null)
                setSplit(e.target.value as SplitKey)
              }}
              className="min-h-11 appearance-none rounded-full border border-line bg-surface py-0 pr-8 pl-3 text-sm font-semibold transition-colors hover:bg-surface-2"
            >
              {SPLITS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
            <ChevronIcon dir="down" width={14} height={14} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
          </label>
          <div
            ref={chipRowRef}
            role="radiogroup"
            aria-label="Show"
            className="no-scrollbar -mr-4 flex min-w-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain pr-4"
          >
            {chips.map((c, i) => (
              <button
                key={c.label}
                role="radio"
                aria-checked={(group?.key ?? null) === c.key}
                onClick={() => selectChip(i)}
                className={`min-h-11 shrink-0 rounded-full px-3 text-sm font-semibold transition-colors ${
                  (group?.key ?? null) === c.key ? 'bg-accent text-on-accent' : 'bg-surface-2 text-muted hover:bg-line hover:text-fg'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </PageHeader>

      {/* Swipe the list sideways to move between chips; vertical drags just scroll it. */}
      <div
        ref={listRef}
        {...swipe}
        className="-mx-4 min-h-0 flex-1 touch-pan-y overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <div key={`${split.key}:${group?.key ?? 'all'}`} className={enterFrom === 'right' ? 'slide-from-right' : enterFrom === 'left' ? 'slide-from-left' : ''}>
          {pinned.length > 0 && (
            <section aria-label="Pinned" className="mb-4">
              <h2 className="mb-2 label text-gold">Pinned</h2>
              <div className="card overflow-hidden">{rows(pinned)}</div>
            </section>
          )}

          {/* Pinned exercises are listed once, above; a section of only pinned ones is left out. */}
          {sections.map((s) => (
            <section key={s.key} aria-label={s.label} className="mb-4">
              <h2 className="mb-2 flex items-baseline justify-between label text-label">
                <span>{s.label}</span>
                <span className="font-normal normal-case tracking-normal">{formatDaysAgo(s.lastAt)}</span>
              </h2>
              <div className="card overflow-hidden">{rows(s.exercises, s.label)}</div>
            </section>
          ))}

          {untriedRows.length > 0 && (
            <section aria-label="Not tried yet" className="mb-4">
              <h2 className="mb-2 label text-label">Not tried yet</h2>
              {/* Under a body-part chip the group is already chosen, so rows don't repeat it. */}
              <div className="card overflow-hidden">{rows(untriedRows, split.key === 'bodyPart' ? group?.label : undefined)}</div>
            </section>
          )}

          {!group && view.sections.length === 0 && (
            // First run: nothing logged yet, so offer a way in rather than an empty page.
            <section aria-label="Browse" className="card p-4 text-center">
              <p className="font-semibold">No workouts yet</p>
              <p className="mt-1 text-sm text-muted">Search above, or pick a body part to browse its exercises.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {split.groups.map((g) => (
                  <button key={g.key} className="btn-ghost min-h-12" onClick={() => selectChip(chips.findIndex((c) => c.key === g.key))}>
                    {g.label}
                  </button>
                ))}
              </div>
            </section>
          )}

        </div>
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
