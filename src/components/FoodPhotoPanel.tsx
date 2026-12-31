import { useRef, useState, type ChangeEvent } from "react";
import { Camera, ImageUp, LoaderCircle, Plus, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { useAuth, useUser } from "@clerk/react";
import type { FoodEntry, MealKey } from "../types";
import { clerkPublishableKey, isClerkPublishableKey } from "../lib/clerk";
import { uid } from "../lib/calc";
import {
  FOOD_PHOTO_NOTE_MAX,
  FOOD_PHOTO_QTY_MAX,
  FOOD_PHOTO_QTY_MIN,
  foodPhotoErrorText,
  photoDraftsFromItems,
  photoEntriesFromDrafts,
  prepareFoodPhoto,
  recognizeFoodPhotoApi,
  type FoodPhotoDraft,
} from "../lib/foodPhoto";
import { Stepper } from "./ui";

interface FoodPhotoPanelProps {
  meal: MealKey;
  /** "Breakfast", "Lunch"… — used in the button and copy. */
  mealName: string;
  /** Day the entries are logged to (YYYY-MM-DD). */
  date: string;
  /** Adds the reviewed entries to the food log (Nutrition closes the dialog). */
  onAdd: (entries: FoodEntry[]) => void;
  goProfile: () => void;
}

type PhotoStatus = "idle" | "preparing" | "reading" | "review" | "error" | "unavailable";

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Food recognition from a photo for the "Add food" dialog. Clerk is optional in
 * FORM, so the panel only uses Clerk hooks when a publishable key is
 * configured; otherwise it explains that sign-in is needed.
 */
export function FoodPhotoPanel(props: FoodPhotoPanelProps & { publishableKey?: string | null }) {
  const key = props.publishableKey === undefined ? clerkPublishableKey() : (props.publishableKey ?? "").trim();
  if (isClerkPublishableKey(key)) return <FoodPhotoClerk {...props} />;
  return (
    <div className="photo-food">
      <div className="photo-food__gate">
        <Camera size={18} aria-hidden="true" />
        <div>
          <strong>Sign-in isn&apos;t set up in this copy</strong>
          <p>Add a Clerk publishable key to identify food from a photo. You can still use the food library or a custom entry.</p>
        </div>
      </div>
    </div>
  );
}

/** Signed in through Clerk: picks a photo, sends it to the Worker and lets the person check the estimates. */
function FoodPhotoClerk({ meal, mealName, date, onAdd, goProfile }: FoodPhotoPanelProps) {
  const { isLoaded, isSignedIn } = useUser();
  const { getToken } = useAuth();
  const [status, setStatus] = useState<PhotoStatus>("idle");
  const [preview, setPreview] = useState("");
  const [note, setNote] = useState("");
  const [drafts, setDrafts] = useState<FoodPhotoDraft[]>([]);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  // Each photo pick or retry takes a new run number, so a slow reply for an
  // older photo can never replace the results of a newer one.
  const runRef = useRef(0);

  const reset = () => {
    runRef.current += 1;
    setStatus("idle");
    setPreview("");
    setNote("");
    setDrafts([]);
    setError(null);
  };

  const identify = (dataUrl: string, noteText: string) => {
    const run = (runRef.current += 1);
    setStatus("reading");
    setError(null);
    void (async () => {
      let token: string | null = null;
      try {
        token = await getToken();
      } catch {
        token = null;
      }
      if (run !== runRef.current) return;
      if (!token) {
        setStatus("error");
        setError({ code: "unauthorized", message: foodPhotoErrorText("unauthorized") });
        return;
      }
      const reply = await recognizeFoodPhotoApi(token, { image: dataUrl, note: noteText });
      if (run !== runRef.current) return;
      if (reply.kind === "ok") {
        setDrafts(photoDraftsFromItems(reply.items));
        setStatus("review");
        setError(null);
        return;
      }
      if (reply.kind === "unavailable") {
        setStatus("unavailable");
        setError({ code: "unavailable", message: reply.message });
        return;
      }
      setStatus("error");
      setError({ code: reply.kind === "unauthorized" ? "unauthorized" : reply.code, message: reply.message });
    })();
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Clear the input so picking the same photo again still fires onChange.
    e.target.value = "";
    if (!file) return;
    const run = (runRef.current += 1);
    const currentNote = note;
    setStatus("preparing");
    setPreview("");
    setDrafts([]);
    setError(null);
    void (async () => {
      const prepared = await prepareFoodPhoto(file);
      if (run !== runRef.current) return;
      if (!prepared.ok) {
        setStatus("error");
        setError({ code: "prepare", message: prepared.message });
        return;
      }
      setPreview(prepared.dataUrl);
      identify(prepared.dataUrl, currentNote);
    })();
  };

  const retry = () => {
    if (preview) identify(preview, note);
  };

  const patchDraft = (key: string, patch: Partial<FoodPhotoDraft>) => {
    setDrafts((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeDraft = (key: string) => {
    setDrafts((rows) => rows.filter((row) => row.key !== key));
  };

  // Totals for the review footer: the rows as they would be logged right now.
  const readyEntries = photoEntriesFromDrafts(drafts, meal, date, () => "preview");
  const totals = readyEntries.reduce(
    (sum, entry) => ({
      kcal: sum.kcal + entry.kcal,
      protein: round1(sum.protein + entry.protein),
      carbs: round1(sum.carbs + entry.carbs),
      fat: round1(sum.fat + entry.fat),
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 },
  );

  const addToLog = () => {
    const entries = photoEntriesFromDrafts(drafts, meal, date, () => uid("food"));
    if (!entries.length) return;
    onAdd(entries);
    reset();
  };

  const pickers = (
    <>
      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={onFile}
        tabIndex={-1}
        aria-hidden="true"
        data-photo-input="choose"
      />
      <input
        ref={cameraRef}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={onFile}
        tabIndex={-1}
        aria-hidden="true"
        data-photo-input="camera"
      />
    </>
  );

  if (!isLoaded) {
    return (
      <div className="photo-food">
        <p className="photo-food__loading">Checking your sign-in…</p>
      </div>
    );
  }

  if (isSignedIn !== true) {
    return (
      <div className="photo-food">
        <div className="photo-food__gate">
          <Camera size={18} aria-hidden="true" />
          <div>
            <strong>Sign in to identify food from a photo</strong>
            <p>
              The FORM Worker checks your sign-in before sending the photo to Google Gemini. Signing in also keeps
              your food log in your backup.
            </p>
          </div>
          <button type="button" className="btn btn--ink" onClick={goProfile}>
            Sign in from Profile
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="photo-food">
      {pickers}

      {status === "idle" && (
        <div className="photo-food__pick">
          <span className="photo-food__icon" aria-hidden="true">
            <ImageUp size={22} />
          </span>
          <strong>Snap your plate. FORM estimates the food.</strong>
          <p>
            Take a photo or pick one from your device. Gemini lists each food with a portion and macros, and you
            check and edit everything before it is added to {mealName.toLowerCase()}.
          </p>
          <div className="photo-food__pick-actions">
            <button type="button" className="btn btn--primary" onClick={() => cameraRef.current?.click()}>
              <Camera size={16} aria-hidden="true" /> Take photo
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => fileRef.current?.click()}>
              <ImageUp size={16} aria-hidden="true" /> Choose photo
            </button>
          </div>
          <label className="field photo-food__note">
            <span>Note for the photo (optional)</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, FOOD_PHOTO_NOTE_MAX))}
              maxLength={FOOD_PHOTO_NOTE_MAX}
              placeholder="e.g. only ate half the rice"
            />
          </label>
          <p className="photo-food__privacy">
            <ShieldCheck size={13} aria-hidden="true" /> The photo goes to the FORM Worker and Google Gemini to read
            the food. FORM doesn&apos;t keep the photo on the server, and estimates are a guide, not exact nutrition.
          </p>
        </div>
      )}

      {(status === "preparing" || status === "reading") && (
        <div className="photo-food__busy" role="status">
          {preview && <img className="photo-food__thumb" src={preview} alt="The photo being read" />}
          <div>
            <strong>{status === "preparing" ? "Shrinking your photo…" : "Reading your photo…"}</strong>
            <p>
              {status === "preparing"
                ? "Big photos are scaled down before they are sent."
                : "Gemini is listing the food, portions and macros. This usually takes a few seconds."}
            </p>
          </div>
          <LoaderCircle className="photo-food__spin" size={18} aria-hidden="true" />
        </div>
      )}

      {(status === "error" || status === "unavailable") && error && (
        <div className={`photo-food__error${status === "unavailable" ? " is-warn" : ""}`} role={status === "error" ? "alert" : "status"}>
          {preview && <img className="photo-food__thumb" src={preview} alt="The photo that was sent" />}
          <div>
            <strong>{status === "unavailable" ? "Photo recognition not available here" : "That photo didn't go through"}</strong>
            <p>{error.message}</p>
            <div className="photo-food__error-actions">
              {preview && status !== "unavailable" && (
                <button type="button" className="btn btn--ghost" onClick={retry}>
                  <RotateCcw size={14} aria-hidden="true" /> Try again
                </button>
              )}
              {preview ? (
                <button type="button" className="btn btn--ghost" onClick={reset}>
                  <ImageUp size={14} aria-hidden="true" /> Choose another photo
                </button>
              ) : (
                <>
                  <button type="button" className="btn btn--ghost" onClick={() => fileRef.current?.click()}>
                    <ImageUp size={14} aria-hidden="true" /> Choose photo
                  </button>
                  <button type="button" className="btn btn--ghost" onClick={() => cameraRef.current?.click()}>
                    <Camera size={14} aria-hidden="true" /> Take photo
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {status === "review" && (
        <div className="photo-food__review">
          <div className="photo-food__review-head">
            <img className="photo-food__thumb photo-food__thumb--lg" src={preview} alt="The photo that was read" />
            <div>
              <strong>{drafts.length === 1 ? "1 food found" : `${drafts.length} foods found`}</strong>
              <p>
                Check the names, portions and macros. Untick anything you don&apos;t want, then add the rest to{" "}
                {mealName.toLowerCase()}.
              </p>
              <button type="button" className="text-btn" onClick={reset}>
                Use another photo
              </button>
            </div>
          </div>

          <ul className="photo-food__list">
            {drafts.map((d) => (
              <li key={d.key} className={`photo-food__row${d.include ? "" : " is-off"}`}>
                <label className="photo-food__check">
                  <input
                    type="checkbox"
                    checked={d.include}
                    onChange={(e) => patchDraft(d.key, { include: e.target.checked })}
                    aria-label={`Include ${d.name || "this item"}`}
                  />
                </label>
                <div className="photo-food__row-main">
                  <div className="photo-food__row-top">
                    <input
                      className="photo-food__name"
                      value={d.name}
                      onChange={(e) => patchDraft(d.key, { name: e.target.value.slice(0, 60) })}
                      aria-label="Food name"
                      placeholder="Food name"
                    />
                    <Stepper
                      label={`${d.name || "item"} servings`}
                      value={d.qty}
                      onChange={(n) => patchDraft(d.key, { qty: n })}
                      min={FOOD_PHOTO_QTY_MIN}
                      max={FOOD_PHOTO_QTY_MAX}
                      step={0.5}
                      suffix="×"
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      onClick={() => removeDraft(d.key)}
                      aria-label={`Remove ${d.name || "this item"}`}
                      title="Remove this item"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="photo-food__row-fields">
                    <label className="field photo-food__serving">
                      <span>Serving</span>
                      <input
                        value={d.serving}
                        onChange={(e) => patchDraft(d.key, { serving: e.target.value.slice(0, 40) })}
                        placeholder="1 bowl"
                      />
                    </label>
                    <label className="field">
                      <span>Calories</span>
                      <input type="number" min={0} inputMode="numeric" value={d.kcal} onChange={(e) => patchDraft(d.key, { kcal: e.target.value })} />
                    </label>
                    <label className="field">
                      <span>Protein (g)</span>
                      <input type="number" min={0} inputMode="decimal" value={d.protein} onChange={(e) => patchDraft(d.key, { protein: e.target.value })} />
                    </label>
                    <label className="field">
                      <span>Carbs (g)</span>
                      <input type="number" min={0} inputMode="decimal" value={d.carbs} onChange={(e) => patchDraft(d.key, { carbs: e.target.value })} />
                    </label>
                    <label className="field">
                      <span>Fat (g)</span>
                      <input type="number" min={0} inputMode="decimal" value={d.fat} onChange={(e) => patchDraft(d.key, { fat: e.target.value })} />
                    </label>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {drafts.length === 0 && (
            <p className="photo-food__empty">All items were removed. Use another photo, or add the food by hand.</p>
          )}

          <div className="photo-food__foot">
            <p>
              {readyEntries.length > 0
                ? `${readyEntries.length} item${readyEntries.length === 1 ? "" : "s"} · about ${totals.kcal} kcal · P ${totals.protein} g · C ${totals.carbs} g · F ${totals.fat} g. Estimates only.`
                : "Tick at least one item with a name and calories to add it."}
            </p>
            <button type="button" className="btn btn--primary" onClick={addToLog} disabled={readyEntries.length === 0}>
              <Plus size={16} aria-hidden="true" /> Add {readyEntries.length > 0 ? `${readyEntries.length} ` : ""}to {mealName}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
