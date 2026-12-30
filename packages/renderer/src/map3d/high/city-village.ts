// High-detail Village (docs/art/high-detail.md): buttressed stone church with stepped terrace, carved portal,
// rose tracery window, glowing louvered belfry, corner pinnacles and lucarne steeple; ten-sided windmill with
// timber gallery, tailpole and lattice sails; seven Tudor-braced houses with ridge caps, rafter tails and shutters;
// stone windlass well with trough, market stall, wheat and cabbage fields, fence, 3-lobe orchard trees and banner.
import { type Kit, type ModelGeometry, type Paint, type Placed, shape } from "../kit";
import { cityModel } from "../places";
import { around, blend, block, boulder, crystal, drum, faces, gable, ground, HALF, type HouseLook, leafage, LIGHT, outward, panel, pitched, rnd, shade, still, stony, TAU, tiles, way, WOOD } from "../places/parts";
import { lathe, sheet, sweep, type V3 } from "../shapes";

export const limit = 8000;

export const low = (banner: number): ModelGeometry => cityModel("village", banner);

const THATCH = 0xd8b46a;
const MEADOW = 0x9aa85c;
const PATH = 0xd2bc8a;
const PLASTER = 0xf4ebd6;
const BARK = 0x9e6e3e;
const IRON = 0x5c626b;
const ROPE = 0xd4b680;
const GOLD_COLOUR = 0xf0bf4a;

/** A round timber pole from `a` to `b`. */
function pole(k: Kit, a: V3, b: V3, r: number, colour: Paint, sides = 4, side?: V3): void {
  const dx = Math.abs(b[0] - a[0]);
  const dz = Math.abs(b[2] - a[2]);
  const ref: V3 = side ?? (dx > dz ? [0, 0, 1] : [1, 0, 0]);
  k.add(sweep([{ at: a, w: r }, { at: b, w: r * 0.94 }], { sides, ends: ["open", "open"], side: ref }), colour);
}

/** Rippling banner flag on a stone-socketed pole with gold finial. */
function bannerFlag(k: Kit, banner: number, h: number, at: Placed, w = 0.17): void {
  k.group(at, () => {
    k.add(lathe([[0.024, -0.005], [0.018, 0.02]], 8, { ends: ["open", 0] }), stony(0x9a9184, 0xc9c0b2, 0.024));
    k.add(drum(0.011, 0.008, h, 8, true), WOOD);
    k.add(lathe([[0.012, 0], [0.014, 0.008], [0.01, 0.014]], 8, { ends: ["open", "open"] }), 0xd9ab3e, { y: h - 0.016, shine: 0.7 });
    k.add(crystal(0.014, 0.036, 5, 0.65), GOLD_COLOUR, { y: h - 0.004, shine: 0.75 });
    const cols = [0, 0.18, 0.36, 0.56, 0.78, 1];
    const row = (y: number, drop: number): V3[] =>
      cols.map((t) => [
        0.008 + t * w,
        y - t * w * 0.12 - drop * t + Math.sin(t * 6.2) * w * 0.032,
        Math.sin(t * 6.2) * w * 0.14 + Math.sin(t * 11) * w * 0.018,
      ]);
    const top = row(h, 0);
    const mid = row(h - w * 0.31, 0.002);
    const bot = row(h - w * 0.62, 0.004);
    const paintFront: Paint = (x) => shade(banner, 1.05 - Math.max(0, Math.sin(((x - 0.008) / w) * 6.2 + 0.5)) * 0.28);
    const paintBack: Paint = (x) => shade(banner, 0.85 + Math.max(0, Math.sin(((x - 0.008) / w) * 6.2 + 0.5)) * 0.22);
    k.add(sheet([top, mid, bot], 0), paintFront, { glow: true });
    k.add(sheet([[...top].reverse(), [...mid].reverse(), [...bot].reverse()], 0), paintBack, { glow: true });
  });
}

