// High-detail Town (docs/art/high-detail.md): timber-framed town hall with arched colonnade, dormer attic, twin chimneys,
// banners and steps; buttressed clock tower with corbel cornice, glowing louvered belfry, open-bezel clock dials with
// two hands, corner pinnacles and lucarne spire; nineteen Tudor-framed townhouses in two rings with 4-course roofs,
// bargeboards, rafter tails and shutters; four stocked market stalls around a plaza fountain, lanterns and 3-lobe trees.
import { type Kit, type ModelGeometry, type Paint, type Placed, shape } from "../kit";
import { cityModel } from "../places";
import { around, blend, block, boulder, crystal, drum, faces, gable, ground, HALF, type HouseLook, leafage, LIGHT, outward, panel, pitched, rnd, shade, still, stony, tiles, way, WOOD } from "../places/parts";
import { lathe, sheet, sweep, type V3 } from "../shapes";

export const limit = 8000;

export const low = (banner: number): ModelGeometry => cityModel("town", banner);

const THATCH = 0xd8b46a;
const COBBLE = 0xbcb2a0;
const PLASTER = 0xf4ebd6;
const BARK = 0x9e6e3e;
const IRON = 0x5c626b;
const GOLD_COLOUR = 0xf0bf4a;

/** A round timber pole from `a` to `b`. */
function pole(k: Kit, a: V3, b: V3, r: number, colour: Paint, sides = 4, side?: V3): void {
  const dx = Math.abs(b[0] - a[0]);
  const dz = Math.abs(b[2] - a[2]);
  const ref: V3 = side ?? (dx > dz ? [0, 0, 1] : [1, 0, 0]);
  k.add(sweep([{ at: a, w: r }, { at: b, w: r * 0.94 }], { sides, ends: ["open", "open"], side: ref }), colour);
}

/** Rippling banner flag on a timber pole with gold collar and finial. */
function bannerFlag(k: Kit, banner: number, h: number, at: Placed, w = 0.16, socket = false): void {
  k.group(at, () => {
    if (socket) k.add(lathe([[0.022, -0.005], [0.017, 0.018]], 7, { ends: ["open", 0] }), stony(0x9a9184, 0xc9c0b2, 0.02));
    k.add(drum(0.01, 0.0075, h, 7, true), WOOD);
    k.add(lathe([[0.011, 0], [0.013, 0.007], [0.009, 0.012]], 7, { ends: ["open", "open"] }), 0xd9ab3e, { y: h - 0.015, shine: 0.7 });
    k.add(crystal(0.013, 0.032, 5, 0.65), GOLD_COLOUR, { y: h - 0.004, shine: 0.75 });
    const cols = [0, 0.2, 0.4, 0.6, 0.8, 1];
    const row = (y: number, drop: number): V3[] =>
      cols.map((t) => [
        0.007 + t * w,
        y - t * w * 0.12 - drop * t + Math.sin(t * 6.2) * w * 0.032,
        Math.sin(t * 6.2) * w * 0.14 + Math.sin(t * 11) * w * 0.018,
      ]);
    const top = row(h, 0);
    const mid = row(h - w * 0.31, 0.002);
    const bot = row(h - w * 0.62, 0.004);
    const paintFront: Paint = (x) => shade(banner, 1.05 - Math.max(0, Math.sin(((x - 0.007) / w) * 6.2 + 0.5)) * 0.28);
    const paintBack: Paint = (x) => shade(banner, 0.85 + Math.max(0, Math.sin(((x - 0.007) / w) * 6.2 + 0.5)) * 0.22);
    k.add(sheet([top, mid, bot], 0), paintFront, { glow: true });
    k.add(sheet([[...top].reverse(), [...mid].reverse(), [...bot].reverse()], 0), paintBack, { glow: true });
  });
}

