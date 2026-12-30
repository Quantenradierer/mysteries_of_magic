// A trial of the finer set of models: the Human swordsman with up to 6,000, 12,000 or 24,000 triangles. Measures, joints, stance and
// colours are those of the ordinary one, so every motion fits both and one can take the other's place.
import { type BufferGeometry, SphereGeometry, TorusGeometry } from "three";
import { type Kit, type Paint, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { rosy } from "./body";
import { HUMAN } from "./human";
import { onHead, strapped, SWORDSMEN } from "./sets";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, GOLD, LEATHER, MAIL, type Race, shade, STEEL } from "./soldier";

const TAU = Math.PI * 2;
const HAIR = 0x7d4e2b;
/** 1 has up to 6,000 triangles, 2 up to 12,000, 4 up to 24,000. */
export type Detail = 1 | 2 | 4;
/** How many times the corners of the first level a round form has, in each direction. */
const FINER: Readonly<Record<Detail, number>> = { 1: 1, 2: 1.096, 4: 1.408 };
const finer = (level: Detail) => (n: number): number => Math.round(n * FINER[level]);
/** A profile for `lathe` as a soft curve through `n` rings; on the first level as it is. */
const soft = (level: Detail, profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] => (level === 1 ? [...profile] : smooth(profile.map(([w, y]) => ({ at: [0, y, 0], w })), n).map(({ at, w }) => [w, at[1]] as const));
/** Rows of mail that stand out in turn. */
const rows = (rings: readonly Ring[], by: number): Ring[] => rings.map((g, i) => (i === 0 || i === rings.length - 1 ? g : { at: g.at, w: g.w * (1 + (i % 2 ? by : -by)), h: (g.h ?? g.w) * (1 + (i % 2 ? by : -by)) }));
/** Rings of mail: light and dark links in turn. */
const links = (colour: number, cell = 0.0085, round = 20): Paint => (x, y, z) => shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.88 : 1.05);
/** A closed outline with soft corners, `n` points. */
function loop(points: readonly (readonly [number, number])[], n: number): [number, number][] {
  const c = points.length;
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * c;
    const [j, f] = [Math.floor(t), t - Math.floor(t)];
    const [p, q, r, s] = [-1, 0, 1, 2].map((d) => points[(j + d + c) % c]!) as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
    const mid = (a: 0 | 1): number => 0.5 * (2 * q[a] + (r[a] - p[a]) * f + (2 * p[a] - 5 * q[a] + 4 * r[a] - s[a]) * f * f + (3 * q[a] - p[a] - 3 * r[a] + s[a]) * f ** 3);
    return [mid(0), mid(1)];
  });
}
/** Presses folds into a skirt: `n` of them, `deep(y)` of its width. */
function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.7) - 0.35);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

