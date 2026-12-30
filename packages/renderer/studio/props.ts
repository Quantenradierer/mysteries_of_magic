// What stands about the buildings of the picture studio and says what they are for: goods, tools, arms, trees, water, boats.
import { CylinderGeometry, PlaneGeometry } from "three";
import { chance, tone } from "../src/battle3d/scenic";
import { type Kit, type Placed, shape } from "../src/map3d/kit";
import { lathe, plate, sheet, sweep, type V3 } from "../src/map3d/shapes";
import { beam, block, both, disc, GOLD, GREEN, HALF, hoop, IRON, MARBLE, PLANK, rod, slab, STEEL, THATCH, TIMBER, times } from "./masonry";

const { box, cylinder, ball, rock, gem } = shape;
const TURN = Math.PI * 2;

/** A crown of leaves: large rounds, with small ones all over them. */
export function crown(k: Kit, clumps: readonly (readonly [number, number, number, number])[], colour: number, tufts = 6): void {
  clumps.forEach(([x, y, z, r], c) => {
    k.add(rock(r, r > 0.14 ? 3 : 2), (px, py, pz) => tone(colour, 0.76 + (py / r) * 0.24 + 0.1 * chance(Math.round((px / r) * 4), Math.round((pz / r) * 4))), { x, y, z });
    times(tufts, (i) => {
      const up = 0.85 - (i / tufts) * 1.35;
      const a = i * 2.4 + c;
      const out = Math.sqrt(Math.max(0, 1 - up * up)) * r * 0.86;
      const s = r * (0.3 + chance(i, c) * 0.16);
      k.add(rock(s, 1), (_x, py) => tone(colour, 0.94 + up * 0.16 + (py / s) * 0.16), { x: x + Math.cos(a) * out, y: y + up * r * 0.86, z: z + Math.sin(a) * out });
    });
  });
}
export function tree(k: Kit, at: Placed, colour = GREEN, s = 1): void {
  k.group({ ...at, s }, () => {
    k.add(lathe([[0.042, 0], [0.028, 0.03], [0.021, 0.1], [0.024, 0.2], [0.012, 0.3]], 12), (x, _y, z) => tone(0x7a5230, 0.84 + 0.3 * chance(Math.round(Math.atan2(x, z) * 4), 2)));
    times(4, (i) => { const a = i * 1.57 + 0.5; k.add(sweep([{ at: [Math.cos(a) * 0.015, 0.03, Math.sin(a) * 0.015], w: 0.013 }, { at: [Math.cos(a) * 0.055, 0.004, Math.sin(a) * 0.055], w: 0.005 }], { sides: 6 }), 0x7a5230); });
    both((x) => k.add(sweep([{ at: [0, 0.15, 0], w: 0.012 }, { at: [x * 0.07, 0.26, 0.02], w: 0.007 }], { sides: 6 }), 0x7a5230));
    crown(k, [[0, 0.33, 0, 0.13], [0.08, 0.27, 0.04, 0.09], [-0.08, 0.28, 0.02, 0.095], [0.02, 0.43, -0.01, 0.09]], colour);
  });
}

