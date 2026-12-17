import type { AppState, Profile } from "../types";
import {
  bmi,
  bmiBand,
  bmr,
  calorieTarget,
  dayKey,
  formatHeight,
  formatWeight,
  healthyWeightRange,
  macros,
  sumFood,
  tdee,
  waterTarget,
} from "./calc";
import { DIET_PLANS, fitPlan, pickDietPlan } from "../data/foods";
import { DIETS, dietAllows } from "../data/diet";
import { suggestTemplate, sessionPreview } from "../data/exercises";

const firstName = (name: string) => (name.trim().split(/\s+/)[0] || "friend");

function dietText(profile: Profile, planId?: string) {
  const chosen = planId ? DIET_PLANS.find((p) => p.id === planId) : undefined;
  const plan = chosen && dietAllows(profile.diet, chosen.diet)
    ? chosen
    : pickDietPlan(calorieTarget(profile), profile.goal, profile.diet);
  const target = calorieTarget(profile);
  const fit = fitPlan(plan, target);
  const fitLine =
    fit.kind === "fit"
      ? `The portions land on your ${target} kcal target.`
      : fit.kind === "add"
        ? `The menu is ${Math.round(target - plan.totals.kcal)} kcal short of your ${target} kcal target. Add ${fit.addOns
            .map((a) => `${a.count > 1 ? `${a.count} × ` : ""}${a.item.name} (${a.item.kcal * a.count} kcal)`)
            .join(", ")}, which lands you at ${fit.finalKcal} kcal and ${fit.finalProtein} g protein.`
        : `Your target is ${target} kcal, below this menu, so serve about ×${fit.trimFactor} of each portion — about ${fit.finalKcal} kcal — and keep the protein portions generous.`;
  const meals = plan.meals
    .map(
      (m) =>
        `• ${m.label} — ${m.items.map((i) => i.name).join(", ")} (${m.items.reduce((s, i) => s + i.kcal, 0)} kcal)`,
    )
    .join("\n");
  return `Here is a ${(DIETS[profile.diet] ?? DIETS.nonveg).short.toLowerCase()} day that fits your numbers, ${firstName(profile.name)}.\n\n${plan.title} — ${plan.totals.kcal} kcal, ${Math.round(plan.totals.protein)} g protein, ${Math.round(plan.totals.carbs)} g carbs, ${Math.round(plan.totals.fat)} g fat.\n\n${meals}\n\n${fitLine} Your target is ${target} kcal. Treat this as a template, not a religion — swap foods with similar macros and keep protein steady.`;
}

