/**
 * Photo → meal identification. Server-side only: the image and key never touch
 * any third party except Google's Gemini API.
 */
import { MODEL, GROQ_URL, GROQ_VISION_MODEL, type AiKeys } from "./coach.ts";

export interface MealItem {
  name: string;
  amount: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence: "low" | "medium" | "high";
}

export interface MealPhotoResult {
  ok: boolean;
  items?: MealItem[];
  note?: string;
  model?: string;
  provider?: "gemini" | "groq";
  code?: "no_key" | "bad_image" | "invalid_key" | "quota" | "blocked" | "upstream" | "timeout" | "parse";
  status?: number;
}

const MAX_BASE64 = 6_000_000; // ~4.5 MB image

export function sanitizeImage(input: unknown): { dataUrl: string; base64: string; mime: string } | null {
  if (typeof input !== "string") return null;
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(input.trim());
  if (!match) return null;
  const mime = match[1] === "image/jpg" ? "image/jpeg" : match[1];
  const base64 = match[2].replace(/\s+/g, "");
  if (base64.length < 100 || base64.length > MAX_BASE64) return null;
  return { dataUrl: `data:${mime};base64,${base64}`, base64, mime };
}

export const MEAL_PROMPT = `You are a nutrition estimator. Identify the food in the photo and estimate portions.
Rules:
- List each distinct food on the plate as a separate item, at most 6 items.
- Estimate the visible portion in everyday language (e.g. "1 cup", "150 g", "2 pieces").
- Give calories and macros for the portion shown, as integers/decimals in grams. Nutrients must be realistic and consistent with calories: kcal ≈ protein*4 + carbs*4 + fat*9.
- If the photo does not contain food, return an empty items array and set note to what you see.
- confidence: "high" only when the dish and portion are clearly visible; "low" when guessing.
- Never invent brand names. Round kcal to the nearest 5.`;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          amount: { type: "STRING" },
          kcal: { type: "NUMBER" },
          protein: { type: "NUMBER" },
          carbs: { type: "NUMBER" },
          fat: { type: "NUMBER" },
          confidence: { type: "STRING", enum: ["low", "medium", "high"] },
        },
        required: ["name", "amount", "kcal", "protein", "carbs", "fat", "confidence"],
      },
    },
    note: { type: "STRING" },
  },
  required: ["items"],
};

export function parseMealItems(raw: string): { items: MealItem[]; note?: string } | null {
  let text = raw.trim();
  text = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as { items?: unknown; note?: unknown };
    if (!Array.isArray(parsed.items)) return null;
    const items: MealItem[] = parsed.items.slice(0, 6).map((row) => {
      const r = (row ?? {}) as Record<string, unknown>;
      const n = (v: unknown, min = 0, max = 5000) => {
        const x = typeof v === "number" ? v : Number(v);
        return Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x))) : 0;
      };
      const confidence = r.confidence === "high" || r.confidence === "low" ? r.confidence : "medium";
      return {
        name: String(r.name ?? "Food item").slice(0, 60).trim() || "Food item",
        amount: String(r.amount ?? "1 serving").slice(0, 40).trim() || "1 serving",
        kcal: n(r.kcal, 0, 3000),
        protein: n(r.protein, 0, 300),
        carbs: n(r.carbs, 0, 500),
        fat: n(r.fat, 0, 300),
        confidence,
      } as MealItem;
    });
    return { items: items.filter((i) => i.kcal > 0 || i.protein > 0 || i.carbs > 0 || i.fat > 0), note: typeof parsed.note === "string" ? parsed.note.slice(0, 200) : undefined };
  } catch {
    return null;
  }
}

export async function callGeminiVision(
  apiKey: string | undefined,
  image: { dataUrl: string; base64: string; mime: string },
  hint: string,
  fetchImpl: typeof fetch = fetch,
): Promise<MealPhotoResult> {
  if (!apiKey) return { ok: false, code: "no_key", status: 503 };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  const prompt = `${MEAL_PROMPT}\n\nUser hint: ${hint.slice(0, 200) || "none"}.`;

  try {
    const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }, { inlineData: { mimeType: image.mime, data: image.base64 } }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 700,
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMA,
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 429) return { ok: false, code: "quota", status: 429 };
      if (res.status === 401 || res.status === 403 || /API key not valid/i.test(body)) return { ok: false, code: "invalid_key", status: 401 };
      return { ok: false, code: "upstream", status: 502 };
    }

    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
    };
    if (data.promptFeedback?.blockReason) return { ok: false, code: "blocked", status: 400 };

    const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
    const parsed = parseMealItems(text);
    if (!parsed) return { ok: false, code: "parse", status: 502 };
    return { ok: true, items: parsed.items, note: parsed.note, model: MODEL };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return { ok: false, code: aborted ? "timeout" : "upstream", status: aborted ? 504 : 502 };
  } finally {
    clearTimeout(timer);
  }
}

