import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../db/seed'
import type { SetEntry } from '../db/types'
import { formatSetList } from './format'
import { doneFirst, lastSessionByArea } from './history'

const set = (exerciseId: string, sessionId: string, performedAt: number, weight = 50, reps = 10): SetEntry => ({
  id: `${sessionId}-${performedAt}`,
  exerciseId,
  sessionId,
  performedAt,
  weight,
  reps,
  unit: 'lb',
  updatedAt: performedAt,
  deleted: false,
})

describe('lastSessionByArea', () => {
  const sets = [
    set('seed:barbell-curl', 'old', 1, 40),
    set('seed:barbell-curl', 'arms-day', 10, 50, 10),
    set('seed:barbell-curl', 'arms-day', 11, 50, 9),
    set('seed:tricep-pushdown', 'arms-day', 12, 60, 12),
    set('seed:back-squat', 'leg-day', 20, 185, 5),
    set('seed:leg-press', 'leg-day', 21, 270, 10),
    set('seed:hammer-curl', 'today', 30, 30, 12),
  ]

  it('finds the latest session per area, skipping the active one', () => {
    const areas = lastSessionByArea(SEED_EXERCISES, sets, 'today')
    expect(areas.map((a) => a.label)).toEqual(['Arms', 'Legs'])
    const arms = areas[0]
    expect(arms.sessionId).toBe('arms-day')
    expect(arms.exercises.map((e) => e.exercise.name)).toEqual(['Barbell Curl', 'Tricep Pushdown'])
    expect(arms.exercises[0].sets.map((s) => s.reps)).toEqual([10, 9])
    // Legs merges quads/hamstrings/glutes/calves
    expect(areas[1].exercises.map((e) => e.exercise.name)).toEqual(['Back Squat', 'Leg Press'])
  })

  it('includes the active session when not excluded', () => {
    expect(lastSessionByArea(SEED_EXERCISES, sets)[0].sessionId).toBe('today')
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
    expect(formatSetList([{ weight: 0, reps: 10 }, { weight: 0, reps: 9 }], 'lb', true)).toBe('BW × 10, 9')
  })
})
