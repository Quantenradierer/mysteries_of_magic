// The walls of a city on the battlefield (docs/art/models-3d.md, H). They are low and wide: a stack fits on the wall walk, and
// the normal camera looks over them at the cells behind. Every piece ends at the edge of its cell with the same cross-section,
// so straight runs, corners, gates and breaches join.
import { type Kit, type ModelGeometry, type Paint, shape } from "../map3d/kit";
import { block as open5, faces } from "../map3d/places/parts";
import { lathe, plate, sweep, type V3 } from "../map3d/shapes";
import { straightWall } from "./field3d";
import { between, chance, lumps, scenic, tone } from "./scenic";

const { box, rock } = shape;
const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const STONE = 0xb5afa3;
const PALE = 0xd2ccbe;
const MORTAR = 0x8d877c;
const SLATE = 0x5b6f96;
const WOOD = 0x94643a;
const IRON = 0x6e757e;

/** Half the width of the wall body, and the height of the wall walk and of the deck over a gate. */
const WIDE = 0.34;
const WALK = 0.36;
const DECK = 0.5;
/** The height a stack on a wall stands at. */
export const wallTop = (gate: boolean): number => (gate ? DECK : WALK) + 0.012;

const brick = (seed: number): number => tone(STONE, 0.88 + chance(seed, 3) * 0.24);

/** A block of stone; `h` up from `y`. It has no underside: nobody can see one. */
const block = (k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, colour: Paint, ry = 0): void => void k.add(open5(w, h, d), colour, { x, y, z, ry });
/** Painted stones on a flat face that looks to +z: rows from the bottom up, each a list of joints from left to right. */
function masonry(k: Kit, rows: readonly (readonly [y0: number, y1: number, joints: readonly number[]])[], seed: number, colour = (n: number): number => brick(n)): void {
  rows.forEach(([y0, y1, joints], j) => joints.slice(1).forEach((b, i) => { const a = joints[i]! + 0.005; k.add(faces([[[a, y0, 0], [b - 0.005, y0, 0], [b - 0.005, y1 - 0.009, 0], [a, y1 - 0.009, 0]]]), colour(seed + j * 7 + i * 3)); }));
}
/** The paint of the quads of a sweep or lathe with `sides` sides: one colour for each, by its row and its place in it. */
function quads(sides: number, colour: (row: number, side: number) => number): Paint {
  // The kit asks for the colours corner by corner: two triangles for each quad, row by row.
  let corner = 0;
  return () => { const q = Math.floor(corner++ / 6); return colour(Math.floor(q / sides), q % sides); };
}

