// The Dread Bat (docs/art/models-3d.md, E): a giant bat, all ears and fangs, whose wings burn along their hems.
import { type Kit, shape } from "../kit";
import { type Ring, sheet, sweep, type V3 } from "../shapes";
import { eye, lerp, mix, ring, spike, tongue, webbed } from "./chaos";
import { both } from "./soldier";

const FUR = 0x7c4c56;
const FUR_DARK = 0x583846;
const RUFF = 0xcc7650;
const WEB_DARK = 0x6b2430;
const WEB_WARM = 0xd85a30;
const PINK = 0xc77a6a;

const TRUNK: readonly Ring[] = [ring(0, 0.27, -0.09, 0.05, 0.05), ring(0, 0.35, -0.06, 0.105, 0.1), ring(0, 0.47, -0.02, 0.145, 0.132), ring(0, 0.59, 0.03, 0.15, 0.135), ring(0, 0.68, 0.06, 0.1, 0.095)];
const fur = (_x: number, y: number, _z: number, n: { z: number }): number => mix(FUR, n.z > 0 ? mix(FUR, RUFF, (y - 0.42) * 3) : FUR_DARK, Math.abs(n.z) * 0.9);

/** A tuft of fur: a flat, pointed lock. */
function lock(k: Kit, at: V3, to: V3, w: number, colour: number): void {
  k.add(sweep([{ at, w: w * 0.9, h: w * 0.5 }, { at: lerp(at, to, 0.4), w, h: w * 0.5 }, { at: to, w: 0.002 }], { sides: 5, ends: ["open", 0.001] }), colour);
}

