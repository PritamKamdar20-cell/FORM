import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, CloudUpload, Droplets, Dumbbell, Flame, LockKeyhole, LogIn } from "lucide-react";
import { SignInButton } from "@clerk/react";
import { EMAIL_CONTACT, MAKER, SOCIAL_CONTACTS } from "../data/about";
import { clerkPublishableKey, profileUrl } from "../lib/clerk";
import { useCloud } from "../lib/cloud";
import { BrandGlyph } from "./BrandGlyph";
import type { ActivityKey, DietType, Goal, Profile, Sex, Units } from "../types";
import { DIETS, DIET_KEYS } from "../data/diet";
import { SuccessBurst } from "./SuccessBurst";
import { ageHint, ageOn, todayISO } from "../lib/age";
import {
  ACTIVITY,
  GOALS,
  bmi,
  bmiBand,
  calorieTarget,
  cmToIn,
  formatHeight,
  formatWeight,
  inchesToCm,
  kgToLb,
  lbToKg,
  macros,
  tdee,
  waterTarget,
} from "../lib/calc";

const ACTIVITY_KEYS: ActivityKey[] = ["sedentary", "light", "moderate", "high", "athlete"];
const GOAL_KEYS: Goal[] = ["lose", "maintain", "gain"];

/**
 * Sign in before setup: on a new device the backup is loaded as soon as Clerk
 * signs the person in, and this screen is replaced by the app with their data.
 */
