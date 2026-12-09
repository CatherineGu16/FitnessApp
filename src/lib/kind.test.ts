import { describe, expect, it } from 'vitest'
import type { ExerciseKind } from '../db/types'
import { formatSet, nextSetHint, startHint } from './format'
import { EXERCISE_KINDS, kindPolicy, mergeCheck, weightCounts } from './kind'
import { load, type SuggestionReason } from './stats'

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
  const opts = { unit: 'lb' as const, step: 5, repCeiling: 12 }
  const s = (why: SuggestionReason) => ({ weight: 135, reps: 8, why })

  it.each<[ExerciseKind, Parameters<typeof startHint>[0], string]>([
    ['weight', undefined, 'First time: pick a weight you can do 8 times'],
    ['assisted', undefined, 'First time: pick an assistance you can do 8 reps with'],
    ['bodyweight', undefined, 'First time'],
    ['time', undefined, 'First time'],
    ['weight', s('toppedOut'), 'Hit 12 on every set twice → +5 lb'],
    ['weight', s('toppedOutOnce'), 'Hit 12 on every set once: repeat to go up'],
    ['bodyweight', s('toppedOut'), 'Hit 12 on every set twice → +5 lb'],
    ['assisted', s('toppedOut'), 'Hit 12 on every set twice → 5 lb less assist'],
    ['weight', s('missed'), 'Missed 8 on every set → −5 lb'],
    ['assisted', s('missed'), 'Missed 8 on every set → 5 lb more assist'],
    ['weight', s('inRange'), 'Beat your weakest set by one rep'],
    ['bodyweight', s('moreReps'), 'Beat your weakest set by one rep'],
    ['weight', s('someShort'), 'Get every set to 8 first'],
    ['weight', s('atLightest'), 'Lightest it goes: aim for 8'],
    ['time', s('longerHold'), '5 seconds past your longest hold'],
  ])('%s: %j reads %s', (kind, start, expected) => {
    expect(startHint(start, kind, opts)).toBe(expected)
  })

  it('names the raised target on a light weight', () => {
    expect(startHint({ weight: 15, reps: 13, why: 'buildingReps', topReps: 15 }, 'weight', opts)).toBe('5 lb is a big jump at 15 lb: build to 15 reps first')
    expect(startHint({ weight: 20, reps: 8, why: 'toppedOut', topReps: 15 }, 'weight', opts)).toBe('Hit 15 on every set twice → +5 lb')
  })

  it('uses your rep range and weight step', () => {
    expect(startHint(s('toppedOut'), 'weight', { unit: 'kg', step: 2.5, repCeiling: 15 })).toBe('Hit 15 on every set twice → +2.5 kg')
    expect(startHint(s('someShort'), 'weight', { unit: 'kg', step: 2.5, repCeiling: 15 })).toBe('Get every set to 11 first')
  })
})

describe('nextSetHint', () => {
  const opts = { unit: 'lb' as const, step: 5, repCeiling: 12 }
  const last = { weight: 140, reps: 14 }

  it.each<[ExerciseKind, Parameters<typeof nextSetHint>[0], { weight: number; reps: number }, string]>([
    ['weight', { weight: 140, reps: 8, why: 'warmUpDone' }, { weight: 95, reps: 10 }, 'Warm-up done: your working weight'],
    ['weight', { weight: 140, reps: 9, why: 'match' }, { weight: 140, reps: 9 }, 'Match your last set'],
    ['time', { weight: 0, reps: 45, why: 'match' }, { weight: 0, reps: 45 }, 'Match your last hold'],
    ['weight', { weight: 135, reps: 8, why: 'underRange' }, { weight: 140, reps: 6 }, 'Under 8 → −5 lb for the rest'],
    ['assisted', { weight: 45, reps: 8, why: 'underRange' }, { weight: 40, reps: 6 }, 'Under 8 → 5 lb more assist for the rest'],
    ['weight', { weight: 145, reps: 8, why: 'tooLight' }, last, '14 at 140 lb is too light → +5 lb'],
  ])('%s: %j reads %s', (kind, next, lastSet, expected) => {
    expect(nextSetHint(next, lastSet, kind, opts)).toBe(expected)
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
