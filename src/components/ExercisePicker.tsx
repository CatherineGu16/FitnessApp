import { useMemo, useState } from 'react'
import { SUB_GROUP_LABELS } from '../db/taxonomy'
import type { Exercise } from '../db/types'
import { buildIndex, searchExercises } from '../lib/search'
import { CheckIcon, SearchIcon } from './Icons'

/** Searchable exercise list for adding to a session or template. */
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
  const index = useMemo(() => buildIndex(exercises), [exercises])
  const list = q.trim() ? searchExercises(index, q) : [...exercises].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div>
      <label className="relative mb-3 block">
        <SearchIcon className="absolute top-3.5 left-3 text-muted" width={20} height={20} />
        <input autoFocus className="input pl-10" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <ul className="card max-h-[55vh] overflow-y-auto">
        {list.map((e) => {
          const on = selected.includes(e.id)
          return (
            <li key={e.id} className="border-b border-line last:border-b-0">
              <button className="flex min-h-14 w-full items-center gap-3 px-3 text-left" onClick={() => onPick(e.id)}>
                <span className="flex-1">
                  <span className="block font-medium">{e.name}</span>
                  <span className="text-xs text-muted">{SUB_GROUP_LABELS[e.subGroup]}</span>
                </span>
                {on && <CheckIcon className="text-accent" />}
              </button>
            </li>
          )
        })}
        {list.length === 0 && <li className="p-4 text-center text-sm text-muted">No matches</li>}
      </ul>
    </div>
  )
}
