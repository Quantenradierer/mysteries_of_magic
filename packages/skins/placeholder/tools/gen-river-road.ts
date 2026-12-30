// River and road building blocks (src/features/*.svg). Every shape comes in several variants, so that no two bends look alike.
// Rivers: whole tiles in one direction (`river-<shape>-<v>.svg`); the renderer turns them. Roads: an arm to the N edge and a hub.
// Whatever a line does inside a tile, it crosses the middle of the edge straight on and at its normal width, so any two tiles join.
// Layers of a road are flat <g id="..."> groups (no nesting, no filters): softness comes from stacked translucent shapes.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { lcg } from "../src/lib.ts";

const out = join(dirname(fileURLToPath(import.meta.url)), "../src/features");
mkdirSync(out, { recursive: true });
const n = (v: number): string => (Math.round(v * 100) / 100).toString();
const wrap = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48" shape-rendering="geometricPrecision">${body}</svg>`;
const g = (id: string, body: string): string => `<g id="${id}">${body}</g>`;
const attr = (op: number): string => (op < 1 ? ` opacity="${n(op)}"` : "");

type Pt = [number, number];
/** A line with its half width at every point. */
interface Line {
  pts: Pt[];
  hw: number[];
}
const bell = (t: number): number => Math.sin(Math.PI * t) ** 2; // value and slope are zero at both ends

/** Unit normal of a line at point i, to the left of its direction. */
function normal(pts: Pt[], i: number): Pt {
  const a = pts[Math.max(0, i - 1)]!;
  const b = pts[Math.min(pts.length - 1, i + 1)]!;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
}
const STEPS = 40;
/** Samples `at` (0..1), pushed sideways by `off`, with half width `hw`. */
function line(at: (t: number) => Pt, off: (t: number) => number, hw: (t: number) => number): Line {
  const raw = Array.from({ length: STEPS + 1 }, (_, i) => at(i / STEPS));
  const pts = raw.map((p, i): Pt => {
    const q = normal(raw, i);
    const o = off(i / STEPS);
    return [p[0] + q[0] * o, p[1] + q[1] * o];
  });
  return { pts, hw: raw.map((_, i) => hw(i / STEPS)) };
}
const outline = (l: Line, k: number, grow: number): string => {
  const side = (s: number): Pt[] =>
    l.pts.map((p, i): Pt => {
      const q = normal(l.pts, i);
      const w = (l.hw[i]! * k + grow) * s;
      return [p[0] + q[0] * w, p[1] + q[1] * w];
    });
  return `M${[...side(1), ...side(-1).reverse()].map((p) => `${n(p[0])} ${n(p[1])}`).join(" L")} Z`;
};
const oval = (x: number, y: number, rx: number, ry: number, c: string, op = 1, rot = 0): string =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="var(--${c})"${attr(op)}${rot ? ` transform="rotate(${n(rot)} ${n(x)} ${n(y)})"` : ""}/>`;
const stroke = (d: string, w: number, c: string, op: number, extra = "", cap = "round"): string =>
  `<path d="${d}" fill="none" stroke="var(--${c})" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"${attr(op)}${extra}/>`;
const along = (l: Line, side: number, from = 0, to = 1): string => {
  const a = Math.round(from * STEPS);
  const b = Math.round(to * STEPS);
  return `M${l.pts.slice(a, b + 1).map((p, i) => {
    const q = normal(l.pts, a + i);
    return `${n(p[0] + q[0] * side)} ${n(p[1] + q[1] * side)}`;
  }).join(" L")}`;
};
/** The point beside the line at t, `side` px to its left. */
const beside = (l: Line, t: number, side: number): Pt => {
  const i = Math.round(t * STEPS);
  const q = normal(l.pts, i);
  return [l.pts[i]![0] + q[0] * side, l.pts[i]![1] + q[1] * side];
};

