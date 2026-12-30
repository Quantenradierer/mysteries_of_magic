// Cockatrices (docs/art/models-3d.md, E): head and legs of a rooster, wings of a dragon, and a snake for a tail.
import { type Kit, shape } from "../kit";
import { plate, sweep, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { blend, between, scales, skinWing, smooth } from "./nature";
import { flesh, lock, pelt, tone } from "./pelt";
import { both, shade } from "./soldier";

const FEATHER = 0x4fc494;
const DEEP = 0x22805f;
const GOLD = 0xf2c650;
const COMB = 0xe03a2a;
const BEAK = 0xf4bd3a;
const SNAKE = 0x6fbf62;

function head(k: Kit): void {
  k.part("head", [0, 0.6, 0.13], () => k.group({ y: 0.635, z: 0.155, s: 1.12 }, () => {
    k.add(flesh([{ at: [0, -0.045, -0.012], w: 0.048, h: 0.05 }, { at: [0, 0, 0], w: 0.066, h: 0.068 }, { at: [0, 0.042, 0], w: 0.05, h: 0.056 }], 5, { sides: 11, ends: ["open", 0.014] }), (_x, y, z) => (z > 0.02 && y < 0.035 ? tone(COMB, FEATHER, (y - 0.018) * 60) : tone(FEATHER, DEEP, -z * 9)));
    k.add(flesh([{ at: [0, 0.012, 0.045], w: 0.036, h: 0.034 }, { at: [0, 0.012, 0.1], w: 0.026, h: 0.025 }, { at: [0, -0.012, 0.145], w: 0.011, h: 0.012 }, { at: [0, -0.045, 0.152], w: 0.002 }], 6, { sides: 8, ends: ["open", 0.001] }), (_x, y) => tone(0x9a6420, BEAK, (y + 0.035) * 22), { shine: 0.3 });
    k.part("jaw", [0, -0.012, 0.05], () => k.add(sweep([{ at: [0, -0.012, 0.045], w: 0.027, h: 0.016 }, { at: [0, -0.024, 0.112], w: 0.004 }], { sides: 5, ends: ["open", 0.002] }), shade(BEAK, 0.82)));
    // The comb: one plate with points.
    k.add(plate([[-0.062, 0.03], [0.05, 0.03], [0.066, 0.075], [0.036, 0.066], [0.022, 0.115], [-0.006, 0.076], [-0.03, 0.118], [-0.046, 0.072], [-0.086, 0.094]], 0.024, 0.006), COMB, { ry: -Math.PI / 2, y: 0.012 });
    both((s) => {
      k.add(sweep([{ at: [s * 0.03, 0.026, 0.058], w: 0.006 }, { at: [s * 0.056, 0.036, 0.038], w: 0.009 }, { at: [s * 0.064, 0.032, 0.008], w: 0.004 }], { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] }), DEEP);
      k.add(shape.ball(0.0185, 8), 0xffe24a, { x: s * 0.055, y: 0.014, z: 0.03, s: [0.55, 1, 1], glow: true });
      k.add(shape.gem(0.0095), 0x1c1a10, { x: s * 0.066, y: 0.014, z: 0.034, s: [0.5, 1.2, 1] });
      k.add(sweep([{ at: [s * 0.014, -0.03, 0.05], w: 0.008 }, { at: [s * 0.019, -0.066, 0.058], w: 0.019 }, { at: [s * 0.018, -0.092, 0.054], w: 0.009 }], { sides: 5, ends: ["open", 0.005] }), COMB);
    });
  }));
}

