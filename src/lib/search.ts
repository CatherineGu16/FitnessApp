import Fuse from 'fuse.js'
import { MUSCLE_LABELS, MUSCLE_SHORT } from '../db/taxonomy'
import type { Exercise, Muscle } from '../db/types'

/** Muscle names an exercise works, so "lats" or "rear delt" finds it. */
const muscleNames = (e: Exercise) => [...(e.muscles?.target ?? []), ...(e.muscles?.secondary ?? [])].map((m) => MUSCLE_LABELS[m])

export function buildIndex(exercises: Exercise[]) {
  return new Fuse(exercises, {
    keys: [
      { name: 'name', weight: 2 },
      { name: 'aliases', weight: 1 },
      // Target muscles count more than supporting ones; both rank below the exercise's own names.
      { name: 'target', getFn: (e) => (e.muscles?.target ?? []).map((m) => MUSCLE_LABELS[m]), weight: 0.6 },
      { name: 'muscles', getFn: muscleNames, weight: 0.3 },
    ],
    threshold: 0.35,
    ignoreLocation: true,
  })
}

export function searchExercises(index: Fuse<Exercise>, query: string): Exercise[] {
  const q = query.trim()
  if (!q) return []
  return index.search(q).map((r) => r.item)
}

/** Lower-case words, hyphens as spaces ("Pull-Up" → pull, up). */
const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/-/g, ' ')
    .split(/[^a-z0-9°&']+/)
    .filter(Boolean)

/** "triceps" → "tricep", "lats" → "lat" (but not "press" or "abs"). */
const singular = (w: string) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)

/**
 * Whether every query word starts a word of `text` ("tri ext" → Triceps Extension), or is the same
 * word give or take a plural "s" ("lats" → Lat Pulldown, but not Lateral Raise).
 */
function matchesAll(text: string, query: string): boolean {
  const have = words(text)
  return words(query).every((q) => have.some((w) => w.startsWith(q) || singular(w) === singular(q)))
}

const namesOf = (list: Muscle[] | undefined) => (list ?? []).flatMap((m) => [MUSCLE_LABELS[m], MUSCLE_SHORT[m]])

export interface SearchResults {
  /** The name matches every word typed. */
  byName: Exercise[]
  /** An alias ("ohp") or a target muscle ("lats") matches. */
  byKeyword: Exercise[]
  /** Only a muscle it also works matches. */
  bySecondary: Exercise[]
}

/**
 * What the search dropdown lists, in order: exercises whose name matches every word typed, then ones
 * found through an alias or target muscle, then ones that only work that muscle secondarily; within
 * each, ones you've done before first, then A–Z. Only when nothing matches that way does it fall
 * back to fuzzy matching, so a typo ("pulup") still finds something.
 */
export function findExercises(exercises: Exercise[], index: Fuse<Exercise>, query: string, done: (id: string) => boolean): SearchResults {
  if (!words(query).length) return { byName: [], byKeyword: [], bySecondary: [] }
  const doneFirst = (a: Exercise, b: Exercise) => Number(done(b.id)) - Number(done(a.id))
  const order = (list: Exercise[]) => list.sort((a, b) => doneFirst(a, b) || a.name.localeCompare(b.name))
  const rest = new Set(exercises)
  const take = (matches: (e: Exercise) => boolean) => {
    const found = [...rest].filter(matches)
    found.forEach((e) => rest.delete(e))
    return order(found)
  }
  const byName = take((e) => matchesAll(e.name, query))
  const byKeyword = take((e) => matchesAll([...e.aliases, ...namesOf(e.muscles?.target)].join(' | '), query))
  const bySecondary = take((e) => matchesAll(namesOf(e.muscles?.secondary).join(' | '), query))
  if (byName.length || byKeyword.length || bySecondary.length) return { byName, byKeyword, bySecondary }
  // Typo fallback: best fuzzy matches first (done-before still on top).
  return { byName: [], byKeyword: searchExercises(index, query).sort(doneFirst), bySecondary: [] }
}
