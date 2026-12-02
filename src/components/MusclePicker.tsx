import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { MUSCLE_LABELS, MUSCLE_REGIONS, MUSCLES } from '../db/taxonomy'
import type { Muscle, MuscleMap } from '../db/types'
import { SearchIcon, XIcon } from './Icons'

/**
 * Choose the muscles an exercise works: a searchable dropdown to add muscles (WAI-ARIA combobox +
 * listbox), and the chosen ones as chips below it. Each chip toggles between Target and Also works
 * and can be removed. The first muscle added becomes the target; later ones are "also works".
 *
 * Keyboard: ↑/↓ move through the list, Enter adds, Esc closes, Backspace on an empty field removes
 * the last chip.
 */
export function MusclePicker({ value, onChange }: { value: MuscleMap; onChange: (v: MuscleMap) => void }) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  const chosen = [...value.target, ...value.secondary]
  // Matches every word typed, in any order: "rear del" or "delt rear" both find the rear delt.
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const options = MUSCLES.filter((m) => !chosen.includes(m.key) && words.every((w) => m.label.toLowerCase().includes(w)))
  const optionId = (m: Muscle) => `${listId}-${m}`
  const activeOption = options[Math.min(active, options.length - 1)]

  const add = (m: Muscle) => {
    onChange(value.target.length === 0 ? { ...value, target: [m] } : { ...value, secondary: [...value.secondary, m] })
    setQuery('')
    setActive(0)
    inputRef.current?.focus()
  }
  const remove = (m: Muscle) => onChange({ target: value.target.filter((x) => x !== m), secondary: value.secondary.filter((x) => x !== m) })
  const toggleTarget = (m: Muscle) =>
    value.target.includes(m)
      ? onChange({ target: value.target.filter((x) => x !== m), secondary: [...value.secondary, m] })
      : onChange({ target: [...value.target, m], secondary: value.secondary.filter((x) => x !== m) })

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      if (options.length) setActive((i) => (Math.min(i, options.length - 1) + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
    } else if (e.key === 'Enter') {
      if (open && activeOption) {
        e.preventDefault()
        add(activeOption.key)
      }
    } else if (e.key === 'Escape') {
      // Close the list first; a second Esc can close the sheet.
      if (open) {
        e.preventDefault()
        e.stopPropagation()
        e.nativeEvent.stopImmediatePropagation()
        setOpen(false)
      }
    } else if (e.key === 'Backspace' && !query && chosen.length) {
      remove(chosen[chosen.length - 1])
    }
  }

  return (
    <div>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-3.5 left-3 text-muted" width={20} height={20} />
        <input
          ref={inputRef}
          role="combobox"
          aria-label="Add a muscle"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && activeOption ? optionId(activeOption.key) : undefined}
          className="input pl-10"
          placeholder="Add a muscle…"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={(e) => {
            setOpen(true)
            // On a phone the field can sit low in the sheet; bring it up so the list has room below.
            e.target.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
          }}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        {open && (
          <ul
            id={listId}
            role="listbox"
            aria-label="Muscles"
            className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-xl"
            // Keep focus in the field while clicking an option.
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.length === 0 && <li className="px-3 py-2 text-sm text-muted">{query ? 'No matching muscles' : 'All muscles added'}</li>}
            {MUSCLE_REGIONS.map((r) => {
              const inRegion = options.filter((m) => m.region === r.key)
              if (!inRegion.length) return null
              return (
                <li key={r.key} role="presentation">
                  <div role="presentation" className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-muted">
                    {r.label}
                  </div>
                  <ul role="group" aria-label={r.label}>
                    {inRegion.map((m) => (
                      <li
                        key={m.key}
                        id={optionId(m.key)}
                        role="option"
                        aria-selected={m.key === activeOption?.key}
                        onClick={() => add(m.key)}
                        onMouseEnter={() => setActive(options.indexOf(m))}
                        className={`cursor-pointer px-3 py-2 text-sm ${m.key === activeOption?.key ? 'bg-surface-2 text-fg' : 'text-fg'}`}
                      >
                        {m.label}
                      </li>
                    ))}
                  </ul>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {chosen.length > 0 ? (
        <ul aria-label="Muscles worked" className="mt-2 flex flex-wrap gap-2">
          {chosen.map((m) => {
            const isTarget = value.target.includes(m)
            return (
              <li
                key={m}
                className={`flex min-h-10 items-center gap-1 rounded-full border py-1 pr-1 pl-3 text-sm ${isTarget ? 'border-accent bg-accent/10' : 'border-line bg-surface-2'}`}
              >
                <span className={isTarget ? 'font-semibold' : ''}>{MUSCLE_LABELS[m]}</span>
                <button
                  type="button"
                  aria-pressed={isTarget}
                  aria-label={`${MUSCLE_LABELS[m]}: ${isTarget ? 'target' : 'also works'}. Toggle target`}
                  title={isTarget ? 'Target muscle — tap to make it "also works"' : 'Also works — tap to make it a target'}
                  onClick={() => toggleTarget(m)}
                  className={`ml-1 min-h-8 rounded-full px-2 text-xs font-semibold transition-colors ${
                    isTarget ? 'bg-accent text-on-accent hover:brightness-110' : 'border border-line text-muted hover:bg-line hover:text-fg'
                  }`}
                >
                  {isTarget ? 'Target' : 'Also works'}
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${MUSCLE_LABELS[m]}`}
                  onClick={() => remove(m)}
                  className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:bg-line hover:text-fg"
                >
                  <XIcon width={16} height={16} />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">No muscles yet. The first one you add is the target.</p>
      )}
    </div>
  )
}