function leg(k: Kit, s: 1 | -1): void {
  const [hip, knee, ankle]: [V3, V3, V3] = [[s * 0.07, 0.31, -0.02], [s * 0.095, 0.19, 0.03], [s * 0.095, 0.06, -0.01]];
  k.part(s > 0 ? "legL" : "legR", hip, () => {
    k.add(sweep([{ at: [s * 0.06, 0.35, -0.03], w: 0.04, h: 0.055 }, { at: between(hip, knee, 0.4), w: 0.052, h: 0.06 }, { at: knee, w: 0.024 }], { sides: 8, ends: [0.01, 0.01] }), (_x, y) => tone(DEEP, FEATHER, (y - 0.25) * 8));
    // Feather trousers.
    for (const a of [-1.2, 0, 1.2, 2.6]) lock(k, { at: [s * 0.084 + Math.sin(a) * 0.044, 0.262, 0.0 + Math.cos(a) * 0.05], out: [Math.sin(a), 0.1, Math.cos(a)] }, { long: 0.09, w: 0.028, flow: [0, -1, 0.3], lift: 0.12, colour: DEEP, tip: FEATHER });
    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      k.add(sweep([{ at: knee, w: 0.019 }, { at: ankle, w: 0.015 }], { sides: 6, ends: [0.004, 0.004] }), (_x, y) => tone(BEAK, 0xb97a26, Math.abs(Math.sin(y * 130)) * 0.6), { shine: 0.2 });
      for (const a of [-0.6, 0, 0.6, Math.PI]) {
        const [x, z] = [Math.sin(a), Math.cos(a)];
        const long = a > 1 ? 0.6 : 1;
        k.add(sweep([{ at: [ankle[0], ankle[1] - 0.008, ankle[2]], w: 0.016 }, { at: [ankle[0] + x * 0.055 * long, 0.045, ankle[2] + z * 0.055 * long], w: 0.014 }, { at: [ankle[0] + x * 0.1 * long, 0.018, ankle[2] + z * 0.1 * long], w: 0.002 }], { sides: 4, ends: ["open", 0.001] }), (_x, y) => (y < 0.022 ? 0x4a3a22 : BEAK));
      }
      k.add(shape.cone(0.009, 0.045, 4), 0xf2e8d0, { x: ankle[0], y: 0.105, z: ankle[2] - 0.022, rx: -1.7 });
    });
  });
}

function tail(k: Kit): void {
  const line = smooth([{ at: [0, 0.33, -0.13], w: 0.062 }, { at: [0, 0.24, -0.24], w: 0.052 }, { at: [0.02, 0.2, -0.35], w: 0.042 }, { at: [0.035, 0.27, -0.44], w: 0.034 }, { at: [0.025, 0.38, -0.44], w: 0.029 }, { at: [0, 0.45, -0.38], w: 0.03 }], 12);
  const skin = (_x: number, _y: number, z: number): number => (Math.floor(z * 26 + 40) % 2 ? SNAKE : 0x2f7d58);
  k.part("tail", [0, 0.32, -0.12], () => {
    k.soft((_x, _y, z) => (-0.1 - z) / 0.1, () => k.add(sweep(line.slice(0, 6), { sides: 9, ends: ["open", "open"] }), skin, { shine: 0.2 }));
    // The sickle feathers of a rooster fall over the root of the snake.
    for (const [x, high, long, c] of [[0, 0.12, 0.25, DEEP], [0.035, 0.09, 0.23, 0x2b86a0], [-0.035, 0.09, 0.23, 0x2b86a0], [0.06, 0.05, 0.19, FEATHER], [-0.06, 0.05, 0.19, FEATHER]] as const) k.add(flesh([{ at: [x * 0.6, 0.36, -0.1], w: 0.01, h: 0.018 }, { at: [x, 0.38 + high, -0.13 - long * 0.35], w: 0.013, h: 0.034 }, { at: [x * 1.5, 0.35 + high, -0.13 - long * 0.8], w: 0.012, h: 0.03 }, { at: [x * 1.9, 0.24 + high * 0.8, -0.13 - long], w: 0.002, h: 0.002 }], 6, { sides: 4, ends: ["open", "open"] }), (_x, _y, z) => tone(c, GOLD, (-z - 0.13 - long * 0.7) * 9), { shine: 0.2 });
    k.part("tailEnd", line[5]!.at, () => {
      k.soft((_x, _y, z) => (line[4]!.at[2] - z) / 0.06, () => k.add(sweep(line.slice(5), { sides: 9, ends: ["open", 0.01] }), skin, { shine: 0.2 }));
      // The snake's head looks back over the bird.
      k.group({ x: 0, y: 0.462, z: -0.365, rx: 0.1, ry: 0.5 }, () => {
        k.add(sweep([{ at: [0, 0, -0.02], w: 0.026, h: 0.024 }, { at: [0, 0.008, 0.015], w: 0.044, h: 0.027 }, { at: [0, 0, 0.058], w: 0.026, h: 0.018 }], { sides: 7, ends: [0.006, 0.012] }), SNAKE);
        both((s) => {
          k.add(shape.gem(0.011), 0xffd23c, { x: s * 0.029, y: 0.022, z: 0.028, glow: true });
          k.add(sweep([{ at: [s * 0.002, -0.004, 0.066], w: 0.005 }, { at: [s * 0.003, -0.004, 0.1], w: 0.0045 }, { at: [s * 0.019, 0.002, 0.128], w: 0.002 }], { sides: 3 }), COMB);
        });
      });
    });
  });
}

