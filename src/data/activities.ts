import type { ActivityDivision, ActivityKind, ActivityEntry, ActivityPreset, IntensityKey } from "../types";

/**
 * Real-world activities with MET values from the Compendium of Physical
 * Activities. Calories burn with body weight, so the same hour of football is
 * worth more to a 95 kg player than a 60 kg one — that is the point.
 */
export const ACTIVITIES: ActivityPreset[] = [
  // Team and field games
  { id: "football", name: "Football / soccer", kind: "field", met: 10, tip: "Match pace. Cleats, water, warm up the hamstrings." },
  { id: "football-casual", name: "Football, casual", kind: "field", met: 7 },
  { id: "basketball", name: "Basketball, game", kind: "field", met: 8 },
  { id: "basketball-shootaround", name: "Basketball, shooting around", kind: "field", met: 4.5 },
  { id: "cricket", name: "Cricket, match", kind: "field", met: 4.8, tip: "Batting and bowling. Fielding adds sprints." },
  { id: "cricket-nets", name: "Cricket, net practice", kind: "field", met: 5.5 },
  { id: "hockey", name: "Field hockey", kind: "field", met: 8 },
  { id: "rugby", name: "Rugby", kind: "field", met: 8.3 },
  { id: "baseball", name: "Baseball / softball", kind: "field", met: 5 },
  { id: "ultimate", name: "Ultimate frisbee", kind: "field", met: 8 },
  { id: "volleyball", name: "Volleyball, indoor", kind: "field", met: 6 },
  { id: "beach-volleyball", name: "Beach volleyball", kind: "field", met: 8 },

  // Racket sports
  { id: "badminton", name: "Badminton, singles", kind: "racket", met: 7 },
  { id: "badminton-social", name: "Badminton, social doubles", kind: "racket", met: 4.5 },
  { id: "tennis", name: "Tennis, singles", kind: "racket", met: 8 },
  { id: "tennis-doubles", name: "Tennis, doubles", kind: "racket", met: 6 },
  { id: "table-tennis", name: "Table tennis", kind: "racket", met: 5 },
  { id: "squash", name: "Squash", kind: "racket", met: 12, tip: "The hardest court sport per minute. Short rounds." },
  { id: "pickleball", name: "Pickleball", kind: "racket", met: 4.5 },

  // Walking, running, trails
  { id: "walk", name: "Walking, brisk", kind: "outdoor", met: 4.3 },
  { id: "dog-walk", name: "Dog walk", kind: "outdoor", met: 3 },
  { id: "run-easy", name: "Running, easy", kind: "outdoor", met: 8.3 },
  { id: "run-steady", name: "Running, steady", kind: "outdoor", met: 9.8 },
  { id: "run-intervals", name: "Running, intervals", kind: "outdoor", met: 11.5 },
  { id: "trail-run", name: "Trail running", kind: "outdoor", met: 10 },
  { id: "hike", name: "Hiking", kind: "outdoor", met: 6 },
  { id: "trek", name: "Trekking with a pack", kind: "outdoor", met: 7.8 },
  { id: "stairs", name: "Stair climbing", kind: "outdoor", met: 8.8 },
  { id: "golf-walk", name: "Golf, walking the course", kind: "outdoor", met: 4.8 },
  { id: "gardening", name: "Gardening", kind: "outdoor", met: 3.8 },
  { id: "playground", name: "Playing with kids", kind: "outdoor", met: 5 },

  // Water
  { id: "swim", name: "Swimming, laps", kind: "water", met: 5.8 },
  { id: "open-water", name: "Open-water swimming", kind: "water", met: 8.3 },
  { id: "kayak", name: "Kayaking / canoeing", kind: "water", met: 5 },
  { id: "surf", name: "Surfing", kind: "water", met: 3 },
  { id: "paddleboard", name: "Paddleboarding", kind: "water", met: 4.5 },

  // Wheels
  { id: "cycle-leisure", name: "Cycling, leisure", kind: "wheels", met: 5.8 },
  { id: "cycle-commute", name: "Cycling, commute", kind: "wheels", met: 6.8 },
  { id: "cycle-hard", name: "Cycling, hard effort", kind: "wheels", met: 10 },
  { id: "mtb", name: "Mountain biking", kind: "wheels", met: 8.5 },
  { id: "skateboard", name: "Skateboarding", kind: "wheels", met: 5 },
  { id: "rollerblade", name: "Rollerblading", kind: "wheels", met: 7 },

  // Winter
  { id: "ski", name: "Skiing, downhill", kind: "winter", met: 5.3 },
  { id: "snowboard", name: "Snowboarding", kind: "winter", met: 5.3 },
  { id: "ice-skate", name: "Ice skating", kind: "winter", met: 7 },

  // Studio and fitness
  { id: "climb", name: "Rock climbing", kind: "fitness", met: 8 },
  { id: "boulder", name: "Bouldering", kind: "fitness", met: 6 },
  { id: "dance", name: "Dance", kind: "fitness", met: 5.5 },
  { id: "aerobics", name: "Aerobics class", kind: "fitness", met: 7.3 },
  { id: "jump-rope", name: "Jump rope", kind: "fitness", met: 12.3 },
  { id: "boxing", name: "Boxing, bag work", kind: "fitness", met: 5.5 },
  { id: "martial-arts", name: "Martial arts", kind: "fitness", met: 10.3 },
  { id: "yoga", name: "Yoga", kind: "fitness", met: 2.5 },
  { id: "pilates", name: "Pilates", kind: "fitness", met: 3 },
];

