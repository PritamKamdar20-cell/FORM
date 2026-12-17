import { useMemo, useState } from "react";
import type { MuscleKey } from "../types";
import { MUSCLE_LABEL } from "../data/motion";
import { BACK_KEYS, FIGURE_VIEWS, FRONT_KEYS, regionsFor, type FigureSide } from "../data/figure";

const BACK_ONLY: MuscleKey[] = ["lats", "back", "glutes", "hams", "triceps"];
const FRONT_ONLY: MuscleKey[] = ["chest", "core", "biceps", "quads", "hips"];

type Side = FigureSide;

/** Soft ellipses for one muscle on the plate, both sides of the body. */
function MuscleRegions({ side, muscle }: { side: Side; muscle: MuscleKey }) {
  return (
    <>
      {regionsFor(side, muscle).map((r, i) => (
        <ellipse key={i} cx={r.cx} cy={r.cy} rx={r.rx} ry={r.ry} transform={r.rot ? `rotate(${r.rot} ${r.cx} ${r.cy})` : undefined} />
      ))}
    </>
  );
}

/**
 * Anatomical muscle figure built on two greyscale anatomy plates (front and
 * back). Worked muscles are marked by tinting the plate: red for the prime
 * mover and yellow for the supporting muscles, with the plate's own shading
 * and fibre lines showing through. The tint is multiplied onto the drawing and
 * masked to the plate's ink, so the white paper stays white. The figure flips
 * to the back automatically when the target muscles sit on the back of the
 * body, and can be flipped by hand, like the anatomy chart in a training book.
 */
export function MuscleFigure({ muscles, patternMuscles }: { muscles: MuscleKey[]; patternMuscles?: MuscleKey[] }) {
  const active = useMemo(() => {
    const list = (muscles.length ? muscles : patternMuscles ?? ["core"]).filter((m): m is MuscleKey => m in MUSCLE_LABEL);
    return Array.from(new Set(list)).slice(0, 3);
  }, [muscles, patternMuscles]);

  const autoSide: Side = useMemo(() => {
    const primary = active[0];
    if (!primary) return "front";
    if (BACK_ONLY.includes(primary) && !FRONT_ONLY.includes(primary)) return "back";
    const frontScore = active.filter((m) => FRONT_ONLY.includes(m)).length;
    const backScore = active.filter((m) => BACK_ONLY.includes(m)).length;
    return backScore > frontScore ? "back" : "front";
  }, [active]);

  const [chosen, setChosen] = useState<Side | null>(null);
  const side = chosen ?? autoSide;
  const view = FIGURE_VIEWS[side];
  const sideKeys = side === "front" ? FRONT_KEYS : BACK_KEYS;

  // The prime mover is always red and the supporting muscles yellow, but each
  // plate can only tint the muscles drawn on it. A muscle that lives on the
  // other plate keeps its place in the legend with an "on back/front" hint.
  const isShown = (m: MuscleKey) => sideKeys.includes(m);
  const primary = active[0];
  const secondary = active.filter((m) => m !== primary && isShown(m));
  const legend = active.map((muscle) => ({
    muscle,
    role: muscle === primary ? ("primary" as const) : isShown(muscle) ? ("secondary" as const) : ("other" as const),
    away: !isShown(muscle),
  }));
  const maskId = `fig-mask-${side}`;

  return (
    <div className="form-demo__map muscle-figure">
      <div className="figure-switch" role="group" aria-label="Figure view">
        <button type="button" className={side === "front" ? "is-on" : ""} aria-pressed={side === "front"} onClick={() => setChosen("front")}>
          Front
        </button>
        <button type="button" className={side === "back" ? "is-on" : ""} aria-pressed={side === "back"} onClick={() => setChosen("back")}>
          Back
        </button>
      </div>

      <svg
        viewBox={`0 0 ${view.width} ${view.height}`}
        className="figure-plate-svg"
        role="img"
        aria-label={`${side === "front" ? "Front" : "Back"} view of a human figure with ${active
          .map((m) => MUSCLE_LABEL[m])
          .join(", ")} highlighted`}
      >
        <defs>
          {/* turns the plate's luminance into a mask: ink and shading stay, white paper drops out */}
          <filter id="figInk" colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values="-3.96 -4.04 -3.96 0 11.4 -3.96 -4.04 -3.96 0 11.4 -3.96 -4.04 -3.96 0 11.4 0 0 0 1 0"
            />
          </filter>
          <filter id="figSoft" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={view.width} height={view.height}>
            <image href={view.src} width={view.width} height={view.height} filter="url(#figInk)" />
          </mask>
        </defs>

        <image href={view.src} width={view.width} height={view.height} className="figure-plate" />

        {/* tint layer: yellow helpers underneath, red prime mover on top */}
        <g className="figure-tint" mask={`url(#${maskId})`}>
          <g filter="url(#figSoft)">
            <g className="figure-tint__secondary">
              {secondary.map((m) => (
                <MuscleRegions key={m} side={side} muscle={m} />
              ))}
            </g>
            <g className="figure-tint__primary">
              {primary && isShown(primary) && <MuscleRegions side={side} muscle={primary} />}
            </g>
          </g>
        </g>
      </svg>

      <ul className="form-demo__muscles">
        {legend.map((item) => (
          <li key={item.muscle} className={`is-${item.role}`}>
            <i aria-hidden="true" />
            {MUSCLE_LABEL[item.muscle]}
            {item.role === "primary" && <em>primary</em>}
            {item.role === "secondary" && <em className="is-secondary">support</em>}
            {item.away && <em className="is-away">{side === "front" ? "on back" : "on front"}</em>}
          </li>
        ))}
      </ul>
    </div>
  );
}
