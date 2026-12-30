// The cities of the map. The six sizes differ in width, in height and in outline: a camp of tents, scattered cottages, a
// chapel among houses, a market town round its hall, a dense city under a cathedral, and a castle on its rock. Most roofs and all
// flags are in the owner's colour. City walls are an extra: any size can have them.
import { CircleGeometry } from "three";
import type { CityTier } from "../../sprites";
import type { Kit, Paint } from "../kit";
import { shape } from "../kit";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { around, blend, block, cottage, crystal, drum, faces, fence, flag, gable, gardenTree, GOLD, ground, HALF, type HouseLook, LIGHT, outward, panel, pitched, rnd, shade, shrub, spire, STONE, TAU, tiles, tower, way, WOOD } from "./parts";

const THATCH = 0xd8b46a;
const EARTH = 0xbfa676;
const MEADOW = 0x9aa85c;
const COBBLE = 0xbcb2a0;
const PATH = 0xd2bc8a;
const PLASTER = 0xf4ebd6;

/** A field in furrows: rows of a crop on dark earth. */
function field(k: Kit, x: number, z: number, w: number, d: number, turn: number, crop: number): void {
  k.group({ x, z, ry: turn }, () => {
    k.add(faces([[[-w / 2, 0.007, d / 2], [w / 2, 0.007, d / 2], [w / 2, 0.007, -d / 2], [-w / 2, 0.007, -d / 2]]]), 0x9a7a4c);
    const n = Math.round(w / 0.03);
    for (let i = 0; i < n; i++) k.add(gable(d * (0.9 + rnd(i, 7) * 0.08), 0.028, 0.022), (_x, y) => (y > 0.01 ? shade(crop, i % 2 ? 1.1 : 1) : shade(crop, 0.72)), { x: ((i + 0.5) / n - 0.5) * w, y: 0.006, ry: HALF });
  });
}

/** A tent on a ridge pole that sticks out at both ends: cloth in two colours sags between its seams; closed behind, open to +z. */
const tent = (k: Kit, x: number, z: number, turn: number, cloth: number, stripe: number): void => {
  k.group({ x, z, ry: turn }, () => {
    const [half, high] = [0.082, 0.135];
    const ends = [-half, -half * 0.42, half * 0.42, half];
    const foot = 0.074;
    for (const s of [1, -1]) ends.slice(1).forEach((to, i) => {
      const row = (at: number): V3[] => { const r: V3[] = [[0, high, at], [s * 0.027, high * 0.52, at], [s * foot, 0, at]]; return s > 0 ? r : r.reverse(); };
      k.add(sheet([row(to), row(ends[i]!)], 0), (_x, y) => shade(i === 1 ? stripe : cloth, 0.9 + (y / high) * 0.24));
    });
    k.add(faces([[[0, high, -half], [foot, 0, -half], [-foot, 0, -half]], [[0, high, half], [-0.027, high * 0.52, half], [-foot, 0, half], [-0.034, 0, half + 0.012]], [[0, high, half], [0.034, 0, half + 0.012], [foot, 0, half], [0.027, high * 0.52, half]]]), shade(cloth, 0.86));
    k.add(faces([[[0, high * 0.95, half - 0.004], [-0.04, 0, half - 0.004], [0.04, 0, half - 0.004]]]), 0x33241f);
    k.add(sweep([{ at: [0, high - 0.002, -half - 0.022], w: 0.0055 }, { at: [0, high - 0.002, half + 0.022], w: 0.0055 }], { sides: 4 }), WOOD);
    for (const e of [1, -1]) for (const s of [1, -1]) k.add(drum(0.0055, 0.004, 0.17, 3), WOOD, { x: s * 0.018, z: e * (half + 0.012), rz: s * 0.18 });
  });
};

/** A stack of round timber, seen from its ends. */
const logs = (k: Kit, x: number, z: number, turn: number): void => {
  k.group({ x, z, ry: turn }, () => {
    for (const [i, [px, py]] of ([[-0.026, 0.012], [0, 0.012], [0.026, 0.012], [-0.013, 0.033], [0.013, 0.033]] as const).entries()) k.add(sweep([{ at: [px, py, -0.05], w: 0.013 }, { at: [px, py, 0.05], w: 0.013 }], { sides: 5 }), (_x, _y, _z, n) => (Math.abs(n.z) > 0.9 ? 0xe0b880 : shade(WOOD, i % 2 ? 1.05 : 0.9)));
  });
};
const barrel = (k: Kit, x: number, z: number): void => void k.add(lathe([[0.014, 0], [0.018, 0.018], [0.014, 0.036]], 6, { ends: ["open", 0] }), 0xa06c3a, { x, z });
/** A round well under a little roof. */
function well(k: Kit, x: number, z: number, roof: number): void {
  k.group({ x, z, ry: 0.4 }, () => {
    k.add(lathe([[0.034, 0], [0.034, 0.036], [0.024, 0.036], [0.024, 0.02]], 8, { ends: ["open", 0] }), (_x, y) => (y < 0.021 ? 0xb8b0a4 : 0xcfc8ba));
    for (const s of [-1, 1]) k.add(block(0.008, 0.088, 0.008), WOOD, { x: s * 0.03 });
    k.add(pitched(0.088, 0.034, 0.074, 1, true, 0.007), tiles(roof, 0.034, 1, WOOD), { y: 0.08, crisp: true });
  });
}
const haystack = (k: Kit, x: number, z: number, r: number): void => void k.add(lathe([[r * 0.92, 0], [r, r * 0.6], [r * 0.6, r * 1.35]], 8, { ends: ["open", r * 0.4] }), (_x, y) => blend(0xc49a48, 0xf2d47c, y / (r * 1.6)), { x, z });

