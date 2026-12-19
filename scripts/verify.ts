import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { join } from "node:path";
import type { AppState, MuscleKey, Profile } from "../src/types";
import {
  GOALS,
  bmi,
  bmiBand,
  bmr,
  calorieTarget,
  dayKey,
  healthyWeightRange,
  lastNDays,
  macros,
  pct,
  streakOf,
  sumActivity,
  sumFood,
  tdee,
  totalSets,
  volumeOf,
  waterTarget,
} from "../src/lib/calc";
import { DIET_PLANS, FOODS, dietPlans, fitPlan, pickDietPlan } from "../src/data/foods";
import { dietAllows } from "../src/data/diet";
import { EXERCISES, EXERCISE_MAP, TEMPLATES, TEMPLATE_MAP, filterExercises, sessionPreview, suggestTemplate } from "../src/data/exercises";
import { EXERCISE_GUIDES, exerciseGuide } from "../src/data/exerciseGuides";
import { ACTIVITY_GUIDES, activityGuide } from "../src/data/activityGuides";
import { ACTIVITY_MAP } from "../src/data/activities";
import { GuidePanel } from "../src/components/GuidePanel";
import { FormDemo } from "../src/components/FormDemo";
import { WINTER_ARC, WINTER_ARC_CHALLENGES, WINTER_ARC_MISSIONS, WINTER_ARC_PHASES, addArcDays, arcDaysBetween, arcShortDate, challengeSearchUrl, challengeUrl, challengesForMonth, winterArcSeason, winterArcSeasonStarting, winterArcStatus } from "../src/data/winterArc";
import { winterArcProgress } from "../src/lib/winterArc";
import { WINTER_ARC_PLAN_DAYS, hasWinterArcPlan, winterArcPlan } from "../src/data/plans";
import { WinterArcCard } from "../src/components/WinterArcCard";
import { normalizeState } from "../src/lib/store";
import { BACK_KEYS, BACK_REGIONS, FIGURE_VIEWS, FRONT_KEYS, FRONT_REGIONS, regionsFor } from "../src/data/figure";
import { coachAnswer } from "../src/lib/coach";
import { COACH_CHIPS } from "../src/data/foods";
import { aiFailureReason, isPreviewHost } from "../src/lib/ai";
import { ACTIVITIES, ACTIVITY_KINDS, activityKcal, effectiveMet } from "../src/data/activities";
import { DEFAULT_STEP_LENGTH_CM, STEP_GOAL, addDistance, clampStepLength, defaultStepLengthCm, stepBand, stepsForDay, stepsFromDistance, weekSteps } from "../src/lib/steps";
import { MOTION, MUSCLE_SPOTS } from "../src/data/motion";
import { COMMONS_PHOTOS, DB_PHOTOS, EXTRA_PHOTOS, FREE_EXERCISE_DB_BASE, mediaFor } from "../src/data/formMedia";
import { ageHint, ageOf, ageOn, birthDateFromAge, parseBirthDate } from "../src/lib/age";
import { CONTACTS, EMAIL_CONTACT, INSTAGRAM, MAKER, SOCIAL_CONTACTS, YOUTUBE } from "../src/data/about";
import { About } from "../src/pages/About";
import type { PageAPI } from "../src/lib/pageTypes";

const results: { name: string; pass: boolean; detail: string }[] = [];
const check = (name: string, pass: boolean, detail = "") => results.push({ name, pass, detail });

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
  stepLengthCm: 72,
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

