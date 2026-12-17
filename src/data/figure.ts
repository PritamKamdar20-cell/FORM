import type { MuscleKey } from "../types";

/**
 * Anatomy plates + highlight regions for the muscle figure.
 *
 * The figure is two greyscale anatomy plates (front and back, 838 x 1877,
 * supplied by the project owner and stored in public/figure). Worked muscles
 * are marked by tinting the plates: red for the prime mover, yellow for the
 * supporting muscles, with the plate's own shading and fibre detail showing
 * through (the tint is multiplied onto the drawing and masked to the ink, so
 * the white paper never takes colour).
 *
 * Regions below are soft ellipses placed over one half of the body; the
 * renderer mirrors them across the plate's centre line (so a single list per
 * muscle marks both sides). Coordinates are in plate pixels.
 */
export interface Region {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** rotation in degrees around the region centre */
  rot?: number;
}

export type FigureSide = "front" | "back";

export interface FigureView {
  src: string;
  width: number;
  height: number;
  /** x of the body's centre line; regions are mirrored about it */
  axis: number;
}

export const FIGURE_VIEWS: Record<FigureSide, FigureView> = {
  front: { src: "/figure/front.webp", width: 838, height: 1877, axis: 425.5 },
  back: { src: "/figure/back.webp", width: 838, height: 1877, axis: 418.5 },
};

/** Front plate: shoulders, chest, arms, abs, obliques, hip flexors, quads, calves. */
export const FRONT_REGIONS: Partial<Record<MuscleKey, Region[]>> = {
  delts: [{ cx: 228, cy: 452, rx: 60, ry: 76, rot: -8 }],
  chest: [{ cx: 345, cy: 497, rx: 74, ry: 66, rot: -4 }],
  biceps: [{ cx: 189, cy: 626, rx: 44, ry: 78, rot: 4 }],
  core: [{ cx: 425.5, cy: 730, rx: 68, ry: 138 }],
  obliques: [{ cx: 314, cy: 745, rx: 32, ry: 100, rot: 4 }],
  hips: [{ cx: 297, cy: 1030, rx: 52, ry: 40, rot: 18 }],
  quads: [{ cx: 303, cy: 1166, rx: 78, ry: 108, rot: 3 }],
  calves: [{ cx: 272, cy: 1418, rx: 62, ry: 88, rot: 6 }],
};

/** Back plate: shoulders, upper back, lats, triceps, obliques, glutes, hamstrings, calves. */
export const BACK_REGIONS: Partial<Record<MuscleKey, Region[]>> = {
  back: [{ cx: 340, cy: 480, rx: 74, ry: 80, rot: 10 }],
  delts: [{ cx: 212, cy: 452, rx: 64, ry: 72, rot: -10 }],
  triceps: [{ cx: 172, cy: 598, rx: 46, ry: 78, rot: -6 }],
  lats: [{ cx: 327, cy: 655, rx: 62, ry: 98, rot: 10 }],
  obliques: [{ cx: 300, cy: 765, rx: 34, ry: 62 }],
  glutes: [{ cx: 318, cy: 990, rx: 88, ry: 86 }],
  hams: [{ cx: 300, cy: 1180, rx: 74, ry: 105 }],
  calves: [{ cx: 272, cy: 1418, rx: 72, ry: 84 }],
};

export const FRONT_KEYS: MuscleKey[] = Object.keys(FRONT_REGIONS) as MuscleKey[];
export const BACK_KEYS: MuscleKey[] = Object.keys(BACK_REGIONS) as MuscleKey[];

/**
 * Every placed ellipse for a muscle on a view, both sides: the region as given
 * and its mirror image across the plate's centre line (rotation flipped too).
 */
export function regionsFor(view: FigureSide, muscle: MuscleKey): { cx: number; cy: number; rx: number; ry: number; rot: number }[] {
  const list = (view === "front" ? FRONT_REGIONS : BACK_REGIONS)[muscle] ?? [];
  const axis = FIGURE_VIEWS[view].axis;
  return list.flatMap((r) => [
    { cx: r.cx, cy: r.cy, rx: r.rx, ry: r.ry, rot: r.rot ?? 0 },
    { cx: 2 * axis - r.cx, cy: r.cy, rx: r.rx, ry: r.ry, rot: -(r.rot ?? 0) },
  ]);
}
