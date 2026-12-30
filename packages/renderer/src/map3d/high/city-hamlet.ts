// High-detail Hamlet (docs/art/high-detail.md): half-timbered cottages with stone plinths, Tudor bracing, ridge tiles,
// dormer attic, porch canopy, flower boxes and shuttered windows; thatched barn with hoist beam, loft ladder and farm
// cart; stone windlass well with coping stones and trough; wheat and cabbage fields with scarecrow and bean poles;
// post-and-rail fence, haystacks, multi-lobe fruit trees and stone-socketed banner.
import { type Kit, type ModelGeometry, type Paint, type Placed, shape } from "../kit";
import { cityModel } from "../places";
import { around, blend, block, boulder, crystal, drum, faces, gable, ground, HALF, leafage, LIGHT, panel, pitched, rnd, shade, still, stony, tiles, way, WOOD } from "../places/parts";
import { lathe, sheet, sweep, type V3 } from "../shapes";

export const limit = 8000;

export const low = (banner: number): ModelGeometry => cityModel("hamlet", banner);

const THATCH = 0xd8b46a;
const MEADOW = 0x9aa85c;
const PATH = 0xd2bc8a;
const BARK = 0x9e6e3e;
const HEARTWOOD = 0xdfb67c;
const IRON = 0x5c626b;
const ROPE = 0xd4b680;

/** A round timber pole from `a` to `b`. */
function pole(k: Kit, a: V3, b: V3, r: number, colour: Paint, sides = 5, side?: V3): void {
  const dx = Math.abs(b[0] - a[0]);
  const dz = Math.abs(b[2] - a[2]);
  const ref: V3 = side ?? (dx > dz ? [0, 0, 1] : [1, 0, 0]);
  k.add(sweep([{ at: a, w: r }, { at: b, w: r * 0.94 }], { sides, ends: ["open", "open"], side: ref }), colour);
}