/** The wall from `from` to the edge of the cell, towards -z; from -0.5 it is the whole cell. `rich` lays single stones on its faces. */
function run(k: Kit, from: number, seed: number, rich: boolean): void {
  const len = 0.5 - from;
  const mid = -from - len / 2;
  block(k, 0, 0, mid, WIDE * 2, WALK - 0.02, len - 0.004, MORTAR);
  // The end that a gate or a breach leaves bare is masonry too.
  const cap: Parameters<typeof masonry>[1] = [[0, 0.115, [-0.34, -0.08, 0.18, 0.34]], [0.115, 0.23, [-0.34, -0.2, 0.06, 0.34]], [0.23, 0.345, [-0.34, -0.04, 0.34]]];
  k.group({ z: -0.5, ry: Math.PI }, () => masonry(k, cap, seed + 40));
  if (from < -0.4) k.group({ z: 0.5 }, () => masonry(k, cap, seed + 51));
  // Flagstones on the wall walk, laid in rows with broken joints.
  block(k, 0, WALK - 0.02, mid, WIDE * 2 - 0.06, 0.024, len, 0x988f80);
  const slabs = rich ? 5 : 1;
  k.group({ y: WALK + 0.0075, z: -from, rx: -HALF }, () => masonry(k, Array.from({ length: slabs }, (_, i) => [(len * i) / slabs, (len * (i + 1)) / slabs, [[-0.3, 0.02, 0.3], [-0.3, -0.13, 0.13, 0.3]][i % 2]!] as const), seed + 60, (n) => tone(0xc6beae, 0.88 + chance(n, 8) * 0.2)));
  for (const s of [-1, 1]) {
    // A plinth, courses of stone, a string course and the parapet.
    block(k, s * (WIDE + 0.008), 0, mid, 0.05, 0.05, len, tone(STONE, 0.86));
    if (rich)
      for (let row = 0; row < 3; row++) {
        const joints = row === 1 ? [-0.5, -0.375, -0.125, 0.125, 0.375, 0.5] : [-0.5, -0.25, 0, 0.25, 0.5];
        for (let i = 1; i < joints.length; i++) {
          const [a, b] = [Math.max(from, joints[i - 1]!), joints[i]!];
          if (b - a < 0.02) continue;
          // No joint at the edge of the cell for a stone that goes on in the next one.
          const [ga, gb] = [row === 1 && a === -0.5 ? 0 : 0.006, row === 1 && b === 0.5 ? 0 : 0.006];
          block(k, s * WIDE, 0.056 + row * 0.083, -(a + ga + b - gb) / 2, 0.034 + chance(i + row, s) * 0.012, 0.074, b - a - ga - gb, brick(seed + row * 7 + i * 3 + s));
        }
      }
    else k.group({ x: s * (WIDE + 0.001), ry: s * HALF }, () => masonry(k, [[0.056, 0.139, s > 0 ? [from, 0.5] : [-0.5, -from]], [0.139, 0.222, s > 0 ? [from, 0.4, 0.5] : [-0.5, -0.4, -from]], [0.222, 0.305, s > 0 ? [from, 0.5] : [-0.5, -from]]], seed + s));
    block(k, s * (WIDE + 0.005), 0.305, mid, 0.06, 0.03, len, PALE);
    block(k, s * WIDE, 0.335, mid, 0.066, 0.085, len, STONE);
    for (const z of [-0.375, -0.125, 0.125, 0.375]) if (z > from) block(k, s * WIDE, 0.415, -z, 0.078, 0.085, 0.135, PALE);
  }
}

const TURNS = [0, -HALF, Math.PI, HALF];
const open = (mask: number, each: (ry: number, i: number) => void): void => TURNS.forEach((ry, i) => { if (mask & (1 << i)) each(ry, i); });
/** Whether something at angle `a` (x = cos, z = sin) stands where a joined wall comes in. */
const joined = (mask: number, a: number, wide: number): boolean => [-HALF, 0, HALF, Math.PI].some((b, i) => (mask & (1 << i)) !== 0 && Math.cos(a - b) > Math.cos(wide));

/** Round masonry: each stone is two sides wide, and the joints of a course lie over the middles of the one below. */
const courses = (sides: number): Paint => quads(sides, (row, side) => tone(STONE, (row === 0 ? 0.84 : 0.8) + chance(Math.floor(((side + (row % 2)) % sides) / 2) * 5, row * 3 + 2) * 0.34));

/** A corner, an end or a crossing: a low round bastion with a stand for a stack. */
function bastion(k: Kit, mask: number): void {
  open(mask, (ry, i) => void k.group({ ry }, () => run(k, 0.3, i * 17, false)));
  const sides = 14;
  k.add(lathe([[0.46, 0], [0.44, 0.1], [0.43, 0.205], [0.425, 0.305]], sides, { ends: ["open", "open"] }), courses(sides), { facet: true });
  k.add(lathe([[0.425, 0.3], [0.448, 0.322], [0.41, 0.34]], sides, { ends: ["open", "open"] }), PALE);
  // The stand: a round flagstone in a ring of others.
  k.add(lathe([[0.41, WALK + 0.012], [0.22, WALK + 0.0121]], sides, { ends: ["open", 0] }), quads(sides, (row, side) => (row > 0 ? 0xb1a897 : tone(0xc6beae, 0.88 + chance(Math.floor(side / 2), 31) * 0.2))));
  k.add(lathe([[0.41, 0.33], [0.41, WALK + 0.012]], sides, { ends: ["open", "open"] }), PALE);
  for (let i = 0; i < sides; i++) {
    const a = ((i + 0.5) / sides) * TAU;
    if (joined(mask, a, 0.72)) continue;
    k.group({ x: Math.cos(a) * 0.4, z: Math.sin(a) * 0.4, ry: HALF - a }, () => {
      block(k, 0, 0.335, 0, 0.19, 0.085, 0.066, STONE);
      if (i % 2 === 0) block(k, 0, 0.415, 0, 0.135, 0.085, 0.078, PALE);
    });
  }
}

