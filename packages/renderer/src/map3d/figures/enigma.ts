// Enigma, the Unknown (docs/art/models-3d.md, F): tall and still, a smooth mask without a face under a high cowl, a plain
// robe down to the ground, and between the hands a light of three colours. Its colours never change by themselves: the three
// lights circle, and trade places, only while it casts, strikes or walks.
import { type Kit, shape } from "../kit";
import { curve, envelope, LOOSE } from "../motion";
import type { Gait } from "../rig";
import { sheet, sweep, type V3 } from "../shapes";
import { inHead } from "./body";
import { along, band, cloak, fineBoot, gown, hold, mirrored, openHand, panel, trunkOf, turns } from "./heroes-16";
import { both, type EquipmentSet, GOLD, type Race, soldier } from "./soldier";

const ROBE = 0x857cc0;
const LINING = 0x5b5096;
const GLOVE = 0xe8e4da;
const MASK = 0xf6f2e6;

/** Two crossed strokes, thin at their ends. */
const CROSS = [1, -1].map((s) => mirrored([[-0.7, -0.95], [-0.42, -0.95], [0.12, 0], [0.66, 0.95], [0.5, 0.95], [-0.12, 0.02]], s as 1 | -1));

const BODY: Race = {
  m: { unit: 1.24, hip: { x: 0.05, y: 0.265 }, thigh: 0.112, shin: 0.106, shoulder: { x: 0.106, y: 0.5 }, upper: 0.112, fore: 0.108, head: { y: 0.622, z: 0.016, r: 0.08 }, chest: { y: 0.44, w: 0.1, h: 0.076 }, waist: { y: 0.35, w: 0.084, h: 0.068 }, arm: 1.08, leg: 1.05 },
  skin: GLOVE,
  cloth: { legs: ROBE, boots: LINING, belt: LINING },
  head(k, m) {
    inHead(k, m, () => {
      k.add(sweep([{ at: [0, -0.13, -0.01], w: 0.05 }, { at: [0, -0.05, -0.006], w: 0.05 }], { sides: 10, ends: ["open", "open"] }), LINING);
      // Shadow behind the mask, so that it does not show from the back.
      k.add(shape.ball(0.07, 9), LINING, { y: -0.012, z: -0.016, s: [1, 1.12, 0.9] });
      // The mask: an egg cut in half, with nothing on it but a thin cross of gold.
      const half = (a: number, b: number): V3 => {
        const w = Math.sin(b);
        return [Math.sin(a) * w * 0.058, -Math.cos(b) * 0.082 - 0.004, Math.cos(a) * w * (0.066 - Math.cos(b) * -0.004) + 0.012];
      };
      k.add(sheet(Array.from({ length: 9 }, (_, j) => Array.from({ length: 11 }, (_u, i) => half(((i / 10) * 2 - 1) * 1.6, 0.08 + (j / 8) * 2.98))), 0.004), MASK, { shine: 0.35 });
      both((s) => k.add(sweep([-1, -0.5, 0, 0.5, 1].map((t) => { const [x, y] = [s * t * 0.027, 0.006 + t * 0.036]; const w = Math.sqrt(Math.max(0, 1 - ((y + 0.004) / 0.082) ** 2)); return { at: [x, y, Math.sqrt(Math.max(0, 1 - (x / (0.058 * w)) ** 2)) * w * 0.066 + 0.0145] as V3, w: t === 0 ? 0.005 : 0.0045 * (1 - Math.abs(t) * 0.6), h: 0.003 }; }), { sides: 4, ends: [0.001, 0.001] }), GOLD, { shine: 0.8 }));
    });
  },
  trunk(k, m, dress) {
    const { waist: w, chest: c, shoulder: s } = m;
    trunkOf(k, [[w.y - 0.03, w.w * 1.08, w.h * 1.08], [w.y, w.w, w.h], [c.y, c.w * 0.98, c.h], [s.y - 0.004, c.w * 1.0, c.h * 0.9], [s.y + 0.03, c.w * 0.72, c.h * 0.76], [s.y + 0.055, 0.056, 0.054]], dress.tunic);
  },
  hand(k, m, at, from) {
    const side = at[0] > 0 ? 1 : -1;
    openHand(k, GLOVE, at, from, { size: 0.036, palm: [-side, 0.12, 0.05], way: [-side * 0.05, side > 0 ? 0.35 : -0.1, 1], curl: 0.7, side });
    // Very wide sleeves that hang from the wrists.
    const on = along(at, from);
    const row = (t: number, r: number, drop: number): V3[] => Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI * 2; const p = on(t); return [p[0] + Math.sin(a) * r, p[1] + Math.cos(a) * r - Math.max(0, -Math.cos(a)) * drop, p[2] - Math.max(0, -Math.cos(a)) * drop * 0.3]; });
    const u = m.arm;
    k.add(sheet([row(1, 0.034 * u, 0), row(0.6, 0.042 * u, 0.026), row(0.26, 0.05 * u, 0.066), row(0.2, 0.052 * u, 0.07)].map((r) => r.reverse()), 0.005), ROBE);
    k.add(sheet([row(0.27, 0.051 * u, 0.066), row(0.19, 0.054 * u, 0.072)].map((r) => r.reverse()), 0.007), LINING);
  },
  foot: (k, m, ankle, knee, dress) => fineBoot(k, m, ankle, knee, { colour: dress.boots }),
};

