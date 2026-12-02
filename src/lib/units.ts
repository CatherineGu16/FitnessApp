import type { Unit } from '../db/types'

const LB_PER_KG = 2.2046226218

export function convertWeight(weight: number, from: Unit, to: Unit): number {
  if (from === to) return weight
  return from === 'kg' ? weight * LB_PER_KG : weight / LB_PER_KG
}

/**
 * A stored weight in the user's display unit. In the same unit it's kept exact (to 0.01), so
 * 21.25 kg with micro-plates stays 21.25. Only a converted weight is rounded, to the nearest 0.5,
 * so 135 lb reads as 61 kg rather than 61.23.
 */
export function displayWeight(weight: number, from: Unit, to: Unit): number {
  if (from === to) return Math.round(weight * 100) / 100
  return Math.round(convertWeight(weight, from, to) * 2) / 2
}

/** Display a stored weight in the user's preferred unit, e.g. "135 lb". */
export function formatWeight(weight: number, from: Unit, to: Unit): string {
  return `${displayWeight(weight, from, to)} ${to}`
}
