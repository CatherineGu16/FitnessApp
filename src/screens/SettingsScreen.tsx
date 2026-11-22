import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { EditExerciseSheet } from '../components/EditExerciseSheet'
import { ChevronIcon, PlusIcon } from '../components/Icons'
import { PageHeader, Segmented, Stepper } from '../components/ui'
import { updateSettings } from '../db/repo'
import { SUB_GROUP_LABELS } from '../db/taxonomy'
import type { Exercise, GroupingMode, Unit } from '../db/types'
import { useExercises, usePendingCount, useSettings } from '../hooks/data'
import { downloadText, exportBackup, importBackup } from '../lib/backup'
import { formatRelative } from '../lib/format'
import { groupKeysFor, orderKeys } from '../lib/grouping'
import { connect, disconnect, syncNow, unlock, useSync } from '../sync/engine'
import { attempt, toast, useUI } from '../store/ui'

export function SettingsScreen() {
  const settings = useSettings()
  const { theme, setTheme } = useUI()
  const { hash } = useLocation()
  const syncRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (hash === '#sync') syncRef.current?.scrollIntoView({ block: 'start' })
  }, [hash])

  return (
    <div className="px-4 lg:mx-auto lg:max-w-2xl">
      <PageHeader title="Settings" />

      <Group title="Units & progression">
        <Row label="Weight unit">
          <div className="w-40">
            <Segmented<Unit>
              label="Weight unit"
              value={settings.unit}
              onChange={(unit) => void attempt(() => updateSettings({ unit }))}
              options={[
                { value: 'lb', label: 'lb' },
                { value: 'kg', label: 'kg' },
              ]}
            />
          </div>
        </Row>
        <div className="p-3">
          <p className="mb-2 text-sm text-muted">
            "Start with" adds a rep each session until you hit the rep ceiling, then adds one weight step.
          </p>
          <div className="flex gap-3">
            <Stepper label="Rep ceiling" value={settings.repCeiling} step={1} min={2} max={50} integer onChange={(repCeiling) => void attempt(() => updateSettings({ repCeiling }))} />
            <Stepper
              label={`Step (${settings.unit})`}
              value={settings.weightStep[settings.unit]}
              step={settings.unit === 'lb' ? 2.5 : 1.25}
              min={0.25}
              max={100}
              onChange={(v) => void attempt(() => updateSettings({ weightStep: { ...settings.weightStep, [settings.unit]: v } }))}
            />
          </div>
        </div>
      </Group>

      <Group title="Appearance">
        <Row label="Theme">
          <div className="w-44">
            <Segmented
              label="Theme"
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'dark', label: 'Dark' },
                { value: 'light', label: 'Light' },
              ]}
            />
          </div>
        </Row>
      </Group>

      <GroupOrder mode={settings.groupingMode} saved={settings.groupOrder} />
      <ManageExercises />

      <div ref={syncRef} className="scroll-mt-16">
        <SyncSettings />
      </div>
      <Backup />
      <p className="mb-6 text-center text-xs text-muted">Rep Tracker · your data lives on this device{useSync().repo ? ' and in your private repo' : ''}.</p>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4">
      <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">{title}</h2>
      <div className="card divide-y divide-line overflow-hidden">{children}</div>
    </section>
  )
}

function Row({ label, sub, children }: { label: string; sub?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2">
      <div className="flex-1">
        <div className="font-medium">{label}</div>
        {sub && <div className="text-xs text-muted">{sub}</div>}
      </div>
      {children}
    </div>
  )
}

