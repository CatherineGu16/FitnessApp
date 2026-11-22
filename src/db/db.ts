import Dexie, { type EntityTable } from 'dexie'
import { SEED_EXERCISES } from './seed'
import type { Exercise, LocalEntry, OutboxEntry, Session, SetEntry, Settings, Template } from './types'

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  updatedAt: 0,
  unit: 'lb',
  groupingMode: 'bodyPart',
  sortMode: 'custom',
  groupOrder: [],
  repCeiling: 12,
  weightStep: { lb: 5, kg: 2.5 },
}

export class FitnessDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>
  sets!: EntityTable<SetEntry, 'id'>
  sessions!: EntityTable<Session, 'id'>
  templates!: EntityTable<Template, 'id'>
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

    this.on('populate', (tx) => {
      tx.table('exercises').bulkAdd(SEED_EXERCISES)
      tx.table('settings').add(DEFAULT_SETTINGS)
    })
  }
}

export const db = new FitnessDB()

/** Ask the browser not to evict our data under storage pressure (important on iOS Safari). */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}
