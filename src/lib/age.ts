/**
 * Date of birth is stored; age is always derived.
 * That way the number ticks over on its own every birthday and never goes stale
 * in saved data or on another device.
 */

const DAY = 86_400_000;

export function todayISO(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function parseBirthDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  if (Number.isNaN(date.getTime())) return null;
  if (date.getFullYear() !== Number(y) || date.getMonth() !== Number(m) - 1 || date.getDate() !== Number(d)) return null;
  return date;
}

/** Whole years lived today. */
export function ageOn(birthDate: string | null | undefined, now = new Date()): number {
  const born = parseBirthDate(birthDate);
  if (!born) return 0;
  let age = now.getFullYear() - born.getFullYear();
  const beforeBirthday =
    now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate());
  if (beforeBirthday) age -= 1;
  return Math.max(0, age);
}

/** A mid-year date for a known age, used when migrating old profiles that only stored a number. */
export function birthDateFromAge(age: number, now = new Date()): string {
  const years = Math.max(1, Math.round(age));
  return todayISO(new Date(now.getFullYear() - years, now.getMonth(), now.getDate()));
}

/** Reads the derived age from a profile, tolerating older saved shapes. */
export function ageOf(profile: { birthDate?: string | null; age?: number } | null | undefined): number {
  if (!profile) return 30;
  const derived = ageOn(profile.birthDate);
  if (derived > 0) return derived;
  return typeof profile.age === "number" && Number.isFinite(profile.age) ? profile.age : 30;
}

export function birthdayInfo(birthDate: string | null | undefined, now = new Date()): { isToday: boolean; days: number; age: number } {
  const born = parseBirthDate(birthDate);
  if (!born) return { isToday: false, days: 0, age: 0 };
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  let next = new Date(now.getFullYear(), born.getMonth(), born.getDate());
  if (next < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    next = new Date(now.getFullYear() + 1, born.getMonth(), born.getDate());
  }
  const isToday = next.getTime() === new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = isToday ? 0 : Math.ceil((next.getTime() - tomorrow.getTime()) / DAY) + 1;
  return { isToday, days, age: ageOn(birthDate, now) };
}

export function prettyBirthDate(birthDate: string | null | undefined): string {
  const date = parseBirthDate(birthDate);
  if (!date) return "not set";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

/** Human hint under the date field: current age, or how long until it changes. */
export function ageHint(birthDate: string | null | undefined, now = new Date()): string {
  const born = parseBirthDate(birthDate);
  if (!born) return "Pick the day you were born — age is calculated from it.";
  const age = ageOn(birthDate, now);
  if (age < 13) return "FORM is built for ages 13 and up.";
  if (age > 100) return "Check the year — that looks too old.";
  const { isToday, days } = birthdayInfo(birthDate, now);
  if (isToday) return `${age} today. Happy birthday — your targets just updated.`;
  return `${age} years old · turns ${age + 1} in ${days} day${days === 1 ? "" : "s"}.`;
}
