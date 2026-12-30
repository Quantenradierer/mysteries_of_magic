// The Earth Wyrm (docs/art/models-3d.md, E): a giant worm without wings that breaks out of the ground. The broken earth is part
// of the model: on its way the worm goes under, and only the earth and an arch of its back travel on.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { Pose } from "../rig";
import { sweep, type Ring, type V3 } from "../shapes";
import type { Finished } from "./finished";
import { blend, boulder, grain, mottled, rough, scales, smooth } from "./nature";
import { both, shade } from "./soldier";

const HIDE = 0x5cc47a;
const DEEP = 0x35946a;
const BELLY = 0xdce8a0;
const SPIKE = 0x24594f;
const HORN = 0xf0e2bc;
const SOIL = 0x94683f;
const TURF = 0x76a840;
const EYE = 0xffd83a;

/** From the head down into the earth. */
const NECK: Ring[] = [{ at: [0, 1.06, 0.13], w: 0.105, h: 0.1 }, { at: [0, 1.0, 0.0], w: 0.125, h: 0.12 }, { at: [0, 0.86, -0.1], w: 0.15, h: 0.145 }, { at: [0, 0.68, -0.14], w: 0.17, h: 0.165 }, { at: [0, 0.5, -0.12], w: 0.185, h: 0.18 }];
const TRUNK: Ring[] = [{ at: [0, 0.54, -0.125], w: 0.182, h: 0.177 }, { at: [0, 0.36, -0.07], w: 0.2, h: 0.195 }, { at: [0, 0.18, 0.0], w: 0.21, h: 0.205 }, { at: [0, 0.07, 0.03], w: 0.215, h: 0.21 }];
/** The arch of the back behind it, out of the earth and in again. */
const ARCH: Ring[] = [{ at: [0.4, 0.055, -0.115], w: 0.115, h: 0.115 }, { at: [0.41, 0.17, -0.19], w: 0.112, h: 0.112 }, { at: [0.36, 0.265, -0.34], w: 0.105, h: 0.105 }, { at: [0.25, 0.2, -0.49], w: 0.098, h: 0.098 }, { at: [0.165, 0.055, -0.54], w: 0.09, h: 0.09 }];
const TIP: Ring[] = [{ at: [-0.365, 0.03, -0.3], w: 0.078, h: 0.078 }, { at: [-0.41, 0.17, -0.32], w: 0.064, h: 0.064 }, { at: [-0.4, 0.33, -0.27], w: 0.046, h: 0.046 }, { at: [-0.33, 0.44, -0.2], w: 0.026, h: 0.026 }, { at: [-0.26, 0.47, -0.15], w: 0.008, h: 0.008 }];

const skin = (row: number) => (_x: number, _y: number, _z: number, n: { y: number; z: number }): number => (n.z > 0.62 && n.y > -0.75 ? (row % 2 ? BELLY : shade(BELLY, 0.86)) : blend(row % 2 ? HIDE : shade(HIDE, 0.86), DEEP, (-n.z - 0.3) * 1.2));

/** Spikes along the outside of a bow; `out` says which side that is. */
function spikes(k: Kit, line: readonly Ring[], count: number, size: number, out: (t: number) => V3): void {
  const rings = smooth(line, count * 2 + 1);
  for (let i = 0; i < count; i++) {
    const r = rings[i * 2 + 1]!;
    const o = out((i + 0.5) / count);
    const len = Math.hypot(...o);
    const [x, y, z] = [o[0] / len, o[1] / len, o[2] / len];
    const d = r.w + size * 0.4;
    // Towards its tip the spike leans to the tail, which is the way of the line.
    k.add(sweep([{ at: [r.at[0] + x * r.w * 0.8, r.at[1] + y * r.w * 0.8, r.at[2] + z * r.w * 0.8], w: size * 0.22, h: size * 0.42 }, { at: [r.at[0] + x * (d + size * 0.55), r.at[1] + y * (d + size * 0.55) - size * 0.25, r.at[2] + z * (d + size * 0.55)], w: 0.003 }], { sides: 4, ends: ["open", "open"], side: Math.abs(x) > 0.7 ? [0, 0, 1] : [1, 0, 0] }), SPIKE, { facet: true });
  }
}

