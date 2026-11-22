import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMemo, useState } from 'react'
import { Outlet, useNavigate, useParams } from 'react-router'
import { EditExerciseSheet } from '../components/EditExerciseSheet'
import { ExerciseRow } from '../components/ExerciseRow'
import { ChevronIcon, GripIcon, PlusIcon, SearchIcon, XIcon } from '../components/Icons'
import { Empty, PageHeader, Segmented, SyncPill } from '../components/ui'
import { reorderExercises, startSession, toggleFavorite, updateSettings } from '../db/repo'
import type { Exercise, GroupingMode, SortMode } from '../db/types'
import { useActiveSession, useAllSets, useExercises, useSettings, useSummaries, type ExerciseSummary } from '../hooks/data'
import { groupExercises, type Usage } from '../lib/grouping'
import { buildIndex, searchExercises } from '../lib/search'
import { attempt, useUI } from '../store/ui'

const SORT_LABELS: Record<SortMode, string> = {
  custom: 'My order',
  alpha: 'A–Z',
  recent: 'Recently done',
  mostUsed: 'Most done',
}

/** List + detail. On phones the detail replaces the list; on desktop they sit side by side. */
export function ExercisesLayout() {
  const { id } = useParams()
  return (
    <div className="lg:flex lg:h-full">
      <div className={`${id ? 'hidden lg:block' : ''} lg:h-full lg:w-[26rem] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-line`}>
        <ExercisesList />
      </div>
      <div className={`${id ? '' : 'hidden lg:block'} lg:h-full lg:min-w-0 lg:flex-1 lg:overflow-y-auto`}>
        {id ? (
          <Outlet />
        ) : (
          <div className="grid h-full place-items-center p-8 text-muted">Pick an exercise to log sets</div>
        )}
      </div>
    </div>
  )
}

