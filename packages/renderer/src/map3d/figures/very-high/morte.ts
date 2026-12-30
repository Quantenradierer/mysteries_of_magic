// Very-high-detail Morte, the black knight (~8x geometric resolution): flat-topped blackened
// steel great helm with 72-sided sweep, dull-gold keel ridge, breathing vents, glowing ember
// eyes and 11-strand cascading banner plume; broad 84-sided fluted black plate cuirass with
// 4-lame faulds, riveted haute-pieces, 56-sided 4-lame pauldrons, plush 72-lock fur mantle
// and sword emblem; tattered 19-fold 114x24 black cloak with crimson lining; articulated
// gauntlets, cuisses, greaves, and 36-sided pointed sabatons; and dark greatsword with
// glowing ember fuller.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { dome, elbow, lathe, oval, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import type { Finished } from "../finished";
import { byCell, CREST } from "../hero-form";
import { HALF } from "../heroes-17";
import { GAIT, KIT, KNIGHT } from "../morte";
import { lock as peltLock, spot } from "../pelt";
import { both, DARK_LEATHER, type Dress, type Fit, type Measures, shade } from "../soldier";

const BLACK = 0x434853;
const DULL = 0xd6a445;
const EYES = 0xff5030;
const LEGS = 0x383c46;
const BELT = 0x5a4636;
const FUR = 0x5a5260;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const alongT = (a: V3, b: V3, x: number, y: number, z: number): number => {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1);
};
const mailLinks = (colour: number, cell = 0.0048, round = 22): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * round)) % 2 ? 0.88 : 1.08);

function rivet(k: Kit, at: V3, r = 0.0038, colour = DULL, shine = 0.82): void {
  k.add(new SphereGeometry(r, 12, 8), colour, { x: at[0], y: at[1], z: at[2], shine });
}

function strapWithBuckle(k: Kit, a: V3, b: V3, w = 0.007, buckleAt = 0.5): void {
  const m = lerp(a, b, buckleAt);
  k.add(
    sweep(
      [
        { at: a, w, h: 0.003 },
        { at: m, w, h: 0.0035 },
        { at: b, w, h: 0.003 },
      ],
      { sides: 14, ends: ["open", "open"], side: [0, 1, 0] },
    ),
    DARK_LEATHER,
  );
  k.add(shape.box(w * 1.4, w * 1.4, 0.006), DULL, { x: m[0], y: m[1], z: m[2], shine: 0.8 });
}

