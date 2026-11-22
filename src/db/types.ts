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
  | 'calves'
  | 'abs'
  | 'fullBody'
  | 'cardio'

export type Movement = 'push' | 'pull' | 'legs' | 'core' | 'other'

export type GroupingMode = 'bodyPart' | 'movement'

export type SortMode = 'custom' | 'alpha' | 'recent' | 'mostUsed'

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
  isBodyweight: boolean
  isFavorite: boolean
  sortIndex: number
  isCustom: boolean
}

export interface SetEntry extends SyncFields {
  exerciseId: string
  sessionId: string
  performedAt: number
  reps: number
  /** Weight as entered, in `unit`. For bodyweight exercises this is the added weight (0 = none). */
  weight: number
  unit: Unit
}

export type SessionStatus = 'active' | 'finished'

export interface Session extends SyncFields {
  templateId: string | null
  status: SessionStatus
  startedAt: number
  endedAt: number | null
  /** Exercises in the order they appear in this session. */
  exerciseOrder: string[]
  note: string
}

export interface Template extends SyncFields {
  name: string
  exerciseIds: string[]
}

export interface Settings {
  id: 'app'
  updatedAt: number
  unit: Unit
  groupingMode: GroupingMode
  sortMode: SortMode
  /** Custom order of group keys (SubGroup or Movement values). Missing keys fall back to default order. */
  groupOrder: string[]
  repCeiling: number
  weightStep: Record<Unit, number>
}

export type SyncedTable = 'exercises' | 'sets' | 'sessions' | 'templates' | 'settings'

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
