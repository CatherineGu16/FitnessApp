import type { ExerciseKind, SetEntry, Unit } from '../db/types'
import { kindPolicy, weightCounts } from './kind'
import { displayWeight } from './units'

export type SetLike = Pick<SetEntry, 'reps' | 'weight' | 'unit' | 'performedAt'>

/** Local calendar day ("2026-11-30"), midnight to midnight. Used for dates; workouts are grouped by time (below). */
export function dayKey(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A time on calendar day `day` ("YYYY-MM-DD"), at `now`'s local time of day, so sets logged in a row stay in order. */
export function onDay(day: string, now: number): number {
  const [y, m, d] = day.split('-').map(Number)
  const t = new Date(now)
  t.setFullYear(y, m - 1, d)
  return t.getTime()
}

/** The day `n` calendar days from `day` ("YYYY-MM-DD"), e.g. shiftDay(today, -1) is yesterday. */
export function shiftDay(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + n, 12).getTime())
}

// ---------- Workouts ----------

/** Sets less than this far apart (across every exercise) belong to the same workout. */
export const WORKOUT_GAP = 60 * 60 * 1000

/**
 * When each workout started, oldest first: a set more than WORKOUT_GAP after the one before it (in
 * any exercise) starts a new workout. So a session that runs past midnight stays one workout, and
 * a morning and an evening session on one day are two.
 */
export function workoutStarts(times: number[]): number[] {
  const sorted = [...times].sort((a, b) => a - b)
  const starts: number[] = []
  sorted.forEach((t, i) => {
    if (i === 0 || t - sorted[i - 1] > WORKOUT_GAP) starts.push(t)
  })
  return starts
}

/** The start of the workout a set at `t` belongs to (`t` itself when `starts` doesn't cover it). */
export function workoutOf(t: number, starts: number[]): number {
  let lo = 0
  let hi = starts.length - 1
  let found = t
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (starts[mid] <= t) {
      found = starts[mid]
      lo = mid + 1
    } else hi = mid - 1
  }
  return found
}

/** A set expressed in the user's display unit, tagged with the workout it belongs to. */
export interface NormSet {
  reps: number
  weight: number
  performedAt: number
  /** Start time of its workout (see workoutStarts). */
  workout: number
}

export const norm = (s: SetLike, unit: Unit, starts: number[]): NormSet => ({
  ...displaySet(s, unit),
  performedAt: s.performedAt,
  workout: workoutOf(s.performedAt, starts),
})

/** Just a set's numbers in the user's display unit, for showing one set on its own. */
export const displaySet = (s: Pick<SetEntry, 'reps' | 'weight' | 'unit'>, unit: Unit) => ({
  reps: s.reps,
  weight: displayWeight(s.weight, s.unit, unit),
})

/**
 * How much a set's weight counts toward "better": the load itself, except assisted sets, where less
 * assistance is better, and timed holds, where only the duration (stored in `reps`) matters.
 */
export function load(weight: number, kind: ExerciseKind = 'weight'): number {
  return kindPolicy(kind).loadDirection * weight
}

/**
 * The best set, ranked by weight: heaviest first (least assistance for assisted exercises), ties go
 * to more reps. Free bodyweight sets (no added weight) all tie on weight, so they rank by reps;
 * timed holds rank by duration. Used for both "Last" (within a workout) and "Best" (all time).
 */
export function topSet<T extends { weight: number; reps: number }>(sets: T[], kind: ExerciseKind = 'weight'): T | undefined {
  let best: T | undefined
  for (const s of sets) {
    const l = load(s.weight, kind)
    if (!best || l > load(best.weight, kind) || (l === load(best.weight, kind) && s.reps > best.reps)) best = s
  }
  return best
}

