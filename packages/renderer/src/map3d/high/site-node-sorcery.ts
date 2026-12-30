import { BufferAttribute, BufferGeometry, TorusGeometry } from "three";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { featureModel } from "../places";
import {
  around,
  blend,
  crystal,
  cut,
  faces,
  gleam,
  ground,
  HALF,
  outward,
  rnd,
  shade,
  still,
  TAU,
} from "../places/parts";
import { lathe, sweep, type V3 } from "../shapes";

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("node-sorcery")!;
export const high = (_banner: number): ModelGeometry => still(sorcery);

/** Concentric glowing pool disc with subtle radial ripples and arcane ley rays toward the rune stones. */
function poolDisc(k: Kit, radius: number, rings: number, sides: number, deep: number, bright: number, y: number): void {
  const points: number[] = [0, 0, 0];
  const index: number[] = [];
  for (let r = 1; r <= rings; r++) {
    const frac = r / rings;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU;
      const ripple = r < rings ? Math.sin(frac * Math.PI * 3 + Math.sin(a * 4) * 0.4) * 0.002 : 0;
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
    (x, _py, z) => {
      const d = Math.hypot(x, z) / radius;
      const ring = 0.07 * Math.sin(d * 18);
      return blend(bright, deep, Math.min(1, Math.max(0, d * 0.94 + ring)));
    },
    { y, glow: true },
  );
  // Subtle luminous ley lines connecting the crystal cluster to the 7 rune stones.
  const ley: V3[][] = [];
  around(7, 1, (cx, cz) => {
    const sx = -cz * 0.0065;
    const sz = cx * 0.0065;
    ley.push([
      [cx * 0.14 - sx, y + 0.002, cz * 0.14 - sz],
      [cx * 0.14 + sx, y + 0.002, cz * 0.14 + sz],
      [cx * 0.3 + sx * 0.4, y + 0.002, cz * 0.3 + sz * 0.4],
      [cx * 0.3 - sx * 0.4, y + 0.002, cz * 0.3 - sz * 0.4],
    ]);
  }, HALF + TAU / 14);
  k.add(faces(ley), (x, _y, z) => blend(0xdaf6ff, 0x62c4ff, Math.hypot(x, z) / 0.32), { glow: true });
}

/** Carved stone basin curb around the pool: 14 bevelled flagstones anchored into the earth. */
function basinCurb(k: Kit, radius: number, stone: number): void {
  const blocks = 14;
  const arc = (TAU / blocks) * 0.92;
  for (let i = 0; i < blocks; i++) {
    const a0 = (i / blocks) * TAU + (TAU / blocks) * 0.04;
    const a1 = a0 + arc;
    const rIn = radius - 0.015;
    const rOut = radius + 0.038;
    const yTop = 0.052 + (i % 2 ? 0.003 : -0.002);
    const yBot = 0.006;
    const pt = (r: number, a: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
    const g = faces([
      // Top face slightly bevelled inward
      [pt(rIn, a0, yTop - 0.003), pt(rOut, a0, yTop), pt(rOut, a1, yTop), pt(rIn, a1, yTop - 0.003)],
      // Inner lip down into the water
      [pt(rIn, a0, yBot), pt(rIn, a0, yTop - 0.003), pt(rIn, a1, yTop - 0.003), pt(rIn, a1, yBot)],
      // Outer slope into earth
      [pt(rOut, a0, yTop), pt(rOut + 0.01, a0, yBot), pt(rOut + 0.01, a1, yBot), pt(rOut, a1, yTop)],
      // End joints
      [pt(rIn, a0, yBot), pt(rOut + 0.01, a0, yBot), pt(rOut, a0, yTop), pt(rIn, a0, yTop - 0.003)],
      [pt(rIn, a1, yTop - 0.003), pt(rOut, a1, yTop), pt(rOut + 0.01, a1, yBot), pt(rIn, a1, yBot)],
    ]);
    const tint = 0.9 + rnd(i, 41) * 0.18;
    k.add(g, (_x, y) => shade(stone, (y > 0.04 ? 1.06 : 0.82) * tint));
  }
}

/** A crisp glowing glyph built outside the sloped face of a rune stone with outward-facing normals. */
function runeGlyph(k: Kit, variant: number, bright: number, h: number, flip: boolean): void {
  const s = flip ? -1 : 1;
  // Menhir surface extends to ~ +0.033 - 0.02*(y/h) on front and ~ -0.033 - 0.005*(y/h) on back.
  const zAt = (y: number): number => (flip ? -0.036 - 0.005 * (y / h) : 0.036 - 0.019 * (y / h));
  const stroke = (x0: number, y0: number, x1: number, y1: number, w = 0.0054): V3[] => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * w;
    const ny = (dx / len) * w;
    const z0 = zAt(y0);
    const z1 = zAt(y1);
    const quad: V3[] = [
      [x0 + nx, y0 + ny, z0],
      [x0 - nx, y0 - ny, z0],
      [x1 - nx, y1 - ny, z1],
      [x1 + nx, y1 + ny, z1],
    ];
    return s > 0 ? quad : quad.reverse();
  };
  const yMid = h * 0.48;
  const gh = h * 0.44;
  const top = yMid + gh * 0.5;
  const bot = yMid - gh * 0.5;
  const list: V3[][] = [];
  if (variant % 3 === 0) {
    list.push(stroke(0, bot, 0, top, 0.0046));
    list.push(stroke(-0.012, yMid + gh * 0.12, 0, top, 0.004));
    list.push(stroke(0.012, yMid + gh * 0.12, 0, top, 0.004));
    list.push(stroke(-0.011, yMid - gh * 0.14, 0.011, yMid - gh * 0.02, 0.004));
  } else if (variant % 3 === 1) {
    list.push(stroke(0, bot, 0, top * 0.96, 0.0046));
    list.push(stroke(-0.011, top, -0.011, yMid + gh * 0.06, 0.004));
    list.push(stroke(0.011, top, 0.011, yMid + gh * 0.06, 0.004));
    list.push(stroke(-0.012, yMid + gh * 0.06, 0.012, yMid + gh * 0.06, 0.004));
  } else {
    list.push(stroke(-0.011, bot, 0, top, 0.0044));
    list.push(stroke(0.011, bot, 0, top, 0.0044));
    list.push(stroke(-0.011, yMid - gh * 0.1, 0.011, yMid - gh * 0.1, 0.004));
  }
  k.add(faces(list), bright, { glow: true });
}

