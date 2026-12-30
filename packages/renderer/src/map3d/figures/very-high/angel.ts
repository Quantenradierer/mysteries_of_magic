// Very-high-detail Angel: sculpted serene face with layered eyes, nose wings, cupid's-bow lips, ears with helix,
// deeply combed multi-strand hair, silver filigree diadem with side scrolls and triple-ring radiant halo,
// anatomical silver cuirass with fluted ribs, gorget rim and 4-lame riveted pauldrons,
// finely pleated flared sleeves with real wrists and articulated fingers, fuller-grooved longsword,
// 14-pleat gown with double silver-embroidered hem trim and owner-colour stoles, and lush cambered feathered wings.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { TAU } from "../../motion";
import type { PartName } from "../../rig";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { HUMAN } from "../human";
import { tone } from "../pelt";
import { both, type Measures, shade } from "../soldier";

const SKIN = 0xe8b88e;
const HAIR = 0x8a5630;
const WHITE = 0xf4f3ee;
const SILVER = 0xc9d4e0;
const BRIGHT_SILVER = 0xe6eef6;
const STEEL_BLADE = 0xeaf1f8;
const FULLER = 0xb9c5d4;
const GOLD_HALO = 0xfff0b0;
const HALO_OUTER = 0xffe082;
const HALF = Math.PI / 2;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function grown(f: number, broad = 1): Measures {
  const { m } = HUMAN;
  return {
    unit: f,
    hip: { x: m.hip.x * f, y: m.hip.y * f },
    thigh: m.thigh * f,
    shin: m.shin * f,
    shoulder: { x: m.shoulder.x * f * broad, y: m.shoulder.y * f },
    upper: m.upper * f,
    fore: m.fore * f,
    head: { y: m.head.y * f, z: m.head.z * f, r: m.head.r * f * 1.04 },
    chest: { y: m.chest.y * f, w: m.chest.w * f * broad, h: m.chest.h * f * broad },
    waist: { y: m.waist.y * f, w: m.waist.w * f, h: m.waist.h * f },
    arm: f * broad,
    leg: f,
  };
}

const ANGEL_M = grown(1.27);
const STANCE = {
  twist: -0.12,
  handR: [-0.5, -0.3, 0.58] as V3,
  handL: [0.62, -0.42, 0.5] as V3,
  elbowR: [-0.8, -0.6, -0.3] as V3,
  elbowL: [0.6, -0.6, -0.5] as V3,
  feet: { left: 0.016, right: -0.012 },
};

const warmSkin: Paint = (x, y, z) => {
  const blush = z > 0.02 && Math.abs(x) > 0.028 && y > -0.045 && y < 0.005 ? 0.24 : 0;
  const chinShade = y < -0.07 ? 0.2 : 0;
  return tone(tone(SKIN, 0xe89c84, blush), shade(SKIN, 0.86), chinShade);
};

/** Outward-facing smooth domed rivet/stud with bevelled collar. */
function stud(k: Kit, r: number, colour: number, at: { x: number; y: number; z: number; ry?: number; shine?: number }): void {
  k.add(
    sweep(
      [
        { at: [0, 0, 0], w: r * 1.05 },
        { at: [0, 0, r * 0.24], w: r * 0.96 },
        { at: [0, 0, r * 0.46], w: r * 0.78 },
        { at: [0, 0, r * 0.62], w: r * 0.48 },
      ],
      { sides: 12, ends: ["open", r * 0.2], side: [1, 0, 0] },
    ),
    colour,
    { x: at.x, y: at.y, z: at.z, ry: at.ry ?? 0, shine: at.shine ?? 0.9 },
  );
}