function GroupOrder({ mode: initialMode, saved }: { mode: GroupingMode; saved: string[] }) {
  const [mode, setMode] = useState(initialMode)
  const [open, setOpen] = useState(false)
  const keys = groupKeysFor(mode)
  // Order top-level groups and their children separately, like the list does.
  const top = orderKeys(
    keys.filter((k) => !k.indent),
    (k) => k.key,
    saved,
  )
  const childrenOf = (parent: string) => {
    const start = keys.findIndex((k) => k.key === parent)
    const kids: typeof keys = []
    for (let i = start + 1; i < keys.length && keys[i].indent; i++) kids.push(keys[i])
    return orderKeys(kids, (k) => k.key, saved)
  }
  const flat = top.flatMap((t) => [t, ...childrenOf(t.key)])

  const move = (list: typeof keys, i: number, d: number) => {
    const next = [...list]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    // Save the full order for this mode; keep the other mode's saved keys too.
    const moved = new Set(next.map((k) => k.key))
    const fullOrder = flat.map((k) => k.key).filter((k) => !moved.has(k))
    const rebuilt = [...next.map((k) => k.key), ...fullOrder]
    const other = saved.filter((k) => !keys.some((x) => x.key === k))
    void attempt(() => updateSettings({ groupOrder: [...rebuilt, ...other] }))
  }

  return (
    <Group title="Group order">
      <button className="flex min-h-14 w-full items-center px-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="flex-1 font-medium">Reorder groups</span>
        <ChevronIcon dir={open ? 'down' : 'right'} className="text-muted" />
      </button>
      {open && (
        <div className="p-3">
          <Segmented<GroupingMode>
            label="Grouping"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'bodyPart', label: 'Body part' },
              { value: 'movement', label: 'Push / Pull' },
            ]}
          />
          <ul className="mt-3 space-y-1">
            {top.map((t, i) => (
              <li key={t.key}>
                <OrderRow label={t.label} first={i === 0} last={i === top.length - 1} onMove={(d) => move(top, i, d)} />
                {childrenOf(t.key).map((c, j, kids) => (
                  <div key={c.key} className="ml-6">
                    <OrderRow label={c.label} first={j === 0} last={j === kids.length - 1} onMove={(d) => move(kids, j, d)} small />
                  </div>
                ))}
              </li>
            ))}
          </ul>
          {saved.length > 0 && (
            <button className="mt-3 text-sm font-semibold text-accent" onClick={() => void attempt(() => updateSettings({ groupOrder: [] }))}>
              Reset to default order
            </button>
          )}
        </div>
      )}
    </Group>
  )
}

function OrderRow({ label, first, last, onMove, small }: { label: string; first: boolean; last: boolean; onMove: (d: number) => void; small?: boolean }) {
  return (
    <div className={`flex items-center rounded-xl bg-surface-2 pl-3 ${small ? 'mt-1' : 'mt-2'}`}>
      <span className={`flex-1 ${small ? 'text-sm' : 'font-semibold'}`}>{label}</span>
      <button aria-label={`Move ${label} up`} disabled={first} className="tap grid place-items-center text-muted disabled:opacity-20" onClick={() => onMove(-1)}>
        <ChevronIcon dir="up" width={18} height={18} />
      </button>
      <button aria-label={`Move ${label} down`} disabled={last} className="tap grid place-items-center text-muted disabled:opacity-20" onClick={() => onMove(1)}>
        <ChevronIcon dir="down" width={18} height={18} />
      </button>
    </div>
  )
}

function ManageExercises() {
  const exercises = useExercises()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null)
  const sorted = [...(exercises ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Group title="Exercises">
      <button className="flex min-h-14 w-full items-center px-3 text-left" onClick={() => setEditing('new')}>
        <PlusIcon className="mr-2 text-accent" />
        <span className="flex-1 font-medium">Add custom exercise</span>
      </button>
      <button className="flex min-h-14 w-full items-center px-3 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="flex-1 font-medium">Edit or re-tag exercises ({sorted.length})</span>
        <ChevronIcon dir={open ? 'down' : 'right'} className="text-muted" />
      </button>
      {open &&
        sorted.map((e) => (
          <button key={e.id} className="flex min-h-12 w-full items-center px-3 text-left" onClick={() => setEditing(e)}>
            <span className="flex-1">
              {e.name}
              {e.isCustom && <span className="ml-2 text-xs text-accent">custom</span>}
            </span>
            <span className="text-xs text-muted">
              {SUB_GROUP_LABELS[e.subGroup]} · {e.movement}
            </span>
          </button>
        ))}
      <EditExerciseSheet open={!!editing} exercise={editing === 'new' ? undefined : (editing ?? undefined)} onClose={() => setEditing(null)} />
    </Group>
  )
}

