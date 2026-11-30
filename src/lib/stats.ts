import type { ExerciseKind, SetEntry, Unit } from '../db/types'
import { convertWeight, roundForDisplay } from './units'

export type SetLike = Pick<SetEntry, 'reps' | 'weight' | 'unit' | 'performedAt'>

/** Local calendar day ("2026-11-30"). A workout is everything logged on one day. */
export function dayKey(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** A set expressed in the user's display unit. */
export interface NormSet {
  reps: number
  weight: number
  performedAt: number
  day: string
}

export const norm = (s: SetLike, unit: Unit): NormSet => ({
  reps: s.reps,
  weight: roundForDisplay(convertWeight(s.weight, s.unit, unit)),
  performedAt: s.performedAt,
  day: dayKey(s.performedAt),
})

/**
 * How much a set's weight counts toward "better": the load itself, except assisted sets, where less
 * assistance is better, and timed holds, where only the duration (stored in `reps`) matters.
 */
export function load(weight: number, kind: ExerciseKind = 'weight'): number {
  return kind === 'assisted' ? -weight : kind === 'time' ? 0 : weight
}

/** Est. 1RM only means something for loaded lifts. */
const hasE1rm = (kind: ExerciseKind) => kind === 'weight' || kind === 'bodyweight'

/** Estimated one-rep max (Epley). */
export function e1rm(weight: number, reps: number): number {
  if (weight <= 0) return 0
  return reps <= 1 ? weight : weight * (1 + reps / 30)
}

/** Heaviest set (least assisted, longest hold); ties go to more reps. */
export function topSet<T extends { weight: number; reps: number }>(sets: T[], kind: ExerciseKind = 'weight'): T | undefined {
  let best: T | undefined
  for (const s of sets) {
    const l = load(s.weight, kind)
    if (!best || l > load(best.weight, kind) || (l === load(best.weight, kind) && s.reps > best.reps)) best = s
  }
  return best
}

/** Sets from the most recent day this exercise was done, optionally skipping one day (today). */
export function lastDaySets<T extends { performedAt: number }>(sets: T[], excludeDay?: string): T[] {
  let latest: string | undefined
  let latestAt = -Infinity
  for (const s of sets) {
    const d = dayKey(s.performedAt)
    if (d === excludeDay || s.performedAt <= latestAt) continue
    latest = d
    latestAt = s.performedAt
  }
  if (!latest) return []
  return sets.filter((s) => dayKey(s.performedAt) === latest).sort((a, b) => a.performedAt - b.performedAt)
}

/**
 * Best set: highest estimated 1RM, or most reps when everything is bodyweight-only (weight 0).
 * Assisted: least assistance, then most reps. Timed: longest hold.
 */
export function bestSet(sets: NormSet[], kind: ExerciseKind = 'weight'): NormSet | undefined {
  if (!hasE1rm(kind)) return topSet(sets, kind)
  if (sets.every((s) => s.weight === 0)) {
    return sets.reduce<NormSet | undefined>((b, s) => (!b || s.reps > b.reps ? s : b), undefined)
  }
  return sets.reduce<NormSet | undefined>(
    (b, s) => (!b || e1rm(s.weight, s.reps) > e1rm(b.weight, b.reps) ? s : b),
    undefined,
  )
}

export interface Records {
  /** Most reps, or longest hold for timed exercises. */
  maxReps?: NormSet
  /** Heaviest weight, or least assistance for assisted exercises. */
  heaviest?: NormSet
  bestE1rm?: { value: number; set: NormSet }
}

export function records(sets: NormSet[], kind: ExerciseKind = 'weight'): Records {
  const r: Records = {}
  for (const s of sets) {
    if (!r.maxReps || s.reps > r.maxReps.reps) r.maxReps = s
    const counts = kind === 'assisted' || (kind !== 'time' && s.weight > 0)
    if (counts && (!r.heaviest || load(s.weight, kind) > load(r.heaviest.weight, kind))) r.heaviest = s
    const v = hasE1rm(kind) ? e1rm(s.weight, s.reps) : 0
    if (v > 0 && (!r.bestE1rm || v > r.bestE1rm.value)) r.bestE1rm = { value: v, set: s }
  }
  return r
}

export interface Suggestion {
  weight: number
  reps: number
  reason: 'reps' | 'weight'
}

/** Seconds added to a timed hold each workout. */
export const HOLD_STEP = 5

/**
 * Double progression: add a rep each workout until the rep ceiling, then add one weight step (or
 * take one step of assistance off) and drop back to (ceiling - 4) reps. Unweighted bodyweight and
 * unassisted sets just add reps; timed holds add HOLD_STEP seconds.
 */
export function suggestStart(
  last: { weight: number; reps: number } | undefined,
  opts: { repCeiling: number; step: number; kind: ExerciseKind },
): Suggestion | undefined {
  if (!last) return undefined
  if (opts.kind === 'time') return { weight: 0, reps: last.reps + HOLD_STEP, reason: 'reps' }
  const unloaded = (opts.kind === 'bodyweight' || opts.kind === 'assisted') && last.weight === 0
  if (last.reps < opts.repCeiling || unloaded) return { weight: last.weight, reps: last.reps + 1, reason: 'reps' }
  const weight = opts.kind === 'assisted' ? Math.max(0, last.weight - opts.step) : last.weight + opts.step
  return { weight, reps: Math.max(1, opts.repCeiling - 4), reason: 'weight' }
}

export type PRKind = 'weight' | 'reps' | 'e1rm'

/**
 * Which records a new set beats. The first time you do an exercise sets a baseline, not a PR.
 * 'weight' means heavier (or less assisted); 'reps' means more reps (or a longer hold) at that load or more.
 */
export function detectPRs(set: NormSet, previous: NormSet[], kind: ExerciseKind = 'weight'): PRKind[] {
  if (previous.length === 0) return []
  const prs: PRKind[] = []
  const l = load(set.weight, kind)
  const weightCounts = kind === 'assisted' || (kind !== 'time' && set.weight > 0)
  if (weightCounts && l > Math.max(...previous.map((s) => load(s.weight, kind)))) prs.push('weight')
  const repsAtOrAbove = previous.filter((s) => load(s.weight, kind) >= l).map((s) => s.reps)
  if (repsAtOrAbove.length === 0 || set.reps > Math.max(...repsAtOrAbove)) {
    if (!prs.includes('weight')) prs.push('reps')
  }
  if (hasE1rm(kind)) {
    const bestPrev = Math.max(0, ...previous.map((s) => e1rm(s.weight, s.reps)))
    const cur = e1rm(set.weight, set.reps)
    if (cur > 0 && cur > bestPrev) prs.push('e1rm')
  }
  return prs
}

export interface ProgressPoint {
  date: number
  day: string
  /** Heaviest weight that day, or least assistance for assisted exercises. */
  topWeight: number
  maxReps: number
  e1rm: number
  /** Metrics on which this day beat every earlier one. The first day is a baseline, not a record. */
  records: Metric[]
}

const METRICS = ['topWeight', 'maxReps', 'e1rm'] as const

/** One point per day, oldest first. */
export function progressSeries(sets: NormSet[], kind: ExerciseKind = 'weight'): ProgressPoint[] {
  // Assisted top weight is the least assistance, so a record there is a new low.
  const better = (m: Metric, v: number, prev: number[]) =>
    m === 'topWeight' && kind === 'assisted' ? v < Math.min(...prev) : v > 0 && v > Math.max(...prev)
  const byDay = new Map<string, NormSet[]>()
  for (const s of sets) {
    const list = byDay.get(s.day)
    if (list) list.push(s)
    else byDay.set(s.day, [s])
  }
  return [...byDay.entries()]
    .map(([day, list]) => ({
      day,
      date: Math.min(...list.map((s) => s.performedAt)),
      topWeight: kind === 'assisted' ? Math.min(...list.map((s) => s.weight)) : Math.max(...list.map((s) => s.weight)),
      maxReps: Math.max(...list.map((s) => s.reps)),
      e1rm: hasE1rm(kind) ? Math.round(Math.max(...list.map((s) => e1rm(s.weight, s.reps))) * 10) / 10 : 0,
      records: [] as Metric[],
    }))
    .sort((a, b) => a.date - b.date)
    .map((p, i, all) => {
      if (i === 0) return p
      const prev = all.slice(0, i)
      return { ...p, records: METRICS.filter((m) => kind !== 'time' || m === 'maxReps').filter((m) => better(m, p[m], prev.map((q) => q[m]))) }
    })
}

export type Metric = 'topWeight' | 'maxReps' | 'e1rm'

export const METRIC_LABELS: Record<Metric, string> = {
  topWeight: 'Top weight',
  maxReps: 'Most reps',
  e1rm: 'Est. 1RM',
}

/** Chart label for a metric, in the exercise's own terms. */
export function metricLabel(metric: Metric, kind: ExerciseKind = 'weight'): string {
  if (kind === 'assisted' && metric === 'topWeight') return 'Assistance'
  if (kind === 'time' && metric === 'maxReps') return 'Longest hold'
  return METRIC_LABELS[metric]
}
