// The unicorn (docs/art/models-3d.md, E, Life): lighter than the troops' horses (`horse.ts`), so it has a body of its own:
// long legs, an arched neck, one foreleg raised, a silver mane and tail in locks, and the horn with its winding.
import { CatmullRomCurve3, Vector3 } from "three";
import { type Kit, shape } from "../kit";
import { add, curve, envelope, poseOf } from "../motion";
import type { Gait } from "../rig";
import { lathe, type Ring, sweep, type V3 } from "../shapes";
import { flesh, tone } from "./pelt";
import { both, shade } from "./soldier";

const COAT = 0xffffff;
const DUSK = 0xd9cbee;
const MANE = 0xd3c4ee;
const LIGHT_MANE = 0xefe9fb;
const HOOF = 0xa894c4;
const HORN = 0xfff0c4;
const GOLD = 0xe2ab3c;

/** How far the raised foreleg is off the straight one; a gallop puts it down first. */
const RAISED = 0.72;
const FOLDED = 1.35;

function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const raised = front && s < 0;
  const z = front ? 0.13 : -0.165;
  const step = front ? 0.012 : s > 0 ? -0.045 : 0.018;
  const top: V3 = [s * 0.05, 0.415, z];
  const knee: V3 = [s * 0.058, front ? 0.205 : 0.215, z + (front ? 0.012 : -0.045) + step * 0.5];
  const heel: V3 = [s * 0.06, 0.056, z + (front ? 0.004 : -0.03) + step];
  // A bent leg is the straight one turned at the hip and at the knee.
  const turn = ([x, y, d]: V3, [, py, pz]: V3, a: number): V3 => [x, py + (y - py) * Math.cos(a) - (d - pz) * Math.sin(a), pz + (y - py) * Math.sin(a) + (d - pz) * Math.cos(a)];
  const [bend, fold] = raised ? [-RAISED, FOLDED] : [0, 0];
  const at = (p: V3, low: boolean): V3 => turn(low ? turn(p, knee, fold) : p, top, bend);
  const names = front ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const) : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], top, () => {
    k.add(sweep([{ at: at([s * 0.044, 0.45, z], false), w: 0.032, h: front ? 0.05 : 0.07 }, { at: at([s * 0.052, 0.345, z + (front ? 0.002 : 0.004)], false), w: 0.036, h: front ? 0.042 : 0.06 }, { at: at([s * 0.056, 0.265, (z + knee[2]) / 2], false), w: 0.025, h: front ? 0.029 : 0.035 }, { at: at(knee, false), w: 0.0215, h: 0.0245 }], { sides: 8, ends: ["open", 0.012] }), COAT);
    k.part(names[1], at(knee, false), () => {
      k.add(sweep([{ at: at(knee, true), w: 0.021, h: 0.024 }, { at: at([s * 0.059, 0.13, (knee[2] + heel[2]) / 2], true), w: 0.0155, h: 0.0175 }, { at: at(heel, true), w: 0.021, h: 0.023 }], { sides: 7, ends: ["open", "open"] }), (_x, y) => tone(DUSK, COAT, (y - 0.06) * 8));
      // Hair over the hoof.
      k.add(sweep([{ at: at([heel[0], 0.076, heel[2]], true), w: 0.018, h: 0.02 }, { at: at([heel[0], 0.03, heel[2] - 0.004], true), w: 0.034, h: 0.037 }], { sides: 7, ends: ["open", "open"] }), LIGHT_MANE, { facet: true });
      k.group({ x: heel[0], y: at([0, 0, heel[2] + 0.008], true)[1], z: at([0, 0, heel[2] + 0.008], true)[2], rx: bend + fold }, () => k.add(lathe([[0.0325, 0], [0.024, 0.044]], 8, { ends: [0, "open"] }), HOOF, { shine: 0.3 }));
    });
  });
}

/** A lock of hair through `points`, thick in its middle, its end a point. */
function lock(k: Kit, points: readonly V3[], w: number, colour: number, flat = 0.5): void {
  // Rounded between the points that are given.
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const n = points.length * 2 - 2;
  k.add(sweep(curve.getPoints(n).map((p, i): Ring => { const r = i === n ? 0.002 : w * (0.62 + Math.sin((i / n) * Math.PI) * 0.38); return { at: [p.x, p.y, p.z], w: r * flat, h: r }; }), { sides: 5, ends: [0.004, "open"] }), colour);
}

