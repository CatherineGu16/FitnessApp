import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db/db'
import { acceptIncoming } from '../db/incoming'
import * as repo from '../db/repo'
import type { SyncConfig } from './credentials'
import { connect, disconnect, syncOnce, useSync } from './engine'
import { parse, setFileFor } from './files'
import { ConflictError, fromBase64, GitHubClient, toBase64, type RemoteFile } from './github'

/** In-memory stand-in for a GitHub repo's Contents API. */
class FakeRemote {
  files = new Map<string, RemoteFile>()
  puts: string[] = []
  private n = 0
  /** Simulate another device writing between our read and our write. Hooks clear themselves. */
  beforePut?: (path: string) => void

  async listDir(dir: string) {
    const out = new Map<string, string>()
    for (const [p, f] of this.files) if (p.startsWith(dir + '/') && !p.slice(dir.length + 1).includes('/')) out.set(p, f.sha)
    return out
  }
  async getFile(path: string) {
    return this.files.get(path) ?? null
  }
  async putFile(path: string, text: string, sha: string | undefined) {
    this.beforePut?.(path)
    const cur = this.files.get(path)
    if ((cur?.sha ?? undefined) !== sha) throw new ConflictError('conflict')
    const next = { text, sha: `sha${++this.n}` }
    this.files.set(path, next)
    this.puts.push(path)
    return next.sha
  }
  write(path: string, records: unknown[]) {
    this.files.set(path, { text: JSON.stringify(records), sha: `ext${++this.n}` })
  }
}

const cfg0: SyncConfig = { owner: 'me', repo: 'data', shas: {}, lastSyncAt: null }
const BENCH = 'seed:bench-press'

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('base64', () => {
  it('round-trips unicode', () => {
    const s = 'Bench 💪 — ñ'
    expect(fromBase64(toBase64(s))).toBe(s)
  })
})

describe('GitHubClient', () => {
  it('rejects unsafe owner/repo names', () => {
    expect(() => new GitHubClient('t', '../x', 'r')).toThrow()
    expect(() => new GitHubClient('t', 'me', 'my-data.repo')).not.toThrow()
  })

  it('sends the token only in the Authorization header', async () => {
    const calls: { url: string; init: RequestInit }[] = []
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      return new Response(JSON.stringify({ full_name: 'me/data', private: true, permissions: { push: true } }), { status: 200 })
    }) as unknown as typeof fetch
    const info = await new GitHubClient('secret-token', 'me', 'data', fake).getRepo()
    expect(info).toEqual({ fullName: 'me/data', isPrivate: true, canPush: true })
    expect(calls[0].url).toBe('https://api.github.com/repos/me/data')
    expect(calls[0].url).not.toContain('secret-token')
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer secret-token')
  })

  it('maps 401 to an auth error without leaking the token', async () => {
    const fake = (async () => new Response('{}', { status: 401 })) as unknown as typeof fetch
    await expect(new GitHubClient('secret-token', 'me', 'data', fake).getRepo()).rejects.toThrow(/rejected the access key/)
    await expect(new GitHubClient('secret-token', 'me', 'data', fake).getRepo()).rejects.not.toThrow(/secret-token/)
  })
})

