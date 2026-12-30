import { BufferAttribute, BufferGeometry } from "three";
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
import { lathe, smooth, sweep, type V3 } from "../shapes";

export const limit = 2000;
export const low = (_banner: number): ModelGeometry => featureModel("node-chaos")!;
export const high = (_banner: number): ModelGeometry => still(chaos);

/** Swirling molten lava pool with crusted magma bands. */
function lavaPool(k: Kit, radius: number, deep: number, bright: number, y: number): void {
  const [rings, sides] = [2, 22];
  const points: number[] = [0, 0, 0];
  const index: number[] = [];
  for (let r = 1; r <= rings; r++) {
    const frac = r / rings;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU;
      const heave = r === 1 ? Math.sin(a * 4) * 0.0025 : 0;
      points.push(Math.cos(a) * radius * frac, heave, Math.sin(a) * radius * frac);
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
      const swirl = Math.sin(Math.atan2(z, x) * 4 + d * 6) * 0.1;
      return blend(bright, deep, Math.min(1, Math.max(0, d + swirl)));
    },
    { y, glow: true },
  );
}

/** Fractured angular basalt rim stones around the magma pool. */
function basaltRim(k: Kit, radius: number, stone: number): void {
  const blocks = 14;
  const arc = (TAU / blocks) * 0.88;
  for (let i = 0; i < blocks; i++) {
    const a0 = (i / blocks) * TAU + (TAU / blocks) * 0.06;
    const a1 = a0 + arc;
    const rIn = radius - 0.015;
    const rOut = radius + 0.036;
    const y0 = 0.044 + rnd(i, 71) * 0.016;
    const y1 = 0.042 + rnd(i + 1, 71) * 0.014;
    const yBot = 0.01;
    const pt = (r: number, a: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
    const g = faces([
      [pt(rIn, a0, y0 - 0.005), pt(rOut, a0, y0), pt(rOut, a1, y1), pt(rIn, a1, y1 - 0.005)],
      [pt(rIn, a0, yBot), pt(rIn, a0, y0 - 0.005), pt(rIn, a1, y1 - 0.005), pt(rIn, a1, yBot)],
      [pt(rOut, a0, y0), pt(rOut + 0.01, a0, yBot), pt(rOut + 0.01, a1, yBot), pt(rOut, a1, y1)],
      [pt(rIn, a0, yBot), pt(rOut + 0.01, a0, yBot), pt(rOut, a0, y0), pt(rIn, a0, y0 - 0.005)],
      [pt(rIn, a1, y1 - 0.005), pt(rOut, a1, y1), pt(rOut + 0.01, a1, yBot), pt(rIn, a1, yBot)],
    ]);
    k.add(g, (_x, y) => blend(0x523c36, shade(stone, 0.92), (y - 0.01) / 0.048), { facet: true });
  }
}

/** Jagged glowing chaos rune glyph on the sloped stone face. */
function chaosGlyph(k: Kit, variant: number, bright: number, h: number, flip: boolean): void {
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
    // Jagged lightning / flame Z-rune
    list.push(stroke(-0.011, top, 0.01, yMid + gh * 0.06, 0.0044));
    list.push(stroke(0.01, yMid + gh * 0.06, -0.01, yMid - gh * 0.06, 0.0044));
    list.push(stroke(-0.01, yMid - gh * 0.06, 0.011, bot, 0.0044));
  } else {
    // Horned chaos fork
    list.push(stroke(0, bot, 0, yMid, 0.0046));
    list.push(stroke(-0.012, top, 0, yMid, 0.0042));
    list.push(stroke(0.012, top, 0, yMid, 0.0042));
    list.push(stroke(-0.011, yMid - gh * 0.14, 0.011, yMid - gh * 0.14, 0.004));
  }
  k.add(faces(list), (_x, y) => blend(0xff5212, bright, (y - bot) / gh), { glow: true });
}

