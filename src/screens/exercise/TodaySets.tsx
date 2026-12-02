import { EditIcon } from '../../components/Icons'
import type { ExerciseKind, SetEntry, Unit } from '../../db/types'
import { formatSet } from '../../lib/format'
import { norm } from '../../lib/stats'

/** Sets logged today, numbered in order; tap one to edit or delete it. */
export function TodaySets({ sets, kind, unit, onEdit }: { sets: SetEntry[]; kind: ExerciseKind; unit: Unit; onEdit: (s: SetEntry) => void }) {
  if (sets.length === 0) return null
  return (
    <section className="mb-3">
      <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">Today</h2>
      <ol className="card overflow-hidden">
        {sets.map((s, i) => (
          <li key={s.id} className="border-b border-line last:border-b-0">
            <button className="flex min-h-12 w-full items-center gap-3 px-3 text-left hover:bg-surface-2" onClick={() => onEdit(s)}>
              <span className="grid h-7 w-7 place-items-center rounded-full bg-surface-2 text-sm font-bold">{i + 1}</span>
              <span className="flex-1 font-semibold tabular-nums">{formatSet(norm(s, unit), unit, kind)}</span>
              <EditIcon width={18} height={18} className="text-muted" />
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}
