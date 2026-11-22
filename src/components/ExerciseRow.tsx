import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Exercise, Unit } from '../db/types'
import type { ExerciseSummary } from '../hooks/data'
import { formatSet } from '../lib/format'
import { StarIcon } from './Icons'

/**
 * One row in the exercise list, built for a glance between sets:
 *   Bench Press                              ★
 *   Last 135 lb × 8 · Best 140 lb × 8   ▶ 135 × 9
 */
export function ExerciseRow({
  ex,
  summary,
  unit,
  onToggleFavorite,
  active,
  handle,
}: {
  ex: Exercise
  summary?: ExerciseSummary
  unit: Unit
  onToggleFavorite?: () => void
  active?: boolean
  handle?: ReactNode
}) {
  const bw = ex.isBodyweight
  const doneNow = summary?.current.length ?? 0
  return (
    <div className={`flex items-center gap-1 border-b border-line last:border-b-0 ${active ? 'bg-surface-2' : ''}`}>
      {handle}
      <Link to={`/exercises/${encodeURIComponent(ex.id)}`} className="flex min-h-16 min-w-0 flex-1 flex-col justify-center py-2 pl-3">
        <div className="flex items-center gap-2">
          <span className="truncate font-semibold">{ex.name}</span>
          {doneNow > 0 && (
            <span className="shrink-0 rounded-full bg-accent/15 px-2 text-xs font-semibold text-accent">
              {doneNow} {doneNow === 1 ? 'set' : 'sets'} today
            </span>
          )}
        </div>
        {summary?.last ? (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm">
            <span className="text-muted">
              Last <span className="text-fg">{formatSet(summary.last, unit, bw)}</span>
            </span>
            {summary.best && (
              <span className="text-muted">
                Best <span className="text-fg">{formatSet(summary.best, unit, bw)}</span>
              </span>
            )}
            {summary.start && (
              <span className="font-semibold text-accent">
                ▶ {formatSet(summary.start, unit, bw)}
              </span>
            )}
          </div>
        ) : (
          <div className="mt-0.5 text-sm text-muted">No sets yet</div>
        )}
      </Link>
      {onToggleFavorite && (
        <button
          aria-label={ex.isFavorite ? `Unpin ${ex.name}` : `Pin ${ex.name}`}
          aria-pressed={ex.isFavorite}
          onClick={onToggleFavorite}
          className={`tap grid place-items-center ${ex.isFavorite ? 'text-gold' : 'text-muted/50'}`}
        >
          <StarIcon filled={ex.isFavorite} width={20} height={20} />
        </button>
      )}
    </div>
  )
}