/** High-detail village half-timbered house with Tudor bracing, continuous ridge cap, rafter tails, and shutters. */
function villageHouse(k: Kit, at: Placed, { w = 0.14, d = 0.115, h = 0.08, roof, wall = PLASTER, rise = 0.09, chimney = false, timber = 0x7d5531 }: HouseLook): void {
  k.group(at, () => {
    k.add(block(w + 0.01, 0.012, d + 0.01), 0xa59d8f);
    k.add(block(w, h, d), (_x, y) => (y > h * 0.5 ? shade(wall, 1.04) : shade(wall, 0.92)));
    k.add(faces([1, -1].map((e): V3[] => { const f: V3[] = [[(e * w) / 2, h, d / 2], [(e * w) / 2, h, -d / 2], [(e * w) / 2, h + rise * 0.84, 0]]; return e > 0 ? f : f.reverse(); })), wall);

    // Timber framing on all 4 sides: corner posts, plates, mid-rail, Tudor corner braces, and gable king-post.
    const beamY = h * 0.54;
    for (const e of [1, -1]) {
      for (const x of [-0.47, 0.47]) k.add(panel(0.01, h), timber, { x: x * w, z: e * (d / 2 + 0.0011), ry: e > 0 ? 0 : Math.PI });
      k.add(panel(w + 0.003, 0.008), timber, { y: h - 0.006, z: e * (d / 2 + 0.0011), ry: e > 0 ? 0 : Math.PI });
      k.add(panel(w, 0.006), timber, { y: beamY, z: e * (d / 2 + 0.0011), ry: e > 0 ? 0 : Math.PI });
      for (const s of [-1, 1]) {
        pole(k, [s * w * 0.47, beamY + 0.002, e * (d / 2 + 0.0014)], [s * w * 0.31, h - 0.005, e * (d / 2 + 0.0014)], 0.0028, timber, 4, [0, 0, 1]);
      }
      k.add(panel(d, 0.008), timber, { x: e * (w / 2 + 0.0011), y: h - 0.006, ry: e * HALF });
      k.add(panel(0.009, rise * 0.74), timber, { x: e * (w / 2 + 0.0011), y: h, ry: e * HALF });
      for (const z of [-0.46, 0.46]) k.add(panel(0.01, h), timber, { x: e * (w / 2 + 0.0011), z: z * d, ry: e * HALF });
    }

    // 4-course pitched roof with continuous ridge cap, flush bargeboards, and exposed rafter tails.
    const [rows, high, wide] = [4, rise * 1.12, d * 1.42];
    k.group({ y: h - rise * 0.12 }, () => {
      k.add(pitched(w * 1.2, high, wide, rows, true, 0.011), tiles(roof, high, rows, shade(timber, 1.22)), { crisp: true });
      k.add(gable(w * 1.23, 0.011, 0.02), shade(roof, 0.78), { y: high - 0.003 });
      for (const e of [-1, 1]) {
        for (const s of [-1, 1]) {
          pole(k, [e * (w * 0.605), -0.006, s * (wide * 0.5)], [e * (w * 0.605), high + 0.001, 0], 0.0035, shade(timber, 0.95), 4, [1, 0, 0]);
        }
      }
    });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        k.add(block(0.007, 0.007, 0.016), shade(timber, 0.9), { x: ((i / 3) - 0.5) * (w * 0.94), y: h - 0.01, z: s * (d * 0.56), rx: s * 0.4 });
      }
    }

    if (chimney) {
      k.group({ x: w * 0.28, y: h + rise * 0.45, z: -d * 0.16 }, () => {
        k.add(block(0.026, 0.028, 0.026), stony(0xa89686, 0xc9bdae, 0.03));
        k.add(block(0.022, 0.022, 0.022), stony(0xb0a090, 0xd0c5b5, 0.03), { y: 0.026 });
        k.add(block(0.029, 0.008, 0.029), 0xd4c8b6, { y: 0.046 });
        k.add(block(0.013, 0.004, 0.013), 0x352d27, { y: 0.053 });
      });
    }

    // Threshold step, planked door with iron hinges, and framed mullioned windows with sills and shutters.
    k.add(block(0.034, 0.006, 0.015), 0xa9a294, { z: d / 2 + 0.006 });
    k.add(panel(0.027, 0.046), (px) => shade(0x6b4426, Math.floor((px + 0.02) / 0.008) % 2 ? 0.94 : 1.08), { z: d / 2 + 0.0018, crisp: true });
    for (const y of [0.014, 0.034]) k.add(panel(0.016, 0.003), IRON, { x: -0.004, y, z: d / 2 + 0.0024, shine: 0.5 });

    const win = (atWin: Placed, shutters: boolean): void => {
      k.group(atWin, () => {
        k.add(block(0.023, 0.024, 0.004), timber);
        k.add(panel(0.018, 0.019), LIGHT, { y: 0.0025, z: 0.0025, glow: true });
        k.add(panel(0.018, 0.0028), timber, { y: 0.011, z: 0.003 });
        k.add(panel(0.0028, 0.019), timber, { y: 0.0025, z: 0.003 });
        k.add(block(0.026, 0.004, 0.007), shade(timber, 0.86), { z: 0.002 });
        if (shutters) {
          for (const s of [-1, 1]) k.add(block(0.008, 0.019, 0.0035), shade(roof, 0.9), { x: s * 0.015, y: 0.002, z: 0.0018, ry: -s * 0.22 });
        }
      });
    };
    for (const x of [-0.33, 0.33]) win({ x: x * w, y: 0.026, z: d / 2 + 0.0018 }, true);
    win({ x: w * 0.2, y: h - 0.044, z: -d / 2 - 0.0018, ry: Math.PI }, false);
    for (const e of [1, -1]) win({ x: (e * w) / 2 + e * 0.0018, y: h - 0.044, ry: e * HALF }, false);
  });
}