/** Sculpted serene head, calm eyes, flowing combed hair, filigree diadem, and clean radiant halo. */
function buildHead(k: Kit, m: Measures, banner: number): void {
  inHead(k, m, () => {
    // Smooth sculpted skull and jaw.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.017], w: 0.021, h: 0.019 },
            { at: [0, -0.064, 0.011], w: 0.043, h: 0.043 },
            { at: [0, -0.026, 0.005], w: 0.061, h: 0.062 },
            { at: [0, 0.02, 0.001], w: 0.066, h: 0.066 },
            { at: [0, 0.056, -0.004], w: 0.054, h: 0.056 },
            { at: [0, 0.074, -0.006], w: 0.032, h: 0.035 },
          ],
          32,
        ),
        { sides: 56, ends: [0.005, 0.008] },
      ),
      warmSkin,
    );

    // Graceful neck tapering smoothly into the gorget.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.122, -0.01], w: 0.036, h: 0.034 },
            { at: [0, -0.086, -0.007], w: 0.031, h: 0.03 },
            { at: [0, -0.052, -0.003], w: 0.031, h: 0.029 },
          ],
          18,
        ),
        { sides: 32, ends: ["open", "open"] },
      ),
      shade(SKIN, 0.88),
    );

    // Sculpted nose bridge, tip and subtle wings.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.014, 0.061], w: 0.0052, h: 0.005 },
            { at: [0, -0.008, 0.07], w: 0.0068, h: 0.0075 },
            { at: [0, -0.022, 0.0735], w: 0.0095, h: 0.009 },
            { at: [0, -0.029, 0.0655], w: 0.0072, h: 0.006 },
          ],
          16,
        ),
        { sides: 24, ends: ["open", 0.002] },
      ),
      shade(SKIN, 0.97),
    );
    both((s) => k.add(new SphereGeometry(0.0048, 12, 8), shade(SKIN, 0.94), { x: s * 0.0078, y: -0.0235, z: 0.065 }));

    // Sculpted upper (cupid's bow) and lower lips.
    k.add(
      sweep(
        smooth(
          [-0.016, -0.007, 0, 0.007, 0.016].map((x): Ring => ({
            at: [x, -0.044 + Math.abs(x) * 0.08 + (x === 0 ? -0.0008 : 0), 0.061 - x * x * 14],
            w: Math.abs(x) > 0.01 ? 0.0014 : 0.0026,
          })),
          15,
        ),
        { sides: 12, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      0xb66e56,
    );
    k.add(
      sweep(
        smooth(
          [-0.013, -0.005, 0, 0.005, 0.013].map((x): Ring => ({
            at: [x, -0.0485 + Math.abs(x) * 0.06, 0.0604 - x * x * 14],
            w: Math.abs(x) > 0.009 ? 0.0014 : 0.0028,
          })),
          15,
        ),
        { sides: 12, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      0xc47b63,
    );

    // Calm, noble eyes built as recessed outward domes (sclera, limbal ring, deep-blue iris, dark pupil) with upper lid.
    both((s) => {
      k.group({ x: s * 0.0265, y: 0.001, z: 0.0558, ry: s * 0.34 }, () => {
        const r = 0.009;
        k.add(
          sweep(
            [
              { at: [0, 0, -r * 0.15], w: r * 0.96, h: r * 0.86 },
              { at: [0, 0, r * 0.12], w: r * 0.92, h: r * 0.84 },
              { at: [0, 0, r * 0.25], w: r * 0.88, h: r * 0.82 },
              { at: [-s * r * 0.03, 0, r * 0.36], w: r * 0.84, h: r * 0.81 },
              { at: [-s * r * 0.05, 0, r * 0.44], w: r * 0.8, h: r * 0.8 },
              { at: [-s * r * 0.06, 0, r * 0.5], w: r * 0.64, h: r * 0.64 },
              { at: [-s * r * 0.07, 0, r * 0.54], w: r * 0.52, h: r * 0.52 },
            ],
            { sides: 24, ends: ["open", r * 0.08] },
          ),
          (_x, _y, z) => (z > r * 0.46 ? 0x100e14 : z > r * 0.23 ? 0x1e2e4a : 0xcfc5b6),
          { crisp: true },
        );
      });
      // Upper eyelid crease lowered slightly so the gaze is calm and stern, not wide-eyed.
      k.add(
        sweep(
          smooth(
            [-1, -0.5, 0, 0.5, 1].map((t): Ring => ({
              at: [s * 0.0265 + t * 0.012, 0.007 - Math.abs(t) * 0.0045, 0.0615 - Math.abs(t) * 0.005],
              w: 0.0032,
              h: 0.003,
            })),
            13,
          ),
          { sides: 10, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        shade(SKIN, 0.86),
      );
      // Graceful arched brows.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.012, 0.019, 0.064], w: 0.0034, h: 0.0024 },
              { at: [s * 0.027, 0.0235, 0.0615], w: 0.0032, h: 0.0022 },
              { at: [s * 0.044, 0.0195, 0.0515], w: 0.0016, h: 0.0014 },
            ],
            16,
          ),
          { sides: 12, ends: [0.001, 0.001], side: [0, 1, 0] },
        ),
        shade(HAIR, 0.78),
      );
      // Sculpted ears with outer helix rim tucked beside the locks.
      k.add(new SphereGeometry(0.012, 16, 12), shade(SKIN, 0.93), { x: s * 0.064, y: -0.008, z: -0.002, s: [0.5, 1.2, 0.8] });
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.065, -0.001, 0.004], w: 0.0024 },
              { at: [s * 0.067, 0.004, -0.003], w: 0.0028 },
              { at: [s * 0.066, -0.009, -0.009], w: 0.0026 },
              { at: [s * 0.064, -0.019, -0.003], w: 0.0022 },
            ],
            10,
          ),
          { sides: 8, ends: [0.001, 0.001] },
        ),
        shade(SKIN, 0.9),
      );

      // Parted wavy temple locks arching smoothly around the brow.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.075, 0.048], w: 0.013, h: 0.015 },
              { at: [s * 0.028, 0.067, 0.056], w: 0.018, h: 0.019 },
              { at: [s * 0.058, 0.04, 0.044], w: 0.019, h: 0.019 },
              { at: [s * 0.072, 0.005, 0.022], w: 0.016, h: 0.017 },
              { at: [s * 0.076, -0.036, 0.006], w: 0.012, h: 0.013 },
            ],
            28,
          ),
          { sides: 22, ends: [0.004, 0.006], side: [0, 0, 1] },
        ),
        (_x, y) => tone(shade(HAIR, 1.18), HAIR, Math.max(0, (0.04 - y) * 8)),
      );
      // Layered wavy shoulder locks framing neck and chest.
      for (const [offX, offZ, tipY, scale] of [
        [0, 0, -0.155, 1.0],
        [-0.014, -0.018, -0.145, 0.82],
      ] as const) {
        k.add(
          sweep(
            smooth(
              [
                { at: [s * (0.068 + offX), 0.015, -0.004 + offZ], w: 0.018 * scale, h: 0.022 * scale },
                { at: [s * (0.078 + offX), -0.045, -0.014 + offZ], w: 0.021 * scale, h: 0.025 * scale },
                { at: [s * (0.084 + offX), -0.105, -0.006 + offZ], w: 0.017 * scale, h: 0.021 * scale },
                { at: [s * (0.072 + offX), tipY, 0.012 + offZ], w: 0.004, h: 0.005 },
              ],
              28,
            ),
            { sides: 22, ends: [0.004, 0.004] },
          ),
          (_x, y) => (y < -0.09 ? shade(HAIR, 0.88) : HAIR),
        );
      }
    });

    // Main combed hair mantle flowing down the back between the wings.
    const hairSides = 54;
    const hairRings = smooth(
      [
        { at: [0, -0.165, -0.056], w: 0.044, h: 0.015 },
        { at: [0, -0.115, -0.052], w: 0.068, h: 0.026 },
        { at: [0, -0.062, -0.032], w: 0.074, h: 0.038 },
        { at: [0, -0.02, -0.02], w: 0.071, h: 0.054 },
        { at: [0, 0.03, -0.01], w: 0.077, h: 0.071 },
        { at: [0, 0.066, -0.006], w: 0.063, h: 0.067 },
        { at: [0, 0.088, -0.006], w: 0.03, h: 0.034 },
      ],
      34,
    );
    const hg = sweep(hairRings, { sides: hairSides, ends: [0.005, 0.006] });
    const hp = hg.getAttribute("position") as BufferAttribute;
    const furrows = new Set<string>();
    hairRings.forEach(({ at: [hx, , hz] }, j) => {
      const deep = j < 26 ? 0.095 : 0.04;
      for (let i = 0; i < hairSides; i++) {
        const idx = j * hairSides + i;
        const f = i % 2 ? 1 - deep : 1 + deep * 0.35;
        hp.setX(idx, hx + (hp.getX(idx) - hx) * f);
        hp.setZ(idx, hz + (hp.getZ(idx) - hz) * f);
        if (j === 0) hp.setY(idx, hp.getY(idx) + (i % 2 ? 0.012 : -0.008));
        if (i % 2) furrows.add([hp.getX(idx), hp.getY(idx), hp.getZ(idx)].join());
      }
    });
    hg.computeVertexNormals();
    k.add(hg, (x, y, z) => {
      const base = furrows.has([x, y, z].join()) ? shade(HAIR, 0.78) : shade(HAIR, 1.1);
      return y > 0.05 ? tone(base, shade(HAIR, 1.24), (y - 0.05) * 14) : base;
    });

    // Silver diadem circlet with multi-bevelled edges, engraved trim, filigree crest, side wings and sapphire jewel.
    k.add(
      lathe(
        [
          [0.079, 0.027],
          [0.083, 0.029],
          [0.085, 0.0315],
          [0.0848, 0.034],
          [0.0858, 0.037],
          [0.0848, 0.04],
          [0.085, 0.0425],
          [0.083, 0.045],
          [0.079, 0.047],
        ],
        64,
        { ends: ["open", "open"] },
      ),
      (_x, y) => (Math.abs(y - 0.037) > 0.0042 ? BRIGHT_SILVER : SILVER),
      { z: -0.006, shine: 0.92, crisp: true },
    );
    k.add(
      plate(
        [
          [0, -0.01],
          [0.016, 0],
          [0, 0.022],
          [-0.016, 0],
        ],
        0.006,
        0.002,
      ),
      BRIGHT_SILVER,
      { y: 0.04, z: 0.078, shine: 0.9 },
    );
    both((s) =>
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.014, 0.04, 0.077], w: 0.0025 },
              { at: [s * 0.028, 0.044, 0.072], w: 0.002 },
              { at: [s * 0.04, 0.041, 0.065], w: 0.0014 },
            ],
            10,
          ),
          { sides: 10, ends: [0.001, 0.001] },
        ),
        BRIGHT_SILVER,
        { shine: 0.9 },
      ),
    );
    k.add(new SphereGeometry(0.0115, 20, 16), shade(banner, 1.18), { y: 0.039, z: 0.081, s: [0.85, 1.2, 0.55], shine: 0.85 });

    // Clean smooth radiant golden halo (unbroken triple ring, zero floating dots).
    k.group({ y: 0.138, z: -0.016, rx: HALF - 0.14 }, () => {
      k.add(new TorusGeometry(0.066, 0.0074, 24, 96), GOLD_HALO, { glow: true });
      k.add(new TorusGeometry(0.076, 0.0022, 16, 96), HALO_OUTER, { glow: true });
      k.add(new TorusGeometry(0.056, 0.0016, 14, 96), HALO_OUTER, { glow: true });
    });
  });
}

