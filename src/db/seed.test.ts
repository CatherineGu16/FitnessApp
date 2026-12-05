import { describe, expect, it } from 'vitest'
import { SEED_EXERCISES } from './seed'
import { EQUIPMENT_LABELS, MUSCLE_LABELS, SPLITS, SUB_GROUP_LABELS } from './taxonomy'

/** Built-in ids from before the library expansion. Logged sets reference these, so none may disappear. */
const EARLIER_IDS = ["seed:bench-press","seed:incline-bench-press","seed:dumbbell-bench-press","seed:incline-dumbbell-press","seed:chest-fly","seed:cable-crossover","seed:machine-chest-press","seed:push-up","seed:dip","seed:deadlift","seed:pull-up","seed:assisted-pull-up","seed:dead-hang","seed:chin-up","seed:lat-pulldown","seed:barbell-row","seed:dumbbell-row","seed:seated-cable-row","seed:t-bar-row","seed:face-pull","seed:back-extension","seed:overhead-press","seed:dumbbell-shoulder-press","seed:arnold-press","seed:lateral-raise","seed:front-raise","seed:rear-delt-fly","seed:upright-row","seed:shrug","seed:barbell-curl","seed:dumbbell-curl","seed:hammer-curl","seed:preacher-curl","seed:cable-curl","seed:tricep-pushdown","seed:skull-crusher","seed:overhead-tricep-extension","seed:close-grip-bench-press","seed:back-squat","seed:front-squat","seed:leg-press","seed:hack-squat","seed:leg-extension","seed:goblet-squat","seed:bulgarian-split-squat","seed:lunge","seed:romanian-deadlift","seed:lying-leg-curl","seed:seated-leg-curl","seed:good-morning","seed:hip-thrust","seed:glute-bridge","seed:cable-kickback","seed:hip-abduction","seed:standing-calf-raise","seed:seated-calf-raise","seed:crunch","seed:cable-crunch","seed:hanging-leg-raise","seed:sit-up","seed:russian-twist","seed:ab-wheel-rollout","seed:decline-crunch","seed:kettlebell-swing","seed:power-clean","seed:thruster","seed:burpee","seed:box-jump"]

const byName = (name: string) => SEED_EXERCISES.find((e) => e.name === name)!

describe('built-in library', () => {
  it('keeps every earlier id so logged history stays attached', () => {
    const ids = new Set(SEED_EXERCISES.map((e) => e.id))
    expect(EARLIER_IDS.filter((id) => !ids.has(id))).toEqual([])
  })

  it('has unique ids and names', () => {
    expect(new Set(SEED_EXERCISES.map((e) => e.id)).size).toBe(SEED_EXERCISES.length)
    expect(new Set(SEED_EXERCISES.map((e) => e.name.toLowerCase())).size).toBe(SEED_EXERCISES.length)
    expect(SEED_EXERCISES.length).toBeGreaterThanOrEqual(150)
  })

  it('gives every exercise a general group, equipment and at least one valid target muscle', () => {
    for (const e of SEED_EXERCISES) {
      expect(SUB_GROUP_LABELS[e.subGroup], e.name).toBeTruthy()
      expect(EQUIPMENT_LABELS[e.equipment], e.name).toBeTruthy()
      expect(e.muscles.target.length, e.name).toBeGreaterThan(0)
      for (const m of [...e.muscles.target, ...e.muscles.secondary]) expect(MUSCLE_LABELS[m], `${e.name}: ${m}`).toBeTruthy()
      expect(e.muscles.secondary.filter((m) => e.muscles.target.includes(m)), e.name).toEqual([])
    }
  })

  it('lists the general group and the specific muscles separately', () => {
    expect(byName('Lat Pulldown')).toMatchObject({ subGroup: 'back', muscles: { target: ['lats'] } })
    expect(byName('Hip Abductor')).toMatchObject({ subGroup: 'glutes', muscles: { target: ['gluteMed'] } })
    expect(byName('Hip Adductor')).toMatchObject({ subGroup: 'adductors', muscles: { target: ['adductors'] } })
  })

  it('splits combination machines into one exercise per movement', () => {
    for (const [a, b] of [
      ['Hip Abductor', 'Hip Adductor'],
      ['Pectoral Fly', 'Machine Rear Delt Fly'],
      ['Leg Extension', 'Seated Leg Curl'],
      ['Machine Biceps Curl', 'Machine Triceps Extension'],
      ['Machine Crunch', 'Machine Back Extension'],
    ]) {
      expect(byName(a).id).not.toBe(byName(b).id)
      expect(byName(a).muscles.target).not.toEqual(byName(b).muscles.target)
    }
  })

  it('covers the usual machines, free weights and bodyweight moves', () => {
    for (const name of ['Iso-Lateral Chest Press', 'Iso-Lateral High Row', 'Smith Machine Squat', 'Seated Leg Press', 'Rotary Torso', 'Pendlay Row', 'Diamond Push-Up', 'Nordic Hamstring Curl']) {
      expect(byName(name), name).toBeTruthy()
    }
    expect(byName('Push-Up').kind).toBe('bodyweight')
    expect(byName('Plank').kind).toBe('time')
    expect(byName('Lunge').kind).toBe('bodyweight')
  })

  it('names the equipment when a movement comes in several kinds, keeping the old names as aliases', () => {
    const family = (words: string) => SEED_EXERCISES.filter((e) => e.name.includes(words)).map((e) => [e.name, e.equipment])
    expect(family('Overhead Triceps Extension')).toEqual([
      ['Cable Overhead Triceps Extension', 'cable'],
      ['Dumbbell Overhead Triceps Extension', 'dumbbell'],
      ['EZ-Bar Overhead Triceps Extension', 'barbell'],
    ])
    expect(family('Triceps Kickback')).toEqual([
      ['Dumbbell Triceps Kickback', 'dumbbell'],
      ['Cable Triceps Kickback', 'cable'],
    ])
    expect(family('Preacher Curl').map(([n]) => n)).toEqual(['Preacher Curl', 'Dumbbell Preacher Curl', 'Machine Preacher Curl', 'Hammer Preacher Curl'])
    // Renamed built-ins keep their ids (sets reference them) and answer to their old names.
    expect(byName('Machine Triceps Extension')).toMatchObject({ id: 'seed:triceps-extension', aliases: expect.arrayContaining(['triceps extension']) })
    expect(byName('Triceps Pushdown')).toMatchObject({ id: 'seed:tricep-pushdown', aliases: expect.arrayContaining(['tricep pushdown']) })
    // One spelling: Triceps.
    expect(SEED_EXERCISES.filter((e) => /\bTricep\b/.test(e.name)).map((e) => e.name)).toEqual([])
  })

  it('puts every exercise in exactly one group of each split', () => {
    for (const split of SPLITS) {
      for (const e of SEED_EXERCISES) {
        expect(split.groups.filter((g) => g.matches(e)).map((g) => g.key), `${split.key}: ${e.name}`).toHaveLength(1)
      }
    }
  })
})
