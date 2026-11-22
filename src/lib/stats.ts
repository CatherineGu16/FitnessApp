import type { SetEntry, Unit } from '../db/types'
import { convertWeight, roundForDisplay } from './units'

export type SetLike = Pick<SetEntry, 'reps' | 'weight' | 'unit' | 'performedAt' | 'sessionId'>

/** A set expressed in the user's display unit. */
export interface NormSet {
  reps: number
  weight: number
  performedAt: number
  sessionId: string
}

export const norm = (s: SetLike, unit: Unit): NormSet => ({
  reps: s.reps,
  weight: roundForDisplay(convertWeight(s.weight, s.unit, unit)),
  performedAt: s.performedAt,
  sessionId: s.sessionId,
})

/** Estimated one-rep max (Epley). */
export function e1rm(weight: number, reps: number): number {
  if (weight <= 0) return 0
  return reps <= 1 ? weight : weight * (1 + reps / 30)
}

/** Heaviest set; ties go to more reps. */
export function topSet<T extends { weight: number; reps: number }>(sets: T[]): T | undefined {
  let best: T | undefined
  for (const s of sets) {
    if (!best || s.weight > best.weight || (s.weight === best.weight && s.reps > best.reps)) best = s
  }
  return best
}

/** Sets from the most recent session that contains this exercise, optionally skipping one session (the active one). */
export function lastSessionSets<T extends { sessionId: string; performedAt: number }>(sets: T[], excludeSessionId?: string): T[] {
  let latest: T | undefined
  for (const s of sets) {
    if (s.sessionId === excludeSessionId) continue
    if (!latest || s.performedAt > latest.performedAt) latest = s
  }
  if (!latest) return []
  return sets.filter((s) => s.sessionId === latest.sessionId).sort((a, b) => a.performedAt - b.performedAt)
}

/** Best set: highest estimated 1RM, or most reps when everything is bodyweight-only (weight 0). */
export function bestSet(sets: NormSet[]): NormSet | undefined {
  if (sets.every((s) => s.weight === 0)) {
    return sets.reduce<NormSet | undefined>((b, s) => (!b || s.reps > b.reps ? s : b), undefined)
  }
  return sets.reduce<NormSet | undefined>(
    (b, s) => (!b || e1rm(s.weight, s.reps) > e1rm(b.weight, b.reps) ? s : b),
    undefined,
  )
}

export interface Records {
  maxReps?: NormSet
  heaviest?: NormSet
  bestE1rm?: { value: number; set: NormSet }
}

export function records(sets: NormSet[]): Records {
  const r: Records = {}
  for (const s of sets) {
    if (!r.maxReps || s.reps > r.maxReps.reps) r.maxReps = s
    if (s.weight > 0 && (!r.heaviest || s.weight > r.heaviest.weight)) r.heaviest = s
    const v = e1rm(s.weight, s.reps)
    if (v > 0 && (!r.bestE1rm || v > r.bestE1rm.value)) r.bestE1rm = { value: v, set: s }
  }
  return r
}

export interface Suggestion {
  weight: number
  reps: number
  reason: 'reps' | 'weight'
}

/**
 * Double progression: add a rep each session until the rep ceiling, then add one weight step
 * and drop back to (ceiling - 4) reps. Bodyweight-only sets just add reps.
 */
export function suggestStart(
  last: { weight: number; reps: number } | undefined,
  opts: { repCeiling: number; step: number; isBodyweight: boolean },
): Suggestion | undefined {
  if (!last) return undefined
  if (last.reps < opts.repCeiling || (opts.isBodyweight && last.weight === 0)) {
    return { weight: last.weight, reps: last.reps + 1, reason: 'reps' }
  }
  return { weight: last.weight + opts.step, reps: Math.max(1, opts.repCeiling - 4), reason: 'weight' }
}

export type PRKind = 'weight' | 'reps' | 'e1rm'

/** Which records a new set beats. The first time you do an exercise sets a baseline, not a PR. */
export function detectPRs(set: NormSet, previous: NormSet[]): PRKind[] {
  if (previous.length === 0) return []
  const prs: PRKind[] = []
  const maxW = Math.max(...previous.map((s) => s.weight))
  if (set.weight > 0 && set.weight > maxW) prs.push('weight')
  const repsAtOrAbove = previous.filter((s) => s.weight >= set.weight).map((s) => s.reps)
  if (repsAtOrAbove.length === 0 || set.reps > Math.max(...repsAtOrAbove)) {
    if (!prs.includes('weight')) prs.push('reps')
  }
  const bestPrev = Math.max(0, ...previous.map((s) => e1rm(s.weight, s.reps)))
  const cur = e1rm(set.weight, set.reps)
  if (cur > 0 && cur > bestPrev) prs.push('e1rm')
  return prs
}

export function volume(sets: NormSet[]): number {
  return sets.reduce((v, s) => v + s.weight * s.reps, 0)
}

export interface ProgressPoint {
  date: number
  sessionId: string
  topWeight: number
  maxReps: number
  e1rm: number
}

/** One point per session, oldest first. */
export function progressSeries(sets: NormSet[]): ProgressPoint[] {
  const bySession = new Map<string, NormSet[]>()
  for (const s of sets) {
    const list = bySession.get(s.sessionId)
    if (list) list.push(s)
    else bySession.set(s.sessionId, [s])
  }
  return [...bySession.entries()]
    .map(([sessionId, list]) => ({
      sessionId,
      date: Math.min(...list.map((s) => s.performedAt)),
      topWeight: Math.max(...list.map((s) => s.weight)),
      maxReps: Math.max(...list.map((s) => s.reps)),
      e1rm: Math.round(Math.max(...list.map((s) => e1rm(s.weight, s.reps))) * 10) / 10,
    }))
    .sort((a, b) => a.date - b.date)
}

export type Metric = 'topWeight' | 'maxReps' | 'e1rm'

export const METRIC_LABELS: Record<Metric, string> = {
  topWeight: 'Top weight',
  maxReps: 'Most reps',
  e1rm: 'Est. 1RM',
}