function OnboardCloud() {
  const { state, retry, loadSaved } = useCloud();
  if (!clerkPublishableKey()) return null;

  if (state.kind === "checking") {
    return (
      <div className="onboard__cloud" role="status">
        <CloudUpload size={16} aria-hidden="true" />
        <span>Signed in — looking for your saved data…</span>
      </div>
    );
  }
  if (state.kind === "off") {
    return (
      <section className="onboard__cloud onboard__cloud--account" aria-labelledby="onboard-cloud-title">
        <span className="onboard__cloud-icon" aria-hidden="true">
          <CloudUpload size={18} />
        </span>
        <div className="onboard__cloud-copy">
          <p className="onboard__cloud-title" id="onboard-cloud-title">
            Already have an account?
          </p>
          <p className="onboard__cloud-text">
            Sign in and your profile, logs and plans from your other device come back on this one.
          </p>
        </div>
        <SignInButton mode="modal" fallbackRedirectUrl={profileUrl()} signUpFallbackRedirectUrl={profileUrl()}>
          <button type="button" className="btn btn--ink onboard__cloud-btn">
            <LogIn size={14} aria-hidden="true" /> Sign in
          </button>
        </SignInButton>
      </section>
    );
  }
  if (state.kind === "paused") {
    return (
      <div className="onboard__cloud onboard__cloud--warn" role="status">
        <CloudUpload size={16} aria-hidden="true" />
        <span>
          Signed in as <strong>{state.email}</strong>, but this device already has its own data. Load your saved data to
          replace it.
        </span>
        <button type="button" className="btn btn--ghost onboard__cloud-btn" onClick={() => void loadSaved()}>
          Load saved data
        </button>
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="onboard__cloud onboard__cloud--warn" role="alert">
        <CloudUpload size={16} aria-hidden="true" />
        <span>{state.message}</span>
        <button type="button" className="btn btn--ghost onboard__cloud-btn" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <div className="onboard__cloud" role="status">
      <CloudUpload size={16} aria-hidden="true" />
      <span>
        Signed in as <strong>{state.email}</strong>. Your backup is on — finish setup and your profile is saved under your
        email.
      </span>
    </div>
  );
}

export function Onboarding({ onDone }: { onDone: (profile: Profile) => void }) {
  const [step, setStep] = useState(0);
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [sex, setSex] = useState<Sex>("male");
  const [birthDate, setBirthDate] = useState("");
  const [units, setUnits] = useState<Units>("metric");
  const [heightCm, setHeightCm] = useState(175);
  const [weightKg, setWeightKg] = useState(74);
  const [activity, setActivity] = useState<ActivityKey>("moderate");
  const [goal, setGoal] = useState<Goal>("maintain");
  const [diet, setDiet] = useState<DietType>("nonveg");
  const [finishing, setFinishing] = useState(false);

  const fullName = [firstName.trim(), middleName.trim(), lastName.trim()].filter(Boolean).join(" ");

  const profile: Profile = {
    name: fullName || "Athlete",
    sex,
    birthDate,
    heightCm,
    weightKg,
    activity,
    goal,
    units,
    diet,
  };

  const age = ageOn(birthDate);
  const validBirth = Boolean(birthDate) && age >= 13 && age <= 100;
  const validStep0 = firstName.trim().length > 0 && validBirth;
  const validStep1 = heightCm >= 120 && heightCm <= 230 && weightKg >= 35 && weightKg <= 250;
  const bmiValue = bmi(weightKg, heightCm);
  const band = bmiBand(bmiValue);
  const macro = macros(profile);
  const maintenance = tdee(profile);
  const target = calorieTarget(profile);
  const water = waterTarget(profile);

  const next = () => {
    if (step === 0 && validStep0) setStep(1);
    else if (step === 1 && validStep1) setStep(2);
  };

  const heightIn = cmToIn(heightCm);
  const feet = Math.floor(heightIn / 12);
  const inches = Math.round(heightIn % 12);
  const shownWeight = units === "metric" ? Math.round(weightKg * 10) / 10 : Math.round(kgToLb(weightKg) * 10) / 10;

  return (
    <div className="onboard">
      <aside className="onboard__brand">
        <div className="brand brand--light">
          <span className="brand__mark" aria-hidden="true">
            <i />
          </span>
          <span className="brand__word">FORM</span>
        </div>

        <div className="onboard__pitch">
          <p className="kicker">Your personal fitness desk</p>
          <h1>
            Train.
            <br />
            Fuel.
            <br />
            <span>Repeat.</span>
          </h1>
          <p className="onboard__lede">
            One place for the numbers that actually move the needle — calories, protein, water and
            the work you put in.
          </p>
        </div>

        <ul className="onboard__features">
          <li>
            <span className="feature-icon"><Flame size={16} /></span>
            <div>
              <strong>Calories &amp; macros</strong>
              <p>Targets from your body, not a random chart.</p>
            </div>
          </li>
          <li>
            <span className="feature-icon"><Droplets size={16} /></span>
            <div>
              <strong>Water &amp; daily habits</strong>
              <p>A simple log you can keep up with.</p>
            </div>
          </li>
          <li>
            <span className="feature-icon"><Dumbbell size={16} /></span>
            <div>
              <strong>Sets, reps &amp; history</strong>
              <p>Log each set and watch the numbers add up.</p>
            </div>
          </li>
        </ul>

        <div className="onboard__proof">
          <div className="onboard__mini">
            <span>Maintenance</span>
            <strong>2,540</strong>
            <small>kcal / day</small>
          </div>
          <div className="onboard__mini">
            <span>Protein</span>
            <strong>142</strong>
            <small>g / day</small>
          </div>
          <div className="onboard__mini">
            <span>Water</span>
            <strong>3.0</strong>
            <small>L / day</small>
          </div>
        </div>

        <p className="onboard__privacy">
          <LockKeyhole size={14} /> Private by design. Saved in this browser; sign in to back it up under your email.
        </p>

        <div className="onboard__maker">
          <span>
            Built by <strong>{MAKER.name}</strong>
          </span>
          <span className="onboard__maker-links">
            {SOCIAL_CONTACTS.map((channel) => (
              <a
                key={channel.id}
                href={channel.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${channel.label}: ${channel.handle} (opens in a new tab)`}
                title={`${channel.label}: ${channel.handle}`}
              >
                <BrandGlyph kind={channel.id} size={14} />
              </a>
            ))}
            <a href={EMAIL_CONTACT.href} aria-label={`Email: ${EMAIL_CONTACT.handle}`} title={`Email: ${EMAIL_CONTACT.handle}`}>
              <BrandGlyph kind="email" size={14} />
            </a>
          </span>
        </div>
      </aside>

      <main className="onboard__form">
        <OnboardCloud />
        <div className="onboard__top">
          <div className="steps" aria-label="Setup progress">
            {["About you", "Your body", "Your numbers"].map((label, i) => (
              <button
                key={label}
                type="button"
                className={`step ${i === step ? "is-current" : ""} ${i < step ? "is-done" : ""}`}
                onClick={() => i < step && setStep(i)}
                aria-current={i === step ? "step" : undefined}
                disabled={i > step}
              >
                <span>{i < step ? <Check size={12} /> : i + 1}</span>
                {label}
              </button>
            ))}
          </div>
          <span className="onboard__step-count">Step {step + 1} of 3</span>
        </div>

        {step === 0 && (
          <section className="form-step" key="s0">
            <p className="kicker">Let's start with you</p>
            <h2 className="form-step__title">Who is training?</h2>
            <p className="form-step__hint">This shapes your baseline. You can change it any time.</p>

            <div className="field-pair field-pair--name">
              <label className="field">
                <span>First name</span>
                <input
                  autoFocus
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="e.g. Arjun"
                  maxLength={30}
                  autoComplete="given-name"
                />
              </label>
              <label className="field">
                <span>
                  Middle name <em className="field-optional">optional</em>
                </span>
                <input
                  type="text"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                  placeholder="e.g. Kumar"
                  maxLength={30}
                  autoComplete="additional-name"
                />
              </label>
              <label className="field">
                <span>
                  Last name <em className="field-optional">optional</em>
                </span>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="e.g. Sharma"
                  maxLength={30}
                  autoComplete="family-name"
                />
              </label>
            </div>

            <fieldset className="field-group">
              <legend>Biological sex</legend>
              <div className="choice-row">
                {(["male", "female"] as Sex[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`choice ${sex === s ? "is-active" : ""}`}
                    onClick={() => setSex(s)}
                    aria-pressed={sex === s}
                  >
                    {s === "male" ? "Male" : "Female"}
                  </button>
                ))}
              </div>
              <p className="field-note">Used for the BMR equation only.</p>
            </fieldset>

            <div className="field-pair">
              <label className="field">
                <span>Date of birth</span>
                <input
                  type="date"
                  value={birthDate}
                  max={todayISO()}
                  min="1900-01-01"
                  onChange={(e) => setBirthDate(e.target.value)}
                  aria-describedby="dob-hint"
                />
                <small id="dob-hint" className={`field-hint ${birthDate && !validBirth ? "is-warn" : ""}`}>
                  {ageHint(birthDate)}
                </small>
              </label>
              <fieldset className="field-group">
                <legend>Units</legend>
                <div className="choice-row">
                  {(["metric", "imperial"] as Units[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      className={`choice ${units === u ? "is-active" : ""}`}
                      onClick={() => setUnits(u)}
                      aria-pressed={units === u}
                    >
                      {u === "metric" ? "kg / cm" : "lb / ft"}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="form-actions">
              <span className="form-actions__hint">
                {validStep0 ? "Baseline ready." : "Add your name and the date you were born."}
              </span>
              <button className="btn btn--primary" onClick={next} disabled={!validStep0}>
                Continue <ArrowRight size={17} />
              </button>
            </div>
          </section>
        )}

        {step === 1 && (
          <section className="form-step" key="s1">
            <p className="kicker">The raw input</p>
            <h2 className="form-step__title">Your body, today.</h2>
            <p className="form-step__hint">Use a morning weight. It does not need to be perfect — just consistent.</p>

            <div className="field-pair">
              {units === "metric" ? (
                <label className="field">
                  <span>Height (cm)</span>
                  <input
                    type="number"
                    min={120}
                    max={230}
                    value={Math.round(heightCm)}
                    onChange={(e) => setHeightCm(Number(e.target.value))}
                  />
                </label>
              ) : (
                <div className="field">
                  <span>Height</span>
                  <div className="split-input">
                    <label>
                      <input
                        type="number"
                        min={3}
                        max={7}
                        value={feet}
                        onChange={(e) => setHeightCm(inchesToCm(Number(e.target.value) * 12 + inches))}
                        aria-label="Height feet"
                      />
                      <small>ft</small>
                    </label>
                    <label>
                      <input
                        type="number"
                        min={0}
                        max={11}
                        value={inches}
                        onChange={(e) => setHeightCm(inchesToCm(feet * 12 + Number(e.target.value)))}
                        aria-label="Height inches"
                      />
                      <small>in</small>
                    </label>
                  </div>
                </div>
              )}
              <label className="field">
                <span>Weight ({units === "metric" ? "kg" : "lb"})</span>
                <input
                  type="number"
                  min={units === "metric" ? 35 : 77}
                  max={units === "metric" ? 250 : 550}
                  step={0.1}
                  value={shownWeight}
                  onChange={(e) => setWeightKg(units === "metric" ? Number(e.target.value) : lbToKg(Number(e.target.value)))}
                />
              </label>
            </div>

            <fieldset className="field-group">
              <legend>How active is a normal week?</legend>
              <div className="activity-list">
                {ACTIVITY_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`activity-option ${activity === key ? "is-active" : ""}`}
                    onClick={() => setActivity(key)}
                    aria-pressed={activity === key}
                  >
                    <span className="activity-option__dot" />
                    <span>
                      <strong>{ACTIVITY[key].label}</strong>
                      <small>{ACTIVITY[key].note}</small>
                    </span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="field-group">
              <legend>How do you eat?</legend>
              <div className="choice-row">
                {DIET_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`choice ${diet === key ? "is-active" : ""}`}
                    onClick={() => setDiet(key)}
                    aria-pressed={diet === key}
                  >
                    {DIETS[key].short}
                  </button>
                ))}
              </div>
              <p className="field-note">{DIETS[diet].note}</p>
            </fieldset>

            <fieldset className="field-group">
              <legend>What are we chasing?</legend>
              <div className="goal-row">
                {GOAL_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`goal-option ${goal === key ? "is-active" : ""}`}
                    onClick={() => setGoal(key)}
                    aria-pressed={goal === key}
                  >
                    <span className="goal-option__phase">{GOALS[key].phase}</span>
                    <strong>{GOALS[key].label}</strong>
                    <small>{GOALS[key].blurb}</small>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="form-actions">
              <button className="btn btn--ghost" onClick={() => setStep(0)}>
                <ArrowLeft size={16} /> Back
              </button>
              <button className="btn btn--primary" onClick={next} disabled={!validStep1}>
                See my numbers <ArrowRight size={17} />
              </button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="form-step form-step--result" key="s2">
            <p className="kicker">Your starting line</p>
            <h2 className="form-step__title">
              {profile.name}, here is your baseline.
            </h2>
            <p className="form-step__hint">
              {formatHeight(heightCm, units)} · {formatWeight(weightKg, units)} · {age} years · {GOALS[goal].label} · {DIETS[diet].short}
            </p>

            <div className="result-hero">
              <div className="result-bmi">
                <span>BMI</span>
                <strong>{bmiValue.toFixed(1)}</strong>
                <em className={`tag tag--${band.tone}`}>{band.label}</em>
              </div>
              <div className="result-target">
                <span>Daily calorie target</span>
                <strong>{target.toLocaleString()}</strong>
                <small>maintenance {maintenance.toLocaleString()} kcal</small>
              </div>
            </div>

            <div className="result-grid">
              <div>
                <span>Protein</span>
                <strong>{macro.protein} g</strong>
                <small>{Math.round((macro.protein * 4 / target) * 100)}% of calories</small>
              </div>
              <div>
                <span>Carbs</span>
                <strong>{macro.carbs} g</strong>
                <small>training fuel</small>
              </div>
              <div>
                <span>Fat</span>
                <strong>{macro.fat} g</strong>
                <small>hormones &amp; satiety</small>
              </div>
              <div>
                <span>Water</span>
                <strong>{(water / 1000).toFixed(1)} L</strong>
                <small>{water} ml target</small>
              </div>
            </div>

            <div className="result-note">
              <strong>How we got there.</strong> Mifflin–St Jeor BMR × {ACTIVITY[activity].factor} activity,{" "}
              {goal === "lose" ? "minus 400 kcal" : goal === "gain" ? "plus 300 kcal" : "at maintenance"}. Protein is set
              by bodyweight; fat at 27% of calories; carbs fill the rest. These are starting points, not prescriptions.
            </div>

            <div className="form-actions">
              <button className="btn btn--ghost" onClick={() => setStep(1)}>
                <ArrowLeft size={16} /> Adjust
              </button>
              <button className="btn btn--primary btn--lg" onClick={() => setFinishing(true)}>
                Enter my dashboard <ArrowRight size={17} />
              </button>
            </div>
            <p className="disclaimer">
              FORM is a general fitness tool, not medical advice. If you are pregnant, managing a condition or
              recovering from injury, check your plan with a professional.
            </p>
          </section>
        )}
      </main>
      <SuccessBurst
        show={finishing}
        title={`You're set, ${profile.name}.`}
        note="Opening your dashboard…"
        onDone={() => onDone(profile)}
      />
    </div>
  );
}