// ---------------- rivers ----------------
const W = 4.6; // half width of the water at every tile edge: 9.2 px
interface Pond {
  x: number;
  y: number;
  rx: number;
  ry: number;
}
/** All lines and ponds of a tile as one body of water: each layer is one path, so nothing doubles where they meet. */
function water(lines: Line[], ponds: Pond[] = []): string {
  const pond = (p: Pond, k: number, grow: number): string => {
    const rx = p.rx * k + grow;
    const ry = p.ry * k + grow;
    return `M${n(p.x - rx)} ${n(p.y)} A${n(rx)} ${n(ry)} 0 1 1 ${n(p.x + rx)} ${n(p.y)} A${n(rx)} ${n(ry)} 0 1 1 ${n(p.x - rx)} ${n(p.y)} Z`;
  };
  const layer = (k: number, grow: number, c: string, op: number): string =>
    `<path d="${[...lines.map((l) => outline(l, k, grow)), ...ponds.map((p) => pond(p, k, grow))].join(" ")}" fill="var(--${c})"${attr(op)}/>`;
  return (
    layer(1, 3.4, "earth-shadow", 0.16) + layer(1, 2.3, "earth-shadow", 0.24) + layer(1, 1.3, "earth-shadow", 0.3) + layer(1, 0.5, "shallow-shadow", 0.9) +
    layer(1, 0, "shallow-base", 1) + layer(0.55, 0, "shallow-shadow", 0.35) + layer(0.2, 0.4, "shallow-light", 0.55)
  );
}
const glints = (l: Line, r: () => number): string => {
  let s = "";
  for (let t = 0.08 + r() * 0.08; t < 0.9; t += 0.13 + r() * 0.12) s += stroke(along(l, (r() - 0.5) * 3.4, t, Math.min(0.97, t + 0.05 + r() * 0.05)), 0.9, "shallow-highlight", 0.6);
  return s;
};
const stone = (p: Pt, s: number): string => oval(p[0] + 0.4, p[1] + 0.6, s * 1.15, s * 0.85, "rock-shadow", 0.7) + oval(p[0], p[1], s, s * 0.75, "rock-base") + oval(p[0] - s * 0.25, p[1] - s * 0.25, s * 0.55, s * 0.35, "rock-highlight", 0.9);
const bush = (p: Pt, s: number): string => oval(p[0] + 0.4, p[1] + 0.7, s * 1.1, s * 0.8, "grass-shadow", 0.7) + oval(p[0], p[1], s, s * 0.8, "forest-light") + oval(p[0] - s * 0.3, p[1] - s * 0.3, s * 0.5, s * 0.35, "grass-light", 0.8);
/** Sand on the inside of a curve. */
const beach = (l: Line, t: number, side: number, r: () => number): string => {
  const p = beside(l, t, side * (W + 0.7));
  const i = Math.round(t * STEPS);
  const q = normal(l.pts, i);
  const rot = (Math.atan2(-q[0], q[1]) * 180) / Math.PI;
  return oval(p[0], p[1], 5.2 + r() * 1.5, 1.9, "sand-wet", 0.9, rot) + oval(p[0] + q[0] * side * 0.4, p[1] + q[1] * side * 0.4, 3.8, 1.1, "sand-base", 0.95, rot);
};
/** A small island in a wide place of the river. */
const island = (p: Pt, rx: number, ry: number, rot: number): string =>
  oval(p[0], p[1], rx + 0.8, ry + 0.8, "sand-wet", 0.9, rot) + oval(p[0], p[1], rx, ry, "grass-base", 1, rot) + oval(p[0] - 0.5, p[1] - 0.4, rx * 0.5, ry * 0.5, "grass-light", 0.8, rot);

const files: Record<string, string> = {};
type Extra = (l: Line, r: () => number) => string;
/** The shape of a stretch: sideways hump, S-curve, widening in the middle, and what lies there. */
interface Bed {
  hump: number;
  s: number;
  wide: number;
  extra?: Extra;
}
const BEDS: Bed[] = [
  { hump: 4.5, s: 0, wide: 0.3, extra: (l, r) => beach(l, 0.5, -1, r) },
  { hump: -1, s: 6.5, wide: 0, extra: (l) => bush(beside(l, 0.3, -7.6), 1.9) + bush(beside(l, 0.37, -8.2), 1.4) },
  { hump: 1, s: -6.5, wide: 0.6, extra: (l) => stone(beside(l, 0.62, 5.2), 1.7) + stone(beside(l, 0.69, 5.8), 1.1) },
  { hump: 1.5, s: 0, wide: 4.2, extra: (l) => island(beside(l, 0.5, 0), 2.4, 5, 0) },
  { hump: -5.5, s: 2, wide: -0.7, extra: (l) => stone(beside(l, 0.5, 1.4), 1.2) + stone(beside(l, 0.56, -1.2), 1) },
  { hump: 0, s: 3.5, wide: 1.6, extra: (l, r) => beach(l, 0.3, 1, r) + bush(beside(l, 0.7, -8.4), 1.7) },
];
const off = (b: Bed) => (t: number): number => bell(t) * (b.hump + b.s * Math.sin(2 * Math.PI * t) * 1.2);
const width = (b: Bed) => (t: number): number => W + bell(t) * b.wide;