export function highMenFine(level: Detail): Race {
  const q = finer(level);
  const rich = level > 1;
  return {
  ...HUMAN,
  fine: { sides: q(12), rings: rich ? 9 * level + 3 : 9, relief: rich ? 0.035 : 0, sleeve: (c) => (rich ? links(c, 0.0052, 26) : links(c)) },

  head(k, m) {
    const { y, z, r } = m.head;
    const { skin } = HUMAN;
    k.group({ y, z, s: r / 0.07 }, () => {
      k.add(sweep(smooth([{ at: [0, -0.082, 0.016], w: 0.022, h: 0.02 }, { at: [0, -0.064, 0.01], w: 0.044, h: 0.044 }, { at: [0, -0.026, 0.004], w: 0.062, h: 0.062 }, { at: [0, 0.02, 0], w: 0.067, h: 0.066 }], q(8)), { sides: q(16), ends: [0.006, "open"] }), rosy(skin));
      if (rich) both((s) => {
        // A moustache, the wings of the nose, and lines of the cheeks.
        k.add(sweep(smooth([{ at: [s * 0.001, -0.0365, 0.0675], w: 0.005, h: 0.005 }, { at: [s * 0.014, -0.039, 0.0635], w: 0.0055, h: 0.005 }, { at: [s * 0.027, -0.047, 0.052], w: 0.0015, h: 0.0015 }], q(5)), { sides: q(5), ends: [0.001, "open"], side: [0, 1, 0] }), HAIR);
        k.add(new SphereGeometry(0.0055, q(5), q(4)), shade(skin, 0.95), { x: s * 0.0095, y: -0.0245, z: 0.0655 });
      });
      // Nose, with its wings; lips; eyes under heavy lids.
      k.add(sweep([{ at: [0, 0.012, 0.062], w: 0.006, h: 0.006 }, { at: [0, -0.012, 0.07], w: 0.008, h: 0.009 }, { at: [0, -0.024, 0.074], w: 0.0125, h: 0.011 }, { at: [0, -0.031, 0.066], w: 0.008, h: 0.007 }], { sides: q(6), ends: ["open", 0.002] }), shade(skin, 0.97));
      k.add(sweep([-0.017, -0.006, 0, 0.006, 0.017].map((x): { at: V3; w: number } => ({ at: [x, -0.046 + Math.abs(x) * 0.1, 0.0605 - x * x * 14], w: Math.abs(x) > 0.01 ? 0.0012 : 0.0032 })), { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), 0xc07e62);
      both((s) => {
        if (rich) {
          k.add(new SphereGeometry(0.0125, q(9), q(6)), 0xf3ece0, { x: s * 0.026, y: -0.003, z: 0.0565, s: [1.05, 1, 0.55] });
          k.add(new SphereGeometry(0.0088, q(8), q(5)), 0x3a5470, { x: s * 0.0255, y: -0.003, z: 0.0605, s: [0.9, 1.1, 0.5] });
          k.add(new SphereGeometry(0.0062, q(7), q(4)), 0x15100e, { x: s * 0.0255, y: -0.003, z: 0.0628, s: [0.9, 1.1, 0.45] });
        } else k.add(new SphereGeometry(0.0118, q(7), q(5)), 0x221a18, { x: s * 0.026, y: -0.003, z: 0.0575, s: [0.95, 1.2, 0.55] });
        k.add(shape.gem(0.0036), 0xffffff, { x: s * 0.026 + 0.004, y: 0.003, z: 0.0645 });
        k.add(sweep([-1, 0, 1].map((t): { at: V3; w: number; h: number } => ({ at: [s * 0.026 + t * 0.0135, 0.0095 - Math.abs(t) * 0.006, 0.0615 - Math.abs(t) * 0.006], w: 0.0035, h: 0.004 })), { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), shade(skin, 0.86));
      });
    });
  },

  trunk(k, m, dress) {
    const { waist, chest, shoulder } = m;
    const hem = waist.y - 0.1;
    const rings = [{ at: [0, hem, 0] as V3, w: waist.w * 1.42, h: waist.h * 1.48 }, { at: [0, hem + 0.007, 0] as V3, w: waist.w * 1.41, h: waist.h * 1.47 }, { at: [0, hem + 0.014, 0] as V3, w: waist.w * 1.38, h: waist.h * 1.43 }, { at: [0, hem + 0.019, 0] as V3, w: waist.w * 1.36, h: waist.h * 1.41 },
      ...smooth([{ at: [0, hem + 0.036, 0], w: waist.w * 1.29, h: waist.h * 1.32 }, { at: [0, waist.y - 0.035, 0], w: waist.w * 1.17, h: waist.h * 1.17 }, { at: [0, waist.y, 0], w: waist.w, h: waist.h }, { at: [0, chest.y, 0.003], w: chest.w, h: chest.h }, { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 }, { at: [0, shoulder.y + 0.036, 0], w: 0.04, h: 0.036 }], q(9))];
    const g = folds(sweep(rings, { sides: q(26), ends: ["open", "open"], square: 2.3 }), 7, (y) => 0.085 * Math.min(1, Math.max(0, (waist.y - 0.01 - y) / 0.085)) + 0.012 * Math.max(0, 1 - Math.abs(y - waist.y - 0.035) / 0.03));
    k.add(g, (_x, y) => (y < hem + 0.0135 ? CREAM : y < hem + 0.0185 ? GOLD : dress.tunic), { crisp: true });
    // The belt with stitched edges, a buckle one can look through, its loose end, and a pouch.
    const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
    k.add(lathe([[1, -0.014], [1.07, -0.011], [1.07, 0.011], [1, 0.014]], q(24), { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: waist.y, s });
    const front = waist.h * 1.13;
    /** Places round the trunk at a height, as its rounded cross-section runs. */
    const round = (n: number, w: number, h: number, each: (x: number, z: number, a: number) => void): void => {
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * TAU;
        const [c, d] = [Math.cos(a), Math.sin(a)];
        const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
        each(c * f * w, d * f * h, a);
      }
    };
    if (rich) {
      round(level === 4 ? 26 : 18, s[0] * 1.075, s[2] * 1.075, (x, z) => { if (z < front * 0.8 || Math.abs(x) > 0.024) k.add(level === 4 ? new SphereGeometry(0.0042, 6, 4) : shape.gem(0.0045), GOLD, { x, y: waist.y, z, shine: 0.8 }); });
      // A collar with a gold edge.
      k.add(lathe(soft(level, [[1.02, -0.006], [1.16, 0], [1.02, 0.006]], q(4)), q(18), { ends: ["open", "open"] }), GOLD, { y: shoulder.y + 0.026, s: [0.052, 1, 0.046], shine: 0.6 });
    }
    for (const [w, h, x, y] of [[0.036, 0.006, 0, 0.016], [0.036, 0.006, 0, -0.016], [0.006, 0.032, 0.016, 0], [0.006, 0.032, -0.016, 0], [0.018, 0.004, 0.006, 0]] as const) k.add(shape.box(w, h, 0.007), GOLD, { x, y: waist.y + y, z: front, shine: 0.75 });
    k.add(sheet([[[0.022, waist.y + 0.004, front - 0.004], [0.036, waist.y + 0.004, front - 0.006]], [[0.026, waist.y - 0.03, front + 0.004], [0.04, waist.y - 0.03, front + 0.001]], [[0.03, waist.y - 0.06, front + 0.013], [0.041, waist.y - 0.058, front + 0.01]]], 0.004), shade(dress.belt, 1.15));
    k.group({ x: -waist.w * 0.84, y: waist.y - 0.024, z: waist.h * 0.82, ry: -0.75 }, () => {
      k.add(sweep([{ at: [0, -0.024, 0], w: 0.019, h: 0.012 }, { at: [0, -0.004, 0], w: 0.022, h: 0.015 }, { at: [0, 0.018, 0], w: 0.017, h: 0.01 }], { sides: q(8), square: 3, ends: [0.003, 0.002] }), LEATHER);
      k.add(plate([[-0.019, 0.016], [-0.016, -0.004], [0, -0.012], [0.016, -0.004], [0.019, 0.016]], 0.005), DARK_LEATHER, { z: 0.015 });
      k.add(shape.gem(0.005), GOLD, { y: -0.007, z: 0.02, shine: 0.7 });
    });
  },

  hand(k, m, at, from) {
    const size = 0.029 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.82, q(7), q(5)), HUMAN.skin, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
      // Four fingers closed round what it holds, and the thumb over them.
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => void k.add(sweep((rich ? Array.from({ length: 3 + level * 2 }, (_, i) => i / (2 + level * 2)) : [0, 0.4, 0.75, 1]).map((t): { at: V3; w: number } => { const e = wrist + a + (b - a) * t; return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) * (rich ? 1 + 0.1 * Math.cos(t * 14) : 1) }; }), { sides: level === 1 ? 4 : level === 2 ? 6 : 8, ends: ["open", w * 0.5], side: [0, 1, 0] }), shade(HUMAN.skin, 1.03));
      [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 4 - Math.abs(i - 1.6) * 0.15, 0.84, 0.25));
      finger(0.55, -0.4, -2.1, 0.9, 0.25, 0.15);
    });
  },

  foot(k, m, ankle, knee, dress) {
    const [x, y, z] = ankle;
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    const on = (t: number, w: number, back = 0): { at: V3; w: number } => ({ at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back], w: w * m.leg });
    // Wrinkles at the ankle, a calf, and a cuff that is turned down.
    k.add(sweep([on(-0.15, 0.027), on(0.02, 0.0285), on(0.12, 0.0262), on(0.22, 0.0295), on(0.5, 0.0335, 0.004), on(0.72, 0.0345, 0.002)], { sides: q(12), ends: ["open", "open"] }), dress.boots);
    k.add(sweep([on(0.66, 0.037, 0.002), on(0.7, 0.0405, 0.001), on(0.95, 0.041), on(1, 0.0375), on(0.98, 0.032)], { sides: q(12), ends: ["open", "open"] }), shade(dress.boots, 1.28));
    k.add(sweep([on(0.36, 0.034, 0.003), on(0.4, 0.0355, 0.003), on(0.46, 0.0352, 0.003)], { sides: q(8), ends: ["open", "open"] }), DARK_LEATHER);
    // Stitches down the outside, and laces over the instep.
    if (rich) for (let i = 0; i < 3 + level; i++) k.add(sweep([-1, 0, 1].map((a) => ({ at: [x + a * 0.012, y - 0.004 + i * 0.006, z + 0.0285 * m.leg - Math.abs(a) * 0.004 - i * 0.001] as V3, w: 0.0022 })), { sides: 4, ends: ["open", "open"], side: [0, 1, 0] }), CREAM);
    k.add(shape.box(0.012, 0.013, 0.006), GOLD, { x: on(0.41, 0).at[0], y: on(0.41, 0).at[1], z: on(0.41, 0).at[2] + 0.034 * m.leg, shine: 0.7 });
    k.group({ x, y: y - 0.04, z, ry: Math.sign(x) * 0.22 }, () => {
      const shoe = smooth([{ at: [0, 0.024, -0.031], w: 0.021, h: 0.019 }, { at: [0, 0.027, 0.004], w: 0.0275, h: 0.024 }, { at: [0, 0.02, 0.05], w: 0.0265, h: 0.016 }], q(5));
      k.add(sweep(shoe, { sides: q(10), ends: [0.008, 0.013], square: 2.5 }), shade(dress.boots, 0.92));
      k.add(sweep(shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.05] as V3, w: w * 1.1, h: 0.0045 })), { sides: 4, turn: Math.PI / 4, ends: [0.006, 0.013] }), 0x3a2a20);
    });
  },
  };
}

