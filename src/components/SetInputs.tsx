import { useState } from 'react'
import type { ExerciseKind, Unit } from '../db/types'
import { HOLD_STEP } from '../lib/stats'
import { Stepper } from './ui'

/**
 * The inputs for one set, shaped by how the exercise is measured:
 *   weight      → weight + reps
 *   bodyweight  → reps, with "+ Add weight" for weighted variations
 *   assisted    → assistance + reps
 *   time        → seconds (stored in `reps`)
 */
export function SetInputs({
  kind,
  unit,
  step,
  weight,
  reps,
  onWeight,
  onReps,
}: {
  kind: ExerciseKind
  unit: Unit
  step: number
  weight: number
  reps: number
  onWeight: (v: number) => void
  onReps: (v: number) => void
}) {
  const [addingWeight, setAddingWeight] = useState(false)

  if (kind === 'time') return <Stepper label="Seconds" value={reps} onChange={onReps} step={HOLD_STEP} min={1} max={1000} integer />

  const repsStepper = <Stepper label="Reps" value={reps} onChange={onReps} step={1} min={1} max={1000} integer />
  // A prefilled weighted set must stay visible, so a non-zero weight always shows the field.
  const showWeight = kind !== 'bodyweight' || addingWeight || weight > 0
  const weightLabel = kind === 'bodyweight' ? `Added ${unit}` : kind === 'assisted' ? `Assist ${unit}` : unit

  return (
    <div>
      <div className="flex gap-3">
        {showWeight && <Stepper label={weightLabel} value={weight} onChange={onWeight} step={step} />}
        {repsStepper}
      </div>
      {kind === 'bodyweight' && (
        <button
          className="mt-2 min-h-11 text-sm font-semibold text-accent hover:underline"
          onClick={() => {
            if (showWeight) onWeight(0)
            setAddingWeight(!showWeight)
          }}
        >
          {showWeight ? 'Remove added weight' : '+ Add weight'}
        </button>
      )}
    </div>
  )
}