export function coachAnswer(question: string, state: AppState, profile: Profile): string {
  const q = question.toLowerCase();
  const name = firstName(profile.name);
  const today = dayKey();
  const todayFood = state.food.filter((f) => f.date === today);
  const totals = sumFood(todayFood);
  const target = calorieTarget(profile);
  const macro = macros(profile);
  const water = state.water[today] ?? 0;
  const waterGoal = waterTarget(profile);
  const bmiValue = bmi(profile.weightKg, profile.heightCm);
  const band = bmiBand(bmiValue);
  const range = healthyWeightRange(profile.heightCm);
  const maintenance = tdee(profile);
  const remaining = target - totals.kcal;
  const todaySession = suggestTemplate(profile, today);
  const sessions = state.workouts.filter((w) => w.date === today);
  const waterLeft = Math.max(0, waterGoal - water);

  const has = (...words: string[]) => words.some((w) => q.includes(w));

  if (has("meal plan", "diet plan", "diet", "meal idea", "what should i eat", "food suggestion", "plan my meals")) {
    return dietText(profile);
  }

  if (has("bmi", "body mass", "healthy weight", "overweight", "underweight")) {
    return `Your BMI is ${bmiValue.toFixed(1)} — ${band.label.toLowerCase()}. ${band.note}\n\nFor your height (${formatHeight(profile.heightCm, profile.units)}), the healthy weight range is about ${formatWeight(range.min, profile.units, 0)} to ${formatWeight(range.max, profile.units, 0)}. You are at ${formatWeight(profile.weightKg, profile.units)}.\n\nBMI is a blunt tool: it does not know muscle from fat. Pair it with how your strength and clothes fit. Your maintenance calories are ${maintenance} kcal/day, with a ${profile.goal === "lose" ? `${maintenance - target} kcal deficit` : profile.goal === "gain" ? `${target - maintenance} kcal surplus` : "neutral balance"}.`;
  }

  if (has("calorie", "tdee", "maintenance", "deficit", "surplus", "target")) {
    return `Your maintenance is ${maintenance} kcal/day (BMR ${bmr(profile)} × ${profile.activity} activity).\n\nFor “${profile.goal === "lose" ? "lose fat" : profile.goal === "gain" ? "build muscle" : "maintain"}” we set ${target} kcal, which is ${profile.goal === "lose" ? "a 400 kcal deficit" : profile.goal === "gain" ? "a 300 kcal surplus" : "no adjustment"}.\n\nToday you have logged ${Math.round(totals.kcal)} kcal, so ${remaining >= 0 ? `${Math.round(remaining)} kcal remain` : `${Math.abs(Math.round(remaining))} kcal over`}.\n\nA deficit of 400 kcal is roughly 0.35–0.4 kg of fat loss per week. Weigh yourself 3–4 mornings a week and judge the two-week trend, not one reading.`;
  }

  if (has("protein", "amino")) {
    return `Aim for ${macro.protein} g protein a day (about ${(macro.protein / profile.weightKg).toFixed(1)} g per kg of bodyweight).\n\nYou have logged ${Math.round(totals.protein)} g, so ${Math.max(0, macro.protein - Math.round(totals.protein))} g to go.\n\nEasy adds: 1 scoop whey (24 g), 150 g chicken (46 g), 200 g Greek yogurt (20 g), 3 eggs (19 g), 150 g paneer (27 g), 1 bowl dal (9 g). Spread it across 3–4 meals rather than one giant hit.\n\n${profile.goal === "lose" ? "On a cut, protein is the lever that keeps muscle while the scale moves." : "On a bulk, keep protein high and let carbs fuel the training."}`;
  }

  if (has("carb", "fat ")) {
    return `Your daily split is ${macro.protein} g protein, ${macro.carbs} g carbs and ${macro.fat} g fat (${target} kcal).\n\nCarbs are your training fuel: put most of them around your session. Fat covers hormones and satiety, so keep it at roughly ${macro.fat} g. Protein is fixed; swap carbs and fat a little and the total barely moves.\n\nToday: ${Math.round(totals.protein)} P / ${Math.round(totals.carbs)} C / ${Math.round(totals.fat)} F.`;
  }

  if (has("water", "hydrat", "drink")) {
    return `Your target is ${(waterGoal / 1000).toFixed(1)} L (${waterGoal} ml) based on your weight and activity.\n\nYou have ${water} ml logged — ${waterLeft > 0 ? `${waterLeft} ml to go` : "goal hit, well done"}. That is about ${Math.ceil(waterLeft / 250)} more glasses.\n\nPractical rhythm: 500 ml on waking, 500 ml with each main meal, and 500 ml around training. Pale-straw urine is the simplest check. Coffee and tea count toward fluid; very sweaty sessions need an extra 500 ml and a pinch of salt with food.`;
  }

  if (has("workout", "exercise", "train", "gym", "session", "lift")) {
    const list = sessionPreview(todaySession)
      .slice(0, 4)
      .map((e) => `• ${e.name} — ${e.sets} × ${e.reps}`)
      .join("\n");
    return `Today’s suggestion is “${todaySession.title}” (${todaySession.focus.toLowerCase()}, ${todaySession.minutes} min, ${todaySession.rest}s rest).\n\n${list}\n\n${profile.goal === "lose" ? "Keep rest short and finish with 10 minutes of easy cardio. Strength training is what protects muscle in a deficit." : profile.goal === "gain" ? "Add a little weight when you clear the top of the rep range with clean form. Leave 1–2 reps in reserve on most sets." : "Push the first two exercises, then keep the rest controlled. Consistency beats hero sets."}\n\n${sessions.length ? "You already logged a session today — recovery is part of the plan." : "Open Training and hit “Start session” to log it set by set."}`;
  }

  if (has("lose weight", "fat loss", "cut", "weight loss", "slim")) {
    return `You are set to a ${maintenance - target} kcal daily deficit. Expect roughly ${(((maintenance - target) * 7) / 7700).toFixed(1)} kg per week if your logging is honest.\n\nThree levers matter more than willpower:\n• ${macro.protein} g protein daily\n• ${Math.max(6000, Math.round(profile.weightKg * 90))} steps and 2–4 strength sessions a week\n• 7–8 hours of sleep\n\n${bmiValue >= 25 ? `At ${bmiValue.toFixed(1)} BMI, a 0.5–0.8 kg/week loss is realistic.` : "You are already in a healthy BMI range — aim for recomposition and performance rather than a fast scale drop."} Weigh weekly, not hourly.`;
  }

  if (has("gain", "bulk", "muscle", "size")) {
    return `For muscle, your target is ${target} kcal — a 300 kcal surplus over your ${maintenance} kcal maintenance. That supports about 0.15–0.25 kg per week without too much fat.\n\nProtein stays at ${macro.protein} g. Put carbs around training and add 2–4 hard sets per muscle over the week. Progress a load or a rep every week or two.\n\nA 0.3 kg weekly gain is plenty; faster usually means extra fat.`;
  }

  if (has("motivat", "tired", "lazy", "give up", "stuck", "failed")) {
    return `${name}, motivation is a mood; the plan is the system. Do the smallest honest version today: one glass of water, one 10-minute walk, one set of squats.\n\nYou do not need a perfect day. You need ${profile.goal === "lose" ? "a deficit you can repeat" : "a week you can repeat"}. Log what actually happened, then move to the next meal.\n\nYour numbers so far today: ${Math.round(totals.kcal)} / ${target} kcal and ${water} / ${waterGoal} ml water. That is not failure — that is information.`;
  }

  if (has("bmi today", "how am i doing", "today", "summary", "progress", "status")) {
    const pct = Math.round((totals.kcal / target) * 100);
    return `Here is your snapshot, ${name}.\n\n• Calories: ${Math.round(totals.kcal)} / ${target} kcal (${pct}%)${pct > 110 ? " — slightly over, keep the next meal lean" : pct < 50 ? " — plenty of room left" : " — right on pace"}\n• Protein: ${Math.round(totals.protein)} / ${macro.protein} g\n• Water: ${water} / ${waterGoal} ml\n• BMI ${bmiValue.toFixed(1)} (${band.label})\n• Training: ${sessions.length ? "session logged" : `“${todaySession.title}” is queued`}\n\n${remaining > 0 ? `One useful next step: log a meal with ${Math.min(remaining, 500)} kcal and 30 g+ protein.` : "One useful next step: a 15-minute walk and water, then dinner built around protein and vegetables."}`;
  }

  if (has("sleep", "sore", "pain", "injur", "rest")) {
    return `Sleep and recovery are training inputs. Aim for 7–9 hours, keep hard sessions 48 hours apart for the same muscle group, and take a full rest day if motivation and grip strength both fall.\n\nSharp, one-sided pain is a stop sign — get it checked by a professional. Muscle soreness that eases with warm-up is usually fine.\n\nToday’s plan is ${todaySession.title}; a mobility reset is a legitimate session too.`;
  }

  if (has("hello", "hi ", "hey", "who are you", "help")) {
    return `I’m the FORM coach, ${name}. I read the numbers you log in this browser and answer with your own targets — no account, no cloud.\n\nAsk me about calories, protein, water, BMI, today’s workout or a meal plan. Try “Build me a meal plan” or “How am I doing today?”`;
  }

  return `I can work with that. Here is the context I have for you, ${name}: ${target} kcal target, ${macro.protein} g protein, ${(waterGoal / 1000).toFixed(1)} L water, and a ${bmiValue.toFixed(1)} BMI.\n\nAsk me to:\n• explain your calorie target or BMI\n• build a day of meals around your macros\n• suggest today’s workout\n• check your water and protein\n\nI answer from your logged data only — I am not a medical service. For clinical advice, speak to a doctor or registered dietitian.`;
}
