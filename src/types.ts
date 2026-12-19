export type Sex = "male" | "female";
export type Goal = "lose" | "maintain" | "gain";
export type Units = "metric" | "imperial";
export type ActivityKey = "sedentary" | "light" | "moderate" | "high" | "athlete";
export type MealKey = "breakfast" | "lunch" | "dinner" | "snack";
export type Tab = "today" | "nutrition" | "water" | "training" | "coach" | "profile" | "about";
export type DietType = "nonveg" | "veg" | "vegan";

export interface Profile {
  name: string;
  sex: Sex;
  /** ISO date (YYYY-MM-DD). Age is derived from this, so it ticks over on birthdays. */
  birthDate: string;
  heightCm: number;
  weightKg: number;
  activity: ActivityKey;
  goal: Goal;
  units: Units;
  /** How the person eats. Drives meal suggestions and the coach's advice. */
  diet: DietType;
  /** Length of one step in cm. Distance covered is divided by this to get steps. */
  stepLengthCm: number;
}

export interface FoodEntry {
  id: string;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  qty: number;
  serving: string;
  meal: MealKey;
  date: string; // YYYY-MM-DD
}

export interface FoodPreset {
  id: string;
  name: string;
  serving: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  tags: string[];
  /** Smallest diet that allows this food: vegan fits everyone, veg adds dairy/egg, nonveg adds meat/fish. */
  diet: DietType;
}

export interface WorkoutSet {
  reps: number;
  weight: number;
}

export interface SessionExercise {
  exerciseId: string;
  sets: WorkoutSet[];
}

export interface WorkoutSession {
  id: string;
  date: string;
  title: string;
  exercises: SessionExercise[];
  startedAt?: number;
  /** Set when the session came from a saved plan, so the plan can track its place. */
  planId?: string;
}

export interface ActiveSession {
  title: string;
  startedAt: number;
  exercises: SessionExercise[];
  rest?: number;
  planId?: string;
  planDayId?: string;
}

export type SplitKey = "ppl" | "upperlower" | "fullbody";

export interface PlanExercise {
  exerciseId: string;
  sets: number;
  reps: string;
}

export interface PlanDay {
  id: string;
  label: string;
  exercises: PlanExercise[];
}

/** A user-owned training plan: a split template they can start, or one built by hand. */
export interface TrainingPlan {
  id: string;
  name: string;
  split: SplitKey | null;
  days: PlanDay[];
  createdAt: number;
}

export interface SplitTemplate {
  key: SplitKey;
  name: string;
  blurb: string;
  cadence: string;
  days: { label: string; templateId: string }[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "coach";
  text: string;
  at: number;
  source?: "ai" | "local";
}

export interface ChatThread {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  pinned: boolean;
  messages: ChatMessage[];
}

export type ActivityKind = "field" | "racket" | "outdoor" | "water" | "wheels" | "winter" | "fitness";

/** Effort level for a logged bout of movement. */
export type IntensityKey = "easy" | "steady" | "hard";

export interface ActivityPreset {
  id: string;
  name: string;
  kind: ActivityKind;
  /** Metabolic equivalent from the Compendium of Physical Activities. */
  met: number;
  tip?: string;
}

/** How to do a move or play a game: the steps, the safety warnings and the rules. */
export interface MoveGuide {
  /** How to do it, in order. */
  instructions: string[];
  /** Who should scale, skip or stop — shown as "Warning". */
  warnings: string[];
  /** What makes a rep or session count. */
  rules: string[];
}

/** One logged bout: an outdoor game, a walk, a swim, a class. */
export interface ActivityEntry {
  id: string;
  date: string;
  activityId: string;
  name: string;
  kind: ActivityKind;
  minutes: number;
  intensity: IntensityKey;
  /** Estimated burn at the time of logging, so past entries stay stable. */
  kcal: number;
  met: number;
}

/**
 * One day of walking. Distance covered is the stored number; steps are derived
 * from it and the profile's step length, so changing step length updates the count.
 */
export interface StepEntry {
  meters: number;
  at: number;
}

export interface AppState {
  version: 6;
  profile: Profile | null;
  onboarded: boolean;
  food: FoodEntry[];
  water: Record<string, number>;
  workouts: WorkoutSession[];
  active: ActiveSession | null;
  /** Every conversation, newest first is computed on read. */
  threads: ChatThread[];
  /** Which conversation the coach tab is showing. */
  activeThread: string | null;
  /** Saved training plans, newest first. */
  plans: TrainingPlan[];
  /** Outdoor games, walks, swims — anything that is not a gym session. */
  activities: ActivityEntry[];
  /** Best known step count per day, keyed by local date. */
  steps: Record<string, StepEntry>;
  /** Winter Arc challenges the person has ticked as tried, keyed by challenge id. */
  arcChallenges?: Record<string, boolean>;
}

export type ExerciseGroup = "push" | "pull" | "legs" | "core" | "cardio" | "mobility" | "yoga";

/** Motion archetype that drives the form animation. */
export type PatternKey =
  | "squat"
  | "hinge"
  | "lunge"
  | "push"
  | "press"
  | "pull"
  | "row"
  | "curl"
  | "triceps"
  | "lateral"
  | "calf"
  | "plank"
  | "crunch"
  | "rotate"
  | "cardio"
  | "stretch";

export type MuscleKey =
  | "quads"
  | "glutes"
  | "hams"
  | "calves"
  | "chest"
  | "back"
  | "lats"
  | "delts"
  | "biceps"
  | "triceps"
  | "core"
  | "obliques"
  | "hips";

export interface Exercise {
  id: string;
  name: string;
  group: ExerciseGroup;
  equipment: string;
  cue: string;
  pattern: PatternKey;
  /** Primary working muscles, strongest first. */
  muscles: MuscleKey[];
  /** Optional short form key point shown under the animation. */
  keyPoint?: string;
}

export interface SessionTemplate {
  id: string;
  title: string;
  focus: string;
  intensity: "Easy" | "Moderate" | "Hard";
  minutes: number;
  rest: number;
  exercises: { exerciseId: string; sets: number; reps: string }[];
}

export interface DietItem {
  name: string;
  amount: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface DietMeal {
  key: MealKey;
  label: string;
  items: DietItem[];
}

export interface DietPlan {
  id: string;
  title: string;
  blurb: string;
  /** The least restrictive diet that can eat this day as written. */
  diet: DietType;
  meals: DietMeal[];
  totals: { kcal: number; protein: number; carbs: number; fat: number };
}
