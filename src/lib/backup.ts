import { db } from '../db/db'
import type { SyncedTable } from '../db/types'
import { mergeRecords } from '../sync/merge'

const TABLES: SyncedTable[] = ['exercises', 'sets', 'sessions', 'templates', 'settings']

/** Everything except device-only data (sync config, token, outbox). */
export async function exportBackup(): Promise<string> {
  const data: Record<string, unknown> = { app: 'rep-tracker', version: 1, exportedAt: new Date().toISOString() }
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  return JSON.stringify(data)
}

/** Merge a backup into local data (newer records win) and queue the changes for sync. */
export async function importBackup(text: string): Promise<{ applied: number; invalid: number }> {
  let data: Record<string, unknown>
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON')
  }
  if (data?.app !== 'rep-tracker') throw new Error('That file is not a Rep Tracker backup')
  let applied = 0
  let invalid = 0
  for (const t of TABLES) {
    const rows = data[t]
    if (!Array.isArray(rows)) continue
    const r = await mergeRecords(t, rows, { enqueue: true })
    applied += r.applied.length
    invalid += r.invalid
  }
  return { applied, invalid }
}

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