/** Deeply pleated flowing white gown (`tail`) with double silver-embroidered hem border. */
function buildGown(k: Kit, m: Measures): void {
  const hem = 0.052;
  const top = m.waist.y + 0.006;
  const long = top - hem;
  const n = 168;
  const pleatCount = 14;
  const row = (t: number, grow = 0): V3[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * TAU;
      const pleat = Math.cos(a * pleatCount) * 0.055 * (t ** 0.7) + Math.cos(a * pleatCount * 2) * 0.006 * (t ** 0.85);
      const r = (1 + 0.95 * t ** 0.75) * (1 + pleat) + grow;
      return [Math.sin(a) * m.waist.w * r, top - t * long, Math.cos(a) * m.waist.h * r * (1 + t * 0.16)];
    });
  const foldDepth = (x: number, z: number): number => 0.5 - Math.cos(Math.atan2(x / m.waist.w, z / m.waist.h) * pleatCount) * 0.5;
  const hemRows = [1, 0.985, 0.97, 0.955, 0.938, 0.92];
  const bodyRows = Array.from({ length: 25 }, (_, i) => 0.92 * (1 - i / 24));
  k.part("tail", [0, top, 0], () =>
    k.soft(
      (_x, y) => ((top - y) / long) * 1.25,
      () => {
        k.add(sheet(hemRows.map((t) => row(t)), 0), (_x, y) => (y < hem + long * 0.052 ? SILVER : BRIGHT_SILVER), { shine: 0.48, crisp: true });
        k.add(
          sheet(bodyRows.map((t) => row(t)), 0),
          (x, y, z) => {
            const band = y < hem + long * 0.115 && y > hem + long * 0.094;
            if (band) return SILVER;
            return tone(WHITE, 0xb2c4de, (1 - foldDepth(x, z)) * ((top - y) / long) * 0.95);
          },
          { thin: 0.25 },
        );
      },
    ),
  );
}

