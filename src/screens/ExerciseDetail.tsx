import { useLiveQuery } from 'dexie-react-hooks'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { EditExerciseSheet } from '../components/EditExerciseSheet'
import { EditIcon, StarIcon, TrophyIcon, XIcon } from '../components/Icons'
import { SetEditorSheet } from '../components/SetEditorSheet'
import { SetInputs } from '../components/SetInputs'
import { Empty, PageHeader, Segmented } from '../components/ui'
import { db } from '../db/db'
import { logSet, toggleFavorite } from '../db/repo'
import { EQUIPMENT_LABELS, MOVEMENTS, MUSCLE_LABELS, SUB_GROUP_LABELS } from '../db/taxonomy'
import type { ExerciseKind, SetEntry } from '../db/types'
import { nextSetDefaults, summarize, useExercise, useSettings, useToday } from '../hooks/data'
import { useCloseExercise } from '../hooks/navigation'
import { formatDate, formatSet } from '../lib/format'
import { dayKey, detectPRs, HOLD_STEP, metricLabel, norm, progressSeries, records, type Metric, type PRKind, type ProgressPoint } from '../lib/stats'
import { attempt, toast } from '../store/ui'

const ProgressChart = lazy(() => import('../components/ProgressChart'))

const prLabel = (pr: PRKind, kind: ExerciseKind) =>
  pr === 'weight' ? (kind === 'assisted' ? 'Least assistance' : 'Heaviest weight') : kind === 'time' ? 'Longest hold' : 'Most reps'

const KIND_LABELS: Record<ExerciseKind, string> = { weight: '', bodyweight: 'Bodyweight', assisted: 'Assisted', time: 'Timed' }

/** Chart metrics that mean something for this exercise. */
function metricsFor(kind: ExerciseKind, points: ProgressPoint[]): Metric[] {
  if (kind === 'time') return ['maxReps']
  if (kind === 'assisted') return ['topWeight', 'maxReps']
  if (kind === 'bodyweight' && points.every((p) => p.topWeight === 0)) return ['maxReps']
  return ['topWeight', 'maxReps']
}