/** High-detail multi-story townhouse with stone plinth, full timber framing, 4-course roof, bargeboards, and shutters. */
function townHouse(k: Kit, at: Placed, { w = 0.14, d = 0.115, h = 0.08, roof, wall = PLASTER, rise = 0.09, chimney = false, floors = 1, timber = 0x7d5531 }: HouseLook): void {
  k.group(at, () => {
    k.add(block(w + 0.009, 0.01, d + 0.009), 0xa59d8f);
    k.add(block(w, h, d), (_x, y) => (y > h * 0.5 ? shade(wall, 1.04) : shade(wall, 0.92)));
    k.add(faces([1, -1].map((e): V3[] => { const f: V3[] = [[(e * w) / 2, h, d / 2], [(e * w) / 2, h, -d / 2], [(e * w) / 2, h + rise * 0.84, 0]]; return e > 0 ? f : f.reverse(); })), wall);

    // Timber framing on front, back, and sides + gable collar tie.
    for (const e of [1, -1]) {
      for (const x of [-0.47, 0.47]) k.add(panel(0.009, h), timber, { x: x * w, z: e * (d / 2 + 0.001), ry: e > 0 ? 0 : Math.PI });
      k.add(panel(w + 0.003, 0.007), timber, { y: h - 0.005, z: e * (d / 2 + 0.001), ry: e > 0 ? 0 : Math.PI });
      k.add(panel(w, 0.006), timber, { y: h * 0.52, z: e * (d / 2 + 0.001), ry: e > 0 ? 0 : Math.PI });
      k.add(panel(d, 0.007), timber, { x: e * (w / 2 + 0.001), y: h - 0.005, ry: e * HALF });
      k.add(panel(0.008, rise * 0.72), timber, { x: e * (w / 2 + 0.001), y: h, ry: e * HALF });
      k.add(panel(d * 0.52, 0.006), timber, { x: e * (w / 2 + 0.001), y: h + rise * 0.34, ry: e * HALF });
      for (const z of [-0.46, 0.46]) k.add(panel(0.009, h), timber, { x: e * (w / 2 + 0.001), z: z * d, ry: e * HALF });
    }

    // 4-course pitched roof with verges, continuous ridge cap, and exposed rafter tails on outer ring.
    const [rows, high, wide] = [4, rise * 1.12, d * 1.42];
    k.group({ y: h - rise * 0.12 }, () => {
      k.add(pitched(w * 1.18, high, wide, rows, true, 0.01), tiles(roof, high, rows, shade(timber, 1.22)), { crisp: true });
      k.add(gable(w * 1.21, 0.01, 0.018), shade(roof, 0.78), { y: high - 0.003 });
    });
    if (floors === 1) {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          k.add(block(0.0065, 0.0065, 0.014), shade(timber, 0.9), { x: (i - 1) * (w * 0.36), y: h - 0.009, z: s * (d * 0.56), rx: s * 0.4 });
        }
      }
    }

    if (chimney) {
      k.group({ x: w * 0.28, y: h + rise * 0.46, z: -d * 0.16 }, () => {
        k.add(block(0.022, 0.046, 0.024), 0xb39f8e);
        k.add(block(0.028, 0.008, 0.029), 0xd4c8b6, { y: 0.044 });
        k.add(block(0.012, 0.004, 0.012), 0x352d27, { y: 0.05 });
      });
    }

    // Stone doorstep, planked door, and framed mullioned windows with sills and shutters.
    k.add(block(0.032, 0.005, 0.013), 0xa9a294, { z: d / 2 + 0.005 });
    k.add(panel(0.026, 0.044), 0x6b4426, { z: d / 2 + 0.0016 });
    const win = (atWin: Placed, shutters: boolean): void => {
      k.group(atWin, () => {
        k.add(panel(0.022, 0.023), timber);
        k.add(panel(0.018, 0.019), LIGHT, { y: 0.002, z: 0.0006, glow: true });
        k.add(panel(0.018, 0.0025), timber, { y: 0.01, z: 0.0012 });
        k.add(panel(0.0025, 0.019), timber, { y: 0.002, z: 0.0012 });
        if (shutters) {
          for (const s of [-1, 1]) k.add(panel(0.007, 0.019), shade(roof, 0.9), { x: s * 0.014, y: 0.002, z: 0.0008, ry: -s * 0.2 });
        }
      });
    };
    for (let f = 0; f < floors; f++) {
      const y = 0.026 + f * 0.042;
      for (const x of f === 0 ? [-0.33, 0.33] : [-0.3, 0, 0.3]) win({ x: x * w, y, z: d / 2 + 0.0016 }, f === 0);
      if (f > 0) k.add(panel(w, 0.007), timber, { y: f * 0.042 + 0.015, z: d / 2 + 0.0008 });
    }
    win({ x: w * 0.2, y: h - 0.044, z: -d / 2 - 0.0016, ry: Math.PI }, false);
    for (const e of [1, -1]) win({ x: (e * w) / 2 + e * 0.0016, y: h - 0.044, ry: e * HALF }, false);
  });
}

