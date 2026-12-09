import type { Exercise, ExerciseKind, Unit } from '../db/types'
import type { Metric, PRKind } from './stats'

/**
 * Everything that depends on how an exercise's sets are measured (its kind): which way is better,
 * what the set inputs look like, and what things are called. Ask here instead of branching on `kind`.
 */
export interface KindPolicy {
  /** "Weighted", "Bodyweight"… (the kind picker, merge messages). */
  name: string
  /** What a set is, under the name in the kind picker. */
  hint: string
  /** Shown after the exercise's details; empty for the default kind. */
  badge: string
  /** What a logged weight will mean, for the merge warning. */
  weightMeaning: string
  /** Personal records card; null where the kind has no such record. */
  recordLabels: { weight: string | null; reps: string; e1rm: string | null }
  /** The "New PR" toast. A reps PR beats your reps at that load or harder, not your most reps ever. */
  prLabels: Record<PRKind, string>
  /** What the progress chart can show, in toggle order. */
  progressMetrics: Metric[]
  /** Progress chart. */
  metricLabels: Record<Metric, string>
  /** Label on the weight input. */
  weightFieldLabel: (unit: Unit) => string
  /** A non-zero weight, already rounded for display: "135 lb", "BW+25", "40 lb assist". */
  weightText: (amount: string, unit: Unit) => string
  /** Reps are typed in as a count, or as min:sec for a hold (stored in `reps` as seconds). */
  entry: 'reps' | 'duration'
  /** Whether a set has a weight input, and whether it can be left off. */
  weightField: 'required' | 'optional' | 'none'
  /** Prefill for the very first set of an exercise. */
  firstSetDefaults: (unit: Unit) => { weight: number; reps: number }
  /** Which way a heavier weight moves "better": +1 more is better, −1 less is (assistance), 0 weight doesn't count. */
  loadDirection: 1 | -1 | 0
  /** A set with no weight is your bodyweight ("BW"), rather than an empty load. */
  onBodyweight: boolean
}

const sameUnit = (unit: Unit) => unit

const KIND_POLICY: Record<ExerciseKind, KindPolicy> = {
  weight: {
    name: 'Weighted',
    hint: 'Weight × reps',
    badge: '',
    weightMeaning: 'the weight lifted',
    recordLabels: { weight: 'Heaviest', reps: 'Most reps', e1rm: 'Best e1RM' },
    prLabels: { weight: 'Heaviest weight', reps: 'Most reps at this weight' },
    progressMetrics: ['e1rm'],
    metricLabels: { topWeight: 'Top weight', maxReps: 'Most reps', e1rm: 'Estimated 1RM' },
    weightFieldLabel: sameUnit,
    weightText: (amount, unit) => `${amount} ${unit}`,
    entry: 'reps',
    weightField: 'required',
    firstSetDefaults: (unit) => ({ weight: unit === 'lb' ? 45 : 20, reps: 8 }),
    loadDirection: 1,
    onBodyweight: false,
  },
  bodyweight: {
    name: 'Bodyweight',
    hint: 'Reps; weight optional',
    badge: 'Bodyweight',
    weightMeaning: 'weight added to your bodyweight',
    recordLabels: { weight: 'Most added', reps: 'Most reps', e1rm: null },
    prLabels: { weight: 'Heaviest weight', reps: 'Most reps at this weight' },
    progressMetrics: ['topWeight', 'maxReps'],
    metricLabels: { topWeight: 'Top weight', maxReps: 'Most reps', e1rm: 'Added e1RM' },
    weightFieldLabel: (unit) => `Added ${unit}`,
    weightText: (amount) => `BW+${amount}`,
    entry: 'reps',
    weightField: 'optional',
    firstSetDefaults: () => ({ weight: 0, reps: 8 }),
    loadDirection: 1,
    onBodyweight: true,
  },
  assisted: {
    name: 'Assisted',
    hint: 'Assistance × reps',
    badge: 'Assisted',
    weightMeaning: 'assistance (less is better)',
    recordLabels: { weight: 'Least assist', reps: 'Most reps', e1rm: null },
    prLabels: { weight: 'Least assistance', reps: 'Most reps at this assistance' },
    progressMetrics: ['topWeight', 'maxReps'],
    metricLabels: { topWeight: 'Assistance', maxReps: 'Most reps', e1rm: 'Estimated 1RM' },
    weightFieldLabel: (unit) => `Assist ${unit}`,
    weightText: (amount, unit) => `${amount} ${unit} assist`,
    entry: 'reps',
    weightField: 'required',
    firstSetDefaults: (unit) => ({ weight: unit === 'lb' ? 40 : 20, reps: 8 }),
    loadDirection: -1,
    onBodyweight: true,
  },
  time: {
    name: 'Timed',
    hint: 'Time held (min:sec)',
    badge: 'Timed',
    weightMeaning: 'seconds',
    recordLabels: { weight: null, reps: 'Longest hold', e1rm: null },
    prLabels: { weight: 'Heaviest weight', reps: 'Longest hold' },
    progressMetrics: ['maxReps'],
    metricLabels: { topWeight: 'Top weight', maxReps: 'Longest hold', e1rm: 'Estimated 1RM' },
    weightFieldLabel: sameUnit,
    weightText: (amount, unit) => `${amount} ${unit}`,
    entry: 'duration',
    weightField: 'none',
    firstSetDefaults: () => ({ weight: 0, reps: 30 }),
    loadDirection: 0,
    onBodyweight: false,
  },
}

/** Every kind, in the order the kind picker shows them. */
export const EXERCISE_KINDS = Object.keys(KIND_POLICY) as ExerciseKind[]

export function kindPolicy(kind: ExerciseKind): KindPolicy {
  return KIND_POLICY[kind]
}

/** Whether a set's weight can be a record or PR: any assistance, a real load, never a hold or free bodyweight. */
export function weightCounts(weight: number, kind: ExerciseKind): boolean {
  const direction = kindPolicy(kind).loadDirection
  return direction < 0 || (direction > 0 && weight > 0)
}

export type MergeCheck = { ok: false; reason: string } | { ok: true; warning: string | null }

/**
 * Whether `from`'s sets can move into `into`. A timed set's "reps" are seconds, so holds and counted
 * reps never mix; other kinds can merge, with a warning that the weights take on `into`'s meaning.
 */
export function mergeCheck(from: Pick<Exercise, 'name' | 'kind'>, into: Pick<Exercise, 'name' | 'kind'>): MergeCheck {
  if (from.kind === into.kind) return { ok: true, warning: null }
  const fromPolicy = kindPolicy(from.kind)
  const intoPolicy = kindPolicy(into.kind)
  const intoName = intoPolicy.name.toLowerCase()
  if (fromPolicy.entry !== intoPolicy.entry) {
    return { ok: false, reason: `Can't merge: ${into.name} is ${intoName} and ${from.name} is ${fromPolicy.name.toLowerCase()}.` }
  }
  return { ok: true, warning: `${into.name} is ${intoName}, so the weights you logged will count as ${intoPolicy.weightMeaning}.` }
}
