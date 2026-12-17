import type { Exercise, ExerciseGroup, Goal, Profile, SessionTemplate } from "../types";
import { dateFromKey } from "../lib/calc";
import { MUSCLE_LABEL } from "./motion";

type Row = [
  id: string,
  name: string,
  group: Exercise["group"],
  equipment: string,
  cue: string,
  pattern: Exercise["pattern"],
  muscles: Exercise["muscles"],
  keyPoint?: string,
];

const ex = ([id, name, group, equipment, cue, pattern, muscles, keyPoint]: Row): Exercise => ({
  id,
  name,
  group,
  equipment,
  cue,
  pattern,
  muscles,
  keyPoint,
});

/**
 * The library. Every move names its motion pattern (drives the animated form
 * demo) and the muscles it works, so the demo can highlight what is training.
 */
export const EXERCISES: Exercise[] = [
  // ---- legs
  ex(["squat", "Barbell back squat", "legs", "Barbell", "Brace, sit between the hips, drive the floor away.", "squat", ["quads", "glutes", "core"], "Knees track over the toes"]),
  ex(["goblet", "Goblet squat", "legs", "Dumbbell", "Hold the bell at your chest, elbows inside knees.", "squat", ["quads", "glutes", "core"], "Elbows between the knees at the bottom"]),
  ex(["front-squat", "Front squat", "legs", "Barbell", "Elbows high, chest tall, sit straight down.", "squat", ["quads", "core"], "Keep the bar over mid-foot"]),
  ex(["hack-squat", "Hack squat", "legs", "Machine", "Feet mid-platform, control the descent.", "squat", ["quads", "glutes"], "No bouncing out of the bottom"]),
  ex(["leg-press", "Leg press", "legs", "Machine", "Knees track over toes, do not bounce the sled.", "squat", ["quads", "glutes"], "Stop before the lower back rounds"]),
  ex(["wall-sit", "Wall sit", "legs", "Bodyweight", "Thighs parallel, back flat on the wall, breathe.", "squat", ["quads", "core"], "Hold 30–60 seconds"]),
  ex(["pistol-squat", "Pistol squat", "legs", "Bodyweight", "One leg out straight, sit back slowly, keep the heel down.", "squat", ["quads", "glutes", "core"], "Use a bench height you can control"]),
  ex(["rdl", "Romanian deadlift", "legs", "Barbell", "Hinge back, keep the bar close, stop at mid-shin.", "hinge", ["hams", "glutes", "back"], "Push the hips back, not down"]),
  ex(["deadlift", "Conventional deadlift", "legs", "Barbell", "Bar over mid-foot, brace, push the floor away.", "hinge", ["glutes", "hams", "back"], "Bar stays against the legs"]),
  ex(["sumo-deadlift", "Sumo deadlift", "legs", "Barbell", "Wide stance, knees out, chest up before you pull.", "hinge", ["glutes", "quads", "back"], "Spread the floor with your feet"]),
  ex(["good-morning", "Good morning", "legs", "Barbell", "Soft knees, hinge until the torso is near parallel.", "hinge", ["hams", "glutes", "back"], "Light weight, long spine"]),
  ex(["hip-thrust", "Barbell hip thrust", "legs", "Barbell", "Chin tucked, drive through the heels, squeeze at the top.", "hinge", ["glutes", "hams"], "Ribs down at lockout"]),
  ex(["glute-bridge", "Glute bridge", "legs", "Bodyweight", "Heels close, lift the hips, hold two seconds.", "hinge", ["glutes", "hams"], "Do not arch the lower back"]),
  ex(["leg-curl", "Lying leg curl", "legs", "Machine", "Curl the heels to the glutes, lower for three seconds.", "hinge", ["hams"], "Hips stay on the pad"]),
  ex(["leg-extension", "Leg extension", "legs", "Machine", "Straighten fully, pause, control the return.", "squat", ["quads"], "No swinging the weight"]),
  ex(["nordic", "Nordic hamstring curl", "legs", "Bodyweight", "Lower as slowly as you can, catch with the hands.", "hinge", ["hams"], "Hips stay extended"]),
  ex(["lunge", "Walking lunge", "legs", "Dumbbell", "Long step, front shin vertical, push through mid-foot.", "lunge", ["quads", "glutes", "core"], "Torso stays upright"]),
  ex(["bulgarian", "Bulgarian split squat", "legs", "Dumbbell", "Rear foot on a bench, drop straight down.", "lunge", ["quads", "glutes"], "Most of the weight on the front leg"]),
  ex(["step-up", "Step-up", "legs", "Dumbbell", "Whole foot on the box, stand tall without pushing off the back leg.", "lunge", ["quads", "glutes"], "Control the way down"]),
  ex(["calf", "Standing calf raise", "legs", "Machine", "Pause at the top, full stretch at the bottom.", "calf", ["calves"], "Two seconds down"]),
  ex(["seated-calf", "Seated calf raise", "legs", "Machine", "Knees bent, slow reps, deep stretch.", "calf", ["calves"], "Let the heel drop fully"]),
  // ---- push
  ex(["bench", "Barbell bench press", "push", "Barbell", "Shoulder blades down, bar to lower chest, elbows 45°.", "push", ["chest", "triceps", "delts"], "Feet planted, no bouncing"]),
  ex(["incline-bench", "Incline barbell press", "push", "Barbell", "Bench at 30°, bar to the collarbone line.", "push", ["chest", "delts", "triceps"], "Wrists stacked over elbows"]),
  ex(["db-press", "Incline dumbbell press", "push", "Dumbbell", "Low incline, wrists stacked, control the descent.", "push", ["chest", "delts", "triceps"], "Stretch at the bottom"]),
  ex(["machine-chest-press", "Machine chest press", "push", "Machine", "Handles at chest height, press without locking hard.", "push", ["chest", "triceps"], "Keep the shoulders down"]),
  ex(["pushup", "Push-up", "push", "Bodyweight", "Ribs down, body in one line, chest to the floor.", "push", ["chest", "triceps", "core"], "Squeeze glutes throughout"]),
  ex(["decline-pushup", "Feet-elevated push-up", "push", "Bodyweight", "Feet on a box, hands under the shoulders.", "push", ["chest", "delts", "triceps"], "Upper chest does more here"]),
  ex(["diamond-pushup", "Diamond push-up", "push", "Bodyweight", "Hands together under the chest, elbows close.", "push", ["triceps", "chest"], "Elbows brush the ribs"]),
  ex(["pike-pushup", "Pike push-up", "push", "Bodyweight", "Hips high, crown of the head to the floor.", "press", ["delts", "triceps"], "Make the triangle with your arms"]),
  ex(["cable-fly", "Cable fly", "push", "Cable", "Soft elbows, bring the hands together, pause.", "push", ["chest"], "Hug a tree, do not press"]),
  ex(["pec-deck", "Pec deck", "push", "Machine", "Elbows at chest height, slow return.", "push", ["chest"], "Stretch, then squeeze"]),
  ex(["ohp", "Overhead press", "push", "Barbell", "Squeeze glutes, move head back, bar over mid-foot.", "press", ["delts", "triceps", "core"], "Ribs stay down"]),
  ex(["db-shoulder-press", "Dumbbell shoulder press", "push", "Dumbbell", "Press up and slightly in, ribs down.", "press", ["delts", "triceps"], "Do not lean back"]),
  ex(["arnold-press", "Arnold press", "push", "Dumbbell", "Start palms in, rotate out as you press.", "press", ["delts", "triceps"], "Smooth rotation, no shrug"]),
  ex(["landmine-press", "Landmine press", "push", "Barbell", "One arm, press up and forward, resist rotation.", "press", ["delts", "core"], "Hips stay square"]),
  ex(["handstand-pushup-wall", "Wall handstand push-up", "push", "Bodyweight", "Head to the floor, press through the whole hand.", "press", ["delts", "triceps"], "Brace hard before descending"]),
  ex(["dip", "Triceps dip", "push", "Bodyweight", "Slight forward lean, shoulders away from ears.", "triceps", ["triceps", "chest"], "Stop at 90° elbows"]),
  ex(["close-grip-bench", "Close-grip bench", "push", "Barbell", "Hands shoulder-width, elbows tucked.", "triceps", ["triceps", "chest"], "Bar path stays vertical"]),
  ex(["skull-crusher", "Skull crusher", "push", "Barbell", "Elbows still, lower to the forehead line.", "triceps", ["triceps"], "Upper arms do not drift"]),
  ex(["overhead-triceps", "Overhead triceps extension", "push", "Dumbbell", "Elbows close to the head, full stretch.", "triceps", ["triceps"], "Ribs down, no arch"]),
  ex(["lateral", "Lateral raise", "push", "Dumbbell", "Lead with elbows, stop at shoulder height.", "lateral", ["delts"], "Pinkies slightly up"]),
  ex(["rear-delt-fly", "Rear delt fly", "pull", "Dumbbell", "Hinge forward, sweep the arms wide.", "lateral", ["delts", "back"], "Thumbs down, soft elbows"]),
  // ---- pull
  ex(["pullup", "Pull-up", "pull", "Bodyweight", "Start from a dead hang, drive elbows to ribs.", "pull", ["lats", "biceps", "back"], "Chest to the bar"]),
  ex(["chin-up", "Chin-up", "pull", "Bodyweight", "Palms toward you, full hang, chin over the bar.", "pull", ["biceps", "lats"], "No kipping"]),
  ex(["lat-pulldown", "Lat pulldown", "pull", "Cable", "Chest tall, elbows down and back, slow return.", "pull", ["lats", "biceps"], "Bar to the collarbone"]),
  ex(["straight-arm-pulldown", "Straight-arm pulldown", "pull", "Cable", "Arms long, sweep the bar to the thighs.", "pull", ["lats"], "Feel the lats, not the arms"]),
  ex(["row", "Barbell row", "pull", "Barbell", "Hinge to 45°, pull to belly button, no yanking.", "row", ["back", "lats", "biceps"], "Torso stays still"]),
  ex(["db-row", "One-arm dumbbell row", "pull", "Dumbbell", "Long spine, pull the elbow past the ribs.", "row", ["lats", "back", "biceps"], "Do not twist the torso"]),
  ex(["t-bar-row", "T-bar row", "pull", "Barbell", "Chest up, pull to the sternum.", "row", ["back", "lats"], "Squeeze the shoulder blades"]),
  ex(["seated-cable-row", "Seated cable row", "pull", "Cable", "Tall chest, elbows to the hips, pause.", "row", ["back", "lats", "biceps"], "No rocking back"]),
  ex(["inverted-row", "Inverted row", "pull", "Bar", "Body straight, chest to the bar.", "row", ["back", "biceps", "core"], "Squeeze glutes"]),
  ex(["face-pull", "Face pull", "pull", "Cable", "Rope to forehead, thumbs back, squeeze rear delts.", "row", ["delts", "back"], "High elbows"]),
  ex(["shrug", "Barbell shrug", "pull", "Barbell", "Straight arms, lift the shoulders to the ears.", "row", ["back"], "Pause at the top"]),
  ex(["curl", "Dumbbell curl", "pull", "Dumbbell", "Elbows pinned, no swing, squeeze at the top.", "curl", ["biceps"], "Three seconds down"]),
  ex(["hammer-curl", "Hammer curl", "pull", "Dumbbell", "Palms facing each other, strict elbows.", "curl", ["biceps"], "Thumbs up the whole way"]),
  ex(["preacher-curl", "Preacher curl", "pull", "Machine", "Armpits on the pad, lower to a full stretch.", "curl", ["biceps"], "Do not bounce the bottom"]),
  ex(["cable-curl", "Cable curl", "pull", "Cable", "Constant tension, step back slightly.", "curl", ["biceps"], "Elbows stay still"]),
  ex(["band-pull-apart", "Band pull-apart", "pull", "Band", "Arms straight, pull the band to the chest.", "lateral", ["delts", "back"], "Squeeze the blades"]),
  // ---- core
  ex(["plank", "Plank", "core", "Bodyweight", "Squeeze glutes, tuck ribs, breathe through the brace.", "plank", ["core"], "Heels, hips and head in a line"]),
  ex(["side-plank", "Side plank", "core", "Bodyweight", "Stack the shoulder over the elbow, lift the hips.", "plank", ["obliques", "core"], "Do not let the hips sag"]),
  ex(["hollow-hold", "Hollow hold", "core", "Bodyweight", "Low back pressed down, arms by the ears.", "plank", ["core"], "Shorter holds, better shape"]),
  ex(["deadbug", "Dead bug", "core", "Bodyweight", "Low back glued down, reach long and slow.", "crunch", ["core"], "Exhale as you reach"]),
  ex(["bird-dog", "Bird dog", "core", "Bodyweight", "Reach opposite arm and leg, hips level.", "crunch", ["core", "back"], "Pause two seconds"]),
  ex(["leg-raise", "Hanging leg raise", "core", "Bar", "Curl the pelvis, lower slowly, no swinging.", "crunch", ["core"], "Posterior tilt at the top"]),
  ex(["cable-crunch", "Cable crunch", "core", "Cable", "Curl the ribs to the pelvis, hips still.", "crunch", ["core"], "Round the spine, do not hinge"]),
  ex(["ab-wheel", "Ab wheel rollout", "core", "Wheel", "Ribs down, roll as far as you can control.", "crunch", ["core"], "Stop before the back arches"]),
  ex(["bicycle-crunch", "Bicycle crunch", "core", "Bodyweight", "Shoulder to opposite knee, slow and controlled.", "rotate", ["obliques", "core"], "Do not yank the neck"]),
  ex(["russian-twist", "Russian twist", "core", "Bodyweight", "Rotate from the ribs, chest tall.", "rotate", ["obliques", "core"], "Feet can stay down"]),
  ex(["pallof", "Pallof press", "core", "Cable", "Resist rotation, press straight out from the chest.", "rotate", ["obliques", "core"], "Hips square to the front"]),
  ex(["mountain-climber", "Mountain climber", "core", "Bodyweight", "Hips low, drive the knees, quick feet.", "cardio", ["core", "quads"], "Shoulders over the hands"]),
  ex(["farmers-carry", "Farmer's carry", "core", "Dumbbell", "Stand tall, ribs down, walk with short steps.", "stretch", ["core", "back"], "Do not lean to one side"]),
  ex(["suitcase-carry", "Suitcase carry", "core", "Dumbbell", "One side loaded, resist the lean.", "stretch", ["obliques", "core"], "Shoulders level"]),
  // ---- cardio
  ex(["treadmill", "Treadmill intervals", "cardio", "Machine", "30 s hard, 90 s easy. Keep it repeatable, not reckless.", "cardio", ["quads", "calves", "core"], "Relaxed shoulders"]),
  ex(["incline-walk", "Incline walk", "cardio", "Machine", "10–12% incline, no holding the rails.", "cardio", ["glutes", "calves"], "Short, quick steps"]),
  ex(["bike", "Stationary bike", "cardio", "Machine", "Conversational pace, steady cadence around 85 rpm.", "cardio", ["quads", "calves"], "Knee tracks over the foot"]),
  ex(["rower", "Rowing intervals", "cardio", "Machine", "Legs, then hips, then arms. Reverse on the way back.", "cardio", ["back", "quads", "core"], "Drive with the legs first"]),
  ex(["jump-rope", "Jump rope", "cardio", "Rope", "Small hops, soft knees, relaxed shoulders.", "cardio", ["calves", "core"], "Wrists do the turning"]),
  ex(["stair-climb", "Stair climber", "cardio", "Machine", "Stand tall, full foot on each step.", "cardio", ["glutes", "quads", "calves"], "Do not lean on the rails"]),
  ex(["elliptical", "Elliptical", "cardio", "Machine", "Long stride, relaxed grip.", "cardio", ["quads", "glutes"], "Steady breathing"]),
  ex(["sprint", "Hill sprint", "cardio", "Bodyweight", "8–10 seconds hard, walk back, repeat.", "cardio", ["quads", "glutes", "core"], "Full recovery between reps"]),
  ex(["burpee", "Burpee", "cardio", "Bodyweight", "Chest to floor, stand and jump tall.", "cardio", ["quads", "chest", "core"], "Land soft"]),
  ex(["box-jump", "Box jump", "cardio", "Box", "Jump, land quietly, step down.", "cardio", ["quads", "glutes", "calves"], "Step down, never jump down"]),
  ex(["kettlebell-swing", "Kettlebell swing", "cardio", "Kettlebell", "Hinge and snap the hips, arms are ropes.", "hinge", ["glutes", "hams", "core"], "Bell floats to chest height"]),
  ex(["battle-ropes", "Battle ropes", "cardio", "Rope", "Athletic stance, quick alternating waves.", "cardio", ["delts", "core"], "Brace the trunk"]),
  ex(["swimming", "Swimming laps", "cardio", "Pool", "Easy pace, long exhale under water.", "cardio", ["back", "delts", "core"], "Rotate from the hips"]),
  ex(["walking", "Brisk walk", "cardio", "Bodyweight", "30–45 minutes, arms swinging, phone in pocket.", "cardio", ["glutes", "calves"], "The most repeatable cardio"]),
  // ---- mobility
  ex(["hip-flow", "Hip mobility flow", "mobility", "Mat", "90/90 switches, deep squat hold, pigeon. Breathe.", "stretch", ["hips", "glutes"], "Move slowly, no bouncing"]),
  ex(["thoracic", "Thoracic opener", "mobility", "Mat", "Open the chest, follow your hand, move slowly.", "stretch", ["back", "chest"], "Exhale into the rotation"]),
  ex(["hamstring", "Hamstring stretch", "mobility", "Mat", "Hinge with a flat back, hold 30–45 seconds.", "stretch", ["hams"], "Toes up, knee straight"]),
  ex(["cat-cow", "Cat–cow", "mobility", "Mat", "Move one vertebra at a time with the breath.", "stretch", ["back", "core"], "Slow and full"]),
  ex(["world-greatest", "World's greatest stretch", "mobility", "Mat", "Deep lunge, hand inside the foot, rotate up.", "stretch", ["hips", "back"], "One breath per position"]),
  ex(["couch-stretch", "Couch stretch", "mobility", "Mat", "Rear foot up, squeeze the glute, stay tall.", "stretch", ["quads", "hips"], "60–90 seconds a side"]),
  ex(["calf-stretch", "Calf stretch", "mobility", "Wall", "Back heel down, lean in, hold 45 seconds.", "stretch", ["calves"], "Toes pointing forward"]),
  ex(["shoulder-dislocate", "Shoulder pass-through", "mobility", "Band", "Wide grip, slow circles, no pinching.", "stretch", ["delts", "chest"], "Keep the ribs down"]),
  ex(["down-dog", "Downward dog", "yoga", "Mat", "Hips high, long spine, heels toward the floor.", "stretch", ["hams", "back", "calves"], "Bend the knees if needed"]),
  ex(["neck-cars", "Neck controlled rotations", "mobility", "Bodyweight", "Small, slow circles. Never force the range.", "stretch", ["delts"], "Stop if anything pinches"]),
  ex(["ankle-mobility", "Ankle dorsiflexion drill", "mobility", "Wall", "Knee to the wall over the toes, heel down.", "stretch", ["calves"], "10 slow reps a side"]),
  // ---- yoga
  ex(["yoga-mountain", "Mountain pose", "yoga", "Mat", "Feet together or hip-width, weight even, tall spine, breathe slowly.", "stretch", ["back", "core"], "Crown of the head lifts"]),
  ex(["yoga-low-lunge", "Low lunge", "yoga", "Mat", "Front knee over the ankle, hips forward, back knee on the mat.", "lunge", ["hips", "quads", "core"], "Squeeze the back glute"]),
  ex(["yoga-cobra", "Cobra pose", "yoga", "Mat", "Palms under the shoulders, press the chest up, shoulders down.", "stretch", ["back", "chest", "core"], "Elbows stay soft, not locked"]),
  ex(["yoga-warrior1", "Warrior I", "yoga", "Mat", "Front knee over the ankle, back foot at 45°, hips squared, arms up.", "lunge", ["quads", "glutes", "delts", "hips"], "Back inner thigh presses forward"]),
  ex(["yoga-warrior2", "Warrior II", "yoga", "Mat", "Front thigh parallel, arms level, gaze over the front hand.", "lunge", ["quads", "glutes", "delts"], "Front knee tracks over the second toe"]),
  ex(["yoga-triangle", "Triangle pose", "yoga", "Mat", "Wide stance, front toes forward, hinge from the hip, top arm reaches up.", "stretch", ["hams", "obliques", "hips", "delts"], "Keep both sides of the waist long"]),
  ex(["yoga-tree", "Tree pose", "yoga", "Mat", "Root the standing foot, place the other foot on the shin or thigh (never the knee), palms together.", "stretch", ["core", "hips", "calves"], "Find a fixed point to look at"]),
  ex(["yoga-bridge", "Bridge pose", "yoga", "Mat", "Heels close, lift the hips, press the feet down, roll the shoulders under.", "hinge", ["glutes", "hams", "core"], "Lift the chest, not just the hips"]),
  ex(["yoga-fold", "Seated forward fold", "yoga", "Mat", "Legs out straight, hinge from the hips, spine long before folding.", "stretch", ["hams", "calves", "back"], "Soften the knees if needed"]),
  ex(["yoga-butterfly", "Reclined butterfly", "yoga", "Mat", "Soles of the feet together, knees open wide, lie back and breathe.", "stretch", ["hips", "glutes", "back"], "Let gravity do the work"]),
  ex(["yoga-twist", "Supine twist", "yoga", "Mat", "Lie on the back, drop both knees to one side, shoulders stay down.", "rotate", ["obliques", "glutes", "back"], "Exhale as you turn"]),
  ex(["yoga-child", "Child's pose", "yoga", "Mat", "Knees wide, hips back to the heels, forehead down, arms forward.", "stretch", ["back", "lats", "hips"], "Breathe into the back"]),
];