function cockatrice(k: Kit): void {
  const body = [{ at: [0, 0.445, 0.13] as V3, w: 0.07 }, { at: [0, 0.4, 0.1] as V3, w: 0.108, h: 0.11 }, { at: [0, 0.36, 0.03] as V3, w: 0.12, h: 0.118 }, { at: [0, 0.34, -0.06] as V3, w: 0.1, h: 0.095 }, { at: [0, 0.33, -0.15] as V3, w: 0.06, h: 0.056 }];
  k.add(sweep(smooth(body, 9), { sides: 12, ends: [0.02, 0.02] }), (_x, y) => blend(0xe8dc90, FEATHER, (y - 0.26) * 9));
  // Feathers in rows, golden on the breast, green over the back.
  pelt(k, smooth(body, 9), [{ t: 0.26, from: -3.0, to: -0.14, n: 7 }, { t: 0.42, from: -3.3, to: 0.16, n: 8 }, { t: 0.6, from: -3.6, to: 0.46, n: 8 }], (t, turn) => ({ long: 0.075, w: 0.03, flow: [0, -0.15, -1], lift: 0.16, colour: tone(FEATHER, GOLD, Math.sin(turn) * 0.8), tip: tone(DEEP, 0xf6e6a0, Math.sin(turn) * 1.2) }));
  k.part("neck", [0, 0.43, 0.09], () => {
    k.soft((_x, y) => (y - 0.4) / 0.12, () => {
      k.add(sweep([{ at: [0, 0.4, 0.085], w: 0.092, h: 0.09 }, { at: [0, 0.5, 0.115], w: 0.07, h: 0.066 }, { at: [0, 0.61, 0.145], w: 0.05, h: 0.048 }], { sides: 9, ends: ["open", "open"] }), DEEP);
      // The hackles: pointed feathers fall over breast and back.
      scales(k, [{ at: [0, 0.625, 0.147], w: 0.052 }, { at: [0, 0.53, 0.122], w: 0.074 }, { at: [0, 0.43, 0.095], w: 0.112 }], { rows: 3, sides: 12, tip: 0.034, stand: 1.12, shine: 0.1, colour: (i) => [GOLD, 0xd8a63a, 0x7fc070][i]! });
    });
    head(k);
  });
  tail(k);
  both((s) => {
    leg(k, s);
    skinWing(k, s, { root: [0.075, 0.43, 0.0], elbow: [0.19, 0.56, -0.1], wrist: [0.27, 0.77, -0.05], tips: [[0.47, 0.82, -0.12], [0.49, 0.57, -0.21], [0.33, 0.39, -0.25]], foot: [0.055, 0.34, -0.12], bone: DEEP, skin: 0x3f9f7c, edge: 0xf6dc7c, thick: 0.023 });
  });
}
export const COCKATRICES: Finished = { gait: { walk: "fly", strike: "bite" }, build: cockatrice, plain: true };