export const barrel = (k: Kit, at: Placed): void => void k.group(at, () => {
  const curve = [[0.041, 0], [0.048, 0.02], [0.0535, 0.05], [0.048, 0.08], [0.041, 0.1]] as const;
  k.add(lathe([[0.03, 0.004], [0.039, 0.004]], 20, { ends: [0, "open"] }), 0x5a3a1c);
  times(14, (i) => k.group({ ry: (i / 14) * TURN }, () => k.add(sheet(curve.map(([r, y]) => [-0.5, 0.5].map((u): V3 => { const a = u * (TURN / 14) * 0.93; return [Math.sin(a) * r, y, Math.cos(a) * r]; })), 0), tone(0x9a6434, 0.86 + chance(i, 1) * 0.28))));
  k.add(disc(0.038, 16), 0xb07a44, { y: 0.094, rx: -HALF }).add(hoop(0.039, 0.0035, TURN, 4, 18), 0x7a4a24, { y: 0.1, rx: HALF });
  for (const [y, r] of [[0.02, 0.0485], [0.08, 0.0485], [0.04, 0.0525], [0.062, 0.0525]] as const) k.add(new CylinderGeometry(r + 0.001, r + 0.001, 0.009, 18, 1, true), 0x6a7078, { y, shine: 0.6 });
});
export const crate = (k: Kit, at: Placed, s = 0.1): void => void k.group(at, () => {
  k.add(box(s * 0.92, s * 0.96, s * 0.92), 0x6a4422, { y: s / 2 });
  times(4, (side) => k.group({ ry: side * HALF, y: s / 2 }, () => {
    times(3, (i) => k.add(block(s * 0.98, s * 0.313, s * 0.03, s * 0.014), tone(0xb8844a, 0.88 + chance(i, side) * 0.24), { y: ((i + 0.5) / 3 - 0.5) * s, z: s * 0.455 }));
    both((x) => k.add(block(s * 0.13, s, s * 0.05, s * 0.02), 0x8a5a2c, { x: x * s * 0.44, z: s * 0.475 }));
    both((y) => k.add(block(s, s * 0.12, s * 0.04, s * 0.015), 0x94622f, { y: y * s * 0.44, z: s * 0.47 }));
    k.add(block(s * 1.12, s * 0.11, s * 0.035, s * 0.015), 0x8a5a2c, { z: s * 0.472, rz: 0.78 });
    if (s > 0.1) both((x) => both((y) => k.add(gem(s * 0.022), IRON, { x: x * s * 0.44, y: y * s * 0.44, z: s * 0.53, shine: 0.6 })));
  }));
  times(3, (i) => k.add(block(s * 0.313, s, s * 0.03, s * 0.014).rotateX(-HALF), tone(0xc49054, 0.88 + chance(i, 9) * 0.24), { x: ((i + 0.5) / 3 - 0.5) * s, y: s * 0.975 }));
});
export const sack = (k: Kit, at: Placed, colour = 0xd8b880): void => void k.group(at, () => {
  k.add(lathe([[0.03, 0], [0.05, 0.008], [0.056, 0.028], [0.053, 0.055], [0.04, 0.078], [0.018, 0.094], [0.02, 0.1], [0.032, 0.117]], 20, { ends: ["open", 0.002] }), (x, y, z) => tone(colour, 0.93 + 0.09 * Math.sin(Math.atan2(x, z) * 7 + y * 30)));
  k.add(hoop(0.019, 0.0045, TURN, 5, 14), 0x8a5a30, { y: 0.095, rx: HALF }).add(box(0.026, 0.026, 0.004), 0xa85a3a, { x: 0.008, y: 0.04, z: 0.054, rz: 0.2 });
});
export const log = (k: Kit, x: number, y: number, z: number, long = 0.32, r = 0.036): void => void k.group({ x, y, z, rz: HALF, ry: 0 }, () => {
  k.add(lathe([[r, -long / 2], [r * 0.97, -long / 6], [r * 1.02, long / 6], [r * 0.98, long / 2]], 14), (px, py, pz) => tone(0x8a5a30, 0.8 + 0.4 * chance(Math.round(Math.atan2(px, pz) * 5), Math.round(py * 14))));
  both((s) => { k.add(disc(r * 0.86, 14), 0xe0b878, { y: s * (long / 2 + 0.001), rx: -s * HALF }); for (const f of [0.52]) k.add(hoop(r * f, 0.002, TURN, 3, 12), 0xb8844a, { y: s * (long / 2 + 0.002), rx: HALF }); });
  k.add(rod(r * 0.26, r * 0.36, r * 0.5, 7), 0x8a5a30, { x: r * 0.9, y: long * 0.2, z: r * 0.5, rz: -1.1 });
});
export function hay(k: Kit, r: number, long: number, at: Placed): void {
  // A round bale that lies along z, its end towards the eye, tied twice.
  k.group(at, () => {
    k.add(cylinder(r, r, long, 28), (x, _y, z) => tone(THATCH, 0.84 + 0.3 * chance(Math.round(Math.atan2(x, z) * 9), 1)), { rx: HALF });
    for (const f of [0.8, 0.52, 0.24]) k.add(hoop(r * f, r * 0.06, TURN, 4, 20), tone(0xb88434, 0.9 + f * 0.2), { z: long / 2 });
    both((s) => k.add(hoop(r + 0.001, 0.005, TURN, 4, 24), 0x7a5028, { z: s * long * 0.26 }));
    times(16, (i) => { const a = i * 0.9; k.add(box(0.0035, r * 0.36, 0.0035), tone(0xe8c068, 0.85 + chance(i, 4) * 0.3), { x: Math.cos(a) * r, y: Math.sin(a) * r, z: (chance(i, 2) - 0.5) * long, rz: a - HALF + (chance(i, 5) - 0.5), rx: chance(i, 6) - 0.5 }); });
  });
}

