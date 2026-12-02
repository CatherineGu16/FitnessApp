import { useState } from 'react'
import { EditExerciseSheet } from '../../components/EditExerciseSheet'
import { ChevronIcon, PlusIcon } from '../../components/Icons'
import { SUB_GROUP_LABELS } from '../../db/taxonomy'
import type { Exercise } from '../../db/types'
import { useExercises } from '../../hooks/data'
import { Group } from './layout'

/**
 * Add a custom exercise, or open any exercise (built-in or custom) to edit or re-tag it. Exercises
 * you added are listed on their own, since one made before the library grew can be merged into its
 * library equivalent from its edit form.
 */
export function ManageExercises() {
  const exercises = useExercises()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null)
  const sorted = [...(exercises ?? [])].sort((a, b) => a.name.localeCompare(b.name))
  const custom = sorted.filter((e) => e.isCustom)
  return (
    <Group title="Exercises">
      <button className="flex min-h-14 w-full items-center px-3 text-left hover:bg-surface-2" onClick={() => setEditing('new')}>
        <PlusIcon className="mr-2 text-accent" />
        <span className="flex-1 font-medium">Add custom exercise</span>
      </button>
      {custom.length > 0 && (
        <section aria-label="Added by you">
          <div className="px-3 pt-3 pb-1">
            <div className="font-medium">Added by you ({custom.length})</div>
            <p className="text-xs text-muted">Made one before it was in the library? Open it and choose Merge to move its sets there.</p>
          </div>
          {custom.map((e) => (
            <button key={e.id} className="flex min-h-12 w-full items-center px-3 text-left hover:bg-surface-2" onClick={() => setEditing(e)}>
              <span className="flex-1">{e.name}</span>
              <span className="text-xs text-muted">{SUB_GROUP_LABELS[e.subGroup]}</span>
            </button>
          ))}
        </section>
      )}
      <button className="flex min-h-14 w-full items-center px-3 text-left hover:bg-surface-2" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="flex-1 font-medium">Edit or re-tag exercises ({sorted.length})</span>
        <ChevronIcon dir={open ? 'down' : 'right'} className="text-muted" />
      </button>
      {open &&
        sorted.map((e) => (
          <button key={e.id} className="flex min-h-12 w-full items-center px-3 text-left hover:bg-surface-2" onClick={() => setEditing(e)}>
            <span className="flex-1">
              {e.name}
              {e.isCustom && <span className="ml-2 text-xs text-accent">custom</span>}
            </span>
            <span className="text-xs text-muted">
              {SUB_GROUP_LABELS[e.subGroup]} · {e.movement}
            </span>
          </button>
        ))}
      <EditExerciseSheet open={!!editing} exercise={editing === 'new' ? undefined : (editing ?? undefined)} onClose={() => setEditing(null)} />
    </Group>
  )
}
