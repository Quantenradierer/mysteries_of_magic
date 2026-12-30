// The buildings of the city view and the building icons: one model for each building of the game, about 1 wide, the door to
// +z, standing on y = 0. Made with the game's kit, finer than the models of map and battlefield: they are only looked at here.
// Walls, roofs, doors and windows are in `masonry.ts`, goods and tools in `props.ts`.
import { CylinderGeometry } from "three";
import { Kit, type ModelGeometry, type Placed, shape } from "../src/map3d/kit";
import {
  archStones, ball, battlements, beam, block, both, box, BRICK, chance, chimney, column, COPPER, cylinder, disc, dome, door, flag, gablet, gem, GOLD, GREEN,
  HALF, hall, hoop, IRON, lantern, lathe, LIT, MARBLE, medal, PALE, peak, PLANK, plate, plinth, RED, rod, roof, roundTower, slab, SLATE, STEEL, steps, STONE, sweep,
  temple, THATCH, TILE, TIMBER, times, tone, type Wall, walls, window,
} from "./masonry";
import { anvil, awning, barrel, basket, boat, book, brazier, coins, crate, cross, crown, fire, flask, gear, hammer, hay, heap, log, pot, sack, shield, spear, stall, sword, target, tree, water } from "./props";

export { battlements, boat, door, fire, flag, peak, roundTower, walls, window };
const { rock } = shape;
const TURN = Math.PI * 2;
/** Where a door or a window is put before a wall of depth d. */
const FRONT = (d: number): number => d / 2 + 0.012;
/** Uprights and rails: a rack for spears, a pen for animals. */
function fence(k: Kit, long: number, h: number, posts: number, at: Placed, rails = 2): void {
  k.group(at, () => {
    times(posts, (i) => { const x = (i / (posts - 1) - 0.5) * long; k.add(beam(0.018, h, 0.018), tone(TIMBER, 0.9 + chance(i, h) * 0.25), { x, y: h / 2 }).add(slab([[-0.009, 0], [0.009, 0], [0, 0.012]], 0.018), TIMBER, { x, y: h, z: -0.009 }); });
    times(rails, (i) => k.add(beam(long + 0.03, 0.016, 0.01, 0.003), tone(PLANK, 0.9 + chance(i, long) * 0.2), { y: h * (0.4 + (i * 0.5) / Math.max(1, rails - 1)), z: 0.012, rz: (chance(i, posts) - 0.5) * 0.03 }));
  });
}
/** Half a barrel about the y axis: the lid of a chest. */
const lid = (r: number, long: number): CylinderGeometry => new CylinderGeometry(r, r, long, 16, 1, false, 0, Math.PI);
/** The head and neck of a horse that looks out of its stall. */
function horse(k: Kit, at: Placed): void {
  k.group(at, () => {
    const coat = 0x9a5a30;
    k.add(sweep([{ at: [0.01, -0.03, -0.01], w: 0.026, h: 0.045 }, { at: [0.005, 0.03, 0.006], w: 0.02, h: 0.03 }, { at: [0, 0.07, 0.02], w: 0.018, h: 0.022 }], { sides: 14 }), coat);
    k.add(sweep([{ at: [0, 0.078, 0.006], w: 0.017 }, { at: [0, 0.068, 0.034], w: 0.02, h: 0.022 }, { at: [0, 0.045, 0.062], w: 0.013, h: 0.015 }, { at: [0, 0.03, 0.08], w: 0.0135, h: 0.0135 }], { sides: 14, ends: [0.01, 0.008] }), coat);
    both((s) => { k.add(sweep([{ at: [s * 0.012, 0.082, 0.012], w: 0.006 }, { at: [s * 0.015, 0.106, 0.012], w: 0.001 }], { sides: 7 }), coat).add(ball(0.0045, 8), 0x140c08, { x: s * 0.018, y: 0.072, z: 0.036, shine: 0.6 }).add(gem(0.0028), 0x140c08, { x: s * 0.008, y: 0.03, z: 0.088 }); });
    times(5, (i) => k.add(rock(0.013, 1), 0x3a2014, { x: 0.004, y: 0.094 - i * 0.023, z: 0.006 - i * 0.006, s: [0.6, 1.3, 1] }));
    k.add(slab([[-0.005, -0.024], [0.005, -0.024], [0.004, 0.014], [-0.004, 0.014]], 0.003), 0xf4ead8, { y: 0.062, z: 0.054, rx: -0.75 });
  });
}
/** Round walls of cut stone without a crown. */
function roundWall(k: Kit, r: number, h: number, colour: number, y: number): void {
  k.add(cylinder(r - 0.004, r - 0.004, h, 36), tone(colour, 0.78), { y: y + h / 2 });
  const [rows, n] = [Math.round(h / 0.058), Math.round((r * TURN) / 0.075)];
  times(rows, (j) => times(n, (i) => k.group({ ry: ((i + (j % 2) / 2) / n) * TURN, y: y + ((j + 0.5) * h) / rows }, () => k.add(block(((r * TURN) / n) * 0.965, h / rows - 0.004, 0.01, 0.003), tone(colour, 0.94 + chance(i, j) * 0.13), { z: r - 0.007 }))));
}
/** Rough stones round the foot of a tower. */
const plinthRound = (k: Kit, r: number): void => times(13, (i) => k.add(rock(0.03 + chance(i, 1) * 0.01), tone(STONE, 0.8 + chance(i, 2) * 0.3), { x: Math.cos((i / 13) * TURN) * r, y: 0.012, z: Math.sin((i / 13) * TURN) * r, s: [1.1, 0.8, 1.1], facet: true }));
/** Bricks in a neat heap. */
const bricks = (k: Kit, n: number, row: number, at: Placed): void => void k.group(at, () => times(n, (i) => { const y = Math.floor(i / row); k.add(beam(0.072, 0.032, 0.042, 0.004), tone(BRICK, 0.88 + chance(i, row) * 0.3), { x: (i % row) * 0.08 + (y % 2) * 0.025, y: 0.017 + y * 0.034, ry: (chance(i, 2) - 0.5) * 0.16 }); }));
/** Rock that grows out of the ground. */
const crag = (k: Kit, all: readonly (readonly [number, number, number, number])[], colour: number): void => all.forEach(([x, y, z, r], n) => {
  const g = rock(r, 3);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [a, b, c] = [p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r];
    // Ledges and clefts, the same for the same corner.
    const f = 1 + 0.07 * Math.sin(a * 7 + n) * Math.sin(b * 6 + c * 5) + 0.05 * Math.sin(b * 17 + a * 4) + (chance(Math.round(a * 60), Math.round(b * 60) + Math.round(c * 60) * 3) - 0.5) * 0.05;
    p.setXYZ(i, p.getX(i) * f, Math.max(-y, p.getY(i) * f), p.getZ(i) * f);
  }
  k.add(g, (_x, py, _z, nn) => tone(colour, 0.78 + (py / r) * 0.2 + Math.max(0, nn.y) * 0.22), { x, y, z, facet: true });
});
/** A long cloth with a sign on it, hung on a wall. */
const banner = (k: Kit, colour: number, w: number, h: number, at: Placed): void => void k.group(at, () => {
  k.add(rod(0.006, 0.006, w + 0.03, 8), TIMBER, { rz: HALF, z: 0.006 });
  both((s) => k.add(ball(0.009, 8), GOLD, { x: s * (w / 2 + 0.018), z: 0.006, shine: 0.8 }));
  k.add(slab([[-w / 2, -h], [0, -h * 0.84], [w / 2, -h], [w / 2, 0], [-w / 2, 0]], 0.006, 0.001), colour).add(slab([[-w * 0.36, -h * 0.72], [w * 0.36, -h * 0.72], [w * 0.36, -h * 0.66], [-w * 0.36, -h * 0.66]], 0.009, 0.001), GOLD).add(slab([[0, -h * 0.55], [w * 0.24, -h * 0.35], [0, -h * 0.15], [-w * 0.24, -h * 0.35]], 0.01, 0.002), GOLD, { shine: 0.5 });
});