/** Seven jagged scorched rune menhirs around the chaos pool. */
function runeStones(k: Kit, bright: number, stone: number): void {
  around(
    7,
    0.388,
    (x, z, a, i) =>
      k.group({ x, z, ry: outward(a) }, () => {
        const h = 0.175 + rnd(i, 21) * 0.09;
        k.add(
          lathe([[0.072, 0], [0.063, 0.02], [0.052, 0.034]], 6, { ends: ["open", 0] }),
          (_px, y) => blend(0x4d342e, shade(stone, 0.85), y / 0.036),
          { y: 0.006, ry: i * 0.6, s: [1.08, 1, 0.72], facet: true },
        );
        const g = sweep(
          [
            { at: [0, -0.02, 0.002], w: 0.054, h: 0.035 },
            { at: [0, h * 0.36, -0.003], w: 0.047, h: 0.031 },
            { at: [0, h * 0.78, -0.009], w: 0.037, h: 0.025 },
            { at: [0, h, -0.012], w: 0.027, h: 0.018 },
          ],
          { sides: 6, ends: ["open", 0.024], square: 2.5 },
        );
        k.add(
          g,
          (_px, y) => blend(shade(stone, 0.7), shade(stone, 1.15), y / h),
          { facet: true },
        );
        chaosGlyph(k, i, bright, h, false);
        chaosGlyph(k, i + 1, bright, h, true);
      }),
    HALF + TAU / 14,
  );
}

