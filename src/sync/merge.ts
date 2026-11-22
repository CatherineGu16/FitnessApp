import { db } from '../db/db'
import { observeTimestamp } from '../db/repo'
import type { SyncedTable } from '../db/types'

type Rec = { id: string; updatedAt: number; [k: string]: unknown }

/** Minimal shape checks so a hand-edited or corrupt remote file can't break the local database. */
const REQUIRED: Record<SyncedTable, Record<string, string>> = {
  exercises: { name: 'string', subGroup: 'string', movement: 'string', bodyPart: 'string', sortIndex: 'number', deleted: 'boolean' },
  sets: { exerciseId: 'string', sessionId: 'string', performedAt: 'number', reps: 'number', weight: 'number', unit: 'string', deleted: 'boolean' },
  sessions: { status: 'string', startedAt: 'number', deleted: 'boolean' },
  templates: { name: 'string', deleted: 'boolean' },
  settings: { unit: 'string', repCeiling: 'number' },
}

export function isValidRecord(table: SyncedTable, r: unknown): r is Rec {
  if (!r || typeof r !== 'object') return false
  const o = r as Record<string, unknown>
  if (typeof o.id !== 'string' || typeof o.updatedAt !== 'number' || !Number.isFinite(o.updatedAt)) return false
  if (table === 'settings' && o.id !== 'app') return false
  return Object.entries(REQUIRED[table]).every(([k, t]) => typeof o[k] === t)
}

/**
 * Merge incoming records into the local table: last write wins by `updatedAt`, ties keep local.
 * Returns the ids that were taken from `incoming`. With `enqueue`, accepted records are queued for
 * sync (used by backup import); records arriving *from* the remote are not.
 */
export async function mergeRecords(
  table: SyncedTable,
  incoming: unknown[],
  opts: { enqueue?: boolean } = {},
): Promise<{ applied: string[]; invalid: number }> {
  const valid = incoming.filter((r) => isValidRecord(table, r)) as Rec[]
  const applied: string[] = []
  await db.transaction('rw', db.table(table), db.outbox, async () => {
    for (const r of valid) {
      observeTimestamp(r.updatedAt)
      const local = (await db.table(table).get(r.id)) as Rec | undefined
      if (local && local.updatedAt >= r.updatedAt) continue
      await db.table(table).put(r)
      applied.push(r.id)
      if (opts.enqueue) await db.outbox.put({ table, recordId: r.id, queuedAt: Date.now(), attempts: 0 })
    }
  })
  return { applied, invalid: incoming.length - valid.length }
}
