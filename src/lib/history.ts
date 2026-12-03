import type { Exercise } from '../db/types'

/** A named slice of the library: a body area, or one group of a workout split. */
export interface Grouping {
  key: string
  label: string
  matches: (e: Exercise) => boolean
}

export interface DoneSection {
  key: string
  label: string
  /** When anything in this section was last done. */
  lastAt: number
  /** Exercises in this section done at least once, most recent first. */
  exercises: Exercise[]
}

/**
 * Exercises you've done, split into `groups` (kept in the given order), most recent first within
 * each. Groups with nothing done are omitted. `lastAt` returns undefined for exercises with no sets.
 */
export function doneByGroup(exercises: Exercise[], groups: Grouping[], lastAt: (id: string) => number | undefined): DoneSection[] {
  return groups.flatMap((g) => {
    const done = doneFirst(exercises.filter((e) => g.matches(e) && lastAt(e.id)), lastAt)
    return done.length ? [{ key: g.key, label: g.label, lastAt: lastAt(done[0].id)!, exercises: done }] : []
  })
}

/** Exercises matching `matches` that you've never done, A–Z so a long list is easy to scan. */
export function untried(exercises: Exercise[], matches: (e: Exercise) => boolean, lastAt: (id: string) => number | undefined): Exercise[] {
  return exercises.filter((e) => matches(e) && !lastAt(e.id)).sort((a, b) => a.name.localeCompare(b.name))
}

/** Stable partition: exercises done before come first (most recent first), the rest keep their order. */
export function doneFirst<T extends { id: string }>(list: T[], lastAt: (id: string) => number | undefined): T[] {
  const done = list.filter((e) => lastAt(e.id)).sort((a, b) => lastAt(b.id)! - lastAt(a.id)!)
  const rest = list.filter((e) => !lastAt(e.id))
  return [...done, ...rest]
}