/** Houses on a circle, matching ordinary `town` quarter layout and RNG seeds. */
function quarter(k: Kit, n: number, r: number, from: number, size: number, h: number, roof: number, seed: number, skip: (a: number) => boolean): void {
  around(n, 1, (x, z, a, i) => {
    if (skip(Math.atan2(z, x))) return;
    const t = (j: number): number => rnd(i, seed + j);
    const aside = i % 3 === 1;
    const [q, s] = [r * (0.95 + t(0) * 0.08), size * (0.9 + t(1) * 0.2)];
    const top = i % 4 === 2 ? [0xb0654a, THATCH, 0x8d8a92][i % 3]! : shade(roof, 0.86 + t(2) * 0.3);
    const high = h * [1, 0.78, 1.22, 0.9][(i * 3 + seed) % 4]!;
    townHouse(k, { x: x * q, z: z * q, ry: outward(a) + (t(3) - 0.5) * 0.4 + (aside ? HALF : 0) }, {
      w: (aside ? 0.118 : 0.142) * s,
      d: (aside ? 0.105 : 0.115) * s,
      h: high,
      rise: (aside ? 0.105 : 0.085) * s,
      roof: top,
      wall: [PLASTER, 0xe6d2aa, 0xf0dcc4, 0xe3e0d6][(i + seed) % 4]!,
      chimney: i % 3 === 0,
      floors: 1 + Math.floor((high - 0.053) / 0.042),
    });
  }, from);
}

