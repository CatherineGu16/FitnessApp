import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../db/seed'
import type { Exercise, ExerciseKind, SetEntry, Settings, Unit } from '../db/types'
import { WORKOUT_GAP, workoutStarts } from './stats'
import { buildHistory, currentWorkout, newRecords } from './workouts'

const settings: Settings = { id: 'app', updatedAt: 0, unit: 'lb', repCeiling: 12, weightStep: { lb: 5, kg: 2.5 } }
const exercise = (id: string, kind: ExerciseKind = 'weight'): Exercise => ({ ...SEED_EXERCISES[0], id, kind })
/** Local time on a day in November 2026. */
const at = (date: number, hour: number, minute = 0) => new Date(2026, 10, date, hour, minute).getTime()

let nextId = 0
const set = (exerciseId: string, performedAt: number, weight: number, reps: number, unit: Unit = 'lb'): SetEntry => ({
  id: `s${nextId++}`,
  updatedAt: 0,
  deleted: false,
  exerciseId,
  performedAt,
  weight,
  reps,
  unit,
})

/** History as the app sees it at `now`. */
function historyAt(now: number, sets: SetEntry[], exercises = [exercise('bench')], s = settings) {
  const starts = workoutStarts(sets.map((x) => x.performedAt))
  const lastAt = sets.length ? Math.max(...sets.map((x) => x.performedAt)) : undefined
  return buildHistory(exercises, sets, s, { starts, current: currentWorkout(starts, lastAt, now) })
}

describe('currentWorkout', () => {
  const starts = [at(3, 9), at(5, 18)]
  const lastAt = at(5, 18, 30)

  it('is the latest workout until an hour after its last set', () => {
    expect(currentWorkout(starts, lastAt, lastAt + WORKOUT_GAP)).toBe(at(5, 18))
    expect(currentWorkout(starts, lastAt, lastAt + WORKOUT_GAP + 1)).toBeNull()
  })

  it('counts a set logged after the clock was last read as current', () => {
    expect(currentWorkout(starts, lastAt, lastAt - 5000)).toBe(at(5, 18))
  })

  it('is null with no sets', () => {
    expect(currentWorkout([], undefined, at(5, 18))).toBeNull()
  })
})

describe('buildHistory', () => {
  it('splits the current workout from past ones, newest first, sets in order performed', () => {
    const sets = [
      set('bench', at(3, 9), 135, 8),
      set('bench', at(3, 9, 5), 135, 7),
      set('bench', at(4, 18), 140, 6),
      set('bench', at(5, 7), 145, 5),
      set('bench', at(5, 7, 4), 145, 4),
    ]
    const bench = historyAt(at(5, 7, 10), sets).get('bench')!

    expect(bench.current.map((s) => s.entry.id)).toEqual([sets[3].id, sets[4].id])
    expect(bench.workouts.map((w) => w.workout)).toEqual([at(4, 18), at(3, 9)])
    expect(bench.workouts[1].sets.map((s) => s.reps)).toEqual([8, 7])
    expect(bench.lastSets.map((s) => s.weight)).toEqual([140])
    expect(bench.lastAt).toBe(at(4, 18))
    expect(bench.best?.weight).toBe(145)
  })

  it('keeps a workout that runs past midnight as one', () => {
    const sets = [set('bench', at(3, 23, 30), 135, 8), set('bench', at(4, 0, 15), 135, 8)]
    const bench = historyAt(at(6, 12), sets).get('bench')!
    expect(bench.workouts).toHaveLength(1)
    expect(bench.workouts[0].sets).toHaveLength(2)
  })

  it('files a set logged for an earlier day into that day’s workout', () => {
    const backdated = set('bench', at(3, 9, 10), 135, 6)
    const sets = [set('bench', at(3, 9), 135, 8), set('bench', at(5, 18), 145, 5), backdated]
    const bench = historyAt(at(5, 18, 5), sets).get('bench')!
    expect(bench.workouts).toEqual([{ workout: at(3, 9), sets: [expect.objectContaining({ reps: 8 }), expect.objectContaining({ entry: backdated })] }])
  })

  it("counts every exercise's sets, so another exercise keeps a workout going", () => {
    const sets = [set('bench', at(3, 9), 135, 8), set('row', at(3, 9, 50), 95, 10), set('bench', at(3, 10, 40), 135, 8)]
    const bench = historyAt(at(3, 10, 45), sets, [exercise('bench'), exercise('row')]).get('bench')!
    expect(bench.current).toHaveLength(2)
    expect(bench.workouts).toEqual([])
  })

  it('shows weights in the display unit and keeps the stored set', () => {
    const logged = set('bench', at(3, 9), 100, 5, 'kg')
    const bench = historyAt(at(6, 9), [logged]).get('bench')!
    expect(bench.all[0].weight).toBe(220.5)
    expect(bench.all[0].entry).toBe(logged)
  })

  it('gives untried exercises an empty history and ignores sets for unknown ones', () => {
    const history = historyAt(at(6, 9), [set('gone', at(3, 9), 135, 8)])
    expect([...history.keys()]).toEqual(['bench'])
    expect(history.get('bench')).toMatchObject({ all: [], current: [], workouts: [], usage: { lastAt: 0, count: 0 } })
  })

  describe('next set prefill', () => {
    it('copies the last set of the current workout', () => {
      const sets = [set('bench', at(3, 9), 135, 12), set('bench', at(5, 7), 150, 3)]
      expect(historyAt(at(5, 7, 5), sets).get('bench')!.next).toEqual({ weight: 150, reps: 3 })
    })

    it('uses the suggestion for the first set of a workout', () => {
      const sets = [set('bench', at(1, 9), 135, 12), set('bench', at(3, 9), 135, 12), set('bench', at(3, 9, 5), 135, 12)]
      const bench = historyAt(at(5, 7), sets).get('bench')!
      expect(bench.start).toEqual({ weight: 140, reps: 8, why: 'toppedOut' })
      expect(bench.next).toEqual({ weight: 140, reps: 8 })
    })

    it.each<[ExerciseKind, Unit, { weight: number; reps: number }]>([
      ['weight', 'lb', { weight: 45, reps: 8 }],
      ['assisted', 'kg', { weight: 20, reps: 8 }],
      ['time', 'lb', { weight: 0, reps: 30 }],
    ])('falls back to the %s defaults (%s) for a first-ever set', (kind, unit, expected) => {
      const history = historyAt(at(5, 7), [], [exercise('x', kind)], { ...settings, unit })
      expect(history.get('x')!.next).toEqual(expected)
    })
  })
})

