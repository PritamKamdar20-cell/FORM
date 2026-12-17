import type { DietItem, DietMeal, DietPlan, DietType, FoodPreset, MealKey } from "../types";
import { dietAllows } from "./diet";

export const FOODS: FoodPreset[] = [
  { id: "roti", name: "Whole-wheat roti", serving: "1 medium", kcal: 120, protein: 3.5, carbs: 22, fat: 2.5, tags: ["Indian", "Carbs"] , diet: "vegan" },
  { id: "rice", name: "Cooked white rice", serving: "1 cup", kcal: 205, protein: 4.3, carbs: 45, fat: 0.4, tags: ["Carbs", "Light"] , diet: "vegan" },
  { id: "brown-rice", name: "Cooked brown rice", serving: "1 cup", kcal: 216, protein: 5, carbs: 45, fat: 1.8, tags: ["Carbs"] , diet: "vegan" },
  { id: "dal", name: "Toor dal", serving: "1 bowl", kcal: 180, protein: 9, carbs: 28, fat: 3, tags: ["Indian", "High protein"] , diet: "vegan" },
  { id: "rajma", name: "Rajma curry", serving: "1 bowl", kcal: 210, protein: 10, carbs: 34, fat: 4, tags: ["Indian", "High protein"] , diet: "vegan" },
  { id: "chole", name: "Chole", serving: "1 bowl", kcal: 240, protein: 11, carbs: 36, fat: 6, tags: ["Indian"] , diet: "vegan" },
  { id: "paneer", name: "Paneer", serving: "100 g", kcal: 265, protein: 18, carbs: 3, fat: 20, tags: ["Indian", "High protein"] , diet: "veg" },
  { id: "paneer-tikka", name: "Paneer tikka", serving: "150 g", kcal: 270, protein: 20, carbs: 8, fat: 18, tags: ["Indian", "High protein"] , diet: "veg" },
  { id: "chicken", name: "Grilled chicken breast", serving: "150 g", kcal: 248, protein: 46.5, carbs: 0, fat: 5.4, tags: ["High protein"] , diet: "nonveg" },
  { id: "chicken-curry", name: "Chicken curry", serving: "1 bowl", kcal: 290, protein: 25, carbs: 9, fat: 17, tags: ["Indian", "High protein"] , diet: "nonveg" },
  { id: "egg", name: "Whole egg", serving: "1 large", kcal: 72, protein: 6.3, carbs: 0.4, fat: 5, tags: ["High protein", "Breakfast"] , diet: "veg" },
  { id: "egg-white", name: "Egg whites", serving: "3 whites", kcal: 51, protein: 10.8, carbs: 0.7, fat: 0.2, tags: ["High protein"] , diet: "veg" },
  { id: "greek-yogurt", name: "Greek yogurt", serving: "150 g", kcal: 130, protein: 15, carbs: 6, fat: 4, tags: ["High protein", "Breakfast"] , diet: "veg" },
  { id: "curd", name: "Curd", serving: "150 g", kcal: 90, protein: 5, carbs: 7, fat: 4.5, tags: ["Indian", "Light"] , diet: "veg" },
  { id: "milk", name: "Toned milk", serving: "200 ml", kcal: 116, protein: 6.4, carbs: 9.6, fat: 5.6, tags: ["Breakfast"] , diet: "veg" },
  { id: "oats", name: "Rolled oats", serving: "50 g dry", kcal: 190, protein: 6.5, carbs: 33, fat: 3.5, tags: ["Breakfast", "Carbs"] , diet: "vegan" },
  { id: "muesli", name: "Muesli", serving: "50 g", kcal: 190, protein: 5, carbs: 32, fat: 5, tags: ["Breakfast"] , diet: "veg" },
  { id: "banana", name: "Banana", serving: "1 medium", kcal: 105, protein: 1.3, carbs: 27, fat: 0.4, tags: ["Fruit"] , diet: "vegan" },
  { id: "apple", name: "Apple", serving: "1 medium", kcal: 95, protein: 0.5, carbs: 25, fat: 0.3, tags: ["Fruit", "Light"] , diet: "vegan" },
  { id: "idli", name: "Idli", serving: "2 pieces", kcal: 116, protein: 4, carbs: 24, fat: 0.6, tags: ["Indian", "Breakfast"] , diet: "vegan" },
  { id: "dosa", name: "Plain dosa", serving: "1 medium", kcal: 133, protein: 3.9, carbs: 18, fat: 4.5, tags: ["Indian", "Breakfast"] , diet: "veg" },
  { id: "poha", name: "Poha", serving: "1 bowl", kcal: 250, protein: 4, carbs: 45, fat: 7, tags: ["Indian", "Breakfast"] , diet: "vegan" },
  { id: "upma", name: "Upma", serving: "1 bowl", kcal: 210, protein: 5, carbs: 35, fat: 6, tags: ["Indian", "Breakfast"] , diet: "veg" },
  { id: "biryani", name: "Chicken biryani", serving: "1 plate", kcal: 480, protein: 22, carbs: 58, fat: 18, tags: ["Indian"] , diet: "nonveg" },
  { id: "shake", name: "Whey protein shake", serving: "1 scoop", kcal: 120, protein: 24, carbs: 3, fat: 1.5, tags: ["High protein"] , diet: "veg" },
  { id: "peanut-butter", name: "Peanut butter", serving: "1 tbsp", kcal: 95, protein: 4, carbs: 3.5, fat: 8, tags: ["Snack"] , diet: "vegan" },
  { id: "almonds", name: "Almonds", serving: "10 nuts", kcal: 70, protein: 2.5, carbs: 2.5, fat: 6, tags: ["Snack", "Light"] , diet: "vegan" },
  { id: "tofu", name: "Firm tofu", serving: "150 g", kcal: 120, protein: 13, carbs: 3, fat: 7, tags: ["High protein"] , diet: "vegan" },
  { id: "sweet-potato", name: "Sweet potato", serving: "150 g", kcal: 135, protein: 2.5, carbs: 31, fat: 0.2, tags: ["Carbs"] , diet: "vegan" },
  { id: "salad", name: "Mixed salad", serving: "1 bowl", kcal: 60, protein: 2, carbs: 8, fat: 2, tags: ["Light", "Indian"] , diet: "vegan" },
  { id: "pizza", name: "Pizza slice", serving: "1 slice", kcal: 285, protein: 12, carbs: 36, fat: 10, tags: ["Treat"] , diet: "veg" },
  { id: "burger", name: "Veg burger", serving: "1 burger", kcal: 420, protein: 12, carbs: 50, fat: 19, tags: ["Treat"] , diet: "veg" },
  { id: "fries", name: "French fries", serving: "100 g", kcal: 312, protein: 3.4, carbs: 41, fat: 15, tags: ["Treat"] , diet: "vegan" },
  { id: "coffee", name: "Coffee with milk", serving: "1 cup", kcal: 60, protein: 3, carbs: 6, fat: 2, tags: ["Drink"] , diet: "veg" },
  { id: "green-tea", name: "Green tea", serving: "1 cup", kcal: 2, protein: 0, carbs: 0, fat: 0, tags: ["Drink", "Light"] , diet: "vegan" },
  { id: "protein-bar", name: "Protein bar", serving: "1 bar", kcal: 200, protein: 20, carbs: 20, fat: 6, tags: ["Snack", "High protein"] , diet: "veg" },
  { id: "soya", name: "Soya chunk curry", serving: "1 bowl", kcal: 230, protein: 20, carbs: 18, fat: 9, tags: ["Indian", "High protein"] , diet: "vegan" },
  { id: "salmon", name: "Salmon fillet", serving: "150 g", kcal: 312, protein: 34, carbs: 0, fat: 19, tags: ["High protein"] , diet: "nonveg" },
  { id: "quinoa", name: "Cooked quinoa", serving: "1 cup", kcal: 222, protein: 8, carbs: 39, fat: 3.6, tags: ["Carbs"] , diet: "vegan" },
  { id: "butter", name: "Butter", serving: "1 tsp", kcal: 34, protein: 0, carbs: 0, fat: 3.8, tags: ["Extra"] , diet: "veg" },
];

