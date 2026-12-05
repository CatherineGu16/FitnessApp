import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../db/seed'
import { SPLIT_BY_KEY } from '../db/taxonomy'
import { formatSetList } from './format'
import { doneByGroup, doneFirst, untried } from './history'

const lastAt = new Map([
  ['seed:back-squat', 30],
  ['seed:tricep-pushdown', 12],
  ['seed:barbell-curl', 11],
  ['seed:leg-press', 21],
  ['seed:bench-press', 8],
])
const seen = (id: string) => lastAt.get(id)
const groups = (key: string) => SPLIT_BY_KEY[key as keyof typeof SPLIT_BY_KEY].groups

describe('doneByGroup', () => {
  it('groups done exercises by body area in standard order, most recent first, skipping empty areas', () => {
    const areas = doneByGroup(SEED_EXERCISES, groups('bodyPart'), seen)
    expect(areas.map((a) => [a.label, a.lastAt])).toEqual([
      ['Chest', 8],
      ['Arms', 12],
      ['Legs', 30],
    ])
    expect(areas[1].exercises.map((e) => e.name)).toEqual(['Triceps Pushdown', 'Barbell Curl'])
    // Legs merges quads/hamstrings/glutes/adductors/calves
    expect(areas[2].exercises.map((e) => e.name)).toEqual(['Back Squat', 'Leg Press'])
  })

  it('groups by push/pull/legs using the movement tag', () => {
    const ppl = doneByGroup(SEED_EXERCISES, groups('ppl'), seen)
    expect(ppl.map((g) => [g.label, g.exercises.map((e) => e.name)])).toEqual([
      ['Push', ['Triceps Pushdown', 'Bench Press']],
      ['Pull', ['Barbell Curl']],
      ['Legs', ['Back Squat', 'Leg Press']],
    ])
  })

  it('groups by upper/lower and the Arnold split', () => {
    expect(doneByGroup(SEED_EXERCISES, groups('upperLower'), seen).map((g) => g.label)).toEqual(['Upper', 'Lower'])
    expect(doneByGroup(SEED_EXERCISES, groups('arnold'), seen).map((g) => [g.label, g.exercises.length])).toEqual([
      ['Chest & Back', 1],
      ['Shoulders & Arms', 2],
      ['Legs', 2],
    ])
  })
})

describe('untried', () => {
  it('lists a group\'s exercises not done yet, A–Z', () => {
    const push = groups('ppl').find((g) => g.key === 'push')!
    const list = untried(SEED_EXERCISES, push.matches, seen)
    expect(list.every((e) => e.movement === 'push')).toBe(true)
    expect(list.map((e) => e.id)).not.toContain('seed:bench-press')
    const names = list.map((e) => e.name)
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
    expect(names[0]).toBe('Arnold Press')
  })
})

describe('doneFirst', () => {
  it('puts done exercises first, most recent first, keeping the rest in order', () => {
    const lastAt = new Map([['c', 5], ['a', 9]])
    const out = doneFirst([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], (id) => lastAt.get(id))
    expect(out.map((x) => x.id)).toEqual(['a', 'c', 'b', 'd'])
  })
})

describe('formatSetList', () => {
  it('merges consecutive sets at the same weight', () => {
    expect(formatSetList([{ weight: 135, reps: 8 }, { weight: 135, reps: 8 }, { weight: 130, reps: 7 }], 'lb')).toBe('135 lb × 8, 8 · 130 lb × 7')
    expect(formatSetList([{ weight: 0, reps: 10 }, { weight: 0, reps: 9 }], 'lb', 'bodyweight')).toBe('BW × 10, 9')
  })

  it('writes assisted sets as assistance and timed sets as durations', () => {
    expect(formatSetList([{ weight: 40, reps: 8 }, { weight: 40, reps: 7 }, { weight: 0, reps: 3 }], 'lb', 'assisted')).toBe('40 lb assist × 8, 7 · BW × 3')
    expect(formatSetList([{ weight: 0, reps: 45 }, { weight: 0, reps: 75 }], 'lb', 'time')).toBe('0:45, 1:15')
  })
})