function buildHead(k: Kit, m: Measures, banner: number): void {
  inHead(k, m, () => {
    const helm = sweep(
      smooth(
        [
          { at: [0, -0.112, 0.012], w: 0.056, h: 0.062 },
          { at: [0, -0.07, 0.008], w: 0.068, h: 0.078 },
          { at: [0, 0.0, 0.002], w: 0.076, h: 0.084 },
          { at: [0, 0.06, -0.002], w: 0.072, h: 0.077 },
          { at: [0, 0.088, -0.004], w: 0.058, h: 0.06 },
        ],
        36,
      ),
      { sides: 108, ends: [0, 0.012] },
    );
    const hp = helm.getAttribute("position");
    for (let i = 0; i < hp.count; i++) {
      const [x, y, z] = [hp.getX(i), hp.getY(i), hp.getZ(i)];
      if (z > 0.03 && y < -0.01 && Math.abs(x) < 0.04) {
        hp.setZ(i, z + (1 - Math.abs(x) / 0.04) * 0.008);
      }
    }
    helm.computeVertexNormals();
    k.add(helm, BLACK, { shine: 0.94 });

    k.add(lathe([[0.98, -0.007], [1.05, 0], [0.98, 0.007]], 64, { ends: ["open", "open"] }), DULL, { y: 0.074, z: -0.003, s: [0.07, 1, 0.074], shine: 0.78 });
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      rivet(k, [Math.cos(a) * 0.073, 0.074, Math.sin(a) * 0.077 - 0.003], 0.0032, DULL);
    }

    // Recessed dark visor eye slit + glowing red ember eyes.
    k.add(
      sweep(
        smooth(
          [-1, -0.5, 0, 0.5, 1].map((a) => ({
            at: [Math.sin(a * 0.95) * 0.077, 0.006 + Math.abs(a) * 0.006, 0.002 + Math.cos(a * 0.95) * 0.085] as V3,
            w: 0.011 - Math.abs(a) * 0.003,
            h: 0.004,
          })),
          32,
        ),
        { sides: 14, ends: [0, 0], side: [0, 1, 0] },
      ),
      0x15151a,
    );
    both((s) => {
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.012, 0.003, 0.0895], w: 0.0044 },
              { at: [s * 0.026, 0.007, 0.0855], w: 0.0066 },
              { at: [s * 0.042, 0.014, 0.0775], w: 0.0024 },
            ],
            18,
          ),
          { sides: 16, side: [0, 1, 0] },
        ),
        EYES,
        { glow: true },
      );
      k.add(
        sheet(
          [
            [
              [s * 0.006, 0.016, 0.091],
              [s * 0.028, 0.024, 0.085],
              [s * 0.05, 0.03, 0.073],
              [s * 0.066, 0.033, 0.05],
              [s * 0.078, 0.034, 0.022],
            ],
            [
              [s * 0.006, 0.027, 0.091],
              [s * 0.028, 0.036, 0.085],
              [s * 0.05, 0.043, 0.073],
              [s * 0.066, 0.045, 0.05],
              [s * 0.078, 0.045, 0.022],
            ],
          ],
          0.005,
        ),
        DULL,
        { shine: 0.78 },
      );
      for (let i = 0; i < 6; i++) {
        k.add(new SphereGeometry(0.0046, 12, 8), 0x15151a, { x: s * (0.015 + (i % 3) * 0.011), y: -0.026 - i * 0.011, z: 0.085 - i * 0.0022 });
      }
    });

    // Clean vertical dull-gold keel ridge.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.03, 0.085], w: 0.0065, h: 0.0065 },
            { at: [0, -0.04, 0.094], w: 0.0075, h: 0.0085 },
            { at: [0, -0.108, 0.076], w: 0.0055, h: 0.0065 },
          ],
          18,
        ),
        { sides: 18, ends: [0.002, 0.002] },
      ),
      DULL,
      { shine: 0.78 },
    );

    // Tiered dull-gold plume socket + 11 cascading fluted plume strands.
    k.add(lathe([[0.018, 0.09], [0.024, 0.1], [0.021, 0.112], [0.013, 0.125]], 36), DULL, { z: -0.006, shine: 0.82 });
    for (const [x, far, w, shadeF] of [
      [0, 1, 0.023, 1.0],
      [0.014, 0.94, 0.018, 0.9],
      [-0.014, 0.94, 0.018, 0.9],
      [0.026, 0.85, 0.014, 0.8],
      [-0.026, 0.85, 0.014, 0.8],
      [0.007, 0.98, 0.016, 1.06],
      [-0.007, 0.98, 0.016, 1.06],
      [0.02, 0.9, 0.013, 0.95],
      [-0.02, 0.9, 0.013, 0.95],
      [0.032, 0.8, 0.011, 0.76],
      [-0.032, 0.8, 0.011, 0.76],
    ] as const) {
      const rings = smooth(
        [
          { at: [x * 0.3, 0.112, -0.004], w: w * 0.4 },
          { at: [x * 0.8, 0.166 * (0.9 + far * 0.1), -0.03], w },
          { at: [x * 1.4, 0.158, -0.092 * far], w: w * 1.15 },
          { at: [x * 1.7, 0.088, -0.142 * far], w: w * 1.05 },
          { at: [x * 1.8, 0.0, -0.158 * far], w: w * 0.7 },
          { at: [x * 1.5, -0.066, -0.15 * far], w: 0.003 },
        ],
        36,
      );
      k.add(sweep(rings, { sides: 26, ends: [0.004, 0.004] }), shade(banner, shadeF));
    }
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;
  for (let i = 3; i >= 0; i--) {
    const [top, low] = [w.y + 0.004 - i * 0.026 * u, w.y - 0.034 * u - i * 0.026 * u];
    const grow = (t: number): number => 1 + 0.4 * ((i + t) / 4);
    k.add(
      sweep(
        [
          { at: [0, low, 0], w: w.w * grow(1.05), h: w.h * grow(1.15) },
          { at: [0, low + 0.007 * u, 0], w: w.w * grow(1), h: w.h * grow(1.1) },
          { at: [0, (low + top) * 0.5, 0], w: w.w * grow(0.55), h: w.h * grow(0.6) },
          { at: [0, top, 0], w: w.w * grow(0.1), h: w.h * grow(0.1) },
        ],
        { sides: 64, ends: ["open", "open"], square: 2.3 },
      ),
      (_x, y) => (i === 3 && y < low + 0.0065 * u ? DULL : i % 2 ? shade(BLACK, 0.9) : BLACK),
      { shine: 0.92, crisp: true },
    );
    const gr = grow(0.7);
    both((side) => {
      rivet(k, [side * w.w * gr * 0.86, low + 0.012 * u, w.h * gr * 0.56], 0.0036, DULL);
      rivet(k, [side * w.w * gr * 0.5, low + 0.012 * u, w.h * gr * 0.86], 0.0034, DULL);
    });
  }

  const cuirass = sweep(
    smooth(
      [
        { at: [0, w.y - 0.004, 0], w: w.w * 1.02, h: w.h * 1.04 },
        { at: [0, w.y + (c.y - w.y) * 0.45, 0.003 * u], w: w.w * 0.45 + c.w * 0.58, h: w.h * 0.45 + c.h * 0.82 },
        { at: [0, c.y + 0.008 * u, 0.006 * u], w: c.w * 1.05, h: c.h * 1.24 },
        { at: [0, s.y - 0.002, 0.003 * u], w: c.w * 1.0, h: c.h * 1.02 },
        { at: [0, s.y + 0.034 * u, 0.002 * u], w: 0.052 * u, h: 0.049 * u },
      ],
      56,
    ),
    { sides: 120, ends: ["open", 0], square: 2.35 },
  );
  const cp = cuirass.getAttribute("position");
  for (let i = 0; i < cp.count; i++) {
    const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    if (z > 0.02 && y > w.y + 0.02 * u && Math.abs(x) < c.w * 0.28) {
      cp.setZ(i, z + (1 - Math.abs(x) / (c.w * 0.28)) * 0.008);
    }
  }
  cuirass.computeVertexNormals();
  k.add(cuirass, (x, y, z) => (z > 0 && Math.abs(x) < c.w * 0.24 && y > w.y + 0.02 * u ? shade(BLACK, 1.08) : BLACK), { shine: 0.94 });

  k.add(
    sweep(
      [
        { at: [0, s.y + 0.018 * u, 0.002 * u], w: 0.066 * u * 1.18, h: 0.06 * u * 1.18 },
        { at: [0, s.y + 0.032 * u, 0.002 * u], w: 0.062 * u * 1.18, h: 0.057 * u * 1.18 },
        { at: [0, s.y + 0.046 * u, 0.002 * u], w: 0.05 * u * 1.18, h: 0.047 * u * 1.18 },
      ],
      { sides: 56, ends: ["open", 0] },
    ),
    DULL,
    { shine: 0.82 },
  );

  k.add(lathe([[0.97, -0.014 * u], [1.06, -0.007 * u], [1.06, 0.007 * u], [0.97, 0.014 * u]], 64, { square: 2.3, ends: ["open", "open"] }), BELT, { y: w.y, s: [w.w * 1.05, 1, w.h * 1.08] });
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    const [cx, cz] = [Math.cos(a) * w.w * 1.11, Math.sin(a) * w.h * 1.14];
    if (cz > w.h * 0.85 && Math.abs(cx) < 0.035) continue;
    rivet(k, [cx, w.y, cz], 0.0038, DULL);
  }
  const bz = w.h * 1.16;
  for (const [bw, bh, bx, by] of [[0.038, 0.006, 0, 0.015], [0.038, 0.006, 0, -0.015], [0.006, 0.032, 0.016, 0], [0.006, 0.032, -0.016, 0]] as const) {
    k.add(shape.box(bw, bh, 0.008), DULL, { x: bx, y: w.y + by, z: bz, shine: 0.82 });
  }
}

