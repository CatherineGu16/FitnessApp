/**
 * Where the GitHub access key (fine-grained token) lives: the device-only `local` IndexedDB table,
 * so you enter it once per device. It is never synced, exported, logged, or placed in a URL, and is
 * only ever sent to api.github.com. Disconnecting deletes it.
 */
import { db } from '../db/db'

export interface SyncConfig {
  owner: string
  repo: string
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
  // Older versions could keep the key for the browser session only; still honour that one.
  return ((await db.local.get(TOKEN_KEY))?.value as string | undefined) ?? sessionStorage.getItem(TOKEN_KEY)
}

export async function saveToken(token: string): Promise<void> {
  await db.local.put({ key: TOKEN_KEY, value: token })
  sessionStorage.removeItem(TOKEN_KEY)
}

export async function clearCredentials(): Promise<void> {
  sessionStorage.removeItem(TOKEN_KEY)
  await db.local.bulkDelete([TOKEN_KEY, CONFIG_KEY])
}