BEDS.forEach((b, v) => {
  const r = lcg(310 + v);
  const l = line((t) => [24, 48 * t], off(b), width(b));
  files[`river-straight-${v}`] = water([l]) + glints(l, r) + (b.extra?.(l, r) ?? "");
});
// Bends from N to E: how far the curve cuts the corner, and what the bed does on the way.
const CUT = [15, 22, 9, 18, 12, 26];
BEDS.forEach((b, v) => {
  const r = lcg(330 + v);
  const k = CUT[v]!;
  const cubic = (t: number): Pt => {
    const u = 1 - t;
    const p = (a: number, c1: number, c2: number, d: number): number => u * u * u * a + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * d;
    return [p(24, 24, 48 - k, 48), p(0, k, 24, 24)];
  };
  const soft: Bed = { ...b, hump: b.hump * 0.5, s: b.s * 0.55, wide: b.wide * 0.7 };
  const l = line(cubic, off(soft), width(soft));
  const isl = v === 3 ? island(beside(l, 0.5, 0), 2, 3.6, -45) : (b.extra?.(l, r) ?? "");
  files[`river-bend-${v}`] = water([l]) + glints(l, r) + isl;
});
// Forks N-S with a branch from E that swings into the stream.
const fork = (r: () => number, main: Bed, y: number): { lines: Line[]; art: string } => {
  const m = line((t) => [24, 48 * t], off(main), width(main));
  const end = beside(m, y / 48, 0);
  const b = line((t) => { const u = 1 - t; return [u * u * 48 + 2 * u * t * 34 + t * t * end[0], u * u * 24 + 2 * u * t * 24 + t * t * end[1]]; }, () => 0, () => W);
  return { lines: [m, b], art: glints(m, r) + glints(b, r) };
};
[{ hump: 3, s: 0, wide: 0.6 }, { hump: -3.5, s: 2, wide: 0.4 }, { hump: 0, s: 5, wide: 1.2 }].forEach((b, v) => {
  const r = lcg(350 + v);
  const f = fork(r, b, [31, 19, 34][v]!);
  files[`river-fork-${v}`] = water(f.lines) + f.art + [stone([33.5, 33], 1.6), bush([35, 15], 1.8) + bush([37.5, 16.5], 1.3), stone([13.5, 24], 1.4)][v]!;
});
[{ hump: 3, s: 0, wide: 0.8 }, { hump: 0, s: 5, wide: 1 }].forEach((b, v) => {
  const r = lcg(360 + v);
  const a = line((t) => [24, 48 * t], off(b), width(b));
  const c = line((t) => [48 * t, 24], off({ ...b, hump: -b.hump, s: b.s * 0.8 }), width(b));
  files[`river-cross-${v}`] = water([a, c]) + glints(a, r) + glints(c, r) + (v ? stone([15, 15], 1.6) : bush([34.5, 34], 1.8));
});
// Springs: the river starts N of the middle as a thread, from a pond, from rocks, or from two threads.
const thread = (x: number, y: number, s: number, thin: number): Line => line((t) => [24 + (x - 24) * (t * t * (3 - 2 * t)), y * t], (t) => bell(t) * s, (t) => thin + (W - thin) * (1 - t) ** 0.8);
{
  const make = (v: number, lines: Line[], ponds: Pond[], extra: string): void => void (files[`river-spring-${v}`] = water(lines, ponds) + glints(lines[0]!, lcg(370 + v)) + extra);
  const pondGlint = (p: Pond): string => stroke(`M${n(p.x - p.rx * 0.6)} ${n(p.y - p.ry * 0.2)} q${n(p.rx * 0.55)} -1.5 ${n(p.rx * 1.1)} 0`, 0.8, "shallow-highlight", 0.7);
  const p0 = { x: 25, y: 26, rx: 6.4, ry: 4.6 };
  make(0, [thread(25, 23, 2.5, 1.6)], [p0], pondGlint(p0) + bush([32.8, 29], 1.7));
  make(1, [thread(20, 27, -3, 0.8)], [], stone([20, 28], 2.3) + stone([16.8, 26.4], 1.6) + stone([23.4, 27.6], 1.5) + stone([18.6, 31], 1.2));
  const p2 = { x: 21, y: 27, rx: 4.6, ry: 5.6 };
  make(2, [thread(21, 23, -2, 1.6)], [p2], pondGlint(p2) + stone([15.6, 30], 1.5) + stone([26, 32], 1.2) + bush([14.8, 24], 1.6));
  make(3, [thread(31, 32, 3, 0.7), thread(15, 27, -3, 0.7)], [], bush([31.6, 33.4], 1.7) + stone([14.6, 28.2], 1.7));
  const l0 = { x: 24, y: 24, rx: 9, ry: 6.4 };
  files["river-lake-0"] = water([], [l0]) + pondGlint(l0) + bush([33.6, 28.6], 1.7) + stone([15, 28.4], 1.4);
  files["river-lake-1"] = water([], [{ x: 21, y: 23, rx: 7, ry: 5.4 }, { x: 28.5, y: 26, rx: 5.6, ry: 4.4 }]) + pondGlint({ x: 21, y: 23, rx: 7, ry: 5.4 }) + island([20, 24.4], 1.8, 1.2, 0);
}
// Mouths, centred on the coast (y = 24) with the sea to the N: a fan of water that opens and fades, in slices of one pixel.
const mouth = (lean: number, spread: number, extra: string): string => {
  const centre = (y: number): number => (y >= 24 ? 24 : 24 + lean * ((24 - y) / 24) ** 1.6);
  const half = (y: number): number => (y >= 30 ? W : y >= 24 ? W + 1.1 * ((30 - y) / 6) ** 2 : W + 1.1 + spread * ((24 - y) / 24) ** 1.3);
  const slice = (y0: number, y1: number, k: number, c: string, op: number): string =>
    `<path d="M${n(centre(y0) - half(y0) * k)} ${y0} L${n(centre(y0) + half(y0) * k)} ${y0} L${n(centre(y1) + half(y1) * k)} ${y1} L${n(centre(y1) - half(y1) * k)} ${y1} Z" fill="var(--${c})"${attr(op)}/>`;
  let s = "";
  for (let y = 3; y < 32; y++) {
    const op = Math.min(1, (y - 2) / 17) ** 0.9;
    s += slice(y, y + 1, 1, "shallow-base", op);
    if (y > 8) s += slice(y, y + 1, 0.5, "shallow-light", 0.3 * op);
  }
  return s + extra;
};
files["river-mouth-0"] = mouth(0, 8, "");
files["river-mouth-1"] = mouth(5, 7, oval(19.4, 17.5, 2.6, 1.3, "sand-wet", 0.9, -25) + oval(19.2, 17.2, 1.8, 0.8, "sand-base", 1, -25));
files["river-mouth-2"] = mouth(-3, 10, oval(23, 14, 2, 3.4, "sand-wet", 0.9, 8) + oval(23, 13.8, 1.3, 2.5, "sand-base", 1, 8));
for (const k of Object.keys(files)) files[k] = wrap(files[k]!);

