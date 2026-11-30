import type { ExerciseKind } from './types'

/**
 * Exercises saved by older versions carry `isBodyweight` instead of `kind`. Fill in `kind` (and drop
 * the old flag) so the record is usable; used by the schema upgrade and when merging records from
 * sync or a backup.
 */
export function normalizeExercise<T extends object>(e: T): T & { kind: ExerciseKind } {
  const { isBodyweight, ...rest } = e as T & { isBodyweight?: boolean; kind?: ExerciseKind }
  return { ...rest, kind: rest.kind ?? (isBodyweight ? 'bodyweight' : 'weight') } as T & { kind: ExerciseKind }
}