export function anvil(k: Kit, at: Placed): void {
  k.group(at, () => {
    k.add(lathe([[0.064, 0], [0.056, 0.02], [0.052, 0.088]], 16), (x, _y, z) => tone(0x7a5230, 0.85 + 0.3 * chance(Math.round(Math.atan2(x, z) * 5), 3))).add(hoop(0.055, 0.005, TURN, 5, 20), IRON, { y: 0.07, rx: HALF, shine: 0.6 }).add(disc(0.045, 16), 0xc89458, { y: 0.0885, rx: -HALF });
    k.add(sweep([{ at: [0, 0.088, 0], w: 0.045, h: 0.034 }, { at: [0, 0.1, 0], w: 0.034, h: 0.026 }, { at: [0, 0.112, 0], w: 0.026, h: 0.02 }, { at: [0, 0.126, 0], w: 0.05, h: 0.028 }], { sides: 16, square: 6 }), 0x5a626c, { shine: 0.6 });
    k.add(beam(0.13, 0.034, 0.06, 0.006), 0x6a737e, { y: 0.142, shine: 0.7 }).add(sweep([{ at: [0.06, 0.143, 0], w: 0.026, h: 0.016 }, { at: [0.1, 0.146, 0], w: 0.018, h: 0.012 }, { at: [0.138, 0.152, 0], w: 0.004 }], { sides: 12, side: [0, 0, 1] }), 0x6a737e, { shine: 0.7 });
    k.add(box(0.01, 0.002, 0.01), 0x22262c, { x: -0.045, y: 0.1598 });
  });
}
/** A hammer; its head is at the upper end. */
export function hammer(k: Kit, long: number, at: Placed): void {
  k.group(at, () => void k.add(rod(0.008, 0.01, long, 10), 0x8a5a30, { y: long / 2 }).add(beam(0.036, 0.036, 0.08, 0.006), 0x5a626c, { y: long, shine: 0.65 }).add(hoop(0.011, 0.003, TURN, 5, 12), IRON, { y: long - 0.02, rx: HALF, shine: 0.5 }));
}
export function gear(k: Kit, r: number, colour: number, at: Placed): void {
  k.group(at, () => {
    const teeth = 12;
    const outline = Array.from({ length: teeth * 4 }, (_, i): [number, number] => { const a = ((i + 0.5) / (teeth * 4)) * TURN; const rr = r * (i % 4 < 2 ? 1.38 : 1.12); return [Math.cos(a) * rr, Math.sin(a) * rr]; });
    // A rim with teeth: two half rings, since an outline has no hole.
    for (const half of [0, 1]) { const from = half * teeth * 2; const out = Array.from({ length: teeth * 2 + 1 }, (_, i) => outline[(from + i) % (teeth * 4)]!); const inner = out.map(([x, y]): [number, number] => { const l = Math.hypot(x, y); return [(x / l) * r * 0.84, (y / l) * r * 0.84]; }).reverse(); k.add(plate([...out, ...inner], r * 0.34, r * 0.05), colour, { shine: 0.8 }); }
    k.add(hoop(r * 0.86, r * 0.09, TURN, 6, 32), tone(colour, 0.9), { z: r * 0.14, shine: 0.8 });
    times(3, (i) => k.add(beam(r * 1.8, r * 0.16, r * 0.2, r * 0.05), tone(colour, 0.94), { rz: (i / 3) * Math.PI, shine: 0.75 }));
    k.add(cylinder(r * 0.3, r * 0.3, r * 0.44, 20), colour, { rx: HALF, shine: 0.8 }).add(cylinder(r * 0.12, r * 0.12, r * 0.5, 12), 0x3a3e46, { rx: HALF, shine: 0.6 });
    times(6, (i) => k.add(gem(r * 0.06), tone(colour, 1.15), { x: Math.cos((i / 6) * TURN) * r * 0.97, y: Math.sin((i / 6) * TURN) * r * 0.97, z: r * 0.18, shine: 0.8 }));
  });
}
export function sword(k: Kit, long: number, at: Placed): void {
  k.group(at, () => {
    // The blade has a ridge down its middle on both faces.
    const w = 0.017;
    for (const f of [0, Math.PI]) k.group({ ry: f }, () => both((s) => k.add(sheet([[s * w, 0.0], [s * w * 0.8, long * 0.88], [0, long]].map(([x, y]): V3[] => { const pair: V3[] = [[0, y!, 0.006 * (y === long ? 0 : 1)], [x!, y!, 0]]; return s > 0 ? pair : pair.reverse(); }), 0), tone(STEEL, s > 0 ? 1.06 : 0.92), { shine: 0.9 })));
    k.add(sweep([{ at: [-0.052, 0.012, 0], w: 0.01 }, { at: [-0.03, 0.001, 0], w: 0.007 }, { at: [0, -0.002, 0], w: 0.01 }, { at: [0.03, 0.001, 0], w: 0.007 }, { at: [0.052, 0.012, 0], w: 0.01 }], { sides: 8, side: [0, 0, 1], ends: [0.006, 0.006] }), GOLD, { shine: 0.8 });
    k.add(rod(0.008, 0.009, 0.055, 10), 0x6a3a20, { y: -0.035 });
    times(4, (i) => k.add(hoop(0.0088, 0.0018, TURN, 4, 10), 0xc89a5a, { y: -0.018 - i * 0.011, rx: HALF + 0.2 }));
    k.add(ball(0.0145, 12), GOLD, { y: -0.07, shine: 0.8 });
  });
}
export function shield(k: Kit, s: number, colour: number, at: Placed): void {
  k.group(at, () => {
    const o: [number, number][] = [[-0.5, 0.5], [-0.51, 0.2], [-0.47, -0.08], [-0.36, -0.32], [-0.18, -0.52], [0, -0.64], [0.18, -0.52], [0.36, -0.32], [0.47, -0.08], [0.51, 0.2], [0.5, 0.5], [0.25, 0.54], [0, 0.6], [-0.25, 0.54]].map(([x, y]) => [x! * s, y! * s]);
    const cut = (f: number): [number, number][] => o.map(([x, y]) => [x * f, y * f]);
    k.add(plate(o, 0.03, 0.01), GOLD, { shine: 0.75 }).add(plate(cut(0.8), 0.04, 0.008), colour, { z: 0.004, shine: 0.25 });
    // A cross of gold, a boss, and rivets on the rim.
    k.add(beam(s * 0.09, s * 0.86, 0.01, 0.003), GOLD, { y: -s * 0.01, z: 0.024, shine: 0.75 }).add(beam(s * 0.76, s * 0.09, 0.01, 0.003), GOLD, { y: s * 0.12, z: 0.024, shine: 0.75 }).add(ball(s * 0.12, 14), GOLD, { y: s * 0.12, z: 0.026, s: [1, 1, 0.6], shine: 0.8 });
    o.forEach(([x, y]) => k.add(gem(s * 0.034), tone(GOLD, 1.12), { x: x * 0.9, y: y * 0.9, z: 0.015, shine: 0.8 }));
  });
}
export function spear(k: Kit, long: number, at: Placed): void {
  k.group(at, () => void k.add(rod(0.0062, 0.0075, long, 8), TIMBER, { y: long / 2 }).add(sweep([{ at: [0, long - 0.012, 0], w: 0.009 }, { at: [0, long + 0.012, 0], w: 0.017, h: 0.006 }, { at: [0, long + 0.07, 0], w: 0.001 }], { sides: 8 }), STEEL, { shine: 0.9 }).add(hoop(0.008, 0.003, TURN, 5, 10), 0xc8402c, { y: long - 0.02, rx: HALF }));
}
export function target(k: Kit, r: number, at: Placed): void {
  k.group(at, () => {
    both((s) => k.add(beam(0.016, r * 3, 0.016), TIMBER, { x: s * r * 0.5, y: r * 1.45, z: -0.02, rz: s * 0.16 }));
    k.add(beam(0.014, r * 2.8, 0.014), TIMBER, { y: r * 1.3, z: -0.07, rx: 0.35 });
    k.group({ y: r * 1.75, rx: -0.14 }, () => { [0xe8d8a8, 0xc8402c, 0xf4eee2, 0xc8402c, GOLD].forEach((c, i) => k.add(cylinder(r * (1 - i * 0.2), r * (1 - i * 0.2), 0.02 + i * 0.002, 28), c, { rx: HALF })); k.group({ x: r * 0.2, y: -r * 0.15, z: 0.02, rx: 0.2, ry: 0.3 }, () => { k.add(rod(0.003, 0.003, 0.09, 6), 0xc89458, { z: 0.045, rx: HALF }); for (const a of [0, 1, 2]) k.add(box(0.016, 0.001, 0.022), 0xf4f0ff, { z: 0.08, rz: a * 1.05 }); }); });
  });
}

