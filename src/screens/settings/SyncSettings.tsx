import { useState, type FormEvent } from 'react'
import { usePendingCount } from '../../hooks/data'
import { formatRelative } from '../../lib/format'
import { connect, DATA_REPO, disconnect, syncNow, updateAccessKey, useSync } from '../../sync/engine'
import { attempt, toast } from '../../store/ui'
import { Group } from './layout'

const NEW_REPO_URL = 'https://github.com/new'
const NEW_KEY_URL = 'https://github.com/settings/personal-access-tokens/new'

const label = 'block text-sm font-semibold'
const helper = 'mt-1 block text-sm text-muted'
const link = 'font-semibold text-accent underline'

/**
 * Save your data to a private GitHub repo so every device stays in sync. Connecting asks for just a
 * GitHub username and an access key (a fine-grained token); the repo is always `fitness-data`. The key
 * stays on this device and is only ever sent to GitHub.
 */
export function SyncSettings() {
  const { status, repo, error, lastSyncAt } = useSync()
  const pending = usePendingCount()
  const [owner, setOwner] = useState('')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)

  const run = async (e: FormEvent, fn: () => Promise<void>, ok: string) => {
    e.preventDefault()
    setBusy(true)
    const done = await attempt(async () => {
      await fn()
      return true
    })
    setBusy(false)
    if (done) {
      setToken('')
      toast(ok)
    }
  }

  const keyField = (
    <label className={label}>
      Access key
      <input
        required
        type="password"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className="input mt-1.5 font-normal"
        placeholder="github_pat_…"
        value={token}
        onChange={(e) => setToken(e.target.value)}
      />
      <span className={`${helper} font-normal`}>Stays on this device and is only sent to GitHub.</span>
    </label>
  )

  if (status === 'disconnected') {
    return (
      <Group title="Sync across devices">
        <div className="p-3">
          <p className="text-sm text-muted">
            Keeps your workouts the same on your phone and computer by saving them to a private GitHub repo that only you can see. Everything still
            works offline.
          </p>
          <details className="mt-3 rounded-xl bg-surface-2 p-3 text-sm">
            <summary className="-m-3 p-3 font-semibold">First time? Set up GitHub (about 5 minutes)</summary>
            <ol className="mt-2 list-decimal space-y-2 pl-5">
              <li>
                <a className={link} href={NEW_REPO_URL} target="_blank" rel="noreferrer">
                  Create a new repo
                </a>{' '}
                named <code className="rounded bg-bg px-1 whitespace-nowrap">{DATA_REPO}</code>. Choose <b>Private</b>. Leave everything else empty.
              </li>
              <li>
                <a className={link} href={NEW_KEY_URL} target="_blank" rel="noreferrer">
                  Create a fine-grained access key
                </a>
                . Under Repository access pick <b>Only select repositories</b> and choose {DATA_REPO}. Under Permissions, set <b>Contents</b> to{' '}
                <b>Read and write</b>. Pick an expiration date, then copy the key.
              </li>
              <li>Paste it below. Do this once on each device. On iPhone and iPad, do it inside the installed app, not in Safari.</li>
            </ol>
          </details>
          <form className="mt-3 space-y-3" onSubmit={(e) => void run(e, () => connect(owner, token), 'Connected — syncing')}>
            <label className={label}>
              GitHub username
              <input
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="input mt-1.5 font-normal"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
              />
            </label>
            {keyField}
            <button className="btn-primary w-full" disabled={busy}>
              {busy ? 'Connecting…' : 'Connect'}
            </button>
          </form>
        </div>
      </Group>
    )
  }

  // A key is needed: this device never had one (an older version forgot it), or GitHub rejected it.
  const needsKey = status === 'needsToken' || (status === 'error' && /access key/i.test(error ?? ''))

  return (
    <Group title="Sync across devices">
      <div className="space-y-3 p-3">
        <div>
          <p className="text-sm">
            Syncing with <b>{repo}</b>.
          </p>
          <p className="text-sm text-muted" aria-live="polite">
            {status === 'syncing'
              ? 'Syncing…'
              : status === 'offline'
                ? 'Offline. Changes will sync when you reconnect.'
                : status === 'needsToken'
                  ? 'Enter your access key to keep syncing.'
                  : pending > 0
                    ? `${pending} ${pending === 1 ? 'change' : 'changes'} waiting to sync.`
                    : lastSyncAt
                      ? `Last synced ${formatRelative(lastSyncAt)}.`
                      : 'Not synced yet.'}
          </p>
        </div>
        {error && (
          <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">
            {error}
          </p>
        )}
        {needsKey && (
          <form className="space-y-3" onSubmit={(e) => void run(e, () => updateAccessKey(token), 'Syncing')}>
            <p className="text-sm">
              <a className={link} href={NEW_KEY_URL} target="_blank" rel="noreferrer">
                Create a new access key
              </a>{' '}
              for {DATA_REPO} if yours expired, then paste it here.
            </p>
            {keyField}
            <button className="btn-primary w-full" disabled={busy}>
              {busy ? 'Checking…' : 'Save key and sync'}
            </button>
          </form>
        )}
        <div className="flex flex-wrap gap-2">
          {!needsKey && (
            <button className="btn-ghost min-h-11 text-sm" disabled={status === 'syncing'} onClick={() => void syncNow()}>
              Sync now
            </button>
          )}
          {confirmDisconnect ? (
            <>
              <button
                className="btn min-h-11 text-sm text-danger hover:bg-surface-2"
                onClick={() => {
                  setConfirmDisconnect(false)
                  void attempt(disconnect)
                }}
              >
                Disconnect this device
              </button>
              <button className="btn min-h-11 text-sm text-muted hover:text-fg" onClick={() => setConfirmDisconnect(false)}>
                Keep syncing
              </button>
            </>
          ) : (
            <button className="btn min-h-11 text-sm text-muted hover:bg-surface-2 hover:text-fg" onClick={() => setConfirmDisconnect(true)}>
              Disconnect…
            </button>
          )}
        </div>
        {confirmDisconnect && <p className="text-sm text-muted">This device forgets the access key. Your workouts stay here and on GitHub.</p>}
      </div>
    </Group>
  )
}
