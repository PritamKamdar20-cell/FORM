/**
 * Food recognition from a photo, on Google Gemini (same API key as the AI Coach).
 *
 * The browser shrinks the photo to a small JPEG data URL and posts
 * `{ image, note? }` to `/api/food-photo`. `worker/index.ts` checks the Clerk
 * session, applies the per-user rate limit and the body cap, then calls
 * `recognizeFoodPhoto` here with the `GEMINI_API_KEY` Worker secret. Gemini is
 * asked for strict JSON; its reply is parsed and clamped by
 * `parseFoodPhotoText`, so the browser only ever receives a short, clean list of
 * `{ name, serving, kcal, protein, carbs, fat }` estimates to review before
 * anything is added to the food log. Photos are not stored anywhere.
 */
import { GEMINI_MODELS, GEMINI_URL, type CoachErrorCode } from "./coach";

/** Largest JSON body the route accepts (about 2.1 MB): a shrunk JPEG data URL plus a short note. */
export const MAX_PHOTO_BODY = 2_100_000;
/** Longest image data URL accepted (characters); the app's own resizing aims well below this. */
export const MAX_PHOTO_DATA_URL = 2_000_000;
/** Longest optional note about the photo (for example "only ate half"). */
export const MAX_PHOTO_NOTE = 120;
/** Most food items returned for one photo. */
export const MAX_PHOTO_ITEMS = 12;
/** Main model for photo recognition, then the same fallbacks as the coach. */
export const PHOTO_MODEL = GEMINI_MODELS[0];

export interface FoodPhotoItem {
  name: string;
  serving: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FoodPhotoRequest {
  /** JPEG, PNG or WebP image as a `data:image/...;base64,...` URL. */
  image: string;
  /** Optional short note from the person about the photo. */
  note: string;
}

export type PhotoResult =
  | { ok: true; items: FoodPhotoItem[]; model: string }
  | { ok: false; code: CoachErrorCode; status: number };

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const INLINE_DATA_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

const photoLine = (v: unknown, max: number): string =>
  // eslint-disable-next-line no-control-regex
  typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim() : "";

const clampNum = (v: unknown, min: number, max: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
  if (!Number.isFinite(n)) return 0;
  return Math.min(max, Math.max(min, n));
};
const round1 = (n: number) => Math.round(n * 10) / 10;

/** True when `image` is a data URL longer than the route accepts. */
export function photoDataTooLarge(input: unknown): boolean {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const image = (input as Record<string, unknown>).image;
  return typeof image === "string" && image.length > MAX_PHOTO_DATA_URL;
}

/**
 * Rebuilds the request so nothing but a small JPEG/PNG/WebP data URL and a
 * short note can reach Gemini. Returns null for anything else.
 */
export function sanitizeFoodPhotoRequest(input: unknown): FoodPhotoRequest | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const image = typeof raw.image === "string" ? raw.image.trim() : "";
  if (image.length > MAX_PHOTO_DATA_URL || !DATA_URL_RE.test(image)) return null;
  const note = photoLine(raw.note, MAX_PHOTO_NOTE);
  return { image, note };
}

/** Splits a checked data URL into its MIME type and base64 payload. */
function splitDataUrl(image: string): { mime: string; data: string } | null {
  const match = INLINE_DATA_RE.exec(image);
  return match ? { mime: match[1], data: match[2] } : null;
}

/**
 * Cleans model-estimated items: a short name and serving, calories between 1
 * and 3000 (items with no calories are dropped), macros between 0 and 300 g,
 * at most 12 items, no control characters, no extra fields.
 */
export function sanitizePhotoItems(raw: unknown): FoodPhotoItem[] {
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
    if (out.length >= MAX_PHOTO_ITEMS) break;
  }
  return out;
}

/**
 * Parses Gemini's reply into food items. Accepts plain JSON or JSON inside a
 * code fence / with stray text around it. Returns null when the reply is not a
 * JSON object with an `items` array; an empty array means "no food in the photo".
 */
export function parseFoodPhotoText(raw: string): FoodPhotoItem[] | null {
  if (typeof raw !== "string") return null;
  const text = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let data: unknown;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const items = (data as Record<string, unknown>).items;
  if (!Array.isArray(items)) return null;
  return sanitizePhotoItems(items);
}

