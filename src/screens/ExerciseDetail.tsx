import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { EditExerciseSheet } from '../components/EditExerciseSheet'
import { ChevronIcon, EditIcon, StarIcon, TrophyIcon } from '../components/Icons'
import { SetEditorSheet } from '../components/SetEditorSheet'
import { Empty, PageHeader, Stepper } from '../components/ui'
import { db } from '../db/db'
import { logSet, toggleFavorite } from '../db/repo'
import { MOVEMENTS, SUB_GROUP_LABELS } from '../db/taxonomy'
import type { SetEntry } from '../db/types'
import { summarize, useActiveSession, useExercise, useSettings } from '../hooks/data'
import { formatDate, formatSet } from '../lib/format'
import { detectPRs, norm, progressSeries, records, type PRKind } from '../lib/stats'
import { attempt, toast } from '../store/ui'

const ProgressChart = lazy(() => import('../components/ProgressChart'))

const PR_LABELS: Record<PRKind, string> = { weight: 'Heaviest weight', reps: 'Most reps', e1rm: 'Best est. 1RM' }

export function ExerciseDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const ex = useExercise(id)
  const settings = useSettings()
  const active = useActiveSession()
  const rawSets = useLiveQuery(
    async () =>
      (await db.sets.where('[exerciseId+performedAt]').between([id, -Infinity], [id, Infinity]).toArray()).filter((s) => !s.deleted),
    [id],
  )
  const summary = useMemo(
    () => (ex && rawSets ? summarize(ex, rawSets, settings, active?.id) : undefined),
    [ex, rawSets, settings, active?.id],
  )
  const unit = settings.unit
  const step = settings.weightStep[unit]

  const [weight, setWeight] = useState(0)
  const [reps, setReps] = useState(8)
  const [editing, setEditing] = useState<SetEntry | null>(null)
  const [editingExercise, setEditingExercise] = useState(false)
  const [saving, setSaving] = useState(false)

  // Prefill: last set from this session → suggested start → last top set → defaults.
  const prefillKey = `${id}|${unit}|${summary ? 'ready' : 'loading'}`
  useEffect(() => {
    if (!summary) return
    const seed = summary.current.at(-1) ?? summary.start ?? summary.last
    if (seed) {
      setWeight(seed.weight)
      setReps(seed.reps)
    } else {
      setWeight(ex?.isBodyweight ? 0 : unit === 'lb' ? 45 : 20)
      setReps(8)
    }
    // Only re-seed when the exercise or unit changes, not after every logged set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillKey])

  if (ex === undefined || rawSets === undefined || !summary) return <div className="p-4 text-muted">Loading…</div>
  if (ex === null)
    return (
      <div className="p-4">
        <Empty title="Exercise not found">
          <Link to="/" className="text-accent">
            Back to exercises
          </Link>
        </Empty>
      </div>
    )

  const bw = ex.isBodyweight
  const recs = records(summary.all)
  const points = progressSeries(summary.all)
  const currentRaw = rawSets.filter((s) => s.sessionId === active?.id).sort((a, b) => a.performedAt - b.performedAt)

  const onLog = async () => {
    setSaving(true)
    const previous = summary.all
    const set = await attempt(() => logSet({ exerciseId: ex.id, reps, weight, unit }))
    setSaving(false)
    if (!set) return
    navigator.vibrate?.(25)
    const prs = detectPRs(norm(set, unit), previous)
    if (prs.length) {
      navigator.vibrate?.([30, 60, 30])
      toast(`🏆 New PR — ${prs.map((p) => PR_LABELS[p]).join(' · ')}`, 'pr')
    }
  }

  // Past sessions, newest first, excluding the active one.
  const history = groupBySession(rawSets.filter((s) => s.sessionId !== active?.id)).slice(0, 10)

  return (
    <div className="px-4 lg:mx-auto lg:max-w-2xl">
      <PageHeader
        title={ex.name}
        back={
          <button aria-label="Back" className="tap -ml-3 grid place-items-center lg:hidden" onClick={() => navigate(-1)}>
            <ChevronIcon dir="left" />
          </button>
        }
        right={
          <>
            <button
              aria-label={ex.isFavorite ? 'Unpin' : 'Pin'}
              aria-pressed={ex.isFavorite}
              className={`tap grid place-items-center ${ex.isFavorite ? 'text-gold' : 'text-muted'}`}
              onClick={() => void attempt(() => toggleFavorite(ex.id))}
            >
              <StarIcon filled={ex.isFavorite} />
            </button>
            <button aria-label="Edit exercise" className="tap grid place-items-center text-muted" onClick={() => setEditingExercise(true)}>
              <EditIcon />
            </button>
          </>
        }
      />
      <p className="-mt-2 mb-3 text-sm text-muted">
        {SUB_GROUP_LABELS[ex.subGroup]} · {MOVEMENTS.find((m) => m.key === ex.movement)?.label}
        {bw && ' · Bodyweight'}
      </p>

      {/* The at-a-glance card: what to do today. */}
      <section className="card mb-3 grid grid-cols-3 divide-x divide-line text-center">
        <Glance label="Last" value={summary.last ? formatSet(summary.last, unit, bw) : '—'} sub={summary.lastAt ? formatDate(summary.lastAt) : undefined} />
        <Glance label="Best" value={summary.best ? formatSet(summary.best, unit, bw) : '—'} />
        <Glance
          label="Start with"
          value={summary.start ? formatSet(summary.start, unit, bw) : '—'}
          sub={summary.start ? (summary.start.reason === 'weight' ? `+${step} ${unit}` : '+1 rep') : 'First time'}
          accent
        />
      </section>

      <section className="card mb-3 p-3">
        <div className="flex gap-3">
          <Stepper label={bw ? `Added ${unit}` : unit} value={weight} onChange={setWeight} step={step} />
          <Stepper label="Reps" value={reps} onChange={setReps} step={1} min={1} max={1000} integer />
        </div>
        <button className="btn-primary mt-3 min-h-14 w-full text-lg" disabled={saving} onClick={onLog}>
          Log set
        </button>
        {!active && <p className="mt-2 text-center text-xs text-muted">Logging starts a session automatically</p>}
      </section>

      {currentRaw.length > 0 && (
        <section className="mb-3">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">This session</h2>
          <ol className="card overflow-hidden">
            {currentRaw.map((s, i) => (
              <li key={s.id} className="border-b border-line last:border-b-0">
                <button className="flex min-h-12 w-full items-center gap-3 px-3 text-left" onClick={() => setEditing(s)}>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-surface-2 text-sm font-bold">{i + 1}</span>
                  <span className="flex-1 font-semibold tabular-nums">{formatSet(norm(s, unit), unit, bw)}</span>
                  <EditIcon width={18} height={18} className="text-muted" />
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      {summary.all.length > 0 && (
        <section className="card mb-3 p-3">
          <h2 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold">
            <TrophyIcon width={16} height={16} /> Personal records
          </h2>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <Record label="Most reps" value={recs.maxReps ? formatSet(recs.maxReps, unit, bw) : '—'} />
            <Record label="Heaviest" value={recs.heaviest ? formatSet(recs.heaviest, unit, bw) : '—'} />
            <Record label="Est. 1RM" value={recs.bestE1rm ? `${Math.round(recs.bestE1rm.value)} ${unit}` : '—'} />
          </dl>
        </section>
      )}

      {points.length >= 2 && (
        <Link to={`/progress/${encodeURIComponent(ex.id)}`} className="card mb-3 block p-3">
          <div className="mb-1 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted">
            <span>{bw && points.every((p) => p.topWeight === 0) ? 'Reps' : 'Top weight'} trend</span>
            <span className="text-accent normal-case">Details ›</span>
          </div>
          <Suspense fallback={<div className="h-24" />}>
            <ProgressChart points={points.slice(-20)} metric={bw && points.every((p) => p.topWeight === 0) ? 'maxReps' : 'topWeight'} unit={unit} height={96} compact />
          </Suspense>
        </Link>
      )}

      <section className="mb-4">
        <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">History</h2>
        {history.length === 0 ? (
          <Empty title="No history yet">Log your first set above.</Empty>
        ) : (
          <ul className="card overflow-hidden">
            {history.map(({ sessionId, sets }) => (
              <li key={sessionId} className="border-b border-line last:border-b-0">
                <Link to={`/sessions/${sessionId}`} className="block px-3 py-2">
                  <div className="text-sm font-semibold">{formatDate(sets[0].performedAt)}</div>
                  <div className="text-sm text-muted tabular-nums">{sets.map((s) => formatSet(norm(s, unit), unit, bw)).join(' · ')}</div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SetEditorSheet set={editing} settings={settings} isBodyweight={bw} onClose={() => setEditing(null)} />
      <EditExerciseSheet open={editingExercise} exercise={ex} onClose={() => setEditingExercise(false)} />
    </div>
  )
}

function groupBySession(sets: SetEntry[]) {
  const map = new Map<string, SetEntry[]>()
  for (const s of [...sets].sort((a, b) => a.performedAt - b.performedAt)) {
    map.set(s.sessionId, [...(map.get(s.sessionId) ?? []), s])
  }
  return [...map.entries()].map(([sessionId, list]) => ({ sessionId, sets: list })).sort((a, b) => b.sets[0].performedAt - a.sets[0].performedAt)
}

function Glance({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className={`px-2 py-3 ${accent ? 'bg-accent/10' : ''}`}>
      <div className={`text-[11px] font-bold uppercase tracking-wider ${accent ? 'text-accent' : 'text-muted'}`}>{label}</div>
      <div className={`mt-1 font-bold tabular-nums ${accent ? 'text-accent' : ''}`}>{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  )
}

function Record({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-2 p-2">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="font-bold tabular-nums">{value}</dd>
    </div>
  )
}
