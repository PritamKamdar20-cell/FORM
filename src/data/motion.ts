import type { MuscleKey, PatternKey } from "../types";

export interface Joints {
  head: [number, number];
  neck: [number, number];
  hip: [number, number];
  knee: [number, number];
  ankle: [number, number];
  toe: [number, number];
  elbow: [number, number];
  hand: [number, number];
  /** Second limbs, drawn faintly to give the figure depth. */
  hip2: [number, number];
  knee2: [number, number];
  ankle2: [number, number];
  elbow2: [number, number];
  hand2: [number, number];
}

type P = [number, number];
const add = (p: P, len: number, deg: number): P => {
  const r = (deg * Math.PI) / 180;
  return [p[0] + Math.sin(r) * len, p[1] + Math.cos(r) * len];
};

/**
 * Side-on stick athlete facing right. Angles are degrees from straight down;
 * positive swings the joint forward (+x). Both limbs share the pose, with the
 * second limb offset slightly for a sense of depth.
 */
function standing(o: {
  hipX: number;
  hipY: number;
  thigh: number;
  shin: number;
  torso: number;
  upper: number;
  fore: number;
  back?: [number, number];
}): Joints {
  const hip: P = [o.hipX, o.hipY];
  const neck = add(hip, 46, 180 - o.torso);
  const head = add(neck, 13, 180 - o.torso);
  const knee = add(hip, 45, o.thigh);
  const ankle = add(knee, 45, o.thigh + o.shin);
  const toe: P = [ankle[0] + 13, ankle[1]];
  const elbow = add(neck, 30, o.upper);
  const hand = add(elbow, 28, o.upper + o.fore);
  const [bx, by] = o.back ?? [-7, 3];
  return {
    head,
    neck,
    hip,
    knee,
    ankle,
    toe,
    elbow,
    hand,
    hip2: [hip[0] + bx, hip[1] + by],
    knee2: [knee[0] + bx, knee[1] + by],
    ankle2: [ankle[0] + bx, ankle[1] + by],
    elbow2: [elbow[0] - bx, elbow[1] + by],
    hand2: [hand[0] - bx, hand[1] + by],
  };
}

/** Horizontal athlete for floor work: shoulders left, feet right. */
function lying(o: {
  shoulder: P;
  hip: P;
  knee: P;
  ankle: P;
  elbow: P;
  hand: P;
  head?: P;
}): Joints {
  const neck = o.shoulder;
  const head: P = o.head ?? [neck[0] - 14, neck[1] - 8];
  return {
    head,
    neck,
    hip: o.hip,
    knee: o.knee,
    ankle: o.ankle,
    toe: [o.ankle[0] + 12, o.ankle[1]],
    elbow: o.elbow,
    hand: o.hand,
    hip2: [o.hip[0] + 2, o.hip[1] + 9],
    knee2: [o.knee[0] + 2, o.knee[1] + 9],
    ankle2: [o.ankle[0] + 2, o.ankle[1] + 9],
    elbow2: [o.elbow[0] - 3, o.elbow[1] + 8],
    hand2: [o.hand[0] - 3, o.hand[1] + 8],
  };
}

export interface PatternMotion {
  /** Keyframes, cycled with easing. Two frames read as "up / down". */
  frames: Joints[];
  /** Labels matching the frames, shown under the animation. */
  labels: string[];
  /** Seconds for one full rep. */
  duration: number;
  /** Primary muscles, in the order the highlight sweeps them. */
  muscles: MuscleKey[];
  form: string;
}

const squatTop = standing({ hipX: 96, hipY: 112, thigh: 4, shin: -3, torso: 4, upper: 12, fore: -110 });
const squatBottom = standing({ hipX: 96, hipY: 132, thigh: 48, shin: -42, torso: 26, upper: 14, fore: -128 });

const hingeTop = standing({ hipX: 96, hipY: 110, thigh: -2, shin: 2, torso: 6, upper: 6, fore: 4 });
const hingeBent = standing({ hipX: 96, hipY: 126, thigh: -8, shin: 10, torso: 62, upper: 50, fore: 6 });

const lungeFront = standing({ hipX: 96, hipY: 118, thigh: 32, shin: -46, torso: 8, upper: 8, fore: 0 });
const lungeDeep = standing({ hipX: 96, hipY: 136, thigh: 40, shin: -52, torso: 12, upper: 6, fore: 2 });