/** Seven sculpted standing rune menhirs around the node. */
function runeStones(k: Kit, bright: number, stone: number): void {
  around(
    7,
    0.388,
    (x, z, a, i) =>
      k.group({ x, z, ry: outward(a) }, () => {
        const h = 0.178 + rnd(i, 21) * 0.09;
        // Low stone plinth collar anchoring the menhir into the earth (no unseen bottom).
        k.add(
          lathe([[0.072, 0], [0.064, 0.022], [0.054, 0.036]], 6, { ends: ["open", 0] }),
          (_px, y) => shade(stone, y > 0.022 ? 0.94 : 0.74),
          { y: 0.006, ry: i * 0.6, s: [1.08, 1, 0.72], facet: true },
        );
        // Sculpted chamfered 6-sided menhir tapering to a chisel crown.
        const g = sweep(
          [
            { at: [0, -0.02, 0.002], w: 0.055, h: 0.036 },
            { at: [0, h * 0.35, -0.003], w: 0.048, h: 0.032 },
            { at: [0, h * 0.78, -0.009], w: 0.038, h: 0.026 },
            { at: [0, h, -0.012], w: 0.028, h: 0.019 },
          ],
          { sides: 6, ends: ["open", 0.022], square: 2.6 },
        );
        k.add(
          g,
          (_px, y) => {
            const band = Math.abs(Math.sin(y * 46 + i)) > 0.91 ? 0.91 : 1;
            return blend(shade(stone, 0.74), shade(stone, 1.16 * band), y / h);
          },
          { facet: true },
        );
        // Front and back carved glowing runes.
        runeGlyph(k, i, bright, h, false);
        runeGlyph(k, i + 1, bright, h, true);
      }),
    HALF + TAU / 14,
  );
}

/** A tall faceted quartz crystal with a stepped mineral collar and optional daughter crystals. */
function quartzCrystal(
  k: Kit,
  x: number,
  z: number,
  r: number,
  h: number,
  rz: number,
  rx: number,
  ry: number,
  ice: Paint,
  buds: readonly { angle: number; yFrac: number; hFrac: number; tilt: number }[] = [],
): void {
  k.group({ x, z, rz, rx, ry }, () => {
    // Stepped lower crystal collar where it emerges from the pool.
    k.add(
      cut(
        sweep(
          [
            { at: [0, -0.01, 0], w: r * 1.18, h: r * 1.05 },
            { at: [0, h * 0.14, 0], w: r * 1.06, h: r * 0.96 },
            { at: [0, h * 0.17, 0], w: r * 0.9, h: r * 0.84 },
          ],
          { sides: 6, ends: ["open", 0.008] },
        ),
      ),
      ice,
      { facet: true, shine: 0.24 },
    );
    // Main crystal shaft with subtle mid-swell and crisp faceted termination.
    k.add(
      cut(
        sweep(
          [
            { at: [0, h * 0.08, 0], w: r * 0.86, h: r * 0.8 },
            { at: [0, h * 0.45, 0], w: r * 0.97, h: r * 0.89 },
            { at: [0, h * 0.72, 0], w: r * 0.92, h: r * 0.85 },
          ],
          { sides: 6, ends: ["open", h * 0.28] },
        ),
      ),
      ice,
      { facet: true, shine: 0.25 },
    );
    for (const bud of buds) {
      const bx = Math.cos(bud.angle) * r * 0.65;
      const bz = Math.sin(bud.angle) * r * 0.65;
      k.add(
        cut(crystal(r * 0.46, h * bud.hFrac, 5, 0.36)),
        ice,
        { x: bx, y: h * bud.yFrac, z: bz, ry: -bud.angle, rz: -bud.tilt, facet: true, shine: 0.24 },
      );
    }
  });
}

