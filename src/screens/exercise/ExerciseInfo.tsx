import { EQUIPMENT_LABELS, MOVEMENTS, MUSCLE_LABELS, SUB_GROUP_LABELS } from '../../db/taxonomy'
import type { Exercise } from '../../db/types'
import { kindPolicy } from '../../lib/kind'

/** General group, equipment and movement, then the specific target and also-works muscles. */
export function ExerciseInfo({ ex }: { ex: Exercise }) {
  const { badge } = kindPolicy(ex.kind)
  return (
    <section aria-label="Muscles" className="-mt-2 mb-3 space-y-0.5 text-sm">
      <p className="text-muted">
        {SUB_GROUP_LABELS[ex.subGroup]} · {EQUIPMENT_LABELS[ex.equipment]} · {MOVEMENTS.find((m) => m.key === ex.movement)?.label}
        {badge && ` · ${badge}`}
      </p>
      {ex.muscles.target.length > 0 && (
        <p>
          <span className="text-muted">Target: </span>
          <span className="font-semibold">{ex.muscles.target.map((m) => MUSCLE_LABELS[m]).join(' · ')}</span>
        </p>
      )}
      {ex.muscles.secondary.length > 0 && (
        <p>
          <span className="text-muted">Also works: </span>
          {ex.muscles.secondary.map((m) => MUSCLE_LABELS[m]).join(' · ')}
        </p>
      )}
    </section>
  )
}
