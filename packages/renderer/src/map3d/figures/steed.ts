// The body of a hoofed beast without neck and head (docs/art/models-3d.md, D): the centaurs and the nightmares, finer than
// the mounts of `horse.ts`, on the same measures: the back at 0.46, the chest at z = 0.2, the quarters at z = -0.24.
import type { Kit, Paint } from "../kit";
import { curve } from "../motion";
import type { Pose } from "../rig";
import { lathe, sweep, type V3 } from "../shapes";
import { mix } from "./body";

export interface SteedLook {
  coat: Paint;
  /** The lower legs. */
  shanks: number;
  hoof: number;
  girth?: number;
  /** Where knees and hooves are; a standing horse if left out. Mirrored by `side`. */
  front?: (side: 1 | -1) => { knee: V3; hoof: V3 };
  back?: (side: 1 | -1) => { knee: V3; hoof: V3 };
  /** Drawn at each hoof, in the part of the lower leg. */
  atHoof?(k: Kit, at: V3, front: boolean, side: 1 | -1): void;
}

const standing = (front: boolean) => (side: 1 | -1): { knee: V3; hoof: V3 } => {
  const step = front ? (side > 0 ? 0.03 : -0.022) : side > 0 ? -0.03 : 0.018;
  const z = front ? 0.135 : -0.165;
  return { knee: [side * 0.068, 0.17, z + (front ? 0.014 : -0.036) + step * 0.5], hoof: [side * 0.07, 0.045, z + (front ? 0 : -0.012) + step] };
};

function leg(k: Kit, look: SteedLook, side: 1 | -1, front: boolean): void {
  const g = look.girth ?? 1;
  const z = front ? 0.135 : -0.165;
  const top: V3 = [side * 0.056, front ? 0.35 : 0.36, z];
  const { knee, hoof } = (front ? look.front ?? standing(true) : look.back ?? standing(false))(side);
  const [upper, lower] = front ? ([side > 0 ? "legL" : "legR", side > 0 ? "shinL" : "shinR"] as const) : ([side > 0 ? "legBL" : "legBR", side > 0 ? "shinBL" : "shinBR"] as const);
  k.part(upper, top, () => {
    k.add(sweep([{ at: mix(top, knee, -0.12), w: 0.03 * g, h: (front ? 0.05 : 0.068) * g }, { at: mix(top, knee, 0.3), w: 0.044 * g, h: (front ? 0.05 : 0.066) * g }, { at: mix(top, knee, 0.7), w: 0.032 * g, h: 0.036 * g }, { at: knee, w: 0.027 * g, h: 0.029 * g }], { sides: 7, ends: ["open", 0.012] }), look.coat);
    k.part(lower, knee, () => {
      k.add(sweep([{ at: mix(knee, hoof, -0.04), w: 0.0265 * g, h: 0.028 * g }, { at: mix(knee, hoof, 0.55), w: 0.02 * g, h: 0.021 * g }, { at: mix(knee, hoof, 0.88), w: 0.028 * g, h: 0.03 * g }, { at: hoof, w: 0.024 * g, h: 0.026 * g }], { sides: 6, ends: ["open", "open"] }), look.shanks);
      const way = mix(hoof, knee, -0.33);
      // The hoof goes on along the shank, flat below when the leg stands.
      k.add(sweep([{ at: hoof, w: 0.025 * g, h: 0.028 * g }, { at: [way[0], Math.max(hoof[1] - 0.045, way[1]), way[2] + 0.012], w: 0.036 * g, h: 0.04 * g }], { sides: 6, ends: ["open", 0] }), look.hoof, { shine: 0.25 });
      look.atHoof?.(k, hoof, front, side);
    });
  });
}

export function steed(k: Kit, look: SteedLook): void {
  const g = look.girth ?? 1;
  k.add(sweep([
    { at: [0, 0.38, -0.245], w: 0.05 * g, h: 0.055 },
    { at: [0, 0.376, -0.2], w: 0.092 * g, h: 0.092 },
    { at: [0, 0.37, -0.12], w: 0.102 * g, h: 0.098 },
    { at: [0, 0.36, -0.02], w: 0.093 * g, h: 0.088 },
    { at: [0, 0.362, 0.08], w: 0.098 * g, h: 0.098 },
    { at: [0, 0.372, 0.15], w: 0.094 * g, h: 0.104 },
    { at: [0, 0.385, 0.2], w: 0.068 * g, h: 0.08 },
  ], { sides: 11, ends: [0.022, 0.032] }), look.coat);
  for (const side of [1, -1] as const) for (const front of [true, false]) leg(k, look, side, front);
}

/** A tail of hair that falls from the quarters. */
export function hairTail(k: Kit, colour: Paint): void {
  k.part("tail", [0, 0.42, -0.25], () => k.soft((_x, y) => (0.45 - y) / 0.1, () => k.add(sweep([{ at: [0, 0.43, -0.235], w: 0.02 }, { at: [0, 0.425, -0.285], w: 0.034 }, { at: [0, 0.34, -0.33], w: 0.045, h: 0.04 }, { at: [0, 0.23, -0.335], w: 0.04, h: 0.034 }, { at: [0, 0.13, -0.35], w: 0.004 }], { sides: 6, ends: ["open", "open"] }), colour)));
}

/** Up on the hind legs, and down with both front hooves on the foe. */
export function rear(p: number, high = 0.5): Pose {
  const up = curve(p, [[0, 0], [0.36, 1], [0.58, -0.22], [0.72, -0.18], [1, 0]]) * high;
  const fold = curve(p, [[0, 0], [0.3, 1], [0.42, 1], [0.56, 0], [1, 0]]);
  const reach = curve(p, [[0, 0], [0.34, 0.7], [0.54, 1.1], [0.72, 0.5], [1, 0]]);
  return {
    body: { rx: -up, y: Math.max(0, up) * 0.17, z: curve(p, [[0, 0], [0.36, -0.05], [0.58, 0.05], [1, 0]]) },
    legL: { rx: -reach },
    legR: { rx: -reach * 0.8 },
    shinL: { rx: fold * 1.5 },
    shinR: { rx: fold * 1.15 },
    legBL: { rx: up * 0.95 },
    legBR: { rx: up * 0.8 },
    neck: { rx: up * 0.4 },
    tail: { rx: up * 0.7 },
  };
}