function pauldron(k: Kit, { m }: Fit, s: 1 | -1): void {
  k.group({ x: s * m.shoulder.x * 1.03, y: m.shoulder.y + 0.008 * m.unit, z: m.shoulder.z ?? 0, rz: -s * 0.3, s: m.unit * 1.2 }, () => {
    for (let i = 3; i >= 0; i--) {
      const [y, r] = [-i * 0.018, 0.056 - i * 0.0035];
      k.add(
        sweep(
          smooth(
            [
              { at: [s * i * 0.004, y - 0.024, 0], w: r, h: r * 1.05 },
              { at: [s * i * 0.004, y - 0.018, 0], w: r, h: r * 1.05 },
              { at: [s * i * 0.004, y + 0.004, 0], w: r * 0.9, h: r * 0.95 },
              { at: [s * i * 0.004, y + 0.024, 0], w: r * 0.5, h: r * 0.52 },
            ],
            28,
          ),
          { sides: 84, ends: ["open", 0.008] },
        ),
        (_x, h) => (i === 0 && h < y - 0.0185 ? DULL : i % 2 ? shade(BLACK, 0.88) : BLACK),
        { shine: 0.94, crisp: true },
      );
      for (const a of [-0.75, -0.38, 0, 0.38, 0.75]) {
        rivet(k, [s * i * 0.004 + Math.cos(a) * s * r * 0.95, y - 0.012, Math.sin(a) * r * 0.99], 0.003, DULL);
      }
    }
  });
}