/** Village stone church with stepped terrace, gable portal, rose tracery window, glowing belfry, pinnacles, and steeple. */
function church(k: Kit, roof: number): void {
  const stoneWall: Paint = (_x, y) => blend(0xe2d7c0, 0xfcf5e6, y / 0.14);
  // Stepped stone terrace + front stairs + lantern posts.
  k.add(block(0.144, 0.014, 0.26), 0xb8b0a0, { z: -0.015 });
  for (let i = 0; i < 3; i++) k.add(block(0.068 + i * 0.012, 0.005, 0.014), 0xcac2b2, { y: (2 - i) * 0.0045, z: 0.118 + i * 0.01 });
  for (const s of [-1, 1]) {
    pole(k, [s * 0.056, 0.014, 0.11], [s * 0.056, 0.058, 0.11], 0.0035, IRON, 4);
    k.add(shape.gem(0.006), LIGHT, { x: s * 0.056, y: 0.06, z: 0.11, glow: true });
  }

  // Nave body + plinth + side buttresses with sloped caps + stained-glass windows + continuous roof ridge.
  k.add(block(0.118, 0.018, 0.196), 0xc9bfa9, { y: 0.012, z: 0.02 });
  k.add(block(0.11, 0.11, 0.19), stoneWall, { z: 0.02 });
  k.group({ y: 0.105, z: 0.02, ry: HALF }, () => {
    k.add(pitched(0.208, 0.108, 0.16, 4, false, 0.01), tiles(roof, 0.108, 4, 0xf1e8d2), { crisp: true });
    k.add(gable(0.212, 0.012, 0.022), shade(roof, 0.78), { y: 0.104 });
  });
  for (const s of [-1, 1]) {
    for (const z of [-0.03, 0.025, 0.08]) {
      k.add(block(0.004, 0.05, 0.022), 0x8a7d6d, { x: s * 0.0555, y: 0.034, z });
      k.add(panel(0.017, 0.045), LIGHT, { x: s * 0.058, y: 0.036, z, ry: s * HALF, glow: true });
      k.add(panel(0.0025, 0.045), 0x73685c, { x: s * 0.0585, y: 0.036, z, ry: s * HALF });
    }
    for (const z of [-0.002, 0.053]) {
      k.add(block(0.02, 0.088, 0.016), 0xdfd4bd, { x: s * 0.059, z });
      k.add(gable(0.02, 0.014, 0.016), 0xebe1cc, { x: s * 0.059, y: 0.088 });
    }
  }

  // Carved front stone gable portal + double oak doors + rose window with stone tracery.
  k.add(block(0.052, 0.068, 0.018), 0xd8ceba, { z: 0.114 });
  k.add(gable(0.056, 0.024, 0.024), shade(roof, 0.85), { y: 0.068, z: 0.114, ry: HALF });
  k.add(panel(0.036, 0.06), (px) => (Math.abs(px) < 0.002 ? 0x3b2414 : 0x6b4426), { z: 0.1235, crisp: true });
  for (const y of [0.02, 0.046]) k.add(panel(0.03, 0.004), IRON, { y, z: 0.124, shine: 0.5 });
  k.group({ y: 0.138, z: 0.122 }, () => {
    k.add(shape.ring(0.019, 0.0035), 0xd8ceba);
    k.add(lathe([[0.017, -0.001], [0.017, 0.001]], 10, { ends: [0, 0] }), 0x9fd8ff, { rx: HALF, glow: true });
    for (let i = 0; i < 4; i++) k.add(panel(0.0025, 0.034), 0xcac0ac, { y: -0.017, z: 0.0015, rz: (i * Math.PI) / 4 });
  });

  // 3-tier stone bell tower with pilasters, glowing louvered belfry, corner pinnacles outside spire, and flared steeple.
  k.group({ z: -0.1 }, () => {
    k.add(block(0.084, 0.26, 0.084), (_x, y) => blend(0xe2d7c0, 0xfcf5e6, y / 0.2));
    for (const [y, w] of [[0.145, 0.092], [0.248, 0.106]] as const) k.add(block(w, 0.012, w), 0xd9ceb8, { y });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        k.add(block(0.014, 0.252, 0.014), 0xd8cdba, { x: sx * 0.038, z: sz * 0.038 });
        k.add(crystal(0.007, 0.044, 4, 0.55), 0xebe1cc, { x: sx * 0.048, y: 0.26, z: sz * 0.048 });
      }
    }
    // Glowing belfry lancets with wooden louver slats on all 4 faces.
    for (let i = 0; i < 4; i++) {
      k.group({ ry: i * HALF }, () => {
        k.add(block(0.028, 0.046, 0.005), 0xdfd4bd, { y: 0.178, z: 0.0415 });
        k.add(panel(0.02, 0.038), LIGHT, { y: 0.181, z: 0.0445, glow: true });
        for (const ly of [0.188, 0.198, 0.208]) k.add(panel(0.018, 0.0036), 0x6f5538, { y: ly, z: 0.0452 });
      });
    }
    // Sleek flared 4-sided steeple matching low's outline + small dormer lucarnes + golden cross.
    k.add(lathe([[0.072, 0], [0.047, 0.04]], 4, { ends: ["open", 0.16], turn: Math.PI / 4 }), (_x, py) => blend(shade(roof, 0.9), shade(roof, 1.24), py / 0.2), { y: 0.26, facet: true });
    for (let i = 0; i < 4; i++) {
      k.group({ ry: i * HALF }, () => k.add(gable(0.016, 0.02, 0.022), shade(roof, 0.88), { y: 0.305, z: 0.032, ry: HALF }));
    }
    k.add(crystal(0.011, 0.045, 4, 0.5), GOLD_COLOUR, { y: 0.455, shine: 0.65 });
    k.add(block(0.022, 0.005, 0.005), GOLD_COLOUR, { y: 0.482, shine: 0.65 });
  });
}