// Diet plans
for (const plan of DIET_PLANS) {
  const sum = plan.meals.flatMap((m) => m.items).reduce(
    (acc, i) => ({
      kcal: acc.kcal + i.kcal,
      protein: acc.protein + i.protein,
      carbs: acc.carbs + i.carbs,
      fat: acc.fat + i.fat,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );
  check(`Plan "${plan.id}" totals recompute`, Math.abs(sum.kcal - plan.totals.kcal) < 1, `${sum.kcal} vs ${plan.totals.kcal}`);
  check(`Plan "${plan.id}" has 4 meals`, plan.meals.length === 4);
}
const chosen = pickDietPlan(calorieTarget(profile), profile.goal, profile.diet);
check("Picked plan is allowed for a non-veg eater", dietAllows(profile.diet, chosen.diet), `${chosen.id} (${chosen.diet})`);
const poolGap = dietPlans(profile.diet).every(
  (p) => Math.abs(p.totals.kcal - calorieTarget(profile)) >= Math.abs(chosen.totals.kcal - calorieTarget(profile)),
);
check("Picked plan is closest among allowed plans", poolGap, `${chosen.id} at ${chosen.totals.kcal} vs target ${calorieTarget(profile)}`);

// Diet gating: every eater gets plans they can eat, and vegans only get vegan days.
for (const diet of ["nonveg", "veg", "vegan"] as const) {
  const options = dietPlans(diet);
  check(`${diet} has meal plans`, options.length > 0, `${options.length} plans`);
  check(`${diet} only sees allowed plans`, options.every((p) => dietAllows(diet, p.diet)));
  const pick = pickDietPlan(calorieTarget(profile), profile.goal, diet);
  check(`${diet} suggestion is allowed`, dietAllows(diet, pick.diet), `${pick.id} (${pick.diet})`);
}
check("vegan suggestion never uses dairy or meat", pickDietPlan(2400, "maintain", "vegan").diet === "vegan");
const veganFit = fitPlan(DIET_PLANS.find((p) => p.id === "vegan")!, 2600);
const banned = ["paneer", "curd", "milk", "egg", "whey", "chicken"];
check(
  "vegan top-ups stay plant-based",
  veganFit.kind !== "add" || veganFit.addOns.every((a) => !banned.some((b) => a.item.name.toLowerCase().includes(b))),
  veganFit.kind === "add" ? veganFit.addOns.map((a) => a.item.name).join(", ") : veganFit.kind,
);
// Plan fitting across the realistic target range
const targets = [1200, 1500, 1800, 2100, 2400, 2760, 3000, 3400, 3800];
let worstFit = 0;
for (const plan of DIET_PLANS) {
  for (const t of targets) {
    const fit = fitPlan(plan, t);
    worstFit = Math.max(worstFit, Math.abs(fit.finalKcal - t));
    if (Math.abs(fit.finalKcal - t) > 130) {
      check(`Plan ${plan.id} fits ${t} kcal`, false, `${fit.finalKcal} kcal (${fit.kind})`);
    }
  }
}
check("Every plan reaches every realistic target within 130 kcal", worstFit <= 130, `worst gap ${worstFit} kcal`);
const addFit = fitPlan(DIET_PLANS.find((p) => p.id === "home")!, 3200);
check("Above-target plan adds concrete foods", addFit.kind === "add" && addFit.addOns.length > 0, `${addFit.addOns.length} add-ons, ${addFit.finalKcal} kcal`);
const trimFit = fitPlan(DIET_PLANS.find((p) => p.id === "bulk")!, 1600);
check("Below-target plan trims portions", trimFit.kind === "trim" && trimFit.trimFactor < 1, `×${trimFit.trimFactor} = ${trimFit.finalKcal}`);
const onPlan = pickDietPlan(calorieTarget(profile), profile.goal, "veg");
check("Vegetarian profile gets an allowed plan", dietAllows("veg", onPlan.diet), `${onPlan.id} (${onPlan.diet})`);

// Training data
check("All templates reference known exercises", TEMPLATES.every((t) => t.exercises.every((e) => EXERCISE_MAP[e.exerciseId])));
for (let day = 0; day < 7; day++) {
  const d = new Date(2026, 0, 4 + day);
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const t = suggestTemplate(profile, key);
  const preview = sessionPreview(t);
  check(`Suggested session valid for day ${day}`, preview.length > 0 && preview.every((e) => e.name && e.sets > 0 && e.reps), `${key}: ${t.title}`);
}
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

// Coach
const state: AppState = {
  version: 2,
  profile,
  onboarded: true,
  food: [
    { id: "f1", name: "Chicken", kcal: 500, protein: 50, carbs: 20, fat: 10, qty: 1, serving: "1", meal: "lunch", date: dk },
  ],
  water: { [dk]: waterTarget(profile) },
  workouts: [sample],
  active: null,
  threads: [],
  activeThread: null,
  plans: [],
  activities: [],
};
const chipAnswers = COACH_CHIPS.map((q) => ({ q, a: coachAnswer(q, state, profile) }));
check("Every coach prompt returns text", chipAnswers.every((c) => c.a.length > 40), chipAnswers.map((c) => `${c.q}:${c.a.length}`).join(" | "));
const placeholder = /undefined|\[object|\bNaN\b/;
check("Coach answers contain no placeholders", chipAnswers.every((c) => !placeholder.test(c.a)), chipAnswers.filter((c) => placeholder.test(c.a)).map((c) => c.q).join(", "));
check("Coach mentions the calorie target", chipAnswers.some((c) => c.a.includes(String(calorieTarget(profile)))));
check("BMI question answers with BMI value", coachAnswer("what is my bmi", state, profile).includes(bmi(80, 180).toFixed(1)));
check("Meal-plan answer includes all four meals", ["Breakfast", "Lunch", "Dinner", "Snack"].every((m) => coachAnswer("build me a meal plan", state, profile).includes(m)));
const overState: AppState = { ...state, food: [{ ...state.food[0], kcal: 5000 }] };
check("Over-budget answer says over", /over/i.test(coachAnswer("how am i doing today", overState, profile)));
check("Fallback answer is helpful", coachAnswer("tell me about quantum physics", state, profile).includes("calorie target"));

// AI failure copy: each code must give a distinct, actionable reason
const reasons = ["missing_key", "invalid_key", "quota", "blocked", "timeout", "offline", undefined].map((c) => aiFailureReason(c));
check("Every AI failure code has its own title", new Set(reasons.map((r) => r.title)).size === reasons.length, reasons.map((r) => r.title).join(" | "));
check("Failure copy never leaks a key shape", reasons.every((r) => !/AIza|AQ\.|x-form-key/.test(r.body + r.title)));
check("Missing key is reported as a setup problem", /server/i.test(aiFailureReason("missing_key").body));
check("Rejected key is reported as rejected", /refused|rejected/i.test(aiFailureReason("invalid_key").title + aiFailureReason("invalid_key").body));
check("Transient failures are retryable", aiFailureReason("timeout").fixable && aiFailureReason("upstream").fixable);
check("Setup failures are not shown as retryable", !aiFailureReason("missing_key").fixable && !aiFailureReason("invalid_key").fixable);
check("Missing key points at publishing, not at the preview", /publish/i.test(aiFailureReason("missing_key").body));
check("Preview detection is off outside a browser", isPreviewHost() === false);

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

// Steps: distance covered ÷ step length from Profile. No sensor, no Google Fit.
{
  const day = "2026-12-14";
  const walk = { [day]: { meters: 5900, at: 1 } };
  check("Steps follow from distance and step length", stepsForDay(walk, day, 70).count === Math.round(5900 / 0.7) && stepsForDay(walk, day, 80).count === Math.round(5900 / 0.8));
  check("A day with no distance is zero, not a guess", stepsForDay({}, day, 70).count === 0 && stepsForDay({}, day, 70).source === null);
  check("Legacy count-only entries are ignored by the reader", stepsForDay({ [day]: { count: 9000, source: "sensor", at: 1 } as never }, day, 70).count === 0);
  check("Negative or broken distance never shows below zero", stepsForDay({ [day]: { meters: -50, at: 1 } }, day, 70).count === 0 && stepsFromDistance(NaN, 70) === 0);
  check("A week lists one value per day in order", weekSteps(walk, ["2026-12-13", day, "2026-12-15"], 70).map((d) => d.value).join(",") === `0,${Math.round(5900 / 0.7)},0`);
  check("Default goal is 10,000", STEP_GOAL === 10000);
  check("Bands move from empty to goal hit", stepBand(0).tone === "low" && stepBand(6000).tone === "warn" && stepBand(10000).tone === "good" && stepBand(13000).label === "Very active");

  check("Step length is estimated from height and sex", defaultStepLengthCm(175, "male") === 73 && defaultStepLengthCm(164, "female") === 68, `${defaultStepLengthCm(175, "male")} / ${defaultStepLengthCm(164, "female")}`);
  check("A saved step length is kept when valid", defaultStepLengthCm(175, "male", 64) === 64);
  check("Step length is clamped to a sane range", clampStepLength(5) === 35 && clampStepLength(500) === 110 && clampStepLength(NaN) === DEFAULT_STEP_LENGTH_CM);

  const added = addDistance(addDistance({}, day, 1200), day, 800.4);
  check("Adding distance accumulates on the same day", added[day].meters === 2000);
  check("Zero or invalid distance is ignored", addDistance({}, day, 0)[day] === undefined && addDistance({}, "bad-day", 100)["bad-day"] === undefined);
  check("Legacy step counts convert once to distance", (() => {
    const legacy = { [day]: { count: 10000, source: "sensor", at: 1 } };
    const meters = legacy[day].count * 0.7;
    return stepsFromDistance(meters, 70) === 10000;
  })());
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

  const coach = readFileSync("src/pages/Coach.tsx", "utf8");
  check("Chat history search is offered whenever there is a saved chat", coach.includes("saved.length > 0 &&") && coach.includes('aria-label="Search chat history"'));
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
  check("About page describes FORM using the real library numbers", html.includes(`${EXERCISES.length} exercises`) && html.includes(`${FOODS.length} everyday foods`) && html.includes(`${TEMPLATES.length} ready-made sessions`));
  check("About page draws its own Instagram and YouTube glyphs", glyphs.includes('kind === "instagram"') && glyphs.includes('kind === "youtube"') && glyphs.includes("<rect") && glyphs.includes("<path"));
  check("About is a routed tab in both navigations", /export type Tab = [^;]*"about"/.test(types) && app.includes('{ id: "about", label: "About", short: "About", icon: Info }') && app.includes('"profile", "about"] as Tab[]') && app.includes('{tab === "about" && <About {...api} />}') && /\.mobile-nav \{[^}]*grid-template-columns: repeat\(6, 1fr\)/.test(responsive));
  check("About page styles are loaded and respect reduced motion", indexCss.includes('@import "./styles/about.css";') && aboutCss.includes(".about-maker") && /@media \(prefers-reduced-motion: reduce\)/.test(aboutCss) && aboutCss.includes(".about-mail__address"));
  check("Onboarding carries the maker's contact links before sign-up", onboarding.includes('className="onboard__maker"') && onboarding.includes("SOCIAL_CONTACTS.map") && onboarding.includes("EMAIL_CONTACT.href") && onboarding.includes("<BrandGlyph"));
}

// Session survives cookie-dropping webviews: bearer token + cookie upgrade
{
  const server = readFileSync("shared/account.ts", "utf8");
  const client = readFileSync("src/lib/account.tsx", "utf8");
  const panel = readFileSync("src/components/AccountPanel.tsx", "utf8");
  const worker = readFileSync("worker/index.ts", "utf8");
  const vite = readFileSync("vite.config.ts", "utf8");

  check("Server accepts a bearer token as the session", server.includes("export function parseBearer") && server.includes("const sessionToken = bearer ?? readCookie(cookie)") && server.includes("authorization?: string | null"));
  check("Server hands the session out as both cookie and token", /return \{ status: 200, body: \{ user: publicUser\(user\), token \}, cookie: sessionCookie\(token, secure\) \}/.test(server));
  check("Server upgrades a cookie-only session on /api/auth/me", /if \(!bearer\) return startSession\(user\)/.test(server));
  check("Worker passes the Authorization header to the account router", worker.includes('authorization: request.headers.get("authorization")'));
  check("Worker health reports delivery and database", worker.includes("deliveryConfigured") && /delivery: deliveryConfigured\(env\)/.test(worker) && /database: Boolean\(env\.DB\)/.test(worker));

  check("Client stores the session token separately from the cookie", client.includes('const SESSION = "form.session.v1"') && client.includes("localStorage.setItem(SESSION, token)") && client.includes("localStorage.removeItem(SESSION)"));
  check("Client sends the token as an Authorization bearer header", client.includes("headers.Authorization = `Bearer ${token}`") && client.includes("if (token) headers.Authorization"));
  check("Client saves the token when verifying, signing in or upgrading", (client.match(/writeToken\(res\.data\.token \?\? null\)/g) ?? []).length >= 2 && client.includes("if (res.data.token) writeToken(res.data.token)"));
  check("Client drops the token on sign-out, delete and when the session ends", (client.match(/writeToken\(null\)/g) ?? []).length >= 4);
  check("Client treats a 401 from state sync as a lost session", /if \(res\.status === 401\) \{\s*sessionLost\(\);\s*return false;/.test(client) && /if \(res\.status === 401\) \{\s*sessionLost\(\);\s*return;/.test(client));
  check("Lost session signs out locally and tells the user", client.includes('setSync("signed-out")') && client.includes("Your session ended. Sign in again to keep syncing.") && /const sessionLost = useCallback/.test(client));
  check("Sync now only confirms a sync that actually succeeded", /const ok = await push\(false, true\);\s*if \(ok\) notify\(`Account synced/.test(client) && client.includes("if (!force && body === lastPushed.current) return true;"));
  check("Client no longer announces success after a failed verify", client.includes("if (userRef.current) notify(`Verified."));
  check("Account panel cools down before sending another code", panel.includes("const [cooldown, setCooldown] = useState(0)") && panel.includes("setCooldown(30)") && panel.includes("disabled={busy || cooldown > 0}") && /Send a new code in \$\{cooldown\}s/.test(panel));

  check("Preview sends real codes when providers are configured", vite.includes("function deliveryEnv(): DeliveryEnv") && vite.includes("const sender = makeSender(deliveryEnv());") && vite.includes("sendCode: sender,"));
  check("Preview never shows or returns a verification code", vite.includes("allowDevCode: false,") && !vite.includes("allowDevCode: !sender") && !vite.includes("devCode") && !vite.includes("verification code for"));
  check("Account panel has no on-screen code block", !panel.includes("devCode") && !panel.includes("account-devcode") && !panel.includes("code is shown here"));
  check("Client drops any code field before a receipt reaches the UI", client.includes("function receiptOf(v: VerificationReceipt): VerificationReceipt") && /return \{ channel: v\.channel, target: v\.target, expiresIn: v\.expiresIn \}/.test(client) && !/^\s*devCode\?: string;/m.test(client) && (client.match(/receiptOf\(/g) ?? []).length >= 4);
  check("No on-screen code styles remain", !readFileSync("src/styles/profile.css", "utf8").includes("account-devcode"));
  check("Worker never turns on the test-only code path", !worker.includes("allowDevCode") && worker.includes("sendCode: makeSender(env)"));
  check("Preview passes the Authorization header too", vite.includes("authorization: req.headers.authorization ?? null"));
  check("Preview health reports delivery and database", /delivery: deliveryConfigured\(deliveryEnv\(\)\)/.test(vite) && /database: true/.test(vite));

  const wrangler = readFileSync("wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  const config = JSON.parse(wrangler);
  const names = ["PLUNK_API_KEY", "PLUNK_API_URL", "RESEND_API_KEY", "FORM_MAIL_FROM", "SMS_GATEWAY_USERNAME", "SMS_GATEWAY_PASSWORD", "SMS_GATEWAY_URL", "SMS_GATEWAY_DEVICE_ID", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM"];
  check("Preview passes the phone-gateway env through to delivery", ["SMS_GATEWAY_USERNAME", "SMS_GATEWAY_PASSWORD", "SMS_GATEWAY_URL", "SMS_GATEWAY_DEVICE_ID"].every((n) => vite.includes(`process.env.${n}`)));
  check("Preview passes the plunk email env through to delivery", ["PLUNK_API_KEY", "PLUNK_API_URL", "RESEND_API_KEY", "FORM_MAIL_FROM"].every((n) => vite.includes(`process.env.${n}`)));
  check("Email delivery prefers open-source Plunk and keeps Resend as fallback", readFileSync("shared/deliver.ts", "utf8").includes("if (plunkReady(env)) return sendViaPlunk(env, target, code, fetchImpl);") && readFileSync("shared/deliver.ts", "utf8").includes("const email = plunkReady(env) || resendReady(env);") && readFileSync("shared/deliver.ts", "utf8").includes('PLUNK_DEFAULT_URL = "https://next-api.useplunk.com/v1/send"'));
  check("Blocked Create account names Plunk for mail", panel.includes("mail (Plunk)") && !panel.includes("mail (Resend)"));
  check("Blocked Create account names the phone gateway as the SMS option", panel.includes("SMS (SMS Gateway for Android)") && !panel.includes("SMS (Twilio)"));
  check("Wrangler requires only the AI key so publishing is never blocked on mail/SMS setup", config.secrets.required.join(",") === "GEMINI_API_KEY" && config.env.development.secrets.required.join(",") === "GEMINI_API_KEY" && config.env.production.secrets.required.join(",") === "GEMINI_API_KEY");
  check("Wrangler documents every delivery secret next to the required list", names.every((n) => readFileSync("wrangler.jsonc", "utf8").includes(n)) && readFileSync("wrangler.jsonc", "utf8").includes("sent ONLY by email or SMS"));
  check("Blocked Create account explains where codes are switched on", panel.includes("isPreviewHost()") && panel.includes("cannot send email or SMS") && panel.includes("Sign-up opens on your published site") && panel.includes("Project Secrets") && panel.includes("blockedTitle"));
  // --- preview AI health is honest and the local model can be re-fetched
  const coach = readFileSync("src/pages/Coach.tsx", "utf8");
  const bootstrap = readFileSync("scripts/preview-llm/bootstrap.sh", "utf8");
  check("Preview health reports AI online only when the local model really answers", /if \(keys\.preview\) \{\s*if \(await llmHealthy\(\)\)/.test(vite) && vite.includes('reason = llmState === "failed" ? "upstream" : "starting"'));
  check("Preview health still trusts a configured server AI key", vite.includes("let ai = true;") && vite.includes("} else if (!keys.gemini && !keys.groq) {"));
  check("Preview model tracks starting, ready and failed", vite.includes('let llmState: "idle" | "starting" | "ready" | "failed" = "idle"') && (vite.match(/llmState = "ready"/g) ?? []).length >= 2 && vite.includes('llmState = "failed";') && vite.includes('llmState = "starting";'));
  check("Preview health does not wait on a model download", vite.includes("void ensurePreviewLlm();\n        ai = false;"));
  check("Preview model start never spawns a second copy over a loading one", vite.includes("if (llmChild && llmChild.exitCode === null) return;"));
  check("Missing accounts database error tells the owner what to add", worker.includes("d1_databases in wrangler.jsonc") && worker.includes("no_database"));
  check("Coach waits while the local model is starting instead of showing offline", coach.includes('serverReason === "starting"') && coach.includes("Starting the local AI…") && coach.includes('if (!health.ai && health.reason === "starting") timer = setTimeout(check, 2500)') && coach.includes("clearTimeout(timer)"));
  check("Local preview model bootstrap falls back to a mirror and checks the file size", bootstrap.includes("www.modelscope.cn/models/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/master/") && bootstrap.includes("huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/") && bootstrap.includes('MODEL_BYTES="491400032"') && bootstrap.includes('[ "$(stat -c %s "${MODEL_FILE}.part")" = "$MODEL_BYTES" ]'));

  const source = ["src/lib/account.tsx", "shared/deliver.ts", "shared/account.ts", "worker/index.ts", "vite.config.ts"].map((f) => readFileSync(f, "utf8")).join("\n");
  check("No provider credential is hardcoded in source", !/re_[A-Za-z0-9]{20,}/.test(source) && !/\bAC[0-9a-f]{32}\b/.test(source) && !/\bMG[0-9a-f]{32}\b/.test(source) && !/AIza[0-9A-Za-z_-]{20,}/.test(source) && !/\bsk_[A-Za-z0-9]{20,}/.test(source));
}

// Winter Arc: the December–February season
{
  // Calendar: 1 December to the last day of February, 13 weeks.
  const s2627 = winterArcSeasonStarting(2026);
  check("Winter Arc runs 1 December to the end of February", s2627.start === "2026-12-01" && s2627.end === "2027-02-28" && s2627.totalDays === 90 && s2627.label === "2026–27");
  check("Arc months are December, January, February with real lengths", s2627.months.map((m) => m.name).join(",") === "December,January,February" && s2627.months.map((m) => m.days).join(",") === "31,31,28");
  const leap = winterArcSeasonStarting(2027);
  check("A leap year ends the arc on 29 February (91 days)", leap.end === "2028-02-29" && leap.totalDays === 91 && leap.months[2].days === 29);
  check("There is no Winter Arc from March to November", winterArcSeason(new Date(2026, 6, 15)) === null && [2, 3, 4, 5, 6, 7, 8, 9, 10].every((m) => winterArcSeason(new Date(2026, m, 15)) === null));
  check("Winter Arc is in season in December, January and February", [new Date(2026, 11, 15), new Date(2027, 0, 15), new Date(2027, 1, 15)].every((d) => winterArcSeason(d) !== null));

  const dec1 = winterArcStatus(new Date(2026, 11, 1));
  const dec17 = winterArcStatus(new Date(2026, 11, 17));
  const jan15 = winterArcStatus(new Date(2027, 0, 15));
  const feb28 = winterArcStatus(new Date(2027, 1, 28));
  check("Arc opens on 1 December at day 1 of week 1", dec1.inSeason && dec1.day === 1 && dec1.week === 1 && dec1.daysLeft === 89 && dec1.phase.id === "december");
  check("17 December is day 17 of 90, week 3, 73 days left", dec17.inSeason && dec17.day === 17 && dec17.totalWeeks === 13 && dec17.week === 3 && dec17.daysLeft === 73 && dec17.monthIndex === 0);
  check("January belongs to the same arc (day 46, Add weight phase)", jan15.inSeason && jan15.day === 46 && jan15.week === 7 && jan15.monthIndex === 1 && jan15.phase.id === "january" && jan15.phase.theme === "Add weight");
  check("The arc closes on 28 February at day 90, week 13", feb28.inSeason && feb28.day === 90 && feb28.week === 13 && feb28.daysLeft === 0 && feb28.phase.id === "february");
  const leapEnd = winterArcStatus(new Date(2028, 1, 29));
  check("Leap-year arc closes on 29 February at day 91", leapEnd.inSeason && leapEnd.day === 91 && leapEnd.season.totalDays === 91 && leapEnd.daysLeft === 0);
  check("Arc date math handles month and year boundaries", addArcDays("2026-12-01", 31) === "2027-01-01" && addArcDays("2027-02-28", 1) === "2027-03-01" && arcDaysBetween("2026-12-01", "2027-02-28") === 89 && arcShortDate("2026-12-01") === "1 Dec");
  const mar1 = winterArcStatus(new Date(2026, 2, 1));
  const nov30 = winterArcStatus(new Date(2026, 10, 30));
  const jul15 = winterArcStatus(new Date(2026, 6, 15));
  check("Off-season counts down to the next 1 December", !mar1.inSeason && mar1.nextStart === "2026-12-01" && mar1.daysToStart === 275 && !nov30.inSeason && nov30.daysToStart === 1 && !jul15.inSeason && jul15.daysToStart === 139 && jul15.season.label === "2026–27");
  check("Three phase themes: Lay the track, Add weight, Finish strong", WINTER_ARC_PHASES.map((p) => p.theme).join(",") === "Lay the track,Add weight,Finish strong" && WINTER_ARC.span === "December – February");
  check("Four weekly missions measured from existing logs", WINTER_ARC_MISSIONS.map((m) => `${m.id}:${m.target}`).join(",") === "train:3,protein:5,water:5,steps:4");

  // Progress from logs (no new check-ins): a fixed profile and a three-week log.
  const profile: Profile = { name: "Asha Rao", sex: "female", birthDate: "1996-05-02", heightCm: 164, weightKg: 62, activity: "moderate", goal: "lose", units: "metric", diet: "veg", stepLengthCm: 70 };
  const proteinDays = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-08", "2026-12-09", "2026-12-15", "2026-12-16", "2026-12-17"];
  const base: AppState = { version: 6, profile, onboarded: true, food: [], water: {}, workouts: [], active: null, threads: [], activeThread: null, plans: [], activities: [], steps: {} };
  const arcState: AppState = {
    ...base,
    workouts: ["2026-12-01", "2026-12-03", "2026-12-05", "2026-12-09", "2026-12-16"].map((date, i) => ({ id: `aw${i}`, date, title: "Arc", exercises: [] })),
    food: proteinDays.map((date, i) => ({ id: `af${i}`, name: "Paneer plate", kcal: 420, protein: 130, carbs: 12, fat: 14, qty: 1, serving: "plate", meal: "lunch" as const, date })),
    water: { "2026-12-01": 2500, "2026-12-02": 2500, "2026-12-03": 2500, "2026-12-04": 2500, "2026-12-05": 2600, "2026-12-10": 2500, "2026-12-16": 2450 },
    steps: { "2026-12-01": { meters: 7200, at: 1 }, "2026-12-02": { meters: 7100, at: 1 }, "2026-12-04": { meters: 8000, at: 1 }, "2026-12-06": { meters: 7000, at: 1 }, "2026-12-16": { meters: 6500, at: 1 } },
  };
  const progress = winterArcProgress(arcState, profile, new Date(2026, 11, 17));
  const byId = Object.fromEntries(progress.missions.map((m) => [m.id, m]));
  check("This week's missions count only the current arc week (week 3)", byId.train.done === 1 && byId.train.met === false && byId.protein.done === 3 && byId.water.done === 1 && byId.steps.done === 0 && progress.metThisWeek === 0);
  check("Season tallies run from 1 December through today", progress.sessions === 5 && progress.proteinDays === 10 && progress.waterDays === 7 && progress.stepDays === 4);
  check("Arc rate is kept weekly targets over started weeks (51%)", progress.rate === 51);
  check("Steps toward the arc come from distance ÷ step length", (() => {
    const longer = winterArcProgress({ ...arcState, steps: { ...arcState.steps, "2026-12-16": { meters: 7100, at: 1 } } }, profile, new Date(2026, 11, 17));
    return stepsForDay(arcState.steps, "2026-12-16", 70).count === 9286 && byId.steps.done === 0 && longer.missions.find((m) => m.id === "steps")!.done === 1;
  })());
  check("One huge week cannot carry a quiet one", (() => {
    const extra = Array.from({ length: 10 }, (_, i) => ({ id: `x${i}`, date: "2026-12-02", title: "Bonus", exercises: [] }));
    const boosted = winterArcProgress({ ...arcState, workouts: [...arcState.workouts, ...extra] }, profile, new Date(2026, 11, 17));
    return boosted.sessions === 15 && boosted.rate === progress.rate && boosted.missions.find((m) => m.id === "train")!.done === 1;
  })());
  check("Logs from outside the arc are ignored", (() => {
    const noisy = winterArcProgress({ ...arcState, workouts: [...arcState.workouts, { id: "nov", date: "2026-11-30", title: "Nov", exercises: [] }, { id: "mar", date: "2027-03-01", title: "Mar", exercises: [] }], water: { ...arcState.water, "2026-11-30": 4000 } }, profile, new Date(2026, 11, 17));
    return noisy.sessions === 5 && noisy.waterDays === 7 && noisy.rate === 51;
  })());
  check("Fully kept week shows all four missions met", (() => {
    const full = winterArcProgress(arcState, profile, new Date(2026, 11, 7));
    return full.missions.every((m) => m.met && m.done === m.target && m.pct === 100) && full.metThisWeek === 4 && full.rate === 100;
  })());
  check("Off-season has no progress yet", (() => {
    const off = winterArcProgress(arcState, profile, new Date(2026, 6, 15));
    return off.missions.every((m) => m.done === 0 && !m.met) && off.rate === 0 && off.sessions === 0 && off.metThisWeek === 0;
  })());

  // The four-day Winter Arc training block reuses real session templates.
  const plan = winterArcPlan(new Date(2026, 11, 17));
  check("Winter Arc plan is named for the season", plan.name === "Winter Arc · 2026–27" && plan.split === null);
  check("Winter Arc plan has four days built from real templates", plan.days.length === 4 && WINTER_ARC_PLAN_DAYS.every((d, i) => plan.days[i].label === d.label && Boolean(TEMPLATE_MAP[d.templateId])) && plan.days.every((d) => d.exercises.length > 0 && d.exercises.every((e) => Boolean(EXERCISE_MAP[e.exerciseId]))) && WINTER_ARC_PLAN_DAYS.map((d) => d.label).join(",") === "Lower strength,Upper strength,Engine,Full body");
  check("hasWinterArcPlan spots the saved arc plan only", hasWinterArcPlan([plan]) && !hasWinterArcPlan([{ ...plan, name: "Push / Pull / Legs" }]) && !hasWinterArcPlan([]));
  const offPlan = winterArcPlan(new Date(2026, 6, 15));
  check("Arc plan created off-season already carries the next season's name", offPlan.name === "Winter Arc · 2026–27" && offPlan.days.length === 4);

  // Card rendered to static HTML at fixed dates (in season and off).
  const renderArc = (now: Date, state: AppState = base) =>
    renderToStaticMarkup(createElement(WinterArcCard, { state, profile, update: () => undefined, notify: () => undefined, go: () => undefined, now }));
  const decHtml = renderArc(new Date(2026, 11, 17), arcState);
  check("Card shows the season label, December theme and day counter", decHtml.includes("Winter Arc · December – February") && decHtml.includes("Lay the track.") && decHtml.includes("17<em>/90</em>") && decHtml.includes("73 days left"));
  check("Card timeline shows December, January and February with the current month marked", decHtml.includes(">December</strong>") && decHtml.includes(">January</strong>") && decHtml.includes(">February</strong>") && decHtml.includes('class="is-now"') && decHtml.includes('aria-current="step"') && decHtml.includes('class="is-next"') && decHtml.includes("Lay the track") && decHtml.includes("Add weight") && decHtml.includes("Finish strong"));
  check("Card shows this week's four missions with counts", decHtml.includes("missions-head") && /This week(?:&#x27;|')s missions<\/h3>/.test(decHtml) && decHtml.includes("0 of 4 done · week 3 of 13") && ["Train", "Hit protein", "Hit water", "Walk the goal"].every((t) => decHtml.includes(t)) && decHtml.includes('aria-label="1 of 3 sessions this week"') && decHtml.includes('aria-label="3 of 5 days this week"'));
  check("Card shows the season tally and kept rate", decHtml.includes(">Sessions</dt><dd>5</dd>") && decHtml.includes(">Protein days</dt><dd>10</dd>") && decHtml.includes(">Water days</dt><dd>7</dd>") && decHtml.includes(">Step-goal days</dt><dd>4</dd>") && decHtml.includes("<strong>51%</strong>") && decHtml.includes("since 1 Dec"));
  check("Card offers the Winter Arc plan and the coach", decHtml.includes("Add the Winter Arc plan") && decHtml.includes("Ask the coach") && !decHtml.includes("Open your Winter Arc plan"));
  const savedHtml = renderArc(new Date(2026, 11, 17), { ...arcState, plans: [plan] });
  check("Card switches to opening the plan once it is saved", savedHtml.includes("Open your Winter Arc plan") && !savedHtml.includes("Add the Winter Arc plan"));
  const janHtml = renderArc(new Date(2027, 0, 15));
  check("January render shows the Add weight phase at day 46 and week 7", janHtml.includes("Add weight.") && janHtml.includes("46<em>/90</em>") && janHtml.includes("week 7 of 13") && janHtml.includes('class="is-done"'));
  check("A completed week marks the mission rows as met", (() => {
    const metHtml = renderArc(new Date(2026, 11, 7), arcState);
    return metHtml.includes("is-met") && metHtml.includes("4 of 4 done") && metHtml.includes('aria-label="3 of 3 sessions this week"');
  })());
  const offHtml = renderArc(new Date(2026, 6, 15));
  check("Off-season card counts down to 1 December and hides live missions", offHtml.includes("Winter Arc opens 1 December.") && offHtml.includes("139 days until the next arc opens") && offHtml.includes("arc--offseason") && !offHtml.includes("This week's missions") && !offHtml.includes("arc__missions") && offHtml.includes("Add the Winter Arc plan"));
  const lastHtml = renderArc(new Date(2027, 1, 28));
  check("Last day of the arc says so", lastHtml.includes("Last day of the arc") && lastHtml.includes("90<em>/90</em>"));

  // Winter Arc challenges: real YouTube videos, grouped by arc month.
  {
    const ids = WINTER_ARC_CHALLENGES.map((c) => c.id);
    const phaseIds = WINTER_ARC_PHASES.map((p) => p.id);
    check(
      "Arc challenges have unique ids and 11-character YouTube video ids",
      WINTER_ARC_CHALLENGES.length >= 9 && new Set(ids).size === ids.length && WINTER_ARC_CHALLENGES.every((c) => /^[A-Za-z0-9_-]{11}$/.test(c.videoId)),
      JSON.stringify(WINTER_ARC_CHALLENGES.filter((c) => !/^[A-Za-z0-9_-]{11}$/.test(c.videoId)).map((c) => c.id)),
    );
    check(
      "Every arc challenge has a title, channel, task and a real arc month",
      WINTER_ARC_CHALLENGES.every((c) => c.title.trim().length > 8 && c.channel.trim().length > 2 && c.task.trim().length > 10 && phaseIds.includes(c.month)),
    );
    check(
      "Each arc month has at least three challenges",
      WINTER_ARC_PHASES.every((p) => challengesForMonth(p.id).length >= 3 && challengesForMonth(p.id).every((c) => c.month === p.id)),
    );
    check(
      "Challenge links open YouTube watch pages with an encoded search fallback",
      challengeUrl(WINTER_ARC_CHALLENGES[0]) === `https://www.youtube.com/watch?v=${WINTER_ARC_CHALLENGES[0].videoId}` &&
        WINTER_ARC_CHALLENGES.every((c) => challengeUrl(c).startsWith("https://www.youtube.com/watch?v=")) &&
        WINTER_ARC_CHALLENGES.every((c) => /^https:\/\/www\.youtube\.com\/results\?search_query=[^\s"&<>]+$/.test(challengeSearchUrl(c))),
    );
  }
  const challengeBlockOf = (html: string) => html.slice(html.indexOf("arc__challenges"), html.indexOf('class="arc__challenge-toggle"') + 400);
  const decChallenges = challengeBlockOf(decHtml);
  const decList = WINTER_ARC_CHALLENGES.filter((c) => c.month === "december");
  const janList = WINTER_ARC_CHALLENGES.filter((c) => c.month === "january");
  const decHidden = decList.slice(3);
  check(
    "December card lists the first three December challenges with watch links that open in a new tab",
    decHtml.includes("Winter Arc challenges") &&
      decChallenges.includes('id="arc-challenge-tab-december"') &&
      decChallenges.includes('role="tabpanel"') &&
      decList.slice(0, 3).every((c) => decHtml.includes(`href="${challengeUrl(c)}"`) && decHtml.includes(c.channel)) &&
      decChallenges.includes('target="_blank"') &&
      decChallenges.includes('rel="noopener noreferrer"') &&
      !janList.some((c) => decHtml.includes(challengeUrl(c))),
  );
  check(
    "Extra challenges stay behind a Show more button so the card stays short",
    decHidden.length > 0 &&
      decHidden.every((c) => !decHtml.includes(challengeUrl(c))) &&
      decChallenges.includes('class="arc__challenge-toggle"') &&
      decChallenges.includes(`Show ${decHidden.length} more`) &&
      decChallenges.includes('aria-expanded="false"') &&
      decChallenges.includes('aria-controls="arc-challenge-panel"'),
  );
  check(
    "December is the active tab in December and the counts show per month",
    /id="arc-challenge-tab-december"[^>]*aria-selected="true"/.test(decHtml) &&
      /id="arc-challenge-tab-january"[^>]*aria-selected="false"/.test(decHtml) &&
      decHtml.includes(`0 of ${WINTER_ARC_CHALLENGES.length} tried`),
  );
  const janChallengeHtml = renderArc(new Date(2027, 0, 15));
  const janHidden = janList.slice(3);
  check(
    "January opens on the first three January challenges with a Show more button",
    /id="arc-challenge-tab-january"[^>]*aria-selected="true"/.test(janChallengeHtml) &&
      janList.slice(0, 3).every((c) => janChallengeHtml.includes(`href="${challengeUrl(c)}"`)) &&
      janHidden.every((c) => !janChallengeHtml.includes(challengeUrl(c))) &&
      janChallengeHtml.includes(`Show ${janHidden.length} more`) &&
      !decList.some((c) => janChallengeHtml.includes(challengeUrl(c))),
  );
  check(
    "Every challenge in a month beyond the preview is in the same month list",
    [...decHidden, ...janHidden, ...WINTER_ARC_CHALLENGES.filter((c) => c.month === "february").slice(3)].every((c) => challengesForMonth(c.month).includes(c)),
  );
  const triedHtml = renderArc(new Date(2026, 11, 17), { ...arcState, arcChallenges: { [decList[0].id]: true } });
  check(
    "Ticked challenges show as done and are counted",
    triedHtml.includes("arc__challenge-list") &&
      (() => {
        const doneIdx = triedHtml.indexOf('<li class="is-done">');
        const linkIdx = triedHtml.indexOf(`href="${challengeUrl(decList[0])}"`, doneIdx);
        const closeIdx = triedHtml.indexOf("</li>", doneIdx);
        return doneIdx > 0 && linkIdx > doneIdx && linkIdx < closeIdx;
      })() &&
      triedHtml.includes(`1 of ${WINTER_ARC_CHALLENGES.length} tried`) &&
      triedHtml.includes('aria-pressed="true"'),
  );
  check(
    "Off-season card still lets people browse the challenges",
    offHtml.includes("Winter Arc challenges") &&
      decList.slice(0, 3).every((c) => offHtml.includes(`href="${challengeUrl(c)}"`)) &&
      offHtml.includes(`Show ${decHidden.length} more`) &&
      !offHtml.includes("This week&#x27;s missions") &&
      offHtml.includes("Add the Winter Arc plan"),
  );
  check(
    "Tried challenges survive a store round-trip without a schema bump",
    (() => {
      const restored = normalizeState({ ...arcState, version: 6, arcChallenges: { squats: true, bogus: "yes" } } as never);
      const fresh = normalizeState({ version: 6 } as never);
      return restored.arcChallenges?.squats === true && !("bogus" in (restored.arcChallenges ?? {})) && fresh.arcChallenges !== null && typeof fresh.arcChallenges === "object";
    })(),
  );

  // Wiring and styles
  const todaySrc = readFileSync("src/pages/Today.tsx", "utf8");
  const arcCss = readFileSync("src/styles/winter-arc.css", "utf8");
  const indexCss2 = readFileSync("src/index.css", "utf8");
  check("Winter Arc card sits after the daily grid and before steps on Today", todaySrc.includes('import { WinterArcCard } from "../components/WinterArcCard";') && todaySrc.indexOf("<WinterArcCard state") > todaySrc.indexOf('className="today-grid"') && todaySrc.indexOf("<WinterArcCard state") < todaySrc.indexOf("<StepsCard state"));
  check("Winter Arc styles are loaded after the step styles", indexCss2.includes('@import "./styles/winter-arc.css";') && indexCss2.indexOf("winter-arc.css") > indexCss2.indexOf("steps.css"));
  check("Winter Arc card is styled for phone widths and reduced motion", arcCss.includes("@media (max-width: 520px)") && arcCss.includes("@media (max-width: 640px)") && arcCss.includes("overflow: hidden") && arcCss.includes("prefers-reduced-motion: reduce"));
  check("Winter Arc adds no new state fields or schema bump", !("winterArc" in base) && !readFileSync("src/types.ts", "utf8").includes("winterArc") && readFileSync("src/lib/store.ts", "utf8").includes("version: 6"));
}

// Training guides: instructions, warning and rules for every exercise, yoga pose and game
{
  const complete = (g: { instructions: string[]; warnings: string[]; rules: string[] } | undefined) =>
    Boolean(g) && g!.instructions.length >= 2 && g!.warnings.length >= 1 && g!.rules.length >= 2 && [...g!.instructions, ...g!.warnings, ...g!.rules].every((line) => line.trim().length >= 8);
  const exMissing = EXERCISES.filter((e) => !EXERCISE_GUIDES[e.id]).map((e) => e.id);
  const exExtra = Object.keys(EXERCISE_GUIDES).filter((id) => !EXERCISE_MAP[id]);
  const exThin = EXERCISES.filter((e) => !complete(EXERCISE_GUIDES[e.id])).map((e) => e.id);
  check(
    "Every exercise and yoga pose has instructions, a warning and rules",
    EXERCISES.length >= 100 && exMissing.length === 0 && exExtra.length === 0 && exThin.length === 0,
    `${EXERCISES.length} moves, ${Object.keys(EXERCISE_GUIDES).length} guides${exMissing.length || exExtra.length || exThin.length ? ` missing ${exMissing} extra ${exExtra} thin ${exThin}` : ""}`,
  );
  const yogaIds = EXERCISES.filter((e) => e.group === "yoga").map((e) => e.id);
  check(
    "Every yoga pose has at least three steps plus a caution and rules",
    yogaIds.length >= 12 && yogaIds.every((id) => EXERCISE_GUIDES[id]?.instructions.length >= 3 && EXERCISE_GUIDES[id].warnings.length >= 1 && EXERCISE_GUIDES[id].rules.length >= 2),
    `${yogaIds.length} poses`,
  );
  const exDupes = Object.entries(EXERCISE_GUIDES).filter(([, g]) => {
    const all = [...g.instructions, ...g.warnings, ...g.rules];
    return new Set(all).size !== all.length;
  }).map(([id]) => id);
  check("No exercise guide repeats itself", exDupes.length === 0, exDupes.join(", "));

  const actMissing = ACTIVITIES.filter((a) => !ACTIVITY_GUIDES[a.id]).map((a) => a.id);
  const actExtra = Object.keys(ACTIVITY_GUIDES).filter((id) => !ACTIVITY_MAP[id]);
  const actThin = ACTIVITIES.filter((a) => !complete(ACTIVITY_GUIDES[a.id]) || ACTIVITY_GUIDES[a.id].instructions.length < 3).map((a) => a.id);
  check(
    "Every game and activity has three instructions, a warning and rules",
    ACTIVITIES.length >= 50 && actMissing.length === 0 && actExtra.length === 0 && actThin.length === 0,
    `${ACTIVITIES.length} activities, ${Object.keys(ACTIVITY_GUIDES).length} guides${actMissing.length || actExtra.length || actThin.length ? ` missing ${actMissing} extra ${actExtra} thin ${actThin}` : ""}`,
  );
  // "Rules" for a game must be the actual laws of that sport: players, scoring,
  // fouls, cards, how a match is won — not hydration or etiquette tips.
  const practiceIds = ["cricket-nets", "basketball-shootaround"];
  const gameIds = ACTIVITIES.filter((a) => (["field", "racket"].includes(a.kind) && !practiceIds.includes(a.id)) || a.id === "golf-walk").map((a) => a.id);
  const scoring = /\b(goal|goals|point|points|score|scores|scored|runs|try|tries|wins|win|basket|field goal|free throw|hole|strokes)\b/i;
  const law = /\b(foul|fouls|out of play|out|offside|penalty|card|serve|serves|throw-in|corner|wicket|over|innings|strike|scrum|knock-on|ruck|tackle|block|rotate|rotation|let|fault|kitchen|bounce|tie-break|set|sets|line|disc|stall|arc|dribble|travelling|turnover|penalty area|tee|holed)\b/i;
  const filler = /\b(drink|hydrate|hydrated|sunscreen|sun|wind|respect|gentle|kickabout|have fun|rotate keepers|break every|nobody sits|everyone gets a turn|stretch)\b/i;
  const weak = gameIds.filter((id) => {
    const rules = ACTIVITY_GUIDES[id]?.rules ?? [];
    return rules.length < 4 || !scoring.test(rules.join(" ")) || !law.test(rules.join(" ")) || rules.some((r) => filler.test(r));
  });
  check(
    "Every game's Rules are the real laws of that sport, not tips",
    gameIds.length >= 18 && weak.length === 0,
    `${gameIds.length} games${weak.length ? ` weak: ${weak.join(", ")}` : ""}`,
  );
  const perGame: [string, RegExp][] = [
    ["football", /11 players a side.*45 minutes/i],
    ["football", /offside/i],
    ["basketball", /24 seconds/i],
    ["cricket", /six legal balls/i],
    ["hockey", /shooting circle/i],
    ["rugby", /scrum/i],
    ["baseball", /three outs/i],
    ["ultimate", /10 seconds/i],
    ["volleyball", /rotate clockwise/i],
    ["beach-volleyball", /block/i],
    ["badminton", /29–29/i],
    ["tennis", /tie-break/i],
    ["table-tennis", /every two points/i],
    ["squash", /point-a-rally/i],
    ["pickleball", /non-volley zone/i],
    ["golf-walk", /stroke and distance/i],
  ];
  const off = perGame.filter(([id, re]) => !re.test((ACTIVITY_GUIDES[id]?.rules ?? []).join(" ")));
  check(
    "Each sport's rules carry its own signature laws (offside, 24 seconds, over, scrum, kitchen…)",
    off.length === 0,
    off.map(([id]) => id).join(", ") || `${perGame.length} law checks`,
  );
  const actDupes = Object.entries(ACTIVITY_GUIDES).filter(([, g]) => {
    const all = [...g.instructions, ...g.warnings, ...g.rules];
    return new Set(all).size !== all.length;
  }).map(([id]) => id);
  check("No activity guide repeats itself", actDupes.length === 0, actDupes.join(", "));

  check(
    "A missing guide falls back to the move's own cue and key point instead of showing nothing",
    (() => {
      const g = exerciseGuide({ id: "not-a-real-move", cue: "Brace and move.", keyPoint: "Slow tempo" });
      return g.instructions[0] === "Brace and move." && g.warnings.length >= 1 && g.rules.includes("Slow tempo") && g.rules.length >= 2;
    })(),
  );
  check(
    "A missing activity guide falls back to warm-up, play and cool-down with the tip",
    (() => {
      const g = activityGuide({ id: "not-a-real-game", name: "Tag", tip: "Keep it light." });
      return g.instructions.length === 3 && g.instructions[1] === "Keep it light." && g.warnings.length >= 1 && g.rules.length >= 2;
    })(),
  );

  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
  const treeGuide = exerciseGuide(EXERCISE_MAP["yoga-tree"]);
  const panelHtml = renderToStaticMarkup(createElement(GuidePanel, { guide: treeGuide }));
  check(
    "Guide panel shows Instructions, Warning and Rules with every line",
    panelHtml.includes("guide__card--how") && panelHtml.includes("guide__card--warn") && panelHtml.includes("guide__card--rules") &&
      panelHtml.includes("Instructions") && panelHtml.includes("Warning") && panelHtml.includes("Rules") &&
      treeGuide.instructions.every((l) => panelHtml.includes(esc(l))) && treeGuide.warnings.every((l) => panelHtml.includes(esc(l))) && treeGuide.rules.every((l) => panelHtml.includes(esc(l))) &&
      /<ol><li>/.test(panelHtml),
  );
  const treeDemo = renderToStaticMarkup(createElement(FormDemo, { exercise: EXERCISE_MAP["yoga-tree"] }));
  const squatDemo = renderToStaticMarkup(createElement(FormDemo, { exercise: EXERCISE_MAP["squat"] }));
  check(
    "The form demo for a yoga pose and an exercise both include the guide",
    treeDemo.includes("form-demo__guide") && treeDemo.includes("guide__card--warn") && treeDemo.includes(esc(treeGuide.instructions[0])) &&
      squatDemo.includes("guide__card--warn") && squatDemo.includes(esc(EXERCISE_GUIDES["squat"].warnings[0])) &&
      squatDemo.includes("Instructions") && squatDemo.includes("Warning") && squatDemo.includes("Rules"),
  );
  const footballGuide = activityGuide(ACTIVITY_MAP["football"]);
  const gameHtml = renderToStaticMarkup(createElement(GuidePanel, { guide: footballGuide, compact: true }));
  check(
    "A game guide renders compactly with its own instructions, warning and rules",
    gameHtml.includes("guide--compact") && footballGuide.instructions.every((l) => gameHtml.includes(esc(l))) && gameHtml.includes(esc(footballGuide.rules[0])) && gameHtml.includes("Warning"),
  );

  const indexCss3 = readFileSync("src/index.css", "utf8");
  const guideCss = readFileSync("src/styles/guide.css", "utf8");
  check(
    "Guide styles are loaded and stack on phones",
    indexCss3.includes('@import "./styles/guide.css";') && guideCss.includes(".guide__card--warn") && guideCss.includes(".guide__card--rules") && guideCss.includes(".logger-guide") && guideCss.includes("@media (max-width: 700px)"),
  );
  const trainingSrc = readFileSync("src/pages/Training.tsx", "utf8");
  const activitySrc = readFileSync("src/components/ActivityLog.tsx", "utf8");
  check(
    "Training puts the guide in the live set logger and the form modal",
    trainingSrc.includes('className="logger-guide"') && trainingSrc.includes("guide={exerciseGuide(currentExercise)}") && trainingSrc.includes("Instructions, warning &amp; rules") && trainingSrc.includes("instructions, warning, rules, photo form and working muscles"),
  );
  check(
    "Every game and activity shows its guide in the log modal before the Log button",
    activitySrc.includes("guide={activityGuide(picked)}") && activitySrc.includes('className="activity-form__guide"') && activitySrc.indexOf("activityGuide(picked)") < activitySrc.indexOf("Log {minutes} minutes"),
  );
}

// Report
const failed = results.filter((r) => !r.pass);
for (const r of results) {
  console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  — ${r.detail}` : ""}`);
}
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
