import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../db/seed'
import { formatSetList } from './format'
import { areaExercises, doneByArea, doneFirst } from './history'

describe('doneByArea', () => {
  it('groups done exercises by area in standard order, most recent first, skipping untouched areas', () => {
    const lastAt = new Map([
      ['seed:back-squat', 30],
      ['seed:tricep-pushdown', 12],
      ['seed:barbell-curl', 11],
      ['seed:leg-press', 21],
    ])
    const areas = doneByArea(SEED_EXERCISES, (id) => lastAt.get(id))
    expect(areas.map((a) => [a.label, a.lastAt])).toEqual([
      ['Arms', 12],
      ['Legs', 30],
    ])
    expect(areas[0].exercises.map((e) => e.name)).toEqual(['Tricep Pushdown', 'Barbell Curl'])
    // Legs merges quads/hamstrings/glutes/calves
    expect(areas[1].exercises.map((e) => e.name)).toEqual(['Back Squat', 'Leg Press'])
  })
})

describe('areaExercises', () => {
  it('splits an area into done (most recent first) and untried, ignoring other areas', () => {
    const lastAt = new Map([['seed:tricep-pushdown', 5], ['seed:barbell-curl', 9], ['seed:back-squat', 20]])
    const { done, untried } = areaExercises(SEED_EXERCISES, 'arms', (id) => lastAt.get(id))
    expect(done.map((e) => e.id)).toEqual(['seed:barbell-curl', 'seed:tricep-pushdown'])
    expect(untried.length).toBeGreaterThan(0)
    expect([...done, ...untried].every((e) => e.subGroup === 'arms')).toBe(true)
  })

  it('merges lower-body sub-groups into legs', () => {
    const { untried } = areaExercises(SEED_EXERCISES, 'legs', () => undefined)
    expect(new Set(untried.map((e) => e.subGroup))).toEqual(new Set(['quads', 'hamstrings', 'glutes', 'calves']))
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
    expect(formatSetList([{ weight: 0, reps: 45 }, { weight: 0, reps: 75 }], 'lb', 'time')).toBe('45s, 1:15')
  })
})
