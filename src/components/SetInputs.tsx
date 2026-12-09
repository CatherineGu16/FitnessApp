import { useState } from 'react'
import type { ExerciseKind, Unit } from '../db/types'
import { kindPolicy } from '../lib/kind'
import { HOLD_STEP } from '../lib/stats'
import { DurationStepper, Stepper } from './ui'

/**
 * The inputs for one set, shaped by how the exercise is measured:
 *   weight      → weight + reps
 *   bodyweight  → reps, with "+ Add weight" for weighted variations
 *   assisted    → assistance + reps
 *   time        → min : sec (stored in `reps` as seconds)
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

  const policy = kindPolicy(kind)
  if (policy.entry === 'duration') return <DurationStepper value={reps} onChange={onReps} step={HOLD_STEP} />

  const repsStepper = <Stepper label="Reps" value={reps} onChange={onReps} step={1} min={1} max={1000} integer />
  // A prefilled weighted set must stay visible, so a non-zero weight always shows the field.
  const isWeightOptional = policy.weightField === 'optional'
  const showWeight = !isWeightOptional || addingWeight || weight > 0

  return (
    <div>
      <div className="flex gap-3">
        {showWeight && <Stepper label={policy.weightFieldLabel(unit)} value={weight} onChange={onWeight} step={step} />}
        {repsStepper}
      </div>
      {isWeightOptional && (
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
