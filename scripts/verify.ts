import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { join } from "node:path";
import type { ActivityDivision, ActivityEntry, ActivityKind, AppState, MuscleKey, Profile, TrainingPlan, WorkoutSession } from "../src/types";
import {
  GOALS,
  bmi,
  bmiBand,
  bmr,
  calorieTarget,
  dayKey,
  healthyWeightRange,
  isTimedSet,
  lastNDays,
  macros,
  pct,
  setLabel,
  setSummary,
  streakOf,
  sumActivity,
  tdee,
  totalSets,
  volumeOf,
  waterTarget,
} from "../src/lib/calc";
import { FOODS } from "../src/data/foods";
import { EXERCISES, EXERCISE_MAP, TEMPLATES, TEMPLATE_MAP, filterExercises } from "../src/data/exercises";
import { SPLITS, WEEKDAYS, planFromSplit, planToday, suggestWeek, validWeek } from "../src/data/plans";
import { emptyState, normalizeState, sanitizeAccount } from "../src/lib/store";
import { ActivityLog } from "../src/components/ActivityLog";
import { ActivityHistoryBody, ActivityHistoryPreview } from "../src/components/ActivityHistory";
import { ACTIVITY_HISTORY_EMPTY, ACTIVITY_HISTORY_TITLE, activityDateText, activityMonthKey, activityMonthLabel, groupActivitiesByMonth, sortActivities } from "../src/lib/activityHistory";
import { AccountCard } from "../src/components/AccountCard";
import { ConfirmProvider } from "../src/lib/confirm";
import {
  SOCIAL_PROVIDERS,
  accountProfileMeta,
  accountProfilePatch,
  buildAccountSnapshot,
  isClerkPublishableKey,
  splitAccountName,
  type AccountProfile,
} from "../src/lib/clerk";
import { BACK_KEYS, BACK_REGIONS, FIGURE_VIEWS, FRONT_KEYS, FRONT_REGIONS, regionsFor } from "../src/data/figure";
import { FLOW_REST, FLOW_RESTS, MAX_FLOW_POSES, MAX_FLOWS, YOGA_POSES, flowMinutes, flowToTemplate, isFlowPose, moveFlowPose, sanitizeFlowPoses, sanitizeFlows } from "../src/data/flows";
import { MAX_HOLD, MIN_HOLD, TIMED_SECONDS, clampHold, clockText, durationText, holdSeconds, holdStep, isTimedExercise, timedExerciseIds } from "../src/data/timed";
import { MOVE_BASICS, SAFETY_OVERRIDES, avoidFor, hasOwnSafety, safetyFor } from "../src/data/safety";
import { ACTIVITIES, ACTIVITY_KINDS, MAX_PINS, activitiesForDivision, activityDivision, activityKcal, canPinDivision, effectiveMet, orderByPins, sanitizePins, togglePin } from "../src/data/activities";
import { WINTER_ARC_EDITIONS, WINTER_ARC_MONTHS, YOUTUBE_ID, arcChallengeKey, arcCompleteKey, arcChallengeKeys, arcPickKey, isArcPickTickKey, arcDateKey, arcDaysBetween, challengeSearchUrl, challengeUrl, challengesForMonth, latestWinterArcEdition, arcSeasonKeyOk, arcFeedbackExpiry, arcFeedbackLive, ARC_RECORD_MAX, ARC_FEEDBACK_CHANGES, ARC_FEEDBACK_NOTE_MAX, ARC_FEEDBACK_MAX, sanitizeArcFeedback, sanitizeArcChallenges, sanitizeArcRecords, winterArcEdition, winterArcCompleteOpen, winterArcEditionFor, winterArcKey, winterArcSeasonStarting, winterArcStatus } from "../src/data/winterArc";
import { addArcFeedback, arcFeedbackLabel, arcRecordFor, arcReviewBoard, arcReviews, arcSeasonTally, setArcComplete, toggleArcChallenge, withArcRecord, winterArcRecord, winterArcView } from "../src/lib/winterArc";
import { censorWords, hasBadWord, isPositiveFeedback } from "../src/lib/reviews";
import { fetchArcPicks, picksCount, sanitizeArcPicks, type WinterArcPicks } from "../src/lib/arcPicks";
import { WinterArcCard } from "../src/components/WinterArcCard";
import { WinterRecordCard } from "../src/components/WinterRecordCard";
import { ArcFeedbackDialog } from "../src/components/ArcFeedbackDialog";
import { LogbookBody, SessionLogbook, groupSessionsByMonth, sessionMonthKey, sessionMonthLabel } from "../src/components/SessionLogbook";
import { isYogaSession, sortSessions, splitSessionHistory } from "../src/lib/sessions";
import { backupData } from "../src/lib/backup";
import { MOTION, MUSCLE_SPOTS } from "../src/data/motion";
import { COMMONS_PHOTOS, DB_PHOTOS, EXTRA_PHOTOS, FREE_EXERCISE_DB_BASE, mediaFor } from "../src/data/formMedia";
import { ageHint, ageOf, ageOn, birthDateFromAge, parseBirthDate } from "../src/lib/age";
import { CONTACTS, EMAIL_CONTACT, INSTAGRAM, MAKER, SOCIAL_CONTACTS, YOUTUBE } from "../src/data/about";
import { AD_FRAME_PATH, AD_SIZE, AD_TABS, adFrameSrc, isAdZoneKey } from "../src/lib/ads";
import { About } from "../src/pages/About";
import type { PageAPI } from "../src/lib/pageTypes";

const results: { name: string; pass: boolean; detail: string }[] = [];
// `pass` is normally a boolean; a few checks pass a function so a crash inside it is reported as a failure, not thrown.
const check = (name: string, pass: boolean | (() => boolean), detail = "") =>
  results.push({ name, pass: typeof pass === "function" ? pass() : pass, detail });

const base: Profile = {
  name: "Test Athlete",
  sex: "male",
  birthDate: "1996-01-15",
  heightCm: 180,
  weightKg: 80,
  activity: "moderate",
  goal: "maintain",
  units: "metric",
  diet: "nonveg",
};

const profile: Profile = { ...base };

// BMI
const b = bmi(80, 180);
check("BMI 80kg/180cm ≈ 24.7", Math.abs(b - 24.69) < 0.05, b.toFixed(2));
check("BMI band healthy at 24.7", bmiBand(b).label === "Healthy", bmiBand(b).label);
check("BMI band underweight at 17", bmiBand(bmi(55, 180)).label === "Underweight");
check("BMI band obese at 32", bmiBand(bmi(104, 180)).label === "Obese");
check("BMI handles zero height", bmi(80, 0) === 0);

// Energy
const maint = tdee(profile);
const basal = bmr(profile);
check("BMR below TDEE", basal < maint, `${basal} < ${maint}`);
check("TDEE matches BMR × 1.55", Math.round(basal * 1.55) === maint, `${maint}`);
check("Maintain target equals TDEE (rounded to 10)", Math.abs(calorieTarget(profile) - maint) <= 5, `${calorieTarget(profile)} vs ${maint}`);
const cut = calorieTarget({ ...profile, goal: "lose" });
const bulk = calorieTarget({ ...profile, goal: "gain" });
check("Lose target is a deficit", cut < maint, `${cut} < ${maint}`);
check("Gain target is a surplus", bulk > maint, `${bulk} > ${maint}`);
check("Deficit is 400 (±10 rounding)", Math.abs(maint - cut - 400) <= 10, `${maint - cut}`);
check("Deficit never dips below 1500 for men", calorieTarget({ ...profile, weightKg: 40, heightCm: 150, age: 80, activity: "sedentary", goal: "lose" }) >= 1500);
check("Female floor is 1200", calorieTarget({ ...profile, sex: "female", weightKg: 40, heightCm: 145, age: 80, activity: "sedentary", goal: "lose" }) >= 1200);

// Macros
let worstMacroGap = 0;
for (const goal of Object.keys(GOALS) as (keyof typeof GOALS)[]) {
  const p = { ...profile, goal };
  const m = macros(p);
  const kcal = m.protein * 4 + m.carbs * 4 + m.fat * 9;
  worstMacroGap = Math.max(worstMacroGap, Math.abs(kcal - m.kcal));
  check(`Macros add up for ${goal}`, Math.abs(kcal - m.kcal) <= 15, `${Math.round(kcal)} vs ${m.kcal}`);
  check(`Protein reasonable for ${goal}`, m.protein >= p.weightKg * 1.6 && m.protein <= p.weightKg * 2.1, `${m.protein}g`);
  check(`No negative carbs for ${goal}`, m.carbs > 0, `${m.carbs}g`);
}
check("Macro energy gap under 15 kcal", worstMacroGap <= 15, `${worstMacroGap.toFixed(1)} kcal`);

// Water and healthy range
const w = waterTarget(profile);
check("Water target is a multiple of 50ml", w % 50 === 0, `${w}ml`);
check("Water target above 35ml/kg", w >= 80 * 35, `${w}ml`);
check("Healthy range contains 80kg at 180cm", healthyWeightRange(180).min <= 80 && healthyWeightRange(180).max >= 80, JSON.stringify(healthyWeightRange(180)));

// Food library integrity
const badFood = FOODS.filter((f) => f.kcal <= 0 || f.protein < 0 || f.carbs < 0 || f.fat < 0);
check("All foods have sanepositive values", badFood.length === 0, badFood.map((f) => f.name).join(", "));
const skewed = FOODS.filter((f) => {
  const est = f.protein * 4 + f.carbs * 4 + f.fat * 9;
  return Math.abs(est - f.kcal) > Math.max(30, f.kcal * 0.3);
});
check("Food macros roughly match calories", skewed.length === 0, skewed.map((f) => `${f.name} ${f.kcal}/${Math.round(f.protein * 4 + f.carbs * 4 + f.fat * 9)}`).join("; "));
const duplicateIds = FOODS.length - new Set(FOODS.map((f) => f.id)).size;
check("Food ids unique", duplicateIds === 0, `${duplicateIds} duplicates`);
check("Food library has at least 35 items", FOODS.length >= 35, `${FOODS.length}`);

// Diet suggestions: the meal-plan templates and their picker are gone.
check("Food data exports only the library and its filters", (() => {
  const src = readFileSync("src/data/foods.ts", "utf8");
  const exports = [...src.matchAll(/export (?:const|function|interface|type) (\w+)/g)].map((m) => m[1]);
  return exports.join(",") === "FOODS,FOOD_FILTERS" && !/DIET_PLANS|pickDietPlan|dietPlans|fitPlan|dietAllows/.test(src);
})(), (() => { const src = readFileSync("src/data/foods.ts", "utf8"); return [...src.matchAll(/export (?:const|function|interface|type) (\w+)/g)].map((m) => m[1]).join(","); })());
check("Diet types and dietAllows helper are removed", !readFileSync("src/types.ts", "utf8").includes("DietPlan") && !readFileSync("src/types.ts", "utf8").includes("DietItem") && !readFileSync("src/types.ts", "utf8").includes("DietMeal") && !readFileSync("src/data/diet.ts", "utf8").includes("dietAllows"));
check("Meal-plan suggestion card component is deleted", !existsSync("src/components/DietPlanCard.tsx") && !readFileSync("src/pages/Nutrition.tsx", "utf8").includes("DietPlanCard"));

// Training data
check("All templates reference known exercises", TEMPLATES.every((t) => t.exercises.every((e) => EXERCISE_MAP[e.exerciseId])));
check("Full-body circuit template is removed", !TEMPLATE_MAP["cut-a"] && !TEMPLATES.some((t) => /full-body circuit/i.test(t.title)) && !TEMPLATES.some((t) => t.id === "cut-a"), `${TEMPLATES.length} templates`);
check("Every split day points at a template that exists", SPLITS.every((sp) => sp.days.length > 0 && sp.days.every((d) => Boolean(TEMPLATE_MAP[d.templateId]))) && SPLITS.every((sp) => sp.days.every((d) => d.templateId !== "cut-a")));
check("The full-body split uses the remaining full-body session", SPLITS.find((sp) => sp.key === "fullbody")?.days.every((d) => d.templateId !== "cut-a") && SPLITS.find((sp) => sp.key === "fullbody")?.days[0].templateId === "cut-b");
check("No source file references the removed cut-a template", !readFileSync("src/data/exercises.ts", "utf8").includes('"cut-a"') && !readFileSync("src/data/plans.ts", "utf8").includes("cut-a") && !readFileSync("src/pages/Training.tsx", "utf8").includes("cut-a"));
check("Ready-made session suggestions are gone from the exercise data", (() => {
  const src = readFileSync("src/data/exercises.ts", "utf8");
  return !/suggestTemplate|sessionPreview|WEEK_PLAN/.test(src) && !/suggestTemplate|sessionPreview|WEEK_PLAN/.test(readFileSync("src/pages/Training.tsx", "utf8")) && !/suggestTemplate|EXERCISE_MAP|startSession|session-tease/.test(readFileSync("src/pages/Today.tsx", "utf8"));
})());
const sample = {
  id: "s",
  date: dayKey(),
  title: "Sample",
  exercises: [
    { exerciseId: "squat", sets: [{ reps: 8, weight: 60 }, { reps: 8, weight: 60 }] },
    { exerciseId: "bench", sets: [{ reps: 10, weight: 40 }] },
  ],
};
check("totalSets counts every set", totalSets(sample) === 3, `${totalSets(sample)}`);
check("volumeOf = reps × weight", volumeOf(sample) === 8 * 60 * 2 + 10 * 40, `${volumeOf(sample)}`);

// Streak / helpers
const dk = dayKey();
const yesterday = lastNDays(2)[0];
check("streakOf counts consecutive days", streakOf(new Set([dk, yesterday])) === 2, `${streakOf(new Set([dk, yesterday]))}`);
check("streakOf ignores an unlogged today", streakOf(new Set([yesterday])) === 1, `${streakOf(new Set([yesterday]))}`);
check("pct clamps to 100", pct(150, 100) === 100 && pct(-5, 100) === 0);
check("lastNDays returns 7 ordered days", (() => { const d = lastNDays(7); return d.length === 7 && d[6] === dk; })());

// Activities: MET maths and catalogue sanity
check("A 70 kg hour of football burns roughly a meal", Math.abs(activityKcal(10, 70, 60) - 735) <= 5, `${activityKcal(10, 70, 60)} kcal`);
check("Heavier bodies burn more for the same game", activityKcal(10, 95, 60) > activityKcal(10, 60, 60));
check("Hard effort burns more than easy", activityKcal(8, 70, 45, "hard") > activityKcal(8, 70, 45, "easy"));
check("Zero minutes burns nothing", activityKcal(10, 70, 0) === 0);
check("Effort changes the reported MET", effectiveMet(10, "hard") === 12 && effectiveMet(10, "easy") === 8);
check("Every activity has a plausible MET", ACTIVITIES.every((a) => a.met >= 2 && a.met <= 16), ACTIVITIES.filter((a) => a.met < 2 || a.met > 16).map((a) => a.name).join(", "));
check("Every activity id is unique", new Set(ACTIVITIES.map((a) => a.id)).size === ACTIVITIES.length);
check("Every kind has activities", ACTIVITY_KINDS.every((k) => ACTIVITIES.some((a) => a.kind === k)));
check("Outdoor games are covered", ["Football / soccer", "Basketball, game", "Cricket, match", "Badminton, singles"].every((n) => ACTIVITIES.some((a) => a.name === n)), `${ACTIVITIES.length} activities`);
check("Activity totals add up", sumActivity([{ minutes: 30, kcal: 200 }, { minutes: 15, kcal: 90 }]).kcal === 290 && sumActivity([{ minutes: 30, kcal: 200 }]).minutes === 30);

// Removed for good: the step counter (Winter Arc is back as a YouTube challenge list)
{
  const types = readFileSync("src/types.ts", "utf8");
  const indexCss = readFileSync("src/index.css", "utf8");
  const todaySrc = readFileSync("src/pages/Today.tsx", "utf8");
  const plansSrc = readFileSync("src/data/plans.ts", "utf8");
  const profileSrc = readFileSync("src/pages/Profile.tsx", "utf8");
  const aboutSrc = readFileSync("src/pages/About.tsx", "utf8");
  const activityCss = readFileSync("src/styles/activity.css", "utf8");
  const onboardingSrc = readFileSync("src/components/Onboarding.tsx", "utf8");
  const trainingSrc = readFileSync("src/pages/Training.tsx", "utf8");
  const exercisesSrc = readFileSync("src/data/exercises.ts", "utf8");
  const htmlSrc = readFileSync("index.html", "utf8");

  check("Step counter card, library and styles are deleted", ["src/components/StepsCard.tsx", "src/lib/steps.ts", "src/styles/steps.css"].every((p) => !existsSync(join(process.cwd(), p))));
  check("Stylesheets import the Winter Arc styles before responsive.css and never the removed step styles", indexCss.includes('@import "./styles/winter-arc.css";') && !/steps\.css/.test(indexCss) && indexCss.indexOf("winter-arc.css") > 0 && indexCss.indexOf("winter-arc.css") < indexCss.indexOf("responsive.css"));
  check("Types have no step counter fields and carry Winter Arc ticks only (no Arc Scout picks)", !/StepEntry|StepDay|stepLengthCm/.test(types) && !/\bsteps\s*[?:]/.test(types) && types.includes("arcChallenges: Record<string, true>;") && !/arcPicks|ArcPick/.test(types));
  check("Fresh state has empty Winter Arc ticks and no picks, steps or account fields", JSON.stringify(emptyState.arcChallenges) === "{}" && !("arcPicks" in emptyState) && !("steps" in emptyState) && !("account" in emptyState) && emptyState.version === 6);
  const firstEdition = WINTER_ARC_EDITIONS[0];
  const firstTick = arcChallengeKey(firstEdition, firstEdition.challenges[0]);
  check("Old saves lose steps, chat and Arc Scout picks but keep real Winter Arc ticks and the profile", (() => {
    const dirty: Record<string, unknown> = { junk: true, "2025–26:no-sugar-30": true };
    dirty[firstTick + "-old"] = true;
    dirty[firstTick] = true;
    const restored = normalizeState({
      version: 6,
      onboarded: true,
      profile: { ...base, stepLengthCm: 74 } as never,
      steps: { "2026-12-14": { meters: 5000, at: 1 } },
      arcChallenges: dirty,
      arcPicks: [{ monthKey: "2026–27:november", videoId: "dQw4w9WgXcQ", title: "x", channel: "y", task: "z", addedAt: 1 }],
      chat: [{ role: "user", text: "hi" }],
      threads: [],
    } as never) as unknown as Record<string, unknown>;
    const prof = restored.profile as unknown as Record<string, unknown>;
    const kept = normalizeState({ version: 5, onboarded: true, profile: { ...base, age: 30, diet: undefined, stepLengthCm: 74 } as never } as never);
    return (
      !("steps" in restored) && !("chat" in restored) && !("threads" in restored) &&
      JSON.stringify(restored.arcChallenges) === JSON.stringify({ [firstTick]: true }) && !("arcPicks" in restored) &&
      prof.name === base.name && prof.diet === "nonveg" && !("stepLengthCm" in prof) &&
      kept.profile?.diet === "nonveg" && Boolean(kept.profile?.birthDate) && ageOf(kept.profile as Profile) === 30 && !("stepLengthCm" in (kept.profile as unknown as Record<string, unknown>))
    );
  })());
  check("Today renders the Winter Arc card and has no step card or outdoor activity strip", todaySrc.includes("<WinterArcCard state={state} update={update} confirm={confirm} />") && /const confirm = useConfirm\(\);/.test(todaySrc) && !/StepsCard|activity-strip|Outdoor & (amp; )?activity|stepLength|stepsForDay|sumActivity/.test(todaySrc) && todaySrc.includes('className="stat-strip"') && todaySrc.includes('className="panel intake-panel"'));
  check("Plans no longer include a Winter Arc plan or missions", !/winter|WINTER_ARC|arcChallenges/i.test(plansSrc) && !/WINTER_ARC_MISSIONS|winterArcPlan/i.test(todaySrc + trainingSrc + plansSrc) && !/missions/i.test(readFileSync("src/components/WinterArcCard.tsx", "utf8")) && SPLITS.length >= 3);
  check("Profile has no step-length field", !/stepLength|step length/i.test(profileSrc));
  check("About has no Steps row, step glyph or step-length copy", !/Footprints|>Steps<|"Steps"|step length/i.test(aboutSrc));
  check("Onboarding no longer asks for a step length", !/stepLength|step length/i.test(onboardingSrc));
  check("The outdoor activity strip styles are gone", !activityCss.includes("activity-strip") && !readFileSync("src/styles/responsive.css", "utf8").includes("activity-strip"));
  check("Steps are gone from training, exercise data and page metadata", !/StepsCard|stepsForDay/.test(trainingSrc) && !/stepsForDay/.test(exercisesSrc) && !/Winter Arc|steps from|step length/i.test(htmlSrc));
}