/** The tower of an unmanned corner: slim, so that it hides little, with a slate roof. */
function tower(k: Kit, mask: number): void {
  open(mask, (ry, i) => void k.group({ ry }, () => run(k, 0.25, i * 17, false)));
  const sides = 12;
  k.add(lathe([[0.36, 0], [0.33, 0.06], [0.318, 0.16], [0.31, 0.26], [0.305, 0.36], [0.3, 0.46], [0.3, 0.53]], sides, { ends: ["open", "open"] }), courses(sides), { facet: true });
  k.add(lathe([[0.3, 0.52], [0.35, 0.56], [0.35, 0.6]], sides, { ends: ["open", "open"] }), PALE);
  // The roof is broad at its eaves; each course of slates has its own light.
  k.add(lathe([[0.392, 0.58], [0.285, 0.655], [0.185, 0.755], [0.085, 0.885]], sides, { ends: ["open", 0.09] }), (() => { const paint = quads(sides, (row, side) => tone(SLATE, 0.88 + (row % 2) * 0.13 + chance(side, row) * 0.13)) as () => number; let n = 0; return () => (n++ < sides * 18 ? paint() : tone(SLATE, 1.16)); })());
  k.add(shape.gem(0.03), 0xf0c14e, { y: 0.978, shine: 0.8 });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    if (i % 2 || joined(mask, a, 0.5)) continue;
    k.group({ x: Math.cos(a) * 0.302, z: Math.sin(a) * 0.302, ry: HALF - a }, () => {
      block(k, 0, 0.33, 0, 0.075, 0.15, 0.02, PALE);
      block(k, 0, 0.35, 0.004, 0.028, 0.11, 0.02, 0x3a3634);
    });
  }
}

/** A gatehouse over a passage, seen the same from the field and from the city; the wall runs along x. */
function gatehouse(k: Kit): void {
  const [half, spring, deep] = [0.19, 0.19, 0.39];
  const arch = Array.from({ length: 9 }, (_, i): [number, number] => { const a = (i / 8) * Math.PI; return [Math.cos(a) * half, spring + Math.sin(a) * half * 0.95]; });
  k.add(plate([[-0.5, 0], [-half, 0], ...arch.reverse(), [half, 0], [0.5, 0], [0.5, DECK - 0.02], [-0.5, DECK - 0.02]], deep * 2), (_x, y) => tone(STONE, y > 0.3 ? 1 : 0.9), { s: [0.998, 1, 1] });
  for (const s of [-1, 1]) k.group({ x: s * 0.5, ry: s * HALF }, () => masonry(k, [[0, 0.16, [-0.39, -0.1, 0.2, 0.39]], [0.16, 0.32, [-0.39, -0.22, 0.08, 0.39]], [0.32, 0.48, [-0.39, 0.0, 0.39]]], 70 + s));
  for (const [x, w] of [[-0.35, 0.3], [0, 0.39], [0.35, 0.3]] as const) k.add(box(w - 0.008, 0.032, deep * 2 - 0.08), tone(0xbfb8a9, w > 0.35 ? 1.03 : 0.94), { x, y: DECK - 0.004 });
  for (const z of [-1, 1]) {
    // Doors at both ends, a little way in, or the camera would look over them.
    k.add(box(half * 2, 0.385, 0.03), WOOD, { y: 0.19, z: z * (deep - 0.06) });
    block(k, 0, 0, z * (deep - 0.044), 0.014, 0.37, 0.01, tone(WOOD, 0.55));
    for (const y of [0.14]) block(k, 0, y, z * (deep - 0.042), half * 2, 0.034, 0.012, IRON);
    // Arch stones, buttresses, parapet and lamps on each side.
    for (let i = 0; i < 5; i++) {
      const a = ((i + 0.5) / 5) * Math.PI;
      k.add(box(0.066, 0.135, 0.05), i === 2 ? 0xe4ddcc : tone(PALE, 0.9 + (i % 2) * 0.1), { x: Math.cos(a) * (half + 0.035), y: spring + Math.sin(a) * (half * 0.95 + 0.035), z: z * (deep + 0.005), rz: a });
    }
    for (const s of [-1, 1]) {
      block(k, s * 0.385, 0, z * deep, 0.17, 0.46, 0.09, brick(s + z * 3));
      k.add(rock(0.024), 0xffd070, { x: s * 0.29, y: 0.33, z: z * (deep + 0.055), glow: true });
    }
    block(k, 0, 0.445, z * deep, 1, 0.035, 0.08, PALE);
    block(k, 0, 0.48, z * deep, 1, 0.08, 0.066, STONE);
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) block(k, x, 0.555, z * deep, 0.12, 0.08, 0.078, PALE);
  }
}

