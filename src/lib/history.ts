import { AREA_BY_KEY, AREAS } from '../db/taxonomy'
import type { AreaKey, Exercise } from '../db/types'

export interface AreaDone {
  key: AreaKey
  label: string
  /** When anything in this area was last done. */
  lastAt: number
  /** Exercises in this area done at least once, most recent first. */
  exercises: Exercise[]
}

/**
 * Exercises you've done, grouped by body area (in the standard area order). Areas with nothing
 * done are omitted. `lastAt` returns undefined for exercises with no sets.
 */
export function doneByArea(exercises: Exercise[], lastAt: (id: string) => number | undefined): AreaDone[] {
  return AREAS.flatMap((a) => {
    const { done } = areaExercises(exercises, a.key, lastAt)
    return done.length ? [{ key: a.key, label: a.label, lastAt: lastAt(done[0].id)!, exercises: done }] : []
  })
}

/** Stable partition: exercises done before come first (most recent first), the rest keep their order. */
export function doneFirst<T extends { id: string }>(list: T[], lastAt: (id: string) => number | undefined): T[] {
  const done = list.filter((e) => lastAt(e.id)).sort((a, b) => lastAt(b.id)! - lastAt(a.id)!)
  const rest = list.filter((e) => !lastAt(e.id))
  return [...done, ...rest]
}

/**
 * Exercises in one area, split into those done before (most recent first) and those never tried
 * (in library order). `lastAt` returns undefined for exercises with no sets.
 */
export function areaExercises(
  exercises: Exercise[],
  area: AreaKey,
  lastAt: (id: string) => number | undefined,
): { done: Exercise[]; untried: Exercise[] } {
  const subGroups = AREA_BY_KEY[area].subGroups
  const inArea = exercises.filter((e) => subGroups.includes(e.subGroup)).sort((a, b) => a.sortIndex - b.sortIndex)
  const sorted = doneFirst(inArea, lastAt)
  const split = sorted.findIndex((e) => !lastAt(e.id))
  return split === -1 ? { done: sorted, untried: [] } : { done: sorted.slice(0, split), untried: sorted.slice(split) }
}
