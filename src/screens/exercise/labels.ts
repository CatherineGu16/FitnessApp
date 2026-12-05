import type { ExerciseKind, Unit } from '../../db/types'
import { formatSeconds } from '../../lib/format'
import { HOLD_STEP, type PRKind, type Suggestion } from '../../lib/stats'

export const KIND_LABELS: Record<ExerciseKind, string> = { weight: '', bodyweight: 'Bodyweight', assisted: 'Assisted', time: 'Timed' }

/** What a PR means for this kind of exercise, for the "New PR" toast. */
export const prLabel = (pr: PRKind, kind: ExerciseKind) =>
  pr === 'weight' ? (kind === 'assisted' ? 'Least assistance' : 'Heaviest weight') : kind === 'time' ? 'Longest hold' : 'Most reps'

/** The small line under "Start with": how today's suggestion differs from last time. */
export function startHint(start: Suggestion | undefined, kind: ExerciseKind, step: number, unit: Unit): string {
  if (!start) return 'First time'
  if (start.change === 'up') return kind === 'assisted' ? `−${step} ${unit} assist` : `+${step} ${unit}`
  if (start.change === 'down') return kind === 'assisted' ? `+${step} ${unit} assist` : `−${step} ${unit}`
  if (kind === 'time') return `+${formatSeconds(HOLD_STEP)}`
  return start.weight === 0 && kind !== 'weight' ? 'Beat your last' : 'Same weight'
}