describe('newRecords', () => {
  const live = { kind: 'weight' as const, unit: 'lb' as const, backdated: false }
  const before = (kind: ExerciseKind, ...sets: SetEntry[]) => historyAt(at(6, 9), sets, [exercise('x', kind)]).get('x')!
  const logged = (weight: number, reps: number, unit: Unit = 'lb') => ({ weight, reps, unit })

  it('treats the first set ever as a baseline, not a PR', () => {
    expect(newRecords(before('weight'), logged(135, 8), live)).toEqual([])
  })

  it('names a heavier load as a weight PR, and more reps at the same load or harder as a reps PR', () => {
    const history = before('weight', set('x', at(3, 9), 135, 12))
    expect(newRecords(history, logged(140, 8), live)).toEqual(['weight'])
    expect(newRecords(history, logged(135, 13), live)).toEqual(['reps'])
    expect(newRecords(history, logged(135, 12), live)).toEqual([])
    // A heavier set's reps count too: 12 at 135 lb means 12 at 130 lb isn't more.
    expect(newRecords(history, logged(130, 12), live)).toEqual([])
    expect(newRecords(history, logged(130, 13), live)).toEqual(['reps'])
  })

  it('counts less assistance as heavier', () => {
    const history = before('assisted', set('x', at(3, 9), 40, 10))
    expect(newRecords(history, logged(35, 8), { ...live, kind: 'assisted' })).toEqual(['weight'])
    expect(newRecords(history, logged(45, 10), { ...live, kind: 'assisted' })).toEqual([])
  })

  it('counts a longer hold, and never weight, for a timed exercise', () => {
    const history = before('time', set('x', at(3, 9), 0, 60))
    expect(newRecords(history, logged(10, 65), { ...live, kind: 'time' })).toEqual(['reps'])
  })

  it('compares in the display unit', () => {
    const history = before('weight', set('x', at(3, 9), 100, 5, 'kg'))
    expect(newRecords(history, logged(225, 5), live)).toEqual(['weight'])
    expect(newRecords(history, logged(100, 5, 'kg'), live)).toEqual([])
  })

  it('never makes a set logged for an earlier day a PR', () => {
    const history = before('weight', set('x', at(3, 9), 135, 8))
    expect(newRecords(history, logged(200, 8), { ...live, backdated: true })).toEqual([])
  })
})