/** Ten-sided stone-plinthed windmill with timber gallery deck, tailpole, cap, and 4 lattice-framed canvas sails. */
function highWindmill(k: Kit, x: number, z: number, turn: number, roof: number): void {
  k.group({ x, z, ry: turn }, () => {
    k.add(lathe([[0.064, -0.005], [0.06, 0.026]], 10, { ends: ["open", 0] }), stony(0x9a9286, 0xc9c1b2, 0.04));
    k.add(lathe([[0.054, 0.024], [0.046, 0.1], [0.038, 0.2]], 10, { ends: ["open", 0] }), (_x, y) => blend(0xd8cdb8, 0xfaf3e2, y / 0.13));
    // Timber miller's gallery collar & posts around mid-height.
    k.add(lathe([[0.058, 0], [0.058, 0.006]], 10, { ends: [0, 0] }), WOOD, { y: 0.092 });
    around(8, 0.055, (px, pz) => k.add(block(0.003, 0.016, 0.003), shade(WOOD, 0.9), { x: px, y: 0.098, z: pz }));
    k.add(lathe([[0.058, 0], [0.058, 0.003]], 10, { ends: ["open", "open"] }), shade(WOOD, 1.1), { y: 0.112 });

    k.add(lathe([[0.052, 0], [0.044, 0.032]], 10, { ends: [0, 0.032] }), (_x, y) => shade(roof, y > 0.02 ? 1.12 : 0.9), { y: 0.198 });
    k.add(crystal(0.006, 0.02, 4, 0.5), GOLD_COLOUR, { y: 0.258, shine: 0.65 });
    pole(k, [0, 0.205, -0.034], [0, 0.045, -0.092], 0.0038, WOOD, 4);
    k.add(block(0.034, 0.052, 0.006), 0xb8b0a0, { z: 0.054, rx: -0.09 });
    k.add(panel(0.024, 0.044), 0x6b4426, { z: 0.058, rx: -0.09 });
    k.add(block(0.022, 0.026, 0.005), 0x7d5531, { y: 0.122, z: 0.046, rx: -0.09 });
    k.add(panel(0.016, 0.02), LIGHT, { y: 0.125, z: 0.049, rx: -0.09, glow: true });
    k.add(sweep([{ at: [0, 0.212, 0.028], w: 0.0095 }, { at: [0, 0.216, 0.068], w: 0.0085 }], { sides: 7 }), 0x7d5531);
    k.add(lathe([[0.012, 0], [0.01, 0.008]], 8, { ends: [0, 0] }), IRON, { y: 0.216, z: 0.064, rx: HALF, shine: 0.5 });
    // The sails are a part of their own: on the start screen they turn.
    k.part("wheel", [0, 0.216, 0.06], () => {
      for (let i = 0; i < 4; i++) {
        k.group({ y: 0.216, z: 0.06, rz: i * HALF + 0.5 }, () => {
          k.add(block(0.006, 0.138, 0.005), 0x7d5531);
          for (let r = 0; r < 5; r++) {
            const ry = 0.034 + r * 0.024;
            pole(k, [0, ry, 0.002], [0.035, ry, 0.008], 0.0018, 0x8f663e, 4);
          }
          k.add(sheet([[[0.003, 0.132, 0.002], [0.034, 0.132, 0.009]], [[0.003, 0.032, 0.002], [0.034, 0.032, 0.009]]].map((row) => [...row].reverse() as unknown as V3[]), 0.0035), 0xfaf4e4);
        });
      }
    });
    for (const [sx, sz] of [[-0.032, 0.056], [-0.046, 0.042]] as const) k.add(shape.rock(0.012, 1), 0xe6d2a4, { x: sx, y: 0.01, z: sz, s: [1, 0.7, 1.2] });
  });
}

