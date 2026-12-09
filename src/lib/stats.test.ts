import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from '../db/seed'
import { buildIndex, findExercises, searchExercises } from './search'
import { bestE1rm, detectPRs, displaySet, estimated1rm, isBigJump, lastWorkoutSets, norm, progressSeries, records, suggestStart, topSet, workoutOf, workoutStarts } from './stats'

const s = (reps: number, weight: number, performedAt: number, workout = 0) => ({ reps, weight, performedAt, workout })
/** Local time on a day in November 2026. */
const at = (date: number, hour: number) => new Date(2026, 10, date, hour).getTime()

describe('stats', () => {
  it('normalizes units for display', () => {
    expect(displaySet({ reps: 5, weight: 100, unit: 'kg' }, 'lb').weight).toBe(220.5)
    expect(norm({ reps: 5, weight: 100, unit: 'lb', performedAt: at(3, 23) }, 'lb', [at(3, 22)]).workout).toBe(at(3, 22))
  })

  it('groups sets less than an hour apart into one workout, even past midnight', () => {
    const min = 60_000
    const times = [at(3, 23) + 10 * min, at(3, 23) + 50 * min, at(4, 0) + 30 * min, at(4, 18), at(4, 18) + 61 * min]
    const starts = workoutStarts(times)
    // 23:10 → 23:50 → 00:30 is one workout across midnight; 18:00 and 19:01 (61 min later) are two.
    expect(starts).toEqual([times[0], times[3], times[4]])
    expect(times.map((t) => workoutOf(t, starts))).toEqual([times[0], times[0], times[0], times[3], times[4]])
    expect(workoutStarts([])).toEqual([])
  })

  it('picks the heaviest set, tie-broken by reps', () => {
    expect(topSet([s(10, 135, 1), s(8, 155, 2), s(9, 155, 3), s(12, 95, 4)])).toMatchObject({ reps: 9, weight: 155 })
  })

  it('finds the last workout an exercise was done in, skipping the current one', () => {
    const sets = [s(8, 135, 1, 1), s(9, 135, 6, 5), s(7, 135, 5, 5), s(5, 135, 9, 9)]
    expect(lastWorkoutSets(sets).map((x) => x.reps)).toEqual([5])
    // In the order performed.
    expect(lastWorkoutSets(sets, 9).map((x) => x.reps)).toEqual([7, 9])
    expect(lastWorkoutSets([], 1)).toEqual([])
  })

  describe('suggestions (8–12 reps, judged on every working set of the last workout)', () => {
    const opts = { repCeiling: 12, step: 5, kind: 'weight' as const }
    const w = (weight: number, ...reps: number[]) => reps.map((r) => ({ weight, reps: r }))

    it('goes up only after every working set reached the top in two workouts in a row at the same weight', () => {
      // Twice → up.
      expect(suggestStart([w(135, 12, 12, 12), w(135, 12, 12, 12)], opts)).toEqual({ weight: 140, reps: 8, why: 'toppedOut' })
      // Once → repeat at the top of the range.
      expect(suggestStart([w(135, 12, 12, 12), w(135, 10, 9, 9)], opts)).toEqual({ weight: 135, reps: 12, why: 'toppedOutOnce' })
      // The workout before was at a different weight (just went up), so it doesn't count.
      expect(suggestStart([w(135, 12, 12, 12), w(130, 12, 12)], opts)).toEqual({ weight: 135, reps: 12, why: 'toppedOutOnce' })
      // Topped out before, then fell short: get the weakest set up by one.
      expect(suggestStart([w(135, 12, 11, 10), w(135, 12, 12, 12)], opts)).toEqual({ weight: 135, reps: 11, why: 'inRange' })
      // The first workout ever: topping out once isn't enough.
      expect(suggestStart([w(135, 12, 12)], opts)).toEqual({ weight: 135, reps: 12, why: 'toppedOutOnce' })
    })

    it('goes up a step once every working set reaches the top of the range', () => {
      expect(suggestStart([w(135, 12, 12, 12), w(135, 12, 12, 12)], opts)).toEqual({ weight: 140, reps: 8, why: 'toppedOut' })
      // One set short of 12 means not yet.
      expect(suggestStart([w(135, 12, 12, 11)], opts)).toEqual({ weight: 135, reps: 12, why: 'inRange' })
    })

    it('on a light weight where one step is a big jump, builds to 3 reps past the top before going up', () => {
      // 15 lb lateral raise: +5 lb is 33%. The old rule sent 15 × 12, 12 straight to 20 × 8, which missed,
      // stepped back to 15 and looped. Now it builds 13, 14, 15 reps first.
      const twelves = w(15, 12, 12, 12)
      expect(suggestStart([twelves, twelves], opts)).toEqual({ weight: 15, reps: 13, why: 'buildingReps', topReps: 15 })
      expect(suggestStart([w(15, 15, 15), w(15, 14, 13)], opts)).toEqual({ weight: 15, reps: 15, why: 'toppedOutOnce', topReps: 15 })
      expect(suggestStart([w(15, 15, 15), w(15, 15, 15)], opts)).toEqual({ weight: 20, reps: 8, why: 'toppedOut', topReps: 15 })
    })

    it('only treats a step over 10% of the weight as a big jump, and only for weighted exercises', () => {
      expect(isBigJump(45, 5, 'weight')).toBe(true)
      expect(isBigJump(50, 5, 'weight')).toBe(false)
      // Added weight sits on top of your bodyweight; assistance comes off it.
      expect(isBigJump(10, 5, 'bodyweight')).toBe(false)
      expect(isBigJump(10, 5, 'assisted')).toBe(false)
    })

    it('keeps the weight and asks for one more rep than the weakest set when all are in range', () => {
      expect(suggestStart([w(135, 10, 9, 9)], opts)).toEqual({ weight: 135, reps: 10, why: 'inRange' })
    })

    it('keeps the weight and aims for 8 on every set when only some sets made it', () => {
      expect(suggestStart([w(135, 9, 7, 6)], opts)).toEqual({ weight: 135, reps: 8, why: 'someShort' })
    })

    it('drops a step when even the best set fell short of 8', () => {
      expect(suggestStart([w(135, 6, 5, 4)], opts)).toEqual({ weight: 130, reps: 8, why: 'missed' })
    })

    it('ignores lighter warm-up sets', () => {
      expect(suggestStart([[...w(95, 5), ...w(135, 12, 12)], [...w(95, 5), ...w(135, 12, 12)]], opts)).toEqual({ weight: 140, reps: 8, why: 'toppedOut' })
    })

    it('uses the rep ceiling setting as the top of the range', () => {
      expect(suggestStart([w(100, 15, 15), w(100, 15, 15)], { ...opts, repCeiling: 15 })).toEqual({ weight: 105, reps: 11, why: 'toppedOut' })
    })

    it('has nothing to suggest before the first workout', () => {
      expect(suggestStart([], opts)).toBeUndefined()
    })

    it('assisted: less assistance is the harder direction', () => {
      const a = { ...opts, kind: 'assisted' as const }
      expect(suggestStart([w(40, 12, 12), w(40, 12, 12)], a)).toEqual({ weight: 35, reps: 8, why: 'toppedOut' })
      expect(suggestStart([w(40, 6, 5)], a)).toEqual({ weight: 45, reps: 8, why: 'missed' })
      expect(suggestStart([w(3, 12, 12), w(3, 12, 12)], a)).toEqual({ weight: 0, reps: 8, why: 'toppedOut' })
      // The least-assisted sets are the working sets.
      expect(suggestStart([[...w(50, 12), ...w(40, 9, 8)]], a)).toEqual({ weight: 40, reps: 9, why: 'inRange' })
    })

    it('free bodyweight: one more rep than the weakest set', () => {
      expect(suggestStart([w(0, 15, 12, 10)], { ...opts, kind: 'bodyweight' })).toEqual({ weight: 0, reps: 11, why: 'moreReps' })
    })

    it('bodyweight with added weight follows the weight rules and can drop to plain bodyweight', () => {
      const b = { ...opts, kind: 'bodyweight' as const }
      expect(suggestStart([w(25, 12, 12), w(25, 12, 12)], b)).toEqual({ weight: 30, reps: 8, why: 'toppedOut' })
      expect(suggestStart([w(5, 4, 3)], b)).toEqual({ weight: 0, reps: 8, why: 'missed' })
    })

    it('timed: five seconds longer than the longest hold', () => {
      expect(suggestStart([w(0, 30, 45, 40)], { ...opts, kind: 'time' })).toEqual({ weight: 0, reps: 50, why: 'longerHold' })
    })

    it('never suggests an empty bar below zero', () => {
      expect(suggestStart([w(5, 4)], opts)).toEqual({ weight: 5, reps: 8, why: 'atLightest' })
    })
  })

  it('treats less assistance as better', () => {
    const sets = [s(10, 50, 1), s(6, 30, 2), s(8, 30, 3), s(12, 60, 4)]
    expect(topSet(sets, 'assisted')).toMatchObject({ weight: 30, reps: 8 })
    const r = records(sets, 'assisted')
    expect(r.heaviest).toMatchObject({ weight: 30 })
    expect(r.maxReps?.reps).toBe(12)
    // Fully unassisted beats any assistance.
    expect(records([...sets, s(3, 0, 5)], 'assisted').heaviest).toMatchObject({ weight: 0 })
    expect(detectPRs(s(5, 25, 9), sets, 'assisted')).toEqual(['weight'])
    expect(detectPRs(s(9, 30, 9), sets, 'assisted')).toEqual(['reps'])
    expect(detectPRs(s(9, 50, 9), sets, 'assisted')).toEqual([])
  })

  it('tracks timed holds by duration only', () => {
    const holds = [s(30, 0, 1), s(45, 0, 2)]
    expect(topSet(holds, 'time')).toMatchObject({ reps: 45 })
    expect(records(holds, 'time')).toEqual({ maxReps: holds[1] })
    expect(detectPRs(s(50, 0, 3), holds, 'time')).toEqual(['reps'])
    expect(detectPRs(s(40, 0, 3), holds, 'time')).toEqual([])
  })

  it('ranks the best set by weight, not by reps or estimated strength', () => {
    // 95×20 is lots of reps, but 135×3 is heavier, so it's the best.
    expect(topSet([s(20, 95, 1), s(3, 135, 2), s(10, 115, 3)])).toMatchObject({ weight: 135, reps: 3 })
    // Ties on weight go to more reps.
    expect(topSet([s(5, 135, 1), s(8, 135, 2), s(6, 135, 3)])).toMatchObject({ reps: 8 })
    const r = records([s(12, 95, 1), s(5, 155, 2), s(8, 155, 3)])
    expect(r.heaviest).toMatchObject({ weight: 155, reps: 8 })
    expect(r.maxReps?.reps).toBe(12)
  })

  it('ranks free bodyweight by reps, and any added weight above it', () => {
    expect(topSet([s(10, 0, 1), s(15, 0, 2)], 'bodyweight')).toMatchObject({ reps: 15 })
    expect(topSet([s(15, 0, 1), s(5, 25, 2)], 'bodyweight')).toMatchObject({ weight: 25, reps: 5 })
    expect(records([s(10, 0, 1), s(15, 0, 2)], 'bodyweight').heaviest).toBeUndefined()
  })

  it('detects PRs, but not on the very first set', () => {
    const prev = [s(8, 135, 1), s(5, 155, 2)]
    expect(detectPRs(s(5, 135, 3), [])).toEqual([])
    expect(detectPRs(s(3, 160, 3), prev)).toEqual(['weight'])
    expect(detectPRs(s(5, 165, 3), prev)).toEqual(['weight'])
    expect(detectPRs(s(9, 135, 3), prev)).toEqual(['reps'])
    // More reps at a lighter weight than your heaviest is a reps record at that weight, never a weight record.
    expect(detectPRs(s(14, 135, 3), prev)).toEqual(['reps'])
    expect(detectPRs(s(20, 95, 3), prev)).toEqual(['reps'])
    expect(detectPRs(s(6, 135, 3), prev)).toEqual([])
    expect(detectPRs(s(16, 0, 3), [s(15, 0, 1)])).toEqual(['reps'])
  })

  it('builds one progress point per workout', () => {
    const pts = progressSeries([s(8, 135, 5, 5), s(10, 135, 1, 1), s(6, 145, 6, 5)])
    expect(pts.map((p) => p.workout)).toEqual([1, 5])
    expect(pts[1]).toMatchObject({ topWeight: 145, maxReps: 8 })
  })

  it('flags record days the right way round for assisted and timed exercises', () => {
    const assisted = progressSeries([s(8, 50, 1, 1), s(8, 40, 2, 2), s(10, 45, 3, 3)], 'assisted')
    expect(assisted.map((p) => p.topWeight)).toEqual([50, 40, 45])
    // Assisted is charted by assistance only, so more reps at more assistance isn't a record day.
    expect(assisted.map((p) => p.records)).toEqual([[], ['topWeight'], []])
    const holds = progressSeries([s(30, 0, 1, 1), s(45, 0, 2, 2)], 'time')
    expect(holds.map((p) => p.records)).toEqual([[], ['maxReps']])
  })

  it('flags new estimated 1RM highs for weighted exercises, the first day is a baseline', () => {
    // e1RM: 180, 183.7, 189, 182. A lighter, longer day (135 × 12) beats a heavier one.
    const pts = progressSeries([s(10, 135, 1, 1), s(8, 145, 2, 2), s(12, 135, 3, 3), s(9, 140, 4, 4)])
    expect(pts.map((p) => p.records)).toEqual([[], ['e1rm'], ['e1rm'], []])
    expect(pts[2]).toMatchObject({ e1rm: 189, e1rmSet: { weight: 135, reps: 12 } })
  })

  it('charts bodyweight reps from sets with no added weight, and added weight as its own e1RM', () => {
    // BW × 12, then a weighted day (BW+25 × 6), then BW × 13.
    const pts = progressSeries([s(12, 0, 1, 1), s(6, 25, 2, 2), s(13, 0, 3, 3)], 'bodyweight')
    expect(pts.map((p) => p.maxReps)).toEqual([12, undefined, 13])
    expect(pts.map((p) => p.e1rm)).toEqual([undefined, 30, undefined])
    expect(pts.map((p) => p.records)).toEqual([[], [], ['maxReps']])
  })

  it('leaves a workout with no set of 15 reps or fewer out of the e1RM line', () => {
    const pts = progressSeries([s(10, 135, 1, 1), s(20, 95, 2, 2), s(8, 145, 3, 3)])
    expect(pts.map((p) => p.e1rm === undefined)).toEqual([false, true, false])
    expect(pts[2].records).toEqual(['e1rm'])
    // The first workout with an estimate is a baseline, even after one with none.
    expect(progressSeries([s(20, 95, 1, 1), s(8, 135, 2, 2)]).map((p) => p.records)).toEqual([[], []])
  })
})