const sidesOf = (mask: number): number => [1, 2, 4, 8].filter((b) => mask & b).length;

/** One wall cell, joined to its neighbours (`wallMask`). On a corner nobody stands on, `manned` false puts the tower. */
export const wallModel = (mask: number, gate: boolean, manned = true): ModelGeometry =>
  scenic((k) => {
    if (gate) k.group({ ry: mask & 5 ? HALF : 0 }, () => gatehouse(k));
    else if (straightWall(mask)) k.group({ ry: mask & 5 ? 0 : HALF }, () => run(k, -0.5, 17, true));
    else if (!manned && cornerWall(mask)) tower(k, mask);
    else bastion(k, mask);
  });
/** Two walls that meet at a right angle. */
export const cornerWall = (mask: number): boolean => sidesOf(mask) === 2 && !straightWall(mask);

/** What a breach leaves: broken ends on the walls beside it, and stones low enough to step over. A gate leaves its beams. */
export const brokenModel = (mask: number, gate = false): ModelGeometry =>
  scenic((k) => {
    open(mask, (ry, side) =>
      void k.group({ ry }, () => {
        // The courses step down from the full wall at the edge of the cell.
        [[0.42, 0.5, 0.335], [0.35, 0.42, 0.235], [0.29, 0.35, 0.15], [0.24, 0.29, 0.07]].forEach(([from, to, high], i) => {
          for (const [x, w] of [[-0.21, 0.26], [0.03, 0.22], [0.24, 0.2]] as const) {
            const h = high! * (i === 0 ? 1 : 0.8 + chance(side * 9 + i, x * 10) * 0.45);
            block(k, x, 0, -(from! + to!) / 2, w - 0.006, h, to! - from! + (i === 0 ? 0 : (chance(i, x * 7 + side) - 0.3) * 0.05), brick(side * 5 + i * 3 + x * 10), i === 0 ? 0 : (chance(i + side, x) - 0.5) * 0.12);
          }
        });
        k.group({ z: -0.5006, ry: Math.PI }, () => masonry(k, [[0, 0.115, [-0.34, -0.08, 0.18, 0.34]], [0.115, 0.23, [-0.34, -0.2, 0.06, 0.34]], [0.23, 0.335, [-0.34, -0.04, 0.34]]], side + 40));
        block(k, -WIDE, 0.335, -0.465, 0.066, 0.075, 0.07, STONE);
        block(k, WIDE, 0.335, -0.48, 0.066, 0.05, 0.04, STONE);
      }),
    );
    for (let i = 0; i < 13; i++) {
      const [a, r] = [i * 2.4 + mask, 0.11 * Math.sqrt(i + 0.6)];
      const s = 0.05 + chance(i, 6) * 0.05;
      k.add(box(s * 1.5, s, s * 1.1), i % 4 === 0 ? PALE : brick(i), { x: Math.cos(a) * r, y: s * 0.38, z: Math.sin(a) * r, rx: (chance(i, 1) - 0.5) * 0.9, ry: i * 1.9, rz: (chance(i, 2) - 0.5) * 0.7 });
    }
    k.add(lumps(Array.from({ length: 6 }, (_, i) => ({ at: [Math.cos(i * 1.05 + 0.4) * 0.27, 0.005, Math.sin(i * 1.05 + 0.4) * 0.27] as V3, r: 0.075 + chance(i, 9) * 0.03, s: [1.2, 0.5, 1.2] as V3, detail: 0 })), 0.2, 4), 0xa19a8d);
    if (gate) for (const [x, z, ry] of [[-0.12, 0.05, 0.7], [0.14, -0.1, -0.4], [0.05, 0.2, 2.6]] as const) k.add(box(0.34, 0.028, 0.075), WOOD, { x, y: 0.075, z, ry, rz: 0.12 });
  });