/** Front and back owner-colour stoles (`x3`) with bright silver edges and bevelled tip ornament. */
function buildStoles(k: Kit, m: Measures, banner: number): void {
  const hem = 0.085;
  const top = m.waist.y;
  const wide = 0.038;
  const cols = Array.from({ length: 13 }, (_, i) => i / 6 - 1);
  const tStops = Array.from({ length: 19 }, (_, i) => 1 - i / 18);
  const drawStole = (side: 1 | -1): void => {
    const row = (t: number, half: number, out: number): V3[] =>
      cols.map((x) => {
        const pleat = (1 - Math.abs(x)) * 0.004 * t;
        return [
          side * x * half * (0.82 + t * 0.32),
          top - t * (top - hem) - (Math.abs(x) < 0.2 && t === 1 ? 0.03 : Math.abs(x) < 0.6 && t === 1 ? 0.015 : 0),
          side * (m.waist.h * (1.06 + 0.98 * t ** 0.75 * (1 + t * 0.16)) + 0.013 + out + pleat),
        ];
      });
    const rows = (half: number, out: number, end: number): V3[][] => tStops.map((t) => row(t * end, half, out));
    k.soft(
      (_x, y) => ((top - y) / (top - hem)) * 1.1,
      () => {
        k.add(sheet(rows(wide, 0, 1), 0.004), BRIGHT_SILVER, { shine: 0.55 });
        k.add(
          sheet(rows(wide * 0.76, 0.0055, 0.94), 0.003),
          (x, y) => (Math.abs(x) < 0.008 ? shade(banner, 1.12) : y < hem + 0.04 ? shade(banner, 0.92) : banner),
        );
        k.add(shape.gem(0.008), BRIGHT_SILVER, {
          x: 0,
          y: hem - 0.026,
          z: side * (m.waist.h * 2.18 + 0.018),
          s: [0.9, 1.4, 0.5],
          shine: 0.85,
        });
      },
    );
  };
  k.part("x3", [0, top, 0], () => {
    drawStole(1);
    drawStole(-1);
  });
}

