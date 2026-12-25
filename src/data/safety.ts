import type { Exercise } from "../types";
import { EXERCISE_MAP } from "./exercises";
import { MUSCLE_LABEL } from "./motion";

/**
 * Safety guidance shown before a move or pose is added to a session or started.
 *
 * It has two parts, both kept in plain language:
 *  1. MOVE_BASICS — the same short warning for every move: warm up, move with
 *     control, stop on pain or uneasiness, and check with a doctor first in
 *     the situations listed.
 *  2. avoid — who should skip or check first for this particular move. Moves
 *     with a real risk of their own have a hand-written list in
 *     SAFETY_OVERRIDES; everything else gets a list built from its group and
 *     the muscles it works.
 *
 * This is general guidance for a fitness app, not medical advice. It is shown
 * in the SafetyDialog before adding or starting a move; keep it out of the
 * form-demo modal, which only shows the photo form and muscles.
 */

/** The basic warning for every exercise and yoga pose. */
export const MOVE_BASICS: string[] = [
  "Warm up for a few minutes first, and learn the form with light weight or a small range before pushing harder.",
  "Move with control and breathe. Stop at once if you feel sharp or joint pain, chest pain or tightness, dizziness, unusual breathlessness, numbness or tingling — rest, and get medical advice if it does not settle.",
  "Check with a doctor before you start if you are pregnant or recently gave birth, under 18, over 65, recovering from an injury or surgery, or have a heart, blood-pressure, joint or bone condition.",
];

/** Reused lines for the situations that apply to a whole family of moves. */
const HEART =
  "You have a heart condition, uncontrolled high blood pressure, or chest pain, dizziness or unusual breathlessness on effort — get medical clearance first.";
const PREGNANT = "You are pregnant or postpartum — check with your doctor first.";
const PREGNANT_LIFT =
  "You are pregnant or postpartum — get clearance first and avoid holding your breath against heavy loads.";
const FLAT_ON_BACK =
  "You are pregnant or have back pain lying flat — raise the bench a little or ask your doctor.";

const SQUAT: string[] = [
  "You have a knee, hip, ankle or low-back injury that is painful today.",
  "You have had a knee or hip replacement — check how deep you may go with your surgeon or physio.",
  HEART,
  PREGNANT_LIFT,
];

const DEADLIFT: string[] = [
  "You have a low-back injury, slipped disc or sciatica.",
  "You have a hamstring strain in the last few months, or had a hernia or abdominal surgery recently.",
  "You have had a hip replacement — check the hip-hinge range with your surgeon first.",
  HEART,
  PREGNANT_LIFT,
];

const LUNGE: string[] = [
  "You have a knee, hip or ankle injury that is painful today.",
  "You have had a knee or hip replacement — check the range with your surgeon or physio.",
  "You have low-back pain that flares when you step back.",
  HEART,
  PREGNANT_LIFT,
];

const BENCH: string[] = [
  "You have a shoulder, chest or elbow injury that is painful today.",
  "You have had recent shoulder, chest or elbow surgery.",
  "You have no spotter or safety arms for a heavy barbell set — use a rack with safeties, or a dumbbell or machine instead.",
  HEART,
  FLAT_ON_BACK,
];

const CHEST_PRESS: string[] = [
  "You have a shoulder, chest or elbow injury that is painful today.",
  "You have had recent shoulder, chest or elbow surgery.",
  HEART,
  FLAT_ON_BACK,
];

const PUSHUP: string[] = [
  "You have a wrist, elbow, shoulder or low-back injury that is painful today — do them on your knees or with the hands raised first.",
  "You have had recent chest or abdominal surgery.",
  PREGNANT,
  HEART,
];

const OVERHEAD: string[] = [
  "You have a shoulder impingement, rotator-cuff injury or shoulder instability.",
  "You have neck or low-back pain that flares when you reach overhead.",
  "You get dizzy when your arms go overhead.",
  HEART,
  PREGNANT_LIFT,
];

const INVERSION: string[] = [
  "You have uncontrolled high blood pressure, glaucoma, retinal problems or recent eye surgery.",
  "You have a neck or shoulder injury, or had recent neck, shoulder or eye surgery.",
  "You get dizzy or have vertigo.",
  HEART,
  PREGNANT,
];

