// Very-high-detail Warship: tall dark three-masted carrack with 141-station clinker hull, 12 strakes,
// 12 open-lidded gunports with detailed bronze cannon muzzles, gunwale heraldic shields, hull ribs,
// companionway stairs, capstan & deck cargo, iron-strapped rudder, twin bow anchors, stern castle with
// turned golden baluster gallery, 3 arched lit stern windows & lantern, sculpted gilded dragon-prow figurehead,
// two torsion stone-throwers (`x1`/`x2`, `x3`/`x4`) with ratchet gears, crow's nests on all 3 masts,
// 48x32 bolt-roped billowing square sails with reef ties + jib, dense ratline shrouds, 3 forked pennants,
// crew figures and 7-tier wake (`x15`).
import { SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import type { PartName } from "../../rig";
import { lathe, plate, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { between, DARK_OAK, HALF, IRON, lashing, line, OAK, ROPE } from "../machines";
import { HULL, onHull, stationAt, type Station } from "../ships";
import { both, CREAM, GOLD, shade } from "../soldier";
import { WARSHIP } from "../warship";

const TAU = Math.PI * 2;
const STATIONS: readonly Station[] = [
  { z: -0.54, water: 0.1, rail: 0.15, y: 0.33 },
  { z: -0.4, water: 0.14, rail: 0.18, y: 0.3 },
  { z: -0.18, water: 0.165, rail: 0.194, y: 0.255 },
  { z: 0.06, water: 0.168, rail: 0.196, y: 0.245 },
  { z: 0.26, water: 0.145, rail: 0.18, y: 0.26 },
  { z: 0.42, water: 0.085, rail: 0.125, y: 0.29 },
  { z: 0.56, water: 0.012, rail: 0.018, y: 0.325 },
];
const FOAM: PartName = "x15";
const WOOD = 0x8a6750;
const LOW_WOOD = 0x5f4836;
const BAND_WOOD = 0x957358;
const DECK_WOOD = 0xc79a62;
const CASTLE_WOOD = 0x9c7760;
const WALE_WOOD = 0x3a2a20;
const BRONZE = 0xd2913c;

const STEPS = Array.from({ length: 241 }, (_, i) => (i / 240) * (STATIONS.length - 1));

/** Multi-tier frothy wake & bow wave (`x15`), staying flat while the hull rocks. */
function buildFoam(k: Kit): void {
  k.part(FOAM, [0, 0, 0], () => {
    const row = (out: number, y: number, amp: number): V3[] => {
      const side = (s: number): V3[] => STEPS.map((t) => {
        const [x, , z] = onHull(STATIONS, t, 0.08, s);
        const bowPush = t > 4.8 ? out * 0.5 : 0;
        const sternTrail = t < 0.7 ? -out * 1.2 : 0;
        const wave = 1 + amp * Math.sin(t * 4.1 + s * 0.7);
        return [x + s * out * wave, y, z + (t === 0 ? -out * 1.15 + sternTrail : t === STATIONS.length - 1 ? out * 1.15 + bowPush : 0)];
      });
      const round = [...side(1), ...side(-1).reverse()];
      return [...round, round[0]!];
    };
    k.add(
      sheet([
        row(0.038, 0.002, 0.36),
        row(0.028, 0.0035, 0.31),
        row(0.018, 0.005, 0.25),
        row(0.01, 0.007, 0.19),
        row(0.002, 0.009, 0.14),
        row(-0.004, 0.011, 0.11),
        row(-0.009, 0.013, 0.08),
      ], 0),
      (_x, y) => (y > 0.008 ? 0xf4fbfc : 0xd6eef3),
    );
  });
}

/** 141-station clinker dark hull with broadside gunports, bronze cannons, waist shields, anchors, stairs & deck cargo. */
function buildHull(k: Kit, banner: number): void {
  const heights = [0, 0.09, 0.18, 0.28, 0.34, 0.43, 0.52, 0.62, 0.71, 0.81, 0.9, 1];
  const paint = (row: number): number => [
    shade(LOW_WOOD, 0.86), LOW_WOOD, shade(LOW_WOOD, 0.94), WALE_WOOD,
    shade(WOOD, 0.86), shade(WOOD, 0.92), shade(WOOD, 1.05), shade(WOOD, 0.98),
    shade(WOOD, 0.94), BAND_WOOD, shade(BAND_WOOD, 1.04),
  ][row]!;
  const last = STATIONS.length - 1;

  both((s) => {
    for (let f = 0; f < heights.length - 1; f++) {
      const outLow = f === 3 ? 0.004 : 0;
      const outHigh = f === 3 ? 0.005 : 0.002;
      k.add(sheet(STEPS.map((t) => [
        [heights[f]!, outLow],
        [heights[f + 1]!, outHigh],
      ].map(([h, off]) => {
        const p = onHull(STATIONS, t, h!, s);
        return [p[0] + s * off!, p[1], p[2]] as V3;
      })[s > 0 ? "slice" : "reverse"]()), 0), paint(f));
    }
    // Moulded gold gunwale rail.
    k.add(sweep(STEPS.map((t) => ({ at: onHull(STATIONS, t, 1, s), w: 0.013, h: 0.011 })), { sides: 16, turn: Math.PI / 8 }), GOLD, { shine: 0.4 });
    // Inner bulwark planking down to the main deck.
    k.add(sheet(STEPS.map((t) => {
      const top = onHull(STATIONS, t, 1, s);
      const bot: V3 = [top[0] * 0.94, top[1] - 0.05, top[2]];
      return s > 0 ? [bot, top] : [top, bot];
    }), 0), shade(WOOD, 0.75));

    // Bronze hull nails along the rubbing wale.
    for (let i = 4; i < STEPS.length - 4; i += 6) {
      const p = onHull(STATIONS, STEPS[i]!, 0.31, s);
      k.add(new SphereGeometry(0.0045, 8, 6), BRONZE, { x: p[0] + s * 0.005, y: p[1], z: p[2], shine: 0.65 });
    }

    // 6 broadside gunports with brass-framed coamings, open banner-lined shutters & turned bronze cannon muzzles.
    for (let i = 0; i < 6; i++) {
      const [x, y, z] = onHull(STATIONS, stationAt(STATIONS, -0.36 + i * 0.13), 0.55, s);
      k.group({ x, y, z }, () => {
        k.add(shape.box(0.014, 0.048, 0.048), 0xd8a94a);
        k.add(shape.box(0.018, 0.032, 0.032), 0x1e1614);
        k.add(shape.box(0.014, 0.028, 0.036), (_px, py) => (py < 0 ? banner : LOW_WOOD), { x: s * 0.016, y: 0.029, rz: s * 0.95, crisp: true });
        k.add(lathe([[0.013, 0], [0.01, 0.008], [0.009, 0.015], [0.012, 0.018], [0.011, 0.02]], 22, { ends: ["open", 0] }), BRONZE, { x: s * 0.008, rz: -s * HALF, shine: 0.75 });
      });
    }

    // 4 heraldic shields along the waist rail between forecastle and stern castle.
    for (let i = 0; i < 4; i++) {
      const sz = -0.22 + i * 0.13;
      const p = onHull(STATIONS, stationAt(STATIONS, sz), 0.94, s);
      const face = i % 2 ? CREAM : banner;
      k.group({ x: p[0] + s * 0.008, y: p[1], z: sz, rz: -s * (HALF - 0.1) }, () => {
        k.add(lathe([[0.025, 0], [0.022, 0.005], [0.01, 0.009], [0.003, 0.012]], 28, { ends: ["open", 0.002] }), face, { shine: 0.15 });
        k.add(sweep(Array.from({ length: 29 }, (_, j) => ({ at: [Math.cos((j / 28) * TAU) * 0.025, 0.001, Math.sin((j / 28) * TAU) * 0.025] as V3, w: 0.0035 })), { sides: 10, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.65 });
        k.add(lathe([[0.008, 0.009], [0.005, 0.013], [0.002, 0.016]], 16, { ends: ["open", 0.002] }), GOLD, { shine: 0.75 });
      });
    }

    // Twin bow anchors hanging at the catheads.
    const catPt = onHull(STATIONS, stationAt(STATIONS, 0.44), 0.96, s);
    k.group({ x: catPt[0] + s * 0.014, y: catPt[1] - 0.012, z: catPt[2], rx: 0.16, rz: -s * 0.16 }, () => {
      line(k, [0, 0.02, 0], [0, -0.06, 0], 0.0045, IRON, { sides: 12 });
      k.add(shape.box(0.04, 0.008, 0.008), DARK_OAK, { y: 0.012 });
      const flukes: readonly V3[] = [[-0.024, -0.046, 0], [0, -0.062, 0], [0.024, -0.046, 0]];
      k.add(sweep(smooth(flukes.map((at) => ({ at, w: 0.0048 })), 10), { sides: 10, ends: [0.002, 0.002] }), IRON, { shine: 0.55 });
    });
  });

  // Planked main deck with 28 narrow boards & interior hull ribs.
  const planks = Array.from({ length: 29 }, (_, i) => -1 + (i / 28) * 2);
  for (let i = 1; i < planks.length; i++) {
    k.add(sheet(STEPS.map((t) => [planks[i]!, planks[i - 1]!].map((s): V3 => {
      const [x, y, z] = onHull(STATIONS, t, 1, 1);
      return [s * x * 0.94, y - 0.05 + (1 - Math.abs(s)) * 0.007, z];
    })), 0), shade(DECK_WOOD, i % 2 ? 0.92 : 1.05));
  }
  for (let i = 0; i < 8; i++) {
    const z = -0.25 + i * 0.072;
    const t = stationAt(STATIONS, z);
    both((s) => {
      const rTop = onHull(STATIONS, t, 0.96, s);
      k.add(shape.box(0.01, 0.04, 0.012), DARK_OAK, { x: rTop[0] * 0.92, y: rTop[1] - 0.022, z, rz: -s * 0.16 });
    });
  }
  for (let f = 0; f < heights.length - 1; f++) {
    k.add(sheet([-1, 1].map((s) => [heights[f]!, heights[f + 1]!].map((h) => onHull(STATIONS, 0, h, s))), 0), paint(f));
  }
  k.add(sweep([0, 0.25, 0.5, 0.75, 1].map((f) => ({ at: onHull(STATIONS, last, f, 0), w: 0.015, h: 0.018 })), { sides: 16 }), shade(WOOD, 0.74));

  // Companionway ladders up to the stern castle and forecastle.
  const ladder = (x: number, y0: number, z0: number, y1: number, z1: number): void => {
    both((ls) => line(k, [x + ls * 0.018, y0, z0], [x + ls * 0.018, y1, z1], 0.0038, DARK_OAK, { sides: 8 }));
    for (let r = 1; r <= 7; r++) {
      const f = r / 8;
      line(k, [x - 0.018, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f], [x + 0.018, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f], 0.003, OAK, { sides: 8 });
    }
  };
  ladder(0.06, 0.21, -0.25, 0.425, -0.32);
  ladder(-0.06, 0.215, 0.21, 0.365, 0.26);

  // Main-deck cargo hatch grating, capstan, iron-banded barrels & coiled hawsers.
  k.add(shape.box(0.114, 0.016, 0.094), DARK_OAK, { y: 0.21, z: 0.125 });
  for (let i = 0; i < 8; i++) k.add(shape.box(0.102, 0.012, 0.006), DECK_WOOD, { y: 0.217, z: 0.086 + i * 0.011 });
  k.group({ x: -0.075, y: 0.205, z: 0.03 }, () => {
    k.add(lathe([[0.022, 0], [0.015, 0.016], [0.016, 0.036], [0.022, 0.046]], 24, { ends: ["open", 0.004] }), DARK_OAK);
    for (const ry of [0, HALF]) k.add(shape.box(0.062, 0.006, 0.006), OAK, { y: 0.04, ry });
  });
  for (const [bx, bz] of [[-0.085, 0.13], [-0.102, 0.085], [0.09, -0.09], [0.105, -0.14]] as const) {
    k.add(lathe([[0.016, 0], [0.021, 0.015], [0.021, 0.03], [0.016, 0.044]], 24, { ends: [0, 0] }), (_x, y) => (Math.abs(y - 0.011) < 0.004 || Math.abs(y - 0.033) < 0.004 ? IRON : OAK), { x: bx, y: 0.2, z: bz, crisp: true });
  }
  k.add(lathe([[0.016, 0], [0.026, 0.006], [0.024, 0.012], [0.01, 0.012]], 24, { ends: ["open", 0.002] }), ROPE, { x: -0.08, y: 0.202, z: -0.17 });

  // Rudder with iron pintle straps at stern.
  k.add(plate([[-0.032, 0], [0.032, 0], [0.026, 0.2], [-0.022, 0.2]], 0.022, 0.003), shade(WOOD, 0.8), { y: -0.01, z: -0.556, ry: HALF });
  for (const ry of [0.05, 0.13]) {
    k.add(shape.box(0.026, 0.012, 0.058), IRON, { y: ry, z: -0.552, shine: 0.5 });
  }
}

/** Detailed torsion stone-thrower (`x1`/`x2` or `x3`/`x4`), preserving exact pivots. */
function thrower(k: Kit, at: V3, arm: PartName, stone: PartName, s = 1): void {
  k.group({ x: at[0], y: at[1], z: at[2], s }, () => {
    k.add(shape.box(0.114, 0.022, 0.164), DARK_OAK, { y: 0.011 });
    both((x) => {
      line(k, [x * 0.043, 0.02, -0.03], [x * 0.043, 0.1, 0.022], 0.012, OAK, { sides: 12 });
      line(k, [x * 0.043, 0.02, 0.07], [x * 0.043, 0.1, 0.026], 0.012, OAK, { sides: 12 });
      k.add(shape.box(0.018, 0.028, 0.028), IRON, { x: x * 0.048, y: 0.1, z: 0.024, shine: 0.55 });
      k.add(lathe([[0.022, 0], [0.022, 0.006]], 22, { ends: [0, 0] }), GOLD, { x: x * 0.056, y: 0.1, z: 0.024, rz: -x * HALF, shine: 0.65 });
    });
    k.add(shape.box(0.096, 0.016, 0.018), DARK_OAK, { y: 0.116, z: 0.056 });
    k.add(shape.cylinder(0.014, 0.014, 0.124, 18), IRON, { y: 0.1, z: 0.024, rz: HALF, shine: 0.55 });
    for (const rx of [-0.022, 0.022]) {
      k.add(lathe([[0.018, -0.01], [0.021, 0], [0.018, 0.01]], 22, { ends: ["open", "open"] }), ROPE, { x: rx, y: 0.1, z: 0.024, rz: HALF });
    }
    k.part(arm, [0, 0.1, 0.024], () => {
      k.add(sweep(smooth([
        { at: [0, 0.125, 0.06], w: 0.011 },
        { at: [0, 0.096, -0.035], w: 0.013 },
        { at: [0, 0.066, -0.132], w: 0.011 },
      ], 10), { sides: 16, ends: [0.004, 0.004] }), 0xc08a4e);
      k.add(lathe([[0.035, 0], [0.024, 0.014], [0.014, 0.024]], 24, { ends: ["open", 0.003] }), (_x, y) => (y < 0.008 ? IRON : DARK_OAK), { y: 0.064, z: -0.14, rx: Math.PI, crisp: true });
      k.part(stone, [0, 0.1, -0.14], () => k.add(shape.rock(0.033, 3), 0xb4ada2, { y: 0.1, z: -0.14, facet: true }));
    });
  });
}

/** Tall stern castle and forecastle with turned golden baluster gallery, lit arched windows, lantern, bevelled battlements & stone throwers. */
function buildCastles(k: Kit, banner: number): void {
  k.add(sweep([{ at: [0, 0.27, -0.43], w: 0.165, h: 0.115 }, { at: [0, 0.42, -0.45], w: 0.155, h: 0.125 }], { sides: 4, turn: Math.PI / 4, square: 20, side: [1, 0, 0] }), CASTLE_WOOD, { facet: true });
  k.add(shape.box(0.35, 0.02, 0.29), GOLD, { y: 0.425, z: -0.45, shine: 0.35 });
  for (let i = -5; i <= 5; i++) {
    k.add(shape.box(0.027, 0.022, 0.265), shade(DECK_WOOD, i % 2 ? 0.93 : 1.05), { x: i * 0.029, y: 0.428, z: -0.45 });
  }
  for (const x of [-0.08, 0, 0.08]) {
    k.add(shape.box(0.054, 0.07, 0.01), GOLD, { x, y: 0.356, z: -0.569, shine: 0.55 });
    k.add(shape.box(0.042, 0.058, 0.012), 0xffd982, { x, y: 0.356, z: -0.573, glow: true });
    k.add(shape.box(0.005, 0.058, 0.014), GOLD, { x, y: 0.356, z: -0.574 });
  }
  k.add(shape.box(0.31, 0.018, 0.032), GOLD, { y: 0.312, z: -0.572, shine: 0.45 });
  for (let i = -4; i <= 4; i++) {
    k.add(lathe([[0.007, -0.017], [0.0045, -0.008], [0.0075, 0], [0.0045, 0.01], [0.006, 0.017]], 16, { ends: ["open", "open"] }), GOLD, { x: i * 0.034, y: 0.332, z: -0.582, shine: 0.6 });
  }
  k.add(shape.box(0.31, 0.008, 0.016), GOLD, { y: 0.349, z: -0.582, shine: 0.5 });

  // Side cabin windows on stern castle.
  both((s) => {
    for (const wz of [-0.49, -0.4]) {
      k.add(shape.box(0.01, 0.042, 0.036), GOLD, { x: s * 0.16, y: 0.36, z: wz, shine: 0.5 });
      k.add(shape.box(0.012, 0.032, 0.026), 0xffd982, { x: s * 0.161, y: 0.36, z: wz, glow: true });
    }
    for (let i = 0; i < 4; i++) {
      k.add(shape.box(0.015, 0.122, 0.018), 0x6d4c3a, { x: s * 0.158, y: 0.355, z: -0.54 + i * 0.062 });
    }
  });

  // Glowing gilded stern lantern on curved bracket.
  k.add(sweep(smooth([
    { at: [0, 0.43, -0.575], w: 0.009 },
    { at: [0, 0.49, -0.596], w: 0.008 },
    { at: [0, 0.53, -0.605], w: 0.007 },
  ], 10), { sides: 16 }), DARK_OAK);
  k.add(lathe([[0.012, 0], [0.024, 0.012], [0.02, 0.05], [0.005, 0.062]], 24, { ends: ["open", 0.005] }), (_x, y) => (y > 0.045 || y < 0.008 ? GOLD : 0xffdf8a), { y: 0.525, z: -0.605, glow: true });

  // Bow forecastle.
  k.add(sweep([{ at: [0, 0.25, 0.36], w: 0.13, h: 0.09 }, { at: [0, 0.36, 0.37], w: 0.13, h: 0.1 }], { sides: 4, turn: Math.PI / 4, square: 20 }), CASTLE_WOOD, { facet: true });
  k.add(shape.box(0.285, 0.02, 0.225), GOLD, { y: 0.365, z: 0.37, shine: 0.35 });
  for (let i = -4; i <= 4; i++) {
    k.add(shape.box(0.028, 0.022, 0.205), shade(DECK_WOOD, i % 2 ? 0.93 : 1.05), { x: i * 0.03, y: 0.368, z: 0.37 });
  }
  both((s) => {
    for (let i = 0; i < 3; i++) k.add(shape.box(0.014, 0.1, 0.016), 0x6d4c3a, { x: s * 0.13, y: 0.305, z: 0.29 + i * 0.08 });
  });

  // Bevelled crenellated battlements in owner's colour with gold coping caps & dome bosses.
  const teeth = (y: number, z: number, w: number, d: number): void => both((s) => {
    for (let i = 0; i < 3; i++) {
      const tz = z + ((i - 1) * d) / 2.6;
      const bw = d / 4;
      k.add(plate([[-bw / 2, -0.022], [bw / 2, -0.022], [bw / 2, 0.022], [-bw / 2, 0.022]], 0.016, 0.003), banner, { x: (s * w) / 2, y, z: tz, ry: s * HALF });
      k.add(shape.box(0.018, 0.007, bw + 0.002), GOLD, { x: (s * w) / 2, y: y + 0.024, z: tz, shine: 0.55 });
      k.add(new SphereGeometry(0.005, 10, 8), GOLD, { x: (s * w) / 2 + s * 0.009, y, z: tz, shine: 0.7 });
    }
  });
  teeth(0.455, -0.45, 0.33, 0.27);
  teeth(0.393, 0.37, 0.27, 0.21);

  thrower(k, [0, 0.439, -0.46], "x1", "x2", 1.1);
  thrower(k, [0, 0.375, 0.452], "x3", "x4", 0.76);
}

/** Bowsprit, sculpted dragon/lion figurehead, jib sail, 3 crow's-nest masts, 5 bolt-roped square sails, rigging & pennants. */
function buildMastsAndSails(k: Kit, banner: number): void {
  line(k, [0, 0.3, 0.5], [0, 0.44, 0.78], 0.015, DARK_OAK, { sides: 18, to: 0.008 });
  for (const t of [0.2, 0.5, 0.8]) {
    const bp = between([0, 0.3, 0.5], [0, 0.44, 0.78], t);
    k.add(new SphereGeometry(0.015 - t * 0.004, 14, 10), IRON, { x: bp[0], y: bp[1], z: bp[2], shine: 0.5 });
  }
  // Sculpted gilded dragon-head prow figurehead with arched neck, mane & swept-back wings.
  k.add(sweep(smooth([
    { at: [0, 0.268, 0.545], w: 0.022, h: 0.026 },
    { at: [0, 0.295, 0.585], w: 0.024, h: 0.032 },
    { at: [0, 0.328, 0.618], w: 0.019, h: 0.024 },
    { at: [0, 0.322, 0.652], w: 0.012, h: 0.016 },
    { at: [0, 0.312, 0.672], w: 0.005, h: 0.007 },
  ], 32), { sides: 24, ends: ["open", 0.003] }), GOLD, { shine: 0.76 });
  both((s) => {
    k.add(plate([[0, 0.01], [0.055, 0.032], [0.035, -0.016], [0, -0.014]], 0.007, 0.002), BRONZE, { x: s * 0.022, y: 0.298, z: 0.578, ry: -s * 1.15, shine: 0.72 });
  });

  const mast = (z: number, y0: number, y1: number, w: number, nestY: number): void => {
    k.add(sweep([
      { at: [0, y0, z], w },
      { at: [0, (y0 + y1) * 0.5, z], w: w * 0.8 },
      { at: [0, y1, z], w: w * 0.6 },
    ], { sides: 28, ends: ["open", 0.01] }), DARK_OAK);
    for (let i = 1; i <= 4; i++) {
      const hy = y0 + ((y1 - y0) * i) / 5;
      const rw = w * (1 - (i / 5) * 0.32) + 0.002;
      k.add(lathe([[rw, hy - 0.006], [rw, hy + 0.006]], 24, { ends: ["open", "open"] }), IRON, { z, shine: 0.5 });
    }
    // Round wooden Crow's Nest (fighting top) with gold rim & banner trim.
    k.group({ y: nestY, z }, () => {
      k.add(lathe([[w * 1.1, 0], [w * 2.8, 0.014], [w * 2.8, 0.038]], 32, { ends: ["open", "open"] }), (_x, y) => (y > 0.032 ? GOLD : y > 0.018 ? banner : DARK_OAK), { crisp: true });
      k.add(lathe([[w * 2.7, 0.014], [0, 0.014]], 32, { ends: ["open", "open"] }), DECK_WOOD);
    });
  };

  const sqSail = (at: V3, { wide, high, foot = 1, belly, brace = 0.4, paint }: { wide: number; high: number; foot?: number; belly: number; brace?: number; paint(u: number, v: number): number }): void => {
    k.group({ x: at[0], y: at[1], z: at[2], ry: brace }, () => {
      const [cols, rows] = [76, 48];
      const point = (i: number, j: number): V3 => {
        const [u, v] = [(i / cols) * 2 - 1, j / rows];
        const flutter = Math.sin(u * Math.PI * 3) * 0.003 * (1 - v);
        return [u * (wide / 2) * (foot + (1 - foot) * v), -high * (1 - v) + (1 - u * u) * 0.025 * (1 - v) * (high / 0.3), 0.016 + belly * (1 - u ** 4 * 0.75) * Math.sin(Math.PI * (0.12 + 0.8 * (1 - v))) ** 0.8 * (0.75 + 0.25 * (1 - v)) + flutter];
      };
      const cloth = sheet(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => point(i, j))), 0);
      let corner = 0;
      k.add(cloth, () => {
        const patch = Math.floor(corner++ / 6);
        const [i, j] = [patch % cols, Math.floor(patch / cols)];
        const [u, v] = [(i + 0.5) / cols, (j + 0.5) / rows];
        return shade(paint(u * 2 - 1, v), (i % 2 ? 0.96 : 1.02) * (0.9 + 0.12 * Math.sin(Math.PI * v)));
      });
      for (const bi of [0, 19, 38, 57, cols]) {
        const w = bi === 0 || bi === cols ? 0.0028 : 0.0018;
        k.add(sweep(Array.from({ length: rows + 1 }, (_, j) => ({ at: point(bi, j), w })), { sides: 8, ends: ["open", "open"] }), ROPE);
      }
      k.add(sweep(Array.from({ length: cols + 1 }, (_, i) => ({ at: point(i, 0), w: 0.0028 })), { sides: 8, ends: ["open", "open"] }), ROPE);
      k.add(sweep([{ at: [-wide * 0.56, 0, 0.014], w: 0.007 }, { at: [0, 0.004, 0.014], w: 0.012 }, { at: [wide * 0.56, 0, 0.014], w: 0.007 }], { sides: 16, side: [0, 0, 1] }), DARK_OAK);
      for (const u of [-0.75, -0.35, 0.35, 0.75]) lashing(k, { x: u * wide * 0.5, z: 0.014, rz: HALF }, 0.01, -0.01, 0.01, 6);
      both((s) => {
        line(k, [s * wide * 0.5, 0.004, 0.014], [0, wide * 0.2, 0], 0.0035, ROPE, { sides: 8 });
        k.add(shape.rock(0.008, 1), DARK_OAK, { x: s * wide * 0.52, y: 0.002, z: 0.014 });
        line(k, point(s > 0 ? cols : 0, 0), [s * wide * 0.35, -high * 0.75, -0.1], 0.0028, ROPE, { sides: 6 });
      });
    });
  };

  const low = (_u: number, v: number): number => (v > 0.8 ? CREAM : banner);
  const top = (u: number): number => (Math.abs(u) < 0.25 ? banner : CREAM);

  mast(0.255, 0.2, 1.16, 0.017, 0.825);
  sqSail([0, 0.8, 0.26], { wide: 0.4, high: 0.3, belly: 0.1, paint: low });
  sqSail([0, 1.08, 0.26], { wide: 0.29, high: 0.22, foot: 1.25, belly: 0.07, paint: top });

  mast(0.02, 0.2, 1.32, 0.02, 0.905);
  sqSail([0, 0.87, 0.025], { wide: 0.48, high: 0.42, belly: 0.13, paint: low });
  sqSail([0, 1.23, 0.025], { wide: 0.34, high: 0.28, foot: 1.25, belly: 0.09, paint: top });

  mast(-0.23, 0.2, 1.08, 0.015, 0.64);
  sqSail([0, 1, -0.225], { wide: 0.33, high: 0.31, foot: 1.12, belly: 0.09, paint: low });

  // Curved jib sail before the bow with bolt-rope edge.
  const jibT = Array.from({ length: 25 }, (_, i) => i / 24);
  const jib = (v: number): V3[] => jibT.map((t): V3 => [
    Math.sin(Math.PI * t) * 0.052 * (0.6 + v * 0.4),
    0.43 + t * (0.12 + v * 0.43) - Math.sin(Math.PI * t) * 0.03 * (1 - v),
    0.74 - t * (0.38 + v * 0.08),
  ]);
  for (let i = 0; i < 40; i++) {
    k.add(sheet([jib(i / 40), jib((i + 1) / 40)], 0), shade(CREAM, i % 2 ? 0.96 : 1.02));
  }

  // Dense ratline shrouds with deadeyes on all 3 masts + stays.
  const shrouds = (z: number, topY: number, reach: number): void => {
    both((s) => {
      const feet = [-reach, 0.01].map((d) => onHull(STATIONS, stationAt(STATIONS, z + d), 1, s));
      for (const foot of feet) {
        line(k, foot, [0, topY, z], 0.0046, ROPE, { sides: 10 });
        k.add(shape.cylinder(0.0085, 0.0085, 0.0085, 16), DARK_OAK, { x: foot[0], y: foot[1] + 0.012, z: foot[2], rz: HALF });
      }
      for (let i = 1; i < 15; i++) {
        line(k, between(feet[0]!, [0, topY, z], i * 0.062), between(feet[1]!, [0, topY, z], i * 0.062), 0.0025, ROPE, { sides: 6 });
      }
    });
  };
  shrouds(0.255, 0.8, 0.09);
  shrouds(0.02, 0.9, 0.11);
  shrouds(-0.23, 0.72, 0.09);
  line(k, [0, 0.44, 0.77], [0, 1.12, 0.26], 0.0045, ROPE, { sides: 10 });
  line(k, [0, 1.12, 0.26], [0, 1.27, 0.02], 0.004, ROPE, { sides: 8 });
  line(k, [0, 1.27, 0.02], [0, 1.04, -0.23], 0.004, ROPE, { sides: 8 });

  // Flowing forked masthead pennants (`x5`, `x6`, `x7`).
  const flag = (name: PartName, pat: V3, long: number, high: number): void => {
    k.part(name, pat, () => k.soft((_x, _y, pz) => (pz - pat[2]) / long, () => {
      const cols = 48;
      const rows = 16;
      const pts = Array.from({ length: rows + 1 }, (_, vIdx) => {
        const v = vIdx / rows;
        return Array.from({ length: cols + 1 }, (_, i) => {
          const t = i / cols;
          const fork = Math.abs(v - 0.5) < 0.25 && t > 0.78 ? 0.78 : t;
          return [pat[0] + Math.sin(fork * 5.2) * 0.022, pat[1] + (v - 0.5) * high * (1 - fork * 0.72), pat[2] + fork * long] as V3;
        });
      });
      k.add(sheet(pts, 0), (_x, y) => (Math.abs(y - pat[1]) > high * 0.34 ? GOLD : banner));
    }));
  };
  flag("x5", [0, 1.14, 0.255], 0.16, 0.055);
  flag("x6", [0, 1.3, 0.02], 0.2, 0.065);
  flag("x7", [0, 1.06, -0.23], 0.15, 0.05);
}

/** Sculpted deck sailors & castle crew positioned clear of the stone-throwers. */
function buildCrew(k: Kit, banner: number): void {
  const sailor = (at: V3, turn: number, hatColour: number): void => {
    k.group({ x: at[0], y: at[1], z: at[2], ry: turn }, () => {
      k.add(lathe([[0.03, 0], [0.024, 0.045], [0.027, 0.075], [0.012, 0.092]], 24, { ends: ["open", 0] }), (_x, y) => (Math.abs(y - 0.042) < 0.005 ? GOLD : banner), { crisp: true });
      line(k, [-0.024, 0.07, 0], [-0.028, 0.045, 0.014], 0.006, 0xe0ac7e, { sides: 12 });
      line(k, [0.024, 0.07, 0], [0.028, 0.045, 0.014], 0.006, 0xe0ac7e, { sides: 12 });
      k.add(shape.ball(0.022, 18), 0xe0ac7e, { y: 0.108, z: 0.003 });
      k.add(lathe([[0.028, 0.112], [0.02, 0.134]], 24, { ends: ["open", 0.008] }), hatColour, { shine: 0.45 });
    });
  };
  sailor([0.09, 0.2, 0.13], 0.6, 0x9aa4ae);
  sailor([-0.1, 0.2, -0.08], -0.4, 0xd9c49a);
  sailor([0.1, 0.44, -0.41], -0.2, GOLD);
  sailor([-0.08, 0.38, 0.35], 0.25, 0x9aa4ae);
}

function buildWarship(k: Kit, banner: number): void {
  buildFoam(k);
  k.part(HULL, [0, 0, 0], () => {
    buildHull(k, banner);
    buildCastles(k, banner);
    buildMastsAndSails(k, banner);
    buildCrew(k, banner);
  });
}

export const warship: Finished = {
  gait: WARSHIP,
  build: buildWarship,
  wide: true,
};