function buildCloak(k: Kit, m: Measures): void {
  const y = m.shoulder.y + 0.022 * m.unit;
  const end = 0.04;
  const top = m.shoulder.x * 1.12;
  const hem = 0.24;
  const z = m.chest.h * 1.12;
  const back = 0.12;
  const long = y - end;
  const folds = 21;
  const cols = folds * 6;
  const tatters = [0.048, 0.018, 0.056, 0.012, 0.042, 0.024];
  const ease = (v: number): number => {
    const t = Math.min(1, Math.max(0, v));
    return t * t * (3 - 2 * t);
  };
  const at = (a: number, t: number, fold: number, lift = 0): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const behind = z + back * t ** 1.6 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [a * w, y - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022 + lift, -behind + a * a * (0.05 + 0.03 * t) + fold];
  };
  const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * folds) * 0.018 * ease((t - 0.08) / 0.55);
  const across = (i: number): number => (i / cols) * 2 - 1;
  const down = Array.from({ length: 28 }, (_, i) => i / 27);
  const rows = down.map((t) => Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t), t === 1 && i % 3 === 1 ? tatters[(i >> 1) % tatters.length]! : 0)));

  k.part("x1", [0, y, -z], () =>
    k.soft(
      (_x, py) => (y - py) / long,
      () => {
        k.add(sheet(rows, 0), byCell(cols, (j, i) => (j >= down.length - 3 || i === 0 || i === cols - 1 ? DULL : 0x57505f)));
        k.add(
          sheet(
            [1, 0.88, 0.75, 0.62, 0.48, 0.35, 0.22, 0.1, 0].map((t) =>
              Array.from({ length: 30 }, (_, i) => at((i / 29) * 2 - 1, t, 0.018 * ease((t - 0.08) / 0.55) + 0.007)),
            ),
            0,
          ),
          0x9c3038,
        );

        const down0 = 0.5;
        const size = 0.06;
        const reach = (size * 1.15) / long;
        const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
        k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.006, ry: Math.PI }, () =>
          k.group({ rx: Math.atan2(p[2] - q[2], p[1] - q[1]) * -1, s: size }, () => {
            for (const o of CREST.sword) k.add(plate(o, 0.14, 0.03), DULL, { shine: 0.78 });
            k.add(plate([[-0.06, -0.8], [0.06, -0.8], [0.05, 0.25], [-0.05, 0.25]], 0.18), shade(DULL, 0.72), { shine: 0.5 });
          }),
        );
      },
    ),
  );
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  both((s) => {
    pauldron(k, f, s);
    const angles = Array.from({ length: 13 }, (_, i) => -0.9 + (i / 12) * 1.8);
    const haute = sheet(
      angles.map((a): V3[] => [
        [s * (0.074 + Math.cos(a) * 0.03), m.shoulder.y + 0.036, Math.sin(a) * 0.066],
        [s * (0.086 + Math.cos(a) * 0.033), m.shoulder.y + 0.076 - Math.abs(a) * 0.014, Math.sin(a) * 0.07],
        [s * (0.09 + Math.cos(a) * 0.034), m.shoulder.y + 0.09 - Math.abs(a) * 0.02, Math.sin(a) * 0.072],
      ]),
      0.007,
    );
    k.add(haute, byCell(2, (j) => (j === 1 ? DULL : BLACK)), { shine: 0.92 });
    rivet(k, [s * 0.11, m.shoulder.y + 0.06, 0.04], 0.0034, DULL);
  });

  // Proud dull-gold Sword Crest on the breastplate.
  k.group({ y: m.chest.y + 0.004, z: m.chest.h * 1.4, s: 0.04 }, () => {
    k.add(plate(CREST.sword[0]!, 0.2, 0.05), DULL, { shine: 0.85 });
    k.add(new SphereGeometry(0.18, 20, 14), EYES, { y: 0.45, z: 0.15, glow: true });
  });

  // Tabard in owner's banner colour with crisp dull-gold border via byCell.
  const y0 = m.waist.y - 0.014 * m.unit;
  const cols = Array.from({ length: 15 }, (_, i) => (i / 14) * 2 - 1);
  const ts = Array.from({ length: 14 }, (_, i) => 1 - i / 13);
  const tabRows = ts.map((t, j): V3[] =>
    cols.map((a) => [
      a * 0.058 * (0.85 + t * 0.3),
      y0 - t * 0.16 + (j === 0 ? Math.abs(a) * 0.04 : 0),
      m.waist.h * (1.1 + 0.4 * Math.sqrt(t)) + 0.012 - Math.abs(a) * 0.008,
    ]),
  );
  k.add(sheet(tabRows, 0.006), byCell(cols.length - 1, (j, i) => (j === 0 || i === 0 || i === cols.length - 2 ? DULL : banner)));

  // Plush dark fur mantle laid closely along the shoulders.
  const furRings = smooth(
    [
      [-0.15, 0.03, -0.03],
      [-0.1, 0.05, -0.08],
      [0, 0.056, -0.098],
      [0.1, 0.05, -0.08],
      [0.15, 0.03, -0.03],
    ].map(([x, y, z]) => ({
      at: [x!, m.shoulder.y + y!, z!] as V3,
      w: 0.028,
    })),
    36,
  );
  k.add(sweep(furRings, { sides: 32, ends: [0.014, 0.014], side: [0, 1, 0] }), FUR);
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 34; i++) {
      const t = 0.05 + (i / 33) * 0.9;
      const turn = -1.6 - row * 0.45 + (i % 2 ? 0.16 : -0.16);
      peltLock(k, spot(furRings, t, turn), { long: 0.03, w: 0.011, flow: [0, -1, -0.55], lift: 0.14, colour: FUR, tip: shade(FUR, 1.22), flat: true });
    }
  }

  buildCloak(k, m);
}