/** One exercise: log sets, records, progress chart and history. Shown in a flyout over the home list. */
export function ExerciseDetail() {
  const { id = '' } = useParams()
  const close = useCloseExercise()
  const ex = useExercise(id)
  const settings = useSettings()
  const today = useToday()
  const rawSets = useLiveQuery(
    async () =>
      (await db.sets.where('[exerciseId+performedAt]').between([id, -Infinity], [id, Infinity]).toArray()).filter((s) => !s.deleted),
    [id],
  )
  const summary = useMemo(
    () => (ex && rawSets ? summarize(ex, rawSets, settings, today) : undefined),
    [ex, rawSets, settings, today],
  )
  const unit = settings.unit
  const step = settings.weightStep[unit]

  const [weight, setWeight] = useState(0)
  const [reps, setReps] = useState(8)
  const [editing, setEditing] = useState<SetEntry | null>(null)
  const [editingExercise, setEditingExercise] = useState(false)
  const [saving, setSaving] = useState(false)
  const [metric, setMetric] = useState<Metric>('topWeight')
  // Day the next set is logged for ("YYYY-MM-DD"); null = today. For importing sets done elsewhere.
  const [logDay, setLogDay] = useState<string | null>(null)

  // Prefill by copying your last set (today, else your last workout).
  const prefillKey = `${id}|${unit}|${summary ? 'ready' : 'loading'}`
  useEffect(() => {
    if (!summary) return
    const seed = nextSetDefaults(summary, ex?.kind ?? 'weight', unit)
    setWeight(seed.weight)
    setReps(seed.reps)
    // Only re-seed when the exercise or unit changes, not after every logged set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillKey])

  if (ex === undefined || rawSets === undefined || !summary) return <div className="p-4 text-muted">Loading…</div>
  if (ex === null)
    return (
      <div className="p-4">
        <Empty title="Exercise not found">
          <button className="text-accent" onClick={close}>
            Back to exercises
          </button>
        </Empty>
      </div>
    )

  const kind = ex.kind
  const recs = records(summary.all, kind)
  const points = progressSeries(summary.all, kind)
  const metrics = metricsFor(kind, points)
  // Free bodyweight and timed holds have no weight record; everything else leads with it.
  const showHeaviest = kind === 'weight' || kind === 'assisted' || (kind === 'bodyweight' && !!recs.heaviest)
  const chartMetric: Metric = metrics.includes(metric) ? metric : metrics[0]
  const startSub = !summary.start
    ? 'First time'
    : summary.start.change === 'up'
      ? kind === 'assisted'
        ? `−${step} ${unit} assist`
        : `+${step} ${unit}`
      : summary.start.change === 'down'
        ? kind === 'assisted'
          ? `+${step} ${unit} assist`
          : `−${step} ${unit}`
        : kind === 'time'
          ? `+${HOLD_STEP}s`
          : summary.start.weight === 0 && kind !== 'weight'
            ? 'Beat your last'
            : 'Same weight'
  const todayRaw = rawSets.filter((s) => dayKey(s.performedAt) === today).sort((a, b) => a.performedAt - b.performedAt)

  const backdating = logDay !== null && logDay !== today
  const onLog = async () => {
    setSaving(true)
    const previous = summary.all
    const performedAt = backdating ? onDay(logDay, Date.now()) : undefined
    const set = await attempt(() => logSet({ exerciseId: ex.id, reps, weight, unit, performedAt }))
    setSaving(false)
    if (!set) return
    navigator.vibrate?.(25)
    // An imported set isn't a new PR "today"; it just lands in history.
    if (backdating) return toast(`Logged for ${formatDate(set.performedAt)}`)
    const prs = detectPRs(norm(set, unit), previous, kind)
    if (prs.length) {
      navigator.vibrate?.([30, 60, 30])
      toast(`🏆 New PR — ${prs.map((p) => prLabel(p, kind)).join(' · ')}`, 'pr')
    }
  }

  // Past workouts, newest first, excluding today.
  const history = groupByDay(rawSets.filter((s) => dayKey(s.performedAt) !== today))

  return (
    <div>
      <PageHeader
        title={ex.name}
        back={
          <button aria-label="Close" className="tap -ml-3 grid place-items-center rounded-full hover:bg-surface-2" onClick={close}>
            <XIcon />
          </button>
        }
        right={
          <>
            <button
              aria-label={ex.isFavorite ? 'Unpin' : 'Pin'}
              aria-pressed={ex.isFavorite}
              className={`tap grid place-items-center rounded-full hover:bg-surface-2 ${ex.isFavorite ? 'text-gold' : 'text-muted hover:text-fg'}`}
              onClick={() => void attempt(() => toggleFavorite(ex.id))}
            >
              <StarIcon filled={ex.isFavorite} />
            </button>
            <button aria-label="Edit exercise" className="tap grid place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg" onClick={() => setEditingExercise(true)}>
              <EditIcon />
            </button>
          </>
        }
      />
      <section aria-label="Muscles" className="-mt-2 mb-3 space-y-0.5 text-sm">
        <p className="text-muted">
          {SUB_GROUP_LABELS[ex.subGroup]} · {EQUIPMENT_LABELS[ex.equipment]} · {MOVEMENTS.find((m) => m.key === ex.movement)?.label}
          {KIND_LABELS[kind] && ` · ${KIND_LABELS[kind]}`}
        </p>
        {ex.muscles.target.length > 0 && (
          <p>
            <span className="text-muted">Target: </span>
            <span className="font-semibold">{ex.muscles.target.map((m) => MUSCLE_LABELS[m]).join(' · ')}</span>
          </p>
        )}
        {ex.muscles.secondary.length > 0 && (
          <p>
            <span className="text-muted">Also works: </span>
            {ex.muscles.secondary.map((m) => MUSCLE_LABELS[m]).join(' · ')}
          </p>
        )}
      </section>

      {/* The at-a-glance card: what to do today. */}
      <section className="card mb-3 grid grid-cols-3 divide-x divide-line text-center">
        <Glance label="Last" value={summary.last ? formatSet(summary.last, unit, kind) : '—'} sub={summary.lastAt ? formatDate(summary.lastAt) : undefined} />
        <Glance label="Best" value={summary.best ? formatSet(summary.best, unit, kind) : '—'} />
        <Glance label="Start with" value={summary.start ? formatSet(summary.start, unit, kind) : '—'} sub={startSub} accent />
      </section>

      <section className="card mb-3 p-3">
        <SetInputs kind={kind} unit={unit} step={step} weight={weight} reps={reps} onWeight={setWeight} onReps={setReps} />
        <div className="mt-3 flex min-h-10 items-center justify-between gap-2 text-sm">
          <label className="flex items-center gap-2 text-muted">
            Date
            <input
              type="date"
              aria-label="Date"
              className="rounded-lg border border-line bg-surface-2 px-2 py-1 text-fg hover:bg-line"
              value={logDay ?? today}
              max={today}
              onChange={(e) => setLogDay(e.target.value || null)}
            />
          </label>
          {backdating && (
            <button className="font-semibold text-accent hover:underline" onClick={() => setLogDay(null)}>
              Back to today
            </button>
          )}
        </div>
        <button className="btn-primary mt-2 min-h-14 w-full text-lg" disabled={saving} onClick={onLog}>
          {backdating ? `Log set for ${formatDate(onDay(logDay, Date.now()))}` : 'Log set'}
        </button>
      </section>

      {todayRaw.length > 0 && (
        <section className="mb-3">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Today</h2>
          <ol className="card overflow-hidden">
            {todayRaw.map((s, i) => (
              <li key={s.id} className="border-b border-line last:border-b-0">
                <button className="flex min-h-12 w-full items-center gap-3 px-3 text-left hover:bg-surface-2" onClick={() => setEditing(s)}>
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-surface-2 text-sm font-bold">{i + 1}</span>
                  <span className="flex-1 font-semibold tabular-nums">{formatSet(norm(s, unit), unit, kind)}</span>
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
          <dl className={`grid gap-2 text-center ${showHeaviest ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {showHeaviest && (
              <Record
                label={kind === 'assisted' ? 'Least assist' : kind === 'bodyweight' ? 'Most added' : 'Heaviest'}
                value={recs.heaviest ? formatSet(recs.heaviest, unit, kind) : '—'}
              />
            )}
            <Record label={kind === 'time' ? 'Longest hold' : 'Most reps'} value={recs.maxReps ? formatSet(recs.maxReps, unit, kind) : '—'} />
          </dl>
        </section>
      )}

      {summary.all.length > 0 && (
        <section className="card mb-3 p-3" aria-label="Progress">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Progress</h2>
          {metrics.length > 1 && points.length >= 2 && (
            <div className="mb-2">
              <Segmented<Metric>
                label="Chart metric"
                value={chartMetric}
                onChange={setMetric}
                options={metrics.map((m) => ({ value: m, label: m === 'maxReps' ? 'Reps' : metricLabel(m, kind) }))}
              />
            </div>
          )}
          {points.length < 2 ? (
            <p className="py-6 text-center text-sm text-muted">Log this on two different days to see a trend.</p>
          ) : (
            <Suspense fallback={<div className="h-[220px]" />}>
              <ProgressChart points={points} metric={chartMetric} unit={unit} kind={kind} />
              <p className="mt-1 text-center text-xs text-muted">
                <span className="text-gold">●</span> new record
              </p>
            </Suspense>
          )}
        </section>
      )}

      <section className="mb-4">
        <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">History</h2>
        {history.length === 0 ? (
          <Empty title="No history yet">Log your first set above.</Empty>
        ) : (
          <ul className="card overflow-hidden">
            {history.map(({ day, sets }) => (
              <li key={day} className="border-b border-line px-3 py-2 last:border-b-0">
                <div className="mb-1 text-sm font-semibold">{formatDate(sets[0].performedAt)}</div>
                <div className="flex flex-wrap gap-2">
                  {sets.map((s) => (
                    <button
                      key={s.id}
                      className="min-h-9 rounded-full bg-surface-2 px-3 text-sm tabular-nums hover:bg-line"
                      aria-label={`Edit ${formatSet(norm(s, unit), unit, kind)} on ${formatDate(s.performedAt)}`}
                      onClick={() => setEditing(s)}
                    >
                      {formatSet(norm(s, unit), unit, kind)}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SetEditorSheet set={editing} settings={settings} kind={kind} onClose={() => setEditing(null)} />
      <EditExerciseSheet open={editingExercise} exercise={ex} onClose={() => setEditingExercise(false)} />
    </div>
  )
}

/** A time on calendar day `day` ("YYYY-MM-DD"), at `now`'s time of day so sets logged in a row stay in order. */
function onDay(day: string, now: number): number {
  const [y, m, d] = day.split('-').map(Number)
  const t = new Date(now)
  t.setFullYear(y, m - 1, d)
  return t.getTime()
}

function groupByDay(sets: SetEntry[]) {
  const map = new Map<string, SetEntry[]>()
  for (const s of [...sets].sort((a, b) => a.performedAt - b.performedAt)) {
    const d = dayKey(s.performedAt)
    map.set(d, [...(map.get(d) ?? []), s])
  }
  return [...map.entries()].map(([day, list]) => ({ day, sets: list })).sort((a, b) => b.sets[0].performedAt - a.sets[0].performedAt)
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