/** Sculpted bodice collar, anatomical fluted silver cuirass, chest banner emblem, filigree girdle and 4-lame pauldrons. */
function buildChestAndTrunk(k: Kit, m: Measures, banner: number): void {
  const { waist, chest, shoulder, unit: u } = m;
  // Visible upper gown collar & shoulders.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, shoulder.y - 0.015, 0], w: chest.w * 0.96, h: chest.h * 0.94 },
          { at: [0, shoulder.y + 0.006, 0], w: chest.w * 0.97, h: chest.h * 0.88 },
          { at: [0, shoulder.y + 0.038 * u, 0], w: 0.042 * u, h: 0.038 * u },
        ],
        15,
      ),
      { sides: 48, ends: ["open", "open"], square: 2.3 },
    ),
    WHITE,
  );
  // Lower white tunic waist band peek below cuirass.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, waist.y - 0.015, 0], w: waist.w * 1.04, h: waist.h * 1.04 },
          { at: [0, waist.y + 0.03, 0], w: waist.w * 1.01, h: waist.h * 1.01 },
        ],
        6,
      ),
      { sides: 48, ends: ["open", "open"], square: 2.3 },
    ),
    WHITE,
  );

  // Sculpted anatomical silver cuirass with rolled collar/bottom rims and pectoral/vertical fluting.
  const cuirassSides = 64;
  const cuirass = sweep(
    smooth(
      [
        { at: [0, waist.y + 0.024, 0.002], w: chest.w * 0.92, h: chest.h * 1.04 },
        { at: [0, waist.y + 0.038, 0.003], w: chest.w * 0.96, h: chest.h * 1.08 },
        { at: [0, chest.y - 0.005, 0.006], w: chest.w * 1.03, h: chest.h * 1.15 },
        { at: [0, chest.y + 0.018, 0.007], w: chest.w * 1.05, h: chest.h * 1.17 },
        { at: [0, shoulder.y - 0.01, 0.004], w: chest.w * 0.98, h: chest.h * 1.02 },
      ],
      28,
    ),
    { sides: cuirassSides, ends: ["open", "open"], square: 2.3 },
  );
  const cp = cuirass.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    if (z > 0.02 && y > waist.y + 0.042 && y < shoulder.y - 0.02) {
      const flute = Math.cos((x / chest.w) * Math.PI * 5) * 0.0028;
      cp.setZ(i, z + flute);
    }
  }
  cuirass.computeVertexNormals();
  k.add(
    cuirass,
    (x, y, z) => {
      if (y < waist.y + 0.034 || y > shoulder.y - 0.018) return BRIGHT_SILVER;
      if (z > 0.02 && Math.abs(x) < 0.009) return BRIGHT_SILVER;
      return SILVER;
    },
    { shine: 0.9, crisp: true },
  );

  // Sculpted silver waist girdle with multi-bevelled trim, outward studs and ornate front medallion clasp.
  const sBelt: V3 = [waist.w * 1.06, 1, waist.h * 1.08];
  k.add(
    lathe(
      [
        [1, -0.019],
        [1.06, -0.017],
        [1.085, -0.014],
        [1.09, -0.008],
        [1.096, 0],
        [1.09, 0.008],
        [1.085, 0.014],
        [1.06, 0.017],
        [1, 0.019],
      ],
      64,
      { square: 2.3, ends: ["open", "open"] },
    ),
    (_x, y) => (Math.abs(y) > 0.011 ? BRIGHT_SILVER : SILVER),
    { y: waist.y, s: sBelt, shine: 0.85, crisp: true },
  );
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
    stud(k, 0.0046, BRIGHT_SILVER, { x: c * f * sBelt[0] * 1.08, y: waist.y, z: d * f * sBelt[2] * 1.08, ry: Math.atan2(c, d) });
  }
  k.add(plate([[0, -0.022], [0.022, 0], [0, 0.022], [-0.022, 0]], 0.008, 0.002), BRIGHT_SILVER, { y: waist.y, z: sBelt[2] * 1.12, shine: 0.9 });
  k.add(shape.gem(0.009), banner, { y: waist.y, z: sBelt[2] * 1.16, s: [0.85, 1.2, 0.55], shine: 0.7 });

  // Multi-lame (4-tier) silver pauldrons on both shoulders with outward rivets.
  both((s) =>
    k.group({ x: s * shoulder.x * 1.03, y: shoulder.y + 0.01, rz: -s * 0.35 }, () => {
      const lame = (y: number, r: number, h: number, trim: boolean): void =>
        void k.add(
          sweep(
            [
              { at: [0, y, 0], w: r * 1.03 },
              { at: [0, y + 0.003, 0], w: r * 1.06 },
              { at: [0, y + 0.007, 0], w: r * 1.04 },
              { at: [0, y + h * 0.65, 0], w: r * 0.98 },
              { at: [0, y + h, 0], w: r * 0.92 },
            ],
            { sides: 42, ends: ["open", "open"] },
          ),
          (_x, py) => (trim && py < y + 0.0045 ? BRIGHT_SILVER : SILVER),
          { shine: 0.88, crisp: true },
        );
      lame(-0.036 * u, 0.053 * u, 0.016 * u, true);
      lame(-0.024 * u, 0.051 * u, 0.015 * u, false);
      lame(-0.012 * u, 0.049 * u, 0.015 * u, true);
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.002 * u, 0], w: 0.047 * u },
              { at: [0, 0.01 * u, 0], w: 0.047 * u },
              { at: [0, 0.026 * u, 0], w: 0.04 * u },
              { at: [0, 0.042 * u, 0], w: 0.023 * u },
            ],
            12,
          ),
          { sides: 42, ends: ["open", 0.007 * u] },
        ),
        SILVER,
        { shine: 0.9 },
      );
      k.add(shape.gem(0.0075 * u), BRIGHT_SILVER, { y: 0.05 * u, shine: 0.9 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        stud(k, 0.0036, BRIGHT_SILVER, { x: Math.cos(a) * 0.054 * u, y: -0.026 * u, z: Math.sin(a) * 0.054 * u, ry: HALF - a });
      }
    }),
  );

  // Chest banner emblem: multi-bevelled silver frame + bevelled owner-colour shield lozenge.
  const emblemZ = chest.h * 1.18;
  k.add(plate([[0, -0.036], [0.025, 0], [0, 0.036], [-0.025, 0]], 0.01, 0.003), BRIGHT_SILVER, { y: chest.y + 0.018, z: emblemZ, shine: 0.85 });
  k.add(plate([[0, -0.029], [0.02, 0], [0, 0.029], [-0.02, 0]], 0.012, 0.003), shade(banner, 1.12), { y: chest.y + 0.018, z: emblemZ + 0.003, shine: 0.45 });
}

/** Flared pleated angel sleeve from shoulder to wrist with hollow cuff and real inner wrist. */
function buildSleeve(k: Kit, m: Measures, shoulder: V3, mid: V3, end: V3, banner: number): void {
  const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
  const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });
  const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
  const size = Math.hypot(...way) || 1;
  const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
  const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (m.fore * m.fore);

  k.soft(bent, () => {
    const sides = 56;
    const rings = smooth([up(-0.16, 0.029), up(0.2, 0.039), up(0.86, 0.032), down(0.14, 0.034), down(0.55, 0.044), down(0.82, 0.055), down(0.9, 0.058)], 28);
    const g = sweep(rings, { sides, ends: ["open", "open"] });
    const p = g.getAttribute("position") as BufferAttribute;
    rings.forEach(({ at: [cx, cy, cz] }, j) => {
      const deep = j > 10 ? 0.075 * ((j - 10) / 17) : 0;
      if (deep === 0) return;
      for (let i = 0; i < sides; i++) {
        const idx = j * sides + i;
        const pleat = Math.cos((i / sides) * TAU * 14);
        const f = 1 + (pleat < 0 ? pleat * deep : pleat * deep * 0.45);
        p.setXYZ(idx, cx + (p.getX(idx) - cx) * f, cy + (p.getY(idx) - cy) * f, cz + (p.getZ(idx) - cz) * f);
      }
    });
    g.computeVertexNormals();
    k.add(
      g,
      (x, y, z) => {
        const t = past(x, y, z);
        if (t > 0.84) return BRIGHT_SILVER;
        if (t > 0.76) return shade(banner, 1.05);
        return WHITE;
      },
      { crisp: true },
    );
    // Real skin wrist emerging cleanly out of the flared cuff.
    k.add(sweep(smooth([down(0.68, 0.021), down(0.98, 0.019)], 6), { sides: 20, ends: ["open", "open"] }), shade(SKIN, 0.94));
  });
}

