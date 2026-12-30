// Fine versions of the gear some races bring to a set themselves: a round shield, a curved blade, two helmets.
// Same places and sizes as `roundShield` and `curvedBlade` in figures/body.ts and the helmets of the ordinary races.
import { SphereGeometry } from "three";
import { both, DARK_LEATHER, DARK_STEEL, type Fit, GOLD, LEATHER, type Measures, shade, STEEL, WOOD } from "../figures/soldier";
import { inHead } from "../figures/body";
import { strapped } from "../figures/sets";
import type { Kit } from "../kit";
import { lathe, oval, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";

const TAU = Math.PI * 2;
const round = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] => smooth(profile.map(([w, y]) => ({ at: [0, y, 0], w })), n).map(({ at, w }) => [w, at[1]] as const);
const stud = (k: Kit, colour: number, r: number, at: V3, shine = 0.85): void => void k.add(new SphereGeometry(r, 5, 3), colour, { x: at[0], y: at[1], z: at[2], shine });

export function fineRoundShield(k: Kit, f: Fit, r: number, { rim, boss, spikes = 0 }: { rim: number; boss: number; spikes?: number }): void {
  strapped(k, f, 0.42, -0.12, () => {
    const n = 32;
    const edge = oval(r, r, n);
    const whole = [...edge, edge[0]!];
    const high = (s: number): number => 0.03 * (1 - s ** 1.7);
    const shell = (scales: readonly number[], off: number): V3[][] => scales.map((s) => whole.map(([x, y]): V3 => [x * s, y * s, high(s) + off]));
    // The face in the owner's colour, eight fields a little lighter and darker in turn and a dark line inside the rim.
    k.add(sheet(shell([0.97, 0.88, 0.84, 0.6, 0.36, 0.1], 0.005), 0), (x, y) => {
      const s = Math.hypot(x, y) / r;
      if (s > 0.86) return shade(f.banner, 0.72);
      return shade(f.banner, Math.floor(((Math.atan2(y, x) / TAU + 1) * 8) % 8) % 2 ? 0.9 : 1.08);
    }, { crisp: true });
    // Planks and a grip bar behind.
    k.add(sheet(shell([0.1, 0.5, 0.97], -0.004), 0), (x) => shade(WOOD, Math.floor(x / 0.026 + 20) % 2 ? 0.8 : 0.95), { crisp: true });
    k.add(sweep([{ at: [0, -r * 0.8, 0.002], w: 0.008, h: 0.004 }, { at: [0, 0, 0.018], w: 0.008, h: 0.004 }, { at: [0, r * 0.8, 0.002], w: 0.008, h: 0.004 }], { sides: 4, ends: ["open", "open"] }), DARK_STEEL, { shine: 0.5 });
    k.add(sweep(whole.map(([x, y]) => ({ at: [x, y, 0] as V3, w: 0.01 })), { sides: 7, ends: ["open", "open"], side: [0, 0, 1] }), rim, { shine: 0.65 });
    for (let i = 0; i < 16; i++) stud(k, shade(rim, 1.2), 0.0048, [edge[i * 2]![0], edge[i * 2]![1], 0.0095]);
    // The boss on its riveted plate.
    k.add(lathe([[r * 0.56, 0], [r * 0.54, 0.005], [r * 0.4, 0.008]], 20, { ends: ["open", "open"] }), shade(boss, 0.82), { z: 0.018, rx: Math.PI / 2, shine: 0.75 });
    k.add(lathe(round([[r * 0.42, 0.004], [r * 0.38, 0.018], [r * 0.2, spikes ? 0.026 : 0.03], [0.004, spikes ? 0.075 : 0.034]], 7), 16, { ends: ["open", 0.002] }), boss, { z: 0.02, rx: Math.PI / 2, shine: 0.9 });
    for (let i = 0; i < 8; i++) stud(k, shade(boss, 1.15), 0.0045, [Math.cos((i / 8) * TAU) * r * 0.48, Math.sin((i / 8) * TAU) * r * 0.48, 0.027]);
    for (let i = 0; i < spikes; i++) {
      const a = ((i + 0.5) / spikes) * TAU;
      k.group({ x: Math.cos(a) * r * 0.76, y: Math.sin(a) * r * 0.76, z: 0.012, rx: Math.PI / 2 }, () => k.add(lathe([[0.02, 0], [0.02, 0.005], [0.0145, 0.008], [0.009, 0.028], [0.001, 0.05]], 8, { ends: ["open", 0.001] }), rim, { shine: 0.7 }));
    }
  });
}