/** Striped cloth that hangs over a stall or a door, in waves along its lower edge. */
export function awning(k: Kit, w: number, d: number, colours: readonly [number, number], at: Placed): void {
  k.group(at, () => {
    const n = Math.max(3, Math.round(w / 0.07));
    const wide = w / n;
    times(n, (i) => {
      const x = ((i + 0.5) / n - 0.5) * w;
      const c = colours[i % 2]!;
      // The cloth sags between its poles, and a little between the seams.
      const at2 = (t: number, u: number): V3 => [x + (u - 0.5) * wide, -0.11 * t - 0.018 * Math.sin(t * Math.PI) - 0.004 * Math.sin(u * Math.PI), d * t];
      k.add(sheet([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => [0, 0.33, 0.67, 1].map((u) => at2(1 - t, u))), 0.006), c);
      const drop = Array.from({ length: 9 }, (_, j): [number, number] => { const a = Math.PI + (j / 8) * Math.PI; return [Math.cos(a) * wide * 0.5, Math.sin(a) * wide * 0.42 - 0.012]; });
      k.add(slab([[wide * 0.5, 0], [-wide * 0.5, 0], ...drop], 0.006, 0.0015), tone(c, 0.95), { x, y: -0.11, z: d - 0.004 });
      k.add(sweep([{ at: [x + wide / 2, -0.0, 0], w: 0.0022 }, { at: [x + wide / 2, -0.073, d / 2], w: 0.0022 }, { at: [x + wide / 2, -0.109, d], w: 0.0022 }], { sides: 4 }), tone(colours[0], 0.8));
    });
    k.add(rod(0.007, 0.007, w + 0.03, 8), TIMBER, { y: -0.114, z: d - 0.008, rz: HALF }).add(rod(0.007, 0.007, w + 0.03, 8), TIMBER, { y: -0.004, rz: HALF });
  });
}
/** Fruit in a heap: `n` of them round (x, z). */
function heap(k: Kit, n: number, r: number, colour: number, at: Placed, leaf = false): void {
  k.group(at, () => times(n, (i) => {
    const low = i < Math.ceil(n * 0.6);
    const a = i * 2.4;
    const out = (low ? 0.4 + (i / n) * 1.5 : 0.35 + (i / n) * 0.6) * r;
    const p = { x: Math.cos(a) * out * 1.25, y: low ? r * 0.8 : r * 1.9, z: Math.sin(a) * out };
    k.add(ball(r, 9), (_x, y) => tone(colour, 0.88 + chance(i, n) * 0.2 + (y / r) * 0.06), { ...p, shine: 0.2 });
    if (leaf && i % 2) k.add(gem(r * 0.3), 0x4f8a3a, { ...p, y: p.y + r });
  }));
}
export function basket(k: Kit, r: number, h: number, at: Placed): void {
  k.group(at, () => {
    k.add(lathe([[r * 0.72, 0], [r * 0.95, h * 0.7], [r, h]], 18, { ends: [0, "open"] }), (x, y, z) => tone(0xc08a48, 0.8 + 0.3 * ((Math.round(Math.atan2(x, z) * 4) + Math.round((y / h) * 3)) % 2 ? 1 : 0)));
    k.add(hoop(r, r * 0.1, TURN, 5, 20), 0xa8743a, { y: h, rx: HALF }).add(hoop(r * 0.86, r * 0.07, TURN, 5, 18), 0xa8743a, { y: h * 0.45, rx: HALF });
  });
}
/** A stall under a striped awning, full of goods. */
export function stall(k: Kit, w: number, colours: readonly [number, number], goods: readonly number[], at: Placed): void {
  k.group(at, () => {
    both((x) => both((z) => {
      const h = z > 0 ? 0.365 : 0.475;
      k.add(rod(0.012, 0.015, h, 10), TIMBER, { x: x * (w / 2 - 0.02), y: h / 2, z: z * 0.15 });
      k.add(beam(0.011, 0.075, 0.011, 0.003), TIMBER, { x: x * (w / 2 - 0.045), y: h - 0.045, z: z * 0.15, rz: x * -0.8 });
      if (z > 0) k.add(ball(0.013, 10), GOLD, { x: x * (w / 2 - 0.02), y: h + 0.02, z: 0.157, shine: 0.7 });
    }));
    // The counter: boards, a frame, and a top that leans to the buyer.
    k.add(box(w - 0.06, 0.155, 0.18), 0x7a4e28, { y: 0.078 });
    const boards = Math.round(w / 0.05);
    for (const turn of [0, Math.PI]) k.group({ ry: turn }, () => times(boards, (i) => k.add(block((w - 0.05) / boards - 0.003, 0.145, 0.01, 0.003), tone(PLANK, 0.86 + chance(i, w + turn) * 0.26), { x: ((i + 0.5) / boards - 0.5) * (w - 0.05), y: 0.08, z: 0.09 })));
    both((s) => k.group({ ry: s * HALF }, () => times(4, (i) => k.add(block(0.044, 0.145, 0.008, 0.003), tone(PLANK, 0.86 + chance(i, s) * 0.26), { x: (i - 1.5) * 0.047, y: 0.08, z: w / 2 - 0.03 }))));
    for (const y of [0.018, 0.145]) k.add(beam(w - 0.04, 0.02, 0.014, 0.003), 0x8a5c30, { y, z: 0.104 });
    k.add(beam(w, 0.018, 0.26), 0x8a5c30, { y: 0.169 });
    k.add(beam(w - 0.06, 0.014, 0.09), 0x94622f, { y: 0.27, z: -0.1 });
    goods.forEach((c, i) => {
      const x = ((i + 0.5) / goods.length - 0.5) * (w - 0.05);
      const wide = (w - 0.06) / goods.length;
      // A tray of fruit in front, jars and cloth on the shelf behind.
      k.group({ x, y: 0.178, z: 0.055, rx: 0.16 }, () => {
        k.add(box(wide - 0.014, 0.008, 0.12), 0xa8743f, { y: 0.004 });
        both((s) => { k.add(beam(wide - 0.008, 0.026, 0.008, 0.002), 0xb8844a, { y: 0.014, z: s * 0.06 }); k.add(beam(0.008, 0.026, 0.12, 0.002), 0xa87440, { x: s * (wide / 2 - 0.008), y: 0.014 }); });
        times(3, (row) => times(4, (j) => k.add(ball(0.0185, 10), (_x, y) => tone(c, 0.9 + chance(j + row * 5, i) * 0.2 + y * 3), { x: ((j + (row % 2 ? 0.5 : 0.28)) / 4 - 0.45) * (wide - 0.03), y: 0.022, z: 0.036 - row * 0.034, shine: 0.2 })));
        times(5, (j) => k.add(ball(0.0185, 10), (_x, y) => tone(c, 0.96 + chance(j, i + 7) * 0.2 + y * 3), { x: ((j % 3) - 1) * wide * 0.22 + (j > 2 ? wide * 0.1 : 0), y: 0.046, z: j > 2 ? -0.016 : 0.018, shine: 0.2 }));
      });
      k.group({ x, y: 0.277, z: -0.1 }, () => {
        if (i % 2) times(3, (j) => k.add(rod(0.013, 0.013, 0.07, 12), tone([c, 0xf4ead0, 0x3a7ab0][j]!, 0.95), { x: (j - 1) * 0.004, y: 0.013 + (j === 2 ? 0.022 : 0), z: j === 2 ? 0 : j * 0.027 - 0.013, rz: HALF }));
        else both((s) => k.add(lathe([[0.012, 0], [0.019, 0.014], [0.018, 0.03], [0.009, 0.042], [0.013, 0.048]], 14), s > 0 ? tone(c, 0.8) : 0x8a5a3a, { x: s * 0.024, shine: 0.35 }));
      });
    });
    awning(k, w + 0.06, 0.34, colours, { y: 0.49, z: -0.15 });
  });
}
export { heap };

