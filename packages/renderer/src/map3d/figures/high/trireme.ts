// High-detail Trireme (docs/art/high-detail.md): Greek war galley with 45-station clinker hull and interior frame ribs,
// triple-bladed bronze ram with riveted collar, sculpted bow eyes, bow anchor & windlass, braced outriggers with 14
// embossed hoplite shields, 42 spoon-bladed oars with leather oarports in 3 banks, planked deck & catwalk, striped stern
// awning with bronze lantern & gilded aphlaston, rope-bound compound yard, bolt-roped square sail with brail lines,
// ratline shrouds & pulley blocks, sculpted marines & helmsman, and multi-tier bow/stern wake.
import { type Kit, shape } from "../../kit";
import type { PartName } from "../../rig";
import { lathe, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { between, DARK_OAK, HALF, lashing, line, OAK, ROPE } from "../machines";
import { HULL, onHull, stationAt, type Station } from "../ships";
import { both, CREAM, GOLD, shade } from "../soldier";
import { TRIREME } from "../trireme";

const TAU = Math.PI * 2;
const STATIONS: readonly Station[] = [
  { z: -0.62, water: 0.012, rail: 0.03, y: 0.215 },
  { z: -0.54, water: 0.045, rail: 0.07, y: 0.17 },
  { z: -0.4, water: 0.075, rail: 0.104, y: 0.145 },
  { z: -0.2, water: 0.09, rail: 0.12, y: 0.135 },
  { z: 0.05, water: 0.092, rail: 0.122, y: 0.135 },
  { z: 0.28, water: 0.078, rail: 0.106, y: 0.142 },
  { z: 0.46, water: 0.046, rail: 0.066, y: 0.16 },
  { z: 0.6, water: 0.01, rail: 0.014, y: 0.2 },
];
const FOAM: PartName = "x15";
const BRONZE = 0xd2913c;
const BRONZE_DARK = 0x996424;
const WOOD = 0xb87a45;
const LOW_WOOD = 0x86552f;
const BAND_WOOD = 0xc98d54;
const DECK_WOOD = 0xd2a568;
const WALE_WOOD = 0x3a2a20;
const IRON_DARK = 0x525b65;

const STEPS = Array.from({ length: 39 }, (_, i) => (i / 38) * (STATIONS.length - 1));

/** Frothy multi-tier bow wave and stern wake (`x15`), staying flat on the water surface while the hull rolls. */
function buildFoam(k: Kit): void {
  k.part(FOAM, [0, 0, 0], () => {
    const row = (out: number, y: number, amp: number): V3[] => {
      const side = (s: number): V3[] => STEPS.map((t) => {
        const [x, , z] = onHull(STATIONS, t, 0.08, s);
        const bowPush = t > 5.7 ? out * 0.5 : 0;
        const sternTrail = t < 0.8 ? -out * 1.3 : 0;
        const wave = 1 + amp * Math.sin(t * 3.8 + s * 0.7);
        return [x + s * out * wave, y, z + (t === 0 ? -out * 1.3 + sternTrail : t === STATIONS.length - 1 ? out * 1.2 + bowPush : 0)];
      });
      const round = [...side(1), ...side(-1).reverse()];
      return [...round, round[0]!];
    };
    k.add(sheet([row(0.038, 0.002, 0.36), row(0.018, 0.006, 0.25), row(0.002, 0.01, 0.14), row(-0.009, 0.013, 0.08)], 0), (_x, y) => (y > 0.008 ? 0xf4fbfc : 0xd6eef3));
  });
}

/** Smoothly planked 45-station hull with clinker strakes, riveted wales, interior ribs, deck planking, anchor & cargo. */
function buildHull(k: Kit, banner: number): void {
  const heights = [0, 0.14, 0.28, 0.34, 0.48, 0.62, 0.76, 0.9, 1];
  const paint = (row: number): number => [
    shade(LOW_WOOD, 0.88), LOW_WOOD, WALE_WOOD, shade(WOOD, 0.88), shade(WOOD, 1.05), shade(WOOD, 0.96), BAND_WOOD, shade(banner, 0.95),
  ][row]!;
  const last = STATIONS.length - 1;

  both((s) => {
    for (let f = 0; f < heights.length - 1; f++) {
      const outLow = f === 2 ? 0.004 : 0;
      const outHigh = f === 2 ? 0.005 : 0.002;
      k.add(sheet(STEPS.map((t) => [
        [heights[f]!, outLow],
        [heights[f + 1]!, outHigh],
      ].map(([h, off]) => {
        const p = onHull(STATIONS, t, h!, s);
        return [p[0] + s * off!, p[1], p[2]] as V3;
      })[s > 0 ? "slice" : "reverse"]()), 0), paint(f));
    }
    // Moulded gold gunwale rail.
    k.add(sweep(STEPS.map((t) => ({ at: onHull(STATIONS, t, 1, s), w: 0.013, h: 0.011 })), { sides: 8, turn: Math.PI / 8 }), GOLD, { shine: 0.4 });
    // Inner bulwark planking.
    k.add(sheet(STEPS.map((t) => {
      const top = onHull(STATIONS, t, 1, s);
      const bot: V3 = [top[0] * 0.94, top[1] - 0.032, top[2]];
      return s > 0 ? [bot, top] : [top, bot];
    }), 0), shade(WOOD, 0.78));

    // Bronze hull nails along the rubbing wale strake.
    for (let i = 3; i < STEPS.length - 3; i += 3) {
      const p = onHull(STATIONS, STEPS[i]!, 0.31, s);
      k.add(shape.gem(0.004), BRONZE, { x: p[0] + s * 0.005, y: p[1], z: p[2], shine: 0.6 });
    }
  });

  // Cambered planked deck with 14 narrow deck boards.
  const planks = Array.from({ length: 15 }, (_, i) => -1 + (i / 14) * 2);
  for (let i = 1; i < planks.length; i++) {
    k.add(sheet(STEPS.map((t) => [planks[i]!, planks[i - 1]!].map((s): V3 => {
      const [x, y, z] = onHull(STATIONS, t, 1, 1);
      return [s * x * 0.94, y - 0.03 + (1 - Math.abs(s)) * 0.007, z];
    })), 0), shade(DECK_WOOD, i % 2 ? 0.92 : 1.05));
  }
  for (let f = 0; f < heights.length - 1; f++) {
    k.add(sheet([-1, 1].map((s) => [heights[f]!, heights[f + 1]!].map((h) => onHull(STATIONS, 0, h, s))), 0), paint(f));
  }
  k.add(sweep([0, 0.35, 0.7, 1].map((f) => ({ at: onHull(STATIONS, last, f, 0), w: 0.014, h: 0.018 })), { sides: 8 }), shade(WOOD, 0.74));

  // 14 interior curved hull frame ribs, 12 rowing thwarts & planked central catwalk with railings.
  for (let i = 0; i < 12; i++) {
    const z = -0.36 + i * 0.062;
    const t = stationAt(STATIONS, z);
    const [wx, wy] = onHull(STATIONS, t, 1, 1);
    k.add(shape.box(wx * 1.82, 0.009, 0.02), 0x9a6638, { y: wy - 0.024, z });
    both((s) => {
      const rTop = onHull(STATIONS, t, 0.96, s);
      k.add(shape.box(0.009, 0.028, 0.011), DARK_OAK, { x: rTop[0] * 0.92, y: rTop[1] - 0.014, z, rz: -s * 0.18 });
    });
  }
  // Raised planked catwalk down the center with gold edge trim, turned stanchions & stowed weapons.
  k.add(shape.box(0.056, 0.012, 0.72), 0xe0b878, { y: 0.123, z: -0.02 });
  both((s) => k.add(shape.box(0.008, 0.009, 0.72), GOLD, { x: s * 0.026, y: 0.131, z: -0.02, shine: 0.45 }));
  for (let i = 0; i < 9; i++) {
    k.add(shape.cylinder(0.0055, 0.0065, 0.018, 6), DARK_OAK, { y: 0.112, z: -0.34 + i * 0.085 });
  }
  // Slatted cargo hatch forward of mast.
  k.add(shape.box(0.072, 0.01, 0.072), DARK_OAK, { y: 0.116, z: 0.2 });
  for (let i = -2; i <= 2; i++) k.add(shape.box(0.064, 0.008, 0.007), DECK_WOOD, { y: 0.121, z: 0.2 + i * 0.013 });

  // Coiled hawsers, wine amphorae & provision barrel on deck.
  k.add(lathe([[0.015, 0], [0.025, 0.006], [0.023, 0.012], [0.01, 0.012]], 12, { ends: ["open", 0.002] }), ROPE, { x: 0.05, y: 0.118, z: 0.31 });
  k.add(lathe([[0.014, 0], [0.022, 0.005], [0.01, 0.01]], 10, { ends: ["open", 0.002] }), ROPE, { x: -0.048, y: 0.122, z: -0.38 });
  for (const [ax, az] of [[-0.055, 0.26], [-0.042, 0.29], [-0.052, 0.32]] as const) {
    k.add(lathe([[0.007, 0], [0.017, 0.018], [0.014, 0.036], [0.006, 0.048], [0.011, 0.054]], 12, { ends: ["open", "open"] }), 0xc67848, { x: ax, y: 0.108, z: az });
  }
  // Wooden water barrel strapped with iron hoops.
  k.add(lathe([[0.016, 0], [0.021, 0.015], [0.021, 0.03], [0.016, 0.045]], 12, { ends: [0, 0] }), (_x, y) => (Math.abs(y - 0.012) < 0.004 || Math.abs(y - 0.033) < 0.004 ? IRON_DARK : OAK), { x: 0.055, y: 0.112, z: -0.33, crisp: true });

  // Stowed bronze-stocked anchor on starboard bow cathead.
  const catPt = onHull(STATIONS, stationAt(STATIONS, 0.44), 0.96, 1);
  k.group({ x: catPt[0] + 0.012, y: catPt[1] - 0.008, z: catPt[2], rx: 0.2, rz: -0.18 }, () => {
    line(k, [0, 0.018, 0], [0, -0.052, 0], 0.0038, IRON_DARK, { sides: 5 });
    k.add(shape.box(0.034, 0.006, 0.007), DARK_OAK, { y: 0.01 });
    const flukes: readonly V3[] = [[-0.02, -0.04, 0], [0, -0.055, 0], [0.02, -0.04, 0]];
    k.add(sweep(flukes.map((at) => ({ at, w: 0.004 })), { sides: 5, ends: [0.002, 0.002] }), BRONZE_DARK, { shine: 0.65 });
  });
}

/** Triple-bladed bronze ram, curling gold akrostolion, sculpted bow eyes, striped cabin with bronze lantern, and gilded aphlaston. */
function buildBowAndStern(k: Kit, banner: number): void {
  // Triple-bladed cast bronze naval ram with riveted collar & sculpted cutwater.
  k.add(sweep([
    { at: [0, 0.03, 0.535], w: 0.033, h: 0.037 },
    { at: [0, 0.027, 0.62], w: 0.028, h: 0.03 },
    { at: [0, 0.028, 0.69], w: 0.022, h: 0.022 },
    { at: [0, 0.03, 0.76], w: 0.006, h: 0.008 },
  ], { sides: 14, ends: ["open", 0.005] }), (x, y) => (Math.abs(y - 0.028) < 0.006 && Math.abs(x) > 0.01 ? BRONZE_DARK : BRONZE), { shine: 0.85, facet: true });
  for (const ry of [0.017, 0.028, 0.039]) {
    k.add(shape.box(0.038, 0.005, 0.135), BRONZE_DARK, { y: ry, z: 0.68, shine: 0.8 });
  }
  k.add(sweep([{ at: [0, 0.03, 0.55], w: 0.036, h: 0.04 }, { at: [0, 0.03, 0.572], w: 0.036, h: 0.04 }], { sides: 14 }), GOLD, { shine: 0.78 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    k.add(shape.gem(0.005), GOLD, { x: Math.sin(a) * 0.036, y: 0.03 + Math.cos(a) * 0.04, z: 0.561, shine: 0.8 });
  }

  // Curling gilded stempost (akrostolion) at bow.
  k.add(sweep(smooth([
    { at: [0, 0.16, 0.6], w: 0.017, h: 0.023 },
    { at: [0, 0.23, 0.642], w: 0.015, h: 0.021 },
    { at: [0, 0.295, 0.648], w: 0.013, h: 0.018 },
    { at: [0, 0.322, 0.618], w: 0.011, h: 0.014 },
    { at: [0, 0.308, 0.582], w: 0.006, h: 0.007 },
  ], 14), { sides: 10, ends: ["open", 0.005] }), GOLD, { shine: 0.7 });

  // Stern fan (aphlaston) with 5 graceful sweeping plumes & carved gold cross-collar.
  for (const [dx, dz, h] of [[0, 0, 0.445], [0.018, 0.02, 0.42], [-0.018, 0.02, 0.42], [0.034, 0.038, 0.385], [-0.034, 0.038, 0.385]] as const) {
    k.add(sweep(smooth([
      { at: [dx * 0.28, 0.19, -0.61], w: 0.013, h: 0.017 },
      { at: [dx * 0.78, 0.31, -0.69 + dz], w: 0.012, h: 0.018 },
      { at: [dx * 1.25, h - 0.02, -0.65 + dz], w: 0.01, h: 0.016 },
      { at: [dx * 1.55, h, -0.57 + dz], w: 0.0025, h: 0.005 },
    ], 12), { sides: 8, ends: ["open", 0.003] }), dx === 0 ? GOLD : Math.abs(dx) > 0.025 ? CREAM : banner, { shine: dx === 0 ? 0.68 : 0.1 });
  }
  k.add(shape.box(0.072, 0.014, 0.018), GOLD, { y: 0.31, z: -0.675, shine: 0.68 });

  // Painted almond eyes (ophthalmoi) on port & starboard bow.
  both((s) => {
    const [x, y, z] = onHull(STATIONS, 6.25, 0.72, s);
    k.group({ x: x + s * 0.003, y, z, ry: s * 1.22 }, () => {
      k.add(lathe([[0.028, 0], [0.024, 0.005], [0.01, 0.008]], 14, { ends: ["open", 0.002] }), BRONZE_DARK, { rx: HALF, s: [1.35, 0.85, 0.45], shine: 0.65 });
      k.add(lathe([[0.022, 0], [0.018, 0.004], [0.006, 0.006]], 14, { ends: ["open", 0.002] }), 0xf6efdf, { z: 0.003, rx: HALF, s: [1.28, 0.8, 0.4] });
      k.add(lathe([[0.013, 0], [0.006, 0.004]], 12, { ends: ["open", 0.001] }), 0x244260, { z: 0.006, rx: HALF, s: [1, 1, 0.5] });
      k.add(shape.gem(0.006), 0x12161c, { z: 0.008, s: [1, 1, 0.5] });
    });
  });

  // Stern captain's cabin with carved posts, draped scalloped awning & glowing bronze stern lantern.
  k.group({ y: 0.17, z: -0.45 }, () => {
    k.add(shape.box(0.094, 0.052, 0.104), 0xa06c3c);
    k.add(shape.box(0.098, 0.01, 0.108), GOLD, { y: 0.022, shine: 0.45 });
    both((s) => k.add(shape.box(0.012, 0.056, 0.012), DARK_OAK, { x: s * 0.046, z: 0.05 }));
    const cols = 14;
    const rows = 8;
    const pts = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i): V3 => {
      const a = (i / cols) * Math.PI;
      const z = -0.062 + (j / rows) * 0.124;
      const sag = Math.sin((j / rows) * Math.PI * 3) * 0.0025;
      return [Math.cos(a) * 0.066, 0.028 + Math.sin(a) * 0.048 + sag, z];
    }));
    k.add(sheet(pts, 0.004), (_x, _y, z) => (Math.abs(z) > 0.032 ? banner : CREAM), { crisp: true });
    both((s) => k.add(shape.box(0.008, 0.01, 0.126), GOLD, { x: s * 0.066, y: 0.027, shine: 0.55 }));
    // Glowing bronze lantern on stern cabin rear post.
    line(k, [0, 0.05, -0.056], [0, 0.095, -0.072], 0.004, BRONZE_DARK, { sides: 4 });
    k.add(lathe([[0.008, 0], [0.013, 0.008], [0.011, 0.024]], 8, { ends: ["open", 0.008] }), (_x, y) => (y > 0.021 ? GOLD : 0xffdf8a), { y: 0.092, z: -0.072, glow: true });
  });
}

