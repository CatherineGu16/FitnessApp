import { SEED_BY_ID } from './seed'
import type { Equipment, ExerciseKind, MuscleMap } from './types'

type Normalized = { kind: ExerciseKind; muscles: MuscleMap; equipment: Equipment }

/**
 * Bring an exercise saved by an older version up to the current shape: `isBodyweight` became
 * `kind`, and `muscles` / `equipment` were added later (filled from the built-in list by id, else
 * left empty for the user to set). Used by the schema upgrades and when merging records from sync
 * or a backup. Fields that are already present are never changed.
 */
export function normalizeExercise<T extends object>(e: T): T & Normalized {
  const { isBodyweight, ...rest } = e as T & { isBodyweight?: boolean } & Partial<Normalized> & { id?: string }
  const seed = rest.id ? SEED_BY_ID.get(rest.id) : undefined
  return {
    ...rest,
    kind: rest.kind ?? (isBodyweight ? 'bodyweight' : 'weight'),
    muscles: rest.muscles ?? seed?.muscles ?? { target: [], secondary: [] },
    equipment: rest.equipment ?? seed?.equipment ?? 'other',
  } as T & Normalized
}
