import { TrophyIcon } from '../../components/Icons'
import type { ExerciseKind, Unit } from '../../db/types'
import { formatE1rm, formatSet } from '../../lib/format'
import { kindPolicy } from '../../lib/kind'
import { records, type NormSet } from '../../lib/stats'

/** Personal records, led by weight (heaviest / least assistance / most added), then most reps or longest hold. */
export function RecordsCard({ sets, kind, unit }: { sets: NormSet[]; kind: ExerciseKind; unit: Unit }) {
  if (sets.length === 0) return null
  const recs = records(sets, kind)
  const policy = kindPolicy(kind)
  // Free bodyweight and timed holds have no weight record.
  const weightLabel = policy.weightField === 'required' || (policy.weightField === 'optional' && recs.heaviest) ? policy.recordLabels.weight : null
  const cells = 1 + [policy.recordLabels.e1rm, weightLabel].filter(Boolean).length
  return (
    <section className="card mb-3 p-3">
      <h2 className="mb-2 flex items-center gap-2 label text-gold">
        <TrophyIcon width={16} height={16} /> Personal records
      </h2>
      <dl className={`grid gap-2 text-center ${COLUMNS[cells]}`}>
        {policy.recordLabels.e1rm && (
          <Record
            label={policy.recordLabels.e1rm}
            value={recs.e1rm ? formatE1rm(recs.e1rm.value, unit) : '—'}
            sub={recs.e1rm && formatSet(recs.e1rm.set, unit, kind)}
          />
        )}
        {weightLabel && (
          <Record
            label={weightLabel}
            value={recs.heaviest ? formatSet(recs.heaviest, unit, kind) : '—'}
          />
        )}
        <Record label={policy.recordLabels.reps} value={recs.maxReps ? formatSet(recs.maxReps, unit, kind) : '—'} />
      </dl>
    </section>
  )
}

const COLUMNS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }

function Record({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 p-2">
      <dt className="text-xs font-semibold text-label">{label}</dt>
      <dd className="font-bold tabular-nums">{value}</dd>
      {sub && <dd className="text-xs text-muted tabular-nums">{sub}</dd>}
    </div>
  )
}
