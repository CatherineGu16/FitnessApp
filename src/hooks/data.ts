import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { db, DEFAULT_SETTINGS } from '../db/db'
import type { Exercise, Session, SetEntry, Settings } from '../db/types'
import type { Usage } from '../lib/grouping'
import { bestSet, detectPRs, lastSessionSets, norm, suggestStart, topSet, type NormSet, type Suggestion } from '../lib/stats'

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

/** `undefined` while loading, `null` when there is no active session. */
export function useActiveSession(): Session | null | undefined {
  return useLiveQuery(
    async () =>
      (await db.sessions
        .where('status')
        .equals('active')
        .filter((s) => !s.deleted)
        .first()) ?? null,
    [],
  )
}

export function useSession(id: string | undefined): Session | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null
    const s = await db.sessions.get(id)
    return s && !s.deleted ? s : null
  }, [id])
}

export function usePendingCount(): number {
  return useLiveQuery(() => db.outbox.count(), []) ?? 0
}

export interface ExerciseSummary {
  /** Top set of the most recent session before the active one. */
  last?: NormSet
  /** Every set from the most recent session before the active one. */
  lastSets: NormSet[]
  lastAt?: number
  best?: NormSet
  start?: Suggestion
  usage: Usage
  /** Sets logged for this exercise in the active session. */
  current: NormSet[]
  all: NormSet[]
}

export function summarize(
  ex: Exercise,
  sets: SetEntry[],
  settings: Settings,
  activeSessionId: string | undefined,
): ExerciseSummary {
  const all = sets.map((s) => norm(s, settings.unit))
  const prev = lastSessionSets(sets, activeSessionId).map((s) => norm(s, settings.unit))
  const last = topSet(prev)
  return {
    last,
    lastSets: prev,
    lastAt: prev[0]?.performedAt,
    best: bestSet(all),
    start: suggestStart(last, {
      repCeiling: settings.repCeiling,
      step: settings.weightStep[settings.unit],
      isBodyweight: ex.isBodyweight,
    }),
    usage: { lastAt: all.at(-1)?.performedAt ?? 0, count: all.length },
    current: all.filter((s) => s.sessionId === activeSessionId),
    all,
  }
}

export function useSummaries(
  exercises: Exercise[] | undefined,
  sets: SetEntry[] | undefined,
  settings: Settings,
  activeSessionId: string | undefined,
): Map<string, ExerciseSummary> {
  return useMemo(() => {
    const byEx = new Map<string, SetEntry[]>()
    for (const s of sets ?? []) {
      const l = byEx.get(s.exerciseId)
      if (l) l.push(s)
      else byEx.set(s.exerciseId, [s])
    }
    return new Map((exercises ?? []).map((e) => [e.id, summarize(e, byEx.get(e.id) ?? [], settings, activeSessionId)]))
  }, [exercises, sets, settings, activeSessionId])
}

/** Re-render on an interval (for live timers). */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}

export function useIsDesktop(): boolean {
  const q = '(min-width: 1024px)'
  const [m, setM] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const h = () => setM(mq.matches)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])
  return m
}

/** Counts PRs set during a session, comparing each set to everything logged before it. */
export function usePRsInSession(session: Session | null | undefined, settings: Settings) {
  return useLiveQuery(async () => {
    if (!session) return { sets: [], prCount: 0 }
    const sets = (await db.sets.where('sessionId').equals(session.id).toArray()).filter((s) => !s.deleted)
    let prCount = 0
    for (const exId of new Set(sets.map((s) => s.exerciseId))) {
      const history = (await db.sets.where('exerciseId').equals(exId).toArray())
        .filter((s) => !s.deleted)
        .sort((a, b) => a.performedAt - b.performedAt)
        .map((s) => ({ raw: s, n: norm(s, settings.unit) }))
      history.forEach((h, i) => {
        if (h.raw.sessionId === session.id && detectPRs(h.n, history.slice(0, i).map((x) => x.n)).length) prCount++
      })
    }
    return { sets: sets.map((s) => norm(s, settings.unit)), prCount }
  }, [session?.id, session?.updatedAt, settings.unit])
}


/** Prefill for the next set: copy the last set from this session, else the last set from the previous session. */
export function nextSetDefaults(summary: ExerciseSummary | undefined, isBodyweight: boolean, unit: 'lb' | 'kg') {
  const seed = summary?.current.at(-1) ?? summary?.lastSets.at(-1)
  if (seed) return { weight: seed.weight, reps: seed.reps }
  return { weight: isBodyweight ? 0 : unit === 'lb' ? 45 : 20, reps: 8 }
}
