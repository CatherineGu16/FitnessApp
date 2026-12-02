import { Empty } from '../../components/ui'
import type { ExerciseKind, SetEntry, Unit } from '../../db/types'
import { formatDate, formatSet } from '../../lib/format'
import { dayKey, norm } from '../../lib/stats'

/** Past workouts (one row per day, newest first); tap any set to edit or delete it. */
export function HistoryList({ sets, kind, unit, onEdit }: { sets: SetEntry[]; kind: ExerciseKind; unit: Unit; onEdit: (s: SetEntry) => void }) {
  const days = groupByDay(sets)
  return (
    <section className="mb-4">
      <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">History</h2>
      {days.length === 0 ? (
        <Empty title="No history yet">Log your first set above.</Empty>
      ) : (
        <ul className="card overflow-hidden">
          {days.map(({ day, sets: daySets }) => (
            <li key={day} className="border-b border-line px-3 py-2 last:border-b-0">
              <div className="mb-1 text-sm font-semibold">{formatDate(daySets[0].performedAt)}</div>
              <div className="flex flex-wrap gap-2">
                {daySets.map((s) => {
                  const label = formatSet(norm(s, unit), unit, kind)
                  return (
                    <button
                      key={s.id}
                      className="min-h-9 rounded-full bg-surface-2 px-3 text-sm tabular-nums hover:bg-line"
                      aria-label={`Edit ${label} on ${formatDate(s.performedAt)}`}
                      onClick={() => onEdit(s)}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Sets grouped by calendar day, each day in the order performed, newest day first. */
function groupByDay(sets: SetEntry[]) {
  const map = new Map<string, SetEntry[]>()
  for (const s of [...sets].sort((a, b) => a.performedAt - b.performedAt)) {
    const d = dayKey(s.performedAt)
    map.set(d, [...(map.get(d) ?? []), s])
  }
  return [...map.entries()].map(([day, list]) => ({ day, sets: list })).sort((a, b) => b.sets[0].performedAt - a.sets[0].performedAt)
}
