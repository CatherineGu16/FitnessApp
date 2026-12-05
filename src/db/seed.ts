import { SUB_GROUP_TO_BODY_PART } from './taxonomy'
import type { Equipment, Exercise, ExerciseKind, Movement, Muscle, SubGroup } from './types'

type SeedRow = [
  name: string,
  subGroup: SubGroup,
  movement: Movement,
  equipment: Equipment,
  target: Muscle[],
  secondary: Muscle[],
  opts?: {
    kind?: ExerciseKind
    aliases?: string[]
    /** Keeps the id of a built-in that was renamed, so logged sets stay attached. */
    id?: string
  },
]

const BW = { kind: 'bodyweight' as const }

/*
 * Built-in library: typical LA Fitness equipment (Life Fitness pin-stack machines, Hammer Strength
 * Iso-Lateral plate-loaded machines, cable stations, Smith machine) plus common free-weight,
 * kettlebell and bodyweight exercises. Combination machines are one exercise per movement.
 *
 * Naming: where a movement comes in several kinds of equipment, each version leads with its
 * equipment ("Cable Overhead Triceps Extension", "Dumbbell …", "Machine …"), except the barbell
 * classic, which keeps the usual name (Bench Press, Skull Crusher, Preacher Curl). Placard and
 * older names stay as aliases. Never change an existing id: sets reference it (a renamed
 * exercise pins its old id).
 */