/** Articulated open left hand with sculpted palm, fingers and thumb. */
function buildOpenHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const way = [0, 1, 2].map((i) => at[i]! - from[i]!) as unknown as V3;
  const len = Math.hypot(...way) || 1;
  const u = m.unit;
  const to = (d: number, x: number, z = 0): V3 => [at[0] + (way[0] / len) * d * u + x * u, at[1] + (way[1] / len) * d * u, at[2] + (way[2] / len) * d * u + z * u];
  k.add(
    sweep(
      smooth(
        [
          { at: to(-0.022, 0), w: 0.017 * u },
          { at: to(0, 0), w: 0.028 * u, h: 0.017 * u },
          { at: to(0.022, 0), w: 0.03 * u, h: 0.014 * u },
        ],
        14,
      ),
      { sides: 28, ends: [0.004, 0.005] },
    ),
    SKIN,
  );
  for (let i = 0; i < 4; i++) {
    const spread = (i - 1.5) * 0.0145;
    const tipSpread = (i - 1.5) * 0.019;
    const length = 0.054 - Math.abs(i - 1.4) * 0.0065;
    k.add(
      sweep(
        smooth(
          [
            { at: to(0.016, spread, 0), w: 0.008 * u },
            { at: to(0.033, (spread + tipSpread) * 0.5, 0.003), w: 0.0074 * u },
            { at: to(length, tipSpread, 0.005), w: 0.0058 * u },
          ],
          12,
        ),
        { sides: 16, ends: ["open", 0.0035] },
      ),
      SKIN,
    );
  }
  k.add(
    sweep(
      smooth(
        [
          { at: to(-0.004, -0.02, 0), w: 0.0095 * u },
          { at: to(0.01, -0.035, 0.006), w: 0.0082 * u },
          { at: to(0.023, -0.047, 0.011), w: 0.0066 * u },
        ],
        10,
      ),
      { sides: 16, ends: [0.003, 0.004] },
    ),
    SKIN,
  );
}

/** Articulated gripping right hand wrapping around the sword hilt. */
function buildGripHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.03 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 20, 16), SKIN, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
      void k.add(
        sweep(
          Array.from({ length: 11 }, (_, idx): Ring => {
            const t = idx / 10;
            const e = wrist + a + (b - a) * t;
            return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.16) * (1 + 0.08 * Math.cos(t * 12)) };
          }),
          { sides: 14, ends: ["open", w * 0.45], side: [0, 1, 0] },
        ),
        shade(SKIN, 1.02),
      );
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.14, 0.85, 0.24));
    finger(0.54, -0.4, -2.05, 0.9, 0.24, 0.15);
  });
}

/** Bare foot in sculpted silver sandal under the gown (kept lean inside the skirt hem). */
function buildFoot(k: Kit, m: Measures, ankle: V3): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  k.add(sweep(smooth([{ at: [x, y - 0.014 * u, z], w: 0.022 * u }, { at: [x, y + 0.03 * u, z], w: 0.025 * u }], 5), { sides: 20, ends: ["open", "open"] }), SKIN);
  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.2, s: u }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.022, -0.028], w: 0.02, h: 0.019 },
            { at: [0, 0.024, 0.004], w: 0.026, h: 0.022 },
            { at: [0, 0.015, 0.046], w: 0.027, h: 0.013 },
          ],
          12,
        ),
        { sides: 22, ends: [0.007, 0.008], square: 2.5 },
      ),
      (_px, py, pz) => (py < 0.009 ? SILVER : pz > 0.004 && pz < 0.032 ? BRIGHT_SILVER : SKIN),
      { crisp: true },
    );
    for (let i = -2; i <= 2; i++) {
      const tx = i * 0.0086;
      const len = 0.058 - Math.abs(i) * 0.0038;
      k.add(
        sweep(
          smooth(
            [
              { at: [tx * 0.72, 0.011, 0.04], w: 0.0042 },
              { at: [tx, 0.0085, len], w: 0.0035 },
            ],
            5,
          ),
          { sides: 12, ends: ["open", 0.0025] },
        ),
        SKIN,
      );
    }
  });
}

