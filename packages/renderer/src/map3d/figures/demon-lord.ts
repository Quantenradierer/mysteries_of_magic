// The Demon Lord (docs/art/models-3d.md, E): a towering dark crimson demon on hooves, with great violet wings, ram's horns, a
// crown of flame, gold plates on shoulders and loins, and fire in the raised left hand.
import { type Kit, type Paint, shape } from "../kit";
import { curve, LOOSE } from "../motion";
import type { Gait } from "../rig";
import { lathe, plate, sheet, smooth, sweep, type V3 } from "../shapes";
import { type Fire, tongue as lick } from "./chaos";
import { arm, batWing, clawHand, leg, rake, tint } from "./fiends";
import type { Finished } from "./finished";
import { both, cap, GOLD, shade } from "./soldier";

const SKIN = 0xb02c44;
const BACK = 0x8c2a4e;
const HORN = 0xe9dcc4;
const CLAW = 0xf0e4cc;
const IRON = 0x6a5a78;
const FIRE: Fire = { root: 0xffee9a, middle: 0xffa52a, tip: 0xe8481a };

const hide: Paint = (_x, _y, _z, n) => tint(SKIN, BACK, (-n.z + n.y * 0.2 - 0.25) * 1.3);
/** Arms and legs darken towards the claws. */
const limb: Paint = (x, y, z, n) => tint(0x7c1f3e, hide(x, y, z, n), Math.abs(x) > 0.2 ? (y - 0.44) * 7 : (y - 0.1) * 5);

const RULE: Gait = {
  walk: "hover",
  strike: "slash",
  shoot: "cast",
  own: {
    strike: (p) => rake(p, { high: 1.6, lean: 0.26, forward: 0.09 }),
    // The fire in its left hand grows, goes back behind the shoulder, and is hurled.
    shoot(p) {
      const armL = curve(p, [[0, 0], [LOOSE * 0.75, 0.95], [LOOSE + 0.05, -0.75], [0.62, -0.62], [1, 0]]);
      const turn = curve(p, [[0, 0], [LOOSE * 0.75, 0.4], [LOOSE + 0.05, -0.42], [0.62, -0.36], [1, 0]]);
      const lean = curve(p, [[0, 0], [LOOSE * 0.75, -0.16], [LOOSE + 0.05, 0.22], [0.62, 0.18], [1, 0]]);
      return {
        body: { rx: lean },
        chest: { ry: turn },
        head: { ry: -turn * 0.8, rx: -lean * 0.6 },
        armL: { rx: armL * 0.55 },
        foreL: { rx: -armL * 0.55 },
        armR: { rx: lean * 0.8, rz: -Math.abs(turn) * 0.4 },
        spark: { s: curve(p, [[0, 1], [LOOSE * 0.9, 1.6], [LOOSE + 0.04, 0.25], [0.66, 0.25], [1, 1]]) },
        legL: { rx: lean },
        legR: { rx: -lean * 0.8 },
      };
    },
  },
};

/** One tongue of flame, bright at its foot. */
const tongue = (k: Kit, at: V3, height: number, width: number, bend: number): void => lick(k, at, { height, width, lean: [bend, 0], curl: bend < 0 ? -0.35 : 0.35, fire: FIRE, sides: 5 });

