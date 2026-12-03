import type { AreaKey, BodyPart, Equipment, Exercise, Movement, Muscle, SubGroup } from './types'

export const BODY_PARTS: { key: BodyPart; label: string; subGroups: SubGroup[] }[] = [
  { key: 'upper', label: 'Upper Body', subGroups: ['chest', 'back', 'shoulders', 'arms'] },
  { key: 'lower', label: 'Lower Body', subGroups: ['quads', 'hamstrings', 'glutes', 'adductors', 'calves'] },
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
  adductors: 'Adductors',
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
  { key: 'legs', label: 'Legs', subGroups: ['quads', 'hamstrings', 'glutes', 'adductors', 'calves'] },
  { key: 'abs', label: 'Abs', subGroups: ['abs'] },
  { key: 'full', label: 'Full body / Cardio', subGroups: ['fullBody', 'cardio'] },
]

export const AREA_BY_KEY = Object.fromEntries(AREAS.map((a) => [a.key, a])) as Record<AreaKey, (typeof AREAS)[number]>

export type MuscleRegion = 'chest' | 'back' | 'shoulders' | 'arms' | 'core' | 'legs'

export const MUSCLE_REGIONS: { key: MuscleRegion; label: string }[] = [
  { key: 'chest', label: 'Chest' },
  { key: 'back', label: 'Back' },
  { key: 'shoulders', label: 'Shoulders' },
  { key: 'arms', label: 'Arms' },
  { key: 'core', label: 'Core' },
  { key: 'legs', label: 'Legs & hips' },
]

/** Anatomical name, with the everyday name in brackets where it helps; `short` is the gym name for tight spots (list rows). */
export const MUSCLES: { key: Muscle; label: string; short: string; region: MuscleRegion }[] = [
  { key: 'pecUpper', label: 'Pectoralis major, upper (upper chest)', short: 'Upper chest', region: 'chest' },
  { key: 'pecs', label: 'Pectoralis major (chest)', short: 'Chest', region: 'chest' },
  { key: 'serratus', label: 'Serratus anterior', short: 'Serratus', region: 'chest' },
  { key: 'lats', label: 'Latissimus dorsi (lats)', short: 'Lats', region: 'back' },
  { key: 'trapsUpper', label: 'Trapezius, upper (traps)', short: 'Traps', region: 'back' },
  { key: 'trapsMid', label: 'Trapezius, middle & lower', short: 'Mid traps', region: 'back' },
  { key: 'rhomboids', label: 'Rhomboids', short: 'Rhomboids', region: 'back' },
  { key: 'teresMajor', label: 'Teres major', short: 'Teres major', region: 'back' },
  { key: 'erectors', label: 'Erector spinae (lower back)', short: 'Lower back', region: 'back' },
  { key: 'frontDelt', label: 'Anterior deltoid (front delt)', short: 'Front delts', region: 'shoulders' },
  { key: 'sideDelt', label: 'Lateral deltoid (side delt)', short: 'Side delts', region: 'shoulders' },
  { key: 'rearDelt', label: 'Posterior deltoid (rear delt)', short: 'Rear delts', region: 'shoulders' },
  { key: 'rotatorCuff', label: 'Rotator cuff', short: 'Rotator cuff', region: 'shoulders' },
  { key: 'biceps', label: 'Biceps brachii', short: 'Biceps', region: 'arms' },
  { key: 'brachialis', label: 'Brachialis', short: 'Brachialis', region: 'arms' },
  { key: 'brachioradialis', label: 'Brachioradialis', short: 'Brachioradialis', region: 'arms' },
  { key: 'triceps', label: 'Triceps brachii', short: 'Triceps', region: 'arms' },
  { key: 'forearmFlexors', label: 'Forearm flexors (grip)', short: 'Grip', region: 'arms' },
  { key: 'forearmExtensors', label: 'Forearm extensors', short: 'Forearms', region: 'arms' },
  { key: 'abs', label: 'Rectus abdominis (abs)', short: 'Abs', region: 'core' },
  { key: 'obliques', label: 'Obliques', short: 'Obliques', region: 'core' },
  { key: 'transverseAbs', label: 'Transverse abdominis', short: 'Deep core', region: 'core' },
  { key: 'hipFlexors', label: 'Hip flexors (iliopsoas)', short: 'Hip flexors', region: 'core' },
  { key: 'quads', label: 'Quadriceps (quads)', short: 'Quads', region: 'legs' },
  { key: 'hamstrings', label: 'Hamstrings', short: 'Hamstrings', region: 'legs' },
  { key: 'gluteMax', label: 'Gluteus maximus', short: 'Glutes', region: 'legs' },
  { key: 'gluteMed', label: 'Gluteus medius', short: 'Side glutes', region: 'legs' },
  { key: 'adductors', label: 'Adductors (inner thigh)', short: 'Inner thigh', region: 'legs' },
  { key: 'gastrocnemius', label: 'Gastrocnemius (calf)', short: 'Calves', region: 'legs' },
  { key: 'soleus', label: 'Soleus (lower calf)', short: 'Lower calves', region: 'legs' },
]