const pushTop = standing({ hipX: 92, hipY: 112, thigh: -4, shin: 4, torso: 2, upper: 84, fore: 10 });
const pushBottom = standing({ hipX: 92, hipY: 116, thigh: -4, shin: 4, torso: 4, upper: 58, fore: 46 });

const pressTop = standing({ hipX: 96, hipY: 112, thigh: 0, shin: 0, torso: 2, upper: 168, fore: 4 });
const pressBottom = standing({ hipX: 96, hipY: 112, thigh: 0, shin: 0, torso: 2, upper: 104, fore: -66 });

const pullBottom = standing({ hipX: 96, hipY: 108, thigh: -2, shin: 2, torso: 3, upper: 172, fore: 0 });
const pullTop = standing({ hipX: 96, hipY: 108, thigh: -2, shin: 2, torso: 3, upper: 176, fore: -86 });

const rowStart = standing({ hipX: 96, hipY: 124, thigh: -6, shin: 8, torso: 48, upper: 176, fore: 6 });
const rowEnd = standing({ hipX: 96, hipY: 124, thigh: -6, shin: 8, torso: 48, upper: 176, fore: -54 });

const curlStart = standing({ hipX: 96, hipY: 112, thigh: 0, shin: 0, torso: 2, upper: 4, fore: 0 });
const curlEnd = standing({ hipX: 96, hipY: 112, thigh: 0, shin: 0, torso: 2, upper: 4, fore: -128 });

const triStart = standing({ hipX: 96, hipY: 112, thigh: 0, shin: 0, torso: 4, upper: 166, fore: 8 });
const triEnd = standing({ hipX: 96, hipY: 112, thigh: 0, shin: 0, torso: 4, upper: 166, fore: -84 });

const latStart = standing({ hipX: 96, hipY: 112, thigh: 0, shin: 0, torso: 2, upper: 12, fore: -6 });
const latEnd = standing({ hipX: 96, hipY: 112, thigh: 0, shin: 0, torso: 2, upper: 92, fore: -4 });

const calfStart = standing({ hipX: 96, hipY: 110, thigh: 0, shin: 0, torso: 2, upper: 6, fore: 0 });
const calfEnd = standing({ hipX: 96, hipY: 100, thigh: 0, shin: 0, torso: 2, upper: 6, fore: 0 });

const plankHigh = lying({
  shoulder: [72, 138],
  head: [48, 130],
  hip: [112, 140],
  knee: [150, 142],
  ankle: [184, 150],
  elbow: [72, 168],
  hand: [94, 190],
});
const plankLow = lying({
  shoulder: [74, 150],
  head: [50, 142],
  hip: [112, 146],
  knee: [150, 146],
  ankle: [184, 152],
  elbow: [74, 174],
  hand: [96, 192],
});

const crunchFlat = lying({
  shoulder: [78, 168],
  head: [58, 164],
  hip: [116, 176],
  knee: [150, 150],
  ankle: [172, 186],
  elbow: [74, 176],
  hand: [66, 160],
});
const crunchUp = lying({
  shoulder: [86, 146],
  head: [64, 140],
  hip: [116, 176],
  knee: [150, 148],
  ankle: [172, 186],
  elbow: [82, 158],
  hand: [72, 144],
});

const rotateLeft = standing({ hipX: 96, hipY: 114, thigh: 6, shin: -4, torso: 8, upper: 70, fore: -40 });
const rotateRight = standing({ hipX: 96, hipY: 114, thigh: 6, shin: -4, torso: 8, upper: 120, fore: -70 });

const cardioA = standing({ hipX: 94, hipY: 108, thigh: 26, shin: -22, torso: 8, upper: 40, fore: -70 });
const cardioB = standing({ hipX: 94, hipY: 108, thigh: -26, shin: 18, torso: 8, upper: 130, fore: -80 });

const stretchA = standing({ hipX: 96, hipY: 116, thigh: 10, shin: -8, torso: 10, upper: 150, fore: -40 });
const stretchB = standing({ hipX: 96, hipY: 122, thigh: 18, shin: -14, torso: 20, upper: 168, fore: -50 });