function outpost(k: Kit, banner: number, roof: number): void {
  ground(k, 0.31, EARTH, { seed: 31, wild: 0.05 });
  // Half a palisade behind a log cabin, with a lookout; before them tents round a fire.
  const stake = (a: number, r = 0.272): readonly [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
  for (let i = 0; i < 19; i++) {
    const [x, z] = stake(Math.PI + 0.02 + (i / 18) * (Math.PI - 0.04));
    k.add(crystal(0.0225, 0.165 + rnd(i, 32) * 0.03, 5, 0.2), (_x, y) => shade(WOOD, (y > 0.13 ? 1.35 : 0.95) * (0.92 + rnd(i, 33) * 0.2)), { x, z, ry: i });
  }
  for (const y of [0.06, 0.115]) k.add(sweep(Array.from({ length: 10 }, (_, i) => { const [x, z] = stake(Math.PI + 0.02 + (i / 9) * (Math.PI - 0.04), 0.248); return { at: [x, y, z] as V3, w: 0.007 }; }), { sides: 3, side: [0, 1, 0] }), shade(WOOD, 0.8));
  k.group({ y: 0.028 }, () => {
    way(k, [[0.02, 0.29], [0.0, 0.17], [-0.05, 0.05], [-0.055, -0.02]], 0.06, PATH);
    // The cabin: round logs, one over the other, crossing at the corners.
    k.group({ x: -0.075, z: -0.1, ry: 0.25 }, () => {
      const [w, d] = [0.18, 0.125];
      for (let row = 0; row < 4; row++) {
        const y = 0.012 + row * 0.021;
        const c = shade(0xba8652, row % 2 ? 1.06 : 0.92);
        for (const e of [1, -1]) {
          k.add(sweep([{ at: [-w / 2 - 0.012, y, (e * d) / 2], w: 0.012 }, { at: [w / 2 + 0.012, y, (e * d) / 2], w: 0.012 }], { sides: 5, side: [0, 0, 1] }), c);
          k.add(sweep([{ at: [(e * w) / 2, y, -d / 2], w: 0.012 }, { at: [(e * w) / 2, y, d / 2], w: 0.012 }], { sides: 4, ends: ["open", "open"] }), shade(c, 0.94));
        }
      }
      cottage(k, {}, { w: w - 0.004, d: d - 0.004, h: 0.088, rise: 0.088, roof, wall: 0xa87848, fine: 1, chimney: true });
      k.add(panel(0.034, 0.056), 0x5c3a20, { z: d / 2 + 0.0135 });
      for (const x of [-0.058, 0.058]) k.add(panel(0.024, 0.024), LIGHT, { x, y: 0.034, z: d / 2 + 0.0135, glow: true });
    });
    // The lookout.
    k.group({ x: 0.13, z: -0.155, ry: -0.5 }, () => {
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(sweep([{ at: [x * 0.045, 0, z * 0.045], w: 0.008 }, { at: [x * 0.034, 0.3, z * 0.034], w: 0.007 }], { sides: 3, ends: ["open", "open"] }), WOOD);
      for (const e of [1, -1]) k.add(sweep([{ at: [-0.043, 0.03, e * 0.043], w: 0.005 }, { at: [0.039, 0.16, e * 0.039], w: 0.005 }], { sides: 3, ends: ["open", "open"], side: [0, 0, 1] }), shade(WOOD, 1.15));
      k.add(block(0.1, 0.012, 0.1), 0xc08d54, { y: 0.17 });
      for (const [x, z, w, d] of [[0, 0.046, 0.1, 0.007], [0, -0.046, 0.1, 0.007], [0.046, 0, 0.007, 0.09], [-0.046, 0, 0.007, 0.09]] as const) k.add(block(w, 0.034, d), 0xb17c46, { x, y: 0.182, z });
      k.add(lathe([[0.088, -0.006], [0.088, 0], [0.04, 0.042]], 4, { ends: ["open", 0.045], turn: Math.PI / 4 }), (_x, y) => (y < 0 ? shade(roof, 0.7) : shade(roof, y > 0.03 ? 1.12 : 0.96)), { y: 0.29, facet: true });
      flag(k, banner, 0.19, { y: 0.36 }, 0.17);
    });
    tent(k, 0.175, 0.03, -0.75, roof, 0xf3ead2);
    tent(k, -0.18, 0.1, 0.8, roof, 0xf3ead2);
    tent(k, 0.1, 0.2, -2.6, 0xf0e6cc, roof);
    // The fire in a ring of stones, with a log to sit on.
    k.group({ x: -0.015, z: 0.12 }, () => {
      around(6, 0.034, (x, z, _a, i) => k.add(shape.gem(0.012), 0xa59c90, { x, y: 0.005, z, ry: i }));
      for (let i = 0; i < 3; i++) k.add(sweep([{ at: [-0.03, 0.006, 0], w: 0.008 }, { at: [0.004, 0.04, 0], w: 0.007 }], { sides: 3, side: [0, 0, 1] }), shade(WOOD, 0.8), { ry: i * 2.1 });
      k.add(crystal(0.022, 0.085, 5, 0.75), (_x, y) => blend(0xffd45a, 0xff7a1e, y / 0.075), { y: 0.006, glow: true });
    });
    logs(k, -0.225, -0.035, 0.2);
    for (const [x, z] of [[0.045, -0.05], [0.075, -0.035]] as const) barrel(k, x, z);
    shrub(k, -0.09, 0.265, 0.024);
    shrub(k, 0.255, 0.115, 0.022, 0x6a9a48);
  });
}

/** A tower mill: white, with a cap in the owner's colour and four sails of cloth on lattice. */
function windmill(k: Kit, x: number, z: number, turn: number, roof: number): void {
  k.group({ x, z, ry: turn }, () => {
    k.add(lathe([[0.056, 0], [0.047, 0.1], [0.038, 0.2]], 8, { ends: ["open", 0] }), (_x, y) => blend(0xd8cdb8, 0xfaf3e2, y / 0.12));
    k.add(lathe([[0.05, 0], [0.042, 0.03]], 8, { ends: [0, 0.03] }), (_x, y) => shade(roof, y > 0.02 ? 1.12 : 0.9), { y: 0.198 });
    k.add(panel(0.026, 0.046), 0x6b4426, { z: 0.056, rx: -0.09 });
    k.add(panel(0.018, 0.022), LIGHT, { y: 0.12, z: 0.0465, rx: -0.09, glow: true });
    k.add(sweep([{ at: [0, 0.212, 0.03], w: 0.009 }, { at: [0, 0.216, 0.066], w: 0.008 }], { sides: 5 }), 0x7d5531);
    // A part of its own, for the start screen, where the sails turn.
    k.part("wheel", [0, 0.216, 0.06], () => {
      for (let i = 0; i < 4; i++) k.group({ y: 0.216, z: 0.06, rz: i * HALF + 0.5 }, () => {
        k.add(block(0.006, 0.135, 0.005), 0x7d5531);
        k.add(sheet([[[0.002, 0.13, 0.002], [0.034, 0.13, 0.008]], [[0.002, 0.03, 0.002], [0.034, 0.03, 0.008]]].map((r) => [...r].reverse() as unknown as V3[]), 0.004), 0xfaf4e4);
      });
    });
  });
}

function hamlet(k: Kit, banner: number, roof: number): void {
  ground(k, 0.385, MEADOW, { seed: 33, wild: 0.05 });
  k.group({ y: 0.027 }, () => {
    way(k, [[0.06, 0.37], [0.045, 0.24], [0.0, 0.12], [-0.02, 0.0], [-0.02, -0.085]], 0.05, PATH);
    way(k, [[-0.01, 0.06], [0.07, -0.0], [0.15, -0.045]], 0.04, PATH, 0.007);
    way(k, [[0.0, 0.09], [-0.07, 0.1], [-0.13, 0.115]], 0.04, PATH, 0.007);
    field(k, 0.225, 0.15, 0.18, 0.17, 0.3, 0xecc858);
    field(k, -0.285, -0.075, 0.12, 0.15, -0.5, 0x8fb84a);
    cottage(k, { x: -0.035, z: -0.175, ry: 0.1 }, { w: 0.2, d: 0.13, h: 0.085, rise: 0.105, roof, chimney: true, fine: 2 });
    // A wing across its end.
    cottage(k, { x: -0.115, z: -0.14, ry: 0.1 + HALF * 3 }, { w: 0.12, d: 0.085, h: 0.07, rise: 0.075, roof: shade(roof, 0.92), fine: 1 });
    cottage(k, { x: 0.205, z: -0.095, ry: -0.6 }, { w: 0.15, d: 0.115, h: 0.075, rise: 0.09, roof: shade(roof, 1.06), fine: 2 });
    cottage(k, { x: -0.2, z: 0.12, ry: 1 }, { w: 0.17, d: 0.12, h: 0.075, rise: 0.095, roof, chimney: true, fine: 2, wall: 0xe8d6b0 });
    // The barn, under thatch.
    cottage(k, { x: -0.09, z: 0.27, ry: 0.35 }, { w: 0.15, d: 0.105, h: 0.06, rise: 0.09, roof: THATCH, wall: 0xb98a58, timber: 0x6d4a2c, fine: 2 });
    well(k, 0.055, 0.055, 0x9a6b3c);
    haystack(k, 0.31, 0.03, 0.036);
    haystack(k, 0.005, 0.3, 0.03);
    fence(k, [[0.1, 0.24], [0.13, 0.07], [0.2, 0.045], [0.29, 0.075], [0.325, 0.16]]);
    // Fruit trees behind the houses, a hedge and a kitchen garden.
    for (const [x, z, h] of [[0.1, -0.24, 0.16], [0.18, -0.24, 0.13], [-0.2, -0.24, 0.15], [-0.29, 0.03, 0.12], [0.2, 0.28, 0.12]] as const) gardenTree(k, x, z, h, x > 0 ? 0x6a9f40 : 0x558f3a);
    for (const [x, z, t] of [[-0.265, 0.21, 0.9], [-0.2, 0.26, 0.6]] as const) shrub(k, x, z, 0.022, 0x5a9440, 1.8, t);
    logs(k, 0.285, -0.12, 1);
  });
  flag(k, banner, 0.43, { x: 0.075, z: -0.12 }, 0.17);
}

/** Houses on a circle, doors outward, but no two alike: some turn their gable to the street. Three of four roofs are the owner's. */
function quarter(k: Kit, n: number, r: number, from: number, size: number, h: number, roof: number, seed: number, look: Partial<HouseLook> = {}, skip: (a: number) => boolean = () => false): void {
  around(n, 1, (x, z, a, i) => {
    if (skip(Math.atan2(z, x))) return;
    const t = (j: number): number => rnd(i, seed + j);
    const aside = i % 3 === 1;
    const [q, s] = [r * (0.95 + t(0) * 0.08), size * (0.9 + t(1) * 0.2)];
    const top = i % 4 === 2 ? [0xb0654a, THATCH, 0x8d8a92][i % 3]! : shade(roof, 0.86 + t(2) * 0.3);
    const high = h * [1, 0.78, 1.22, 0.9][(i * 3 + seed) % 4]!;
    cottage(k, { x: x * q, z: z * q, ry: outward(a) + (t(3) - 0.5) * 0.4 + (aside ? HALF : 0) }, { w: (aside ? 0.118 : 0.142) * s, d: (aside ? 0.105 : 0.115) * s, h: high, rise: (aside ? 0.105 : 0.085) * s, roof: top, wall: [PLASTER, 0xe6d2aa, 0xf0dcc4, 0xe3e0d6][(i + seed) % 4]!, chimney: i % 3 === 0, floors: 1 + Math.floor((high - 0.053) / 0.042), ...look });
  }, from);
}

/** The gate side is open: the road leaves there. */
const gateSide = (half: number) => (a: number): boolean => Math.abs(a - HALF) < half;

/** A pointed steeple with four sides, broad at its foot. */
const steeple = (k: Kit, x: number, y: number, z: number, r: number, h: number, roof: number): void => void k.add(lathe([[r * 1.08, 0], [r * 0.7, h * 0.2]], 4, { ends: ["open", h * 0.8], turn: Math.PI / 4 }), (_x, py) => blend(shade(roof, 0.92), shade(roof, 1.22), py / h), { x, y, z, facet: true });

function village(k: Kit, banner: number, roof: number): void {
  ground(k, 0.435, MEADOW, { sides: 28, seed: 34, wild: 0.035 });
  k.group({ y: 0.028 }, () => {
    // The road runs from the gate to the church and round it.
    way(k, [[0.02, 0.43], [0.0, 0.3], [0.01, 0.2], [0.0, 0.135]], 0.06, PATH);
    way(k, Array.from({ length: 13 }, (_, i) => { const a = HALF + (i / 12) * TAU; return [Math.cos(a) * 0.175, Math.sin(a) * 0.19 - 0.01] as const; }), 0.05, PATH, 0.007);
    // Loose houses, each with its own size and turn, with green between them.
    const houses: readonly (readonly [a: number, r: number, turn: number, look: Partial<HouseLook>])[] = [
      [0.12, 0.325, -0.3, { w: 0.17, chimney: true }],
      [0.92, 0.29, 0.5, { w: 0.13, d: 0.11, wall: 0xe6d2aa }],
      [1.95, 0.3, 1.3, { w: 0.14, d: 0.1, chimney: true }],
      [3.0, 0.335, 0.2, { w: 0.14, h: 0.1, roof: shade(roof, 0.9) }],
      [3.85, 0.32, -0.35, { w: 0.17, roof: THATCH, chimney: true, wall: 0xe6d2aa }],
      [4.62, 0.33, 1.75, { w: 0.145, d: 0.12, h: 0.1, roof: shade(roof, 1.08) }],
      [5.45, 0.335, 0.2, { w: 0.165, roof: 0xb8704a, chimney: true }],
    ];
    for (const [a, r, turn, look] of houses) cottage(k, { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: outward(a) + turn }, { d: 0.115, h: 0.08, rise: 0.09, roof, fine: 2, wall: PLASTER, ...look });
    // The church: a nave with buttresses and a steeple.
    k.add(block(0.13, 0.014, 0.25), 0xb8b0a0, { z: -0.015 });
    k.add(block(0.11, 0.11, 0.19), 0xf6eeda, { z: 0.02 });
    k.group({ y: 0.105, z: 0.02, ry: HALF }, () => k.add(pitched(0.205, 0.105, 0.155, 3), tiles(roof, 0.105, 3, 0xf1e8d2), { crisp: true }));
    k.add(block(0.082, 0.26, 0.082), (_x, y) => blend(0xe4d9c2, 0xfcf5e6, y / 0.2), { z: -0.1 });
    k.add(block(0.092, 0.012, 0.092), 0xd9ceb8, { y: 0.25, z: -0.1 });
    steeple(k, 0, 0.26, -0.1, 0.07, 0.2, roof);
    k.add(panel(0.036, 0.062), 0x6b4426, { z: 0.1165 });
    k.add(new CircleGeometry(0.017, 7), 0x9fd8ff, { y: 0.135, z: 0.1245, glow: true });
    for (const s of [-1, 1]) {
      for (const z of [-0.03, 0.025, 0.08]) k.add(panel(0.018, 0.046), LIGHT, { x: s * 0.056, y: 0.036, z, ry: s * HALF, glow: true });
      for (const z of [-0.002, 0.053]) k.add(block(0.016, 0.085, 0.014), 0xdfd4bd, { x: s * 0.058, z });
      k.add(panel(0.022, 0.04), LIGHT, { x: s * 0.042, y: 0.18, z: -0.1, ry: s * HALF, glow: true });
    }
    for (const [z, ry] of [[-0.058, 0], [-0.142, Math.PI]] as const) k.add(panel(0.022, 0.04), LIGHT, { y: 0.18, z, ry, glow: true });
    k.add(crystal(0.013, 0.05, 4, 0.5), GOLD, { y: 0.45, z: -0.1, shine: 0.5 });
    windmill(k, -0.315, 0.205, -0.35, roof);
    well(k, 0.115, 0.15, 0x9a6b3c);
    field(k, 0.17, 0.335, 0.14, 0.11, -0.4, 0xecc858);
    field(k, -0.385, -0.02, 0.07, 0.1, 0.1, 0x8fb84a);
    fence(k, [[0.08, 0.36], [0.1, 0.275], [0.19, 0.245], [0.27, 0.3]]);
    for (const [x, z, h] of [[0.2, -0.13, 0.15], [-0.17, -0.17, 0.16], [0.4, 0.12, 0.14], [-0.225, 0.325, 0.13], [0.09, -0.4, 0.13], [-0.12, -0.38, 0.15], [0.395, -0.1, 0.13], [-0.21, 0.03, 0.12]] as const) gardenTree(k, x, z, h, x > 0 ? 0x69a041 : 0x558f3a);
    for (const [x, z, t] of [[0.3, 0.19, 0.5], [-0.05, 0.38, 0.2], [0.02, -0.26, 0]] as const) shrub(k, x, z, 0.022, 0x5a9440, 1.8, t);
  });
  flag(k, banner, 0.46, { x: -0.115, z: 0.15 }, 0.17);
}

function town(k: Kit, banner: number, roof: number, hidden: boolean): void {
  ground(k, 0.47, COBBLE, { sides: 30, seed: 36, wild: 0.012 });
  k.group({ y: 0.028 }, () => {
    way(k, [[0, 0.46], [0.01, 0.34], [0, 0.22], [0, 0.06]], 0.1, 0xd6cab2);
    quarter(k, 13, 0.385, HALF, 1, 0.108, roof, 37, { fine: hidden ? 0 : 1, hidden }, gateSide(0.3));
    quarter(k, 7, 0.23, HALF + 0.45, 0.95, 0.13, roof, 41, {}, gateSide(0.35));
    // The hall with its clock tower, and a market before it.
    k.add(block(0.2, 0.17, 0.12), 0xf0e2c2, { z: -0.05 });
    k.group({ y: 0.165, z: -0.05 }, () => k.add(pitched(0.222, 0.115, 0.158, 3, false, 0.012), tiles(roof, 0.115, 3, 0xe9dab8), { crisp: true }));
    for (const x of [-0.075, 0.075]) {
      k.add(panel(0.022, 0.05), LIGHT, { x, y: 0.1, z: 0.0115, glow: true });
      k.add(panel(0.026, 0.095), banner, { x: x * 0.6, y: 0.055, z: 0.0115 });
    }
    k.add(block(0.09, 0.52, 0.09), (_x, y) => blend(0xb9b2a4, 0xe6e0d2, y / 0.4), { z: -0.05 });
    for (const [y, w] of [[0.37, 0.1], [0.51, 0.112]] as const) k.add(block(w, 0.02, w), 0xeee8da, { y, z: -0.05 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(crystal(0.011, 0.06, 4, 0.6), 0xe6e0d2, { x: x * 0.046, y: 0.52, z: -0.05 + z * 0.046 });
    steeple(k, 0, 0.528, -0.05, 0.08, 0.225, roof);
    for (let i = 0; i < 4; i++) k.group({ z: -0.05, ry: i * HALF }, () => {
      k.add(new CircleGeometry(0.034, 10), GOLD, { y: 0.445, z: 0.0455, shine: 0.4 });
      k.add(new CircleGeometry(0.027, 10), 0xfff0b8, { y: 0.445, z: 0.0465, glow: true });
      k.add(panel(0.004, 0.02), 0x4a3420, { y: 0.445, z: 0.0472, rz: 0.5 });
    });
    for (const [x, z, c, t] of [[0.095, 0.125, banner, 0.2], [-0.095, 0.115, 0xf4ecd8, -0.2], [0.075, 0.215, 0xf4ecd8, -0.1], [-0.085, 0.21, banner, 0.15]] as const) k.group({ x, z, ry: t }, () => {
      for (let i = 0; i < 4; i++) k.add(gable(0.022, 0.028, 0.072), i % 2 ? 0xfff6e4 : c, { x: (i - 1.5) * 0.022, y: 0.052 });
      k.add(block(0.074, 0.03, 0.046), WOOD);
    });
    for (const [x, z, h] of [[0.16, 0.12, 0.13], [-0.155, 0.13, 0.14], [0.14, -0.14, 0.14], [-0.15, -0.13, 0.13]] as const) gardenTree(k, x, z, h);
    if (!hidden) for (const [x, z] of [[0.13, 0.43], [-0.135, 0.43]] as const) gardenTree(k, x, z, 0.12, 0x558f3a);
  });
  flag(k, banner, 0.88, { z: -0.05 }, 0.18);
  for (const s of [-1, 1]) flag(k, banner, 0.3, { x: s * 0.075, z: 0.42 }, 0.12);
}

function city(k: Kit, banner: number, roof: number, hidden: boolean): void {
  ground(k, 0.49, COBBLE, { sides: hidden ? 20 : 30, seed: 38, wild: 0.008 });
  k.group({ y: 0.028 }, () => {
    way(k, [[0, 0.48], [0.01, 0.34], [0, 0.2]], 0.11, 0xd6cab2);
    quarter(k, 16, 0.415, HALF, 0.94, 0.115, roof, 42, { hidden }, gateSide(0.25));
    quarter(k, 10, 0.285, HALF + 0.3, 0.92, 0.165, roof, 47, { hidden: true }, gateSide(0.3));
    // The cathedral on its terrace: nave, crossing dome and two towers to the front.
    k.add(block(0.32, 0.06, 0.36), 0xd2c9b6, { z: -0.03 });
    const white: Paint = (_x, y) => blend(0xdfd5c0, 0xfcf6e8, y / 0.16);
    k.group({ y: 0.06, z: -0.03, s: [1.08, 1.3, 1.04] }, () => {
      k.add(block(0.15, 0.24, 0.3), white);
      k.group({ y: 0.235, ry: HALF }, () => k.add(pitched(0.32, 0.12, 0.19, 2), tiles(roof, 0.12, 2, 0xf2ead8), { crisp: true }));
      k.add(block(0.27, 0.19, 0.1), white, { z: -0.05 });
      k.group({ y: 0.185, z: -0.05 }, () => k.add(pitched(0.28, 0.09, 0.13, 2), tiles(roof, 0.09, 2, 0xf2ead8), { crisp: true }));
      k.add(drum(0.078, 0.078, 0.14, 10, true), 0xf6f0e0, { y: 0.27, z: -0.05 });
      k.add(lathe([[0.088, 0], [0.088, 0.012], [0.082, 0.05], [0.052, 0.092]], 10, { ends: ["open", 0.024] }), (_x, y) => blend(0xd9982e, 0xffdc7a, y / 0.1), { y: 0.405, z: -0.05, shine: 0.6 });
      k.add(crystal(0.014, 0.085, 4, 0.5), GOLD, { y: 0.515, z: -0.05, shine: 0.5 });
      for (const s of [-1, 1]) {
        k.add(block(0.075, 0.42, 0.075), white, { x: s * 0.085, z: 0.14 });
        k.add(block(0.085, 0.014, 0.085), 0xe6dcc6, { x: s * 0.085, y: 0.408, z: 0.14 });
        steeple(k, s * 0.085, 0.42, 0.14, 0.062, 0.235, roof);
        k.add(panel(0.024, 0.08), LIGHT, { x: s * 0.085, y: 0.27, z: 0.1785, glow: true });
        for (const z of [0.02, 0.08]) k.add(panel(0.022, 0.1), LIGHT, { x: s * 0.0765, y: 0.07, z, ry: s * HALF, glow: true });
      }
      k.add(panel(0.05, 0.09), 0x6b4426, { z: 0.151 });
      k.add(new CircleGeometry(0.03, 8), 0x9fd8ff, { y: 0.17, z: 0.1515, glow: true });
    });
    tower(k, 0.27, -0.27, 0.052, 0.46, roof);
    tower(k, -0.28, -0.25, 0.054, 0.54, roof);
    tower(k, 0.33, 0.14, 0.047, 0.34, roof);
    tower(k, -0.34, 0.12, 0.048, 0.38, roof);
  });
  flag(k, banner, 0.8, { x: -0.28, z: -0.25 }, 0.18);
  if (hidden) return;
  flag(k, banner, 0.71, { x: 0.27, z: -0.27 }, 0.18);
  for (const s of [-1, 1]) flag(k, banner, 0.3, { x: s * 0.085, z: 0.45 }, 0.13);
}

/** A battlement: teeth along a wall of length `w`. */
function teeth(k: Kit, w: number, y: number, z: number, n: number, colour: number, size = 0.022): void {
  for (let i = 0; i < n; i++) k.add(block(size, size, size * 1.1), colour, { x: ((i + 0.5) / n - 0.5) * w, y, z });
}

/** The rock of the fortress: buttresses and ledges, level on top, and a flight of steps cut into its front. */
function rock(k: Kit): void {
  const n = 30;
  const row = (r: number, y: number, rough: number): V3[] => Array.from({ length: n + 1 }, (_, i): V3 => {
    const a = (i / n) * TAU;
    const w = r * (1 + (Math.sin(a * 5 + 1) * 0.5 + (rnd(i % n, 61 + Math.round(y * 90)) - 0.5)) * rough);
    return [Math.cos(a) * w, y + (rnd(i % n, 62) - 0.5) * rough * 0.12, Math.sin(a) * w];
  });
  const crag: Paint = (x, y, z, m) => (m.y > 0.75 ? 0x9fa06c : blend(0x7e7468, 0xbcb2a2, y / 0.17 + (Math.sin(x * 40 + z * 31) * 0.5 + 0.5) * 0.25));
  k.add(sheet([[...row(0.0001, 0.17, 0)], row(0.362, 0.17, 0.01), row(0.372, 0.115, 0.06), row(0.41, 0.085, 0.09), row(0.42, 0.03, 0.08), row(0.45, -0.03, 0.05)], 0), crag, { facet: true });
  for (let i = 0; i < 7; i++) k.add(block(0.115 - i * 0.003, 0.024 * (i + 1) + 0.03, 0.03), (_x, y) => shade(0xcfc7b6, y > 0.05 ? 1.03 : 0.8), { y: -0.03, z: 0.462 - i * 0.026 });
}

function fortress(k: Kit, banner: number, roof: number): void {
  ground(k, 0.485, 0x9fa06c, { sides: 28, seed: 39, wild: 0.02 });
  rock(k);
  const wall: Paint = (_x, y) => blend(0xa49d90, 0xded9cc, y / 0.16);
  k.group({ y: 0.17 }, () => {
    // The curtain wall: six sides, a round tower at each corner, the gate to the front.
    const r = 0.31;
    around(6, r, (x, z, a, i) => {
      tower(k, x, z, 0.055, 0.27, roof, { sides: 9 });
      const b = a + TAU / 12;
      const far = r * Math.cos(TAU / 12);
      k.group({ x: Math.cos(b) * far, z: Math.sin(b) * far, ry: outward(b) }, () => {
        k.add(block(r * 0.98, 0.17, 0.04), wall);
        k.add(block(r * 0.8, 0.012, 0.052), 0xe8e2d4, { y: 0.15 });
        teeth(k, r * 0.8, 0.17, 0.009, 5, 0xe4dfd2, 0.024);
        if (i !== 1) return;
        k.add(block(0.15, 0.23, 0.075), wall);
        k.add(block(0.16, 0.014, 0.088), 0xe8e2d4, { y: 0.216 });
        teeth(k, 0.15, 0.23, 0.028, 4, 0xe4dfd2, 0.024);
        k.add(faces([[[-0.042, 0, 0], [0.042, 0, 0], [0.042, 0.085, 0], [0.024, 0.12, 0], [-0.024, 0.12, 0], [-0.042, 0.085, 0]]]), 0xcfc8b8, { z: 0.0385 });
        k.add(faces([[[-0.032, 0, 0], [0.032, 0, 0], [0.032, 0.08, 0], [0.018, 0.108, 0], [-0.018, 0.108, 0], [-0.032, 0.08, 0]]]), 0x5b3a22, { z: 0.0395 });
        for (const x of [-0.011, 0.011]) k.add(panel(0.0035, 0.1), 0x2c1c12, { x, z: 0.0402 });
        for (const s of [-1, 1]) k.add(faces([[[-0.012, 0.03, 0], [0, 0.012, 0], [0.012, 0.03, 0], [0.012, 0.13, 0], [-0.012, 0.13, 0]]]), banner, { x: s * 0.058, y: 0.07, z: 0.0395, glow: true });
      });
    }, 0);
    // The keep and the wizard's own tower, with a light that never goes out.
    k.add(block(0.2, 0.4, 0.17), (_x, y) => blend(0xaaa396, 0xece7da, y / 0.36), { x: -0.045, z: -0.03 });
    k.group({ x: -0.045, z: -0.03 }, () => {
      k.add(block(0.214, 0.022, 0.184), 0xe8e2d4, { y: 0.375 });
      for (const s of [0.078, -0.078]) teeth(k, 0.2, 0.397, s, 5, 0xe8e3d6, 0.025);
      for (const s of [0.09, -0.09]) k.group({ ry: HALF }, () => teeth(k, 0.1, 0.397, s, 2, 0xe8e3d6, 0.025));
    });
    for (const [x, y] of [[-0.1, 0.26], [-0.045, 0.26], [0.01, 0.26], [-0.1, 0.16], [0.01, 0.16]] as const) k.add(panel(0.022, 0.045), LIGHT, { x, y, z: 0.0565, glow: true });
    for (const [x, y] of [[-0.09, 0.27], [0, 0.27], [-0.045, 0.17]] as const) k.add(panel(0.022, 0.045), LIGHT, { x, y, z: -0.1165, ry: Math.PI, glow: true });
    tower(k, -0.145, 0.05, 0.046, 0.5, roof, { peak: 2.8 });
    tower(k, 0.06, 0.06, 0.042, 0.44, roof, { peak: 2.8 });
    k.group({ x: 0.08, z: -0.07 }, () => {
      k.add(lathe([[0.09, 0], [0.072, 0.4], [0.067, 0.62], [0.1, 0.675], [0.1, 0.72]], 12, { ends: ["open", 0] }), (_x, y) => (y > 0.66 ? 0xf6f0e2 : blend(0xb8b0a2, 0xefe9dc, y / 0.6)));
      for (const [y, w] of [[0.4, 0.075], [0.695, 0.104]] as const) k.add(lathe([[w, 0], [w, 0.014]], 12, { ends: [0, 0] }), GOLD, { y, shine: 0.6 });
      k.add(lathe([[0.126, 0], [0.08, 0.08], [0.036, 0.19]], 12, { ends: ["open", 0.115] }), (_x, y) => blend(shade(roof, 0.84), shade(roof, 1.24), y / 0.28), { y: 0.717 });
      for (const [y, z] of [[0.3, 0.0785], [0.47, 0.0725], [0.56, 0.0705]] as const) for (const ry of [0, 2.1, 4.2]) k.group({ ry }, () => k.add(panel(0.024, 0.052), 0x9fe8ff, { y, z, rx: -0.03, glow: true }));
      // The light in a claw of gold.
      for (let i = 0; i < 3; i++) k.group({ y: 1.0, ry: i * 2.1 }, () => k.add(sweep([{ at: [0, -0.01, 0.004], w: 0.006 }, { at: [0, 0.03, 0.042], w: 0.006 }, { at: [0, 0.075, 0.034], w: 0.002 }], { sides: 3, ends: ["open", "open"] }), GOLD, { shine: 0.6 }));
      k.add(shape.rock(0.036), 0xc8f4ff, { y: 1.055, s: [1, 1.4, 1], glow: true });
    });
  });
  for (const [x, z, a, w] of [[-0.31, 0.3, 0.7, 0.13], [0.33, 0.285, -0.7, 0.12], [-0.432, 0.03, 1.5, 0.11], [0.432, -0.02, -1.5, 0.12]] as const) cottage(k, { x: x * 0.98, y: 0.02, z: z * 0.98, ry: -a }, { w, d: 0.09, h: 0.066, rise: 0.075, roof, fine: 1, chimney: w === 0.12 });
  for (const [x, z, h] of [[-0.2, 0.41, 0.13], [0.4, 0.17, 0.13], [-0.4, -0.18, 0.15], [0.3, -0.35, 0.14], [-0.12, -0.44, 0.13]] as const) k.group({ y: 0.01 }, () => gardenTree(k, x, z, h, 0x5f8f3c));
  flag(k, banner, 0.8, { x: -0.1, z: -0.08 }, 0.22);
}

/** The city walls: eight sides with towers, the gate to the front. `r` is their distance from the middle. */
function walls(k: Kit, r: number, roof: number, banner: number): void {
  const n = 8;
  around(n, r, (x, z, a, i) => {
    k.add(lathe([[0.051, -0.08], [0.042, 0.15], [0.053, 0.16], [0.053, 0.19]], 7, { ends: ["open", 0] }), (_x, y) => (y > 0.155 ? 0xe6e0d2 : blend(0xa39c8f, 0xd3cec2, y / 0.12)), { x, z });
    k.add(spire(0.066, 0.092, 7), (_x, y) => (y > 0.04 ? shade(roof, 1.2) : shade(roof, 0.88)), { x, y: 0.187, z });
    const b = a + TAU / (n * 2);
    const far = r * Math.cos(TAU / (n * 2));
    k.group({ x: Math.cos(b) * far, y: -0.08, z: Math.sin(b) * far, ry: outward(b) }, () => {
      k.add(block(r * 0.77, 0.2, 0.036), (_x, y) => (y > 0.1 ? 0xd2ccbe : 0x9a9386));
      teeth(k, r * 0.6, 0.2, 0.008, 5, 0xe6e0d2);
      if (i !== n / 4) return;
      k.add(block(0.15, 0.27, 0.075), (_x, y) => (y > 0.1 ? 0xded8ca : 0xa39c8f));
      teeth(k, 0.15, 0.27, 0.02, 3, 0xe8e2d4, 0.026);
      k.add(faces([[[-0.04, 0, 0], [0.04, 0, 0], [0.04, 0.085, 0], [0.022, 0.12, 0], [-0.022, 0.12, 0], [-0.04, 0.085, 0]]]), 0x5b3a22, { y: 0.08, z: 0.0385 });
      k.add(panel(0.05, 0.05), banner, { y: 0.21, z: 0.0385, glow: true });
    });
  }, HALF - (TAU * 2.5) / n);
}

const TIERS: Readonly<Record<CityTier, { build: (k: Kit, banner: number, roof: number, hidden: boolean) => void; size: number; wide: number }>> = {
  outpost: { build: outpost, size: 1, wide: 0.3 },
  hamlet: { build: hamlet, size: 0.95, wide: 0.36 },
  village: { build: village, size: 0.93, wide: 0.4 },
  town: { build: town, size: 0.94, wide: 0.44 },
  city: { build: city, size: 1, wide: 0.48 },
  fortress: { build: fortress, size: 1, wide: 0.49 },
};
/** Walls stand no further out than this: they must stay on their tile. */
const WALL_AT = 0.47;

export function buildCity(k: Kit, tier: CityTier, banner: number, walled: boolean): void {
  const { build, size, wide } = TIERS[tier];
  // With walls the houses move together to make room inside them.
  const r = Math.min(WALL_AT, wide + 0.05);
  k.group({ s: size * (walled ? Math.min(1, (r - 0.035) / wide) : 1) }, () => build(k, banner, shade(banner, 0.95), walled));
  if (walled) walls(k, r, shade(banner, 0.95), banner);
}
