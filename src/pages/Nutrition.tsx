import { useMemo, useRef, useState } from "react";
import { Camera, Check, Droplets, ImagePlus, Loader2, Plus, Search, Sparkles, Utensils, X } from "lucide-react";
import type { FoodEntry, FoodPreset, MealKey } from "../types";
import type { PageAPI } from "../lib/pageTypes";
import {
  MEALS,
  calorieTarget,
  dayKey,
  lastNDays,
  macros,
  mealLabel,
  prettyDate,
  sumFood,
  uid,
  waterTarget,
  weekdayShort,
} from "../lib/calc";
import { FOODS, FOOD_FILTERS, dietPlans, pickDietPlan } from "../data/foods";
import { DIETS } from "../data/diet";
import { Chip, MacroRow, MiniBars, Modal, Ring, Stepper } from "../components/ui";
import { useConfirm } from "../lib/confirm";
import { compressMealPhoto, identifyMeal, type MealItem } from "../lib/mealPhoto";
import { DietPlanCard } from "../components/DietPlanCard";

const emptyCustom = { name: "", serving: "1 serving", kcal: "", protein: "", carbs: "", fat: "" };
type AddMode = "library" | "custom" | "photo";
type FoundItem = MealItem & { include: boolean };
const round1 = (n: number) => Math.round(n * 10) / 10;

