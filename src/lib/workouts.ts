import type { Exercise, ExerciseKind, SetEntry, Settings, Unit } from '../db/types'
import { kindPolicy } from './kind'
import {
  BIG_JUMP_EXTRA_REPS,
  detectPRs,
  displaySet,
  isBigJump,
  lastWorkoutSets,
  load,
  norm,
  repRange,
  suggestStart,
  topSet,
  WORKOUT_GAP,
  type NormSet,
  type PRKind,
  type Suggestion,
} from './stats'

/** A set in the display unit and its workout, with the stored row it came from (for editing). */
export interface HistorySet extends NormSet {
  entry: SetEntry
}

export interface Workouts {
  /** When each workout started, oldest first (see workoutStarts). */
  starts: number[]
  /** Start of the current workout, or null between workouts. */
  current: number | null
}

export interface WorkoutSets {
  /** Start of the workout. */
  workout: number
  /** This exercise's sets in it, in the order performed. */
  sets: HistorySet[]
}

export interface Usage {
  lastAt: number
  count: number
}

/** Everything shown about one exercise's past, in the user's display unit. */
export interface ExerciseHistory {
  /** Top set of the exercise's last workout. */
  last?: HistorySet
  /** Every set from the exercise's last workout. */
  lastSets: HistorySet[]
  lastAt?: number
  best?: HistorySet
  start?: Suggestion
  usage: Usage
  /** Sets logged for this exercise in the current workout. */
  current: HistorySet[]
  /** Workouts before the current one that included this exercise, newest first. */
  workouts: WorkoutSets[]
  /** Every set, oldest first. */
  all: HistorySet[]
  /**
   * The next set: in the current workout, worked out from the last set logged (`why` says how);
   * otherwise the suggestion, else the last workout's last set, else the kind's first-set defaults.
   */
  next: { weight: number; reps: number; why?: NextSetReason }
}

/**
 * The current workout's start: the latest workout, while its last set is under WORKOUT_GAP old. A set
 * logged after `now` (a clock read before it was logged) is newer still, so it's current too.
 */
export function currentWorkout(starts: number[], lastAt: number | undefined, now: number): number | null {
  if (lastAt === undefined || now - lastAt > WORKOUT_GAP) return null
  return starts.at(-1) ?? null
}

/** Each exercise's history, from all live sets. Exercises with no sets get an empty history. */
export function buildHistory(exercises: Exercise[], sets: SetEntry[], settings: Settings, workouts: Workouts): Map<string, ExerciseHistory> {
  const byExercise = new Map<string, SetEntry[]>()
  for (const s of [...sets].sort((a, b) => a.performedAt - b.performedAt)) {
    const list = byExercise.get(s.exerciseId)
    if (list) list.push(s)
    else byExercise.set(s.exerciseId, [s])
  }
  return new Map(exercises.map((e) => [e.id, exerciseHistory(e, byExercise.get(e.id) ?? [], settings, workouts)]))
}

function exerciseHistory(ex: Exercise, sets: SetEntry[], settings: Settings, workouts: Workouts): ExerciseHistory {
  const { unit } = settings
  const all = sets.map((entry): HistorySet => ({ ...norm(entry, unit, workouts.starts), entry }))
  const lastSets = lastWorkoutSets(all, workouts.current)
  const current = workouts.current === null ? [] : all.filter((s) => s.workout === workouts.current)
  const past = pastWorkouts(all, workouts.current)
  const start = suggestStart(
    past.map((w) => w.sets),
    { repCeiling: settings.repCeiling, step: settings.weightStep[unit], kind: ex.kind },
  )
  const seed = start ?? lastSets.at(-1)
  return {
    last: topSet(lastSets, ex.kind),
    lastSets,
    lastAt: lastSets[0]?.performedAt,
    best: topSet(all, ex.kind),
    start,
    usage: { lastAt: all.at(-1)?.performedAt ?? 0, count: all.length },
    current,
    workouts: past,
    all,
    next: current.length
      ? nextSetAfter(current, start, { kind: ex.kind, repCeiling: settings.repCeiling, step: settings.weightStep[unit] })
      : seed
        ? { weight: seed.weight, reps: seed.reps }
        : kindPolicy(ex.kind).firstSetDefaults(unit),
  }
}

