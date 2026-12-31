import type { FoodEntry, MealKey } from "../types";

/**
 * Client side of food recognition from a photo. The browser shrinks the
 * picture to a small JPEG (at most 1024 px on the long side), posts it to
 * `/api/food-photo` with the Clerk session token, and turns the Worker's
 * estimates into editable rows that can be added to the food log. No Gemini
 * key ever reaches this code — it lives only in Worker secrets — and the photo
 * is sent only to the Worker and Gemini, never kept by FORM.
 */

export const FOOD_PHOTO_API = "/api/food-photo";
/** Longest side of the JPEG the browser sends; bigger photos are scaled down. */
export const FOOD_PHOTO_MAX_SIDE = 1024;
/** JPEG qualities tried in order until the data URL fits. */
export const FOOD_PHOTO_QUALITIES = [0.82, 0.68, 0.55] as const;
/** Longest image data URL sent (characters); the Worker accepts the same. */
export const FOOD_PHOTO_DATA_URL_MAX = 2_000_000;
/** Largest photo accepted from the device before shrinking (bytes). */
export const FOOD_PHOTO_INPUT_MAX = 20 * 1024 * 1024;
/** Longest optional note about the photo. */
export const FOOD_PHOTO_NOTE_MAX = 120;
/** Most items kept from one photo (matches the Worker). */
export const FOOD_PHOTO_ITEMS_MAX = 12;
export const FOOD_PHOTO_QTY_MIN = 0.5;
export const FOOD_PHOTO_QTY_MAX = 10;

/** One food estimated from a photo, for the serving described in `serving`. */
export interface FoodPhotoItem {
  name: string;
  serving: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** One editable row in the review list: numbers stay as typed text until added. */
export interface FoodPhotoDraft {
  key: string;
  include: boolean;
  name: string;
  serving: string;
  qty: number;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
}

export const FOOD_PHOTO_BAD_TYPE = "Use a JPEG, PNG or WebP photo.";
export const FOOD_PHOTO_TOO_BIG = "That photo is too large. Pick a smaller one, or take a new photo with the camera.";
export const FOOD_PHOTO_CANNOT_READ = "That image couldn't be opened. Pick a JPEG, PNG or WebP photo and try again.";

export const FOOD_PHOTO_UNAVAILABLE_TEXT =
  "Food photo recognition runs on the FORM Worker, and that API isn't answering here. In a local preview, open the published site or start the Worker with `bun run dev:worker`. On the published site, check the Worker deploy and that GEMINI_API_KEY is set in its secrets.";

const ERROR_COPY: Record<string, string> = {
  bad_request: "That photo couldn't be sent. Pick it again and retry.",
  unauthorized: "Your sign-in needs a refresh. Sign in again from Profile, then try the photo again.",
  rate_limited: "You've sent a lot of photos in a short time. Try again in a few minutes, or add the food by hand.",
  missing_key:
    "Food photo recognition isn't set up on the server yet: add the GEMINI_API_KEY secret in the Worker settings and redeploy.",
  invalid_key: "Google rejected the Gemini API key on the server. Replace GEMINI_API_KEY in the Worker secrets and redeploy.",
  quota: "Food photo recognition is over its Gemini quota right now. Try again later, or add the food by hand.",
  blocked: "That photo couldn't be read. Try a different photo, or add the food by hand.",
  no_food: "No food was recognized in that photo. Try a closer, well-lit shot with the plate in frame, or add it by hand.",
  timeout: "Reading that photo took too long. Try again.",
  offline: "Couldn't reach photo recognition. Check your connection and try again.",
  upstream: "Photo recognition is unreachable right now. Try again in a moment.",
};

/** Friendly copy for a Worker error code; an unknown code uses the server's message or the generic fallback. */
export function foodPhotoErrorText(code: string, fallback?: string): string {
  return ERROR_COPY[code] ?? fallback ?? ERROR_COPY.upstream;
}

const photoLine = (v: unknown, max: number): string =>
  // eslint-disable-next-line no-control-regex
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "";

const clampNum = (v: unknown, min: number, max: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
  if (!Number.isFinite(n)) return 0;
  return Math.min(max, Math.max(min, n));
};
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Cleans items from the Worker (or a cached reply): short names, real portions, 1–3000 kcal, at most 12 items. */
export function sanitizeFoodPhotoItems(raw: unknown): FoodPhotoItem[] {
  if (!Array.isArray(raw)) return [];
  const out: FoodPhotoItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const v = item as Record<string, unknown>;
    const name = photoLine(v.name, 60);
    if (!name) continue;
    const kcal = Math.round(clampNum(v.kcal, 0, 3000));
    if (kcal <= 0) continue;
    out.push({
      name,
      serving: photoLine(v.serving, 40) || "1 serving",
      kcal,
      protein: round1(clampNum(v.protein, 0, 300)),
      carbs: round1(clampNum(v.carbs, 0, 300)),
      fat: round1(clampNum(v.fat, 0, 300)),
    });
    if (out.length >= FOOD_PHOTO_ITEMS_MAX) break;
  }
  return out;
}