export const MOTION: Record<PatternKey, PatternMotion> = {
  squat: {
    frames: [squatTop, squatBottom],
    labels: ["Stand tall", "Sit down and drive up"],
    duration: 2.8,
    muscles: ["quads", "glutes", "core"],
    form: "Feet shoulder-width, whole foot planted. Break at the hips and knees together, chest proud, knees tracking over the toes. Drive the floor away.",
  },
  hinge: {
    frames: [hingeTop, hingeBent],
    labels: ["Tall hips", "Hips back, flat back"],
    duration: 3,
    muscles: ["hams", "glutes", "back"],
    form: "Soften the knees, then push the hips back rather than bending forward. Bar or hands stay close to the legs, spine long, stop where the hamstrings tighten.",
  },
  lunge: {
    frames: [lungeFront, lungeDeep],
    labels: ["Split stance", "Drop straight down"],
    duration: 3,
    muscles: ["quads", "glutes"],
    form: "Front shin close to vertical, back knee drops toward the floor, torso upright. Push through the front mid-foot to stand.",
  },
  push: {
    frames: [pushTop, pushBottom],
    labels: ["Locked out", "Elbows to 45°"],
    duration: 2.6,
    muscles: ["chest", "triceps", "delts"],
    form: "Shoulder blades back and down, ribs stacked over the hips. Lower under control until the hands are level with the chest, then press without shrugging.",
  },
  press: {
    frames: [pressBottom, pressTop],
    labels: ["At the shoulders", "Overhead"],
    duration: 2.8,
    muscles: ["delts", "triceps", "core"],
    form: "Glutes and abs tight so the ribs stay down. Move the head slightly back, press straight up, finish with the weight over mid-foot.",
  },
  pull: {
    frames: [pullBottom, pullTop],
    labels: ["Dead hang", "Elbows to ribs"],
    duration: 3,
    muscles: ["lats", "biceps", "back"],
    form: "Start from a full hang with the shoulders active. Drive the elbows down and back, lift the chest to the bar, lower slowly without swinging.",
  },
  row: {
    frames: [rowStart, rowEnd],
    labels: ["Long arms", "Elbow past the ribs"],
    duration: 2.6,
    muscles: ["back", "lats", "biceps"],
    form: "Hinge to about 45° and hold the torso still. Pull the elbow toward the hip, squeeze the shoulder blade, then let the arm lengthen.",
  },
  curl: {
    frames: [curlStart, curlEnd],
    labels: ["Arms long", "Squeeze"],
    duration: 2.4,
    muscles: ["biceps"],
    form: "Elbows pinned to the ribs, wrists neutral. Curl without swinging the torso, squeeze at the top, lower for two to three seconds.",
  },
  triceps: {
    frames: [triStart, triEnd],
    labels: ["Stretched", "Straight arms"],
    duration: 2.4,
    muscles: ["triceps"],
    form: "Upper arms stay still and close to the head or ribs. Only the elbow bends; finish with the arm straight and the ribs down.",
  },
  lateral: {
    frames: [latStart, latEnd],
    labels: ["At the sides", "Shoulder height"],
    duration: 2.6,
    muscles: ["delts", "back"],
    form: "Soft elbows, lead with the elbows rather than the hands. Stop at shoulder height, no shrugging, lower slowly.",
  },
  calf: {
    frames: [calfStart, calfEnd],
    labels: ["Full stretch", "High on the toes"],
    duration: 2,
    muscles: ["calves"],
    form: "Drop the heel for a full stretch, then rise as high as you can and pause for a second. Keep the knees straight for the standing version.",
  },
  plank: {
    frames: [plankHigh, plankLow],
    labels: ["Long line", "Hold, breathe"],
    duration: 3.2,
    muscles: ["core", "obliques"],
    form: "Elbows under the shoulders, heels hips and head in one line. Squeeze the glutes and tuck the ribs; breathing never stops.",
  },
  crunch: {
    frames: [crunchFlat, crunchUp],
    labels: ["Back flat", "Curl the ribs"],
    duration: 2.6,
    muscles: ["core"],
    form: "Press the lower back into the floor. Curl the ribs toward the pelvis rather than pulling with the neck, and exhale as you lift.",
  },
  rotate: {
    frames: [rotateLeft, rotateRight],
    labels: ["Rotate left", "Rotate right"],
    duration: 3,
    muscles: ["obliques", "core"],
    form: "Rotate from the ribcage with the hips square and the chest tall. Slow, controlled turns; no throwing the weight.",
  },
  cardio: {
    frames: [cardioA, cardioB],
    labels: ["Stride", "Switch"],
    duration: 1.2,
    muscles: ["quads", "calves", "core"],
    form: "Tall posture, relaxed shoulders, quick light steps. Land under the hips rather than reaching forward.",
  },
  stretch: {
    frames: [stretchA, stretchB],
    labels: ["Set up", "Sink into it"],
    duration: 4,
    muscles: ["hips", "hams"],
    form: "Move slowly into the end range and breathe out. A stretch should pull, never pinch; back off if it does.",
  },
};