// ---------------- roads ----------------
const RW = 4; // half width at every tile edge and at the hub: 8 px
type RoadKind = "road" | "road-enchanted";
const roadLine = (hump: number, s: number, wide = 0): Line => line((t) => [24, 24 - 24 * t], (t) => bell(t) * (hump + s * Math.sin(2 * Math.PI * t) * 1.3), (t) => RW + bell(t) * wide);
const band = (l: Line, grow: number, c: string, op: number): string => `<path d="${outline(l, 1, grow)}" fill="var(--${c})"${attr(op)}/>`;
const butt = (d: string, w: number, c: string, op: number, extra = ""): string => stroke(d, w, c, op, extra, "butt");
const dots = (r: () => number, l: Line, count: number, c: string, op: number, size: number, spread = 5.6): string =>
  Array.from({ length: count }, () => { const p = beside(l, 0.08 + r() * 0.84, (r() - 0.5) * spread); return oval(p[0], p[1], size * (0.7 + r() * 0.6), size * (0.5 + r() * 0.4), c, op, r() * 90); }).join("");
/** Ragged verge: small bites of dust beside the road, kept clear of the N edge join. */
const verge = (r: () => number, l: Line, c: string, op: number): string =>
  Array.from({ length: 6 }, (_, i) => { const p = beside(l, 0.14 + r() * 0.72, (i % 2 ? 1 : -1) * (RW + 0.15)); return oval(p[0], p[1], 1.5 + r() * 0.8, 0.85 + r() * 0.45, c, op, 70 + r() * 40); }).join("");
