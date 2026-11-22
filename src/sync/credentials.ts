/**
 * Where the GitHub token lives. There is no OS keychain in a browser, so:
 *  - default: sessionStorage only (gone when the tab/app session ends; re-enter next time)
 *  - opt-in "remember on this device": stored in the device-only `local` IndexedDB table
 * Either way it is never synced, exported, logged, or placed in a URL.
 */
import { db } from '../db/db'

export interface SyncConfig {
  owner: string
  repo: string
  remember: boolean
  /** Last blob sha seen/pushed for each remote file — lets us skip unchanged files. */
  shas: Record<string, string>
  lastSyncAt: number | null
}

const CONFIG_KEY = 'sync.config'
const TOKEN_KEY = 'sync.token'

export async function loadConfig(): Promise<SyncConfig | null> {
  return ((await db.local.get(CONFIG_KEY))?.value as SyncConfig | undefined) ?? null
}

export async function saveConfig(cfg: SyncConfig): Promise<void> {
  await db.local.put({ key: CONFIG_KEY, value: cfg })
}

export async function loadToken(): Promise<string | null> {
  const s = sessionStorage.getItem(TOKEN_KEY)
  if (s) return s
  return ((await db.local.get(TOKEN_KEY))?.value as string | undefined) ?? null
}

export async function saveToken(token: string, remember: boolean): Promise<void> {
  sessionStorage.setItem(TOKEN_KEY, token)
  if (remember) await db.local.put({ key: TOKEN_KEY, value: token })
  else await db.local.delete(TOKEN_KEY)
}

export async function clearCredentials(): Promise<void> {
  sessionStorage.removeItem(TOKEN_KEY)
  await db.local.bulkDelete([TOKEN_KEY, CONFIG_KEY])
}