function buildArm(k: Kit, m: Measures, side: 1 | -1, target: V3, hint: V3, hold: (hand: V3) => void): void {
  const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
  const { mid, end } = elbow(shoulder, target, m.upper, m.fore, hint);
  const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
  const size = Math.hypot(...way) || 1;
  const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
  const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
  const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });

  k.part(side > 0 ? "armL" : "armR", shoulder, () => {
    k.part(side > 0 ? "foreL" : "foreR", mid, () => {
      k.soft(bent, () => {
        k.add(sweep(smooth([up(-0.12, 0.031), up(0.5, 0.033), down(0.25, 0.031), down(0.84, 0.025)], 32), { sides: 48, ends: ["open", "open"] }), mailLinks(0x525864), { shine: 0.45 });
      });

      k.add(
        sweep(smooth([up(0.22, 0.036), up(0.52, 0.037), up(0.82, 0.033)], 28), { sides: 64, ends: ["open", "open"] }),
        (x, y, z) => (alongT(shoulder, mid, x, y, z) > 0.74 ? DULL : BLACK),
        { shine: 0.92, crisp: true },
      );

      k.add(new SphereGeometry(0.036 * m.arm, 36, 26), BLACK, { x: mid[0], y: mid[1], z: mid[2], shine: 0.94 });
      k.add(dome(oval(0.024 * m.arm, 0.028 * m.arm, 36), 0.013 * m.arm, 0.005, 6), DULL, { x: mid[0] + side * 0.03 * m.arm, y: mid[1], z: mid[2], ry: side * HALF, shine: 0.85 });

      k.add(
        sweep(smooth([down(0.18, 0.035), down(0.5, 0.031), down(0.84, 0.026)], 28), { sides: 64, ends: ["open", "open"] }),
        (x, y, z) => (alongT(mid, end, x, y, z) < 0.25 ? DULL : BLACK),
        { shine: 0.92, crisp: true },
      );

      const back = (t: number): V3 => lerp(end, mid, t);
      k.add(sweep([{ at: back(0.68), w: 0.037 * m.arm * 1.15 }, { at: back(0.6), w: 0.036 * m.arm * 1.15 }, { at: back(0.2), w: 0.026 * m.arm }], { sides: 44, ends: [0, "open"] }), BLACK, { shine: 0.94 });
      k.add(sweep([{ at: back(0.7), w: 0.0385 * m.arm * 1.15 }, { at: back(0.62), w: 0.0385 * m.arm * 1.15 }], { sides: 44, ends: [0, 0] }), DULL, { shine: 0.85 });

      const wrist = Math.atan2(mid[2] - end[2], mid[0] - end[0]);
      k.group({ x: end[0], y: end[1], z: end[2], s: 0.03 * m.arm }, () => {
        k.add(new SphereGeometry(0.9, 24, 16), shade(BLACK, 0.85), { x: Math.cos(wrist) * 0.22, z: Math.sin(wrist) * 0.22, shine: 0.88 });
        const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
          void k.add(
            sweep(
              [0, 0.18, 0.35, 0.52, 0.7, 0.85, 1].map((t, idx): Ring => {
                const e = wrist + a + (b - a) * t;
                return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) * (idx === 2 || idx === 4 ? 1.15 : 0.92) };
              }),
              { sides: 18, ends: ["open", w * 0.42], side: [0, 1, 0] },
            ),
            BLACK,
            { shine: 0.92 },
          );
        [-0.6, -0.2, 0.2, 0.6].forEach((y, i) => finger(y, 0.8, 3.8 - Math.abs(i - 1.5) * 0.14, 0.78, 0.22));
        finger(0.54, -0.45, -1.9, 0.84, 0.22, 0.12);
      });

      hold(end);
    });
  });
}

