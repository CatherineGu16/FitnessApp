import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { usePendingCount } from '../hooks/data'
import { prefersReducedMotion } from '../hooks/media'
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
      <div className="mb-1 text-center label text-label">{label}</div>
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

/**
 * Stepper for a hold time, in one min:sec field that fills from the right like a timer app: type
 * 1, 3, 0 for 1:30; backspace takes the last digit off. It opens the number pad (no colon needed).
 * Seconds over 59 ("0:90") roll into minutes when you leave the field; ± steps by `step` seconds.
 */
export function DurationStepper({
  value,
  onChange,
  step,
  min = 1,
  max = 1000,
}: {
  value: number
  onChange: (sec: number) => void
  step: number
  min?: number
  max?: number
}) {
  const [digits, setDigits] = useState(() => toDigits(value))
  const editing = useRef(false)
  useEffect(() => {
    if (!editing.current) setDigits(toDigits(value))
  }, [value])
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)))
  const bump = (d: number) => onChange(clamp(value + d))
  const padded = digits.padStart(3, '0')
  const text = `${Number(padded.slice(0, -2))}:${padded.slice(-2)}`
  return (
    <div className="flex-1">
      <div className="label mb-1 text-center text-label">Time</div>
      <div className="flex items-center rounded-2xl bg-surface-2">
        <button aria-label="Decrease time" className="tap grid h-14 w-12 shrink-0 place-items-center rounded-2xl hover:bg-line" onClick={() => bump(-step)}>
          <MinusIcon />
        </button>
        <input
          aria-label="Time"
          aria-description="minutes and seconds"
          type="text"
          inputMode="numeric"
          className="h-14 w-full min-w-0 flex-1 bg-transparent text-center text-2xl font-bold tabular-nums caret-transparent outline-none"
          value={text}
          onFocus={(e) => {
            editing.current = true
            e.target.select()
          }}
          onChange={(e) => {
            // Whatever was typed or deleted, keep the digits; leading zeros don't count. With the whole
            // field selected (on focus) the first digit replaces it.
            const next = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(-4)
            setDigits(next)
            const n = next.padStart(3, '0')
            const total = Number(n.slice(0, -2)) * 60 + Number(n.slice(-2))
            if (next) onChange(clamp(total))
          }}
          onSelect={(e) => {
            // Digits always go in at the right: keep either the whole field selected or the caret at the end.
            const el = e.currentTarget
            const end = el.value.length
            if (el.selectionEnd !== end || (el.selectionStart !== 0 && el.selectionStart !== end)) el.setSelectionRange(end, end)
          }}
          onBlur={() => {
            editing.current = false
            setDigits(toDigits(value))
          }}
        />
        <button aria-label="Increase time" className="tap grid h-14 w-12 shrink-0 place-items-center rounded-2xl hover:bg-line" onClick={() => bump(step)}>
          <PlusIcon />
        </button>
      </div>
    </div>
  )
}

/** Seconds as the digits a timer field shows: 90 → "130" (1:30). */
const toDigits = (sec: number) => String(Math.floor(sec / 60) * 100 + (sec % 60))

/**
 * The part of the screen you can actually see: on iPhone the keyboard shrinks it and can scroll it,
 * which would otherwise push a fixed sheet's header up under the status bar. Overlays size and place
 * themselves to it. Falls back to the full window where `visualViewport` isn't available.
 */
function useVisibleArea(): CSSProperties {
  const [box, setBox] = useState<CSSProperties>(() => readVisibleArea())
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setBox(readVisibleArea())
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return box
}

function readVisibleArea(): CSSProperties {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null
  return vv ? { top: vv.offsetTop, height: vv.height } : { top: 0, bottom: 0 }
}

/** Where a sheet's or flyout's pinned footer renders (see PinnedFooter). */
const FooterSlot = createContext<HTMLElement | null>(null)

/**
 * Keeps its content (Save, Log set…) pinned to the bottom of the surrounding Sheet or Drawer while
 * the rest scrolls. Outside one it just renders in place.
 */
export function PinnedFooter({ children }: { children: ReactNode }) {
  const slot = useContext(FooterSlot)
  return slot ? createPortal(children, slot) : <>{children}</>
}

