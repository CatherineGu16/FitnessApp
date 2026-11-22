import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ExercisePicker } from '../components/ExercisePicker'
import { FinishSessionSheet } from '../components/FinishSessionSheet'
import { PlusIcon } from '../components/Icons'
import { SessionExerciseCard } from '../components/SessionExerciseCard'
import { SetEditorSheet } from '../components/SetEditorSheet'
import { PageHeader, Sheet, SyncPill } from '../components/ui'
import { db } from '../db/db'
import { addExerciseToSession, removeExerciseFromSession, startSession } from '../db/repo'
import type { Session, SetEntry } from '../db/types'
import { useActiveSession, useAllSets, useExercises, useNow, useSettings, useSummaries } from '../hooks/data'
import { formatDate, formatDuration, formatSetList } from '../lib/format'
import { lastSessionByArea } from '../lib/history'
import { norm } from '../lib/stats'
import { attempt } from '../store/ui'

/**
 * Home = the session. With no session running it shows what you did last time for each body area;
 * tap any exercise (or "Do again") to start today's session with it. During a session, each exercise
 * is a card you log into right here — no jumping between screens.
 */
const COLLAPSED = '__none__'

export function HomeScreen() {
  const active = useActiveSession()
  const exercises = useExercises()
  const sets = useAllSets()
  const settings = useSettings()
  const summaries = useSummaries(exercises, sets, settings, active?.id)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [editingOrder, setEditingOrder] = useState(false)
  const [editingSet, setEditingSet] = useState<SetEntry | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises])
  const areas = useMemo(() => lastSessionByArea(exercises ?? [], sets ?? [], active?.id), [exercises, sets, active?.id])

  // Expand the most recently added exercise by default; COLLAPSED means the user closed every card.
  const order = active?.exerciseOrder.filter((id) => byId.has(id)) ?? []
  const expanded = expandedId && order.includes(expandedId) ? expandedId : order.at(-1)

  /** Add exercises to today's session (starting it if needed) and open the last one. */
  const add = async (ids: string[]) => {
    const ok = await attempt(async () => {
      const s = active ?? (await startSession())
      for (const id of ids) await addExerciseToSession(s.id, id)
      return true
    })
    if (!ok) return
    setExpandedId(ids.at(-1) ?? null)
    setAdding(false)
  }

  useEffect(() => {
    if (expanded) listRef.current?.querySelector(`[data-ex="${CSS.escape(expanded)}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [expanded])

  if (active === undefined || !exercises || !sets) return <div className="p-4 text-muted">Loading…</div>

  const editingEx = editingSet ? byId.get(editingSet.exerciseId) : undefined

  return (
    <div className="px-4 lg:mx-auto lg:max-w-2xl">
      <PageHeader title={active ? 'Today' : 'Rep Tracker'} right={<SyncPill />} />

      {active ? (
        <>
          <SessionHeader session={active} onFinish={() => setFinishing(true)} />
          {order.length > 0 && (
            <div className="mb-2 flex justify-end">
              <button className="text-sm font-semibold text-muted" onClick={() => setEditingOrder((e) => !e)}>
                {editingOrder ? 'Done' : 'Edit'}
              </button>
            </div>
          )}
          <div ref={listRef} className="space-y-2">
            {order.map((id) => (
              <div key={id} data-ex={id}>
                <SessionExerciseCard
                  exercise={byId.get(id)!}
                  summary={summaries.get(id)}
                  settings={settings}
                  currentSets={sets.filter((s) => s.sessionId === active.id && s.exerciseId === id)}
                  expanded={id === expanded}
                  onToggle={() => setExpandedId(id === expanded ? COLLAPSED : id)}
                  onEditSet={setEditingSet}
                  editing={editingOrder}
                  onRemove={() => {
                    const n = summaries.get(id)?.current.length ?? 0
                    if (n && !confirm(`Remove ${byId.get(id)!.name}? Its ${n} logged sets stay saved.`)) return
                    void attempt(() => removeExerciseFromSession(active.id, id))
                  }}
                />
              </div>
            ))}
          </div>
          <button className="btn-primary mt-3 min-h-14 w-full text-lg" onClick={() => setAdding(true)}>
            <PlusIcon /> Add exercise
          </button>
        </>
      ) : (
        <button className="btn-primary mb-4 min-h-14 w-full text-lg" onClick={() => setAdding(true)}>
          <PlusIcon /> Start session
        </button>
      )}

      {areas.length > 0 ? (
        <section className="mt-6">
          <h2 className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">Last time, by area</h2>
          <p className="mb-2 text-xs text-muted">Tap an exercise to add it {active ? 'to today' : 'and start a session'}.</p>
          <div className="space-y-2">
            {areas.map((a) => (
              <section key={a.key} className="card overflow-hidden">
                <div className="flex items-center gap-2 border-b border-line px-3 py-2">
                  <span className="flex-1">
                    <span className="font-bold">{a.label}</span>
                    <span className="ml-2 text-sm text-muted">{formatDate(a.date)}</span>
                  </span>
                  <button className="text-sm font-semibold text-accent" onClick={() => void add(a.exercises.map((x) => x.exercise.id))}>
                    Do again
                  </button>
                </div>
                <ul>
                  {a.exercises.map(({ exercise: ex, sets: exSets }) => {
                    const inSession = order.includes(ex.id)
                    return (
                      <li key={ex.id} className="border-b border-line last:border-b-0">
                        <button
                          className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left"
                          onClick={() => (inSession ? setExpandedId(ex.id) : void add([ex.id]))}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block font-medium">{ex.name}</span>
                            <span className="block truncate text-sm text-muted tabular-nums">
                              {formatSetList(
                                exSets.map((s) => norm(s, settings.unit)),
                                settings.unit,
                                ex.isBodyweight,
                              )}
                            </span>
                          </span>
                          <span className={`shrink-0 text-sm font-semibold ${inSession ? 'text-muted' : 'text-accent'}`}>{inSession ? 'Added' : '+ Add'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        </section>
      ) : (
        !active && (
          <p className="mt-2 text-center text-sm text-muted">
            Your last workout for each body area will show up here after your first session.
          </p>
        )
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title={active ? 'Add exercise' : 'First exercise'}>
        {adding && <ExercisePicker exercises={exercises} selected={order} onPick={(id) => void add([id])} />}
      </Sheet>
      {finishing && active && <FinishSessionSheet open session={active} settings={settings} onClose={() => setFinishing(false)} />}
      <SetEditorSheet set={editingSet} settings={settings} isBodyweight={!!editingEx?.isBodyweight} onClose={() => setEditingSet(null)} />
    </div>
  )
}

function SessionHeader({ session, onFinish }: { session: Session; onFinish: () => void }) {
  const now = useNow()
  const setCount = useLiveQuery(
    async () => (await db.sets.where('sessionId').equals(session.id).toArray()).filter((s) => !s.deleted).length,
    [session.id],
  )
  return (
    <div className="card mb-3 flex items-center gap-3 p-3">
      <span className="relative flex h-3 w-3">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
        <span className="relative inline-flex h-3 w-3 rounded-full bg-accent" />
      </span>
      <span className="flex-1">
        <span className="block text-xl font-bold tabular-nums">{formatDuration(now - session.startedAt)}</span>
        <span className="text-xs text-muted">
          {session.exerciseOrder.length} {session.exerciseOrder.length === 1 ? 'exercise' : 'exercises'} · {setCount ?? 0} {setCount === 1 ? 'set' : 'sets'}
        </span>
      </span>
      <button className="btn-primary min-h-11" onClick={onFinish}>
        Finish
      </button>
    </div>
  )
}
