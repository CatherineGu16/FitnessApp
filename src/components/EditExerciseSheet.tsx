import { useState } from 'react'
import { useNavigate } from 'react-router'
import { createExercise, deleteExercise, updateExercise } from '../db/repo'
import { BODY_PARTS, EQUIPMENT, MOVEMENTS, SUB_GROUP_LABELS } from '../db/taxonomy'
import type { Equipment, Exercise, ExerciseKind, Movement, MuscleMap, SubGroup } from '../db/types'
import { OPENED_FROM_LIST } from '../hooks/navigation'
import { attempt, toast } from '../store/ui'
import { MusclePicker } from './MusclePicker'
import { Sheet } from './ui'

const KINDS: { key: ExerciseKind; label: string; hint: string }[] = [
  { key: 'weight', label: 'Weighted', hint: 'Weight × reps' },
  { key: 'bodyweight', label: 'Bodyweight', hint: 'Reps; weight optional' },
  { key: 'assisted', label: 'Assisted', hint: 'Assistance × reps' },
  { key: 'time', label: 'Timed', hint: 'Seconds held' },
]

/** Create a custom exercise, or edit/re-tag any exercise (including built-ins). */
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
  return (
    <Sheet open={open} onClose={onClose} title={exercise ? 'Edit exercise' : 'New exercise'}>
      {open && <Form exercise={exercise} defaultSubGroup={defaultSubGroup} onDone={onClose} />}
    </Sheet>
  )
}

function Form({ exercise, defaultSubGroup, onDone }: { exercise?: Exercise; defaultSubGroup?: SubGroup; onDone: () => void }) {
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
    if (!exercise) navigate(`/exercises/${encodeURIComponent(res.id)}`, { state: OPENED_FROM_LIST })
  }

  const remove = async () => {
    if (!exercise) return
    if (!confirm(`Delete "${exercise.name}"? Its logged sets stay saved.`)) return
    if ((await attempt(() => deleteExercise(exercise.id))) === undefined) return
    onDone()
    navigate('/', { replace: true })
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
      <div className="flex gap-2 pt-2">
        {exercise && (
          <button className="btn-ghost text-danger" onClick={remove}>
            Delete
          </button>
        )}
        <button className="btn-primary flex-1" onClick={save}>
          {exercise ? 'Save' : 'Add exercise'}
        </button>
      </div>
    </div>
  )
}
