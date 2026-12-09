/**
 * All writes go through this module. Each write:
 *   1. saves to IndexedDB immediately (works fully offline), and
 *   2. records the change in the `outbox` in the same transaction,
 * so nothing is lost if the tab closes before it syncs. Sync reads the outbox with pendingChanges and
 * clears what made it up with markSynced (bottom of this file).
 */
import { newId } from '../lib/id'
import { mergeCheck } from '../lib/kind'
import { db, DEFAULT_SETTINGS } from './db'
import { MUSCLE_LABELS, SUB_GROUP_TO_BODY_PART } from './taxonomy'
import type { Equipment, Exercise, ExerciseKind, Movement, MuscleMap, OutboxEntry, SetEntry, Settings, SubGroup, SyncedTable, Unit } from './types'

// Strictly increasing timestamps, so two writes in the same millisecond still order correctly
// (set order within a day, and last-write-wins during sync).
let lastTs = 0
const now = () => {
  const t = Date.now()
  lastTs = t > lastTs ? t : lastTs + 1
  return lastTs
}

/** Keep local timestamps ahead of any synced-in record so the next local edit wins. */
export function observeTimestamp(t: number) {
  if (Number.isFinite(t) && t > lastTs) lastTs = t
}

/** Queue a record to go up on the next sync. Call it inside the transaction that wrote the record. */
export function enqueue(table: SyncedTable, recordId: string) {
  return db.outbox.put({ table, recordId, queuedAt: now(), attempts: 0 })
}

const alive = <T extends { deleted: boolean }>(r: T | undefined): r is T => !!r && !r.deleted

async function mustGet<T extends { deleted: boolean }>(p: Promise<T | undefined>, what: string, id: string) {
  const r = await p
  if (!alive(r)) throw new Error(`${what} not found: ${id}`)
  return r
}

function validateSetValues(reps: number, weight: number) {
  if (!Number.isInteger(reps) || reps < 1 || reps > 1000) throw new Error('Reps must be a whole number from 1 to 1000')
  if (!Number.isFinite(weight) || weight < 0 || weight > 5000) throw new Error('Weight must be between 0 and 5000')
}

// ---------- Exercises ----------

/** Known muscles only, no repeats, and nothing listed as both target and also-works. */
function cleanMuscles(m: MuscleMap): MuscleMap {
  const valid = (list: string[]) => [...new Set(list)].filter((k) => k in MUSCLE_LABELS) as MuscleMap['target']
  const target = valid(m.target)
  return { target, secondary: valid(m.secondary).filter((k) => !target.includes(k)) }
}

export function listExercises(): Promise<Exercise[]> {
  return db.exercises.filter((e) => !e.deleted).toArray()
}

/** The exercise, or null if it doesn't exist or was deleted. */
export async function getExercise(id: string): Promise<Exercise | null> {
  const ex = await db.exercises.get(id)
  return alive(ex) ? ex : null
}

export interface NewExercise {
  name: string
  subGroup: SubGroup
  movement: Movement
  kind?: ExerciseKind
  muscles?: MuscleMap
  equipment?: Equipment
  aliases?: string[]
}

export async function createExercise(input: NewExercise): Promise<Exercise> {
  const name = input.name.trim()
  if (!name) throw new Error('Exercise name is required')
  return db.transaction('rw', db.exercises, db.outbox, async () => {
    const all = await db.exercises.toArray()
    const ex: Exercise = {
      id: newId(),
      name,
      aliases: input.aliases ?? [],
      bodyPart: SUB_GROUP_TO_BODY_PART[input.subGroup],
      subGroup: input.subGroup,
      movement: input.movement,
      kind: input.kind ?? 'weight',
      muscles: cleanMuscles(input.muscles ?? { target: [], secondary: [] }),
      equipment: input.equipment ?? 'other',
      isFavorite: false,
      sortIndex: all.reduce((m, e) => Math.max(m, e.sortIndex), -1) + 1,
      isCustom: true,
      updatedAt: now(),
      deleted: false,
    }
    await db.exercises.add(ex)
    await enqueue('exercises', ex.id)
    return ex
  })
}

export type ExercisePatch = Partial<Pick<Exercise, 'name' | 'aliases' | 'subGroup' | 'movement' | 'kind' | 'muscles' | 'equipment' | 'isFavorite'>>

export function updateExercise(id: string, patch: ExercisePatch): Promise<Exercise> {
  return db.transaction('rw', db.exercises, db.outbox, async () => {
    const ex = await mustGet(db.exercises.get(id), 'Exercise', id)
    const next: Exercise = { ...ex, ...patch, updatedAt: now() }
    if (patch.name !== undefined) {
      next.name = patch.name.trim()
      if (!next.name) throw new Error('Exercise name is required')
    }
    if (patch.subGroup) next.bodyPart = SUB_GROUP_TO_BODY_PART[patch.subGroup]
    if (patch.muscles) next.muscles = cleanMuscles(patch.muscles)
    await db.exercises.put(next)
    await enqueue('exercises', id)
    return next
  })
}

