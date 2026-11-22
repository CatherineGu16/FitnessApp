import { SUB_GROUP_TO_BODY_PART } from './taxonomy'
import type { Exercise, Movement, SubGroup } from './types'

type SeedRow = [name: string, subGroup: SubGroup, movement: Movement, opts?: { bw?: boolean; aliases?: string[] }]

// prettier-ignore
const ROWS: SeedRow[] = [
  // Chest
  ['Bench Press', 'chest', 'push', { aliases: ['flat bench', 'barbell bench'] }],
  ['Incline Bench Press', 'chest', 'push', { aliases: ['incline barbell'] }],
  ['Dumbbell Bench Press', 'chest', 'push', { aliases: ['db bench'] }],
  ['Incline Dumbbell Press', 'chest', 'push', { aliases: ['incline db'] }],
  ['Chest Fly', 'chest', 'push', { aliases: ['pec fly', 'dumbbell fly'] }],
  ['Cable Crossover', 'chest', 'push', { aliases: ['cable fly'] }],
  ['Machine Chest Press', 'chest', 'push'],
  ['Push-Up', 'chest', 'push', { bw: true, aliases: ['pushup', 'press up'] }],
  ['Dip', 'chest', 'push', { bw: true, aliases: ['chest dip', 'parallel bar dip'] }],
  // Back
  ['Deadlift', 'back', 'pull', { aliases: ['conventional deadlift'] }],
  ['Pull-Up', 'back', 'pull', { bw: true, aliases: ['pullup'] }],
  ['Chin-Up', 'back', 'pull', { bw: true, aliases: ['chinup'] }],
  ['Lat Pulldown', 'back', 'pull', { aliases: ['pulldown'] }],
  ['Barbell Row', 'back', 'pull', { aliases: ['bent over row', 'bb row'] }],
  ['Dumbbell Row', 'back', 'pull', { aliases: ['one arm row', 'db row'] }],
  ['Seated Cable Row', 'back', 'pull', { aliases: ['cable row'] }],
  ['T-Bar Row', 'back', 'pull'],
  ['Face Pull', 'back', 'pull'],
  ['Back Extension', 'back', 'pull', { bw: true, aliases: ['hyperextension'] }],
  // Shoulders
  ['Overhead Press', 'shoulders', 'push', { aliases: ['ohp', 'military press', 'shoulder press'] }],
  ['Dumbbell Shoulder Press', 'shoulders', 'push', { aliases: ['db shoulder press', 'seated press'] }],
  ['Arnold Press', 'shoulders', 'push'],
  ['Lateral Raise', 'shoulders', 'push', { aliases: ['side raise', 'side lateral'] }],
  ['Front Raise', 'shoulders', 'push'],
  ['Rear Delt Fly', 'shoulders', 'pull', { aliases: ['reverse fly', 'rear delt'] }],
  ['Upright Row', 'shoulders', 'pull'],
  ['Shrug', 'shoulders', 'pull', { aliases: ['barbell shrug', 'dumbbell shrug', 'traps'] }],
  // Arms
  ['Barbell Curl', 'arms', 'pull', { aliases: ['bicep curl', 'bb curl'] }],
  ['Dumbbell Curl', 'arms', 'pull', { aliases: ['bicep curl', 'db curl'] }],
  ['Hammer Curl', 'arms', 'pull'],
  ['Preacher Curl', 'arms', 'pull'],
  ['Cable Curl', 'arms', 'pull'],
  ['Tricep Pushdown', 'arms', 'push', { aliases: ['triceps pushdown', 'rope pushdown', 'cable pushdown'] }],
  ['Skull Crusher', 'arms', 'push', { aliases: ['lying tricep extension'] }],
  ['Overhead Tricep Extension', 'arms', 'push', { aliases: ['french press'] }],
  ['Close-Grip Bench Press', 'arms', 'push', { aliases: ['cgbp'] }],
  // Quads
  ['Back Squat', 'quads', 'legs', { aliases: ['squat', 'barbell squat'] }],
  ['Front Squat', 'quads', 'legs'],
  ['Leg Press', 'quads', 'legs'],
  ['Hack Squat', 'quads', 'legs'],
  ['Leg Extension', 'quads', 'legs'],
  ['Goblet Squat', 'quads', 'legs'],
  ['Bulgarian Split Squat', 'quads', 'legs', { aliases: ['split squat', 'bss'] }],
  ['Lunge', 'quads', 'legs', { aliases: ['walking lunge'] }],
  // Hamstrings
  ['Romanian Deadlift', 'hamstrings', 'legs', { aliases: ['rdl'] }],
  ['Lying Leg Curl', 'hamstrings', 'legs', { aliases: ['hamstring curl'] }],
  ['Seated Leg Curl', 'hamstrings', 'legs', { aliases: ['hamstring curl'] }],
  ['Good Morning', 'hamstrings', 'legs'],
  // Glutes
  ['Hip Thrust', 'glutes', 'legs', { aliases: ['barbell hip thrust'] }],
  ['Glute Bridge', 'glutes', 'legs', { bw: true }],
  ['Cable Kickback', 'glutes', 'legs', { aliases: ['glute kickback'] }],
  ['Hip Abduction', 'glutes', 'legs', { aliases: ['abductor machine'] }],
  // Calves
  ['Standing Calf Raise', 'calves', 'legs', { aliases: ['calf raise'] }],
  ['Seated Calf Raise', 'calves', 'legs', { aliases: ['calf raise'] }],
  // Abs
  ['Crunch', 'abs', 'core', { bw: true }],
  ['Cable Crunch', 'abs', 'core'],
  ['Hanging Leg Raise', 'abs', 'core', { bw: true, aliases: ['leg raise'] }],
  ['Sit-Up', 'abs', 'core', { bw: true, aliases: ['situp'] }],
  ['Russian Twist', 'abs', 'core', { bw: true }],
  ['Ab Wheel Rollout', 'abs', 'core', { bw: true, aliases: ['ab roller'] }],
  ['Decline Crunch', 'abs', 'core', { bw: true }],
  // Full body / cardio
  ['Kettlebell Swing', 'fullBody', 'other', { aliases: ['kb swing'] }],
  ['Power Clean', 'fullBody', 'other', { aliases: ['clean'] }],
  ['Thruster', 'fullBody', 'other'],
  ['Burpee', 'cardio', 'other', { bw: true }],
  ['Box Jump', 'cardio', 'other', { bw: true }],
]

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

/**
 * Built-in exercises. Ids are stable ("seed:<slug>") so every device starts with the same
 * records and sync can merge edits to them. `updatedAt: 0` means "untouched seed".
 */
export const SEED_EXERCISES: Exercise[] = ROWS.map(([name, subGroup, movement, opts], i) => ({
  id: `seed:${slug(name)}`,
  name,
  aliases: opts?.aliases ?? [],
  bodyPart: SUB_GROUP_TO_BODY_PART[subGroup],
  subGroup,
  movement,
  isBodyweight: opts?.bw ?? false,
  isFavorite: false,
  sortIndex: i,
  isCustom: false,
  updatedAt: 0,
  deleted: false,
}))
