import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, FitnessDB } from './db'
import * as repo from './repo'
import { SEED_EXERCISES } from './seed'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

const BENCH = 'seed:bench-press'

describe('seed data', () => {
  it('populates the exercise library and default settings on first open', async () => {
    const exercises = await repo.listExercises()
    expect(exercises).toHaveLength(SEED_EXERCISES.length)
    expect(exercises.length).toBeGreaterThanOrEqual(60)
    const settings = await repo.getSettings()
    expect(settings.unit).toBe('lb')
    expect(settings.repCeiling).toBe(12)
    expect(await repo.pendingChangeCount()).toBe(0)
  })

  it('has unique, stable ids and tags every exercise with body part and movement', () => {
    const ids = new Set(SEED_EXERCISES.map((e) => e.id))
    expect(ids.size).toBe(SEED_EXERCISES.length)
    for (const e of SEED_EXERCISES) {
      expect(e.id).toMatch(/^seed:[a-z0-9-]+$/)
      expect(e.bodyPart).toBeTruthy()
      expect(e.movement).toBeTruthy()
    }
  })
})

describe('schema upgrade', () => {
  it('turns isBodyweight into kind and adds built-ins introduced since, keeping user edits', async () => {
    const name = 'fitness-upgrade-test'
    await Dexie.delete(name)
    // A database as version 3 of the app left it.
    const old = new Dexie(name)
    old.version(3).stores({
      exercises: 'id, name, subGroup, movement, updatedAt',
      sets: 'id, exerciseId, performedAt, updatedAt, [exerciseId+performedAt]',
      sessions: 'id, status, startedAt, updatedAt',
      templates: 'id, name, updatedAt',
      settings: 'id',
      outbox: '[table+recordId], queuedAt',
      local: 'key',
    })
    const legacy = (id: string, isBodyweight: boolean, extra = {}) => {
      const { kind: _kind, muscles: _muscles, equipment: _equipment, ...rest } = SEED_EXERCISES.find((e) => e.id === id)!
      return { ...rest, isBodyweight, ...extra }
    }
    await old.table('exercises').bulkAdd([
      legacy('seed:pull-up', true, { name: 'Strict Pull-Up', updatedAt: 5 }),
      legacy('seed:bench-press', false),
      { ...legacy('seed:chest-fly', false), name: 'Chest Fly' },
    ])
    old.close()

    const upgraded = new FitnessDB(name)
    const pull = await upgraded.exercises.get('seed:pull-up')
    expect(pull).toMatchObject({ kind: 'bodyweight', name: 'Strict Pull-Up', updatedAt: 5 })
    expect(pull).not.toHaveProperty('isBodyweight')
    expect((await upgraded.exercises.get('seed:bench-press'))?.kind).toBe('weight')
    expect((await upgraded.exercises.get('seed:assisted-pull-up'))?.kind).toBe('assisted')
    expect((await upgraded.exercises.get('seed:dead-hang'))?.kind).toBe('time')
    // v5: the edited built-in keeps its name but gains muscles and equipment; untouched ones take
    // the new definitions, including clarified names on the same id.
    expect(pull).toMatchObject({ muscles: { target: ['lats'] }, equipment: 'bodyweight' })
    expect(await upgraded.exercises.get('seed:bench-press')).toMatchObject({ muscles: { target: ['pecs'] }, equipment: 'barbell' })
    expect((await upgraded.exercises.get('seed:hip-adductor'))?.subGroup).toBe('adductors')
    expect((await upgraded.exercises.get('seed:chest-fly'))?.name).toBe('Dumbbell Fly')
    upgraded.close()
    await Dexie.delete(name)
  })

  it('v6 renames untouched built-ins to equipment-first names and adds the new variations', async () => {
    const name = 'fitness-upgrade-v6-test'
    await Dexie.delete(name)
    // A database as version 5 left it: old names, one of them edited by the user, and a logged set.
    const old = new Dexie(name)
    old.version(5).stores({
      exercises: 'id, name, subGroup, movement, updatedAt',
      sets: 'id, exerciseId, performedAt, updatedAt, [exerciseId+performedAt]',
      sessions: 'id, status, startedAt, updatedAt',
      templates: 'id, name, updatedAt',
      settings: 'id',
      outbox: '[table+recordId], queuedAt',
      local: 'key',
    })
    const seed = (id: string) => SEED_EXERCISES.find((e) => e.id === id)!
    await old.table('exercises').bulkAdd([
      { ...seed('seed:triceps-extension'), name: 'Triceps Extension' },
      { ...seed('seed:overhead-tricep-extension'), name: 'Overhead Tricep Extension' },
      { ...seed('seed:biceps-curl'), name: 'My Curl Machine', updatedAt: 7 },
    ])
    await old.table('sets').add({ id: 's1', exerciseId: 'seed:triceps-extension', performedAt: 1, reps: 10, weight: 50, unit: 'lb', updatedAt: 1, deleted: false })
    old.close()

    const upgraded = new FitnessDB(name)
    expect((await upgraded.exercises.get('seed:triceps-extension'))?.name).toBe('Machine Triceps Extension')
    expect((await upgraded.exercises.get('seed:overhead-tricep-extension'))?.name).toBe('Dumbbell Overhead Triceps Extension')
    expect((await upgraded.exercises.get('seed:biceps-curl'))?.name).toBe('My Curl Machine')
    expect((await upgraded.exercises.get('seed:cable-triceps-kickback'))?.equipment).toBe('cable')
    expect((await upgraded.sets.get('s1'))?.exerciseId).toBe('seed:triceps-extension')
    upgraded.close()
    await Dexie.delete(name)
  })
})

