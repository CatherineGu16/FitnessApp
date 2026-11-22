import { useState } from 'react'
import { useNavigate } from 'react-router'
import { createExercise, deleteExercise, updateExercise } from '../db/repo'
import { BODY_PARTS, MOVEMENTS, SUB_GROUP_LABELS } from '../db/taxonomy'
import type { Exercise, Movement, SubGroup } from '../db/types'
import { attempt, toast } from '../store/ui'
import { Sheet } from './ui'

/** Create a custom exercise, or edit/re-tag any exercise (including built-ins). */
export function EditExerciseSheet({ open, onClose, exercise }: { open: boolean; onClose: () => void; exercise?: Exercise }) {
  return (
    <Sheet open={open} onClose={onClose} title={exercise ? 'Edit exercise' : 'New exercise'}>
      {open && <Form exercise={exercise} onDone={onClose} />}
    </Sheet>
  )
}

function Form({ exercise, onDone }: { exercise?: Exercise; onDone: () => void }) {
  const navigate = useNavigate()
  const [name, setName] = useState(exercise?.name ?? '')
  const [aliases, setAliases] = useState(exercise?.aliases.join(', ') ?? '')
  const [subGroup, setSubGroup] = useState<SubGroup>(exercise?.subGroup ?? 'chest')
  const [movement, setMovement] = useState<Movement>(exercise?.movement ?? 'push')
  const [isBodyweight, setBodyweight] = useState(exercise?.isBodyweight ?? false)

  const save = async () => {
    const data = {
      name,
      subGroup,
      movement,
      isBodyweight,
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
    if (!confirm(`Delete "${exercise.name}"? Its logged sets stay in your session history.`)) return
    if ((await attempt(() => deleteExercise(exercise.id))) === undefined) return
    onDone()
    navigate('/exercises')
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Landmine Press" />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-muted">Body part</span>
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
              className={`btn min-h-11 ${movement === m.key ? 'bg-accent text-on-accent' : 'bg-surface-2'}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <label className="flex min-h-12 items-center justify-between rounded-xl bg-surface-2 px-3">
        <span>
          <span className="block font-medium">Bodyweight exercise</span>
          <span className="text-xs text-muted">Weight field becomes "added weight"</span>
        </span>
        <input type="checkbox" className="h-6 w-6 accent-[var(--accent)]" checked={isBodyweight} onChange={(e) => setBodyweight(e.target.checked)} />
      </label>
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
