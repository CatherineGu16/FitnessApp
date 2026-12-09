import { NavLink } from 'react-router'
import { EQUIPMENT_LABELS, MUSCLE_SHORT } from '../db/taxonomy'
import type { Exercise, Unit } from '../db/types'
import { formatDaysAgo, formatSet } from '../lib/format'
import type { ExerciseHistory } from '../lib/workouts'

/**
 * One row in the exercise list, built for a glance between sets:
 *   Bench Press  Chest
 *   Last 135 lb × 8 · 3d ago   Best 140 lb × 8   Next 135 lb × 9
 * Best is left out when it's the same as Last; an untried exercise shows its equipment and target instead.
 */
export function ExerciseRow({
  ex,
  summary,
  unit,
  group,
}: {
  ex: Exercise
  summary?: ExerciseHistory
  unit: Unit
  /** General muscle group to show next to the name (omitted when the section heading already says it). */
  group?: string
}) {
  const bw = ex.kind
  const doneNow = summary?.current.length ?? 0
  const last = summary?.last && formatSet(summary.last, unit, bw)
  const best = summary?.best && formatSet(summary.best, unit, bw)
  // The same Next as the exercise's own screen: the next set mid-workout, else the suggestion.
  const next = doneNow > 0 ? summary?.next : summary?.start
  const target = ex.muscles.target[0]
  return (
    <div className="flex items-center gap-1 border-b border-line last:border-b-0">
      {/* The open exercise's row is highlighted (seen beside the panel on desktop). */}
      <NavLink
        to={`/exercises/${encodeURIComponent(ex.id)}`}
        className={({ isActive }) =>
          `flex min-h-16 min-w-0 flex-1 flex-col justify-center py-2 pr-3 pl-3 transition-colors hover:bg-surface-2 ${isActive ? 'bg-accent/10 shadow-[inset_3px_0_0_var(--accent)]' : ''}`
        }
      >
        <div className="flex items-center gap-2">
          <span className="truncate font-semibold">{ex.name}</span>
          {group && <span className="shrink-0 text-xs text-muted">{group}</span>}
          {doneNow > 0 && (
            <span className="shrink-0 rounded-full bg-accent/15 px-2 text-xs font-semibold text-accent">
              {doneNow} {doneNow === 1 ? 'set' : 'sets'} now
            </span>
          )}
        </div>
        {summary?.best ? (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm">
            {last && (
              <span className="text-muted">
                Last <span className="text-fg">{last}</span>
                {summary.lastAt && ` · ${formatDaysAgo(summary.lastAt)}`}
              </span>
            )}
            {best !== last && (
              <span className="text-muted">
                Best <span className="text-fg">{best}</span>
              </span>
            )}
            {next && <span className="font-semibold text-accent">Next {formatSet(next, unit, bw)}</span>}
          </div>
        ) : (
          <div className="mt-0.5 text-sm text-muted">
            {[EQUIPMENT_LABELS[ex.equipment], target && MUSCLE_SHORT[target]].filter(Boolean).join(' · ')}
          </div>
        )}
      </NavLink>
    </div>
  )
}