function buildLeg(k: Kit, m: Measures, side: 1 | -1, forward: number): void {
  const hip: V3 = [side * m.hip.x, m.hip.y, 0];
  const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
  const thighDir = lerp(hip, mid, 1);
  k.part(side > 0 ? "legL" : "legR", hip, () => {
    k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
    k.add(
      sweep(
        smooth(
          [
            { at: lerp(hip, mid, 0.08), w: 0.036 * m.leg },
            { at: lerp(hip, mid, 0.5), w: 0.038 * m.leg },
            { at: lerp(hip, mid, 0.95), w: 0.031 * m.leg },
          ],
          14,
        ),
        { sides: 30, ends: [0.01, "open"] },
      ),
      LEGS,
    );
    // Black cuisse with slim dull-gold lower edge.
    k.add(
      sweep(
        smooth(
          [
            { at: [side * m.hip.x * 0.85, hip[1] - m.thigh * 0.05, 0.002], w: 0.036 * m.leg },
            { at: [side * m.hip.x * 1.06, hip[1] - m.thigh * 0.45, 0.008 * m.unit], w: 0.041 * m.leg },
            { at: [side * m.hip.x * 1.17, hip[1] - m.thigh * 0.68, 0.011 * m.unit], w: 0.042 * m.leg },
            { at: [side * m.hip.x * 1.2, hip[1] - m.thigh * 0.82, 0.012 * m.unit], w: 0.04 * m.leg },
          ],
          28,
        ),
        { sides: 64, ends: ["open", "open"] },
      ),
      (_x, y) => (y < thighDir[1] + 0.012 ? DULL : shade(BLACK, 0.94)),
      { shine: 0.9, crisp: true },
    );
    rivet(k, [mid[0] + side * 0.036, mid[1] + 0.035, mid[2] + 0.016], 0.0036, DULL);

    k.part(side > 0 ? "shinL" : "shinR", mid, () => {
      const [x, y, z] = end;
      const l = m.leg;
      const u = m.unit;
      k.add(
        sweep(
          smooth(
            [
              { at: [x, y - 0.012 * u, z], w: 0.027 * l },
              { at: [(x + mid[0]) / 2, (y + mid[1]) / 2, (z + mid[2]) / 2 - 0.004], w: 0.036 * l },
              { at: [mid[0], mid[1] - 0.004, mid[2]], w: 0.034 * l },
            ],
            36,
          ),
          { sides: 72, ends: ["open", 0.008] },
        ),
        BLACK,
        { shine: 0.94 },
      );
      strapWithBuckle(k, [x, y + 0.055, z - 0.036], [x, y + 0.055, z - 0.04], 0.0055);
      strapWithBuckle(k, [x, y + 0.115, z - 0.042], [x, y + 0.115, z - 0.046], 0.0055);

      k.group({ x: mid[0], y: mid[1], z: mid[2] + 0.018 * l, rx: HALF - 0.1, s: l }, () => {
        k.add(lathe([[0.032, -0.004], [0.028, 0.012], [0.012, 0.022]], 44, { ends: ["open", 0.002] }), DULL, { shine: 0.85 });
      });
      k.add(dome(oval(0.022, 0.026, 30), 0.011, 0.004, 5), BLACK, { x: mid[0] + side * 0.034, y: mid[1], z: mid[2] + 0.012, ry: side * HALF, shine: 0.92 });

      k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.24, s: u }, () => {
        const w = l / u;
        for (let i = 0; i < 4; i++) {
          const z0 = 0.008 + i * 0.016;
          const ww = (0.031 - i * 0.0048) * w;
          k.add(
            sweep(
              [
                { at: [0, 0.026 - i * 0.003, z0 - 0.005], w: ww, h: 0.02 - i * 0.002 },
                { at: [0, 0.021 - i * 0.003, z0 + 0.013], w: ww * 0.86, h: 0.016 - i * 0.002 },
              ],
              { sides: 38, ends: ["open", i === 3 ? 0.009 : 0.004], square: 2.3 },
            ),
            i % 2 ? shade(BLACK, 0.9) : BLACK,
            { shine: 0.92 },
          );
        }
        k.add(
          sweep(
            [
              { at: [0, 0.024, -0.034], w: 0.023 * w, h: 0.022 },
              { at: [0, 0.028, 0.004], w: 0.031 * w, h: 0.028 },
            ],
            { sides: 38, ends: [0.008, "open"], square: 2.6 },
          ),
          shade(BLACK, 0.9),
          { shine: 0.9 },
        );
        k.add(sweep([{ at: [0, 0.0215, 0.032], w: 0.0325 * w, h: 0.0225 }, { at: [0, 0.0205, 0.041], w: 0.032 * w, h: 0.0215 }], { sides: 38, ends: [0, 0], square: 2.6 }), DULL, { shine: 0.85 });
        k.add(sweep([{ at: [0, 0.018, -0.034], w: 0.0045 }, { at: [0, 0.02, -0.052], w: 0.002 }], { sides: 16 }), DULL, { shine: 0.85 });
      });
    });
  });
}

