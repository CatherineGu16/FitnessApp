import { useState } from 'react'
import { deleteSet, updateSet } from '../db/repo'
import type { ExerciseKind, SetEntry, Settings } from '../db/types'
import { displayWeight } from '../lib/units'
import { attempt } from '../store/ui'
import { SetInputs } from './SetInputs'
import { PinnedFooter, Sheet } from './ui'

/** Edit or delete a logged set. Values are shown and saved in the user's current unit. */
export function SetEditorSheet({
  set,
  settings,
  kind,
  onClose,
}: {
  set: SetEntry | null
  settings: Settings
  kind: ExerciseKind
  onClose: () => void
}) {
  return (
    <Sheet open={!!set} onClose={onClose} title="Edit set">
      {set && <Editor key={set.id} set={set} settings={settings} kind={kind} onDone={onClose} />}
    </Sheet>
  )
}

function Editor({ set, settings, kind, onDone }: { set: SetEntry; settings: Settings; kind: ExerciseKind; onDone: () => void }) {
  const unit = settings.unit
  // Exact in the set's own unit, so editing reps or nudging the weight never drifts it.
  const initialWeight = displayWeight(set.weight, set.unit, unit)
  const [weight, setWeight] = useState(initialWeight)
  const [reps, setReps] = useState(set.reps)
  return (
    <div className="space-y-4">
      <SetInputs kind={kind} unit={unit} step={settings.weightStep[unit]} weight={weight} reps={reps} onWeight={setWeight} onReps={setReps} />
      <PinnedFooter>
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
      </PinnedFooter>
    </div>
  )
}