/** Grand town hall with stone plinth, arched colonnade, dormer attic, twin chimneys, and buttressed clock tower. */
function townHall(k: Kit, banner: number, roof: number): void {
  // Stepped stone terrace + front steps.
  k.add(block(0.224, 0.015, 0.148), 0xc4bca8, { z: -0.05 });
  for (let i = 0; i < 3; i++) k.add(block(0.08 + i * 0.014, 0.005, 0.012), 0xd4ccbc, { y: (2 - i) * 0.0045, z: 0.025 + i * 0.009 });

  // Main timber-framed hall + stone ground pilasters + 4-course roof with front dormers and twin chimneys.
  k.add(block(0.2, 0.17, 0.12), (_x, y) => (y < 0.078 ? 0xd9d0bc : 0xf2e5c6), { z: -0.05 });
  for (const x of [-0.096, -0.036, 0.036, 0.096]) {
    k.add(block(0.012, 0.084, 0.126), 0xc6bea8, { x, z: -0.05 });
  }
  k.add(block(0.208, 0.009, 0.128), 0x7d5531, { y: 0.08, z: -0.05 });
  k.add(panel(0.032, 0.056), 0x6b4426, { y: 0.012, z: 0.0115 });
  k.group({ y: 0.165, z: -0.05 }, () => {
    k.add(pitched(0.224, 0.118, 0.162, 4, true, 0.012), tiles(roof, 0.118, 4, 0xe9dab8), { crisp: true });
    k.add(gable(0.228, 0.012, 0.022), shade(roof, 0.78), { y: 0.114 });
    // Twin roof dormers pulled out cleanly on the front slope.
    for (const s of [-1, 1]) {
      k.group({ x: s * 0.068, y: 0.032, z: 0.054 }, () => {
        k.add(block(0.03, 0.028, 0.034), 0xf0e2c2);
        k.add(pitched(0.036, 0.018, 0.04, 2, true, 0.006), tiles(roof, 0.018, 2, 0x7d5531), { y: 0.026, ry: HALF, crisp: true });
        k.add(panel(0.016, 0.016), LIGHT, { y: 0.006, z: 0.0175, glow: true });
      });
    }
  });
  for (const s of [-1, 1]) {
    k.group({ x: s * 0.075, y: 0.22, z: -0.085 }, () => {
      k.add(block(0.024, 0.06, 0.024), 0xb8a694);
      k.add(block(0.03, 0.009, 0.03), 0xd4c8b6, { y: 0.056 });
    });
  }
  for (const x of [-0.075, 0.075]) {
    k.add(block(0.028, 0.055, 0.005), 0x7d5531, { x, y: 0.098, z: 0.0105 });
    k.add(panel(0.022, 0.048), LIGHT, { x, y: 0.101, z: 0.0135, glow: true });
    k.add(panel(0.022, 0.003), 0x7d5531, { x, y: 0.125, z: 0.014 });
    k.group({ x: x * 0.6, y: 0.055, z: 0.012 }, () => {
      k.add(block(0.032, 0.005, 0.005), GOLD_COLOUR, { y: 0.093, shine: 0.6 });
      k.add(faces([[[-0.013, 0.092, 0], [0.013, 0.092, 0], [0.013, 0.016, 0], [0, 0, 0], [-0.013, 0.016, 0]]]), banner, { glow: true });
    });
  }

  // Tall buttressed clock tower with cornices, glowing louvered belfry, open-bezel clock dials, pinnacles & steeple.
  k.group({ z: -0.05 }, () => {
    k.add(block(0.09, 0.52, 0.09), (_x, y) => blend(0xb9b2a4, 0xe8e2d4, y / 0.4));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        k.add(block(0.015, 0.51, 0.015), 0xd8d0c0, { x: sx * 0.041, z: sz * 0.041 });
        k.add(crystal(0.009, 0.056, 4, 0.55), 0xece6d8, { x: sx * 0.048, y: 0.52, z: sz * 0.048 });
      }
    }
    for (const [y, w] of [[0.37, 0.104], [0.51, 0.116]] as const) k.add(block(w, 0.02, w), 0xeee8da, { y });
    // Glowing louvered belfry openings below the clock tier.
    for (let i = 0; i < 4; i++) {
      k.group({ ry: i * HALF }, () => {
        k.add(block(0.032, 0.054, 0.005), 0xdfd8c8, { y: 0.305, z: 0.045 });
        k.add(panel(0.024, 0.046), LIGHT, { y: 0.309, z: 0.048, glow: true });
        for (const ly of [0.317, 0.329, 0.341]) k.add(panel(0.022, 0.004), 0x6f5538, { y: ly, z: 0.0488 });
      });
    }
    // Clock dials on all 4 sides: open gold bezel ring + glowing ivory face + two hands + central pin.
    for (let i = 0; i < 4; i++) {
      k.group({ ry: i * HALF }, () => {
        k.add(lathe([[0.036, 0], [0.036, 0.0025], [0.0285, 0.0035]], 12, { ends: ["open", "open"] }), GOLD_COLOUR, { y: 0.445, z: 0.0455, rx: HALF, shine: 0.65 });
        k.add(lathe([[0.028, 0], [0.028, 0.002]], 12, { ends: ["open", 0] }), 0xfff0b8, { y: 0.445, z: 0.046, rx: HALF, glow: true });
        k.add(panel(0.004, 0.021), 0x3f2c1b, { y: 0.445, z: 0.0486, rz: 0.55 });
        k.add(panel(0.003, 0.015), 0x3f2c1b, { y: 0.445, z: 0.0488, rz: -1.1 });
        k.add(shape.gem(0.003), GOLD_COLOUR, { y: 0.445, z: 0.0492, shine: 0.7 });
      });
    }
    // Flared shingled steeple with 4 dormer lucarnes.
    k.add(lathe([[0.082, 0], [0.054, 0.045]], 4, { ends: ["open", 0.18], turn: Math.PI / 4 }), (_x, py) => blend(shade(roof, 0.9), shade(roof, 1.24), py / 0.22), { y: 0.528, facet: true });
    for (let i = 0; i < 4; i++) {
      k.group({ ry: i * HALF }, () => k.add(gable(0.018, 0.024, 0.024), shade(roof, 0.88), { y: 0.578, z: 0.036, ry: HALF }));
    }
  });
}

