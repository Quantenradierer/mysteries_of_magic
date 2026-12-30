import { BufferAttribute, BufferGeometry } from "three";
import { type Kit, type ModelGeometry, type Paint } from "../kit";
import { featureModel } from "../places";
import {
  around,
  blend,
  crystal,
  faces,
  ground,
  HALF,
  leafage,
  outward,
  rnd,
  shade,
  still,
  TAU,
} from "../places/parts";
import { lathe, smooth, sweep, type V3 } from "../shapes";

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("node-nature")!;
export const high = (_banner: number): ModelGeometry => still(nature);

/** Concentric glowing spring pool with gentle water ripples. */
function springPool(k: Kit, radius: number, deep: number, bright: number, y: number): void {
  const [rings, sides] = [2, 20];
  const points: number[] = [0, 0, 0];
  const index: number[] = [];
  for (let r = 1; r <= rings; r++) {
    const frac = r / rings;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU;
      const ripple = r === 1 ? Math.sin(a * 5) * 0.002 : 0;
      points.push(Math.cos(a) * radius * frac, ripple, Math.sin(a) * radius * frac);
      const cur = 1 + (r - 1) * sides + i;
      const next = 1 + (r - 1) * sides + ((i + 1) % sides);
      if (r === 1) index.push(0, next, cur);
      else index.push(cur - sides, next - sides, cur, next - sides, next, cur);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  k.add(
    g,
    (x, _py, z) => blend(bright, deep, Math.min(1, Math.hypot(x, z) / radius)),
    { y, glow: true },
  );
}

/** Natural mossy stone rim cradling the glowing spring pool. */
function mossyRim(k: Kit, radius: number, stone: number): void {
  const blocks = 12;
  const arc = (TAU / blocks) * 0.9;
  for (let i = 0; i < blocks; i++) {
    const a0 = (i / blocks) * TAU + (TAU / blocks) * 0.05;
    const a1 = a0 + arc;
    const rIn = radius - 0.015;
    const rOut = radius + 0.04;
    const yTop = 0.05 + rnd(i, 61) * 0.009;
    const yBot = 0.006;
    const pt = (r: number, a: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
    const g = faces([
      [pt(rIn, a0, yTop - 0.004), pt(rOut, a0, yTop), pt(rOut, a1, yTop), pt(rIn, a1, yTop - 0.004)],
      [pt(rIn, a0, yBot), pt(rIn, a0, yTop - 0.004), pt(rIn, a1, yTop - 0.004), pt(rIn, a1, yBot)],
      [pt(rOut, a0, yTop), pt(rOut + 0.008, a0, yBot), pt(rOut + 0.008, a1, yBot), pt(rOut, a1, yTop)],
      [pt(rIn, a0, yBot), pt(rOut + 0.008, a0, yBot), pt(rOut, a0, yTop), pt(rIn, a0, yTop - 0.004)],
      [pt(rIn, a1, yTop - 0.004), pt(rOut, a1, yTop), pt(rOut + 0.008, a1, yBot), pt(rIn, a1, yBot)],
    ]);
    const tint = 0.92 + rnd(i, 62) * 0.16;
    k.add(g, (_x, y, _z, n) => (n.y > 0.72 && i % 2 === 0 ? blend(stone, 0x88ba4c, 0.58) : shade(stone, (y > 0.038 ? 1.06 : 0.82) * tint)));
  }
}

/** Carved glowing nature rune glyph along the sloped face of a menhir. */
function natureGlyph(k: Kit, variant: number, bright: number, h: number, flip: boolean): void {
  const s = flip ? -1 : 1;
  const zAt = (y: number): number => (flip ? -0.036 - 0.005 * (y / h) : 0.036 - 0.019 * (y / h));
  const stroke = (x0: number, y0: number, x1: number, y1: number, w = 0.005): V3[] => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * w;
    const ny = (dx / len) * w;
    const quad: V3[] = [
      [x0 + nx, y0 + ny, zAt(y0)],
      [x0 - nx, y0 - ny, zAt(y0)],
      [x1 - nx, y1 - ny, zAt(y1)],
      [x1 + nx, y1 + ny, zAt(y1)],
    ];
    return s > 0 ? quad : quad.reverse();
  };
  const yMid = h * 0.48;
  const gh = h * 0.42;
  const top = yMid + gh * 0.5;
  const bot = yMid - gh * 0.5;
  const list: V3[][] = [];
  if (variant % 2 === 0) {
    // Sprouting branch rune
    list.push(stroke(0, bot, 0, top, 0.0046));
    list.push(stroke(0, yMid - gh * 0.05, -0.012, yMid + gh * 0.28, 0.004));
    list.push(stroke(0, yMid + gh * 0.08, 0.012, yMid + gh * 0.36, 0.004));
  } else {
    // Leaf / seed lozenge with stem
    list.push(stroke(0, bot, 0, yMid - gh * 0.12, 0.0044));
    list.push(stroke(0, yMid - gh * 0.12, -0.011, yMid + gh * 0.15, 0.004));
    list.push(stroke(0, yMid - gh * 0.12, 0.011, yMid + gh * 0.15, 0.004));
    list.push(stroke(-0.011, yMid + gh * 0.15, 0, top, 0.004));
    list.push(stroke(0.011, yMid + gh * 0.15, 0, top, 0.004));
  }
  k.add(faces(list), bright, { glow: true });
}

/** Seven mossy weathered standing rune stones around the pool. */
function runeStones(k: Kit, bright: number, stone: number): void {
  around(
    7,
    0.388,
    (x, z, a, i) =>
      k.group({ x, z, ry: outward(a) }, () => {
        const h = 0.175 + rnd(i, 21) * 0.09;
        k.add(
          lathe([[0.07, 0], [0.062, 0.02], [0.052, 0.034]], 6, { ends: ["open", 0] }),
          (_px, y) => blend(0x5c843c, shade(stone, 0.88), y / 0.036),
          { y: 0.006, ry: i * 0.6, s: [1.08, 1, 0.72], facet: true },
        );
        const g = sweep(
          [
            { at: [0, -0.02, 0.002], w: 0.054, h: 0.035 },
            { at: [0, h * 0.38, -0.003], w: 0.047, h: 0.031 },
            { at: [0, h * 0.8, -0.009], w: 0.037, h: 0.025 },
            { at: [0, h, -0.012], w: 0.027, h: 0.018 },
          ],
          { sides: 6, ends: ["open", 0.022], square: 2.5 },
        );
        k.add(
          g,
          (_px, y) => (y < 0.048 ? blend(0x638a3f, stone, (y - 0.01) / 0.04) : blend(shade(stone, 0.78), shade(stone, 1.15), y / h)),
          { facet: true },
        );
        natureGlyph(k, i, bright, h, false);
        natureGlyph(k, i + 1, bright, h, true);
      }),
    HALF + TAU / 14,
  );
}

function nature(k: Kit): void {
  const [deep, bright, stone, earth] = [0x2fae3a, 0xe4ff8a, 0xb0b89a, 0x7a9a4a];
  ground(k, 0.44, (x, y, z) => {
    const d = Math.hypot(x, z) / 0.44;
    const lush = 0.08 * Math.sin(x * 15 + z * 13);
    return shade(blend(earth, 0x5c8434, Math.max(0, lush)), y < 0.012 ? 0.7 : 1.05 - 0.17 * d * d);
  }, { sides: 20, top: 0.025, wild: 0.024 });

  springPool(k, 0.326, deep, bright, 0.036);
  mossyRim(k, 0.33, stone);
  runeStones(k, bright, stone);

  // Ancient twisted, fluted trunk with bark texture.
  const bark: Paint = (x, y, z) => {
    const furrow = Math.sin(Math.atan2(z, x) * 7 + y * 14) * 0.09;
    return shade(blend(0x7c5838, 0xc49c68, Math.min(1, Math.max(0, y / 0.45))), 1 + furrow);
  };
  const trunk = sweep(
    smooth(
      [
        { at: [0, -0.01, 0], w: 0.135, h: 0.128 },
        { at: [0.008, 0.09, -0.006], w: 0.082, h: 0.078 },
        { at: [-0.01, 0.24, 0.008], w: 0.064, h: 0.062 },
        { at: [0.004, 0.38, -0.004], w: 0.074, h: 0.07 },
        { at: [0, 0.5, 0], w: 0.092, h: 0.088 },
      ],
      7,
    ),
    { sides: 8, ends: ["open", "open"] },
  );
  const tp = trunk.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < tp.count; i++) {
    const [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
    const a = Math.atan2(z, x);
    const flute = 1 + 0.11 * Math.cos(a * 6 + y * 5) * Math.max(0, 1 - y / 0.28);
    tp.setXYZ(i, x * flute, y, z * flute);
  }
  trunk.computeVertexNormals();
  k.add(trunk, bark);

  // Six sinuous buttress roots curling into the pool and earth.
  around(
    6,
    1,
    (cx, cz, a, i) => {
      const sx = -cz;
      const sz = cx;
      const bend = (i % 2 ? 1 : -1) * 0.032;
      k.add(
        sweep(
          smooth(
            [
              { at: [cx * 0.06, 0.15, cz * 0.06], w: 0.034, h: 0.042 },
              { at: [cx * 0.15 + sx * bend, 0.075, cz * 0.15 + sz * bend], w: 0.028, h: 0.03 },
              { at: [cx * 0.25 + sx * bend * 0.5, 0.036, cz * 0.25 + sz * bend * 0.5], w: 0.018, h: 0.018 },
              { at: [cx * 0.31, 0.01, cz * 0.31], w: 0.008, h: 0.009 },
            ],
            4,
          ),
          { sides: 5, ends: ["open", "open"], side: [-cz, 0, cx] },
        ),
        bark,
      );
      if (i % 2 === 0) {
        // Forked rootlet gripping the pool edge.
        const fa = a + 0.32;
        const [fx, fz] = [Math.cos(fa), Math.sin(fa)];
        k.add(
          sweep(
            [
              { at: [cx * 0.16 + sx * bend, 0.068, cz * 0.16 + sz * bend], w: 0.016 },
              { at: [fx * 0.28, 0.025, fz * 0.28], w: 0.007 },
            ],
            { sides: 4, ends: ["open", 0.004], side: [-fz, 0, fx] },
          ),
          bark,
        );
      }
    },
    0.4,
  );

  // Five gnarled supporting boughs reaching up into the wide outer canopy lobes.
  around(
    5,
    0.23,
    (x, z, a, i) => {
      const yEnd = 0.49 + rnd(i, 23) * 0.045;
      k.add(
        sweep(
          [
            { at: [x * 0.22, 0.36, z * 0.22], w: 0.032, h: 0.034 },
            { at: [x * 0.58, 0.43, z * 0.58], w: 0.024, h: 0.024 },
            { at: [x * 0.92, yEnd, z * 0.92], w: 0.014, h: 0.014 },
          ],
          { sides: 4, ends: ["open", "open"], side: [-Math.sin(a), 0, Math.cos(a)] },
        ),
        bark,
      );
    },
    0.3,
  );

  // Rich wide layered canopy in smooth luminous lime-to-emerald greens.
  const leaves: Paint = (_px, py) => blend(0x368c2e, 0xd4f462, Math.min(1, Math.max(0, (py + 0.09) / 0.23)));
  k.add(leafage(0.25, 11, 3, 5, 0.12), leaves, { y: 0.66, s: [1.05, 0.72, 1.05] });

  // Five main outer lobes + five smaller lower bridging leaf puffs under the crown edge.
  around(
    5,
    0.235,
    (x, z, a, i) => {
      const cy = 0.545 + rnd(i, 23) * 0.05;
      k.add(leafage(0.165, 8, 3, 30 + i, 0.13), leaves, { x, y: cy, z, ry: i * 1.3, s: [1.06, 0.74, 1.06] });
      const ba = a + TAU / 10;
      k.add(leafage(0.095, 6, 2, 50 + i, 0.14), leaves, {
        x: Math.cos(ba) * 0.22,
        y: cy - 0.015,
        z: Math.sin(ba) * 0.22,
        ry: i * 0.9,
        s: [1.05, 0.7, 1.05],
      });
    },
    0.3,
  );

  // Seven hanging glowing spirit blossoms under the outer canopy eaves.
  around(
    7,
    0.34,
    (x, z, _a, i) => {
      const y = 0.41 + rnd(i, 24) * 0.07;
      k.add(
        sweep([{ at: [x, y + 0.07, z], w: 0.004 }, { at: [x, y + 0.042, z], w: 0.003 }], { sides: 3, ends: ["open", "open"] }),
        0x5a8c3a,
      );
      k.add(lathe([[0.016, 0.04], [0.006, 0.052]], 4, { ends: ["open", 0] }), 0x4d8a32, { x, y, z });
      k.add(crystal(0.022, 0.048, 4, 0.5), (_px, py) => blend(0xffffb8, 0xc8ff68, py / 0.048), { x, y, z, glow: true });
    },
    0.7,
  );
}
