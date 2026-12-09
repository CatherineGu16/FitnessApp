import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Outlet, useNavigate, useParams } from 'react-router'
import { EditExerciseSheet } from '../components/EditExerciseSheet'
import { ExercisePicker } from '../components/ExercisePicker'
import { ExerciseRow } from '../components/ExerciseRow'
import { GearIcon, PlusIcon } from '../components/Icons'
import { Drawer, PageHeader, SyncPill } from '../components/ui'
import { AREA_BY_KEY, SPLIT_BY_KEY, SUB_GROUP_LABELS } from '../db/taxonomy'
import type { AreaKey, Exercise } from '../db/types'
import { useExercises, useSettings, useWorkoutHistory, WorkoutHistoryProvider } from '../hooks/data'
import { useHorizontalSwipe } from '../hooks/gestures'
import { useIsDesktop } from '../hooks/media'
import { useCloseExercise } from '../hooks/navigation'
import { formatDate, formatDaysAgo, formatTime } from '../lib/format'
import { doneByGroup, recentByWorkout, untried } from '../lib/history'
import { useUI } from '../store/ui'

const headerButton = 'tap grid place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg'
const BODY_AREAS = SPLIT_BY_KEY.bodyPart.groups

/** A titled card of exercise rows; `aside` sits at the right of the heading (a time, or how long ago). */
interface Section {
  key: string
  label: string
  aside: string
  exercises: Exercise[]
}

/**
 * Home = pinned exercises, then every exercise you've done, most recent first, with your last
 * workout and best on each row. The chips of the split picked in Settings (Body part, Push/Pull/Legs,
 * Upper/Lower, Arnold) narrow the list to one training day: "Recents" lists everything by when it was
 * last done, under that workout's date and start time; a chip shows
 * that group by body area, plus its exercises you haven't tried. Tapping a row, or picking any
 * exercise from search, opens it: in a drawer from the bottom on phones and tablets, in the right-hand
 * panel on desktop (the list stays on the left).
 */
export function HomeScreen() {
  const navigate = useNavigate()
  const { id } = useParams()
  const close = useCloseExercise()
  const desktop = useIsDesktop()
  const exercises = useExercises()
  const settings = useSettings()
  const history = useWorkoutHistory(exercises, settings)
  const summaries = history.byExercise
  const { split: splitKey, group: groupKey, setGroup } = useUI()
  const [adding, setAdding] = useState(false)
  // Which side the list slides in from after a chip change (matches where the new chip sits).
  const [enterFrom, setEnterFrom] = useState<'left' | 'right' | null>(null)
  const chipRowRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const split = SPLIT_BY_KEY[splitKey] ?? SPLIT_BY_KEY.bodyPart
  const group = split.groups.find((g) => g.key === groupKey)
  const chips = [{ key: null as string | null, label: 'Recents' }, ...split.groups.map((g) => ({ key: g.key as string | null, label: g.label }))]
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
    if (!group) {
      // Recents: everything you've done, most recently done first, under the workout it was last done in.
      const last = (exId: string) => {
        const latest = summaries.get(exId)?.all.at(-1)
        return latest && { at: latest.performedAt, workout: latest.workout }
      }
      const sections: Section[] = recentByWorkout(all, last).map((w) => ({
        key: `w${w.workout}`,
        label: formatDate(w.workout),
        aside: formatTime(w.workout),
        exercises: w.exercises,
      }))
      return { sections, untried: [] as Exercise[] }
    }
    // One group: show it by body area, plus what you haven't tried in it yet.
    const sections: Section[] = doneByGroup(all.filter(group.matches), BODY_AREAS, lastAt).map((g) => ({ ...g, aside: formatDaysAgo(g.lastAt) }))
    return { sections, untried: untried(all, group.matches, lastAt) }
  }, [exercises, summaries, group])
  const pinned = useMemo(
    () => (exercises ?? []).filter((e) => e.isFavorite && (!group || group.matches(e))).sort((a, b) => a.name.localeCompare(b.name)),
    [exercises, group],
  )

  if (!exercises || !history.loaded) return <div className="p-4 text-muted">Loading…</div>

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

  const label = exercises.find((e) => e.id === id)?.name ?? 'Exercise'

  return (
    <WorkoutHistoryProvider value={history}>
      <div className="flex h-full">
        {/* The list. Its header (title, search, chips) stays put; only the rows below it scroll. On desktop it's the left column. */}
        <div className="flex h-full w-full min-w-0 flex-col px-4 lg:w-[28rem] lg:shrink-0 lg:border-r lg:border-line xl:w-[32rem]">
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
            {/* The chips for the split chosen in Settings; they scroll sideways when they don't fit. */}
            <div
              ref={chipRowRef}
              role="radiogroup"
              aria-label="Show"
              className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1"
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
          </PageHeader>

          {/* Swipe the list sideways to move between chips; vertical drags just scroll it. */}
          <div
            ref={listRef}
            {...swipe}
            className="-mx-4 min-h-0 flex-1 touch-pan-y overflow-y-auto overflow-x-hidden overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <div
              key={`${split.key}:${group?.key ?? 'all'}`}
              className={enterFrom === 'right' ? 'slide-from-right' : enterFrom === 'left' ? 'slide-from-left' : ''}
            >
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
                    <span className="font-normal normal-case tracking-normal tabular-nums">{s.aside}</span>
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
        </div>

        {desktop ? (
          // Desktop: the right-hand side is the exercise panel, always there.
          <section aria-label={id ? label : 'Exercise details'} className="min-w-0 flex-1 overflow-y-auto overscroll-contain px-4">
            {id ? (
              <div key={id} className="fade-in mx-auto max-w-[96rem]">
                <Outlet />
              </div>
            ) : (
              <div className="grid h-full place-items-center text-center text-muted">
                <div>
                  <p className="font-semibold text-fg">No exercise open</p>
                  <p className="mt-1 text-sm">Pick one from the list, or search, to see it and log sets here.</p>
                </div>
              </div>
            )}
          </section>
        ) : (
          id && (
            <Drawer label={label} onClose={close}>
              {/* A fresh panel per exercise (as on desktop), so nothing open carries over to the next one. */}
              <Fragment key={id}>
                <Outlet />
              </Fragment>
            </Drawer>
          )
        )}
      </div>
    </WorkoutHistoryProvider>
  )
}