/** Market stall with timber corner posts, striped awning, wooden counter, and stocked goods. */
function marketStall(k: Kit, x: number, z: number, colour: number, turn: number, i: number): void {
  k.group({ x, z, ry: turn }, () => {
    for (let p = 0; p < 4; p++) k.add(gable(0.022, 0.028, 0.072), p % 2 ? 0xfff6e4 : colour, { x: (p - 1.5) * 0.022, y: 0.052 });
    k.add(block(0.076, 0.028, 0.046), WOOD);
    for (const sx of [-0.036, 0.036]) {
      for (const sz of [-0.02, 0.02]) pole(k, [sx, 0.026, sz], [sx, 0.054, sz], 0.0026, shade(WOOD, 0.82), 4);
    }
    k.add(block(0.02, 0.01, 0.018), 0xc49456, { x: -0.018, y: 0.028, z: 0.004 });
    k.add(shape.gem(0.006), i % 2 ? 0xe05242 : 0xf2c94c, { x: -0.018, y: 0.04, z: 0.004 });
    k.add(lathe([[0.009, 0], [0.011, 0.014]], 7, { ends: ["open", 0] }), 0xa46e3c, { x: 0.018, y: 0.028 });
  });
}

/** Branching garden tree with 3-lobe foliage crown and optional stone planter ring. */
function townTree(k: Kit, x: number, z: number, h: number, green: number, seed: number, planter = false): void {
  const r = h * 0.34;
  k.group({ x, z, ry: x * 40 }, () => {
    if (planter) k.add(lathe([[0.026, -0.004], [0.026, 0.012], [0.018, 0.012]], 8, { ends: ["open", 0] }), 0xc8c0b0);
    k.add(lathe([[0.014, -0.004], [0.009, h * 0.34], [0.007, h * 0.5]], 6, { ends: ["open", "open"] }), BARK);
    pole(k, [0, h * 0.36, 0], [r * 0.4, h * 0.58, r * 0.2], 0.0042, BARK, 4);
    pole(k, [0, h * 0.38, 0], [-r * 0.36, h * 0.58, -r * 0.18], 0.004, BARK, 4);
    k.add(leafage(r, 8, 3, seed, 0.22), (_x, y) => blend(shade(green, 0.74), shade(green, 1.3), (y / r + 0.5) * 0.8), { y: h * 0.62, s: [1.05, 0.94, 0.96] });
    k.add(leafage(r * 0.72, 7, 2, seed + 5, 0.24), (_x, y) => blend(shade(green, 0.78), shade(green, 1.32), (y / r + 0.5) * 0.85), { x: r * 0.38, y: h * 0.54, z: r * 0.2 });
    k.add(leafage(r * 0.64, 6, 2, seed + 11, 0.24), (_x, y) => blend(shade(green, 0.76), shade(green, 1.28), (y / r + 0.5) * 0.82), { x: -r * 0.32, y: h * 0.56, z: -r * 0.18 });
  });
}

