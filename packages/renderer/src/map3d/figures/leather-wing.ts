// Wings of skin over fingers for the flying beasts of this list (docs/art/models-3d.md): one build, shaped by its points.
import type { Kit } from "../kit";
import { sheet, sweep, type V3 } from "../shapes";
import { mix } from "./body";
import { followsFinger, nearBone } from "./pelt";

export const blend = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};

export interface WingLook {
  /** The left wing's points; the right one mirrors them. */
  root: V3;
  elbow: V3;
  wrist: V3;
  /** Ends of the fingers, the foremost first. */
  tips: readonly V3[];
  /** Where the skin meets the flank. */
  foot: V3;
  /** How thick the arm is at its root. */
  arm: number;
  finger: number;
  bone: number;
  /** The skin at the wrist and at the hem. */
  skin: readonly [number, number];
  claw?: number;
  /** How deep the hem is cut between the fingers. */
  cut?: number;
  /** How far the fingers bow outwards. */
  bow?: number;
}

export function leatherWing(k: Kit, s: 1 | -1, look: WingLook): void {
  const m = ([x, y, z]: V3): V3 => [s * x, y, z];
  const [root, elbow, wrist, foot] = [look.root, look.elbow, look.wrist, look.foot].map(m) as [V3, V3, V3, V3];
  const tips = look.tips.map(m);
  const { arm, finger: thick, bone, cut = 0.2, bow = 0.05 } = look;
  const reach = Math.max(...tips.map((t) => Math.hypot(t[0] - wrist[0], t[1] - wrist[1], t[2] - wrist[2])));
  // Dark beside the bones; between them the sun shines through.
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], reach * 0.15);
  const paint = (x: number, y: number, z: number): number => blend(blend(look.skin[0], look.skin[1], (Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach - 0.2) * 1.2), bone, near(x, y, z) * 0.6);
  const skin = { thin: 0.45 };
  const finger = (i: number, t: number): V3 => {
    const p = mix(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * bow * (1 - (i / tips.length) * 0.5);
    return [p[0] + s * b * 0.35, p[1] + b, p[2] - b * 0.3];
  };
  const last = tips.length - 1;
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep([{ at: mix(root, elbow, -0.12), w: arm * 1.15 }, { at: mix(root, elbow, 0.5), w: arm * 0.82 }, { at: elbow, w: arm * 0.56 }], { sides: 7, ends: ["open", arm * 0.3], side: [0, 0, 1] }), bone);
    k.add(sweep([{ at: elbow, w: arm * 0.56 }, { at: mix(elbow, wrist, 0.5), w: arm * 0.54 }, { at: wrist, w: arm * 0.42 }], { sides: 7, ends: ["open", arm * 0.3], side: [0, 0, 1] }), bone);
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      tips.forEach((_, i) => k.add(sweep([0, 0.33, 0.66, 1].map((t) => ({ at: finger(i, t), w: thick * (1 - t * 0.75) })), { sides: 4, ends: ["open", thick * 0.6], side: [0, 0, 1] }), bone));
      for (let i = 0; i < last; i++) {
        const rows = [0, 0.3, 0.62, 1].map((t) => [0, 0.25, 0.5, 0.75, 1].map((u): V3 => {
          const arc = Math.sin(u * Math.PI);
          const [a, b] = [finger(i, t * (1 - cut * arc)), finger(i + 1, t * (1 - cut * arc))];
          const p = mix(a, b, u);
          return [p[0], p[1] - 0.016 * arc * t, p[2] - 0.04 * arc * t];
        }));
        if (s < 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0.004), paint, skin);
      }
      if (look.claw !== undefined) k.add(sweep([{ at: wrist, w: arm * 0.34 }, { at: [wrist[0], wrist[1] + arm * 1.1, wrist[2] + arm * 0.8], w: arm * 0.24 }, { at: [wrist[0] - s * arm * 0.3, wrist[1] + arm * 1.7, wrist[2] + arm * 1.9], w: 0.002 }], { sides: 5, ends: ["open", "open"] }), look.claw, { shine: 0.3 });
      // The skin to the flank follows the arm on one side and the last finger on the other.
      k.soft(followsFinger([foot, root, elbow, wrist], (t) => finger(last, t)), () => {
        const along = (u: number): V3 => (u < 0.5 ? mix(root, elbow, u * 2) : mix(elbow, wrist, u * 2 - 1));
        const rows = [0, 0.33, 0.67, 1].map((t) => [0, 0.25, 0.5, 0.75, 1].map((u): V3 => {
          const arc = Math.sin(u * Math.PI);
          const p = u === 1 ? finger(last, t) : mix(along(u), mix(foot, tips[last]!, u), t * (1 - cut * arc));
          return [p[0], p[1], p[2] - 0.03 * arc * t];
        }));
        if (s > 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0.004), paint, skin);
      });
    });
  });
}
