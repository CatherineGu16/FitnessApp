import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { createExercise, deleteExercise, restoreExercise, updateExercise } from '../db/repo'
import { BODY_PARTS, EQUIPMENT, MOVEMENTS, SUB_GROUP_LABELS } from '../db/taxonomy'
import type { Equipment, Exercise, ExerciseKind, Movement, MuscleMap, SubGroup } from '../db/types'
import { attempt, toast } from '../store/ui'
import { MergeExercise } from './MergeExercise'
import { MusclePicker } from './MusclePicker'
import { PinnedFooter, Sheet } from './ui'

const KINDS: { key: ExerciseKind; label: string; hint: string }[] = [
  { key: 'weight', label: 'Weighted', hint: 'Weight × reps' },
  { key: 'bodyweight', label: 'Bodyweight', hint: 'Reps; weight optional' },
  { key: 'assisted', label: 'Assisted', hint: 'Assistance × reps' },
  { key: 'time', label: 'Timed', hint: 'Time held (min:sec)' },
]

/**
 * Create a custom exercise, or edit/re-tag any exercise (including built-ins). An exercise you added
 * can also be merged into its library equivalent, which moves its sets there.
 */
export function EditExerciseSheet({
  open,
  onClose,
  exercise,
  defaultSubGroup,
}: {
  open: boolean
  onClose: () => void
  exercise?: Exercise
  /** Body part preselected for a new exercise. */
  defaultSubGroup?: SubGroup
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const [merging, setMerging] = useState(false)
  const close = () => {
    setMerging(false)
    onClose()
  }
  const title = merging && exercise ? `Merge ${exercise.name}` : exercise ? 'Edit exercise' : 'New exercise'
  return (
    <Sheet open={open} onClose={close} title={title}>
      {open &&
        (merging && exercise ? (
          <MergeExercise
            exercise={exercise}
            onCancel={() => setMerging(false)}
            onMerged={(into, moved) => {
              toast(`Moved ${moved} ${moved === 1 ? 'set' : 'sets'} to ${into.name}`)
              close()
              // The merged exercise is gone; show where its history went. If its own panel was open,
              // replace it (it no longer exists); from elsewhere (Settings), open the new one on top.
              const onItsPanel = location.pathname === `/exercises/${encodeURIComponent(exercise.id)}`
              navigate(`/exercises/${encodeURIComponent(into.id)}`, { replace: onItsPanel })
            }}
          />
        ) : (
          <Form exercise={exercise} defaultSubGroup={defaultSubGroup} onDone={close} onMerge={exercise?.isCustom ? () => setMerging(true) : undefined} />
        ))}
    </Sheet>
  )
}

function Form({
  exercise,
  defaultSubGroup,
  onDone,
  onMerge,
}: {
  exercise?: Exercise
  defaultSubGroup?: SubGroup
  onDone: () => void
  /** Offered for exercises you added: merge into a library exercise instead. */
  onMerge?: () => void
}) {
  const navigate = useNavigate()
  const [name, setName] = useState(exercise?.name ?? '')
  const [aliases, setAliases] = useState(exercise?.aliases.join(', ') ?? '')
  const [subGroup, setSubGroup] = useState<SubGroup>(exercise?.subGroup ?? defaultSubGroup ?? 'chest')
  const [movement, setMovement] = useState<Movement>(exercise?.movement ?? 'push')
  const [kind, setKind] = useState<ExerciseKind>(exercise?.kind ?? 'weight')
  const [equipment, setEquipment] = useState<Equipment>(exercise?.equipment ?? 'other')
  const [muscles, setMuscles] = useState<MuscleMap>(exercise?.muscles ?? { target: [], secondary: [] })

  const save = async () => {
    const data = {
      name,
      subGroup,
      movement,
      kind,
      equipment,
      muscles,
      aliases: aliases
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
    }
    const res = await attempt(() => (exercise ? updateExercise(exercise.id, data) : createExercise(data)))
    if (!res) return
    toast(exercise ? 'Saved' : `Added ${res.name}`)
    onDone()
    if (!exercise) navigate(`/exercises/${encodeURIComponent(res.id)}`)
  }

  const remove = async () => {
    if (!exercise) return
    // deleteExercise resolves to nothing, so map success to `true` (attempt gives undefined on failure).
    const deleted = await attempt(async () => {
      await deleteExercise(exercise.id)
      return true
    })
    if (!deleted) return
    onDone()
    navigate('/', { replace: true })
    // No confirm pop-up: like deleting a set, one tap and an Undo.
    toast(`Deleted ${exercise.name}`, 'info', { label: 'Undo', run: () => void attempt(() => restoreExercise(exercise.id)) })
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Landmine Press" />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Muscle group</span>
        <select className="input" value={subGroup} onChange={(e) => setSubGroup(e.target.value as SubGroup)}>
          {BODY_PARTS.map((bp) => (
            <optgroup key={bp.key} label={bp.label}>
              {bp.subGroups.map((sg) => (
                <option key={sg} value={sg}>
                  {SUB_GROUP_LABELS[sg]}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div>
        <span className="mb-1 block text-sm font-medium text-muted">Movement</span>
        <div className="flex flex-wrap gap-2">
          {MOVEMENTS.map((m) => (
            <button
              key={m.key}
              onClick={() => setMovement(m.key)}
              aria-pressed={movement === m.key}
              className={`btn min-h-11 ${movement === m.key ? 'bg-accent text-on-accent' : 'bg-surface-2 hover:bg-line'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <span className="mb-1 block text-sm font-medium text-muted">Type</span>
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map((k) => (
            <button
              key={k.key}
              onClick={() => setKind(k.key)}
              aria-pressed={kind === k.key}
              className={`flex min-h-14 flex-col items-start justify-center rounded-xl px-3 text-left ${
                kind === k.key ? 'bg-accent text-on-accent' : 'bg-surface-2 hover:bg-line'
              }`}
            >
              <span className="font-semibold">{k.label}</span>
              <span className={`text-xs ${kind === k.key ? '' : 'text-muted'}`}>{k.hint}</span>
            </button>
          ))}
        </div>
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Equipment</span>
        <select className="input" value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)}>
          {EQUIPMENT.map((eq) => (
            <option key={eq.key} value={eq.key}>
              {eq.label}
            </option>
          ))}
        </select>
      </label>
      <div>
        <span className="mb-1 block text-sm font-medium text-muted">Muscles worked</span>
        <MusclePicker value={muscles} onChange={setMuscles} />
      </div>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Other names (for search, comma separated)</span>
        <input className="input" value={aliases} onChange={(e) => setAliases(e.target.value)} placeholder="e.g. db press, flat press" />
      </label>
      {onMerge && (
        <div className="rounded-xl bg-surface-2 p-3 text-sm">
          <p className="text-muted">Same as an exercise in the library?</p>
          <button className="mt-1 min-h-11 font-semibold text-accent hover:underline" onClick={onMerge}>
            Merge it into the library exercise…
          </button>
        </div>
      )}
      <PinnedFooter>
        <div className="flex gap-2">
          {exercise && (
            <button className="btn-ghost text-danger" onClick={remove}>
              Delete
            </button>
          )}
          <button className="btn-primary flex-1" onClick={save}>
            {exercise ? 'Save' : 'Add exercise'}
          </button>
        </div>
      </PinnedFooter>
    </div>
  )
}
