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
  /** How the person eats. Saved with the profile; does not filter the food library. */
  diet: DietType;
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
  /**
   * Seconds held, for timed moves without reps (plank, yoga poses, machine
   * cardio). Timed sets store `{ reps: 0, weight: 0, seconds }`, so they add no
   * kg to volume but still count as sets. Rep-based sets leave this out.
   */
  seconds?: number;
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
  /**
   * Set when the session was started from a division other than gym. Yoga
   * flows, custom flows and sessions started from a pose save `"yoga"`, so
   * they stay in Yoga's session history and never land in the gym logbook.
   */
  division?: TrainingDivision;
}

export interface ActiveSession {
  title: string;
  startedAt: number;
  exercises: SessionExercise[];
  rest?: number;
  planId?: string;
  planDayId?: string;
  /** Set when the session belongs to Yoga rather than the gym (see `WorkoutSession`). */
  division?: TrainingDivision;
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

/**
 * A Mon–Sun week for a plan. Each slot is the index of the day to train that
 * weekday (Monday first), or null for a rest day.
 */
export type PlanWeek = (number | null)[];

/** A user-owned training plan: a split template they can start, or one built by hand. */
export interface TrainingPlan {
  id: string;
  name: string;
  split: SplitKey | null;
  days: PlanDay[];
  createdAt: number;
  /** When set (7 slots, Monday first) the plan follows the calendar week instead of rotating. */
  week?: PlanWeek;
}

export interface SplitTemplate {
  key: SplitKey;
  name: string;
  blurb: string;
  cadence: string;
  days: { label: string; templateId: string }[];
  /** Recommended Mon–Sun week (index into `days`, or null to rest). */
  week: PlanWeek;
}

export type ActivityKind = "field" | "racket" | "outdoor" | "water" | "wheels" | "winter" | "fitness";

/** Training's four divisions: gym work has its own logger, the other three log activities. */
export type TrainingDivision = "gym" | "games" | "yoga" | "other";
/** The activity-log divisions (everything except the gym). */
export type ActivityDivision = Exclude<TrainingDivision, "gym">;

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

/** A way a Clerk account can sign in. */
export type SignInMethod = "google" | "apple" | "microsoft" | "email" | "phone" | "username" | "other";

/** Clerk session details kept for display next to the account snapshot. */
export interface SyncedSession {
  id: string;
  status: string;
  lastActiveAt: number;
  expireAt: number;
}

/**
 * A snapshot of the signed-in Clerk account and its session, saved with FORM's
 * other data so the site remembers who is signed in, with which methods, and
 * since when. Clerk stays the source of truth: the account card rewrites this
 * whenever the Clerk user changes and removes it on sign out. Nothing here is
 * sent anywhere and it is not a credential.
 */
export interface SyncedAccount {
  /** Clerk user id (`user_…`). */
  userId: string;
  name: string;
  username?: string;
  email?: string;
  phone?: string;
  picture?: string;
  /** Every method linked to the account, main one first (Google, Apple, Microsoft, username, phone, email). */
  methods: SignInMethod[];
  session?: SyncedSession;
  /** When the current Clerk session started (epoch ms, 0 if unknown). */
  signedInAt: number;
}

/**
 * One saved AI Coach message. Messages are plain text kept with the rest of
 * FORM's data (last 60 per chat in the browser, last 40 per chat in the
 * backup), so the conversation survives a reload and comes back on a new device.
 */
export interface CoachMessage {
  role: "user" | "coach";
  text: string;
  /** When the message was saved (epoch ms). */
  at: number;
}

/**
 * One saved AI Coach conversation (chat history). Any number of chats and
 * messages are kept; pinned chats sort first, then the most recently updated.
 * A chat's title is taken from its first question until it is renamed (at most
 * 60 characters).
 */
export interface CoachChat {
  id: string;
  title: string;
  messages: CoachMessage[];
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AppState {
  version: 6;
  profile: Profile | null;
  onboarded: boolean;
  food: FoodEntry[];
  water: Record<string, number>;
  workouts: WorkoutSession[];
  active: ActiveSession | null;
  /** Saved training plans, newest first. */
  plans: TrainingPlan[];
  /** Outdoor games, walks, swims — anything that is not a gym session. */
  activities: ActivityEntry[];
  /** Activity ids pinned to the top of the Games and Other activity lists, in pin order. */
  pins: string[];
  /** User-built yoga sequences ("Custom flow"), newest first. Poses only — no split, no weekdays. */
  flows: CustomFlow[];
  /**
   * Winter Arc challenges ticked as tried, keyed `<season>:<challenge>` (e.g.
   * "2026–27:no-sugar-30"), with value `true`. Season-prefixed so each winter
   * starts unticked.
   */
  arcChallenges: Record<string, true>;
  /**
   * Winter Arc record kept for good, keyed by season ("2026–27"): the counts
   * each season finished with, so a season stays listed by its label even
   * after its YouTube picks are gone from the server. Counts only — never a
   * video id.
   */
  arcRecords: Record<string, ArcSeasonRecord>;
  /** AI Coach chat history (pinned first, then most recent). Plain text only; backed up as the `coachChats` field. */
  coachChats: CoachChat[];
  /** Signed-in Clerk account synced into this browser, if any. */
  account?: SyncedAccount;
}

/** One Winter Arc season's saved record: counts only, labelled by its season key (e.g. "2026–27"). */
export interface ArcSeasonRecord {
  /** Challenges completed in the season. */
  done: number;
  /** Challenges the season's list had. */
  total: number;
  /** True when the season was marked as a completed challenge. */
  complete: boolean;
  /** True when the season's list came from automatic YouTube picks (so it is not in the hand-picked data). */
  auto: boolean;
  /** Optional feedback written when a challenge was marked complete: what changed for the user. */
  feedback?: ArcFeedback[];
}

/**
 * What the user said changed after completing a Winter Arc challenge (or the
 * whole arc): picked changes plus an optional note, stored with the season's
 * record. `key` is the tick it was written for ("2026–27:pick-february-3" or
 * "2026–27:arc-complete"), never a video id.
 */
export interface ArcFeedback {
  key: string;
  changes: string[];
  note: string;
  /** When it was saved (epoch ms). */
  at: number;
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

/** A user-built yoga sequence: a named, ordered list of yoga poses with a rest between them. */
export interface CustomFlow {
  id: string;
  name: string;
  /** Seconds of rest between poses. */
  rest: number;
  /** Estimated length in minutes, from the number of poses. */
  minutes: number;
  /** Yoga pose ids in order (each pose appears once). */
  exercises: string[];
  createdAt: number;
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
