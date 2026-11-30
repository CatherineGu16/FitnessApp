import type { AreaKey, BodyPart, Movement, SubGroup } from './types'

export const BODY_PARTS: { key: BodyPart; label: string; subGroups: SubGroup[] }[] = [
  { key: 'upper', label: 'Upper Body', subGroups: ['chest', 'back', 'shoulders', 'arms'] },
  { key: 'lower', label: 'Lower Body', subGroups: ['quads', 'hamstrings', 'glutes', 'calves'] },
  { key: 'core', label: 'Abs / Core', subGroups: ['abs'] },
  { key: 'full', label: 'Full Body / Cardio', subGroups: ['fullBody', 'cardio'] },
]

export const SUB_GROUP_LABELS: Record<SubGroup, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  arms: 'Arms',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  abs: 'Abs',
  fullBody: 'Full Body',
  cardio: 'Cardio',
}

export const SUB_GROUP_TO_BODY_PART: Record<SubGroup, BodyPart> = Object.fromEntries(
  BODY_PARTS.flatMap((bp) => bp.subGroups.map((sg) => [sg, bp.key])),
) as Record<SubGroup, BodyPart>

export const MOVEMENTS: { key: Movement; label: string }[] = [
  { key: 'push', label: 'Push' },
  { key: 'pull', label: 'Pull' },
  { key: 'legs', label: 'Legs' },
  { key: 'core', label: 'Core' },
  { key: 'other', label: 'Other' },
]

/** Areas shown on the home screen ("last time you trained arms…"). Legs merges the lower-body sub-groups. */
export const AREAS: { key: AreaKey; label: string; subGroups: SubGroup[] }[] = [
  { key: 'chest', label: 'Chest', subGroups: ['chest'] },
  { key: 'back', label: 'Back', subGroups: ['back'] },
  { key: 'shoulders', label: 'Shoulders', subGroups: ['shoulders'] },
  { key: 'arms', label: 'Arms', subGroups: ['arms'] },
  { key: 'legs', label: 'Legs', subGroups: ['quads', 'hamstrings', 'glutes', 'calves'] },
  { key: 'abs', label: 'Abs', subGroups: ['abs'] },
  { key: 'full', label: 'Full body / Cardio', subGroups: ['fullBody', 'cardio'] },
]

export const AREA_BY_KEY = Object.fromEntries(AREAS.map((a) => [a.key, a])) as Record<AreaKey, (typeof AREAS)[number]>
