import { lazy, Suspense, useState } from 'react'
import { Segmented } from '../../components/ui'
import type { ExerciseKind, Unit } from '../../db/types'
import { kindPolicy } from '../../lib/kind'
import { metricLabel, progressSeries, type Metric, type NormSet, type ProgressPoint } from '../../lib/stats'

// Recharts is the heaviest dependency and isn't needed to log a set.
const ProgressChart = lazy(() => import('../../components/ProgressChart'))

/** Chart metrics for this exercise that its history has values for (Added e1RM only once weight was added). */
function metricsFor(kind: ExerciseKind, points: ProgressPoint[]): Metric[] {
  const { progressMetrics } = kindPolicy(kind)
  const withValues = progressMetrics.filter((m) => points.some((p) => p[m] !== undefined))
  return withValues.length ? withValues : progressMetrics.slice(0, 1)
}

/** Line chart of one point per day (top weight or reps), record days in gold. */
export function ProgressCard({ sets, kind, unit }: { sets: NormSet[]; kind: ExerciseKind; unit: Unit }) {
  const [metric, setMetric] = useState<Metric>('topWeight')
  if (sets.length === 0) return null
  const points = progressSeries(sets, kind)
  const metrics = metricsFor(kind, points)
  const shown: Metric = metrics.includes(metric) ? metric : metrics[0]
  const charted = points.filter((p) => p[shown] !== undefined).length

  return (
    <section className="card mb-3 p-3" aria-label="Progress">
      <h2 className="mb-2 label text-label">Progress</h2>
      {metrics.length > 1 && points.length >= 2 && (
        <div className="mb-2">
          <Segmented<Metric>
            label="Chart metric"
            value={shown}
            onChange={setMetric}
            options={metrics.map((m) => ({ value: m, label: m === 'maxReps' ? 'Reps' : metricLabel(m, kind) }))}
          />
        </div>
      )}
      {charted < 2 ? (
        <p className="py-6 text-center text-sm text-muted">Log this on two different days to see a trend.</p>
      ) : (
        <Suspense fallback={<div className="h-[220px]" />}>
          <ProgressChart points={points} metric={shown} unit={unit} kind={kind} />
          <p className="mt-1 text-center text-xs text-muted">
            <span className="text-gold">●</span> new record
          </p>
        </Suspense>
      )}
    </section>
  )
}
