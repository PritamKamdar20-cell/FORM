import type { MealItem } from "../../shared/meal.ts";

export type { MealItem };

const MAX_UPLOAD = 15 * 1024 * 1024;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read that file."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image could not be opened."));
    img.src = src;
  });
}

/**
 * Shrinks a photo to roughly 1024 px on the long edge and re-encodes as JPEG.
 * Keeps uploads small enough for the API and fast on a phone connection.
 */
export async function compressMealPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a JPEG, PNG or WebP photo.");
  if (file.size > MAX_UPLOAD) throw new Error("That photo is over 15 MB. Try a smaller one.");

  const original = await readAsDataUrl(file);

  try {
    const img = await loadImage(original);
    const longest = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (!longest) throw new Error("Empty image");
    const scale = Math.min(1, 1024 / longest);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No canvas context");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    // Canvas can be unavailable (older webview, some in-app browsers). If the
    // file is already small enough, send it untouched rather than failing.
    if (file.size <= 3_500_000) return original;
    throw new Error("This browser could not resize the photo. Try a smaller image.");
  }
}

export interface MealPhotoReply {
  ok: boolean;
  items?: MealItem[];
  note?: string;
  error?: string;
  code?: string;
}

export async function identifyMeal(dataUrl: string, hint: string, signal?: AbortSignal): Promise<MealPhotoReply> {
  try {
    const res = await fetch("/api/meal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: dataUrl, hint: hint.trim().slice(0, 200) }),
      signal,
    });
    const data = (await res.json().catch(() => ({}))) as { items?: MealItem[]; note?: string; error?: string; code?: string };
    if (!res.ok || !Array.isArray(data.items)) {
      return { ok: false, error: data.error ?? "The photo could not be read.", code: data.code ?? "upstream" };
    }
    return { ok: true, items: data.items, note: data.note };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return { ok: false, code: "aborted" };
    return { ok: false, error: "No connection to the photo service. Check your network and try again.", code: "offline" };
  }
}
