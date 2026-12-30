// Javelineers (docs/art/models-3d.md, D): reptilians with a yellow fin on the head, one javelin raised and a bundle of them on
// the back.
import { type Kit, shape } from "../kit";
import { curve, LOOSE } from "../motion";
import type { Pose } from "../rig";
import { sheet, sweep, type V3 } from "../shapes";
import { inHead, mix } from "./body";
import type { Finished } from "./finished";
import { REPTILIANS } from "./reptilians";
import { baldric } from "./sets";
import { type EquipmentSet, LEATHER, pauldron, shade, soldier, STEEL, WOOD } from "./soldier";

const FIN = 0xffe25e;
const BONE = 0xefe5cb;

/** A light javelin through the hand, its point up; `from` and `to` are its ends. */
function javelin(k: Kit, from: number, to: number): void {
  k.add(sweep([{ at: [0, from, 0], w: 0.0085 }, { at: [0, to, 0], w: 0.0105 }], { sides: 5, ends: [0.006, "open"] }), WOOD);
  k.add(sweep([{ at: [0, to - 0.012, 0], w: 0.0155 }, { at: [0, to + 0.032, 0], w: 0.026, h: 0.014 }, { at: [0, to + 0.125, 0], w: 0.002 }], { sides: 4, ends: [0, "open"] }), STEEL, { facet: true, shine: 0.9 });
}

/** The javelin goes back over the shoulder and is driven forward; `flies` lets it leave the hand. */
function hurl(p: number, flies: boolean): Pose {
  const hit = flies ? LOOSE : 0.55;
  const arm = curve(p, [[0, 0], [hit * 0.62, -0.5], [hit, 1.15], [hit + 0.14, 1.25], [1, 0]]);
  const turn = curve(p, [[0, 0], [hit * 0.62, -0.35], [hit, 0.65], [hit + 0.14, 0.6], [1, 0]]);
  const lean = curve(p, [[0, 0], [hit * 0.62, -0.12], [hit, 0.26], [hit + 0.14, 0.24], [1, 0]]);
  const dip = curve(p, [[0, 0], [hit * 0.62, -0.1], [hit, 0.3], [hit + 0.14, 0.35], [1, 0]]);
  return {
    body: { rx: lean, z: curve(p, [[0, 0], [hit * 0.62, -0.02], [hit, 0.05], [1, 0]]) },
    chest: { ry: turn },
    head: { ry: -turn * 0.8, rx: -lean * 0.6 },
    armR: { rx: arm },
    weapon: { rx: dip - arm - lean, s: flies && p > LOOSE && p < 0.88 ? 0 : 1 },
    armL: { rx: -lean * 1.2, ry: -turn * 0.4 },
    legL: { rx: -lean * 2 },
    legR: { rx: lean * 1.8 },
    tail: { ry: -turn * 0.4, rx: lean * 0.5 },
  };
}