describe('exercises', () => {
  it('creates a custom exercise with derived body part and queues it for sync', async () => {
    const ex = await repo.createExercise({ name: '  Landmine Press ', subGroup: 'shoulders', movement: 'push' })
    expect(ex.name).toBe('Landmine Press')
    expect(ex.bodyPart).toBe('upper')
    expect(ex.isCustom).toBe(true)
    expect(ex.sortIndex).toBe(SEED_EXERCISES.length)
    expect(await repo.pendingChangeCount()).toBe(1)
  })

  it('rejects an empty name', async () => {
    await expect(repo.createExercise({ name: ' ', subGroup: 'abs', movement: 'core' })).rejects.toThrow(/required/)
    expect((await repo.createExercise({ name: 'L-Sit', subGroup: 'abs', movement: 'core', kind: 'time' })).kind).toBe('time')
  })

  it('stores muscles without repeats or overlap, and equipment', async () => {
    const ex = await repo.createExercise({
      name: 'Landmine Row',
      subGroup: 'back',
      movement: 'pull',
      equipment: 'barbell',
      muscles: { target: ['lats', 'lats', 'trapsMid'], secondary: ['lats', 'biceps', 'bogus' as never] },
    })
    expect(ex).toMatchObject({ equipment: 'barbell', muscles: { target: ['lats', 'trapsMid'], secondary: ['biceps'] } })
    const edited = await repo.updateExercise(ex.id, { muscles: { target: ['rhomboids'], secondary: ['rhomboids', 'rearDelt'] } })
    expect(edited.muscles).toEqual({ target: ['rhomboids'], secondary: ['rearDelt'] })
    expect((await repo.createExercise({ name: 'Mystery', subGroup: 'abs', movement: 'core' })).muscles).toEqual({ target: [], secondary: [] })
  })

  it('re-tags body part when the sub-group changes', async () => {
    const ex = await repo.updateExercise(BENCH, { subGroup: 'arms' })
    expect(ex.bodyPart).toBe('upper')
    const moved = await repo.updateExercise(BENCH, { subGroup: 'glutes', movement: 'legs' })
    expect(moved.bodyPart).toBe('lower')
    expect(moved.movement).toBe('legs')
  })

  it('toggles favorites', async () => {
    expect((await repo.toggleFavorite(BENCH)).isFavorite).toBe(true)
    expect((await repo.toggleFavorite(BENCH)).isFavorite).toBe(false)
  })

  it('soft-deletes so the deletion can sync', async () => {
    await repo.deleteExercise(BENCH)
    expect((await repo.listExercises()).find((e) => e.id === BENCH)).toBeUndefined()
    expect((await db.exercises.get(BENCH))?.deleted).toBe(true)
    await expect(repo.updateExercise(BENCH, { name: 'x' })).rejects.toThrow(/not found/)
  })

  it('reorders and only queues exercises whose position changed', async () => {
    const [a, b, c] = SEED_EXERCISES.map((e) => e.id)
    await repo.reorderExercises([b, a, c])
    expect((await db.exercises.get(a))?.sortIndex).toBe(1)
    expect((await db.exercises.get(b))?.sortIndex).toBe(0)
    expect(await repo.pendingChangeCount()).toBe(2)
  })
})