/** Turns recognised items into review rows: all included, one serving each, numbers as text for editing. */
export function photoDraftsFromItems(items: FoodPhotoItem[]): FoodPhotoDraft[] {
  return items.map((item, i) => ({
    key: `photo-item-${i}`,
    include: true,
    name: item.name,
    serving: item.serving,
    qty: 1,
    kcal: String(item.kcal),
    protein: String(item.protein),
    carbs: String(item.carbs),
    fat: String(item.fat),
  }));
}

/**
 * Builds one food-log entry from a review row, scaled by its servings. Returns
 * null when the row is not included, has no name, or has no positive calories.
 */
export function photoEntryFromDraft(draft: FoodPhotoDraft, meal: MealKey, date: string, id: string): FoodEntry | null {
  if (!draft.include) return null;
  const name = draft.name.replace(/\s+/g, " ").trim().slice(0, 60);
  const kcal = Number(draft.kcal);
  if (!name || !Number.isFinite(kcal) || kcal <= 0) return null;
  const qty = Math.round(clampNum(draft.qty, FOOD_PHOTO_QTY_MIN, FOOD_PHOTO_QTY_MAX) * 100) / 100;
  const macro = (raw: string) => {
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? round1(Math.min(500, n * qty)) : 0;
  };
  const serving = draft.serving.replace(/\s+/g, " ").trim().slice(0, 40) || "1 serving";
  return {
    id,
    name,
    serving: qty === 1 ? serving : `${serving} × ${qty}`,
    qty: 1,
    kcal: Math.round(Math.min(5000, kcal * qty)),
    protein: macro(draft.protein),
    carbs: macro(draft.carbs),
    fat: macro(draft.fat),
    meal,
    date,
  };
}

/** Builds entries for every included row that has a name and calories; `makeId` supplies each entry's id. */
export function photoEntriesFromDrafts(drafts: FoodPhotoDraft[], meal: MealKey, date: string, makeId: () => string): FoodEntry[] {
  const out: FoodEntry[] = [];
  for (const draft of drafts) {
    const entry = photoEntryFromDraft(draft, meal, date, "");
    if (entry) out.push({ ...entry, id: makeId() });
  }
  return out;
}

export type PreparedPhoto =
  | { ok: true; dataUrl: string; width: number; height: number }
  | { ok: false; message: string };

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = url;
  });
}

/**
 * Shrinks a picked photo to a JPEG no larger than `maxSide` on its long side
 * (trying lower quality until the data URL is under 2 MB). Runs in the browser
 * only. Returns a friendly message instead of throwing on unreadable files.
 */