export const EXERCISE_MAP: Record<string, Exercise> = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

export const GROUP_LABEL: Record<string, string> = {
  push: "Push",
  pull: "Pull",
  legs: "Legs",
  core: "Core",
  cardio: "Cardio",
  mobility: "Mobility",
  yoga: "Yoga",
};

export const TEMPLATES: SessionTemplate[] = [
  {
    id: "cut-a",
    title: "Full-body circuit",
    focus: "Strength + pace",
    intensity: "Moderate",
    minutes: 40,
    rest: 60,
    exercises: [
      { exerciseId: "goblet", sets: 3, reps: "12" },
      { exerciseId: "pushup", sets: 3, reps: "10–12" },
      { exerciseId: "db-row", sets: 3, reps: "12 / side" },
      { exerciseId: "rdl", sets: 3, reps: "10" },
      { exerciseId: "plank", sets: 3, reps: "40 s" },
      { exerciseId: "jump-rope", sets: 3, reps: "60 s" },
    ],
  },
  {
    id: "cut-b",
    title: "Full-body, second pass",
    focus: "Strength + pace",
    intensity: "Moderate",
    minutes: 40,
    rest: 60,
    exercises: [
      { exerciseId: "squat", sets: 3, reps: "8–10" },
      { exerciseId: "ohp", sets: 3, reps: "10" },
      { exerciseId: "lat-pulldown", sets: 3, reps: "12" },
      { exerciseId: "lunge", sets: 3, reps: "10 / side" },
      { exerciseId: "deadbug", sets: 3, reps: "10 / side" },
      { exerciseId: "bike", sets: 1, reps: "12 min" },
    ],
  },
  {
    id: "cut-cardio",
    title: "Interval engine",
    focus: "Conditioning",
    intensity: "Moderate",
    minutes: 30,
    rest: 60,
    exercises: [
      { exerciseId: "treadmill", sets: 6, reps: "2 min" },
      { exerciseId: "rower", sets: 4, reps: "500 m" },
      { exerciseId: "jump-rope", sets: 3, reps: "60 s" },
      { exerciseId: "plank", sets: 3, reps: "45 s" },
    ],
  },
  {
    id: "push-a",
    title: "Push day",
    focus: "Chest, shoulders, triceps",
    intensity: "Moderate",
    minutes: 50,
    rest: 90,
    exercises: [
      { exerciseId: "bench", sets: 4, reps: "6–8" },
      { exerciseId: "db-press", sets: 3, reps: "10" },
      { exerciseId: "ohp", sets: 3, reps: "8" },
      { exerciseId: "lateral", sets: 3, reps: "15" },
      { exerciseId: "dip", sets: 3, reps: "10–12" },
    ],
  },
  {
    id: "pull-a",
    title: "Pull day",
    focus: "Back, rear delts, biceps",
    intensity: "Moderate",
    minutes: 50,
    rest: 90,
    exercises: [
      { exerciseId: "pullup", sets: 4, reps: "6–8" },
      { exerciseId: "row", sets: 4, reps: "8" },
      { exerciseId: "lat-pulldown", sets: 3, reps: "12" },
      { exerciseId: "face-pull", sets: 3, reps: "15" },
      { exerciseId: "curl", sets: 3, reps: "12" },
    ],
  },
  {
    id: "legs-a",
    title: "Leg day",
    focus: "Quads, hamstrings, calves",
    intensity: "Hard",
    minutes: 55,
    rest: 120,
    exercises: [
      { exerciseId: "squat", sets: 4, reps: "6" },
      { exerciseId: "rdl", sets: 4, reps: "8" },
      { exerciseId: "lunge", sets: 3, reps: "10 / side" },
      { exerciseId: "leg-press", sets: 3, reps: "12" },
      { exerciseId: "calf", sets: 4, reps: "15" },
      { exerciseId: "pallof", sets: 3, reps: "12 / side" },
    ],
  },
  {
    id: "upper-strength",
    title: "Upper strength",
    focus: "Heavy push + pull",
    intensity: "Hard",
    minutes: 55,
    rest: 150,
    exercises: [
      { exerciseId: "bench", sets: 4, reps: "5" },
      { exerciseId: "row", sets: 4, reps: "6" },
      { exerciseId: "ohp", sets: 3, reps: "6" },
      { exerciseId: "pullup", sets: 3, reps: "6–8" },
      { exerciseId: "curl", sets: 3, reps: "10" },
    ],
  },
  {
    id: "lower-strength",
    title: "Lower strength",
    focus: "Squat + hinge",
    intensity: "Hard",
    minutes: 55,
    rest: 150,
    exercises: [
      { exerciseId: "squat", sets: 4, reps: "5" },
      { exerciseId: "rdl", sets: 4, reps: "6–8" },
      { exerciseId: "leg-press", sets: 3, reps: "10" },
      { exerciseId: "calf", sets: 4, reps: "12" },
      { exerciseId: "leg-raise", sets: 3, reps: "12" },
    ],
  },
  {
    id: "yoga-flow",
    title: "Sunrise yoga flow",
    focus: "Whole-body mobility",
    intensity: "Easy",
    minutes: 30,
    rest: 15,
    exercises: [
      { exerciseId: "cat-cow", sets: 2, reps: "8" },
      { exerciseId: "yoga-mountain", sets: 2, reps: "30 s" },
      { exerciseId: "down-dog", sets: 3, reps: "40 s" },
      { exerciseId: "yoga-low-lunge", sets: 2, reps: "30 s / side" },
      { exerciseId: "yoga-cobra", sets: 3, reps: "20 s" },
      { exerciseId: "yoga-warrior1", sets: 2, reps: "30 s / side" },
      { exerciseId: "yoga-warrior2", sets: 2, reps: "30 s / side" },
      { exerciseId: "yoga-triangle", sets: 2, reps: "30 s / side" },
      { exerciseId: "yoga-tree", sets: 2, reps: "30 s / side" },
      { exerciseId: "yoga-bridge", sets: 3, reps: "30 s" },
      { exerciseId: "yoga-fold", sets: 1, reps: "45 s" },
      { exerciseId: "yoga-twist", sets: 2, reps: "45 s / side" },
      { exerciseId: "yoga-child", sets: 1, reps: "60 s" },
    ],
  },
  {
    id: "yoga-wind-down",
    title: "Evening wind-down",
    focus: "Relax and unwind",
    intensity: "Easy",
    minutes: 20,
    rest: 10,
    exercises: [
      { exerciseId: "yoga-child", sets: 1, reps: "60 s" },
      { exerciseId: "cat-cow", sets: 2, reps: "8" },
      { exerciseId: "yoga-fold", sets: 1, reps: "45 s" },
      { exerciseId: "yoga-butterfly", sets: 1, reps: "60 s" },
      { exerciseId: "yoga-twist", sets: 2, reps: "45 s / side" },
      { exerciseId: "yoga-bridge", sets: 2, reps: "30 s" },
      { exerciseId: "yoga-child", sets: 1, reps: "90 s" },
    ],
  },
  {
    id: "mobility-flow",
    title: "Mobility reset",
    focus: "Recovery day",
    intensity: "Easy",
    minutes: 25,
    rest: 30,
    exercises: [
      { exerciseId: "cat-cow", sets: 2, reps: "10" },
      { exerciseId: "hip-flow", sets: 2, reps: "5 min" },
      { exerciseId: "thoracic", sets: 2, reps: "8 / side" },
      { exerciseId: "hamstring", sets: 2, reps: "45 s / side" },
      { exerciseId: "bike", sets: 1, reps: "15 min easy" },
    ],
  },
];

