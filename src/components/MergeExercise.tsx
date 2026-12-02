import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { db } from '../db/db'
import { mergeExercise } from '../db/repo'
import { SUB_GROUP_LABELS } from '../db/taxonomy'
import type { Exercise, ExerciseKind } from '../db/types'
import { useExercises } from '../hooks/data'
import { buildIndex, searchExercises } from '../lib/search'
import { attempt } from '../store/ui'
import { SearchIcon } from './Icons'
import { PinnedFooter } from './ui'

const KIND_NAMES: Record<ExerciseKind, string> = { weight: 'weighted', bodyweight: 'bodyweight', assisted: 'assisted', time: 'timed' }

/** What happens to the logged numbers when the two exercises measure sets differently; null when nothing changes. */
function kindWarning(from: Exercise, into: Exercise): string | null {
  if (from.kind === into.kind) return null
  if ((from.kind === 'time') !== (into.kind === 'time')) return `Can't merge: ${into.name} is ${KIND_NAMES[into.kind]} and ${from.name} is ${KIND_NAMES[from.kind]}.`
  const meaning: Record<ExerciseKind, string> = {
    weight: 'the weight lifted',
    bodyweight: 'weight added to your bodyweight',
    assisted: 'assistance (less is better)',
    time: 'seconds',
  }
  return `${into.name} is ${KIND_NAMES[into.kind]}, so the weights you logged will count as ${meaning[into.kind]}.`
}

/**
 * Merge a custom exercise into its library equivalent: pick the library exercise (likely matches
 * by name are suggested first), check what will move, and confirm. All sets move over and the
 * custom exercise is removed.
 */
export function MergeExercise({ exercise, onCancel, onMerged }: { exercise: Exercise; onCancel: () => void; onMerged: (into: Exercise, moved: number) => void }) {
  const exercises = useExercises()
  const setCount = useLiveQuery(async () => (await db.sets.where('exerciseId').equals(exercise.id).toArray()).filter((s) => !s.deleted).length, [exercise.id])
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Exercise | null>(null)
  const [busy, setBusy] = useState(false)

  const library = useMemo(() => (exercises ?? []).filter((e) => !e.isCustom && e.id !== exercise.id), [exercises, exercise.id])
  const index = useMemo(() => buildIndex(library), [library])
  const suggested = useMemo(() => searchExercises(index, exercise.name).slice(0, 5), [index, exercise.name])
  const results = query.trim() ? searchExercises(index, query).slice(0, 30) : suggested

  if (!exercises) return <p className="text-sm text-muted">Loading…</p>

  if (picked) {
    const warning = kindWarning(exercise, picked)
    const blocked = (exercise.kind === 'time') !== (picked.kind === 'time')
    const n = setCount ?? 0
    return (
      <div className="space-y-4">
        <p>
          Move {n} {n === 1 ? 'set' : 'sets'} from <b>{exercise.name}</b> to <b>{picked.name}</b> and remove <b>{exercise.name}</b>?
        </p>
        <p className="text-sm text-muted">Your history, bests and charts will all be under {picked.name}. This can't be undone.</p>
        {warning && (
          <p role="alert" className={`rounded-xl p-3 text-sm ${blocked ? 'bg-danger/10 text-danger' : 'bg-gold/10 text-gold'}`}>
            {warning}
          </p>
        )}
        <PinnedFooter>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={() => setPicked(null)}>
              Back
            </button>
            <button
              className="btn-primary flex-1"
              disabled={busy || blocked || setCount === undefined}
              onClick={async () => {
                setBusy(true)
                const res = await attempt(() => mergeExercise(exercise.id, picked.id))
                setBusy(false)
                if (res) onMerged(res.into, res.moved)
              }}
            >
              {busy ? 'Merging…' : `Merge into ${picked.name}`}
            </button>
          </div>
        </PinnedFooter>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Pick the library exercise that <b className="text-fg">{exercise.name}</b> is the same as. Its sets will move there and {exercise.name} will
        be removed.
      </p>
      <label className="relative block">
        <SearchIcon className="pointer-events-none absolute top-3.5 left-3 text-muted" width={20} height={20} />
        <input
          type="search"
          aria-label="Search the library"
          className="input pl-10"
          placeholder="Search the library"
          autoCapitalize="none"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="text-[11px] font-bold uppercase tracking-wider text-muted">{query.trim() ? 'Results' : 'Suggested'}</div>
      {results.length === 0 ? (
        <p className="text-sm text-muted">{query.trim() ? 'No matches.' : 'No close matches by name. Search the library above.'}</p>
      ) : (
        <ul aria-label="Library exercises" className="card overflow-hidden">
          {results.map((e) => (
            <li key={e.id} className="border-b border-line last:border-b-0">
              <button className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface-2" onClick={() => setPicked(e)}>
                <span className="flex-1 font-semibold">{e.name}</span>
                <span className="text-xs text-muted">{SUB_GROUP_LABELS[e.subGroup]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <PinnedFooter>
        <button className="btn-ghost w-full" onClick={onCancel}>
          Cancel
        </button>
      </PinnedFooter>
    </div>
  )
}