export const MUSCLE_LABEL: Record<MuscleKey, string> = {
  quads: "Quads",
  glutes: "Glutes",
  hams: "Hamstrings",
  calves: "Calves",
  chest: "Chest",
  back: "Upper back",
  lats: "Lats",
  delts: "Shoulders",
  biceps: "Biceps",
  triceps: "Triceps",
  core: "Abs",
  obliques: "Obliques",
  hips: "Hip flexors",
};

/** Where each muscle sits on the front-view body map (viewBox 120x200). */
export const MUSCLE_SPOTS: Record<MuscleKey, { cx: number; cy: number; rx: number; ry: number }[]> = {
  chest: [
    { cx: 51, cy: 63, rx: 11, ry: 8 },
    { cx: 69, cy: 63, rx: 11, ry: 8 },
  ],
  core: [{ cx: 60, cy: 88, rx: 12, ry: 15 }],
  obliques: [
    { cx: 45, cy: 88, rx: 6, ry: 13 },
    { cx: 75, cy: 88, rx: 6, ry: 13 },
  ],
  delts: [
    { cx: 37, cy: 52, rx: 7, ry: 7 },
    { cx: 83, cy: 52, rx: 7, ry: 7 },
  ],
  biceps: [
    { cx: 32, cy: 72, rx: 5, ry: 10 },
    { cx: 88, cy: 72, rx: 5, ry: 10 },
  ],
  triceps: [
    { cx: 28, cy: 74, rx: 4.5, ry: 10 },
    { cx: 92, cy: 74, rx: 4.5, ry: 10 },
  ],
  lats: [
    { cx: 42, cy: 74, rx: 7, ry: 13 },
    { cx: 78, cy: 74, rx: 7, ry: 13 },
  ],
  back: [
    { cx: 60, cy: 64, rx: 12, ry: 9 },
    { cx: 60, cy: 78, rx: 8, ry: 6 },
  ],
  quads: [
    { cx: 52, cy: 128, rx: 8, ry: 18 },
    { cx: 68, cy: 128, rx: 8, ry: 18 },
  ],
  hams: [
    { cx: 52, cy: 136, rx: 7, ry: 20 },
    { cx: 68, cy: 136, rx: 7, ry: 20 },
  ],
  glutes: [{ cx: 60, cy: 112, rx: 14, ry: 9 }],
  calves: [
    { cx: 52, cy: 170, rx: 6, ry: 12 },
    { cx: 68, cy: 170, rx: 6, ry: 12 },
  ],
  hips: [{ cx: 60, cy: 103, rx: 15, ry: 7 }],
};

/** Ease between two keyframes: settle at each end so the form reads. */
export function blend(a: Joints, b: Joints, t: number): Joints {
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const lerp = (p: P, q: P): P => [p[0] + (q[0] - p[0]) * eased, p[1] + (q[1] - p[1]) * eased];
  return {
    head: lerp(a.head, b.head),
    neck: lerp(a.neck, b.neck),
    hip: lerp(a.hip, b.hip),
    knee: lerp(a.knee, b.knee),
    ankle: lerp(a.ankle, b.ankle),
    toe: lerp(a.toe, b.toe),
    elbow: lerp(a.elbow, b.elbow),
    hand: lerp(a.hand, b.hand),
    hip2: lerp(a.hip2, b.hip2),
    knee2: lerp(a.knee2, b.knee2),
    ankle2: lerp(a.ankle2, b.ankle2),
    elbow2: lerp(a.elbow2, b.elbow2),
    hand2: lerp(a.hand2, b.hand2),
  };
}