export async function toggleFavorite(id: string): Promise<Exercise> {
  const ex = await mustGet(db.exercises.get(id), 'Exercise', id)
  return updateExercise(id, { isFavorite: !ex.isFavorite })
}

export function deleteExercise(id: string): Promise<void> {
  return db.transaction('rw', db.exercises, db.outbox, async () => {
    const ex = await mustGet(db.exercises.get(id), 'Exercise', id)
    await db.exercises.put({ ...ex, deleted: true, updatedAt: now() })
    await enqueue('exercises', id)
  })
}

/** Bring back a deleted exercise (Undo). */
export function restoreExercise(id: string): Promise<Exercise> {
  return db.transaction('rw', db.exercises, db.outbox, async () => {
    const ex = await db.exercises.get(id)
    if (!ex) throw new Error(`Exercise not found: ${id}`)
    const next: Exercise = { ...ex, deleted: false, updatedAt: now() }
    await db.exercises.put(next)
    await enqueue('exercises', id)
    return next
  })
}

/**
 * Merge a custom exercise into another one (normally its library equivalent): every set moves over,
 * a pin carries over, and the custom exercise is removed, all in one transaction. The removed
 * exercise remembers where it went (`mergedInto`) so sets another device logged to it before
 * syncing are moved too (see remapMergedSets). Timed and non-timed exercises can't be merged,
 * because a timed set's "reps" are seconds.
 */
export function mergeExercise(fromId: string, intoId: string): Promise<{ moved: number; into: Exercise }> {
  if (fromId === intoId) return Promise.reject(new Error("An exercise can't be merged into itself"))
  return db.transaction('rw', [db.exercises, db.sets, db.outbox], async () => {
    const from = await mustGet(db.exercises.get(fromId), 'Exercise', fromId)
    let into = await mustGet(db.exercises.get(intoId), 'Exercise', intoId)
    if (!from.isCustom) throw new Error('Only exercises you added can be merged')
    const check = mergeCheck(from, into)
    if (!check.ok) throw new Error(check.reason)
    const t = now()
    const sets = (await db.sets.where('exerciseId').equals(fromId).toArray()).filter(alive)
    for (const s of sets) {
      await db.sets.put({ ...s, exerciseId: intoId, updatedAt: t })
      await enqueue('sets', s.id)
    }
    await db.exercises.put({ ...from, deleted: true, isFavorite: false, mergedInto: intoId, updatedAt: t })
    await enqueue('exercises', fromId)
    if (from.isFavorite && !into.isFavorite) {
      into = { ...into, isFavorite: true, updatedAt: t }
      await db.exercises.put(into)
      await enqueue('exercises', intoId)
    }
    return { moved: sets.length, into }
  })
}

/**
 * Move sets that still point at a merged exercise to where it was merged (following chains). This
 * catches sets another device logged before it learned about the merge; run after each sync pull.
 */
export function remapMergedSets(): Promise<number> {
  return db.transaction('rw', [db.exercises, db.sets, db.outbox], async () => {
    const merged = new Map((await db.exercises.toArray()).filter((e) => e.deleted && e.mergedInto).map((e) => [e.id, e.mergedInto!]))
    if (merged.size === 0) return 0
    const resolve = (id: string) => {
      const seen = new Set<string>()
      while (merged.has(id) && !seen.has(id)) {
        seen.add(id)
        id = merged.get(id)!
      }
      return id
    }
    const sets = (await db.sets.where('exerciseId').anyOf([...merged.keys()]).toArray()).filter(alive)
    const t = now()
    for (const s of sets) {
      await db.sets.put({ ...s, exerciseId: resolve(s.exerciseId), updatedAt: t })
      await enqueue('sets', s.id)
    }
    return sets.length
  })
}

/** Persist a custom drag-and-drop order. Only exercises whose position changed are touched. */
export function reorderExercises(orderedIds: string[]): Promise<void> {
  return db.transaction('rw', db.exercises, db.outbox, async () => {
    const t = now()
    for (const [i, id] of orderedIds.entries()) {
      const ex = await db.exercises.get(id)
      if (!alive(ex) || ex.sortIndex === i) continue
      await db.exercises.put({ ...ex, sortIndex: i, updatedAt: t })
      await enqueue('exercises', id)
    }
  })
}

// ---------- Settings ----------

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('app')) ?? DEFAULT_SETTINGS
}