describe('syncOnce', () => {
  it('pushes offline changes to monthly files and clears the outbox', async () => {
    const remote = new FakeRemote()
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    await repo.toggleFavorite(BENCH)
    expect(await repo.pendingChangeCount()).toBe(2)

    const cfg = await syncOnce(remote, cfg0)

    expect(await repo.pendingChangeCount()).toBe(0)
    expect(cfg.lastSyncAt).not.toBeNull()
    const setPath = setFileFor(set.performedAt)
    expect([...remote.files.keys()].sort()).toEqual(['data/exercises.json', setPath].sort())
    expect(parse(remote.files.get(setPath)!.text)).toMatchObject([{ id: set.id, reps: 8 }])
    // Untouched seed exercises are not uploaded, only the edited one.
    expect(parse(remote.files.get('data/exercises.json')!.text)).toHaveLength(1)
  })

  it('does nothing on a second pass when nothing changed', async () => {
    const remote = new FakeRemote()
    await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    const cfg = await syncOnce(remote, cfg0)
    const before = remote.puts.length
    await syncOnce(remote, cfg)
    expect(remote.puts.length).toBe(before)
  })

  it('accepts sets from older versions that still carry a sessionId, and ignores old session files', async () => {
    const remote = new FakeRemote()
    const t = Date.UTC(2026, 10, 1)
    remote.write(setFileFor(t), [
      { id: 'old-1', exerciseId: BENCH, sessionId: 's1', performedAt: t, reps: 5, weight: 225, unit: 'lb', updatedAt: t, deleted: false },
    ])
    remote.write('data/sessions.json', [{ id: 's1', status: 'finished', startedAt: t, updatedAt: t, deleted: false }])
    await syncOnce(remote, cfg0)
    expect((await db.sets.get('old-1'))?.reps).toBe(5)
    expect(remote.files.has('data/sessions.json')).toBe(true)
  })

  it('fills in kind, muscles and equipment for exercises synced from an older version', async () => {
    const remote = new FakeRemote()
    const { kind: _kind, muscles: _muscles, equipment: _equipment, ...pushUp } = (await db.exercises.get('seed:push-up'))!
    remote.write('data/exercises.json', [{ ...pushUp, isBodyweight: true, isFavorite: true, updatedAt: 99 }])
    await syncOnce(remote, cfg0)
    const local = await db.exercises.get('seed:push-up')
    expect(local).toMatchObject({ kind: 'bodyweight', isFavorite: true, equipment: 'bodyweight', muscles: { target: ['pecs'] } })
    expect(local).not.toHaveProperty('isBodyweight')
  })

  it('moves sets another device logged to an exercise merged here', async () => {
    const remote = new FakeRemote()
    const ex = await repo.createExercise({ name: 'Lat Pull Down', subGroup: 'back', movement: 'pull' })
    await repo.mergeExercise(ex.id, 'seed:lat-pulldown')
    const t = Date.UTC(2026, 10, 3)
    remote.write(setFileFor(t), [{ id: 'other-device', exerciseId: ex.id, performedAt: t, reps: 7, weight: 100, unit: 'lb', updatedAt: t, deleted: false }])
    await syncOnce(remote, cfg0)
    expect((await db.sets.get('other-device'))?.exerciseId).toBe('seed:lat-pulldown')
    // Queued so the fix reaches GitHub (and the other device) on the next pass.
    expect(await db.outbox.get(['sets', 'other-device'])).toBeTruthy()
  })

  it('pulls records written by another device', async () => {
    const remote = new FakeRemote()
    const t = Date.UTC(2026, 10, 1)
    remote.write(setFileFor(t), [
      { id: 'other-1', exerciseId: BENCH, performedAt: t, reps: 5, weight: 225, unit: 'lb', updatedAt: t, deleted: false },
    ])
    await syncOnce(remote, cfg0)
    expect((await db.sets.get('other-1'))?.weight).toBe(225)
  })

  it('merges by last write wins in both directions', async () => {
    const remote = new FakeRemote()
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    let cfg = await syncOnce(remote, cfg0)
    const path = setFileFor(set.performedAt)

    // Another device edits the set later.
    const remoteRec = parse(remote.files.get(path)!.text)[0] as Record<string, unknown>
    remote.write(path, [{ ...remoteRec, reps: 10, updatedAt: set.updatedAt + 1000 }])
    cfg = await syncOnce(remote, cfg)
    expect((await db.sets.get(set.id))?.reps).toBe(10)

    // Now this device edits again — local is newer, so it wins and is pushed.
    await repo.updateSet(set.id, { reps: 11 })
    await syncOnce(remote, cfg)
    expect(parse(remote.files.get(path)!.text)).toMatchObject([{ id: set.id, reps: 11 }])
  })

  it('retries when the file changes on GitHub mid-sync and keeps both changes', async () => {
    const remote = new FakeRemote()
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    const path = setFileFor(set.performedAt)
    remote.beforePut = (p) => {
      if (p === path) {
        remote.beforePut = undefined
        remote.write(path, [
          { id: 'other-2', exerciseId: BENCH, performedAt: set.performedAt, reps: 3, weight: 200, unit: 'lb', updatedAt: 1, deleted: false },
        ])
      }
    }
    await syncOnce(remote, cfg0)
    const ids = parse(remote.files.get(path)!.text).map((r) => (r as { id: string }).id)
    expect(ids.sort()).toEqual(['other-2', set.id].sort())
    expect(await db.sets.get('other-2')).toBeTruthy()
  })

  it('keeps changes made during a sync queued for the next pass', async () => {
    const remote = new FakeRemote()
    const set = await repo.logSet({ exerciseId: BENCH, reps: 8, weight: 135, unit: 'lb' })
    remote.beforePut = () => {
      remote.beforePut = undefined
      void repo.updateSet(set.id, { reps: 9 })
    }
    await syncOnce(remote, cfg0)
    // Give the concurrent write a moment to land.
    await new Promise((r) => setTimeout(r, 10))
    expect(await db.outbox.get(['sets', set.id])).toBeTruthy()
  })

  it('reports a corrupt remote file clearly instead of crashing', async () => {
    const remote = new FakeRemote()
    remote.files.set('data/settings.json', { text: '{oops', sha: 'x' })
    await expect(syncOnce(remote, cfg0)).rejects.toThrow(/not valid JSON/)
  })
})

describe('acceptIncoming', () => {
  it('ignores malformed records', async () => {
    const res = await acceptIncoming('sets', [{ id: 'x' }, null, 'str', { id: 'y', updatedAt: 5 }])
    expect(res).toEqual({ applied: [], invalid: 4 })
  })
})

describe('disconnecting', () => {
  it('during a sync leaves the device disconnected, without re-saving sync settings', async () => {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    let reachedSync!: () => void
    const syncing = new Promise<void>((r) => (reachedSync = r))
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.endsWith('/repos/me/fitness-data')) {
        return new Response(JSON.stringify({ full_name: 'me/fitness-data', private: true, permissions: { push: true } }), { status: 200 })
      }
      reachedSync()
      await gate
      return new Response('[]', { status: 404 })
    })
    try {
      const connecting = connect('me', 'github_pat_x')
      await syncing
      await disconnect()
      release()
      await connecting
      expect(useSync.getState()).toMatchObject({ status: 'disconnected', repo: null })
      expect(await db.local.get('sync.config')).toBeUndefined()
      expect(await db.local.get('sync.token')).toBeUndefined()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