export const FOOD_FILTERS = ["All", "Indian", "High protein", "Light", "Breakfast", "Snack"];

const base = (name: string, amount: string, kcal: number, protein: number, carbs: number, fat: number): DietItem => ({
  name,
  amount,
  kcal,
  protein,
  carbs,
  fat,
});

const meal = (key: MealKey, label: string, items: DietItem[]): DietMeal => ({ key, label, items });

const plan = (id: string, title: string, blurb: string, diet: DietType, meals: DietMeal[]): DietPlan => {
  const totals = meals
    .flatMap((m) => m.items)
    .reduce(
      (acc, item) => ({
        kcal: acc.kcal + item.kcal,
        protein: acc.protein + item.protein,
        carbs: acc.carbs + item.carbs,
        fat: acc.fat + item.fat,
      }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0 },
    );
  return { id, title, blurb, diet, meals, totals };
};

export const DIET_PLANS: DietPlan[] = [
  plan("home", "The home kitchen", "Familiar Indian meals, portioned to a moderate deficit.", "nonveg", [
    meal("breakfast", "Breakfast", [
      base("Masala oats + milk", "60 g oats, 200 ml milk", 320, 12, 48, 8),
      base("Boiled eggs", "2 eggs", 144, 12.6, 0.8, 10),
      base("Banana", "1 medium", 105, 1.3, 27, 0.4),
    ]),
    meal("lunch", "Lunch", [
      base("Roti", "2 medium", 240, 7, 44, 5),
      base("Toor dal", "1 bowl", 180, 9, 28, 3),
      base("Curd + salad", "150 g + 1 bowl", 150, 7, 15, 6.5),
    ]),
    meal("dinner", "Dinner", [
      base("Grilled chicken or paneer tikka", "150 g", 260, 36, 6, 12),
      base("Rice or 2 roti", "1 cup / 2 roti", 225, 11, 46, 3),
      base("Mixed vegetables", "1 bowl", 90, 4, 12, 3),
    ]),
    meal("snack", "Snack", [
      base("Whey shake", "1 scoop", 120, 24, 3, 1.5),
      base("Almonds", "10 nuts", 70, 2.5, 2.5, 6),
    ]),
  ]),
  plan("protein", "High protein, low fuss", "Simple plates for strength days and busy weekdays.", "nonveg", [
    meal("breakfast", "Breakfast", [
      base("Greek yogurt bowl", "200 g + banana", 245, 21, 30, 4.5),
      base("Scrambled eggs", "3 eggs", 216, 18.9, 1.2, 15),
    ]),
    meal("lunch", "Lunch", [
      base("Chicken rice bowl", "150 g chicken + 1 cup rice", 453, 51, 45, 5.8),
      base("Salad with olive oil", "1 bowl", 90, 2, 8, 6),
    ]),
    meal("dinner", "Dinner", [
      base("Salmon or tofu", "150 g", 312, 34, 0, 19),
      base("Sweet potato", "200 g", 180, 3.3, 41, 0.3),
      base("Steamed greens", "1 bowl", 55, 3, 7, 1),
    ]),
    meal("snack", "Snack", [
      base("Protein shake", "1 scoop", 120, 24, 3, 1.5),
      base("Apple + peanut butter", "1 apple, 1 tbsp", 190, 4.5, 28.5, 8.3),
    ]),
  ]),
  plan("lean", "Light & lean", "Higher volume, lower calorie — built for a steady cut.", "nonveg", [
    meal("breakfast", "Breakfast", [
      base("Egg-white omelette", "4 whites + 1 egg", 140, 17, 1.5, 6),
      base("Poha with peas", "1 bowl", 250, 6, 44, 7),
      base("Green tea", "1 cup", 2, 0, 0, 0),
    ]),
    meal("lunch", "Lunch", [
      base("Rajma + roti", "1 bowl + 2 roti", 450, 17, 78, 9),
      base("Cucumber salad", "1 bowl", 40, 1.5, 6, 0.5),
    ]),
    meal("dinner", "Dinner", [
      base("Grilled chicken", "150 g", 248, 46.5, 0, 5.4),
      base("Quinoa", "1 cup", 222, 8, 39, 3.6),
      base("Sautéed vegetables", "1 bowl", 80, 3, 9, 3),
    ]),
    meal("snack", "Snack", [
      base("Greek yogurt", "150 g", 130, 15, 6, 4),
      base("Apple", "1 medium", 95, 0.5, 25, 0.3),
    ]),
  ]),
  plan("bulk", "Build & bulk", "A fuel-forward day that still keeps protein high.", "nonveg", [
    meal("breakfast", "Breakfast", [
      base("Oats with milk + peanut butter", "80 g, 250 ml, 1 tbsp", 425, 18, 61, 12),
      base("Whole eggs", "3 eggs", 216, 18.9, 1.2, 15),
    ]),
    meal("lunch", "Lunch", [
      base("Chicken biryani", "1 plate", 480, 22, 58, 18),
      base("Curd", "150 g", 90, 5, 7, 4.5),
    ]),
    meal("dinner", "Dinner", [
      base("Chicken curry", "1 bowl", 290, 25, 9, 17),
      base("Rice", "1.5 cups", 308, 6.5, 67.5, 0.6),
      base("Mixed vegetables", "1 bowl", 90, 4, 12, 3),
    ]),
    meal("snack", "Snack", [
      base("Protein shake with milk", "1 scoop, 200 ml", 236, 30.4, 12.6, 7.1),
      base("Banana + almonds", "1 banana, 10 nuts", 175, 3.8, 29.5, 6.4),
    ]),
  ]),
  plan("veg", "Vegetarian staples", "Dal, paneer and curd — familiar plates with no meat or fish.", "veg", [
    meal("breakfast", "Breakfast", [
      base("Paneer bhurji", "150 g paneer", 300, 27, 6, 20),
      base("Roti", "2 medium", 240, 7, 44, 5),
      base("Milk", "200 ml", 120, 6.6, 10, 6.5),
    ]),
    meal("lunch", "Lunch", [
      base("Toor dal", "1 bowl", 180, 9, 28, 3),
      base("Rice", "1 cup", 205, 4.3, 45, 0.4),
      base("Curd", "150 g", 90, 5, 7, 4.5),
      base("Cucumber salad", "1 bowl", 60, 2, 8, 2),
    ]),
    meal("dinner", "Dinner", [
      base("Paneer tikka", "150 g", 270, 20, 8, 18),
      base("Roti", "2 medium", 240, 7, 44, 5),
      base("Mixed vegetables", "1 bowl", 90, 4, 12, 3),
    ]),
    meal("snack", "Snack", [
      base("Whey shake", "1 scoop", 120, 24, 3, 1.5),
      base("Banana", "1 medium", 105, 1.3, 27, 0.4),
    ]),
  ]),
  plan("vegan", "Plant-powered", "Tofu, chana and soy — no dairy, no eggs, still high in protein.", "vegan", [
    meal("breakfast", "Breakfast", [
      base("Tofu scramble", "200 g tofu", 290, 24, 8, 20),
      base("Oats with soy milk", "60 g oats, 200 ml soy", 300, 14, 42, 9),
    ]),
    meal("lunch", "Lunch", [
      base("Chana curry", "1 bowl", 240, 11, 36, 6),
      base("Rice", "1 cup", 205, 4.3, 45, 0.4),
      base("Cucumber salad", "1 bowl", 60, 2, 8, 2),
    ]),
    meal("dinner", "Dinner", [
      base("Tofu tikka", "200 g", 270, 22, 8, 18),
      base("Roti", "2 medium", 240, 7, 44, 5),
      base("Mixed vegetables", "1 bowl", 90, 4, 12, 3),
    ]),
    meal("snack", "Snack", [
      base("Peanut butter toast", "2 slices + 1 tbsp", 255, 9.5, 33, 10),
      base("Orange", "1 medium", 60, 1.2, 15, 0.2),
    ]),
  ]),
];