describe('sets', () => {
  it('logs standalone sets, listed per exercise oldest first', async () => {
    const first = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    await repo.logSet({ exerciseId: 'seed:pull-up', reps: 10, weight: 0, unit: 'lb' })
    await repo.logSet({ exerciseId: BENCH, reps: 7, weight: 135, unit: 'lb' })
    expect(first).not.toHaveProperty('sessionId')
    expect((await repo.setsForExercise(BENCH)).map((s) => s.reps)).toEqual([8, 7])
  })

  it('validates reps and weight', async () => {
    await expect(repo.logSet({ exerciseId: BENCH, reps: 0, weight: 135, unit: 'lb' })).rejects.toThrow(/Reps/)
    await expect(repo.logSet({ exerciseId: BENCH, reps: 2.5, weight: 135, unit: 'lb' })).rejects.toThrow(/Reps/)
    await expect(repo.logSet({ exerciseId: BENCH, reps: 5, weight: -5, unit: 'lb' })).rejects.toThrow(/Weight/)
    await expect(repo.logSet({ exerciseId: BENCH, reps: 5, weight: NaN, unit: 'lb' })).rejects.toThrow(/Weight/)
    await expect(repo.logSet({ exerciseId: 'nope', reps: 5, weight: 5, unit: 'lb' })).rejects.toThrow(/not found/)
    expect(await db.sets.count()).toBe(0)
  })

  it('logs a set on an earlier date for importing history, but never in the future', async () => {
    const past = Date.UTC(2025, 5, 1, 12)
    const set = await repo.logSet({ exerciseId: BENCH, reps: 5, weight: 185, unit: 'lb', performedAt: past })
    expect(set.performedAt).toBe(past)
    expect(set.updatedAt).toBeGreaterThan(past)
    await expect(repo.logSet({ exerciseId: BENCH, reps: 5, weight: 185, unit: 'lb', performedAt: Date.now() + 864e5 })).rejects.toThrow(/date/)
    await expect(repo.logSet({ exerciseId: BENCH, reps: 5, weight: 185, unit: 'lb', performedAt: Date.UTC(1900, 0, 1) })).rejects.toThrow(/date/)
    expect(await repo.setsForExercise(BENCH)).toHaveLength(1)
  })

  it('edits and deletes sets', async () => {
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    expect((await repo.updateSet(set.id, { reps: 10 })).reps).toBe(10)
    await expect(repo.updateSet(set.id, { reps: -1 })).rejects.toThrow(/Reps/)
    expect((await db.sets.get(set.id))?.reps).toBe(10)
    await repo.deleteSet(set.id)
    expect(await repo.setsForExercise(BENCH)).toEqual([])
  })
})

