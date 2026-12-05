import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { EditExerciseSheet } from '../components/EditExerciseSheet'
import { EditIcon, StarIcon, XIcon } from '../components/Icons'
import { SetEditorSheet } from '../components/SetEditorSheet'
import { Empty, PageHeader } from '../components/ui'
import { db } from '../db/db'
import { toggleFavorite } from '../db/repo'
import type { SetEntry } from '../db/types'
import { summarize, useAllSets, useExercise, useSettings, useToday, useWorkouts } from '../hooks/data'
import { useCloseExercise } from '../hooks/navigation'
import { workoutOf } from '../lib/stats'
import { attempt } from '../store/ui'
import { ExerciseInfo } from './exercise/ExerciseInfo'
import { GlanceCard } from './exercise/GlanceCard'
import { HistoryList } from './exercise/HistoryList'
import { ProgressCard } from './exercise/ProgressCard'
import { RecordsCard } from './exercise/RecordsCard'
import { SetLogger } from './exercise/SetLogger'
import { TodaySets } from './exercise/TodaySets'

const iconButton = 'tap grid place-items-center rounded-full hover:bg-surface-2'

/** One exercise: log sets, records, progress chart and history. Shown in a flyout over the home list. */
export function ExerciseDetail() {
  const { id = '' } = useParams()
  const close = useCloseExercise()
  const ex = useExercise(id)
  const settings = useSettings()
  const today = useToday()
  const rawSets = useLiveQuery(
    async () =>
      (await db.sets.where('[exerciseId+performedAt]').between([id, -Infinity], [id, Infinity]).toArray()).filter((s) => !s.deleted),
    [id],
  )
  // Workouts span every exercise, so they're worked out from all sets.
  const allSets = useAllSets()
  const workouts = useWorkouts(allSets)
  const summary = useMemo(() => (ex && rawSets ? summarize(ex, rawSets, settings, workouts) : undefined), [ex, rawSets, settings, workouts])
  const [editing, setEditing] = useState<SetEntry | null>(null)
  const [editingExercise, setEditingExercise] = useState(false)

  if (ex === null)
    return (
      <div className="p-4">
        <Empty title="Exercise not found">
          <button className="text-accent" onClick={close}>
            Back to exercises
          </button>
        </Empty>
      </div>
    )
  if (ex === undefined || rawSets === undefined || allSets === undefined || !summary) return <div className="p-4 text-muted">Loading…</div>

  const { unit } = settings
  const kind = ex.kind
  const inCurrent = (s: SetEntry) => workouts.current !== null && workoutOf(s.performedAt, workouts.starts) === workouts.current

  return (
    <div>
      <PageHeader
        title={ex.name}
        back={
          <button aria-label="Close" className={`${iconButton} -ml-3`} onClick={close}>
            <XIcon />
          </button>
        }
        right={
          <>
            <button
              aria-label={ex.isFavorite ? 'Unpin' : 'Pin'}
              aria-pressed={ex.isFavorite}
              className={`${iconButton} ${ex.isFavorite ? 'text-gold' : 'text-muted hover:text-fg'}`}
              onClick={() => void attempt(() => toggleFavorite(ex.id))}
            >
              <StarIcon filled={ex.isFavorite} />
            </button>
            <button aria-label="Edit exercise" className={`${iconButton} text-muted hover:text-fg`} onClick={() => setEditingExercise(true)}>
              <EditIcon />
            </button>
          </>
        }
      />
      <ExerciseInfo ex={ex} />
      <GlanceCard summary={summary} kind={kind} unit={unit} step={settings.weightStep[unit]} />
      <SetLogger key={`${ex.id}|${unit}`} ex={ex} summary={summary} settings={settings} today={today} />
      <TodaySets sets={rawSets.filter(inCurrent)} kind={kind} unit={unit} onEdit={setEditing} />
      <RecordsCard sets={summary.all} kind={kind} unit={unit} />
      <ProgressCard sets={summary.all} kind={kind} unit={unit} />
      <HistoryList starts={workouts.starts} sets={rawSets.filter((s) => !inCurrent(s))} kind={kind} unit={unit} onEdit={setEditing} />

      <SetEditorSheet set={editing} settings={settings} kind={kind} onClose={() => setEditing(null)} />
      <EditExerciseSheet open={editingExercise} exercise={ex} onClose={() => setEditingExercise(false)} />
    </div>
  )
}