const tuft = (p: Pt): string => `<path d="M${n(p[0] - 1.3)} ${n(p[1] + 1)} l0.5 -2.4 l0.6 1.7 l0.6 -2.8 l0.6 2.7 l0.6 -1.8 l0.3 2.6 z" fill="var(--grass-base)"/>`;
const pebble = (p: Pt, s: number): string =>
  oval(p[0] + 0.2, p[1] + 0.25, s * 1.1, s * 0.8, "earth-shadow", 0.55) +
  oval(p[0], p[1], s, s * 0.7, "rock-base", 0.85) +
  oval(p[0] - s * 0.25, p[1] - s * 0.2, s * 0.45, s * 0.3, "rock-highlight", 0.75);

const DIRT: Array<[Line, (l: Line, r: () => number) => string]> = [
  [roadLine(0, 0), (l) => pebble(beside(l, 0.42, 2.3), 0.75) + pebble(beside(l, 0.72, -2.4), 0.65)],
  [roadLine(2.8, 0), (l, r) => dots(r, l, 5, "earth-shadow", 0.5, 0.7) + pebble(beside(l, 0.58, 2.5), 0.8)],
  [roadLine(-2.8, 0), (l) => tuft(beside(l, 0.35, 0)) + tuft(beside(l, 0.6, 0.4)) + tuft(beside(l, 0.78, -0.2))],
  [roadLine(0, 3, 0.3), (l) => stone(beside(l, 0.45, 4.6), 1.2) + stone(beside(l, 0.54, 4.9), 0.8)],
  [roadLine(1, -3, 0.6), (l) => { const p = beside(l, 0.52, 0.8); return oval(p[0], p[1], 1.8, 2.6, "earth-shadow", 0.55) + oval(p[0], p[1], 1.3, 2.0, "earth-base", 0.8) + pebble(beside(l, 0.3, -2.5), 0.7); }],
  [roadLine(-1.4, 1.6, -0.7), (l, r) => dots(r, l, 7, "earth-highlight", 0.8, 0.8) + tuft(beside(l, 0.7, 3.4))],
];
DIRT.forEach(([l, extra], v) => {
  const r = lcg(410 + v);
  files[`road-arm-${v}`] = wrap(
    g("edge", band(l, 2.2, "crag-shadow", 0.16) + band(l, 1.3, "crag-shadow", 0.32) + band(l, 0.65, "earth-shadow", 0.78)) +
      g("top",
        band(l, 0, "earth-light", 1) + verge(r, l, "earth-light", 0.85) +
          butt(along(l, 3.4, 0.04, 0.96), 0.75, "earth-shadow", 0.42) + butt(along(l, -3.4, 0.04, 0.96), 0.75, "earth-shadow", 0.42) +
          band(l, -1.6, "earth-highlight", 0.45) + butt(along(l, 0, 0.05, 0.95), 1.4, "earth-highlight", 0.35) +
          butt(along(l, 1.7, 0.05, 0.95), 0.95, "earth-base", 0.48) + butt(along(l, -1.7, 0.05, 0.95), 0.95, "earth-base", 0.48) +
          dots(r, l, 8, "earth-base", 0.58, 0.72) + dots(r, l, 5, "earth-highlight", 0.72, 0.58) + extra(l, r)),
  );
});
const slabs = (l: Line, r: () => number): string => {
  let s = "";
  for (let t = 0.08 + r() * 0.04; t < 0.92; t += 0.13 + r() * 0.04) {
    const a = beside(l, t, 3.3), b = beside(l, t, -3.3);
    s += butt(`M${n(a[0])} ${n(a[1])} L${n(b[0])} ${n(b[1])}`, 0.65, "rock-shadow", 0.52);
    const p = beside(l, Math.min(0.94, t + 0.06), (r() - 0.5) * 3.4);
    s += oval(p[0], p[1], 1.55, 0.85, "rock-highlight", 0.62);
  }
  return s;
};
const rune = (p: Pt): string =>
  oval(p[0], p[1], 2.5, 2.5, "deep-base", 0.32) +
  oval(p[0], p[1], 1.6, 1.6, "deep-light", 0.45) +
  stroke(`M${n(p[0])} ${n(p[1] - 1.6)} l1.4 1.6 l-1.4 1.6 l-1.4 -1.6 z`, 0.75, "shallow-highlight", 0.92) +
  oval(p[0], p[1], 0.5, 0.5, "foam", 0.85);
