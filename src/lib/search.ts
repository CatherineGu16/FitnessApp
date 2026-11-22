import Fuse from 'fuse.js'
import type { Exercise } from '../db/types'

export function buildIndex(exercises: Exercise[]) {
  return new Fuse(exercises, {
    keys: [
      { name: 'name', weight: 2 },
      { name: 'aliases', weight: 1 },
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
