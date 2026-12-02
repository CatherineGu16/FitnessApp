import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { db, DEFAULT_SETTINGS } from '../db/db'
import type { Exercise, ExerciseKind, SetEntry, Settings } from '../db/types'
import { dayKey, lastDaySets, norm, suggestStart, topSet, type NormSet, type Suggestion } from '../lib/stats'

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
  /** Top set of the most recent day before today. */
  last?: NormSet
  /** Every set from the most recent day before today. */
  lastSets: NormSet[]
  lastAt?: number
  best?: NormSet
  start?: Suggestion
  usage: Usage
  /** Sets logged for this exercise today. */
  current: NormSet[]
  all: NormSet[]
}

export function summarize(
  ex: Exercise,
  sets: SetEntry[],
  settings: Settings,
  today: string,
): ExerciseSummary {
  const all = sets.map((s) => norm(s, settings.unit))
  const prev = lastDaySets(sets, today).map((s) => norm(s, settings.unit))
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
    current: all.filter((s) => s.day === today),
    all,
  }
}

export function useSummaries(
  exercises: Exercise[] | undefined,
  sets: SetEntry[] | undefined,
  settings: Settings,
): Map<string, ExerciseSummary> {
  const today = useToday()
  return useMemo(() => {
    const byEx = new Map<string, SetEntry[]>()
    for (const s of sets ?? []) {
      const l = byEx.get(s.exerciseId)
      if (l) l.push(s)
      else byEx.set(s.exerciseId, [s])
    }
    return new Map((exercises ?? []).map((e) => [e.id, summarize(e, byEx.get(e.id) ?? [], settings, today)]))
  }, [exercises, sets, settings, today])
}

/**
 * Today's day key ("YYYY-MM-DD"). It flips exactly at local midnight, so a set logged just after
 * midnight counts as today (not "last workout"), and is re-checked when the app comes back to the
 * foreground, since phones pause timers while asleep.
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
 * Prefill for the next set: copy your previous set from today; for the first set of the day, use
 * today's suggestion (else your last set from the previous workout).
 */
export function nextSetDefaults(summary: ExerciseSummary | undefined, kind: ExerciseKind, unit: 'lb' | 'kg') {
  const seed = summary?.current.at(-1) ?? summary?.start ?? summary?.lastSets.at(-1)
  if (seed) return { weight: seed.weight, reps: seed.reps }
  if (kind === 'time') return { weight: 0, reps: 30 }
  if (kind === 'bodyweight') return { weight: 0, reps: 8 }
  if (kind === 'assisted') return { weight: unit === 'lb' ? 40 : 20, reps: 8 }
  return { weight: unit === 'lb' ? 45 : 20, reps: 8 }
}
