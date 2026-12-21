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
  tdee,
  totalSets,
  volumeOf,
  waterTarget,
} from "../src/lib/calc";
import { FOODS } from "../src/data/foods";
import { EXERCISES, EXERCISE_MAP, TEMPLATES, TEMPLATE_MAP, filterExercises } from "../src/data/exercises";
import { WINTER_ARC, WINTER_ARC_CHALLENGES, WINTER_ARC_MISSIONS, WINTER_ARC_PHASES, addArcDays, arcDaysBetween, arcShortDate, challengeSearchUrl, challengeUrl, challengesForMonth, winterArcSeason, winterArcSeasonStarting, winterArcStatus } from "../src/data/winterArc";
import { winterArcProgress } from "../src/lib/winterArc";
import { SPLITS, WINTER_ARC_PLAN_DAYS, hasWinterArcPlan, winterArcPlan } from "../src/data/plans";
import { WinterArcCard } from "../src/components/WinterArcCard";
import { normalizeState } from "../src/lib/store";
import { BACK_KEYS, BACK_REGIONS, FIGURE_VIEWS, FRONT_KEYS, FRONT_REGIONS, regionsFor } from "../src/data/figure";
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
check("Every split day and Winter Arc day points at a template that exists", SPLITS.every((sp) => sp.days.length > 0 && sp.days.every((d) => Boolean(TEMPLATE_MAP[d.templateId]))) && WINTER_ARC_PLAN_DAYS.every((d) => Boolean(TEMPLATE_MAP[d.templateId])) && SPLITS.every((sp) => sp.days.every((d) => d.templateId !== "cut-a")));
check("The full-body split and Winter Arc full-body day use the remaining full-body session", SPLITS.find((sp) => sp.key === "fullbody")?.days.every((d) => d.templateId !== "cut-a") && WINTER_ARC_PLAN_DAYS.find((d) => d.label === "Full body")?.templateId === "cut-b" && SPLITS.find((sp) => sp.key === "fullbody")?.days[0].templateId === "cut-b");
check("No source file references the removed cut-a template", !readFileSync("src/data/exercises.ts", "utf8").includes('"cut-a"') && !readFileSync("src/data/plans.ts", "utf8").includes("cut-a") && !readFileSync("src/components/WinterArcCard.tsx", "utf8").includes("cut-a"));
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
  check("About page describes FORM using the real library numbers", html.includes(`${EXERCISES.length} exercises`) && html.includes(`${FOODS.length} everyday foods`) && html.includes("Plan templates for push / pull / legs, upper / lower or full body") && !html.includes("ready-made sessions"));
  check("About page draws its own Instagram and YouTube glyphs", glyphs.includes('kind === "instagram"') && glyphs.includes('kind === "youtube"') && glyphs.includes("<rect") && glyphs.includes("<path"));
  check("About is a routed tab in both navigations", /export type Tab = [^;]*"about"/.test(types) && app.includes('{ id: "about", label: "About", short: "About", icon: Info }') && app.includes('["today", "nutrition", "water", "training", "profile", "about"]') && app.includes('{tab === "about" && <About {...api} />}') && /\.mobile-nav \{[^}]*grid-template-columns: repeat\(5, 1fr\)/.test(responsive) && responsive.includes(".topnav {\n    display: none;"));
  check("About page styles are loaded and respect reduced motion", indexCss.includes('@import "./styles/about.css";') && aboutCss.includes(".about-maker") && /@media \(prefers-reduced-motion: reduce\)/.test(aboutCss) && aboutCss.includes(".about-mail__address"));
  check("Onboarding carries the maker's contact links before sign-up", onboarding.includes('className="onboard__maker"') && onboarding.includes("SOCIAL_CONTACTS.map") && onboarding.includes("EMAIL_CONTACT.href") && onboarding.includes("<BrandGlyph"));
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
  const base: AppState = { version: 6, profile, onboarded: true, food: [], water: {}, workouts: [], active: null, plans: [], activities: [], steps: {} };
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
  check("Card shows no weekly missions or mission rows", !decHtml.includes("missions-head") && !decHtml.includes("arc__missions") && !/This week(?:&#x27;|')s missions/.test(decHtml) && !decHtml.includes("0 of 4 done") && ["Train", "Hit protein", "Hit water", "Walk the goal"].every((t) => !decHtml.includes(`<strong>${t}</strong>`)) && decHtml.includes("arc__tally"));
  check("Card shows the season tally and kept rate", decHtml.includes(">Sessions</dt><dd>5</dd>") && decHtml.includes(">Protein days</dt><dd>10</dd>") && decHtml.includes(">Water days</dt><dd>7</dd>") && decHtml.includes(">Step-goal days</dt><dd>4</dd>") && decHtml.includes("<strong>51%</strong>") && decHtml.includes("since 1 Dec"));
  check("Card offers the Winter Arc plan with no coach button", decHtml.includes("Add the Winter Arc plan") && !decHtml.includes("Ask the coach") && !decHtml.includes("Open your Winter Arc plan"));
  const savedHtml = renderArc(new Date(2026, 11, 17), { ...arcState, plans: [plan] });
  check("Card switches to opening the plan once it is saved", savedHtml.includes("Open your Winter Arc plan") && !savedHtml.includes("Add the Winter Arc plan"));
  const janHtml = renderArc(new Date(2027, 0, 15));
  check("January render shows the Add weight phase at day 46", janHtml.includes("Add weight.") && janHtml.includes("46<em>/90</em>") && janHtml.includes('class="is-done"') && !janHtml.includes("week 7 of 13") && !janHtml.includes("arc__missions"));
  check("A completed week keeps its 100% rate with no mission rows", (() => {
    const metHtml = renderArc(new Date(2026, 11, 7), arcState);
    return metHtml.includes("<strong>100%</strong>") && !metHtml.includes("is-met") && !metHtml.includes("arc__missions") && !metHtml.includes("4 of 4 done");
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
  const winterArc = readFileSync("src/components/WinterArcCard.tsx", "utf8");

  check("Coach, AI, chat, photo-meal, account, guide and backend modules are gone", ["src/pages/Coach.tsx", "src/lib/coach.ts", "src/lib/ai.ts", "src/lib/chat.ts", "src/lib/mealPhoto.ts", "src/lib/account.tsx", "src/components/AccountPanel.tsx", "src/components/GuidePanel.tsx", "src/data/exerciseGuides.ts", "src/data/activityGuides.ts", "src/styles/coach.css", "src/styles/guide.css", "shared", "worker", "server", "wrangler.jsonc", "tsconfig.worker.json", "scripts/preview-llm"].every((p) => !existsSync(join(process.cwd(), p))));
  check("Tabs are Today, Nutrition, Water, Training, Profile and About only", /export type Tab = "today" \| "nutrition" \| "water" \| "training" \| "profile" \| "about";/.test(types) && ["today", "nutrition", "water", "training", "about"].every((t) => app.includes(`id: "${t}"`)) && !/id: "coach"/.test(app));
  check("Top bar navigation replaced the dark side rail", app.includes('className="topbar"') && app.includes('className="topnav"') && app.includes("topbar__profile") && !app.includes('className="rail"') && !app.includes("rail__nav") && !app.includes("mobile-bar"));
  check("App has five bottom tabs on phones", app.includes("{TABS.map(({ id, short, icon: Icon }) => (") && !app.includes("mobile-avatar"));
  check("State no longer carries chat threads", !types.includes("ChatThread") && !types.includes("activeThread") && !store.includes("threads: []") && store.includes("LegacyState"));
  const verifySrc = readFileSync("scripts/verify.ts", "utf8");
  check("AI failure copy and coach answers are gone from the verify suite", !verifySrc.includes("coach" + "Answer(") && !verifySrc.includes("aiFailure" + "Reason(") && !verifySrc.includes("COACH_" + "CHIPS"));
  check("Nutrition offers library and custom entries only", !nutrition.includes("mealPhoto") && !nutrition.includes('mode === "photo"') && !nutrition.includes("photo-scan") && !nutrition.includes("Ask the coach") && !nutrition.includes("plan-note") && nutrition.includes('type AddMode = "library" | "custom";'));
  check("No instructions, warning or rules panels in training, form demos or activities", !training.includes("GuidePanel") && !training.includes("exerciseGuide") && !training.includes("logger-guide") && !formDemo.includes("GuidePanel") && !formDemo.includes("form-demo__guide") && !activityLog.includes("GuidePanel") && !activityLog.includes("activityGuide"));
  check("Training form modal describes only the photo form and muscles", training.includes("photo form and working muscles") && !training.includes("instructions, warning, rules"));
  check("Today has no coach nudge or week strip", !today.includes("coach-nudge") && !today.includes("week-strip") && !today.includes("Ask the coach") && !today.includes("go(\"coach\")"));
  check("Winter Arc card has no coach button", !winterArc.includes("Ask the coach") && !winterArc.includes("Sparkles"));
  check("Profile and About no longer mention accounts or syncing", !profilePage.includes("AccountPanel") && !profilePage.includes("chat history") && !profilePage.includes("signed in") && !about.includes("Signing in") && !about.includes("term: \"Coach\"") && about.includes("No account needed"));
  check("No AI or backend leftovers in copy", ![nutrition, training, formDemo, activityLog, profilePage, about, today, winterArc, app].some((src) => /AI coach|Ask the coach|Coach's (plate|nudge)|chat history|signed in/i.test(src)));
  check("Vite config is a plain static React app with no API middleware", vite.includes("plugins: [react()]") && !vite.includes("/api/") && !vite.includes("GEMINI") && !vite.includes("PLUNK") && !vite.includes("coachApi"));
  check("Package has no worker or preview-LLM scripts and no wrangler", Object.keys(pkg.scripts).join(",") === "dev,build,lint,preview,verify" && !("wrangler" in pkg.devDependencies) && pkg.scripts.verify === "bun scripts/verify.ts");
  check("Bundle sources contain no AI key shapes", ["src/App.tsx", "src/lib/store.ts", "vite.config.ts", "scripts/verify.ts"].every((f) => !/AIza[0-9A-Za-z_-]{20,}|sk_[A-Za-z0-9]{20,}|re_[A-Za-z0-9]{20,}/.test(readFileSync(f, "utf8").replace(/AIza\[0-9A-Za-z_-\]\{20,\}/g, ""))));
  check("About still describes FORM with real library numbers and the maker's channels", about.includes("${EXERCISES.length} exercises") && about.includes("${FOODS.length} everyday foods") && about.includes("Plan templates for push / pull / legs, upper / lower or full body") && !about.includes("ready-made sessions") && about.includes("LockKeyhole"));
  const water = readFileSync("src/pages/Water.tsx", "utf8");
  const css = (f: string) => readFileSync(`src/styles/${f}.css`, "utf8");
  check("Today and Training no longer suggest a ready-made session", !today.includes("session-tease") && !today.includes("Today's training") && !today.includes("Start today's session") && !today.includes("startSession") && !today.includes("Start session") && !training.includes("train-banner") && !training.includes("Start session") && !training.includes("startTemplate") && !training.includes("Today's suggestion") && !training.includes("today's suggestion"));
  check("Training history empty state points at custom sessions and plans", training.includes("Build a custom session or start a day from your plan."));
  check("Winter Arc card has no weekly missions UI or mission icons", !winterArc.includes("arc__missions") && !winterArc.includes("This week's missions") && !winterArc.includes("MISSION_ICONS") && !winterArc.includes("WINTER_ARC_MISSIONS") && !winterArc.includes("metThisWeek") && winterArc.includes("progress.rate"));
  check("Nutrition has no meal-plan suggestion card", !nutrition.includes("DietPlanCard") && !nutrition.includes("dietPlans") && !nutrition.includes("pickDietPlan") && !nutrition.includes("Meal plan") && !nutrition.includes("Keep a bottle nearby"));
  check("Water page has no sipping timetable, target formula or drink instructions", !water.includes("A day of sipping") && !water.includes("water-rhythm") && !water.includes("rhythm-list") && !water.includes("water-hero__target-note") && !water.includes("500 ml on waking") && !water.includes("glasses.") && !water.includes("35 ml per kg") && !water.includes("TimerReset"));
  check("Onboarding and Profile no longer promise diet-based meal plans", !readFileSync("src/components/Onboarding.tsx", "utf8").includes("Meal plans") && !readFileSync("src/components/Onboarding.tsx", "utf8").includes("suggestions") && !profilePage.includes("Meal plans follow"));
  check("Styles for the removed blocks are deleted", [["dashboard", ["today-grid", "session-tease", "session-meta", "exercise-mini-list"]], ["training", ["train-banner", "preview-row"]], ["nutrition", ["diet-card", "diet-meal", "diet-addons"]], ["water", ["water-grid", "water-rhythm", "rhythm-list", "rhythm-time", "water-fact", "water-hero__target-note"]], ["winter-arc", ["arc__missions", "arc__mission-"]], ["responsive", ["today-grid", "session-tease", "train-banner", "diet-card", "water-grid", "water-rhythm", "arc__missions"]]].every(([f, names]) => (names as string[]).every((n) => !css(f as string).includes(n))));
}

// Report
const failed = results.filter((r) => !r.pass);
for (const r of results) {
  console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  — ${r.detail}` : ""}`);
}
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