const HANG: string[] = [
  "You have a shoulder injury or instability, or have had recent shoulder surgery.",
  "You have elbow, wrist or grip pain today.",
  "You have a hernia or have had recent abdominal surgery.",
  HEART,
];

const ROW: string[] = [
  "You have a low-back injury, slipped disc or sciatica — use a chest-supported, seated or single-arm row instead of a bent-over one.",
  "You have a shoulder, elbow or wrist injury that is painful today.",
  HEART,
];

const SHOULDER_SMALL: string[] = [
  "You have a shoulder impingement, rotator-cuff injury or shoulder instability.",
  "You feel pinching at the front of the shoulder — keep the arm below shoulder height or skip.",
];

const CORE_FLEX: string[] = [
  "You have low-back pain, a slipped disc or sciatica — repeated curling can make it worse.",
  "You have neck pain or a neck injury — keep the head supported and light.",
  "You are pregnant or postpartum — check with your doctor, especially for abdominal separation.",
  "You have osteoporosis or low bone density — avoid loaded rounding of the spine.",
];

const CARDIO_MACHINE: string[] = [
  "You have chest pain or tightness, or unusual breathlessness on effort — stop and get medical advice before using it.",
  "You have a heart condition or uncontrolled high blood pressure — get clearance and follow your doctor's pace.",
  "You have a recent knee, hip, ankle or foot injury — use a lower impact setting or skip it.",
  "You feel unsteady or dizzy — hold the rails, or choose a seated bike.",
];

const JUMP: string[] = [
  "You have a heart condition, uncontrolled high blood pressure, or chest pain or dizziness on effort — get clearance first.",
  "You have a knee, ankle, hip, shin or Achilles injury that is painful today.",
  "You have stress incontinence or pelvic-floor problems — build up slowly or see a pelvic-health physio.",
  PREGNANT,
];

const CARRY: string[] = [
  "You have a low-back injury, slipped disc or sciatica.",
  "You have a shoulder, elbow or wrist injury that is painful today.",
  "You have a hernia or have had recent abdominal surgery.",
  "You have balance problems or get dizzy — carry lighter, or skip it.",
];

/**
 * Hand-written "skip or check first" lists for moves and poses that need more
 * than the general fallback. Each bullet completes the heading
 * "Skip or check with a doctor first if…".
 */
