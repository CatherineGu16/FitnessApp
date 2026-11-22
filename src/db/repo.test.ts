import { beforeEach, describe, expect, it } from 'vitest'
import { db } from './db'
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

describe('sessions and sets', () => {
  it('auto-starts a session when logging a set with none active', async () => {
    expect(await repo.getActiveSession()).toBeUndefined()
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    const active = await repo.getActiveSession()
    expect(active?.id).toBe(set.sessionId)
    expect(active?.exerciseOrder).toEqual([BENCH])
  })

  it('keeps one active session and groups sets into it', async () => {
    const s1 = await repo.startSession()
    const s2 = await repo.startSession()
    expect(s2.id).toBe(s1.id)
    await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    await repo.logSet({ exerciseId: BENCH, reps: 7, weight: 135, unit: 'lb' })
    await repo.logSet({ exerciseId: 'seed:pull-up', reps: 10, weight: 0, unit: 'lb' })
    const sets = await repo.setsForSession(s1.id)
    expect(sets.map((s) => s.reps)).toEqual([8, 7, 10])
    expect((await repo.getActiveSession())?.exerciseOrder).toEqual([BENCH, 'seed:pull-up'])
  })

  it('finishing a session makes the next set start a new one', async () => {
    const first = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    const done = await repo.finishSession(first.sessionId, 'felt strong')
    expect(done.status).toBe('finished')
    expect(done.endedAt).not.toBeNull()
    expect(done.note).toBe('felt strong')
    const second = await repo.logSet({ exerciseId: BENCH, reps: 9, weight: 135, unit: 'lb' })
    expect(second.sessionId).not.toBe(first.sessionId)
    expect((await repo.listSessions()).map((s) => s.id)).toEqual([first.sessionId])
  })

  it('starts a session from a template with its exercise order', async () => {
    const tpl = await repo.createTemplate('Push Day', [BENCH, 'seed:overhead-press'])
    const s = await repo.startSession(tpl.id)
    expect(s.templateId).toBe(tpl.id)
    expect(s.exerciseOrder).toEqual([BENCH, 'seed:overhead-press'])
  })

  it('saves a session as a template', async () => {
    const s = await repo.startSession()
    await repo.addExerciseToSession(s.id, 'seed:back-squat')
    await repo.addExerciseToSession(s.id, 'seed:back-squat')
    const tpl = await repo.saveSessionAsTemplate(s.id, 'Leg Day')
    expect(tpl.exerciseIds).toEqual(['seed:back-squat'])
  })

  it('deleting a session deletes its sets', async () => {
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    await repo.deleteSession(set.sessionId)
    expect(await repo.setsForSession(set.sessionId)).toEqual([])
    expect(await repo.setsForExercise(BENCH)).toEqual([])
    expect(await repo.getActiveSession()).toBeUndefined()
  })

  it('validates reps and weight', async () => {
    await expect(repo.logSet({ exerciseId: BENCH, reps: 0, weight: 135, unit: 'lb' })).rejects.toThrow(/Reps/)
    await expect(repo.logSet({ exerciseId: BENCH, reps: 2.5, weight: 135, unit: 'lb' })).rejects.toThrow(/Reps/)
    await expect(repo.logSet({ exerciseId: BENCH, reps: 5, weight: -5, unit: 'lb' })).rejects.toThrow(/Weight/)
    await expect(repo.logSet({ exerciseId: BENCH, reps: 5, weight: NaN, unit: 'lb' })).rejects.toThrow(/Weight/)
    await expect(repo.logSet({ exerciseId: 'nope', reps: 5, weight: 5, unit: 'lb' })).rejects.toThrow(/not found/)
    expect(await repo.getActiveSession()).toBeUndefined()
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

describe('offline outbox', () => {
  it('records every change locally with one pending entry per record', async () => {
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    // session + set
    expect(await repo.pendingChangeCount()).toBe(2)
    await repo.updateSet(set.id, { reps: 9 })
    await repo.updateSet(set.id, { reps: 10 })
    expect(await repo.pendingChangeCount()).toBe(2)
    await repo.updateSettings({ unit: 'kg' })
    expect(await repo.pendingChangeCount()).toBe(3)
    const entries = await db.outbox.toArray()
    expect(entries.map((e) => e.table).sort()).toEqual(['sessions', 'sets', 'settings'])
  })

  it('does not queue anything when a write fails', async () => {
    await expect(repo.logSet({ exerciseId: 'nope', reps: 5, weight: 5, unit: 'lb' })).rejects.toThrow()
    await expect(repo.updateSettings({ repCeiling: 0 })).rejects.toThrow()
    expect(await repo.pendingChangeCount()).toBe(0)
    expect((await repo.getSettings()).repCeiling).toBe(12)
  })
})
