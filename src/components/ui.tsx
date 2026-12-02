import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { usePendingCount } from '../hooks/data'
import { formatRelative } from '../lib/format'
import { useSync } from '../sync/engine'
import { useToasts } from '../store/ui'
import { MinusIcon, PlusIcon, XIcon } from './Icons'

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold transition-colors ${
            value === o.value ? 'bg-surface text-fg shadow' : 'text-muted hover:text-fg'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Big +/- stepper with a typeable centre value — easy to hit between sets. */
export function Stepper({
  label,
  value,
  onChange,
  step,
  min = 0,
  max = 5000,
  integer = false,
  suffix,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  step: number
  min?: number
  max?: number
  integer?: boolean
  suffix?: string
}) {
  const [text, setText] = useState(String(value))
  const editing = useRef(false)
  useEffect(() => {
    if (!editing.current) setText(String(value))
  }, [value])
  const clamp = (v: number) => Math.min(max, Math.max(min, integer ? Math.round(v) : Math.round(v * 100) / 100))
  const bump = (d: number) => onChange(clamp(value + d))
  return (
    <div className="flex-1">
      <div className="mb-1 text-center text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className="flex items-center rounded-2xl bg-surface-2">
        <button aria-label={`Decrease ${label}`} className="tap grid h-14 w-12 shrink-0 place-items-center rounded-2xl hover:bg-line" onClick={() => bump(-step)}>
          <MinusIcon />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            aria-label={label}
            type="number"
            inputMode={integer ? 'numeric' : 'decimal'}
            className={`h-14 w-full min-w-0 bg-transparent text-center font-bold tabular-nums outline-none ${text.length > 5 ? 'text-base' : text.length > 3 ? 'text-xl' : 'text-2xl'}`}
            value={text}
            onFocus={(e) => {
              editing.current = true
              e.target.select()
            }}
            onChange={(e) => {
              setText(e.target.value)
              const v = Number(e.target.value)
              if (e.target.value !== '' && Number.isFinite(v)) onChange(clamp(v))
            }}
            onBlur={() => {
              editing.current = false
              setText(String(value))
            }}
          />
          {suffix && <span className="pointer-events-none absolute right-1 bottom-1 text-[10px] text-muted">{suffix}</span>}
        </div>
        <button aria-label={`Increase ${label}`} className="tap grid h-14 w-12 shrink-0 place-items-center rounded-2xl hover:bg-line" onClick={() => bump(step)}>
          <PlusIcon />
        </button>
      </div>
    </div>
  )
}

/** Bottom sheet on phones, centred dialog on desktop. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 lg:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="pb-safe max-h-[90vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-surface lg:max-w-lg lg:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface px-4 py-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <button aria-label="Close" className="tap grid place-items-center rounded-full hover:bg-surface-2" onClick={onClose}>
            <XIcon />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  )
}

/** Panel that slides in from the right over the page: full screen on phones, a drawer on wider screens. */
export function Flyout({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="flyout-in pb-safe h-full w-full overflow-y-auto border-line bg-bg px-4 sm:max-w-lg sm:border-l"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

export function SyncPill() {
  const { status, lastSyncAt, error } = useSync()
  const pending = usePendingCount()
  let text: string
  let tone = 'text-muted'
  switch (status) {
    case 'syncing':
      text = 'Syncing…'
      break
    case 'offline':
      text = pending ? `Offline · ${pending} saved on device` : 'Offline'
      tone = 'text-gold'
      break
    case 'error':
      text = 'Sync error'
      tone = 'text-danger'
      break
    case 'needsToken':
      text = pending ? `${pending} pending · access key needed` : 'Access key needed'
      tone = 'text-gold'
      break
    case 'disconnected':
      text = 'On this device'
      break
    default:
      text = pending ? `⏳ ${pending} pending` : `✓ Synced${lastSyncAt ? ` ${formatRelative(lastSyncAt)}` : ''}`
  }
  return (
    <Link
      to="/settings#sync"
      title={error ?? undefined}
      className={`inline-flex min-h-8 items-center rounded-full border border-line bg-surface px-3 text-xs font-medium transition-colors hover:bg-surface-2 ${tone}`}
    >
      {text}
    </Link>
  )
}

export function Toasts() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-[60] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <button
          key={t.id}
          onClick={() => dismiss(t.id)}
          role="status"
          className={`pointer-events-auto max-w-md rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg ${
            t.tone === 'pr' ? 'bg-gold text-black' : t.tone === 'error' ? 'bg-danger text-white' : 'bg-surface-2 text-fg'
          }`}
        >
          {t.text}
        </button>
      ))}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card p-6 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  )
}

/** Sticky page header. `children` render below the title row and stay pinned with it (e.g. a search bar). */
export function PageHeader({ title, back, right, children }: { title: string; back?: ReactNode; right?: ReactNode; children?: ReactNode }) {
  return (
    <header className="pt-safe sticky top-0 z-20 -mx-4 mb-3 border-b border-line bg-bg/90 px-4 py-2 backdrop-blur">
      <div className="flex items-center gap-2">
        {back}
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">{title}</h1>
        {right}
      </div>
      {children}
    </header>
  )
}