export const SAFETY_OVERRIDES: Record<string, string[]> = {
  // ---------- legs
  squat: SQUAT,
  goblet: SQUAT,
  "front-squat": [...SQUAT, "You have wrist or shoulder pain when holding the bar across the shoulders."],
  "hack-squat": SQUAT,
  "leg-press": [
    ...SQUAT,
    "You have glaucoma, retinal problems or recent eye surgery — do not hold your breath hard against the sled.",
  ],
  "wall-sit": [
    "You have a knee, hip or ankle injury that is painful today.",
    "You have had a knee or hip replacement — check the angle with your surgeon or physio.",
    HEART,
    "You have balance problems — hold on to something or march in place instead.",
  ],
  "pistol-squat": [
    ...SQUAT,
    "You have poor balance or weak ankles — squat to a bench or hold a support first.",
  ],
  rdl: DEADLIFT,
  deadlift: DEADLIFT,
  "sumo-deadlift": DEADLIFT,
  "good-morning": [
    "You have a low-back injury, slipped disc or sciatica.",
    "You have hamstring or glute pain today.",
    HEART,
    PREGNANT_LIFT,
  ],
  "hip-thrust": [
    "You have low-back pain or a hip injury that is painful today.",
    "You have had a hip replacement — check the range with your surgeon first.",
    PREGNANT_LIFT,
  ],
  nordic: [
    "You have had a hamstring strain, tear or surgery — wait until it is fully healed and cleared.",
    "You have knee pain kneeling or patellar tendon problems.",
    "You have low-back pain when lowering.",
  ],
  lunge: LUNGE,
  bulgarian: [...LUNGE, "You have poor balance — hold a support until you feel steady."],
  "step-up": [...LUNGE, "You have poor balance or a recent ankle sprain — hold a rail and use a lower box."],

  // ---------- push
  bench: BENCH,
  "incline-bench": BENCH,
  "db-press": [
    ...CHEST_PRESS,
    "You have no spotter for heavy dumbbells — keep the weight where you can set it down safely.",
  ],
  "machine-chest-press": CHEST_PRESS,
  "cable-fly": CHEST_PRESS,
  "pec-deck": CHEST_PRESS,
  pushup: PUSHUP,
  "decline-pushup": PUSHUP,
  "diamond-pushup": [...PUSHUP, "You have elbow or wrist pain with the hands close together."],
  "pike-pushup": [
    "You have a shoulder or neck injury that is painful today.",
    "You have uncontrolled high blood pressure, glaucoma, retinal problems or recent eye surgery.",
    "You get dizzy with your head below your heart.",
    HEART,
  ],
  "handstand-pushup-wall": INVERSION,
  ohp: OVERHEAD,
  "db-shoulder-press": OVERHEAD,
  "arnold-press": [...OVERHEAD, "You have shoulder pain through the rotation — press straight instead."],
  "landmine-press": [
    "You have a shoulder or neck injury that is painful today.",
    "You have low-back pain when you brace standing.",
    HEART,
  ],
  "overhead-triceps": [
    "You have shoulder impingement, rotator-cuff injury or elbow pain that flares overhead.",
    "You have neck or low-back pain that flares when you reach overhead.",
  ],
  dip: [
    "You have a shoulder injury or instability, or have had recent shoulder surgery.",
    "You have elbow, wrist or chest pain with the arms behind you.",
    HEART,
  ],
  lateral: SHOULDER_SMALL,
  "rear-delt-fly": SHOULDER_SMALL,

  // ---------- pull
  pullup: HANG,
  "chin-up": HANG,
  "inverted-row": [...HANG, "You have low-back pain when holding a straight body line — bend the knees or use a higher bar."],
  "lat-pulldown": [
    "You have a shoulder injury or instability, or have had recent shoulder surgery.",
    "You have neck or low-back pain that flares when you reach overhead.",
    HEART,
  ],
  "straight-arm-pulldown": SHOULDER_SMALL,
  row: ROW,
  "db-row": ROW,
  "t-bar-row": ROW,
  "seated-cable-row": ROW,
  "face-pull": SHOULDER_SMALL,
  shrug: [
    "You have a neck or shoulder injury that is painful today.",
    "You have had recent neck or shoulder surgery.",
    HEART,
  ],
  "band-pull-apart": SHOULDER_SMALL,

  // ---------- core
  plank: [
    "You have a wrist, shoulder, neck or low-back injury that is painful today.",
    "You have had recent abdominal or hernia surgery.",
    PREGNANT,
    "You feel it in your lower back — drop to your knees or lift the hips a little.",
  ],
  "side-plank": [
    "You have a wrist, elbow, shoulder or low-back injury that is painful today.",
    "You have had recent shoulder or abdominal surgery.",
    PREGNANT,
  ],
  "hollow-hold": [
    "You have low-back pain, a slipped disc or sciatica.",
    "You have had recent abdominal surgery, a hernia, or abdominal separation after pregnancy.",
    "You have neck pain when lifting the shoulders.",
    PREGNANT,
  ],
  "leg-raise": [
    "You have a shoulder or grip injury, or have had recent shoulder surgery.",
    "You have low-back pain or hip-flexor pain when the legs hang.",
    "You have a hernia or have had recent abdominal surgery.",
    HEART,
  ],
  "cable-crunch": CORE_FLEX,
  "bicycle-crunch": CORE_FLEX,
  "ab-wheel": [
    "You have low-back pain, a slipped disc or sciatica.",
    "You have had recent shoulder or abdominal surgery, or have a hernia.",
    PREGNANT,
  ],
  "russian-twist": [
    "You have low-back pain, a slipped disc or sciatica.",
    "You have neck pain or a neck injury.",
    "You have osteoporosis or low bone density — avoid loaded twisting.",
    PREGNANT,
  ],
  "mountain-climber": [
    "You have a wrist, shoulder or low-back injury that is painful today.",
    HEART,
    PREGNANT,
    "You have knee or ankle pain — slow the pace or do it standing.",
  ],
  "farmers-carry": CARRY,
  "suitcase-carry": CARRY,

  // ---------- cardio
  treadmill: CARDIO_MACHINE,
  "incline-walk": CARDIO_MACHINE,
  bike: CARDIO_MACHINE,
  "stair-climb": CARDIO_MACHINE,
  elliptical: CARDIO_MACHINE,
  rower: [
    ...CARDIO_MACHINE,
    "You have low-back pain, a slipped disc or sciatica — shorten the slide and keep the spine long.",
  ],
  "jump-rope": [
    ...JUMP,
    "You have calf, shin or foot pain today.",
    "You have balance problems or vertigo.",
  ],
  "box-jump": [...JUMP, "You have balance problems or are new to jumping — start with step-ups."],
  burpee: JUMP,
  "kettlebell-swing": [
    "You have a low-back injury, slipped disc or sciatica.",
    "You have a shoulder or grip injury that is painful today.",
    HEART,
    PREGNANT_LIFT,
    "You have not learned the hip hinge yet — learn it light first.",
  ],
  sprint: [
    "You have a heart condition, uncontrolled high blood pressure or chest pain on effort — get medical clearance before sprinting.",
    "You have had a hamstring, calf, Achilles or ankle injury in the last few months.",
    "You have not exercised in a long time — build an easy walking or jogging base first.",
    PREGNANT,
  ],
  "battle-ropes": [
    "You have a shoulder, elbow or wrist injury that is painful today.",
    "You have low-back pain or a low-back injury that is painful today.",
    HEART,
    PREGNANT,
  ],
  swimming: [
    "You have a heart condition, epilepsy, poorly controlled asthma or low blood pressure — swim where someone can see you and get clearance first.",
    "You have a shoulder injury, or have had recent ear or eye surgery or infection.",
    PREGNANT,
    "You are not a confident swimmer — stay in shallow water with a buddy.",
  ],

  // ---------- mobility
  "hip-flow": [
    "You have a recent hip, knee or groin injury or surgery — after a hip replacement, check the safe range with your surgeon.",
    "You have hip impingement or a labral tear that pinches in deep squats.",
    "You have osteoporosis — avoid strong twisting.",
  ],
  hamstring: [
    "You have an acute hamstring strain or tear, or sciatica that shoots down the leg.",
    "You have had recent knee, hip or low-back surgery.",
    "You feel sharp pain, tingling or numbness — stop and do not force the stretch.",
  ],
  "couch-stretch": [
    "You have a recent quad, hip or knee injury, or have had a knee replacement.",
    "You have acute low-back pain.",
    "You feel pinching in the front of the knee — ease off and keep the range small.",
  ],
  "calf-stretch": [
    "You have a recent calf strain, Achilles tear or ankle sprain.",
    "You have had recent ankle or foot surgery.",
    "You feel numbness or tingling in the foot — ease off.",
  ],
  "shoulder-dislocate": [
    "You have had a shoulder dislocation, rotator-cuff tear or shoulder surgery.",
    "You feel pinching at the top of the shoulder — widen the grip or skip.",
  ],
  "neck-cars": [
    "You have a recent neck injury, whiplash or neck surgery.",
    "You have osteoporosis or rheumatoid arthritis in the neck.",
    "You feel dizziness, nausea or numbness into the arm — stop.",
  ],
  "cat-cow": [
    "You have had recent back, neck or abdominal surgery, or a recent injury there.",
    "You have a slipped disc, sciatica or neck pain that is angry today — move in a small, pain-free range or skip.",
    "You get dizzy when you look up — keep the head in line with the spine.",
  ],

  // ---------- yoga
  "yoga-mountain": [
    "You feel dizzy or unsteady standing still — practise near a wall or seated.",
    "You have low blood pressure or are recovering from illness — stand up slowly.",
    "You have a recent ankle, knee or hip injury that makes standing painful.",
  ],
  "yoga-low-lunge": [
    "You have a recent knee, hip or ankle injury or pain in those joints.",
    "You have had a knee replacement or knee surgery — keep the range small and check with your physio.",
    "You have knee instability or ligament damage in the back leg.",
  ],
  "yoga-cobra": [
    "You have a low-back injury, slipped or herniated disc, or had recent back surgery.",
    "You have had recent abdominal surgery, or you are pregnant.",
    "You have a neck injury or pain when lifting the head.",
  ],
  "yoga-warrior1": [
    "You have a recent knee, hip, ankle or shoulder injury.",
    "You have had a knee replacement or ligament or meniscus damage in the front leg.",
    "You have shoulder impingement or a rotator-cuff injury when lifting the arms overhead.",
    "You get dizzy or have low blood pressure on standing.",
  ],
  "yoga-warrior2": [
    "You have a recent or long-standing knee, hip or ankle injury.",
    "You have had a knee replacement, or ligament or meniscus damage in the front leg.",
    "You have a shoulder injury or pain holding the arms out.",
  ],
  "yoga-triangle": [
    "You have a hamstring tear, low-back injury or disc problem.",
    "You have had recent hip, knee or shoulder surgery.",
    "You get dizzy or have vertigo when the head lowers.",
    "You have osteoporosis or low bone density — avoid deep side bends and twisting.",
  ],
  "yoga-tree": [
    "You have a recent ankle, knee or hip injury or surgery, or poor balance.",
    "You get dizzy or have vertigo or low blood pressure.",
    "You have had a hip or knee replacement — check with your surgeon first.",
  ],
  "yoga-bridge": [
    "You have a neck or low-back injury, or have had recent neck or back surgery.",
    "You have had recent abdominal or hip surgery.",
    "You are pregnant or have raised blood pressure — ask your doctor first, and use props.",
  ],
  "yoga-fold": [
    "You have an acute hamstring or low-back strain, or a herniated disc.",
    "You have had recent hip, knee or abdominal surgery.",
    "You have osteoporosis or low bone density — keep the spine long and do not round deep.",
    "You have sciatica or nerve pain that shoots down the leg.",
  ],
  "yoga-butterfly": [
    "You have a recent hip, knee or groin injury or surgery.",
    "You have had a hip replacement — check the safe range with your surgeon.",
    "You are pregnant — keep the knees supported and do not lie flat on your back for long.",
    "You have low-back pain lying flat — place a cushion under the knees or back.",
  ],
  "yoga-twist": [
    "You have had recent back, hip, rib or abdominal surgery or injury.",
    "You have a herniated disc or sciatica that is painful today.",
    "You have osteoporosis — avoid strong twisting.",
    "You are pregnant — twist gently only, or skip it.",
  ],
  "yoga-child": [
    "You have a recent knee, ankle or hip injury or surgery.",
    "You are pregnant — keep the knees wide and check with your doctor.",
    "You get dizzy or have low blood pressure with the head down.",
  ],
  "down-dog": [
    "You have a wrist, shoulder or low-back injury, or pain in those joints today.",
    "You have glaucoma, retinal problems or have had recent eye surgery.",
    "You have uncontrolled high blood pressure.",
    "You are in late pregnancy, or you get dizzy with your head below the heart.",
  ],
};