function chaos(k: Kit): void {
  const [deep, bright, stone, earth] = [0xe8280a, 0xffd24a, 0xa58a80, 0x7a5a4c];
  ground(k, 0.44, (x, y, z) => {
    const d = Math.hypot(x, z) / 0.44;
    const scorch = 0.08 * Math.sin(x * 18 - z * 14);
    return shade(blend(earth, 0x5c3e36, Math.max(0, scorch)), y < 0.012 ? 0.7 : 1.04 - 0.16 * d * d);
  }, { sides: 24, top: 0.025, wild: 0.024 });

  lavaPool(k, 0.326, deep, bright, 0.036);
  basaltRim(k, 0.33, stone);
  runeStones(k, bright, stone);

  // Craggy volcanic cone sculpted with vertical rock ribs and recessed lava clefts.
  const lavaAngles = [1.2, 2.75, 4.4, 5.7] as const;
  const crag = lathe([[0.23, 0], [0.18, 0.09], [0.15, 0.2], [0.125, 0.31], [0.1, 0.405], [0.078, 0.38]], 16, { ends: ["open", "open"], turn: 0.2 });
  const cp = crag.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    const r = Math.hypot(x, z);
    if (r < 0.01) continue;
    const a = Math.atan2(z, x);
    let cleft = 0;
    for (const la of lavaAngles) {
      const da = Math.atan2(Math.sin(a - la), Math.cos(a - la));
      if (Math.abs(da) < 0.32) cleft = Math.max(cleft, (1 - Math.abs(da) / 0.32) * 0.15);
    }
    const ridge = 0.07 * Math.sin(a * 8 + y * 9) + (y > 0.36 ? 0.06 * Math.sin(a * 5) : 0);
    const f = 1 + ridge - cleft;
    cp.setXYZ(i, x * f, y, z * f);
  }
  crag.computeVertexNormals();
  k.add(
    crag,
    (x, y, z) => {
      const a = Math.atan2(z, x);
      const heat = lavaAngles.some((la) => Math.abs(Math.atan2(Math.sin(a - la), Math.cos(a - la))) < 0.36) ? 0.16 : 0;
      return blend(shade(0x5a3e38, 0.9 + heat), 0xb88978, Math.min(1, y / 0.42 + Math.sin(a * 3) * 0.1));
    },
    { facet: true },
  );

  // Molten caldera surface at the top of the crag.
  k.add(
    lathe([[0.092, 0.375], [0.055, 0.39], [0.001, 0.395]], 12, { ends: ["open", "open"] }),
    (x, _y, z) => blend(0xfff08a, 0xff5a12, Math.hypot(x, z) / 0.095),
    { glow: true },
  );

  // Four glowing lava streams cascading down the crag clefts into the pool.
  for (const [a, w] of [[1.2, 0.044], [2.75, 0.036], [4.4, 0.04], [5.7, 0.034]] as const) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const row = (r: number, y: number, half: number): V3[] => [
      [c * r + s * half, y, s * r - c * half],
      [c * (r + 0.008) + s * half * 0.25, y + 0.006, s * (r + 0.008) - c * half * 0.25],
      [c * (r + 0.008) - s * half * 0.25, y + 0.006, s * (r + 0.008) + c * half * 0.25],
      [c * r - s * half, y, s * r + c * half],
    ];
    k.add(
      faces(
        [
          row(0.098, 0.402, w * 0.55),
          row(0.128, 0.305, w * 0.55),
          row(0.156, 0.195, w * 0.78),
          row(0.188, 0.095, w * 1.1),
          row(0.248, 0.036, w * 1.45),
        ].reduce<V3[][]>((acc, cur, idx, arr) => {
          if (idx === 0) return acc;
          const prev = arr[idx - 1]!;
          for (let j = 0; j < 3; j++) acc.push([prev[j]!, prev[j + 1]!, cur[j + 1]!, cur[j]!]);
          return acc;
        }, []),
      ),
      (x, y, z) => {
        const edge = Math.abs(Math.atan2(Math.sin(Math.atan2(z, x) - a), Math.cos(Math.atan2(z, x) - a))) * 4.5;
        return blend(0xff3808, 0xffe45e, Math.max(0, Math.min(1, y / 0.38 - edge * 0.32 + 0.12)));
      },
      { glow: true },
    );
  }

  // Sculpted swirling tongues of flame licking up from the caldera + rising ember sparks.
  const flames: readonly [number, number, number, number, number][] = [
    [0, 0, 0.45, 0.072, 0.045],
    [0.052, 0.03, 0.29, 0.048, -0.072],
    [-0.052, 0.025, 0.33, 0.05, 0.082],
    [0.005, -0.052, 0.26, 0.045, -0.06],
    [-0.02, -0.03, 0.2, 0.034, 0.05],
  ];
  for (const [i, [x, z, h, r, lean]] of flames.entries()) {
    const [c, d] = [Math.cos(i * 1.7), Math.sin(i * 1.7)];
    const at = (t: number, out: number): V3 => [x + c * lean * out, 0.375 + h * t, z + d * lean * out];
    k.add(
      sweep(
        smooth(
          [
            { at: at(0, 0), w: r * 0.82 },
            { at: at(0.24, 0.52), w: r },
            { at: at(0.56, 0), w: r * 0.58 },
            { at: at(0.82, -0.82), w: r * 0.2 },
          ],
          6,
        ),
        { sides: 6, ends: ["open", h * 0.22] },
      ),
      (_x, y) => blend(0xfff084, 0xff360a, Math.min(1, Math.max(0, (y - 0.375) / (h * 0.78)))),
      { glow: true },
    );
  }
  for (const [x, y, z, r] of [[0.03, 0.82, 0.02, 0.011], [-0.04, 0.74, -0.02, 0.009], [0.02, 0.68, -0.04, 0.008]] as const) {
    k.add(shape.gem(r), 0xffec88, { x, y, z, s: [0.8, 1.4, 0.8], glow: true });
  }

  // Ring of 6 jagged volcanic rock spikes around the crag with glowing magma fissures at their roots.
  around(
    6,
    0.27,
    (x, z, a, i) => {
      const h = 0.2 + rnd(i, 25) * 0.12;
      k.group({ x, y: -0.02, z, rz: -Math.cos(a) * 0.38, rx: Math.sin(a) * 0.38, ry: i * 1.1 }, () => {
        k.add(
          cut(crystal(0.046, h, 5, 0.68)),
          (_px, py) => blend(0x563d39, 0x9c786e, py / h),
          { facet: true },
        );
        k.add(
          cut(crystal(0.026, h * 0.45, 4, 0.65)),
          gleam((_px, py) => blend(0xff5210, 0xffcc44, py / (h * 0.45)), 0.3),
          { x: 0.022, y: 0.01, rz: -0.25, facet: true, glow: true },
        );
      });
    },
    0.25,
  );
}