// Winter Arc: November–February YouTube challenges (yearly editions, monthly lists)
{
  const now = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
  const s2627 = winterArcSeasonStarting(2026);
  const s2728 = winterArcSeasonStarting(2027);
  check("Winter Arc season runs 1 November to the last day of February (29 in a leap year)", s2627.key === "2026–27" && s2627.start === "2026-11-01" && s2627.end === "2027-02-28" && s2627.totalDays === 120 && s2627.months.map((m) => m.id).join(",") === "november,december,january,february" && s2627.months.map((m) => m.days).join(",") === "30,31,31,28" && s2627.months[3].start === "2027-02-01" && s2728.end === "2028-02-29" && s2728.totalDays === 121 && s2728.key === "2027–28" && winterArcKey(2026) === "2026–27" && winterArcKey(2099) === "2099–00");

  const st = winterArcStatus;
  check("Winter Arc is off on 31 October and opens on 1 November", !st(now(2026, 10, 31)).inSeason && st(now(2026, 10, 31)).daysToStart === 1 && st(now(2026, 10, 31)).next.key === "2026–27" && st(now(2026, 10, 31)).monthIndex === -1 && st(now(2026, 11, 1)).inSeason && st(now(2026, 11, 1)).day === 1 && st(now(2026, 11, 1)).daysLeft === 119 && st(now(2026, 11, 1)).monthIndex === 0 && st(now(2026, 11, 1)).season.key === "2026–27");
  check("Winter Arc runs through February and closes on 1 March", st(now(2026, 12, 25)).day === 55 && st(now(2026, 12, 25)).daysLeft === 65 && st(now(2026, 12, 25)).monthIndex === 1 && st(now(2027, 1, 1)).monthIndex === 2 && st(now(2027, 1, 1)).day === 62 && st(now(2027, 2, 28)).inSeason && st(now(2027, 2, 28)).day === 120 && st(now(2027, 2, 28)).daysLeft === 0 && st(now(2027, 2, 28)).monthIndex === 3 && !st(now(2027, 3, 1)).inSeason && st(now(2027, 3, 1)).season.key === "2026–27" && st(now(2027, 3, 1)).next.key === "2027–28" && st(now(2027, 3, 1)).daysToStart === 245 && st(now(2028, 2, 29)).day === 121 && st(now(2028, 2, 29)).daysLeft === 0 && st(now(2027, 11, 1)).day === 1 && st(now(2027, 11, 1)).season.totalDays === 121);
  check("A leap-year February is the last month of the season and the off-season countdown is exact at both ends of the year", st(now(2026, 2, 28)).inSeason === true && st(now(2026, 2, 28)).season.key === "2025–26" && st(now(2026, 3, 1)).inSeason === false && st(now(2026, 3, 1)).next.key === "2026–27" && st(now(2026, 3, 1)).daysToStart === 245 && st(now(2026, 10, 31)).daysToStart === 1 && st(now(2026, 11, 1)).daysToStart === 0 && arcDaysBetween("2026-11-01", "2027-02-28") === 119 && arcDateKey(now(2027, 1, 5)) === "2027-01-05");

  check("Every Winter Arc edition has four months, 4+ challenges each, unique slugs and ids, and real 11-character YouTube ids", WINTER_ARC_EDITIONS.length >= 1 && WINTER_ARC_EDITIONS.every((e) => {
    const ids = e.challenges.map((c) => c.id);
    const vids = e.challenges.map((c) => c.videoId);
    return e.season === winterArcKey(e.startYear) && e.endYear === e.startYear + 1 && e.theme.trim().length > 2 && e.trend.length > 40 && /^\d{4}-\d{2}-\d{2}$/.test(e.refreshed)
      && WINTER_ARC_MONTHS.every((m) => challengesForMonth(e, m.id).length >= 4)
      && new Set(ids).size === ids.length && new Set(vids).size === vids.length
      && e.challenges.every((c) => YOUTUBE_ID.test(c.videoId) && /^[a-z0-9-]+$/.test(c.id) && c.title.trim().length > 8 && c.channel.trim().length > 1 && c.task.trim().length > 8);
  }) && WINTER_ARC_EDITIONS.every((e, i) => i === 0 || e.startYear > WINTER_ARC_EDITIONS[i - 1].startYear));
  const edition = WINTER_ARC_EDITIONS[0];
  check("The Winter Arc edition on the card follows a year-specific trend and every challenge has a YouTube watch link plus a search fallback; the 2026–27 edition has 20 refreshed challenges, 5 per month", edition.theme.includes(String(edition.endYear)) && challengeUrl(edition.challenges[0]) === `https://www.youtube.com/watch?v=${edition.challenges[0].videoId}` && challengeSearchUrl(edition.challenges[0]).startsWith("https://www.youtube.com/results?search_query=") && challengeSearchUrl(edition.challenges[0]).includes(encodeURIComponent(edition.challenges[0].channel)) && edition.challenges.some((c) => c.videoId === "TKgva4GtGq8" && c.channel === "Will Pedley") && edition.challenges.length === 20 && WINTER_ARC_MONTHS.every((m) => challengesForMonth(edition, m.id).length === 5) && edition.refreshed === "2026-12-31");

  // Yearly refresh: this season's edition wins, otherwise the latest one is shown and flagged as not current.
  const current = winterArcEditionFor(s2627.key);
  const future = winterArcEditionFor("2099–00");
  check("Winter Arc shows this season's edition, else falls back to the latest edition flagged as not current", current.current && current.edition?.season === s2627.key && !future.current && future.edition?.season === latestWinterArcEdition()?.season && winterArcEdition("1999–00") === undefined);

  // Ticks and the view model
  const nov = challengesForMonth(edition, "november");
  const dec = challengesForMonth(edition, "december");
  const novKey = arcChallengeKey(edition, nov[0]);
  const decKey = arcChallengeKey(edition, dec[0]);
  const dec25 = now(2026, 12, 25);
  const viewIn = winterArcView({ arcChallenges: { [novKey]: true, [decKey]: true } }, dec25);
  check("Winter Arc view opens on the month in progress, marks past/now/upcoming months and counts ticks", viewIn.current && viewIn.edition?.season === edition.season && viewIn.openMonth === "december" && viewIn.months.map((m) => m.phase).join(",") === "past,now,upcoming,upcoming" && viewIn.months[0].tried === 1 && viewIn.months[1].tried === 1 && viewIn.months[1].pct === Math.round((1 / viewIn.months[1].total) * 100) && viewIn.tried === 2 && viewIn.total === nov.length + dec.length && viewIn.months[0].total === nov.length && viewIn.months[1].total === dec.length && viewIn.months.map((m) => m.locked).join(",") === "false,false,true,true" && viewIn.months[2].challenges.length === 0 && viewIn.months.map((m) => m.days).join(",") === "30,31,31,28");
  const viewOff = winterArcView({ arcChallenges: {} }, now(2027, 6, 15));
  check("Winter Arc view off-season opens on November, marks every month as off and is not live", viewOff.current && !viewOff.awaitingEdition && viewOff.status.inSeason === false && !viewOff.months.some((m) => m.phase !== "off") && viewOff.openMonth === "november" && viewOff.months.every((m) => m.phase === "off") && viewOff.edition?.season === latestWinterArcEdition()?.season);
  const viewAwait = winterArcView({ arcChallenges: {} }, now(2030, 12, 1));
  check("In a season with no edition yet, the card falls back to the latest edition and says it is awaiting one", !viewAwait.current && viewAwait.awaitingEdition && viewAwait.months.every((m) => m.phase === "off") && viewAwait.openMonth === "november" && viewAwait.edition?.season === latestWinterArcEdition()?.season);

  // Toggling and cleaning ticks
  const toggled = toggleArcChallenge({}, novKey);
  const toggledTwice = toggleArcChallenge(toggled, novKey);
  const unknown = toggleArcChallenge({}, "2026–27:not-a-real-challenge");
  check("Ticking a Winter Arc challenge is saved under season:slug, reversible, and unknown keys are ignored", toggled[novKey] === true && Object.keys(toggledTwice).length === 0 && Object.keys(unknown).length === 0 && Object.keys(toggleArcChallenge({}, novKey + ":pick:abcdefghijk")).length === 0);
  const dirtyTicks: Record<string, unknown> = { junk: true, "2025–26:no-sugar-30": true, "2026–27:no-sugar-30": "yes" };
  dirtyTicks[novKey + "-x"] = true;
  dirtyTicks[novKey] = true;
  check("Arc ticks are cleaned on load: only real challenges from the data with value true survive", JSON.stringify(sanitizeArcChallenges(dirtyTicks)) === JSON.stringify({ [novKey]: true }) && JSON.stringify(sanitizeArcChallenges(null)) === "{}" && JSON.stringify(sanitizeArcChallenges([novKey])) === "{}" && JSON.stringify(sanitizeArcChallenges({ [novKey + ":pick:abcdefghijk"]: true })) === "{}" && !arcChallengeKeys().some((k) => k.includes(":pick")));

  // The card itself (server-rendered with fixed dates)
  const cardApi = { state: emptyState, update: () => undefined };
  const inSeasonHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...cardApi, now: dec25 }));
  const offHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...cardApi, now: now(2027, 6, 15) }));
  const awaitHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...cardApi, now: now(2030, 12, 1) }));
  const firstDec = dec[0];
  const selectedDecember = (html: string) => /<button[^>]*id="arc-tab-december"[^>]*aria-selected="true"|<button[^>]*aria-selected="true"[^>]*id="arc-tab-december"/.test(html);
  const selectedNovember = (html: string) => /<button[^>]*id="arc-tab-november"[^>]*aria-selected="true"|<button[^>]*aria-selected="true"[^>]*id="arc-tab-november"/.test(html);
  check("Winter Arc card in season: themed headline, edition pill, day counter and the December tab open with its real challenges and YouTube links", inSeasonHtml.includes(`${edition.theme}.`) && inSeasonHtml.includes(`${edition.season} edition`) && inSeasonHtml.includes("/120") && inSeasonHtml.includes("65 days left") && selectedDecember(inSeasonHtml) && inSeasonHtml.includes(firstDec.title.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").slice(0, 16)) && inSeasonHtml.includes(`https://www.youtube.com/watch?v=${firstDec.videoId}`) && (inSeasonHtml.match(/target="_blank"/g) ?? []).length === dec.length * 2 && (inSeasonHtml.match(/rel="noopener noreferrer"/g) ?? []).length === dec.length * 2 && inSeasonHtml.includes(`0/${nov.length + dec.length}`) && inSeasonHtml.includes("Locked · opens 1 January") && inSeasonHtml.includes("Locked · opens 1 February") && (inSeasonHtml.match(/arc__tab-note/g) ?? []).length === 4 && !/Arc Scout|arc__scout|Scout pick|Find fresh/i.test(inSeasonHtml) && !inSeasonHtml.includes("<iframe") && !inSeasonHtml.includes("youtube.com/embed"));
  check("Winter Arc card off-season: countdown to 1 November, opens on November, shows the latest edition and no day counter", offHtml.includes("Winter Arc opens 1 November.") && offHtml.includes("Starts in") && offHtml.includes("1 November · ") && offHtml.includes("Next edition: November") && offHtml.includes(`${latestWinterArcEdition()!.season} edition`) && selectedNovember(offHtml) && !offHtml.includes("days left") && /class="arc arc--offseason"/.test(offHtml));
  check("Winter Arc card in a season with no list yet: still on, shows the waiting notice and the latest edition's challenges", awaitHtml.includes("Winter Arc is on") && awaitHtml.includes("2030–31") && awaitHtml.includes("New list on the way") && awaitHtml.includes(`${latestWinterArcEdition()!.season} edition`) && awaitHtml.includes("The 2030–31 challenge list has not been picked yet") && awaitHtml.includes(`https://www.youtube.com/watch?v=${edition.challenges[0].videoId}`) && /class="arc arc--offseason"/.test(awaitHtml));
  const tickedHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...cardApi, state: { ...emptyState, arcChallenges: { [decKey]: true } }, now: dec25 }));
  check("Winter Arc card shows a ticked challenge as tried and updates the month and season counts", tickedHtml.includes('aria-pressed="true"') && tickedHtml.includes(`title="1 of ${dec.length} tried in December"`) && tickedHtml.includes(`1 of ${dec.length} tried`) && tickedHtml.includes(`<strong>1/${nov.length + dec.length}</strong>`));
  const arcCardSrc = readFileSync("src/components/WinterArcCard.tsx", "utf8");
  const confirmSrc = readFileSync("src/lib/confirm.tsx", "utf8");
  check("Ticking or unticking a Winter Arc challenge asks for confirmation first: nothing is saved unless the dialog is accepted, and accepting also saves the season record", /import type \{ ConfirmOptions \} from "\.\.\/lib\/confirm"/.test(arcCardSrc) && /confirm\?: Confirm;/.test(arcCardSrc) && /const ok = confirm\s*\n\s*\? await confirm\(\{[\s\S]{0,420}title: tried \? `Untick /.test(arcCardSrc) && /title: tried \? `Untick “[^`]*”\?` : `Mark “[^`]*” as a completed challenge\?`/.test(arcCardSrc) && /body: tried\s*\n\s*\? `It will no longer count as a completed challenge in your \$\{active\.name\} and \$\{seasonLabel\} Winter Arc totals\.`\s*\n\s*: `It counts as a completed challenge toward your \$\{active\.name\} and \$\{seasonLabel\} Winter Arc totals\./.test(arcCardSrc) && /confirmLabel: tried \? "Untick" : "Mark completed"/.test(arcCardSrc) && /destructive: tried/.test(arcCardSrc) && /: true;\s*\n\s*if \(!ok\) return;\s*\n\s*update\(\(s\) => \{\s*\n\s*const arcChallenges = toggleArcChallenge\(s\.arcChallenges \?\? \{\}, key\);\s*\n\s*return \{\s*\n\s*\.\.\.s,\s*\n\s*arcChallenges,\s*\n\s*arcRecords: withArcRecord\(s\.arcRecords, seasonLabel, arcRecordFor\(seasonLabel, picks, arcChallenges\)\),\s*\n\s*\};\s*\n\s*\}\);/.test(arcCardSrc) && /onClick=\{\(\) => void toggle\(row\.key, row\.challenge\.title, row\.tried\)\}/.test(arcCardSrc) && !/useOptionalConfirm/.test(confirmSrc) && !/useOptionalConfirm/.test(arcCardSrc) && tickedHtml.includes('aria-pressed="false"') && !inSeasonHtml.includes("Undo"));
}

// Winter Arc: "Mark as complete" from 18 February to the season's last day, kept per season and listed in Profile
{
  const now = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
  const ed = WINTER_ARC_EDITIONS[WINTER_ARC_EDITIONS.length - 1];
  const completeKey = arcCompleteKey(ed.season);
  const firstKey = arcChallengeKey(ed, ed.challenges[0]);
  const total = ed.challenges.length;
  const workerSrc = readFileSync("worker/index.ts", "utf8");
  const arcTickSrc = /const ARC_TICK = \/(.+?)\/;/.exec(workerSrc)?.[1] ?? "";
  const workerAccepts = (key: string) => arcTickSrc !== "" && new RegExp(arcTickSrc).test(key);
  check("Winter Arc 'Mark as complete' is offered from 18 February to the last day of the season (28 Feb, or 29 in a leap year) and gone on 1 March", arcCompleteKey("2026–27") === "2026–27:arc-complete" && !winterArcCompleteOpen(now(2027, 2, 17)) && winterArcCompleteOpen(now(2027, 2, 18)) && winterArcCompleteOpen(now(2027, 2, 28)) && !winterArcCompleteOpen(now(2027, 3, 1)) && winterArcCompleteOpen(now(2028, 2, 18)) && winterArcCompleteOpen(now(2028, 2, 29)) && !winterArcCompleteOpen(now(2028, 3, 1)) && !winterArcCompleteOpen(now(2026, 11, 1)) && !winterArcCompleteOpen(now(2027, 1, 31)) && !winterArcCompleteOpen(now(2027, 6, 15)));
  check("Winter Arc complete markers live in the saved ticks as season:arc-complete, match the Worker backup rule, and are kept on load while fake ones are dropped", workerAccepts(completeKey) && workerAccepts(firstKey) && arcCompleteKey("2027–28") === "2027–28:arc-complete" && (() => { const dirty: Record<string, unknown> = { [completeKey]: true, [firstKey]: true, "2024–25:arc-complete": true, [`${completeKey}-x`]: true, [`${completeKey} `]: true, [`${completeKey}:pick:abc`]: true }; dirty[completeKey + "2"] = "true"; return JSON.stringify(sanitizeArcChallenges(dirty)) === JSON.stringify({ [completeKey]: true, [firstKey]: true }); })() && JSON.stringify(sanitizeArcChallenges([completeKey])) === "{}");
  const marked = setArcComplete({ [firstKey]: true }, ed.season, true);
  const unmarked = setArcComplete(marked, ed.season, false);
  const bogusSeason = setArcComplete({ [firstKey]: true }, "1999–00", true);
  check("Marking a season complete is stored per season beside its ticks, reversible, ignores seasons without an edition, and never changes challenge ticks", marked[completeKey] === true && marked[firstKey] === true && Object.keys(unmarked).join() === firstKey && bogusSeason[completeKey] !== true && Object.keys(bogusSeason).join() === firstKey && Object.keys(setArcComplete({}, ed.season, false)).length === 0);
  const vPre = winterArcView({ arcChallenges: {} }, now(2027, 2, 17));
  const vOpen = winterArcView({ arcChallenges: {} }, now(2027, 2, 18));
  const vDone = winterArcView({ arcChallenges: marked }, now(2027, 2, 25));
  const vDec = winterArcView({ arcChallenges: marked }, now(2026, 12, 25));
  const vMarch = winterArcView({ arcChallenges: marked }, now(2027, 3, 1));
  check("Winter Arc view offers completion only in the 18 Feb–season-end window of a live season, and counts a completed season without touching tried totals", !vPre.canComplete && !vPre.completed && vOpen.current && vOpen.canComplete && !vOpen.completed && vDone.canComplete && vDone.completed && vDone.tried === 1 && vDone.total === total && vDone.months.reduce((n, m) => n + m.tried, 0) === 1 && !vDec.canComplete && vDec.completed && !vMarch.canComplete && vMarch.status.inSeason === false);
  const recDone = winterArcRecord({ arcChallenges: marked });
  const recEmpty = winterArcRecord({ arcChallenges: {} });
  check("Profile record lists every edition newest first with completed flag and tried count", recDone.length === WINTER_ARC_EDITIONS.length && recDone[0].season === ed.season && recDone[0].theme === ed.theme && recDone[0].completed && recDone[0].tried === 1 && recDone[0].total === total && recDone.map((r) => r.season).join() === [...WINTER_ARC_EDITIONS].reverse().map((e) => e.season).join() && recEmpty.every((r) => !r.completed && r.tried === 0 && r.total > 0));

  // Forever record: counts per season kept in saved data, labelled by season, outliving the picks.
  const livePickTick = arcPickKey("2026–27", "november", 1);
  const livePicks: WinterArcPicks = {
    season: "2026–27",
    months: { november: [{ videoId: "pk0s0ABCDEF", title: "Try this challenge", channel: "Creator", topic: "winter-arc-rules", topicLabel: "Winter Arc rules", task: "Do it.", publishedAt: "2026-10-20T00:00:00.000Z", pickedAt: "2026-10-21T00:00:00.000Z", score: 80 }] },
    updatedAt: "2026-10-21T00:00:00.000Z",
  };
  check("Winter Arc records: season keys are YYYY–YY with the second year after the first, and sanitizeArcRecords keeps whole counts only (done ≤ total, capped, no video ids or titles)", arcSeasonKeyOk("2026–27") && arcSeasonKeyOk("2029–30") && !arcSeasonKeyOk("2026-27") && !arcSeasonKeyOk("2026–29") && !arcSeasonKeyOk("junk") && ARC_RECORD_MAX === 60 && (() => {
    const r = sanitizeArcRecords({
      "2026–27": { done: 30, total: 20, complete: true, auto: true, videoId: "dQw4w9WgXcQ", title: "x" },
      "2025–26": { done: 4, total: 19, complete: false, auto: false },
      "2024-25": { done: 1, total: 19, complete: false, auto: false },
      "bad": { done: 1, total: 2, complete: true, auto: false },
      "2028–29": { done: -3, total: "many", complete: "yes", auto: 1 },
      "2029–30": { done: 2.7, total: 12.9, complete: 1, auto: "true" },
      "2030–31": { done: 1 },
    });
    const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`${2000 + i}–${String((2001 + i) % 100).padStart(2, "0")}`, { done: 1, total: 2, complete: false, auto: false }]));
    return JSON.stringify(Object.keys(r)) === JSON.stringify(["2026–27", "2025–26", "2029–30"]) && JSON.stringify(r["2026–27"]) === JSON.stringify({ done: 20, total: 20, complete: true, auto: true }) && JSON.stringify(r["2025–26"]) === JSON.stringify({ done: 4, total: 19, complete: false, auto: false }) && JSON.stringify(r["2029–30"]) === JSON.stringify({ done: 2, total: 12, complete: false, auto: false }) && !JSON.stringify(r).includes("dQw4w9WgXcQ") && JSON.stringify(sanitizeArcRecords(null)) === "{}" && JSON.stringify(sanitizeArcRecords([1])) === "{}" && Object.keys(sanitizeArcRecords(many)).length === ARC_RECORD_MAX;
  })());
  check("Arc record for a season copies its counts and completion from the live ticks and picks (counts only), and withArcRecord keeps the same object when nothing changed", (() => {
    const rec = arcRecordFor("2026–27", livePicks, { [livePickTick]: true, [arcCompleteKey("2026–27")]: true });
    if (!rec) return false;
    const kept: Record<string, typeof rec> = { "2026–27": rec };
    const same = withArcRecord(kept, "2026–27", { ...rec });
    const changed = withArcRecord(kept, "2026–27", { ...rec, done: 0 });
    const staticRec = arcRecordFor(ed.season, null, { [firstKey]: true });
    const tally = arcSeasonTally("2026–27", livePicks, { [livePickTick]: true });
    return JSON.stringify(rec) === JSON.stringify({ done: 1, total: 1, complete: true, auto: true }) && !JSON.stringify(rec).includes("pk0s0") && arcRecordFor("2030–31", null, {}) === null && !!staticRec && staticRec.auto === false && staticRec.done === 1 && staticRec.total === total && staticRec.complete === false && same === kept && changed !== kept && changed["2026–27"].done === 0 && tally.done === 1 && tally.total === 1 && JSON.stringify(withArcRecord(undefined, "2030–31", null)) === "{}";
  })());
  check("Profile record keeps every season for good from saved arcRecords, labelled by its season (Winter Arc 2025–26), even when the picks have gone", (() => {
    const rows = winterArcRecord({ arcChallenges: {}, arcRecords: { "2025–26": { done: 12, total: 20, complete: true, auto: true }, "2024–25": { done: 5, total: 19, complete: false, auto: false } } });
    const old = rows.find((r) => r.season === "2025–26");
    const older = rows.find((r) => r.season === "2024–25");
    return rows[0].season === ed.season && !!old && old.completed && old.tried === 12 && old.total === 20 && old.theme === "Fresh from YouTube, five every month" && !!older && !older.completed && older.tried === 5 && older.total === 19 && rows.some((r) => r.season === ed.season && r.total === total) && JSON.stringify(rows.map((r) => r.season)) === JSON.stringify([...rows.map((r) => r.season)].sort().reverse());
  })());
  check("Live picks win over the stored record for the same season, the stored record fills in once picks are gone, and the hand-picked edition fills in when there is neither", (() => {
    const withPicks = winterArcRecord({ arcChallenges: { [livePickTick]: true }, arcRecords: { "2026–27": { done: 9, total: 20, complete: false, auto: true } } }, [livePicks]);
    const without = winterArcRecord({ arcChallenges: { [livePickTick]: true }, arcRecords: { "2026–27": { done: 9, total: 20, complete: true, auto: true } } });
    const a = withPicks.find((r) => r.season === "2026–27");
    const b = without.find((r) => r.season === "2026–27");
    const c = winterArcRecord({ arcChallenges: { [firstKey]: true } }).find((r) => r.season === ed.season);
    return !!a && a.tried === 1 && a.total === 1 && !a.completed && a.theme === ed.theme && !!b && b.tried === 9 && b.total === 20 && b.completed && b.theme === "Fresh from YouTube, five every month" && !!c && c.tried === 1 && c.total === total && c.theme === ed.theme && !JSON.stringify(withPicks).includes("pk0s0");
  })());

  // The card and the Profile record (server-rendered with fixed dates)
  const cardApi = { state: emptyState, update: () => undefined };
  const openHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...cardApi, now: now(2027, 2, 25) }));
  const preHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...cardApi, now: now(2027, 2, 17) }));
  const doneHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...cardApi, state: { ...emptyState, arcChallenges: marked }, now: now(2027, 2, 25) }));
  const marchHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...cardApi, state: { ...emptyState, arcChallenges: marked }, now: now(2027, 3, 1) }));
  const febTabOpen = (html: string) => /<button[^>]*id="arc-tab-february"[^>]*aria-selected="true"|<button[^>]*aria-selected="true"[^>]*id="arc-tab-february"/.test(html);
  check("Winter Arc card from 18 February: February is open, the footer offers a 'Mark as complete' button and says when the season ends", febTabOpen(openHtml) && openHtml.includes("arc__complete") && !openHtml.includes("arc__complete is-done") && /<button[^>]*arc__complete-btn arc__complete-btn--primary[^>]*>\s*Mark as complete\s*<\/button>/.test(openHtml) && openHtml.includes("Finished the arc?") && openHtml.includes("The season ends 28 Feb.") && openHtml.includes("/120") && !openHtml.includes(">Undo<"));
  check("Winter Arc card with the season marked complete: shows a completed state with Undo and saves the tried count, and the option is gone before 18 Feb and from 1 March", doneHtml.includes("arc__complete is-done") && doneHtml.includes(`Winter Arc ${ed.season} complete`) && doneHtml.includes(`Challenge completed · 1 of ${total} tried · saved in your profile`) && /<button[^>]*arc__complete-btn"[^>]*>\s*Undo\s*<\/button>/.test(doneHtml) && !/arc__complete-btn--primary/.test(doneHtml) && !preHtml.includes("arc__complete") && !marchHtml.includes("arc__complete") && !marchHtml.includes("Mark as complete") && !marchHtml.includes(">Undo<"));
  const draftHtml = renderToStaticMarkup(createElement(WinterRecordCard, { state: { ...emptyState, arcChallenges: marked } }));
  const emptyRecordHtml = renderToStaticMarkup(createElement(WinterRecordCard, { state: emptyState }));
  check("Profile's Winter Arc record card shows each season, flags marked seasons as 'Challenge completed' with a Completed tag, and shows tried counts for the rest", draftHtml.includes("Winter Arc record") && draftHtml.includes(`Winter Arc ${ed.season}`) && draftHtml.includes("is-complete") && draftHtml.includes("Challenge completed · 1 of") && draftHtml.includes(">Completed</em>") && draftHtml.includes("1 completed season saved with your data.") && emptyRecordHtml.includes(`${total} challenges completed`) && !emptyRecordHtml.includes("Challenge completed") && !emptyRecordHtml.includes(">Completed</em>") && !emptyRecordHtml.includes("completed season") && emptyRecordHtml.includes("Tick challenges on Today from 18 February to the season’s last day, then mark the season complete.") && (emptyRecordHtml.match(/winter-record__icon/g) ?? []).length === WINTER_ARC_EDITIONS.length);
  const profileSrc = readFileSync("src/pages/Profile.tsx", "utf8");
  const recordSrc = readFileSync("src/components/WinterRecordCard.tsx", "utf8");
  check("Profile renders the Winter Arc record in its side column, reading the same saved ticks (no separate storage)", profileSrc.includes('import { WinterRecordCard } from "../components/WinterRecordCard";') && profileSrc.includes("<WinterRecordCard state={state} />") && profileSrc.indexOf("<CloudCard />") < profileSrc.indexOf("<WinterRecordCard state={state} />") && profileSrc.indexOf("<WinterRecordCard state={state} />") < profileSrc.indexOf("<section className=\"preview-card\">") && recordSrc.includes("winterArcRecord(state, picks)") && recordSrc.includes("fetchAllArcPicks()") && /useEffect/.test(recordSrc) && !/localStorage|sessionStorage|useAppStore/.test(recordSrc));
  const arcCardSrc2 = readFileSync("src/components/WinterArcCard.tsx", "utf8");
  const keptHtml = renderToStaticMarkup(createElement(WinterRecordCard, { state: { ...emptyState, arcRecords: { "2025–26": { done: 12, total: 20, complete: true, auto: true } } } }));
  check("Profile record card lists a stored season by its label (Winter Arc 2025–26) with its saved counts and Completed tag, even with no picks loaded, and says the record is kept for good", keptHtml.includes("Winter Arc 2025–26") && keptHtml.includes("Challenge completed · 12 of 20 completed") && keptHtml.includes(">Completed</em>") && keptHtml.includes("1 completed season saved with your data.") && keptHtml.includes("Every season’s record is saved with your data for good, labelled by its season."));
  check("Forever record: the card copies the season's counts into saved data (arcRecords) once picks load, on every tick and on mark/undo, never a video id, and backups carry arcRecords", /arcRecords: withArcRecord\(s\.arcRecords, seasonKey, arcRecordFor\(seasonKey, picks, s\.arcChallenges \?\? \{\}\)\)/.test(arcCardSrc2) && (arcCardSrc2.match(/arcRecords: withArcRecord\(s\.arcRecords, seasonLabel, arcRecordFor\(seasonLabel, picks, arcChallenges\)\)/g) ?? []).length === 2 && arcCardSrc2.includes("if (!picks || !view.auto) return;") && !/arcRecords[^\n]{0,80}videoId|videoId[^\n]{0,80}arcRecords/.test(arcCardSrc2) && readFileSync("src/lib/backup.ts", "utf8").includes('"arcRecords"') && readFileSync("src/lib/store.ts", "utf8").includes("arcRecords: sanitizeArcRecords(parsed.arcRecords)") && recordSrc.includes("state.arcRecords") && recordSrc.includes("arcRecords?: Record<string, ArcSeasonRecord>") && readFileSync("worker/index.ts", "utf8").includes("twelve data fields of a backup"));
  check("Marking a season complete (or undoing it) asks for confirmation first and does nothing unless accepted, and accepting also saves the season record", /const markComplete = async \(complete: boolean\) => \{[\s\S]{0,520}const ok = confirm\s*\n\s*\? await confirm\(/.test(arcCardSrc2) && arcCardSrc2.includes("title: `Mark Winter Arc ${seasonLabel} as complete?`") && arcCardSrc2.includes("saved as a completed challenge in your profile") && arcCardSrc2.includes('confirmLabel: "Mark as complete"') && arcCardSrc2.includes("title: `Unmark Winter Arc ${seasonLabel} as complete?`") && arcCardSrc2.includes("confirmLabel: \"Undo\"") && /confirmLabel: "Undo",\s*\n\s*cancelLabel: "Cancel",\s*\n\s*destructive: true,/.test(arcCardSrc2) && /if \(!ok\) return;\s*\n\s*update\(\(s\) => \{\s*\n\s*const arcChallenges = setArcComplete\(s\.arcChallenges \?\? \{\}, seasonLabel, complete, picks \? \[picks\] : \[\]\);\s*\n\s*return \{\s*\n\s*\.\.\.s,\s*\n\s*arcChallenges,\s*\n\s*arcRecords: withArcRecord\(s\.arcRecords, seasonLabel, arcRecordFor\(seasonLabel, picks, arcChallenges\)\),\s*\n\s*\};\s*\n\s*\}\);/.test(arcCardSrc2) && /onClick=\{\(\) => void markComplete\(true\)\}/.test(arcCardSrc2) && /onClick=\{\(\) => void markComplete\(false\)\}/.test(arcCardSrc2) && arcCardSrc2.includes("{view.canComplete && ("));
  const winterCss2 = readFileSync("src/styles/winter-arc.css", "utf8");
  check("Winter Arc complete action and Profile record are styled (lime primary button, completed row highlight) and described in the README", winterCss2.includes(".arc__complete {") && winterCss2.includes(".arc__complete.is-done {") && winterCss2.includes(".arc__complete-btn--primary {") && winterCss2.includes(".winter-record {") && winterCss2.includes(".winter-record__list li.is-complete {") && winterCss2.includes(".winter-record__tag {") && readFileSync("README.md", "utf8").replace(/\s+/g, " ").includes("**Mark as complete**") && readFileSync("README.md", "utf8").replace(/\s+/g, " ").includes("Winter Arc record"));
}

// Winter Arc automatic picks: 5 new topics a month, slot ticks (no video saved), upcoming months locked, ticking only 18–28/29 Feb
{
  const autoNow = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
  const monthIds = ["november", "december", "january", "february"] as const;
  // 11-character URL-safe ids: "pk" + month index + "s" + slot + 6 letters.
  const mkPick = (mIdx: number, i: number) => ({
    videoId: `pk${mIdx}s${i}ABCDEF`,
    title: `${monthIds[mIdx]} challenge ${i + 1} on topic ${mIdx * 5 + i + 1}`,
    channel: `Channel ${mIdx}-${i}`,
    topic: `topic-${mIdx * 5 + i + 1}`,
    topicLabel: `Topic ${mIdx * 5 + i + 1}`,
    task: `Do task ${mIdx * 5 + i + 1}.`,
    publishedAt: new Date(Date.UTC(2026, 9 + mIdx, 10 + i)).toISOString(),
    pickedAt: new Date(Date.UTC(2026, 9 + mIdx, 12 + i)).toISOString(),
    score: 80,
  });
  const doc = (season: string, monthCount: number): WinterArcPicks => {
    const months: WinterArcPicks["months"] = {};
    for (let mi = 0; mi < monthCount; mi += 1) months[monthIds[mi]] = [0, 1, 2, 3, 4].map((i) => mkPick(mi, i));
    return { season, months, updatedAt: autoNow(2027, 1, 20).toISOString() };
  };
  const picksFull = doc("2026–27", 4);
  const picksNov = doc("2026–27", 1);
  const picksDec = doc("2026–27", 2);

  // Slot ticks: saved data never contains a video id.
  const slotKey = arcPickKey("2026–27", "january", 3);
  check("Automatic pick ticks are saved as season:pick-month-slot (no video id in saved data, backup or state)", slotKey === "2026–27:pick-january-3" && isArcPickTickKey(slotKey) && isArcPickTickKey("2026–27:pick-february-5") && !isArcPickTickKey("2026–27:pick-november-0") && !isArcPickTickKey("2026–27:pick-november-6") && !isArcPickTickKey("2026–27:pick-march-1") && !isArcPickTickKey("2026–27:pick-pk0s0ABCDEF") && !isArcPickTickKey("2026–27:pick-dQw4w9WgXcQ") && JSON.stringify(sanitizeArcChallenges({ [slotKey]: true, "2026–27:pick-pk0s0ABCDEF": true, "2026–27:pick-january-6": true })) === JSON.stringify({ [slotKey]: true }) && toggleArcChallenge({}, slotKey)[slotKey] === true && Object.keys(toggleArcChallenge({}, "2026–27:pick-march-1")).length === 0);
  const workerSrc3 = readFileSync("worker/index.ts", "utf8");
  const arcTick3 = new RegExp(/const ARC_TICK = \/(.+?)\/;/.exec(workerSrc3)?.[1] ?? "$^");
  check("Backup rule accepts slot ticks and hand-picked ticks, rejects video-id pick ticks", arcTick3.test(slotKey) && arcTick3.test(arcChallengeKey(WINTER_ARC_EDITIONS[0], WINTER_ARC_EDITIONS[0].challenges[0])) && arcTick3.test("2026–27:arc-complete") && !arcTick3.test("2026–27:pick-pk0s0ABCDEF") && !arcTick3.test("2026–27:pick-january-6") && !arcTick3.test("2026–27:pick-march-1"));

  // Sanitising and fetching the picks document on the client.
  check("Client picks sanitiser keeps well-formed picks, caps each month at 5, drops duplicates and rejects other seasons or empty lists", sanitizeArcPicks(doc("2026–27", 4), "2026–27")?.months.february?.length === 5 && picksCount(sanitizeArcPicks(doc("2026–27", 4), "2026–27")) === 20 && sanitizeArcPicks(picksFull, "2027–28") === null && sanitizeArcPicks({ season: "2026–27", months: { november: [] }, updatedAt: picksFull.updatedAt }, "2026–27") === null && (() => { const dirty = { season: "2026–27", months: { november: [...picksNov.months.november!, picksNov.months.november![0], { ...picksNov.months.november![1], videoId: "bad" }] }, updatedAt: picksNov.updatedAt }; const clean = sanitizeArcPicks(dirty, "2026–27"); return clean !== null && clean.months.november?.length === 5 && clean.months.november?.every((p) => p.videoId.length === 11); })());
  const okFetch = (async () => Response.json({ season: "2026–27", configured: true, months: picksDec.months, updatedAt: picksDec.updatedAt })) as unknown as typeof fetch;
  const htmlFetch = (async () => new Response("<!doctype html><html></html>", { status: 200, headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
  const badFetch = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
  const fetchedOk = await fetchArcPicks("2026–27", okFetch);
  check("Card picks fetch reads /api/winter-arc JSON, and fails soft to null for local-dev HTML, errors or a bad season", fetchedOk?.months.december?.length === 5 && (await fetchArcPicks("2026–27", htmlFetch)) === null && (await fetchArcPicks("2026–27", badFetch)) === null && (await fetchArcPicks("not-a-season", okFetch)) === null);

  // Automatic view month by month: cumulative unlocked months, locked upcoming months, unique totals.
  const vNov = winterArcView({ arcChallenges: {} }, autoNow(2026, 11, 10), picksNov);
  const vDec = winterArcView({ arcChallenges: {} }, autoNow(2026, 12, 15), picksDec);
  const vJan = winterArcView({ arcChallenges: {} }, autoNow(2027, 1, 10), picksFull);
  const vFeb = winterArcView({ arcChallenges: {} }, autoNow(2027, 2, 10), picksFull);
  check("Automatic list: November shows 5, December 10, January 15, February 20; each new month adds 5 picks and counts season totals once", vNov.auto && vNov.current && vNov.openMonth === "november" && vNov.total === 5 && vNov.months.map((m) => m.total).join(",") === "5,0,0,0" && vDec.openMonth === "december" && vDec.months.map((m) => m.total).join(",") === "5,10,0,0" && vDec.total === 10 && vJan.openMonth === "january" && vJan.months.map((m) => m.total).join(",") === "5,10,15,0" && vJan.total === 15 && vFeb.openMonth === "february" && vFeb.months.map((m) => m.total).join(",") === "5,10,15,20" && vFeb.total === 20 && vDec.edition?.season === "2026–27" && vDec.edition?.theme === "Fresh from YouTube, five every month" && vJan.months[2].challenges.map((c) => c.challenge.topicLabel).join("|") === [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((n) => `Topic ${n}`).join("|"));
  check("Upcoming months are locked: no challenges or counts are shown for a month before its 1st, and it unlocks on the 1st", vNov.months.map((m) => m.locked).join(",") === "false,true,true,true" && vDec.months.map((m) => m.locked).join(",") === "false,false,true,true" && vDec.months[2].challenges.length === 0 && vDec.months[3].challenges.length === 0 && vJan.months.map((m) => m.locked).join(",") === "false,false,false,true" && vFeb.months.every((m) => !m.locked) && vFeb.months[3].challenges.length === 20 && vDec.months[1].challenges[0].challenge.topicLabel === "Topic 1" && vDec.months[1].challenges[5].challenge.topicLabel === "Topic 6");
  const novTick = arcPickKey("2026–27", "november", 2);
  const janTick = arcPickKey("2026–27", "january", 4);
  const vTicked = winterArcView({ arcChallenges: { [novTick]: true, [janTick]: true } }, autoNow(2027, 1, 10), picksFull);
  check("Ticked automatic picks count once per season by month + slot, and stay ticked in later cumulative months", vTicked.tried === 2 && vTicked.total === 15 && vTicked.months[0].tried === 1 && vTicked.months[1].tried === 1 && vTicked.months[2].tried === 2 && vTicked.months[2].challenges.filter((c) => c.tried).map((c) => c.key).join(",") === `${novTick},${janTick}`);
  const vOct = winterArcView({ arcChallenges: {} }, autoNow(2026, 10, 25), picksNov);
  const vOther = winterArcView({ arcChallenges: {} }, autoNow(2026, 12, 15), doc("2027–28", 2));
  const vMar = winterArcView({ arcChallenges: {} }, autoNow(2027, 3, 1), picksFull);
  check("Picks only run the live season: October preview shows the fallback list, another season's picks are ignored, and after February the full list is shown read-only", !vOct.auto && !vOct.status.inSeason && !vOct.canComplete && !vOther.auto && vOther.edition?.theme === WINTER_ARC_EDITIONS[0].theme && vMar.auto && !vMar.status.inSeason && !vMar.canComplete && vMar.months.every((m) => !m.locked) && vMar.months.map((m) => m.total).join(",") === "5,10,15,20" && vMar.total === 20);

  // Ticking and marking complete only 18–28/29 February.
  const vFeb17 = winterArcView({ arcChallenges: {} }, autoNow(2027, 2, 17), picksFull);
  const vFeb18 = winterArcView({ arcChallenges: {} }, autoNow(2027, 2, 18), picksFull);
  const vFeb28 = winterArcView({ arcChallenges: {} }, autoNow(2027, 2, 28), picksFull);
  check("Automatic seasons: challenge ticking and Mark as complete open only from 18 February to 28 February (29 in a leap year) — not during the whole season", !winterArcView({ arcChallenges: {} }, autoNow(2026, 11, 20), picksFull).canComplete && !vJan.canComplete && !vFeb.canComplete && !vFeb17.canComplete && vFeb18.canComplete && vFeb28.canComplete && !vMar.canComplete && !vFeb18.completed);
  const autoComplete = setArcComplete({ [janTick]: true }, "2026–27", true, [picksFull]);
  const autoCompleteNoPicks = setArcComplete({}, "2030–31", true);
  const autoCompleteWithPicks = setArcComplete({}, "2030–31", true, [doc("2030–31", 1)]);
  const autoViewDone = winterArcView({ arcChallenges: { [janTick]: true, [arcCompleteKey("2026–27")]: true } }, autoNow(2027, 2, 25), picksFull);
  check("Mark as complete works for an automatic season when its picks are known, is ignored for unknown seasons, and the record counts completed picks without any video id", autoComplete[arcCompleteKey("2026–27")] === true && autoComplete[janTick] === true && autoCompleteNoPicks[arcCompleteKey("2030–31")] !== true && autoCompleteWithPicks[arcCompleteKey("2030–31")] === true && autoViewDone.completed && autoViewDone.tried === 1 && autoViewDone.total === 20 && (() => { const rec = winterArcRecord({ arcChallenges: { [janTick]: true, [arcCompleteKey("2026–27")]: true } }, [picksFull]); const row = rec.find((r) => r.season === "2026–27"); return rec[0].season === "2026–27" && row?.completed === true && row?.tried === 1 && row?.total === 20 && rec.some((r) => r.season === "2025–26") === false; })() && (() => { const rec2 = winterArcRecord({ arcChallenges: { [arcPickKey("2027–28", "november", 1)]: true } }, [picksFull, doc("2027–28", 1)]); return rec2[0].season === "2027–28" && rec2[0].tried === 1 && rec2[0].total === 5 && rec2[1].season === "2026–27" && rec2[1].total === 20; })());

  // The card with automatic picks (server-rendered with fixed dates).
  const autoApi = { state: emptyState, update: () => undefined };
  const autoDecHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...autoApi, now: autoNow(2026, 12, 15), picks: picksDec }));
  const autoFebHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...autoApi, now: autoNow(2027, 2, 25), picks: picksFull }));
  check("Automatic Winter Arc card: YouTube picks pill, topic badges, locked January tab with no January videos, cumulative December list of 10, and ticks disabled before 18 February", autoDecHtml.includes("2026–27 · YouTube picks") && autoDecHtml.includes("Fresh from YouTube, five every month.") && autoDecHtml.includes("arc__topic") && autoDecHtml.includes(">Topic 6</em>") && autoDecHtml.includes(">Topic 1</em>") && autoDecHtml.includes("Locked · opens 1 January") && autoDecHtml.includes("<strong>0/10</strong>") && !autoDecHtml.includes("pk2s") && !autoDecHtml.includes("pk3s") && autoDecHtml.includes('class="arc__challenge-tick is-locked"') && !autoDecHtml.includes('class="arc__challenge-tick"') && (autoDecHtml.match(/disabled=""/g) ?? []).length === 10 && autoDecHtml.includes("Ticking opens on 18 February") && readFileSync("src/components/WinterArcCard.tsx", "utf8").includes("challenges are locked.") && readFileSync("src/components/WinterArcCard.tsx", "utf8").includes("active.locked ? (") && !autoDecHtml.includes("arc__complete"));
  check("Automatic Winter Arc card from 18 February: all 20 challenges open, ticks enabled, Mark as complete offered, and Profile record notes completed counts", autoFebHtml.includes("<strong>0/20</strong>") && !autoFebHtml.includes("is-locked") && (autoFebHtml.match(/class="arc__challenge-tick"/g) ?? []).length === 20 && !autoFebHtml.includes("arc__locked") && autoFebHtml.includes("Mark as complete") && /<button[^>]*arc__complete-btn arc__complete-btn--primary[^>]*>\s*Mark as complete\s*<\/button>/.test(autoFebHtml) && readFileSync("src/components/WinterRecordCard.tsx", "utf8").includes("challenges completed") && readFileSync("src/components/WinterArcCard.tsx", "utf8").includes("if (!view.canComplete) return;"));
}

