import { useState } from 'react'
import { deleteSet, updateSet } from '../db/repo'
import type { SetEntry, Settings } from '../db/types'
import { convertWeight, roundForDisplay } from '../lib/units'
import { attempt } from '../store/ui'
import { Sheet, Stepper } from './ui'

/** Edit or delete a logged set. Values are shown and saved in the user's current unit. */
export function SetEditorSheet({
  set,
  settings,
  isBodyweight,
  onClose,
}: {
  set: SetEntry | null
  settings: Settings
  isBodyweight: boolean
  onClose: () => void
}) {
  return (
    <Sheet open={!!set} onClose={onClose} title="Edit set">
      {set && <Editor key={set.id} set={set} settings={settings} isBodyweight={isBodyweight} onDone={onClose} />}
    </Sheet>
  )
}

function Editor({ set, settings, isBodyweight, onDone }: { set: SetEntry; settings: Settings; isBodyweight: boolean; onDone: () => void }) {
  const unit = settings.unit
  const initialWeight = roundForDisplay(convertWeight(set.weight, set.unit, unit))
  const [weight, setWeight] = useState(initialWeight)
  const [reps, setReps] = useState(set.reps)
  return (
    <div className="space-y-4">
      <div className="flex gap-3">
        <Stepper label={isBodyweight ? `Added ${unit}` : unit} value={weight} onChange={setWeight} step={settings.weightStep[unit]} />
        <Stepper label="Reps" value={reps} onChange={setReps} step={1} min={1} max={1000} integer />
      </div>
      <div className="flex gap-2">
        <button
          className="btn-ghost text-danger"
          onClick={async () => {
            if ((await attempt(() => deleteSet(set.id))) !== undefined) onDone()
          }}
        >
          Delete
        </button>
        <button
          className="btn-primary flex-1"
          onClick={async () => {
            if (await attempt(() => updateSet(set.id, weight === initialWeight ? { reps } : { weight, reps, unit }))) onDone()
          }}
        >
          Save
        </button>
      </div>
    </div>
  )
}
