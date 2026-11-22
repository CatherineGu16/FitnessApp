import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../db/seed'
import { groupExercises, orderKeys, sortExercises } from './grouping'
import { buildIndex, searchExercises } from './search'
import { bestSet, detectPRs, e1rm, lastSessionSets, norm, progressSeries, records, suggestStart, topSet } from './stats'

const s = (reps: number, weight: number, performedAt: number, sessionId = 'a') => ({ reps, weight, performedAt, sessionId })

describe('stats', () => {
  it('computes Epley 1RM', () => {
    expect(e1rm(100, 1)).toBe(100)
    expect(e1rm(100, 10)).toBeCloseTo(133.33, 2)
    expect(e1rm(0, 20)).toBe(0)
  })

  it('normalizes units for display', () => {
    expect(norm({ reps: 5, weight: 100, unit: 'kg', performedAt: 1, sessionId: 'x' }, 'lb').weight).toBe(220.5)
  })

  it('picks the heaviest set, tie-broken by reps', () => {
    expect(topSet([s(10, 135, 1), s(8, 155, 2), s(9, 155, 3), s(12, 95, 4)])).toMatchObject({ reps: 9, weight: 155 })
  })

  it('finds the last session, skipping the active one', () => {
    const sets = [s(8, 135, 1, 'old'), s(7, 135, 2, 'old'), s(9, 135, 10, 'prev'), s(5, 135, 20, 'active')]
    expect(lastSessionSets(sets).map((x) => x.sessionId)).toEqual(['active'])
    expect(lastSessionSets(sets, 'active').map((x) => x.reps)).toEqual([9])
    expect(lastSessionSets([], 'x')).toEqual([])
  })

  it('suggests +1 rep below the ceiling and +weight at it', () => {
    const opts = { repCeiling: 12, step: 5, isBodyweight: false }
    expect(suggestStart({ weight: 135, reps: 8 }, opts)).toEqual({ weight: 135, reps: 9, reason: 'reps' })
    expect(suggestStart({ weight: 135, reps: 12 }, opts)).toEqual({ weight: 140, reps: 8, reason: 'weight' })
    expect(suggestStart({ weight: 0, reps: 20 }, { ...opts, isBodyweight: true })).toEqual({ weight: 0, reps: 21, reason: 'reps' })
    expect(suggestStart(undefined, opts)).toBeUndefined()
  })

  it('computes best set and records', () => {
    const sets = [s(12, 95, 1), s(5, 155, 2), s(8, 135, 3)]
    // 155×5 ≈ 180.8 e1RM beats 135×8 = 171
    expect(bestSet(sets)).toMatchObject({ weight: 155, reps: 5 })
    expect(bestSet([s(10, 0, 1), s(15, 0, 2)])).toMatchObject({ reps: 15 })
    const r = records(sets)
    expect(r.maxReps?.reps).toBe(12)
    expect(r.heaviest?.weight).toBe(155)
    expect(r.bestE1rm?.set.weight).toBe(155)
  })

  it('detects PRs, but not on the very first set', () => {
    const prev = [s(8, 135, 1), s(5, 155, 2)]
    expect(detectPRs(s(5, 135, 3), [])).toEqual([])
    expect(detectPRs(s(3, 160, 3), prev)).toEqual(['weight'])
    expect(detectPRs(s(5, 165, 3), prev)).toEqual(['weight', 'e1rm'])
    expect(detectPRs(s(9, 135, 3), prev)).toEqual(['reps'])
    expect(detectPRs(s(14, 135, 3), prev)).toEqual(['reps', 'e1rm'])
    expect(detectPRs(s(6, 135, 3), prev)).toEqual([])
    expect(detectPRs(s(16, 0, 3), [s(15, 0, 1)])).toEqual(['reps'])
  })

  it('builds one progress point per session', () => {
    const pts = progressSeries([s(8, 135, 5, 'b'), s(10, 135, 1, 'a'), s(6, 145, 6, 'b')])
    expect(pts.map((p) => p.sessionId)).toEqual(['a', 'b'])
    expect(pts[1]).toMatchObject({ topWeight: 145, maxReps: 8 })
  })
})

describe('grouping', () => {
  const usage = new Map([
    ['seed:incline-bench-press', { lastAt: 100, count: 1 }],
    ['seed:push-up', { lastAt: 50, count: 9 }],
  ])

  it('orders keys by saved order, unknown keys after in default order', () => {
    expect(orderKeys(['a', 'b', 'c', 'd'], (x) => x, ['c', 'a'])).toEqual(['c', 'a', 'b', 'd'])
  })

  it('groups by body part and sub-group', () => {
    const sections = groupExercises(SEED_EXERCISES, { mode: 'bodyPart', sortMode: 'custom', groupOrder: [], usage })
    expect(sections.map((x) => x.key)).toEqual(['bp:upper', 'bp:lower', 'bp:core', 'bp:full'])
    expect(sections[0].groups.map((g) => g.label)).toEqual(['Chest', 'Back', 'Shoulders', 'Arms'])
    expect(sections[0].groups[0].exercises[0].name).toBe('Bench Press')
    const total = sections.flatMap((x) => x.groups).reduce((n, g) => n + g.exercises.length, 0)
    expect(total).toBe(SEED_EXERCISES.length)
  })

  it('groups by movement and respects a custom group order', () => {
    const [only] = groupExercises(SEED_EXERCISES, { mode: 'movement', sortMode: 'custom', groupOrder: ['mv:pull'], usage })
    expect(only.groups.map((g) => g.label)).toEqual(['Pull', 'Push', 'Legs', 'Core', 'Other'])
    const total = only.groups.reduce((n, g) => n + g.exercises.length, 0)
    expect(total).toBe(SEED_EXERCISES.length)
  })

  it('sorts within a group', () => {
    const chest = SEED_EXERCISES.filter((e) => e.subGroup === 'chest')
    expect(sortExercises(chest, 'alpha', usage)[0].name).toBe('Bench Press')
    expect(sortExercises(chest, 'recent', usage)[0].name).toBe('Incline Bench Press')
    expect(sortExercises(chest, 'mostUsed', usage)[0].name).toBe('Push-Up')
  })
})

describe('search', () => {
  const idx = buildIndex(SEED_EXERCISES)
  it('fuzzy-matches names and aliases', () => {
    expect(searchExercises(idx, 'bench').slice(0, 3).map((e) => e.name)).toContain('Bench Press')
    expect(searchExercises(idx, 'rdl')[0].name).toBe('Romanian Deadlift')
    expect(searchExercises(idx, 'ohp')[0].name).toBe('Overhead Press')
    expect(searchExercises(idx, 'pulup')[0].name).toBe('Pull-Up')
    expect(searchExercises(idx, '  ')).toEqual([])
  })
})
