import { useMemo, useState } from 'react'
import { SUB_GROUP_LABELS } from '../db/taxonomy'
import type { Exercise } from '../db/types'
import { useActiveSession, useAllSets, useSettings, useSummaries } from '../hooks/data'
import { formatDate, formatSet, formatSetList } from '../lib/format'
import { doneFirst } from '../lib/history'
import { buildIndex, searchExercises } from '../lib/search'
import { CheckIcon, SearchIcon } from './Icons'

/**
 * Searchable exercise list. Exercises you've done before come first (most recent at the top),
 * and each row shows your last session and personal best so you can pick and go.
 */
export function ExercisePicker({
  exercises,
  selected,
  onPick,
}: {
  exercises: Exercise[]
  selected: string[]
  onPick: (id: string) => void
}) {
  const [q, setQ] = useState('')
  const settings = useSettings()
  const sets = useAllSets()
  const active = useActiveSession()
  const summaries = useSummaries(exercises, sets, settings, active?.id)
  const index = useMemo(() => buildIndex(exercises), [exercises])
  const lastAt = (id: string) => summaries.get(id)?.usage.lastAt || undefined

  const base = q.trim() ? searchExercises(index, q) : [...exercises].sort((a, b) => a.name.localeCompare(b.name))
  const list = doneFirst(base, lastAt)
  const firstNew = list.findIndex((e) => !lastAt(e.id))
  const unit = settings.unit

  return (
    <div>
      <label className="relative mb-3 block">
        <SearchIcon className="absolute top-3.5 left-3 text-muted" width={20} height={20} />
        <input
          autoFocus
          type="search"
          aria-label="Search exercises"
          className="input pl-10"
          placeholder="Search exercises"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <ul className="card max-h-[60vh] overflow-y-auto">
        {list.map((e, i) => {
          const on = selected.includes(e.id)
          const sum = summaries.get(e.id)
          return (
            <li key={e.id} className="border-b border-line last:border-b-0">
              {i === 0 && firstNew !== 0 && <Divider>Done before</Divider>}
              {i === firstNew && <Divider>{firstNew === 0 ? 'All exercises' : 'Not done yet'}</Divider>}
              <button className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left" onClick={() => onPick(e.id)}>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{e.name}</span>
                  {sum?.lastSets.length ? (
                    <>
                      <span className="block truncate text-sm tabular-nums">
                        <span className="text-muted">Last ({formatDate(sum.lastSets[0].performedAt)}): </span>
                        {formatSetList(sum.lastSets, unit, e.isBodyweight)}
                      </span>
                      {sum.best && (
                        <span className="block text-sm text-gold tabular-nums">Best {formatSet(sum.best, unit, e.isBodyweight)}</span>
                      )}
                    </>
                  ) : (
                    <span className="text-xs text-muted">{SUB_GROUP_LABELS[e.subGroup]}</span>
                  )}
                </span>
                {on && <CheckIcon className="shrink-0 text-accent" />}
              </button>
            </li>
          )
        })}
        {list.length === 0 && <li className="p-4 text-center text-sm text-muted">No matches</li>}
      </ul>
    </div>
  )
}

function Divider({ children }: { children: string }) {
  return <div className="bg-surface-2 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-muted">{children}</div>
}