/** Sets from the most recent workout this exercise was done in, in order, optionally skipping one (the current workout). */
export function lastWorkoutSets<T extends { performedAt: number; workout: number }>(sets: T[], exclude?: number | null): T[] {
  let latest: number | undefined
  for (const s of sets) if (s.workout !== exclude && (latest === undefined || s.workout > latest)) latest = s.workout
  if (latest === undefined) return []
  return sets.filter((s) => s.workout === latest).sort((a, b) => a.performedAt - b.performedAt)
}

/** Sets of more reps than this give no estimated 1RM: past it the estimate isn't meaningful. */
export const E1RM_MAX_REPS = 15

/** Estimated 1RM by Epley's formula; a single rep is its own weight. Undefined past E1RM_MAX_REPS. */
export function estimated1rm(weight: number, reps: number): number | undefined {
  if (reps < 1 || reps > E1RM_MAX_REPS) return undefined
  return reps === 1 ? weight : weight * (1 + reps / 30)
}

/** The set with the highest estimated 1RM, and that estimate; undefined if no set gives one. */
export function bestE1rm<T extends { weight: number; reps: number }>(sets: T[]): { set: T; value: number } | undefined {
  let best: { set: T; value: number } | undefined
  for (const set of sets) {
    const value = estimated1rm(set.weight, set.reps)
    if (value !== undefined && value > 0 && (!best || value > best.value)) best = { set, value }
  }
  return best
}

export interface Records {
  /** Most reps, or longest hold for timed exercises. */
  maxReps?: NormSet
  /** Heaviest weight (ties: more reps), or least assistance for assisted exercises. */
  heaviest?: NormSet
  /** Highest estimated 1RM, and the set it came from. */
  e1rm?: { set: NormSet; value: number }
}

export function records(sets: NormSet[], kind: ExerciseKind = 'weight'): Records {
  const r: Records = {}
  for (const s of sets) {
    if (!r.maxReps || s.reps > r.maxReps.reps) r.maxReps = s
  }
  // Only a real load counts: free bodyweight and timed holds have no "heaviest".
  const loaded = sets.filter((s) => weightCounts(s.weight, kind))
  r.heaviest = topSet(loaded, kind)
  r.e1rm = bestE1rm(loaded)
  return r
}

/** Why a suggestion is what it is, from the last workout's working sets. */
export type SuggestionReason =
  /** Topped out (every set reached the top of the rep range) in the last two workouts at this load: one step harder. */
  | 'toppedOut'
  /** Topped out in the last workout only: repeat the load at the top of the range before going up. */
  | 'toppedOutOnce'
  /** Every set reached the bottom: same load, one more rep than the weakest. */
  | 'inRange'
  /** Past the top of the range on a light load, where a weight step is a big jump: building to `topReps` first. */
  | 'buildingReps'
  /** The best set reached the bottom, others fell short: same load, every set to the bottom. */
  | 'someShort'
  /** Even the best set fell short: one step easier. */
  | 'missed'
  /** Fell short, but the load can't go any easier: repeat it. */
  | 'atLightest'
  /** Free bodyweight, no load to change: one more rep than the weakest. */
  | 'moreReps'
  /** Timed: a little longer than the longest hold. */
  | 'longerHold'

export interface Suggestion {
  weight: number
  reps: number
  why: SuggestionReason
  /** The reps that count as topping out, when a big jump raised it past the top of the range. */
  topReps?: number
}

/** Seconds added to a timed hold each workout. */
export const HOLD_STEP = 5

/** Width of the target rep range below its top (the rep ceiling setting): 12 → 8–12. */
export const REP_RANGE_WIDTH = 4

export const repRange = (repCeiling: number) => ({ low: Math.max(1, repCeiling - REP_RANGE_WIDTH), high: repCeiling })

/** A weight step bigger than this share of the load is a big jump: the rep range can't absorb it. */
export const BIG_JUMP = 0.1

/** On a big jump, how far past the top of the range to build before taking it. */
export const BIG_JUMP_EXTRA_REPS = 3