export const ACTIVITY_MAP: Record<string, ActivityPreset> = Object.fromEntries(
  ACTIVITIES.map((a) => [a.id, a]),
);

export const KIND_LABEL: Record<ActivityKind, string> = {
  field: "Team & field",
  racket: "Racket",
  outdoor: "Out & about",
  water: "Water",
  wheels: "Wheels",
  winter: "Winter",
  fitness: "Studio",
};

/** Easy / steady / hard effort. Everything below is a multiplier on the MET value. */
export const INTENSITY: Record<IntensityKey, { label: string; factor: number; note: string }> = {
  easy: { label: "Easy", factor: 0.8, note: "You could hold a conversation." },
  steady: { label: "Steady", factor: 1, note: "Breathing hard but controlled." },
  hard: { label: "Hard", factor: 1.2, note: "Talking is difficult." },
};

/**
 * Calories for a bout: MET × 3.5 × kg / 200 × minutes, scaled by effort.
 * Standard ACSM formula; it overshoots for very light activity, so the result
 * is floored at a resting-ish burn and rounded to 5 kcal.
 */
export function activityKcal(met: number, kg: number, minutes: number, intensity: IntensityKey = "steady"): number {
  const metScaled = met * INTENSITY[intensity].factor;
  const perMinute = (metScaled * 3.5 * Math.max(30, kg)) / 200;
  const raw = perMinute * Math.max(0, minutes);
  return Math.max(0, Math.round(raw / 5) * 5);
}

/** MET for a stored entry, including the effort multiplier. */
export function effectiveMet(met: number, intensity: IntensityKey): number {
  return Math.round(met * INTENSITY[intensity].factor * 10) / 10;
}

export const ACTIVITY_KINDS: ActivityKind[] = ["field", "racket", "outdoor", "water", "wheels", "winter", "fitness"];

/**
 * Which Training division an activity belongs to. Gym and calisthenics work is
 * logged in the gym division, so the log only covers games, yoga and the rest:
 * field and racket sports are games, the yoga and pilates classes are yoga,
 * and walks, runs, swims, rides, winter days and other classes are "other".
 *
 * Takes either a preset (`id`) or a logged entry (`activityId` is the preset id
 * there, while `id` is the entry's own id), so a logged yoga class stays yoga
 * in the week totals, today's list and the history.
 */
export function activityDivision(
  activity: Pick<ActivityPreset, "id" | "kind"> | Pick<ActivityEntry, "activityId" | "kind">,
): ActivityDivision {
  if (activity.kind === "field" || activity.kind === "racket") return "games";
  if (activity.kind === "fitness") {
    const presetId = "activityId" in activity ? activity.activityId : activity.id;
    return presetId === "yoga" || presetId === "pilates" ? "yoga" : "other";
  }
  return "other";
}

/** Every activity preset that belongs to one Training division. */
export function activitiesForDivision(division: ActivityDivision): ActivityPreset[] {
  return ACTIVITIES.filter((a) => activityDivision(a) === division);
}

/** Most activities one person can pin. */
export const MAX_PINS = 12;

/**
 * Pinning keeps someone's usual games and other activities at the top of the
 * list. Yoga has only two presets, so pins are offered for the Games and Other
 * activity divisions only.
 */
export function canPinDivision(division: ActivityDivision): boolean {
  return division === "games" || division === "other";
}

/** Keeps only real, pin-able activity ids, in order and without duplicates. */
export function sanitizePins(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const value of raw) {
    if (typeof value !== "string" || out.includes(value)) continue;
    const preset = ACTIVITY_MAP[value];
    if (!preset || !canPinDivision(activityDivision(preset))) continue;
    out.push(value);
    if (out.length >= MAX_PINS) break;
  }
  return out;
}

/** Adds an activity to the pin list, or takes it out when it is already pinned. */
export function togglePin(pins: string[], id: string): string[] {
  if (pins.includes(id)) return pins.filter((p) => p !== id);
  return pins.length >= MAX_PINS ? pins : [...pins, id];
}

/** Pinned items first (in pin order), everything else in its original order. */
export function orderByPins<T extends { id: string }>(list: T[], pins: string[]): T[] {
  const rank = (id: string) => {
    const i = pins.indexOf(id);
    return i === -1 ? pins.length + 1 : i;
  };
  return list
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank(a.item.id) - rank(b.item.id) || a.index - b.index)
    .map((x) => x.item);
}