export const FOOD_PHOTO_PROMPT = `You are FORM's food photo estimator. Identify the food and drinks in the photo and estimate the portion and nutrition of each one.

Rules:
- List each distinct food or drink as its own item, at most ${MAX_PHOTO_ITEMS} items. Combine things that are clearly one dish (for example a curry with its gravy).
- Use a short everyday English name the person can edit, such as "Grilled chicken breast", "Steamed white rice" or "Dal (lentils)".
- "serving" is the portion you estimate for that item, in household words and, when you can, grams or millilitres: for example "1 bowl (~250 g)" or "2 rotis (~90 g)". Assume a normal single-person plate unless the photo clearly shows otherwise.
- kcal, protein, carbs and fat are for exactly that serving, as plain numbers. Protein, carbs and fat are grams. Never return zero calories for an item; if no food or drink is visible, return an empty items list.
- Estimate typical home-style recipes when the exact dish is unclear. Do not guess brands, do not add advice or commentary, and do not list packaging or cutlery.

Reply with JSON only, exactly this shape:
{"items":[{"name":"Grilled chicken breast","serving":"1 breast (~150 g)","kcal":248,"protein":46,"carbs":0,"fat":5}]}`;

function promptFor(photo: FoodPhotoRequest): string {
  return photo.note ? `${FOOD_PHOTO_PROMPT}\n\nThe person added this note about the photo: "${photo.note}"` : FOOD_PHOTO_PROMPT;
}

/**
 * Asks Gemini to list the food in one photo. Tries the main model first (with
 * a zero thinking budget), retries it without the optional thinking config,
 * then falls back through the other model names — the same pattern as the coach.
 */
export async function recognizeFoodPhoto(
  apiKey: string | undefined,
  photo: FoodPhotoRequest,
  fetchImpl: FetchLike = (input, init) => fetch(input, init),
): Promise<PhotoResult> {
  const key = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!key) return { ok: false, code: "missing_key", status: 503 };
  if (!splitDataUrl(photo.image)) return { ok: false, code: "blocked", status: 400 };

  const first = await callPhotoOnce(PHOTO_MODEL, key, photo, fetchImpl, true);
  if (first.ok || first.code !== "upstream") return first;

  const relaxed = await callPhotoOnce(PHOTO_MODEL, key, photo, fetchImpl, false);
  if (relaxed.ok || relaxed.code !== "upstream") return relaxed;

  for (const model of GEMINI_MODELS.slice(1)) {
    const retry = await callPhotoOnce(model, key, photo, fetchImpl, false);
    if (retry.ok || retry.code !== "upstream") return retry;
  }
  return relaxed;
}

async function callPhotoOnce(
  model: string,
  apiKey: string,
  photo: FoodPhotoRequest,
  fetchImpl: FetchLike,
  withThinking: boolean,
): Promise<PhotoResult> {
  const image = splitDataUrl(photo.image);
  if (!image) return { ok: false, code: "blocked", status: 400 };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);

  try {
    const res = await fetchImpl(`${GEMINI_URL}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ inlineData: { mimeType: image.mime, data: image.data } }, { text: promptFor(photo) }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          topP: 0.9,
          maxOutputTokens: 1200,
          responseMimeType: "application/json",
          ...(withThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
        safetySettings: [
          { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
          { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
          { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
          { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 400 && /API_KEY_INVALID|API_KEY_EXPIRED|API key (not valid|expired)/i.test(body)) {
        return { ok: false, code: "invalid_key", status: 502 };
      }
      if (res.status === 401 || res.status === 403) return { ok: false, code: "invalid_key", status: 502 };
      if (res.status === 429) return { ok: false, code: "quota", status: 429 };
      return { ok: false, code: "upstream", status: 502 };
    }

    const data = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
    } | null;
    if (!data) return { ok: false, code: "upstream", status: 502 };
    if (data.promptFeedback?.blockReason) return { ok: false, code: "blocked", status: 400 };

    const rawText = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => (typeof p.text === "string" ? p.text : ""))
      .join("")
      .trim();
    const items = parseFoodPhotoText(rawText);
    if (!items) {
      const safety = data.candidates?.[0]?.finishReason === "SAFETY";
      return { ok: false, code: safety ? "blocked" : "upstream", status: safety ? 400 : 502 };
    }
    return { ok: true, items, model };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return { ok: false, code: aborted ? "timeout" : "upstream", status: aborted ? 504 : 502 };
  } finally {
    clearTimeout(timer);
  }
}
