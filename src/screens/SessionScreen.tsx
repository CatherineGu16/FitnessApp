import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ExercisePicker } from '../components/ExercisePicker'
import { FinishSessionSheet } from '../components/FinishSessionSheet'
import { ChevronIcon, PlusIcon, XIcon } from '../components/Icons'
import { Empty, PageHeader, Sheet, SyncPill } from '../components/ui'
import { db } from '../db/db'
import { addExerciseToSession, removeExerciseFromSession, reorderSessionExercises, startSession } from '../db/repo'
import type { Session } from '../db/types'
import { useActiveSession, useAllSets, useExercises, useNow, useSettings, useSummaries } from '../hooks/data'
import { formatDuration, formatNumber, formatSet } from '../lib/format'
import { norm, volume } from '../lib/stats'
import { attempt } from '../store/ui'

/** The active workout: what's next, what's done, and Finish. */
export function SessionScreen() {
  const active = useActiveSession()
  if (active === undefined) return <div className="p-4 text-muted">Loading…</div>
  return active ? <ActiveSession session={active} /> : <StartSession />
}

function StartSession() {
  const navigate = useNavigate()
  const templates = useLiveQuery(() => db.templates.orderBy('name').filter((t) => !t.deleted).toArray(), [])
  return (
    <div className="px-4 lg:mx-auto lg:max-w-2xl">
      <PageHeader title="Session" right={<SyncPill />} />
      <button className="btn-primary mb-4 min-h-14 w-full text-lg" onClick={() => void attempt(() => startSession())}>
        Start empty session
      </button>
      <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Start from a template</h2>
      {templates?.length ? (
        <ul className="card overflow-hidden">
          {templates.map((t) => (
            <li key={t.id} className="border-b border-line last:border-b-0">
              <button className="flex min-h-16 w-full items-center gap-3 px-3 text-left" onClick={() => void attempt(() => startSession(t.id))}>
                <span className="flex-1">
                  <span className="block font-semibold">{t.name}</span>
                  <span className="text-sm text-muted">{t.exerciseIds.length} exercises</span>
                </span>
                <span className="font-semibold text-accent">Start</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No templates yet">
          Create one in{' '}
          <button className="font-semibold text-accent" onClick={() => navigate('/sessions')}>
            History → Templates
          </button>
          , or save any finished session as a template.
        </Empty>
      )}
    </div>
  )
}

function ActiveSession({ session }: { session: Session }) {
  const settings = useSettings()
  const exercises = useExercises()
  const allSets = useAllSets()
  const now = useNow()
  const summaries = useSummaries(exercises, allSets, settings, session.id)
  const [adding, setAdding] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id, e])), [exercises])
  const sessionSets = (allSets ?? []).filter((s) => s.sessionId === session.id).map((s) => norm(s, settings.unit))
  const order = session.exerciseOrder.filter((id) => byId.has(id))
  const unit = settings.unit

  const move = (i: number, d: number) => {
    const next = [...order]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    void attempt(() => reorderSessionExercises(session.id, next))
  }

  return (
    <div className="px-4 lg:mx-auto lg:max-w-2xl">
      <PageHeader title="Session" right={<SyncPill />} />
      <section className="card mb-3 grid grid-cols-3 divide-x divide-line text-center">
        <div className="p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted">Time</div>
          <div className="text-xl font-bold tabular-nums">{formatDuration(now - session.startedAt)}</div>
        </div>
        <div className="p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted">Sets</div>
          <div className="text-xl font-bold tabular-nums">{sessionSets.length}</div>
        </div>
        <div className="p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-muted">Volume</div>
          <div className="text-xl font-bold tabular-nums">
            {formatNumber(volume(sessionSets))}
            <span className="text-xs text-muted"> {unit}</span>
          </div>
        </div>
      </section>

      {order.length === 0 ? (
        <Empty title="No exercises yet">Add one below, or log a set from the Exercises tab.</Empty>
      ) : (
        <ol className="space-y-2">
          {order.map((id, i) => {
            const ex = byId.get(id)!
            const sum = summaries.get(id)
            const done = sum?.current ?? []
            return (
              <li key={id} className={`card overflow-hidden ${done.length ? 'border-accent/40' : ''}`}>
                <div className="flex items-stretch">
                  <Link to={`/exercises/${encodeURIComponent(id)}`} className="min-w-0 flex-1 p-3">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold">{ex.name}</span>
                      {done.length > 0 && <span className="text-xs font-semibold text-accent">✓ {done.length}</span>}
                    </div>
                    {done.length > 0 ? (
                      <div className="text-sm tabular-nums">{done.map((s) => formatSet(s, unit, ex.isBodyweight)).join(' · ')}</div>
                    ) : sum?.start ? (
                      <div className="text-sm">
                        <span className="text-muted">Last {sum.last && formatSet(sum.last, unit, ex.isBodyweight)} · </span>
                        <span className="font-semibold text-accent">▶ {formatSet(sum.start, unit, ex.isBodyweight)}</span>
                      </div>
                    ) : (
                      <div className="text-sm text-muted">First time — tap to log</div>
                    )}
                  </Link>
                  <div className="flex flex-col border-l border-line">
                    <button aria-label={`Move ${ex.name} up`} disabled={i === 0} className="grid h-1/2 min-h-8 w-11 place-items-center text-muted disabled:opacity-20" onClick={() => move(i, -1)}>
                      <ChevronIcon dir="up" width={18} height={18} />
                    </button>
                    <button aria-label={`Move ${ex.name} down`} disabled={i === order.length - 1} className="grid h-1/2 min-h-8 w-11 place-items-center text-muted disabled:opacity-20" onClick={() => move(i, 1)}>
                      <ChevronIcon dir="down" width={18} height={18} />
                    </button>
                  </div>
                  <button
                    aria-label={`Remove ${ex.name} from session`}
                    className="grid w-11 place-items-center border-l border-line text-muted"
                    onClick={() => {
                      if (done.length && !confirm(`Remove ${ex.name}? Its ${done.length} logged sets stay saved.`)) return
                      void attempt(() => removeExerciseFromSession(session.id, id))
                    }}
                  >
                    <XIcon width={18} height={18} />
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <div className="mt-3 flex gap-2">
        <button className="btn-ghost flex-1" onClick={() => setAdding(true)}>
          <PlusIcon /> Add exercise
        </button>
        <button className="btn-primary flex-1" onClick={() => setFinishing(true)}>
          Finish
        </button>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add exercise">
        {exercises && (
          <ExercisePicker
            exercises={exercises}
            selected={order}
            onPick={(id) => {
              void attempt(() => addExerciseToSession(session.id, id))
              setAdding(false)
            }}
          />
        )}
      </Sheet>
      {finishing && <FinishSessionSheet open session={session} settings={settings} onClose={() => setFinishing(false)} />}
    </div>
  )
}