function buildWeapon(k: Kit, f: Fit): void {
  const long = f.handR[1] / f.m.unit - 0.012;
  k.group({ rx: Math.PI }, () => {
    const from = 0.062;
    const blen = long - 0.062;
    const w = 0.036;
    const taper = 0.78;
    const steps = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.86, 0.93, 1];
    const row = (x: number, z: number): V3[] =>
      steps.map((t) => {
        const wAt = t < 0.86 ? 1 - (1 - taper) * (t / 0.86) : taper * (1 - (t - 0.86) / 0.14);
        const zAt = t < 0.86 ? z : z * (1 - ((t - 0.86) / 0.14) * 0.9);
        return [x * w * wAt, from + blen * t, t === 1 ? 0 : zAt];
      });
    for (const s of [1, -1]) {
      k.add(
        sheet([row(-1, 0), row(-0.7, s * 0.0045), row(-0.42, s * 0.0085), row(0, s * 0.0045), row(0.42, s * 0.0085), row(0.7, s * 0.0045), row(1, 0)], 0),
        (x) => (Math.abs(x) > w * 0.5 ? 0xaab3c2 : Math.abs(x) > w * 0.16 ? 0x5d6472 : shade(0x5d6472, 0.82)),
        { facet: true, shine: 0.96, crisp: true },
      );
    }
    k.add(plate([[-0.0075, 0.09], [0.0075, 0.09], [0.006, 0.26], [0, 0.31], [-0.006, 0.26]], 0.017, 0.0012), EYES, { glow: true });
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.115, 0.082, 0], w: 0.004 },
            { at: [-0.085, 0.066, 0], w: 0.014 },
            { at: [0, 0.056, 0], w: 0.018 },
            { at: [0.085, 0.066, 0], w: 0.014 },
            { at: [0.115, 0.082, 0], w: 0.004 },
          ],
          36,
        ),
        { sides: 32, ends: [0.003, 0.003], side: [0, 1, 0] },
      ),
      0x4a4d57,
      { shine: 0.92 },
    );
    k.add(plate([[0, -0.026], [0.02, 0], [0, 0.026], [-0.02, 0]], 0.045, 0.006), DULL, { y: 0.058, shine: 0.85 });
    k.add(new SphereGeometry(0.0115, 18, 12), EYES, { y: 0.058, z: -0.024, s: [1, 1.3, 0.6], glow: true });
    k.add(new SphereGeometry(0.0115, 18, 12), EYES, { y: 0.058, z: 0.024, s: [1, 1.3, 0.6], glow: true });
    k.add(lathe(Array.from({ length: 33 }, (_, i) => [i % 2 ? 0.0148 : 0.0122, -0.09 + i * 0.0042] as const), 36), (_x, py) => (Math.round((py + 0.09) / 0.0084) % 2 ? 0x5a4030 : 0x463022));
    for (const y of [-0.085, 0.04]) {
      k.add(lathe([[0.0155, y - 0.004], [0.0165, y], [0.0155, y + 0.004]], 36, { ends: ["open", "open"] }), DULL, { shine: 0.82 });
    }
    // Fluted sculpted dull-gold pommel.
    k.add(lathe([[0.01, -0.125], [0.023, -0.11], [0.023, -0.096], [0.012, -0.086]], 40, { ends: [0.004, 0.002] }), DULL, { shine: 0.85 });
    k.add(new TorusGeometry(0.018, 0.0025, 10, 28), DULL, { y: -0.103, rx: HALF, shine: 0.88 });
  });
}