const GROQ_VISION_MODELS = [GROQ_VISION_MODEL, "meta-llama/llama-4-maverick-17b-128e-instruct"];

async function callGroqVisionOnce(
  model: string,
  apiKey: string | undefined,
  image: { dataUrl: string; base64: string; mime: string },
  hint: string,
  fetchImpl: typeof fetch,
  jsonMode: boolean,
): Promise<MealPhotoResult> {
  if (!apiKey) return { ok: false, code: "no_key", status: 503 };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const res = await fetchImpl(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: MEAL_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: `User hint: ${hint.slice(0, 200) || "none"}.` },
              { type: "image_url", image_url: { url: image.dataUrl } },
            ],
          },
        ],
        temperature: 0.2,
        max_completion_tokens: 900,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 401 || res.status === 403 || /invalid[_ ]api[_ ]key/i.test(body)) {
        return { ok: false, code: "invalid_key", status: 401 };
      }
      if (res.status === 429) return { ok: false, code: "quota", status: 429 };
      if (res.status === 400 && /content|safety|moderation/i.test(body)) {
        return { ok: false, code: "blocked", status: 400 };
      }
      return { ok: false, code: "upstream", status: 502, note: body.slice(0, 200) };
    }

    const data = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[] };
    const parsed = parseMealItems(data.choices?.[0]?.message?.content ?? "");
    if (!parsed) return { ok: false, code: "parse", status: 502 };
    return { ok: true, items: parsed.items, note: parsed.note, model };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return { ok: false, code: aborted ? "timeout" : "upstream", status: aborted ? 504 : 502 };
  } finally {
    clearTimeout(timer);
  }
}

/** Groq vision, retrying retired model names and models without JSON mode. */
export async function callGroqVision(
  apiKey: string | undefined,
  image: { dataUrl: string; base64: string; mime: string },
  hint: string,
  fetchImpl: typeof fetch = fetch,
): Promise<MealPhotoResult> {
  let result = await callGroqVisionOnce(GROQ_VISION_MODELS[0], apiKey, image, hint, fetchImpl, true);

  // Some models reject response_format; retry the same model without it.
  if (!result.ok && result.code === "upstream") {
    result = await callGroqVisionOnce(GROQ_VISION_MODELS[0], apiKey, image, hint, fetchImpl, false);
  }
  if (result.ok || (result.code !== "upstream" && result.code !== "parse")) return result;

  for (const model of GROQ_VISION_MODELS.slice(1)) {
    const retry = await callGroqVisionOnce(model, apiKey, image, hint, fetchImpl, false);
    if (retry.ok || retry.code !== "upstream") return retry;
    result = retry;
  }
  return result;
}

/** Picks the configured vision provider, falling back to the other key. */
export async function callAiVision(
  keys: AiKeys,
  image: { dataUrl: string; base64: string; mime: string },
  hint: string,
  fetchImpl: typeof fetch = fetch,
): Promise<MealPhotoResult> {
  const candidates: { provider: "gemini" | "groq"; key: string }[] = [];
  if (keys.gemini) candidates.push({ provider: "gemini", key: keys.gemini });
  if (keys.groq) candidates.push({ provider: "groq", key: keys.groq });
  if (!candidates.length) return { ok: false, code: "no_key", status: 503 };

  let last: MealPhotoResult = { ok: false, code: "no_key", status: 503 };
  for (const candidate of candidates) {
    const result =
      candidate.provider === "gemini"
        ? await callGeminiVision(candidate.key, image, hint, fetchImpl)
        : await callGroqVision(candidate.key, image, hint, fetchImpl);
    if (result.ok) return { ...result, provider: candidate.provider };
    last = { ...result, provider: candidate.provider };
    if (result.code === "blocked" || result.code === "timeout" || result.code === "bad_image") return last;
  }
  return last;
}