export function dreadBat(k: Kit): void {
  k.add(sweep(TRUNK, { sides: 13, ends: [0.03, 0.03] }), fur);
  // A shaggy breast and back.
  for (const [n, y, z, r, len, c] of [[7, 0.63, 0.05, 0.125, 0.13, RUFF], [7, 0.545, 0.025, 0.137, 0.12, mix(FUR, RUFF, 0.45)], [6, 0.445, -0.02, 0.13, 0.11, FUR]] as const)
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n - 0.5) * 2.7;
      lock(k, [Math.sin(a) * r, y, z + Math.cos(a) * r * 0.86], [Math.sin(a) * r * 1.02, y - len, z + Math.cos(a) * r * 0.95 + 0.01], 0.038, c);
    }
  for (let i = 0; i < 5; i++) lock(k, [((i % 2) - 0.5) * 0.09, 0.66 - i * 0.075, -0.045 - i * 0.02], [((i % 2) - 0.5) * 0.11, 0.55 - i * 0.075, -0.13 - i * 0.012], 0.05, FUR_DARK);

  both((s) => {
    // Short legs, long toes that hang down to seize.
    k.part(s > 0 ? "legL" : "legR", [s * 0.055, 0.32, -0.05], () => {
      k.add(sweep([ring(s * 0.05, 0.33, -0.055, 0.045), ring(s * 0.078, 0.22, -0.02, 0.033), ring(s * 0.08, 0.13, -0.04, 0.02)], { sides: 7, ends: [0.01, 0.01] }), FUR_DARK);
      for (const a of [-0.6, 0, 0.6]) {
        const [c, d] = [Math.sin(a), Math.cos(a)];
        k.add(sweep([{ at: [s * 0.08, 0.13, -0.04], w: 0.016 }, { at: [s * 0.08 + c * 0.055, 0.105, -0.035 + d * 0.06], w: 0.014 }, { at: [s * 0.08 + c * 0.065, 0.06, -0.035 + d * 0.075], w: 0.0095 }], { sides: 5, ends: [0.01, "open"] }), PINK);
        spike(k, [s * 0.08 + c * 0.065, 0.062, -0.035 + d * 0.075], [s * 0.08 + c * 0.05, 0.008, -0.035 + d * 0.055], 0.0105, 0xeadcbc);
      }
    });
    webbed(k, s, { root: [0.11, 0.63, 0.02], elbow: [0.32, 0.78, -0.07], wrist: [0.5, 0.965, 0.04], tips: [[1.0, 1.02, -0.05], [0.99, 0.72, -0.16], [0.78, 0.5, -0.24], [0.48, 0.38, -0.26]], foot: [0.075, 0.33, -0.11], arm: 0.045, bone: 0x8a3b40, web: (t) => mix(WEB_DARK, WEB_WARM, t * 1.1 - 0.15), sides: 7, rows: 6, cols: 7, cut: 0.2, fire: 0.1, claw: 0.1 });
  });
  k.part("tail", [0, 0.31, -0.09], () => {
    // The skin of the tail, burning too.
    k.add(sheet([[[0.05, 0.31, -0.1], [0, 0.33, -0.12], [-0.05, 0.31, -0.1]], [[0.1, 0.2, -0.16], [0, 0.2, -0.2], [-0.1, 0.2, -0.16]], [[0.085, 0.13, -0.2], [0, 0.17, -0.25], [-0.085, 0.13, -0.2]]], 0.005), WEB_DARK);
    for (const x of [-0.085, 0, 0.085]) k.group({ x, y: x ? 0.145 : 0.18, z: x ? -0.198 : -0.248, rx: -2.5 }, () => tongue(k, [0, 0, 0], { height: 0.11, width: 0.028, from: 0.1, sides: 5 }));
  });

  k.part("head", [0, 0.69, 0.07], () => {
    k.group({ y: 0.765, z: 0.115, s: 1.18 }, () => {
      k.add(sweep([ring(0, -0.005, -0.075, 0.06, 0.06), ring(0, 0.005, -0.025, 0.099, 0.09), ring(0, 0, 0.03, 0.093, 0.08), ring(0, -0.014, 0.075, 0.062, 0.05), ring(0, -0.018, 0.105, 0.045, 0.034)], { sides: 12, ends: [0.015, 0.012] }), (_x, y, z) => (z > 0.07 ? mix(FUR, PINK, 0.55) : mix(FUR, FUR_DARK, y * 9)));
      // The leaf on its nose, two slits.
      k.add(shape.cone(0.026, 0.065, 5), PINK, { y: 0.022, z: 0.107, rx: -0.25, s: [1, 1, 0.45] });
      k.add(sweep([ring(0, -0.05, 0.03, 0.045, 0.017), ring(0, -0.045, 0.098, 0.034, 0.011)], { sides: 7, ends: [0.004, 0.004] }), 0xff7a2a, { glow: true });
      both((s) => {
        k.add(shape.gem(0.007), 0x2a1216, { x: s * 0.014, y: -0.008, z: 0.119 });
        eye(k, [s * 0.054, 0.02, 0.068], 0.028, 0xffc23a, s);
        k.add(sweep([{ at: [s * 0.018, 0.043, 0.086], w: 0.01 }, { at: [s * 0.088, 0.055, 0.035], w: 0.013 }], { sides: 5, ends: [0.005, 0.008] }), FUR_DARK);
        spike(k, [s * 0.027, -0.03, 0.105], [s * 0.029, -0.1, 0.112], 0.0115, 0xf7efdc);
        spike(k, [s * 0.012, -0.036, 0.112], [s * 0.012, -0.06, 0.114], 0.0065, 0xf7efdc);
        // The ears: wide funnels, light inside.
        k.add(sweep([{ at: [s * 0.058, 0.045, -0.015], w: 0.042, h: 0.022 }, { at: [s * 0.108, 0.105, -0.022], w: 0.068, h: 0.024 }, { at: [s * 0.15, 0.165, -0.03], w: 0.042, h: 0.016 }, { at: [s * 0.185, 0.228, -0.038], w: 0.002 }], { sides: 8, ends: ["open", 0.001] }), FUR_DARK);
        k.add(sweep([{ at: [s * 0.066, 0.062, 0.004], w: 0.026, h: 0.012 }, { at: [s * 0.109, 0.11, 0.002], w: 0.047, h: 0.01 }, { at: [s * 0.146, 0.16, -0.014], w: 0.025, h: 0.007 }, { at: [s * 0.17, 0.198, -0.026], w: 0.002 }], { sides: 6, ends: [0.004, 0.001] }), PINK);
        lock(k, [s * 0.088, -0.01, 0.0], [s * 0.125, -0.085, 0.0], 0.034, RUFF);
      });
      k.part("jaw", [0, -0.045, 0.01], () => {
        k.group({ y: -0.05, rx: 0.35 }, () => {
          k.add(sweep([ring(0, -0.012, 0, 0.052, 0.02), ring(0, -0.016, 0.055, 0.044, 0.018), ring(0, -0.01, 0.1, 0.028, 0.012)], { sides: 8, ends: [0.01, 0.01] }), FUR_DARK);
          both((s) => spike(k, [s * 0.021, -0.004, 0.092], [s * 0.022, 0.035, 0.097], 0.0085, 0xf7efdc));
        });
      });
    });
  });
}