// prettier-ignore
const ROWS: SeedRow[] = [
  // ---------- Chest ----------
  ['Bench Press', 'chest', 'push', 'barbell', ['pecs'], ['frontDelt', 'triceps', 'pecUpper'], { aliases: ['flat bench', 'barbell bench'] }],
  ['Incline Bench Press', 'chest', 'push', 'barbell', ['pecUpper'], ['frontDelt', 'triceps'], { aliases: ['incline barbell'] }],
  ['Decline Bench Press', 'chest', 'push', 'barbell', ['pecs'], ['triceps', 'frontDelt'], { aliases: ['decline bench'] }],
  ['Floor Press', 'chest', 'push', 'barbell', ['pecs', 'triceps'], ['frontDelt']],
  ['Dumbbell Bench Press', 'chest', 'push', 'dumbbell', ['pecs'], ['frontDelt', 'triceps', 'pecUpper'], { aliases: ['db bench'] }],
  ['Incline Dumbbell Press', 'chest', 'push', 'dumbbell', ['pecUpper'], ['frontDelt', 'triceps'], { aliases: ['incline db'] }],
  ['Dumbbell Fly', 'chest', 'push', 'dumbbell', ['pecs'], ['pecUpper', 'frontDelt'], { id: 'seed:chest-fly', aliases: ['chest fly', 'db fly', 'flye'] }],
  ['Dumbbell Pullover', 'chest', 'push', 'dumbbell', ['pecs', 'lats'], ['serratus', 'triceps', 'teresMajor'], { aliases: ['db pullover'] }],
  ['Cable Crossover', 'chest', 'push', 'cable', ['pecs'], ['pecUpper', 'frontDelt'], { aliases: ['cable fly'] }],
  ['Low-to-High Cable Fly', 'chest', 'push', 'cable', ['pecUpper'], ['frontDelt', 'pecs'], { aliases: ['low cable fly', 'upper chest fly'] }],
  ['Machine Chest Press', 'chest', 'push', 'machine', ['pecs'], ['frontDelt', 'triceps'], { id: 'seed:machine-chest-press', aliases: ['chest press', 'seated chest press'] }],
  ['Machine Incline Chest Press', 'chest', 'push', 'machine', ['pecUpper'], ['frontDelt', 'triceps'], { id: 'seed:incline-chest-press', aliases: ['incline chest press', 'incline machine press'] }],
  ['Pectoral Fly', 'chest', 'push', 'machine', ['pecs'], ['pecUpper', 'frontDelt'], { aliases: ['pec deck', 'pec fly', 'butterfly', 'pectoral fly rear deltoid'] }],
  ['Iso-Lateral Chest Press', 'chest', 'push', 'plateLoaded', ['pecs'], ['frontDelt', 'triceps'], { aliases: ['hammer strength chest press', 'plate loaded chest press'] }],
  ['Iso-Lateral Incline Press', 'chest', 'push', 'plateLoaded', ['pecUpper'], ['frontDelt', 'triceps'], { aliases: ['hammer strength incline press'] }],
  ['Iso-Lateral Decline Press', 'chest', 'push', 'plateLoaded', ['pecs'], ['triceps', 'frontDelt'], { aliases: ['hammer strength decline press'] }],
  ['Iso-Lateral Wide Chest', 'chest', 'push', 'plateLoaded', ['pecs'], ['frontDelt', 'triceps'], { aliases: ['hammer strength wide chest'] }],
  ['Smith Machine Bench Press', 'chest', 'push', 'smith', ['pecs'], ['frontDelt', 'triceps'], { aliases: ['smith bench'] }],
  ['Smith Machine Incline Press', 'chest', 'push', 'smith', ['pecUpper'], ['frontDelt', 'triceps'], { aliases: ['smith incline'] }],
  ['Push-Up', 'chest', 'push', 'bodyweight', ['pecs'], ['frontDelt', 'triceps', 'serratus', 'abs'], { ...BW, aliases: ['pushup', 'press up'] }],
  ['Incline Push-Up', 'chest', 'push', 'bodyweight', ['pecs'], ['frontDelt', 'triceps'], { ...BW, aliases: ['incline pushup'] }],
  ['Decline Push-Up', 'chest', 'push', 'bodyweight', ['pecUpper'], ['frontDelt', 'triceps', 'pecs'], { ...BW, aliases: ['decline pushup', 'feet elevated push-up'] }],
  ['Dip', 'chest', 'push', 'bodyweight', ['pecs'], ['triceps', 'frontDelt'], { ...BW, aliases: ['chest dip', 'parallel bar dip'] }],
  ['Assisted Dip', 'chest', 'push', 'machine', ['pecs'], ['triceps', 'frontDelt'], { kind: 'assisted', aliases: ['assisted chin dip', 'assist dip'] }],

  // ---------- Back ----------
  ['Deadlift', 'back', 'pull', 'barbell', ['erectors', 'gluteMax'], ['hamstrings', 'quads', 'trapsUpper', 'lats', 'forearmFlexors'], { aliases: ['conventional deadlift'] }],
  ['Sumo Deadlift', 'back', 'pull', 'barbell', ['gluteMax', 'quads'], ['adductors', 'hamstrings', 'erectors', 'trapsUpper']],
  ['Rack Pull', 'back', 'pull', 'barbell', ['erectors', 'trapsUpper'], ['gluteMax', 'hamstrings', 'lats', 'forearmFlexors'], { aliases: ['block pull'] }],
  ['Pull-Up', 'back', 'pull', 'bodyweight', ['lats'], ['biceps', 'teresMajor', 'rhomboids', 'trapsMid', 'brachialis'], { ...BW, aliases: ['pullup'] }],
  ['Assisted Pull-Up', 'back', 'pull', 'machine', ['lats'], ['biceps', 'teresMajor', 'rhomboids'], { kind: 'assisted', aliases: ['assisted pullup', 'assisted chin dip', 'band pull-up', 'machine pull-up'] }],
  ['Chin-Up', 'back', 'pull', 'bodyweight', ['lats', 'biceps'], ['teresMajor', 'rhomboids', 'brachialis'], { ...BW, aliases: ['chinup'] }],
  ['Dead Hang', 'back', 'pull', 'bodyweight', ['forearmFlexors'], ['lats', 'rotatorCuff'], { kind: 'time', aliases: ['hang', 'bar hang', 'deadhang'] }],
  ['Inverted Row', 'back', 'pull', 'bodyweight', ['trapsMid', 'rhomboids', 'lats'], ['rearDelt', 'biceps'], { ...BW, aliases: ['australian pull-up', 'body row'] }],
  ['Lat Pulldown', 'back', 'pull', 'cable', ['lats'], ['biceps', 'teresMajor', 'rhomboids', 'rearDelt'], { aliases: ['pulldown', 'wide grip pulldown'] }],
  ['Iso-Lateral Front Lat Pulldown', 'back', 'pull', 'plateLoaded', ['lats'], ['biceps', 'teresMajor', 'rhomboids'], { aliases: ['hammer strength pulldown', 'plate loaded pulldown'] }],
  ['Straight-Arm Pulldown', 'back', 'pull', 'cable', ['lats'], ['teresMajor', 'rearDelt', 'triceps'], { aliases: ['straight arm pushdown', 'lat pushdown'] }],
  ['Machine Pullover', 'back', 'pull', 'machine', ['lats'], ['pecs', 'teresMajor', 'serratus'], { id: 'seed:pullover', aliases: ['pullover', 'pullover machine'] }],
  ['Barbell Row', 'back', 'pull', 'barbell', ['lats', 'trapsMid'], ['rhomboids', 'rearDelt', 'biceps', 'erectors'], { aliases: ['bent over row', 'bb row'] }],
  ['Pendlay Row', 'back', 'pull', 'barbell', ['lats', 'trapsMid'], ['rhomboids', 'rearDelt', 'biceps', 'erectors']],
  ['Dumbbell Row', 'back', 'pull', 'dumbbell', ['lats'], ['rhomboids', 'trapsMid', 'rearDelt', 'biceps'], { aliases: ['one arm row', 'db row'] }],
  ['T-Bar Row', 'back', 'pull', 'barbell', ['lats', 'trapsMid'], ['rhomboids', 'rearDelt', 'biceps', 'erectors'], { aliases: ['landmine row'] }],
  ['Cable Seated Row', 'back', 'pull', 'cable', ['lats', 'trapsMid'], ['rhomboids', 'rearDelt', 'biceps'], { id: 'seed:seated-cable-row', aliases: ['seated cable row', 'cable row'] }],
  ['Cable Single-Arm Row', 'back', 'pull', 'cable', ['lats'], ['trapsMid', 'rhomboids', 'biceps', 'rearDelt'], { id: 'seed:single-arm-cable-row', aliases: ['single-arm cable row', 'one arm cable row'] }],
  ['Machine Seated Row', 'back', 'pull', 'machine', ['trapsMid', 'lats'], ['rhomboids', 'rearDelt', 'biceps'], { id: 'seed:seated-row', aliases: ['seated row', 'seated row machine', 'chest supported row'] }],
  ['Iso-Lateral Row', 'back', 'pull', 'plateLoaded', ['lats', 'trapsMid'], ['rhomboids', 'rearDelt', 'biceps'], { aliases: ['hammer strength row'] }],
  ['Iso-Lateral High Row', 'back', 'pull', 'plateLoaded', ['lats'], ['trapsMid', 'rhomboids', 'teresMajor', 'biceps'], { aliases: ['hammer strength high row'] }],
  ['Iso-Lateral Low Row', 'back', 'pull', 'plateLoaded', ['lats', 'trapsMid'], ['rhomboids', 'rearDelt', 'biceps'], { aliases: ['hammer strength low row'] }],
  ['45° Back Extension', 'back', 'pull', 'bodyweight', ['erectors'], ['gluteMax', 'hamstrings'], { ...BW, id: 'seed:back-extension', aliases: ['back extension', 'hyperextension', 'roman chair'] }],
  ['Machine Back Extension', 'back', 'pull', 'machine', ['erectors'], ['gluteMax', 'hamstrings'], { id: 'seed:back-extension-machine', aliases: ['back extension machine', 'lower back machine', 'abdominal back extension'] }],
  ['Superman', 'back', 'pull', 'bodyweight', ['erectors'], ['gluteMax', 'hamstrings', 'trapsMid'], BW],

  // ---------- Shoulders ----------
  ['Overhead Press', 'shoulders', 'push', 'barbell', ['frontDelt'], ['sideDelt', 'triceps', 'trapsUpper', 'pecUpper'], { aliases: ['ohp', 'military press', 'shoulder press'] }],
  ['Push Press', 'shoulders', 'push', 'barbell', ['frontDelt'], ['sideDelt', 'triceps', 'quads', 'gluteMax', 'trapsUpper']],
  ['Dumbbell Shoulder Press', 'shoulders', 'push', 'dumbbell', ['frontDelt'], ['sideDelt', 'triceps', 'trapsUpper'], { aliases: ['db shoulder press', 'seated press'] }],
  ['Arnold Press', 'shoulders', 'push', 'dumbbell', ['frontDelt'], ['sideDelt', 'triceps']],
  ['Landmine Press', 'shoulders', 'push', 'barbell', ['frontDelt', 'pecUpper'], ['triceps', 'serratus']],
  ['Machine Shoulder Press', 'shoulders', 'push', 'machine', ['frontDelt'], ['sideDelt', 'triceps'], { id: 'seed:shoulder-press', aliases: ['shoulder press', 'shoulder press machine'] }],
  ['Iso-Lateral Shoulder Press', 'shoulders', 'push', 'plateLoaded', ['frontDelt'], ['sideDelt', 'triceps'], { aliases: ['hammer strength shoulder press'] }],
  ['Smith Machine Shoulder Press', 'shoulders', 'push', 'smith', ['frontDelt'], ['sideDelt', 'triceps'], { aliases: ['smith shoulder press'] }],
  ['Pike Push-Up', 'shoulders', 'push', 'bodyweight', ['frontDelt'], ['triceps', 'trapsUpper', 'pecUpper'], { ...BW, aliases: ['pike pushup'] }],
  ['Dumbbell Lateral Raise', 'shoulders', 'push', 'dumbbell', ['sideDelt'], ['frontDelt', 'trapsUpper'], { id: 'seed:lateral-raise', aliases: ['lateral raise', 'side raise', 'side lateral'] }],
  ['Machine Lateral Raise', 'shoulders', 'push', 'machine', ['sideDelt'], ['trapsUpper'], { id: 'seed:lateral-raise-machine', aliases: ['lateral raise machine'] }],
  ['Cable Lateral Raise', 'shoulders', 'push', 'cable', ['sideDelt'], ['trapsUpper']],
  ['Dumbbell Front Raise', 'shoulders', 'push', 'dumbbell', ['frontDelt'], ['sideDelt', 'pecUpper'], { id: 'seed:front-raise', aliases: ['front raise'] }],
  ['Cable Front Raise', 'shoulders', 'push', 'cable', ['frontDelt'], ['sideDelt', 'pecUpper']],
  ['Dumbbell Rear Delt Fly', 'shoulders', 'pull', 'dumbbell', ['rearDelt'], ['trapsMid', 'rhomboids'], { id: 'seed:rear-delt-fly', aliases: ['rear delt fly', 'reverse fly', 'bent over fly'] }],
  ['Machine Rear Delt Fly', 'shoulders', 'pull', 'machine', ['rearDelt'], ['trapsMid', 'rhomboids'], { id: 'seed:rear-deltoid', aliases: ['rear deltoid', 'reverse pec deck', 'rear delt machine', 'pectoral fly rear deltoid'] }],
  ['Cable Rear Delt Fly', 'shoulders', 'pull', 'cable', ['rearDelt'], ['trapsMid', 'rhomboids'], { aliases: ['cable reverse fly'] }],
  ['Face Pull', 'shoulders', 'pull', 'cable', ['rearDelt'], ['trapsMid', 'rhomboids', 'rotatorCuff']],
  ['Upright Row', 'shoulders', 'pull', 'barbell', ['sideDelt', 'trapsUpper'], ['frontDelt', 'biceps'], { aliases: ['barbell upright row'] }],
  ['Cable Upright Row', 'shoulders', 'pull', 'cable', ['sideDelt', 'trapsUpper'], ['frontDelt', 'biceps']],
  ['Shrug', 'shoulders', 'pull', 'barbell', ['trapsUpper'], ['forearmFlexors'], { aliases: ['barbell shrug', 'traps'] }],
  ['Dumbbell Shrug', 'shoulders', 'pull', 'dumbbell', ['trapsUpper'], ['forearmFlexors'], { aliases: ['db shrug'] }],

  // ---------- Arms ----------
  ['Barbell Curl', 'arms', 'pull', 'barbell', ['biceps'], ['brachialis', 'brachioradialis'], { aliases: ['bicep curl', 'bb curl'] }],
  ['EZ-Bar Curl', 'arms', 'pull', 'barbell', ['biceps'], ['brachialis', 'brachioradialis'], { aliases: ['ez curl'] }],
  ['Dumbbell Curl', 'arms', 'pull', 'dumbbell', ['biceps'], ['brachialis', 'brachioradialis'], { aliases: ['bicep curl', 'db curl'] }],
  ['Dumbbell Hammer Curl', 'arms', 'pull', 'dumbbell', ['brachialis', 'brachioradialis'], ['biceps'], { id: 'seed:hammer-curl', aliases: ['hammer curl'] }],
  ['Cable Hammer Curl', 'arms', 'pull', 'cable', ['brachialis', 'brachioradialis'], ['biceps'], { aliases: ['rope hammer curl', 'rope curl'] }],
  ['Incline Dumbbell Curl', 'arms', 'pull', 'dumbbell', ['biceps'], ['brachialis'], { aliases: ['incline curl'] }],
  ['Concentration Curl', 'arms', 'pull', 'dumbbell', ['biceps'], ['brachialis']],
  ['Preacher Curl', 'arms', 'pull', 'barbell', ['biceps'], ['brachialis'], { aliases: ['ez-bar preacher curl', 'barbell preacher curl'] }],
  ['Dumbbell Preacher Curl', 'arms', 'pull', 'dumbbell', ['biceps'], ['brachialis'], { aliases: ['single-arm preacher curl'] }],
  ['Machine Preacher Curl', 'arms', 'pull', 'machine', ['biceps'], ['brachialis'], { aliases: ['preacher curl machine'] }],
  ['Hammer Preacher Curl', 'arms', 'pull', 'dumbbell', ['brachialis'], ['biceps', 'brachioradialis']],
  ['Cable Curl', 'arms', 'pull', 'cable', ['biceps'], ['brachialis', 'brachioradialis']],
  ['Machine Biceps Curl', 'arms', 'pull', 'machine', ['biceps'], ['brachialis'], { id: 'seed:biceps-curl', aliases: ['biceps curl', 'machine curl', 'biceps triceps machine'] }],
  ['Wrist Curl', 'arms', 'pull', 'dumbbell', ['forearmFlexors'], []],
  ['Reverse Wrist Curl', 'arms', 'pull', 'dumbbell', ['forearmExtensors'], ['brachioradialis']],
  ['Triceps Pushdown', 'arms', 'push', 'cable', ['triceps'], [], { id: 'seed:tricep-pushdown', aliases: ['tricep pushdown', 'rope pushdown', 'cable pushdown'] }],
  ['Cable Overhead Triceps Extension', 'arms', 'push', 'cable', ['triceps'], [], { id: 'seed:rope-overhead-triceps-extension', aliases: ['rope overhead triceps extension', 'cable overhead extension'] }],
  ['Dumbbell Overhead Triceps Extension', 'arms', 'push', 'dumbbell', ['triceps'], [], { id: 'seed:overhead-tricep-extension', aliases: ['overhead tricep extension', 'french press'] }],
  ['EZ-Bar Overhead Triceps Extension', 'arms', 'push', 'barbell', ['triceps'], [], { aliases: ['barbell overhead extension', 'seated french press'] }],
  ['Skull Crusher', 'arms', 'push', 'barbell', ['triceps'], [], { aliases: ['lying tricep extension', 'ez-bar skull crusher'] }],
  ['Dumbbell Skull Crusher', 'arms', 'push', 'dumbbell', ['triceps'], [], { aliases: ['dumbbell lying tricep extension'] }],
  ['Dumbbell Triceps Kickback', 'arms', 'push', 'dumbbell', ['triceps'], ['rearDelt'], { id: 'seed:triceps-kickback', aliases: ['triceps kickback', 'tricep kickback'] }],
  ['Cable Triceps Kickback', 'arms', 'push', 'cable', ['triceps'], ['rearDelt'], { aliases: ['cable tricep kickback'] }],
  ['Close-Grip Bench Press', 'arms', 'push', 'barbell', ['triceps'], ['pecs', 'frontDelt'], { aliases: ['cgbp'] }],
  ['Machine Triceps Extension', 'arms', 'push', 'machine', ['triceps'], [], { id: 'seed:triceps-extension', aliases: ['triceps extension', 'triceps machine', 'biceps triceps machine'] }],
  ['Triceps Press', 'arms', 'push', 'machine', ['triceps'], ['pecs', 'frontDelt'], { aliases: ['seated dip', 'dip machine'] }],
  ['Diamond Push-Up', 'arms', 'push', 'bodyweight', ['triceps'], ['pecs', 'frontDelt'], { ...BW, aliases: ['close grip push-up'] }],
  ['Bench Dip', 'arms', 'push', 'bodyweight', ['triceps'], ['pecs', 'frontDelt'], { ...BW, aliases: ['tricep dip'] }],

  // ---------- Quads ----------
  ['Back Squat', 'quads', 'legs', 'barbell', ['quads', 'gluteMax'], ['adductors', 'hamstrings', 'erectors'], { aliases: ['squat', 'barbell squat'] }],
  ['Front Squat', 'quads', 'legs', 'barbell', ['quads'], ['gluteMax', 'adductors', 'erectors', 'abs']],
  ['Smith Machine Squat', 'quads', 'legs', 'smith', ['quads', 'gluteMax'], ['adductors', 'hamstrings'], { aliases: ['smith squat'] }],
  ['Goblet Squat', 'quads', 'legs', 'dumbbell', ['quads', 'gluteMax'], ['adductors', 'abs'], { aliases: ['kettlebell goblet squat'] }],
  ['Bodyweight Squat', 'quads', 'legs', 'bodyweight', ['quads', 'gluteMax'], ['adductors', 'hamstrings'], { ...BW, aliases: ['air squat'] }],
  ['Jump Squat', 'quads', 'legs', 'bodyweight', ['quads', 'gluteMax'], ['gastrocnemius', 'hamstrings'], BW],
  ['Ground Base Squat', 'quads', 'legs', 'plateLoaded', ['quads', 'gluteMax'], ['hamstrings', 'adductors'], { aliases: ['hammer strength squat', 'ground base squat lunge'] }],
  ['Hack Squat', 'quads', 'legs', 'plateLoaded', ['quads'], ['gluteMax', 'adductors']],
  ['Leg Press', 'quads', 'legs', 'plateLoaded', ['quads', 'gluteMax'], ['hamstrings', 'adductors'], { aliases: ['45 degree leg press', 'sled'] }],
  ['Linear Leg Press', 'quads', 'legs', 'plateLoaded', ['quads', 'gluteMax'], ['hamstrings', 'adductors'], { aliases: ['hammer strength leg press'] }],
  ['Seated Leg Press', 'quads', 'legs', 'machine', ['quads', 'gluteMax'], ['hamstrings', 'adductors'], { aliases: ['selectorized leg press', 'leg press machine'] }],
  ['Leg Extension', 'quads', 'legs', 'machine', ['quads'], [], { aliases: ['leg extension leg curl'] }],
  ['Iso-Lateral Leg Extension', 'quads', 'legs', 'plateLoaded', ['quads'], [], { aliases: ['hammer strength leg extension'] }],
  ['Bulgarian Split Squat', 'quads', 'legs', 'bodyweight', ['quads', 'gluteMax'], ['adductors', 'hamstrings'], { ...BW, aliases: ['rear foot elevated split squat', 'bss'] }],
  ['Split Squat', 'quads', 'legs', 'bodyweight', ['quads', 'gluteMax'], ['adductors', 'hamstrings'], { ...BW, aliases: ['dumbbell split squat'] }],
  ['Smith Machine Split Squat', 'quads', 'legs', 'smith', ['quads', 'gluteMax'], ['adductors', 'hamstrings'], { aliases: ['smith lunge'] }],
  ['Lunge', 'quads', 'legs', 'bodyweight', ['quads', 'gluteMax'], ['hamstrings', 'adductors'], { ...BW, aliases: ['walking lunge', 'dumbbell lunge'] }],
  ['Reverse Lunge', 'quads', 'legs', 'bodyweight', ['gluteMax', 'quads'], ['hamstrings', 'adductors'], BW],
  ['Barbell Lunge', 'quads', 'legs', 'barbell', ['quads', 'gluteMax'], ['hamstrings', 'adductors']],
  ['Step-Up', 'quads', 'legs', 'bodyweight', ['quads', 'gluteMax'], ['hamstrings', 'adductors'], { ...BW, aliases: ['box step-up'] }],
  ['Wall Sit', 'quads', 'legs', 'bodyweight', ['quads'], ['gluteMax'], { kind: 'time' }],

  // ---------- Hamstrings ----------
  ['Romanian Deadlift', 'hamstrings', 'legs', 'barbell', ['hamstrings', 'gluteMax'], ['erectors', 'forearmFlexors'], { aliases: ['rdl'] }],
  ['Dumbbell Romanian Deadlift', 'hamstrings', 'legs', 'dumbbell', ['hamstrings', 'gluteMax'], ['erectors'], { id: 'seed:dumbbell-rdl', aliases: ['dumbbell rdl', 'db rdl'] }],
  ['Good Morning', 'hamstrings', 'legs', 'barbell', ['hamstrings'], ['gluteMax', 'erectors']],
  ['Lying Leg Curl', 'hamstrings', 'legs', 'machine', ['hamstrings'], ['gastrocnemius'], { aliases: ['prone leg curl', 'hamstring curl'] }],
  ['Seated Leg Curl', 'hamstrings', 'legs', 'machine', ['hamstrings'], ['gastrocnemius'], { aliases: ['hamstring curl', 'leg extension leg curl'] }],
  ['Nordic Hamstring Curl', 'hamstrings', 'legs', 'bodyweight', ['hamstrings'], ['gastrocnemius'], { ...BW, aliases: ['nordic curl'] }],

  // ---------- Glutes ----------
  ['Hip Thrust', 'glutes', 'legs', 'barbell', ['gluteMax'], ['hamstrings', 'quads', 'adductors'], { aliases: ['barbell hip thrust'] }],
  ['Glute Bridge', 'glutes', 'legs', 'bodyweight', ['gluteMax'], ['hamstrings'], BW],
  ['Single-Leg Glute Bridge', 'glutes', 'legs', 'bodyweight', ['gluteMax'], ['hamstrings', 'gluteMed'], BW],
  ['Cable Kickback', 'glutes', 'legs', 'cable', ['gluteMax'], ['hamstrings', 'gluteMed'], { aliases: ['glute kickback'] }],
  ['Cable Pull-Through', 'glutes', 'legs', 'cable', ['gluteMax', 'hamstrings'], ['erectors'], { aliases: ['pull through'] }],
  ['Glute Machine', 'glutes', 'legs', 'machine', ['gluteMax'], ['hamstrings'], { aliases: ['glute kickback machine', 'rear kick'] }],
  ['Hip Abductor', 'glutes', 'legs', 'machine', ['gluteMed'], ['gluteMax'], { id: 'seed:hip-abduction', aliases: ['hip abduction', 'abductor machine', 'outer thigh', 'hip abductor adductor'] }],

  // ---------- Adductors ----------
  ['Hip Adductor', 'adductors', 'legs', 'machine', ['adductors'], [], { aliases: ['hip adduction', 'adductor machine', 'inner thigh', 'hip abductor adductor'] }],

  // ---------- Calves ----------
  ['Machine Calf Raise', 'calves', 'legs', 'machine', ['gastrocnemius'], ['soleus'], { id: 'seed:standing-calf-raise', aliases: ['standing calf raise', 'calf raise'] }],
  ['Seated Calf Raise', 'calves', 'legs', 'plateLoaded', ['soleus'], ['gastrocnemius'], { aliases: ['calf raise'] }],
  ['Smith Machine Calf Raise', 'calves', 'legs', 'smith', ['gastrocnemius'], ['soleus'], { aliases: ['smith calf raise'] }],
  ['Dumbbell Calf Raise', 'calves', 'legs', 'dumbbell', ['gastrocnemius'], ['soleus']],

  // ---------- Abs ----------
  ['Crunch', 'abs', 'core', 'bodyweight', ['abs'], ['obliques'], BW],
  ['Bicycle Crunch', 'abs', 'core', 'bodyweight', ['obliques', 'abs'], ['hipFlexors'], BW],
  ['Decline Crunch', 'abs', 'core', 'bodyweight', ['abs'], ['obliques', 'hipFlexors'], BW],
  ['Sit-Up', 'abs', 'core', 'bodyweight', ['abs', 'hipFlexors'], ['obliques'], { ...BW, aliases: ['situp'] }],
  ['Decline Sit-Up', 'abs', 'core', 'bodyweight', ['abs', 'hipFlexors'], ['obliques'], BW],
  ['Cable Crunch', 'abs', 'core', 'cable', ['abs'], ['obliques']],
  ['Machine Crunch', 'abs', 'core', 'machine', ['abs'], ['obliques'], { id: 'seed:abdominal-crunch', aliases: ['abdominal crunch', 'ab machine', 'ab crunch machine', 'abdominal back extension'] }],
  ['Rotary Torso', 'abs', 'core', 'machine', ['obliques'], ['transverseAbs'], { aliases: ['torso rotation', 'oblique machine'] }],
  ['Cable Woodchop', 'abs', 'core', 'cable', ['obliques'], ['transverseAbs', 'frontDelt'], { aliases: ['wood chop'] }],
  ['Russian Twist', 'abs', 'core', 'bodyweight', ['obliques'], ['abs', 'hipFlexors'], BW],
  ['Hanging Leg Raise', 'abs', 'core', 'bodyweight', ['abs', 'hipFlexors'], ['obliques'], { ...BW, aliases: ['leg raise'] }],
  ['Hanging Knee Raise', 'abs', 'core', 'bodyweight', ['abs', 'hipFlexors'], ['obliques'], BW],
  ["Captain's Chair Knee Raise", 'abs', 'core', 'bodyweight', ['abs', 'hipFlexors'], ['obliques'], { ...BW, aliases: ['vertical knee raise', 'roman chair knee raise'] }],
  ['Lying Leg Raise', 'abs', 'core', 'bodyweight', ['abs', 'hipFlexors'], [], BW],
  ['V-Up', 'abs', 'core', 'bodyweight', ['abs', 'hipFlexors'], ['obliques'], BW],
  ['Ab Wheel Rollout', 'abs', 'core', 'bodyweight', ['abs'], ['transverseAbs', 'lats', 'obliques'], { ...BW, aliases: ['ab roller'] }],
  ['Dead Bug', 'abs', 'core', 'bodyweight', ['transverseAbs', 'abs'], ['hipFlexors'], BW],
  ['Bird Dog', 'abs', 'core', 'bodyweight', ['erectors', 'transverseAbs'], ['gluteMax'], BW],
  ['Plank', 'abs', 'core', 'bodyweight', ['transverseAbs', 'abs'], ['obliques', 'frontDelt'], { kind: 'time' }],
  ['Side Plank', 'abs', 'core', 'bodyweight', ['obliques'], ['transverseAbs', 'gluteMed'], { kind: 'time' }],
  ['Hollow Hold', 'abs', 'core', 'bodyweight', ['abs', 'transverseAbs'], ['hipFlexors'], { kind: 'time' }],

  // ---------- Full body / cardio ----------
  ['Kettlebell Swing', 'fullBody', 'other', 'kettlebell', ['gluteMax', 'hamstrings'], ['erectors', 'quads', 'frontDelt'], { aliases: ['kb swing'] }],
  ['Kettlebell Clean & Press', 'fullBody', 'other', 'kettlebell', ['frontDelt', 'gluteMax'], ['quads', 'triceps', 'trapsUpper', 'hamstrings'], { aliases: ['kb clean and press'] }],
  ['Turkish Get-Up', 'fullBody', 'other', 'kettlebell', ['abs', 'frontDelt'], ['gluteMax', 'triceps', 'obliques', 'rotatorCuff'], { aliases: ['tgu'] }],
  ['Power Clean', 'fullBody', 'other', 'barbell', ['gluteMax', 'quads', 'trapsUpper'], ['hamstrings', 'erectors', 'frontDelt'], { aliases: ['clean'] }],
  ['Thruster', 'fullBody', 'other', 'barbell', ['quads', 'frontDelt'], ['gluteMax', 'triceps', 'trapsUpper']],
  ["Farmer's Carry", 'fullBody', 'other', 'dumbbell', ['forearmFlexors', 'trapsUpper'], ['obliques', 'abs'], { kind: 'time', aliases: ['farmers walk'] }],
  ['Burpee', 'cardio', 'other', 'bodyweight', ['quads', 'pecs'], ['gluteMax', 'frontDelt', 'triceps', 'abs'], BW],
  ['Box Jump', 'cardio', 'other', 'bodyweight', ['quads', 'gluteMax'], ['gastrocnemius', 'hamstrings'], BW],
]

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

/**
 * Built-in exercises. Ids are stable ("seed:<slug>", or a pinned id for renamed ones) so every
 * device starts with the same records and sync can merge edits to them. `updatedAt: 0` means
 * "untouched seed".
 */
export const SEED_EXERCISES: Exercise[] = ROWS.map(([name, subGroup, movement, equipment, target, secondary, opts], i) => ({
  id: opts?.id ?? `seed:${slug(name)}`,
  name,
  aliases: opts?.aliases ?? [],
  bodyPart: SUB_GROUP_TO_BODY_PART[subGroup],
  subGroup,
  movement,
  kind: opts?.kind ?? 'weight',
  muscles: { target, secondary },
  equipment,
  isFavorite: false,
  sortIndex: i,
  isCustom: false,
  updatedAt: 0,
  deleted: false,
}))

export const SEED_BY_ID = new Map(SEED_EXERCISES.map((e) => [e.id, e]))
