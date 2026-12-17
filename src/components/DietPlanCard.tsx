import { RefreshCw, Sparkles } from "lucide-react";
import type { DietPlan } from "../types";
import { fitPlan } from "../data/foods";

export function DietPlanCard({
  plan,
  target,
  onCycle,
  showMeals = true,
  dietLabel,
}: {
  plan: DietPlan;
  target: number;
  onCycle?: () => void;
  showMeals?: boolean;
  dietLabel?: string;
}) {
  const fit = fitPlan(plan, target);
  return (
    <div className="diet-card">
      <div className="diet-card__top">
        <span className="diet-card__badge">
          <Sparkles size={14} /> Coach's plate{dietLabel ? ` · ${dietLabel}` : ""}
        </span>
        {onCycle && (
          <button className="text-btn" onClick={onCycle}>
            <RefreshCw size={14} /> Change
          </button>
        )}
      </div>
      <h3>{plan.title}</h3>
      <p className="diet-card__blurb">{plan.blurb}</p>
      <div className="diet-card__nums">
        <div>
          <strong>{plan.totals.kcal}</strong>
          <span>kcal</span>
        </div>
        <div>
          <strong>{Math.round(plan.totals.protein)}</strong>
          <span>protein</span>
        </div>
        <div>
          <strong>{Math.round(plan.totals.carbs)}</strong>
          <span>carbs</span>
        </div>
        <div>
          <strong>{Math.round(plan.totals.fat)}</strong>
          <span>fat</span>
        </div>
      </div>
      {fit.kind === "fit" && (
        <p className="diet-card__fit">
          Lands on your {target.toLocaleString()} kcal target — no top-up needed.
        </p>
      )}

      {fit.kind === "add" && (
        <div className="diet-addons">
          <p className="diet-addons__head">
            This menu is {Math.round(target - plan.totals.kcal)} kcal short, so add:
          </p>
          <ul>
            {fit.addOns.map((addOn) => (
              <li key={addOn.item.name}>
                <span>
                  {addOn.count > 1 ? `${addOn.count} × ` : ""}
                  {addOn.item.name}
                </span>
                <em>+{addOn.item.kcal * addOn.count} kcal</em>
              </li>
            ))}
          </ul>
          <p className="diet-addons__total">
            = {fit.finalKcal.toLocaleString()} kcal, {fit.finalProtein} g protein · target {target.toLocaleString()}
          </p>
        </div>
      )}

      {fit.kind === "trim" && (
        <div className="diet-addons">
          <p className="diet-addons__head">
            Target is below this menu, so serve about ×{fit.trimFactor} of each portion — keep the protein source
            intact, and scale the rest.
          </p>
          <p className="diet-addons__total">
            ≈ {fit.finalKcal.toLocaleString()} kcal, {fit.finalProtein} g protein · target {target.toLocaleString()}
          </p>
        </div>
      )}
      {showMeals && (
        <div className="diet-card__meals">
          {plan.meals.map((m) => (
            <div className="diet-meal" key={m.key}>
              <div className="diet-meal__head">
                <span>{m.label}</span>
                <small>{m.items.reduce((s, i) => s + i.kcal, 0)} kcal</small>
              </div>
              <ul>
                {m.items.map((item) => (
                  <li key={item.name}>
                    <span>{item.name}</span>
                    <em>{item.amount}</em>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
