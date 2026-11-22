import type { Unit } from '../db/types'

const LB_PER_KG = 2.2046226218

export function convertWeight(weight: number, from: Unit, to: Unit): number {
  if (from === to) return weight
  return from === 'kg' ? weight * LB_PER_KG : weight / LB_PER_KG
}

/** Round to the nearest 0.5 for display so conversions like 135 lb → 61.2 kg stay readable. */
export function roundForDisplay(weight: number): number {
  return Math.round(weight * 2) / 2
}

/** Display a stored weight in the user's preferred unit, e.g. "135 lb". */
export function formatWeight(weight: number, from: Unit, to: Unit): string {
  const w = roundForDisplay(convertWeight(weight, from, to))
  return `${Number.isInteger(w) ? w : w.toFixed(1)} ${to}`
}
