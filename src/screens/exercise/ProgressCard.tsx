import { lazy, Suspense, useState } from 'react'
import { Segmented } from '../../components/ui'
import type { ExerciseKind, Unit } from '../../db/types'
import { kindPolicy } from '../../lib/kind'
import { metricLabel, progressSeries, type Metric, type NormSet, type ProgressPoint } from '../../lib/stats'

// Recharts is the heaviest dependency and isn't needed to log a set.
const ProgressChart = lazy(() => import('../../components/ProgressChart'))

/** Chart metrics that mean something for this exercise, given its history. */
function metricsFor(kind: ExerciseKind, points: ProgressPoint[]): Metric[] {
  const { progressMetrics, weightField } = kindPolicy(kind)
  // Bodyweight with no added weight ever: a weight line would sit flat at zero.
  const neverAdded = weightField === 'optional' && points.every((p) => p.topWeight === 0)
  return progressMetrics.filter((m) => !(neverAdded && m === 'topWeight'))
}

/** Line chart of one point per day (top weight or reps), record days in gold. */
export function ProgressCard({ sets, kind, unit }: { sets: NormSet[]; kind: ExerciseKind; unit: Unit }) {
  const [metric, setMetric] = useState<Metric>('topWeight')
  if (sets.length === 0) return null
  const points = progressSeries(sets, kind)
  const metrics = metricsFor(kind, points)
  const shown: Metric = metrics.includes(metric) ? metric : metrics[0]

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
      {points.length < 2 ? (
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