function head(k: Kit): void {
  k.part("head", [0, 0.8, 0.03], () => k.group({ y: 0.888, z: 0.06, s: 1.46 }, () => {
    k.add(sweep([{ at: [0, -0.078, 0.034], w: 0.022, h: 0.02 }, { at: [0, -0.056, 0.022], w: 0.043, h: 0.042 }, { at: [0, -0.02, 0.006], w: 0.06, h: 0.058 }, { at: [0, 0.02, -0.002], w: 0.062, h: 0.06 }, { at: [0, 0.052, -0.006], w: 0.046, h: 0.048 }], { sides: 12, ends: [0.012, 0.01] }), hide);
    k.add(shape.cone(0.012, 0.044, 5), shade(SKIN, 1.12), { y: -0.012, z: 0.066, rx: -0.2 });
    // A chin like a dagger, a mouth with fangs.
    k.add(sweep([{ at: [0, -0.078, 0.046], w: 0.018 }, { at: [0, -0.112, 0.058], w: 0.001 }], { sides: 5, ends: [0.004, "open"] }), 0x4c1a34);
    k.add(shape.box(0.05, 0.01, 0.012), 0x3c0e1c, { y: -0.044, z: 0.057 });
    both((s) => {
      k.add(shape.cone(0.006, 0.026, 4), 0xfffaf0, { x: s * 0.016, y: -0.054, z: 0.063, rx: Math.PI });
      k.add(shape.rock(0.0165), 0x3c0e1c, { x: s * 0.027, y: 0.006, z: 0.05, s: [1.2, 0.8, 0.5] });
      k.add(shape.ball(0.0115, 7), 0xffb52e, { x: s * 0.027, y: 0.005, z: 0.0565, s: [1.3, 0.75, 0.6], rz: s * 0.4, glow: true });
      k.add(sweep([{ at: [s * 0.005, 0.012, 0.064], w: 0.008 }, { at: [s * 0.03, 0.028, 0.058], w: 0.01 }, { at: [s * 0.056, 0.036, 0.028], w: 0.005 }], { sides: 5, ends: [0.003, 0.003] }), 0x4c1a34);
      // Ram's horns: back, down round the ears and forward to the points.
      const horn: readonly [number, number, number, number][] = [[0.038, 0.034, 0, 0.026], [0.076, 0.074, -0.022, 0.028], [0.114, 0.072, -0.052, 0.026], [0.14, 0.03, -0.06, 0.023], [0.146, -0.018, -0.036, 0.018], [0.142, -0.04, 0.012, 0.012], [0.15, -0.032, 0.058, 0.001]];
      k.add(sweep(smooth(horn.map(([x, y, z, w]) => ({ at: [s * x, y, z] as V3, w })), 9), { sides: 7, ends: ["open", "open"] }), (x, y, z) => (Math.sin((Math.abs(x) + y * 0.4 - z) * 150) > 0.55 ? shade(HORN, 0.72) : HORN), { shine: 0.25 });
    });
    // The crown: a band of gold, and flames all round it.
    k.add(lathe([[0.058, 0.03], [0.064, 0.042], [0.058, 0.056]], 12, { ends: ["open", "open"] }), GOLD, { z: -0.004, shine: 0.7 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      tongue(k, [Math.sin(a) * 0.044, 0.05, Math.cos(a) * 0.042 - 0.004], i === 0 ? 0.15 : i % 2 ? 0.105 : 0.125, 0.0265, Math.sin(a) * 0.024);
    }
  }));
}

function build(k: Kit): void {
  k.part("chest", [0, 0.47, 0], () => {
    k.soft((_x, y) => (y - 0.43) / 0.09, () => {
      k.add(sweep([{ at: [0, 0.4, -0.012], w: 0.082, h: 0.07 }, { at: [0, 0.47, -0.004], w: 0.096, h: 0.078 }, { at: [0, 0.56, 0.008], w: 0.128, h: 0.092 }, { at: [0, 0.66, 0.012], w: 0.184, h: 0.114 }, { at: [0, 0.735, 0.01], w: 0.176, h: 0.098 }, { at: [0, 0.79, 0.02], w: 0.082, h: 0.07 }, { at: [0, 0.83, 0.03], w: 0.046, h: 0.044 }], { sides: 16, ends: [0.02, "open"], square: 2.2 }), hide);
      both((s) => {
        k.add(shape.ball(0.066, 9), SKIN, { x: s * 0.066, y: 0.68, z: 0.095, s: [1.12, 0.76, 0.55], rz: s * 0.12 });
        // The broad muscles of the back.
        k.add(shape.ball(0.066, 6), BACK, { x: s * 0.078, y: 0.66, z: -0.078, s: [0.95, 1.2, 0.55], rz: s * 0.35 });
        for (const y of [0.51, 0.555, 0.6]) k.add(shape.ball(0.031, 6), SKIN, { x: s * 0.03, y, z: 0.0745 + (y - 0.51) * 0.17, s: [1, 0.7, 0.6] });
      });
      // Fire shows through cracks in the breast.
      const crack = (line: readonly V3[]): void => void k.add(sweep(line.map((at, i) => ({ at, w: i === 0 || i === line.length - 1 ? 0.002 : 0.0065 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), 0xffa030, { glow: true });
      crack([[0, 0.735, 0.108], [0.007, 0.7, 0.124], [-0.006, 0.665, 0.128], [0.004, 0.62, 0.118]]);
      crack([[-0.006, 0.665, 0.127], [-0.045, 0.69, 0.133], [-0.09, 0.678, 0.129]]);
      crack([[0.007, 0.7, 0.123], [0.05, 0.706, 0.13], [0.092, 0.688, 0.128]]);
    });
    both((s) => {
      // Lapped shoulder plates with gold rims and spikes.
      k.part(s > 0 ? "x1" : "x2", [s * 0.19, 0.74, 0], () => k.group({ x: s * 0.194, y: 0.755, z: 0.006, rz: -s * 0.42 }, () => {
        for (let i = 1; i >= 0; i--) {
          k.add(cap(0.084 - i * 0.006, 0.066, 11), IRON, { x: s * i * 0.02, y: -i * 0.036, shine: 0.6 });
          k.add(lathe([[0.085 - i * 0.006, -0.028], [0.088 - i * 0.006, -0.018], [0.084 - i * 0.006, -0.01]], 11, { ends: ["open", "open"] }), GOLD, { x: s * i * 0.02, y: -i * 0.036, shine: 0.7 });
        }
        k.add(sweep([{ at: [0, 0.03, 0], w: 0.024 }, { at: [s * 0.012, 0.09, 0], w: 0.015 }, { at: [s * -0.008, 0.15, 0], w: 0.001 }], { sides: 6, ends: ["open", "open"] }), HORN, { shine: 0.25 });
        k.add(shape.cone(0.016, 0.07, 5), HORN, { x: s * 0.056, y: 0.036, rz: -s * 0.9, shine: 0.25 });
      }));
      batWing(k, s, { root: [0.075, 0.71, -0.075], elbow: [0.29, 0.92, -0.17], wrist: [0.45, 1.1, -0.13], tips: [[0.86, 1.17, -0.22], [0.92, 0.84, -0.32], [0.78, 0.53, -0.38], [0.5, 0.36, -0.36]], foot: [0.06, 0.45, -0.075], bone: 0x5c3a66, inner: 0x6a4480, outer: 0xb069c4, thick: 0.026, cut: 0.22, cols: 5, rows: 4, sides: 5, claw: HORN });
    });
    arm(k, -1, [0.19, 0.715, 0.01], [0.3, 0.565, -0.02], [0.305, 0.44, 0.1], [0.074, 0.08, 0.05, 0.068, 0.041], limb, 10, (at, from) => { bracer(k, at, from); clawHand(k, -1, at, from, { size: 0.07, skin: 0x9a2844, claw: CLAW, long: 1.1, spread: 0.55, curl: [0, -0.6, 0.4], sides: 5 }); }, true);
    arm(k, 1, [0.19, 0.715, 0.01], [0.315, 0.6, 0.02], [0.345, 0.725, 0.13], [0.074, 0.08, 0.05, 0.068, 0.041], limb, 10, (at, from) => {
      bracer(k, at, from);
      clawHand(k, 1, at, from, { size: 0.066, skin: 0x9a2844, claw: CLAW, long: 0.95, spread: 0.85, curl: [0, 0.9, 0.1], sides: 5 });
      k.part("spark", [0.36, 0.815, 0.16], () => {
        k.add(shape.rock(0.04, 1), 0xffd25a, { x: 0.36, y: 0.83, z: 0.16, glow: true });
        for (let i = 0; i < 4; i++) tongue(k, [0.36 + Math.sin(i * 1.57 + 0.4) * 0.026, 0.83, 0.16 + Math.cos(i * 1.57 + 0.4) * 0.024], i % 2 ? 0.12 : 0.16, 0.035, Math.sin(i * 1.57 + 0.4) * 0.026);
      });
    }, true);
    head(k);
  });
  both((s) => leg(k, s, [0.074, 0.41, -0.01], [0.112, 0.27, 0.052], [0.108, 0.14, -0.062], [0.112, 0.07, -0.024], [0.084, 0.094, 0.052, 0.054, 0.034], limb, 10, ([x, , z]) => {
    // Hooves of iron.
    k.add(sweep([{ at: [x, 0.012, z + 0.022], w: 0.06, h: 0.07 }, { at: [x, 0.05, z + 0.01], w: 0.051, h: 0.056 }, { at: [x, 0.085, z], w: 0.037, h: 0.038 }], { sides: 9, ends: [0, "open"] }), IRON, { shine: 0.4 });
    k.add(sweep([{ at: [x, 0.076, z + 0.002], w: 0.044 }, { at: [x, 0.096, z - 0.006], w: 0.043 }], { sides: 9, ends: [0, 0] }), GOLD, { shine: 0.7 });
  }, true));
  // A belt with a skull of gold, and cloth before and behind.
  k.add(sweep([{ at: [0, 0.402, -0.008], w: 0.114, h: 0.096 }, { at: [0, 0.446, -0.006], w: 0.108, h: 0.09 }], { sides: 14, ends: [0, 0] }), IRON, { shine: 0.5 });
  k.add(plate([[0, -0.036], [0.024, -0.012], [0.03, 0.018], [0.014, 0.034], [-0.014, 0.034], [-0.03, 0.018], [-0.024, -0.012]], 0.02, 0.005), GOLD, { y: 0.424, z: 0.098, s: 1.25, shine: 0.7 });
  for (const f of [1, -1] as const) {
    const row = (t: number, rag = 0): V3[] => [-1, -0.5, 0, 0.5, 1].map((a, i) => [a * (0.058 + t * 0.014), 0.41 - t * 0.2 - (i === 2 ? rag : i % 2 ? rag * 0.4 : 0), f * (0.088 + t * 0.03 - a * a * 0.016)]);
    const rows = [row(1, 0.05), row(0.86, 0.045), row(0.4), row(0)];
    k.add(sheet(f > 0 ? rows : rows.map((r) => r.reverse()), 0.006), (_x, y) => (y < 0.232 ? GOLD : 0x6a4480), { crisp: true });
  }
  k.part("tail", [0, 0.42, -0.06], () => {
    k.soft((_x, _y, z) => (-0.05 - z) / 0.08, () => k.add(sweep(smooth([{ at: [0, 0.42, -0.05], w: 0.042 }, { at: [-0.02, 0.32, -0.16], w: 0.036 }, { at: [-0.09, 0.22, -0.25], w: 0.029 }], 4), { sides: 7, ends: ["open", "open"] }), hide));
    k.part("tailEnd", [-0.09, 0.22, -0.25], () => {
      k.add(sweep(smooth([{ at: [-0.09, 0.22, -0.25], w: 0.029 }, { at: [-0.21, 0.13, -0.3], w: 0.024 }, { at: [-0.35, 0.12, -0.27], w: 0.019 }, { at: [-0.44, 0.18, -0.2], w: 0.014 }], 6), { sides: 7, ends: ["open", "open"] }), hide);
      for (const a of [-0.7, 0, 0.7]) k.add(shape.cone(0.015, 0.085, 5), HORN, { x: -0.452 + Math.sin(-a) * 0.026, y: 0.21 + Math.cos(a) * 0.012, z: -0.19, rz: a, shine: 0.25 });
    });
  });
}

/** A gold-rimmed iron cuff before the hand. */
function bracer(k: Kit, at: V3, from: V3): void {
  const p = (t: number): V3 => [at[0] + (from[0] - at[0]) * t, at[1] + (from[1] - at[1]) * t, at[2] + (from[2] - at[2]) * t];
  k.add(sweep([{ at: p(0.08), w: 0.049 }, { at: p(0.5), w: 0.067 }], { sides: 9, ends: [0, 0] }), IRON, { shine: 0.6 });
  for (const t of [0.08, 0.46]) k.add(sweep([{ at: p(t), w: 0.052 + t * 0.036 }, { at: p(t + 0.09), w: 0.053 + t * 0.038 }], { sides: 9, ends: [0, 0] }), GOLD, { shine: 0.7 });
}

export const demonLord: Finished = { gait: RULE, build, plain: true, wide: true, lift: 0.14 };
