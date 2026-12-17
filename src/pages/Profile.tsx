import { useEffect, useState } from "react";
import { Check, RotateCcw, Scale, ShieldAlert, Trash2 } from "lucide-react";
import type { ActivityKey, DietType, Goal, Profile, Sex, Units } from "../types";
import type { PageAPI } from "../lib/pageTypes";
import { emptyState } from "../lib/store";
import {
  ACTIVITY,
  GOALS,
  bmi,
  bmiBand,
  calorieTarget,
  cmToIn,
  formatHeight,
  formatWeight,
  healthyWeightRange,
  inchesToCm,
  kgToLb,
  lbToKg,
  macros,
  tdee,
  waterTarget,
} from "../lib/calc";
import { Modal } from "../components/ui";
import { DIETS, DIET_KEYS } from "../data/diet";
import { ageHint, ageOf, todayISO } from "../lib/age";
import { AccountPanel } from "../components/AccountPanel";
import { MAX_STEP_LENGTH_CM, MIN_STEP_LENGTH_CM, defaultStepLengthCm } from "../lib/steps";

const ACTIVITY_KEYS: ActivityKey[] = ["sedentary", "light", "moderate", "high", "athlete"];
const GOAL_KEYS: Goal[] = ["lose", "maintain", "gain"];

/**
 * Splits a saved full name into its parts: one word is the first name, two
 * words are first + last, three or more keep everything between as the middle
 * name (so "Asha Mary Rao" → Asha / Mary / Rao and "Asha Rao" → Asha / — / Rao).
 */
function splitName(full: string): { first: string; middle: string; last: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: "", middle: "", last: "" };
  if (parts.length === 1) return { first: parts[0], middle: "", last: "" };
  return { first: parts[0], middle: parts.slice(1, -1).join(" "), last: parts[parts.length - 1] };
}

const joinName = (first: string, middle: string, last: string) =>
  [first.trim(), middle.trim(), last.trim()].filter(Boolean).join(" ");

