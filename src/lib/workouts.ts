import type { Exercise, ExerciseKind, SetEntry, Settings, Unit } from '../db/types'
import { kindPolicy } from './kind'
import { detectPRs, displaySet, lastWorkoutSets, norm, suggestStart, topSet, WORKOUT_GAP, type NormSet, type PRKind, type Suggestion } from './stats'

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
  /** Prefill for the next set: this workout's last set, else the suggestion, else the last workout's last set. */
  next: { weight: number; reps: number }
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
  const seed = current.at(-1) ?? start ?? lastSets.at(-1)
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
    next: seed ? { weight: seed.weight, reps: seed.reps } : kindPolicy(ex.kind).firstSetDefaults(unit),
  }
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
