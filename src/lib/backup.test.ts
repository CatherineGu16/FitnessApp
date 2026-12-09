import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../db/db'
import * as repo from '../db/repo'
import { exportBackup, importBackup } from './backup'

const BENCH = 'seed:bench-press'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('backup', () => {
  it('round-trips sets through export and import', async () => {
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    const text = await exportBackup()
    await db.delete()
    await db.open()
    expect(await importBackup(text)).toEqual({ applied: 1, invalid: 0 })
    expect(await db.sets.get(set.id)).toEqual(set)
  })

  it('moves sets of an exercise merged on another device to where it was merged', async () => {
    const custom = await repo.createExercise({ name: 'Bench (gym)', subGroup: 'chest', movement: 'push' })
    const set = await repo.logSet({ exerciseId: custom.id, reps: 8, weight: 135, unit: 'lb' })
    // A backup from a device that merged the exercise away, while this set still points at it.
    const merged = { ...custom, deleted: true, mergedInto: BENCH, updatedAt: set.updatedAt + 1 }
    await importBackup(JSON.stringify({ app: 'rep-tracker', version: 1, exercises: [merged], sets: [], settings: [] }))
    expect(await db.sets.get(set.id)).toMatchObject({ exerciseId: BENCH })
  })
})