/** It glides: the robe sways a little, and the lights go round. */
const GAIT: Gait = {
  walk: "march", strike: "thrust", shoot: "cast",
  own: {
    walk(at, cells, offset) {
      const k = envelope(at, cells, 0.25);
      const a = (at * 1.1 + offset * 0.2) * Math.PI * 2;
      const s = Math.sin(a) * k;
      return { body: { y: (0.012 + Math.sin(a * 2) * 0.006) * k, rx: 0.09 * k, rz: s * 0.02 }, head: { rx: -0.05 * k }, legL: { rx: -s * 0.2 + 0.1 * k }, legR: { rx: s * 0.2 + 0.1 * k }, armL: { rx: s * 0.05 }, armR: { rx: -s * 0.05 }, tail: { rx: 0.2 * k + s * 0.03 }, x1: { ry: turns(at / cells, Math.max(1, Math.round(cells * 0.7))) } };
    },
    shoot(p) {
      // The three lights run together over the mask into one, which the hands send out.
      const up = curve(p, [[0, 0], [LOOSE * 0.8, 1], [LOOSE + 0.04, 0.35], [0.64, 0.3], [1, 0]]);
      const out = curve(p, [[0, 0], [LOOSE * 0.8, -0.1], [LOOSE + 0.04, 0.55], [0.64, 0.5], [1, 0]]);
      const lean = curve(p, [[0, 0], [LOOSE * 0.8, -0.1], [LOOSE + 0.04, 0.14], [0.64, 0.12], [1, 0]]);
      const arm = -up * 0.75 - Math.max(0, out) * 0.7;
      const open = curve(p, [[0, 0], [LOOSE * 0.5, 0.28], [LOOSE, 0.05], [0.6, 0.35], [1, 0]]);
      return {
        body: { rx: lean, y: up * 0.02 }, head: { rx: -up * 0.16 }, armL: { rx: arm, rz: open }, armR: { rx: arm, rz: -open },
        x1: { y: up * 0.13, z: Math.max(0, out) * 0.09, ry: turns(p, 2), s: curve(p, [[0, 1], [LOOSE * 0.85, 0.5], [LOOSE + 0.04, 0.01], [0.72, 0.01], [1, 1]]) },
        spark: { y: up * 0.13, z: Math.max(0, out) * 0.09, s: curve(p, [[0, 1], [LOOSE * 0.9, 1.9], [LOOSE + 0.04, 0.01], [0.72, 0.01], [1, 1]]) },
        legL: { rx: -lean * 0.8 }, legR: { rx: lean * 0.8 },
      };
    },
    strike(p) {
      // Both palms push, the lights before them.
      const push = curve(p, [[0, 0], [0.34, -0.45], [0.54, 1], [0.68, 0.9], [1, 0]]);
      return { body: { rx: push * 0.2, z: Math.max(0, push) * 0.05 }, head: { rx: -push * 0.08 }, armL: { rx: -push * 0.55 }, armR: { rx: -push * 0.55 }, x1: { z: push * 0.07, y: Math.max(0, push) * 0.05, ry: turns(p, 2) }, spark: { z: push * 0.07, y: Math.max(0, push) * 0.05, s: 1 + hold(p, 0.5, 0.62) * 0.5 }, legL: { rx: -Math.max(0, push) * 0.25 }, legR: { rx: Math.max(0, push) * 0.25 } };
    },
    idle: (p) => ({ x1: { ry: turns(p, 1) }, head: { rz: Math.sin(p * Math.PI * 2) * envelope(p, 1, 0.25) * 0.14 } }),
  },
};

