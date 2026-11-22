import type { Unit } from '../db/types'

const num = (w: number) => (Number.isInteger(w) ? String(w) : w.toFixed(1))

/** "135 lb × 8", "BW × 15", or "BW+25 × 8" for bodyweight exercises with added weight. */
export function formatSet(s: { weight: number; reps: number }, unit: Unit, isBodyweight = false): string {
  return `${weightLabel(s.weight, unit, isBodyweight)} × ${s.reps}`
}

/** "135 lb", "BW", or "BW+25". */
export function weightLabel(weight: number, unit: Unit, isBodyweight = false): string {
  if (isBodyweight) return weight > 0 ? `BW+${num(weight)}` : 'BW'
  return `${num(weight)} ${unit}`
}

export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString()
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

export function formatDurationShort(ms: number): string {
  const min = Math.round(ms / 60000)
  return min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`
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

export function formatTime(t: number): string {
  return new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function formatRelative(t: number): string {
  const s = Math.round((Date.now() - t) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return formatDate(t)
}

/** Compact list of sets: "135 lb × 8, 8 · 130 lb × 7" (consecutive sets at the same weight are merged). */
export function formatSetList(sets: { weight: number; reps: number }[], unit: Unit, isBodyweight = false): string {
  const runs: { weight: number; reps: number[] }[] = []
  for (const s of sets) {
    const last = runs.at(-1)
    if (last && last.weight === s.weight) last.reps.push(s.reps)
    else runs.push({ weight: s.weight, reps: [s.reps] })
  }
  return runs
    .map((r) => `${weightLabel(r.weight, unit, isBodyweight)} × ${r.reps.join(', ')}`)
    .join(' · ')
}
