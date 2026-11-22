/**
 * Layout of the data repo:
 *   data/exercises.json  data/sessions.json  data/templates.json  data/settings.json
 *   data/sets/YYYY-MM.json   (one file per month keeps every file small)
 * Each file is a JSON array with one record per line, sorted by id, for readable git diffs.
 */
import { db } from '../db/db'
import type { SyncedTable } from '../db/types'

export const DATA_DIR = 'data'
export const SETS_DIR = 'data/sets'

export const TABLE_FILES: Record<Exclude<SyncedTable, 'sets'>, string> = {
  exercises: 'data/exercises.json',
  sessions: 'data/sessions.json',
  templates: 'data/templates.json',
  settings: 'data/settings.json',
}

const MONTH_FILE = /^data\/sets\/(\d{4})-(\d{2})\.json$/

export function setFileFor(performedAt: number): string {
  const d = new Date(performedAt)
  return `${SETS_DIR}/${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}.json`
}

export function tableForFile(path: string): SyncedTable | null {
  if (MONTH_FILE.test(path)) return 'sets'
  const hit = Object.entries(TABLE_FILES).find(([, p]) => p === path)
  return hit ? (hit[0] as SyncedTable) : null
}

/** Which file a pending outbox entry belongs to (null if the record vanished). */
export async function fileForRecord(table: SyncedTable, id: string): Promise<string | null> {
  if (table !== 'sets') return TABLE_FILES[table]
  const set = await db.sets.get(id)
  return set ? setFileFor(set.performedAt) : null
}

/** Every local record that belongs in a file, tombstones included. Untouched seed data is omitted. */
export async function localRecordsFor(path: string): Promise<{ id: string; updatedAt: number }[]> {
  const table = tableForFile(path)
  if (table === 'sets') {
    const [, y, m] = MONTH_FILE.exec(path)!
    const start = Date.UTC(+y, +m - 1, 1)
    const end = Date.UTC(+y, +m, 1)
    return db.sets.where('performedAt').between(start, end, true, false).toArray()
  }
  if (!table) return []
  const rows = (await db.table(table).toArray()) as { id: string; updatedAt: number }[]
  return rows.filter((r) => r.updatedAt > 0)
}

export function serialize(records: { id: string }[]): string {
  const sorted = [...records].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return sorted.length ? `[\n${sorted.map((r) => JSON.stringify(r)).join(',\n')}\n]\n` : '[]\n'
}

export function parse(text: string): unknown[] {
  const j = JSON.parse(text)
  if (!Array.isArray(j)) throw new Error('Expected a JSON array')
  return j
}
