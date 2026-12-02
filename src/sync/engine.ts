import { liveQuery } from 'dexie'
import { create } from 'zustand'
import { db } from '../db/db'
import { enqueueAllForFullSync, remapMergedSets } from '../db/repo'
import type { OutboxEntry } from '../db/types'
import { clearCredentials, loadConfig, loadToken, saveConfig, saveToken, type SyncConfig } from './credentials'
import { DATA_DIR, fileForRecord, localRecordsFor, parse, serialize, SETS_DIR, tableForFile } from './files'
import { AuthError, ConflictError, GitHubClient, HttpError, NetworkError } from './github'
import { mergeRecords } from './merge'

type Remote = Pick<GitHubClient, 'listDir' | 'getFile' | 'putFile'>

/** Drop an outbox entry only if the record wasn't edited again while we were syncing it. */
async function removeIfUnchanged(e: OutboxEntry) {
  await db.transaction('rw', db.outbox, async () => {
    const cur = await db.outbox.get([e.table, e.recordId])
    if (cur && cur.queuedAt === e.queuedAt) await db.outbox.delete([e.table, e.recordId])
  })
}

/**
 * One full sync pass:
 *  1. snapshot the outbox (local changes waiting to go up)
 *  2. list remote files; a file needs work if it has local changes or its sha changed remotely
 *  3. per file: pull + merge (last write wins), then push the merged result if it differs
 *  4. clear the outbox entries that made it up
 * Optimistic concurrency via blob sha; on conflict the file is re-pulled and retried.
 */
export async function syncOnce(remote: Remote, cfg: SyncConfig, onProgress?: (cfg: SyncConfig) => Promise<void>) {
  const snapshot = await db.outbox.toArray()
  const dirty = new Map<string, OutboxEntry[]>()
  for (const e of snapshot) {
    const path = await fileForRecord(e.table, e.recordId)
    if (!path) {
      await removeIfUnchanged(e)
      continue
    }
    dirty.set(path, [...(dirty.get(path) ?? []), e])
  }

  const [top, sets] = await Promise.all([remote.listDir(DATA_DIR), remote.listDir(SETS_DIR)])
  const remoteShas = new Map([...top, ...sets])
  const paths = new Set(dirty.keys())
  for (const [p, sha] of remoteShas) if (tableForFile(p) && cfg.shas[p] !== sha) paths.add(p)

  let shas = { ...cfg.shas }
  for (const path of [...paths].sort()) {
    const table = tableForFile(path)!
    for (let attempt = 0; ; attempt++) {
      const file = remoteShas.has(path) || attempt > 0 ? await remote.getFile(path) : null
      if (file) {
        let incoming: unknown[]
        try {
          incoming = parse(file.text)
        } catch {
          throw new Error(`${path} in your data repo is not valid JSON — fix or delete it on GitHub`)
        }
        await mergeRecords(table, incoming)
      }
      const text = serialize(await localRecordsFor(path))
      try {
        if (file && file.text === text) shas = { ...shas, [path]: file.sha }
        else if (file || text !== '[]\n') shas = { ...shas, [path]: await remote.putFile(path, text, file?.sha, `Sync ${path}`) }
        break
      } catch (e) {
        if (e instanceof ConflictError && attempt < 3) continue
        throw e
      }
    }
    for (const e of dirty.get(path) ?? []) await removeIfUnchanged(e)
    cfg = { ...cfg, shas }
    await onProgress?.(cfg)
  }
  // Sets pulled from a device that didn't know an exercise was merged yet; queued for the next pass.
  await remapMergedSets()
  return { ...cfg, shas, lastSyncAt: Date.now() }
}

// ---------- App-wide sync engine ----------

export type SyncStatus = 'disconnected' | 'needsToken' | 'idle' | 'syncing' | 'offline' | 'error'

interface SyncState {
  status: SyncStatus
  error: string | null
  lastSyncAt: number | null
  repo: string | null
}

export const useSync = create<SyncState>(() => ({
  status: 'disconnected',
  error: null,
  lastSyncAt: null,
  repo: null,
}))

const BACKOFF_MS = [5_000, 30_000, 120_000, 600_000]
let client: GitHubClient | null = null
let cfg: SyncConfig | null = null
let running: Promise<void> | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let failures = 0
let initialized = false

const set = useSync.setState

function schedule(ms: number) {
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), ms)
}