describe('estimated 1RM', () => {
  it('uses Epley, with a single rep as its own weight', () => {
    expect(estimated1rm(135, 1)).toBe(135)
    expect(estimated1rm(135, 8)).toBeCloseTo(171)
    expect(estimated1rm(100, 15)).toBe(150)
  })

  it('gives no estimate past 15 reps', () => {
    expect(estimated1rm(95, 16)).toBeUndefined()
    expect(bestE1rm([{ weight: 95, reps: 20 }])).toBeUndefined()
  })

  it('picks the set with the highest estimate, which may not be the heaviest', () => {
    const sets = [s(3, 155, 1), s(10, 140, 2)]
    expect(bestE1rm(sets)).toMatchObject({ set: sets[1] })
    expect(records(sets).e1rm?.value).toBeCloseTo(186.67, 1)
    expect(records(sets).heaviest).toBe(sets[0])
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

  it('finds exercises by the muscles they work, after name matches', () => {
    const names = (q: string) => searchExercises(idx, q).map((e) => e.name)
    expect(names('lats').slice(0, 8)).toContain('Lat Pulldown')
    expect(names('rear delt')).toContain('Machine Rear Delt Fly')
    expect(names('glute med').slice(0, 5)).toContain('Hip Abductor')
    expect(names('inner thigh')[0]).toBe('Hip Adductor')
    // A name match still beats a muscle match.
    expect(names('bench')[0]).toBe('Bench Press')
  })

  it('lists name matches, then aliases and target muscles, then muscles worked secondarily', () => {
    const find = (q: string, done: string[] = []) => {
      const r = findExercises(SEED_EXERCISES, idx, q, (id) => done.includes(id))
      return { name: r.byName.map((e) => e.name), keyword: r.byKeyword.map((e) => e.name), secondary: r.bySecondary.map((e) => e.name) }
    }
    expect(find('ohp')).toEqual({ name: [], keyword: ['Overhead Press'], secondary: [] })
    // Word starts and plurals: "tri ext", "triceps" ↔ "tricep"; "lats" isn't "lateral".
    expect(find('tri ext').name).toEqual(['Cable Overhead Triceps Extension', 'Dumbbell Overhead Triceps Extension', 'EZ-Bar Overhead Triceps Extension', 'Machine Triceps Extension'])
    expect(find('triceps extension').name).toEqual(find('tricep extension').name)
    expect(find('lats').name).toEqual(['Iso-Lateral Front Lat Pulldown', 'Lat Pulldown'])
    expect(find('inner thigh').keyword).toEqual(['Hip Adductor'])
    expect(find('inner thigh').secondary).toContain('Back Squat')
    // Done before goes first, then A–Z.
    expect(find('tricep extension', ['seed:triceps-extension']).name[0]).toBe('Machine Triceps Extension')
    // Nothing matches word for word: fall back to fuzzy, for typos.
    expect(find('pulup').keyword).toContain('Pull-Up')
    expect(find('  ')).toEqual({ name: [], keyword: [], secondary: [] })
  })
})
