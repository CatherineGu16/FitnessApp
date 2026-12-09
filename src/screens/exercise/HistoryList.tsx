import { Empty } from '../../components/ui'
import type { ExerciseKind, SetEntry, Unit } from '../../db/types'
import { formatDate, formatSet, formatTime } from '../../lib/format'
import type { WorkoutSets } from '../../lib/workouts'

/** Past workouts (one row each, newest first, dated with a 24-hour start time); tap any set to edit or delete it. */
export function HistoryList({
  workouts,
  kind,
  unit,
  onEdit,
}: {
  workouts: WorkoutSets[]
  kind: ExerciseKind
  unit: Unit
  onEdit: (s: SetEntry) => void
}) {
  return (
    <section className="mb-4">
      <h2 className="mb-2 label text-label">History</h2>
      {workouts.length === 0 ? (
        <Empty title="No history yet">Log your first set above.</Empty>
      ) : (
        <ul className="card overflow-hidden">
          {workouts.map(({ workout, sets: daySets }) => (
            <li key={workout} className="border-b border-line px-3 py-2 last:border-b-0">
              <div className="mb-1 text-sm font-semibold">
                {formatDate(daySets[0].performedAt)} <span className="font-normal text-muted tabular-nums">· {formatTime(daySets[0].performedAt)}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {daySets.map((s) => {
                  const label = formatSet(s, unit, kind)
                  return (
                    <button
                      key={s.entry.id}
                      className="min-h-11 rounded-full bg-surface-2 px-3 text-sm tabular-nums hover:bg-line"
                      aria-label={`Edit ${label} on ${formatDate(s.performedAt)}`}
                      onClick={() => onEdit(s.entry)}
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
