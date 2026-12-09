import { EQUIPMENT_LABELS, MOVEMENTS, MUSCLE_LABELS, SUB_GROUP_LABELS } from '../../db/taxonomy'
import type { Exercise } from '../../db/types'
import { kindPolicy } from '../../lib/kind'

/** One line under the title: general group, equipment, movement and kind. */
export function ExerciseInfo({ ex }: { ex: Exercise }) {
  const { badge } = kindPolicy(ex.kind)
  return (
    <p className="-mt-2 mb-3 text-sm text-muted">
      {SUB_GROUP_LABELS[ex.subGroup]} · {EQUIPMENT_LABELS[ex.equipment]} · {MOVEMENTS.find((m) => m.key === ex.movement)?.label}
      {badge && ` · ${badge}`}
    </p>
  )
}

/** The target and also-works muscles, at the bottom: rarely needed mid-workout. */
export function AboutExercise({ ex }: { ex: Exercise }) {
  const { target, secondary } = ex.muscles
  if (target.length === 0 && secondary.length === 0) return null
  return (
    <section aria-label="About this exercise" className="mb-4 text-sm">
      <h2 className="mb-2 label text-label">About this exercise</h2>
      <div className="card space-y-1 p-3">
        {target.length > 0 && (
          <p>
            <span className="text-muted">Target: </span>
            <span className="font-semibold">{target.map((m) => MUSCLE_LABELS[m]).join(' · ')}</span>
          </p>
        )}
        {secondary.length > 0 && (
          <p>
            <span className="text-muted">Also works: </span>
            {secondary.map((m) => MUSCLE_LABELS[m]).join(' · ')}
          </p>
        )}
      </div>
    </section>
  )
}