function SyncSettings() {
  const { status, repo, error, lastSyncAt, remember } = useSync()
  const pending = usePendingCount()
  const [owner, setOwner] = useState('')
  const [repoName, setRepoName] = useState('')
  const [token, setToken] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [busy, setBusy] = useState(false)

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true)
    const res = await attempt(async () => {
      await fn()
      return true
    })
    setBusy(false)
    if (res) {
      setToken('')
      toast(ok)
    }
  }

  return (
    <Group title="Backup to GitHub (private repo)">
      {status === 'disconnected' ? (
        <div className="space-y-3 p-3">
          <p className="text-sm text-muted">
            Sync your data to a <b className="text-fg">private</b> GitHub repo you own. Everything still works offline — changes are saved on
            this device and uploaded when you're back online.
          </p>
          <details className="rounded-xl bg-surface-2 p-3 text-sm">
            <summary className="cursor-pointer font-semibold">How to set it up (2 min)</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
              <li>
                On GitHub, create a new <b className="text-fg">private</b> repo (e.g. <code>fitness-data</code>).
              </li>
              <li>
                Settings → Developer settings → Personal access tokens → <b className="text-fg">Fine-grained tokens</b> → Generate.
              </li>
              <li>
                Repository access: <b className="text-fg">Only select repositories</b> → pick that repo.
              </li>
              <li>
                Permissions → Repository → <b className="text-fg">Contents: Read and write</b>. Nothing else.
              </li>
              <li>Set an expiry, generate, and paste the token below.</li>
            </ol>
          </details>
          <div className="flex gap-2">
            <input className="input" placeholder="GitHub username" autoCapitalize="none" autoCorrect="off" value={owner} onChange={(e) => setOwner(e.target.value)} />
            <input className="input" placeholder="repo name" autoCapitalize="none" autoCorrect="off" value={repoName} onChange={(e) => setRepoName(e.target.value)} />
          </div>
          <input
            className="input"
            type="password"
            autoComplete="off"
            placeholder="Fine-grained token (github_pat_…)"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <RememberToggle checked={rememberMe} onChange={setRememberMe} />
          <button
            className="btn-primary w-full"
            disabled={busy || !owner || !repoName || !token}
            onClick={() => run(() => connect(owner, repoName, token, rememberMe), 'Connected — syncing')}
          >
            {busy ? 'Checking…' : 'Connect'}
          </button>
        </div>
      ) : (
        <div className="space-y-3 p-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold">{repo}</div>
              <div className="text-xs text-muted">
                {status === 'syncing'
                  ? 'Syncing…'
                  : status === 'offline'
                    ? 'Offline — changes are saved on this device'
                    : status === 'needsToken'
                      ? 'Enter your token to resume syncing'
                      : lastSyncAt
                        ? `Last synced ${formatRelative(lastSyncAt)}`
                        : 'Not synced yet'}
                {pending > 0 && ` · ${pending} pending`}
              </div>
            </div>
            {status !== 'needsToken' && (
              <button className="btn-ghost min-h-10 text-sm" disabled={status === 'syncing'} onClick={() => void syncNow()}>
                Sync now
              </button>
            )}
          </div>
          {error && <p className="rounded-xl bg-danger/10 p-2 text-sm text-danger">{error}</p>}
          {(status === 'needsToken' || (status === 'error' && /token|permission/i.test(error ?? ''))) && (
            <div className="space-y-2">
              <input className="input" type="password" autoComplete="off" placeholder="Fine-grained token" value={token} onChange={(e) => setToken(e.target.value)} />
              <button className="btn-primary w-full" disabled={busy || !token} onClick={() => run(() => unlock(token), 'Syncing')}>
                {busy ? 'Checking…' : 'Resume syncing'}
              </button>
            </div>
          )}
          <p className="text-xs text-muted">
            Token {remember ? 'is remembered on this device' : 'is kept only until you close the app'}. It is never uploaded or exported.
          </p>
          <button
            className="text-sm font-semibold text-danger"
            onClick={() => {
              if (confirm('Disconnect GitHub sync? Your data stays on this device and in the repo; the token is removed from this device.'))
                void attempt(disconnect)
            }}
          >
            Disconnect
          </button>
        </div>
      )}
    </Group>
  )
}

function RememberToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-3 rounded-xl bg-surface-2 p-3">
      <input type="checkbox" className="mt-1 h-5 w-5 accent-[var(--accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="text-sm">
        <span className="block font-medium">Remember on this device</span>
        <span className="text-muted">Convenient, but anyone with access to this browser could use the token. Only on your own phone.</span>
      </span>
    </label>
  )
}

function Backup() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
  }, [])
  return (
    <Group title="Backup file">
      <Row label="Export data" sub="Download everything as a JSON file">
        <button
          className="btn-ghost min-h-10 text-sm"
          onClick={async () => {
            const text = await exportBackup()
            downloadText(`rep-tracker-${new Date().toISOString().slice(0, 10)}.json`, text)
          }}
        >
          Export
        </button>
      </Row>
      <Row label="Import data" sub="Merge a backup file (newer entries win)">
        <button className="btn-ghost min-h-10 text-sm" onClick={() => fileRef.current?.click()}>
          Import
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const r = await attempt(async () => importBackup(await f.text()))
            if (r) toast(`Imported ${r.applied} entries${r.invalid ? ` · skipped ${r.invalid} invalid` : ''}`)
          }}
        />
      </Row>
      {persisted === false && (
        <div className="p-3 text-xs text-gold">
          Your browser may clear this app's data if storage runs low or it isn't used for a while. Add the app to your home screen and
          connect GitHub sync to keep it safe.
        </div>
      )}
    </Group>
  )
}