export function updateSettings(patch: Partial<Omit<Settings, 'id' | 'updatedAt'>>): Promise<Settings> {
  return db.transaction('rw', db.settings, db.outbox, async () => {
    const cur = (await db.settings.get('app')) ?? DEFAULT_SETTINGS
    const next: Settings = { ...cur, ...patch, id: 'app', updatedAt: now() }
    if (!Number.isInteger(next.repCeiling) || next.repCeiling < 1) throw new Error('Rep ceiling must be a positive whole number')
    await db.settings.put(next)
    await enqueue('settings', 'app')
    return next
  })
}

// ---------- Sets ----------

export interface NewSet {
  exerciseId: string
  reps: number
  weight: number
  unit: Unit
  /** When the set was done; defaults to now. */
  performedAt?: number
}

/** Earliest date a set can be logged for, to catch typos when importing history. */
const EARLIEST_SET = Date.UTC(1990, 0, 1)

/** Log a set now, or at `performedAt` when importing a set done on an earlier date. */
export async function logSet(input: NewSet): Promise<SetEntry> {
  validateSetValues(input.reps, input.weight)
  const at = input.performedAt
  if (at !== undefined && (!Number.isFinite(at) || at < EARLIEST_SET || at > Date.now() + 60_000)) {
    throw new Error('Pick a date between 1990 and today')
  }
  return db.transaction('rw', [db.exercises, db.sets, db.outbox], async () => {
    await mustGet(db.exercises.get(input.exerciseId), 'Exercise', input.exerciseId)
    const t = now()
    const set: SetEntry = {
      id: newId(),
      exerciseId: input.exerciseId,
      performedAt: at ?? t,
      reps: input.reps,
      weight: input.weight,
      unit: input.unit,
      updatedAt: t,
      deleted: false,
    }
    await db.sets.add(set)
    await enqueue('sets', set.id)
    return set
  })
}

export function updateSet(id: string, patch: Partial<Pick<SetEntry, 'reps' | 'weight' | 'unit'>>): Promise<SetEntry> {
  return db.transaction('rw', db.sets, db.outbox, async () => {
    const set = await mustGet(db.sets.get(id), 'Set', id)
    const next: SetEntry = { ...set, ...patch, updatedAt: now() }
    validateSetValues(next.reps, next.weight)
    await db.sets.put(next)
    await enqueue('sets', id)
    return next
  })
}

export function deleteSet(id: string): Promise<void> {
  return db.transaction('rw', db.sets, db.outbox, async () => {
    const set = await mustGet(db.sets.get(id), 'Set', id)
    await db.sets.put({ ...set, deleted: true, updatedAt: now() })
    await enqueue('sets', id)
  })
}

/** Bring back a deleted set (Undo). */
export function restoreSet(id: string): Promise<SetEntry> {
  return db.transaction('rw', db.sets, db.outbox, async () => {
    const set = await db.sets.get(id)
    if (!set) throw new Error(`Set not found: ${id}`)
    const next: SetEntry = { ...set, deleted: false, updatedAt: now() }
    await db.sets.put(next)
    await enqueue('sets', id)
    return next
  })
}

/** All live sets, oldest first. Fine for years of data (a few thousand rows). */
export async function allSets(): Promise<SetEntry[]> {
  return (await db.sets.orderBy('performedAt').toArray()).filter(alive)
}

/** All sets for an exercise, oldest first. */
export async function setsForExercise(exerciseId: string): Promise<SetEntry[]> {
  const sets = await db.sets
    .where('[exerciseId+performedAt]')
    .between([exerciseId, -Infinity], [exerciseId, Infinity])
    .toArray()
  return sets.filter(alive)
}

/** Every record in a synced table, deleted ones included, for a backup. */
export function allRecords(table: SyncedTable): Promise<unknown[]> {
  return db.table(table).toArray()
}

// ---------- Sync status ----------

/** Queue every user-modified record, e.g. when connecting a new (possibly empty) remote repo. */
export function enqueueAllForFullSync(): Promise<void> {
  return db.transaction('rw', [db.exercises, db.sets, db.settings, db.outbox], async () => {
    const tables = [db.exercises, db.sets, db.settings] as const
    for (const table of tables) {
      const rows = (await table.filter((r) => r.updatedAt > 0).toArray()) as { id: string }[]
      for (const r of rows) await enqueue(table.name as SyncedTable, r.id)
    }
  })
}

export function pendingChangeCount(): Promise<number> {
  return db.outbox.count()
}

/** Local changes waiting to go up. */
export function pendingChanges(): Promise<OutboxEntry[]> {
  return db.outbox.toArray()
}

/**
 * Clear a change that made it up. Skipped if the record was edited again after `entry` was read:
 * enqueue gave it a newer `queuedAt`, and that edit still has to go up.
 */
export function markSynced(entry: OutboxEntry): Promise<void> {
  return db.transaction('rw', db.outbox, async () => {
    const cur = await db.outbox.get([entry.table, entry.recordId])
    if (cur && cur.queuedAt === entry.queuedAt) await db.outbox.delete([entry.table, entry.recordId])
  })
}
