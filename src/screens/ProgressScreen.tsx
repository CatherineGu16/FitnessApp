import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ExercisePicker } from '../components/ExercisePicker'
import { ChevronIcon, TrophyIcon } from '../components/Icons'
import { Empty, PageHeader, Segmented, Sheet } from '../components/ui'
import { useAllSets, useExercises, useNow, useSettings } from '../hooks/data'
import { formatDate, formatSet } from '../lib/format'
import { detectPRs, norm, progressSeries, type Metric, type NormSet } from '../lib/stats'

const ProgressChart = lazy(() => import('../components/ProgressChart'))

type Range = '4w' | '3m' | '1y' | 'all'
const RANGE_MS: Record<Range, number> = { '4w': 28 * 864e5, '3m': 91 * 864e5, '1y': 365 * 864e5, all: Infinity }

export function ProgressScreen() {
  const { id } = useParams()
  const navigate = useNavigate()
  const exercises = useExercises()
  const sets = useAllSets()
  const settings = useSettings()
  const [metric, setMetric] = useState<Metric>('topWeight')
  const [range, setRange] = useState<Range>('3m')
  const [picking, setPicking] = useState(false)
  const now = useNow(60_000)

  const withData = useMemo(() => {
    const done = new Set((sets ?? []).map((s) => s.exerciseId))
    return (exercises ?? []).filter((e) => done.has(e.id))
  }, [exercises, sets])
  // Default to the most recently trained exercise.
  const selectedId = id ?? (sets?.length ? sets[sets.length - 1].exerciseId : undefined)
  const ex = exercises?.find((e) => e.id === selectedId)
  const unit = settings.unit

  const exSets = useMemo(() => (sets ?? []).filter((s) => s.exerciseId === selectedId).map((s) => norm(s, unit)), [sets, selectedId, unit])
  const points = useMemo(() => {
    const cutoff = now - RANGE_MS[range]
    return progressSeries(exSets).filter((p) => p.date >= cutoff)
  }, [exSets, range, now])
  const prTimeline = useMemo(() => {
    const out: { set: NormSet; kinds: string[] }[] = []
    exSets.forEach((s, i) => {
      const k = detectPRs(s, exSets.slice(0, i))
      if (k.length) out.push({ set: s, kinds: k })
    })
    return out.reverse().slice(0, 15)
  }, [exSets])

  if (!exercises || !sets) return <div className="p-4 text-muted">Loading…</div>

  const bwOnly = !!ex?.isBodyweight && exSets.every((s) => s.weight === 0)
  const effectiveMetric: Metric = bwOnly ? 'maxReps' : metric

  return (
    <div className="px-4 lg:mx-auto lg:max-w-3xl">
      <PageHeader title="Progress" />
      {withData.length === 0 ? (
        <Empty title="No data yet">Log some sets and your progress charts will show up here.</Empty>
      ) : (
        <>
          <button className="card mb-3 flex min-h-14 w-full items-center gap-2 px-3 text-left" onClick={() => setPicking(true)}>
            <span className="flex-1">
              <span className="block text-xs text-muted">Exercise</span>
              <span className="font-semibold">{ex?.name ?? 'Choose an exercise'}</span>
            </span>
            <ChevronIcon dir="down" className="text-muted" />
          </button>

          {ex && (
            <>
              <div className="mb-2 space-y-2">
                {!bwOnly && (
                  <Segmented<Metric>
                    label="Metric"
                    value={metric}
                    onChange={setMetric}
                    options={[
                      { value: 'topWeight', label: 'Top weight' },
                      { value: 'maxReps', label: 'Reps' },
                      { value: 'e1rm', label: 'Est. 1RM' },
                    ]}
                  />
                )}
                <Segmented<Range>
                  label="Range"
                  value={range}
                  onChange={setRange}
                  options={[
                    { value: '4w', label: '4W' },
                    { value: '3m', label: '3M' },
                    { value: '1y', label: '1Y' },
                    { value: 'all', label: 'All' },
                  ]}
                />
              </div>
              <section className="card mb-3 p-2">
                {points.length < 2 ? (
                  <p className="p-6 text-center text-sm text-muted">Need at least two sessions in this range to draw a trend.</p>
                ) : (
                  <Suspense fallback={<div className="h-[260px]" />}>
                    <ProgressChart points={points} metric={effectiveMetric} unit={unit} height={260} />
                  </Suspense>
                )}
              </section>

              <h2 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold">
                <TrophyIcon width={16} height={16} /> PR timeline
              </h2>
              {prTimeline.length === 0 ? (
                <Empty title="No PRs yet">Beat your previous best and it'll show up here.</Empty>
              ) : (
                <ul className="card mb-4 overflow-hidden">
                  {prTimeline.map(({ set, kinds }) => (
                    <li key={set.performedAt} className="flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0">
                      <span className="flex-1">
                        <span className="block font-semibold tabular-nums">{formatSet(set, unit, ex.isBodyweight)}</span>
                        <span className="text-xs text-muted">{kinds.map((k) => ({ weight: 'Heaviest', reps: 'Most reps', e1rm: 'Est. 1RM' })[k]).join(' · ')}</span>
                      </span>
                      <Link to={`/sessions/${set.sessionId}`} className="text-sm text-muted">
                        {formatDate(set.performedAt)}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
      <Sheet open={picking} onClose={() => setPicking(false)} title="Choose exercise">
        <ExercisePicker
          exercises={withData}
          selected={selectedId ? [selectedId] : []}
          onPick={(pick) => {
            setPicking(false)
            navigate(`/progress/${encodeURIComponent(pick)}`, { replace: true })
          }}
        />
      </Sheet>
    </div>
  )
}