/** Rippling banner flag on a stone-socketed pole with gold finial. */
function bannerFlag(k: Kit, banner: number, h: number, at: Placed, w = 0.17): void {
  k.group(at, () => {
    k.add(lathe([[0.026, -0.005], [0.02, 0.018], [0.015, 0.026]], 8, { ends: ["open", 0] }), stony(0x9a9184, 0xc9c0b2, 0.024));
    k.add(drum(0.011, 0.008, h, 8, true), WOOD);
    k.add(lathe([[0.012, 0], [0.014, 0.008], [0.01, 0.014]], 8, { ends: ["open", "open"] }), 0xd9ab3e, { y: h - 0.016, shine: 0.7 });
    k.add(crystal(0.014, 0.036, 5, 0.65), 0xf0bf4a, { y: h - 0.004, shine: 0.75 });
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

interface CottageSpec {
  w: number;
  d: number;
  h: number;
  rise: number;
  roof: number;
  wall?: number;
  timber?: number;
  chimney?: boolean;
  shutters?: boolean;
  barn?: boolean;
  porch?: boolean;
  dormer?: boolean;
  wing?: boolean;
}

/** High-detail half-timbered cottage or barn with stone plinth, Tudor bracing, ridge tiles, and framed openings. */
function highCottage(k: Kit, at: Placed, spec: CottageSpec): void {
  const { w, d, h, rise, roof, wall = 0xf0e4c8, timber = 0x7d5531, chimney = false, shutters = true, barn = false, porch = false, dormer = false, wing = false } = spec;
  k.group(at, () => {
    // Stone foundation plinth and main plaster/timber walls.
    k.add(block(w + 0.012, 0.014, d + 0.012), stony(0x9a9386, 0xc0b8a8, 0.02));
    k.add(block(w, h, d), (_x, y) => (y > h * 0.5 ? shade(wall, 1.04) : shade(wall, 0.92)));
    k.add(faces([1, -1].map((e): V3[] => { const f: V3[] = [[(e * w) / 2, h, d / 2], [(e * w) / 2, h, -d / 2], [(e * w) / 2, h + rise * 0.84, 0]]; return e > 0 ? f : f.reverse(); })), wall);

    // Timber framing on all 4 sides: corner posts, plates, horizontal mid-rail, corner braces, and gable trusses.
    const beamY = h * 0.54;
    for (const e of [1, -1]) {
      for (const x of [-0.47, 0.47]) k.add(panel(0.011, h), timber, { x: x * w, z: e * (d / 2 + 0.0012), ry: e > 0 ? 0 : Math.PI });
      k.add(panel(w + 0.004, 0.009), timber, { y: h - 0.007, z: e * (d / 2 + 0.0012), ry: e > 0 ? 0 : Math.PI });
      k.add(panel(w, 0.007), timber, { y: beamY, z: e * (d / 2 + 0.0012), ry: e > 0 ? 0 : Math.PI });
      // Corner braces on upper bay.
      for (const s of [-1, 1]) {
        pole(k, [s * w * 0.47, beamY + 0.002, e * (d / 2 + 0.0015)], [s * w * 0.3, h - 0.005, e * (d / 2 + 0.0015)], 0.0032, timber, 4, [0, 0, 1]);
      }
      // Side framing + gable king-post and collar tie.
      k.add(panel(d, 0.009), timber, { x: e * (w / 2 + 0.0012), y: h - 0.007, ry: e * HALF });
      k.add(panel(0.01, rise * 0.74), timber, { x: e * (w / 2 + 0.0012), y: h, ry: e * HALF });
      k.add(panel(d * 0.52, 0.007), timber, { x: e * (w / 2 + 0.0012), y: h + rise * 0.34, ry: e * HALF });
      for (const z of [-0.46, 0.46]) k.add(panel(0.011, h), timber, { x: e * (w / 2 + 0.0012), z: z * d, ry: e * HALF });
    }

    // Layered pitched roof (4 courses) with verges, ridge cap + saddle tiles, flush bargeboards, and rafter tails.
    const [rows, high, wide] = [4, rise * 1.12, d * 1.44];
    k.group({ y: h - rise * 0.12 }, () => {
      k.add(pitched(w * 1.21, high, wide, rows, true, barn ? 0.016 : 0.012), tiles(roof, high, rows, shade(timber, 1.22)), { crisp: true });
      k.add(gable(w * 1.25, 0.013, 0.022), shade(roof, 0.78), { y: high - 0.004 });
      // Sculpted ridge saddle tiles along the crest.
      const ridgeCount = Math.max(4, Math.round(w / 0.028));
      for (let i = 0; i < ridgeCount; i++) {
        const rx = ((i + 0.5) / ridgeCount - 0.5) * (w * 1.16);
        k.add(gable(0.019, 0.015, 0.024), shade(roof, i % 2 ? 0.84 : 1.04), { x: rx, y: high - 0.002 });
      }
      // Flush gable bargeboards (omitted on cross-wing so nothing clips into the main farmhouse roof).
      if (!wing) {
        for (const e of [-1, 1]) {
          for (const s of [-1, 1]) {
            pole(k, [e * (w * 0.61), -0.006, s * (wide * 0.505)], [e * (w * 0.61), high + 0.001, 0], 0.0038, shade(timber, 0.95), 4, [1, 0, 0]);
          }
        }
      }
    });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        k.add(block(0.008, 0.008, 0.018), shade(timber, 0.9), { x: ((i / 5) - 0.5) * (w * 1.02), y: h - 0.011, z: s * (d * 0.58), rx: s * 0.42 });
      }
    }

    // Attic dormer window projecting from front roof slope.
    if (dormer) {
      k.group({ x: w * 0.14, y: h + rise * 0.2, z: d * 0.34 }, () => {
        k.add(block(0.036, 0.034, 0.038), wall);
        k.add(pitched(0.044, 0.022, 0.048, 2, true, 0.008), tiles(roof, 0.022, 2, timber), { y: 0.031, ry: HALF, crisp: true });
        k.add(block(0.024, 0.022, 0.005), timber, { y: 0.005, z: 0.019 });
        k.add(panel(0.018, 0.016), LIGHT, { y: 0.008, z: 0.022, glow: true });
      });
    }

    // Stepped stone chimney with mortar shoulder, capstones, and dark flue.
    if (chimney) {
      k.group({ x: w * 0.28, y: h + rise * 0.45, z: -d * 0.16 }, () => {
        k.add(block(0.028, 0.044, 0.028), stony(0xa69686, 0xc9bdae, 0.03));
        k.add(block(0.023, 0.026, 0.023), stony(0xafa090, 0xcfc4b4, 0.03), { y: 0.042 });
        k.add(block(0.031, 0.009, 0.031), 0xd4c8b6, { y: 0.066 });
        k.add(block(0.014, 0.004, 0.014), 0x352d27, { y: 0.073 });
      });
    }

    if (barn) {
      // Double barn doors with timber frame, diagonal braces, hayloft hatch, hoist beam, and leaning ladder.
      k.group({ z: d / 2 + 0.002 }, () => {
        k.add(block(0.05, 0.006, 0.018), 0xaba394, { z: 0.006 });
        k.add(panel(0.044, 0.05), 0x6a4426);
        for (const s of [-1, 1]) {
          k.add(panel(0.003, 0.05), 0x452b18, { x: s * 0.021 });
          k.add(panel(0.018, 0.004), IRON, { x: s * 0.011, y: 0.038, z: 0.001, shine: 0.5 });
          pole(k, [s * 0.002, 0.004, 0.001], [s * 0.019, 0.046, 0.001], 0.0018, 0x452b18, 4, [0, 0, 1]);
        }
        k.add(panel(0.003, 0.05), 0x3d2616, { z: 0.001 });
      });
      k.group({ x: w / 2 + 0.002, y: h + rise * 0.16, ry: HALF }, () => {
        k.add(panel(0.026, 0.028), 0x5d3b20);
        k.add(block(0.006, 0.006, 0.026), timber, { y: 0.042, z: 0.012 });
        // Leaning wooden ladder up to the hayloft.
        k.group({ x: 0.018, y: -h - rise * 0.16, z: 0.012, rx: -0.14 }, () => {
          for (const s of [-1, 1]) pole(k, [s * 0.009, 0, 0.012], [s * 0.009, h + rise * 0.18, -0.008], 0.0024, WOOD, 4);
          for (let r = 0; r < 5; r++) {
            const ry = 0.015 + r * 0.015;
            pole(k, [-0.009, ry, 0.01 - r * 0.004], [0.009, ry, 0.01 - r * 0.004], 0.0018, HEARTWOOD, 4);
          }
        });
      });
    } else {
      // Doorway with stone threshold, frame, hinges, and optional porch canopy + bench + flower planter.
      k.group({ z: d / 2 + 0.002 }, () => {
        k.add(block(0.038, 0.006, 0.018), 0xa9a294, { z: 0.006 });
        k.add(panel(0.03, 0.048), (px) => shade(0x6b4426, Math.floor((px + 0.02) / 0.008) % 2 ? 0.94 : 1.08), { crisp: true });
        for (const y of [0.014, 0.036]) k.add(panel(0.018, 0.0035), IRON, { x: -0.004, y, z: 0.001, shine: 0.5 });
      });
      if (porch) {
        k.group({ z: d / 2 + 0.014 }, () => {
          for (const s of [-1, 1]) pole(k, [s * 0.022, 0, 0.014], [s * 0.022, 0.056, 0.014], 0.0036, timber, 5);
          k.add(pitched(0.06, 0.022, 0.038, 2, true, 0.006), tiles(roof, 0.022, 2, timber), { y: 0.054, crisp: true });
        });
        k.add(block(0.046, 0.008, 0.022), WOOD, { x: -0.056, y: 0.012, z: d / 2 + 0.014 });
        k.add(block(0.03, 0.01, 0.012), 0x7c5432, { x: 0.056, y: 0.018, z: d / 2 + 0.008 });
        k.add(leafage(0.01, 5, 2, 7, 0.2), 0x5a9440, { x: 0.056, y: 0.029, z: d / 2 + 0.008, s: [1.5, 0.7, 0.8] });
        for (const fx of [0.048, 0.064]) k.add(shape.gem(0.0036), fx > 0.05 ? 0xf2c94c : 0xe05848, { x: fx, y: 0.034, z: d / 2 + 0.01 });
      }
    }

    // Framed glowing windows with cross-mullions, sills, and open shutters.
    const win = (at: Placed, openShutters: boolean): void => {
      k.group(at, () => {
        k.add(block(0.025, 0.026, 0.005), timber);
        k.add(panel(0.019, 0.02), LIGHT, { y: 0.003, z: 0.003, glow: true });
        k.add(panel(0.019, 0.003), timber, { y: 0.0115, z: 0.0036 });
        k.add(panel(0.003, 0.02), timber, { y: 0.003, z: 0.0036 });
        k.add(block(0.028, 0.004, 0.008), shade(timber, 0.86), { z: 0.002 });
        if (openShutters) {
          for (const s of [-1, 1]) k.add(block(0.009, 0.021, 0.004), shade(roof, 0.88), { x: s * 0.016, y: 0.0025, z: 0.002, ry: -s * 0.22 });
        }
      });
    };
    if (!barn) {
      for (const x of [-0.32, 0.32]) win({ x: x * w, y: 0.026, z: d / 2 + 0.002 }, shutters);
    }
    win({ x: w * 0.2, y: h - 0.044, z: -d / 2 - 0.002, ry: Math.PI }, false);
    for (const e of [1, -1]) win({ x: (e * w) / 2 + e * 0.002, y: h - 0.044, ry: e * HALF }, false);
  });
}

/** Stone windlass well with individual coping stones, paved apron, water trough, bucket, and shingled roof. */
function highWell(k: Kit, x: number, z: number, roof: number): void {
  k.group({ x, z, ry: 0.4 }, () => {
    k.add(lathe([[0.056, -0.004], [0.052, 0.003]], 12, { ends: ["open", 0] }), stony(0xa2998a, 0xc7beb0, 0.05));
    k.add(lathe([[0.036, -0.006], [0.037, 0.036], [0.026, 0.036], [0.024, 0.02]], 12, { ends: ["open", 0] }), (_x, y) => (y < 0.022 ? 0x4b748e : blend(0x9a9286, 0xc9c1b2, y / 0.038)));
    around(10, 0.033, (cx, cz, ca, i) => {
      k.add(block(0.017, 0.008, 0.013), shade(0xd4ccbc, i % 2 ? 0.96 : 1.05), { x: cx, y: 0.036, z: cz, ry: -ca });
    });
    for (const s of [-1, 1]) {
      k.add(block(0.009, 0.09, 0.009), WOOD, { x: s * 0.032 });
      pole(k, [s * 0.031, 0.064, 0], [s * 0.015, 0.084, 0], 0.0032, shade(WOOD, 0.85), 4);
    }
    k.add(sweep([{ at: [-0.034, 0.064, 0], w: 0.005 }, { at: [0.034, 0.064, 0], w: 0.005 }], { sides: 7, side: [0, 0, 1] }), WOOD);
    k.add(sweep([{ at: [-0.012, 0.064, 0], w: 0.0072 }, { at: [0.012, 0.064, 0], w: 0.0072 }], { sides: 7, side: [0, 0, 1] }), ROPE);
    pole(k, [0.036, 0.064, 0], [0.044, 0.052, 0.008], 0.0024, IRON, 4);
    pole(k, [0, 0.064, 0], [0, 0.044, 0], 0.0018, ROPE, 4);
    k.add(lathe([[0.006, 0], [0.008, 0.012]], 7, { ends: [0, "open"] }), 0x8a5b32, { y: 0.032 });
    k.add(pitched(0.094, 0.038, 0.08, 3, true, 0.0075), tiles(roof, 0.038, 3, WOOD), { y: 0.082, crisp: true });
    // Wooden watering trough beside the well.
    k.group({ x: 0.048, z: 0.018, ry: 0.45 }, () => {
      k.add(block(0.034, 0.014, 0.016), WOOD);
      k.add(panel(0.028, 0.012), 0x4b748e, { y: 0.0145, rx: -HALF });
    });
  });
}

/** Plowed field with lush crop ridges, wheat sheaves & scarecrow, or bordered cabbages & climbing bean trellises. */
function highField(k: Kit, x: number, z: number, w: number, d: number, turn: number, crop: number, wheat: boolean): void {
  k.group({ x, z, ry: turn }, () => {
    k.add(faces([[[-w / 2, 0.007, d / 2], [w / 2, 0.007, d / 2], [w / 2, 0.007, -d / 2], [-w / 2, 0.007, -d / 2]]]), 0x8c6d42);
    const n = Math.round(w / 0.026);
    for (let i = 0; i < n; i++) {
      const rx = ((i + 0.5) / n - 0.5) * w;
      if (wheat) {
        k.add(gable(d * (0.9 + rnd(i, 7) * 0.08), 0.032, 0.022), (_x, y) => (y > 0.012 ? shade(crop, i % 2 ? 1.12 : 0.98) : shade(crop, 0.72)), { x: rx, y: 0.006, ry: HALF });
      } else {
        k.add(gable(d * 0.88, 0.014, 0.02), 0x7c5e38, { x: rx, y: 0.006, ry: HALF });
        for (let j = 0; j < 4; j++) {
          const rz = ((j + 0.5) / 4 - 0.5) * (d * 0.78);
          k.add(leafage(0.0115, 6, 2, i * 7 + j, 0.26), (_px, py) => shade(crop, py > 0 ? 1.2 : 0.82), { x: rx, y: 0.015, z: rz });
        }
      }
    }
    if (wheat) {
      for (const [sx, sz] of [[w * 0.28, d * 0.2], [w * 0.14, d * 0.28], [w * 0.3, -d * 0.05]] as const) {
        k.add(lathe([[0.012, 0], [0.005, 0.02], [0.011, 0.038]], 7, { ends: ["open", 0.006] }), (_x, y) => (Math.abs(y - 0.02) < 0.004 ? ROPE : 0xeac456), { x: sx, y: 0.007, z: sz });
      }
      // Scarecrow standing watch over the wheat.
      k.group({ x: -w * 0.18, z: -d * 0.14, ry: 0.4 }, () => {
        pole(k, [0, 0, 0], [0, 0.082, 0], 0.0036, WOOD, 4);
        pole(k, [-0.028, 0.056, 0], [0.028, 0.056, 0], 0.003, WOOD, 4);
        k.add(block(0.022, 0.028, 0.012), 0x5c7296, { y: 0.036 });
        k.add(shape.rock(0.0085), 0xe6c888, { y: 0.068 });
        k.add(lathe([[0.018, 0], [0.006, 0.011]], 7, { ends: ["open", 0.004] }), THATCH, { y: 0.072 });
      });
    } else {
      // Wattle/timber garden border and climbing bean-pole teepees.
      for (const e of [-1, 1]) {
        pole(k, [-w / 2, 0.012, e * (d / 2)], [w / 2, 0.012, e * (d / 2)], 0.0035, 0x8f6b40, 4);
        pole(k, [e * (w / 2), 0.012, -d / 2], [e * (w / 2), 0.012, d / 2], 0.0035, 0x8f6b40, 4);
      }
      for (const bz of [-d * 0.25, d * 0.22]) {
        k.group({ x: -w * 0.18, z: bz }, () => {
          around(3, 0.016, (px, pz) => pole(k, [px, 0.006, pz], [0, 0.066, 0], 0.0022, WOOD, 4));
          k.add(leafage(0.014, 5, 2, Math.round(bz * 100), 0.25), 0x62963e, { y: 0.038, s: [0.8, 1.3, 0.8] });
        });
      }
    }
  });
}

/** Wooden farm cart loaded with grain sacks beside the barn. */
function farmCart(k: Kit, x: number, z: number, turn: number): void {
  k.group({ x, z, ry: turn }, () => {
    k.add(block(0.044, 0.016, 0.064), 0xa87642, { y: 0.014 });
    for (const s of [-1, 1]) {
      k.add(block(0.004, 0.014, 0.066), shade(WOOD, 0.86), { x: s * 0.022, y: 0.026 });
      k.add(lathe([[0.014, -0.003], [0.014, 0.003]], 10, { ends: [0, 0] }), shade(WOOD, 0.78), { x: s * 0.027, y: 0.014, rz: HALF });
      pole(k, [s * 0.012, 0.014, 0.032], [s * 0.014, 0.008, 0.066], 0.0024, WOOD, 4);
    }
    for (const [sx, sy, sz] of [[-0.008, 0.028, -0.01], [0.008, 0.028, 0.005], [0, 0.038, -0.004]] as const) {
      k.add(shape.rock(0.012, 1), 0xe6d2a4, { x: sx, y: sy, z: sz, s: [1.1, 0.65, 1.3] });
    }
  });
}

/** Multi-tiered haystack with straw collar and pitchfork. */
function highHaystack(k: Kit, x: number, z: number, r: number, fork: boolean): void {
  k.group({ x, z }, () => {
    k.add(lathe([[r * 0.94, 0], [r * 1.04, r * 0.42], [r * 0.88, r * 0.9], [r * 0.52, r * 1.38]], 10, { ends: ["open", r * 0.36] }), (_x, y) => blend(0xc49a48, 0xf4d67e, y / (r * 1.65)));
    if (fork) pole(k, [r * 0.4, r * 0.6, 0], [r * 1.15, r * 1.55, 0.01], 0.0028, WOOD, 4);
  });
}

/** Post-and-two-rail wooden fence along points. */
function highFence(k: Kit, points: readonly (readonly [number, number])[]): void {
  points.forEach(([x, z], i) => {
    k.add(drum(0.0068, 0.0056, 0.042, 5), 0xb08a5a, { x, z });
    const next = points[i + 1];
    if (!next) return;
    for (const h of [0.016, 0.03]) {
      pole(k, [x, h, z], [next[0], h, next[1]], 0.0038, shade(0xb08a5a, h > 0.02 ? 1.14 : 0.94), 4);
    }
  });
}

/** Branching fruit tree with 3-lobe foliage crown, root flares, and bright orchard apples. */
function fruitTree(k: Kit, x: number, z: number, h: number, green: number, seed: number): void {
  const r = h * 0.35;
  k.group({ x, z, ry: x * 40 }, () => {
    k.add(lathe([[0.018, -0.005], [0.011, h * 0.25], [0.008, h * 0.52]], 7, { ends: ["open", "open"] }), BARK);
    pole(k, [0, h * 0.36, 0], [r * 0.46, h * 0.58, r * 0.24], 0.005, BARK, 4);
    pole(k, [0, h * 0.4, 0], [-r * 0.42, h * 0.6, -r * 0.2], 0.0048, BARK, 4);
    pole(k, [0, h * 0.38, 0], [-r * 0.15, h * 0.56, r * 0.4], 0.0045, BARK, 4);
    k.add(leafage(r, 8, 3, seed, 0.22), (_x, y) => blend(shade(green, 0.72), shade(green, 1.3), (y / r + 0.5) * 0.8), { y: h * 0.64, s: [1.05, 0.92, 0.96] });
    k.add(leafage(r * 0.74, 7, 3, seed + 4, 0.24), (_x, y) => blend(shade(green, 0.78), shade(green, 1.34), (y / r + 0.5) * 0.85), { x: r * 0.44, y: h * 0.54, z: r * 0.22 });
    k.add(leafage(r * 0.68, 6, 2, seed + 9, 0.24), (_x, y) => blend(shade(green, 0.76), shade(green, 1.28), (y / r + 0.5) * 0.82), { x: -r * 0.36, y: h * 0.58, z: -r * 0.2 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + seed;
      k.add(shape.gem(0.0052), 0xe65242, { x: Math.cos(a) * r * 0.74, y: h * 0.6 + (i % 3) * 0.015, z: Math.sin(a) * r * 0.74 });
    }
  });
}

export function buildHighHamlet(k: Kit, banner: number): void {
  const roof = shade(banner, 0.95);
  k.group({ s: 0.95 }, () => {
    ground(k, 0.385, MEADOW, { sides: 38, seed: 33, wild: 0.05 });
    k.group({ y: 0.027 }, () => {
      way(k, [[0.06, 0.37], [0.052, 0.3], [0.045, 0.24], [0.022, 0.18], [0.0, 0.12], [-0.012, 0.06], [-0.02, 0.0], [-0.02, -0.085]], 0.05, PATH);
      way(k, [[-0.01, 0.06], [0.03, 0.03], [0.07, 0.0], [0.11, -0.024], [0.15, -0.045]], 0.04, PATH, 0.007);
      way(k, [[0.0, 0.09], [-0.04, 0.095], [-0.07, 0.1], [-0.1, 0.108], [-0.13, 0.115]], 0.04, PATH, 0.007);
      for (const [x, z, r, s] of [[0.035, 0.28, 0.011, 1], [0.012, 0.17, 0.01, 2], [-0.038, 0.08, 0.009, 3], [0.09, -0.01, 0.009, 4], [-0.01, 0.21, 0.01, 5]] as const) {
        k.add(boulder(r, s + 10, 0, { sunk: 0.45, size: [1.2, 0.45, 0.9] }), stony(0xa09686, 0xc9c0b0, r), { x, y: 0.005, z, ry: s });
      }

      highField(k, 0.225, 0.15, 0.18, 0.17, 0.3, 0xecc858, true);
      highField(k, -0.285, -0.075, 0.12, 0.15, -0.5, 0x8fb84a, false);

      // Main farmhouse + cross-wing + east & west cottages + thatched barn.
      highCottage(k, { x: -0.035, z: -0.175, ry: 0.1 }, { w: 0.2, d: 0.13, h: 0.085, rise: 0.105, roof, chimney: true, porch: true, dormer: true });
      highCottage(k, { x: -0.115, z: -0.14, ry: 0.1 + HALF * 3 }, { w: 0.12, d: 0.085, h: 0.07, rise: 0.075, roof: shade(roof, 0.92), shutters: false, wing: true });
      highCottage(k, { x: 0.205, z: -0.095, ry: -0.6 }, { w: 0.15, d: 0.115, h: 0.075, rise: 0.09, roof: shade(roof, 1.06) });
      highCottage(k, { x: -0.2, z: 0.12, ry: 1 }, { w: 0.17, d: 0.12, h: 0.075, rise: 0.095, roof, chimney: true, wall: 0xe8d6b0 });
      highCottage(k, { x: -0.09, z: 0.27, ry: 0.35 }, { w: 0.15, d: 0.105, h: 0.06, rise: 0.09, roof: THATCH, wall: 0xb98a58, timber: 0x6d4a2c, barn: true });

      highWell(k, 0.055, 0.055, 0x9a6b3c);
      farmCart(k, -0.02, 0.18, -0.4);
      highHaystack(k, 0.31, 0.03, 0.036, true);
      highHaystack(k, 0.005, 0.3, 0.03, false);
      highFence(k, [[0.1, 0.24], [0.13, 0.07], [0.2, 0.045], [0.29, 0.075], [0.325, 0.16]]);

      for (const [i, [tx, tz, h]] of ([[0.1, -0.24, 0.16], [0.18, -0.24, 0.13], [-0.2, -0.24, 0.15], [-0.29, 0.03, 0.12], [0.2, 0.28, 0.12]] as const).entries()) {
        fruitTree(k, tx, tz, h, tx > 0 ? 0x6a9f40 : 0x558f3a, 21 + i * 7);
      }
      for (const [x, z, r, s] of [[-0.265, 0.21, 0.022, 3], [-0.2, 0.26, 0.022, 9]] as const) {
        k.group({ x, z }, () => {
          k.add(leafage(r, 7, 3, s, 0.24), (_x, y) => shade(0x5a9440, y > 0 ? 1.18 : 0.8), { y: r * 0.5, s: [1.7, 0.9, 1] });
          k.add(leafage(r * 0.7, 6, 2, s + 4, 0.26), (_x, y) => shade(0x66a248, y > 0 ? 1.2 : 0.85), { x: r * 0.5, y: r * 0.42, z: r * 0.2 });
        });
      }
      // Woodpile + chopping block & axe near the east cottage.
      k.group({ x: 0.285, z: -0.12, ry: 1 }, () => {
        for (const [i, [px, py]] of ([[-0.026, 0.011], [0, 0.011], [0.026, 0.011], [-0.013, 0.031], [0.013, 0.031], [0, 0.05]] as const).entries()) {
          k.add(sweep([{ at: [px, py, -0.05], w: 0.012 }, { at: [px, py, 0.05], w: 0.012 }], { sides: 7 }), (_x, _y, _z, n) => (Math.abs(n.z) > 0.88 ? HEARTWOOD : shade(BARK, i % 2 ? 1.06 : 0.9)));
        }
        k.group({ x: 0.044, z: 0.028 }, () => {
          k.add(lathe([[0.014, -0.004], [0.012, 0.022]], 8, { ends: ["open", 0] }), (_x, y) => (y > 0.02 ? HEARTWOOD : BARK));
          k.add(block(0.0035, 0.028, 0.004), WOOD, { x: 0.005, y: 0.03, rz: -0.65 });
          k.add(block(0.014, 0.01, 0.004), 0xb8c0c8, { y: 0.023, rz: -0.65, shine: 0.7 });
        });
      });
      k.group({ x: -0.015, z: 0.245 }, () => {
        k.add(lathe([[0.012, 0], [0.016, 0.016], [0.012, 0.032]], 9, { ends: ["open", 0] }), 0xa46e3c);
        for (const y of [0.007, 0.024]) k.add(lathe([[0.015, 0], [0.015, 0.004]], 9, { ends: ["open", "open"] }), IRON, { y, shine: 0.5 });
      });
    });
    bannerFlag(k, banner, 0.43, { x: 0.075, z: -0.12 }, 0.17);
  });
}

export const high = (banner: number): ModelGeometry => still((k) => buildHighHamlet(k, banner));