/** Gleaming fuller-grooved angel longsword with swept silver crossguard and faceted pommel. */
function buildSword(k: Kit, banner: number): void {
  k.group({ rx: 0.26, rz: 0.16 }, () => {
    const bladeProfile: readonly [y: number, w: number, h: number][] = [
      [0.045, 0.025, 0.0085],
      [0.14, 0.0235, 0.0082],
      [0.24, 0.022, 0.0078],
      [0.34, 0.0205, 0.0072],
      [0.385, 0.012, 0.005],
      [0.425, 0.0015, 0.0015],
    ];
    const rings = smooth(
      bladeProfile.map(([y, w, h]): Ring => ({ at: [0, y, 0], w, h })),
      18,
    );
    const bladeSides = 16;
    const blade = sweep(rings, { sides: bladeSides, ends: ["open", 0.002] });
    const bp = blade.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < rings.length - 1; j++) {
      const ry = rings[j]!.at[1];
      const inFuller = ry > 0.06 && ry < 0.34;
      for (const idx of [4, 12]) {
        const kIdx = j * bladeSides + idx;
        bp.setZ(kIdx, bp.getZ(kIdx) * (inFuller ? 0.62 : 0.92));
      }
      for (const idx of [2, 3, 5, 6, 10, 11, 13, 14]) {
        const kIdx = j * bladeSides + idx;
        bp.setX(kIdx, bp.getX(kIdx) * 0.65);
        bp.setZ(kIdx, bp.getZ(kIdx) * 1.12);
      }
    }
    blade.computeVertexNormals();
    k.add(blade, (x, y) => (Math.abs(x) < 0.011 && y < 0.33 ? FULLER : STEEL_BLADE), { facet: true, shine: 0.95 });

    k.add(
      sweep(
        smooth(
          [
            { at: [-0.068, 0.056, 0], w: 0.006, h: 0.007 },
            { at: [-0.036, 0.043, 0], w: 0.009, h: 0.009 },
            { at: [0, 0.038, 0], w: 0.014, h: 0.012 },
            { at: [0.036, 0.043, 0], w: 0.009, h: 0.009 },
            { at: [0.068, 0.056, 0], w: 0.006, h: 0.007 },
          ],
          24,
        ),
        { sides: 18, ends: [0.004, 0.004], side: [0, 0, 1] },
      ),
      BRIGHT_SILVER,
      { shine: 0.9 },
    );
    k.add(shape.gem(0.0068), banner, { y: 0.038, z: 0.012, shine: 0.7 });

    k.add(
      lathe(
        Array.from({ length: 22 }, (_, i) => [i % 2 ? 0.0125 : 0.0102, -0.048 + i * 0.0041] as const),
        24,
        { ends: ["open", "open"] },
      ),
      (_x, y) => (Math.round((y + 0.048) / 0.0041) % 2 ? 0x6f7c91 : 0x9aa6b8),
    );
    k.add(
      lathe(
        [
          [0.006, -0.013],
          [0.011, -0.01],
          [0.016, -0.006],
          [0.0185, -0.003],
          [0.0185, 0.003],
          [0.016, 0.006],
          [0.011, 0.01],
          [0.006, 0.013],
        ],
        24,
      ),
      BRIGHT_SILVER,
      { y: -0.06, rx: HALF, shine: 0.9 },
    );
  });
}

/** Smooth cambered feather with raised central quill ridge and fine vane contour. */
function featherHi(
  k: Kit,
  s: 1 | -1,
  at: V3,
  angle: number,
  long: number,
  wide: number,
  colour: number,
  tip: number,
  cols: number,
  rowsCount: number,
  { thin = 0.74, curl = 0.16 } = {},
): void {
  const [c, d] = [Math.cos(angle), Math.sin(angle)];
  const widthProfile = (t: number): number => Math.sin(Math.min(1, t * 0.88 + 0.08) * Math.PI) ** 0.72;
  const rows = Array.from({ length: rowsCount }, (_, rIdx) => {
    const t = rIdx / (rowsCount - 1);
    const w = widthProfile(t);
    return Array.from({ length: cols }, (_, cIdx) => {
      const e = (cIdx / (cols - 1)) * 2 - 1;
      const along = t * long;
      const off = e * w * wide;
      const ridge = (1 - Math.abs(e)) ** 1.4 * wide * 0.22;
      return [
        s * (at[0] + c * along - d * off),
        at[1] + d * along + c * off - curl * 0.35 * long * t * t * Math.abs(c),
        at[2] - curl * long * t * t + ridge - e * wide * 0.24 - Math.abs(e) * wide * 0.18,
      ] as V3;
    });
  });
  if (s > 0) for (const r of rows) r.reverse();
  k.add(
    sheet(rows, 0),
    (x, y) => {
      const t = Math.hypot(x - s * at[0], y - at[1]) / long;
      if (t > 0.78) return tone(colour, tip, (t - 0.78) / 0.22);
      return tone(shade(colour, 0.91), colour, Math.min(1, t * 1.5));
    },
    { thin },
  );
}