/** Stone windlass well with coping stones, water trough, rope drum, bucket, and shingled gable roof. */
function highWell(k: Kit, x: number, z: number, roof: number): void {
  k.group({ x, z, ry: 0.4 }, () => {
    k.add(lathe([[0.035, -0.005], [0.036, 0.035], [0.025, 0.035], [0.023, 0.02]], 10, { ends: ["open", 0] }), (_x, y) => (y < 0.022 ? 0x4b748e : blend(0x9a9286, 0xc9c1b2, y / 0.038)));
    around(8, 0.032, (cx, cz, ca, i) => k.add(block(0.018, 0.007, 0.012), shade(0xd4ccbc, i % 2 ? 0.96 : 1.05), { x: cx, y: 0.035, z: cz, ry: -ca }));
    for (const s of [-1, 1]) k.add(block(0.0085, 0.088, 0.0085), WOOD, { x: s * 0.031 });
    k.add(sweep([{ at: [-0.032, 0.062, 0], w: 0.0045 }, { at: [0.032, 0.062, 0], w: 0.0045 }], { sides: 6, side: [0, 0, 1] }), WOOD);
    k.add(sweep([{ at: [-0.011, 0.062, 0], w: 0.0068 }, { at: [0.011, 0.062, 0], w: 0.0068 }], { sides: 6, side: [0, 0, 1] }), ROPE);
    pole(k, [0, 0.062, 0], [0, 0.043, 0], 0.0016, ROPE, 4);
    k.add(lathe([[0.006, 0], [0.008, 0.011]], 6, { ends: [0, "open"] }), 0x8a5b32, { y: 0.032 });
    k.add(pitched(0.09, 0.036, 0.076, 2, true, 0.007), tiles(roof, 0.036, 2, WOOD), { y: 0.08, crisp: true });
    k.group({ x: 0.044, z: 0.016, ry: 0.45 }, () => {
      k.add(block(0.03, 0.013, 0.015), WOOD);
      k.add(panel(0.024, 0.011), 0x4b748e, { y: 0.0135, rx: -HALF });
    });
  });
}