export const MUSCLE_LABELS = Object.fromEntries(MUSCLES.map((m) => [m.key, m.label])) as Record<Muscle, string>
export const MUSCLE_SHORT = Object.fromEntries(MUSCLES.map((m) => [m.key, m.short])) as Record<Muscle, string>

export const EQUIPMENT: { key: Equipment; label: string }[] = [
  { key: 'barbell', label: 'Barbell' },
  { key: 'dumbbell', label: 'Dumbbell' },
  { key: 'kettlebell', label: 'Kettlebell' },
  { key: 'machine', label: 'Machine' },
  { key: 'plateLoaded', label: 'Plate-loaded machine' },
  { key: 'cable', label: 'Cable' },
  { key: 'smith', label: 'Smith machine' },
  { key: 'bodyweight', label: 'Bodyweight' },
  { key: 'other', label: 'Other' },
]

export const EQUIPMENT_LABELS = Object.fromEntries(EQUIPMENT.map((e) => [e.key, e.label])) as Record<Equipment, string>

// ---------- Workout splits ----------

export type SplitKey = 'bodyPart' | 'ppl' | 'upperLower' | 'arnold'

export interface SplitGroup {
  key: string
  label: string
  matches: (e: Pick<Exercise, 'subGroup' | 'movement'>) => boolean
}

const inSubGroups = (subGroups: SubGroup[]) => (e: Pick<Exercise, 'subGroup'>) => subGroups.includes(e.subGroup)
const inBodyPart = (bp: BodyPart) => (e: Pick<Exercise, 'subGroup'>) => SUB_GROUP_TO_BODY_PART[e.subGroup] === bp
const ABS: SplitGroup = { key: 'abs', label: 'Abs', matches: inBodyPart('core') }
const FULL: SplitGroup = { key: 'full', label: 'Full body', matches: inBodyPart('full') }

/**
 * Ways to slice the library for a training day. Push/Pull/Legs uses each exercise's movement tag;
 * the others use its general group. Every split also has Abs and Full body so nothing is hidden.
 */
export const SPLITS: { key: SplitKey; label: string; groups: SplitGroup[] }[] = [
  {
    key: 'bodyPart',
    label: 'Body part',
    groups: AREAS.map((a) => ({ key: a.key, label: a.key === 'full' ? 'Full body' : a.label, matches: inSubGroups(a.subGroups) })),
  },
  {
    key: 'ppl',
    label: 'Push / Pull / Legs',
    groups: [
      { key: 'push', label: 'Push', matches: (e) => e.movement === 'push' },
      { key: 'pull', label: 'Pull', matches: (e) => e.movement === 'pull' },
      { key: 'legs', label: 'Legs', matches: (e) => e.movement === 'legs' },
      { key: 'abs', label: 'Abs', matches: (e) => e.movement === 'core' },
      { key: 'other', label: 'Full body', matches: (e) => e.movement === 'other' },
    ],
  },
  {
    key: 'upperLower',
    label: 'Upper / Lower',
    groups: [{ key: 'upper', label: 'Upper', matches: inBodyPart('upper') }, { key: 'lower', label: 'Lower', matches: inBodyPart('lower') }, ABS, FULL],
  },
  {
    key: 'arnold',
    label: 'Arnold',
    groups: [
      { key: 'chestBack', label: 'Chest & Back', matches: inSubGroups(['chest', 'back']) },
      { key: 'shouldersArms', label: 'Shoulders & Arms', matches: inSubGroups(['shoulders', 'arms']) },
      { key: 'legs', label: 'Legs', matches: inBodyPart('lower') },
      ABS,
      FULL,
    ],
  },
]

export const SPLIT_BY_KEY = Object.fromEntries(SPLITS.map((s) => [s.key, s])) as Record<SplitKey, (typeof SPLITS)[number]>