export function fire(k: Kit, s: number, at: Placed): void {
  k.group({ ...at, s }, () => {
    times(4, (i) => k.add(rod(0.013, 0.015, 0.13, 7), 0x3a2418, { x: Math.cos(i * 1.6) * 0.02, y: 0.014, z: Math.sin(i * 1.6) * 0.02, rz: HALF - 0.2, ry: i * 1.6 }));
    // Tongues that bend and split, dark outside and bright inside.
    const tongues: readonly (readonly [number, number, number, number, number])[] = [[0, 0, 0.22, 0.066, 0xff7a1a], [0.045, 0.02, 0.15, 0.042, 0xff9a2a], [-0.045, 0.015, 0.16, 0.042, 0xff5a14], [0.02, -0.035, 0.17, 0.04, 0xff5a14], [0, 0.035, 0.14, 0.042, 0xffd84a], [0.022, 0.05, 0.08, 0.026, 0xfff0a0], [-0.026, 0.045, 0.09, 0.026, 0xffc83a]];
    tongues.forEach(([x, z, h, r, c], i) => { const bend = (chance(i, 3) - 0.5) * 0.05; k.add(sweep(([[0, 0.6], [0.14, 0.94], [0.3, 1], [0.5, 0.72], [0.74, 0.32], [1, 0]] as const).map(([t, f]) => ({ at: [bend * Math.sin(t * 4 + i), h * t, 0] as V3, w: Math.max(0.0015, r * f) })), { sides: 9, ends: ["open", 0] }), (_x, y) => tone(c, 1.1 - (y / h) * 0.25), { x, z, glow: true }); });
    times(4, (i) => k.add(gem(0.006), 0xffd060, { x: (chance(i, 1) - 0.5) * 0.12, y: 0.17 + chance(i, 2) * 0.09, z: 0.02, glow: true }));
  });
}
/** A bowl of fire on a stand. */
export function brazier(k: Kit, at: Placed, colour = 0xc88a40): void {
  k.group(at, () => {
    k.add(lathe([[0.04, 0], [0.036, 0.008], [0.022, 0.016], [0.013, 0.03], [0.018, 0.05], [0.012, 0.062], [0.014, 0.12], [0.03, 0.132], [0.05, 0.15], [0.055, 0.17], [0.05, 0.172], [0.04, 0.155]], 16, { ends: ["open", 0] }), colour, { shine: 0.7 });
    k.add(hoop(0.054, 0.004, TURN, 4, 20), tone(colour, 1.15), { y: 0.17, rx: HALF, shine: 0.75 });
    times(8, (i) => k.add(gem(0.006), tone(colour, 1.2), { x: Math.cos((i / 8) * TURN) * 0.052, y: 0.158, z: Math.sin((i / 8) * TURN) * 0.052, shine: 0.8 }));
    fire(k, 0.45, { y: 0.16 });
  });
}

