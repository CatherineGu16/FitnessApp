import Dexie, { type EntityTable, type Transaction } from 'dexie'
import { normalizeExercise } from './legacy'
import { SEED_EXERCISES } from './seed'
import type { Exercise, LocalEntry, OutboxEntry, SetEntry, Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  updatedAt: 0,
  unit: 'lb',
  repCeiling: 12,
  weightStep: { lb: 5, kg: 2.5 },
}

export class FitnessDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>
  sets!: EntityTable<SetEntry, 'id'>
  settings!: EntityTable<Settings, 'id'>
  outbox!: Dexie.Table<OutboxEntry, [string, string]>
  /** Device-only key/value data (sync config, remembered token). Never synced or exported. */
  local!: EntityTable<LocalEntry, 'key'>

  constructor(name = 'fitness') {
    super(name)
    // Schema history: never edit a published version — add a new `this.version(n)` with an upgrade().
    this.version(1).stores({
      exercises: 'id, name, subGroup, movement, updatedAt',
      sets: 'id, exerciseId, sessionId, performedAt, updatedAt, [exerciseId+performedAt]',
      sessions: 'id, status, startedAt, updatedAt',
      templates: 'id, name, updatedAt',
      settings: 'id',
      // One pending entry per record; re-editing a record just refreshes its entry.
      outbox: '[table+recordId], queuedAt',
    })
    this.version(2).stores({ local: 'key' })
    // Sessions were removed: sets now stand alone and are grouped by day. The old `sessions` and
    // `templates` tables are left untouched (not deleted) so nothing already on a device is lost.
    this.version(3).stores({ sets: 'id, exerciseId, performedAt, updatedAt, [exerciseId+performedAt]' })
    // `isBodyweight` became `kind`; also add built-ins introduced since the device was set up.
    this.version(4)
      .stores({})
      .upgrade(async (tx) => {
        const table = tx.table('exercises')
        await table.toCollection().modify((e) => {
          Object.assign(e, normalizeExercise(e))
          delete e.isBodyweight
        })
        const have = new Set(await table.toCollection().primaryKeys())
        await table.bulkAdd(SEED_EXERCISES.filter((e) => !have.has(e.id)))
      })
    // Muscles and equipment, and a much larger built-in library. Untouched built-ins take the new
    // definitions (some names were clarified; ids never change); edited ones keep the user's edits
    // and only gain the missing fields.
    this.version(5).stores({}).upgrade(refreshBuiltIns)
    // Equipment-first names where a movement comes in several kinds of equipment, plus the missing
    // variations (cable / dumbbell / machine). Same rule as v5: untouched built-ins are renamed, ids stay.
    this.version(6).stores({}).upgrade(refreshBuiltIns)

    this.on('populate', (tx) => {
      tx.table('exercises').bulkAdd(SEED_EXERCISES)
      tx.table('settings').add(DEFAULT_SETTINGS)
    })
  }
}

/**
 * Bring the built-in library up to date: untouched built-ins (updatedAt 0) take the current
 * definitions, ones the user edited keep their edits and only gain missing fields, new ones are added.
 */
async function refreshBuiltIns(tx: Transaction) {
  const table = tx.table('exercises')
  const existing = new Map((await table.toArray()).map((e: Exercise) => [e.id, e]))
  for (const seed of SEED_EXERCISES) {
    const cur = existing.get(seed.id)
    if (!cur || cur.updatedAt === 0) await table.put(seed)
  }
  await table.toCollection().modify((e) => {
    Object.assign(e, normalizeExercise(e))
  })
}

export const db = new FitnessDB()

/** Ask the browser not to evict our data under storage pressure (important on iOS Safari). */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}
