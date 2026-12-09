import type { ExerciseKind, Unit } from '../../db/types'
import { formatDate, formatSet, formatSetList, startHint } from '../../lib/format'
import type { ExerciseHistory } from '../../lib/workouts'

/** The at-a-glance card for deciding what to lift: every set of the last workout, and what to do today. Bests live on the records card. */
export function GlanceCard({ summary, kind, unit, step, repCeiling }: { summary: ExerciseHistory; kind: ExerciseKind; unit: Unit; step: number; repCeiling: number }) {
  return (
    <section className="card mb-3 grid grid-cols-2 divide-x divide-line text-center">
      <Glance
        label="Last"
        value={summary.lastSets.length ? formatSetList(summary.lastSets, unit, kind) : '—'}
        sub={summary.lastAt ? formatDate(summary.lastAt) : undefined}
      />
      <Glance
        label="Start with"
        value={summary.start ? formatSet(summary.start, unit, kind) : '—'}
        sub={startHint(summary.start, kind, { unit, step, repCeiling })}
        accent
      />
    </section>
  )
}

function Glance({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className={`px-2 py-3 ${accent ? 'bg-accent/10' : ''}`}>
      <div className={`label ${accent ? 'text-accent' : 'text-label'}`}>{label}</div>
      <div className={`mt-1 font-bold tabular-nums ${accent ? 'text-accent' : ''}`}>{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  )
}