/** A move's muscles, in plain words: "Quads, Glutes, Abs". */
function muscleNames(exercise: Exercise): string {
  const names = exercise.muscles.map((m) => MUSCLE_LABEL[m] ?? m);
  return names.length > 0 ? names.join(", ") : "the working muscles";
}

/**
 * Who should skip or check with a doctor first before this move. Uses the
 * hand-written list when there is one, otherwise builds one from the move's
 * group (stretch, cardio, or strength by default) and its muscles.
 */
export function avoidFor(exercise: Exercise | string): string[] {
  const ex = typeof exercise === "string" ? EXERCISE_MAP[exercise] : exercise;
  if (!ex) return [];
  const override = SAFETY_OVERRIDES[ex.id];
  if (override) return override;
  if (ex.pattern === "stretch" || ex.group === "mobility") {
    return [
      "You have an acute strain, sprain or recent surgery in the area being stretched — wait until it has healed.",
      "You feel sharp pain, tingling or numbness — ease off, and never force a stretch into pain.",
    ];
  }
  if (ex.group === "cardio") {
    return [
      HEART,
      "You have a recent joint, muscle or bone injury that this activity jars — choose a lower-impact option.",
      PREGNANT,
    ];
  }
  return [
    `You have a recent injury, strain or surgery in the muscles this move works (${muscleNames(ex)}), or joint pain when you move — check with a doctor or physio first.`,
    HEART,
  ];
}

/** Everything the safety dialog needs for one move. */
export function safetyFor(exercise: Exercise | string): { basics: string[]; avoid: string[] } {
  return { basics: MOVE_BASICS, avoid: avoidFor(exercise) };
}

/** True when this move has its own hand-written "skip or check first" list. */
export function hasOwnSafety(exerciseId: string): boolean {
  return Object.prototype.hasOwnProperty.call(SAFETY_OVERRIDES, exerciseId);
}