function head(k: Kit): void {
  k.part("head", [0, 0.71, 0.235], () => k.group({ y: 0.722, z: 0.252, rx: 0.86, s: 1.14 }, () => {
    k.add(sweep([{ at: [0, 0.012, -0.04], w: 0.03, h: 0.036 }, { at: [0, 0.008, 0.004], w: 0.044, h: 0.05 }, { at: [0, 0.01, 0.05], w: 0.036, h: 0.04 }, { at: [0, 0.006, 0.1], w: 0.0255, h: 0.028 }, { at: [0, 0.002, 0.142], w: 0.0265, h: 0.0265 }], { sides: 10, ends: [0.008, 0.013] }), (_x, _y, z) => tone(COAT, 0xe6b9c4, (z - 0.09) * 14));
    both((s) => {
      k.add(shape.ball(0.0155, 7), 0x2b2438, { x: s * 0.039, y: 0.02, z: 0.026, s: [0.5, 1.1, 1] });
      k.add(shape.gem(0.0048), 0xffffff, { x: s * 0.0465, y: 0.027, z: 0.031, glow: true });
      k.add(shape.gem(0.0055), 0x8d6f7d, { x: s * 0.018, y: 0.012, z: 0.15 });
      k.add(sweep([{ at: [s * 0.022, 0.044, -0.03], w: 0.016, h: 0.009 }, { at: [s * 0.029, 0.078, -0.046], w: 0.0135, h: 0.007 }, { at: [s * 0.031, 0.108, -0.05], w: 0.001 }], { sides: 5, ends: ["open", "open"] }), COAT);
    });
    // The horn: ivory with a gold thread wound round it, its tip alight.
    k.group({ y: 0.046, z: 0.016, rx: -0.12 }, () => {
      const long = 0.235;
      k.add(lathe([[0.0185, 0], [0.0125, long * 0.45], [0.004, long * 0.93]], 8, { ends: ["open", 0.002] }), HORN, { shine: 0.35 });
      k.add(sweep(Array.from({ length: 25 }, (_, i): Ring => { const t = i / 24; const [a, r] = [t * Math.PI * 8, 0.0185 * (1 - t * 0.82)]; return { at: [Math.cos(a) * r, 0.004 + t * long * 0.88, Math.sin(a) * r], w: 0.0078 * (1 - t * 0.55) }; }), { sides: 3, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.5 });
      k.add(shape.gem(0.009), 0xfffbe0, { y: long * 0.95, s: [0.8, 2, 0.8], glow: true });
      k.add(lathe([[0.024, -0.004], [0.022, 0.012]], 8, { ends: ["open", 0] }), GOLD, { shine: 0.5 });
    });
    lock(k, [[0, 0.054, -0.03], [0.02, 0.066, 0.004], [0.034, 0.05, 0.036], [0.036, 0.026, 0.066]], 0.017, LIGHT_MANE, 0.8);
  }));
}

export function unicorn(k: Kit): void {
  // Deep chest, slim waist, round quarters.
  k.add(flesh([{ at: [0, 0.462, -0.235], w: 0.042, h: 0.05 }, { at: [0, 0.458, -0.195], w: 0.082, h: 0.085 }, { at: [0, 0.45, -0.12], w: 0.084, h: 0.083 }, { at: [0, 0.443, -0.03], w: 0.074, h: 0.072 }, { at: [0, 0.443, 0.06], w: 0.079, h: 0.083 }, { at: [0, 0.454, 0.13], w: 0.076, h: 0.092 }, { at: [0, 0.474, 0.18], w: 0.054, h: 0.07 }], 12, { sides: 12, ends: [0.018, 0.03] }), (_x, _y, _z, n) => tone(COAT, DUSK, -n.y - 0.2));
  both((s) => {
    leg(k, s, true);
    leg(k, s, false);
  });
  k.part("neck", [0, 0.475, 0.13], () => {
    k.soft((_x, y) => (y - 0.44) / 0.12, () => {
      k.add(sweep([{ at: [0, 0.468, 0.118], w: 0.064, h: 0.09 }, { at: [0, 0.548, 0.178], w: 0.05, h: 0.07 }, { at: [0, 0.632, 0.206], w: 0.039, h: 0.053 }, { at: [0, 0.7, 0.218], w: 0.034, h: 0.045 }, { at: [0, 0.735, 0.238], w: 0.031, h: 0.038 }], { sides: 10, ends: ["open", 0.014] }), COAT);
      // The mane: long locks that fall to the left, short ones to the right, over a crest.
      const crest: V3[] = [[0, 0.775, 0.205], [0, 0.745, 0.172], [0, 0.7, 0.15], [0, 0.65, 0.138], [0, 0.6, 0.118], [0, 0.553, 0.084]];
      k.add(sweep(crest.map((at, i): Ring => ({ at, w: 0.016, h: i === 0 || i === 5 ? 0.014 : 0.024 })), { sides: 6, ends: [0.01, 0.01] }), MANE);
      crest.forEach(([, y, z], i) => {
        const wave = i % 2 ? 0.014 : 0;
        lock(k, [[0.004, y + 0.012, z + 0.006], [0.043, y - 0.012, z + 0.006], [0.063, y - 0.066, z - 0.012 + wave], [0.064, y - 0.118, z - 0.05 + wave]], 0.031, i % 2 ? LIGHT_MANE : MANE);
        if (i < 5) lock(k, [[-0.004, y + 0.012, z + 0.004], [-0.042, y - 0.014, z + 0.002], [-0.058, y - 0.07, z - 0.024]], 0.029, i % 2 ? MANE : LIGHT_MANE);
      });
    });
    head(k);
  });
  // The tail rises from the croup and falls almost to the ground.
  k.part("tail", [0, 0.475, -0.235], () => k.soft((_x, _y, z) => (-0.22 - z) / 0.06, () => {
    const fall = (x: number, out: number, low: number, w: number, colour: number): void => lock(k, [[0, 0.482, -0.222], [x * 0.3, 0.51, -0.27], [x * 0.7, 0.47, -0.325 - out], [x, 0.35, -0.345 - out], [x * 1.1, 0.22, -0.32 - out], [x * 0.8, low, -0.36 - out]], w, colour, 0.8);
    fall(0, 0.012, 0.085, 0.042, MANE);
    fall(0.034, 0, 0.12, 0.034, LIGHT_MANE);
    fall(-0.034, 0, 0.14, 0.034, LIGHT_MANE);
  }));
}

const RIDE: Gait = { walk: "ride", strike: "lance" };
export const UNICORN_GAIT: Gait = {
  ...RIDE,
  own: {
    walk(at, cells, offset) {
      const k = envelope(at, cells, 0.25);
      return add(poseOf(RIDE, { walk: { at, cells } }, offset), { legR: { rx: RAISED * k }, shinR: { rx: -FOLDED * k }, tail: { rx: 0.1 * k } });
    },
    // It rears a little, lowers the horn and drives it home.
    strike(p) {
      const rear = curve(p, [[0, 0], [0.3, 1], [0.54, -0.35], [0.7, -0.3], [1, 0]]);
      const down = curve(p, [[0, 0], [0.28, -0.12], [0.54, 0.62], [0.7, 0.58], [1, 0]]);
      return {
        body: { rx: -rear * 0.24, y: Math.max(0, rear) * 0.05, z: curve(p, [[0, 0], [0.3, -0.05], [0.54, 0.11], [0.7, 0.1], [1, 0]]) },
        neck: { rx: down },
        head: { rx: down * 0.38 },
        legL: { rx: -rear * 0.75 },
        shinL: { rx: Math.max(0, rear) * 1.1 },
        legR: { rx: rear * 0.1 - Math.min(0, rear) * 0.9 },
        shinR: { rx: Math.min(0, rear) * 1.8 },
        legBL: { rx: rear * 0.24 },
        legBR: { rx: rear * 0.24 },
        tail: { rx: 0.3 * Math.abs(rear) },
      };
    },
    // It bows its neck and paws with the raised leg.
    idle(p) {
      const k = envelope(p, 1, 0.3);
      return { neck: { rx: curve(p, [[0, 0], [0.3, 0.2], [0.6, -0.08], [1, 0]]), ry: Math.sin(p * Math.PI * 2) * 0.12 * k }, head: { rx: curve(p, [[0, 0], [0.35, 0.16], [1, 0]]) }, legR: { rx: Math.sin(p * Math.PI * 4) * 0.24 * k }, shinR: { rx: -Math.sin(p * Math.PI * 4) * 0.3 * k }, tail: { ry: Math.sin(p * Math.PI * 4) * 0.3 * k } };
    },
  },
};