export function Nutrition({ state, profile, update, notify, go }: PageAPI) {
  const today = dayKey();
  const entries = state.food.filter((f) => f.date === today);
  const totals = sumFood(entries);
  const target = calorieTarget(profile);
  const macro = macros(profile);
  const remaining = target - totals.kcal;
  const water = state.water[today] ?? 0;
  const waterGoal = waterTarget(profile);

  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [meal, setMeal] = useState<MealKey>("breakfast");
  const [mode, setMode] = useState<AddMode>("library");
  const [photo, setPhoto] = useState<{ dataUrl: string; label: string } | null>(null);
  const [photoHint, setPhotoHint] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoNote, setPhotoNote] = useState("");
  const [photoKeyOff, setPhotoKeyOff] = useState(false);
  const [found, setFound] = useState<FoundItem[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [qty, setQty] = useState(1);
  const [custom, setCustom] = useState(emptyCustom);

  const allowedPlans = dietPlans(profile.diet);
  const startingPlan = pickDietPlan(target, profile.goal, profile.diet);
  const [planIdx, setPlanIdx] = useState(() => Math.max(0, allowedPlans.findIndex((p) => p.id === startingPlan.id)));

  const filteredFoods = useMemo(
    () =>
      FOODS.filter((f) => (filter === "All" || f.tags.includes(filter)) && f.name.toLowerCase().includes(query.trim().toLowerCase())),
    [filter, query],
  );

  const week = lastNDays(7);
  const weekData = week.map((d) => ({
    label: weekdayShort(d),
    value: Math.round(sumFood(state.food.filter((f) => f.date === d)).kcal),
  }));
  const loggedAvg = (() => {
    const logged = weekData.filter((d) => d.value > 0);
    return logged.length ? Math.round(logged.reduce((s, d) => s + d.value, 0) / logged.length) : 0;
  })();

  const resetPhoto = () => {
    setPhoto(null);
    setPhotoHint("");
    setPhotoError(null);
    setPhotoNote("");
    setFound([]);
    setPhotoBusy(false);
    setPhotoKeyOff(false);
  };

  const closeAdd = () => {
    setOpen(false);
    setMode("library");
    resetPhoto();
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    setPhotoNote("");
    setFound([]);
    setPhotoBusy(true);
    try {
      const dataUrl = await compressMealPhoto(file);
      setPhoto({ dataUrl, label: `${Math.max(1, Math.round((dataUrl.length * 0.75) / 1024))} KB` });
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "That photo could not be read.");
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const identify = async () => {
    if (!photo || photoBusy) return;
    setPhotoBusy(true);
    setPhotoError(null);
    setPhotoNote("");
    const reply = await identifyMeal(photo.dataUrl, photoHint);
    setPhotoBusy(false);
    if (!reply.ok) {
      setPhotoKeyOff(reply.code === "no_key" || reply.code === "invalid_key");
      setPhotoError(reply.error ?? "The photo could not be read. Try again.");
      return;
    }
    const items = (reply.items ?? []).map((item) => ({ ...item, include: true }));
    setFound(items);
    setPhotoNote(reply.note ?? "");
    if (!items.length) {
      setPhotoError(reply.note || "No food was found in that photo. Try a clearer, top-down shot.");
    }
  };

  const patchFound = (index: number, patch: Partial<FoundItem>) =>
    setFound((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const addFound = () => {
    const chosen = found.filter((item) => item.include && item.kcal > 0);
    if (!chosen.length) {
      notify("Select at least one item with calories.", "warn");
      return;
    }
    const entries: FoodEntry[] = chosen.map((item) => ({
      id: uid("food"),
      name: item.name.trim() || "Photo meal",
      serving: item.amount.trim() || "1 serving",
      qty: 1,
      kcal: Math.round(item.kcal),
      protein: round1(item.protein),
      carbs: round1(item.carbs),
      fat: round1(item.fat),
      meal,
      date: today,
    }));
    update((s) => ({ ...s, food: [...s.food, ...entries] }));
    notify(`${entries.length} item${entries.length === 1 ? "" : "s"} added to ${mealLabel(meal).toLowerCase()}.`);
    closeAdd();
  };

  const foundTotals = found.reduce(
    (acc, item) => {
      if (!item.include) return acc;
      return { kcal: acc.kcal + item.kcal, protein: acc.protein + item.protein };
    },
    { kcal: 0, protein: 0 },
  );

  const addPreset = (food: FoodPreset) => {
    const entry: FoodEntry = {
      id: uid("food"),
      name: food.name,
      serving: food.serving,
      qty,
      kcal: Math.round(food.kcal * qty),
      protein: Math.round(food.protein * qty * 10) / 10,
      carbs: Math.round(food.carbs * qty * 10) / 10,
      fat: Math.round(food.fat * qty * 10) / 10,
      meal,
      date: today,
    };
    update((s) => ({ ...s, food: [...s.food, entry] }));
    notify(`${food.name} added to ${mealLabel(meal).toLowerCase()}.`);
    closeAdd();
    setQty(1);
  };

  const addCustom = () => {
    const kcal = Number(custom.kcal);
    if (!custom.name.trim() || !Number.isFinite(kcal) || kcal <= 0) {
      notify("Add a name and calories to save this food.", "warn");
      return;
    }
    const entry: FoodEntry = {
      id: uid("food"),
      name: custom.name.trim(),
      serving: custom.serving.trim() || "1 serving",
      qty: 1,
      kcal: Math.round(kcal),
      protein: Number(custom.protein) || 0,
      carbs: Number(custom.carbs) || 0,
      fat: Number(custom.fat) || 0,
      meal,
      date: today,
    };
    update((s) => ({ ...s, food: [...s.food, entry] }));
    notify(`${entry.name} saved to ${mealLabel(meal).toLowerCase()}.`);
    setCustom(emptyCustom);
    closeAdd();
  };

  const removeFood = async (id: string) => {
    const entry = state.food.find((f) => f.id === id);
    if (!entry) return;
    const ok = await confirm({
      title: `Remove ${entry.name}?`,
      body: `${entry.kcal} kcal, ${entry.protein} g protein and ${entry.carbs} g carbs will come off ${mealLabel(entry.meal).toLowerCase()}.`,
      detail: "You can add it again from the food library.",
      confirmLabel: "Remove entry",
      destructive: true,
    });
    if (!ok) return;
    update((s) => ({ ...s, food: s.food.filter((f) => f.id !== id) }));
    notify(`${entry.name} removed.`);
  };

  const openFor = (m: MealKey) => {
    setMeal(m);
    setOpen(true);
    setMode("library");
    resetPhoto();
  };

  const cyclePlan = () => setPlanIdx((i) => (i + 1) % allowedPlans.length);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Nutrition · {prettyDate()}</p>
          <h1>
            Fuel the work.
            <span className="page-head__sub">Log it before you eat it.</span>
          </h1>
        </div>
        <button className="btn btn--primary" onClick={() => openFor("breakfast")}>
          <Plus size={17} /> Add food
        </button>
      </header>

      <div className="nutrition-grid">
        <div className="nutrition-main">
          <section className="panel nutrition-summary">
            <div className="nutrition-summary__ring">
              <Ring value={totals.kcal} max={target} size={142} stroke={11} color="var(--orange)" label={`${Math.round(totals.kcal)} of ${target} kcal`}>
                <strong>{Math.round(totals.kcal)}</strong>
                <span>of {target.toLocaleString()} kcal</span>
              </Ring>
            </div>
            <div className="nutrition-summary__body">
              <div className="nutrition-summary__top">
                <div>
                  <p className="kicker">Budget</p>
                  <h2>{Math.abs(remaining).toLocaleString()} kcal {remaining >= 0 ? "left" : "over"}</h2>
                </div>
                <span className="tag tag--watch">{entries.length} items</span>
              </div>
              <div className="nutrition-summary__macros">
                <MacroRow label="Protein" value={totals.protein} target={macro.protein} tone="lime" />
                <MacroRow label="Carbs" value={totals.carbs} target={macro.carbs} tone="water" />
                <MacroRow label="Fat" value={totals.fat} target={macro.fat} tone="orange" />
              </div>
              <div className="macro-split" aria-label="Macro calorie split">
                <span className="macro-split__p" style={{ width: `${(macro.protein * 4 / target) * 100}%` }} />
                <span className="macro-split__c" style={{ width: `${(macro.carbs * 4 / target) * 100}%` }} />
                <span className="macro-split__f" style={{ width: `${(macro.fat * 9 / target) * 100}%` }} />
              </div>
              <div className="macro-split__legend">
                <span><i className="dot dot--lime" /> Protein {Math.round((macro.protein * 4 / target) * 100)}%</span>
                <span><i className="dot dot--water" /> Carbs {Math.round((macro.carbs * 4 / target) * 100)}%</span>
                <span><i className="dot dot--orange" /> Fat {Math.round((macro.fat * 9 / target) * 100)}%</span>
              </div>
            </div>
          </section>

          <section className="meal-stack">
            {MEALS.map((m) => {
              const items = entries.filter((e) => e.meal === m.key);
              const mealTotals = sumFood(items);
              return (
                <article className="panel meal-card" key={m.key}>
                  <header className="meal-card__head">
                    <div className="meal-card__title">
                      <span className="meal-icon"><Utensils size={15} /></span>
                      <h2>{m.label}</h2>
                      <small>~{Math.round(target * m.share)} kcal share</small>
                    </div>
                    <div className="meal-card__actions">
                      <span className="meal-kcal">{mealTotals.kcal} kcal</span>
                      <button className="icon-btn icon-btn--plus" onClick={() => openFor(m.key)} aria-label={`Add food to ${m.label}`}>
                        <Plus size={16} />
                      </button>
                    </div>
                  </header>

                  {items.length === 0 ? (
                    <button className="meal-empty" onClick={() => openFor(m.key)}>
                      <span>Nothing logged yet.</span>
                      <em>Add {m.key === "snack" ? "a snack" : m.label.toLowerCase()} →</em>
                    </button>
                  ) : (
                    <ul className="food-list">
                      {items.map((item) => (
                        <li className="food-row" key={item.id}>
                          <div className="food-row__name">
                            <strong>{item.name}</strong>
                            <span>
                              {item.qty !== 1 ? `${item.qty} × ` : ""}
                              {item.serving}
                            </span>
                          </div>
                          <div className="food-row__macros">
                            <span>P {item.protein}</span>
                            <span>C {item.carbs}</span>
                            <span>F {item.fat}</span>
                          </div>
                          <strong className="food-row__kcal">{item.kcal}</strong>
                          <button className="icon-btn" onClick={() => void removeFood(item.id)} aria-label={`Remove ${item.name}`} title="Remove this food">
                            <X size={15} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              );
            })}
          </section>

          <section className="panel chart-panel">
            <div className="section-head">
              <div>
                <p className="kicker">Seven-day view</p>
                <h2>Calories logged</h2>
              </div>
              <span className="chart-average">
                day avg <strong>{loggedAvg || "—"}</strong>
              </span>
            </div>
            <MiniBars data={weekData} target={target} unit=" kcal" height={156} highlight={weekdayShort(today)} />
            <p className="chart-note">
              The dashed line is your {target.toLocaleString()} kcal target. Hitting the weekly average is what moves
              the scale — not one heavy dinner.
            </p>
          </section>
        </div>

        <aside className="nutrition-side">
          <DietPlanCard plan={allowedPlans[planIdx] ?? allowedPlans[0]} target={target} onCycle={cyclePlan} dietLabel={DIETS[profile.diet].short} />

          <section className="panel water-mini">
            <div className="section-head">
              <div>
                <p className="kicker">Hydration</p>
                <h2>Water today</h2>
              </div>
              <Droplets size={18} />
            </div>
            <div className="water-mini__row">
              <strong>{(water / 1000).toFixed(2)}<small> / {(waterGoal / 1000).toFixed(1)} L</small></strong>
              <button className="text-btn" onClick={() => go("water")}>
                Open log →
              </button>
            </div>
            <div className="water-mini__pips" aria-hidden="true">
              {Array.from({ length: 10 }).map((_, i) => (
                <i key={i} className={i < Math.round((water / waterGoal) * 10) ? "is-full" : ""} />
              ))}
            </div>
            <p className="water-mini__hint">
              {water >= waterGoal ? "Goal reached. Keep a bottle nearby for training." : `${waterGoal - water} ml to go — about ${Math.ceil((waterGoal - water) / 250)} glasses.`}
            </p>
          </section>

          <section className="panel plan-note">
            <Sparkles size={18} />
            <h2>Plan, don't guess.</h2>
            <p>
              Your plate suggestion is built from your calorie and protein targets. Open the coach to ask why a meal
              was chosen, or to swap foods you do not eat.
            </p>
            <button className="btn btn--ghost" onClick={() => go("coach")}>
              Ask the coach
            </button>
          </section>
        </aside>
      </div>

      <Modal
        open={open}
        onClose={closeAdd}
        title="Add food"
        description={`Logging to ${mealLabel(meal)} · ${prettyDate()}`}
        wide
      >
        <div className="food-modal">
          <div className="meal-tabs">
            {MEALS.map((m) => (
              <Chip key={m.key} active={meal === m.key} onClick={() => setMeal(m.key)}>
                {m.label}
              </Chip>
            ))}
          </div>

          <div className="add-tabs add-tabs--three">
            <button className={mode === "library" ? "is-active" : ""} onClick={() => setMode("library")}>
              Food library
            </button>
            <button className={mode === "custom" ? "is-active" : ""} onClick={() => setMode("custom")}>
              Custom entry
            </button>
            <button className={mode === "photo" ? "is-active" : ""} onClick={() => setMode("photo")}>
              <Camera size={14} /> Photo
            </button>
          </div>

          {mode === "library" ? (
            <>
              <div className="food-tools">
                <label className="search-box">
                  <Search size={16} />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search 40 foods…" aria-label="Search foods" />
                  {query && (
                    <button onClick={() => setQuery("")} aria-label="Clear search">
                      <X size={14} />
                    </button>
                  )}
                </label>
                <div className="food-filters">
                  {FOOD_FILTERS.map((f) => (
                    <Chip key={f} active={filter === f} onClick={() => setFilter(f)}>
                      {f}
                    </Chip>
                  ))}
                </div>
              </div>

              <div className="serving-line">
                <span>Servings per add</span>
                <Stepper label="servings" value={qty} onChange={setQty} min={0.5} max={5} step={0.5} suffix="×" />
              </div>

              <ul className="food-picker">
                {filteredFoods.map((food) => (
                  <li key={food.id}>
                    <button onClick={() => addPreset(food)} className="food-pick">
                      <div>
                        <strong>{food.name}</strong>
                        <span>
                          {food.serving} · P {food.protein} · C {food.carbs} · F {food.fat}
                        </span>
                      </div>
                      <div className="food-pick__right">
                        <span>{Math.round(food.kcal * qty)} kcal</span>
                        <i><Plus size={15} /></i>
                      </div>
                    </button>
                  </li>
                ))}
                {filteredFoods.length === 0 && <li className="food-picker__empty">No foods match “{query}”. Try a custom entry.</li>}
              </ul>
            </>
          ) : mode === "custom" ? (
            <div className="custom-form">
              <div className="field-pair">
                <label className="field">
                  <span>Food name</span>
                  <input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} placeholder="e.g. Mom's chicken curry" />
                </label>
                <label className="field">
                  <span>Serving</span>
                  <input value={custom.serving} onChange={(e) => setCustom({ ...custom, serving: e.target.value })} placeholder="1 bowl" />
                </label>
              </div>
              <div className="custom-macros">
                <label className="field">
                  <span>Calories</span>
                  <input type="number" min={0} value={custom.kcal} onChange={(e) => setCustom({ ...custom, kcal: e.target.value })} placeholder="320" />
                </label>
                <label className="field">
                  <span>Protein (g)</span>
                  <input type="number" min={0} value={custom.protein} onChange={(e) => setCustom({ ...custom, protein: e.target.value })} placeholder="28" />
                </label>
                <label className="field">
                  <span>Carbs (g)</span>
                  <input type="number" min={0} value={custom.carbs} onChange={(e) => setCustom({ ...custom, carbs: e.target.value })} placeholder="12" />
                </label>
                <label className="field">
                  <span>Fat (g)</span>
                  <input type="number" min={0} value={custom.fat} onChange={(e) => setCustom({ ...custom, fat: e.target.value })} placeholder="14" />
                </label>
              </div>
              <div className="custom-actions">
                <p>Saved to this browser only. Delete it from the meal list any time.</p>
                <button className="btn btn--primary" onClick={addCustom}>
                  <Plus size={16} /> Add to {mealLabel(meal)}
                </button>
              </div>
            </div>
          ) : (
            <div className="photo-scan">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="photo-input"
                onChange={(e) => void pickPhoto(e.target.files?.[0])}
                aria-label="Choose a meal photo"
              />
              <button
                type="button"
                className={`photo-drop ${photo ? "has-image" : ""}`}
                onClick={() => fileRef.current?.click()}
                disabled={photoBusy}
              >
                {photo ? (
                  <>
                    <img src={photo.dataUrl} alt="Meal photo ready to identify" />
                    <span className="photo-drop__hint"><ImagePlus size={15} /> Change photo</span>
                    <span className="photo-drop__size">{photo.label}</span>
                  </>
                ) : (
                  <>
                    <span className="photo-drop__icon"><Camera size={26} /></span>
                    <strong>Take or choose a photo</strong>
                    <small>One plate works best. JPEG, PNG or WebP, up to 15 MB.</small>
                  </>
                )}
              </button>

              <div className="photo-hint-row">
                <label className="field">
                  <span>Anything to add? (optional)</span>
                  <input
                    value={photoHint}
                    maxLength={120}
                    onChange={(e) => setPhotoHint(e.target.value)}
                    placeholder="e.g. homemade, 2 rotis, extra paneer"
                  />
                </label>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => void identify()}
                  disabled={!photo || photoBusy}
                >
                  {photoBusy ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
                  {photoBusy ? "Reading the plate…" : found.length ? "Identify again" : "Identify meal"}
                </button>
              </div>

              {photoBusy && (
                <p className="photo-working" role="status">
                  <Loader2 size={14} className="spin" /> The AI is estimating the portion and macros…
                </p>
              )}

              {photoError && (
                <div className="photo-error" role="alert">
                  <p>{photoError}</p>
                  <div>
                    {photoKeyOff && (
                      <p className="photo-off-note">
                        Photo meals are off while this site has no AI key. Logging by search and portion still works.
                      </p>
                    )}
                    {photo && !photoKeyOff && (
                      <button type="button" className="btn btn--ghost" onClick={() => void identify()}>
                        Try again
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={() => { resetPhoto(); setMode("custom"); }}
                    >
                      Enter it manually
                    </button>
                  </div>
                </div>
              )}

              {photo && !found.length && !photoError && !photoBusy && (
                <p className="photo-tip">
                  <Sparkles size={14} /> Add a hint for sauces, oil or portion size — it improves the estimate.
                </p>
              )}

              {photoNote && !photoError && <p className="photo-note">{photoNote}</p>}

              {found.length > 0 && (
                <>
                  <div className="photo-found">
                    <div className="photo-found__head">
                      <h3>Check what it found</h3>
                      <span>{found.filter((f) => f.include).length} of {found.length} selected</span>
                    </div>
                    <ul>
                      {found.map((item, index) => (
                        <li key={`${item.name}-${index}`} className={item.include ? "" : "is-off"}>
                          <div className="photo-found__top">
                            <input
                              type="checkbox"
                              className="photo-found__check"
                              checked={item.include}
                              onChange={(e) => patchFound(index, { include: e.target.checked })}
                              aria-label={`Include ${item.name}`}
                            />
                            <div className="photo-found__fields">
                              <input
                                className="photo-found__name"
                                value={item.name}
                                maxLength={60}
                                onChange={(e) => patchFound(index, { name: e.target.value })}
                                aria-label={`Name of item ${index + 1}`}
                              />
                              <input
                                className="photo-found__amount"
                                value={item.amount}
                                maxLength={40}
                                onChange={(e) => patchFound(index, { amount: e.target.value })}
                                aria-label={`Portion of item ${index + 1}`}
                              />
                            </div>
                            <em className={`tag tag--${item.confidence === "high" ? "good" : item.confidence === "low" ? "low" : "watch"}`}>
                              {item.confidence}
                            </em>
                          </div>
                          <div className="photo-found__macros">
                            <label><span>kcal</span><input type="number" min={0} max={3000} value={item.kcal} onChange={(e) => patchFound(index, { kcal: Number(e.target.value) })} /></label>
                            <label><span>Protein</span><input type="number" min={0} max={300} value={item.protein} onChange={(e) => patchFound(index, { protein: Number(e.target.value) })} /></label>
                            <label><span>Carbs</span><input type="number" min={0} max={500} value={item.carbs} onChange={(e) => patchFound(index, { carbs: Number(e.target.value) })} /></label>
                            <label><span>Fat</span><input type="number" min={0} max={300} value={item.fat} onChange={(e) => patchFound(index, { fat: Number(e.target.value) })} /></label>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="custom-actions photo-actions">
                    <p>
                      {Math.round(foundTotals.kcal)} kcal · {round1(foundTotals.protein)} g protein selected. Estimates,
                      not measurements — tweak anything before saving.
                    </p>
                    <button
                      className="btn btn--primary"
                      onClick={addFound}
                      disabled={!found.some((f) => f.include && f.kcal > 0)}
                    >
                      <Check size={16} /> Add {found.filter((f) => f.include).length || ""} to {mealLabel(meal)}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
