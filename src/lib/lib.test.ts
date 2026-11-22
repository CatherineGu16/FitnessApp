import { describe, expect, it } from 'vitest'
import { newId } from './id'
import { convertWeight, formatWeight } from './units'

describe('units', () => {
  it('converts between lb and kg', () => {
    expect(convertWeight(100, 'kg', 'lb')).toBeCloseTo(220.46, 2)
    expect(convertWeight(220.46226218, 'lb', 'kg')).toBeCloseTo(100, 5)
    expect(convertWeight(135, 'lb', 'lb')).toBe(135)
  })

  it('formats for display rounded to 0.5', () => {
    expect(formatWeight(135, 'lb', 'lb')).toBe('135 lb')
    expect(formatWeight(135, 'lb', 'kg')).toBe('61 kg')
    expect(formatWeight(62.5, 'kg', 'kg')).toBe('62.5 kg')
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
