// A Hell Hound (docs/art/models-3d.md, E): a heavy smooth-haired mastiff, not a wolf. Square jaws, hanging ears, an iron
// collar with spikes; fire in its mouth, in its cracked hide and at the end of its thin tail.
import { type Kit, shape } from "../kit";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { beastLeg, EMBER, eye, FLAME, mix, ring, seam, skin, spike, tongue } from "./chaos";
import { both, shade } from "./soldier";

const COAT = 0x604644;
const DARK = 0x3d2b2b;
const TAN = 0x9a4a2c;
const IRON = 0x8d949e;
const HALF = Math.PI / 2;

const TRUNK: readonly Ring[] = [ring(0, 0.375, -0.255, 0.056, 0.06), ring(0, 0.385, -0.2, 0.09, 0.09), ring(0, 0.395, -0.09, 0.08, 0.075), ring(0, 0.38, 0.03, 0.099, 0.102), ring(0, 0.385, 0.13, 0.113, 0.122), ring(0, 0.415, 0.2, 0.086, 0.1)];
/** Black above, and the glow of its own fire on breast and belly. */
const coat = (_x: number, _y: number, _z: number, n: { y: number }): number => (n.y > 0 ? mix(COAT, DARK, n.y * 1.2) : mix(COAT, 0x8a4430, -n.y * 0.9 - 0.2));

function head(k: Kit): void {
  k.part("head", [0, 0.585, 0.255], () => {
    k.group({ y: 0.605, z: 0.285, rx: 0.12 }, () => {
      // A broad skull with a step down to a square muzzle.
      k.add(sweep([ring(0, 0, -0.06, 0.05, 0.052), ring(0, 0.012, -0.02, 0.079, 0.071), ring(0, 0.01, 0.035, 0.074, 0.062), ring(0, -0.004, 0.06, 0.053, 0.044), ring(0, -0.006, 0.125, 0.051, 0.04), ring(0, -0.004, 0.158, 0.044, 0.033)], { sides: 9, ends: [0.012, 0.008], square: 2.6 }), (_x, y, z) => (z > 0.055 && y < 0.02 ? TAN : COAT));
      k.add(shape.ball(0.021, 6), 0x1b1212, { y: 0.02, z: 0.166, s: [1.15, 0.8, 0.8], shine: 0.5 });
      // Fire in the throat, seen through the open jaws.
      k.add(sweep([ring(0, -0.05, 0.02, 0.042, 0.02), ring(0, -0.05, 0.14, 0.03, 0.013)], { sides: 6 }), 0xffa030, { glow: true });
      both((s) => {
        eye(k, [s * 0.047, 0.027, 0.063], 0.017, 0xffd23a, s, false);
        k.add(sweep([{ at: [s * 0.018, 0.043, 0.074], w: 0.008 }, { at: [s * 0.066, 0.053, 0.044], w: 0.011 }], { sides: 4, ends: [0.004, 0.006] }), DARK);
        // The lips hang down beside the teeth.
        k.add(sweep([{ at: [s * 0.045, -0.028, 0.045], w: 0.012, h: 0.024 }, { at: [s * 0.047, -0.044, 0.1], w: 0.0125, h: 0.028 }, { at: [s * 0.037, -0.032, 0.148], w: 0.01, h: 0.018 }], { sides: 5, ends: [0.006, 0.006] }), TAN);
        spike(k, [s * 0.026, -0.03, 0.15], [s * 0.028, -0.078, 0.158], 0.0085, 0xf7efdc);
        // Folded ears: up from the skull, then over and down.
        const fold: V3[][] = [
          [[s * 0.036, 0.066, -0.03], [s * 0.052, 0.072, 0.012]],
          [[s * 0.082, 0.098, -0.04], [s * 0.09, 0.096, 0.02]],
          [[s * 0.118, 0.052, -0.022], [s * 0.112, 0.05, 0.036]],
          [[s * 0.114, -0.016, 0.018], [s * 0.106, -0.012, 0.036]],
        ];
        if (s < 0) for (const r of fold) r.reverse();
        k.add(sheet(fold, 0.012), DARK);
      });
      k.part("jaw", [0, -0.034, 0.0], () => {
        k.group({ y: -0.036, rx: 0.42 }, () => {
          k.add(sweep([ring(0, -0.016, -0.02, 0.046, 0.022), ring(0, -0.026, 0.05, 0.043, 0.02), ring(0, -0.022, 0.13, 0.036, 0.0165)], { sides: 7, ends: [0.01, 0.01], square: 2.6 }), TAN);
          both((s) => {
            spike(k, [s * 0.026, -0.012, 0.128], [s * 0.028, 0.03, 0.134], 0.008, 0xf7efdc);
            spike(k, [s * 0.034, -0.012, 0.085], [s * 0.036, 0.013, 0.088], 0.007, 0xf7efdc, 3);
          });
          tongue(k, [0, -0.012, 0.07], { height: 0.05, width: 0.02, lean: [0, 0.05], sides: 5, from: 0.2 });
        });
      });
    });
  });
}

