import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { db, DEFAULT_SETTINGS } from '../db/db'
import { pendingChangeCount } from '../db/repo'
import type { Exercise, SetEntry, Settings } from '../db/types'
import { dayKey, WORKOUT_GAP, workoutStarts } from '../lib/stats'
import { buildHistory, currentWorkout, type ExerciseHistory, type Workouts } from '../lib/workouts'

export function useSettings(): Settings {
  return useLiveQuery(() => db.settings.get('app'), []) ?? DEFAULT_SETTINGS
}

export function useExercises(): Exercise[] | undefined {
  return useLiveQuery(() => db.exercises.filter((e) => !e.deleted).toArray(), [])
}

export function useExercise(id: string | undefined): Exercise | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null
    const e = await db.exercises.get(id)
    return e && !e.deleted ? e : null
  }, [id])
}

/** All live sets, oldest first. Fine for years of data (a few thousand rows). */
export function useAllSets(): SetEntry[] | undefined {
  return useLiveQuery(async () => (await db.sets.orderBy('performedAt').toArray()).filter((s) => !s.deleted), [])
}

export function usePendingCount(): number {
  return useLiveQuery(pendingChangeCount, []) ?? 0
}

export interface WorkoutHistory {
  /** False until the sets have loaded from the database. */
  loaded: boolean
  byExercise: Map<string, ExerciseHistory>
}

/**
 * Every exercise's history, worked out once from all live sets. Call it once (HomeScreen does) and
 * share it with WorkoutHistoryProvider; read it below with useHistory.
 */
export function useWorkoutHistory(exercises: Exercise[] | undefined, settings: Settings): WorkoutHistory {
  const sets = useAllSets()
  const workouts = useWorkouts(sets)
  const byExercise = useMemo(() => buildHistory(exercises ?? [], sets ?? [], settings, workouts), [exercises, sets, settings, workouts])
  const loaded = sets !== undefined
  return useMemo(() => ({ loaded, byExercise }), [loaded, byExercise])
}

const WorkoutHistoryContext = createContext<WorkoutHistory | null>(null)

export const WorkoutHistoryProvider = WorkoutHistoryContext.Provider

export function useHistory(): WorkoutHistory {
  const history = useContext(WorkoutHistoryContext)
  if (!history) throw new Error('useHistory needs a WorkoutHistoryProvider above it')
  return history
}

/**
 * Workouts across every exercise, from all live sets. The current workout ends WORKOUT_GAP after its
 * last set, then becomes the last workout; that's re-checked on a timer and when the app comes back
 * to the foreground, since phones pause timers. Summaries only rebuild when the current workout changes.
 */
function useWorkouts(sets: SetEntry[] | undefined): Workouts {
  const starts = useMemo(() => workoutStarts((sets ?? []).map((s) => s.performedAt)), [sets])
  const lastAt = sets?.length ? Math.max(...sets.map((s) => s.performedAt)) : undefined
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const ends = lastAt === undefined ? 0 : lastAt + WORKOUT_GAP - Date.now()
    const timer = ends > 0 ? setTimeout(refresh, ends + 50) : undefined
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [lastAt])
  const current = currentWorkout(starts, lastAt, now)
  return useMemo(() => ({ starts, current }), [starts, current])
}

/**
 * Today's day key ("YYYY-MM-DD"), for picking dates. It flips exactly at local midnight and is
 * re-checked when the app comes back to the foreground, since phones pause timers while asleep.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey(Date.now()))
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      setToday(dayKey(Date.now()))
      clearTimeout(timer)
      const midnight = new Date()
      midnight.setHours(24, 0, 0, 0)
      timer = setTimeout(refresh, midnight.getTime() - Date.now() + 50)
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return today
}