function buildHighTown(k: Kit, banner: number): void {
  const roof = shade(banner, 0.95);
  k.group({ s: 0.94 }, () => {
    ground(k, 0.47, COBBLE, { sides: 36, seed: 36, wild: 0.012 });
    k.group({ y: 0.028 }, () => {
      way(k, [[0, 0.46], [0.005, 0.4], [0.01, 0.34], [0.005, 0.28], [0, 0.22], [0, 0.06]], 0.1, 0xd6cab2);
      k.add(lathe([[0.135, 0.001], [0.132, 0.005]], 18, { ends: ["open", 0] }), 0xcfc4ac, { z: 0.15 });
      for (const [x, z, r, s] of [[0.038, 0.39, 0.011, 1], [-0.035, 0.32, 0.011, 2], [0.04, 0.25, 0.01, 3]] as const) {
        k.add(boulder(r, s + 30, 0, { sunk: 0.45, size: [1.2, 0.45, 0.9] }), stony(0xa09686, 0xc9c0b0, r), { x, y: 0.005, z, ry: s });
      }

      const gate = (half: number) => (a: number): boolean => Math.abs(a - HALF) < half;
      quarter(k, 13, 0.385, HALF, 1, 0.108, roof, 37, gate(0.3));
      quarter(k, 7, 0.23, HALF + 0.45, 0.95, 0.13, roof, 41, gate(0.35));

      townHall(k, banner, roof);

      // Stone market plaza fountain between the four stalls.
      k.group({ z: 0.165 }, () => {
        k.add(lathe([[0.034, -0.004], [0.035, 0.022], [0.026, 0.022], [0.024, 0.014]], 10, { ends: ["open", 0] }), (_x, y) => (y < 0.015 ? 0x4f8cb2 : 0xd4ccbc));
        k.add(lathe([[0.008, 0.014], [0.006, 0.052]], 6, { ends: ["open", 0.016] }), 0xe0d8c6);
      });

      const stalls: readonly (readonly [number, number, number, number])[] = [
        [0.095, 0.125, banner, 0.2],
        [-0.095, 0.115, 0xf4ecd8, -0.2],
        [0.075, 0.215, 0xf4ecd8, -0.1],
        [-0.085, 0.21, banner, 0.15],
      ];
      stalls.forEach(([x, z, c, t], i) => marketStall(k, x, z, c, t, i));

      // Iron street lanterns and entrance stone bollards along the main avenue.
      for (const s of [-1, 1]) {
        pole(k, [s * 0.06, 0, 0.31], [s * 0.06, 0.068, 0.31], 0.0032, IRON, 4);
        k.add(shape.gem(0.006), LIGHT, { x: s * 0.06, y: 0.07, z: 0.31, glow: true });
        k.add(lathe([[0.012, -0.004], [0.01, 0.026]], 7, { ends: ["open", 0.006] }), 0xd4ccbc, { x: s * 0.054, z: 0.445 });
      }

      for (const [i, [tx, tz, h]] of ([[0.16, 0.12, 0.13], [-0.155, 0.13, 0.14], [0.14, -0.14, 0.14], [-0.15, -0.13, 0.13]] as const).entries()) {
        townTree(k, tx, tz, h, 0x5f9c40, 41 + i * 7);
      }
      for (const [i, [tx, tz]] of ([[0.13, 0.43], [-0.135, 0.43]] as const).entries()) {
        townTree(k, tx, tz, 0.12, 0x558f3a, 71 + i * 9, true);
      }
    });
    bannerFlag(k, banner, 0.88, { z: -0.05 }, 0.18, false);
    for (const s of [-1, 1]) bannerFlag(k, banner, 0.3, { x: s * 0.075, z: 0.42 }, 0.12, true);
  });
}

export const high = (banner: number): ModelGeometry => still((k) => buildHighTown(k, banner));