/** Lush 4-tier angel wing matching the exact `wingL`/`tipL` and `wingR`/`tipR` pivots of `feathers.ts`. */
function buildWing(k: Kit, s: 1 | -1, names: readonly [PartName, PartName], m: Measures): void {
  const root: V3 = [0.045, m.shoulder.y - 0.035, -m.chest.h - 0.008];
  const size = 1.08;
  const back = 0.32;
  const elbowPt: V3 = [0.105, 0.1, 0];
  const wrist: V3 = [0.2, 0.215, 0.012];
  const end: V3 = [0.245, 0.285, 0.008];
  const flip = ([x, y, z]: V3): V3 => [s * x, y, z];

  const LONG = 0xf7f8f8;
  const SHORT = 0xffffff;
  const TIP = 0xc6d4e6;
  const COVERT_SHADE = 0xeff3f8;

  k.group({ x: s * root[0], y: root[1], z: root[2], ry: s * back, s: size }, () =>
    k.part(names[0], [0, 0, 0], () => {
      // Sculpted feathered wing arm from scapular root to wrist.
      k.add(
        sweep(
          smooth(
            [
              { at: flip([-0.03, -0.02, 0.01]), w: 0.034, h: 0.028 },
              { at: flip([0.04, 0.045, 0.006]), w: 0.035, h: 0.028 },
              { at: flip(elbowPt), w: 0.03, h: 0.025 },
              { at: flip(wrist), w: 0.026, h: 0.022 },
            ],
            20,
          ),
          { sides: 32, ends: [0.01, 0.014], side: [0, 0, 1] },
        ),
        SHORT,
        { shine: 0.08, thin: 0.45 },
      );

      const fan = (
        n: number,
        a: V3,
        b: V3,
        from: number,
        to: number,
        l0: number,
        l1: number,
        wide: number,
        z: number,
        colour: number,
        endCol: number,
        cols: number,
        rowsCount: number,
      ): void => {
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0.5 : i / (n - 1);
          const at = mix(a, b, t);
          featherHi(k, s, [at[0], at[1], at[2] + z - i * 0.0013], from + (to - from) * t, l0 + (l1 - l0) * t, wide, colour, endCol, cols, rowsCount);
        }
      };

      // Secondary flight feathers (inner wing).
      fan(11, wrist, [-0.01, 0, 0], -0.08, -1.45, 0.278, 0.17, 0.031, -0.012, LONG, TIP, 15, 22);
      // Front & back greater coverts.
      fan(10, wrist, [0, 0.01, 0], -0.02, -1.38, 0.17, 0.108, 0.029, 0.011, SHORT, COVERT_SHADE, 12, 16);
      fan(9, wrist, [0, 0.01, 0], -0.04, -1.4, 0.16, 0.1, 0.029, -0.022, COVERT_SHADE, TIP, 12, 16);
      // Front & back median coverts.
      fan(11, wrist, [-0.005, 0.005, 0], 0.04, -1.28, 0.105, 0.068, 0.024, 0.019, SHORT, SHORT, 11, 13);
      fan(10, wrist, [-0.005, 0.005, 0], 0.02, -1.3, 0.095, 0.06, 0.024, -0.028, SHORT, COVERT_SHADE, 10, 13);
      // Leading-edge lesser coverts & scapular shoulder plumage blending smoothly into the back.
      fan(13, wrist, [-0.022, -0.01, 0.004], 0.12, -1.1, 0.066, 0.048, 0.021, 0.024, SHORT, SHORT, 9, 10);
      fan(11, wrist, [-0.022, -0.01, 0.004], 0.1, -1.12, 0.06, 0.044, 0.021, -0.032, SHORT, COVERT_SHADE, 9, 10);

      k.part(names[1], flip(wrist), () => {
        k.add(
          sweep(
            smooth(
              [
                { at: flip(wrist), w: 0.026, h: 0.022 },
                { at: flip(mix(wrist, end, 0.55)), w: 0.021, h: 0.018 },
                { at: flip(end), w: 0.015, h: 0.013 },
              ],
              16,
            ),
            { sides: 28, ends: [0.012, 0.015], side: [0, 0, 1] },
          ),
          SHORT,
          { shine: 0.08, thin: 0.45 },
        );
        // Primary flight feathers (outer wing).
        fan(12, end, wrist, 1.15, 0.01, 0.368, 0.29, 0.03, -0.01, LONG, TIP, 15, 22);
        // Front & back outer greater coverts.
        fan(10, end, wrist, 1.04, 0.04, 0.195, 0.155, 0.029, 0.012, SHORT, COVERT_SHADE, 12, 16);
        fan(9, end, wrist, 1.02, 0.03, 0.18, 0.145, 0.028, -0.021, COVERT_SHADE, TIP, 12, 16);
        // Outer median & alula coverts.
        fan(10, end, wrist, 0.94, 0.08, 0.115, 0.09, 0.024, 0.019, SHORT, SHORT, 10, 13);
        fan(9, end, wrist, 0.92, 0.08, 0.1, 0.082, 0.023, -0.027, SHORT, COVERT_SHADE, 10, 11);
      });
    }),
  );
}

function buildAngel(k: Kit, banner: number): void {
  const m = ANGEL_M;
  const reach = m.upper + m.fore;
  const twist = STANCE.twist;

  buildGown(k, m);
  buildStoles(k, m, banner);

  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end));
    });
  });

  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const handR = target(-1, STANCE.handR);
  const handL = target(1, STANCE.handL);

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildChestAndTrunk(k, m, banner)));
    k.group({ ry: twist }, () => {
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m, banner)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, 0];
        const { mid, end } = elbow(shoulder, hand, m.upper, m.fore, hint);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            buildSleeve(k, m, shoulder, mid, end, banner);
            if (side > 0) buildOpenHand(k, m, end, mid);
            else buildGripHand(k, m, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, handR, turned(STANCE.elbowR, -twist), () => {
        k.part("weapon", handR, () => k.group({ x: handR[0], y: handR[1], z: handR[2], ry: -twist, s: m.unit }, () => buildSword(k, banner)));
      });
      buildArm(1, handL, turned(STANCE.elbowL, -twist), () => {});
    });
  });

  k.group({ ry: twist * 0.7 }, () => both((s) => buildWing(k, s, s > 0 ? ["wingL", "tipL"] : ["wingR", "tipR"], m)));
}

const BASE = finished("angel")!;
export const angel: Finished = {
  ...BASE,
  build: (k, banner) => buildAngel(k, banner),
};