export const BUILDINGS: Record<string, (k: Kit) => void> = {
  barracks(k) {
    hall(k, 1.0, 0.32, 0.5, "stone", SLATE, {}, { rise: 0.22 });
    door(k, 0.15, 0.17, { z: FRONT(0.5) });
    for (const x of [-0.38, -0.23, 0.23, 0.38]) window(k, 0.055, 0.1, { x, y: 0.17, z: FRONT(0.5) }, { arch: true, frame: PALE });
    gablet(k, 0.2, SLATE, "stone", { y: 0.322, z: 0.33 }, { h: 0.085, rise: 0.1, deep: 0.3 });
    shield(k, 0.1, RED, { y: 0.388, z: 0.342 });
    both((x) => { flag(k, RED, 0.34, { x: x * 0.42, y: 0.5 }); lantern(k, { x: x * 0.145, y: 0.26, z: FRONT(0.5) }); });
    // A rack of spears against the end wall, and a straw man to practise on.
    k.group({ x: 0.6, z: 0.2, ry: 0.5 }, () => { times(4, (i) => spear(k, 0.36, { x: -0.06 + i * 0.036, z: 0.045, rx: -0.16 })); for (const y of [0.05, 0.2]) k.add(beam(0.17, 0.016, 0.02), TIMBER, { y, z: 0.02 }); both((s) => k.add(beam(0.018, 0.24, 0.018), TIMBER, { x: s * 0.082, y: 0.12 })); });
    shield(k, 0.09, 0x2a5ab0, { x: -0.5, y: 0.075, z: 0.31, rx: -0.3 });
    barrel(k, { x: -0.39, z: 0.31 });
  },
  armory(k) {
    walls(k, 0.86, 0.42, 0.56, "stone");
    plinth(k, 0.86, 0.56);
    battlements(k, 0.86, 0.56, 0.43, STONE);
    door(k, 0.18, 0.2, { z: FRONT(0.56) }, { colour: 0x5a3a24 });
    both((x) => { shield(k, 0.17, x > 0 ? 0x2a5ab0 : RED, { x: x * 0.27, y: 0.25, z: FRONT(0.56) + 0.01 }); });
    both((s) => sword(k, 0.24, { x: s * -0.09, y: 0.345, z: FRONT(0.56) + 0.036 + s * 0.004, rz: s * -0.85 }));
    both((x) => flag(k, 0x2a5ab0, 0.26, { x: x * 0.38, y: 0.48, z: 0.2 }));
    times(2, (i) => { spear(k, 0.26, { x: -0.37 + i * 0.04, z: 0.335, rx: -0.12 }); });
  },
  "fighters-guild"(k) {
    hall(k, 0.62, 0.34, 0.5, "plaster", RED, { x: -0.16 });
    walls(k, 0.26, 0.72, 0.28, "stone", { x: 0.32, z: 0.02 });
    battlements(k, 0.26, 0.28, 0.73, STONE, { x: 0.32, z: 0.02 });
    flag(k, RED, 0.3, { x: 0.32, y: 0.78 }, 0.2);
    door(k, 0.14, 0.17, { x: -0.16, z: FRONT(0.5) });
    gablet(k, 0.2, RED, "plaster", { x: -0.16, y: 0.342, z: 0.33 });
    both((s) => sword(k, 0.23, { x: -0.16 - s * 0.092, y: 0.345, z: 0.378 + s * 0.004, rz: s * 0.8 * -1 }));
    window(k, 0.05, 0.1, { x: 0.32, y: 0.52, z: 0.172 }, { arch: true, frame: PALE });
    banner(k, RED, 0.1, 0.17, { x: 0.32, y: 0.4, z: 0.178 });
    both((s) => window(k, 0.075, 0.08, { x: -0.16 + s * 0.21, y: 0.19, z: FRONT(0.5) }));
    target(k, 0.062, { x: 0.33, z: 0.3 });
    shield(k, 0.09, 0x2a5ab0, { x: -0.46, y: 0.075, z: 0.32, rx: -0.3 });
  },
  "armorers-guild"(k) {
    hall(k, 0.8, 0.36, 0.52, "stone", SLATE);
    door(k, 0.16, 0.19, { x: -0.16, z: FRONT(0.52) });
    window(k, 0.12, 0.1, { x: 0.18, y: 0.2, z: FRONT(0.52) }, { frame: PALE });
    chimney(k, { x: 0.28, y: 0.42, z: -0.08 }, 0.26);
    anvil(k, { x: 0.52, z: 0.3 });
    hammer(k, 0.1, { x: 0.53, y: 0.17, z: 0.33, rz: 1.45, ry: 0.4 });
    gablet(k, 0.2, SLATE, "stone", { x: -0.16, y: 0.362, z: 0.34 });
    // A helmet as the sign of the house.
    k.group({ x: -0.16, y: 0.43, z: 0.345, s: 0.72 }, () => {
      k.add(lathe([[0.062, -0.07], [0.068, -0.035], [0.07, 0], [0.065, 0.028], [0.05, 0.055], [0.026, 0.074], [0.004, 0.08]], 28), STEEL, { shine: 0.9 }).add(hoop(0.068, 0.005), tone(STEEL, 0.8), { y: -0.012, rx: HALF, shine: 0.9 });
      k.add(box(0.11, 0.012, 0.012), 0x15151a, { y: 0.004, z: 0.063 }).add(beam(0.012, 0.13, 0.014), GOLD, { y: -0.01, z: 0.07, shine: 0.8 });
      times(4, (i) => both((s) => k.add(gem(0.0045), 0x15151a, { x: s * 0.024, y: -0.028 - i * 0.012, z: 0.068 })));
      k.add(sweep([[0, 0.075, 0.04], [0, 0.11, 0.0], [0, 0.09, -0.06], [0, 0.03, -0.09]].map((at, i) => ({ at: at as [number, number, number], w: 0.012, h: [0.01, 0.02, 0.02, 0.008][i]! })), { sides: 10 }), RED);
    });
    // A breastplate on a stand.
    k.group({ x: -0.42, z: 0.32 }, () => { k.add(rod(0.007, 0.009, 0.2, 8), TIMBER, { y: 0.1 }).add(beam(0.09, 0.012, 0.04), TIMBER, { y: 0.006 }).add(sweep([{ at: [0, 0.09, 0], w: 0.034, h: 0.024 }, { at: [0, 0.13, 0], w: 0.036, h: 0.026 }, { at: [0, 0.17, 0], w: 0.05, h: 0.034 }, { at: [0, 0.2, 0], w: 0.044, h: 0.026 }, { at: [0, 0.215, 0], w: 0.02, h: 0.016 }], { sides: 20 }), STEEL, { shine: 0.85 }).add(hoop(0.036, 0.004), GOLD, { y: 0.11, rx: HALF, s: [1, 0.74, 1], shine: 0.8 }); both((s) => k.add(ball(0.02, 12), STEEL, { x: s * 0.05, y: 0.192, shine: 0.85 })); });
    barrel(k, { x: 0.32, z: 0.33 });
    sword(k, 0.12, { x: 0.32, y: 0.17, z: 0.33, rz: Math.PI - 0.15 });
  },
  "war-college"(k) {
    walls(k, 0.5, 0.42, 0.48, "stone");
    battlements(k, 0.5, 0.48, 0.43, STONE);
    both((x) => {
      walls(k, 0.26, 0.6, 0.34, "stone", { x: x * 0.38, z: 0.06 });
      plinth(k, 0.26, 0.34, 0.05, tone(STONE, 0.86), { x: x * 0.38, z: 0.06 });
      battlements(k, 0.26, 0.34, 0.61, STONE, { x: x * 0.38, z: 0.06 });
      flag(k, RED, 0.28, { x: x * 0.38, y: 0.66, z: 0.06 });
      window(k, 0.05, 0.12, { x: x * 0.38, y: 0.46, z: 0.242 }, { arch: true, frame: PALE });
      banner(k, 0x2a5ab0, 0.1, 0.19, { x: x * 0.38, y: 0.31, z: 0.246 });
      lantern(k, { x: x * 0.15, y: 0.28, z: FRONT(0.48) });
    });
    door(k, 0.17, 0.2, { z: FRONT(0.48) });
    shield(k, 0.13, 0x2a5ab0, { y: 0.375, z: FRONT(0.48) + 0.02 });
    both((s) => sword(k, 0.3, { x: s * -0.11, y: 0.28, z: FRONT(0.48) + 0.008 + s * 0.004, rz: s * -0.8 }));
  },
  smithy(k) {
    hall(k, 0.62, 0.32, 0.5, "stone", SLATE, { x: -0.1 });
    chimney(k, { x: 0.13, y: 0.3, z: -0.06 }, 0.46, { r: 0.075, colour: 0x8a7868 });
    k.group({ x: -0.08, z: FRONT(0.5) }, () => {
      // The open hearth.
      k.add(box(0.22, 0.155, 0.012), 0x2a1a14, { y: 0.077 }).add(cylinder(0.11, 0.11, 0.012, 28), 0x2a1a14, { y: 0.155, rx: HALF });
      archStones(k, 0.11, 0.036, 0.04, PALE, 9, { y: 0.155, z: -0.004 });
      both((s) => times(3, (i) => k.add(block(i % 2 ? 0.055 : 0.042, 0.049, 0.04), tone(PALE, 0.9 + chance(i, s) * 0.16), { x: s * (0.11 + (i % 2 ? 0.0275 : 0.021)), y: 0.026 + i * 0.052, z: -0.004 })));
      k.add(beam(0.34, 0.03, 0.09, 0.005), tone(STONE, 0.85), { y: 0.015, z: 0.03 });
      times(9, (i) => k.add(rock(0.018), i % 3 ? 0x2a2422 : 0xff7a2a, { x: (i / 8 - 0.5) * 0.18, y: 0.036, z: 0.03 + chance(i, 2) * 0.02, facet: true, glow: i % 3 === 0 }));
      fire(k, 0.85, { y: 0.03, z: 0.03 });
    });
    window(k, 0.06, 0.08, { x: -0.33, y: 0.19, z: FRONT(0.5) }, { frame: PALE });
    anvil(k, { x: 0.4, z: 0.24 });
    hammer(k, 0.13, { x: 0.45, y: 0.17, z: 0.25, rz: 1.25 });
    barrel(k, { x: -0.5, z: 0.22 });
    for (const [x, a] of [[-0.012, 0.2], [0.014, -0.25]] as const) k.add(rod(0.004, 0.004, 0.13, 6), 0x5a626c, { x: -0.5 + x, y: 0.13, z: 0.22, rz: a, shine: 0.6 });
    // Horseshoes and tongs on the wall, coal and iron bars on the ground.
    for (const x of [0.14, 0.185]) k.add(hoop(0.018, 0.005, Math.PI * 1.45), STEEL, { x, y: 0.21, z: FRONT(0.5) + 0.004, rz: Math.PI * 0.775, shine: 0.8 });
    k.add(beam(0.1, 0.012, 0.012), TIMBER, { x: 0.162, y: 0.245, z: FRONT(0.5) });
    times(12, (i) => k.add(rock(0.022 + chance(i, 1) * 0.012), tone(0x3a3638, 0.8 + chance(i, 2) * 0.5), { x: 0.24 + (i % 4) * 0.026 - 0.03, y: 0.014 + Math.floor(i / 8) * 0.024, z: 0.29 + Math.floor((i % 8) / 4) * 0.03, facet: true }));
  },
  stables(k) {
    hall(k, 0.9, 0.32, 0.5, "planks", 0x8a4a30, {}, { rise: 0.28, fine: 1.15 });
    both((s) => k.group({ x: s * 0.22, z: FRONT(0.5) }, () => {
      // Two doors with crossed boards; the upper half of the right one stands open.
      k.add(box(0.24, 0.25, 0.012), 0x2a1a14, { y: 0.125 });
      times(6, (i) => k.add(block(0.038, s > 0 ? 0.13 : 0.25, 0.014, 0.003), tone(0xb0402c, 0.88 + chance(i, s) * 0.24), { x: (i - 2.5) * 0.04, y: s > 0 ? 0.065 : 0.125, z: 0.006 }));
      const high = s > 0 ? 0.13 : 0.25;
      const lean = Math.atan2(high - 0.03, 0.22);
      both((r) => k.add(beam(Math.hypot(0.22, high - 0.03), 0.022, 0.012), 0xf0e0c0, { y: high / 2, z: 0.024 + r * 0.001, rz: r * lean }));
      for (const y of [0.012, high - 0.012]) k.add(beam(0.24, 0.024, 0.014), 0xf0e0c0, { y, z: 0.024 });
      both((x) => { k.add(beam(0.024, high, 0.014), 0xf0e0c0, { x: x * 0.11, y: high / 2, z: 0.024 }); k.add(beam(0.026, 0.27, 0.036), TIMBER, { x: x * 0.134, y: 0.135, z: 0.008 }); });
      k.add(beam(0.31, 0.03, 0.042), TIMBER, { y: 0.268, z: 0.008 });
      if (s > 0) horse(k, { y: 0.15, z: 0.02 });
    }));
    hay(k, 0.1, 0.16, { x: 0.6, y: 0.1, z: 0.12 });
    gablet(k, 0.18, 0x8a4a30, "planks", { y: 0.322, z: 0.33 });
    k.add(hoop(0.04, 0.012, Math.PI * 1.4, 7, 28), STEEL, { y: 0.4, z: 0.345, rz: Math.PI * 0.8, shine: 0.9 });
    times(6, (i) => { const a = Math.PI * (0.93 + i * 0.227); k.add(gem(0.005), 0x2a2e36, { x: Math.cos(a) * 0.04, y: 0.4 + Math.sin(a) * 0.04, z: 0.356 }); });
    fence(k, 0.24, 0.13, 4, { x: -0.59, z: 0.3 });
    // A trough, and a fork for the hay.
    k.group({ x: -0.0, z: 0.335 }, () => { k.add(beam(0.15, 0.012, 0.05), 0x8a5c30, { y: 0.03 }).add(box(0.14, 0.004, 0.044), 0x4a9ac8, { y: 0.058, shine: 0.4 }); both((s) => { k.add(beam(0.16, 0.044, 0.008, 0.002), PLANK, { y: 0.045, z: s * 0.027 }); k.add(beam(0.008, 0.044, 0.054, 0.002), PLANK, { x: s * 0.076, y: 0.045 }); k.add(beam(0.014, 0.03, 0.05), TIMBER, { x: s * 0.055, y: 0.015 }); }); });
    k.group({ x: 0.47, z: 0.27, rz: -0.14 }, () => { k.add(rod(0.006, 0.007, 0.3, 8), 0xb8844a, { y: 0.15 }).add(rod(0.004, 0.004, 0.044, 6), IRON, { y: 0.3, rz: HALF, shine: 0.6 }); for (const x of [-0.02, 0, 0.02]) k.add(rod(0.0015, 0.0035, 0.055, 6), IRON, { x, y: 0.328, shine: 0.6 }); });
  },
  "sky-beast-stables"(k) {
    hall(k, 0.8, 0.34, 0.54, "marble", 0x7a4ac0, {}, { rise: 0.28, trim: 0xd8a840, fine: 1.12 });
    k.group({ z: FRONT(0.54) }, () => {
      k.add(box(0.26, 0.2, 0.034), 0x2a1a5a, { y: 0.1 }).add(cylinder(0.13, 0.13, 0.02, 32), 0x2a1a5a, { y: 0.2, rx: HALF });
      k.add(hoop(0.145, 0.016, Math.PI, 6, 40), GOLD, { y: 0.2, shine: 0.8 }).add(hoop(0.166, 0.006, Math.PI, 6, 48), tone(GOLD, 0.85), { y: 0.2, shine: 0.8 });
      both((x) => { k.add(lathe([[0.024, 0], [0.024, 0.012], [0.017, 0.022], [0.015, 0.17], [0.024, 0.184], [0.024, 0.2]], 16), GOLD, { x: x * 0.145, shine: 0.8 }); times(4, (i) => k.add(hoop(0.0165, 0.003, TURN, 4, 10), 0xfff0c0, { x: x * 0.145, y: 0.045 + i * 0.036, rx: HALF + 0.3, shine: 0.7 })); });
      // Stars behind the gate, and a magic light.
      times(14, (i) => k.add(gem(0.004 + chance(i, 5) * 0.004), 0xd8c0ff, { x: (chance(i, 1) - 0.5) * 0.2, y: 0.05 + chance(i, 2) * 0.24, z: 0.019, glow: true }));
      k.add(ball(0.035, 18), 0x9adcff, { y: 0.16, z: 0.02, glow: true }).add(hoop(0.054, 0.004), GOLD, { y: 0.16, z: 0.02, rx: 1.15, rz: 0.3, shine: 0.85 });
    });
    // Wings over the gate, every feather by itself.
    k.add(ball(0.03, 16), GOLD, { y: 0.455, z: 0.392, shine: 0.8 });
    gablet(k, 0.18, 0x7a4ac0, "marble", { y: 0.392, z: 0.34 }, { h: 0.075, rise: 0.1, trim: 0xd8a840 });
    both((s) => k.group({ x: s * 0.022, y: 0.45, z: 0.38 }, () => times(3, (row) => times(8 - row, (i) => {
      const a = 0.28 + i * 0.17 + row * 0.05;
      const long = (0.21 - i * 0.012) * (1 - row * 0.27);
      k.add(slab([[0, -0.012], [long * 0.8, -0.013], [long, 0], [long * 0.8, 0.011], [0, 0.01]], 0.005, 0.002), tone(0xffffff, 1 - (i % 2) * 0.05 - row * 0.02), { z: row * 0.007 + i * 0.0012, ry: s > 0 ? 0 : Math.PI, rz: 0.62 - a });
    }))));
    both((x) => { roundTower(k, 0.09, 0.42, MARBLE, { x: x * 0.46, z: 0.2 }); peak(k, 0.13, 0.26, 0x5a34a0, { x: x * 0.46, y: 0.42, z: 0.2 }); window(k, 0.036, 0.07, { x: x * 0.46, y: 0.24, z: 0.296 }, { arch: true, frame: 0xd8a840 }); banner(k, 0x7a4ac0, 0.075, 0.15, { x: x * 0.26, y: 0.27, z: FRONT(0.54) - 0.004 }); });
  },
  "beastkeepers-guild"(k) {
    hall(k, 0.56, 0.32, 0.46, "logs", GREEN, { x: -0.2 });
    door(k, 0.13, 0.16, { x: -0.2, z: FRONT(0.46) + 0.03 });
    k.group({ x: 0.36, z: 0 }, () => {
      // The old tree with its roots, its hollow and its lights.
      k.add(lathe([[0.13, 0], [0.095, 0.05], [0.077, 0.12], [0.07, 0.25], [0.074, 0.4], [0.11, 0.56]], 20), (x, y, z) => tone(0x7a5230, 0.8 + 0.4 * chance(Math.round(Math.atan2(x, z) * 6 + y * 5), 2)));
      times(7, (i) => { const a = i * 0.9 + 0.3; k.add(sweep([{ at: [Math.cos(a) * 0.06, 0.1, Math.sin(a) * 0.06], w: 0.02 }, { at: [Math.cos(a) * 0.12, 0.03, Math.sin(a) * 0.12], w: 0.022 }, { at: [Math.cos(a) * 0.19, 0.004, Math.sin(a) * 0.19], w: 0.008 }], { sides: 8 }), tone(0x7a5230, 0.85 + chance(i, 1) * 0.25)); });
      times(5, (i) => { const a = i * 1.26; k.add(sweep([{ at: [Math.cos(a) * 0.04, 0.46, Math.sin(a) * 0.04], w: 0.03 }, { at: [Math.cos(a) * 0.15, 0.62, Math.sin(a) * 0.12], w: 0.014 }], { sides: 8 }), 0x7a5230); });
      k.add(ball(0.03, 14), 0x1c120c, { y: 0.3, z: 0.062, s: [0.8, 1.3, 0.5] }).add(hoop(0.029, 0.008, TURN, 6, 18), 0x8a6238, { y: 0.3, z: 0.07, s: [0.85, 1.35, 1] }).add(ball(0.009, 8), 0xd0ff90, { y: 0.295, z: 0.078, glow: true });
      crown(k, [[0, 0.76, 0, 0.24], [0.19, 0.66, 0.06, 0.16], [-0.2, 0.66, 0.05, 0.17], [0.05, 0.94, -0.02, 0.16], [0, 0.66, 0.17, 0.15]], 0x5aa838, 7);
      times(9, (i) => { const [x, y] = [(chance(i, 1) - 0.5) * 0.5, 0.56 + chance(i, 2) * 0.42]; k.add(ball(0.018, 10), 0xd0ff90, { x, y, z: 0.27 + chance(i, 3) * 0.05 - Math.abs(x) * 0.3, glow: true }); });
    });
    both((s) => window(k, 0.07, 0.08, { x: -0.2 + s * 0.19, y: 0.18, z: FRONT(0.46) + 0.03 }, { flowers: true }));
    // A wreath over the door, and mushrooms.
    times(14, (i) => { const a = (i / 14) * TURN; k.add(rock(0.015), tone(0x4f9a3a, 0.8 + chance(i, 1) * 0.4), { x: -0.2 + Math.cos(a) * 0.042, y: 0.315 + Math.sin(a) * 0.042, z: 0.292 }).add(gem(0.006), [0xf0506a, 0xffd84a][i % 2]!, { x: -0.2 + Math.cos(a) * 0.044, y: 0.315 + Math.sin(a) * 0.044, z: 0.306 }); });
    for (const [x, z, s] of [[0.1, 0.3, 1], [0.14, 0.34, 0.7], [-0.47, 0.31, 0.9], [0.06, 0.34, 0.6]] as const) k.group({ x, z, s }, () => { k.add(lathe([[0.014, 0], [0.01, 0.02], [0.012, 0.045]], 10), 0xf0e4c8).add(lathe([[0.012, 0.036], [0.036, 0.04], [0.032, 0.056], [0.016, 0.07], [0.002, 0.074]], 16), 0xd8483a); times(6, (i) => k.add(gem(0.005), 0xfff8f0, { x: Math.cos(i * 1.05) * 0.025, y: 0.06, z: Math.sin(i * 1.05) * 0.025 })); });
  },
  sawmill(k) {
    hall(k, 0.58, 0.32, 0.46, "planks", 0x8a6238, { x: -0.12 });
    k.group({ x: 0.3, y: 0.24, z: 0.1, ry: HALF }, () => {
      // The wheel: two rims, spokes, and a bucket on every step.
      both((s) => { k.add(hoop(0.2, 0.011, TURN, 5, 36), 0x8a5a30, { z: s * 0.05 }).add(hoop(0.12, 0.008, TURN, 4, 28), 0x8a5a30, { z: s * 0.05 }); times(8, (i) => k.add(beam(0.4, 0.016, 0.012, 0.003), tone(0x8a5a30, 0.9 + chance(i, s) * 0.2), { z: s * 0.05, rz: (i / 8) * Math.PI })); });
      times(14, (i) => k.group({ rz: (i / 14) * TURN }, () => k.add(beam(0.05, 0.009, 0.112, 0.002), tone(0xa87440, 0.88 + chance(i, 1) * 0.24), { x: 0.212 }).add(beam(0.008, 0.03, 0.112, 0.002), tone(0xa87440, 0.85), { x: 0.19, y: 0.012 })));
      k.add(cylinder(0.026, 0.026, 0.18, 16), TIMBER, { rx: HALF }).add(hoop(0.027, 0.005), IRON, { z: 0.08, shine: 0.6 });
    });
    water(k, 0.26, 0.56, { x: 0.36, z: 0.04 });
    // Foam where the wheel meets the water, and banks of stone.
    times(5, (i) => k.add(rock(0.016 + chance(i, 1) * 0.008, 1), 0xe4f4fa, { x: 0.26 + chance(i, 2) * 0.1, y: 0.024, z: 0.02 + chance(i, 3) * 0.2 }));
    times(9, (i) => k.add(rock(0.024 + chance(i, 7) * 0.012), tone(STONE, 0.8 + chance(i, 8) * 0.3), { x: 0.48, y: 0.012, z: -0.2 + i * 0.06, s: [0.6, 0.8, 1.2], facet: true }));
    for (const [y, z] of [[0.036, 0.13], [0.036, 0.203], [0.036, 0.276], [0.1, 0.167], [0.1, 0.24], [0.162, 0.203]] as const) log(k, -0.55, y, z, 0.3);
    k.group({ x: -0.12, y: 0.15, z: FRONT(0.46) + 0.05 }, () => {
      const teeth = 24;
      k.add(plate(Array.from({ length: teeth * 2 }, (_, i): [number, number] => { const a = ((i + (i % 2 ? 0.75 : 0)) / (teeth * 2)) * TURN; const r = i % 2 ? 0.124 : 0.106; return [Math.cos(a) * r, Math.sin(a) * r]; }), 0.008), STEEL, { shine: 0.9 });
      for (const r of [0.09, 0.055]) k.add(hoop(r, 0.0018, TURN, 4, 36), tone(STEEL, 0.75), { z: 0.004, shine: 0.8 });
      k.add(cylinder(0.022, 0.022, 0.026, 18), 0x5a626c, { rx: HALF, shine: 0.7 }).add(gem(0.012), 0x3a3e46, { z: 0.014, shine: 0.7 });
    });
    // The bench, and the board that is cut on it.
    both((z) => k.add(beam(0.46, 0.022, 0.05), 0x8a5c30, { x: -0.12, y: 0.09, z: FRONT(0.46) + 0.05 + z * 0.037 }));
    both((x) => both((z) => k.add(beam(0.022, 0.085, 0.022), TIMBER, { x: -0.12 + x * 0.19, y: 0.042, z: FRONT(0.46) + 0.05 + z * 0.045 })));
    k.add(beam(0.3, 0.016, 0.03), 0xd8a868, { x: -0.2, y: 0.11, z: FRONT(0.46) + 0.085 });
    times(12, (i) => k.add(rock(0.012, 0), tone(0xe8c080, 0.85 + chance(i, 1) * 0.25), { x: -0.12 + (chance(i, 2) - 0.5) * 0.16, y: 0.006, z: 0.33 + chance(i, 3) * 0.05, facet: true }));
    window(k, 0.07, 0.07, { x: -0.31, y: 0.22, z: FRONT(0.46) });
  },
  "foresters-guild"(k) {
    hall(k, 0.68, 0.34, 0.48, "logs", 0x3f7a3a);
    door(k, 0.14, 0.17, { z: FRONT(0.48) + 0.03 });
    both((s) => window(k, 0.08, 0.08, { x: s * 0.22, y: 0.19, z: FRONT(0.48) + 0.03 }, { shutters: 0x3f7a3a }));
    tree(k, { x: 0.52, z: 0.08 }, 0x3f8a3a, 1.2);
    tree(k, { x: -0.54, z: 0.0 }, 0x4f9a40, 1.05);
    for (const [y, z] of [[0.036, 0.34], [0.036, 0.413], [0.098, 0.376]] as const) log(k, 0.44, y, z, 0.22);
    gablet(k, 0.2, 0x3f7a3a, "planks", { y: 0.352, z: 0.34 }, { h: 0.075 });
    // Antlers on a wooden shield.
    k.group({ y: 0.41, z: 0.368 }, () => {
      k.add(plate([[-0.03, 0.03], [-0.028, -0.012], [0, -0.04], [0.028, -0.012], [0.03, 0.03]], 0.014, 0.004), 0x7a4a26);
      both((s) => { const horn = (p: readonly (readonly [number, number, number, number])[]): void => void k.add(sweep(p.map(([x, y, z, w]) => ({ at: [s * x, y, z], w })), { sides: 8 }), 0xe8d8b0); horn([[0.01, 0.01, 0.01, 0.009], [0.045, 0.028, 0.025, 0.009], [0.08, 0.065, 0.025, 0.007], [0.088, 0.13, 0.02, 0.002]]); horn([[0.045, 0.028, 0.025, 0.007], [0.05, 0.06, 0.03, 0.005], [0.045, 0.085, 0.03, 0.0015]]); horn([[0.076, 0.058, 0.025, 0.006], [0.115, 0.075, 0.03, 0.004], [0.128, 0.1, 0.03, 0.0015]]); });
      k.add(ball(0.014, 12), 0xe8d8b0, { z: 0.012 });
    });
    // An axe in its block, and a bow on the wall.
    k.group({ x: -0.4, z: 0.36 }, () => { k.add(lathe([[0.056, 0], [0.05, 0.02], [0.05, 0.085]], 18), 0x7a5230).add(disc(0.05, 18), 0xe0b878, { y: 0.0855, rx: -HALF }).add(hoop(0.03, 0.0015, TURN, 4, 18), 0xb8844a, { y: 0.086, rx: HALF }); k.group({ x: 0.0, y: 0.09, rz: -0.6 }, () => k.add(rod(0.006, 0.008, 0.16, 8), 0xb8844a, { y: 0.07 }).add(plate([[-0.05, -0.01], [-0.036, -0.026], [0.012, -0.01], [0.012, 0.012], [-0.03, 0.026]], 0.014, 0.004), STEEL, { shine: 0.85 })); });
  },
  shipyard(k) {
    water(k, 1.15, 0.6, { z: 0.06 });
    boat(k, { x: 0.165, y: 0.0, z: 0.13, s: 1.05 }, 0xf6ecd4, 0.72);
    // The pier, board by board, on piles with ropes.
    times(11, (i) => k.add(beam(0.3 + chance(i, 1) * 0.014, 0.022, 0.047, 0.004), tone(PLANK, 0.84 + chance(i, 3) * 0.3), { x: -0.46, y: 0.095, z: -0.215 + i * 0.051 }));
    both((s) => k.add(beam(0.022, 0.026, 0.54), tone(TIMBER, 0.9), { x: -0.46 + s * 0.11, y: 0.072, z: 0.04 }));
    for (const z of [-0.2, 0.05, 0.28]) both((s) => { k.add(lathe([[0.022, 0], [0.02, 0.15], [0.022, 0.156], [0.015, 0.165]], 10), tone(TIMBER, 0.9 + chance(z, s) * 0.2), { x: -0.46 + s * 0.145, z }); for (const y of [0.122]) k.add(hoop(0.0215, 0.0055, TURN, 4, 11), 0xd8c8a0, { x: -0.46 + s * 0.145, y, z, rx: HALF }); });
    // The crane.
    k.add(rod(0.018, 0.026, 0.62, 14), TIMBER, { x: -0.5, y: 0.4, z: -0.06 }).add(beam(0.44, 0.028, 0.028), TIMBER, { x: -0.34, y: 0.69, z: -0.06, rz: 0.16 }).add(beam(0.21, 0.02, 0.02), TIMBER, { x: -0.415, y: 0.59, z: -0.06, rz: 0.92 });
    k.add(sweep([{ at: [-0.505, 0.71, -0.06], w: 0.003 }, { at: [-0.16, 0.74, -0.06], w: 0.003 }], { sides: 5, side: [0, 0, 1] }), 0xd8c8a0);
    k.add(cylinder(0.026, 0.026, 0.014, 18), 0x8a5a30, { x: -0.15, y: 0.7, z: -0.06, rx: HALF }).add(hoop(0.026, 0.004, TURN, 5, 18), IRON, { x: -0.15, y: 0.7, z: -0.06, shine: 0.6 }).add(rod(0.004, 0.004, 0.24, 6), 0xd8c8a0, { x: -0.16, y: 0.585, z: -0.06 }).add(hoop(0.012, 0.004, Math.PI * 1.5, 5, 16), IRON, { x: -0.16, y: 0.458, z: -0.06, rz: 2.4, shine: 0.6 });
    both((s) => k.add(sweep([{ at: [-0.16, 0.45, -0.06], w: 0.003 }, { at: [-0.16 + s * 0.047, 0.43, -0.06], w: 0.003 }], { sides: 4, side: [0, 0, 1] }), 0xd8c8a0));
    crate(k, { x: -0.16, y: 0.34, z: -0.06 }, 0.09);
    k.add(rod(0.028, 0.028, 0.06, 14), 0x8a5a30, { x: -0.5, y: 0.24, z: -0.03, rx: HALF });
    times(4, (i) => k.add(beam(0.09, 0.008, 0.008, 0.002), TIMBER, { x: -0.5, y: 0.24, z: 0.003, rz: (i / 4) * Math.PI }));
    barrel(k, { x: -0.4, y: 0.105, z: 0.2 });
    crate(k, { x: -0.54, y: 0.105, z: 0.18 }, 0.09);
    times(2, (i) => k.add(hoop(0.03 - i * 0.004, 0.006, TURN, 4, 14), 0xd8c08a, { x: -0.42, y: 0.112 + i * 0.01, z: 0.05, rx: HALF }));
  },
  "shipwrights-guild"(k) {
    hall(k, 0.6, 0.34, 0.46, "planks", SLATE, { x: -0.24 });
    door(k, 0.13, 0.17, { x: -0.24, z: FRONT(0.46) });
    both((s) => window(k, 0.07, 0.08, { x: -0.24 + s * 0.19, y: 0.19, z: FRONT(0.46) }, { shutters: 0x3a6a9a }));
    k.group({ x: 0.36, z: 0.12 }, () => {
      // A hull on the stocks: keel, ribs, and the first planks.
      k.add(beam(0.56, 0.035, 0.035, 0.005), 0x8a5a30, { y: 0.06 });
      both((s) => k.add(sweep([{ at: [s * 0.26, 0.06, 0], w: 0.014 }, { at: [s * 0.285, 0.15, 0], w: 0.013 }, { at: [s * 0.27, 0.29, 0], w: 0.011 }], { sides: 10, side: [0, 0, 1] }), 0x9a6434));
      const wide = (x: number): number => 0.13 * Math.sqrt(1 - (Math.abs(x) / 0.31) ** 2.4);
      times(9, (i) => { const x = -0.22 + i * 0.055; const r = wide(x); both((s) => k.add(sweep([{ at: [x, 0.06, 0], w: 0.011 }, { at: [x, 0.085, s * r * 0.55], w: 0.011 }, { at: [x, 0.14, s * r * 0.92], w: 0.0095 }, { at: [x, 0.27, s * r], w: 0.008 }], { sides: 8 }), tone(0xc08848, 0.9 + chance(i, s) * 0.2))); });
      times(4, (j) => both((s) => { const y = 0.095 + j * 0.034; if (s < 0 && j > 2) return; const out = [0.7, 0.9, 0.98, 1][j]!; k.add(sweep([-0.265, -0.2, -0.1, 0, 0.1, 0.2, 0.265].map((x) => ({ at: [x, y + 0.03 * (x / 0.26) ** 2, s * (wide(x) * out + 0.008)], w: 0.005, h: 0.0155 })), { sides: 6, side: [0, 0, 1] }), tone(0xa87038, 0.86 + chance(j, s) * 0.3)); }));
      for (const x of [-0.18, 0, 0.18]) { k.add(beam(0.03, 0.045, 0.24), TIMBER, { x, y: 0.0225 }); both((s) => k.add(beam(0.016, 0.15, 0.016), tone(TIMBER, 1.1), { x, y: 0.075, z: s * 0.135, rx: s * -0.32 })); }
    });
    gablet(k, 0.18, SLATE, "planks", { x: -0.24, y: 0.342, z: 0.31 });
    // An anchor.
    k.group({ x: -0.24, y: 0.418, z: 0.324, s: 0.78 }, () => { k.add(hoop(0.018, 0.005), STEEL, { y: 0.07, shine: 0.8 }).add(beam(0.014, 0.125, 0.014), STEEL, { shine: 0.8 }).add(beam(0.07, 0.011, 0.011), STEEL, { y: 0.038, shine: 0.8 }).add(hoop(0.055, 0.008, Math.PI, 7, 40), STEEL, { y: -0.006, rz: Math.PI, shine: 0.8 }); both((s) => k.add(slab([[-0.018, -0.004], [0.018, -0.004], [0, 0.026]], 0.012, 0.003), STEEL, { x: s * 0.056, y: -0.006, z: -0.006, shine: 0.8 })); });
    // Boards ready for use, and a saw horse.
    times(6, (i) => k.add(beam(0.24, 0.012, 0.04, 0.003), tone(0xd8a868, 0.86 + chance(i, 1) * 0.25), { x: -0.02, y: 0.007 + Math.floor(i / 2) * 0.0135, z: 0.27 + (i % 2) * 0.043, ry: (chance(i, 2) - 0.5) * 0.05 }));
    barrel(k, { x: -0.5, z: 0.27 });
  },
  "fishermens-guild"(k) {
    hall(k, 0.54, 0.33, 0.44, "planks", SLATE, { x: -0.24 });
    door(k, 0.12, 0.16, { x: -0.24, z: FRONT(0.44) });
    both((s) => window(k, 0.065, 0.075, { x: -0.24 + s * 0.17, y: 0.18, z: FRONT(0.44) }, { shutters: 0x3a6a9a }));
    gablet(k, 0.17, SLATE, "planks", { x: -0.24, y: 0.332, z: 0.3 });
    // Golden fish emblem on the gable.
    k.group({ x: -0.24, y: 0.405, z: 0.314 }, () => {
      k.add(slab([[-0.04, 0], [-0.01, 0.02], [0.028, 0.012], [0.045, 0], [0.028, -0.012], [-0.01, -0.02]], 0.009, 0.003), GOLD, { shine: 0.85 });
      k.add(slab([[0.038, 0], [0.065, 0.018], [0.065, -0.018]], 0.007, 0.002), GOLD, { shine: 0.85 });
    });
    // Water and wooden pier on the right, with pilings, hanging net, barrels, and moored rowboat.
    water(k, 0.58, 0.52, { x: 0.3, z: 0.06 });
    k.group({ x: 0.24, y: 0.07, z: 0.04 }, () => {
      times(7, (i) => k.add(beam(0.052, 0.016, 0.32, 0.003), tone(PLANK, 0.88 + chance(i, 3) * 0.22), { x: -0.14 + i * 0.056 }));
      for (const x of [-0.14, 0.02, 0.18]) for (const z of [-0.14, 0.14]) {
        k.add(rod(0.018, 0.02, 0.15, 10), TIMBER, { x, y: -0.02, z });
      }
      // Drying net posts and draped net.
      for (const z of [-0.14, 0.14]) k.add(rod(0.013, 0.014, 0.22, 8), TIMBER, { x: 0.18, y: 0.11, z });
      k.add(sweep([-0.14, -0.05, 0.05, 0.14].map((z) => ({ at: [0.18, 0.19 - 0.05 * (1 - (z / 0.14) ** 2), z] as [number, number, number], w: 0.006, h: 0.06 })), { sides: 6, side: [1, 0, 0] }), 0xc8b690);
      barrel(k, { x: -0.06, y: 0.008, z: -0.05 });
      barrel(k, { x: 0.02, y: 0.008, z: -0.07 });
      crate(k, { x: 0.09, y: 0.008, z: 0.06 }, 0.08);
    });
    boat(k, { x: 0.35, y: 0.015, z: 0.26, ry: -0.25 }, undefined, 0.34);
    barrel(k, { x: -0.49, z: 0.26 });
  },
  "maritime-guild"(k) {
    hall(k, 0.5, 0.32, 0.44, "pale", 0x2f6ab0, { x: -0.24 });
    door(k, 0.12, 0.16, { x: -0.24, z: FRONT(0.44) });
    both((s) => window(k, 0.05, 0.07, { x: -0.24 + s * 0.165, y: 0.18, z: FRONT(0.44) }, { shutters: 0x2f6ab0 }));
    k.group({ x: 0.3 }, () => {
      times(5, (i) => { k.add(lathe([[0.15 - i * 0.014, 0], [0.136 - i * 0.014, 0.13]], 40, { ends: ["open", 0] }), tone(i % 2 ? 0xf4ece0 : RED, 0.9), { y: i * 0.13 }); times(2, (j) => times(12, (n) => { const y = (j + 0.5) * 0.065; const r = 0.15 - i * 0.014 - (y / 0.13) * 0.014; k.group({ y: i * 0.13 + y, ry: ((n + (j % 2) / 2) / 12) * TURN }, () => k.add(block(((r * TURN) / 12) * 0.965, 0.062, 0.008, 0.003), tone(i % 2 ? 0xf4ece0 : RED, 0.93 + chance(n, i * 3 + j) * 0.14), { z: r - 0.007 })); })); });
      // The gallery and its rail, the light, the cap.
      k.add(lathe([[0.075, 0.625], [0.13, 0.65], [0.135, 0.655], [0.135, 0.672], [0.05, 0.672]], 32), IRON, { shine: 0.4 });
      times(14, (i) => k.add(rod(0.0028, 0.0028, 0.045, 5), IRON, { x: Math.cos((i / 14) * TURN) * 0.126, y: 0.694, z: Math.sin((i / 14) * TURN) * 0.126 }));
      for (const y of [0.695, 0.716]) k.add(hoop(0.126, 0.0034, TURN, 4, 28), IRON, { y, rx: HALF });
      k.add(cylinder(0.05, 0.05, 0.12, 20), 0xffe890, { y: 0.735, glow: true }).add(ball(0.026, 14), 0xffffff, { y: 0.735, z: 0.036, glow: true });
      times(8, (i) => k.add(rod(0.005, 0.005, 0.125, 6), IRON, { x: Math.cos((i / 8) * TURN) * 0.066, y: 0.735, z: Math.sin((i / 8) * TURN) * 0.066 }));
      for (const y of [0.715, 0.757]) k.add(hoop(0.066, 0.0025, TURN, 4, 20), IRON, { y, rx: HALF });
      peak(k, 0.105, 0.13, RED, { y: 0.8 });
      window(k, 0.04, 0.06, { y: 0.4, z: 0.12 }, { arch: true, frame: PALE });
      window(k, 0.04, 0.06, { y: 0.2, z: 0.138 }, { arch: true, frame: PALE });
      plinthRound(k, 0.165);
    });
    gablet(k, 0.18, 0x2f6ab0, "pale", { x: -0.24, y: 0.322, z: 0.3 });
    // The wheel of a ship.
    k.group({ x: -0.24, y: 0.4, z: 0.318, s: 0.86 }, () => { k.add(hoop(0.05, 0.007), 0xb07838).add(hoop(0.05, 0.003), GOLD, { z: 0.006, shine: 0.7 }).add(cylinder(0.014, 0.014, 0.02, 14), GOLD, { rx: HALF, shine: 0.8 }); times(4, (i) => k.group({ rz: (i / 4) * Math.PI }, () => { k.add(rod(0.0045, 0.0045, 0.1, 8), 0xb07838); both((s) => k.add(lathe([[0.004, 0.05], [0.007, 0.062], [0.005, 0.074], [0.001, 0.077]], 8), 0x8a5428, { rz: s > 0 ? 0 : Math.PI })); })); });
    water(k, 0.5, 0.16, { x: 0.3, z: 0.3 });
    k.group({ x: 0.36, y: 0.012, z: 0.31, s: 0.34 }, () => boat(k, {}, undefined, 0.6));
  },
  "miners-guild"(k) {
    hall(k, 0.46, 0.32, 0.42, "stone", SLATE, { x: -0.3 });
    door(k, 0.12, 0.16, { x: -0.3, z: FRONT(0.42) });
    k.group({ x: 0.26 }, () => {
      crag(k, [[0, 0.16, -0.06, 0.3], [0.2, 0.1, 0, 0.22], [-0.16, 0.1, -0.02, 0.2], [0.05, 0.36, -0.12, 0.2]], 0x9a8e80);
      times(11, (i) => { const a = i * 0.57 + 0.2; k.add(rock(0.022 + chance(i, 1) * 0.02), tone(0x9a8e80, 0.8 + chance(i, 2) * 0.35), { x: Math.cos(a) * 0.36, y: 0.012, z: 0.05 + Math.sin(a) * 0.2, facet: true }); });
      // Crystals in the rock.
      for (const [x, y, z, a, c] of [[0.25, 0.24, 0.19, -0.5, 0x6ad8f0], [0.215, 0.25, 0.2, 0.1, 0x9ae8ff], [-0.15, 0.27, 0.17, 0.5, 0xffd040], [-0.115, 0.285, 0.17, 0.0, 0xffe080]] as const) k.add(sweep([{ at: [0, -0.03, 0], w: 0.016 }, { at: [0, 0.04, 0], w: 0.014 }, { at: [0, 0.066, 0], w: 0.001 }], { sides: 6 }), c, { x, y, z, rz: a, rx: 0.4, facet: true, shine: 0.4 });
      k.group({ x: 0.02, z: 0.25 }, () => {
        k.add(box(0.2, 0.22, 0.04), 0x14100e, { y: 0.11 });
        both((s) => k.add(beam(0.036, 0.23, 0.05, 0.006), TIMBER, { x: s * 0.115, y: 0.115 }).add(beam(0.022, 0.09, 0.03), tone(TIMBER, 1.15), { x: s * 0.088, y: 0.195, z: 0.008, rz: s * 0.8 }));
        k.add(beam(0.31, 0.042, 0.06, 0.007), TIMBER, { y: 0.238 });
        both((s) => k.add(gem(0.009), IRON, { x: s * 0.115, y: 0.238, z: 0.031, shine: 0.6 }));
        lantern(k, { x: 0, y: 0.225, z: 0.026 });
      });
      both((s) => k.add(beam(0.01, 0.012, 0.24, 0.002), STEEL, { x: 0.02 + s * 0.04, y: 0.016, z: 0.38, shine: 0.7 }));
      times(6, (i) => k.add(beam(0.13, 0.01, 0.022, 0.003), tone(TIMBER, 0.86 + chance(i, 3) * 0.3), { x: 0.02, y: 0.005, z: 0.285 + i * 0.038 }));
      k.group({ x: 0.02, y: 0.02, z: 0.4 }, () => {
        // The cart: boards in an iron frame, on four wheels.
        k.add(box(0.115, 0.07, 0.115), 0x4a3a2c, { y: 0.065 });
        times(4, (side) => k.group({ ry: side * HALF, y: 0.067 }, () => { times(3, (i) => k.add(block(0.128, 0.025, 0.008, 0.003), tone(0x7a6450, 0.86 + chance(i, side) * 0.3), { y: (i - 1) * 0.0265, z: 0.057 })); both((x) => k.add(beam(0.014, 0.084, 0.014), IRON, { x: x * 0.06, z: 0.062, shine: 0.5 })); k.add(beam(0.135, 0.01, 0.014), IRON, { y: 0.041, z: 0.063, shine: 0.5 }); }));
        both((x) => both((z) => k.add(cylinder(0.021, 0.021, 0.01, 18), IRON, { x: x * 0.066, y: 0.021, z: z * 0.036, rz: HALF, shine: 0.6 })));
        times(16, (i) => k.add(rock(0.02 + chance(i, 5) * 0.012), [0xffd040, 0x8a7a6a, 0x6ad8f0, 0xffd040, 0x9a8e80][i % 5]!, { x: (chance(i, 1) - 0.5) * 0.09, y: 0.108 + chance(i, 6) * 0.018, z: (chance(i, 2) - 0.5) * 0.09, facet: true, shine: i % 5 === 1 || i % 5 === 4 ? 0 : 0.8 }));
      });
    });
    gablet(k, 0.18, SLATE, "planks", { x: -0.3, y: 0.322, z: 0.29 });
    both((s) => k.group({ x: -0.3, y: 0.392, z: 0.33 + s * 0.004, rz: s * 0.78, s: 0.85 }, () => void k.add(rod(0.006, 0.0075, 0.15, 10), PLANK).add(sweep([{ at: [-0.06, 0.042, 0], w: 0.002 }, { at: [-0.032, 0.061, 0], w: 0.008 }, { at: [0, 0.068, 0], w: 0.011 }, { at: [0.032, 0.061, 0], w: 0.008 }, { at: [0.06, 0.042, 0], w: 0.002 }], { sides: 8, side: [0, 0, 1] }), STEEL, { shine: 0.8 })));
  },
  "engineers-guild"(k) {
    hall(k, 0.66, 0.36, 0.5, "brick", 0x6a7078, { x: -0.14 }, { rise: 0.2, gutter: true });
    chimney(k, { x: 0.32, z: -0.02 }, 0.8, { r: 0.07 });
    gear(k, 0.085, 0xd89a40, { x: -0.3, y: 0.22, z: FRONT(0.5) + 0.03 });
    gear(k, 0.06, STEEL, { x: -0.13, y: 0.31, z: FRONT(0.5) + 0.03, rz: 0.13 });
    gear(k, 0.034, 0xc07838, { x: -0.41, y: 0.318, z: FRONT(0.5) + 0.03, rz: 0.1 });
    door(k, 0.13, 0.17, { x: 0.05, z: FRONT(0.5) }, { arch: false, colour: 0x5a626c });
    // Copper pipes with flanges and a wheel, and the boiler they come from.
    const pipe = (points: readonly (readonly [number, number, number])[]): void => void k.add(sweep(points.map((at) => ({ at: [...at] as [number, number, number], w: 0.021 })), { sides: 14, side: [0, 0, 1] }), 0xc07838, { shine: 0.7 });
    pipe([[0.24, 0.02, 0.26], [0.24, 0.44, 0.26], [0.244, 0.475, 0.26], [0.262, 0.493, 0.26], [0.29, 0.5, 0.26], [0.42, 0.5, 0.26], [0.448, 0.493, 0.26], [0.464, 0.475, 0.26], [0.47, 0.44, 0.256], [0.47, 0.26, 0.22]]);
    for (const [x, y] of [[0.24, 0.1], [0.24, 0.3], [0.24, 0.43]] as const) { k.add(cylinder(0.031, 0.031, 0.014, 18), 0xd89050, { x, y, z: 0.26, shine: 0.75 }); times(6, (i) => k.add(gem(0.0045), IRON, { x: x + Math.cos(i * 1.047) * 0.026, y: y + 0.008, z: 0.26 + Math.sin(i * 1.047) * 0.026, shine: 0.6 })); }
    k.add(hoop(0.026, 0.0045, TURN, 6, 24), RED, { x: 0.24, y: 0.2, z: 0.295 }).add(rod(0.005, 0.005, 0.036, 8), IRON, { x: 0.24, y: 0.2, z: 0.28, rx: HALF, shine: 0.6 });
    times(3, (i) => k.add(rod(0.003, 0.003, 0.05, 6), RED, { x: 0.24, y: 0.2, z: 0.295, rz: i * 1.047 }));
    k.group({ x: 0.47, z: 0.22 }, () => {
      k.add(lathe([[0.066, 0], [0.07, 0.01], [0.07, 0.23], [0.064, 0.256], [0.046, 0.276], [0.02, 0.285]], 32), 0xb86a30, { shine: 0.7 });
      for (const y of [0.03, 0.12, 0.225]) { k.add(cylinder(0.0725, 0.0725, 0.014, 32), 0xd89050, { y, shine: 0.75 }); times(16, (i) => k.add(gem(0.0042), 0xf0c080, { x: Math.cos((i / 16) * TURN) * 0.074, y, z: Math.sin((i / 16) * TURN) * 0.074, shine: 0.7 })); }
      k.add(cylinder(0.026, 0.026, 0.008, 20), 0xf8f0e0, { y: 0.17, z: 0.07, rx: HALF }).add(hoop(0.026, 0.004, TURN, 5, 20), GOLD, { y: 0.17, z: 0.075, shine: 0.8 }).add(box(0.003, 0.018, 0.002), RED, { x: 0.004, y: 0.176, z: 0.076, rz: -0.6 });
      k.add(box(0.044, 0.034, 0.01), IRON, { y: 0.074, z: 0.068 }); times(4, (i) => k.add(box(0.006, 0.024, 0.006), 0xff8a2a, { x: -0.014 + i * 0.0093, y: 0.074, z: 0.073, glow: true }));
    });
    crate(k, { x: -0.45, z: 0.32 }, 0.08);
  },
  granary(k) {
    for (const [x, z, r, h] of [[-0.2, 0, 0.24, 0.46], [0.24, 0.04, 0.2, 0.36]] as const) k.group({ x, z }, () => {
      // Legs with stone caps that keep the mice out.
      times(8, (i) => { const [lx, lz] = [Math.cos((i / 8) * TURN) * r * 0.8, Math.sin((i / 8) * TURN) * r * 0.8]; k.add(rod(0.016, 0.024, 0.06, 7), TIMBER, { x: lx, y: 0.03, z: lz }).add(lathe([[0.034, 0.056], [0.036, 0.064], [0.02, 0.074]], 10), STONE, { x: lx, z: lz }); });
      const wide = (y: number): number => r * (1 + 0.05 * Math.sin(((y - 0.08) / (h - 0.08)) * Math.PI));
      k.add(lathe([[r * 0.98, 0.08], [r * 1.03, h * 0.5], [r * 0.98, h]], 32), 0xa87c40);
      // Staves, each a little different.
      const n = Math.round((r * TURN) / 0.05);
      times(n, (i) => k.group({ ry: (i / n) * TURN }, () => k.add(sweep([0.076, 0.17, 0.27, h].map((y) => ({ at: [0, y, wide(y) - 0.004] as [number, number, number], w: 0.0235, h: 0.012 })), { sides: 6, square: 4, ends: ["open", "open"] }), tone(0xe0b468, 0.84 + chance(i, r) * 0.26))));
      for (const y of [0.13, h * 0.62, h - 0.05]) { k.add(hoop(wide(y) + 0.007, 0.0095, TURN, 4, 36), 0x8a5a30, { y, rx: HALF }); k.add(beam(0.03, 0.026, 0.016), IRON, { x: Math.sin(0.7) * (wide(y) + 0.012), y, z: Math.cos(0.7) * (wide(y) + 0.012), ry: 0.7, shine: 0.5 }); }
      peak(k, r * 1.3, r * 1.1, THATCH, { y: h }, 24);
      door(k, 0.09, 0.13, { y: 0.09, z: r * 1.05 }, { arch: false, frame: TIMBER });
      // A ladder of three steps.
      both((s) => k.add(beam(0.009, 0.1, 0.009, 0.002), TIMBER, { x: s * 0.034, y: 0.044, z: r * 1.05 + 0.108, rx: -0.45 }));
      times(3, (i) => k.add(beam(0.068, 0.007, 0.012, 0.002), PLANK, { y: 0.02 + i * 0.027, z: r * 1.05 + 0.12 - i * 0.013 }));
    });
    sack(k, { x: 0.02, z: 0.34 });
    sack(k, { x: 0.12, z: 0.36 }, 0xe0c490);
    hay(k, 0.075, 0.12, { x: -0.5, y: 0.075, z: 0.26 });
    // A sheaf of wheat.
    k.group({ x: 0.45, z: 0.27 }, () => { times(14, (i) => { const [a, r] = [i * 2.4, 0.006 + (i % 4) * 0.006]; k.add(rod(0.0022, 0.0022, 0.13, 4), 0xd8b050, { x: Math.cos(a) * r, y: 0.065, z: Math.sin(a) * r, rx: Math.sin(a) * 0.22, rz: -Math.cos(a) * 0.22 }).add(ball(0.007, 6), 0xf0c860, { x: Math.cos(a) * (r + 0.017), y: 0.138, z: Math.sin(a) * (r + 0.017), s: [0.8, 2.2, 0.8] }); }); k.add(hoop(0.026, 0.004, TURN, 5, 14), 0x8a5a30, { y: 0.06, rx: HALF }); });
  },
  "farmers-market"(k) {
    stall(k, 0.46, [GREEN, 0xf6f0dc], [0xd83a2a, 0xf0902a, 0x6ab03a], { x: -0.32, z: 0.02 });
    stall(k, 0.46, [0xf0b030, 0xf6f0dc], [0xf0d040, 0x8a3a8a, 0xd83a2a], { x: 0.24, z: 0.02 });
    // Pumpkins with real ribs.
    for (const [x, z, s, c] of [[-0.05, 0.34, 1, 0xf08a2a], [0.055, 0.37, 0.85, 0xe07a20], [-0.02, 0.41, 0.55, 0xf09a3a]] as const) k.group({ x, z, s }, () => {
      times(10, (i) => k.add(ball(0.034, 10), tone(c, 0.92 + chance(i, 1) * 0.16), { x: Math.cos((i / 10) * TURN) * 0.03, y: 0.045, z: Math.sin((i / 10) * TURN) * 0.03, s: [1, 1.3, 1] }));
      k.add(sweep([{ at: [0, 0.075, 0], w: 0.01 }, { at: [0.004, 0.1, 0], w: 0.007 }, { at: [0.018, 0.112, 0], w: 0.006 }], { sides: 8 }), 0x5a7a30);
    });
    basket(k, 0.05, 0.05, { x: -0.21, z: 0.32 });
    heap(k, 9, 0.019, 0xd83a2a, { x: -0.21, y: 0.032, z: 0.32 }, true);
    basket(k, 0.046, 0.045, { x: 0.24, z: 0.33 });
    heap(k, 8, 0.018, 0x7ab83a, { x: 0.24, y: 0.03, z: 0.33 });
    // Cabbages in a crate.
    k.group({ x: 0.38, z: 0.32 }, () => { times(3, (i) => both((s) => k.add(beam(0.13, 0.015, 0.006, 0.002), tone(PLANK, 0.9 + i * 0.08), { y: 0.012 + i * 0.019, z: s * 0.045 }).add(beam(0.006, 0.015, 0.09, 0.002), tone(PLANK, 0.9 + i * 0.08), { x: s * 0.063, y: 0.012 + i * 0.019 }))); both((x) => both((z) => k.group({ x: x * 0.03, y: 0.055, z: z * 0.021 }, () => { k.add(rock(0.021, 2), 0x9ad070); times(5, (i) => k.add(ball(0.017, 7), tone(0x5a9a40, 0.9 + (i % 2) * 0.2), { x: Math.cos(i * 1.256) * 0.013, y: -0.003, z: Math.sin(i * 1.256) * 0.013, s: [1, 0.9, 1] })); }))); });
    sack(k, { x: 0.55, z: 0.24 });
    sack(k, { x: 0.52, z: 0.33 }, 0xc8a468);
    crate(k, { x: -0.62, z: 0.2 });
    heap(k, 7, 0.016, 0xf4e8d0, { x: -0.62, y: 0.096, z: 0.2 });
  },
  marketplace(k) {
    stall(k, 0.5, [RED, 0xf6f0dc], [0x3a8ad8, 0xd8a040, 0xb04ac0], { x: -0.34, z: 0.05 });
    stall(k, 0.5, [0x2f6ab0, 0xf6f0dc], [0xd8483a, 0x4ac0a0, 0xf0d040], { x: 0.3, z: 0.05 });
    hall(k, 0.4, 0.42, 0.24, "plaster", TILE, { z: -0.28 });
    window(k, 0.06, 0.08, { y: 0.31, z: FRONT(0.24) - 0.28 }, { shutters: 0x2f6a8a });
    flag(k, RED, 0.24, { y: 0.66, z: -0.28 });
    barrel(k, { x: -0.02, z: 0.26 });
    crate(k, { x: 0.06, z: 0.38 }, 0.09);
    // Jugs, bales of cloth, a rug, and a chest.
    const jug = (at: Placed, c: number): void => void k.group(at, () => { k.add(lathe([[0.034, 0], [0.036, 0.006], [0.052, 0.03], [0.06, 0.055], [0.052, 0.082], [0.03, 0.106], [0.026, 0.118], [0.038, 0.134], [0.03, 0.134]], 28), c, { shine: 0.4 }).add(hoop(0.0585, 0.003, TURN, 5, 28), tone(c, 1.5), { y: 0.062, rx: HALF, shine: 0.4 }).add(hoop(0.05, 0.0025, TURN, 5, 28), GOLD, { y: 0.085, rx: HALF, shine: 0.7 }); both((s) => k.add(sweep([{ at: [s * 0.028, 0.118, 0], w: 0.005 }, { at: [s * 0.058, 0.112, 0], w: 0.005 }, { at: [s * 0.054, 0.078, 0], w: 0.005 }], { sides: 7, side: [0, 0, 1] }), c, { shine: 0.4 })); });
    jug({ x: -0.62, z: 0.3 }, 0x2f8a9a);
    jug({ x: -0.51, z: 0.35, s: 0.72 }, 0xb0502c);
    k.group({ x: -0.28, z: 0.345 }, () => { [0xb03a5a, 0x3a5ab0, 0xe0a030, 0x4a9a6a, 0xf0e4c8].forEach((c, i) => { const [x, y] = i < 3 ? [(i - 1) * 0.05, 0.024] : [(i - 3.5) * 0.05, 0.066]; k.add(rod(0.024, 0.024, 0.12, 18), c, { x, y, rx: HALF }).add(hoop(0.014, 0.002, TURN, 4, 16), tone(c, 0.7), { x, y, z: 0.0605 }).add(rod(0.004, 0.004, 0.126, 8), PLANK, { x, y, rx: HALF }); }); });
    k.group({ x: 0.38, z: 0.33 }, () => { k.add(beam(0.15, 0.06, 0.09, 0.004), 0x8a5428, { y: 0.032 }).add(lid(0.045, 0.15), 0x9a6030, { y: 0.062, rz: HALF }); for (const x of [-0.055, 0, 0.055]) k.add(beam(0.014, 0.064, 0.094, 0.002), GOLD, { x, y: 0.032, shine: 0.7 }).add(lid(0.0475, 0.014), GOLD, { x, y: 0.062, rz: HALF, shine: 0.7 }); k.add(box(0.022, 0.026, 0.008), GOLD, { y: 0.056, z: 0.048, shine: 0.8 }); });
  },
  bank(k) {
    temple(k, { front: 5, roofed: 0x5a7a6a, mark: undefined });
    k.group({ y: 0.625, z: 0.31 }, () => {
      k.add(cylinder(0.062, 0.062, 0.026, 36), GOLD, { rx: HALF, shine: 0.85 }).add(hoop(0.052, 0.005, TURN, 6, 36), 0xc88a20, { z: 0.014, shine: 0.8 });
      // Scales on the coin.
      k.add(box(0.05, 0.007, 0.01), 0xa86a14, { y: 0.024, z: 0.016, shine: 0.7 }).add(box(0.007, 0.062, 0.01), 0xa86a14, { z: 0.016, shine: 0.7 }).add(box(0.03, 0.007, 0.01), 0xa86a14, { y: -0.03, z: 0.016, shine: 0.7 });
      both((s) => k.add(hoop(0.012, 0.0035, Math.PI, 5, 20), 0xa86a14, { x: s * 0.025, y: 0.008, z: 0.018, rz: Math.PI, shine: 0.7 }));
      times(24, (i) => k.add(gem(0.0035), 0xffe080, { x: Math.cos((i / 24) * TURN) * 0.058, y: Math.sin((i / 24) * TURN) * 0.058, z: 0.014, shine: 0.8 }));
    });
    both((x) => { coins(k, 5, 0.043, { x: x * 0.42, z: 0.465 }); coins(k, 2, 0.036, { x: x * 0.335, z: 0.472 }); });
  },
  "merchants-guild"(k) {
    hall(k, 0.62, 0.62, 0.48, "plaster", TILE, {}, { rise: 0.3, gutter: true });
    door(k, 0.15, 0.18, { z: FRONT(0.48) });
    both((s) => { window(k, 0.09, 0.1, { x: s * 0.2, y: 0.2, z: FRONT(0.48) }, { shutters: 0x2f6a8a }); });
    for (const x of [-0.2, 0, 0.2]) window(k, 0.075, 0.11, { x, y: 0.46, z: FRONT(0.48) }, { shutters: 0x2f6a8a, flowers: true });
    gablet(k, 0.22, TILE, "plaster", { y: 0.63, z: 0.338 }, { h: 0.1 });
    k.group({ y: 0.706, z: 0.36, s: 0.86 }, () => {
      k.add(lathe([[0.03, -0.075], [0.03, -0.068], [0.008, -0.058], [0.006, 0.056], [0.012, 0.064], [0.002, 0.078]], 14), GOLD, { shine: 0.8 }).add(sweep([{ at: [-0.09, 0.052, 0], w: 0.004 }, { at: [0, 0.06, 0], w: 0.007 }, { at: [0.09, 0.052, 0], w: 0.004 }], { sides: 8, side: [0, 0, 1] }), GOLD, { shine: 0.8 });
      both((s) => { k.add(lathe([[0.003, -0.012], [0.02, -0.008], [0.031, 0.002], [0.032, 0.006]], 20, { ends: [0, "open"] }), GOLD, { x: s * 0.085, y: -0.006, shine: 0.8 }); times(3, (i) => k.add(sweep([{ at: [s * 0.085, 0.052, 0], w: 0.0014 }, { at: [s * 0.085 + Math.cos(i * 2.094) * 0.03, 0.0, Math.sin(i * 2.094) * 0.03], w: 0.0014 }], { sides: 4 }), tone(GOLD, 0.9))); });
    });
    crate(k, { x: 0.42, z: 0.24 }, 0.13);
    crate(k, { x: 0.44, y: 0.13, z: 0.22 }, 0.09);
    barrel(k, { x: -0.42, z: 0.24 });
    awning(k, 0.26, 0.13, [RED, 0xf6f0dc], { y: 0.4, z: FRONT(0.48) });
  },
  library(k) {
    walls(k, 0.82, 0.38, 0.5, "pale");
    plinth(k, 0.82, 0.5, 0.05, tone(PALE, 0.86));
    // Cornice with teeth, drum with small windows, dome.
    k.add(beam(0.88, 0.022, 0.56, 0.005), MARBLE, { y: 0.399 }).add(beam(0.855, 0.016, 0.535, 0.004), tone(MARBLE, 0.95), { y: 0.38 });
    both((z) => times(22, (i) => k.add(block(0.018, 0.014, 0.02, 0.003), MARBLE, { x: (i / 21 - 0.5) * 0.82, y: 0.368, z: z * 0.254, ry: z > 0 ? 0 : Math.PI })));
    both((x) => times(13, (i) => k.add(block(0.018, 0.014, 0.02, 0.003), MARBLE, { x: x * 0.414, y: 0.368, z: (i / 12 - 0.5) * 0.48, ry: x * HALF })));
    k.add(cylinder(0.236, 0.24, 0.09, 40), PALE, { y: 0.45 });
    times(12, (i) => k.group({ ry: (i / 12) * TURN, y: 0.45 }, () => { k.add(block(0.045, 0.05, 0.006, 0.002), LIT, { z: 0.234, glow: true }); both((s) => k.add(beam(0.014, 0.084, 0.018), MARBLE, { x: s * 0.034, z: 0.238 })); }));
    dome(k, 0.23, COPPER, { y: 0.5 });
    door(k, 0.15, 0.2, { z: FRONT(0.5) }, { frame: MARBLE });
    both((s) => column(k, s * 0.115, 0.29, 0.0, 0.33, 0.017));
    k.add(beam(0.29, 0.022, 0.085), MARBLE, { y: 0.341, z: 0.285 }).add(plate([[-0.15, 0], [0.15, 0], [0, 0.07]], 0.075, 0.006), MARBLE, { y: 0.352, z: 0.285 });
    // An open book as the sign over the door.
    both((s) => k.add(slab(s > 0 ? [[0, -0.014], [0.036, -0.01], [0.036, 0.018], [0, 0.014]] : [[-0.036, -0.01], [0, -0.014], [0, 0.014], [-0.036, 0.018]], 0.006, 0.002), GOLD, { y: 0.372, z: 0.322, shine: 0.6 }));
    for (const x of [-0.31, -0.2, 0.2, 0.31]) window(k, 0.058, 0.14, { x, y: 0.18, z: FRONT(0.5) }, { arch: true, frame: MARBLE });
    book(k, 0x2f5aa8, { x: 0.52, y: 0.018, z: 0.28, ry: 0.3 });
    book(k, RED, { x: 0.52, y: 0.052, z: 0.28, ry: -0.1 });
    book(k, GREEN, { x: 0.53, y: 0.086, z: 0.28, ry: 0.5 });
  },
  "scholars-guild"(k) {
    walls(k, 0.34, 0.72, 0.34, "pale");
    k.add(beam(0.42, 0.024, 0.42, 0.006), MARBLE, { y: 0.738 }).add(beam(0.385, 0.018, 0.385, 0.004), tone(MARBLE, 0.95), { y: 0.717 });
    times(4, (s) => k.group({ ry: s * HALF }, () => times(10, (i) => k.add(block(0.018, 0.016, 0.018, 0.003), MARBLE, { x: (i / 9 - 0.5) * 0.33, y: 0.7, z: 0.17 }))));
    dome(k, 0.19, 0x2f4fa8, { y: 0.765 });
    times(12, (i) => { const [a, u] = [i * 2.4, 0.25 + (i / 12) * 0.95]; k.add(gem(0.009), GOLD, { x: Math.cos(a) * Math.cos(u) * 0.194, y: 0.765 + Math.sin(u) * 0.194, z: Math.sin(a) * Math.cos(u) * 0.194, shine: 0.6 }); });
    // The telescope: three tubes with rings, on a stand.
    k.group({ x: 0.13, y: 0.96, z: 0.09, rz: -0.8, rx: 0.4 }, () => { k.add(lathe([[0.018, -0.1], [0.018, -0.03], [0.024, -0.03], [0.024, 0.04], [0.031, 0.04], [0.033, 0.11], [0.026, 0.11]], 22), 0xd8a040, { shine: 0.7 }); for (const [y, r] of [[-0.1, 0.02], [-0.03, 0.026], [0.04, 0.032], [0.108, 0.035]] as const) k.add(hoop(r, 0.0045, TURN, 6, 22), 0xf0c060, { y, rx: HALF, shine: 0.8 }); k.add(disc(0.027, 18), 0xa8e0ff, { y: 0.1105, rx: -HALF, glow: true }); });
    k.add(rod(0.008, 0.012, 0.09, 10), IRON, { x: 0.12, y: 0.91, z: 0.085, shine: 0.6 });
    both((x) => {
      hall(k, 0.3, 0.3, 0.36, "pale", 0x3f5aa8, { x: x * 0.34 }, { rise: 0.18 });
      window(k, 0.08, 0.09, { x: x * 0.34, y: 0.15, z: FRONT(0.36) }, { arch: true });
      lantern(k, { x: x * 0.13, y: 0.25, z: FRONT(0.34) });
    });
    door(k, 0.13, 0.18, { z: FRONT(0.34) + 0.01 });
    for (const y of [0.4, 0.57]) window(k, 0.07, 0.075, { y, z: FRONT(0.34) }, { arch: true });
    // An armillary sphere and books before the door, and a planter on the other side.
    k.group({ x: 0.2, z: 0.255 }, () => {
      k.add(lathe([[0.03, 0], [0.03, 0.008], [0.012, 0.016], [0.008, 0.05], [0.014, 0.06], [0.006, 0.07]], 16), 0xd8a040, { shine: 0.7 }).add(ball(0.016, 14), 0x3a7ad8, { y: 0.115 });
      for (const [rx, ry] of [[HALF, 0], [0, 0.4], [0, 1.9], [1.1, 0.5]] as const) k.add(hoop(0.045, 0.003, TURN, 5, 26), 0xf0c060, { y: 0.115, rx, ry, shine: 0.8 });
    });
    k.group({ x: -0.44, z: 0.25, s: 0.5 }, () => { book(k, RED, { y: 0.018, ry: 0.3 }); book(k, 0x2f5aa8, { y: 0.052, ry: -0.2 }); });
    pot(k, { x: -0.2, z: 0.255, s: 0.75 });
    k.group({ y: 1.02 }, () => { k.add(rock(0.022, 2), 0xffe070, { glow: true }); times(8, (i) => k.group({ rz: (i / 8) * TURN }, () => k.add(slab([[-0.007, 0.02], [0.007, 0.02], [0, i % 2 ? 0.04 : 0.052]], 0.006, 0.002), 0xffe890, { z: -0.003, glow: true }))); });
  },
  university(k) {
    both((x) => {
      hall(k, 0.36, 0.38, 0.42, "brick", SLATE, { x: x * 0.36 }, { rise: 0.2, gutter: true });
      for (const dx of [-0.08, 0.08]) for (const y of [0.13, 0.28]) window(k, 0.06, 0.08, { x: x * 0.36 + dx, y, z: FRONT(0.42) }, { frame: PALE });
      k.add(beam(0.36, 0.014, 0.018), PALE, { x: x * 0.36, y: 0.205, z: 0.218 });
      pot(k, { x: x * 0.18, z: 0.3, s: 0.8 });
    });
    walls(k, 0.3, 0.66, 0.34, "brick", { z: 0.08 });
    // Pale corner stones on the brick tower.
    both((x) => both((z) => times(11, (j) => k.add(beam(j % 2 ? 0.06 : 0.042, 0.054, j % 2 ? 0.042 : 0.06, 0.006), tone(PALE, 0.93 + chance(j, x + z) * 0.12), { x: x * (0.16 - (j % 2 ? 0.03 : 0.021)), y: 0.03 + j * 0.0595, z: 0.08 + z * (0.18 - (j % 2 ? 0.021 : 0.03)) }))));
    k.add(beam(0.37, 0.022, 0.41, 0.006), PALE, { y: 0.679, z: 0.08 }).add(beam(0.34, 0.018, 0.38, 0.004), tone(PALE, 0.92), { y: 0.66, z: 0.08 });
    peak(k, 0.26, 0.34, SLATE, { y: 0.69, z: 0.08 }, 4);
    door(k, 0.14, 0.2, { z: 0.264 }, { frame: PALE });
    window(k, 0.07, 0.07, { y: 0.375, z: 0.264 }, { frame: PALE });
    k.group({ y: 0.545, z: 0.262 }, () => {
      k.add(cylinder(0.072, 0.072, 0.02, 36), 0xfaf4e4, { rx: HALF }).add(hoop(0.075, 0.009, TURN, 8, 44), GOLD, { z: 0.01, shine: 0.8 }).add(hoop(0.046, 0.0015, TURN, 4, 36), 0xb09a70, { z: 0.0105 });
      times(12, (i) => k.group({ rz: (i / 12) * TURN }, () => k.add(box(i % 3 ? 0.0035 : 0.006, i % 3 ? 0.01 : 0.015, 0.004), 0x2a2018, { y: 0.057, z: 0.011 })));
      k.add(slab([[-0.004, 0], [0.004, 0], [0.002, 0.05], [0, 0.056], [-0.002, 0.05]], 0.003), 0x2a2018, { z: 0.013 }).add(slab([[-0.005, 0], [0.005, 0], [0, 0.038]], 0.003), 0x2a2018, { z: 0.016, rz: -HALF }).add(ball(0.007, 10), GOLD, { z: 0.017, shine: 0.8 });
    });
    flag(k, 0x2f5aa8, 0.18, { y: 1.02, z: 0.08 }, 0.13);
  },
  "alchemists-guild"(k) {
    roundTower(k, 0.23, 0.56, 0xb8a4c8);
    peak(k, 0.31, 0.42, 0x2f8a7a, { y: 0.56 });
    door(k, 0.13, 0.17, { z: 0.244 });
    both((x) => k.group({ ry: x * 0.5 }, () => window(k, 0.06, 0.09, { y: 0.36, z: 0.234 }, { arch: true })));
    chimney(k, { x: 0.2, y: 0.6, z: -0.06 }, 0.2, { r: 0.034 });
    flask(k, 0x5ae070, { x: 0.42, z: 0.2 }, 1, false);
    times(5, (i) => k.add(ball(0.016 - i * 0.002, 12), 0xb0ffb0, { x: 0.42 + (i % 2) * 0.03 - 0.015, y: 0.255 + i * 0.038, z: 0.2, glow: true }));
    hall(k, 0.3, 0.24, 0.3, "stone", 0x7a5ab0, { x: -0.36, z: -0.02 }, { rise: 0.16 });
    window(k, 0.09, 0.08, { x: -0.36, y: 0.14, z: 0.142 });
    flask(k, 0xe04a8a, { x: 0.28, z: 0.36 }, 0.56);
    flask(k, 0x4a8af0, { x: -0.22, z: 0.33 }, 0.42);
    // A still of copper: the kettle over a small fire, its neck, and the jar.
    k.group({ x: -0.4, z: 0.27 }, () => {
      k.add(lathe([[0.03, 0.05], [0.048, 0.062], [0.052, 0.085], [0.036, 0.11], [0.014, 0.125], [0.012, 0.145]], 24), 0xc87a40, { shine: 0.7 }).add(sweep([{ at: [0, 0.142, 0], w: 0.012 }, { at: [0.012, 0.16, 0], w: 0.011 }, { at: [0.04, 0.152, 0], w: 0.009 }, { at: [0.08, 0.075, 0], w: 0.006 }], { sides: 10, side: [0, 0, 1] }), 0xc87a40, { shine: 0.7 });
      times(3, (i) => k.add(rod(0.004, 0.004, 0.06, 6), IRON, { x: Math.cos(i * 2.1) * 0.038, y: 0.03, z: Math.sin(i * 2.1) * 0.038 }));
      fire(k, 0.24, { y: 0 });
      k.add(lathe([[0.022, 0], [0.025, 0.02], [0.025, 0.05], [0.014, 0.062], [0.016, 0.07]], 16), 0xffc84a, { x: 0.083, shine: 0.4 });
    });
    lantern(k, { x: 0.12, y: 0.25, z: 0.22 });
  },
  "wizards-guild"(k) {
    roundTower(k, 0.18, 0.72, 0xa89cc8);
    peak(k, 0.26, 0.42, 0x5a2aa8, { y: 0.72 });
    both((x) => {
      roundTower(k, 0.11, 0.42, 0xa89cc8, { x: x * 0.32, z: 0.05 });
      peak(k, 0.165, 0.28, 0x6a34c0, { x: x * 0.32, y: 0.42, z: 0.05 });
      window(k, 0.045, 0.08, { x: x * 0.32, y: 0.25, z: 0.167 }, { arch: true });
      // A bridge from tower to tower.
      k.add(beam(0.13, 0.022, 0.08, 0.004), tone(0xa89cc8, 1.05), { x: x * 0.2, y: 0.26, z: 0.05 });
      both((z) => { times(3, (i) => k.add(beam(0.024, 0.04, 0.016), tone(0xa89cc8, 0.95 + chance(i, z) * 0.15), { x: x * (0.17 + i * 0.03), y: 0.288, z: 0.05 + z * 0.032 })); k.add(hoop(0.05, 0.01, Math.PI, 6, 24), tone(0xa89cc8, 0.9), { x: x * 0.2, y: 0.202, z: 0.05 + z * 0.032 }); });
    });
    door(k, 0.13, 0.17, { z: 0.194 }, { colour: 0x3a2a7a });
    window(k, 0.07, 0.11, { y: 0.48, z: 0.184 }, { arch: true });
    // Runes that shine round the tower.
    times(9, (i) => k.group({ ry: (i / 9) * TURN + 0.35, y: 0.35 }, () => k.group({ z: 0.1965 }, () => { k.add(box(0.005, 0.034, 0.004), 0xf0dcff, { glow: true }).add(box(0.018, 0.005, 0.004), 0xf0dcff, { y: i % 2 ? 0.01 : -0.006, rz: i % 3 ? 0.6 : -0.5, glow: true }); })));
    k.add(ball(0.055, 24), 0xc8a0ff, { y: 1.24, glow: true }).add(hoop(0.1, 0.007, TURN, 7, 48), GOLD, { y: 1.24, rx: 1.2, rz: 0.3, shine: 0.85 }).add(hoop(0.084, 0.005, TURN, 6, 44), tone(GOLD, 1.1), { y: 1.24, rx: 1.9, rz: -0.5, shine: 0.85 });
    times(6, (i) => { const [x, y, z] = [Math.cos(i * 1.05) * 0.42, 0.75 + 0.3 * chance(i, 4), Math.sin(i * 1.05) * 0.2 + 0.1]; k.add(sweep([{ at: [0, -0.024, 0], w: 0.001 }, { at: [0, 0, 0], w: 0.013 }, { at: [0, 0.026, 0], w: 0.001 }], { sides: 6 }), 0xe0c0ff, { x, y, z, rz: chance(i, 2) - 0.5, glow: true }); });
  },
  shrine(k) {
    steps(k, 0.38, 0.32, 2, 0.045);
    both((x) => both((z) => column(k, x * 0.17, z * 0.14, 0.09, 0.3, 0.028)));
    k.add(beam(0.4, 0.022, 0.34, 0.003), MARBLE, { y: 0.4 }).add(beam(0.44, 0.022, 0.38, 0.005), tone(MARBLE, 1.03), { y: 0.421 });
    for (const s of [0, 1, 3]) k.group({ ry: s * HALF }, () => { const [n, out] = s % 2 ? [9, 0.2] : [11, 0.17]; times(n, (i) => k.add(block(0.014, 0.012, 0.014, 0.002), MARBLE, { x: ((i + 0.5) / n - 0.5) * (s % 2 ? 0.32 : 0.38), y: 0.4, z: out })); });
    k.group({ ry: HALF }, () => roof(k, 0.34, 0.4, 0.15, 0x3f8a9a, { y: 0.432 }, { wall: "marble", over: 0.03, trim: tone(MARBLE, 0.96), rafters: false }));
    // The altar with its cloth, bowls and flame.
    k.add(beam(0.12, 0.08, 0.09), tone(MARBLE, 0.92), { y: 0.13 }).add(beam(0.15, 0.018, 0.115), MARBLE, { y: 0.178 }).add(slab([[-0.03, -0.06], [0, -0.075], [0.03, -0.06], [0.03, 0], [-0.03, 0]], 0.004, 0.001), 0x3f8a9a, { y: 0.186, z: 0.058 }).add(lathe([[0.02, 0.187], [0.03, 0.193], [0.042, 0.206], [0.036, 0.206]], 20), GOLD, { shine: 0.8 });
    fire(k, 0.62, { y: 0.196 });
    both((x) => { k.add(rod(0.008, 0.009, 0.036, 10), 0xf8f0dc, { x: x * 0.058, y: 0.205, z: 0.03 }).add(ball(0.006, 8), 0xffc84a, { x: x * 0.058, y: 0.23, z: 0.03, s: [0.8, 1.7, 0.8], glow: true }); pot(k, { x: x * 0.215, y: 0, z: 0.215, s: 0.6 }); });
    medal(k, 0.034, GOLD, { y: 0.492, z: 0.176 }, 8);
    k.add(ball(0.026, 18), GOLD, { y: 0.62, z: 0.2, shine: 0.8 });
    tree(k, { x: 0.42, z: -0.05 }, 0x3f7a3a, 0.8);
  },
  temple(k) {
    temple(k, { w: 0.74, d: 0.56, h: 0.34, front: 4 });
    both((x) => brazier(k, { x: x * 0.5, z: 0.34 }));
  },
  parthenon(k) {
    temple(k, { w: 1.06, d: 0.62, h: 0.4, front: 6, side: 4, roofed: 0xd8d0c0, cover: "slate", leaf: GOLD });
  },
  cathedral(k) {
    hall(k, 0.4, 0.5, 0.62, "pale", 0x3f5a90, { z: -0.06, ry: HALF }, { rise: 0.32 });
    both((x) => {
      walls(k, 0.2, 0.78, 0.22, "pale", { x: x * 0.31, z: 0.16 });
      k.add(beam(0.25, 0.022, 0.27, 0.005), MARBLE, { x: x * 0.31, y: 0.796, z: 0.16 }).add(beam(0.232, 0.016, 0.252, 0.004), tone(MARBLE, 0.95), { x: x * 0.31, y: 0.777, z: 0.16 }).add(beam(0.23, 0.014, 0.25, 0.004), MARBLE, { x: x * 0.31, y: 0.45, z: 0.16 });
      peak(k, 0.16, 0.42, 0x3f5a90, { x: x * 0.31, y: 0.8, z: 0.16 }, 8, "slate");
      cross(k, { x: x * 0.31, y: 1.23, z: 0.16 }, 0.7);
      for (const y of [0.29, 0.6]) window(k, 0.06, 0.14, { x: x * 0.31, y, z: 0.282 }, { arch: true, frame: MARBLE });
    });
    door(k, 0.17, 0.2, { z: 0.272 }, { frame: MARBLE });
    k.add(hoop(0.137, 0.007, Math.PI, 6, 40), tone(MARBLE, 0.94), { y: 0.2, z: 0.268 });
    k.group({ y: 0.52, z: 0.266 }, () => {
      // The rose window: petals of coloured glass between stone ribs.
      k.add(disc(0.1, 40), 0x3a78c8, { z: 0.004, glow: true });
      times(12, (i) => k.group({ rz: (i / 12) * TURN }, () => { k.add(slab([[-0.007, 0.042], [0.007, 0.042], [0.016, 0.076], [0.009, 0.092], [-0.009, 0.092], [-0.016, 0.076]], 0.003), [0x6ab8f0, 0xff8a7a, 0x8ae0a0, 0xffd86a][i % 4]!, { z: 0.004, glow: true }); k.group({ rz: Math.PI / 12 }, () => k.add(beam(0.006, 0.06, 0.012, 0.002), MARBLE, { y: 0.07, z: 0.008 })); }));
      k.add(hoop(0.106, 0.011, TURN, 8, 48), MARBLE, { z: 0.01 }).add(hoop(0.123, 0.005, TURN, 6, 48), tone(MARBLE, 0.93), { z: 0.006 }).add(hoop(0.036, 0.006, TURN, 6, 28), MARBLE, { z: 0.01 }).add(disc(0.034, 24), 0xff8a5a, { z: 0.01, glow: true });
    });
    lantern(k, { x: -0.15, y: 0.3, z: 0.262 });
    lantern(k, { x: 0.15, y: 0.3, z: 0.262 });
  },
  oracle(k) {
    times(3, (i) => k.group({ y: i * 0.04 }, () => { const r = 0.42 - i * 0.045; k.add(lathe([[r, 0], [r + 0.004, 0.006], [r + 0.004, 0.032], [r - 0.002, 0.039], [r * 0.5, 0.039]], 44, { ends: ["open", 0] }), tone(MARBLE, 0.88 + i * 0.045)); times(20, (j) => k.group({ ry: ((j + i / 2) / 20) * TURN }, () => k.add(box(0.0025, 0.03, 0.003), tone(MARBLE, 0.62), { y: 0.019, z: r + 0.0035 }))); }));
    roundWall(k, 0.22, 0.34, tone(0xc8c0e0, 0.95), 0.12);
    times(10, (i) => column(k, Math.sin((i / 10 + 0.05) * TURN) * 0.29, Math.cos((i / 10 + 0.05) * TURN) * 0.29, 0.12, 0.32, 0.026));
    k.add(lathe([[0.2, 0.44], [0.335, 0.44], [0.335, 0.458], [0.345, 0.462], [0.345, 0.474], [0.365, 0.48], [0.365, 0.49], [0.3, 0.492]], 40), MARBLE);
    times(28, (i) => k.group({ ry: (i / 28) * TURN }, () => k.add(block(0.016, 0.012, 0.018, 0.002), tone(MARBLE, 1.03), { y: 0.467, z: 0.338 })));
    dome(k, 0.31, 0x7a6ac8, { y: 0.495 }, 0.85);
    door(k, 0.12, 0.17, { y: 0.12, z: 0.228 }, { colour: 0x2f4a9a, frame: MARBLE });
    k.add(ball(0.07, 20), 0xbfe8ff, { y: 0.86, glow: true });
    // An eye in the globe, and rings that turn round it.
    k.add(ball(0.03, 12), 0x4a7ae0, { y: 0.86, z: 0.052, s: [1, 1, 0.75], glow: true }).add(ball(0.014, 12), 0x101a40, { y: 0.86, z: 0.072, s: [0.7, 1.2, 0.5], glow: true });
    for (const a of [0.35, -0.6]) k.add(hoop(0.115, 0.0075, TURN, 6, 36), GOLD, { y: 0.86, rx: 1.25, rz: a, shine: 0.85 });
    both((x) => brazier(k, { x: x * 0.3, y: 0.0, z: 0.36, s: 0.8 }));
  },
  "city-walls"(k) {
    both((x) => {
      walls(k, 0.28, 0.72, 0.34, "stone", { x: x * 0.42 });
      plinth(k, 0.28, 0.34, 0.06, tone(STONE, 0.86), { x: x * 0.42 });
      battlements(k, 0.28, 0.34, 0.73, STONE, { x: x * 0.42 });
      flag(k, RED, 0.26, { x: x * 0.42, y: 0.78 });
      window(k, 0.045, 0.1, { x: x * 0.42, y: 0.52, z: 0.182 }, { arch: true, frame: PALE });
      banner(k, RED, 0.11, 0.2, { x: x * 0.42, y: 0.4, z: 0.188 });
      lantern(k, { x: x * 0.24, y: 0.27, z: 0.13 });
    });
    walls(k, 0.6, 0.5, 0.24, "stone");
    battlements(k, 0.56, 0.24, 0.51, STONE);
    k.group({ z: 0.132 }, () => {
      k.add(box(0.28, 0.22, 0.012), 0x14100e, { y: 0.11 }).add(cylinder(0.14, 0.14, 0.012, 32), 0x14100e, { y: 0.22, rx: HALF });
      // The gate of iron bars, its feet pointed.
      for (let i = -3; i <= 3; i++) { const top = 0.22 + Math.sqrt(0.0196 - (i * 0.0385) ** 2) - 0.004; k.add(beam(0.011, top - 0.02, 0.011), 0x5a626c, { x: i * 0.0385, y: (top + 0.02) / 2, z: 0.014, shine: 0.6 }).add(sweep([{ at: [i * 0.0385, 0.022, 0.014], w: 0.007 }, { at: [i * 0.0385, 0.002, 0.014], w: 0.001 }], { sides: 4, turn: 0.785 }), 0x5a626c, { shine: 0.6 }); }
      for (const [y, w] of [[0.06, 0.27], [0.125, 0.27], [0.19, 0.27], [0.255, 0.26], [0.31, 0.2]] as const) { k.add(beam(w, 0.01, 0.009, 0.002), 0x5a626c, { y, z: 0.018, shine: 0.6 }); for (let i = -3; i <= 3; i++) if (Math.abs(i * 0.0385) < w / 2) k.add(gem(0.0065), 0x7a828c, { x: i * 0.0385, y, z: 0.024, shine: 0.7 }); }
      archStones(k, 0.14, 0.05, 0.042, PALE, 13, { y: 0.22, z: -0.004 });
      both((s) => times(4, (j) => k.add(block(j % 2 ? 0.06 : 0.046, 0.052, 0.04), tone(PALE, 0.9 + chance(j, s) * 0.14), { x: s * (0.14 + (j % 2 ? 0.03 : 0.023)), y: 0.028 + j * 0.055, z: -0.004 })));
      shield(k, 0.06, 0x2a5ab0, { y: 0.41, z: 0.045 });
    });
  },
  "masons-hall"(k) {
    hall(k, 0.6, 0.36, 0.48, "brick", TILE, { x: -0.18 });
    door(k, 0.14, 0.17, { x: -0.18, z: FRONT(0.48) });
    both((s) => window(k, 0.08, 0.09, { x: -0.18 + s * 0.19, y: 0.2, z: FRONT(0.48) }, { frame: PALE }));
    gablet(k, 0.2, TILE, "brick", { x: -0.18, y: 0.362, z: 0.32 });
    // Square and compasses.
    k.group({ x: -0.18, y: 0.425, z: 0.338, s: 0.9 }, () => { both((s) => k.add(beam(0.01, 0.115, 0.008), GOLD, { x: s * 0.026, y: 0.012, rz: s * 0.46, shine: 0.8 }).add(beam(0.012, 0.085, 0.008), STEEL, { x: s * 0.03, y: -0.006, z: 0.006, rz: s * -0.78, shine: 0.8 })); k.add(ball(0.013, 12), GOLD, { y: 0.064, shine: 0.8 }); });
    k.group({ x: 0.36 }, () => {
      // A tower that is not finished: the last course has gaps.
      walls(k, 0.24, 0.3, 0.3, "stone");
      times(7, (i) => k.add(beam(0.07, 0.05, 0.045, 0.005), tone(STONE, 0.9 + chance(i, 1) * 0.2), { x: [-0.085, -0.01, 0.085, -0.09, 0.09, -0.09, 0.02][i]!, y: 0.326, z: [0.125, 0.125, 0.125, 0.02, -0.04, -0.12, -0.125][i]! }));
      both((x) => both((z) => { k.add(rod(0.011, 0.013, 0.74, 10), PLANK, { x: x * 0.17, y: 0.37, z: z * 0.2 }); for (const y of [0.352, 0.612, 0.5]) k.add(hoop(0.013, 0.004, TURN, 5, 12), 0xd8c8a0, { x: x * 0.17, y, z: z * 0.2, rx: HALF }); }));
      for (const y of [0.36, 0.62]) { times(8, (i) => k.add(beam(0.4 - chance(i, y) * 0.016, 0.014, 0.05, 0.003), tone(0xc89458, 0.85 + chance(i, y * 7) * 0.28), { y, z: (i - 3.5) * 0.054 })); both((x) => k.add(rod(0.008, 0.008, 0.46, 8), PLANK, { x: x * 0.17, y: y - 0.015, rx: HALF })); }
      both((s) => k.add(rod(0.007, 0.007, 0.42, 8), PLANK, { y: 0.49, z: 0.212 + s * 0.004, rz: HALF + s * 0.62 }));
      // A ladder, a pulley with its bucket, and bricks on the boards.
      k.group({ x: -0.06, z: 0.29, rx: -0.2 }, () => { both((s) => k.add(rod(0.006, 0.007, 0.42, 8), 0xb8844a, { x: s * 0.032, y: 0.21 })); times(8, (i) => k.add(rod(0.004, 0.004, 0.064, 6), 0xc89458, { y: 0.04 + i * 0.048, rz: HALF })); });
      bricks(k, 8, 3, { x: -0.03, y: 0.367, z: 0.14, s: 0.85 });
      k.add(beam(0.02, 0.02, 0.28), TIMBER, { x: 0.1, y: 0.71, z: 0.12 }).add(cylinder(0.02, 0.02, 0.01, 18), 0x8a5a30, { x: 0.1, y: 0.685, z: 0.25, rz: HALF }).add(rod(0.0025, 0.0025, 0.18, 5), 0xd8c8a0, { x: 0.1, y: 0.59, z: 0.27 }).add(lathe([[0.02, 0], [0.028, 0.045]], 16, { ends: [0, "open"] }), 0x8a5c30, { x: 0.1, y: 0.45, z: 0.27 }).add(hoop(0.026, 0.0025, Math.PI, 5, 20), IRON, { x: 0.1, y: 0.493, z: 0.27, shine: 0.6 });
    });
    bricks(k, 12, 4, { x: 0.08, z: 0.36, s: 0.82 });
    k.group({ x: -0.4, z: 0.32 }, () => { k.add(lathe([[0.05, 0], [0.062, 0.035], [0.055, 0.036]], 18), 0x7a5028).add(lathe([[0.053, 0.03], [0.03, 0.044], [0.004, 0.05]], 16), 0xd8d0c4).add(rod(0.004, 0.005, 0.07, 8), 0x8a5428, { x: 0.02, y: 0.07, z: 0.01, rz: -0.6 }); });
  },
  housing(k) {
    house(k, 0, { x: -0.26, z: -0.02 });
    house(k, 1, { x: 0.3, z: 0.06, s: 0.85 });
    tree(k, { x: 0.02, z: -0.2 }, GREEN, 1.1);
    fence(k, 0.12, 0.09, 4, { x: 0.02, z: 0.25 });
  },
  "trade-goods"(k) {
    crate(k, { x: -0.18, s: 2.6 }, 0.12);
    crate(k, { x: 0.18, z: -0.06, s: 2.2 }, 0.12);
    crate(k, { x: -0.06, y: 0.312, z: -0.02, s: 1.9 }, 0.12);
    k.group({ x: 0.34, z: 0.22, s: 2 }, () => sack(k, {}));
    basket(k, 0.06, 0.055, { x: 0.18, z: 0.26 });
    heap(k, 9, 0.021, 0xd83a2a, { x: 0.18, y: 0.036, z: 0.26 }, true);
    for (const [x, z, n] of [[-0.02, 0.32, 6], [0.1, 0.36, 4], [-0.13, 0.36, 3]] as const) coins(k, n, 0.055, { x, z });
    k.group({ x: -0.44, z: 0.2, s: 1.8 }, () => barrel(k, {}));
  },
};