function buildMorte(k: Kit, banner: number): void {
  const { m } = KNIGHT;
  const dress: Dress = { tunic: BLACK, sleeve: BLACK, cuff: BLACK, ...KNIGHT.cloth };
  const reach = m.upper + m.fore;
  const twist = KIT.stance.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, KIT.stance.handR), L: target(1, KIT.stance.handL) };
  const hintL = turned(KIT.stance.elbowL, -twist);
  const hintR = turned(KIT.stance.elbowR, -twist);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);

  let twoHands = false;
  if (KIT.stance.onShaft) {
    const [sx, sy, sz] = KIT.stance.onShaft;
    const shaft = (right: V3, near: number, tip = 0): V3 => {
      const [dx, dy, dz] = turned([sx, sy, sz + tip], -twist);
      return [right[0] + dx * reach * near, right[1] + dy * reach * near, right[2] + dz * reach * near];
    };
    const within = (at: V3): boolean => Math.hypot(at[0] - m.shoulder.x, at[1] - m.shoulder.y, at[2] - (m.shoulder.z ?? 0)) < reach * 0.99;
    const clear = (a: V3, b: V3): boolean => {
      const past = (y: number, w: number, h: number, middle: number, turn: number): boolean => {
        const t = (y - a[1]) / (b[1] - a[1]);
        const [x, , z] = turned([a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t], turn);
        return Math.hypot(x / w, (z - middle) / h) > 1;
      };
      const lean = m.lean ?? 0;
      const room = 0.022 * m.unit;
      return (
        past(m.chest.y, m.chest.w * 1.14 + room, m.chest.h * 1.2 + room, lean, twist * 0.3) &&
        past(m.waist.y, m.waist.w * 1.17 + room, m.waist.h * 1.2 + room, lean * 0.5, twist * 0.3) &&
        past(m.head.y, m.head.r * 1.15 + room, m.head.r * 1.3 + room, m.head.z, twist)
      );
    };
    twoHands = within(shaft(hands.R, 1));
    if (twoHands) hands.L = shaft(hands.R, 1);
    else {
      const [x, , z] = KIT.stance.handR;
      const long = Math.max(0.95, x * x + KIT.stance.handR[1] * KIT.stance.handR[1] + z * z);
      let least = Infinity;
      for (let inward = 0; inward < 0.95; inward += 0.05) {
        for (let forward = 0; forward < 0.36; forward += 0.05) {
          const [ax, az] = [x + inward, z + forward];
          const down = long - ax * ax - az * az;
          if (down < 0.01) continue;
          const right = target(-1, [ax, -Math.sqrt(down), az]);
          for (let tip = 0; tip < 0.26; tip += 0.05) {
            for (let near = 1; near > 0.45; near -= 0.05) {
              const at = shaft(right, near, tip);
              const cost = inward + forward + (1 - near) + tip;
              if (cost >= least || !within(at) || !clear(right, at)) continue;
              [least, twoHands, hands.R, hands.L] = [cost, true, right, at];
            }
          }
        }
      }
      for (let out = 0; out < 0.6 && !twoHands; out += 0.05) {
        const right = target(-1, [x - out, -Math.sqrt(Math.max(0.01, long - (x - out) ** 2 - z * z)), z]);
        const over = 0.35 * reach;
        if (![-over, 0, over].every((swing) => clear(right, [right[0], right[1] + reach, right[2] + swing]))) continue;
        hands.R = right;
        break;
      }
    }
  }

  const left = elbow([m.shoulder.x, m.shoulder.y, 0], hands.L, m.upper, m.fore, hintL);
  const fit: Fit = { m, banner, handR: hands.R, handL: hands.L, dress, skin: BLACK, foreL: seen(left.end, left.mid), shaft: seen(hands.R, hands.L), trunk: -twist * 0.3, twoHands };
  const held = (hand: V3): { x: number; y: number; z: number; ry: number; s: number } => ({ x: hand[0], y: hand[1], z: hand[2], ry: -twist, s: m.unit });

  buildLeg(k, m, -1, KIT.stance.feet.right);
  buildLeg(k, m, 1, KIT.stance.feet.left);

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit);
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m, banner)));
      buildArm(k, m, -1, hands.R, hintR, (hand) => k.part("weapon", hand, () => k.group(held(hand), () => buildWeapon(k, fit))));
      buildArm(k, m, 1, hands.L, hintL, () => {
        if (twoHands) k.grip(hands.L);
      });
    });
  });
}

export const morte: Finished = {
  gait: GAIT,
  build: (k, banner) => buildMorte(k, banner),
};
