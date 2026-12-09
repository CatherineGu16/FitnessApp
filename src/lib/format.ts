import type { ExerciseKind, Unit } from '../db/types'
import { kindPolicy } from './kind'
import { HOLD_STEP, type Suggestion } from './stats'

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

/** Hold time, always min:sec: "0:45", "1:05", "12:00". */
export function formatSeconds(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

/** The small line under "Start with": how today's suggestion differs from last time. */
export function startHint(start: Suggestion | undefined, kind: ExerciseKind, step: number, unit: Unit): string {
  if (!start) return 'First time'
  const policy = kindPolicy(kind)
  if (start.change !== 'same') {
    // Assisted: a harder load is less assistance, so "up" shows as a minus.
    const sign = (start.change === 'up') !== (policy.loadDirection < 0) ? '+' : '−'
    return `${sign}${step} ${policy.weightUnitText(unit)}`
  }
  if (policy.entry === 'duration') return `+${formatSeconds(HOLD_STEP)}`
  return start.weight === 0 && policy.onBodyweight ? 'Beat your last' : 'Same weight'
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