/** Foods used to close the gap between a template day and the user's real target. */
const TOP_UP_IDS: Record<DietType, string[]> = {
  nonveg: ["rice", "oats", "roti", "milk", "banana", "shake", "curd", "almonds", "egg", "peanut-butter", "paneer", "sweet-potato"],
  veg: ["rice", "oats", "roti", "milk", "banana", "shake", "curd", "almonds", "peanut-butter", "paneer", "sweet-potato"],
  vegan: ["rice", "oats", "roti", "banana", "almonds", "peanut-butter", "sweet-potato"],
};

export interface PlanAddOn {
  item: DietItem;
  count: number;
}

export interface PlanFit {
  kind: "add" | "trim" | "fit";
  addOns: PlanAddOn[];
  trimFactor: number;
  finalKcal: number;
  finalProtein: number;
  deltaKcal: number;
}

/**
 * A fixed template cannot fit every calorie target. Surplus is closed with concrete
 * top-up foods; a deficit is expressed as a portion multiplier, never a silent gap.
 */
export function fitPlan(plan: DietPlan, target: number): PlanFit {
  const gap = target - plan.totals.kcal;
  const base: PlanFit = {
    kind: "fit",
    addOns: [],
    trimFactor: 1,
    finalKcal: plan.totals.kcal,
    finalProtein: plan.totals.protein,
    deltaKcal: Math.round(gap),
  };

  if (Math.abs(gap) <= 120) return base;

  if (gap < 0) {
    const factor = Math.max(0.5, Math.round((target / plan.totals.kcal) * 100) / 100);
    return {
      ...base,
      kind: "trim",
      trimFactor: factor,
      finalKcal: Math.round(plan.totals.kcal * factor),
      finalProtein: Math.round(plan.totals.protein * factor),
      deltaKcal: Math.round(plan.totals.kcal * factor - target),
    };
  }

  const pool = TOP_UP_IDS[plan.diet ?? "nonveg"]
    .map((id) => FOODS.find((f) => f.id === id))
    .filter((f): f is FoodPreset => Boolean(f));
  const picks = new Map<string, PlanAddOn>();
  let remaining = gap;
  let guard = 0;

  while (remaining > 70 && guard < 20) {
    guard += 1;
    const eligible = pool.filter((f) => f.kcal > 40 && f.kcal <= remaining + 30);
    const unused = eligible.filter((f) => !picks.has(f.id));
    const pick = unused.length
      ? unused.reduce((best, f) => (f.kcal > best.kcal ? f : best), unused[0])
      : eligible.length
        ? eligible.reduce((best, f) => (f.kcal > best.kcal ? f : best), eligible[0])
        : pool.filter((f) => !picks.has(f.id)).sort((a, b) => a.kcal - b.kcal)[0] ?? pool[0];
    if (!pick) break;
    const existing = picks.get(pick.id);
    if (existing) existing.count += 1;
    else picks.set(pick.id, {
      item: {
        name: pick.name,
        amount: pick.serving,
        kcal: pick.kcal,
        protein: pick.protein,
        carbs: pick.carbs,
        fat: pick.fat,
      },
      count: 1,
    });
    remaining -= pick.kcal;
  }

  const addOns = [...picks.values()];
  const addedKcal = addOns.reduce((sum, a) => sum + a.item.kcal * a.count, 0);
  const addedProtein = addOns.reduce((sum, a) => sum + a.item.protein * a.count, 0);
  return {
    ...base,
    kind: "add",
    addOns,
    finalKcal: plan.totals.kcal + addedKcal,
    finalProtein: Math.round(plan.totals.protein + addedProtein),
    deltaKcal: plan.totals.kcal + addedKcal - target,
  };
}