export function fineCurvedBlade(k: Kit, { wide = 0.026, bend = 0.06, long = 0.33, notch = false } = {}): void {
  k.group({ rx: 0.3, rz: 0.1, ry: -1.1 }, () => {
    const at = (t: number, side = 0): V3 => [side, 0.045 + t * (long - 0.045), -bend * t * t + bend * 0.35 * t];
    const width = notch ? [0.019, 0.024, wide * 1.15, wide * 0.92, wide] : [0.018, 0.02, wide * 0.95, wide, wide * 0.7];
    const keys = [0, 0.3, 0.55, 0.62, 0.84];
    const wideAt = (t: number): number => { const i = keys.filter((q) => q <= t).length - 1; const [a, b] = [keys[i]!, keys[i + 1] ?? 1]; const u = (t - a) / (b - a); return width[i]! * (1 - u) + (width[i + 1] ?? 0.004) * u; };
    // A ground edge: six corners round the blade, thin at both sides. A cleaver has bites out of its edge.
    const rings: Ring[] = Array.from({ length: 19 }, (_, i) => { const t = i / 19; return { at: at(t), w: 0.0068 - t * 0.0018, h: wideAt(t) * (notch && (i === 6 || i === 10 || i === 14) ? 0.8 : 1) }; });
    k.add(sweep([...rings, { at: at(1), w: 0.0016, h: 0.002 }], { sides: 6 }), 0xc6cfd8, { facet: true, shine: 0.95 });
    // The groove along each flat side.
    both((s) => k.add(sweep([0.06, 0.2, 0.34, 0.48, 0.6].map((t, i) => ({ at: at(t, s * 0.0058), w: 0.0014, h: i === 4 ? 0.0012 : 0.0045 })), { sides: 4, ends: ["open", "open"] }), DARK_STEEL, { shine: 0.7 }));
    k.add(sweep(smooth([{ at: [0, 0.046, -0.044], w: 0.012, h: 0.0095 }, { at: [0, 0.039, -0.02], w: 0.0135, h: 0.0075 }, { at: [0, 0.039, 0.02], w: 0.0135, h: 0.0075 }, { at: [0, 0.032, 0.044], w: 0.012, h: 0.0095 }], 8), { sides: 8, ends: [0.004, 0.004] }), GOLD, { shine: 0.75 });
    k.add(lathe(Array.from({ length: 10 }, (_, i) => [i % 2 ? 0.0136 : 0.0112, -0.042 + i * 0.0084] as const), 9, { ends: ["open", "open"] }), (_x, y) => (Math.round((y + 0.042) / 0.0084) % 2 ? LEATHER : DARK_LEATHER));
    k.add(lathe(round([[0.008, -0.062], [0.0165, -0.054], [0.0165, -0.046], [0.01, -0.039]], 6), 10, { ends: [0.003, "open"] }), notch ? DARK_STEEL : GOLD, { shine: 0.7 });
  });
}