export function swordsmenFine(level: Detail): EquipmentSet {
  const q = finer(level);
  const rich = level > 1;
  return {
  ...SWORDSMEN,

  head(k, f) {
    onHead(k, f, () => {
      const n = q(20);
      k.add(lathe(soft(level, [[0.0735, 0.012], [0.0755, 0.026], [0.074, 0.042], [0.066, 0.064], [0.052, 0.083], [0.03, 0.098]], q(8)), n, { ends: ["open", 0.008] }), STEEL, { z: -0.003, shine: 0.9 });
      k.add(lathe(soft(level, [[0.075, 0.003], [0.082, 0.007], [0.0835, 0.015], [0.082, 0.023], [0.076, 0.028]], q(6)), n, { ends: ["open", "open"] }), GOLD, { z: -0.003, shine: 0.75 });
      for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; k.add(rich ? new SphereGeometry(0.0046, q(5), q(3)) : shape.gem(0.0048), shade(GOLD, 1.12), { x: Math.cos(a) * 0.084, y: 0.015, z: Math.sin(a) * 0.084 - 0.003, shine: 0.85 }); }
      // Two bands over the crown, one of them raised to a comb.
      const crown = [[0.0765, 0.026], [0.0752, 0.042], [0.0672, 0.0655], [0.053, 0.085], [0.0295, 0.1]] as const;
      const over = (raise: number, w: number, high: number, turn: number): void => {
        const half = crown.map(([r, y]): V3 => [0, y + raise * (y - 0.026) * 12, r + raise]);
        const line = [...half, [0, 0.1075 + raise, 0] as V3, ...half.map(([, y, z]): V3 => [0, y, -z]).reverse()];
        k.add(sweep(rich ? smooth(line.map((at) => ({ at, w, h: high })), q(17)) : line.map((at) => ({ at, w, h: high })), { sides: rich ? 6 : 4, turn: Math.PI / 4, ends: ["open", "open"] }), shade(STEEL, 0.84), { ry: turn, z: -0.003, shine: 0.9 });
      };
      over(0.002, 0.008, 0.007, 0);
      over(0, 0.008, 0.0045, Math.PI / 2);
      // Rivets along the bands.
      if (rich) for (const turn of [0, 1, 2, 3]) for (const [r, y] of crown.slice(1, 4)) k.group({ ry: (turn * Math.PI) / 2, z: -0.003 }, () => k.add(new SphereGeometry(0.0034, q(5), q(3)), shade(STEEL, 1.2), { y: y + 0.004, z: r + (turn % 2 ? 0.004 : 0.008), shine: 0.9 }));
      k.add(sweep([{ at: [0, 0.026, 0.079], w: 0.012, h: 0.005 }, { at: [0, 0.004, 0.0815], w: 0.007, h: 0.005 }, { at: [0, -0.026, 0.0835], w: 0.0095, h: 0.005 }, { at: [0, -0.039, 0.083], w: 0.006, h: 0.004 }], { sides: q(6), ends: ["open", 0.002] }), STEEL, { shine: 0.85 });
      // A mail hood that ends on the shoulders in points.
      const mail = sweep((rich ? (g: readonly Ring[]) => rows(g, 0.02) : (g: Ring[]) => g)(smooth([{ at: [0, -0.104, -0.012], w: 0.08, h: 0.066 }, { at: [0, -0.05, -0.022], w: 0.066, h: 0.052 }, { at: [0, 0.012, -0.012], w: 0.073, h: 0.063 }], rich ? 8 + level * 5 : 7)), { sides: n, ends: ["open", "open"] });
      const p = mail.getAttribute("position");
      for (let i = 0; i < n; i++) p.setY(i, p.getY(i) + (rich ? Math.cos((i / n) * TAU * 10) * 0.008 : i % 2 ? 0.007 : -0.007));
      k.add(mail, rich ? links(MAIL, 0.0055, 24) : links(MAIL, 0.014, 20), { shine: 0.4, crisp: true });
      if (level === 4) for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU;
        k.add(new TorusGeometry(0.0062, 0.0016, 4, 7), shade(MAIL, i % 2 ? 1.15 : 0.95), { x: Math.cos(a) * 0.079, y: -0.092 + Math.cos(a * 10) * 0.008, z: Math.sin(a) * 0.0665 - 0.012, ry: Math.PI / 2 - a, shine: 0.5 });
      }
    });
  },

  chest(k, f) {
    const { m } = f;
    both((s) => k.group({ x: s * m.shoulder.x * 1.03, y: m.shoulder.y + 0.008, rz: -s * 0.35 }, () => {
      // Three plates that lie over each other, gold along the lowest edge.
      const lame = (y: number, r: number, h: number, last: boolean): void => void k.add(sweep([{ at: [0, y, 0], w: r * 1.03 }, { at: [0, y + 0.004, 0], w: r * 1.05 }, { at: [0, y + h, 0], w: r * 0.93 }], { sides: q(12), ends: ["open", "open"] }), (_x, py) => (last && py < y + 0.0025 ? GOLD : last ? shade(STEEL, 0.94) : STEEL), { shine: 0.85, crisp: true });
      lame(-0.027, 0.05, 0.019, true);
      lame(-0.012, 0.0475, 0.019, false);
      k.add(sweep([{ at: [0, 0.003, 0], w: 0.0455 }, { at: [0, 0.007, 0], w: 0.0465 }, { at: [0, 0.022, 0], w: 0.04 }, ...(rich ? [{ at: [0, 0.031, 0] as V3, w: 0.033 }] : []), { at: [0, 0.038, 0], w: 0.024 }], { sides: q(12), ends: ["open", 0.006] }), STEEL, { shine: 0.9 });
      k.add(shape.gem(0.007), GOLD, { y: 0.046, shine: 0.8 });
      if (rich) for (let i = 0; i < 6 + level; i++) { const a = (i / (6 + level)) * TAU; k.add(new SphereGeometry(0.0034, q(5), q(3)), GOLD, { x: Math.cos(a) * 0.0515, y: -0.017, z: Math.sin(a) * 0.0515, shine: 0.8 }); }
    }));
    // A bevelled lozenge with a jewel on the coat.
    const z = m.chest.h * 1.06;
    k.add(plate([[0, -0.032], [0.022, 0], [0, 0.032], [-0.022, 0]], 0.01, 0.003), GOLD, { y: m.chest.y, z, shine: 0.7 });
    k.add(shape.gem(0.009), shade(f.banner, 1.3), { y: m.chest.y, z: z + 0.005, s: [0.8, 1.2, 0.6], shine: 0.9 });
  },

  weapon(k) {
    k.group({ rx: 0.3, rz: 0.1 }, () => {
      k.add(sweep([{ at: [0, 0.045, 0], w: 0.024, h: 0.0085 }, { at: [0, 0.16, 0], w: 0.0215, h: 0.0078 }, { at: [0, 0.27, 0], w: 0.019, h: 0.007 }, { at: [0, 0.31, 0], w: 0.0115, h: 0.0055 }, { at: [0, 0.337, 0], w: 0.0012, h: 0.0012 }], { sides: 4 }), 0xc6cfd8, { facet: true, shine: 0.95 });
      k.add(shape.box(0.0065, 0.17, 0.0165), DARK_STEEL, { y: 0.135, shine: 0.7 });
      // A guard whose ends turn up, a grip bound with cord, a round pommel.
      k.add(sweep([-1, -0.82, -0.3, 0.3, 0.82, 1].map((t): { at: V3; w: number; h: number } => ({ at: [t * 0.054, 0.038 + t * t * 0.011, 0], w: Math.abs(t) > 0.9 ? 0.0135 : 0.0085, h: Math.abs(t) > 0.9 ? 0.0135 : 0.0085 })), { sides: q(6), side: [0, 0, 1], ends: [0.004, 0.004] }), GOLD, { shine: 0.8 });
      k.add(lathe(Array.from({ length: 9 }, (_, i) => [i % 2 ? 0.0125 : 0.01, -0.038 + i * 0.009] as const), q(7), { ends: ["open", "open"] }), (_x, y) => (Math.round((y + 0.038) / 0.009) % 2 ? LEATHER : DARK_LEATHER));
      k.add(lathe([[0.01, -0.009], [0.021, -0.005], [0.021, 0.005], [0.01, 0.009]], q(10)), GOLD, { y: -0.05, rx: Math.PI / 2, shine: 0.8 });
      k.add(shape.gem(0.008), 0xc23b30, { y: -0.05, z: 0.009, shine: 0.8 });
    });
  },

  left(k, f) {
    const count = level === 1 ? 24 : level === 2 ? 36 : 48;
    const outline = loop([[0, -0.162], [0.054, -0.102], [0.089, -0.03], [0.1, 0.05], [0.099, 0.112], [0.05, 0.124], [0, 0.128], [-0.05, 0.124], [-0.099, 0.112], [-0.1, 0.05], [-0.089, -0.03], [-0.054, -0.102]], count);
    const [step, far] = [count / 12, Array.from({ length: rich ? 3 + level * 2 : 0 }, (_, i, all = 3 + level * 2) => 0.94 - (0.92 * i) / (all - 1))];
    strapped(k, f, 0.42, -0.1, () => {
      const bulge = (x: number, y: number): number => 0.036 - (x * x + y * y) * 1.55;
      const shells = (scales: readonly number[], off: number): V3[][] => scales.map((s) => [...outline, outline[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) + off]));
      // The face, painted in the owner's colour with a paler edge; planks behind.
      k.add(sheet(shells(rich ? far : [0.94, 0.8, 0.5, 0.02], 0.006), 0), (x, y) => { const e = Math.max(Math.abs(x) / 0.1, -y / 0.16, y / 0.125); return shade(f.banner, e > 0.74 ? 0.84 : 1.05); });
      k.add(sheet(shells(rich ? [0.02, 0.35, 0.65, 0.96] : [0.02, 0.96], -0.004), 0), (x) => (Math.floor(x / 0.03 + 9) % 2 ? shade(LEATHER, 0.9) : LEATHER), { crisp: true });
      // A rounded metal border with rivets.
      k.add(sweep([...outline, outline[0]!].map(([x, y]) => ({ at: [x * 0.965, y * 0.965, bulge(x, y) + 0.004] as V3, w: 0.0085, h: 0.0095 })), { sides: q(6), ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.7 });
      outline.forEach(([x, y], i) => { if (i % step === 0) k.add(rich ? new SphereGeometry(0.0055, q(6), q(4)) : shape.gem(0.0058), shade(GOLD, 1.15), { x: x * 0.965, y: y * 0.965, z: bulge(x, y) + 0.0135, shine: 0.85 }); });
      // A raised cross, wider at its ends, with a boss in the middle.
      const bar = (from: V3, to: V3): void => {
        const upright = from[0] === to[0];
        k.add(sweep([0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map((t) => {
          const [x, y] = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
          return { at: [x, y, bulge(x, y) + 0.0065] as V3, w: 0.0075 + Math.abs(t - 0.5) ** 2 * 0.032, h: 0.005 };
        }), { sides: 4, side: upright ? [1, 0, 0] : [0, 1, 0], ends: ["open", "open"] }), GOLD, { shine: 0.7, facet: true });
      };
      bar([0, 0.108, 0], [0, -0.138, 0]);
      bar([-0.086, 0.03, 0], [0.086, 0.03, 0]);
      // A lily in each quarter: three petals and a band.
      if (rich) for (const [x, y, size] of [[-0.046, 0.074, 1], [0.046, 0.074, 1], [-0.04, -0.025, 0.95], [0.04, -0.025, 0.95]] as const) k.group({ x, y, z: bulge(x, y) + 0.0075, ry: x * 3.1, rx: -y * 3.1, s: size }, () => {
        const petal = (points: readonly V3[], w: number): void => void k.add(sweep(smooth(points.map((at, i) => ({ at, w: w * [0.5, 1, 0.12][i]!, h: 0.003 })), q(5)), { sides: q(5), ends: ["open", "open"] }), GOLD, { shine: 0.75 });
        petal([[0, -0.016, 0], [0, 0.006, 0.001], [0, 0.025, 0]], 0.0075);
        both((t) => petal([[t * 0.002, -0.016, 0], [t * 0.0125, 0.006, 0.001], [t * 0.02, -0.003, 0]], 0.005));
        k.add(shape.box(0.022, 0.0045, 0.006), shade(GOLD, 1.1), { y: -0.006, shine: 0.75 });
      });
      k.add(lathe(soft(level, [[0.023, 0], [0.024, 0.004], [0.017, 0.011], [0.008, 0.016]], q(5)), q(12), { ends: ["open", 0.002] }), STEEL, { y: 0.03, z: bulge(0, 0.03) + 0.005, rx: Math.PI / 2, shine: 0.9 });
    });
  },
  };
}

export const HUMAN_FINE = highMenFine(1);
export const SWORDSMEN_FINE = swordsmenFine(1);