/** The bottom bar a PinnedFooter renders into; hidden while empty. Clears the iPhone home bar. */
function FooterBar({ slotRef, className = '' }: { slotRef: (el: HTMLDivElement | null) => void; className?: string }) {
  return <div ref={slotRef} data-footer className={`shrink-0 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] empty:hidden ${className}`} />
}

/** Bottom sheet on phones, centred dialog on desktop. Never reaches under the status bar; a pinned footer stays visible. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const area = useVisibleArea()
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div
      className="fixed inset-x-0 z-50 flex items-end justify-center bg-black/60 pt-[max(0.5rem,env(safe-area-inset-top))] lg:items-center lg:p-6"
      style={area}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-full w-full flex-col overflow-hidden rounded-t-3xl border border-line bg-surface lg:max-w-lg lg:rounded-3xl [&:has(>[data-footer]:empty)]:pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <button aria-label="Close" className="tap grid place-items-center rounded-full hover:bg-surface-2" onClick={onClose}>
            <XIcon />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          <FooterSlot.Provider value={slot}>{children}</FooterSlot.Provider>
        </div>
        <FooterBar slotRef={setSlot} className="bg-surface" />
      </div>
    </div>
  )
}

/** How long the drawer takes to slide away, and the curve it uses both ways (iOS's sheet curve). */
const DRAWER_CLOSE_MS = 280
const DRAWER_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'

/**
 * Drawer that slides up from the bottom over the page, leaving a sliver of the list showing above
 * it. It closes with ✕, Escape, a tap on the dimmed list, or by dragging or flicking it down (from
 * the handle or title bar, or anywhere once scrolled to the top); it slides away rather than vanishing. Used on phones and tablets; on desktop the
 * exercise sits in a side panel instead.
 */
export function Drawer({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const area = useVisibleArea()
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined)
  const drag = useRef<{ x: number; y: number; t: number; dy: number; active: boolean } | null>(null)

  /** Slide away (from wherever a drag left it), then really close. */
  const close = () => {
    if (closing.current !== undefined) return
    const panel = panelRef.current
    const backdrop = backdropRef.current
    if (!panel || !backdrop || prefersReducedMotion()) return onClose()
    panel.style.transition = `transform ${DRAWER_CLOSE_MS}ms ${DRAWER_EASE}`
    panel.style.transform = 'translateY(100%)'
    backdrop.style.transition = `background-color ${DRAWER_CLOSE_MS}ms ease-out`
    backdrop.style.backgroundColor = 'transparent'
    closing.current = setTimeout(onClose, DRAWER_CLOSE_MS)
  }
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => () => clearTimeout(closing.current), [])
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])

  // Drag down to close: from the grab handle or the title bar at any time, elsewhere only with the
  // content scrolled to the top (so it never fights scrolling). Only on the drawer itself: a sheet
  // opened from it sits inside it in React's tree, so its touches bubble here too.
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0]
    const target = e.target as Element
    const onPanel = target.closest('[role="dialog"]') === e.currentTarget
    const fromTop = !!target.closest('header, [data-grabber]') || (scrollRef.current?.scrollTop ?? 0) <= 0
    drag.current = onPanel && fromTop && e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: Date.now(), dy: 0, active: false } : null
  }
  const onTouchMove = (e: TouchEvent) => {
    const d = drag.current
    const panel = panelRef.current
    if (!d || !panel) return
    const t = e.touches[0]
    const dx = t.clientX - d.x
    d.dy = t.clientY - d.y
    if (!d.active) {
      // Decide once: a clear downward drag moves the drawer; anything else is left to scrolling.
      if (d.dy > 10 && d.dy > 1.5 * Math.abs(dx)) d.active = true
      else if (Math.abs(dx) > 10 || d.dy < -10) drag.current = null
      if (!d.active) return
    }
    panel.style.transition = 'none'
    panel.style.transform = `translateY(${Math.max(0, d.dy)}px)`
  }
  const onTouchEnd = () => {
    const d = drag.current
    const panel = panelRef.current
    drag.current = null
    if (!d?.active || !panel) return
    // A quarter of the drawer's height is far enough, kept between 80 and 140 px.
    // A quick flick closes it too, even a short one.
    const flick = d.dy > 50 && d.dy / Math.max(1, Date.now() - d.t) > 0.5
    if (flick || d.dy > Math.max(80, Math.min(140, panel.offsetHeight * 0.25))) return close()
    // Not far enough: settle back.
    panel.style.transition = `transform 220ms ${DRAWER_EASE}`
    panel.style.transform = ''
  }

  return (
    <div
      ref={backdropRef}
      className="fade-in fixed inset-x-0 z-50 flex flex-col bg-black/60 pt-[max(0.75rem,env(safe-area-inset-top))]"
      style={area}
      onClick={close}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="drawer-in flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-t-3xl border-t border-line bg-bg sm:mx-auto sm:max-w-2xl sm:border-x [&:has(>[data-footer]:empty)]:pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        {/* Grab handle: says "this drags down". */}
        <div aria-hidden data-grabber className="flex h-5 shrink-0 items-center justify-center">
          <div className="h-1.5 w-10 rounded-full bg-line" />
        </div>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
          <FooterSlot.Provider value={slot}>{children}</FooterSlot.Provider>
        </div>
        <FooterBar slotRef={setSlot} className="bg-bg" />
      </div>
    </div>
  )
}

