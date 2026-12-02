import { describe, expect, it } from 'vitest'
import { newId } from './id'
import { formatSet } from './format'
import { dayKey, norm, onDay } from './stats'
import { convertWeight, displayWeight, formatWeight } from './units'

describe('units', () => {
  it('converts between lb and kg', () => {
    expect(convertWeight(100, 'kg', 'lb')).toBeCloseTo(220.46, 2)
    expect(convertWeight(220.46226218, 'lb', 'kg')).toBeCloseTo(100, 5)
    expect(convertWeight(135, 'lb', 'lb')).toBe(135)
  })

  it('keeps same-unit weights exact and rounds only converted ones to 0.5', () => {
    expect(formatWeight(135, 'lb', 'lb')).toBe('135 lb')
    expect(formatWeight(135, 'lb', 'kg')).toBe('61 kg')
    expect(formatWeight(62.5, 'kg', 'kg')).toBe('62.5 kg')
    // Micro-plates: 21.25 kg must not become 21.5.
    expect(displayWeight(21.25, 'kg', 'kg')).toBe(21.25)
    expect(displayWeight(102.37, 'lb', 'lb')).toBe(102.37)
    expect(displayWeight(21.25, 'kg', 'lb')).toBe(47)
    expect(formatSet({ weight: 21.25, reps: 5 }, 'kg')).toBe('21.25 kg × 5')
    expect(norm({ weight: 21.25, reps: 5, unit: 'kg', performedAt: 1 }, 'kg').weight).toBe(21.25)
  })
})

describe('onDay', () => {
  it('lands on the chosen calendar day at any time of day, all year (DST changeovers included)', () => {
    for (let d = new Date(2026, 0, 1); d.getFullYear() === 2026; d.setDate(d.getDate() + 1)) {
      const day = dayKey(d.getTime())
      for (const hour of [0, 1, 2, 3, 12, 23]) {
        const now = new Date(2026, 5, 15, hour, 30).getTime()
        expect(dayKey(onDay(day, now)), `${day} at ${hour}:30`).toBe(day)
      }
    }
  })
})

describe('newId', () => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

  it('returns a v4 uuid', () => {
    expect(newId()).toMatch(UUID)
  })

  it('falls back when randomUUID is unavailable (plain-http LAN testing)', () => {
    // Shadow the prototype method with an own property, as in an insecure (http) browser context.
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    try {
      const ids = new Set(Array.from({ length: 50 }, newId))
      expect(ids.size).toBe(50)
      for (const id of ids) expect(id).toMatch(UUID)
    } finally {
      delete (crypto as { randomUUID?: unknown }).randomUUID
    }
    expect(typeof crypto.randomUUID).toBe('function')
  })
})
