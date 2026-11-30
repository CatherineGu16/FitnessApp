import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../db/seed'
import { buildIndex, searchExercises } from './search'
import { bestSet, dayKey, detectPRs, e1rm, lastDaySets, norm, progressSeries, records, suggestStart, topSet } from './stats'

const s = (reps: number, weight: number, performedAt: number, day = 'a') => ({ reps, weight, performedAt, day })
/** Local time on a day in November 2026. */
const at = (date: number, hour: number) => new Date(2026, 10, date, hour).getTime()

describe('stats', () => {
  it('computes Epley 1RM', () => {
    expect(e1rm(100, 1)).toBe(100)
    expect(e1rm(100, 10)).toBeCloseTo(133.33, 2)
    expect(e1rm(0, 20)).toBe(0)
  })

  it('normalizes units for display', () => {
    expect(norm({ reps: 5, weight: 100, unit: 'kg', performedAt: 1 }, 'lb').weight).toBe(220.5)
    expect(norm({ reps: 5, weight: 100, unit: 'lb', performedAt: at(3, 23) }, 'lb').day).toBe('2026-11-03')
  })

  it('picks the heaviest set, tie-broken by reps', () => {
    expect(topSet([s(10, 135, 1), s(8, 155, 2), s(9, 155, 3), s(12, 95, 4)])).toMatchObject({ reps: 9, weight: 155 })
  })

  it('finds the last day an exercise was done, skipping today', () => {
    const sets = [s(8, 135, at(1, 9)), s(9, 135, at(5, 20)), s(7, 135, at(5, 7)), s(5, 135, at(9, 18))]
    expect(lastDaySets(sets).map((x) => x.reps)).toEqual([5])
    // Morning and evening of the same day are one workout, in the order performed.
    expect(lastDaySets(sets, dayKey(at(9, 6))).map((x) => x.reps)).toEqual([7, 9])
    expect(lastDaySets([], 'x')).toEqual([])
  })

  it('suggests +1 rep below the ceiling and +weight at it', () => {
    const opts = { repCeiling: 12, step: 5, kind: 'weight' as const }
    expect(suggestStart({ weight: 135, reps: 8 }, opts)).toEqual({ weight: 135, reps: 9, reason: 'reps' })
    expect(suggestStart({ weight: 135, reps: 12 }, opts)).toEqual({ weight: 140, reps: 8, reason: 'weight' })
    expect(suggestStart({ weight: 0, reps: 20 }, { ...opts, kind: 'bodyweight' })).toEqual({ weight: 0, reps: 21, reason: 'reps' })
    expect(suggestStart(undefined, opts)).toBeUndefined()
  })

  it('takes assistance off at the rep ceiling, and adds time to holds', () => {
    const opts = { repCeiling: 12, step: 5, kind: 'assisted' as const }
    expect(suggestStart({ weight: 40, reps: 8 }, opts)).toEqual({ weight: 40, reps: 9, reason: 'reps' })
    expect(suggestStart({ weight: 40, reps: 12 }, opts)).toEqual({ weight: 35, reps: 8, reason: 'weight' })
    expect(suggestStart({ weight: 3, reps: 12 }, opts)).toEqual({ weight: 0, reps: 8, reason: 'weight' })
    // Unassisted already: just add reps.
    expect(suggestStart({ weight: 0, reps: 12 }, opts)).toEqual({ weight: 0, reps: 13, reason: 'reps' })
    expect(suggestStart({ weight: 0, reps: 45 }, { ...opts, kind: 'time' })).toEqual({ weight: 0, reps: 50, reason: 'reps' })
  })

  it('treats less assistance as better', () => {
    const sets = [s(10, 50, 1), s(6, 30, 2), s(8, 30, 3), s(12, 60, 4)]
    expect(topSet(sets, 'assisted')).toMatchObject({ weight: 30, reps: 8 })
    expect(bestSet(sets, 'assisted')).toMatchObject({ weight: 30, reps: 8 })
    const r = records(sets, 'assisted')
    expect(r.heaviest).toMatchObject({ weight: 30 })
    expect(r.maxReps?.reps).toBe(12)
    expect(r.bestE1rm).toBeUndefined()
    // Fully unassisted beats any assistance.
    expect(records([...sets, s(3, 0, 5)], 'assisted').heaviest).toMatchObject({ weight: 0 })
    expect(detectPRs(s(5, 25, 9), sets, 'assisted')).toEqual(['weight'])
    expect(detectPRs(s(9, 30, 9), sets, 'assisted')).toEqual(['reps'])
    expect(detectPRs(s(9, 50, 9), sets, 'assisted')).toEqual([])
  })

  it('tracks timed holds by duration only', () => {
    const holds = [s(30, 0, 1), s(45, 0, 2)]
    expect(bestSet(holds, 'time')).toMatchObject({ reps: 45 })
    expect(records(holds, 'time')).toEqual({ maxReps: holds[1] })
    expect(detectPRs(s(50, 0, 3), holds, 'time')).toEqual(['reps'])
    expect(detectPRs(s(40, 0, 3), holds, 'time')).toEqual([])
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

  it('builds one progress point per day', () => {
    const pts = progressSeries([s(8, 135, 5, 'b'), s(10, 135, 1, 'a'), s(6, 145, 6, 'b')])
    expect(pts.map((p) => p.day)).toEqual(['a', 'b'])
    expect(pts[1]).toMatchObject({ topWeight: 145, maxReps: 8 })
  })

  it('flags record days the right way round for assisted and timed exercises', () => {
    const assisted = progressSeries([s(8, 50, 1, 'a'), s(8, 40, 2, 'b'), s(10, 45, 3, 'c')], 'assisted')
    expect(assisted.map((p) => p.topWeight)).toEqual([50, 40, 45])
    expect(assisted.map((p) => p.records)).toEqual([[], ['topWeight'], ['maxReps']])
    expect(assisted.every((p) => p.e1rm === 0)).toBe(true)
    const holds = progressSeries([s(30, 0, 1, 'a'), s(45, 0, 2, 'b')], 'time')
    expect(holds.map((p) => p.records)).toEqual([[], ['maxReps']])
  })

  it('flags days that set a new record per metric, the first day is a baseline', () => {
    const pts = progressSeries([s(10, 135, 1, 'a'), s(8, 145, 2, 'b'), s(12, 135, 3, 'c'), s(9, 140, 4, 'd')])
    expect(pts.map((p) => p.records)).toEqual([[], ['topWeight', 'e1rm'], ['maxReps', 'e1rm'], []])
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