/**
 * Whether adding one weight step to `weight` is a big jump (5 lb on 15 lb dumbbells, not on a 135 lb bar).
 * Only where the logged weight is the whole load: added weight on bodyweight sits on top of you, and
 * assistance comes off you, so neither is a share of the real load.
 */
export function isBigJump(weight: number, step: number, kind: ExerciseKind): boolean {
  const policy = kindPolicy(kind)
  return policy.loadDirection > 0 && !policy.onBodyweight && weight > 0 && step / weight > BIG_JUMP
}

/**
 * Today's target, from every working set of your last workout (the sets at its top load, so warm-ups
 * don't count), against the target rep range (8–12 by default). `recent` is the exercise's past
 * workouts, newest first; the one before the last is only used to confirm a top-out (ADR 0001):
 *   - every set reached the top, and did in the workout before at the same load
 *                                      → one step harder (more weight / less assistance) at the bottom of the range
 *   - every set reached the top, the first time at this load → same load, the top of the range again
 *   - on a light load where a step is a big jump, "the top" is BIG_JUMP_EXTRA_REPS past it, built up one rep at a time
 *   - every set reached the bottom     → same load, one more rep than your weakest set
 *   - some sets fell short, best made it → same load, get every set to the bottom of the range
 *   - even the best set fell short     → one step easier, at the bottom of the range
 * Free bodyweight (no added weight) has no load to change: one more rep than the weakest set.
 * Timed holds: HOLD_STEP seconds longer than the longest.
 */
export function suggestStart(
  recent: { weight: number; reps: number }[][],
  opts: { repCeiling: number; step: number; kind: ExerciseKind },
): Suggestion | undefined {
  const [lastWorkout = [], workoutBefore = []] = recent
  const top = topSet(lastWorkout, opts.kind)
  if (!top) return undefined
  const policy = kindPolicy(opts.kind)
  if (policy.entry === 'duration') return { weight: 0, reps: top.reps + HOLD_STEP, why: 'longerHold' }

  const working = lastWorkout.filter((s) => s.weight === top.weight).map((s) => s.reps)
  const weakest = Math.min(...working)
  const best = Math.max(...working)
  const { low, high } = repRange(opts.repCeiling)

  if (policy.onBodyweight && top.weight === 0) return { weight: 0, reps: weakest + 1, why: 'moreReps' }

  // Assisted: a harder load is *less* assistance.
  const harder = policy.loadDirection * opts.step
  const bigJump = isBigJump(top.weight, opts.step, opts.kind)
  const topReps = bigJump ? high + BIG_JUMP_EXTRA_REPS : high
  const raised = bigJump ? { topReps } : {}
  if (weakest >= topReps) {
    if (!toppedOutAt(workoutBefore, top.weight, topReps, opts.kind)) return { weight: top.weight, reps: topReps, why: 'toppedOutOnce', ...raised }
    return { weight: Math.max(0, top.weight + harder), reps: low, why: 'toppedOut', ...raised }
  }
  if (weakest >= high) return { weight: top.weight, reps: weakest + 1, why: 'buildingReps', topReps }
  if (weakest >= low) return { weight: top.weight, reps: weakest + 1, why: 'inRange' }
  if (best >= low) return { weight: top.weight, reps: low, why: 'someShort' }
  const easier = top.weight - harder
  // Can't go below an empty load; repeat it and aim for the bottom of the range instead.
  if (easier < 0 || (!policy.onBodyweight && easier === 0)) return { weight: top.weight, reps: low, why: 'atLightest' }
  return { weight: easier, reps: low, why: 'missed' }
}

/** Whether every working set of `workout` reached `high` reps, with `weight` as its working load. */
function toppedOutAt(workout: { weight: number; reps: number }[], weight: number, high: number, kind: ExerciseKind): boolean {
  const top = topSet(workout, kind)
  return !!top && top.weight === weight && workout.filter((s) => s.weight === weight).every((s) => s.reps >= high)
}

export type PRKind = 'weight' | 'reps'