/** Braced outriggers, 14 embossed hoplite shields, 42 spoon-bladed oars (`x1`..`x6`) and steering oars. */
function buildOutriggersAndOars(k: Kit, banner: number): void {
  const bank = (name: PartName, s: 1 | -1, from: V3, count: number, step: number, reach: V3, wood: number): void => {
    const [x, y, z] = from;
    k.part(name, [s * x, y, z], () => k.soft((px) => Math.abs(px - s * x) / reach[0], () => {
      for (let i = 0; i < count; i++) {
        const a: V3 = [s * (x - 0.02), y + 0.006, z + i * step];
        const b: V3 = [s * (x + reach[0]), y - reach[1], z + i * step - reach[2]];
        // Studded leather oarport collar at the hull/outrigger.
        k.add(sweep([
          { at: between(a, b, 0.04), w: 0.0088 },
          { at: between(a, b, 0.14), w: 0.0076 },
        ], { sides: 8, ends: ["open", "open"] }), 0x4e3422);
        // Sculpted 8-sided wooden oar shaft & tapered paddle blade.
        k.add(sweep([
          { at: a, w: 0.0055 },
          { at: between(a, b, 0.72), w: 0.005 },
          { at: between(a, b, 0.77), w: 0.016, h: 0.0046 },
          { at: between(a, b, 0.92), w: 0.019, h: 0.0048 },
          { at: b, w: 0.015, h: 0.0036 },
        ], { sides: 8, side: [0, 0, 1], ends: ["open", 0.003] }), (px) => (Math.abs(px) > x + reach[0] * 0.75 ? CREAM : wood), { crisp: true });
      }
    }));
  };

  both((s) => {
    // Outrigger beam with 7 diagonal hull knee brackets & carved tholepin caps.
    k.add(sweep([
      { at: [s * 0.1, 0.118, -0.42], w: 0.02, h: 0.015 },
      { at: [s * 0.143, 0.118, -0.33], w: 0.025, h: 0.016 },
      { at: [s * 0.143, 0.118, 0.22], w: 0.025, h: 0.016 },
      { at: [s * 0.1, 0.122, 0.32], w: 0.02, h: 0.015 },
    ], { sides: 8, turn: Math.PI / 8, ends: [0, 0] }), OAK, { facet: true });
    for (let i = 0; i < 7; i++) {
      const bz = -0.33 + i * 0.092;
      const hullPt = onHull(STATIONS, stationAt(STATIONS, bz), 0.36, s);
      line(k, hullPt, [s * 0.146, 0.112, bz], 0.006, DARK_OAK, { sides: 4 });
    }

    // 7 detailed hoplite shields per side: domed face, raised 3D bronze rim ring & embossed central boss.
    for (let i = 0; i < 7; i++) {
      const [sx, sy, sz]: V3 = [s * 0.165, 0.136, -0.33 + i * 0.09];
      const face = i % 2 ? CREAM : banner;
      k.group({ x: sx, y: sy, z: sz, rz: -s * (HALF - 0.12) }, () => {
        k.add(lathe([[0.032, 0], [0.028, 0.006], [0.014, 0.012], [0.003, 0.015]], 18, { ends: ["open", 0.002] }), face, { shine: 0.15 });
        k.add(sweep(Array.from({ length: 19 }, (_, j) => ({ at: [Math.cos((j / 18) * TAU) * 0.033, 0.001, Math.sin((j / 18) * TAU) * 0.033] as V3, w: 0.0045, h: 0.0045 })), { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.65 });
        k.add(lathe([[0.011, 0.011], [0.008, 0.016], [0.003, 0.019]], 12, { ends: ["open", 0.002] }), GOLD, { shine: 0.78 });
      });
    }

    bank(s > 0 ? "x1" : "x2", s, [0.15, 0.106, -0.3], 7, 0.085, [0.17, 0.098, 0.05], OAK);
    bank(s > 0 ? "x3" : "x4", s, [0.128, 0.082, -0.33], 7, 0.085, [0.145, 0.078, 0.05], shade(OAK, 0.88));
    bank(s > 0 ? "x5" : "x6", s, [0.106, 0.058, -0.36], 7, 0.085, [0.12, 0.054, 0.05], shade(OAK, 0.78));

    // Steering oar with curved broad blade & cross-tiller handle.
    const topR: V3 = [s * 0.062, 0.24, -0.5];
    const botR: V3 = [s * 0.1, 0.004, -0.6];
    k.add(sweep([
      { at: topR, w: 0.008 },
      { at: between(topR, botR, 0.65), w: 0.008 },
      { at: between(topR, botR, 0.72), w: 0.019, h: 0.006 },
      { at: botR, w: 0.023, h: 0.006 },
    ], { sides: 8, side: [0, 0, 1], ends: [0, 0.004] }), DARK_OAK);
    line(k, topR, [s * 0.03, 0.235, -0.45], 0.005, OAK, { sides: 4 });
  });
}

/** Mast, crow's-nest block, bound compound yard with rope lashings, bolt-roped square sail, ratline shrouds & pennant. */
function buildRiggingAndSail(k: Kit, banner: number): void {
  k.add(sweep([
    { at: [0, 0.1, 0.04], w: 0.019 },
    { at: [0, 0.45, 0.04], w: 0.016 },
    { at: [0, 0.78, 0.04], w: 0.013 },
    { at: [0, 0.865, 0.04], w: 0.01 },
  ], { sides: 14, ends: ["open", 0.008] }), DARK_OAK);
  for (const hy of [0.13, 0.32, 0.54, 0.72]) {
    k.add(lathe([[0.021 - hy * 0.009, hy - 0.007], [0.021 - hy * 0.009, hy + 0.007]], 14, { ends: ["open", "open"] }), IRON_DARK, { z: 0.04, shine: 0.5 });
  }
  // Wooden masthead fighting block (calcet) & pulley sheaves.
  k.add(shape.box(0.044, 0.028, 0.044), DARK_OAK, { y: 0.815, z: 0.04 });
  k.add(shape.box(0.048, 0.008, 0.048), GOLD, { y: 0.802, z: 0.04, shine: 0.55 });

  // Billowing square sail with sewn seams, 3D bolt-rope border, brail lines & rope-lashed compound yard.
  k.group({ y: 0.76, z: 0.045, ry: 0.42 }, () => {
    const [wide, high, foot, belly] = [0.5, 0.4, 0.92, 0.13];
    const [cols, rows] = [22, 14];
    const point = (i: number, j: number): V3 => {
      const [u, v] = [(i / cols) * 2 - 1, j / rows];
      const flutter = Math.sin(u * Math.PI * 3) * 0.004 * (1 - v);
      return [
        u * (wide / 2) * (foot + (1 - foot) * v),
        -high * (1 - v) + (1 - u * u) * 0.026 * (1 - v) * (high / 0.3),
        0.016 + belly * (1 - u ** 4 * 0.75) * Math.sin(Math.PI * (0.12 + 0.8 * (1 - v))) ** 0.8 * (0.75 + 0.25 * (1 - v)) + flutter,
      ];
    };
    const cloth = sheet(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => point(i, j))), 0);
    let corner = 0;
    k.add(cloth, () => {
      const patch = Math.floor(corner++ / 6);
      const [i, j] = [patch % cols, Math.floor(patch / cols)];
      const [u, v] = [(i + 0.5) / cols * 2 - 1, (j + 0.5) / rows];
      const base = v > 0.8 || v < 0.2 || Math.abs(u) > 0.8 ? CREAM : banner;
      return shade(base, (i % 2 ? 0.94 : 1.03) * (0.9 + 0.12 * Math.sin(Math.PI * v)));
    });
    // Vertical brail ropes + outer bolt-rope framing left, right & bottom sail edges.
    for (const bi of [0, 4, 8, 11, 14, 18, cols]) {
      const w = bi === 0 || bi === cols ? 0.0034 : 0.0022;
      k.add(sweep(Array.from({ length: rows + 1 }, (_, j) => ({ at: point(bi, j), w })), { sides: 4, ends: ["open", "open"] }), ROPE);
    }
    k.add(sweep(Array.from({ length: cols + 1 }, (_, i) => ({ at: point(i, 0), w: 0.0034 })), { sides: 4, ends: ["open", "open"] }), ROPE);

    // Compound wooden yard with coiled rope lashings (replacing boxy ties) and pulley blocks.
    k.add(sweep([
      { at: [-wide * 0.56, 0, 0.014], w: 0.0075 },
      { at: [-wide * 0.2, 0.004, 0.014], w: 0.011 },
      { at: [0, 0.005, 0.014], w: 0.013 },
      { at: [wide * 0.2, 0.004, 0.014], w: 0.011 },
      { at: [wide * 0.56, 0, 0.014], w: 0.0075 },
    ], { sides: 10, side: [0, 0, 1] }), DARK_OAK);
    for (const u of [-0.85, -0.5, -0.15, 0.15, 0.5, 0.85]) {
      lashing(k, { x: u * wide * 0.5, z: 0.014, rz: HALF }, 0.012, -0.012, 0.012, 3);
    }
    both((s) => {
      line(k, [s * wide * 0.5, 0.004, 0.014], [0, wide * 0.2, 0], 0.0038, ROPE, { sides: 4 });
      k.add(shape.rock(0.009), DARK_OAK, { x: s * wide * 0.51, y: 0.002, z: 0.014 });
      line(k, point(s > 0 ? cols : 0, 0), [s * 0.08, -0.54, -0.14], 0.0032, ROPE, { sides: 4 });
    });
  });

  // Ratline shrouds with deadeyes, plus forestay and backstay.
  both((s) => {
    const feet = [-0.12, 0.01].map((d) => onHull(STATIONS, stationAt(STATIONS, 0.04 + d), 1, s));
    for (const foot of feet) {
      line(k, foot, [0, 0.8, 0.04], 0.0048, ROPE, { sides: 5 });
      k.add(shape.cylinder(0.009, 0.009, 0.009, 8), DARK_OAK, { x: foot[0], y: foot[1] + 0.012, z: foot[2], rz: HALF });
    }
    for (let i = 1; i < 10; i++) {
      line(k, between(feet[0]!, [0, 0.8, 0.04], i * 0.092), between(feet[1]!, [0, 0.8, 0.04], i * 0.092), 0.0025, ROPE, { sides: 4 });
    }
  });
  line(k, [0, 0.21, 0.6], [0, 0.82, 0.05], 0.005, ROPE, { sides: 5 });
  line(k, [0, 0.26, -0.6], [0, 0.82, 0.03], 0.005, ROPE, { sides: 5 });

  // Flowing forked masthead pennant (`x7`).
  const pat: V3 = [0, 0.845, 0.045];
  k.part("x7", pat, () => k.soft((_x, _y, pz) => (pz - pat[2]) / 0.22, () => {
    const cols = 12;
    const rows = 4;
    const pts = Array.from({ length: rows + 1 }, (_, vIdx) => {
      const v = vIdx / rows;
      return Array.from({ length: cols + 1 }, (_, i) => {
        const t = i / cols;
        const fork = Math.abs(v - 0.5) < 0.25 && t > 0.78 ? 0.78 : t;
        return [pat[0] + Math.sin(fork * 5.4) * 0.024, pat[1] + (v - 0.5) * 0.075 * (1 - fork * 0.72), pat[2] + fork * 0.22] as V3;
      });
    });
    k.add(sheet(pts, 0), (_x, y) => (Math.abs(y - pat[1]) > 0.024 ? GOLD : banner));
  }));
}

