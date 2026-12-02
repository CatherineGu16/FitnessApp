import { TrophyIcon } from '../../components/Icons'
import type { ExerciseKind, Unit } from '../../db/types'
import { formatSet } from '../../lib/format'
import { records, type NormSet } from '../../lib/stats'

/** Personal records, led by weight (heaviest / least assistance / most added), then most reps or longest hold. */
export function RecordsCard({ sets, kind, unit }: { sets: NormSet[]; kind: ExerciseKind; unit: Unit }) {
  if (sets.length === 0) return null
  const recs = records(sets, kind)
  // Free bodyweight and timed holds have no weight record.
  const showHeaviest = kind === 'weight' || kind === 'assisted' || (kind === 'bodyweight' && !!recs.heaviest)
  return (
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