describe('merging a custom exercise into the library', () => {
  const custom = () => repo.createExercise({ name: 'Lat Pull Down', subGroup: 'back', movement: 'pull' })

  it('moves every set, carries a pin over, and removes the custom exercise', async () => {
    const ex = await custom()
    await repo.toggleFavorite(ex.id)
    const a = await repo.logSet({ exerciseId: ex.id, reps: 10, weight: 100, unit: 'lb' })
    await repo.logSet({ exerciseId: ex.id, reps: 8, weight: 110, unit: 'lb' })
    const gone = await repo.logSet({ exerciseId: ex.id, reps: 1, weight: 1, unit: 'lb' })
    await repo.deleteSet(gone.id)
    await repo.logSet({ exerciseId: 'seed:lat-pulldown', reps: 12, weight: 90, unit: 'lb' })

    const { moved, into } = await repo.mergeExercise(ex.id, 'seed:lat-pulldown')
    expect(moved).toBe(2)
    expect(into).toMatchObject({ id: 'seed:lat-pulldown', isFavorite: true })
    expect((await repo.setsForExercise('seed:lat-pulldown')).map((s) => s.reps)).toEqual([10, 8, 12])
    expect(await repo.setsForExercise(ex.id)).toEqual([])
    expect(await db.exercises.get(ex.id)).toMatchObject({ deleted: true, mergedInto: 'seed:lat-pulldown', isFavorite: false })
    expect((await repo.listExercises()).map((e) => e.id)).not.toContain(ex.id)
    // The moved sets, the removed exercise and the newly pinned one are all queued for sync.
    expect(await db.outbox.get(['sets', a.id])).toBeTruthy()
    expect(await db.outbox.get(['exercises', ex.id])).toBeTruthy()
    // Deleted sets stay where they were.
    expect((await db.sets.get(gone.id))?.exerciseId).toBe(ex.id)
  })

  it('refuses merges that would corrupt data, changing nothing', async () => {
    const ex = await custom()
    await repo.logSet({ exerciseId: ex.id, reps: 10, weight: 100, unit: 'lb' })
    await expect(repo.mergeExercise(ex.id, ex.id)).rejects.toThrow(/itself/)
    await expect(repo.mergeExercise('seed:bench-press', 'seed:lat-pulldown')).rejects.toThrow(/you added/)
    // A timed hold's "reps" are seconds.
    await expect(repo.mergeExercise(ex.id, 'seed:plank')).rejects.toThrow(/timed/)
    expect(await repo.setsForExercise(ex.id)).toHaveLength(1)
    expect((await db.exercises.get(ex.id))?.deleted).toBe(false)
  })

  it('moves sets that arrive later for a merged exercise, following chains', async () => {
    const a = await custom()
    const b = await repo.createExercise({ name: 'Pulldown (cable)', subGroup: 'back', movement: 'pull' })
    await repo.mergeExercise(a.id, b.id)
    await repo.mergeExercise(b.id, 'seed:lat-pulldown')
    // As if synced in from a device that hadn't heard about either merge.
    await db.sets.add({ id: 'late', exerciseId: a.id, performedAt: 5, reps: 9, weight: 95, unit: 'lb', updatedAt: 5, deleted: false })
    expect(await repo.remapMergedSets()).toBe(1)
    expect(await db.sets.get('late')).toMatchObject({ exerciseId: 'seed:lat-pulldown' })
    expect(await db.outbox.get(['sets', 'late'])).toBeTruthy()
    expect(await repo.remapMergedSets()).toBe(0)
  })
})

describe('offline outbox', () => {
  it('records every change locally with one pending entry per record', async () => {
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    expect(await repo.pendingChangeCount()).toBe(1)
    await repo.updateSet(set.id, { reps: 9 })
    await repo.updateSet(set.id, { reps: 10 })
    expect(await repo.pendingChangeCount()).toBe(1)
    await repo.updateSettings({ unit: 'kg' })
    expect(await repo.pendingChangeCount()).toBe(2)
    const entries = await db.outbox.toArray()
    expect(entries.map((e) => e.table).sort()).toEqual(['sets', 'settings'])
  })

  it('keeps a change queued if the record was edited again while it was syncing', async () => {
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    const [sent] = await repo.pendingChanges()
    await repo.updateSet(set.id, { reps: 9 })
    await repo.markSynced(sent)
    expect(await repo.pendingChangeCount()).toBe(1)
    const [latest] = await repo.pendingChanges()
    await repo.markSynced(latest)
    expect(await repo.pendingChangeCount()).toBe(0)
  })

  it('does not queue anything when a write fails', async () => {
    await expect(repo.logSet({ exerciseId: 'nope', reps: 5, weight: 5, unit: 'lb' })).rejects.toThrow()
    await expect(repo.updateSettings({ repCeiling: 0 })).rejects.toThrow()
    expect(await repo.pendingChangeCount()).toBe(0)
    expect((await repo.getSettings()).repCeiling).toBe(12)
  })
})