const SET: EquipmentSet = {
  gait: GAIT,
  stance: { handR: [0.1, -0.56, 0.66], handL: [-0.1, -0.2, 0.68], elbowR: [-1, -0.5, -0.1], elbowL: [1, -0.5, -0.1], feet: { left: 0.012, right: -0.012 } },
  dress: () => ({ tunic: ROBE, sleeve: ROBE, cuff: ROBE }),
  covers: "hair",
  robe: true,
  head(k, f) {
    // A smooth cowl that rises to a high point.
    inHead(k, f.m, () => {
      const ring = (r: number, z: number, high: number): V3[] => Array.from({ length: 17 }, (_, i) => { const far = z > 0.05 ? 2.7 : z > 0 ? 2.95 : Math.PI; const a = far * (i / 8 - 1); const top = Math.max(0, Math.cos(a)); return [Math.sin(a) * r * (1 - top * 0.12), -0.006 + Math.cos(a) * r * 1.15 + top ** 3 * high, z - top * 0.004 - Math.max(0, -Math.cos(a)) * 0.012]; });
      k.add(sheet([ring(0.068, 0.058, 0.03), ring(0.079, 0.062, 0.05), ring(0.086, 0.03, 0.07), ring(0.084, -0.02, 0.074), ring(0.064, -0.066, 0.05), ring(0.001, -0.094, 0.018)], 0.005), (_x, _y, z) => (z > 0.056 ? LINING : ROBE), { crisp: true });
      // Its edge is gold.
      k.add(sweep(ring(0.0795, 0.062, 0.05).map((at) => ({ at, w: 0.0055 })), { sides: 5, ends: [0.002, 0.002], side: [0, 0, 1] }), GOLD, { shine: 0.8 });
    });
  },
  chest(k, { m, banner }) {
    const { waist: w, chest: c, shoulder: s } = m;
    // A mantle that bears the sign of his mask.
    cloak(k, m, { colour: LINING, trim: GOLD, edge: 0.04, lining: banner, wide: [0.115, 0.215], top: s.y - 0.006, long: s.y - 0.021, back: [c.h * 1.1, c.h * 1.1 + 0.115], fold: 0.018, crest: { outline: CROSS, colour: GOLD, at: 0.4, size: 0.075 } });
    // A smooth collar that covers the shoulders, and the owner's cloth down the breast.
    k.add(sweep([{ at: [0, s.y - 0.05, 0], w: c.w * 1.5, h: c.h * 1.42 }, { at: [0, s.y - 0.036, 0], w: c.w * 1.46, h: c.h * 1.38 }, { at: [0, s.y + 0.014, 0], w: c.w * 1.16, h: c.h * 1.12 }, { at: [0, s.y + 0.05, 0.002], w: 0.072, h: 0.07 }, { at: [0, s.y + 0.075, 0.002], w: 0.066, h: 0.064 }], { sides: 18, ends: ["open", "open"] }), (_x, y) => (y < s.y - 0.037 ? GOLD : ROBE), { crisp: true });
    const top = s.y - 0.034;
    k.add(sheet([0, 0.5, 1].map((t): V3[] => [-1, 0, 1].map((x) => [x * 0.052, w.y + (top - w.y) * t, w.h * 1.1 + (c.h * 1.16 - w.h * 1.1) * Math.min(1, t * 1.6) - Math.abs(x) * 0.012])), 0.004), banner);
    band(k, w.y, [w.w * 1.12, w.h * 1.18], 0.013, LINING, 0, 16);
    k.add(shape.box(0.03, 0.03, 0.01), GOLD, { y: w.y, z: w.h * 1.24, rz: Math.PI / 4, shine: 0.8 });
    // The light: a white core and three colours that circle it.
    const reach = m.upper + m.fore;
    const at: V3 = [0, s.y - 0.36 * reach, 0.72 * reach + 0.02];
    k.part("spark", at, () => k.add(shape.ball(0.033, 12), 0xf4f0ff, { x: at[0], y: at[1], z: at[2], glow: true }));
    k.part("x1", at, () => [0x7f8cff, 0xd48cff, 0x7ff0d8].forEach((colour, i) => {
      const a = (i * Math.PI * 2) / 3 + 0.5;
      const on = (b: number, r: number): V3 => [at[0] + Math.sin(a + b) * r, at[1] + Math.sin(a + b * 0.9) * 0.018, at[2] + Math.cos(a + b) * r];
      const [x, y, z] = on(0, 0.07);
      k.add(shape.ball(0.021, 9), colour, { x, y, z, glow: true });
      // The trail it draws.
      k.add(sweep([0, 0.35, 0.75, 1.2, 1.6].map((b, j) => ({ at: on(-b, 0.07), w: 0.0145 * (1 - j / 4.2) })), { sides: 6, side: [0, 1, 0] }), colour, { glow: true });
    }));
  },
  leg(k, { m, banner }, side) {
    gown(k, m, side, { colour: (_x, y) => (y < 0.03 ? GOLD : ROBE), wide: 0.165, deep: 0.155, folds: 5, fold: 0.035, bell: 1.05, hem: 0.01 });
    if (side < 0) return;
    panel(k, m, { colour: (_x, y) => (y < 0.055 ? GOLD : banner), half: 0.05, deep: 0.158, bell: 1.05, hem: 0.032, flare: 0.25 });
  },
};

export const enigma = { gait: GAIT, build: (k: Kit, banner: number): void => soldier(k, BODY, SET, banner) };
