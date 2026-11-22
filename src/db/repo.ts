/**
 * All writes go through this module. Each write:
 *   1. saves to IndexedDB immediately (works fully offline), and
 *   2. records the change in the `outbox` in the same transaction,
 * so nothing is lost if the tab closes before it syncs. The sync engine (phase 6) drains the
 * outbox and must only delete an entry if its `queuedAt` is unchanged since it read it.
 */
import { newId } from '../lib/id'
import { db, DEFAULT_SETTINGS } from './db'
import { SUB_GROUP_TO_BODY_PART } from './taxonomy'
import type { Exercise, Movement, Session, SetEntry, Settings, SubGroup, SyncedTable, Template, Unit } from './types'

// Strictly increasing timestamps, so two writes in the same millisecond still order correctly
// (set order within a session, and last-write-wins during sync).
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

function enqueue(table: SyncedTable, recordId: string) {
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

export function listExercises(): Promise<Exercise[]> {
  return db.exercises.filter((e) => !e.deleted).toArray()
}

export interface NewExercise {
  name: string
  subGroup: SubGroup
  movement: Movement
  isBodyweight?: boolean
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
      isBodyweight: input.isBodyweight ?? false,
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

export type ExercisePatch = Partial<Pick<Exercise, 'name' | 'aliases' | 'subGroup' | 'movement' | 'isBodyweight' | 'isFavorite'>>

export function updateExercise(id: string, patch: ExercisePatch): Promise<Exercise> {
  return db.transaction('rw', db.exercises, db.outbox, async () => {
    const ex = await mustGet(db.exercises.get(id), 'Exercise', id)
    const next: Exercise = { ...ex, ...patch, updatedAt: now() }
    if (patch.name !== undefined) {
      next.name = patch.name.trim()
      if (!next.name) throw new Error('Exercise name is required')
    }
    if (patch.subGroup) next.bodyPart = SUB_GROUP_TO_BODY_PART[patch.subGroup]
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

// ---------- Sessions ----------

export function getActiveSession(): Promise<Session | undefined> {
  return db.sessions
    .where('status')
    .equals('active')
    .filter((s) => !s.deleted)
    .first()
}

/** Start a session (optionally from a template). Only one session can be active; returns it if one exists. */
export function startSession(templateId: string | null = null): Promise<Session> {
  return db.transaction('rw', db.sessions, db.templates, db.outbox, async () => {
    const active = await getActiveSession()
    if (active) return active
    const tpl = templateId ? await mustGet(db.templates.get(templateId), 'Template', templateId) : undefined
    const t = now()
    const s: Session = {
      id: newId(),
      templateId,
      status: 'active',
      startedAt: t,
      endedAt: null,
      exerciseOrder: tpl ? [...tpl.exerciseIds] : [],
      note: '',
      updatedAt: t,
      deleted: false,
    }
    await db.sessions.add(s)
    await enqueue('sessions', s.id)
    return s
  })
}

function patchSession(id: string, fn: (s: Session) => Partial<Session>): Promise<Session> {
  return db.transaction('rw', db.sessions, db.outbox, async () => {
    const s = await mustGet(db.sessions.get(id), 'Session', id)
    const next: Session = { ...s, ...fn(s), updatedAt: now() }
    await db.sessions.put(next)
    await enqueue('sessions', id)
    return next
  })
}

export function finishSession(id: string, note?: string): Promise<Session> {
  return patchSession(id, (s) => ({ status: 'finished', endedAt: now(), note: note ?? s.note }))
}

export function setSessionNote(id: string, note: string): Promise<Session> {
  return patchSession(id, () => ({ note }))
}

export function addExerciseToSession(sessionId: string, exerciseId: string): Promise<Session> {
  return patchSession(sessionId, (s) => ({
    exerciseOrder: s.exerciseOrder.includes(exerciseId) ? s.exerciseOrder : [...s.exerciseOrder, exerciseId],
  }))
}

export function removeExerciseFromSession(sessionId: string, exerciseId: string): Promise<Session> {
  return patchSession(sessionId, (s) => ({ exerciseOrder: s.exerciseOrder.filter((id) => id !== exerciseId) }))
}

export function reorderSessionExercises(sessionId: string, exerciseOrder: string[]): Promise<Session> {
  return patchSession(sessionId, () => ({ exerciseOrder }))
}

/** Delete a session and every set logged in it. */
export function deleteSession(id: string): Promise<void> {
  return db.transaction('rw', db.sessions, db.sets, db.outbox, async () => {
    const s = await mustGet(db.sessions.get(id), 'Session', id)
    const t = now()
    await db.sessions.put({ ...s, deleted: true, updatedAt: t })
    await enqueue('sessions', id)
    const sets = await db.sets.where('sessionId').equals(id).toArray()
    for (const set of sets.filter(alive)) {
      await db.sets.put({ ...set, deleted: true, updatedAt: t })
      await enqueue('sets', set.id)
    }
  })
}

/** Finished sessions, newest first. */
export async function listSessions(): Promise<Session[]> {
  const all = await db.sessions.orderBy('startedAt').reverse().toArray()
  return all.filter((s) => !s.deleted && s.status === 'finished')
}

// ---------- Sets ----------

export interface NewSet {
  exerciseId: string
  reps: number
  weight: number
  unit: Unit
}

/** Log a set. If no session is active, one is started automatically. */
export async function logSet(input: NewSet): Promise<SetEntry> {
  validateSetValues(input.reps, input.weight)
  return db.transaction('rw', [db.exercises, db.sessions, db.templates, db.sets, db.outbox], async () => {
    await mustGet(db.exercises.get(input.exerciseId), 'Exercise', input.exerciseId)
    const session = await startSession()
    if (!session.exerciseOrder.includes(input.exerciseId)) await addExerciseToSession(session.id, input.exerciseId)
    const t = now()
    const set: SetEntry = {
      id: newId(),
      exerciseId: input.exerciseId,
      sessionId: session.id,
      performedAt: t,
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

/** Sets in a session, in the order they were performed. */
export async function setsForSession(sessionId: string): Promise<SetEntry[]> {
  const sets = await db.sets.where('sessionId').equals(sessionId).toArray()
  return sets.filter(alive).sort((a, b) => a.performedAt - b.performedAt)
}

/** All sets for an exercise, oldest first. */
export async function setsForExercise(exerciseId: string): Promise<SetEntry[]> {
  const sets = await db.sets
    .where('[exerciseId+performedAt]')
    .between([exerciseId, -Infinity], [exerciseId, Infinity])
    .toArray()
  return sets.filter(alive)
}

// ---------- Templates ----------

export function listTemplates(): Promise<Template[]> {
  return db.templates.orderBy('name').filter((t) => !t.deleted).toArray()
}

export async function createTemplate(name: string, exerciseIds: string[]): Promise<Template> {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Template name is required')
  return db.transaction('rw', db.templates, db.outbox, async () => {
    const tpl: Template = { id: newId(), name: trimmed, exerciseIds: [...exerciseIds], updatedAt: now(), deleted: false }
    await db.templates.add(tpl)
    await enqueue('templates', tpl.id)
    return tpl
  })
}

export function updateTemplate(id: string, patch: Partial<Pick<Template, 'name' | 'exerciseIds'>>): Promise<Template> {
  return db.transaction('rw', db.templates, db.outbox, async () => {
    const tpl = await mustGet(db.templates.get(id), 'Template', id)
    const next: Template = { ...tpl, ...patch, updatedAt: now() }
    next.name = next.name.trim()
    if (!next.name) throw new Error('Template name is required')
    await db.templates.put(next)
    await enqueue('templates', id)
    return next
  })
}

export function deleteTemplate(id: string): Promise<void> {
  return db.transaction('rw', db.templates, db.outbox, async () => {
    const tpl = await mustGet(db.templates.get(id), 'Template', id)
    await db.templates.put({ ...tpl, deleted: true, updatedAt: now() })
    await enqueue('templates', id)
  })
}

export async function saveSessionAsTemplate(sessionId: string, name: string): Promise<Template> {
  const s = await mustGet(db.sessions.get(sessionId), 'Session', sessionId)
  return createTemplate(name, s.exerciseOrder)
}

// ---------- Sync status ----------

/** Queue every user-modified record, e.g. when connecting a new (possibly empty) remote repo. */
export function enqueueAllForFullSync(): Promise<void> {
  return db.transaction('rw', [db.exercises, db.sets, db.sessions, db.templates, db.settings, db.outbox], async () => {
    const tables = [db.exercises, db.sets, db.sessions, db.templates, db.settings] as const
    for (const table of tables) {
      const rows = (await table.filter((r) => r.updatedAt > 0).toArray()) as { id: string }[]
      for (const r of rows) await enqueue(table.name as SyncedTable, r.id)
    }
  })
}

export function pendingChangeCount(): Promise<number> {
  return db.outbox.count()
}
