import Fuse from 'fuse.js'
import { MUSCLE_LABELS } from '../db/taxonomy'
import type { Exercise } from '../db/types'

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