const SET: EquipmentSet = {
  gait: { walk: "march", strike: "thrust", shoot: "bow", own: { strike: (p) => hurl(p, false), shoot: (p) => hurl(p, true) } },
  stance: { twist: -0.5, handR: [-0.52, 0.66, -0.1], handL: [0.1, -0.5, 0.66], elbowR: [-1, -0.1, -0.3], elbowL: [1, -0.5, -0.2], feet: { left: 0.06, right: -0.05 } },
  dress: (banner) => ({ tunic: banner }),
  covers: "hair",
  head(k, f) {
    // A fin from the brow to the neck, its edge in points.
    inHead(k, f.m, () => {
      const base: V3[] = [];
      const edge: V3[] = [];
      // Five rays of bone with the skin cut in between them.
      const rays: readonly (readonly [V3, V3])[] = [[[0, 0.036, 0.048], [0, 0.104, 0.07]], [[0, 0.054, 0.016], [0, 0.178, 0.012]], [[0, 0.044, -0.028], [0, 0.17, -0.09]], [[0, 0.0, -0.054], [0, 0.082, -0.17]], [[0, -0.06, -0.064], [0, -0.03, -0.164]]];
      rays.forEach(([foot, tip], i) => {
        base.push(foot);
        edge.push(tip);
        const next = rays[i + 1];
        if (!next) return;
        base.push(mix(foot, next[0], 0.5));
        edge.push(mix(mix(foot, next[0], 0.5), mix(tip, next[1], 0.5), 0.86));
      });
      k.add(sheet([base, base.map((p, i) => mix(p, edge[i]!, 0.5)), edge], 0), (_x, y, z) => (Math.hypot(y, z) > 0.08 ? FIN : 0xffb347));
      for (const [foot, tip] of rays) k.add(sweep([{ at: foot, w: 0.0095 }, { at: tip, w: 0.002 }], { sides: 4, ends: ["open", "open"], side: [1, 0, 0] }), 0xffc24a);
    });
  },
  chest(k, f) {
    const { m } = f;
    baldric(k, f, LEATHER);
    // A shell on the throwing shoulder and a string of teeth.
    k.group({ x: -m.shoulder.x * 1.06, y: m.shoulder.y + 0.01, rz: 0.4 }, () => {
      pauldron(k, 0.062, 0.058, 0xb8743c, BONE, 8);
      for (const a of [-0.9, 0, 0.9]) k.add(shape.cone(0.012, 0.03, 4), BONE, { x: -Math.cos(a) * 0.036, y: 0.044, z: Math.sin(a) * 0.036, rz: 0.7, rx: a * 0.5 });
    });
    const string = [-1.5, -0.68, -0.34, 0, 0.34, 0.68, 1.5].map((a): V3 => [Math.sin(a) * m.chest.w * 0.78, m.shoulder.y + 0.026 - Math.cos(a) * 0.044, Math.cos(a) * m.chest.h * 1.02]);
    k.add(sheet([string, string.map(([x, y, z]): V3 => [x, y + 0.009, z - 0.002])], 0), 0x7a4a2c);
    for (const [x, y, z] of string.slice(1, 6)) k.add(shape.cone(0.0115, 0.042, 4), BONE, { x, y: y - 0.018, z: z + 0.004, rx: Math.PI + 0.12 });
    // The bundle on the back: a wide case with javelins fanned out over the left shoulder.
    k.group({ x: 0.01, y: m.chest.y - 0.02, z: -m.chest.h - 0.05, rz: -0.34, rx: -0.08, s: m.unit }, () => {
      k.add(sweep([{ at: [0, -0.1, 0], w: 0.034, h: 0.026 }, { at: [0, 0.08, 0], w: 0.052, h: 0.034 }], { sides: 7 }), LEATHER);
      for (const [x, z, to] of [[-0.028, 0.004, 0.25], [0, -0.01, 0.29], [0.028, 0.006, 0.255]] as const) k.group({ x, z, rz: -x * 4.5 }, () => javelin(k, 0.06, to));
    });
  },
  leg(k, f, side) {
    // Strips of the owner's cloth and of hide over the thighs.
    const { waist, unit } = f.m;
    const long = 0.125 * unit;
    k.soft((_x, y) => Math.min(1, Math.max(0, (waist.y - y) / long)) * 0.8, () => {
      const strip = (a0: number, a1: number, by: number, colour: number): void => {
        const row = (t: number): V3[] => [a0, a1].map((a): V3 => [side * waist.w * a * (1.05 + t * 0.35), waist.y - 0.008 - t * long * by, waist.h * Math.sqrt(1 - a ** 2.4 * 0.8) * (1.2 + t * 0.42) + 0.008]);
        k.add(sheet(side > 0 ? [row(1), row(0)] : [row(1).reverse(), row(0).reverse()], 0), colour);
      };
      strip(0.02, 0.36, 1.15, f.banner);
      strip(0.4, 0.72, 0.85, shade(LEATHER, 1.1));
    });
  },
  weapon: (k) => k.group({ rx: 1.42, ry: 0.0 }, () => javelin(k, -0.24, 0.27)),
};

export const javelineers: Finished = { gait: SET.gait, build: (k, banner) => soldier(k, REPTILIANS, SET, banner) };