function scheduleRetry() {
  schedule(BACKOFF_MS[Math.min(failures, BACKOFF_MS.length - 1)])
  failures++
}

export function syncNow(): Promise<void> {
  if (!client || !cfg) return Promise.resolve()
  if (running) return running
  if (!navigator.onLine) {
    set({ status: 'offline', error: null })
    return Promise.resolve()
  }
  clearTimeout(timer)
  set({ status: 'syncing' })
  const c = client
  // Disconnecting (or connecting elsewhere) mid-sync replaces `client`; a pass that finishes after
  // that must not save its progress or status, or it would bring the old connection back.
  const current = () => client === c
  running = (async () => {
    try {
      const next = await syncOnce(c, cfg!, async (partial) => {
        if (!current()) return
        cfg = partial
        await saveConfig(partial)
      })
      if (!current()) return
      cfg = next
      await saveConfig(next)
      failures = 0
      set({ status: 'idle', error: null, lastSyncAt: next.lastSyncAt })
      if ((await db.outbox.count()) > 0) schedule(2_000)
    } catch (e) {
      if (!current()) return
      if (e instanceof NetworkError) {
        set({ status: 'offline', error: null })
        scheduleRetry()
      } else if (e instanceof AuthError) {
        set({ status: 'error', error: e.message })
      } else {
        set({ status: 'error', error: e instanceof Error ? e.message : 'Sync failed' })
        scheduleRetry()
      }
    } finally {
      running = null
    }
  })()
  return running
}

/** The private repo your data is saved to. The setup steps ask you to create it with this name. */
export const DATA_REPO = 'fitness-data'

/** Validate an access key + repo. Refuses public repos so workout data never lands somewhere public. */
async function verify(owner: string, repo: string, token: string) {
  const c = new GitHubClient(token, owner, repo)
  const info = await c.getRepo().catch((e) => {
    if (e instanceof HttpError && e.status === 404) {
      throw new Error(`Couldn't find a repo named ${repo} on ${owner}'s GitHub that this access key can use. Check the username, create the repo, or give the key access to it.`)
    }
    throw e
  })
  if (!info.isPrivate) throw new Error(`${info.fullName} is public. Make it private (repo Settings → Danger Zone) to keep your workouts private.`)
  if (info.canPush === false) throw new Error(`This access key can't save to ${info.fullName}. Set Contents to Read and write.`)
  return c
}

/** Connect this device to `<owner>/fitness-data` with a fine-grained access key, then sync. */
export async function connect(owner: string, token: string) {
  const c = await verify(owner.trim(), DATA_REPO, token.trim())
  await saveToken(token.trim())
  cfg = { owner: c.owner, repo: c.repo, shas: {}, lastSyncAt: null }
  await saveConfig(cfg)
  client = c
  failures = 0
  await enqueueAllForFullSync()
  set({ repo: `${c.owner}/${c.repo}`, status: 'idle', error: null, lastSyncAt: null })
  await syncNow()
}

/** Replace the access key (it expired or was revoked, or this device needs it again), then sync. */
export async function updateAccessKey(token: string) {
  if (!cfg) throw new Error('Not connected')
  const c = await verify(cfg.owner, cfg.repo, token.trim())
  await saveToken(token.trim())
  client = c
  failures = 0
  set({ status: 'idle', error: null })
  await syncNow()
}

export async function disconnect() {
  clearTimeout(timer)
  client = null
  cfg = null
  await clearCredentials()
  set({ status: 'disconnected', error: null, lastSyncAt: null, repo: null })
}

export async function initSync() {
  if (initialized) return
  initialized = true

  window.addEventListener('online', () => void syncNow())
  window.addEventListener('offline', () => {
    if (client) set({ status: 'offline', error: null })
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow()
  })
  // Push local changes a few seconds after they happen (batches rapid set logging).
  liveQuery(() => db.outbox.count()).subscribe((n) => {
    const { status } = useSync.getState()
    if (n > 0 && client && (status === 'idle' || status === 'offline')) schedule(5_000)
  })

  cfg = await loadConfig()
  if (!cfg) return
  set({ repo: `${cfg.owner}/${cfg.repo}`, lastSyncAt: cfg.lastSyncAt })
  const token = await loadToken()
  if (!token) {
    set({ status: 'needsToken' })
    return
  }
  client = new GitHubClient(token, cfg.owner, cfg.repo)
  set({ status: 'idle' })
  await syncNow()
}
