import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { db, DEFAULT_SETTINGS } from '../db/db'
import type { Exercise, ExerciseKind, SetEntry, Settings } from '../db/types'
import { dayKey, lastWorkoutSets, norm, suggestStart, topSet, WORKOUT_GAP, workoutStarts, type NormSet, type Suggestion } from '../lib/stats'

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
  return useLiveQuery(() => db.outbox.count(), []) ?? 0
}

export interface Usage {
  lastAt: number
  count: number
}

export interface ExerciseSummary {
  /** Top set of the most recent workout before the current one. */
  last?: NormSet
  /** Every set from the most recent workout before the current one. */
  lastSets: NormSet[]
  lastAt?: number
  best?: NormSet
  start?: Suggestion
  usage: Usage
  /** Sets logged for this exercise in the workout in progress. */
  current: NormSet[]
  all: NormSet[]
}

export function summarize(ex: Exercise, sets: SetEntry[], settings: Settings, workouts: Workouts): ExerciseSummary {
  const all = sets.map((s) => norm(s, settings.unit, workouts.starts))
  const prev = lastWorkoutSets(all, workouts.current)
  const last = topSet(prev, ex.kind)
  return {
    last,
    lastSets: prev,
    lastAt: prev[0]?.performedAt,
    best: topSet(all, ex.kind),
    start: suggestStart(prev, {
      repCeiling: settings.repCeiling,
      step: settings.weightStep[settings.unit],
      kind: ex.kind,
    }),
    usage: { lastAt: all.at(-1)?.performedAt ?? 0, count: all.length },
    current: workouts.current === null ? [] : all.filter((s) => s.workout === workouts.current),
    all,
  }
}

export function useSummaries(
  exercises: Exercise[] | undefined,
  sets: SetEntry[] | undefined,
  settings: Settings,
): Map<string, ExerciseSummary> {
  const workouts = useWorkouts(sets)
  return useMemo(() => {
    const byEx = new Map<string, SetEntry[]>()
    for (const s of sets ?? []) {
      const l = byEx.get(s.exerciseId)
      if (l) l.push(s)
      else byEx.set(s.exerciseId, [s])
    }
    return new Map((exercises ?? []).map((e) => [e.id, summarize(e, byEx.get(e.id) ?? [], settings, workouts)]))
  }, [exercises, sets, settings, workouts])
}

export interface Workouts {
  /** When each workout started, oldest first (see workoutStarts). */
  starts: number[]
  /** Start of the workout in progress (its last set is under WORKOUT_GAP old), or null between workouts. */
  current: number | null
}

/**
 * Workouts across every exercise, from all live sets (oldest first, as useAllSets gives them). The
 * workout in progress ends WORKOUT_GAP after its last set, then becomes "last workout"; that's
 * re-checked on a timer and when the app comes back to the foreground, since phones pause timers.
 */
export function useWorkouts(sets: SetEntry[] | undefined): Workouts {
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
  // A set logged after `now` was last read is newer still, so it's in progress too.
  const current = lastAt !== undefined && now - lastAt <= WORKOUT_GAP ? (starts.at(-1) ?? null) : null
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

/**
 * Prefill for the next set: copy your previous set from this workout; for its first set, use the
 * suggestion (else your last set from the previous workout).
 */
export function nextSetDefaults(summary: ExerciseSummary | undefined, kind: ExerciseKind, unit: 'lb' | 'kg') {
  const seed = summary?.current.at(-1) ?? summary?.start ?? summary?.lastSets.at(-1)
  if (seed) return { weight: seed.weight, reps: seed.reps }
  if (kind === 'time') return { weight: 0, reps: 30 }
  if (kind === 'bodyweight') return { weight: 0, reps: 8 }
  if (kind === 'assisted') return { weight: unit === 'lb' ? 40 : 20, reps: 8 }
  return { weight: unit === 'lb' ? 45 : 20, reps: 8 }
}