function sorcery(k: Kit): void {
  const [deep, bright, stone, earth] = [0x1f6fe0, 0xb8f0ff, 0xb4bccb, 0x9a9a92];
  ground(k, 0.44, (x, y, z) => {
    const d = Math.hypot(x, z) / 0.44;
    const moss = 0.08 * Math.sin(x * 16 + z * 11);
    return shade(blend(earth, 0x7e8a74, Math.max(0, moss)), y < 0.012 ? 0.7 : 1.04 - 0.16 * d * d);
  }, { sides: 22, top: 0.025, wild: 0.024 });

  poolDisc(k, 0.328, 2, 20, deep, bright, 0.036);
  basinCurb(k, 0.332, stone);
  runeStones(k, bright, stone);

  const ice: Paint = (_x, y) => blend(0x0f62f0, 0xc8f4ff, Math.min(1, Math.max(0, y / 0.64)) ** 1.15);

  // Five primary sculpted crystals matching the ordinary silhouette & heights, with side daughter crystals.
  quartzCrystal(k, 0, -0.03, 0.086, 0.72, 0, 0, 0.15, ice, [
    { angle: 0.5, yFrac: 0.22, hFrac: 0.32, tilt: 0.5 },
    { angle: 3.4, yFrac: 0.16, hFrac: 0.28, tilt: 0.55 },
  ]);
  quartzCrystal(k, 0.13, 0.02, 0.06, 0.46, -0.24, 0, 0.7, ice, [{ angle: -0.4, yFrac: 0.18, hFrac: 0.36, tilt: 0.46 }]);
  quartzCrystal(k, -0.13, 0, 0.062, 0.52, 0.22, 0, 1.4, ice, [{ angle: 2.5, yFrac: 0.2, hFrac: 0.34, tilt: 0.44 }]);
  quartzCrystal(k, 0.03, 0.13, 0.05, 0.34, -0.05, 0.3, 2.1, ice);
  quartzCrystal(k, -0.05, -0.16, 0.05, 0.38, 0.1, -0.28, 0.4, ice);

  // Glowing splinters of light clustered at the crystal feet.
  const splinters: readonly [number, number, number, number][] = [
    [0.2, -0.1, 0.16, 0.025],
    [-0.21, -0.09, 0.14, 0.024],
    [-0.13, 0.17, 0.17, 0.026],
    [0.19, 0.16, 0.13, 0.023],
    [0.08, -0.21, 0.12, 0.02],
    [-0.23, 0.06, 0.11, 0.019],
    [0.23, 0.04, 0.11, 0.019],
    [-0.03, 0.22, 0.13, 0.021],
  ];
  for (const [i, [x, z, h, r]] of splinters.entries()) {
    k.add(
      cut(crystal(r, h, 5, 0.48)),
      gleam((_px, y) => blend(0x6fc8ff, 0xf2feff, y / h), 0.25),
      { x, y: 0.025, z, rz: -x * 1.45, rx: z * 1.45, ry: i * 0.9, facet: true, glow: true },
    );
  }

  // Orbiting arcane halo ring, coplanar inner thread, and 3 faceted floating crystal shards.
  k.group({ y: 0.56, z: -0.03, rx: 0.3, rz: 0.22 }, () => {
    k.add(new TorusGeometry(0.235, 0.011, 5, 24).rotateX(HALF), 0x9fe8ff, { glow: true });
    k.add(new TorusGeometry(0.205, 0.004, 4, 20).rotateX(HALF), 0xdcf9ff, { glow: true });
    around(
      3,
      0.235,
      (x, z, a, i) =>
        k.group({ x, z, ry: outward(a) + i * 0.4 }, () => {
          // Sharp double-terminated crystal shard.
          k.add(
            cut(
              sweep(
                [
                  { at: [0, -0.018, 0], w: 0.024, h: 0.022 },
                  { at: [0, 0.016, 0], w: 0.024, h: 0.022 },
                ],
                { sides: 6, ends: [0.034, 0.04] },
              ),
            ),
            gleam(0xe8fbff, 0.34),
            { facet: true, glow: true },
          );
        }),
      0.4,
    );
    around(3, 0.205, (x, z) => k.add(shape.gem(0.011), 0xffffff, { x, z, s: [0.8, 1.4, 0.8], glow: true }), 0.4 + Math.PI / 3);
  });
}
