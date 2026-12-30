// Tongues of fire for finished models (docs/art/models-3d.md): each a drop that bends towards its tip, hot at the foot.
import type { Kit } from "../kit";
import { sweep, type V3 } from "../shapes";

export interface FlameLook {
  hot: number;
  mid: number;
  tip: number;
}
/** The violet fire of the dark elves and their nightmares. */
export const VIOLET_FIRE: FlameLook = { hot: 0xffd2ff, mid: 0xc45cff, tip: 0x7a2fe0 };

/** A tongue from `foot` to `tip`, `w` thick at its broadest; `bow` pushes its middle aside. */
export function flame(k: Kit, foot: V3, tip: V3, w: number, look: FlameLook, bow: V3 = [0, 0, 0], sides = 5): void {
  const at = (t: number): V3 => {
    const b = Math.sin(t * Math.PI);
    return [0, 1, 2].map((i) => foot[i]! + (tip[i]! - foot[i]!) * t + bow[i]! * b) as unknown as V3;
  };
  const long = Math.hypot(tip[0] - foot[0], tip[1] - foot[1], tip[2] - foot[2]);
  const along = Math.abs(tip[0] - foot[0]) > long * 0.8;
  k.add(sweep([{ at: at(0), w: w * 0.62 }, { at: at(0.26), w }, { at: at(0.6), w: w * 0.6 }, { at: at(1), w: w * 0.03 }], { sides, ends: [w * 0.3, "open"], side: along ? [0, 0, 1] : [1, 0, 0] }), (x, y, z) => {
    const t = Math.hypot(x - foot[0], y - foot[1], z - foot[2]) / long;
    return t < 0.2 ? look.hot : t < 0.45 ? look.mid : look.tip;
  }, { glow: true });
}