/** Water with small waves, inside a low edge. */
export function water(k: Kit, w: number, d: number, at: Placed): void {
  k.group(at, () => {
    const [nx, nz] = [Math.max(5, Math.round(w / 0.055)), Math.max(4, Math.round(d / 0.05))];
    const wave = (x: number, z: number): number => 0.004 * Math.sin(x * 26 + z * 13) + 0.003 * Math.sin(z * 41 - x * 17 + 1);
    const g = new PlaneGeometry(w - 0.012, d - 0.012, nx, nz).rotateX(-HALF);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setY(i, wave(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    k.add(box(w, 0.016, d), 0x2a6c9c, { y: 0.008, shine: 0.3 }).add(g, (_x, y) => (y > 0.0048 ? 0x9ad4ee : tone(0x2f7ab0, 1 + y * 34)), { y: 0.021, shine: 0.42 });
    times(Math.round(w * d * 9) + 2, (i) => k.add(sweep([-1, -0.4, 0.3, 1].map((t) => ({ at: [t * 0.035, 0, 0.008 * (1 - t * t)] as V3, w: 0.0035 * (1.1 - t * t), h: 0.002 })), { sides: 5, side: [0, 0, 1] }), 0xd8f0fa, { x: (chance(i, 3) - 0.5) * (w - 0.1), y: 0.0275, z: (chance(i, 5) - 0.5) * d * 0.85 }));
  });
}
export const cross = (k: Kit, at: Placed, s = 1): void => void k.group({ ...at, s }, () => {
  k.add(beam(0.02, 0.15, 0.018), GOLD, { y: 0.075, shine: 0.8 }).add(beam(0.09, 0.02, 0.018), GOLD, { y: 0.1, shine: 0.8 }).add(hoop(0.026, 0.004, TURN, 6, 20), tone(GOLD, 0.9), { y: 0.1, shine: 0.8 });
  for (const [x, y] of [[0, 0.152], [0.047, 0.1], [-0.047, 0.1]] as const) k.add(ball(0.013, 10), GOLD, { x, y, shine: 0.8 });
});
export function book(k: Kit, colour: number, at: Placed): void {
  k.group(at, () => {
    k.add(box(0.138, 0.022, 0.186), 0xf4ead0, { x: 0.003 });
    times(5, (i) => k.add(box(0.139, 0.0012, 0.187), 0xd0c09a, { x: 0.003, y: (i - 2) * 0.0042 }));
    both((s) => { k.add(beam(0.15, 0.005, 0.2, 0.002), colour, { y: s * 0.0135 }); both((x) => both((z) => k.add(beam(0.022, 0.0065, 0.022, 0.002), GOLD, { x: x * 0.066, y: s * 0.0135, z: z * 0.091, shine: 0.7 }))); });
    k.add(new PlaneGeometry(0.05, 0.05).rotateX(-HALF).rotateY(HALF / 2), GOLD, { y: 0.0163, shine: 0.7 });
    k.add(sweep([-1, 1].map((s) => ({ at: [-0.073, 0, s * 0.1] as V3, w: 0.008, h: 0.016 })), { sides: 10 }), tone(colour, 0.9));
    for (const z of [-0.06, 0, 0.06]) k.add(beam(0.006, 0.034, 0.008, 0.002), tone(colour, 1.25), { x: -0.081, z });
  });
}
export function coins(k: Kit, n: number, r: number, at: Placed): void {
  k.group(at, () => times(n, (i) => {
    const p = { x: (chance(i, r * 90) - 0.5) * r * 0.28, y: r * 0.18 + i * r * 0.4, z: (chance(i, r * 70) - 0.5) * r * 0.2 };
    k.add(lathe([[r * 0.93, -r * 0.18], [r, -r * 0.13], [r, r * 0.13], [r * 0.93, r * 0.18]], 22), tone(GOLD, 0.92 + (i % 2) * 0.12), { ...p, shine: 0.85 });
    if (i === n - 1) k.add(hoop(r * 0.74, r * 0.06, TURN, 4, 20), tone(GOLD, 0.86), { ...p, y: p.y + r * 0.18, rx: HALF, shine: 0.8 }).add(ball(r * 0.3, 12), tone(GOLD, 1.08), { ...p, y: p.y + r * 0.18, s: [1, 0.35, 1], shine: 0.85 });
  }));
}
export function flask(k: Kit, colour: number, at: Placed, s = 1, corked = true): void {
  k.group({ ...at, s }, () => {
    k.add(lathe([[0.05, 0], [0.078, 0.014], [0.094, 0.045], [0.09, 0.075], [0.07, 0.112], [0.042, 0.142], [0.03, 0.165], [0.028, 0.21], [0.036, 0.218], [0.036, 0.228], [0.026, 0.23]], 24), (x, y) => tone(colour, y > 0.115 ? 1.12 : 0.92 + 0.1 * Math.max(0, x / 0.09)), { shine: 0.42 });
    k.add(hoop(0.066, 0.0035, TURN, 5, 28), tone(colour, 1.3), { y: 0.116, rx: HALF, shine: 0.4 }).add(hoop(0.031, 0.004, TURN, 5, 18), 0xc8a060, { y: 0.17, rx: HALF, shine: 0.6 });
    if (corked) k.add(rod(0.026, 0.02, 0.03, 12), 0xb8844a, { y: 0.238 });
    times(5, (i) => k.add(ball(0.006 + chance(i, 2) * 0.004, 7), 0xf0ffe8, { x: (chance(i, 1) - 0.5) * 0.08, y: 0.03 + i * 0.014, z: Math.sqrt(0.09 ** 2 - 0.04 ** 2) - 0.004, glow: true }));
  });
}

export function boat(k: Kit, at: Placed, sail: number | undefined, long = 0.8): void {
  k.group(at, () => {
    const L = long;
    // The hull: planks that lie over each other from stem to stern, open above.
    const ribs = Array.from({ length: 13 }, (_, i) => (i / 12 - 0.5) * L);
    const half = (x: number): number => 0.122 * Math.sqrt(Math.max(0.004, 1 - (Math.abs(x) / (L / 2)) ** 2.6));
    const keel = (x: number): number => 0.005 + 0.12 * (Math.abs(x) / (L / 2)) ** 3;
    const top = (x: number): number => 0.145 + 0.06 * (Math.abs(x) / (L / 2)) ** 2.4;
    const planks = 5;
    both((s) => times(planks, (j) => {
      const at2 = (x: number, t: number, lap: number): V3 => [x, keel(x) + (top(x) - keel(x)) * t, s * (half(x) * Math.sin(Math.min(1, t * 1.02) ** 0.62 * HALF) + lap)];
      const rows = [at2, at2].map((f, e) => ribs.map((x) => f(x, (j + e * 1.06) / planks, e ? 0.004 : 0.0005)));
      k.add(sheet(s > 0 ? rows : [...rows].reverse(), 0.006), tone(0x9a6232, 0.86 + ((j * 7) % 5) * 0.055));
    }));
    both((s) => k.add(sweep(ribs.map((x) => ({ at: [x, top(x) + 0.004, s * half(x)] as V3, w: 0.007, h: 0.007 })), { sides: 5, side: [0, 0, 1] }), 0x6e4322));
    k.add(sweep(ribs.map((x) => ({ at: [x * 1.005, keel(x) + 0.002, 0] as V3, w: 0.008, h: 0.01 })), { sides: 4, side: [0, 0, 1] }), 0x6e4322);
    both((s) => k.add(sweep([{ at: [s * L * 0.495, 0.12, 0], w: 0.012 }, { at: [s * L * 0.512, 0.2, 0], w: 0.01 }, { at: [s * L * 0.5, 0.245, 0], w: 0.012 }], { sides: 8, side: [0, 0, 1], ends: [0, 0.008] }), 0x6e4322));
    // Deck and thwarts.
    times(7, (i) => { const x = (i - 3) * L * 0.11; k.add(beam(L * 0.106, 0.01, half(Math.abs(x) + L * 0.05) * 1.8, 0.002), tone(0xc89458, 0.88 + chance(i, 2) * 0.2), { x, y: 0.128 }); });
    for (const x of [-0.26, 0.26]) k.add(beam(0.04, 0.012, half(x * L) * 1.72), 0xa87038, { x: x * L, y: 0.15 });
    if (sail === undefined) return;
    k.add(rod(0.009, 0.015, 0.62, 12), TIMBER, { y: 0.44 }).add(rod(0.007, 0.007, 0.44, 10), TIMBER, { y: 0.68, z: 0.018, rz: HALF }).add(rod(0.006, 0.006, 0.42, 10), TIMBER, { y: 0.265, z: 0.024, rz: HALF }).add(ball(0.014, 10), GOLD, { y: 0.756, shine: 0.7 });
    const cloth = (t: number, u: number): V3 => [u * (0.21 - t * 0.02), 0.27 + t * 0.41, 0.03 + Math.sin(t * Math.PI) * 0.07 * (1 - u * u * 0.4) + 0.003 * Math.sin(u * 15)];
    const strip = (from: number, to: number, c: number): void => void k.add(sheet(Array.from({ length: 8 }, (_, i) => Array.from({ length: 3 }, (_, j) => cloth(i / 7, from + ((to - from) * j) / 2))), 0.004), c);
    times(6, (i) => strip(-1 + i / 3, -1 + (i + 1) / 3, tone(sail, i % 2 ? 0.93 : 1)));
    // Ropes, and rings that hold the sail.
    both((s) => { k.add(sweep([{ at: [0, 0.73, 0], w: 0.0025 }, { at: [s * L * 0.46, 0.2, 0], w: 0.0025 }], { sides: 5, side: [0, 0, 1] }), 0xd8c8a0); both((z) => k.add(sweep([{ at: [0, 0.69, 0], w: 0.0022 }, { at: [s * 0.07, 0.15, z * 0.112], w: 0.0022 }], { sides: 4, side: [0, 0, 1] }), 0xb8a070)); });
    times(5, (i) => k.add(hoop(0.011, 0.0026, TURN, 4, 10), 0xe8dcc0, { x: (i - 2) * 0.09, y: 0.68, z: 0.02, ry: HALF }));
  });
}
/** A bench of stone, a planter, a potted bush: green before a pale wall. */
export function pot(k: Kit, at: Placed, colour = 0x3f8a3a, clay = MARBLE): void {
  k.group(at, () => {
    k.add(lathe([[0.03, 0], [0.036, 0.008], [0.028, 0.016], [0.045, 0.05], [0.052, 0.056], [0.052, 0.064], [0.04, 0.064]], 20), tone(clay, 0.94));
    crown(k, [[0, 0.108, 0, 0.052]], colour, 5);
  });
}