export function ProfilePage({ profile, update, notify }: PageAPI) {
  const [form, setForm] = useState<Profile>(profile);
  const [firstName, setFirstName] = useState(() => splitName(profile.name).first);
  const [middleName, setMiddleName] = useState(() => splitName(profile.name).middle);
  const [lastName, setLastName] = useState(() => splitName(profile.name).last);
  const [resetOpen, setResetOpen] = useState(false);

  useEffect(() => {
    setForm(profile);
    const parts = splitName(profile.name);
    setFirstName(parts.first);
    setMiddleName(parts.middle);
    setLastName(parts.last);
  }, [profile]);

  const setNameParts = (first: string, middle: string, last: string) => {
    setFirstName(first);
    setMiddleName(middle);
    setLastName(last);
    setForm((f) => ({ ...f, name: joinName(first, middle, last) }));
  };

  const preview = form;
  const bmiValue = bmi(preview.weightKg, preview.heightCm);
  const band = bmiBand(bmiValue);
  const macro = macros(preview);
  const target = calorieTarget(preview);
  const maintenance = tdee(preview);
  const water = waterTarget(preview);
  const range = healthyWeightRange(preview.heightCm);
  const age = ageOf(form);
  const valid =
    firstName.trim().length > 0 &&
    age >= 13 &&
    age <= 100 &&
    form.heightCm >= 120 &&
    form.heightCm <= 230 &&
    form.weightKg >= 35 &&
    form.weightKg <= 250 &&
    form.stepLengthCm >= MIN_STEP_LENGTH_CM &&
    form.stepLengthCm <= MAX_STEP_LENGTH_CM;

  const dirty = JSON.stringify(form) !== JSON.stringify(profile);
  const heightIn = cmToIn(form.heightCm);
  const feet = Math.floor(heightIn / 12);
  const inches = Math.round(heightIn % 12);
  const shownWeight = form.units === "imperial" ? Math.round(kgToLb(form.weightKg) * 10) / 10 : Math.round(form.weightKg * 10) / 10;
  const shownStepLength = form.units === "imperial" ? Math.round(cmToIn(form.stepLengthCm) * 10) / 10 : Math.round(form.stepLengthCm);
  const estimatedStep = defaultStepLengthCm(form.heightCm, form.sex);

  const save = () => {
    if (!valid) {
      notify("Check your name, age, height, weight and step length before saving.", "warn");
      return;
    }
    update((s) => ({ ...s, profile: { ...form, name: joinName(firstName, middleName, lastName) } }));
    notify("Profile saved. Targets recalculated.");
  };

  const resetAll = () => {
    update(() => ({ ...emptyState, food: [], water: {}, workouts: [], threads: [], activeThread: null, plans: [] }));
    setResetOpen(false);
    notify("All local data cleared.", "warn");
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="kicker">Profile · your inputs</p>
          <h1>
            Your body, your numbers.
            <span className="page-head__sub">Change the inputs; the targets do the math.</span>
          </h1>
        </div>
        <div className="head-badges">
          <span className={`tag tag--${band.tone}`}>{GOALS[form.goal].phase} phase</span>
          <button className="btn btn--primary" onClick={save} disabled={!valid}>
            <Check size={17} /> Save changes
          </button>
        </div>
      </header>

      <div className="profile-grid">
        <form
          className="panel profile-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <fieldset className="profile-section">
            <legend>Identity</legend>
            <div className="field-pair field-pair--quad">
              <label className="field">
                <span>First name</span>
                <input
                  value={firstName}
                  maxLength={30}
                  autoComplete="given-name"
                  onChange={(e) => setNameParts(e.target.value, middleName, lastName)}
                />
              </label>
              <label className="field">
                <span>
                  Middle name <em className="field-optional">optional</em>
                </span>
                <input
                  value={middleName}
                  maxLength={30}
                  autoComplete="additional-name"
                  placeholder="Add a middle name"
                  onChange={(e) => setNameParts(firstName, e.target.value, lastName)}
                />
              </label>
              <label className="field">
                <span>
                  Last name <em className="field-optional">optional</em>
                </span>
                <input
                  value={lastName}
                  maxLength={30}
                  autoComplete="family-name"
                  placeholder="Add a last name"
                  onChange={(e) => setNameParts(firstName, middleName, e.target.value)}
                />
              </label>
              <label className="field">
                <span>Date of birth</span>
                <input
                  type="date"
                  value={form.birthDate}
                  max={todayISO()}
                  min="1900-01-01"
                  onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                />
                <small className="field-hint">{ageHint(form.birthDate)}</small>
              </label>
            </div>
            <div className="field-pair">
              <fieldset className="field-group">
                <legend>Biological sex</legend>
                <div className="choice-row">
                  {(["male", "female"] as Sex[]).map((s) => (
                    <button key={s} type="button" className={`choice ${form.sex === s ? "is-active" : ""}`} onClick={() => setForm({ ...form, sex: s })} aria-pressed={form.sex === s}>
                      {s === "male" ? "Male" : "Female"}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="field-group">
                <legend>Units</legend>
                <div className="choice-row">
                  {(["metric", "imperial"] as Units[]).map((u) => (
                    <button key={u} type="button" className={`choice ${form.units === u ? "is-active" : ""}`} onClick={() => setForm({ ...form, units: u })} aria-pressed={form.units === u}>
                      {u === "metric" ? "kg / cm" : "lb / ft"}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          </fieldset>

          <fieldset className="profile-section">
            <legend>Body</legend>
            <div className="field-pair">
              {form.units === "metric" ? (
                <label className="field">
                  <span>Height (cm)</span>
                  <input type="number" min={120} max={230} value={Math.round(form.heightCm)} onChange={(e) => setForm({ ...form, heightCm: Number(e.target.value) })} />
                </label>
              ) : (
                <div className="field">
                  <span>Height</span>
                  <div className="split-input">
                    <label>
                      <input type="number" min={3} max={7} value={feet} onChange={(e) => setForm({ ...form, heightCm: inchesToCm(Number(e.target.value) * 12 + inches) })} aria-label="Height feet" />
                      <small>ft</small>
                    </label>
                    <label>
                      <input type="number" min={0} max={11} value={inches} onChange={(e) => setForm({ ...form, heightCm: inchesToCm(feet * 12 + Number(e.target.value)) })} aria-label="Height inches" />
                      <small>in</small>
                    </label>
                  </div>
                </div>
              )}
              <label className="field">
                <span>Weight ({form.units === "metric" ? "kg" : "lb"})</span>
                <input
                  type="number"
                  min={form.units === "metric" ? 35 : 77}
                  max={form.units === "metric" ? 250 : 550}
                  step={0.1}
                  value={shownWeight}
                  onChange={(e) => setForm({ ...form, weightKg: form.units === "metric" ? Number(e.target.value) : lbToKg(Number(e.target.value)) })}
                />
              </label>
            </div>
            <p className="inline-help">
              Healthy range for {formatHeight(form.heightCm, form.units)}: {formatWeight(range.min, form.units, 0)}–{formatWeight(range.max, form.units, 0)}. Use a morning weight and update it fortnightly.
            </p>
            <label className="field profile-step-length">
              <span>Step length ({form.units === "metric" ? "cm" : "in"})</span>
              <input
                type="number"
                min={form.units === "metric" ? MIN_STEP_LENGTH_CM : Math.round(cmToIn(MIN_STEP_LENGTH_CM))}
                max={form.units === "metric" ? MAX_STEP_LENGTH_CM : Math.round(cmToIn(MAX_STEP_LENGTH_CM))}
                step={form.units === "metric" ? 1 : 0.5}
                value={Number.isFinite(shownStepLength) ? shownStepLength : ""}
                onChange={(e) =>
                  setForm({
                    ...form,
                    stepLengthCm: form.units === "metric" ? Number(e.target.value) : inchesToCm(Number(e.target.value)),
                  })
                }
              />
              <small className="field-hint">
                One normal step, heel to heel. Average for your height and sex: {form.units === "metric" ? `${estimatedStep} cm` : `${cmToIn(estimatedStep).toFixed(1)} in`}.{" "}
                {Math.round(form.stepLengthCm) !== estimatedStep && (
                  <button type="button" className="text-btn" onClick={() => setForm({ ...form, stepLengthCm: estimatedStep })}>
                    Use estimate
                  </button>
                )}
                Steps on Today are distance covered ÷ step length.
              </small>
            </label>
          </fieldset>

          <fieldset className="profile-section">
            <legend>Activity</legend>
            <div className="activity-grid">
              {ACTIVITY_KEYS.map((key) => (
                <button key={key} type="button" className={`activity-option ${form.activity === key ? "is-active" : ""}`} onClick={() => setForm({ ...form, activity: key })} aria-pressed={form.activity === key}>
                  <span className="activity-option__dot" />
                  <span>
                    <strong>{ACTIVITY[key].label}</strong>
                    <small>{ACTIVITY[key].note}</small>
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="profile-section">
            <legend>Diet</legend>
            <div className="choice-row">
              {DIET_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`choice ${form.diet === key ? "is-active" : ""}`}
                  onClick={() => setForm({ ...form, diet: key as DietType })}
                  aria-pressed={form.diet === key}
                >
                  {DIETS[key].label}
                </button>
              ))}
            </div>
            <p className="inline-help">{DIETS[form.diet].note} Meal plans and the coach follow this.</p>
          </fieldset>

          <fieldset className="profile-section">
            <legend>Goal</legend>
            <div className="goal-row">
              {GOAL_KEYS.map((key) => (
                <button key={key} type="button" className={`goal-option ${form.goal === key ? "is-active" : ""}`} onClick={() => setForm({ ...form, goal: key })} aria-pressed={form.goal === key}>
                  <span className="goal-option__phase">{GOALS[key].phase}</span>
                  <strong>{GOALS[key].label}</strong>
                  <small>{GOALS[key].blurb}</small>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="profile-actions">
            <button type="button" className="btn btn--ghost" onClick={() => setForm(profile)} disabled={!dirty}>
              <RotateCcw size={15} /> Revert
            </button>
            <button type="submit" className="btn btn--primary" disabled={!valid || !dirty}>
              <Check size={16} /> Save changes
            </button>
          </div>
        </form>

        <aside className="profile-side">
          <section className="preview-card">
            <p className="kicker">Live preview</p>
            <div className="preview-card__bmi">
              <span>BMI</span>
              <strong>{bmiValue.toFixed(1)}</strong>
              <em className={`tag tag--${band.tone}`}>{band.label}</em>
            </div>
            <div className="preview-card__main">
              <span>Daily calorie target</span>
              <strong>{target.toLocaleString()}</strong>
              <small>maintenance {maintenance.toLocaleString()} kcal · BMR {Math.round(maintenance / ACTIVITY[form.activity].factor)}</small>
            </div>
            <div className="preview-card__macros">
              <div><span>Protein</span><strong>{macro.protein}g</strong></div>
              <div><span>Carbs</span><strong>{macro.carbs}g</strong></div>
              <div><span>Fat</span><strong>{macro.fat}g</strong></div>
              <div><span>Water</span><strong>{(water / 1000).toFixed(1)}L</strong></div>
            </div>
            <p className="preview-card__note">{band.note}</p>
          </section>

          <section className="panel formula-card">
            <div className="section-head">
              <div>
                <p className="kicker">Under the hood</p>
                <h2>How targets are set</h2>
              </div>
              <Scale size={18} />
            </div>
            <ul>
              <li><span>BMR</span><em>10 × kg + 6.25 × cm − 5 × age {form.sex === "male" ? "+ 5" : "− 161"}</em></li>
              <li><span>Maintenance</span><em>BMR × {ACTIVITY[form.activity].factor}</em></li>
              <li><span>Target</span><em>{GOALS[form.goal].delta === 0 ? "maintenance" : `${GOALS[form.goal].delta > 0 ? "+" : ""}${GOALS[form.goal].delta} kcal`}</em></li>
              <li><span>Protein</span><em>{form.goal === "lose" ? "2.0" : form.goal === "gain" ? "1.8" : "1.7"} g/kg</em></li>
              <li><span>Fat</span><em>27% of calories</em></li>
              <li><span>Water</span><em>35 ml/kg + activity</em></li>
            </ul>
            <p className="formula-card__note">Estimates, not lab measurements. Track the two-week trend and adjust by 100–150 kcal if the scale stalls.</p>
          </section>

          <AccountPanel profileName={profile.name} />

          <section className="panel danger-card">
            <div className="section-head">
              <div>
                <p className="kicker">Data</p>
                <h2>Start fresh</h2>
              </div>
              <ShieldAlert size={18} />
            </div>
            <p>
              Clears your profile, food, water, workouts, plans and chat history. Signed in, it also clears the copy
              saved to your account. This cannot be undone.
            </p>
            <button className="btn btn--danger btn--block" onClick={() => setResetOpen(true)}>
              <Trash2 size={16} /> Reset all data
            </button>
          </section>

          <p className="profile-disclaimer">
            FORM is a general fitness tool, not medical advice. If you are pregnant, managing a health condition or
            recovering from injury, work with a qualified professional before changing your intake or training.
          </p>
        </aside>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset everything?"
        description="Your profile, every log and every saved plan will be removed. If you are signed in, the copy in your account is cleared too."
      >
        <div className="confirm-actions">
          <button className="btn btn--ghost" onClick={() => setResetOpen(false)}>Cancel</button>
          <button className="btn btn--danger" onClick={resetAll}>
            <Trash2 size={15} /> Yes, reset all
          </button>
        </div>
      </Modal>
    </div>
  );
}