export function hellHound(k: Kit): void {
  k.add(sweep(smooth(TRUNK, 9), { sides: 11, ends: [0.025, 0.03] }), coat, { shine: 0.12 });
  // The hide is cracked, and it burns below.
  both((s) => {
    const side = (t: number, a: number): V3 => skin(TRUNK, t, s > 0 ? a : Math.PI - a, 0.001);
    seam(k, [side(3.1, 1.15), side(3.35, 0.7), side(3.05, 0.35), side(3.4, -0.1), side(3.2, -0.6)], 0.0095);
    seam(k, [side(3.35, 0.7), side(3.9, 0.55), side(4.2, 0.85)], 0.008);
    seam(k, [side(2.1, 1.0), side(2.4, 0.5), side(2.1, 0.1), side(2.4, -0.4)], 0.009);
    seam(k, [side(1.05, 1.1), side(1.3, 0.75), side(1.6, 0.8)], 0.0075);
    beastLeg(k, s, true, { top: [0.084, 0.36, 0.13], knee: [0.092, 0.205, 0.105], paw: [0.094, 0.026, 0.135], w: [0.05, 0.034, 0.027], foot: 0.04, coat, sock: (_x, y) => mix(TAN, COAT, (y - 0.06) * 11), claw: 0x2a2020 });
    beastLeg(k, s, false, { top: [0.066, 0.365, -0.185], knee: [0.084, 0.225, -0.125], hock: [0.082, 0.125, -0.23], paw: [0.084, 0.026, -0.19], w: [0.058, 0.036, 0.024], foot: 0.037, coat, sock: (_x, y) => mix(TAN, COAT, (y - 0.06) * 11), claw: 0x2a2020 });
  });
  // Flames along the back.
  for (const [z, y, h] of [[0.1, 0.49, 0.115], [0.0, 0.468, 0.1], [-0.095, 0.455, 0.09], [-0.18, 0.462, 0.075]] as const) tongue(k, [0, y, z], { height: h, width: 0.032, lean: [0, -0.06], from: 0.1 });
  k.part("neck", [0, 0.45, 0.16], () => {
    k.soft((_x, y, z) => (y + z - 0.55) / 0.14, () => k.add(sweep([ring(0, 0.415, 0.13, 0.092, 0.1), ring(0, 0.5, 0.2, 0.081, 0.084), ring(0, 0.585, 0.25, 0.068, 0.07)], { sides: 9, ends: ["open", 0.02] }), coat));
    k.group({ y: 0.512, z: 0.207, rx: 0.62 }, () => {
      k.add(lathe([[0.084, -0.02], [0.094, 0], [0.084, 0.02]], 10, { ends: ["open", "open"] }), IRON, { shine: 0.6 });
      for (let i = 0; i < 7; i++) {
        const a = -HALF + ((i + 0.5) / 7) * Math.PI * 2;
        spike(k, [Math.cos(a) * 0.088, 0, Math.sin(a) * 0.088], [Math.cos(a) * 0.134, 0, Math.sin(a) * 0.134], 0.0125, shade(IRON, 1.2), 4, 0.6);
      }
    });
    head(k);
  });
  k.part("tail", [0, 0.41, -0.26], () => {
    k.add(sweep([ring(0, 0.405, -0.25, 0.024), ring(0, 0.425, -0.32, 0.019), ring(0, 0.5, -0.385, 0.015), ring(0, 0.575, -0.4, 0.011)], { sides: 6, ends: ["open", 0.005] }), COAT);
    tongue(k, [0, 0.55, -0.4], { height: 0.14, width: 0.034, lean: [0, -0.05], fire: { root: FLAME.root, middle: EMBER, tip: FLAME.tip } });
  });
}
