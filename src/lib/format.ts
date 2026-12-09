import type { ExerciseKind, Unit } from '../db/types'
import { kindPolicy, type KindPolicy } from './kind'
import { HOLD_STEP, repRange, type Suggestion } from './stats'
import type { NextSet } from './workouts'

/** Up to two decimals, no trailing zeros: 135, 62.5, 21.25. */
const num = (w: number) => String(Math.round(w * 100) / 100)

/** "135 lb × 8"; "BW × 15" / "BW+25 × 8" (bodyweight); "40 lb assist × 8" (assisted); "1:05" (timed). */
export function formatSet(s: { weight: number; reps: number }, unit: Unit, kind: ExerciseKind = 'weight'): string {
  if (kindPolicy(kind).entry === 'duration') return formatSeconds(s.reps)
  return `${weightLabel(s.weight, unit, kind)} × ${s.reps}`
}

/** "135 lb", "BW", "BW+25", or "40 lb assist" (an assisted set with no assistance is plain "BW"). */
export function weightLabel(weight: number, unit: Unit, kind: ExerciseKind = 'weight'): string {
  const policy = kindPolicy(kind)
  if (policy.onBodyweight && weight <= 0) return 'BW'
  return policy.weightText(num(weight), unit)
}

/** An estimated 1RM, to the nearest whole unit: it's an estimate, so decimals would claim too much. */
export function formatE1rm(value: number, unit: Unit): string {
  return `${Math.round(value)} ${unit}`
}

/** Hold time, always min:sec: "0:45", "1:05", "12:00". */
export function formatSeconds(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

/**
 * The reason line under "Start with": the fact from your last workout behind the suggestion, in your
 * own numbers ("Hit 12 on every set → +5 lb").
 */
export function startHint(start: Suggestion | undefined, kind: ExerciseKind, opts: { unit: Unit; step: number; repCeiling: number }): string {
  const policy = kindPolicy(kind)
  const { low, high } = repRange(opts.repCeiling)
  if (!start) return firstTimeHint(policy, low)
  const top = start.topReps ?? high
  switch (start.why) {
    case 'toppedOut':
      return `Hit ${top} on every set twice → ${stepText('harder', policy, opts)}`
    case 'toppedOutOnce':
      return `Hit ${top} on every set once: repeat to go up`
    case 'buildingReps':
      return `${opts.step} ${opts.unit} is a big jump at ${weightLabel(start.weight, opts.unit, kind)}: build to ${top} reps first`
    case 'missed':
      return `Missed ${low} on every set → ${stepText('easier', policy, opts)}`
    case 'inRange':
    case 'moreReps':
      return 'Beat your weakest set by one rep'
    case 'someShort':
      return `Get every set to ${low} first`
    case 'atLightest':
      return `Lightest it goes: aim for ${low}`
    case 'longerHold':
      return `${HOLD_STEP} seconds past your longest hold`
  }
}

/** The reason line under "Next set", mid-workout: how it follows from the set just logged. */
export function nextSetHint(next: NextSet, last: { weight: number; reps: number }, kind: ExerciseKind, opts: { unit: Unit; step: number; repCeiling: number }): string {
  const policy = kindPolicy(kind)
  switch (next.why) {
    case 'warmUpDone':
      return 'Warm-up done: your working weight'
    case 'match':
      return policy.entry === 'duration' ? 'Match your last hold' : 'Match your last set'
    case 'underRange':
      return `Under ${repRange(opts.repCeiling).low} → ${stepText('easier', policy, opts)} for the rest`
    case 'tooLight':
      return `${last.reps} at ${weightLabel(last.weight, opts.unit, kind)} is too light → ${stepText('harder', policy, opts)}`
  }
}

function firstTimeHint(policy: KindPolicy, low: number): string {
  if (policy.weightField !== 'required') return 'First time'
  return policy.loadDirection < 0 ? `First time: pick an assistance you can do ${low} reps with` : `First time: pick a weight you can do ${low} times`
}

/** One weight step, in the direction that's harder or easier for this kind ("+5 lb", "5 lb less assist"). */
function stepText(way: 'harder' | 'easier', policy: KindPolicy, { step, unit }: { step: number; unit: Unit }): string {
  if (policy.loadDirection < 0) return `${step} ${unit} ${way === 'harder' ? 'less' : 'more'} assist`
  return `${way === 'harder' ? '+' : '−'}${step} ${unit}`
}

export function formatDate(t: number): string {
  const d = new Date(t)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86_400_000)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}),
  })
}

/** Time of day on the 24-hour clock: "07:05", "18:42". */
export function formatTime(t: number): string {
  const d = new Date(t)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function formatRelative(t: number): string {
  const s = Math.round((Date.now() - t) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return formatDate(t)
}

/** Compact list of sets: "135 lb × 8, 8 · 130 lb × 7" (consecutive sets at the same weight are merged). */
export function formatSetList(sets: { weight: number; reps: number }[], unit: Unit, kind: ExerciseKind = 'weight'): string {
  if (kindPolicy(kind).entry === 'duration') return sets.map((s) => formatSeconds(s.reps)).join(', ')
  const runs: { weight: number; reps: number[] }[] = []
  for (const s of sets) {
    const last = runs.at(-1)
    if (last && last.weight === s.weight) last.reps.push(s.reps)
    else runs.push({ weight: s.weight, reps: [s.reps] })
  }
  return runs
    .map((r) => `${weightLabel(r.weight, unit, kind)} × ${r.reps.join(', ')}`)
    .join(' · ')
}

/** "Today", "Yesterday", "5d ago", "3w ago" — calendar days, for "when did I last train this?". */
export function formatDaysAgo(t: number, now = Date.now()): string {
  const day = (x: number) => new Date(x).setHours(0, 0, 0, 0)
  const days = Math.round((day(now) - day(t)) / 864e5)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return days < 14 ? `${days}d ago` : `${Math.round(days / 7)}w ago`
}