export const TEMPLATE_MAP: Record<string, SessionTemplate> = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));

const WEEK_PLAN: Record<Goal, Record<number, string>> = {
  lose: { 0: "yoga-flow", 1: "cut-a", 2: "cut-cardio", 3: "cut-b", 4: "mobility-flow", 5: "cut-a", 6: "cut-cardio" },
  maintain: { 0: "yoga-flow", 1: "push-a", 2: "pull-a", 3: "legs-a", 4: "mobility-flow", 5: "push-a", 6: "legs-a" },
  gain: { 0: "yoga-flow", 1: "upper-strength", 2: "lower-strength", 3: "mobility-flow", 4: "upper-strength", 5: "lower-strength", 6: "mobility-flow" },
};

export function suggestTemplate(profile: Profile, dateKey: string): SessionTemplate {
  const dow = dateFromKey(dateKey).getDay();
  return TEMPLATE_MAP[WEEK_PLAN[profile.goal][dow]] ?? TEMPLATES[0];
}

export function sessionPreview(template: SessionTemplate) {
  return template.exercises.map((item) => {
    const ex = EXERCISE_MAP[item.exerciseId];
    return { ...ex, sets: item.sets, reps: item.reps };
  });
}

/**
 * Exercise library search: group chip plus free-text query. Every word in the
 * query must appear in the move's name, equipment, group, cue or muscles, so
 * "dumbbell chest" and "chest dumbbell" both find dumbbell chest moves.
 */
export function filterExercises(list: Exercise[], group: "all" | ExerciseGroup, query: string): Exercise[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return list.filter((e) => {
    if (group !== "all" && e.group !== group) return false;
    if (!words.length) return true;
    const hay = `${e.name} ${e.equipment} ${GROUP_LABEL[e.group] ?? e.group} ${e.cue} ${e.muscles.map((m) => MUSCLE_LABEL[m] ?? m).join(" ")}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
