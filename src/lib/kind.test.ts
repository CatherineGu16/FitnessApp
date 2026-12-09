import { describe, expect, it } from 'vitest'
import type { ExerciseKind } from '../db/types'
import { formatSet, startHint } from './format'
import { EXERCISE_KINDS, kindPolicy, mergeCheck, weightCounts } from './kind'
import { load } from './stats'

const ex = (kind: ExerciseKind) => ({ name: kindPolicy(kind).name, kind })

describe('kind policy', () => {
  it('lists every kind in picker order', () => {
    expect(EXERCISE_KINDS).toEqual(['weight', 'bodyweight', 'assisted', 'time'])
  })

  it.each<[ExerciseKind, number, number]>([
    ['weight', 100, 90],
    ['bodyweight', 25, 10],
    ['assisted', 20, 40],
  ])('ranks a harder %s load above an easier one', (kind, harder, easier) => {
    expect(load(harder, kind)).toBeGreaterThan(load(easier, kind))
  })

  it('ignores weight on a timed hold', () => {
    expect(load(50, 'time')).toBe(load(0, 'time'))
  })

  it.each<[ExerciseKind, number, boolean]>([
    ['weight', 135, true],
    ['weight', 0, false],
    ['bodyweight', 25, true],
    ['bodyweight', 0, false],
    ['assisted', 40, true],
    ['assisted', 0, true],
    ['time', 10, false],
  ])('%s at %d: weight counts toward records is %s', (kind, weight, expected) => {
    expect(weightCounts(weight, kind)).toBe(expected)
  })

  it.each<[ExerciseKind, 'lb' | 'kg', { weight: number; reps: number }]>([
    ['weight', 'lb', { weight: 45, reps: 8 }],
    ['weight', 'kg', { weight: 20, reps: 8 }],
    ['bodyweight', 'lb', { weight: 0, reps: 8 }],
    ['assisted', 'lb', { weight: 40, reps: 8 }],
    ['assisted', 'kg', { weight: 20, reps: 8 }],
    ['time', 'lb', { weight: 0, reps: 30 }],
  ])('prefills a first %s set in %s', (kind, unit, expected) => {
    expect(kindPolicy(kind).firstSetDefaults(unit)).toEqual(expected)
  })

  it.each<[ExerciseKind, { weight: number; reps: number }, string]>([
    ['weight', { weight: 135, reps: 8 }, '135 lb × 8'],
    ['bodyweight', { weight: 0, reps: 15 }, 'BW × 15'],
    ['bodyweight', { weight: 25, reps: 8 }, 'BW+25 × 8'],
    ['assisted', { weight: 40, reps: 8 }, '40 lb assist × 8'],
    ['assisted', { weight: 0, reps: 8 }, 'BW × 8'],
    ['time', { weight: 0, reps: 65 }, '1:05'],
  ])('formats a %s set', (kind, set, expected) => {
    expect(formatSet(set, 'lb', kind)).toBe(expected)
  })

  it('names PRs and records in each kind’s terms', () => {
    expect(kindPolicy('assisted').prLabels.weight).toBe('Least assistance')
    expect(kindPolicy('time').prLabels.reps).toBe('Longest hold')
    expect(kindPolicy('weight').prLabels.reps).toBe('Most reps at this weight')
    expect(kindPolicy('assisted').prLabels.reps).toBe('Most reps at this assistance')
    expect(kindPolicy('time').recordLabels.weight).toBeNull()
    expect(kindPolicy('assisted').metricLabels.topWeight).toBe('Assistance')
  })
})

describe('startHint', () => {
  const up = { weight: 50, reps: 8, change: 'up' as const }
  const down = { weight: 40, reps: 8, change: 'down' as const }
  const same = (weight: number) => ({ weight, reps: 9, change: 'same' as const })

  it.each<[ExerciseKind, Parameters<typeof startHint>[0], string]>([
    ['weight', undefined, 'First time'],
    ['weight', up, '+5 lb'],
    ['weight', down, '−5 lb'],
    ['weight', same(135), 'Same weight'],
    ['bodyweight', up, '+5 lb'],
    ['bodyweight', same(0), 'Beat your last'],
    ['assisted', up, '−5 lb assist'],
    ['assisted', down, '+5 lb assist'],
    ['assisted', same(0), 'Beat your last'],
    ['assisted', same(40), 'Same weight'],
    ['time', same(0), '+0:05'],
  ])('%s: %j reads %s', (kind, start, expected) => {
    expect(startHint(start, kind, 5, 'lb')).toBe(expected)
  })
})

describe('mergeCheck', () => {
  const pairs = EXERCISE_KINDS.flatMap((from) => EXERCISE_KINDS.map((into) => [from, into] as const))

  it.each(pairs)('%s into %s', (from, into) => {
    const check = mergeCheck(ex(from), ex(into))
    const mixesHoldsAndReps = (from === 'time') !== (into === 'time')
    expect(check.ok).toBe(!mixesHoldsAndReps)
    if (check.ok) expect(check.warning === null).toBe(from === into)
    else expect(check.reason).toMatch(/^Can't merge/)
  })

  it('explains what the weights will mean after merging', () => {
    expect(mergeCheck(ex('weight'), ex('assisted'))).toEqual({
      ok: true,
      warning: 'Assisted is assisted, so the weights you logged will count as assistance (less is better).',
    })
    expect(mergeCheck(ex('weight'), ex('time'))).toEqual({ ok: false, reason: "Can't merge: Timed is timed and Weighted is weighted." })
  })
})