/** How the next set follows from the one just logged, under straight sets (ADR 0001). */
export type NextSetReason =
  /** Lighter than the planned weight, so it was a warm-up: on to the working weight. */
  | 'warmUpDone'
  /** In the rep range: do it again. */
  | 'match'
  /** Under the bottom of the range: one step easier for the rest of the workout. */
  | 'underRange'
  /** Two or more reps past the top (the raised top on a light weight): the weight was too light, one step harder. */
  | 'tooLight'

export interface NextSet {
  weight: number
  reps: number
  why: NextSetReason
}

/** Reps past the top of the range that show a working weight was too light. */
export const TOO_LIGHT_EXTRA_REPS = 2

/**
 * The next set after the sets logged so far in this workout (`sets`, in order, display unit; at least
 * one). Weight only ever goes up mid-workout to correct one that was clearly too light; otherwise it
 * holds, or eases off a step after a set below the range. Sets lighter than the plan are warm-ups
 * until the plan's weight is reached, never after. Timed holds and free bodyweight have no load to
 * change, so they repeat the last set.
 */
export function nextSetAfter(
  sets: { weight: number; reps: number }[],
  plan: Suggestion | undefined,
  opts: { kind: ExerciseKind; repCeiling: number; step: number },
): NextSet {
  const last = sets[sets.length - 1]
  const policy = kindPolicy(opts.kind)
  const match: NextSet = { weight: last.weight, reps: last.reps, why: 'match' }
  if (policy.entry === 'duration' || (policy.onBodyweight && policy.loadDirection > 0 && last.weight === 0)) return match
  const belowPlan = (s: { weight: number }) => !!plan && load(s.weight, opts.kind) < load(plan.weight, opts.kind)
  if (plan && sets.every(belowPlan)) return { weight: plan.weight, reps: plan.reps, why: 'warmUpDone' }

  const { low, high } = repRange(opts.repCeiling)
  const top = isBigJump(last.weight, opts.step, opts.kind) ? high + BIG_JUMP_EXTRA_REPS : high
  // Assisted: a harder load is *less* assistance.
  const harder = policy.loadDirection * opts.step
  if (last.reps < low) {
    const easier = last.weight - harder
    // Can't go below an empty load: stay on it.
    if (easier < 0 || (!policy.onBodyweight && easier === 0)) return match
    return { weight: easier, reps: low, why: 'underRange' }
  }
  if (last.reps >= top + TOO_LIGHT_EXTRA_REPS) {
    const heavier = Math.max(0, last.weight + harder)
    if (heavier !== last.weight) return { weight: heavier, reps: low, why: 'tooLight' }
  }
  return match
}

/**
 * The PRs a set just logged sets, against the exercise's history from before it. A set logged for an
 * earlier day lands in history but is never a PR, since it wasn't done today.
 */
export function newRecords(
  before: ExerciseHistory,
  set: Pick<SetEntry, 'weight' | 'reps' | 'unit'>,
  opts: { kind: ExerciseKind; unit: Unit; backdated: boolean },
): PRKind[] {
  if (opts.backdated) return []
  return detectPRs(displaySet(set, opts.unit), before.all, opts.kind)
}

/** Sets grouped by workout, leaving out the current one, newest workout first. */
function pastWorkouts(all: HistorySet[], current: number | null): WorkoutSets[] {
  const byWorkout = new Map<number, HistorySet[]>()
  for (const s of all) {
    if (s.workout === current) continue
    const list = byWorkout.get(s.workout)
    if (list) list.push(s)
    else byWorkout.set(s.workout, [s])
  }
  return [...byWorkout.entries()].map(([workout, list]) => ({ workout, sets: list })).sort((a, b) => b.workout - a.workout)
}
