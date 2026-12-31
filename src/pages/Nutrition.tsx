import { useMemo, useState } from "react";
import { Camera, Droplets, Plus, Search, Utensils, X } from "lucide-react";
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
import { FOODS, FOOD_FILTERS } from "../data/foods";
import { Chip, MacroRow, MiniBars, Modal, Ring, Stepper } from "../components/ui";
import { useConfirm } from "../lib/confirm";
import { FoodPhotoPanel } from "../components/FoodPhotoPanel";

const emptyCustom = { name: "", serving: "1 serving", kcal: "", protein: "", carbs: "", fat: "" };
type AddMode = "library" | "custom" | "photo";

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
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [qty, setQty] = useState(1);
  const [custom, setCustom] = useState(emptyCustom);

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

  const closeAdd = () => {
    setOpen(false);
    setMode("library");
  };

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

  /** Adds the photo-reviewed rows straight to the log as one update. */
  const addPhotoEntries = (newEntries: FoodEntry[]) => {
    if (!newEntries.length) return;
    update((s) => ({ ...s, food: [...s.food, ...newEntries] }));
    notify(`${newEntries.length} ${newEntries.length === 1 ? "item" : "items"} added to ${mealLabel(meal).toLowerCase()} from your photo.`);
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
  };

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
              {water >= waterGoal ? "Daily goal reached." : `${waterGoal - water} ml to go.`}
            </p>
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

          <div className="add-tabs">
            <button className={mode === "library" ? "is-active" : ""} onClick={() => setMode("library")}>
              Food library
            </button>
            <button className={mode === "custom" ? "is-active" : ""} onClick={() => setMode("custom")}>
              Custom entry
            </button>
            <button className={mode === "photo" ? "is-active" : ""} onClick={() => setMode("photo")}>
              <Camera size={13} aria-hidden="true" /> Food photo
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
            <FoodPhotoPanel
              meal={meal}
              mealName={mealLabel(meal)}
              date={today}
              onAdd={addPhotoEntries}
              goProfile={() => go("profile")}
            />
          )}
        </div>
      </Modal>
    </div>
  );
}