function ExercisesList() {
  const exercises = useExercises()
  const sets = useAllSets()
  const settings = useSettings()
  const active = useActiveSession()
  const summaries = useSummaries(exercises, sets, settings, active?.id)
  const { collapsed, toggleCollapsed } = useUI()
  const { id: selectedId } = useParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [reordering, setReordering] = useState(false)
  const [adding, setAdding] = useState(false)
  const sensors = useDragSensors()

  const index = useMemo(() => buildIndex(exercises ?? []), [exercises])
  const usage = useMemo(() => new Map<string, Usage>([...summaries].map(([id, s]) => [id, s.usage])), [summaries])
  const sections = useMemo(
    () =>
      groupExercises(exercises ?? [], {
        mode: settings.groupingMode,
        sortMode: settings.sortMode,
        groupOrder: settings.groupOrder,
        usage,
      }),
    [exercises, settings.groupingMode, settings.sortMode, settings.groupOrder, usage],
  )
  const pinned = useMemo(
    () => sections.flatMap((s) => s.groups.flatMap((g) => g.exercises)).filter((e) => e.isFavorite),
    [sections],
  )
  const results = query.trim() ? searchExercises(index, query) : null

  const onDragEnd = (e: DragEndEvent) => {
    if (!exercises || !e.over || e.active.id === e.over.id) return
    // Move within the global order so every grouping mode stays consistent.
    const global = [...exercises].sort((a, b) => a.sortIndex - b.sortIndex).map((x) => x.id)
    const from = global.indexOf(String(e.active.id))
    const to = global.indexOf(String(e.over.id))
    void attempt(() => reorderExercises(arrayMove(global, from, to)))
  }

  const row = (ex: Exercise) => (
    <ExerciseRow
      key={ex.id}
      ex={ex}
      unit={settings.unit}
      summary={summaries.get(ex.id)}
      active={ex.id === selectedId}
      onToggleFavorite={() => void attempt(() => toggleFavorite(ex.id))}
    />
  )

  return (
    <div className="px-4">
      <PageHeader
        title="Exercises"
        right={
          <>
            <SyncPill />
            <button aria-label="Add exercise" className="tap grid place-items-center rounded-full" onClick={() => setAdding(true)}>
              <PlusIcon />
            </button>
          </>
        }
      />

      {!active && (
        <button className="btn-primary mb-3 w-full" onClick={() => void attempt(() => startSession()).then((s) => s && navigate('/session'))}>
          Start session
        </button>
      )}

      <label className="relative mb-3 block">
        <SearchIcon className="absolute top-3.5 left-3 text-muted" width={20} height={20} />
        <input
          type="search"
          className="input pr-10 pl-10"
          placeholder="Search exercises"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search exercises"
        />
        {query && (
          <button aria-label="Clear search" className="absolute top-0 right-0 grid h-12 w-12 place-items-center text-muted" onClick={() => setQuery('')}>
            <XIcon width={18} height={18} />
          </button>
        )}
      </label>

      {results ? (
        results.length ? (
          <div className="card mb-4 overflow-hidden">{results.map(row)}</div>
        ) : (
          <Empty title={`No exercise matches "${query}"`}>
            <button className="mt-2 font-semibold text-accent" onClick={() => setAdding(true)}>
              + Add it as a new exercise
            </button>
          </Empty>
        )
      ) : (
        <>
          <div className="mb-3 space-y-2">
            <Segmented<GroupingMode>
              label="Group by"
              value={settings.groupingMode}
              onChange={(groupingMode) => void attempt(() => updateSettings({ groupingMode }))}
              options={[
                { value: 'bodyPart', label: 'Body part' },
                { value: 'movement', label: 'Push / Pull' },
              ]}
            />
            <div className="flex items-center gap-2">
              <label className="flex flex-1 items-center gap-2 text-sm text-muted">
                Sort
                <select
                  aria-label="Sort exercises"
                  className="input min-h-10 flex-1 py-0 text-sm"
                  value={settings.sortMode}
                  onChange={(e) => {
                    setReordering(false)
                    void attempt(() => updateSettings({ sortMode: e.target.value as SortMode }))
                  }}
                >
                  {Object.entries(SORT_LABELS).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              {settings.sortMode === 'custom' && (
                <button
                  className={`btn min-h-10 text-sm ${reordering ? 'bg-accent text-on-accent' : 'bg-surface-2'}`}
                  onClick={() => setReordering((r) => !r)}
                  aria-pressed={reordering}
                >
                  {reordering ? 'Done' : 'Reorder'}
                </button>
              )}
            </div>
          </div>

          {!exercises ? (
            <p className="text-muted">Loading…</p>
          ) : (
            <>
              {pinned.length > 0 && !reordering && (
                <section className="mb-4">
                  <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-gold">★ Pinned</h2>
                  <div className="card overflow-hidden">{pinned.map(row)}</div>
                </section>
              )}
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                {sections.map((section) => (
                  <section key={section.key} className="mb-4">
                    {section.label && <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{section.label}</h2>}
                    {section.groups.map((g) => {
                      const isCollapsed = !reordering && collapsed[g.key]
                      return (
                        <div key={g.key} className="card mb-2 overflow-hidden">
                          <button
                            className="flex min-h-12 w-full items-center gap-2 px-3 text-left"
                            onClick={() => toggleCollapsed(g.key)}
                            aria-expanded={!isCollapsed}
                          >
                            <span className="flex-1 font-bold">{g.label}</span>
                            <span className="text-sm text-muted">{g.exercises.length}</span>
                            <ChevronIcon dir={isCollapsed ? 'right' : 'down'} className="text-muted" width={18} height={18} />
                          </button>
                          {!isCollapsed && (
                            <div className="border-t border-line">
                              {g.exercises.length === 0 && <p className="p-3 text-sm text-muted">No exercises</p>}
                              {reordering ? (
                                <SortableContext items={g.exercises.map((e) => e.id)} strategy={verticalListSortingStrategy}>
                                  {g.exercises.map((ex) => (
                                    <SortableRow key={ex.id} ex={ex} summary={summaries.get(ex.id)} unit={settings.unit} />
                                  ))}
                                </SortableContext>
                              ) : (
                                g.exercises.map(row)
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </section>
                ))}
              </DndContext>
            </>
          )}
        </>
      )}
      <EditExerciseSheet open={adding} onClose={() => setAdding(false)} />
    </div>
  )
}

function useDragSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
}

function SortableRow({ ex, summary, unit }: { ex: Exercise; summary?: ExerciseSummary; unit: 'lb' | 'kg' }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: ex.id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`bg-surface ${isDragging ? 'relative z-10 shadow-xl' : ''}`}
    >
      <ExerciseRow
        ex={ex}
        summary={summary}
        unit={unit}
        handle={
          <button
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Drag to reorder ${ex.name}`}
            className="tap grid touch-none place-items-center text-muted"
          >
            <GripIcon />
          </button>
        }
      />
    </div>
  )
}
