import { useMemo, useState } from 'react'
import { SUB_GROUP_LABELS } from '../db/taxonomy'
import type { Exercise } from '../db/types'
import { useAllSets, useSettings, useSummaries } from '../hooks/data'
import { formatDate, formatSet, formatSetList } from '../lib/format'
import { doneFirst } from '../lib/history'
import { buildIndex, searchExercises } from '../lib/search'
import { SearchIcon } from './Icons'

/**
 * Always-visible search over the whole exercise library. Results appear as you type, exercises
 * you've done before first (most recent at the top), each with your last workout and personal best.
 * Picking one clears the search.
 */
export function ExercisePicker({ exercises, onPick }: { exercises: Exercise[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState('')
  const settings = useSettings()
  const sets = useAllSets()
  const summaries = useSummaries(exercises, sets, settings)
  const index = useMemo(() => buildIndex(exercises), [exercises])
  const lastAt = (id: string) => summaries.get(id)?.usage.lastAt || undefined

  const list = doneFirst(searchExercises(index, q), lastAt)
  const firstNew = list.findIndex((e) => !lastAt(e.id))
  const unit = settings.unit

  return (
    <div>
      <label className="relative mt-2 block">
        <SearchIcon className="absolute top-3.5 left-3 text-muted" width={20} height={20} />
        <input
          type="search"
          aria-label="Search all exercises"
          className="input pl-10"
          placeholder="Search any exercise"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {q.trim() && (
        <ul className="card mt-2 max-h-[50vh] overflow-y-auto">
          {list.map((e, i) => {
            const sum = summaries.get(e.id)
            return (
              <li key={e.id} className="border-b border-line last:border-b-0">
                {i === 0 && firstNew !== 0 && <Divider>Done before</Divider>}
                {i === firstNew && <Divider>{firstNew === 0 ? 'All exercises' : 'Not done yet'}</Divider>}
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
                        {sum.best && (
                          <span className="block text-sm text-gold tabular-nums">Best {formatSet(sum.best, unit, e.kind)}</span>
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-muted">{SUB_GROUP_LABELS[e.subGroup]}</span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
          {list.length === 0 && <li className="p-4 text-center text-sm text-muted">No matches</li>}
        </ul>
      )}
    </div>
  )
}

function Divider({ children }: { children: string }) {
  return <div className="bg-surface-2 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-muted">{children}</div>
}