const shimmer = (l: Line, r: () => number): string => {
  let s = butt(along(l, 0, 0.05, 0.95), 1.9, "deep-base", 0.26) + butt(along(l, 0, 0.05, 0.95), 0.95, "deep-light", 0.62);
  for (let t = 0.1 + r() * 0.08; t < 0.88; t += 0.22 + r() * 0.1) {
    s += butt(along(l, (r() - 0.5) * 0.8, t, Math.min(0.93, t + 0.08)), 0.55, "shallow-highlight", 0.68);
  }
  return s;
};
const PAVED: Array<[Line, (l: Line) => string]> = [
  [roadLine(0, 0), (l) => rune(beside(l, 0.52, 0))],
  [roadLine(2.6, 0), (l) => rune(beside(l, 0.48, 0))],
  [roadLine(-2.6, 0), (l) => tuft(beside(l, 0.4, 3.1)) + tuft(beside(l, 0.66, -2.7))],
  [roadLine(0, 2.8), (l) => { const p = beside(l, 0.6, 1.4); return oval(p[0], p[1], 1.7, 1.3, "rock-shadow", 0.45) + rune(beside(l, 0.34, -0.4)); }],
];
PAVED.forEach(([l, extra], v) => {
  const r = lcg(430 + v);
  files[`road-enchanted-arm-${v}`] = wrap(
    g("edge", band(l, 2.8, "deep-shadow", 0.14) + band(l, 1.9, "rock-shadow", 0.26) + band(l, 1.1, "rock-shadow", 0.45) + band(l, 0.55, "rock-shadow", 0.78)) +
      g("top",
        band(l, 0, "rock-light", 1) + band(l, -1.6, "rock-highlight", 0.42) +
          butt(along(l, 3.5, 0.04, 0.96), 0.75, "rock-shadow", 0.55) + butt(along(l, -3.5, 0.04, 0.96), 0.75, "rock-shadow", 0.55) +
          slabs(l, r) + shimmer(l, r) + extra(l)),
  );
});
// The hub is as wide as the arms, so a joint is invisible and a bend is round.
const hub = (kind: RoadKind, extra: string): string => {
  const [outer, dark, mid, light] = kind === "road" ? ["crag-shadow", "earth-shadow", "earth-light", "earth-highlight"] : ["deep-shadow", "rock-shadow", "rock-light", "rock-highlight"];
  const c = (r: number, col: string, op: number): string => oval(24, 24, r, r, col, op);
  return wrap(
    g("edge", c(RW + 2.2, outer!, 0.08) + c(RW + 1.3, outer!, 0.16) + c(RW + 0.65, dark!, 0.36)) +
      g("top", c(RW, mid!, 1) + c(RW - 1.6, light!, 0.45) + extra),
  );
};
files["road-hub-0"] = hub("road", oval(22.6, 25, 0.85, 0.6, "earth-base", 0.6) + oval(25.6, 22.6, 0.7, 0.5, "earth-base", 0.6) + pebble([24.2, 24.1], 0.65));
files["road-hub-1"] = hub("road", oval(24.6, 24.4, 1.7, 1.15, "earth-base", 0.58, 20) + oval(23.2, 23.2, 0.8, 0.6, "earth-highlight", 0.55));
files["road-hub-2"] = hub("road", stone([22.6, 23.4], 0.8) + oval(25.6, 25.4, 0.8, 0.6, "earth-shadow", 0.5));
files["road-enchanted-hub-0"] = hub("road-enchanted", stroke("M21 24 L27 24", 0.65, "rock-shadow", 0.48) + oval(24, 24, 1.4, 1.4, "deep-light", 0.38));
files["road-enchanted-hub-1"] = hub("road-enchanted", rune([24, 24]));

for (const f of readdirSync(out)) if (/^(river|road)-/.test(f)) rmSync(join(out, f));
for (const [f, s] of Object.entries(files)) writeFileSync(join(out, `${f}.svg`), s);
console.log(`wrote ${Object.keys(files).length} building blocks`);