/** Sculpted crew figures: helmsman gripping steering tillers and armoured hoplite marines with crested helmets, spears & shields. */
function buildCrew(k: Kit, banner: number): void {
  const marine = (at: V3, turn: number, shieldSide?: 1 | -1): void => {
    k.group({ x: at[0], y: at[1], z: at[2], ry: turn }, () => {
      // Fluted chiton skirt & sculpted bronze muscle cuirass.
      k.add(lathe([[0.032, 0], [0.024, 0.042], [0.029, 0.076], [0.014, 0.094]], 14, { ends: ["open", 0] }), (_x, y) => (y > 0.044 && y < 0.082 ? BRONZE : banner), { crisp: true, shine: 0.35 });
      // Belt & shoulders.
      k.add(lathe([[0.026, 0.04], [0.026, 0.048]], 12, { ends: ["open", "open"] }), GOLD, { shine: 0.5 });
      // Sculpted arms.
      line(k, [-0.026, 0.074, 0], [-0.032, 0.045, 0.016], 0.007, 0xe0ac7e, { sides: 6 });
      line(k, [0.026, 0.074, 0], [0.03, 0.048, 0.016], 0.007, 0xe0ac7e, { sides: 6 });
      // Head + sculpted Corinthian helmet with cheek guards, nose guard & sweeping crest.
      k.add(shape.ball(0.022, 10), 0xe0ac7e, { y: 0.11, z: 0.003 });
      k.add(lathe([[0.026, 0.112], [0.025, 0.125], [0.016, 0.138], [0.005, 0.142]], 14, { ends: ["open", 0.003] }), GOLD, { y: 0, z: 0.001, shine: 0.7 });
      k.add(sweep([
        { at: [0, 0.14, 0.018], w: 0.006, h: 0.011 },
        { at: [0, 0.154, 0], w: 0.006, h: 0.016 },
        { at: [0, 0.134, -0.024], w: 0.005, h: 0.012 },
      ], { sides: 7, ends: [0.003, 0.003] }), banner);
      // Spear with bronze leaf spearhead.
      line(k, [-0.032, 0.01, 0.014], [-0.03, 0.17, 0.024], 0.0032, DARK_OAK, { sides: 5 });
      k.add(shape.cone(0.006, 0.024, 5), GOLD, { x: -0.03, y: 0.18, z: 0.025, shine: 0.75 });
      if (shieldSide) {
        k.group({ x: shieldSide * 0.032, y: 0.066, z: 0.012, rz: -shieldSide * HALF }, () => {
          k.add(lathe([[0.03, 0], [0.024, 0.008], [0.006, 0.012]], 14, { ends: ["open", 0.002] }), (px, _y, pz) => (Math.hypot(px, pz) > 0.024 ? GOLD : banner), { crisp: true, shine: 0.4 });
        });
      }
    });
  };
  marine([0.04, 0.145, -0.52], -0.2);
  marine([0, 0.13, 0.42], 0.1, 1);
  marine([-0.02, 0.13, 0.16], 0.4, 1);
  marine([0.022, 0.13, -0.14], -0.35, -1);
}

function buildTrireme(k: Kit, banner: number): void {
  buildFoam(k);
  k.part(HULL, [0, 0, 0], () => {
    buildHull(k, banner);
    buildBowAndStern(k, banner);
    buildOutriggersAndOars(k, banner);
    buildRiggingAndSail(k, banner);
    buildCrew(k, banner);
  });
}

export const trireme: Finished = {
  gait: TRIREME,
  build: buildTrireme,
  wide: true,
};
