export type Unit = 'lb' | 'kg'

export type BodyPart = 'upper' | 'lower' | 'core' | 'full'

export type SubGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'arms'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'adductors'
  | 'calves'
  | 'abs'
  | 'fullBody'
  | 'cardio'

/** Specific muscles (anatomical), listed per exercise as target or also-works. Labels live in taxonomy. */
export type Muscle =
  | 'pecUpper'
  | 'pecs'
  | 'serratus'
  | 'lats'
  | 'trapsUpper'
  | 'trapsMid'
  | 'rhomboids'
  | 'teresMajor'
  | 'erectors'
  | 'frontDelt'
  | 'sideDelt'
  | 'rearDelt'
  | 'rotatorCuff'
  | 'biceps'
  | 'brachialis'
  | 'brachioradialis'
  | 'triceps'
  | 'forearmFlexors'
  | 'forearmExtensors'
  | 'abs'
  | 'obliques'
  | 'transverseAbs'
  | 'hipFlexors'
  | 'quads'
  | 'hamstrings'
  | 'gluteMax'
  | 'gluteMed'
  | 'adductors'
  | 'gastrocnemius'
  | 'soleus'

export interface MuscleMap {
  /** The main muscle(s) the exercise works. */
  target: Muscle[]
  /** Supporting muscles ("also works"). Never repeats a target. */
  secondary: Muscle[]
}

export type Equipment = 'barbell' | 'dumbbell' | 'kettlebell' | 'machine' | 'plateLoaded' | 'cable' | 'smith' | 'bodyweight' | 'other'

/** Home-screen training areas; Legs merges the lower-body sub-groups. */
export type AreaKey = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'abs' | 'full'

/**
 * How an exercise is measured:
 *  - weight:     load × reps
 *  - bodyweight: reps, optionally with added weight
 *  - assisted:   reps with assistance (machine counterweight or band) — less assistance is better
 *  - time:       a hold, logged in seconds (e.g. dead hang)
 */
export type ExerciseKind = 'weight' | 'bodyweight' | 'assisted' | 'time'

export type Movement = 'push' | 'pull' | 'legs' | 'core' | 'other'

/** Fields every synced record carries so devices can merge by last-write-wins. */
export interface SyncFields {
  id: string
  updatedAt: number
  deleted: boolean
}

export interface Exercise extends SyncFields {
  name: string
  aliases: string[]
  bodyPart: BodyPart
  subGroup: SubGroup
  movement: Movement
  kind: ExerciseKind
  muscles: MuscleMap
  equipment: Equipment
  isFavorite: boolean
  sortIndex: number
  isCustom: boolean
  /** Set when this (deleted) exercise was merged into another; its sets belong there. */
  mergedInto?: string
}

export interface SetEntry extends SyncFields {
  exerciseId: string
  performedAt: number
  /** Reps, or seconds held for timed exercises. */
  reps: number
  /** Weight as entered, in `unit`: the load; added weight for bodyweight (0 = none); assistance for assisted; 0 for timed. */
  weight: number
  unit: Unit
}

export interface Settings {
  id: 'app'
  updatedAt: number
  unit: Unit
  repCeiling: number
  weightStep: Record<Unit, number>
}

export type SyncedTable = 'exercises' | 'sets' | 'settings'

/** A pending local change that has not yet been confirmed by the remote (GitHub). */
export interface OutboxEntry {
  table: SyncedTable
  recordId: string
  queuedAt: number
  attempts: number
}

export interface LocalEntry {
  key: string
  value: unknown
}
