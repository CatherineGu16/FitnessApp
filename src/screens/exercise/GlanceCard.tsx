import type { ExerciseKind, Unit } from '../../db/types'
import type { ExerciseSummary } from '../../hooks/data'
import { formatDate, formatSet } from '../../lib/format'
import { startHint } from './labels'

/** The at-a-glance card: last time, all-time best, and what to do today. */
export function GlanceCard({ summary, kind, unit, step }: { summary: ExerciseSummary; kind: ExerciseKind; unit: Unit; step: number }) {
  return (
    <section className="card mb-3 grid grid-cols-3 divide-x divide-line text-center">
      <Glance label="Last" value={summary.last ? formatSet(summary.last, unit, kind) : '—'} sub={summary.lastAt ? formatDate(summary.lastAt) : undefined} />
      <Glance label="Best" value={summary.best ? formatSet(summary.best, unit, kind) : '—'} />
      <Glance
        label="Start with"
        value={summary.start ? formatSet(summary.start, unit, kind) : '—'}
        sub={startHint(summary.start, kind, step, unit)}
        accent
      />
    </section>
  )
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
