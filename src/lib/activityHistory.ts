import type { ActivityDivision, ActivityEntry } from "../types";
import { prettyDateKey } from "./calc";

/**
 * Pure helpers for the games / yoga / other-activity history (see
 * `components/ActivityHistory.tsx`). Entries are `state.activities`, the same
 * list the Today panel and the weekly totals read; nothing is ever trimmed.
 */

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export type ActivityMonthGroup = {
  key: string;
  label: string;
  entries: ActivityEntry[];
  minutes: number;
  kcal: number;
};

export const ACTIVITY_HISTORY_TITLE: Record<ActivityDivision, string> = {
  games: "Games history",
  yoga: "Yoga & pilates history",
  other: "Other activity history",
};

/** What the dialog says when a division has nothing logged yet. */
export const ACTIVITY_HISTORY_EMPTY: Record<ActivityDivision, string> = {
  games: "Games you log stay here for good — matches, practice and shootarounds, oldest kept alongside the newest.",
  yoga: "Yoga classes, pilates and any time on the mat you log stay here for good.",
  other: "Walks, runs, swims, rides, winter days and classes you log stay here for good.",
};

/** "2026-12" for a readable date, "earlier" for anything without one. */
export function activityMonthKey(date: string): string {
  return /^\d{4}-\d{2}/.test(date) ? date.slice(0, 7) : "earlier";
}

/** "2026-12" → "December 2026"; anything else → "Earlier". */
export function activityMonthLabel(key: string): string {
  if (key === "earlier") return "Earlier";
  const [year, month] = key.split("-").map(Number);
  const name = MONTH_NAMES[(month || 1) - 1] ?? "";
  return name ? `${name} ${year}` : "Earlier";
}

/** "2026-12-31" → "Thu 31 Dec 2026"; the year stays on so old entries never pass for this year's. */
export function activityDateText(date: string): string {
  return `${prettyDateKey(date)} ${date.slice(0, 4)}`;
}

/** Newest day first; entries from the same day keep the order they were logged in, newest first. */
export function sortActivities(entries: ActivityEntry[]): ActivityEntry[] {
  return [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

/** Newest first, grouped by month so a long history stays easy to scan. */
export function groupActivitiesByMonth(entries: ActivityEntry[]): ActivityMonthGroup[] {
  const groups: ActivityMonthGroup[] = [];
  for (const a of sortActivities(entries)) {
    const key = activityMonthKey(a.date);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, label: activityMonthLabel(key), entries: [], minutes: 0, kcal: 0 };
      groups.push(group);
    }
    group.entries.push(a);
    group.minutes += a.minutes;
    group.kcal += a.kcal;
  }
  return groups;
}