/** Plans this diet can actually eat, closest first. */
export function dietPlans(diet: DietType = "nonveg"): DietPlan[] {
  return DIET_PLANS.filter((p) => dietAllows(diet, p.diet));
}

export function pickDietPlan(targetKcal: number, goal: string, diet: DietType = "nonveg"): DietPlan {
  // Closest calories wins; the goal only breaks near-ties towards a fitting style.
  const byGoal = goal === "gain" ? ["bulk", "protein", "veg", "vegan"] : goal === "lose" ? ["lean", "home", "veg", "vegan"] : ["home", "protein", "veg", "vegan"];
  const rank = (plan: DietPlan) => {
    const i = byGoal.indexOf(plan.id);
    return i === -1 ? byGoal.length : i;
  };
  const allowed = dietPlans(diet);
  const pool = [...allowed].sort((a, b) => {
    const gap = Math.abs(a.totals.kcal - targetKcal) - Math.abs(b.totals.kcal - targetKcal);
    return Math.abs(gap) > 120 ? gap : rank(a) - rank(b);
  });
  return pool[0] ?? allowed[0] ?? DIET_PLANS[0];
}

export const COACH_CHIPS = [
  "How am I doing today?",
  "Why this calorie target?",
  "Build me a meal plan",
  "Suggest today's workout",
  "How much protein do I need?",
  "How do I hit my water goal?",
];
