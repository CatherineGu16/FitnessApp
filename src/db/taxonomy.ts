import type { BodyPart, Movement, SubGroup } from './types'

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