/** Plowed crop field with furrowed rows, wheat sheaves or bordered cabbages. */
function highField(k: Kit, x: number, z: number, w: number, d: number, turn: number, crop: number, wheat: boolean): void {
  k.group({ x, z, ry: turn }, () => {
    k.add(faces([[[-w / 2, 0.007, d / 2], [w / 2, 0.007, d / 2], [w / 2, 0.007, -d / 2], [-w / 2, 0.007, -d / 2]]]), 0x8c6d42);
    const n = Math.round(w / 0.028);
    for (let i = 0; i < n; i++) {
      const rx = ((i + 0.5) / n - 0.5) * w;
      if (wheat) {
        k.add(gable(d * (0.9 + rnd(i, 7) * 0.08), 0.03, 0.022), (_x, y) => (y > 0.012 ? shade(crop, i % 2 ? 1.12 : 0.98) : shade(crop, 0.72)), { x: rx, y: 0.006, ry: HALF });
      } else {
        k.add(gable(d * 0.88, 0.014, 0.02), 0x7c5e38, { x: rx, y: 0.006, ry: HALF });
        for (let j = 0; j < 3; j++) {
          k.add(leafage(0.011, 5, 2, i * 7 + j, 0.25), (_px, py) => shade(crop, py > 0 ? 1.2 : 0.82), { x: rx, y: 0.014, z: ((j + 0.5) / 3 - 0.5) * (d * 0.74) });
        }
      }
    }
    if (wheat) {
      for (const [sx, sz] of [[w * 0.24, d * 0.2], [-w * 0.2, -d * 0.16]] as const) {
        k.add(lathe([[0.011, 0], [0.005, 0.018], [0.01, 0.034]], 6, { ends: ["open", 0.005] }), (_x, y) => (Math.abs(y - 0.018) < 0.004 ? ROPE : 0xeac456), { x: sx, y: 0.007, z: sz });
      }
    } else {
      for (const e of [-1, 1]) {
        pole(k, [-w / 2, 0.011, e * (d / 2)], [w / 2, 0.011, e * (d / 2)], 0.003, 0x8f6b40, 4);
        pole(k, [e * (w / 2), 0.011, -d / 2], [e * (w / 2), 0.011, d / 2], 0.003, 0x8f6b40, 4);
      }
    }
  });
}