export async function prepareFoodPhoto(file: File, maxSide: number = FOOD_PHOTO_MAX_SIDE): Promise<PreparedPhoto> {
  if (!file) return { ok: false, message: FOOD_PHOTO_BAD_TYPE };
  const type = (file.type || "").toLowerCase();
  if (type && !/^image\/(jpeg|jpg|png|webp)$/.test(type)) return { ok: false, message: FOOD_PHOTO_BAD_TYPE };
  if (file.size > FOOD_PHOTO_INPUT_MAX) return { ok: false, message: FOOD_PHOTO_TOO_BIG };
  if (typeof document === "undefined") return { ok: false, message: FOOD_PHOTO_CANNOT_READ };

  let source: ImageBitmap | HTMLImageElement | null = null;
  let objectUrl = "";
  try {
    if (typeof createImageBitmap === "function") {
      source = await createImageBitmap(file);
    } else {
      objectUrl = URL.createObjectURL(file);
      source = await loadImageElement(objectUrl);
    }
    const sourceWidth = source.width;
    const sourceHeight = source.height;
    if (!sourceWidth || !sourceHeight) return { ok: false, message: FOOD_PHOTO_CANNOT_READ };
    const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { ok: false, message: FOOD_PHOTO_CANNOT_READ };
    // White behind transparent PNGs, so they become sensible JPEGs.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);
    for (const quality of FOOD_PHOTO_QUALITIES) {
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (dataUrl.startsWith("data:image/jpeg") && dataUrl.length <= FOOD_PHOTO_DATA_URL_MAX) {
        return { ok: true, dataUrl, width, height };
      }
    }
    return { ok: false, message: FOOD_PHOTO_TOO_BIG };
  } catch {
    return { ok: false, message: FOOD_PHOTO_CANNOT_READ };
  } finally {
    if (source && "close" in source && typeof source.close === "function") source.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export type FoodPhotoReply =
  | { kind: "ok"; items: FoodPhotoItem[]; model: string }
  | { kind: "unauthorized"; message: string }
  | { kind: "unavailable"; message: string }
  | { kind: "error"; code: string; message: string };

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Sends one shrunk photo to the FORM Worker for recognition. Never throws:
 * a plain-text/HTML 404 or 5xx means no Worker serves the route here (preview,
 * static host) and becomes `unavailable`; JSON errors keep their meaning.
 */
export async function recognizeFoodPhotoApi(
  token: string,
  photo: { image: string; note?: string },
  fetchImpl: FetchLike = (input, init) => fetch(input, init),
): Promise<FoodPhotoReply> {
  if (!token) return { kind: "unauthorized", message: ERROR_COPY.unauthorized };
  if (!photo.image) return { kind: "error", code: "bad_request", message: ERROR_COPY.bad_request };

  let res: Response;
  try {
    res = await fetchImpl(FOOD_PHOTO_API, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ image: photo.image, note: (photo.note ?? "").trim().slice(0, FOOD_PHOTO_NOTE_MAX) }),
    });
  } catch {
    return { kind: "error", code: "offline", message: ERROR_COPY.offline };
  }

  const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
  const isJson = contentType.includes("application/json");
  // The FORM Worker always answers /api/food-photo with JSON (see askCoach).
  const notServedHere = (status: number, json: boolean) => !json && (status === 404 || status >= 500);
  if (notServedHere(res.status, isJson)) return { kind: "unavailable", message: FOOD_PHOTO_UNAVAILABLE_TEXT };

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    if (notServedHere(res.status, isJson)) return { kind: "unavailable", message: FOOD_PHOTO_UNAVAILABLE_TEXT };
    return { kind: "error", code: "upstream", message: ERROR_COPY.upstream };
  }
  const body = data as Record<string, unknown>;
  if (res.ok && Array.isArray(body.items)) {
    const items = sanitizeFoodPhotoItems(body.items);
    if (items.length) return { kind: "ok", items, model: typeof body.model === "string" ? body.model : "gemini" };
    return { kind: "error", code: "no_food", message: ERROR_COPY.no_food };
  }
  if (res.status === 401) return { kind: "unauthorized", message: ERROR_COPY.unauthorized };
  const code = typeof body.error === "string" && body.error ? body.error : "upstream";
  const fallback = typeof body.message === "string" && body.message.trim() ? body.message.trim() : undefined;
  return { kind: "error", code, message: foodPhotoErrorText(code, fallback) };
}
