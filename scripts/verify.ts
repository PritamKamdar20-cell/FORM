import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { join } from "node:path";
import type { ActivityDivision, AppState, AuthAccount, MuscleKey, Profile } from "../src/types";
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
import { SPLITS } from "../src/data/plans";
import { emptyState, normalizeState, sanitizeAccount } from "../src/lib/store";
import { ActivityLog } from "../src/components/ActivityLog";
import { AccountCard } from "../src/components/AccountCard";
import { ConfirmProvider } from "../src/lib/confirm";
import {
  APPLE_ISSUER,
  AuthError,
  appleAccountFrom,
  appleClaimsFromToken,
  appleReady,
  authConfig,
  defaultAppleRedirectUri,
  googleProfileFrom,
  googleReady,
  signInWithProvider,
  verifyAppleIdToken,
} from "../src/lib/auth";
import { BACK_KEYS, BACK_REGIONS, FIGURE_VIEWS, FRONT_KEYS, FRONT_REGIONS, regionsFor } from "../src/data/figure";
import { ACTIVITIES, ACTIVITY_KINDS, activitiesForDivision, activityDivision, activityKcal, effectiveMet } from "../src/data/activities";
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

// Removed for good: the step counter and the Winter Arc season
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

  check("Winter Arc modules, card and styles are deleted", ["src/components/WinterArcCard.tsx", "src/data/winterArc.ts", "src/lib/winterArc.ts", "src/styles/winter-arc.css"].every((p) => !existsSync(join(process.cwd(), p))));
  check("Step counter card, library and styles are deleted", ["src/components/StepsCard.tsx", "src/lib/steps.ts", "src/styles/steps.css"].every((p) => !existsSync(join(process.cwd(), p))));
  check("Stylesheets no longer import the removed features", !/steps\.css|winter-arc\.css/.test(indexCss));
  check("Types no longer carry steps, step length or arc challenges", !/StepEntry|StepDay|stepLengthCm|arcChallenges|winterArc/.test(types) && !/\bsteps\s*[?:]/.test(types));
  check("Fresh state has no steps, arc or account fields", !("steps" in emptyState) && !("arcChallenges" in emptyState) && !("account" in emptyState) && emptyState.version === 6);
  check("Old saves lose steps, arc challenges and chat but keep the profile", (() => {
    const restored = normalizeState({
      version: 6,
      onboarded: true,
      profile: { ...base, stepLengthCm: 74 } as never,
      steps: { "2026-12-14": { meters: 5000, at: 1 } },
      arcChallenges: { squats: true },
      chat: [{ role: "user", text: "hi" }],
      threads: [],
    } as never) as unknown as Record<string, unknown>;
    const prof = restored.profile as unknown as Record<string, unknown>;
    const kept = normalizeState({ version: 5, onboarded: true, profile: { ...base, age: 30, diet: undefined, stepLengthCm: 74 } as never } as never);
    return (
      !("steps" in restored) && !("arcChallenges" in restored) && !("chat" in restored) && !("threads" in restored) &&
      prof.name === base.name && prof.diet === "nonveg" && !("stepLengthCm" in prof) &&
      kept.profile?.diet === "nonveg" && Boolean(kept.profile?.birthDate) && ageOf(kept.profile as Profile) === 30 && !("stepLengthCm" in (kept.profile as unknown as Record<string, unknown>))
    );
  })());
  check("Today has no Winter Arc card, step card or outdoor activity strip", !/WinterArcCard|StepsCard|Winter Arc|activity-strip|Outdoor & (amp; )?activity|stepLength|stepsForDay|sumActivity/.test(todaySrc) && todaySrc.includes('className="stat-strip"') && todaySrc.includes('className="panel intake-panel"'));
  check("Plans no longer include a Winter Arc plan", !/winter|WINTER_ARC|arcChallenges/i.test(plansSrc) && SPLITS.length >= 3);
  check("Profile has no step-length field", !/stepLength|step length/i.test(profileSrc));
  check("About has no Steps row, step glyph or step-length copy", !/Footprints|>Steps<|"Steps"|step length/i.test(aboutSrc));
  check("Onboarding no longer asks for a step length", !/stepLength|step length/i.test(onboardingSrc));
  check("The outdoor activity strip styles are gone", !activityCss.includes("activity-strip") && !readFileSync("src/styles/responsive.css", "utf8").includes("activity-strip"));
  check("Winter Arc and steps are gone from training, exercise data and page metadata", !/Winter Arc|winterArc|StepsCard|stepsForDay/.test(trainingSrc) && !/winterArc|WINTER_ARC|stepsForDay/.test(exercisesSrc) && !/Winter Arc|steps from|step length/i.test(htmlSrc));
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
  check("Profile hosts the optional Google and Apple sign-in; About explains it stays in the browser", profilePage.includes("<AccountCard account={state.account} onChange={setAccount} notify={notify} />") && !profilePage.includes("AccountPanel") && !profilePage.includes("chat history") && !about.includes("term: \"Coach\"") && about.includes("Sign-in is optional.") && about.includes("stay in this browser") && !about.includes("No account needed"));
  check("No AI or backend leftovers in copy", ![nutrition, training, formDemo, activityLog, profilePage, about, today, app].some((src) => /AI coach|Ask the coach|Coach's (plate|nudge)|chat history|signed in/i.test(src)));
  check("Vite config is a plain static React app with no API middleware", vite.includes("plugins: [react()]") && !vite.includes("/api/") && !vite.includes("GEMINI") && !vite.includes("PLUNK") && !vite.includes("coachApi"));
  check("Package has no worker or preview-LLM scripts and no wrangler", Object.keys(pkg.scripts).join(",") === "dev,build,lint,preview,verify" && !("wrangler" in pkg.devDependencies) && pkg.scripts.verify === "bun scripts/verify.ts");
  check("Bundle sources contain no AI key shapes", ["src/App.tsx", "src/lib/store.ts", "vite.config.ts", "scripts/verify.ts"].every((f) => !/AIza[0-9A-Za-z_-]{20,}|sk_[A-Za-z0-9]{20,}|re_[A-Za-z0-9]{20,}/.test(readFileSync(f, "utf8").replace(/AIza\[0-9A-Za-z_-\]\{20,\}/g, ""))));
  check("About still describes FORM with real library numbers and the maker's channels", about.includes("${EXERCISES.length} exercises") && about.includes("${FOODS.length} everyday foods") && about.includes("Plan templates for push / pull / legs, upper / lower or full body") && !about.includes("ready-made sessions") && about.includes("LockKeyhole"));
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
  check("Yoga gets its own flows and a pose-only library", training.includes('const YOGA_TEMPLATES = TEMPLATES.filter((t) => t.id.startsWith("yoga-"))') && training.includes("const startFlow = (template: SessionTemplate)") && training.includes("Start flow") && training.includes('{division === "yoga" && (') && training.includes('title={division === "yoga" ? "Yoga poses" : "Exercise library"}'));
  check("The gym library never lists yoga poses as gym moves", training.includes('type GymGroup = "all" | Exclude<ExerciseGroup, "yoga">;') && training.includes('const libraryGroup: "all" | ExerciseGroup = division === "yoga" ? "yoga" : filter;') && training.includes('const libUnit = division === "yoga" ? "poses" : "moves";'));
  check("Games, yoga and other each mount their own activity log", training.includes('{division !== "gym" && (') && training.includes("<ActivityLog") && training.includes("key={division}") && training.includes("division={division}") && /division === "gym" \|\| division === "yoga"\) && \(/.test(training));
  check("Activity log takes a division and filters presets, chips and week totals by it", activityLog.includes("division: ActivityDivision") && activityLog.includes("activitiesForDivision(division)") && activityLog.includes("ACTIVITY_KINDS.filter((k) => seen.includes(k))") && activityLog.includes("activityDivision(a) === division") && activityLog.includes("{kinds.length > 1 && ("));

  const logHtml = (division: "games" | "yoga" | "other") => renderToStaticMarkup(createElement(ConfirmProvider, null, createElement(ActivityLog, { ...api, division })));
  const gamesHtml = logHtml("games");
  const yogaHtml = logHtml("yoga");
  const otherHtml = logHtml("other");
  check("Games log renders games only, with team and racket chips", gamesHtml.includes('aria-label="Games"') && gamesHtml.includes("Football / soccer") && gamesHtml.includes("Badminton, singles") && gamesHtml.includes("Team &amp; field") && gamesHtml.includes("Racket") && gamesHtml.includes("Everything") && !gamesHtml.includes("Walking, brisk") && !gamesHtml.includes("Swimming, laps") && !gamesHtml.includes("<strong>Yoga</strong>"));
  check("Yoga log renders yoga and pilates with no kind chips", yogaHtml.includes("Yoga &amp; pilates") && yogaHtml.includes("<strong>Yoga</strong>") && yogaHtml.includes("<strong>Pilates</strong>") && !yogaHtml.includes("Everything") && !yogaHtml.includes("Football / soccer") && !yogaHtml.includes("Walking, brisk"));
  check("Other activity log renders the rest and leaves games and yoga classes out", otherHtml.includes("Other activity") && otherHtml.includes("Walking, brisk") && otherHtml.includes("Swimming, laps") && otherHtml.includes("Skiing, downhill") && otherHtml.includes("Everything") && otherHtml.includes("Out &amp; about") && !otherHtml.includes("Football / soccer") && !otherHtml.includes("Badminton, singles") && !otherHtml.includes("<strong>Yoga</strong>"));
  check("Division tabs and flow cards are styled, with phone and reduced-motion rules", trainingCss.includes(".division-tabs") && trainingCss.includes(".division-tab.is-active") && trainingCss.includes(".flow-grid") && trainingCss.includes(".flow-card") && /@media \(max-width: 900px\) \{\s*\.division-tabs \{\s*grid-template-columns: repeat\(2/.test(trainingCss) && /@media \(prefers-reduced-motion: reduce\) \{\s*\.division-tab,\s*\.division-tab__icon \{\s*transition: none;/.test(trainingCss));
}

// Sign-in: optional, client-side Google and Apple accounts
{
  const authSrc = readFileSync("src/lib/auth.ts", "utf8");
  const accountCard = readFileSync("src/components/AccountCard.tsx", "utf8");
  const profileSrc = readFileSync("src/pages/Profile.tsx", "utf8");
  const aboutSrc = readFileSync("src/pages/About.tsx", "utf8");
  const readme = readFileSync("README.md", "utf8");

  const none = authConfig({});
  const configured = authConfig({ VITE_GOOGLE_CLIENT_ID: " 123.apps.googleusercontent.com ", VITE_APPLE_SERVICE_ID: "app.form.web ", VITE_APPLE_REDIRECT_URI: " https://form.test/app " });
  check("Sign-in is off until public client ids are configured", none.googleClientId === "" && none.appleServiceId === "" && !googleReady(none) && !appleReady(none) && appleReady({ ...none, appleServiceId: "app.form.web", appleRedirectUri: "" }) === false);
  check("Sign-in config trims the public client ids", configured.googleClientId === "123.apps.googleusercontent.com" && configured.appleServiceId === "app.form.web" && configured.appleRedirectUri === "https://form.test/app" && googleReady(configured) && appleReady(configured));
  check("Apple's return URL defaults to the page URL without the hash or query", (() => {
    const g = globalThis as unknown as { window?: unknown };
    const had = Object.prototype.hasOwnProperty.call(g, "window");
    const prev = g.window;
    try {
      g.window = { location: { origin: "https://form.test", pathname: "/app/", search: "?tab=profile", hash: "#account" } };
      return defaultAppleRedirectUri() === "https://form.test/app/" && appleReady(authConfig({ VITE_APPLE_SERVICE_ID: "app.form.web" }));
    } finally {
      if (had) g.window = prev;
      else delete g.window;
    }
  })());

  const throwsAuth = (fn: () => unknown, code: string) => {
    try { fn(); return false; } catch (e) { return e instanceof AuthError && e.code === code; }
  };
  const rejectsAsync = async (fn: () => Promise<unknown>, code?: string) => {
    try { await fn(); return false; } catch (e) { return e instanceof AuthError && (!code || e.code === code); }
  };

  const gp = googleProfileFrom({ sub: "g-1", email: "Asha@Example.com", email_verified: true, name: "Asha Rao", picture: "https://lh3.googleusercontent.com/a/pic" });
  check("Google profile keeps sub, lowercased email, name and https picture", gp.sub === "g-1" && gp.email === "asha@example.com" && gp.name === "Asha Rao" && gp.picture === "https://lh3.googleusercontent.com/a/pic");
  check("Google profile falls back to given + family name, then the email name", googleProfileFrom({ sub: "g-2", email: "ravi@example.com", given_name: "Ravi", family_name: "Kumar" }).name === "Ravi Kumar" && googleProfileFrom({ sub: "g-3", email: "meera@example.com" }).name === "meera");
  check("Google profile drops insecure or script pictures", googleProfileFrom({ sub: "g-4", email: "x@example.com", picture: "http://insecure.test/p.png" }).picture === undefined && googleProfileFrom({ sub: "g-4", email: "x@example.com", picture: "javascript:alert(1)" }).picture === undefined && googleProfileFrom({ sub: "g-4", email: "x@example.com", picture: "https://lh3.googleusercontent.com/ok" }).picture === "https://lh3.googleusercontent.com/ok");
  check("Google profile rejects a missing id, bad email or unverified address", throwsAuth(() => googleProfileFrom({ email: "a@b.co" }), "failed") && throwsAuth(() => googleProfileFrom({ sub: "g", email: "not-an-email" }), "failed") && throwsAuth(() => googleProfileFrom({ sub: "g", email: "a@b.co", email_verified: false }), "failed") && throwsAuth(() => googleProfileFrom(null), "failed"));

  // Apple's ID token is a JWT signed with Apple's RSA key; sign test tokens with our own keypair.
  const b64url = (data: string | Uint8Array) => Buffer.from(typeof data === "string" ? data : Buffer.from(data)).toString("base64url");
  const rsa = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const exported = await crypto.subtle.exportKey("jwk", rsa.publicKey);
  const publicJwk = { kty: "RSA", n: exported.n, e: exported.e, kid: "test-key-1", alg: "RS256", use: "sig" };
  const stranger = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const signToken = async (header: Record<string, unknown>, payload: Record<string, unknown>, key: CryptoKey = rsa.privateKey) => {
    const head = b64url(JSON.stringify(header));
    const body = b64url(JSON.stringify(payload));
    const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${body}`));
    return `${head}.${body}.${b64url(new Uint8Array(signature))}`;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  const appleClaims = { iss: APPLE_ISSUER, aud: "app.form.web", exp: nowSec + 600, iat: nowSec, sub: "001234.abcdef", email: "Asha@privaterelay.appleid.com", email_verified: "true" };
  const appleHeader = { alg: "RS256", kid: "test-key-1", typ: "JWT" };
  const jwks = async () => new Response(JSON.stringify({ keys: [publicJwk] }), { status: 200, headers: { "content-type": "application/json" } });
  const jwksFetch = jwks as unknown as typeof fetch;
  const goodToken = await signToken(appleHeader, appleClaims);
  const verified = await verifyAppleIdToken(goodToken, "app.form.web", jwksFetch);

  check("Apple ID token: a genuine fresh token verifies against the published key", verified.sub === "001234.abcdef" && verified.email === "Asha@privaterelay.appleid.com" && verified.aud === "app.form.web" && verified.iss === APPLE_ISSUER);
  check("Apple ID token: a token signed with another key is rejected", await rejectsAsync(() => signToken(appleHeader, appleClaims, stranger.privateKey).then((t) => verifyAppleIdToken(t, "app.form.web", jwksFetch)), "invalid"));
  check("Apple ID token: a tampered signature is rejected", await rejectsAsync(() => verifyAppleIdToken(`${goodToken.slice(0, -6)}AAAAAA`, "app.form.web", jwksFetch), "invalid"));
  check("Apple ID token: an unknown key id is rejected", await rejectsAsync(() => signToken({ ...appleHeader, kid: "nope" }, appleClaims).then((t) => verifyAppleIdToken(t, "app.form.web", jwksFetch)), "invalid"));
  check("Apple ID token: a token for another app is rejected", await rejectsAsync(() => signToken(appleHeader, { ...appleClaims, aud: "app.other" }).then((t) => verifyAppleIdToken(t, "app.form.web", jwksFetch)), "invalid"));
  check("Apple ID token: a token from another issuer is rejected", await rejectsAsync(() => signToken(appleHeader, { ...appleClaims, iss: "https://evil.test" }).then((t) => verifyAppleIdToken(t, "app.form.web", jwksFetch)), "invalid"));
  check("Apple ID token: an expired token is rejected", await rejectsAsync(() => signToken(appleHeader, { ...appleClaims, exp: nowSec - 5 }).then((t) => verifyAppleIdToken(t, "app.form.web", jwksFetch)), "invalid"));
  check("Apple ID token: an unsigned (alg none) token is rejected", await rejectsAsync(() => signToken({ alg: "none", kid: "test-key-1" }, appleClaims).then((t) => verifyAppleIdToken(t, "app.form.web", jwksFetch)), "invalid"));
  check("Apple ID token: malformed tokens and a missing account id are rejected", throwsAuth(() => appleClaimsFromToken("not.a.jwt.token", "app.form.web"), "invalid") && throwsAuth(() => appleClaimsFromToken("a.b", "app.form.web"), "invalid") && throwsAuth(() => appleClaimsFromToken(b64url(JSON.stringify(appleHeader)) + "." + b64url(JSON.stringify({ ...appleClaims, sub: "" })) + ".sig", "app.form.web"), "invalid"));
  check("Apple ID token: a failed key lookup is a friendly unavailable error", await rejectsAsync(() => verifyAppleIdToken(goodToken, "app.form.web", (async () => new Response("down", { status: 503 })) as unknown as typeof fetch), "unavailable"));

  const { claims } = appleClaimsFromToken(goodToken, "app.form.web");
  const asha = appleAccountFrom(claims, { name: { firstName: "Asha", lastName: "Rao" } }, 1234);
  const anon = appleAccountFrom(claims, undefined, 1234);
  check("Apple account takes the name from the one-time user payload and keeps the relay email", asha.provider === "apple" && asha.sub === "001234.abcdef" && asha.email === "asha@privaterelay.appleid.com" && asha.name === "Asha Rao" && asha.signedInAt === 1234);
  check("Apple account falls back to the email name when Apple sends no name", anon.name === "asha" && anon.provider === "apple");
  check("Apple account refuses an identity without a usable email", throwsAuth(() => appleAccountFrom({ ...claims, email: undefined }, undefined), "failed") && throwsAuth(() => appleAccountFrom({ ...claims, email: "broken" }, undefined), "failed"));

  check("Both sign-in buttons refuse to start without their public client id", (await rejectsAsync(() => signInWithProvider("google", none), "unconfigured")) && (await rejectsAsync(() => signInWithProvider("apple", none), "unconfigured")));

  const goodAccount = sanitizeAccount({ provider: "google", sub: " g-1 ", email: " Asha@Example.com ", name: " Asha ", picture: "https://lh3.googleusercontent.com/a/x", signedInAt: 1700000000000, extra: "drop" });
  check("Saved accounts keep only the known, well-formed fields", goodAccount?.provider === "google" && goodAccount.sub === "g-1" && goodAccount.email === "asha@example.com" && goodAccount.name === "Asha" && goodAccount.picture === "https://lh3.googleusercontent.com/a/x" && goodAccount.signedInAt === 1700000000000 && !("extra" in (goodAccount as object)));
  check("Saved accounts reject unknown providers, bad emails and script pictures", sanitizeAccount({ provider: "facebook", sub: "x", email: "a@b.co" }) === null && sanitizeAccount({ provider: "apple", sub: "", email: "a@b.co" }) === null && sanitizeAccount({ provider: "apple", sub: "x", email: "nope" }) === null && sanitizeAccount("nope") === null && sanitizeAccount(null) === null && sanitizeAccount({ provider: "apple", sub: "x", email: "a@b.co", picture: "javascript:alert(1)" })?.picture === undefined);
  check("Saved accounts cap long fields", sanitizeAccount({ provider: "apple", sub: "x".repeat(400), email: "a@b.co", name: "n".repeat(200) })?.sub.length === 255 && sanitizeAccount({ provider: "apple", sub: "x", email: "a@b.co", name: "n".repeat(200) })?.name.length === 120);
  check("A signed-in account survives a store round-trip and bad ones are dropped", (() => {
    const kept = normalizeState({ ...emptyState, account: goodAccount } as never);
    const dropped = normalizeState({ ...emptyState, account: { provider: "apple", sub: "x", email: "not-an-email" } } as never);
    return kept.account?.email === "asha@example.com" && kept.account?.provider === "google" && kept.version === 6 && dropped.account === undefined && !("account" in dropped);
  })());

  const card = (account?: AuthAccount) => renderToStaticMarkup(createElement(ConfirmProvider, null, createElement(AccountCard, { account, onChange: () => undefined, notify: () => undefined, config: none })));
  const offHtml = card();
  const onHtml = card(goodAccount ?? undefined);
  check("Signed-out account card offers Google and Apple, disabled until configured", offHtml.includes("Sign in with Google") && offHtml.includes("Sign in with Apple") && (offHtml.match(/disabled=""/g) ?? []).length >= 2 && offHtml.includes("switches on once the Google client ID and Apple service ID are configured") && offHtml.includes("logs stay in this browser") && !offHtml.includes("Sign out"));
  check("Signed-in account card shows who is signed in and offers Sign out", onHtml.includes("Asha") && onHtml.includes("asha@example.com") && onHtml.includes("Signed in with Google") && onHtml.includes("Sign out") && !onHtml.includes("switches on once"));

  check("Sign-in code is browser-only with public VITE_ names and no secrets", authSrc.includes("https://accounts.google.com/gsi/client") && authSrc.includes("https://appleid.apple.com/auth/keys") && authSrc.includes("https://www.googleapis.com/oauth2/v3/userinfo") && !/process\.env|client_secret|clientSecret|PRIVATE KEY|BEGIN [A-Z ]*KEY/.test(authSrc) && !/["'`]\/api\//.test(authSrc) && [...new Set([...authSrc.matchAll(/VITE_[A-Z0-9_]+/g)].map((m) => m[0]))].sort().join(",") === "VITE_APPLE_REDIRECT_URI,VITE_APPLE_SERVICE_ID,VITE_GOOGLE_CLIENT_ID");
  check("Sign-in reads each public id as a literal import.meta.env.VITE_ member so Vite inlines it", ["VITE_GOOGLE_CLIENT_ID", "VITE_APPLE_SERVICE_ID", "VITE_APPLE_REDIRECT_URI"].every((k) => authSrc.includes(`: import.meta.env.${k},`)) && !/const meta = import\.meta/.test(authSrc));
  check("Google popup errors point at popups and authorized origins instead of blaming the user", authSrc.includes("Authorized JavaScript origins for the Google client ID") && authSrc.includes("Allow popups for this site") && readme.includes("Reset secret") && readme.includes("client secret") && !/GOCSPX-|client_secret\s*[:=]/.test(authSrc));
  check("Account card copy says the account only lives in this browser", accountCard.replace(/\s+/g, " ").includes("logs stay in this browser") && accountCard.includes("Sign out of") && accountCard.includes("Your profile and logs stay exactly as they are.") && accountCard.includes("useConfirm()"));
  check("Profile hosts the account card above the preview and About explains sign-in is optional", profileSrc.indexOf("<AccountCard") > 0 && profileSrc.indexOf("<AccountCard") < profileSrc.indexOf('className="preview-card"') && !profileSrc.includes("Reset all data") && !profileSrc.includes("resetOpen") && !profileSrc.includes("danger-card") && aboutSrc.includes("Sign-in is optional.") && aboutSrc.includes("stay in this browser on this device and are never uploaded"));
  check("Profile has no reset-all-data option or confirm modal", !/Reset all data|Reset everything|resetAll|resetOpen|danger-card|emptyState/.test(profileSrc) && !readFileSync("src/styles/profile.css", "utf8").includes("danger-card") && readFileSync("src/styles/profile.css", "utf8").includes(".profile-disclaimer") && profileSrc.includes("Revert"));
  const profileCss = readFileSync("src/styles/profile.css", "utf8");
  check("Profile has no formula card explaining how targets are set", !/How targets are set|formula-card|Under the hood|27% of calories/.test(profileSrc) && !/How targets are set|formula-card|Under the hood/.test(profileCss) && !readFileSync("src/styles/responsive.css", "utf8").includes("formula-card") && profileSrc.includes('className="preview-card"') && profileSrc.includes("Daily calorie target"));
  check("README drops steps and Winter Arc and documents the sign-in setup", !/steps from the distance|Winter Arc season|Winter Arc card|step length and a reset|seven-day intake, Winter Arc|and a reset button|resetting Profile/i.test(readme) && readme.includes("VITE_GOOGLE_CLIENT_ID") && readme.includes("VITE_APPLE_SERVICE_ID") && readme.includes("VITE_APPLE_REDIRECT_URI") && /Authorized JavaScript origin/i.test(readme) && /Services? ID/.test(readme) && /Return URL/i.test(readme) && /four divisions|Gym \/ calisthenics/i.test(readme));
}

// Report
const failed = results.filter((r) => !r.pass);
for (const r of results) {
  console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  — ${r.detail}` : ""}`);
}
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