/** The clansfolk' helmet: a banded iron cap, a brim of fur and two horns. */
export function hornedHelmet(k: Kit, m: Measures, fur: number, horn: number): void {
  inHead(k, m, () => {
    const cap = [[0.075, 0.012], [0.075, 0.036], [0.058, 0.074], [0.02, 0.1]] as const;
    k.add(lathe(round(cap, 9), 22, { ends: ["open", 0.008] }), STEEL, { z: -0.003, shine: 0.85 });
    // Two bands over the crown, riveted.
    for (const ry of [0, Math.PI / 2]) {
      const arc = Array.from({ length: 15 }, (_, i): V3 => { const a = (i / 14) * Math.PI; return [Math.cos(a) * 0.077, 0.03 + Math.sin(a) * 0.08 * (0.9 + Math.sin(a) * 0.1), 0]; });
      k.group({ z: -0.003, ry }, () => {
        k.add(sweep(arc.map((p) => ({ at: p, w: 0.0085, h: 0.0035 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), DARK_STEEL, { shine: 0.7 });
        for (const i of [2, 4, 6, 8, 10, 12]) stud(k, GOLD, 0.0042, [arc[i]![0] * 1.04, arc[i]![1] + 0.003, 0]);
      });
    }
    // Two rows of tufts, the upper ones between the lower ones.
    for (const [row, y, out] of [[0, 0.022, 0.078], [1, 0.034, 0.075]] as const) for (let i = 0; i < 22; i++) {
      const a = ((i + row / 2) / 22) * TAU;
      // Shorter over the face, so that the eyes stay free.
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const long = (0.026 + ((i * 7 + row * 3) % 5) * 0.0018) * (s > 0.55 ? 0.5 : 1);
      k.add(sweep([{ at: [c * out, y, s * out - 0.003], w: 0.0125, h: 0.008 }, { at: [c * (out + 0.013), y - long * 0.45, s * (out + 0.013) - 0.003], w: 0.0105, h: 0.007 }, { at: [c * (out + 0.009), y - long, s * (out + 0.009) - 0.003], w: 0.0015, h: 0.0015 }], { sides: 5, ends: ["open", "open"], side: [-s, 0, c] }), shade(fur, 0.88 + ((i * 5 + row * 2) % 4) * 0.08));
    }
    both((s) => {
      const line = smooth([{ at: [s * 0.066, 0.036, 0], w: 0.021 }, { at: [s * 0.112, 0.048, 0.004], w: 0.017 }, { at: [s * 0.134, 0.09, 0.012], w: 0.011 }, { at: [s * 0.126, 0.138, 0.02], w: 0.001 }], 13);
      k.add(sweep(line.map((g, i) => ({ ...g, w: g.w * (i % 2 && i < 9 ? 1.06 : 0.97) })), { sides: 11, ends: ["open", "open"], side: [0, 0, 1] }), (_x, y) => shade(horn, y > 0.11 ? 0.62 : y > 0.095 ? 0.82 : 1), { shine: 0.3 });
      k.add(sweep([{ at: [s * 0.07, 0.037, 0], w: 0.0235 }, { at: [s * 0.078, 0.039, 0.001], w: 0.025 }, { at: [s * 0.088, 0.042, 0.002], w: 0.0225 }], { sides: 12, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.75 });
    });
  });
}

/** The orcs' iron pot: plates with raised seams, a riveted rim, a spike and mail over the neck. */
export function ironPot(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    k.add(lathe([[0.074, 0.018], [0.0735, 0.034], [0.07, 0.05], [0.058, 0.067], [0.044, 0.08], [0.016, 0.092]], 16, { ends: ["open", 0.002] }), STEEL, { z: -0.004, facet: true, shine: 0.8 });
    k.add(lathe([[0.022, 0.086], [0.021, 0.094], [0.013, 0.1], [0.009, 0.118], [0.001, 0.15]], 10, { ends: ["open", 0.001] }), DARK_STEEL, { z: -0.004, shine: 0.85 });
    for (let i = 0; i < 8; i++) k.group({ z: -0.004, ry: (i / 8) * TAU }, () => {
      k.add(sweep([[0.0755, 0.03], [0.0715, 0.051], [0.0595, 0.069], [0.045, 0.0825], [0.021, 0.092]].map(([z, y]) => ({ at: [0, y, z] as V3, w: 0.0052, h: 0.003 })), { sides: 4, ends: ["open", "open"] }), DARK_STEEL, { shine: 0.65 });
      for (const [z, y] of [[0.0745, 0.052], [0.0615, 0.071]] as const) stud(k, shade(STEEL, 1.15), 0.0042, [0, y, z]);
    });
    k.add(lathe(round([[0.075, 0.012], [0.0815, 0.019], [0.0815, 0.029], [0.074, 0.037]], 6), 24, { ends: ["open", "open"] }), DARK_STEEL, { z: -0.004, shine: 0.7 });
    for (let i = 0; i < 16; i++) stud(k, STEEL, 0.0042, [Math.cos(((i + 0.5) / 16) * TAU) * 0.083, 0.024, Math.sin(((i + 0.5) / 16) * TAU) * 0.083 - 0.004]);
    const mail = Array.from({ length: 13 }, (_, i) => { const t = i / 12; const out = i % 2 ? 1.025 : 0.99; return { at: [0, -0.1 + t * 0.12, -0.034 + t * 0.016] as V3, w: (0.066 + t * 0.005) * out, h: (0.036 + t * 0.02) * out }; });
    k.add(sweep(mail, { sides: 18, ends: ["open", "open"] }), (x, y, z) => shade(DARK_STEEL, (Math.floor(y / 0.01 + 20) + Math.floor((Math.atan2(z, x) / TAU + 1) * 18)) % 2 ? 0.88 : 1.08), { shine: 0.4 });
  });
}