/** A tongue of flame, along a line that bends as it rises. */
function tongue(k: Kit, x: number, z: number, h: number, w: number, bend: number, colour: Paint): void {
  k.add(sweep([{ at: [x, 0, z], w: w * 0.75, h: w * 0.5 }, { at: [x + bend * 0.5, h * 0.2, z], w, h: w * 0.7 }, { at: [x + bend * 0.1, h * 0.45, z], w: w * 0.72, h: w * 0.5 }, { at: [x - bend * 0.6, h * 0.7, z], w: w * 0.36, h: w * 0.28 }], { sides: 5, ends: ["open", h * 0.3] }), colour, { glow: true });
}

/** The Wall of Fire along one side of a cell (x from -0.5 to 0.5): single flames, so that one sees between them. */
export const fireModel = (): ModelGeometry =>
  scenic((k) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x = -0.5 + (i + 0.5) / n;
      const h = 0.22 + chance(i, 4) * 0.1 + (i % 2) * 0.13;
      const bend = (i % 2 ? 1 : -1) * (0.05 + chance(i, 7) * 0.05);
      tongue(k, x, 0, h, 0.066, bend, (_x, y) => (y < h * 0.25 ? between(0xffd24a, 0xffa42a, y / (h * 0.25)) : between(0xff9a26, 0xe2300c, (y - h * 0.25) / (h * 0.6))));
      // The bright heart of the flame shows on both sides.
      if (i % 2) for (const z of [-0.028, 0.028]) k.add(sweep([{ at: [x, 0, z], w: 0.03, h: 0.02 }, { at: [x + bend * 0.45, h * 0.2, z], w: 0.034, h: 0.024 }], { sides: 5, ends: ["open", h * 0.3] }), (_x, y) => between(0xfffbd8, 0xffdc58, y / (h * 0.4)), { glow: true });
      if (i % 3 === 1) k.add(rock(0.013), 0xffc650, { x: x + 0.05, y: h + 0.03, z: 0.01, glow: true });
    }
    for (let i = 0; i < 4; i++) k.add(rock(0.035), 0x5a4a46, { x: -0.4 + i * 0.26, y: 0.006, z: (i % 2 ? 1 : -1) * 0.05, ry: i, s: [1.3, 0.6, 1], facet: true });
  });

/** The Wall of Darkness along one side of a cell: a bank of black smoke that billows up in heads, with violet light in it. */
export const darknessModel = (): ModelGeometry =>
  scenic((k) => {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = -0.5 + (i + 0.5) / n;
      const [h, s] = [0.27 + (i % 2) * 0.11 + chance(i, 5) * 0.05, i % 2 ? 1 : -1];
      k.add(sweep([{ at: [x, 0, 0], w: 0.095, h: 0.055 }, { at: [x + s * 0.02, h * 0.28, 0], w: 0.1, h: 0.065 }, { at: [x - s * 0.02, h * 0.5, 0], w: 0.062, h: 0.045 }, { at: [x - s * 0.005, h * 0.74, 0], w: 0.068, h: 0.05 }, { at: [x + s * 0.03, h * 0.97, 0], w: 0.034, h: 0.027 }, { at: [x + s * 0.065, h * 1.04, 0], w: 0.014, h: 0.012 }], { sides: 6, ends: ["open", 0.02] }), (_x, y) => between(0x2f2447, 0x6f55a0, y / h));
      // Light glows in the gaps between the heads.
      for (const z of [-0.035, 0.035]) k.add(sweep([{ at: [x + 0.1, 0.02, z * 0.4], w: 0.016 }, { at: [x + 0.085, h * 0.4, z * 0.7], w: 0.013 }], { sides: 4, ends: ["open", h * 0.3] }), (_x, y) => between(0x7a3ae0, 0xdcb0ff, y / (h * 0.6)), { glow: true });
      k.add(rock(0.012), 0xd0a0ff, { x: x + 0.09, y: h * 0.95 + 0.04, z: 0.02, glow: true });
    }
  });