/**
 * Backup status as a dot: green when everything is backed up, red while anything isn't (pending,
 * saving, offline, error, or no backup set up). It pulses while saving. The words are in the
 * label and tooltip; tapping opens the sync settings.
 */
export function SyncPill() {
  const { status, lastSyncAt, error } = useSync()
  const pending = usePendingCount()
  let text: string
  switch (status) {
    case 'syncing':
      text = 'Syncing…'
      break
    case 'offline':
      text = pending ? `Offline · ${pending} saved on device` : 'Offline'
      break
    case 'error':
      text = `Sync error${error ? `: ${error}` : ''}`
      break
    case 'needsToken':
      text = pending ? `${pending} pending · access key needed` : 'Access key needed'
      break
    case 'disconnected':
      text = 'Not backed up'
      break
    default:
      text = pending ? `${pending} pending` : `Synced${lastSyncAt ? ` ${formatRelative(lastSyncAt)}` : ''}`
  }
  const synced = status === 'idle' && pending === 0
  return (
    <Link to="/settings#sync" aria-label={text} title={text} className="tap grid place-items-center rounded-full hover:bg-surface-2">
      <span
        data-synced={synced}
        className={`size-2.5 rounded-full ${synced ? 'bg-accent' : 'bg-danger'} ${status === 'syncing' ? 'motion-safe:animate-pulse' : ''}`}
      />
    </Link>
  )
}

export function Toasts() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),0.75rem)] z-[60] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto flex max-w-md items-center gap-1 rounded-2xl text-sm font-semibold shadow-lg ${
            t.tone === 'pr' ? 'bg-gold text-black' : t.tone === 'error' ? 'bg-danger text-white' : 'bg-surface-2 text-fg'
          }`}
        >
          <button className="min-h-11 flex-1 px-4 py-2 text-left" onClick={() => dismiss(t.id)}>
            {t.text}
          </button>
          {t.action && (
            <button
              className={`mr-1 min-h-11 rounded-xl px-3 font-bold underline-offset-2 hover:underline ${t.tone === 'info' ? 'text-accent' : ''}`}
              onClick={() => {
                dismiss(t.id)
                t.action!.run()
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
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

/**
 * Sticky page header. `children` render below the title row and stay pinned with it (e.g. a search
 * bar). `safeTop` clears the iPhone status bar; turn it off inside a drawer or panel that already does.
 */
export function PageHeader({
  title,
  back,
  right,
  safeTop = true,
  children,
}: {
  title: string
  back?: ReactNode
  right?: ReactNode
  safeTop?: boolean
  children?: ReactNode
}) {
  return (
    <header className={`sticky top-0 z-20 -mx-4 mb-3 border-b border-line bg-bg/90 px-4 py-2 backdrop-blur ${safeTop ? 'pt-safe' : ''}`}>
      <div className="flex items-center gap-2">
        {back}
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold">{title}</h1>
        {right}
      </div>
      {children}
    </header>
  )
}
