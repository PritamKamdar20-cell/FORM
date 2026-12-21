import type { DietType } from "../types";

export const DIET_KEYS: DietType[] = ["nonveg", "veg", "vegan"];

export const DIETS: Record<DietType, { label: string; short: string; note: string }> = {
  nonveg: {
    label: "Non-vegetarian",
    short: "Non-veg",
    note: "Meat, fish, eggs and dairy are all on the table.",
  },
  veg: {
    label: "Vegetarian",
    short: "Veg",
    note: "No meat or fish. Eggs and dairy are fine.",
  },
  vegan: {
    label: "Vegan",
    short: "Vegan",
    note: "No animal products at all — including dairy and eggs.",
  },
};