// Arc Scout is removed: no Worker route, no modules, no picks state or UI. Winter Arc challenges stay.
{
  const cardSrc = readFileSync("src/components/WinterArcCard.tsx", "utf8");
  const typesSrc = readFileSync("src/types.ts", "utf8");
  const libSrc = readFileSync("src/lib/winterArc.ts", "utf8");
  const dataSrc = readFileSync("src/data/winterArc.ts", "utf8");
  const workerSrc = readFileSync("worker/index.ts", "utf8");
  const storeSrc = readFileSync("src/lib/store.ts", "utf8");
  const backupSrc = readFileSync("src/lib/backup.ts", "utf8");
  const arcCss = readFileSync("src/styles/winter-arc.css", "utf8");
  const readmeSrc = readFileSync("README.md", "utf8");
  const configSrc = readFileSync("wrangler.jsonc", "utf8");
  check("Arc Scout modules, refresh script and Worker scout code are deleted", ["worker/scout.ts", "src/lib/scout.ts", "scripts/winter-arc-trends.ts"].every((f) => !existsSync(join(process.cwd(), f))) && !existsSync(join(process.cwd(), "worker/scout.ts")));
  check("The Worker has no Arc Scout route or handler; it serves /api/backup and the read-only /api/winter-arc picks route, and wrangler.jsonc keeps a daily cron with the WINTER_ARC KV binding documented but commented out until a real namespace exists", !/handleScout|winter-arc\/scout|scoutYouTube|\/scout/i.test(workerSrc) && workerSrc.includes('if (url.pathname === "/api/backup") return handleBackup(request, env, d);') && workerSrc.includes('if (url.pathname === "/api/winter-arc") return handleArc(request, env, d);') && /scheduled\(controller/.test(workerSrc) && workerSrc.includes("ensureArcPicks(env, new Date(controller.scheduledTime))") && /"binding": "WINTER_ARC"/.test(configSrc) && !/^\s*"kv_namespaces"/m.test(configSrc) && /"crons": \["0 6 \* \* \*"\]/.test(configSrc) && /YOUTUBE_API_KEY/.test(workerSrc));
  check("Winter Arc data, logic, card and styles carry no Arc Scout or saved picks state (automatic picks stay out of AppState and the backup)", !/scout|arc__badge|Radar|findArcPicks|isPickAdded|ScoutState/i.test(cardSrc) && !/scout|arcMonthKey/i.test(dataSrc) && !/arcPicks/.test(dataSrc) && !/scout|addArcPick|isPickAdded|arcMonthKey/i.test(libSrc) && !/arcPicks/.test(libSrc.replace(/from "\.\/arcPicks"/g, "").replace(/`src\/lib\/arcPicks\.ts`/g, "")) && !/\.arc__scout|\.arc__badge|Arc Scout/i.test(arcCss) && !/arcPicks|ArcPick/.test(typesSrc));
  check("Store and backup no longer carry Arc Scout picks; old saves with arcPicks drop the field on load", !/sanitizeArcPicks/.test(storeSrc) && /arcPicks: _arcPicks/.test(storeSrc) && !/arcPicks/.test(backupSrc.replace(/arcPicks: _arcPicks/g, "")) && JSON.stringify((normalizeState({ arcPicks: [{ monthKey: "2026–27:november", videoId: "dQw4w9WgXcQ" }], arcChallenges: {} } as never) as unknown as Record<string, unknown>).arcPicks) === undefined);
  check("README describes Winter Arc challenges without Arc Scout, the mini AI, YOUTUBE_API_KEY or the trends script", /## Winter Arc challenges \(November–February\)/.test(readmeSrc) && !/Arc Scout|mini AI|winter-arc-trends|worker\/scout\.ts/i.test(readmeSrc) && /## Ads \(Adsterra\)/.test(readmeSrc) && readmeSrc.includes("### Refreshing the list (every year and every month)") && readmeSrc.includes("**Every November — a new edition.**") && readmeSrc.includes("**Every month while the season is on (November–February) — the latest challenges.**") && readmeSrc.includes("refreshed automatically from YouTube every year and every month") && readmeSrc.includes("YOUTUBE_API_KEY") && readmeSrc.includes("/api/winter-arc?season=2026–27") && readmeSrc.includes("arc-picks:v2:<season>") && readmeSrc.includes("at most 15 days old") && readmeSrc.includes("5 in November → 10 in December → 15 in January → 20 in February") && readmeSrc.includes("Ticking opens only at the end of the arc: 18 February to the last day of the season"));
}

// Exercise library search
{
  const all = filterExercises(EXERCISES, "all", "");
  check("Empty exercise search shows every move", all.length === EXERCISES.length);
  const dumbbell = filterExercises(EXERCISES, "all", "dumbbell");
  check("Exercise search matches equipment", dumbbell.length >= 5 && dumbbell.every((e) => /dumbbell/i.test(`${e.name} ${e.equipment} ${e.cue}`)), `${dumbbell.length}`);
  const chest = filterExercises(EXERCISES, "all", "chest");
  check("Exercise search matches muscles", chest.length >= 5 && chest.some((e) => e.name === "Push-up"), `${chest.length}`);
  check("Exercise search needs every word (order does not matter)", filterExercises(EXERCISES, "all", "chest dumbbell").length === filterExercises(EXERCISES, "all", "dumbbell chest").length && filterExercises(EXERCISES, "all", "dumbbell chest").length > 0);
  check("Exercise search narrows within a group chip", filterExercises(EXERCISES, "core", "plank").every((e) => e.group === "core" && /plank/i.test(e.name)));
  check("Exercise search is case-insensitive and finds nothing for gibberish", filterExercises(EXERCISES, "all", "PUSH-UP").length > 0 && filterExercises(EXERCISES, "all", "zzqx").length === 0);

}

// Muscle figure: anatomy plates (front and back) with red/yellow muscle tints
{
  const frontKeys = new Set(FRONT_KEYS);
  const backKeys = new Set(BACK_KEYS);
  const allKeys: MuscleKey[] = ["quads", "glutes", "hams", "calves", "chest", "back", "lats", "delts", "biceps", "triceps", "core", "obliques", "hips"];
  check("Muscle figure marks every muscle somewhere", allKeys.every((k) => frontKeys.has(k) || backKeys.has(k)));
  check("Front plate marks chest, abs, obliques, quads and calves", (["chest", "core", "obliques", "quads", "calves", "delts", "biceps", "hips"] as MuscleKey[]).every((k) => frontKeys.has(k)));
  check("Back plate marks lats, upper back, glutes, hamstrings and triceps", (["lats", "back", "glutes", "hams", "triceps", "calves", "delts", "obliques"] as MuscleKey[]).every((k) => backKeys.has(k)));
  check("Every highlight region is a positive ellipse inside its plate", [...Object.values(FRONT_REGIONS).flat(), ...Object.values(BACK_REGIONS).flat()].every((r) => r && r.rx > 0 && r.ry > 0 && r.cx > 0 && r.cx < FIGURE_VIEWS.front.width && r.cy > 0 && r.cy < FIGURE_VIEWS.front.height));
  check("Highlight regions mirror to both sides of the body", regionsFor("front", "quads").length === 2 && Math.abs(regionsFor("front", "quads")[0].cx + regionsFor("front", "quads")[1].cx - 2 * FIGURE_VIEWS.front.axis) < 1e-6);
  check("Figure uses the two uploaded anatomy plates", FIGURE_VIEWS.front.src === "/figure/front.webp" && FIGURE_VIEWS.back.src === "/figure/back.webp" && ["front", "back"].every((s) => existsSync(join(process.cwd(), "public", FIGURE_VIEWS[s as "front" | "back"].src))));
  const fig = readFileSync("src/components/MuscleFigure.tsx", "utf8");
  const css = readFileSync("src/styles/training.css", "utf8");
  check("Muscle figure keeps the front/back switch and the muscle legend", fig.includes('aria-label="Figure view"') && fig.includes("form-demo__muscles"));
  check("Muscle figure tints the plate inside an ink mask instead of covering it", fig.includes('className="figure-plate"') && fig.includes("fig-mask-") && fig.includes("figInk") && fig.includes("figure-tint__primary") && fig.includes("figure-tint__secondary") && /\.figure-tint \{[^}]*mix-blend-mode: multiply/.test(css));
  check("Primary muscles are marked red and supporting muscles yellow", /\.figure-tint__primary ellipse \{[^}]*fill: #ff4d24/.test(css) && /\.figure-tint__secondary ellipse \{[^}]*fill: #ffd226/.test(css) && /\.form-demo__muscles li\.is-primary i \{[^}]*background: #e8451d/.test(css) && /\.form-demo__muscles li\.is-secondary i \{[^}]*background: #f2c020/.test(css));
  check("Muscle highlight pulse respects reduced motion", /\.figure-tint__primary \{[^}]*animation: muscle-pulse/.test(css) && /@media \(prefers-reduced-motion: reduce\) \{\s*\.figure-tint__primary \{\s*animation: none;/.test(css));
  check("Figure legend keeps red for the prime mover and points to the other plate", fig.includes('item.away &&') && fig.includes("on back") && fig.includes("on front") && fig.includes('primary && isShown(primary) &&'));
}

// First name + optional last name fields
{
  const onboard = readFileSync("src/components/Onboarding.tsx", "utf8");
  const profilePage = readFileSync("src/pages/Profile.tsx", "utf8");
  check("Onboarding asks for a first name plus optional middle and last names", onboard.includes("autoComplete=\"given-name\"") && onboard.includes("autoComplete=\"additional-name\"") && onboard.includes("autoComplete=\"family-name\"") && onboard.includes("Middle name <em className=\"field-optional\">optional</em>") && onboard.includes("Last name <em className=\"field-optional\">optional</em>"));
  check("Onboarding combines first, middle and last name into the saved profile name", onboard.includes("const fullName = [firstName.trim(), middleName.trim(), lastName.trim()].filter(Boolean).join(\" \");") && onboard.includes("name: fullName || \"Athlete\""));
  check("Onboarding still needs only the first name", onboard.includes("const validStep0 = firstName.trim().length > 0 && validBirth;"));
  check("Profile splits the saved name into first, middle and last name fields", profilePage.includes("function splitName(") && profilePage.includes("middle: parts.slice(1, -1).join(\" \")") && profilePage.includes("autoComplete=\"additional-name\"") && profilePage.includes("joinName(firstName, middleName, lastName)"));
}

// Date of birth and age
const fixed = new Date(2026, 11, 14);
check("Age follows the birthday", ageOn("2000-12-14", fixed) === 26, String(ageOn("2000-12-14", fixed)));
check("Age is one lower the day before the birthday", ageOn("2000-12-15", fixed) === 25, String(ageOn("2000-12-15", fixed)));
check("Leap-day birthdays still resolve", ageOn("2000-02-29", new Date(2027, 2, 1)) === 27, String(ageOn("2000-02-29", new Date(2027, 2, 1))));
check("Invalid dates are rejected", parseBirthDate("2021-02-30") === null && parseBirthDate("not-a-date") === null);
check("Legacy age migrates to a date that keeps the age", ageOn(birthDateFromAge(30, fixed), fixed) === 30, birthDateFromAge(30, fixed));
check("ageOf tolerates an old numeric profile", ageOf({ age: 41 } as Profile) === 41);
check("Age hint shows the next birthday", /turns 2\d in \d+ day/.test(ageHint("2000-06-01", fixed)), ageHint("2000-06-01", fixed));
check("BMR moves with the derived age", bmr({ ...base, birthDate: "1950-01-01" }) < bmr({ ...base, birthDate: "2005-01-01" }));
check("Too-young dates are flagged", /13 and up/.test(ageHint("2020-01-01", fixed)), ageHint("2020-01-01", fixed));

// Exercise library and motion data
check("Library covers every group, yoga included", new Set(EXERCISES.map((e) => e.group)).size === 7 && EXERCISES.some((e) => e.group === "yoga"));
check("Library is broad", EXERCISES.length >= 90, String(EXERCISES.length));
check("Every exercise has a real pattern", EXERCISES.every((e) => Boolean(MOTION[e.pattern])));
check("Every muscle has a body-map spot", EXERCISES.every((e) => e.muscles.every((m) => (MUSCLE_SPOTS[m] ?? []).length > 0)));
check("Every motion has two frames and a cue", Object.values(MOTION).every((m) => m.frames.length === 2 && m.form.length > 30 && m.labels.length === 2));
check("Exercise ids are unique", new Set(EXERCISES.map((e) => e.id)).size === EXERCISES.length);
check("Templates only use known exercises", Object.values(TEMPLATES).every((t) => t.exercises.every((b) => EXERCISE_MAP[b.exerciseId])));

// Form media: real photographs sourced from the internet, not hand-drawn
{
  const ids = new Set(EXERCISES.map((e) => e.id));
  check("Photo table only names real exercises", Object.keys(DB_PHOTOS).every((id) => ids.has(id)) && Object.keys(COMMONS_PHOTOS).every((id) => ids.has(id)));
  check("Every exercise with media resolves to real frames", EXERCISES.every((e) => { const m = mediaFor(e.id); return !m || (m.frames.length >= 1 && m.label.length > 2 && m.credit.length > 2 && /^https:\/\//.test(m.href)); }));
  check("Two-frame photo entries point at start and end images", Object.entries(DB_PHOTOS).every(([id, [, folder]]) => { const m = mediaFor(id); return m && m.frames.length === 2 && m.frames[0] === `${FREE_EXERCISE_DB_BASE}/${encodeURIComponent(folder)}/0.jpg` && m.frames[1].startsWith(`${FREE_EXERCISE_DB_BASE}/`); }));
  const covered = EXERCISES.filter((e) => mediaFor(e.id)).length;
  check("Every exercise has a real reference photo", covered === EXERCISES.length, `${covered}/${EXERCISES.length}`);
  check("Photo tables only name real exercises", [COMMONS_PHOTOS, EXTRA_PHOTOS].every((t) => Object.keys(t).every((id) => ids.has(id))));
  check("Flickr photos carry a licence and link", Object.values(EXTRA_PHOTOS).every((p) => /^https:\/\//.test(p.url) && /CC BY/.test(p.credit) && p.href.startsWith("https://www.flickr.com/")));
  check("Yoga poses all have a real photo", EXERCISES.filter((e) => e.group === "yoga").every((e) => mediaFor(e.id)));
  check("Wikimedia yoga photos carry a credit link", Object.values(COMMONS_PHOTOS).every((c) => /CC BY|CC0|Public domain/.test(c.credit) && c.href.startsWith("https://commons.wikimedia.org/")));
  check("No exercise is left without a photo", EXERCISES.every((e) => mediaFor(e.id) !== null));
  check("Yoga has a flow template", TEMPLATES.some((t) => t.id === "yoga-flow" && t.exercises.every((b) => EXERCISE_MAP[b.exerciseId]?.group === "yoga" || b.exerciseId === "cat-cow")));
}

// About page: the maker's details and contact channels
{
  const about = readFileSync("src/pages/About.tsx", "utf8");
  const glyphs = readFileSync("src/components/BrandGlyph.tsx", "utf8");
  const app = readFileSync("src/App.tsx", "utf8");
  const types = readFileSync("src/types.ts", "utf8");
  const indexCss = readFileSync("src/index.css", "utf8");
  const aboutCss = readFileSync("src/styles/about.css", "utf8");
  const responsive = readFileSync("src/styles/responsive.css", "utf8");
  const onboarding = readFileSync("src/components/Onboarding.tsx", "utf8");
  const html = renderToStaticMarkup(createElement(About, { notify: () => undefined } as PageAPI));

  check("Instagram contact points at pritam_11_2009", INSTAGRAM.label === "Instagram" && INSTAGRAM.handle === "@pritam_11_2009" && INSTAGRAM.href === "https://www.instagram.com/pritam_11_2009/");
  check("YouTube contact points at @Pritam_Kamdar", YOUTUBE.label === "YouTube" && YOUTUBE.handle === "@Pritam_Kamdar" && YOUTUBE.href === "https://www.youtube.com/@Pritam_Kamdar");
  check("Email contact points at pritamkamdar2.0@gmail.com", EMAIL_CONTACT.label === "Email" && EMAIL_CONTACT.handle === "pritamkamdar2.0@gmail.com" && EMAIL_CONTACT.href === "mailto:pritamkamdar2.0@gmail.com");
  check("About page shows the maker, the three channels and their handles", CONTACTS.length === 3 && SOCIAL_CONTACTS.length === 2 && MAKER.name === "Pritam Kamdar" && html.includes("Pritam Kamdar") && html.includes("@pritam_11_2009") && html.includes("@Pritam_Kamdar") && html.includes("pritamkamdar2.0@gmail.com"));
  check("About page links every channel to the right place", html.includes(`href="${INSTAGRAM.href}"`) && html.includes(`href="${YOUTUBE.href}"`) && html.includes(`href="${EMAIL_CONTACT.href}"`) && (html.match(new RegExp(`href="${EMAIL_CONTACT.href.replace(/[.]/g, "\\.")}"`, "g")) ?? []).length >= 3);
  check("Social links open in a new tab without handing over the opener", [INSTAGRAM, YOUTUBE].every((c) => new RegExp(`<a[^>]*class="about-link about-link--${c.id}"[^>]*target="_blank"[^>]*rel="noopener noreferrer"`).test(html)));
  check("About page lets visitors copy the email address", about.includes("navigator.clipboard.writeText(EMAIL_CONTACT.handle)") && html.includes("Copy address") && html.includes("Write to me"));
  check("About page describes FORM using the real library numbers", html.includes(`${EXERCISES.length} exercises`) && html.includes(`${FOODS.length} everyday foods`) && html.includes("Custom session + split: pick push / pull / legs, upper / lower, full body + intervals or your own days") && !html.includes("ready-made sessions"));
  check("About page draws its own Instagram and YouTube glyphs", glyphs.includes('kind === "instagram"') && glyphs.includes('kind === "youtube"') && glyphs.includes("<rect") && glyphs.includes("<path"));
  check("About is a routed tab in both navigations", /export type Tab = [^;]*"about"/.test(types) && app.includes('{ id: "about", label: "About", short: "About", icon: Info }') && app.includes('["today", "nutrition", "water", "training", "coach", "profile", "about"]') && app.includes('{tab === "about" && <About {...api} />}') && /\.mobile-nav \{[^}]*grid-template-columns: repeat\(6, 1fr\)/.test(responsive) && responsive.includes(".topnav {\n    display: none;"));
  check("About page styles are loaded and respect reduced motion", indexCss.includes('@import "./styles/about.css";') && aboutCss.includes(".about-maker") && /@media \(prefers-reduced-motion: reduce\)/.test(aboutCss) && aboutCss.includes(".about-mail__address"));
  check("Onboarding carries the maker's contact links before sign-up", onboarding.includes('className="onboard__maker"') && onboarding.includes("SOCIAL_CONTACTS.map") && onboarding.includes("EMAIL_CONTACT.href") && onboarding.includes("<BrandGlyph"));
}

// Simple site: no AI, chat, accounts, guides or backend
{
  const app = readFileSync("src/App.tsx", "utf8");
  const types = readFileSync("src/types.ts", "utf8");
  const store = readFileSync("src/lib/store.ts", "utf8");
  const vite = readFileSync("vite.config.ts", "utf8");
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string>; dependencies: Record<string, string>; devDependencies: Record<string, string> };
  const nutrition = readFileSync("src/pages/Nutrition.tsx", "utf8");
  const training = readFileSync("src/pages/Training.tsx", "utf8");
  const formDemo = readFileSync("src/components/FormDemo.tsx", "utf8");
  const activityLog = readFileSync("src/components/ActivityLog.tsx", "utf8");
  const profilePage = readFileSync("src/pages/Profile.tsx", "utf8");
  const about = readFileSync("src/pages/About.tsx", "utf8");
  const today = readFileSync("src/pages/Today.tsx", "utf8");

  // The only server code now is the email-keyed backup API (worker/index.ts, run as a Cloudflare
  // Worker with static assets); the old AI/account/delivery stack and its D1 store stay deleted.
  check("The old AI/chat/photo-meal/account/guide stack and backend are still gone; the Gemini coach is the only AI (Worker route + Coach tab present)", ["src/lib/ai.ts", "src/lib/chat.ts", "src/lib/mealPhoto.ts", "src/lib/account.tsx", "src/components/AccountPanel.tsx", "src/components/GuidePanel.tsx", "src/data/exerciseGuides.ts", "src/data/activityGuides.ts", "src/styles/guide.css", "shared", "server", "worker/store.ts", "worker/schema.sql", "scripts/preview-llm"].every((p) => !existsSync(join(process.cwd(), p))) && ["worker/coach.ts", "worker/index.ts", "src/pages/Coach.tsx", "src/lib/coach.ts", "src/styles/coach.css"].every((p) => existsSync(join(process.cwd(), p))) && /handleCoach/.test(readFileSync("worker/index.ts", "utf8")));
  check("Tabs are Today, Nutrition, Water, Training, Coach, About (Profile is top-bar only); Coach sits between Training and About", /export type Tab = "today" \| "nutrition" \| "water" \| "training" \| "coach" \| "profile" \| "about";/.test(types) && ["today", "nutrition", "water", "training", "coach", "about"].every((t) => app.includes(`id: "${t}"`)) && app.includes('{ id: "coach", label: "Coach", short: "Coach", icon: Sparkles }') && app.indexOf('id: "training"') < app.indexOf('id: "coach"') && app.indexOf('id: "coach"') < app.indexOf('id: "about"') && app.includes('{tab === "coach" && <Coach {...api} />}') && !/"coach"/.test(readFileSync("src/App.tsx", "utf8").match(/const AD_TABS[^;]*;?/)?.[0] ?? ""));
  check("Top bar navigation replaced the dark side rail", app.includes('className="topbar"') && app.includes('className="topnav"') && app.includes("topbar__profile") && !app.includes('className="rail"') && !app.includes("rail__nav") && !app.includes("mobile-bar"));
  check("App has six bottom tabs on phones (Today, Nutrition, Water, Train, Coach, About; Profile stays in the top bar)", app.includes("{TABS.map(({ id, short, icon: Icon }) => (") && !app.includes("mobile-avatar") && ["today", "nutrition", "water", "training", "coach", "about"].every((t) => app.includes(`id: "${t}"`)));
  check("State no longer carries old chat threads; the coach history lives in coachChats, and an older single coachChat is upgraded on load", !types.includes("ChatThread") && !types.includes("activeThread") && !store.includes("threads: []") && store.includes("LegacyState") && types.includes("coachChats: CoachChat[]") && types.includes("interface CoachChat {") && store.includes("coachChats: sanitizeCoachChats(parsed.coachChats, parsed.coachChat)") && /legacy/i.test(store.slice(store.indexOf("interface LegacyState"), store.indexOf("interface LegacyState") + 420)) === false);
  const verifySrc = readFileSync("scripts/verify.ts", "utf8");
  check("AI failure copy and coach answers are gone from the verify suite", !verifySrc.includes("coach" + "Answer(") && !verifySrc.includes("aiFailure" + "Reason(") && !verifySrc.includes("COACH_" + "CHIPS"));
  check("Nutrition offers library, custom and food-photo entries; photo recognition calls the Worker and no Gemini key or old photo-scan code is in the page", !nutrition.includes("mealPhoto") && nutrition.includes('type AddMode = "library" | "custom" | "photo";') && nutrition.includes('mode === "photo"') && nutrition.includes("<FoodPhotoPanel") && nutrition.includes("addPhotoEntries") && !nutrition.includes("photo-scan") && !nutrition.includes("Ask the coach") && !nutrition.includes("plan-note") && !/GEMINI|generativelanguage|AIza/.test(nutrition));
  check("No instructions, warning or rules panels in training, form demos or activities", !training.includes("GuidePanel") && !training.includes("exerciseGuide") && !training.includes("logger-guide") && !formDemo.includes("GuidePanel") && !formDemo.includes("form-demo__guide") && !activityLog.includes("GuidePanel") && !activityLog.includes("activityGuide"));
  check("Training form modal describes only the photo form and muscles", training.includes("photo form and working muscles") && !training.includes("instructions, warning, rules"));
  check("Today has no coach nudge or week strip", !today.includes("coach-nudge") && !today.includes("week-strip") && !today.includes("Ask the coach") && !today.includes("go(\"coach\")"));
  check("Profile hosts the optional Clerk sign-in and backup card; About explains browser storage and the email backup", profilePage.includes("<AccountCard account={state.account} onSync={syncAccount} notify={notify} profile={state.profile} />") && profilePage.includes("<CloudCard />") && !profilePage.includes("AccountPanel") && !profilePage.includes("chat history") && !about.includes("term: \"Coach\"") && about.includes("Sign-in is optional.") && about.replace(/\s+/g, " ").includes("stay in this browser on this device") && about.replace(/\s+/g, " ").includes("backs up your profile and logs under your email address") && about.replace(/\s+/g, " ").includes("Clerk handles it with Google, Apple or Microsoft") && !about.includes("No account needed"));
  check("No AI or backend leftovers in copy", ![nutrition, training, formDemo, activityLog, profilePage, about, today, app].some((src) => /AI coach|Ask the coach|Coach's (plate|nudge)|chat history|signed in/i.test(src)));
  check("Vite config is a plain React app whose only server hook proxies /api to the local Worker dev server", vite.includes("plugins: [react()]") && vite.includes('proxy: { "/api": "http://127.0.0.1:8787" }') && !vite.includes("GEMINI") && !vite.includes("PLUNK") && !vite.includes("coachApi") && !vite.includes("middleware"));
  check("Package scripts: no preview-LLM tooling, verify runs both suites, wrangler stays out of dependencies", Object.keys(pkg.scripts).join(",") === "dev,build,lint,preview,verify,dev:worker" && !("wrangler" in pkg.devDependencies) && !("wrangler" in pkg.dependencies) && pkg.scripts["dev:worker"] === "bun run build && bunx wrangler dev --port 8787" && pkg.scripts.verify === "bun scripts/verify.ts && bun scripts/verify-backup.ts");
  check("Bundle sources contain no AI key shapes", ["src/App.tsx", "src/lib/store.ts", "vite.config.ts", "scripts/verify.ts"].every((f) => !/AIza[0-9A-Za-z_-]{20,}|sk_[A-Za-z0-9]{20,}|re_[A-Za-z0-9]{20,}/.test(readFileSync(f, "utf8").replace(/AIza\[0-9A-Za-z_-\]\{20,\}/g, ""))));
  check("About still describes FORM with real library numbers and the maker's channels", about.includes("${EXERCISES.length} exercises") && about.includes("${FOODS.length} everyday foods") && about.includes("Custom session + split: pick push / pull / legs, upper / lower, full body + intervals or your own days") && !about.includes("ready-made sessions") && about.includes("LockKeyhole"));
  const water = readFileSync("src/pages/Water.tsx", "utf8");
  const css = (f: string) => readFileSync(`src/styles/${f}.css`, "utf8");
  check("Today and Training no longer suggest a ready-made session", !today.includes("session-tease") && !today.includes("Today's training") && !today.includes("Start today's session") && !today.includes("startSession") && !today.includes("Start session") && !training.includes("train-banner") && !training.includes("Start session") && !training.includes("startTemplate") && !training.includes("Today's suggestion") && !training.includes("today's suggestion"));
  check("Training history empty state points at custom sessions and plans", training.includes("Build a custom session or start a day from your plan."));
  check("Nutrition has no meal-plan suggestion card", !nutrition.includes("DietPlanCard") && !nutrition.includes("dietPlans") && !nutrition.includes("pickDietPlan") && !nutrition.includes("Meal plan") && !nutrition.includes("Keep a bottle nearby"));
  check("Water page has no sipping timetable, target formula or drink instructions", !water.includes("A day of sipping") && !water.includes("water-rhythm") && !water.includes("rhythm-list") && !water.includes("water-hero__target-note") && !water.includes("500 ml on waking") && !water.includes("glasses.") && !water.includes("35 ml per kg") && !water.includes("TimerReset"));
  check("Onboarding and Profile no longer promise diet-based meal plans", !readFileSync("src/components/Onboarding.tsx", "utf8").includes("Meal plans") && !readFileSync("src/components/Onboarding.tsx", "utf8").includes("suggestions") && !profilePage.includes("Meal plans follow"));
  check("Styles for the removed blocks are deleted", [["dashboard", ["today-grid", "session-tease", "session-meta", "exercise-mini-list"]], ["training", ["train-banner", "preview-row"]], ["nutrition", ["diet-card", "diet-meal", "diet-addons"]], ["water", ["water-grid", "water-rhythm", "rhythm-list", "rhythm-time", "water-fact", "water-hero__target-note"]], ["responsive", ["today-grid", "session-tease", "train-banner", "diet-card", "water-grid", "water-rhythm", "arc__missions"]]].every(([f, names]) => (names as string[]).every((n) => !css(f as string).includes(n))));
}

// Training divisions: gym / calisthenics, games, yoga and other activity
{
  const training = readFileSync("src/pages/Training.tsx", "utf8");
  const activityLog = readFileSync("src/components/ActivityLog.tsx", "utf8");
  const trainingCss = readFileSync("src/styles/training.css", "utf8");
  const activityCss = readFileSync("src/styles/activity.css", "utf8");
  const games = activitiesForDivision("games");
  const yoga = activitiesForDivision("yoga");
  const other = activitiesForDivision("other");
  const api: PageAPI = { state: emptyState, profile: base, update: () => undefined, notify: () => undefined, go: () => undefined };

  check("Every activity belongs to exactly one of games, yoga or other", [...games, ...yoga, ...other].length === ACTIVITIES.length && new Set([...games, ...yoga, ...other].map((a) => a.id)).size === ACTIVITIES.length && (["games", "yoga", "other"] as ActivityDivision[]).every((d) => activitiesForDivision(d).length > 0) && !(["gym"] as string[]).includes(activityDivision(games[0])), `${games.length}/${yoga.length}/${other.length}`);
  check("Games division is every field and racket sport", games.length === ACTIVITIES.filter((a) => a.kind === "field" || a.kind === "racket").length && games.every((a) => a.kind === "field" || a.kind === "racket") && ["football", "cricket", "basketball", "badminton", "tennis", "squash"].every((id) => games.some((a) => a.id === id)), `${games.length} games`);
  check("Yoga division is yoga and pilates only", yoga.map((a) => a.id).sort().join(",") === "pilates,yoga" && yoga.every((a) => a.kind === "fitness"), yoga.map((a) => a.id).join(","));
  check("Other activity holds walks, runs, swims, rides, winter days and studio classes", other.length === ACTIVITIES.length - games.length - yoga.length && ["walk", "run-easy", "swim", "cycle-leisure", "ski", "dance", "boxing"].every((id) => other.some((a) => a.id === id)) && other.every((a) => a.kind === "outdoor" || a.kind === "water" || a.kind === "wheels" || a.kind === "winter" || (a.kind === "fitness" && a.id !== "yoga" && a.id !== "pilates")), `${other.length} presets`);

  check("Training shows the four divisions as tabs in order", (() => {
    const tabBlock = training.match(/const DIVISIONS:[^=]*=\s*\[([\s\S]*?)\];/);
    const ids = tabBlock ? [...tabBlock[1].matchAll(/id:\s*"(\w+)"/g)].map((m) => m[1]) : [];
    return ids.join(",") === "gym,games,yoga,other" && training.includes('className={`division-tab ${isActive ? "is-active" : ""}`}') && training.includes("aria-pressed={isActive}") && training.includes('aria-label="Training divisions"');
  })());
  check("Gym is the default division and keeps the plan panel, library and aside", training.includes('useState<TrainingDivision>("gym")') && training.includes('{division === "gym" && (') && training.includes('className="panel plan-panel"') && training.includes('title={division === "yoga" ? "Yoga poses" : "Exercise library"}') && training.includes("<aside"));
  check("Yoga gets its own flows and a pose-only library", training.includes('const YOGA_TEMPLATES = TEMPLATES.filter((t) => t.id.startsWith("yoga-"))') && training.includes("const startFlow = async (template: SessionTemplate) => {") && training.includes("Start flow") && training.includes('{division === "yoga" && (') && training.includes('title={division === "yoga" ? "Yoga poses" : "Exercise library"}'));
  check("The gym library never lists yoga poses as gym moves", training.includes('type GymGroup = "all" | Exclude<ExerciseGroup, "yoga">;') && training.includes('const libraryGroup: "all" | ExerciseGroup = division === "yoga" ? "yoga" : filter;') && training.includes('const libUnit = division === "yoga" ? "poses" : "moves";'));
  check("Games, yoga and other each mount their own activity log", training.includes('{division !== "gym" && (') && training.includes("<ActivityLog") && training.includes("key={division}") && training.includes("division={division}") && /division === "gym" \|\| division === "yoga"\) && \(/.test(training));
  check("Activity log takes a division and filters presets, chips and week totals by it", activityLog.includes("division: ActivityDivision") && activityLog.includes("activitiesForDivision(division)") && activityLog.includes("ACTIVITY_KINDS.filter((k) => seen.includes(k))") && activityLog.includes("activityDivision(a) === division") && activityLog.includes("{kinds.length > 1 && ("));

  const logHtml = (division: "games" | "yoga" | "other") => renderToStaticMarkup(createElement(ConfirmProvider, null, createElement(ActivityLog, { ...api, division })));
  const gamesHtml = logHtml("games");
  const yogaHtml = logHtml("yoga");
  const otherHtml = logHtml("other");
  check("Pin helpers: games and other can pin, yoga cannot; toggle adds and removes; pinned items come first in pin order", canPinDivision("games") && canPinDivision("other") && !canPinDivision("yoga") && JSON.stringify(sanitizePins(["walk", "nope", 7, "walk", "yoga", "football"])) === JSON.stringify(["walk", "football"]) && JSON.stringify(sanitizePins("walk")) === "[]" && JSON.stringify(togglePin(["walk"], "football")) === JSON.stringify(["walk", "football"]) && JSON.stringify(togglePin(["walk", "football"], "walk")) === JSON.stringify(["football"]) && orderByPins(games, ["tennis", "football"]).slice(0, 3).map((a) => a.id).join(",") === "tennis,football,football-casual" && orderByPins(games, ["tennis", "football"]).length === games.length && orderByPins(games, ["tennis"]).map((a) => a.id).join(",") === ["tennis", ...games.filter((a) => a.id !== "tennis").map((a) => a.id)].join(",") && sanitizePins(Array.from({ length: 40 }, (_, i) => ACTIVITIES[i % ACTIVITIES.length].id)).length === MAX_PINS && togglePin(sanitizePins(Array.from({ length: 40 }, (_, i) => ACTIVITIES[i % ACTIVITIES.length].id)), "squash").length === MAX_PINS);
  check("ActivityLog offers the pin on games and other activity only, pins first, and asks before unpinning", activityLog.includes("const canPin = canPinDivision(division);") && activityLog.includes("const pin = async (activity: ActivityPreset) => {") && activityLog.includes("const ok = await askConfirm({") && activityLog.includes("title: `Unpin ${activity.name}?`") && activityLog.includes("body: `${activity.name} will go back to its usual place in the list.`") && activityLog.includes("confirmLabel: \"Unpin\"") && activityLog.includes("if (!ok) return;") && activityLog.includes("onClick={() => void pin(a)}") && activityLog.indexOf("const ok = await askConfirm({") < activityLog.indexOf("pins: sanitizePins(togglePin(s.pins, activity.id))") && !activityLog.includes("onClick={() => pin(a)}") && activityLog.includes("orderByPins(list, pins)") && activityLog.includes("className=\"activity-pin\"") && activityLog.includes("aria-pressed={isPinned}") && activityLog.includes("aria-label={isPinned ? `Unpin ${a.name}` : `Pin ${a.name} to the top`}") && activityLog.includes("{canPin && (") && activityLog.includes("Pin your usual") && activityLog.includes("update((s) => ({ ...s, pins: sanitizePins(togglePin(s.pins, activity.id)) }))") && activityLog.includes("notify(on ? `Pinned “${activity.name}”.` : `Unpinned “${activity.name}”.`)") && !activityLog.includes("activity-tile__add") && !activityLog.includes("\n              <button type=\"button\" className=\"activity-pin\"\n                aria-pressed={isPinned}\n                aria-label={isPinned ? `Unpin ${a.name}` : `Pin ${a.name} to the top`}\n                title={isPinned ? \"Unpin\" : \"Pin to the top\"}\n                onClick={() => pin(a)}\n              >\n                <Pin size={13} fill={isPinned ? \"currentColor\" : \"none\"} />\n              </button>\n            </div>\n          );\n        })}\n        {list.length === 0 && <p className=\"activity-empty\">Nothing matches “{query}”. Try a broader word.</p>}\n      </div>\n\n      <div className=\"activity-grid\">") && (yogaHtml.includes("activity-pin") === false));
  check("Games log renders games only, with team and racket chips", gamesHtml.includes('aria-label="Games"') && gamesHtml.includes("Football / soccer") && gamesHtml.includes("Badminton, singles") && gamesHtml.includes("Team &amp; field") && gamesHtml.includes("Racket") && gamesHtml.includes("Everything") && !gamesHtml.includes("Walking, brisk") && !gamesHtml.includes("Swimming, laps") && !gamesHtml.includes("<strong>Yoga</strong>"));
  check("Yoga log renders yoga and pilates with no kind chips", yogaHtml.includes("Yoga &amp; pilates") && yogaHtml.includes("<strong>Yoga</strong>") && yogaHtml.includes("<strong>Pilates</strong>") && !yogaHtml.includes("Everything") && !yogaHtml.includes("Football / soccer") && !yogaHtml.includes("Walking, brisk"));
  check("Other activity log renders the rest and leaves games and yoga classes out", otherHtml.includes("Other activity") && otherHtml.includes("Walking, brisk") && otherHtml.includes("Swimming, laps") && otherHtml.includes("Skiing, downhill") && otherHtml.includes("Everything") && otherHtml.includes("Out &amp; about") && !otherHtml.includes("Football / soccer") && !otherHtml.includes("Badminton, singles") && !otherHtml.includes("<strong>Yoga</strong>"));
  check("Pin buttons render on game and other-activity tiles only, not on yoga", gamesHtml.includes('class="activity-pin"') && gamesHtml.includes('aria-label="Pin Football / soccer to the top"') && gamesHtml.includes('aria-pressed="false"') && gamesHtml.includes("Pin your usual games to keep them at the top.") && otherHtml.includes('aria-label="Pin Walking, brisk to the top"') && otherHtml.includes("Pin your usual activities to keep them at the top.") && !yogaHtml.includes("activity-pin") && !yogaHtml.includes("Pin your usual") && !gamesHtml.includes("activity-tile__add"));
  check("Pinned tiles render first with a pressed pin, and the hint goes away", (() => {
    const pinnedHtml = renderToStaticMarkup(createElement(ConfirmProvider, null, createElement(ActivityLog, { ...api, state: { ...emptyState, pins: ["swim", "walk"] }, division: "other" })));
    const firstTile = pinnedHtml.indexOf('activity-tile-wrap is-pinned');
    const swimAt = pinnedHtml.indexOf("<strong>Swimming, laps</strong>");
    const walkAt = pinnedHtml.indexOf("<strong>Walking, brisk</strong>");
    const dogAt = pinnedHtml.indexOf("<strong>Dog walk</strong>");
    return firstTile !== -1 && swimAt !== -1 && walkAt !== -1 && swimAt < walkAt && walkAt < dogAt && pinnedHtml.includes('class="activity-pin" aria-pressed="true" aria-label="Unpin Swimming, laps"') && pinnedHtml.indexOf("is-pinned") < dogAt && !pinnedHtml.includes("Pin your usual") && (pinnedHtml.match(/aria-label="Unpin /g) ?? []).length === 2 && (pinnedHtml.match(/class="activity-pin" aria-pressed="true"/g) ?? []).length === 2;
  })());
  check("Activity pin styles exist and the old add circle is gone", activityCss.includes(".activity-tile-wrap") && activityCss.includes(".activity-pin[aria-pressed=\"true\"]") && activityCss.includes(".activity-pin:focus-visible") && activityCss.includes(".activity-pin-hint") && !activityCss.includes("activity-tile__add"));
  check("Division tabs and flow cards are styled, with phone and reduced-motion rules", trainingCss.includes(".division-tabs") && trainingCss.includes(".division-tab.is-active") && trainingCss.includes(".flow-grid") && trainingCss.includes(".flow-card") && /@media \(max-width: 900px\) \{\s*\.division-tabs \{\s*grid-template-columns: repeat\(2/.test(trainingCss) && /@media \(prefers-reduced-motion: reduce\) \{\s*\.division-tab,\s*\.division-tab__icon \{\s*transition: none;/.test(trainingCss));
  // Activity history: every game, yoga class and other entry is kept and listed by division
  const activityHistorySrc = readFileSync("src/components/ActivityHistory.tsx", "utf8");
  const activityHistoryLib = readFileSync("src/lib/activityHistory.ts", "utf8");
  const activitySrc = readFileSync("src/data/activities.ts", "utf8");
  const act = (id: string, date: string, activityId: string, name: string, kind: ActivityKind, minutes: number, kcal: number, extra: Partial<ActivityEntry> = {}): ActivityEntry => ({ id, date, activityId, name, kind, minutes, intensity: "steady", kcal, met: 5, ...extra });
  const sampleActs: ActivityEntry[] = [
    act("act_k2", "2026-12-31", "badminton", "Badminton, singles", "racket", 45, 250),
    act("act_k1", "2026-12-31", "football", "Football / soccer", "field", 60, 468),
    act("act_g3", "2026-12-30", "cricket", "Cricket, casual", "field", 90, 560, { intensity: "hard" }),
    act("act_g4", "2026-12-20", "tennis", "Tennis, singles", "racket", 60, 420),
    act("act_g5", "2026-11-15", "football", "Football / soccer", "field", 70, 540),
    act("act_g6", "2026-10-05", "squash", "Squash", "racket", 40, 380),
    act("act_y1", "2026-12-31", "yoga", "Yoga", "fitness", 60, 200),
    act("act_y2", "2026-11-11", "pilates", "Pilates", "fitness", 45, 150),
    act("act_o1", "2026-12-31", "walk", "Walking, brisk", "outdoor", 30, 110),
    act("act_o2", "2026-11-20", "swim", "Swimming, laps", "water", 40, 380),
  ];
  const divActs = (d: ActivityDivision) => sampleActs.filter((a) => activityDivision(a) === d);
  check("A logged entry belongs to its preset's division: the entry id is not the preset id", activitySrc.includes('const presetId = "activityId" in activity ? activity.activityId : activity.id;') && divActs("games").map((a) => a.id).join(",") === "act_k2,act_k1,act_g3,act_g4,act_g5,act_g6" && divActs("yoga").map((a) => a.activityId).join(",") === "yoga,pilates" && divActs("other").map((a) => a.activityId).join(",") === "walk,swim" && activityDivision({ activityId: "yoga", kind: "fitness" }) === "yoga" && activityDivision({ activityId: "dance", kind: "fitness" }) === "other" && activityDivision({ id: "yoga", kind: "fitness" }) === "yoga" && activityDivision({ id: "pilates", kind: "fitness" }) === "yoga" && activityDivision({ activityId: "football", kind: "field" }) === "games" && activityDivision({ activityId: "walk", kind: "outdoor" }) === "other" && activityLog.includes("activityDivision(a) === division"));
  const groups = groupActivitiesByMonth(divActs("games"));
  check("History keeps every entry, newest day first, grouped by month with minutes and calories per month", groups.map((g) => g.label).join(" | ") === "December 2026 | November 2026 | October 2026" && groups[0].entries.map((e) => e.id).join(",") === "act_k2,act_k1,act_g3,act_g4" && groups[0].minutes === 255 && groups[0].kcal === 1698 && groups[1].entries.length === 1 && groups[2].entries[0].activityId === "squash" && groups.map((g) => g.entries.length).join(",") === "4,1,1" && groupActivitiesByMonth(divActs("yoga")).map((g) => g.label + ":" + g.entries.map((e) => e.activityId).join("+")).join(" | ") === "December 2026:yoga | November 2026:pilates" && groupActivitiesByMonth([]).length === 0 && sortActivities(sampleActs).map((a) => a.id).slice(0, 4).join(",") === "act_y1,act_o1,act_k2,act_k1" && activityMonthKey("nope") === "earlier" && activityMonthLabel("earlier") === "Earlier" && activityMonthLabel("2026-12") === "December 2026" && activityDateText("2026-12-31") === "Thu 31 Dec 2026" && activityDateText("2025-01-07") === "Tue 7 Jan 2025" && JSON.stringify(ACTIVITY_HISTORY_TITLE) === JSON.stringify({ games: "Games history", yoga: "Yoga & pilates history", other: "Other activity history" }));
  const bookHtml = renderToStaticMarkup(createElement(ActivityHistoryBody, { entries: divActs("games"), division: "games", onDelete: () => undefined }));
  const bookNoDel = renderToStaticMarkup(createElement(ActivityHistoryBody, { entries: divActs("yoga"), division: "yoga" }));
  const bookEmpty = renderToStaticMarkup(createElement(ActivityHistoryBody, { entries: [], division: "other" }));
  check("History dialog body shows totals, every month and every entry with a delete on each when asked", bookHtml.includes("activity-book__totals") && bookHtml.includes("<dt>Entries</dt><dd>6</dd>") && bookHtml.includes("<dt>Minutes</dt><dd>365</dd>") && bookHtml.includes("<dt>Energy</dt><dd>2,618<small> kcal</small></dd>") && bookHtml.includes("<dt>Logging since</dt><dd class=\"activity-book__since\">October 2026</dd>") && bookHtml.includes("October 2026") && (bookHtml.match(/activity-book__month/g) ?? []).length === 3 && ["December 2026", "November 2026", "October 2026", "Badminton, singles", "Cricket, casual", "Squash", "Thu 31 Dec 2026", "Mon 5 Oct 2026"].every((t) => bookHtml.includes(t)) && (bookHtml.match(/class="activity-book-row"/g) ?? []).length === 6 && (bookHtml.match(/activity-book-row__del/g) ?? []).length === 6 && bookHtml.includes('aria-label="Delete Squash from Mon 5 Oct 2026"') && bookHtml.includes("newest first. Every entry is kept for good.") && !bookHtml.includes("Pilates") && !bookHtml.includes("Walking, brisk"));
  check("History rows leave the delete off when no handler is given, and an empty history says so", !bookNoDel.includes("activity-book-row__del") && (bookNoDel.match(/class="activity-book-row"/g) ?? []).length === 2 && bookNoDel.includes("Pilates") && !bookNoDel.includes("Squash") && bookEmpty.includes("No history yet") && bookEmpty.includes(ACTIVITY_HISTORY_EMPTY.other) && !bookEmpty.includes("activity-book-row") && !bookEmpty.includes("activity-book__totals") && activityHistorySrc.includes("export function ActivityHistoryDialog(") && activityHistorySrc.includes("export function ActivityHistoryBody(") && activityHistorySrc.includes("export function ActivityHistoryPreview(") && activityHistorySrc.includes('wide') && activityHistorySrc.includes("activity-book-row__del"));
  const previewHtml = renderToStaticMarkup(createElement(ActivityHistoryPreview, { entries: divActs("games"), today: "2026-12-31", onDelete: () => undefined }));
  const previewToday = renderToStaticMarkup(createElement(ActivityHistoryPreview, { entries: [sampleActs[6]], today: "2026-12-31", onDelete: () => undefined }));
  const previewEmpty = renderToStaticMarkup(createElement(ActivityHistoryPreview, { entries: [], today: "2026-12-31", onDelete: () => undefined }));
  const previewMany = renderToStaticMarkup(createElement(ActivityHistoryPreview, { entries: [...divActs("games"), act("act_g0", "2026-09-01", "tennis", "Tennis, doubles", "racket", 50, 300), act("act_gm", "2026-08-01", "football", "Football / soccer", "field", 30, 200)], today: "2026-12-31", onDelete: () => undefined }));
  check("The history panel lists the five newest entries from earlier days, never today's, and notes when there are more", (previewHtml.match(/activity-book-row__del/g) ?? []).length === 4 && !previewHtml.includes("Badminton, singles") && previewHtml.includes("Cricket, casual") && previewHtml.includes("Squash") && previewHtml.includes("Mon 5 Oct 2026") && !previewHtml.includes("from earlier days") && previewToday.includes("Nothing from earlier days yet") && !previewToday.includes("activity-book-row__del") && previewEmpty.includes("Nothing logged yet") && (previewMany.match(/activity-book-row__del/g) ?? []).length === 5 && previewMany.includes("from earlier days") && previewMany.includes("kept for good") && (previewMany.match(/<strong>Football \/ soccer<\/strong>/g) ?? []).length === 1 && previewMany.includes("<strong>Tennis, doubles</strong>") && !previewMany.includes("Aug 2026"));
  check("The activity log shows that history under Today, with the all-time count, and deletes through the same confirm as Today's rows", activityLog.includes('import { ActivityHistoryDialog, ActivityHistoryPreview } from "./ActivityHistory";') && activityLog.includes('import { activityDateText, sortActivities } from "../lib/activityHistory";') && activityLog.includes("const history = useMemo(") && activityLog.includes("sortActivities(state.activities.filter((a) => activityDivision(a) === division))") && activityLog.includes('<div className="activity-history">') && activityLog.includes("<strong>History</strong>") && activityLog.includes("<ActivityHistoryPreview entries={history} today={today} onDelete={(a) => void remove(a)} />") && activityLog.includes("<ActivityHistoryDialog") && activityLog.includes("entries={history}") && activityLog.includes("division={division}") && activityLog.includes("const remove = async (entry: ActivityEntry) => {") && activityLog.includes('title: "Remove this activity?"') && activityLog.includes("will be taken out of your log and its calories removed from your totals.") && activityLog.includes('detail: "Your other entries stay exactly as they are. This cannot be undone."') && activityLog.includes('notify("Activity removed from your history.")') && activityLog.includes("s.activities.filter((a) => a.id !== entry.id)") && !/s\.activities\.(slice|splice|length = )/.test(activityLog) && (activityLog.match(/void remove\(a\)/g) ?? []).length >= 2 && activityLog.includes("Open history") && activityLog.includes("activity-history__all-label") && !activityLog.includes("slice(0, 5)") && activityHistorySrc.includes("earlier.slice(0, 5)"));
  check("Activity history helpers stay pure and the dialog renders outside the panel through the wide modal", activityHistoryLib.includes("export function groupActivitiesByMonth") && activityHistoryLib.includes("export function sortActivities") && activityHistoryLib.includes("export function activityDateText") && !/from "\.\.\/components|react|lucide/.test(activityHistoryLib) && activityHistorySrc.includes("groupActivitiesByMonth(entries)") && activityHistorySrc.includes('title="Delete from history"') && activityHistorySrc.includes("<Modal") && activityHistorySrc.includes("wide") && !activityHistorySrc.includes("localStorage") && !activityLog.includes("formProfile"));
  check("Activity history has panel, dialog, phone and reduced-motion styles, with larger delete targets on touch", activityCss.includes(".activity-history {") && activityCss.includes(".activity-history__head {") && activityCss.includes(".activity-history__all {") && activityCss.includes(".activity-history__all em {") && activityCss.includes(".activity-history__list li {") && activityCss.includes(".activity-book {") && activityCss.includes(".activity-book__totals {") && activityCss.includes(".activity-book-row {") && activityCss.includes(".activity-book-row__del {") && /@media \(max-width: 560px\) \{[\s\S]*?\.activity-book__totals \{[\s\S]*?repeat\(2, minmax\(0, 1fr\)\)/.test(activityCss) && /@media \(pointer: coarse\) \{[\s\S]*?\.activity-book-row__del \{[\s\S]*?width: 40px;[\s\S]*?height: 40px;/.test(activityCss) && /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.activity-history__all,/.test(activityCss) && /@media \(pointer: coarse\) \{[\s\S]*?\.activity-history__all \{[\s\S]*?min-height: 44px;/.test(activityCss));
  check("README documents the per-division activity history and how it is opened", (() => { const plain = readFileSync("README.md", "utf8").replace(/\s+/g, " "); return plain.includes("**History** under each activity list keeps every entry you log for that division") && plain.includes("**Open history** opens the full log") && plain.includes("Games history") && plain.includes("Yoga & pilates history") && plain.includes("Other activity history") && plain.includes("grouped by month, newest first") && plain.includes("Trash on any row removes that one entry after a confirmation"); })());
}

// Sign-in: optional Clerk session; profile and logs stay in this browser
{
  const clerkSrc = readFileSync("src/lib/clerk.ts", "utf8");
  const mainSrc = readFileSync("src/main.tsx", "utf8");
  const accountCard = readFileSync("src/components/AccountCard.tsx", "utf8");
  const storeSrc = readFileSync("src/lib/store.ts", "utf8");
  const typesSrc = readFileSync("src/types.ts", "utf8");
  const profileSrc = readFileSync("src/pages/Profile.tsx", "utf8");
  const profileCss = readFileSync("src/styles/profile.css", "utf8");
  const aboutSrc = readFileSync("src/pages/About.tsx", "utf8");
  const readme = readFileSync("README.md", "utf8");
  const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { dependencies?: Record<string, string> };

  check("Clerk's React SDK is a runtime dependency", Boolean(pkg.dependencies?.["@clerk/react"]));
  check("Sign-in accepts only Clerk publishable keys, never secret keys", isClerkPublishableKey("pk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk") && isClerkPublishableKey(" pk_live_AbCdEfGhIjKlMnOpQrStUvWx ") && !isClerkPublishableKey("") && !isClerkPublishableKey(undefined) && !isClerkPublishableKey("sk_test_ZXhhbXBsZS5jbGVyay5hY2NvdW50cy5kZXYk") && !isClerkPublishableKey("pk_test_short") && !isClerkPublishableKey("pk_prod_AbCdEfGhIjKlMnOpQrStUvWx"));
  check("Publishable key is read as a literal import.meta.env.VITE_CLERK_PUBLISHABLE_KEY member so Vite inlines it", clerkSrc.includes("const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;") && !/const meta = import\.meta/.test(clerkSrc));
  check("ClerkProvider wraps the app only when a publishable key is configured", mainSrc.includes("const publishableKey = clerkPublishableKey();") && mainSrc.includes("<ClerkProvider publishableKey={publishableKey} afterSignOutUrl={profileUrl()}>") && /publishableKey \? \([\s\S]*<ClerkProvider[\s\S]*<App \/>[\s\S]*\) : \([\s\S]*<App \/>/.test(mainSrc));
  check("The hand-rolled Google/Apple OAuth and token verification are gone", !existsSync("src/lib/auth.ts") && !/accounts\.google\.com\/gsi|appleid\.apple\.com|initTokenClient|verifyAppleIdToken|signInWithProvider/.test(accountCard + mainSrc + clerkSrc));
  check("No secret key, client secret or API route in the sign-in code", ![clerkSrc, accountCard, mainSrc].some((src) => /\bsk_(test|live)_|client_secret|GOCSPX-|PRIVATE KEY/.test(src)) && !/["'`]\/api\//.test(clerkSrc + accountCard));

  const cardHtml = renderToStaticMarkup(createElement(ConfirmProvider, null, createElement(AccountCard, { notify: () => undefined, publishableKey: null })));
  check("Without a key the account card shows one disabled Sign in button and a Clerk setup note", cardHtml.includes("Sign in") && (cardHtml.match(/disabled=""/g) ?? []).length === 1 && cardHtml.includes("switches on once a Clerk publishable key is set for this site") && cardHtml.includes("to sign in or sign up with Google, Apple, Microsoft, email, phone number or username") && cardHtml.includes("Signing in backs up your profile and logs under your email") && !cardHtml.includes("Sign out") && !cardHtml.includes("Sign in with Google"));
  check("Sign-in and sign-up offer Google, Apple, Microsoft, email, phone number and username through Clerk", JSON.stringify(SOCIAL_PROVIDERS.map((s) => s.method)) === JSON.stringify(["google", "apple", "microsoft"]) && accountCard.includes('email: "Email address"') && accountCard.includes('phone: "Phone number"') && accountCard.includes('username: "Username"') && accountCard.includes("sign in or sign up with {METHODS_COPY}") && aboutSrc.replace(/\s+/g, " ").includes("Clerk handles it with Google, Apple or Microsoft, or your email, phone number or username") && /switch on \*\*Google\*\*, \*\*Apple\*\* and\s+\*\*Microsoft\*\*/.test(readme) && /\*\*Email address\*\*,\s+\*\*Phone number\*\* and \*\*Username\*\*/.test(readme) && readme.includes("sign in **or sign up**") && /one of email address or phone number, or both/.test(readme) && /SMS allowlist/.test(readme));
  check("With Clerk the account card uses Clerk's modal, user and session hooks, and signs out after a confirm", accountCard.includes('<SignInButton mode="modal" fallbackRedirectUrl={profileUrl()} signUpFallbackRedirectUrl={profileUrl()}>') && accountCard.includes("const { isLoaded, isSignedIn, user } = useUser();") && accountCard.includes("const { session } = useSession();") && accountCard.includes("await signOut({ redirectUrl: profileUrl() });") && accountCard.includes("useConfirm()") && accountCard.includes('title: "Sign out?"') && accountCard.includes("Your profile and logs stay exactly as they are.") && accountCard.includes("onSync?.(snapshot);") && accountCard.includes("if (!isLoaded) return;") && accountCard.includes("const { signOut, openUserProfile } = useClerk();") && accountCard.includes("onClick={() => openUserProfile()}") && accountCard.includes("Manage account") && accountCard.includes("Delete account") && accountCard.includes("await user.delete();") && accountCard.includes('title: "Delete your account?"') && accountCard.includes("This permanently deletes your Clerk account") && accountCard.includes("Your profile and logs on this device stay exactly as they are.") && accountCard.includes("to change your email, username (user ID), phone number or password") && /account-card__danger:hover:not\(:disabled\)/.test(profileCss) && readme.includes("**Allow users to delete their accounts**") && readme.includes("**Manage account**") && readme.includes("**Delete account**") && aboutSrc.replace(/\s+/g, " ").includes("You can change your email, username, phone number or password — or delete your account — from Profile."));

  const sampleUser = {
    id: "user_2abcDEF123",
    fullName: "Asha Rao",
    username: "asha",
    imageUrl: "https://img.clerk.com/eyJ0eXBlIjoicHJveHkifQ",
    primaryEmailAddress: { emailAddress: "Asha@Example.com" },
    primaryPhoneNumber: { phoneNumber: "+91 98765 43210" },
    externalAccounts: [{ provider: "microsoft" }, { provider: "google" }, { provider: "github" }],
  };
  const sampleSession = { id: "sess_1", status: "active", lastActiveAt: new Date(1700000000000), expireAt: new Date(1700086400000) };
  const snap = buildAccountSnapshot(sampleUser, sampleSession);
  check("A Clerk user and session become a snapshot: social methods first, then username, phone, email", snap?.userId === "user_2abcDEF123" && snap.name === "Asha Rao" && snap.username === "asha" && snap.email === "asha@example.com" && snap.phone === "+91 98765 43210" && JSON.stringify(snap.methods) === JSON.stringify(["microsoft", "google", "username", "phone", "email"]) && snap.session?.id === "sess_1" && snap.session.status === "active" && snap.session.lastActiveAt === 1700000000000 && snap.session.expireAt === 1700086400000 && snap.signedInAt === 1700000000000);
  const snapAgain = buildAccountSnapshot(sampleUser, sampleSession, snap ?? undefined);
  const snapNext = buildAccountSnapshot(sampleUser, { ...sampleSession, id: "sess_2", lastActiveAt: new Date(1700050000000) }, snap ?? undefined);
  check("The snapshot is identical for the same Clerk state and keeps its start time only within one session", JSON.stringify(snapAgain) === JSON.stringify(snap) && snapNext?.signedInAt === 1700050000000 && snapNext.session?.id === "sess_2" && buildAccountSnapshot(sampleUser, null, snap ?? undefined)?.session === undefined);
  const plainSnap = buildAccountSnapshot({ ...sampleUser, fullName: null, username: null, primaryEmailAddress: { emailAddress: "only@example.com" }, primaryPhoneNumber: null, externalAccounts: [] }, null);
  const bareSnap = buildAccountSnapshot({ ...sampleUser, fullName: null, username: null, primaryEmailAddress: null, primaryPhoneNumber: null, externalAccounts: [] }, null);
  check("Email-only and bare Clerk accounts still get a sane snapshot", JSON.stringify(plainSnap?.methods) === JSON.stringify(["email"]) && plainSnap.session === undefined && plainSnap.signedInAt === 0 && plainSnap.name === "" && JSON.stringify(bareSnap?.methods) === JSON.stringify(["other"]));

  const goodAccount = sanitizeAccount({ userId: " user_2abcDEF123 ", name: " Asha Rao ", username: "@asha", email: " Asha@Example.com ", phone: "+91 98765 43210", picture: "https://img.clerk.com/eyJ0eXBlIjoicHJveHkifQ", methods: ["google", "username", "google", "fax", "email"], session: { id: " sess_1 ", status: "active", lastActiveAt: 1700000000000.4, expireAt: 1700086400000, extra: "drop" }, signedInAt: 1700000000000, extra: "drop" });
  check("Saved account snapshots keep only the known, well-formed fields", goodAccount?.userId === "user_2abcDEF123" && goodAccount.name === "Asha Rao" && goodAccount.username === "asha" && goodAccount.email === "asha@example.com" && goodAccount.phone === "+91 98765 43210" && goodAccount.picture === "https://img.clerk.com/eyJ0eXBlIjoicHJveHkifQ" && JSON.stringify(goodAccount.methods) === JSON.stringify(["google", "username", "email"]) && goodAccount.session?.id === "sess_1" && goodAccount.session?.lastActiveAt === 1700000000000 && !("extra" in goodAccount) && !("extra" in (goodAccount.session ?? {})) && goodAccount.signedInAt === 1700000000000);
  const minimalAccount = sanitizeAccount({ userId: "user_abc", name: "n".repeat(200), username: "@" + "u".repeat(100), email: "nope", phone: "call me", picture: "http://insecure.test/p.png", methods: ["fax"] });
  check("Saved account snapshots cap long fields and drop bad emails, phones, pictures and methods", minimalAccount?.name.length === 120 && minimalAccount.username?.length === 60 && minimalAccount.email === undefined && minimalAccount.phone === undefined && minimalAccount.picture === undefined && JSON.stringify(minimalAccount.methods) === JSON.stringify(["other"]));
  check("Old hand-rolled accounts and malformed snapshots are rejected", sanitizeAccount({ provider: "google", sub: "g-1", email: "asha@example.com", name: "Asha" }) === null && sanitizeAccount({ userId: "not-a-clerk-id" }) === null && sanitizeAccount({ userId: "user_" }) === null && sanitizeAccount(null) === null && sanitizeAccount("x") === null);
  check("A synced Clerk account survives a store round-trip; legacy or broken ones are dropped on load", (() => {
    const kept = normalizeState({ ...emptyState, account: goodAccount } as never);
    const legacy = normalizeState({ ...emptyState, account: { provider: "google", sub: "g-1", email: "asha@example.com", name: "Asha" } } as never);
    const broken = normalizeState({ ...emptyState, account: { userId: "user_abc", email: "not-an-email", phone: "x" } } as never);
    return kept.version === 6 && kept.account?.userId === "user_2abcDEF123" && kept.account?.session?.id === "sess_1" && kept.account?.email === "asha@example.com" && legacy.account === undefined && !("account" in legacy) && broken.account?.userId === "user_abc" && broken.account?.email === undefined && broken.account?.phone === undefined;
  })());
  check("Profile mirrors the Clerk snapshot into FORM's saved state and ignores unchanged ones", profileSrc.includes("<AccountCard account={state.account} onSync={syncAccount} notify={notify} profile={state.profile} />") && profileSrc.includes("const syncAccount = (account: SyncedAccount | null) =>") && profileSrc.includes("if (JSON.stringify(s.account ?? null) === JSON.stringify(account ?? null)) return s;") && !/AuthAccount|AuthProvider/.test(accountCard + profileSrc + storeSrc + typesSrc) && !accountCard.includes("localStorage"));
  check("Account card shows the synced details: username, email, phone, methods and session", accountCard.includes('rows.push(["Methods", snapshot.methods.map((m) => METHOD_LABEL[m]).join(" · ")]);') && accountCard.includes('rows.push(["Username", handle]);') && accountCard.includes('rows.push(["Email", snapshot.email]);') && accountCard.includes('rows.push(["Phone", snapshot.phone]);') && accountCard.includes('rows.push(["Session",') && accountCard.includes("Synced from Clerk and saved with your data in this browser."));
  check("Account card and About say sign-in is optional, handled by Clerk, backed up under your email and otherwise in this browser", cardHtml.includes("Optional. Signing in backs up your profile and logs under your email, so they come back when you sign in on a new device.") && accountCard.replace(/\s+/g, " ").includes("backs up your profile and logs under your email") && aboutSrc.includes("Sign-in is optional.") && aboutSrc.replace(/\s+/g, " ").includes("stay in this browser on this device"));
  check("Profile hosts the account card above the preview", profileSrc.indexOf("<AccountCard account={state.account} onSync={syncAccount} notify={notify} profile={state.profile} />") > 0 && profileSrc.indexOf("<AccountCard account={state.account} onSync={syncAccount} notify={notify} profile={state.profile} />") < profileSrc.indexOf('className="preview-card"'));
  const cloudBridge = readFileSync("src/components/CloudBridge.tsx", "utf8");
  const sampleProfile: Profile = { name: "Asha Mary Rao", sex: "female", birthDate: "1996-05-02", heightCm: 164, weightKg: 62, activity: "moderate", goal: "maintain", units: "metric", diet: "veg" };
  const splitOne = splitAccountName("Asha");
  const splitTwo = splitAccountName("Asha Rao");
  const splitThree = splitAccountName("Asha Mary Rao");
  const splitMany = splitAccountName("  Asha  Mary  Jane Rao ");
  const splitNone = splitAccountName("   ");
  check("Names split into first, middle and last: one word is a first name, two are first and last, more keep everything between as the middle name", splitOne.firstName === "Asha" && splitOne.middleName === "" && splitOne.lastName === "" && splitTwo.firstName === "Asha" && splitTwo.middleName === "" && splitTwo.lastName === "Rao" && splitThree.firstName === "Asha" && splitThree.middleName === "Mary" && splitThree.lastName === "Rao" && splitMany.firstName === "Asha" && splitMany.middleName === "Mary Jane" && splitMany.lastName === "Rao" && splitNone.firstName === "" && splitNone.middleName === "" && splitNone.lastName === "");
  const wantMeta: AccountProfile = { firstName: "Asha", middleName: "Mary", lastName: "Rao", birthDate: "1996-05-02", gender: "female", heightCm: 164, weightKg: 62, units: "metric", activity: "moderate", goal: "maintain" };
  const meta = accountProfileMeta(sampleProfile);
  check("The account profile carries name parts, date of birth, gender, measurements, units, activity and goal — and nothing else", JSON.stringify(meta) === JSON.stringify(wantMeta) && !("diet" in meta) && !("updatedAt" in meta) && JSON.stringify(accountProfileMeta({ ...sampleProfile, name: "Asha Rao", sex: "male", units: "imperial", activity: "high", goal: "gain", birthDate: "1990-01-31", heightCm: 180, weightKg: 80 })) === JSON.stringify({ firstName: "Asha", middleName: "", lastName: "Rao", birthDate: "1990-01-31", gender: "male", heightCm: 180, weightKg: 80, units: "imperial", activity: "high", goal: "gain" }));
  const freshPatch = accountProfilePatch({ firstName: null, lastName: null, unsafeMetadata: null }, meta);
  check("A fresh Clerk user gets the first and last name plus unsafeMetadata.formProfile with the rest", JSON.stringify(freshPatch) === JSON.stringify({ firstName: "Asha", lastName: "Rao", unsafeMetadata: { formProfile: wantMeta } }) && JSON.stringify(accountProfilePatch({}, meta)) === JSON.stringify(freshPatch));
  const keptPatch = accountProfilePatch({ firstName: "Asha", lastName: "Rao", unsafeMetadata: { theme: "dark", formProfile: { ...wantMeta, goal: "lose" } } }, meta);
  check("Updating the account profile keeps other unsafe metadata and replaces only formProfile", JSON.stringify(keptPatch) === JSON.stringify({ firstName: "Asha", lastName: "Rao", unsafeMetadata: { theme: "dark", formProfile: wantMeta } }));
  const reordered = { goal: "maintain", activity: "moderate", units: "metric", weightKg: 62, heightCm: 164, gender: "female", birthDate: "1996-05-02", lastName: "Rao", middleName: "Mary", firstName: "Asha" };
  check("An account already in step needs no update, whatever the key order or extra metadata", accountProfilePatch({ firstName: "Asha", lastName: "Rao", unsafeMetadata: { formProfile: reordered, theme: "dark" } }, meta) === null && accountProfilePatch({ firstName: "Asha", lastName: "Rao", unsafeMetadata: { formProfile: wantMeta } }, meta) === null);
  const lighter = accountProfilePatch({ firstName: "Asha", lastName: "Rao", unsafeMetadata: { formProfile: wantMeta, theme: "dark" } }, accountProfileMeta({ ...sampleProfile, weightKg: 60 }));
  check("A changed weight updates formProfile on the account and leaves the name and other metadata alone", lighter !== null && lighter.firstName === "Asha" && lighter.lastName === "Rao" && JSON.stringify(lighter.unsafeMetadata) === JSON.stringify({ formProfile: { ...wantMeta, weightKg: 60 }, theme: "dark" }) && accountProfilePatch({ firstName: null, lastName: "Rao", unsafeMetadata: { formProfile: wantMeta } }, meta)?.firstName === "Asha" && accountProfilePatch({ firstName: "Asha", lastName: null, unsafeMetadata: { formProfile: wantMeta } }, meta)?.lastName === "Rao");
  check("The account card mirrors the FORM profile onto the signed-in Clerk user after a short pause and offers a retry on failure", /void user\s*\.update\(patch\)/.test(accountCard) && accountCard.includes("window.setTimeout(") && accountCard.includes("}, 900);") && accountCard.includes('setProfileSync("saving")') && accountCard.includes('setProfileSync("error")') && accountCard.includes('setProfileSync("synced")') && accountCard.includes("setProfileAttempt((n) => n + 1)") && accountCard.includes("Try again") && accountCard.includes("[isLoaded, isSignedIn, user, profileKey, profileAttempt]") && accountCard.includes("if (!isLoaded || !isSignedIn || !user || !profileKey) return;") && accountCard.includes("const pendingPatch = mirrorMeta && user ? accountProfilePatch(user, mirrorMeta) : null;") && accountCard.includes("const profileState = !mirrorMeta ? \"idle\" : pendingPatch ? profileSync : \"synced\";") && accountCard.includes("const patch = accountProfilePatch(user, JSON.parse(profileKey) as AccountProfile);") && accountCard.includes("if (!patch) return;") && accountCard.includes("window.clearTimeout(timer)") && !accountCard.includes("localStorage"));
  check("The profile mirror is push-only and one-way: FORM never reads Clerk's formProfile metadata back into the profile, state or backup", !((accountCard + profileSrc + storeSrc + cloudBridge + readFileSync("src/lib/backup.ts", "utf8")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")).includes("formProfile") && clerkSrc.includes("unsafeMetadata: { ...current, formProfile: meta }") && accountCard.includes("profile={profile}") && cloudBridge.includes("buildAccountSnapshot(user, session ?? null, state.account)"));
  check("Account card lists the synced profile fields with the sign-in: name parts, birth date, gender, measurements, units, activity and goal", ["Profile synced to your sign-in", "<dt>First name</dt>", "<dt>Middle name</dt>", "<dt>Last name</dt>", "<dt>Date of birth</dt>", "<dt>Gender</dt>", "<dt>Measurements</dt>", "<dt>Units</dt>", "<dt>Activity</dt>", "<dt>Goal</dt>", 'profileMeta.middleName || "—"', 'profileMeta.lastName || "—"', "{profileMeta.heightCm} cm · {profileMeta.weightKg} kg", "ACTIVITY[profileMeta.activity].label", "GOALS[profileMeta.goal].label", "GENDER_LABEL[profileMeta.gender]", "Metric (kg, cm)", "Imperial (lb, ft/in)"].every((t) => accountCard.includes(t)) && accountCard.includes("Saving your profile to your account…") && accountCard.includes("In step with your profile — it follows your sign-in.") && accountCard.includes("Could not save your profile to your account. Check your connection.") && accountCard.includes('role="status"') && accountCard.includes("First and last name update the name on your Clerk account.") && !/sk_(test|live)_/.test(accountCard + clerkSrc + profileSrc));
  check("Account profile block and its save state have their own styles", profileCss.includes(".account-profile {") && profileCss.includes(".account-profile__rows {") && profileCss.includes(".account-profile__status {") && profileCss.includes(".account-profile__status.is-error {") && profileCss.includes(".account-profile__retry {") && profileCss.includes("grid-template-columns: repeat(2, minmax(0, 1fr));"));
  check("README documents that the profile's core fields are mirrored onto the signed-in account, one way, with the backup still holding everything", (() => { const plain = readme.replace(/\s+/g, " "); return plain.includes("mirrors the core of your profile onto your Clerk account") && plain.includes("`unsafeMetadata.formProfile`") && plain.includes("one-way copy") && plain.includes("still holds the whole profile and your history") && plain.includes("offers **Try again**"); })());
  check("Profile has no reset-all-data option or confirm modal", !/Reset all data|Reset everything|resetAll|resetOpen|danger-card|emptyState/.test(profileSrc) && !profileCss.includes("danger-card") && profileCss.includes(".profile-disclaimer") && profileSrc.includes("Revert"));
  check("Profile has no formula card explaining how targets are set", !/How targets are set|formula-card|Under the hood|27% of calories/.test(profileSrc) && !/How targets are set|formula-card|Under the hood/.test(profileCss) && !readFileSync("src/styles/responsive.css", "utf8").includes("formula-card") && profileSrc.includes('className="preview-card"') && profileSrc.includes("Daily calorie target"));
  check("README drops steps, the old sign-in and the old Winter Arc plan, and documents the Clerk setup", !/steps from the distance|step length and a reset|seven-day intake, Winter Arc|and a reset button|resetting Profile|VITE_GOOGLE_CLIENT_ID|VITE_APPLE_SERVICE_ID/i.test(readme) && readme.includes("VITE_CLERK_PUBLISHABLE_KEY") && readme.includes("dashboard.clerk.com") && readme.includes("Social Connections") && readme.includes("pk_test_") && readme.includes("Secret Key") && /never put/i.test(readme) && /four divisions|Gym \/ calisthenics/i.test(readme) && readme.includes("mirrors a snapshot") && readme.includes("session's status and expiry") && readme.includes("Clerk user id"));
}

// Custom session + split (one flow: split → weekdays → saved card with today's recommendation)
{
  const builderSrc = readFileSync("src/components/SessionBuilder.tsx", "utf8");
  const training = readFileSync("src/pages/Training.tsx", "utf8");
  const readme = readFileSync("README.md", "utf8");
  const about = readFileSync("src/pages/About.tsx", "utf8");
  const trainingCss = readFileSync("src/styles/training.css", "utf8");
  check("Ready-made splits all carry a full Mon–Sun week", WEEKDAYS.join(",") === "Mon,Tue,Wed,Thu,Fri,Sat,Sun" && SPLITS.every((sp) => validWeek(sp.week, sp.days.length) !== null) && SPLITS.find((sp) => sp.key === "ppl")?.week.join(",") === "0,1,2,,0,1," && SPLITS.find((sp) => sp.key === "upperlower")?.week.join(",") === "0,1,,0,1,," && SPLITS.find((sp) => sp.key === "fullbody")?.week.join(",") === "0,,1,,0,,");
  check("A suggested week spreads the days out and rests the remaining weekdays", JSON.stringify(suggestWeek(3)) === JSON.stringify([0, null, 1, null, 2, null, null]) && JSON.stringify(suggestWeek(2)) === JSON.stringify([0, null, null, 1, null, null, null]) && JSON.stringify(suggestWeek(7)) === JSON.stringify([0, 1, 2, 3, 4, 5, 6]) && suggestWeek(0).every((slot) => slot === null) && suggestWeek(99).length === 7);
  check("Saved weeks must be seven slots pointing at real days", validWeek([0, null, 1, null, 0, null, null], 2) !== null && validWeek([0, null, 1, null, 0, null], 2) === null && validWeek([0, null, 2, null, 0, null, null], 2) === null && validWeek([0, null, -1, null, 0, null, null], 2) === null && validWeek([0, null, 1.5, null, 0, null, null], 2) === null && validWeek("week", 2) === null && validWeek([null, null, null, null, null, null, null], 0) === null);
  const ppl = planFromSplit("ppl");
  const pplDays = ppl?.days ?? [];
  const mon = new Date(2026, 11, 21); // Monday
  const tue = new Date(2026, 11, 22); // Tuesday
  const thu = new Date(2026, 11, 24); // Thursday
  const sun = new Date(2026, 11, 27); // Sunday
  check("A ready-made split is saved with its days and recommended week", Boolean(ppl) && ppl?.week?.join(",") === "0,1,2,,0,1," && pplDays.length === 3 && pplDays[0].exercises.length > 0 && mon.getDay() === 1 && thu.getDay() === 4 && sun.getDay() === 0);
  const monChoice = ppl ? planToday(ppl, [], mon) : null;
  const tueChoice = ppl ? planToday(ppl, [], tue) : null;
  const thuChoice = ppl ? planToday(ppl, [], thu) : null;
  const sunChoice = ppl ? planToday(ppl, [], sun) : null;
  check("A weekly split recommends today's session by weekday and a rest day on empty slots", monChoice?.scheduled === true && monChoice.index === 0 && monChoice.weekday === 0 && tueChoice?.index === 1 && thuChoice?.scheduled === true && thuChoice.index === null && thuChoice.nextIndex === 0 && thuChoice.weekday === 3 && sunChoice?.index === null && sunChoice.nextIndex === 0);
  check("Today's recommendation does not move when a session is logged mid-week", Boolean(ppl) && ppl ? (() => {
    const logged = [{ id: "w1", date: "2026-12-21", title: "Push", startedAt: 1, rest: 90, planId: ppl.id, planDayId: ppl.days[0].id, exercises: [] }] as unknown as WorkoutSession[];
    return planToday(ppl, logged, mon)?.index === 0 && planToday(ppl, logged, tue)?.index === 1;
  })() : false);
  const older: TrainingPlan = { id: "plan_old", name: "Old split", split: null, days: pplDays, createdAt: 1 };
  const olderDone = [{ id: "w1", date: "2026-12-21", title: "Push", startedAt: 1, rest: 90, planId: "plan_old", planDayId: pplDays[0]?.id ?? "", exercises: [] }] as unknown as WorkoutSession[];
  check("Splits saved before weeks existed keep rotating through their days", planToday(older, [], thu)?.scheduled === false && planToday(older, [], thu)?.index === 0 && planToday(older, [], thu)?.nextIndex === 0 && planToday(older, olderDone, thu)?.index === 1 && planToday(older, olderDone, thu)?.index !== planToday(older, [], thu)?.index);
  check("A week pointing at a missing day falls back to rotation instead of guessing", planToday({ ...older, week: [0, null, 9, null, null, null, null] }, [], thu)?.scheduled === false && planToday({ ...older, week: [0, 0] }, [], thu)?.index === 0 && planToday({ ...older, days: [] }, [], thu) === null);
  const flowBuilder = readFileSync("src/components/FlowBuilder.tsx", "utf8");
  check("Flow helpers: yoga flow poses only (incl. cat–cow), ordered and unique; rest and length are clamped; bad flows dropped", (() => {
    const full = YOGA_POSES.map((p) => p.id);
    const all = sanitizeFlowPoses([...full, "squat", "bike", "yoga-child", 7, "nope"]);
    const flows = sanitizeFlows([
      { id: "a", name: "My flow", rest: 20, exercises: ["yoga-child", "cat-cow", "yoga-child"] },
      { id: "", name: "No id", exercises: ["yoga-child"] },
      { id: "c", name: "No poses", exercises: ["squat"] },
      { id: "d", name: "Junk poses", rest: 2, exercises: ["yoga-fold"] },
      { id: "e", name: "No rest", exercises: ["yoga-fold"] },
      "junk",
    ]);
    const many = sanitizeFlows(Array.from({ length: 30 }, (_, i) => ({ id: "f" + i, name: "Flow " + i, exercises: ["yoga-fold"] })));
    const built = flowToTemplate(flows[1]);
    return isFlowPose("yoga-tree") && isFlowPose("cat-cow") && !isFlowPose("squat") && !isFlowPose("nope") && sanitizeFlowPoses("x").length === 0 && JSON.stringify(all.slice(0, 3)) === JSON.stringify(full.slice(0, 3)) && all.length === full.length && all.includes("cat-cow") && full.length === YOGA_POSES.length
      && flows.length === 3 && flows[0].name === "My flow" && flows[0].rest === 20 && flows[0].minutes === flowMinutes(2) && JSON.stringify(flows[0].exercises) === JSON.stringify(["yoga-child", "cat-cow"]) && flows[1].name === "Junk poses" && flows[1].rest === 5 && flows[1].exercises.join(",") === "yoga-fold" && flows[2].rest === FLOW_REST && flows[2].name === "No rest"
      && many.length === MAX_FLOWS && flowMinutes(0) === 1 && flowMinutes(10) === 20
      && JSON.stringify(moveFlowPose(["a", "b", "c"], 0, -1)) === JSON.stringify(["a", "b", "c"]) && JSON.stringify(moveFlowPose(["a", "b", "c"], 2, 1)) === JSON.stringify(["a", "b", "c"]) && JSON.stringify(moveFlowPose(["a", "b", "c"], 0, 1)) === JSON.stringify(["b", "a", "c"]) && JSON.stringify(moveFlowPose(["a", "b", "c"], 2, -1)) === JSON.stringify(["a", "c", "b"])
      && built.id === flows[1].id && built.title === flows[1].name && built.rest === flows[1].rest && built.minutes === flows[1].minutes && built.exercises.length === 1 && built.exercises[0].exerciseId === "yoga-fold" && FLOW_RESTS.includes(10) && MAX_FLOW_POSES >= 10;
  })());
  check("FlowBuilder is a single-step builder: name, rest, ordered poses with up/down/remove, save and save & start", flowBuilder.includes("export function FlowBuilder(") && flowBuilder.includes('title={editing ? "Edit custom flow" : "Custom flow"}') && flowBuilder.includes("No split and no weekdays") && flowBuilder.includes("Flow name") && flowBuilder.includes("Rest between poses") && flowBuilder.includes("Poses, in order") && flowBuilder.includes("Add a pose…") && flowBuilder.includes("No poses yet — add your first one below.") && flowBuilder.includes("moveFlowPose(list, index, dir)") && flowBuilder.includes("aria-label={`Move ${poseName} up`}") && flowBuilder.includes("aria-label={`Move ${poseName} down`}") && flowBuilder.includes("disabled={i === 0}") && flowBuilder.includes("disabled={i === poses.length - 1}") && flowBuilder.includes("const ok = await confirm({") && flowBuilder.includes("confirmLabel: \"Remove pose\"") && flowBuilder.includes("if (!ok) return;") && flowBuilder.includes('name.trim().length < 2 ? "Give your flow a name." : poses.length === 0 ? "Add at least one pose." : null') && !flowBuilder.includes("Split name") && !flowBuilder.includes("WEEKDAYS") && !flowBuilder.includes("PlanWeek") && !flowBuilder.includes("setSlot") && !flowBuilder.includes("split-card") && flowBuilder.includes("<Check size={16} /> {editing ? \"Save changes\" : \"Save flow\"}") && flowBuilder.includes("<Play size={15} /> Save &amp; start") && flowBuilder.includes("if (andStart) onStart(flow);") && flowBuilder.includes('className="plan-flow flow-builder"') && !flowBuilder.includes("calendar") && !flowBuilder.includes("CalendarDays"));
  check("Training: Custom flow button opens the builder, saved flows show under Your flows, can be started, edited and deleted with confirm", training.includes('title="Yoga flows"') && training.includes("const openFlow = (flow: CustomFlow | null) => {") && training.includes("const [flowOpen, setFlowOpen] = useState(false);") && training.includes("const createFlow = (flow: CustomFlow) => {") && training.includes("const updateFlow = (flow: CustomFlow) => {") && training.includes("const startCustomFlow = (flow: CustomFlow) => startFlow(flowToTemplate(flow));") && training.includes("Your flows") && training.includes('className="flow-card flow-card--custom"') && training.includes('<span className="flow-card__focus">Your flow</span>') && training.includes("aria-label={`Edit ${flow.name}`}") && training.includes("aria-label={`Delete ${flow.name}`}") && training.includes("onClick={() => openFlow(flow)}") && training.includes("onClick={() => startCustomFlow(flow)}") && training.includes("const ok = await askConfirm({") && training.includes("confirmLabel: \"Delete flow\"") && training.includes("notify(\"Flow deleted.\", \"warn\");") && training.includes("Ready-made flows") && training.includes("Want your own sequence?") && training.includes('title="Flow saved"') && training.includes("{flowOpen && (") && (() => { const at = training.indexOf("const removeFlow = async (flow: CustomFlow) => {"); const body = training.slice(at, training.indexOf("\n  };", at)); return at !== -1 && body.includes("await askConfirm({") && body.includes('confirmLabel: "Delete flow"') && body.indexOf("await askConfirm({") < body.indexOf("if (!ok) return;") && body.indexOf("if (!ok) return;") < body.indexOf("s.flows.filter((f) => f.id !== flow.id)"); })() && !training.includes("startEmpty"));
  check("Custom flow styles exist: custom card accent, action group, pose rows and phone footer buttons", trainingCss.includes(".flow-card--custom {") && trainingCss.includes(".yoga-panel .plan-step__label {") && trainingCss.includes(".flow-card__actions {") && trainingCss.includes(".flow-pose-list li {") && trainingCss.includes(".flow-pose-list__num {") && trainingCss.includes(".flow-builder .plan-modal__buttons {") && trainingCss.includes(".flow-pose-list .icon-btn:disabled {"));
  const safetyDialog = readFileSync("src/components/SafetyDialog.tsx", "utf8");
  check("Timed moves: every timed id is a real library move, every yoga pose is timed, and time helpers format as expected", (() => {
    const ids = Object.keys(TIMED_SECONDS);
    return ids.length >= 30
      && ids.every((id) => Boolean(EXERCISE_MAP[id]))
      && EXERCISES.filter((e) => e.group === "yoga").every((e) => isTimedExercise(e.id))
      && ids.every((id) => TIMED_SECONDS[id] >= MIN_HOLD && TIMED_SECONDS[id] <= MAX_HOLD)
      && isTimedExercise("plank") && isTimedExercise("walking") && isTimedExercise("bike")
      && !isTimedExercise("goblet") && !isTimedExercise("burpee") && !isTimedExercise("cat-cow")
      && holdSeconds("plank") === 30 && holdSeconds("nope") === 30
      && clockText(0) === "0:00" && clockText(45) === "0:45" && clockText(90) === "1:30" && clockText(600) === "10:00"
      && durationText(45) === "45 s" && durationText(120) === "2 min" && durationText(90) === "1 min 30 s"
      && holdStep(45) === 5 && holdStep(60) === 15 && holdStep(120) === 15 && holdStep(300) === 30 && holdStep(3600) === 30
      && clampHold(1) === MIN_HOLD && clampHold(99999) === MAX_HOLD && clampHold(NaN) === holdSeconds("nope");
  })());
  check("Timed sets: holds store seconds with no reps or weight, add no volume, still count as sets and get short labels", (() => {
    const holdSet = { reps: 0, weight: 0, seconds: 45 };
    const long = { reps: 0, weight: 0, seconds: 90 };
    const repsSet = { reps: 10, weight: 40 };
    const bodyweight = { reps: 12, weight: 0 };
    const s = { exercises: [{ sets: [holdSet, long, { reps: 0, weight: 0, seconds: 30 }] }, { sets: [repsSet] }] };
    return isTimedSet(holdSet) && isTimedSet(long) && !isTimedSet(repsSet) && !isTimedSet(bodyweight)
      && !isTimedSet({ reps: 0, weight: 20, seconds: 45 }) && !isTimedSet({ reps: 10, weight: 0 })
      && volumeOf(s) === 400 && totalSets(s) === 4
      && setLabel(holdSet) === "45s" && setLabel(long) === "1:30" && setLabel(repsSet) === "40×10" && setLabel(bodyweight) === "12 reps"
      && setSummary(holdSet) === "45 s hold" && setSummary(repsSet) === "40 kg × 10 reps" && setSummary(bodyweight) === "12 reps";
  })());
  check("Safety data: the basic warning covers warm-up, pain or uneasiness, stop signs and a doctor check", (() => {
    const basics = MOVE_BASICS.join(" ");
    return MOVE_BASICS.length >= 3 && /warm up/i.test(basics) && /with control/i.test(basics)
      && /sharp or joint pain/i.test(basics) && /chest pain/i.test(basics) && /dizz/i.test(basics) && /unusual breathlessness/i.test(basics)
      && /numbness/i.test(basics) && /rest, and get medical advice/i.test(basics)
      && /Check with a doctor/i.test(basics) && /pregnant/i.test(basics) && /under 18/i.test(basics) && /over 65/i.test(basics)
      && /injury or surgery/i.test(basics) && /heart, blood-pressure, joint or bone condition/i.test(basics);
  })());
  check("Safety data: every move has a who-should-avoid list, every yoga pose and risky move has its own, fallbacks follow the group and muscles", (() => {
    const all = EXERCISES.map((e) => ({ id: e.id, avoid: avoidFor(e) }));
    return all.length === 109 && all.every(({ avoid }) => avoid.length >= 2 && avoid.every((line) => line.startsWith("You ") && line.length > 25))
      && EXERCISES.filter((e) => e.group === "yoga").every((e) => hasOwnSafety(e.id))
      && Object.keys(SAFETY_OVERRIDES).length >= 80
      && Object.keys(SAFETY_OVERRIDES).every((id) => Boolean(EXERCISE_MAP[id]) && SAFETY_OVERRIDES[id].length >= 2)
      && /Biceps/.test(avoidFor("curl").join(" "))
      && /strain, sprain or recent surgery/.test(avoidFor("thoracic").join(" ")) && /never force a stretch into pain/.test(avoidFor("ankle-mobility").join(" "))
      && /heart condition/.test(avoidFor("walking").join(" ")) && /lower-impact/.test(avoidFor("walking").join(" "))
      && safetyFor("plank").basics === MOVE_BASICS && avoidFor("plank").some((l) => /wrist, shoulder, neck or low-back/.test(l))
      && avoidFor("handstand-pushup-wall").some((l) => /glaucoma/.test(l)) && avoidFor("handstand-pushup-wall").some((l) => /pregnant/i.test(l))
      && avoidFor("down-dog").some((l) => /glaucoma/.test(l)) && avoidFor("down-dog").some((l) => /late pregnancy/.test(l))
      && avoidFor("down-dog").some((l) => /uncontrolled high blood pressure/.test(l)) && avoidFor("bench").some((l) => /spotter or safety arms/.test(l))
      && avoidFor("yoga-cobra").some((l) => /pregnant/.test(l)) && avoidFor("kettlebell-swing").some((l) => /hip hinge/.test(l)) && timedExerciseIds().length === Object.keys(TIMED_SECONDS).length
      && avoidFor("swimming").some((l) => /epilepsy/.test(l)) && avoidFor("no-such-move").length === 0;
  })());
  check("SafetyDialog shows the basics, the per-move (or per-move grouped) avoid list and a not-medical-advice note; it never uses the form demo", () => {
    const formDemo = readFileSync("src/components/FormDemo.tsx", "utf8");
    const bodyOf = (start: string) => flowBuilder.slice(flowBuilder.indexOf(start), flowBuilder.indexOf("\n  };", flowBuilder.indexOf(start)));
    const addBody = bodyOf("const addPose = (id: string) => {");
    const confirmBody = bodyOf("const confirmAddPose = () => {");
    return safetyDialog.includes("export interface SafetyRequest {") && safetyDialog.includes('role="alertdialog"') && safetyDialog.includes("aria-modal=\"true\"")
      && safetyDialog.includes("<ShieldAlert size={20} />") && safetyDialog.includes("Before you move") && safetyDialog.includes("MOVE_BASICS.map(")
      && safetyDialog.includes("Skip or check with a doctor first if…") && safetyDialog.includes("avoidFor(id)") && safetyDialog.includes("safety-moves")
      && safetyDialog.includes("This is general guidance, not medical advice") && safetyDialog.includes("doctor or qualified instructor before you start")
      && safetyDialog.includes("onClick={onCancel} autoFocus") && safetyDialog.includes("onClick={onConfirm}") && safetyDialog.includes("request.confirmLabel")
      && safetyDialog.includes("if (e.key !== \"Escape\") return;") && safetyDialog.includes("e.stopImmediatePropagation();") && safetyDialog.includes("document.addEventListener(\"keydown\", onKey, true);") && safetyDialog.includes("e.target === e.currentTarget && onCancel()")
      && safetyDialog.includes("createPortal(") && !safetyDialog.includes("FormDemo") && !safetyDialog.includes("form-demo")
      && !formDemo.includes("SafetyDialog") && !formDemo.includes("safety-") && !formDemo.includes("MOVE_BASICS") && !formDemo.includes("avoidFor")
      && addBody.length > 0 && addBody.includes("setSafety({") && addBody.includes("confirmLabel: \"Add pose\"") && !addBody.includes("setPoses(")
      && confirmBody.length > 0 && confirmBody.includes("setSafety(null)") && confirmBody.includes("setPoses((list) =>") && confirmBody.includes("sanitizeFlowPoses([...list, id])")
      && flowBuilder.includes("<SafetyDialog request={safety} onCancel={() => setSafety(null)} onConfirm={confirmAddPose} />");
  });
  check("Training: a warning comes before starting a move, starting a flow or starting a plan day; cancelling does nothing", (() => {
    const bodyOf = (start: string) => training.slice(training.indexOf(start), training.indexOf("\n  };", training.indexOf(start)));
    const withBody = bodyOf("const startWithExercise = async (exerciseId: string) => {");
    const planBody = bodyOf("const startPlan = async (plan: TrainingPlan, dayIndex?: number) => {");
    const flowBody = bodyOf("const startFlow = async (template: SessionTemplate) => {");
    const warnThen = (body: string, call: string, gate: string) => {
      const a = body.indexOf(call);
      const b = body.indexOf(gate);
      const c = body.indexOf("update((s) =>", b);
      return a !== -1 && b > a && c > b;
    };
    return training.includes("const [safety, setSafety] = useState<SafetyRequest | null>(null);")
      && training.includes("const askSafety = (request: SafetyRequest) =>") && training.includes("const closeSafety = (ok: boolean) => {")
      && training.includes("safetyResolver.current?.(ok);") && training.includes("<SafetyDialog request={safety} onCancel={() => closeSafety(false)} onConfirm={() => closeSafety(true)} />")
      && withBody.includes("const ok = await askSafety({") && withBody.includes("confirmLabel: yoga ? \"Start pose\" : \"Start exercise\"") && warnThen(withBody, "const ok = await askSafety({", "if (!ok) return;")
      && planBody.includes("const planOk = await askSafety({") && planBody.includes("confirmLabel: \"Start workout\"") && planBody.includes("moves: planIds,") && warnThen(planBody, "const planOk = await askSafety({", "if (!planOk) return;")
      && flowBody.includes("const flowOk = await askSafety({") && flowBody.includes("confirmLabel: \"Start flow\"") && flowBody.includes("moves: flowIds,") && warnThen(flowBody, "const flowOk = await askSafety({", "if (!flowOk) return;")
      && training.includes("const startCustomFlow = (flow: CustomFlow) => startFlow(flowToTemplate(flow));")
      && training.includes("onClick={() => startWithExercise(ex.id)}")
      && training.includes("onStart={startPlan}") && training.includes("onStart={startCustomFlow}")
      && !training.includes("chooseExercise") && !training.includes("Add to session") && !training.includes("Add another exercise") && !training.includes("lib:");
  })());
  check("Redesigned live session: a dark ink console with a paper logger stage, the session's moves on a rail, and quiet discard / loud finish", (() => {
    const liveAt = training.indexOf('aria-label="Live session"');
    const panelAt = training.indexOf("{active && (", liveAt - 400);
    const footAt = training.indexOf('className="session__foot"', liveAt);
    const nextAt = training.indexOf("<SessionLogbook", liveAt);
    const live = panelAt > 0 && nextAt > panelAt ? training.slice(panelAt, nextAt) : "";
    return live.length > 0
      && live.includes('<section className="panel session" aria-label="Live session">')
      && live.includes('className="session__live"') && live.includes('<span className="live-dot" aria-hidden="true" /> Session live') && live.includes('className="session__clock">{elapsedLabel}</span>')
      && live.includes('className="session__title">{active.title}</h2>')
      && live.includes("<dt>Sets</dt>") && live.includes("<dt>Kg lifted</dt>") && live.includes("<dt>Move</dt>")
      && live.includes('className="session-rail__label">Your moves</p>')
      && live.includes("active.exercises.map((ex, i) => {") && live.includes('aria-current={isCurrent ? "step" : undefined}')
      && live.includes('className="session-move__pick"') && live.includes("onClick={() => selectExercise(ex.exerciseId)}")
      && live.includes('className="icon-btn session-move__remove"') && live.includes("onClick={() => void removeExercise(ex.exerciseId)}")
      && live.includes('className="session-stage"') && live.includes("Now lifting · Exercise {currentIndex + 1} of {moveCount}")
      && live.includes('className="chip chip--ghost session-stage__form"')
      && live.includes('<div className="set-pills">') && live.includes('className="set-pill"') && live.includes('className="set-pill set-pill--empty">Nothing logged yet')
      && live.includes('className="session-steps"') && footAt > liveAt
      && live.includes('<button type="button" className="session-discard" onClick={() => setConfirm("discard")}>') && live.includes("Discard session")
      && live.includes('<button type="button" className="session-finish" onClick={() => setConfirm("finish")}>') && live.includes("Finish session <ChevronRight size={17} aria-hidden=\"true\" />")
      && training.includes('title={confirm === "finish" ? "Finish this session?" : "Discard this session?"}') && training.includes('description={confirm === "finish" ? "It will be saved to your session history." : "Everything logged in this session will be lost."}')
      && trainingCss.includes(".panel.session {") && trainingCss.includes(".session-stage {") && trainingCss.includes("background: var(--paper);")
      && trainingCss.includes(".session__stats dd {") && trainingCss.includes("color: var(--lime);")
      && trainingCss.includes("@keyframes session-pulse") && trainingCss.includes(".session-step--next {") && trainingCss.includes(".session-finish {")
      && /@media \(prefers-reduced-motion: reduce\) \{\s*\.live-dot \{\s*animation: none;/.test(trainingCss)
      && !trainingCss.includes(".active-session__grid") && !trainingCss.includes(".active-session {") && !trainingCss.includes(".set-logger {")
      && !readFileSync("src/styles/responsive.css", "utf8").includes(".active-session");
  })());
  check("A live session cannot have moves added to it: no exercise picker inside the session, the library shows Session live, selectExercise only switches between moves already in it", (() => {
    const liveAt = training.indexOf('aria-label="Live session"');
    const endAt = training.indexOf("Open the logbook", liveAt);
    const live = liveAt > 0 && endAt > liveAt ? training.slice(liveAt, endAt) : "";
    return live.length > 0 && !live.includes("<select") && !live.includes("<option") && !live.includes("optgroup") && !live.includes("Add another") && !live.includes("Add to session")
      && training.includes("const inSession = active?.exercises.map((e) => e.exerciseId) ?? [];")
      && training.includes("const selectExercise = (exerciseId: string) => {")
      && training.includes("if (!active?.exercises.some((e) => e.exerciseId === exerciseId)) return;")
      && training.includes("setSelected(exerciseId);")
      && !training.includes("setSelected(e.target.value)") && !training.includes("setSelected(value)") && !training.includes("setSelected(`")
      && training.includes('library-card__live') && training.includes("<span className=\"live-dot\" aria-hidden=\"true\" /> Session live")
      && training.includes("A session is live above. Finish or discard it before starting another from here.")
      && training.includes("A session is live above. Finish or discard it before starting a flow from here.")
      && !training.includes("Add any move to the live session.") && !training.includes("Add any pose to the live session.");
  })());
  check("Previous / Next exercise step through the session's moves, name the neighbour that comes next, and stop at either end", (() => {
    return training.includes("const currentIndex = active && currentExerciseId ? active.exercises.findIndex((e) => e.exerciseId === currentExerciseId) : -1;")
      && training.includes("const currentInSession = currentIndex >= 0 ? active?.exercises[currentIndex] : undefined;")
      && training.includes("const prevExercise = currentIndex > 0 ? active?.exercises[currentIndex - 1] : undefined;")
      && training.includes("const nextExercise = currentIndex >= 0 ? active?.exercises[currentIndex + 1] : undefined;")
      && training.includes("const moveCount = active?.exercises.length ?? 0;")
      && training.includes('className="session-steps" aria-label="Move between exercises"')
      && training.includes('className="session-step session-step--prev"') && training.includes('className="session-step session-step--next"')
      && training.includes("onClick={() => prevExercise && selectExercise(prevExercise.exerciseId)}") && training.includes("disabled={!prevExercise}")
      && training.includes("onClick={() => nextExercise && selectExercise(nextExercise.exerciseId)}") && training.includes("disabled={!nextExercise}")
      && training.includes("<small>Previous</small>") && training.includes("<small>Next exercise</small>")
      && training.includes('prevExercise ? (EXERCISE_MAP[prevExercise.exerciseId]?.name ?? prevExercise.exerciseId) : "First exercise"')
      && training.includes('nextExercise ? (EXERCISE_MAP[nextExercise.exerciseId]?.name ?? nextExercise.exerciseId) : "Last exercise"')
      // removing the current move hands the logger to its neighbour
      && training.includes("const neighbour = list[at + 1] ?? list[at - 1];")
      && training.includes('if (currentExerciseId === exerciseId) setSelected(neighbour?.exerciseId ?? "");')
      && training.includes("No exercises left in this session. Discard it to start again from a split or the library.")
      && trainingCss.includes(".session-steps {") && trainingCss.includes("grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);") && trainingCss.includes(".session-step:disabled {");
  })());
  check("Session history shows the newest five gym sessions, says every session is kept, and opens the Logbook for the whole log", () => {
    const logbookSrc = readFileSync("src/components/SessionLogbook.tsx", "utf8");
    const flatTraining = training.replace(/\s+/g, " ");
    const historyAt = training.indexOf('className="panel history-panel"');
    const panel = historyAt > 0 ? training.slice(historyAt, training.indexOf("</section>", historyAt)) : "";
    return panel.length > 0
      && panel.includes('title="Session history" hint="Your logbook, newest first."')
      && !panel.includes("yogaHistory")
      && panel.includes("{history.slice(0, 5).map((w) => (") && !panel.includes("history.slice(0, 8)")
      && panel.includes("Newest 5 shown · all {history.length} sessions kept for good")
      && panel.includes('className="history-panel__all" onClick={() => setLogOpen(true)}')
      && panel.includes("Open the logbook") && panel.includes("<em>{history.length}</em>")
      && training.includes("const sessionHistory = useMemo(() => splitSessionHistory(state.workouts), [state.workouts]);")
      && training.includes("const history = sessionHistory.gym;") && training.includes("const yogaHistory = sessionHistory.yoga;")
      && !training.includes("workouts.slice") && !training.includes("splice(")
      && training.includes("const [logOpen, setLogOpen] = useState(false);")
      && flatTraining.includes("<SessionLogbook open={logOpen} onClose={() => setLogOpen(false)} sessions={division === \"yoga\" ? yogaHistory : history} onDelete={(w) => void removeWorkout(w)} variant={division === \"yoga\" ? \"yoga\" : \"gym\"} />")
      && logbookSrc.includes("Every gym session you finish is kept here for good — nothing is trimmed. Delete any you don't want, and it's gone for good.")
      && logbookSrc.includes("Every yoga session you finish is kept here for good — nothing is trimmed. Delete any you don't want, and it's gone for good.")
      && logbookSrc.includes('title={yoga ? "Yoga logbook" : "Logbook"}');
  });
  check("The logbook lists every finished session, grouped by month newest first, with totals; opening a session reveals every set", (() => {
    // 42 sessions across six months of two years, deliberately out of order, some of them timed holds.
    const months = ["2025-07", "2025-08", "2026-10", "2026-11", "2026-12", "2027-01"];
    const sessions: WorkoutSession[] = [];
    // Seven sessions a month, in date order, so each month's sessions are consecutive.
    for (let i = 0; i < 42; i += 1) {
      const month = months[Math.floor(i / 7)];
      const day = String((i % 27) + 1).padStart(2, "0");
      const timed = i % 5 === 0;
      sessions.push({
        id: `log-${i}`,
        date: `${month}-${day}`,
        title: `Session ${i}`,
        startedAt: 1_700_000_000_000 + i * 1000,
        exercises: timed
          ? [{ exerciseId: "plank", sets: [{ reps: 0, weight: 0, seconds: 60 }] }]
          : [{ exerciseId: "bench", sets: [{ reps: 8, weight: 40 }, { reps: 8, weight: 40 }] }],
      });
    }
    const undated: WorkoutSession = { id: "log-undated", date: "not-a-date", title: "Undated session", exercises: [] };
    const groups = groupSessionsByMonth(sessions);
    const withUndated = groupSessionsByMonth([...sessions, undated]);
    const flat = groups.flatMap((g) => g.sessions);
    const labels = groups.map((g) => g.label);
    const desc = flat.every((w, i) => i === 0 || (flat[i - 1].startedAt ?? 0) >= (w.startedAt ?? 0));
    const monthKeys = groups.map((g) => g.key);
    const helpers = sessionMonthKey("2026-12-24") === "2026-12" && sessionMonthKey("not-a-date") === "earlier" && sessionMonthLabel("2026-12") === "December 2026" && sessionMonthLabel("2027-01") === "January 2027" && sessionMonthLabel("earlier") === "Earlier";

    const html = renderToStaticMarkup(createElement(LogbookBody, { sessions }));
    const emptyHtml = renderToStaticMarkup(createElement(LogbookBody, { sessions: [] }));
    const closedHtml = renderToStaticMarkup(createElement(SessionLogbook, { open: false, onClose: () => undefined, sessions }));
    const everyTitle = sessions.every((w) => html.includes(`<strong>${w.title}</strong>`));
    const rows = (html.match(/logbook-row__toggle/g) ?? []).length;
    const monthHeads = (html.match(/<section class="logbook__month"/g) ?? []).length;
    const setPills = (html.match(/logbook-pill/g) ?? []).length;
    // Session i is timed when i % 5 === 0 → 9 timed sessions; the rest carry 2 sets each.
    const timedCount = sessions.filter((w) => w.exercises[0]?.exerciseId === "plank").length;
    const timedSets = timedCount;
    const repSets = (42 - timedCount) * 2;
    const setsTotal = timedSets + repSets;
    // Each rep session is 8 reps × 40 kg twice → 640 kg of volume.
    const volume = (42 - timedCount) * 640;
    return helpers && groups.length === 6 && flat.length === sessions.length && desc && timedCount === 9
      && withUndated.length === 7 && withUndated[withUndated.length - 1].label === "Earlier" && withUndated[withUndated.length - 1].sessions[0].id === "log-undated"
      && monthKeys[0] === "2027-01" && labels[0] === "January 2027" && labels[labels.length - 1] === "July 2025"
      && labels.includes("December 2026")
      && groups.find((g) => g.key === "2026-12")?.sessions.length === 7
      && everyTitle && rows === sessions.length && monthHeads === 6
      && html.includes(", newest first. Open a session to see every set in it.") && html.includes('class="logbook__note"')
      && html.includes(">42</dd>") && html.includes(">Logging since</dt>") && html.includes('class="logbook__since">July 2025</dd>') && html.includes("2,640") === false
      && html.includes(`${setsTotal.toLocaleString()}`) && html.includes(`${volume.toLocaleString()}`)
      && !html.includes("logbook-row__sets") && setPills === 0
      && html.includes("Every session you finish") === false
      && emptyHtml.includes("No sessions yet") && emptyHtml.includes("Finished sessions stay in your logbook for good.") && !emptyHtml.includes("logbook__month")
      && closedHtml === "";
  })());
  check("Saved sessions can be deleted one at a time: a trash button on every logbook row and history row, a destructive confirm first, and only that session leaves the log", (() => {
    const logbookSrc = readFileSync("src/components/SessionLogbook.tsx", "utf8");
    const store = readFileSync("src/lib/store.ts", "utf8");
    const bodyOf = (start: string) => training.slice(training.indexOf(start), training.indexOf("\n  };", training.indexOf(start)));
    const removeBody = bodyOf("const removeWorkout = async (w: WorkoutSession) => {");
    const confirmAt = removeBody.indexOf("const ok = await askConfirm({");
    const destructiveAt = removeBody.indexOf("destructive: true,");
    const updateAt = removeBody.indexOf("update((s) => ({ ...s, workouts: s.workouts.filter((x) => x.id !== w.id) }))");
    const notifyAt = removeBody.indexOf('notify("Session deleted from your logbook.");');
    const historyAt = training.indexOf('className="panel history-panel"');
    const panel = historyAt > 0 ? training.slice(historyAt, training.indexOf("</section>", historyAt)) : "";

    const keep = [{ id: "a", date: "2026-12-01", title: "Kept", exercises: [] }, { id: "b", date: "2026-12-02", title: "Deleted", exercises: [] }, { id: "c", date: "2026-12-03", title: "Also kept", exercises: [] }];
    const after = normalizeState({ ...emptyState, workouts: keep.filter((w) => w.id !== "b") });
    const backupAfter = backupData(after);
    // The rows render a delete button only when the owner passes a delete handler.
    const withDelete = renderToStaticMarkup(createElement(LogbookBody, { sessions: keep as WorkoutSession[], onDelete: () => undefined }));
    const noDelete = renderToStaticMarkup(createElement(LogbookBody, { sessions: keep as WorkoutSession[] }));

    return confirmAt > -1 && destructiveAt > confirmAt && updateAt > destructiveAt && notifyAt > updateAt
      && removeBody.includes("title: \"Delete this session?\"")
      && removeBody.includes("confirmLabel: \"Delete session\"")
      && removeBody.includes("will be removed from your logbook for good. This cannot be undone.")
      && removeBody.includes("if (!ok) return;") && updateAt > removeBody.indexOf("if (!ok) return;")
      && removeBody.includes("if (!ok) return;") && updateAt > removeBody.indexOf("if (!ok) return;")
      && /totalSets\(w\)/.test(removeBody) && /prettyDateKey\(w\.date\)/.test(removeBody)
      && panel.includes("onClick={() => void removeWorkout(w)}") && panel.includes("Delete session: ${w.title}") && panel.includes('className="icon-btn history-list__del"')
      && training.replace(/\s+/g, " ").includes("<SessionLogbook open={logOpen} onClose={() => setLogOpen(false)} sessions={division === \"yoga\" ? yogaHistory : history} onDelete={(w) => void removeWorkout(w)} variant={division === \"yoga\" ? \"yoga\" : \"gym\"} />")
      && (logbookSrc.match(/onDelete\?: \(session: WorkoutSession\) => void;/g) ?? []).length === 2
      && logbookSrc.includes("{onDelete && (") && logbookSrc.includes("onClick={() => onDelete(w)}")
      && logbookSrc.includes("aria-label={`Delete saved session: ${w.title}, ${prettyDateKey(w.date)}`}") && logbookSrc.includes('title="Delete session"')
      && logbookSrc.includes("<LogbookBody sessions={sessions} onDelete={onDelete} variant={variant} />")
      // the toggle and the delete button are siblings, never nested buttons
      && logbookSrc.indexOf('className="logbook-row__head"') > 0 && logbookSrc.indexOf('className="logbook-row__head"') < logbookSrc.indexOf('className="logbook-row__toggle"') && logbookSrc.indexOf('className="logbook-row__toggle"') < logbookSrc.indexOf('className="icon-btn logbook-row__delete"')
      && (withDelete.match(/logbook-row__delete/g) ?? []).length === 3 && (withDelete.match(/logbook-row__toggle/g) ?? []).length === 3
      && !noDelete.includes("logbook-row__delete") && (noDelete.match(/logbook-row__toggle/g) ?? []).length === 3
      // deleting removes one session and keeps the rest; the store never trims anything by itself
      && after.workouts.length === 2 && after.workouts.map((w) => w.id).join(",") === "a,c" && backupAfter.workouts.length === 2
      && !/workouts\.filter|workouts\.splice|workouts\.slice/.test(store);
  })());
  // Yoga sessions keep their own history: a finished flow or pose session never lands in the gym logbook
  const ys = (id: string, date: string, title: string, exercises: WorkoutSession["exercises"], extra: Partial<WorkoutSession> = {}): WorkoutSession => ({ id, date, title, exercises, ...extra });
  const yogaMoves = [{ exerciseId: "yoga-child", sets: [] }, { exerciseId: "down-dog", sets: [] }];
  const benchMoves = [{ exerciseId: "bench", sets: [] }];
  const flowSession = ys("yo1", "2026-12-31", "Morning flow", yogaMoves, { division: "yoga", startedAt: 300 });
  const poseSession = ys("yo2", "2026-12-28", "Custom yoga session", [{ exerciseId: "yoga-child", sets: [] }], { division: "yoga", startedAt: 100 });
  const legacyFlow = ys("yo3", "2026-12-20", "Wind-down", [...yogaMoves, { exerciseId: "cat-cow", sets: [] }], { startedAt: 200 });
  const gymSession = ys("gym1", "2026-12-30", "Push", benchMoves, { startedAt: 400 });
  const gymHolds = ys("gym2", "2026-12-29", "Core holds", [{ exerciseId: "plank", sets: [] }], { startedAt: 50 });
  const gymWithPose = ys("gym3", "2026-12-27", "Push + stretch", [...benchMoves, { exerciseId: "cat-cow", sets: [] }], { startedAt: 25 });
  const mixed = [gymSession, flowSession, legacyFlow, poseSession, gymHolds, gymWithPose];
  const split = splitSessionHistory(mixed);
  const sessionTypes = readFileSync("src/types.ts", "utf8");
  check("A finished yoga session is saved as yoga, and sessions saved before that are recognised by their poses", isYogaSession(flowSession) && isYogaSession(poseSession) && isYogaSession(legacyFlow) && !isYogaSession(gymSession) && !isYogaSession(gymHolds) && !isYogaSession(gymWithPose) && !isYogaSession(ys("e", "2026-12-01", "Empty", [])) && (sessionTypes.match(/division\?: TrainingDivision;/g) ?? []).length === 2 && training.includes("...(yoga ? { division: \"yoga\" as const } : {}),") && training.includes('// Every flow is a yoga session, so it is saved to Yoga\'s history, not the gym logbook.') && training.includes("...(cleaned.division ? { division: cleaned.division } : {}),") && training.includes("const sessionHistory = useMemo(() => splitSessionHistory(state.workouts), [state.workouts]);"));
  const sessionsSrc = readFileSync("src/lib/sessions.ts", "utf8");
  // an old custom-flow session whose pose id has since left the library still counts as yoga; a gym session does not
  const legacyUnknownPose = ys("yo4", "2026-12-19", "Old stretch", [{ exerciseId: "cat-cow", sets: [] }, { exerciseId: "pigeon-pose", sets: [] }], { startedAt: 150 });
  const gymUnknownOnly = ys("gym4", "2026-12-18", "Old gym session", [{ exerciseId: "cut-a", sets: [] }], { startedAt: 120 });
  const markedGym = ys("gym5", "2026-12-17", "Marked gym", yogaMoves, { division: "gym", startedAt: 110 });
  const legacySplit = splitSessionHistory([legacyUnknownPose, gymUnknownOnly, markedGym, gymSession]);
  check("An old custom-flow session with a pose no longer in the library still lands in Yoga, and unknown gym moves stay in the gym", isYogaSession(legacyUnknownPose) && !isYogaSession(gymUnknownOnly) && !isYogaSession(markedGym)
    && legacySplit.yoga.map((w) => w.id).join(",") === "yo4" && legacySplit.gym.map((w) => w.id).join(",") === "gym1,gym4,gym5"
    && !isYogaSession(ys("empty", "2026-12-16", "Empty", []))
    && !isYogaSession(ys("unknown", "2026-12-15", "Unknown", [{ exerciseId: "nope", sets: [] }]))
    && sessionsSrc.includes("if (session.division) return session.division === \"yoga\";")
    && sessionsSrc.includes("else if (EXERCISE_MAP[move.exerciseId]) return false;"));
  check("Session history splits cleanly into gym and yoga: each session lands in exactly one, newest first, none dropped", split.gym.map((w) => w.id).join(",") === "gym1,gym2,gym3" && split.yoga.map((w) => w.id).join(",") === "yo1,yo3,yo2" && split.gym.length + split.yoga.length === mixed.length && sortSessions(mixed).map((w) => w.id).join(",") === "gym1,yo1,yo3,yo2,gym2,gym3" && splitSessionHistory([]).gym.length === 0 && splitSessionHistory([]).yoga.length === 0 && split.yoga.every((w) => isYogaSession(w)) && split.gym.every((w) => !isYogaSession(w)));
  check("The yoga logbook counts poses instead of kilos, opens each session to every pose and hold, and has its own empty text", (() => {
    const yHtml = renderToStaticMarkup(createElement(LogbookBody, { sessions: [flowSession, legacyFlow], variant: "yoga" }));
    const yEmpty = renderToStaticMarkup(createElement(LogbookBody, { sessions: [], variant: "yoga" }));
    const gHtml = renderToStaticMarkup(createElement(LogbookBody, { sessions: [gymSession], variant: "gym" }));
    const gDefault = renderToStaticMarkup(createElement(LogbookBody, { sessions: [gymSession] }));
    const gEmpty = renderToStaticMarkup(createElement(LogbookBody, { sessions: [] }));
    return yHtml.includes("<dt>Poses</dt>") && yHtml.includes("<dt>Sets</dt>") && yHtml.includes(">5</dd>") && !yHtml.includes("Volume") && !yHtml.includes(" kg") && !yHtml.includes("move")
      && yHtml.includes("2 poses · 0 sets") && yHtml.includes("3 poses · 0 sets") && yHtml.includes("<strong>Morning flow</strong>") && yHtml.includes("<strong>Wind-down</strong>")
      && !yHtml.includes("Push") && yHtml.includes("1 month, newest first. Open a session to see every pose and hold in it.") && yHtml.includes('class="logbook__since">December 2026</dd>')
      && !yHtml.includes("logbook-row__sets") && (yHtml.match(/logbook-row__toggle/g) ?? []).length === 2
      && yEmpty.includes("No yoga sessions yet") && yEmpty.includes("Start a flow above, or a session from a pose. Finished yoga sessions stay here for good.") && !yEmpty.includes("logbook__month")
      && gHtml === gDefault && gHtml.includes("<dt>Volume</dt>") && gHtml.includes("1 move · 0 sets") && !gHtml.includes("<dt>Poses</dt>")
      && gEmpty.includes("No sessions yet") && gEmpty.includes("Build a custom session or start a day from your plan. Finished sessions stay in your logbook for good.");
  })());
  check("The Yoga division shows its own session history panel and opens the yoga logbook, never the gym one", (() => {
    const yogaAt = training.indexOf('aria-label="Yoga session history"');
    const panel = yogaAt > 0 ? training.slice(training.lastIndexOf("<section", yogaAt), training.indexOf("</section>", yogaAt)) : "";
    const gymAt = training.indexOf('className="panel history-panel"');
    const tipAt = training.indexOf('className="panel train-tip"');
    return panel.length > 0 && gymAt > 0 && yogaAt > gymAt && tipAt > yogaAt
      // both panels sit in the side column of the gym/yoga layout, each behind its own division guard
      && (training.match(/aria-label="Yoga session history"/g) ?? []).length === 1
      && training.slice(gymAt - 80, gymAt).includes('{division === "gym" && (')
      && training.slice(training.indexOf("</section>", gymAt), yogaAt).includes('{division === "yoga" && (')
      && panel.includes('className="panel history-panel yoga-history"')
      && panel.includes('title="Yoga session history"') && panel.includes('hint="Your yoga logbook, newest first — kept apart from the gym one."')
      && panel.includes("{yogaHistory.slice(0, 5).map((w) => (") && panel.includes("{yogaHistory.length > 5 && (")
      && panel.includes("Newest 5 shown · all {yogaHistory.length} sessions kept for good")
      && panel.includes("No yoga sessions yet") && panel.includes("Finished yoga sessions appear here, never in the gym logbook.")
      && panel.includes('onClick={() => void removeWorkout(w)}') && panel.includes("Delete session: ${w.title}")
      && panel.includes('className="history-panel__all" onClick={() => setLogOpen(true)}') && panel.includes("Open the yoga logbook") && panel.includes("<em>{yogaHistory.length}</em>")
      && panel.includes("{w.exercises.length} pose{w.exercises.length === 1 ? \"\" : \"s\"} · {totalSets(w)} set")
      && !panel.includes("history-list__pct") && !panel.includes("history.slice(")
      && training.includes("<div><strong>{history.length}</strong><span>all-time sessions</span></div>")
      && training.includes('sessions={division === "yoga" ? yogaHistory : history}')
      && training.includes('variant={division === "yoga" ? "yoga" : "gym"}');
  })());
  check("README documents that yoga sessions keep their own history and logbook, apart from the gym one", (() => {
    const plain = readFileSync("README.md", "utf8").replace(/\s+/g, " ");
    return plain.includes("**Logbook** with every gym session ever finished (finished yoga sessions have their own logbook under Yoga)")
      && plain.includes("**Yoga session history**")
      && plain.includes("Yoga sessions stay in Yoga.")
      && plain.includes('saved with `division: "yoga"`')
      && plain.includes("never list them")
      && plain.includes("**Yoga session history** panel shows the newest five finished yoga sessions")
      && plain.includes("**Open the yoga logbook** opens the **Yoga logbook**")
      && plain.includes("counting poses and sets instead of kilos (no volume)")
      && plain.includes("Yoga sessions finished before this split are recognised as yoga when every move in them that is still in the library is a yoga pose")
      && plain.includes("A move that has since left the library (a dropped pose from an old custom flow, say) is skipped rather than counted against the session, and a session saved with a division always goes by that mark.");
  })());
  check("A long workout log is kept whole on this device and in the email backup, and backups can carry thousands of sessions", (() => {
    const workouts: WorkoutSession[] = Array.from({ length: 600 }, (_, i) => ({
      id: `w${i}`,
      date: `2026-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`,
      title: `Push · day ${i}`,
      startedAt: 1_700_000_000_000 + i * 86_400_000,
      exercises: [{ exerciseId: "bench", sets: [{ reps: 8, weight: 40 + (i % 20) }, { reps: 8, weight: 42.5 }] }],
    }));
    const normalized = normalizeState({ ...emptyState, workouts });
    const backup = backupData(normalized);
    const worker = readFileSync("worker/index.ts", "utf8");
    const backupSrc = readFileSync("src/lib/backup.ts", "utf8");
    const store = readFileSync("src/lib/store.ts", "utf8");
    return normalized.workouts.length === 600 && JSON.stringify(normalized.workouts) === JSON.stringify(workouts)
      && backup.workouts.length === 600 && backup.workouts[599].id === "w599"
      && store.includes("workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],") && !/workouts\s*=\s*workouts\.slice|workouts\.splice|workouts\.shift|workouts\.pop/.test(store)
      && backupSrc.includes("workouts: state.workouts") && !/workouts\s*=\s*.*\.slice\(/.test(backupSrc)
      && worker.includes("workouts: src.workouts") && worker.includes("const MAX_BODY_BYTES = 4 * 1024 * 1024;")
      && worker.includes("application/vnd.github.raw+json") && worker.includes("(the limit is 4 MB)");
  })());
  check("Live session and logbook styles: ink console, paper stage, step buttons, set pills, logbook rows and button, responsive rail, reduced motion", () => {
    const cssAll = readFileSync("src/styles/training.css", "utf8");
    return cssAll.includes(".panel.session {") && cssAll.includes(".session__bar {") && cssAll.includes(".session-rail__list {") && cssAll.includes(".session-move.is-current {")
      && cssAll.includes(".session-stage__head {") && cssAll.includes(".set-pill {") && cssAll.includes(".set-pill__no {") && cssAll.includes(".session-steps {")
      && cssAll.includes(".session-step--prev:hover:not(:disabled) {") && cssAll.includes(".session-step--next {") && cssAll.includes(".session-step:disabled {")
      && cssAll.includes(".session__foot {") && cssAll.includes(".session-discard {") && cssAll.includes(".session-finish {") && cssAll.includes(".session-empty {")
      && cssAll.includes(".library-card__live {") && cssAll.includes(".history-panel__all {") && cssAll.includes(".history-panel__note {")
      && cssAll.includes(".logbook {") && cssAll.includes(".logbook__totals {") && cssAll.includes(".logbook__month > h3 {") && cssAll.includes(".logbook-row__head {") && cssAll.includes(".logbook-row__toggle {") && cssAll.includes(".logbook-row__delete {") && cssAll.includes(".logbook-row__sets {") && cssAll.includes(".logbook-pill {") && cssAll.includes(".history-list__del {")
      && cssAll.includes("@media (max-width: 980px) {\n  .session__body {") && cssAll.includes("flex-direction: row;\n    gap: 6px;\n    overflow-x: auto;") && cssAll.includes("@media (pointer: coarse) {\n  .session-move__remove {")
      && cssAll.includes("@media (prefers-reduced-motion: reduce) {\n  .live-dot {\n    animation: none;") && cssAll.includes("@media (prefers-reduced-motion: reduce) {\n  .history-panel__all,");
  });
  check("README documents the live session console, Previous / Next exercise, no moves added mid-session, the forever Logbook and the 4 MB backup", (() => {
    const readme = readFileSync("README.md", "utf8");
    const flat = readme.replace(/\s+/g, " ");
    return readme.includes("## Live session and logbook")
      && flat.includes("**Previous** and **Next exercise** step the logger through the moves in the session")
      && flat.includes("A live session cannot have moves added to it: there is no exercise picker inside the session")
      && flat.includes("the library shows **Session live** instead of a start button")
      && flat.includes("Every finished session is kept for good.")
      && flat.includes("**Open the logbook** opens the **Logbook**, which lists every gym session ever saved, grouped by month (newest first)")
      && flat.includes("A backup can be up to **4 MB**") && flat.includes("re-reads the same file as raw bytes")
      && flat.includes("Finished sessions are only removed when you delete them.") && flat.includes("Every row in the logbook and in the **Session history** panel has a delete button (the trash icon)")
      && !readme.includes("or added to a session, FORM shows a safety warning");
  })());
  check("Timed logger: rep-less moves get a countdown ring with start, pause, resume, reset, hold-time stepper and Log hold; reps stay untouched", () => {
    return training.includes("type HoldTimer = { total: number; left: number; endsAt: number | null };")
      && training.includes("const [hold, setHold] = useState<HoldTimer | null>(null);")
      && training.includes("const isTimed = Boolean(currentExerciseId && isTimedExercise(currentExerciseId));")
      && training.includes("const startHold = () =>") && training.includes("const pauseHold = () =>") && training.includes("const rewindHold = () =>") && training.includes("const setHoldTotal = (seconds: number) =>")
      && training.includes("const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));") && training.includes("setHold((h) => (h ? { ...h, left: 0, endsAt: null } : h));")
      && training.includes("const total = lastSet && isTimedSet(lastSet) ? clampHold(lastSet.seconds ?? suggested) : suggested;")
      && training.includes("setHold({ total, left: total, endsAt: null });")
      && training.includes("<Ring") && training.includes("label={`${clockText(hold.left)} of ${clockText(hold.total)} remaining`}") && training.includes("<strong>{clockText(hold.left)}</strong>")
      && training.includes("hold.left === 0 ? \"done\" : hold.endsAt ? \"holding\" : hold.left < hold.total ? \"paused\" : \"ready\"")
      && training.includes("<Pause size={15} /> Pause") && training.includes("hold.left > 0 && hold.left < hold.total ? \"Resume\" : \"Start\"") && training.includes("<RotateCcw size={15} /> Reset")
      && training.includes("label=\"hold time\"") && training.includes("step={holdStep(hold.total)}") && training.includes("min={MIN_HOLD}") && training.includes("max={MAX_HOLD}") && training.includes("suffix=\"sec\"")
      && training.includes("<Check size={17} /> Log hold") && training.includes("onClick={logHold}") && training.includes("onClick={logSet}")
      && training.includes("const logHold = () => {") && training.includes("const held: WorkoutSet = { reps: 0, weight: 0, seconds };")
      && training.includes("notify(`Hold logged — ${name} for ${durationText(seconds)}. Rest ${active.rest ?? 90}s.`);")
      && training.includes("{isTimed && hold ? (") && training.includes("<Stepper label=\"weight\" value={weight}") && training.includes("<Stepper label=\"reps\" value={reps}")
      && training.includes("{setLabel(set)}") && training.includes("body: `${EXERCISE_MAP[exerciseId]?.name ?? \"Exercise\"} — ${setSummary(set)}.`,") && !training.includes("${set.weight > 0 ? `${set.weight} kg × ` : \"\"}${set.reps} reps")
      && training.includes("{active.rest ?? 90}-second rest starts after each logged set.");
  });
  check("Timed sessions: finishing without weight leaves kg out of the toast and history; weight sessions keep it", () => {
    return training.includes("if (isTimedExercise(currentExerciseId)) {") && training.includes("setHold(null);")
      && training.includes("notify(\n      volume > 0\n        ? `Session saved — ${setCount} set${setCount === 1 ? \"\" : \"s\"}, ${volume.toLocaleString()} kg of work.`\n        : `Session saved — ${setCount} set${setCount === 1 ? \"\" : \"s\"} of holds and movement.`,\n    );")
      && training.replace(/\s+/g, " ").includes("{w.exercises.length} moves · {totalSets(w)} sets {Math.round(volumeOf(w)) > 0 ? ` · ${Math.round(volumeOf(w)).toLocaleString()} kg` : \"\"}");
  });
  check("Timed + safety styles: hold logger card, countdown ring text, warning blocks, grouped moves, sticky actions and phone layout", trainingCss.includes(".hold-logger {") && trainingCss.includes(".hold-logger.is-running {") && trainingCss.includes(".hold-logger.is-done {") && trainingCss.includes(".hold-logger__clock .ring__body strong {") && trainingCss.includes(".hold-logger__controls .btn {") && trainingCss.includes(".hold-logger__hint {") && trainingCss.includes(".modal.safety-modal {") && trainingCss.includes("z-index: 560;") && trainingCss.includes(".safety-modal__card {") && trainingCss.includes("border-top: 5px solid var(--orange);") && trainingCss.includes(".safety-block--basics {") && trainingCss.includes(".safety-block--avoid {") && trainingCss.includes(".safety-list li::before {") && trainingCss.includes(".safety-moves > li > strong {") && trainingCss.includes(".safety-note {") && trainingCss.includes(".safety-modal__actions {") && trainingCss.includes(".safety-modal__actions .btn {"));
  check("Custom session opens the split picker; Custom flow opens the flow builder instead of a blank session", training.includes('import { SessionBuilder } from "../components/SessionBuilder";') && training.includes('onClick={() => (division === "yoga" ? openFlow(null) : setPlanOpen(true))}') && training.includes("<SessionBuilder") && training.includes('import { FlowBuilder } from "../components/FlowBuilder";') && training.includes("<FlowBuilder") && training.includes("onCreate={createFlow}") && training.includes("onUpdate={updateFlow}") && training.includes("onStart={startCustomFlow}") && !training.includes("startEmpty") && training.includes("plans={state.plans}") && training.includes("onCreate={createPlan}") && training.includes("onUpdate={updatePlan}") && training.includes("onStart={startPlan}") && !existsSync("src/components/PlanBuilder.tsx") && !training.includes("PlanBuilder") && !training.includes("nextPlanDay"));
  check("The picker first asks for a split: saved splits, ready-made splits or a custom build", /type Step = "pick" \| "plan"/.test(builderSrc) && builderSrc.includes("Your saved splits") && builderSrc.includes("Ready-made splits") && builderSrc.includes("Build a custom split") && builderSrc.includes("setStep(\"plan\")") && builderSrc.includes("Add a day") && builderSrc.includes("Choose weekdays") && builderSrc.includes('{activePick === "custom" ? "Build split" : "Choose weekdays"} <ArrowRight size={15} />') && builderSrc.includes("<ArrowLeft size={15} /> Back") && builderSrc.indexOf("Your saved splits") < builderSrc.indexOf("Ready-made splits") && builderSrc.indexOf("Ready-made splits") < builderSrc.indexOf("Build a custom split") && builderSrc.includes("validWeek(saved.week, saved.days.length) ?? suggestWeek(saved.days.length)"));
  const weekAt = builderSrc.indexOf('role="group" aria-label="Training week"');
  check("The plan step lists all seven weekdays with a Rest option, a suggestion and today's result", weekAt > 0 && builderSrc.indexOf("WEEKDAYS.map((label, i)") > weekAt && builderSrc.indexOf('<option value="">Rest</option>') > weekAt && builderSrc.indexOf("Suggest a week") > weekAt && builderSrc.includes("`Today (${WEEKDAYS[weekday]}) trains ${days[todaySlot]?.label.trim() || \"this day\"}.") && builderSrc.includes("`Today (${WEEKDAYS[weekday]}) is a rest day. Next session: ${WEEKDAYS[nextSlot]} · ${days[nextDayIndex]?.label.trim() || \"workout\"}.") && builderSrc.includes("aria-label={`${label} session`}") && /const save = \(andStart: boolean\)/.test(builderSrc) && builderSrc.includes("week: validWeek(week, days.length) ?? suggestWeek(days.length)") && builderSrc.includes("if (editId) onUpdate(plan);") && builderSrc.includes("onStart(plan, startIndex)") && builderSrc.includes("Save &amp; start today") && builderSrc.includes('{editId ? "Save changes" : "Save split"}') && builderSrc.includes("trainingCount === 0") && builderSrc.includes('"Give at least one weekday a workout."'));
  const daysAt = builderSrc.indexOf('className="plan-day-list"');
  check("Every split's days are editable: each day has its own list of one or more exercises", !builderSrc.includes("customDays") && builderSrc.includes('type Step = "pick" | "plan"') && /const patchDay = \(dayId: string, patch: \(day: PlanDay\) => PlanDay\)/.test(builderSrc) && daysAt > weekAt && builderSrc.indexOf("days.map((day, dayIndex)") > daysAt && builderSrc.includes("addExercise(day.id, e.target.value);") && builderSrc.includes("void removeExercise(day.id, ex.exerciseId)") && builderSrc.includes("aria-label={`Add an exercise to ${day.label || \"this day\"}`}") && builderSrc.includes("<Stepper") && builderSrc.includes("className=\"plan-ex-list__reps\"") && builderSrc.includes("{EXERCISES.map((ex) => (") && builderSrc.includes("const starter = [makeDay(\"Day 1\", [{ exerciseId: \"squat\", sets: 3, reps: \"8–10\" }])];") && builderSrc.includes("setDays(saved.days);") && builderSrc.includes("setDays(plan.days);") && /days: days\.map\(\(d\) => \(\{/.test(builderSrc) && builderSrc.includes("exercises: d.exercises.map((e) => ({ ...e, reps: e.reps.trim() || \"8–10\" })),"));
  check("Adding or deleting a day keeps the week in step; days keep separate lists", builderSrc.includes("if (autoWeek) setWeek(suggestWeek(next.length));") && builderSrc.includes("setWeek((w) => w.map((slot) => (slot === null ? null : slot === index ? null : slot > index ? slot - 1 : slot)));") && builderSrc.includes("Weekdays that trained this day become rest days. Other days keep their exercises.") && /const setSlot = \(slotWeekday: number, value: string\) => \{\s+setAutoWeek\(false\);/.test(builderSrc) && builderSrc.includes("setAutoWeek(true);") && builderSrc.includes("disabled={days.length === 1}") && builderSrc.includes("disabled={days.length >= 10}") && /const emptyDay = days\.some\(\(d\) => d\.label\.trim\(\)\.length === 0 \|\| d\.exercises\.length === 0\);/.test(builderSrc) && builderSrc.includes('"Every day needs a name and at least one exercise."') && builderSrc.includes("setDays((list) => list.map((d) => (d.id === dayId ? patch(d) : d)));") && /setSplit\(saved\.split\);\s+setName\(saved\.name\);\s+setDays\(saved\.days\);/.test(builderSrc));
  check("Each saved split is stored as a card with its week, today's session and rest days", training.includes('title="Custom session + split"') && training.includes("No split saved yet.") && training.includes('className="plan-days"') && training.includes('aria-label={`Exercises in ${plan.name}`}') && training.includes("`${EXERCISE_MAP[ex.exerciseId]?.name ?? ex.exerciseId} ${ex.sets} × ${ex.reps}`") && training.includes('weekdays.join(" · ")') && training.includes('"Not scheduled"') && training.includes("plan.days.map((day, i) =>") && training.includes('className="plan-week"') && training.includes('slot === null ? "is-rest" : ""') && training.includes('todayChoice?.weekday === i ? "is-today" : ""') && training.includes("Rest day today") && !training.includes("nextPlanDay") && training.includes("const index = dayIndex ?? todayChoice?.index ?? null;") && training.includes("{scheduled ? `Start today · ${todayLabel}` : `Start ${todayLabel}`}") && training.includes("Start {earlyLabel} early") && training.includes("todayChoice?.nextIndex ?? null") && training.includes("{plan.split ? \"Split\" : \"Custom split\"} · {week ? \"weekly\" : \"rotating\"}") && training.includes("schedules stay on this device") && training.includes("<Moon size={15} /> Rest day today"));
  check("Starting a split on a rest day warns instead of starting a workout", training.includes('notify("Rest day today — recover, or start the next workout early.", "warn");') && training.includes('const todayChoice = planToday(plan, state.workouts);') && training.includes('notify("Finish or discard the current session before starting a plan day.", "warn");'));
  check("The week strip, week editor and step footer have their own styles", trainingCss.includes(".plan-days {") && trainingCss.includes(".plan-days__head span {") && trainingCss.includes(".plan-add-day {") && trainingCss.includes(".split-card__days b {") && trainingCss.includes(".plan-week {") && trainingCss.includes(".plan-week li.is-today {") && trainingCss.includes(".plan-card__early {") && trainingCss.includes(".plan-step__count {") && trainingCss.includes(".week-edit__row.is-today {") && trainingCss.includes(".week-edit__row.is-rest {") && trainingCss.includes(".plan-week-edit > .plan-modal__foot") && trainingCss.includes("@media (max-width: 520px)") && !trainingCss.includes(".plan-tabs") && !builderSrc.includes("plan-tabs"));
  const readmeFlat = readme.replace(/\s+/g, " ");
  check("README and About describe the merged custom session + split, its weekdays and per-day exercises", readmeFlat.includes("## Custom session + split") && readme.includes("Pick a split") && readme.includes("Plan your week & exercises") && readmeFlat.includes("Every day's exercises are saved separately with the split") && readmeFlat.includes("each day and its exercises") && readme.includes("Rest day today") && readme.includes("Save & start today") && readme.includes("keep rotating") && about.replace(/\s+/g, " ").includes("Custom session + split: pick push / pull / legs, upper / lower, full body + intervals or your own days; every day keeps its own exercises") && about.includes("the card recommends today's session — or a rest day"));
}

// ---------------------------------------------------------------------------
// Ads by Adsterra: a banner under the top nav, a banner at the bottom (docked above the bottom nav on phones), and one opening popup
// ---------------------------------------------------------------------------
{
  const adsLib = readFileSync("src/lib/ads.ts", "utf8");
  const slot = readFileSync("src/components/AdSlot.tsx", "utf8");
  const popup = readFileSync("src/components/AdPopup.tsx", "utf8");
  const small = readFileSync("src/lib/useSmallScreen.ts", "utf8");
  const adFrame = readFileSync("public/ad-frame.html", "utf8");
  const app = readFileSync("src/App.tsx", "utf8");
  const profile = readFileSync("src/pages/Profile.tsx", "utf8");
  const adsCss = readFileSync("src/styles/ads.css", "utf8");
  const indexCss = readFileSync("src/index.css", "utf8");
  const indexHtml = readFileSync("index.html", "utf8");
  const store = readFileSync("src/lib/store.ts", "utf8");
  const backup = readFileSync("src/lib/backup.ts", "utf8");
  const readme = readFileSync("README.md", "utf8");
  const readmeFlat = readme.replace(/\s+/g, " ");
  const pageSrc = ["Today", "Nutrition", "Water", "Training", "About"].map((n) => readFileSync(`src/pages/${n}.tsx`, "utf8")).join("\n");
  const zone = "a1b2c3d4e5f60718293a4b5c6d7e8f90";

  check("Ads: 728×90 on desktop, 320×50 on phones, 300×250 for the popup, and only Today, Nutrition, Water, Training and Coach show banners", AD_SIZE.desktop.width === 728 && AD_SIZE.desktop.height === 90 && AD_SIZE.mobile.width === 320 && AD_SIZE.mobile.height === 50 && AD_SIZE.popup.width === 300 && AD_SIZE.popup.height === 250 && JSON.stringify(AD_TABS) === JSON.stringify(["today", "nutrition", "water", "training", "coach"]));
  check("Ads: a zone key must look like an Adsterra key — blank, short, long, spaced, quoted or tag-like values count as 'no key'", isAdZoneKey(zone) && isAdZoneKey(` ${zone} `) && isAdZoneKey("A".repeat(16)) && !isAdZoneKey("") && !isAdZoneKey("   ") && !isAdZoneKey("a".repeat(15)) && !isAdZoneKey("a".repeat(65)) && !isAdZoneKey(`${zone} ${zone}`) && !isAdZoneKey(`"${zone}"`) && !isAdZoneKey(`<script>${zone}`) && !isAdZoneKey(`${zone}/x`) && !isAdZoneKey(`${zone}" onload="x`) && !isAdZoneKey(undefined) && !isAdZoneKey(null));
  check("Ads: each frame loads a real page on FORM's own origin (public/ad-frame.html?zone=…&size=…) instead of srcDoc, so Adsterra can see the site's hostname", AD_FRAME_PATH === "/ad-frame.html" && adFrameSrc(zone, "desktop") === `/ad-frame.html?zone=${zone}&size=desktop` && adFrameSrc(zone, "mobile") === `/ad-frame.html?zone=${zone}&size=mobile` && adFrameSrc(zone, "popup") === `/ad-frame.html?zone=${zone}&size=popup` && adFrameSrc("bad zone", "desktop") === "" && adFrameSrc(`<script>${zone}`, "desktop") === "" && adFrameSrc(`${zone}" onload="x`, "desktop") === "" && adFrame.startsWith("<!doctype html>") && adFrame.includes("desktop: { width: 728, height: 90 }") && adFrame.includes("mobile: { width: 320, height: 50 }") && adFrame.includes("popup: { width: 300, height: 250 }") && adFrame.includes('window.atOptions = { key: zone, format: "iframe", height: chosen.height, width: chosen.width, params: {} };') && adFrame.includes("https://www.highperformanceformat.com/' + zone + '/invoke.js") && (adFrame.match(/https?:\/\//g) || []).length === 1 && !/popunder|social ?bar|smartlink|eval\(|innerHTML|onclick/i.test(adFrame) && !/srcDoc=/.test(slot + popup + adFrame));
  check("Ads: keys come from literal VITE_ADSTERRA_BANNER_DESKTOP / _MOBILE / _POPUP reads and the app has no ad script in index.html", adsLib.includes("import.meta.env.VITE_ADSTERRA_BANNER_DESKTOP") && adsLib.includes("import.meta.env.VITE_ADSTERRA_BANNER_MOBILE") && adsLib.includes("import.meta.env.VITE_ADSTERRA_BANNER_POPUP") && adsLib.includes('return isAdZoneKey(raw) ? raw.trim() : "";') && adsLib.includes('return adZone("desktop") !== "" || adZone("mobile") !== "" || adZone("popup") !== "";') && !/highperformanceformat|profitablecpmrate|adsterra/i.test(indexHtml));
  check("Ads: every ad frame is sandboxed with scripts, same-origin and popups (Adsterra's script reads cookies and storage) but without top-navigation, forms or modals", adsLib.includes('export const AD_SANDBOX = "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";') && (slot.match(/sandbox=/g) || []).length === 1 && slot.includes("sandbox={AD_SANDBOX}") && (popup.match(/sandbox=/g) || []).length === 1 && popup.includes("sandbox={AD_SANDBOX}") && !/sandbox="[^"]*allow-(top-navigation|forms|modals)/.test(adsLib + slot + popup + adFrame) && slot.includes('loading="lazy"') && slot.includes('title="Advertisement"') && slot.includes("if (!src) return null;"));
  check("Ads: banners are labelled 'Ad' with no hide button; Profile's Ads note explains what runs and that ads cannot be hidden", slot.includes("<span>Ad</span>") && !/Hide ads|setAdsHidden|useAdsHidden|ad-slot__hide/.test(slot) && slot.includes("export function AdPreference()") && slot.includes("Ads cannot be hidden in the app.") && !slot.includes("type=\"checkbox\"") && !/form\.ads|localStorage/.test(slot));
  check("Ads: there is no hide/show preference left anywhere — no form.ads key, no hidden helpers in the ads library, CSS or popup", !/HIDDEN_KEY|form\.ads|setAdsHidden|useAdsHidden|useSyncExternalStore|subscribeAds|readAdsHidden/.test(adsLib) && !/ad-slot__hide|ad-pref__toggle/.test(adsCss) && !/setAdsHidden|useAdsHidden|Show ads on this device|>\s*Hide ads\s*</.test(popup + slot) && !/adHide|adsHidden/.test(store + backup));
  check("Ads: one banner sits directly under the top navigation bar and one at the foot of the content, both only on the content tabs; pages never render a banner themselves", app.includes('{AD_TABS.includes(tab) && <AdSlot key={`top-${tab}`} placement="top" />}') && app.includes('{AD_TABS.includes(tab) && <AdSlot key={`bottom-${tab}`} placement="bottom" />}') && app.indexOf('placement="top"') > app.indexOf("</header>") && app.indexOf('placement="top"') < app.indexOf('<main className="main" id="main">') && app.indexOf('placement="bottom"') > app.indexOf('<main className="main" id="main">') && app.indexOf('placement="bottom"') < app.indexOf('<footer className="site-foot">') && app.includes('import { AdSlot } from "./components/AdSlot";') && app.includes('import { AD_TABS } from "./lib/ads";') && !pageSrc.includes("AdSlot") && !pageSrc.includes("AdPopup") && profile.includes("{adsConfigured() && <AdPreference />}") && !/\.ad-slot|ad-slot__/.test(profile) && small.includes('export const SMALL_SCREEN = "(max-width: 799px)";'));
  check("Ads: the opening popup is a banner in a dialog whose only button is Cancel; it shows on every load (nothing is remembered) and Cancel, Escape or the backdrop closes it", popup.includes("const [open, setOpen] = useState(true);") && !/localStorage|sessionStorage|form\.ads|AppState/.test(popup) && popup.includes('adPopupPlacement(small ? "mobile" : "desktop")') && popup.includes('if (e.key === "Escape") setOpen(false);') && popup.includes("onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}") && (popup.match(/<button/g) || []).length === 1 && /<button[^]*?autoFocus>\s*Cancel\s*<\/button>/.test(popup) && popup.includes('role="dialog"') && popup.includes('aria-modal="true"') && popup.includes("if (!open || !placement || !src) return null;") && app.includes("<AdPopup />") && app.indexOf("<AdPopup />") > app.indexOf("</nav>"));
  check("Ads: the popup uses its own 300×250 zone when set and otherwise the screen's banner zone; no zone at all means no popup", adsLib.includes('const own = adZone("popup");') && adsLib.includes('if (own) return { zone: own, size: "popup" };') && adsLib.includes("return zone ? { zone, size: screen } : null;"));
  check("Ads: quiet styling — top banner under the bar, bottom banner docked above the 62px bottom navigation bar up to 980px, page padding and toasts clear the dock only while it is shown, compact popup card; ads.css loads before responsive.css", adsCss.includes(".ad-slot--top {") && adsCss.includes(".ad-slot--bottom {") && adsCss.includes("position: fixed;") && adsCss.includes("bottom: calc(62px + env(safe-area-inset-bottom, 0px));") && adsCss.includes("z-index: 99;") && adsCss.includes(".shell:has(.ad-slot--bottom) .main {") && adsCss.includes("padding-bottom: calc(205px + env(safe-area-inset-bottom, 0px));") && adsCss.includes("padding-bottom: calc(166px + env(safe-area-inset-bottom, 0px));") && adsCss.includes(".shell:has(.ad-slot--bottom) .toast {") && adsCss.includes("bottom: calc(198px + env(safe-area-inset-bottom, 0px));") && adsCss.includes("bottom: calc(158px + env(safe-area-inset-bottom, 0px));") && adsCss.includes(".ad-slot--mobile:not(.ad-slot--bottom)") && adsCss.includes("margin-left: calc(50% - 50vw);") && adsCss.includes(".ad-pop__card {") && adsCss.includes(".ad-pop__cancel {") && !adsCss.includes(".ad-pref__toggle") && adsCss.includes(".ad-pref__note") && indexCss.indexOf("./styles/ads.css") > indexCss.indexOf("./styles/about.css") && indexCss.indexOf("./styles/ads.css") < indexCss.indexOf("./styles/responsive.css"));
  check("README explains Adsterra setup and placements: top banner under the nav, bottom banner above the mobile bottom bar, opening popup with Cancel, the three VITE_ names, Cloudflare build variables and no way to hide ads", readme.includes("## Ads (Adsterra)") && readmeFlat.includes("VITE_ADSTERRA_BANNER_DESKTOP=your_728x90_zone_key") && readmeFlat.includes("VITE_ADSTERRA_BANNER_MOBILE=your_320x50_zone_key") && readmeFlat.includes("VITE_ADSTERRA_BANNER_POPUP=your_300x250_zone_key") && readmeFlat.includes("no pop-unders") && readmeFlat.includes("cannot be hidden") && readmeFlat.includes("Settings → Build → Build variables and secrets") && readmeFlat.includes("public/ad-frame.html") && readmeFlat.includes("**Opening popup**") && readmeFlat.includes("**Cancel**"));
}

// Winter Arc feedback: asked when a challenge (or the whole arc) is marked complete, saved on the season's record
{
  const season = "2026–27";
  const keyFeb = `${season}:pick-february-3`;
  const keyFeb5 = `${season}:pick-february-5`;
  const longNote = "x".repeat(400);
  const clean = sanitizeArcFeedback(
    [
      { key: "2026–27:arc-complete", changes: ["Better sleep", "Fitter or stronger", "Not a real change", "Better sleep"], note: "  Slept   better\nand woke up easier.  ", at: 1790000000000 },
      { key: keyFeb, changes: ["More energy"], note: "", at: -5 },
      { key: "2026–27:journaling", changes: [], note: "  Wrote every night  ", at: "x" },
      { key: "2026–27:pick-february-4", changes: [], note: "   ", at: 1 },
      { key: "2025–26:pick-february-3", changes: ["More energy"], note: "", at: 5 },
      { key: "2026–27:abc_DEF", changes: ["More energy"], note: "", at: 5 },
      { key: "2026–27:arc-complete", changes: ["Better mood"], note: "kept latest", at: 7 },
      { key: keyFeb5, changes: [], note: longNote, at: 9 },
      "junk",
      null,
    ],
    season,
    10,
  );
  // Entries without a usable `at` are treated as expired and dropped too.
  const expected = [
    { key: "2026–27:arc-complete", changes: ["Better mood"], note: "kept latest", at: 7 },
    { key: keyFeb5, changes: [], note: "x".repeat(280), at: 9 },
  ];
  check("Feedback choices are the eight fixed changes (so saved feedback validates) and the note is capped at 280 characters", ARC_FEEDBACK_CHANGES.length === 8 && ARC_FEEDBACK_CHANGES.every((c) => typeof c === "string" && c.length > 3) && ARC_FEEDBACK_NOTE_MAX === 280 && ARC_FEEDBACK_MAX === 40);
  check("sanitizeArcFeedback keeps well-formed feedback for the season: known changes only, note trimmed and capped, season-prefixed tick keys (never a video id), latest entry per key, empty entries and junk dropped, entries without a usable time dropped", JSON.stringify(clean) === JSON.stringify(expected), JSON.stringify(clean).slice(0, 200));
  check("sanitizeArcFeedback caps a season at 40 entries and ignores non-arrays", sanitizeArcFeedback(Array.from({ length: 60 }, (_, i) => ({ key: `2026–27:slug-${i}`, changes: ["More energy"], note: "", at: i + 1 })), season, 100).length === 40 && sanitizeArcFeedback("nope", season, 100).length === 0 && sanitizeArcFeedback([{ key: keyFeb, changes: ["More energy"], note: "", at: 1 }], "junk", 100).length === 0);
  const noFb = sanitizeArcRecords({ "2026–27": { done: 2, total: 20, complete: false, auto: true } });
  check("sanitizeArcRecords leaves a record without feedback exactly as before (no feedback key)", JSON.stringify(noFb) === JSON.stringify({ "2026–27": { done: 2, total: 20, complete: false, auto: true } }));
  const withFb = sanitizeArcRecords({
    "2026–27": { done: 3, total: 20, complete: true, auto: true, feedback: clean },
    "2025–26": { done: 2, total: 20, complete: false, auto: false, feedback: [{ key: "bad", changes: ["More energy"], note: "", at: 1 }] },
  }, 10);
  check("sanitizeArcRecords keeps sanitized feedback on a record and drops junk feedback (and the empty feedback key)", JSON.stringify(withFb["2026–27"].feedback) === JSON.stringify(expected) && JSON.stringify(Object.keys(withFb["2026–27"])) === JSON.stringify(["done", "total", "complete", "auto", "feedback"]) && !("feedback" in withFb["2025–26"]) && JSON.stringify(withFb["2025–26"]) === JSON.stringify({ done: 2, total: 20, complete: false, auto: false }));

  const baseRec = { "2026–27": { done: 1, total: 20, complete: false, auto: false, feedback: [{ key: keyFeb, changes: ["More energy"], note: "", at: 5 }] } };
  const updated = withArcRecord(baseRec, season, { done: 2, total: 20, complete: false, auto: false }, 10);
  check("withArcRecord carries saved feedback over when the season's counts change, and returns the same object when nothing changed", JSON.stringify(updated[season]) === JSON.stringify({ done: 2, total: 20, complete: false, auto: false, feedback: baseRec["2026–27"].feedback }) && updated[season].feedback === baseRec["2026–27"].feedback && withArcRecord(updated, season, { done: 2, total: 20, complete: false, auto: false }, 10) === updated && withArcRecord(updated, season, null, 10) === updated);
  const added = addArcFeedback(updated, season, { key: arcCompleteKey(season), changes: ["Better sleep", "Nope"], note: "  Calmer  ", at: 9 }, 10);
  const replaced = addArcFeedback(added, season, { key: keyFeb, changes: ["Sharper focus"], note: "", at: 11 }, 11);
  const empty = addArcFeedback(added, season, { key: `${season}:journaling`, changes: [], note: "   ", at: 12 }, 12);
  check("addArcFeedback adds an entry to the season's record (sanitized), replaces an earlier entry for the same tick, ignores empty answers and seasons with no record", added[season].feedback?.length === 2 && JSON.stringify(added[season].feedback.find((f) => f.key === arcCompleteKey(season))) === JSON.stringify({ key: arcCompleteKey(season), changes: ["Better sleep"], note: "Calmer", at: 9 }) && replaced[season].feedback?.length === 2 && JSON.stringify(replaced[season].feedback.find((f) => f.key === keyFeb)) === JSON.stringify({ key: keyFeb, changes: ["Sharper focus"], note: "", at: 11 }) && JSON.stringify(replaced[season].feedback.find((f) => f.key === arcCompleteKey(season))) === JSON.stringify({ key: arcCompleteKey(season), changes: ["Better sleep"], note: "Calmer", at: 9 }) && JSON.stringify(empty[season].feedback) === JSON.stringify(added[season].feedback) && addArcFeedback(updated, "2025–26", { key: "2025–26:arc-complete", changes: ["More energy"], note: "", at: 1 }, 10) === updated);
  const rowsWithFb = winterArcRecord({ ...emptyState, arcChallenges: { [keyFeb]: true }, arcRecords: { [season]: { done: 1, total: 20, complete: false, auto: true, feedback: [{ key: keyFeb, changes: ["Better sleep"], note: "Slept better", at: Date.now() - 60_000 }] } } });
  const rowWithFb = rowsWithFb.find((r) => r.season === season);
  check("winterArcRecord rows carry the season's saved feedback, and a row without feedback has an empty list", !!rowWithFb && rowWithFb.feedback.length === 1 && rowWithFb.feedback[0].note === "Slept better" && rowsWithFb.every((r) => Array.isArray(r.feedback)) && rowsWithFb.filter((r) => r.season !== season).every((r) => r.feedback.length === 0));
  check("arcFeedbackLabel names the whole arc, an automatic pick slot and a hand-picked slug", arcFeedbackLabel("2026–27:arc-complete") === "Whole arc" && arcFeedbackLabel("2026–27:pick-february-3") === "February challenge 3" && arcFeedbackLabel("2026–27:november-1") === "November 1" && arcFeedbackLabel("2026–27:journaling") === "Journaling" && arcFeedbackLabel("2026–27:fifty-soft") === "Fifty soft");

  const noop = () => {};
  const fbHtml = renderToStaticMarkup(createElement(ArcFeedbackDialog, { season, challenge: "Try this challenge today", onSave: noop, onSkip: noop }));
  check("Feedback dialog asks what changed after completing the challenge: quoted title, every quick pick as a toggle chip, optional note capped at 280, Skip first and Save disabled until answered", fbHtml.includes('role="dialog"') && fbHtml.includes('aria-modal="true"') && fbHtml.includes("Winter Arc feedback") && fbHtml.includes("What changed after completing this challenge?") && fbHtml.includes("“Try this challenge today”") && ARC_FEEDBACK_CHANGES.every((c) => fbHtml.includes(`>${c}</button>`)) && (fbHtml.match(/aria-pressed="false"/g) ?? []).length === ARC_FEEDBACK_CHANGES.length && new RegExp(`maxlength="${ARC_FEEDBACK_NOTE_MAX}"`, "i").test(fbHtml) && fbHtml.includes(">Skip</button>") && /<button[^>]*disabled=""[^>]*>Save feedback<\/button>/.test(fbHtml) && !/<button[^>]*disabled=""[^>]*>Skip<\/button>/.test(fbHtml), fbHtml.slice(0, 200));
  const arcFbHtml = renderToStaticMarkup(createElement(ArcFeedbackDialog, { season, challenge: null, onSave: noop, onSkip: noop }));
  check("Feedback dialog for the whole arc asks what changed over Winter Arc <season>", arcFbHtml.includes(`What changed over Winter Arc ${season}?`) && arcFbHtml.includes(`Winter Arc ${season} · whole arc`) && !arcFbHtml.includes("after completing this challenge"));

  const recHtml = renderToStaticMarkup(createElement(WinterRecordCard, {
    state: {
      ...emptyState,
      arcChallenges: { [keyFeb]: true },
      arcRecords: { [season]: { done: 1, total: 20, complete: false, auto: true, feedback: [{ key: keyFeb, changes: ["Better sleep", "More energy"], note: "Slept better", at: Date.now() - 60_000 }] } },
    },
  }));
  check("Profile's Winter Arc record lists saved feedback under the season: what changed, the challenge label, the picked changes and the note", recHtml.includes("winter-record__feedback") && recHtml.includes("What changed") && recHtml.includes("February challenge 3") && recHtml.includes(">Better sleep</span>") && recHtml.includes(">More energy</span>") && recHtml.includes("Slept better") && recHtml.includes("Slept better") === recHtml.includes("winter-record__fb-note"));

  const arcCardFbSrc = readFileSync("src/components/WinterArcCard.tsx", "utf8");
  check("Winter Arc card opens the feedback dialog once per newly ticked challenge and when the arc is marked complete (not on untick or undo), saves by addArcFeedback on the season's record, and Skip only closes the dialog", arcCardFbSrc.includes('import { ArcFeedbackDialog, type ArcFeedbackDraft } from "./ArcFeedbackDialog";') && arcCardFbSrc.includes("if (!tried && !hasFeedback(seasonLabel, key)) setPrompt({ key, challenge: title, season: seasonLabel });") && arcCardFbSrc.includes("if (complete && !hasFeedback(seasonLabel, completeKey))") && arcCardFbSrc.includes("arcRecords: addArcFeedback(s.arcRecords, at.season, {") && arcCardFbSrc.includes("onSkip={() => setPrompt(null)}") && /onSkip=\{\(\) => setPrompt\(null\)\}/.test(arcCardFbSrc) && !/onSkip=\{[^}]*addArcFeedback/.test(arcCardFbSrc));
  const fbSrc = readFileSync("src/components/ArcFeedbackDialog.tsx", "utf8");
  check("Feedback dialog: Escape, backdrop, close button and Skip all call onSkip (nothing saved); Save keeps the quick picks in their shown order and sends the trimmed note; it portals to document.body in the browser", fbSrc.includes("if (e.key === \"Escape\") onSkip();") && fbSrc.includes("onMouseDown={(e) => e.target === e.currentTarget && onSkip()}") && fbSrc.includes("aria-label=\"Close feedback and skip\"") && fbSrc.includes("changes: ARC_FEEDBACK_CHANGES.filter((c) => picked.includes(c))") && fbSrc.includes("note: cleanNote.slice(0, ARC_FEEDBACK_NOTE_MAX)") && fbSrc.includes("createPortal(dialog, document.body)"));
  const winterCss3 = readFileSync("src/styles/winter-arc.css", "utf8");
  check("Feedback dialog and saved-feedback styles exist (selected chip, change pills, note, record row wrapper)", winterCss3.includes(".arc-fb__card {") && winterCss3.includes(".arc-fb__chip.is-active {") && winterCss3.includes(".arc-fb__note {") && winterCss3.includes(".winter-record__row {") && winterCss3.includes(".winter-record__feedback {") && winterCss3.includes(".winter-record__change {") && winterCss3.includes(".winter-record__fb-note {"));
  const readmeFb = readFileSync("README.md", "utf8").replace(/\s+/g, " ");
  check("README explains the Winter Arc feedback prompt, where it is saved and shown", readmeFb.includes("**What changed after completing this challenge?**") && readmeFb.includes("arcRecords[season].feedback") && readmeFb.includes("What changed"));
}

// Winter Arc reviews: positive feedback shown at the place of Winter Arc, bad words censored, nothing hidden
{
  const season = "2026–27";
  const masked = [
    ["fuck this shit", "f*** this s***"],
    ["Fucking GREAT, asshole!", "F****** GREAT, a******!"],
    ["What a bullshit week, those bitches and motherfuckers", "What a b******* week, those b****** and m************"],
    ["That was shitty and damn annoying, wtf", "That was s***** and d*** annoying, w**"],
    ["fuck fuck fuck", "f*** f*** f***"],
  ] as const;
  const innocent = "Class, assume the cocktail analyst from Scunthorpe passed the assessment — shitake mushrooms are fine.";
  check("censorWords masks bad words as first letter + asterisks, keeps word length and every other word, and leaves innocent words alone (class, assume, cocktail, analyst)", masked.every(([raw, want]) => censorWords(raw) === want) && masked.every(([raw]) => censorWords(raw).length === raw.length) && censorWords(innocent) === innocent && censorWords("").length === 0 && !hasBadWord(innocent) && hasBadWord("Fuck") && hasBadWord("what a Bitch") && censorWords("fuck, shit, piss.").split(" ").length === 3, JSON.stringify(masked.map(([raw]) => censorWords(raw))));

  const pos = (changes: string[], note: string) => isPositiveFeedback({ changes, note });
  check("A feedback entry counts as positive with a quick change picked and no negative wording, or with a positive note alone", pos(["More energy"], "") && pos(["Better sleep"], "Slept like a log.") && pos([], "I feel amazing and sleep better") && pos([], "More energy every morning, clearer focus") && pos(["More energy"], "I hated it, worst thing ever") === false && pos([], "I did not like it and it was terrible") === false && pos([], "I walked every day") === false && pos(["Better sleep"], "no effect") === false);
  check("Bad words are masked before judging positivity: they neither block a rave review nor make an angry note positive", pos(["More energy"], "This shit is amazing, I feel great") && pos([], "f*** yeah, more energy every morning") && pos([], "f*** this s***, terrible") === false && pos(["More energy"], "fuck, this was a waste of time") === false);

  const FEB_NOW = new Date(2027, 1, 25, 12).getTime();
  const A1 = Date.UTC(2027, 1, 20, 9), A2 = Date.UTC(2027, 1, 21, 9), A3 = Date.UTC(2027, 1, 22, 9), A4 = Date.UTC(2027, 1, 23, 9);
  const fbList = [
    { key: `${season}:pick-february-1`, changes: ["More energy"], note: "Felt great, honestly.", at: A1 },
    { key: `${season}:pick-february-2`, changes: ["Better sleep"], note: "I hated every second of this, worst month.", at: A2 },
    { key: `${season}:pick-february-3`, changes: ["Sharper focus"], note: "This shit is amazing, my focus is better.", at: A3 },
    { key: `${season}:arc-complete`, changes: [], note: "I walked every day.", at: A4 },
  ];
  const reviews = arcReviews(fbList, season, FEB_NOW);
  check("arcReviews keeps only positive feedback, newest first, labelled by challenge, with bad words masked and the rest of the note kept", JSON.stringify(reviews) === JSON.stringify([
    { key: `${season}:pick-february-3`, label: "February challenge 3", changes: ["Sharper focus"], note: "This s*** is amazing, my focus is better.", at: A3 },
    { key: `${season}:pick-february-1`, label: "February challenge 1", changes: ["More energy"], note: "Felt great, honestly.", at: A1 },
  ]) && arcReviews([], season, FEB_NOW).length === 0 && arcReviews(undefined, season, FEB_NOW).length === 0, JSON.stringify(reviews).slice(0, 220));

  const recA = { [season]: { done: 4, total: 20, complete: true, auto: true, feedback: fbList } };
  const recB = { "2025–26": { done: 2, total: 20, complete: false, auto: false, feedback: [{ key: "2025–26:arc-complete", changes: ["Better mood"], note: "Calmer.", at: A1 }] } };
  const boardA = arcReviewBoard(recA, season, FEB_NOW);
  check("arcReviewBoard shows the season the card is on when it has feedback, counts every entry saved (none hidden) and lists only the positive ones as reviews", !!boardA && boardA.season === season && boardA.saved === 4 && boardA.reviews.length === 2 && boardA.reviews[0].key === `${season}:pick-february-3`);
  const mixed = { ...recA, ...recB };
  // In February 2026 both 2025–26 (cleared 31 March 2026) and 2026–27 are still kept.
  const BOARD_NOW = new Date(2026, 1, 25, 12).getTime();
  check("arcReviewBoard falls back to the most recent season with feedback when the card's season has none, and prefers the card's season when it has any — even if only non-positive", !!arcReviewBoard(mixed, "2027–28", BOARD_NOW) && arcReviewBoard(mixed, "2027–28", BOARD_NOW)!.season === season && arcReviewBoard(mixed, "2025–26", BOARD_NOW)!.season === "2025–26" && arcReviewBoard(mixed, "2025–26", BOARD_NOW)!.saved === 1 && arcReviewBoard({ "2025–26": { ...recB["2025–26"], feedback: [{ key: "2025–26:arc-complete", changes: ["Better mood"], note: "not good, I hated it", at: A1 }] } }, season, BOARD_NOW)!.reviews.length === 0 && arcReviewBoard({}, season, FEB_NOW) === null && arcReviewBoard(undefined, season, FEB_NOW) === null);

  const arcApi = { state: emptyState, update: () => {}, now: new Date(2027, 1, 25, 12), picks: null } as unknown as { state: AppState; update: (fn: (s: AppState) => AppState) => void; now?: Date; picks?: WinterArcPicks | null };
  const noFbHtml = renderToStaticMarkup(createElement(WinterArcCard, arcApi));
  check("Winter Arc card shows no reviews block before any feedback is saved", !noFbHtml.includes("arc-reviews") && !noFbHtml.includes("Winter Arc reviews"));
  const mixedHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...arcApi, state: { ...emptyState, arcRecords: recA } }));
  check("Winter Arc card shows positive feedback as reviews at the place of Winter Arc: remember...", mixedHtml.includes("arc-reviews") && mixedHtml.includes("Winter Arc reviews") && mixedHtml.includes(`What changed after Winter Arc ${season}`) && mixedHtml.includes("2 positive reviews from your feedback") && mixedHtml.includes("February challenge 3") && mixedHtml.includes(">Sharper focus</span>") && mixedHtml.includes("This s*** is amazing, my focus is better.") && mixedHtml.includes("Felt great, honestly.") && mixedHtml.includes('class="arc-reviews__badge">Review</span>') && mixedHtml.includes("2 more feedback entries are kept as plain feedback in Profile") && !mixedHtml.includes("I hated every second") && !mixedHtml.includes("I walked every day") && !mixedHtml.includes(">shit<"));
  const negOnly = { [season]: { done: 1, total: 20, complete: false, auto: true, feedback: [{ key: `${season}:pick-february-2`, changes: ["Better sleep"], note: "I hated every second of this, worst month.", at: A2 }] } };
  const negHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...arcApi, state: { ...emptyState, arcRecords: negOnly } }));
  check("Winter Arc card with only non-positive feedback shows no review cards but says the feedback is saved in Profile — nothing hidden", negHtml.includes("arc-reviews") && negHtml.includes("No positive reviews yet. Your 1 feedback entry is saved in Profile — nothing is hidden.") && !negHtml.includes('class="arc-reviews__item"') && !negHtml.includes("I hated every second"));
  const oneHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...arcApi, state: { ...emptyState, arcRecords: { [season]: { done: 1, total: 20, complete: false, auto: true, feedback: fbList.slice(0, 1) } } } }));
  check("Winter Arc card says '1 positive review' in the singular and omits the plain-feedback line when every entry is a review", oneHtml.includes("1 positive review from your feedback") && !oneHtml.includes("arc-reviews__more") && !oneHtml.includes("more feedback"));
  const oldSeasonHtml = renderToStaticMarkup(createElement(WinterArcCard, { ...arcApi, now: new Date(2026, 1, 25, 12), state: { ...emptyState, arcRecords: recB } }));
  check("After the season, the card keeps showing the most recent season's reviews at the place of Winter Arc, labelled by that season", oldSeasonHtml.includes("What changed after Winter Arc 2025–26") && oldSeasonHtml.includes("1 positive review from your feedback") && oldSeasonHtml.includes("“Calmer.”") && !oldSeasonHtml.includes("2026–27 ·"));

  const censorRecHtml = renderToStaticMarkup(createElement(WinterRecordCard, {
    state: { ...emptyState, arcRecords: { [season]: { done: 1, total: 20, complete: false, auto: true, feedback: [{ key: `${season}:pick-february-3`, changes: ["Sharper focus"], note: "This shit is amazing, my focus is better.", at: Date.now() - 60_000 }] } } },
  }));
  check("Profile's record card masks bad words in feedback notes but still shows the feedback", censorRecHtml.includes("This s*** is amazing, my focus is better.") && !censorRecHtml.includes("This shit") && censorRecHtml.includes("winter-record__fb-note") && censorRecHtml.includes("February challenge 3") && censorRecHtml.includes("No positive reviews") === false);

  const arcCardReviewSrc = readFileSync("src/components/WinterArcCard.tsx", "utf8");
  const recordCardReviewSrc = readFileSync("src/components/WinterRecordCard.tsx", "utf8");
  const winterCss4 = readFileSync("src/styles/winter-arc.css", "utf8");
  check("Reviews wiring: the card builds the board from saved records and renders arc-reviews; Profile censors notes with censorWords; the reviews styles exist; the README documents positive reviews and censoring", arcCardReviewSrc.includes("const board = arcReviewBoard(state.arcRecords, seasonLabel, date.getTime());") && arcCardReviewSrc.includes('className="arc-reviews"') && arcCardReviewSrc.includes("{board.reviews.map((r) => (") && recordCardReviewSrc.includes("{censorWords(f.note)}") && winterCss4.includes(".arc-reviews {") && winterCss4.includes(".arc-reviews__list {") && winterCss4.includes(".arc-reviews__item {") && winterCss4.includes(".arc-reviews__badge {") && winterCss4.includes(".arc-reviews__change {") && winterCss4.includes(".arc-reviews__note {") && winterCss4.includes(".arc-reviews__more {") && /censorWords/.test(readFileSync("src/lib/reviews.ts", "utf8")));
  const readmeRev = readFileSync("README.md", "utf8").replace(/\s+/g, " ");
  check("README explains Winter Arc reviews: positive feedback shown at the place of Winter Arc, bad words masked (f***), nothing hidden, the rest kept in Profile", readmeRev.includes("**Winter Arc reviews**") && readmeRev.includes("Only positive feedback is shown there") && readmeRev.includes("`f***`") && readmeRev.includes("**not hidden**") && readmeRev.includes("Profile"));
}

// Winter Arc feedback is kept until 31 March after the season, then cleared from saved data, reviews and Profile; counts stay
{
  const season = "2026–27";
  const cutoff = Date.UTC(2027, 2, 31); // 31 March 2027, 00:00 UTC
  const mar30 = cutoff - 1; // 30 March 2027 23:59:59.999 UTC
  const febNow = Date.UTC(2027, 1, 25, 12); // 25 February 2027
  const novAt = Date.UTC(2026, 10, 10, 9); // saved in November 2026
  const febAt = Date.UTC(2027, 1, 27, 9); // saved in February 2027
  const fb = (key: string, note: string, at: number, s = season) => ({ key: `${s}:${key}`, changes: ["More energy"], note, at });

  check("A Winter Arc season's feedback is cleared on 31 March (00:00 UTC) of the year the season ends, whatever month it was saved in", arcFeedbackExpiry(season) === cutoff && arcFeedbackExpiry("2027–28") === Date.UTC(2028, 2, 31) && arcFeedbackExpiry("2025–26") === Date.UTC(2026, 2, 31) && arcFeedbackExpiry("junk") === 0 && arcFeedbackExpiry("2026-27") === 0, String(arcFeedbackExpiry(season)));
  check("arcFeedbackLive is true for the whole season and the rest of March (up to but not including 31 March 00:00 UTC) and false from 31 March on or for junk seasons", arcFeedbackLive(season, Date.UTC(2026, 10, 1)) && arcFeedbackLive(season, Date.UTC(2027, 1, 28, 23, 59, 59)) && arcFeedbackLive(season, mar30) && !arcFeedbackLive(season, cutoff) && !arcFeedbackLive(season, cutoff + 1) && !arcFeedbackLive("2025–26", Date.UTC(2027, 0, 15)) && arcFeedbackLive("2025–26", Date.UTC(2026, 2, 30, 23, 59, 59)) && !arcFeedbackLive("junk", 1), "boundary");

  const cleanLive = sanitizeArcFeedback([fb("pick-february-1", "Saved in November.", novAt), fb("pick-february-2", "Saved in February.", febAt), fb("pick-february-3", "No time.", 0)], season, febNow);
  check("sanitizeArcFeedback keeps feedback from every month of the season (November and February alike) through the arc and March, and only drops entries with no usable save time", cleanLive.length === 2 && cleanLive[0].note === "Saved in November." && cleanLive[1].note === "Saved in February.", JSON.stringify(cleanLive));
  const cleanBefore = sanitizeArcFeedback([fb("pick-february-1", "Saved in November.", novAt)], season, mar30);
  const cleanAtCutoff = sanitizeArcFeedback([fb("pick-february-1", "Saved in November.", novAt), fb("pick-february-2", "Saved in February.", febAt)], season, cutoff);
  check("sanitizeArcFeedback keeps November feedback on 30 March and drops the whole season's feedback on 31 March", cleanBefore.length === 1 && cleanBefore[0].note === "Saved in November." && cleanAtCutoff.length === 0, JSON.stringify(cleanAtCutoff));
  const cleanedBefore = sanitizeArcRecords({ [season]: { done: 7, total: 20, complete: false, auto: true, feedback: [fb("pick-february-1", "Kept.", novAt)] } }, mar30) as unknown as Record<string, Record<string, unknown>>;
  const cleaned = sanitizeArcRecords({ [season]: { done: 7, total: 20, complete: false, auto: true, feedback: [fb("pick-february-1", "Cleared.", novAt)] }, "2025–26": { done: 20, total: 20, complete: true, auto: false, feedback: [{ key: "2025–26:arc-complete", changes: ["Better mood"], note: "Cleared too.", at: febAt }] } }, cutoff) as unknown as Record<string, Record<string, unknown>>;
  check("sanitizeArcRecords removes a season's feedback on 31 March (no feedback key left) but keeps the season's counts, and keeps it right up to 30 March", Array.isArray(cleanedBefore[season].feedback) && (cleanedBefore[season].feedback as unknown[]).length === 1 && JSON.stringify(cleaned[season]) === JSON.stringify({ done: 7, total: 20, complete: false, auto: true }) && JSON.stringify(cleaned["2025–26"]) === JSON.stringify({ done: 20, total: 20, complete: true, auto: false }), JSON.stringify(cleaned));

  const recAll = { [season]: { done: 3, total: 20, complete: true, auto: false, feedback: [fb("arc-complete", "From November.", novAt)] } };
  const atCutoff = withArcRecord(recAll, season, { done: 4, total: 20, complete: true, auto: false }, cutoff);
  check("withArcRecord clears a season's feedback on 31 March when the counts change (no feedback key left), while the counts update", JSON.stringify(atCutoff[season]) === JSON.stringify({ done: 4, total: 20, complete: true, auto: false }) && !("feedback" in atCutoff[season]), JSON.stringify(atCutoff[season]));
  const unchangedAtCutoff = withArcRecord(recAll, season, { done: 3, total: 20, complete: true, auto: false }, cutoff);
  check("On 31 March even an unchanged record drops the cleared feedback instead of returning the stored object, while up to 30 March the same stored list is kept", unchangedAtCutoff !== recAll && unchangedAtCutoff[season].feedback === undefined && withArcRecord(recAll, season, { done: 3, total: 20, complete: true, auto: false }, mar30) === recAll && withArcRecord(recAll, season, { done: 4, total: 20, complete: true, auto: false }, mar30)[season].feedback === recAll[season].feedback, JSON.stringify(unchangedAtCutoff));

  const addedLive = addArcFeedback(recAll, season, fb("pick-february-5", "Brand new.", febAt), febNow);
  const addedAtCutoff = addArcFeedback(recAll, season, fb("pick-february-5", "Too late.", cutoff), cutoff);
  check("addArcFeedback keeps the season's older feedback and adds the new entry before 31 March, and clears the season's feedback (including the new entry) once 31 March has come", addedLive[season].feedback?.length === 2 && addedAtCutoff[season].feedback === undefined && addedAtCutoff[season].done === 3 && JSON.stringify(addedAtCutoff[season]) === JSON.stringify({ done: 3, total: 20, complete: true, auto: false }), JSON.stringify(addedAtCutoff[season]));

  const posNov = fb("pick-february-1", "This is amazing and I feel better.", novAt);
  const posFeb = fb("pick-february-2", "Felt great, honestly.", febAt);
  const rLive = arcReviews([posNov, posFeb], season, febNow);
  check("arcReviews shows positive feedback saved in November right through to 30 March and drops the whole season on 31 March", rLive.length === 2 && rLive[1].key === `${season}:pick-february-1` && arcReviews([posNov], season, mar30).length === 1 && arcReviews([posNov, posFeb], season, cutoff).length === 0, JSON.stringify(arcReviews([posNov, posFeb], season, cutoff)));
  const recPos = { [season]: { done: 3, total: 20, complete: true, auto: false, feedback: [posNov, posFeb] } };
  const boardLive = arcReviewBoard(recPos, season, mar30);
  const boardCutoff = arcReviewBoard(recPos, season, cutoff);
  const pastRec = { "2025–26": { done: 20, total: 20, complete: true, auto: false, feedback: [{ key: "2025–26:arc-complete", changes: [], note: "Felt amazing.", at: novAt }] } };
  check("arcReviewBoard keeps the season's reviews through 30 March, returns null once 31 March has cleared them, and ignores a past season after its own 31 March", !!boardLive && boardLive.season === season && boardLive.saved === 2 && boardLive.reviews.length === 2 && boardCutoff === null && arcReviewBoard(pastRec, season, Date.UTC(2026, 3, 1)) === null && arcReviewBoard(pastRec, season, Date.UTC(2026, 1, 25))!.season === "2025–26", JSON.stringify(boardLive));

  const rowAt = winterArcRecord({ arcChallenges: {}, arcRecords: recPos }, null, cutoff).find((r) => r.season === season)!;
  const rowBefore = winterArcRecord({ arcChallenges: {}, arcRecords: recPos }, null, mar30).find((r) => r.season === season)!;
  check("winterArcRecord rows keep the season's feedback until 30 March and drop it on 31 March, keeping the season's counts", rowAt.feedback.length === 0 && rowAt.tried === 3 && rowAt.total === 20 && rowAt.completed === true && rowBefore.feedback.length === 2, JSON.stringify(rowAt));

  // Arc card: its clock is the `now` prop. 31 March 2027 00:00 UTC is the cutoff for 2026–27.
  const arcApi = { state: emptyState, update: () => {}, now: new Date(2027, 1, 25, 12), picks: null } as unknown as { state: AppState; update: (fn: (s: AppState) => AppState) => void; now?: Date; picks?: WinterArcPicks | null };
  const plainRec = { [season]: { done: 3, total: 20, complete: true, auto: false } };
  const withRec = { [season]: { done: 3, total: 20, complete: true, auto: false, feedback: [posNov] } };
  const renderAt = (ms: number, records: unknown) =>
    renderToStaticMarkup(createElement(WinterArcCard, { ...arcApi, now: new Date(ms), state: { ...emptyState, arcRecords: records } } as unknown as Parameters<typeof WinterArcCard>[0]));
  const plainAtCutoff = renderAt(cutoff, plainRec);
  const clearedAtCutoff = renderAt(cutoff, withRec);
  const lastMoment = renderAt(mar30, withRec);
  const duringArc = renderAt(Date.UTC(2026, 11, 15, 12), withRec);
  check("Winter Arc card shows November feedback during the arc and on 30 March; on 31 March the reviews block is gone and the card is identical to one with no feedback (counts unchanged)", clearedAtCutoff === plainAtCutoff && !clearedAtCutoff.includes("arc-reviews") && duringArc.includes("arc-reviews") && duringArc.includes("What changed after Winter Arc 2026–27") && duringArc.includes("This is amazing and I feel better.") && lastMoment.includes("arc-reviews") && lastMoment.includes("1 positive review from your feedback") && lastMoment.includes("What changed after Winter Arc 2026–27"), clearedAtCutoff.slice(0, 120));
  check("The reviews block is gone at exactly 31 March 00:00 UTC but still shown one millisecond earlier", !renderAt(cutoff, withRec).includes("arc-reviews") && renderAt(cutoff - 1, withRec).includes("arc-reviews"));

  // Profile reads the real clock: use a season that is still kept now and a past one whose 31 March has passed.
  const y = new Date().getUTCFullYear();
  const keyOf = (start: number) => `${start}–${String((start + 1) % 100).padStart(2, "0")}`;
  const liveSeason = arcFeedbackLive(keyOf(y), Date.now()) ? keyOf(y) : keyOf(y + 1);
  const pastSeason = "2025–26";
  const profPlain = renderToStaticMarkup(createElement(WinterRecordCard, { state: { ...emptyState, arcRecords: { [pastSeason]: { done: 3, total: 20, complete: true, auto: false } } } }));
  const profCleared = renderToStaticMarkup(createElement(WinterRecordCard, { state: { ...emptyState, arcRecords: { [pastSeason]: { done: 3, total: 20, complete: true, auto: false, feedback: [{ key: `${pastSeason}:arc-complete`, changes: [], note: "Felt amazing and better.", at: Date.UTC(2026, 0, 20) }] } } } }));
  const profFresh = renderToStaticMarkup(createElement(WinterRecordCard, { state: { ...emptyState, arcRecords: { [liveSeason]: { done: 3, total: 20, complete: true, auto: false, feedback: [{ key: `${liveSeason}:arc-complete`, changes: ["Better sleep"], note: "Felt amazing and better.", at: Date.now() - 86_400_000 }] } } } }));
  check("Profile's record card stops showing a season's feedback once its 31 March has passed — the card matches one with no feedback and keeps the season's counts — while feedback for a season still within its time shows", profCleared === profPlain && !profCleared.includes("winter-record__feedback") && profCleared.includes("winter-record__list") && profFresh.includes("winter-record__feedback") && profFresh.includes("Felt amazing and better."), profCleared.slice(0, 100));

  const storeSrc = readFileSync("src/lib/store.ts", "utf8");
  const arcDataSrc = readFileSync("src/data/winterArc.ts", "utf8");
  const workerSrc = readFileSync("worker/index.ts", "utf8");
  const readmeTtl = readFileSync("README.md", "utf8").replace(/\s+/g, " ");
  check("31 March lifetime wiring: saved data is cleaned on load (sanitizeArcRecords), the Worker backup drops cleared feedback (cleanData with the request clock), and the README says feedback is kept until 31 March and cleared then", storeSrc.includes("sanitizeArcRecords(parsed.arcRecords)") && arcDataSrc.includes("export function arcFeedbackExpiry(season: string): number {") && arcDataSrc.includes("export function arcFeedbackLive(season: string, now: number = Date.now()): boolean {") && workerSrc.includes("function arcFeedbackExpiry(season: string): number {") && workerSrc.includes("const data = cleanData(body?.data, deps.now());") && readmeTtl.includes("Feedback lasts until 31 March") && readmeTtl.includes("cleared on 31 March") && readmeTtl.includes("Worker drops cleared feedback"));
}

// Report
const failed = results.filter((r) => !r.pass);
for (const r of results) {
  console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  — ${r.detail}` : ""}`);
}
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