function head(k: Kit): void {
  k.part("head", [0, 1.05, 0.12], () => k.group({ y: 1.075, z: 0.185, rx: 0.22, s: 1.12 }, () => {
    k.add(sweep([{ at: [0, 0.005, -0.09], w: 0.095, h: 0.085 }, { at: [0, 0.02, -0.02], w: 0.128, h: 0.098 }, { at: [0, 0.016, 0.05], w: 0.115, h: 0.08 }, { at: [0, 0.008, 0.13], w: 0.085, h: 0.056 }, { at: [0, 0.008, 0.2], w: 0.076, h: 0.05 }, { at: [0, 0.0, 0.24], w: 0.052, h: 0.034 }], { sides: 12, ends: [0.02, 0.012], square: 2.4 }), (_x, _y, _z, n) => blend(HIDE, DEEP, (n.y - 0.25) * 1.1), { shine: 0.2 });
    both((s) => {
      k.add(shape.ball(0.03, 9), EYE, { x: s * 0.096, y: 0.052, z: 0.058, s: [0.65, 0.85, 1.2], glow: true });
      k.add(shape.gem(0.015), 0x1c1a10, { x: s * 0.114, y: 0.052, z: 0.066, s: [0.6, 1.7, 0.7] });
      k.add(sweep([{ at: [s * 0.05, 0.07, 0.12], w: 0.014 }, { at: [s * 0.095, 0.092, 0.06], w: 0.024 }, { at: [s * 0.12, 0.085, -0.02], w: 0.016 }], { sides: 6, ends: [0.01, 0.02], side: [0, 1, 0] }), DEEP);
      k.add(shape.ball(0.014, 6), 0x1d3a26, { x: s * 0.036, y: 0.042, z: 0.225 });
      // Two horns, forward and up like a bull's.
      k.add(sweep(smooth([{ at: [s * 0.075, 0.075, -0.05], w: 0.045 }, { at: [s * 0.14, 0.135, -0.08], w: 0.038 }, { at: [s * 0.165, 0.2, -0.06], w: 0.026 }, { at: [s * 0.145, 0.265, -0.01], w: 0.003 }], 7), { sides: 7, ends: ["open", 0.002] }), (_x, y) => (y < 0.11 ? shade(HORN, 0.7) : HORN), { shine: 0.3 });
      for (const [y, z, l] of [[0.0, -0.06, 0.12], [-0.05, -0.04, 0.095]] as const) k.add(sweep([{ at: [s * 0.1, y, z], w: 0.024, h: 0.018 }, { at: [s * (0.11 + l * 0.75), y - 0.012, z - l * 0.75], w: 0.002 }], { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), SPIKE);
      for (const [z, h] of [[0.07, 0.034], [0.11, 0.04], [0.15, 0.034], [0.195, 0.055]] as const) k.add(shape.cone(0.0125, h, 4), 0xfbf3dc, { x: s * (0.09 - (z - 0.07) * 0.24), y: -0.035 - h * 0.35, z, rx: Math.PI });
    });
    k.add(sweep([{ at: [0, -0.03, 0.0], w: 0.07, h: 0.024 }, { at: [0, -0.034, 0.14], w: 0.05, h: 0.012 }], { sides: 7, ends: [0, 0.01] }), 0x9a2f38);
    k.part("jaw", [0, -0.03, -0.02], () => k.group({ rx: 0.4, y: -0.025 }, () => {
      k.add(sweep([{ at: [0, -0.03, -0.04], w: 0.095, h: 0.045 }, { at: [0, -0.034, 0.05], w: 0.09, h: 0.036 }, { at: [0, -0.028, 0.14], w: 0.068, h: 0.028 }, { at: [0, -0.02, 0.2], w: 0.045, h: 0.02 }], { sides: 9, ends: [0.012, 0.014], square: 2.4 }), (_x, _y, _z, n) => (n.y < -0.1 ? BELLY : HIDE));
      k.add(sweep([{ at: [0, -0.004, 0.02], w: 0.045, h: 0.014 }, { at: [0, 0.004, 0.12], w: 0.032, h: 0.012 }, { at: [0, 0.014, 0.17], w: 0.01, h: 0.006 }], { sides: 6, ends: [0, 0.004] }), 0xd86a64);
      both((s) => { for (const [z, h] of [[0.09, 0.034], [0.135, 0.034], [0.185, 0.045]] as const) k.add(shape.cone(0.0115, h, 4), 0xfbf3dc, { x: s * (0.078 - (z - 0.09) * 0.38), y: 0.012, z }); });
      k.add(shape.cone(0.02, 0.07, 5), SPIKE, { y: -0.065, z: 0.16, rx: 2.7 });
    }));
  }));
}

/** Slabs of turf tipped up round a hole, and clods between them. */
function broken(k: Kit, at: readonly [number, number], r: number, slabs: number, seed: number, big: number): void {
  k.add(rough(sweep([{ at: [at[0], 0.0, at[1]], w: r * 1.45, h: r * 1.45 }, { at: [at[0], 0.055 * big, at[1]], w: r * 1.12, h: r * 1.12 }, { at: [at[0], 0.075 * big, at[1]], w: r * 0.9, h: r * 0.9 }], { sides: slabs * 2, ends: ["open", 0] }), 0.03, seed), mottled(SOIL, 0.25, seed), { y: 0.008, facet: true, crisp: true });
  for (let i = 0; i < slabs; i++) {
    const a = (i / slabs) * TAU + grain(i, seed, 1) * 0.4;
    const w = (TAU * r) / slabs * (0.42 + grain(i, seed, 2) * 0.16);
    const h = (0.075 + grain(i, seed, 3) * 0.06) * big;
    // The grass lies on the outer side of a slab that stands on its edge.
    k.group({ x: at[0] + Math.sin(a) * r * 1.12, y: 0.05 * big, z: at[1] + Math.cos(a) * r * 1.12, ry: a }, () => k.group({ rx: 0.5 + grain(i, seed, 4) * 0.35 }, () => k.add(rough(shape.box(w * 2, h * 2, 0.05 * big), 0.03, seed + i), (_x, _y, z) => (z > 0.02 * big ? shade(TURF, 0.9 + grain(i, 1, seed) * 0.25) : SOIL), { y: h * 0.72, facet: true, crisp: true })));
    const b = a + Math.PI / slabs;
    if (i % 2 === 0) boulder(k, [at[0] + Math.sin(b) * r * 1.42, 0.045 * big, at[1] + Math.cos(b) * r * 1.42], (0.035 + grain(i, seed, 5) * 0.022) * big, i % 4 ? SOIL : 0xa39c92, seed + i, 0);
  }
}

function wyrm(k: Kit): void {
  k.part("x1", [0, 0.0, 0.0], () => {
    k.add(sweep(smooth(TRUNK, 6).map((r) => ({ ...r, w: r.w * 0.9, h: r.h! * 0.9 })), { sides: 12, ends: ["open", "open"] }), DEEP);
    scales(k, TRUNK, { rows: 5, sides: 16, tip: 0.03, stand: 1.08, shine: 0.3, colour: skin });
    spikes(k, TRUNK, 3, 0.12, () => [0, 0.2, -1]);
    k.part("neck", [0, 0.54, -0.12], () => {
      k.soft((_x, y) => (y - 0.5) / 0.2, () => {
        k.add(sweep(smooth(NECK, 9).map((r) => ({ ...r, w: r.w * 0.94, h: r.h! * 0.94 })), { sides: 12, ends: ["open", "open"] }), DEEP);
        scales(k, NECK, { rows: 7, sides: 16, tip: 0.028, stand: 1.08, shine: 0.3, colour: (i) => skin(i + 1) });
        spikes(k, NECK, 5, 0.115, (t) => [0, 1.1 - t * 1.1, -0.35 - t]);
      });
      head(k);
    });
  });
  k.part("x2", [0.3, 0, -0.33], () => {
    k.add(sweep(smooth(ARCH, 11), { sides: 10, ends: ["open", "open"] }), (x, y, z, n) => (n.y > 0.2 ? DEEP : Math.floor((x - z) * 22 + y * 9) % 2 ? HIDE : shade(HIDE, 0.84)), { shine: 0.3 });
    spikes(k, ARCH, 5, 0.1, (t) => [Math.cos(t * 2.2) * 0.8, Math.sin(t * Math.PI) * 1.4 + 0.2, Math.cos(t * Math.PI) * 0.5]);
  });
  k.part("x3", [-0.36, 0, -0.3], () => {
    k.add(sweep(smooth(TIP, 9), { sides: 8, ends: ["open", 0.01] }), (_x, y) => (Math.floor(y * 24) % 2 ? HIDE : shade(HIDE, 0.84)), { shine: 0.3 });
    for (const [a, l] of [[0.9, 0.1], [-0.4, 0.1]] as const) k.add(shape.cone(0.03, l, 4), SPIKE, { x: -0.27 - Math.sin(a) * 0.02, y: 0.485, z: -0.16, rz: -a, facet: true });
  });
  // The earth stays where the worm goes under.
  k.part("x4", [0, 0, 0], () => {
    broken(k, [0, 0.03], 0.29, 11, 1, 1.15);
    broken(k, [0.4, -0.1], 0.14, 6, 2, 0.8);
    broken(k, [0.16, -0.56], 0.12, 6, 3, 0.75);
    broken(k, [-0.36, -0.3], 0.105, 5, 4, 0.75);
  });
}

/** It sinks to the neck and swims through the earth like a snake through water, head and back rising and dipping in turn. */
function burrow(at: number, cells: number, offset: number): Pose {
  const soft = Math.min(0.55, cells * 0.42);
  const under = envelope(at, cells, soft);
  const a = (at * 1.5 + offset) * TAU;
  return {
    x1: { y: (-0.62 + Math.sin(a + 1.2) * 0.13) * under, ry: Math.sin(a * 0.5) * 0.12 * under },
    neck: { rx: (0.55 + Math.cos(a + 1.2) * -0.2) * under, ry: Math.sin(a * 0.5 + 0.6) * 0.15 * under }, head: { rx: (-0.4 + Math.cos(a + 1.2) * 0.15) * under },
    // The arch comes up and sinks again like the back of a dolphin.
    x2: { y: (Math.sin(a) * 0.09 - 0.05) * under, ry: Math.sin(a * 0.5) * 0.12 * under },
    x3: { y: (Math.sin(a - 1.6) * 0.1 - 0.12) * under, rx: -0.4 * under, rz: Math.sin(a - 0.8) * 0.2 * under },
    x4: { y: Math.abs(Math.sin(a * 2)) * 0.012 * under, ry: Math.sin(a) * 0.06 * under },
  };
}
/** Far back, then the whole neck comes down. */
function crash(p: number): Pose {
  const at = (back: number, down: number): number => curve(p, [[0, 0], [0.38, back], [0.44, back], [0.58, down], [0.7, down], [1, 0]]);
  return {
    x1: { rx: at(-0.16, 0.34), y: curve(p, [[0, 0], [0.38, 0.05], [0.58, -0.05], [1, 0]]) }, neck: { rx: at(-0.35, 0.75) }, head: { rx: at(0.3, -0.45) }, jaw: { rx: curve(p, [[0, 0], [0.34, 0.45], [0.52, 0.55], [0.6, -0.25], [0.7, -0.25], [1, 0]]) },
    x2: { y: at(0.04, -0.06) }, x3: { rz: curve(p, [[0, 0], [0.38, 0.35], [0.58, -0.35], [1, 0]]), rx: at(-0.2, 0.2) },
  };
}
const recoil = (p: number): Pose => { const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]); return { x1: { rx: -k * 0.12 }, neck: { rx: -k * 0.22, ry: k * 0.12 }, head: { rx: k * 0.25 }, jaw: { rx: k * 0.25 } }; };
/** It sways, looks round, and the tip of its tail beats. */
const sway = (p: number): Pose => { const k = envelope(p, 1, 0.22); const s = Math.sin(p * TAU) * k; return { x1: { ry: s * 0.12 }, neck: { ry: s * 0.25, rz: -s * 0.08 }, head: { ry: s * 0.25 }, jaw: { rx: Math.max(0, Math.sin(p * TAU * 2)) * 0.2 * k }, x3: { rz: Math.sin(p * TAU * 2) * 0.22 * k }, x2: { y: Math.sin(p * Math.PI) ** 2 * 0.03 } }; };
export const EARTH_WYRM: Finished = { gait: { walk: "ride", strike: "bite", own: { walk: burrow, strike: crash, hit: recoil, idle: sway } }, build: wyrm, plain: true, wide: true };
