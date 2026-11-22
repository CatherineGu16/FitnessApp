import { BODY_PARTS, MOVEMENTS, SUB_GROUP_LABELS } from '../db/taxonomy'
import type { Exercise, GroupingMode, SortMode } from '../db/types'

export interface Usage {
  lastAt: number
  count: number
}

export interface Group {
  key: string
  label: string
  exercises: Exercise[]
}

export interface Section {
  key: string
  label: string
  groups: Group[]
}

/** Group keys are namespaced because "core" is both a body part and a movement. */
export const bpKey = (k: string) => `bp:${k}`
export const sgKey = (k: string) => `sg:${k}`
export const mvKey = (k: string) => `mv:${k}`

/** Sort keys by the user's saved order; keys not in it keep their default relative order, after the saved ones. */
export function orderKeys<T>(items: T[], keyOf: (t: T) => string, saved: string[]): T[] {
  const pos = new Map(saved.map((k, i) => [k, i]))
  return items
    .map((item, i) => ({ item, i, p: pos.get(keyOf(item)) }))
    .sort((a, b) => (a.p ?? Infinity) - (b.p ?? Infinity) || a.i - b.i)
    .map((x) => x.item)
}

export function sortExercises(list: Exercise[], mode: SortMode, usage: Map<string, Usage>): Exercise[] {
  const u = (e: Exercise) => usage.get(e.id)
  const byName = (a: Exercise, b: Exercise) => a.name.localeCompare(b.name)
  const sorted = [...list]
  switch (mode) {
    case 'alpha':
      return sorted.sort(byName)
    case 'recent':
      return sorted.sort((a, b) => (u(b)?.lastAt ?? 0) - (u(a)?.lastAt ?? 0) || a.sortIndex - b.sortIndex)
    case 'mostUsed':
      return sorted.sort((a, b) => (u(b)?.count ?? 0) - (u(a)?.count ?? 0) || a.sortIndex - b.sortIndex)
    case 'custom':
      return sorted.sort((a, b) => a.sortIndex - b.sortIndex)
  }
}

export function groupExercises(
  exercises: Exercise[],
  opts: { mode: GroupingMode; sortMode: SortMode; groupOrder: string[]; usage: Map<string, Usage> },
): Section[] {
  const sort = (l: Exercise[]) => sortExercises(l, opts.sortMode, opts.usage)
  if (opts.mode === 'movement') {
    const groups = MOVEMENTS.map((m) => ({
      key: mvKey(m.key),
      label: m.label,
      exercises: sort(exercises.filter((e) => e.movement === m.key)),
    }))
    return [{ key: 'movement', label: '', groups: orderKeys(groups, (g) => g.key, opts.groupOrder) }]
  }
  const sections = BODY_PARTS.map((bp) => ({
    key: bpKey(bp.key),
    label: bp.label,
    groups: orderKeys(
      bp.subGroups.map((sg) => ({
        key: sgKey(sg),
        label: SUB_GROUP_LABELS[sg],
        exercises: sort(exercises.filter((e) => e.subGroup === sg)),
      })),
      (g) => g.key,
      opts.groupOrder,
    ),
  }))
  return orderKeys(sections, (s) => s.key, opts.groupOrder)
}

/** Default (unsorted) list of reorderable group keys for a mode, with labels — used by Settings. */
export function groupKeysFor(mode: GroupingMode): { key: string; label: string; indent: boolean }[] {
  if (mode === 'movement') return MOVEMENTS.map((m) => ({ key: mvKey(m.key), label: m.label, indent: false }))
  return BODY_PARTS.flatMap((bp) => [
    { key: bpKey(bp.key), label: bp.label, indent: false },
    ...bp.subGroups.map((sg) => ({ key: sgKey(sg), label: SUB_GROUP_LABELS[sg], indent: true })),
  ])
}
