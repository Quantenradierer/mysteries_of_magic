// The blow of the heroes who throw an axe before they strike (docs/art/models-3d.md, F): the left hand hurls the small axe,
// which is the part `x1`, then the right one brings the big one down. The battlefield draws the axe in flight.
import { type Kit, shape } from "../kit";
import { add, curve } from "../motion";
import type { Gait, Pose } from "../rig";
import { lathe, plate } from "../shapes";
import { common } from "./hero-kit-14";
import { DARK_LEATHER, STEEL } from "./soldier";

export const throwAndStrike = (gait: Gait) => (p: number): Pose => {
  const arm = curve(p, [[0, 0], [0.07, -0.75], [0.17, -1.35], [0.28, -0.35], [0.55, -0.1], [1, 0]]);
  // The big axe waits until the small one is gone.
  const late = p < 0.12 ? 0 : (p - 0.12) / 0.88;
  return add(common(gait, "strike", late), {
    armL: { rx: arm },
    foreL: { rx: curve(p, [[0, 0], [0.09, -0.5], [0.2, 0.25], [0.45, 0], [1, 0]]) },
    // Gone as soon as the arm goes forward; the next one is drawn from the belt at the end.
    x1: { s: curve(p, [[0, 1], [0.03, 1], [0.06, 0], [0.84, 0], [0.97, 1], [1, 1]]) },
  });
};

/** The throwing axe in the left hand, its blade to the front. */
export function throwingAxe(k: Kit, blade: number, edge: number, wood: number, band: number): void {
  k.part("x1", [0, 0, 0], () => k.group({ rx: 0.35 }, () => {
    k.add(lathe([[0.0125, -0.075], [0.0105, 0.02], [0.012, 0.155]], 7), wood);
    k.add(lathe([[0.0145, -0.03], [0.0145, 0.03]], 7, { ends: ["open", "open"] }), DARK_LEATHER);
    k.add(shape.box(0.026, 0.05, 0.03), band, { y: 0.126, shine: 0.7 });
    k.add(plate([[0.01, -0.018], [0.05, -0.05], [0.082, -0.058], [0.094, -0.012], [0.086, 0.036], [0.05, 0.022], [0.01, 0.018]], 0.018, 0.007), (x) => (x > 0.07 ? edge : blade), { y: 0.128, ry: -Math.PI / 2, shine: 0.9 });
    k.add(shape.cone(0.012, 0.034, 5), STEEL, { y: 0.128, z: -0.028, rx: -Math.PI / 2, shine: 0.8 });
  }));
}