type Numbers = Pick<NormSet, 'weight' | 'reps'>

/**
 * Which records a new set beats. The first time you do an exercise sets a baseline, not a PR.
 * 'weight' means heavier (or less assisted); 'reps' means more reps (or a longer hold) at that load or more.
 */
export function detectPRs(set: Numbers, previous: Numbers[], kind: ExerciseKind = 'weight'): PRKind[] {
  if (previous.length === 0) return []
  const prs: PRKind[] = []
  const l = load(set.weight, kind)
  if (weightCounts(set.weight, kind) && l > Math.max(...previous.map((s) => load(s.weight, kind)))) prs.push('weight')
  const repsAtOrAbove = previous.filter((s) => load(s.weight, kind) >= l).map((s) => s.reps)
  if (repsAtOrAbove.length === 0 || set.reps > Math.max(...repsAtOrAbove)) {
    if (!prs.includes('weight')) prs.push('reps')
  }
  return prs
}

export interface ProgressPoint {
  date: number
  /** Start of the workout this point stands for. */
  workout: number
  /** Heaviest weight that workout, or least assistance for assisted exercises. */
  topWeight: number
  /** Most reps (longest hold) that workout; for bodyweight, only sets with no added weight count. */
  maxReps?: number
  /** Best estimated 1RM that workout; undefined when no set gives one. */
  e1rm?: number
  /** The set that estimate came from. */
  e1rmSet?: { weight: number; reps: number }
  /** Metrics on which this workout beat every earlier one. The first day is a baseline, not a record. */
  records: Metric[]
}

/** One point per workout, oldest first. */
export function progressSeries(sets: NormSet[], kind: ExerciseKind = 'weight'): ProgressPoint[] {
  const policy = kindPolicy(kind)
  const lessIsBetter = policy.loadDirection < 0
  // Assisted top weight is the least assistance, so a record there is a new low.
  const better = (m: Metric, v: number | undefined, prev: (number | undefined)[]) => {
    const earlier = prev.filter((x) => x !== undefined)
    // The first value on a line is a baseline, even if earlier workouts had none (all 16+ reps, or no added weight).
    if (v === undefined || earlier.length === 0) return false
    return m === 'topWeight' && lessIsBetter ? v < Math.min(...earlier) : v > 0 && v > Math.max(...earlier)
  }
  const byWorkout = new Map<number, NormSet[]>()
  for (const s of sets) {
    const list = byWorkout.get(s.workout)
    if (list) list.push(s)
    else byWorkout.set(s.workout, [s])
  }
  return [...byWorkout.entries()]
    .map(([workout, list]): ProgressPoint => {
      const e1rm = bestE1rm(list)
      // Added weight makes reps harder, so a weighted bodyweight day shouldn't drag the reps line down.
      const repsSets = policy.weightField === 'optional' ? list.filter((s) => s.weight === 0) : list
      return {
        workout,
        date: Math.min(...list.map((s) => s.performedAt)),
        topWeight: lessIsBetter ? Math.min(...list.map((s) => s.weight)) : Math.max(...list.map((s) => s.weight)),
        maxReps: repsSets.length ? Math.max(...repsSets.map((s) => s.reps)) : undefined,
        e1rm: e1rm?.value,
        e1rmSet: e1rm && { weight: e1rm.set.weight, reps: e1rm.set.reps },
        records: [],
      }
    })
    .sort((a, b) => a.date - b.date)
    .map((p, i, all) => {
      if (i === 0) return p
      const prev = all.slice(0, i)
      return { ...p, records: policy.progressMetrics.filter((m) => better(m, p[m], prev.map((q) => q[m]))) }
    })
}

export type Metric = 'topWeight' | 'maxReps' | 'e1rm'

/** Chart label for a metric, in the exercise's own terms. */
export function metricLabel(metric: Metric, kind: ExerciseKind = 'weight'): string {
  return kindPolicy(kind).metricLabels[metric]
}
