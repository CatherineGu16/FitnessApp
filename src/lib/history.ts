import { AREAS } from '../db/taxonomy'
import type { Exercise, SetEntry } from '../db/types'

export interface AreaLast {
  key: string
  label: string
  sessionId: string
  date: number
  /** Exercises from that area in that session, in the order first performed, with their sets. */
  exercises: { exercise: Exercise; sets: SetEntry[] }[]
}

/**
 * For each body area, the most recent session (other than the active one) that trained it.
 * Areas never trained are omitted. `sets` must be live (not deleted).
 */
export function lastSessionByArea(exercises: Exercise[], sets: SetEntry[], activeSessionId?: string): AreaLast[] {
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const out: AreaLast[] = []
  for (const area of AREAS) {
    const inArea = sets.filter((s) => s.sessionId !== activeSessionId && area.subGroups.includes(byId.get(s.exerciseId)?.subGroup as never))
    if (!inArea.length) continue
    const latest = inArea.reduce((a, b) => (b.performedAt > a.performedAt ? b : a))
    const sessionSets = inArea.filter((s) => s.sessionId === latest.sessionId).sort((a, b) => a.performedAt - b.performedAt)
    const grouped = new Map<string, SetEntry[]>()
    for (const s of sessionSets) grouped.set(s.exerciseId, [...(grouped.get(s.exerciseId) ?? []), s])
    out.push({
      key: area.key,
      label: area.label,
      sessionId: latest.sessionId,
      date: sessionSets[0].performedAt,
      exercises: [...grouped].map(([id, list]) => ({ exercise: byId.get(id)!, sets: list })),
    })
  }
  return out
}

/** Stable partition: exercises done before come first (most recent first), the rest keep their order. */
export function doneFirst<T extends { id: string }>(list: T[], lastAt: (id: string) => number | undefined): T[] {
  const done = list.filter((e) => lastAt(e.id)).sort((a, b) => lastAt(b.id)! - lastAt(a.id)!)
  const rest = list.filter((e) => !lastAt(e.id))
  return [...done, ...rest]
}
