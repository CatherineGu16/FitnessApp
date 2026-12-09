/**
 * Pulling records in from elsewhere (the sync repo, or a backup file) into the local database. Every
 * pull goes through acceptIncoming, so the rules that must hold afterwards are applied once, here.
 */
import { db } from './db'
import { normalizeExercise } from './legacy'
import { enqueue, observeTimestamp, remapMergedSets } from './repo'
import type { SyncedTable } from './types'

type Rec = { id: string; updatedAt: number; [k: string]: unknown }

/** Minimal shape checks so a hand-edited or corrupt remote file can't break the local database. */
const REQUIRED: Record<SyncedTable, Record<string, string>> = {
  exercises: { name: 'string', subGroup: 'string', movement: 'string', bodyPart: 'string', sortIndex: 'number', deleted: 'boolean' },
  sets: { exerciseId: 'string', performedAt: 'number', reps: 'number', weight: 'number', unit: 'string', deleted: 'boolean' },
  settings: { unit: 'string', repCeiling: 'number' },
}

function isValidRecord(table: SyncedTable, r: unknown): r is Rec {
  if (!r || typeof r !== 'object') return false
  const o = r as Record<string, unknown>
  if (typeof o.id !== 'string' || typeof o.updatedAt !== 'number' || !Number.isFinite(o.updatedAt)) return false
  if (table === 'settings' && o.id !== 'app') return false
  return Object.entries(REQUIRED[table]).every(([k, t]) => typeof o[k] === t)
}

/**
 * Pull records into the local table: last write wins by `updatedAt`, ties keep local. Returns the ids
 * taken from `incoming`. With `queueForSync`, accepted records are queued to go up (a backup import);
 * records pulled *from* the remote are not. Afterwards, sets that point at an exercise merged on
 * another device are moved to where it was merged.
 */
export async function acceptIncoming(
  table: SyncedTable,
  incoming: unknown[],
  opts: { queueForSync?: boolean } = {},
): Promise<{ applied: string[]; invalid: number }> {
  const valid = (incoming.filter((r) => isValidRecord(table, r)) as Rec[]).map((r) => (table === 'exercises' ? normalizeExercise(r) : r))
  const applied: string[] = []
  await db.transaction('rw', db.table(table), db.outbox, async () => {
    for (const r of valid) {
      observeTimestamp(r.updatedAt)
      const local = (await db.table(table).get(r.id)) as Rec | undefined
      if (local && local.updatedAt >= r.updatedAt) continue
      await db.table(table).put(r)
      applied.push(r.id)
      if (opts.queueForSync) await enqueue(table, r.id)
    }
  })
  if (applied.length > 0 && table !== 'settings') await remapMergedSets()
  return { applied, invalid: incoming.length - valid.length }
}