const HOUSES: readonly (readonly [Wall, number])[] = [["plaster", TILE], ["pale", SLATE], ["planks", THATCH], ["plaster", 0x9a3a2a]];
export function house(k: Kit, i: number, at: Placed = {}): void {
  const [kind, colour] = HOUSES[i % 4]!;
  k.group(at, () => {
    hall(k, 0.52, 0.3, 0.42, kind, colour, {}, { rise: 0.27 });
    door(k, 0.12, 0.17, { x: -0.12, z: FRONT(0.42) }, { arch: i % 2 === 1, frame: i % 2 ? STONE : TIMBER });
    window(k, 0.09, 0.09, { x: 0.12, y: 0.17, z: FRONT(0.42) }, { shutters: [0x3f8a7a, 0xb04a30, 0x4a7ab0, GREEN][i % 4]!, flowers: true });
    chimney(k, { x: 0.14, y: 0.44, z: -0.08 }, 0.16, { smoke: i % 2 === 0, r: 0.036 });
    if (i % 4 === 1) { lantern(k, { x: -0.235, y: 0.25, z: FRONT(0.42) }); barrel(k, { x: 0.27, z: 0.262, s: 0.9 }); }
  });
}

export function build(make: (k: Kit) => void): ModelGeometry {
  const k = new Kit({ walk: "march", strike: "slash" });
  make(k);
  const { lit, glow } = k.build();
  return { lit, glow };
}
