import { useMemo, useRef, useState } from 'react'
import { EQUIPMENT_LABELS, SUB_GROUP_LABELS } from '../db/taxonomy'
import type { Exercise } from '../db/types'
import { useAllSets, useSettings, useSummaries } from '../hooks/data'
import { formatDate, formatSet, formatSetList } from '../lib/format'
import { buildIndex, findExercises } from '../lib/search'
import { SearchIcon, XIcon } from './Icons'

/**
 * Always-visible search over the whole exercise library. Results drop down over the page as you
 * type: name matches first, then other keyword matches (aliases, target muscles), then exercises
 * that also work a muscle typed; within each, ones you've done before first (with your last workout
 * and best), then A–Z. ✕ or Escape clears it; picking one clears it too.
 */
export function ExercisePicker({ exercises, onPick }: { exercises: Exercise[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const settings = useSettings()
  const sets = useAllSets()
  const summaries = useSummaries(exercises, sets, settings)
  const index = useMemo(() => buildIndex(exercises), [exercises])
  const done = (id: string) => !!summaries.get(id)?.usage.lastAt
  const results = findExercises(exercises, index, q, done)
  const tiers = [
    { label: '', list: results.byName },
    { label: 'Other matches', list: results.byKeyword },
    { label: 'Also works it', list: results.bySecondary },
  ].filter((t) => t.list.length)
  const unit = settings.unit

  const row = (e: Exercise) => {
    const sum = summaries.get(e.id)
    return (
      <li key={e.id} className="border-b border-line last:border-b-0">
        <button
          className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-2"
          onClick={() => {
            onPick(e.id)
            setQ('')
          }}
        >
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {e.name}
              {sum?.lastSets.length ? <span className="ml-2 text-xs font-normal text-muted">{SUB_GROUP_LABELS[e.subGroup]}</span> : null}
            </span>
            {sum?.lastSets.length ? (
              <>
                <span className="block truncate text-sm tabular-nums">
                  <span className="text-muted">Last ({formatDate(sum.lastSets[0].performedAt)}): </span>
                  {formatSetList(sum.lastSets, unit, e.kind)}
                </span>
                {sum.best && <span className="block text-sm text-gold tabular-nums">Best {formatSet(sum.best, unit, e.kind)}</span>}
              </>
            ) : (
              <span className="text-xs text-muted">
                {SUB_GROUP_LABELS[e.subGroup]} · {EQUIPMENT_LABELS[e.equipment]}
              </span>
            )}
          </span>
        </button>
      </li>
    )
  }

  return (
    // The results float over the page below (they don't push it down).
    <div className="relative mt-2">
      <label className="relative block">
        <SearchIcon className="absolute top-3.5 left-3 text-muted" width={20} height={20} />
        <input
          ref={inputRef}
          type="search"
          aria-label="Search all exercises"
          className="input pr-12 pl-10"
          placeholder="Search any exercise"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setQ('')}
        />
      </label>
      {q && (
        <button
          aria-label="Clear search"
          className="absolute top-0 right-0 grid h-12 w-12 place-items-center rounded-xl text-muted hover:text-fg"
          onClick={() => {
            setQ('')
            inputRef.current?.focus()
          }}
        >
          <XIcon width={20} height={20} />
        </button>
      )}
      {q.trim() && (
        <ul aria-label="Search results" className="card absolute inset-x-0 top-full z-30 mt-2 max-h-[60vh] overflow-y-auto overscroll-contain shadow-2xl shadow-black/50">
          {tiers.map((t) => (
            <li key={t.label || 'name'}>
              {t.label && <Divider>{t.label}</Divider>}
              <ul>{t.list.map(row)}</ul>
            </li>
          ))}
          {tiers.length === 0 && <li className="p-4 text-center text-sm text-muted">No matches</li>}
        </ul>
      )}
    </div>
  )
}

function Divider({ children }: { children: string }) {
  return <div className="bg-surface-2 px-3 py-1 label text-label">{children}</div>
}