/** Post-and-two-rail wooden fence along points. */
function highFence(k: Kit, points: readonly (readonly [number, number])[]): void {
  points.forEach(([x, z], i) => {
    k.add(drum(0.0065, 0.0055, 0.04, 5), 0xb08a5a, { x, z });
    const next = points[i + 1];
    if (!next) return;
    for (const h of [0.015, 0.029]) {
      pole(k, [x, h, z], [next[0], h, next[1]], 0.0036, shade(0xb08a5a, h > 0.02 ? 1.14 : 0.94), 4);
    }
  });
}

/** Branching garden tree with 3-lobe foliage crown and orchard fruit. */
function orchardTree(k: Kit, x: number, z: number, h: number, green: number, seed: number): void {
  const r = h * 0.35;
  k.group({ x, z, ry: x * 40 }, () => {
    k.add(lathe([[0.016, -0.004], [0.01, h * 0.32], [0.007, h * 0.5]], 7, { ends: ["open", "open"] }), BARK);
    pole(k, [0, h * 0.36, 0], [r * 0.44, h * 0.58, r * 0.22], 0.0045, BARK, 4);
    pole(k, [0, h * 0.38, 0], [-r * 0.4, h * 0.58, -r * 0.2], 0.0045, BARK, 4);
    k.add(leafage(r, 8, 3, seed, 0.22), (_x, y) => blend(shade(green, 0.74), shade(green, 1.3), (y / r + 0.5) * 0.8), { y: h * 0.64, s: [1.05, 0.92, 0.96] });
    k.add(leafage(r * 0.72, 7, 2, seed + 5, 0.24), (_x, y) => blend(shade(green, 0.78), shade(green, 1.32), (y / r + 0.5) * 0.85), { x: r * 0.42, y: h * 0.54, z: r * 0.22 });
    k.add(leafage(r * 0.66, 6, 2, seed + 11, 0.24), (_x, y) => blend(shade(green, 0.76), shade(green, 1.28), (y / r + 0.5) * 0.82), { x: -r * 0.34, y: h * 0.58, z: -r * 0.2 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.28 + seed;
      k.add(shape.gem(0.0048), 0xe65242, { x: Math.cos(a) * r * 0.72, y: h * 0.62 + (i % 2) * 0.014, z: Math.sin(a) * r * 0.72 });
    }
  });
}

export function buildHighVillage(k: Kit, banner: number): void {
  const roof = shade(banner, 0.95);
  k.group({ s: 0.93 }, () => {
    ground(k, 0.435, MEADOW, { sides: 36, seed: 34, wild: 0.035 });
    k.group({ y: 0.028 }, () => {
      way(k, [[0.02, 0.43], [0.01, 0.36], [0.0, 0.3], [0.005, 0.25], [0.01, 0.2], [0.0, 0.135]], 0.06, PATH);
      way(k, Array.from({ length: 17 }, (_, i) => { const a = HALF + (i / 16) * TAU; return [Math.cos(a) * 0.175, Math.sin(a) * 0.19 - 0.01] as const; }), 0.05, PATH, 0.007);
      for (const [x, z, r, s] of [[0.024, 0.36, 0.011, 1], [-0.016, 0.25, 0.01, 2], [0.03, 0.16, 0.01, 3], [-0.06, 0.17, 0.009, 4]] as const) {
        k.add(boulder(r, s + 20, 0, { sunk: 0.45, size: [1.2, 0.45, 0.9] }), stony(0xa09686, 0xc9c0b0, r), { x, y: 0.005, z, ry: s });
      }

      const houses: readonly (readonly [a: number, r: number, turn: number, look: Partial<HouseLook>])[] = [
        [0.12, 0.325, -0.3, { w: 0.17, chimney: true }],
        [0.92, 0.29, 0.5, { w: 0.13, d: 0.11, wall: 0xe6d2aa }],
        [1.95, 0.3, 1.3, { w: 0.14, d: 0.1, chimney: true }],
        [3.0, 0.335, 0.2, { w: 0.14, h: 0.1, roof: shade(roof, 0.9) }],
        [3.85, 0.32, -0.35, { w: 0.17, roof: THATCH, chimney: true, wall: 0xe6d2aa }],
        [4.62, 0.33, 1.75, { w: 0.145, d: 0.12, h: 0.1, roof: shade(roof, 1.08) }],
        [5.45, 0.335, 0.2, { w: 0.165, roof: 0xb8704a, chimney: true }],
      ];
      for (const [a, r, turn, look] of houses) {
        villageHouse(k, { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: outward(a) + turn }, { d: 0.115, h: 0.08, rise: 0.09, roof, wall: PLASTER, ...look });
      }

      church(k, roof);
      highWindmill(k, -0.315, 0.205, -0.35, roof);
      highWell(k, 0.115, 0.15, 0x9a6b3c);

      // Market stall with striped awning + barrel beside the church square.
      k.group({ x: 0.13, z: 0.075, ry: -0.3 }, () => {
        for (let i = 0; i < 4; i++) k.add(gable(0.015, 0.02, 0.048), i % 2 ? 0xfff6e4 : banner, { x: (i - 1.5) * 0.015, y: 0.036 });
        k.add(block(0.056, 0.018, 0.034), WOOD);
        for (const s of [-1, 1]) pole(k, [s * 0.024, 0.018, 0], [s * 0.024, 0.038, 0], 0.0024, WOOD, 4);
        k.add(lathe([[0.01, 0], [0.013, 0.014], [0.01, 0.028]], 8, { ends: ["open", 0] }), 0xa46e3c, { x: 0.04, z: -0.012 });
      });

      highField(k, 0.17, 0.335, 0.14, 0.11, -0.4, 0xecc858, true);
      highField(k, -0.385, -0.02, 0.07, 0.1, 0.1, 0x8fb84a, false);
      highFence(k, [[0.08, 0.36], [0.1, 0.275], [0.19, 0.245], [0.27, 0.3]]);

      for (const [i, [tx, tz, h]] of ([[0.2, -0.13, 0.15], [-0.17, -0.17, 0.16], [0.4, 0.12, 0.14], [-0.225, 0.325, 0.13], [0.09, -0.4, 0.13], [-0.12, -0.38, 0.15], [0.395, -0.1, 0.13], [-0.21, 0.03, 0.12]] as const).entries()) {
        orchardTree(k, tx, tz, h, tx > 0 ? 0x69a041 : 0x558f3a, 31 + i * 7);
      }
      for (const [x, z, t] of [[0.3, 0.19, 0.5], [-0.05, 0.38, 0.2], [0.02, -0.26, 0]] as const) {
        k.add(leafage(0.022, 7, 3, Math.round(x * 100 + 40), 0.24), (_px, py) => shade(0x5a9440, py > 0 ? 1.18 : 0.8), { x, y: 0.011, z, ry: t, s: [1.7, 0.9, 1] });
      }
    });
    bannerFlag(k, banner, 0.46, { x: -0.115, z: 0.15 }, 0.17);
  });
}

export const high = (banner: number): ModelGeometry => still((k) => buildHighVillage(k, banner));
