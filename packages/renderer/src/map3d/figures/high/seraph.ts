// High-detail Seraph (docs/art/high-detail.md): sculpted stern face with calm layered eyes and combed short hair,
// bevelled golden crown and radiant sun-halo, anatomical gold cuirass with pectoral ridges, multi-lame pauldrons,
// owner-colour sash with sunburst clasp, pleated war skirt and stoles, articulated gauntlets and greaves with sabatons,
// sinuous multi-layered flaming sword, and 4 lush cambered gold-tipped feathered wings.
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
const CREAM = 0xf2e6c4;
const PLATE = 0xe9b64a;
const BRIGHT_GOLD = 0xf7d26a;
const DEEP_GOLD = 0xc48a2c;
const LEATHER = 0x8a5a34;
const DARK_LEATHER = 0x5c3c22;
const HALO_GOLD = 0xffe28a;
const HALO_RAY = 0xffd566;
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

const ARCH_M = grown(1.68, 1.1);
const STANCE = {
  twist: -0.16,
  handR: [-0.6, -0.3, 0.52] as V3,
  handL: [0.44, -0.66, 0.42] as V3,
  elbowR: [-0.8, -0.6, -0.3] as V3,
  elbowL: [1, -0.2, -0.6] as V3,
  feet: { left: 0.05, right: -0.04 },
};

const warmSkin: Paint = (x, y, z) => {
  const blush = z > 0.02 && Math.abs(x) > 0.028 && y > -0.045 && y < 0.005 ? 0.2 : 0;
  const chinShade = y < -0.07 ? 0.22 : 0;
  return tone(tone(SKIN, 0xe89c84, blush), shade(SKIN, 0.86), chinShade);
};

function stud(k: Kit, r: number, colour: number, at: { x: number; y: number; z: number; ry?: number; shine?: number }): void {
  k.add(
    sweep(
      [
        { at: [0, 0, 0], w: r },
        { at: [0, 0, r * 0.58], w: r * 0.72 },
      ],
      { sides: 6, ends: ["open", r * 0.28], side: [1, 0, 0] },
    ),
    colour,
    { x: at.x, y: at.y, z: at.z, ry: at.ry ?? 0, shine: at.shine ?? 0.9 },
  );
}

/** Sculpted stern face, short combed hair, bevelled golden crown and radiant sun-halo. */
function buildHead(k: Kit, m: Measures, banner: number): void {
  inHead(k, m, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.017], w: 0.023, h: 0.02 },
            { at: [0, -0.064, 0.011], w: 0.045, h: 0.044 },
            { at: [0, -0.026, 0.005], w: 0.062, h: 0.062 },
            { at: [0, 0.02, 0.001], w: 0.067, h: 0.066 },
            { at: [0, 0.056, -0.004], w: 0.054, h: 0.056 },
            { at: [0, 0.074, -0.006], w: 0.032, h: 0.035 },
          ],
          10,
        ),
        { sides: 22, ends: [0.005, 0.008] },
      ),
      warmSkin,
    );

    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.122, -0.01], w: 0.037, h: 0.035 },
            { at: [0, -0.086, -0.007], w: 0.033, h: 0.031 },
            { at: [0, -0.052, -0.003], w: 0.032, h: 0.03 },
          ],
          5,
        ),
        { sides: 14, ends: ["open", "open"] },
      ),
      shade(SKIN, 0.88),
    );

    // Sculpted nose with bridge and subtle wings.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.015, 0.061], w: 0.0058, h: 0.0055 },
            { at: [0, -0.008, 0.071], w: 0.0074, h: 0.0082 },
            { at: [0, -0.022, 0.075], w: 0.0105, h: 0.0098 },
            { at: [0, -0.029, 0.066], w: 0.0078, h: 0.0062 },
          ],
          6,
        ),
        { sides: 10, ends: ["open", 0.002] },
      ),
      shade(SKIN, 0.97),
    );
    both((s) => k.add(new SphereGeometry(0.0052, 6, 4), shade(SKIN, 0.94), { x: s * 0.0082, y: -0.0235, z: 0.0655 }));

    // Upper and lower sculpted lips.
    k.add(
      sweep(
        [-0.016, -0.007, 0, 0.007, 0.016].map((x): Ring => ({
          at: [x, -0.044 + Math.abs(x) * 0.04, 0.0612 - x * x * 14],
          w: Math.abs(x) > 0.01 ? 0.0014 : 0.0026,
        })),
        { sides: 6, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      0xa65f48,
    );
    k.add(
      sweep(
        [-0.013, -0.005, 0, 0.005, 0.013].map((x): Ring => ({
          at: [x, -0.0485 + Math.abs(x) * 0.03, 0.0606 - x * x * 14],
          w: Math.abs(x) > 0.009 ? 0.0014 : 0.0028,
        })),
        { sides: 6, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      0xb66e56,
    );

    // Calm resolute eyes without glare + stern brows + ears.
    both((s) => {
      k.group({ x: s * 0.0265, y: 0.001, z: 0.056, ry: s * 0.34 }, () => {
        const r = 0.009;
        k.add(
          sweep(
            [
              { at: [0, 0, -r * 0.15], w: r * 0.96, h: r * 0.86 },
              { at: [0, 0, r * 0.25], w: r * 0.88, h: r * 0.82 },
              { at: [-s * r * 0.05, 0, r * 0.44], w: r * 0.8, h: r * 0.8 },
              { at: [-s * r * 0.07, 0, r * 0.54], w: r * 0.52, h: r * 0.52 },
            ],
            { sides: 10, ends: ["open", r * 0.08] },
          ),
          (_x, _y, z) => (z > r * 0.46 ? 0x100e14 : z > r * 0.23 ? 0x22324c : 0xcfc5b6),
          { crisp: true },
        );
      });
      k.add(
        sweep(
          [-1, -0.5, 0, 0.5, 1].map((t): Ring => ({
            at: [s * 0.0265 + t * 0.012, 0.007 - Math.abs(t) * 0.0045, 0.0615 - Math.abs(t) * 0.005],
            w: 0.0032,
            h: 0.003,
          })),
          { sides: 5, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        shade(SKIN, 0.86),
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.011, 0.0175, 0.0645], w: 0.0038, h: 0.0026 },
              { at: [s * 0.027, 0.023, 0.0615], w: 0.0035, h: 0.0024 },
              { at: [s * 0.044, 0.0205, 0.0515], w: 0.0018, h: 0.0015 },
            ],
            6,
          ),
          { sides: 6, ends: [0.001, 0.001], side: [0, 1, 0] },
        ),
        shade(HAIR, 0.76),
      );
      k.add(new SphereGeometry(0.012, 7, 5), shade(SKIN, 0.93), { x: s * 0.064, y: -0.008, z: -0.002, s: [0.5, 1.2, 0.8] });

      // Parted short wavy hair locks around the temples.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.075, 0.048], w: 0.013, h: 0.015 },
              { at: [s * 0.032, 0.066, 0.056], w: 0.018, h: 0.019 },
              { at: [s * 0.062, 0.035, 0.04], w: 0.017, h: 0.018 },
              { at: [s * 0.074, -0.012, 0.015], w: 0.013, h: 0.015 },
            ],
            9,
          ),
          { sides: 9, ends: [0.004, 0.006], side: [0, 0, 1] },
        ),
        (_x, y) => tone(shade(HAIR, 1.16), HAIR, Math.max(0, (0.04 - y) * 8)),
      );
    });

    // Short combed back hair cap.
    const hairSides = 24;
    const hairRings = smooth(
      [
        { at: [0, -0.06, -0.026], w: 0.052, h: 0.038 },
        { at: [0, -0.02, -0.02], w: 0.07, h: 0.054 },
        { at: [0, 0.03, -0.01], w: 0.077, h: 0.071 },
        { at: [0, 0.066, -0.006], w: 0.064, h: 0.067 },
        { at: [0, 0.088, -0.006], w: 0.03, h: 0.034 },
      ],
      9,
    );
    const hg = sweep(hairRings, { sides: hairSides, ends: [0.005, 0.006] });
    const hp = hg.getAttribute("position") as BufferAttribute;
    const furrows = new Set<string>();
    hairRings.forEach(({ at: [hx, , hz] }, j) => {
      const deep = j < 6 ? 0.09 : 0.045;
      for (let i = 0; i < hairSides; i++) {
        const idx = j * hairSides + i;
        const f = i % 2 ? 1 - deep : 1 + deep * 0.35;
        hp.setX(idx, hx + (hp.getX(idx) - hx) * f);
        hp.setZ(idx, hz + (hp.getZ(idx) - hz) * f);
        if (j === 0) hp.setY(idx, hp.getY(idx) + (i % 2 ? 0.008 : -0.006));
        if (i % 2) furrows.add([hp.getX(idx), hp.getY(idx), hp.getZ(idx)].join());
      }
    });
    hg.computeVertexNormals();
    k.add(hg, (x, y, z) => (furrows.has([x, y, z].join()) ? shade(HAIR, 0.78) : shade(HAIR, 1.1)));

    // Sculpted bevelled golden crown with 5 spires, brow studs, and a small banner gem.
    k.add(
      lathe(
        [
          [0.079, 0.024],
          [0.085, 0.029],
          [0.085, 0.044],
          [0.08, 0.052],
        ],
        26,
        { ends: ["open", "open"] },
      ),
      (_x, y) => (y < 0.03 || y > 0.045 ? BRIGHT_GOLD : PLATE),
      { z: -0.006, shine: 0.92, crisp: true },
    );
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * TAU;
      if (Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) > 0) continue;
      stud(k, 0.0036, BRIGHT_GOLD, { x: Math.sin(a) * 0.085, y: 0.037, z: Math.cos(a) * 0.085 - 0.006, ry: a });
    }
    for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) {
      const high = a === 0 ? 0.062 : 0.043;
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0, 0], w: 0.012, h: 0.007 },
              { at: [0, high * 0.4, 0.001], w: 0.0095, h: 0.006 },
              { at: [0, high * 0.72, 0.0015], w: 0.0055, h: 0.004 },
              { at: [0, high, 0.002], w: 0.0014, h: 0.0014 },
            ],
            5,
          ),
          { sides: 6, ends: ["open", 0.001] },
        ),
        BRIGHT_GOLD,
        { x: Math.sin(a) * 0.081, y: 0.044, z: Math.cos(a) * 0.08 - 0.006, ry: a, shine: 0.92 },
      );
    }
    k.add(shape.gem(0.01), shade(banner, 1.18), { y: 0.038, z: 0.081, s: [0.85, 1.15, 0.5], shine: 0.8 });

    // Radiant sun-halo behind the head: smooth double ring + tapered sculpted solar rays.
    k.group({ y: 0.03, z: -0.092 }, () => {
      k.add(new TorusGeometry(0.112, 0.0085, 12, 36), HALO_GOLD, { glow: true });
      k.add(new TorusGeometry(0.101, 0.0028, 6, 36), 0xfff3c4, { glow: true });
      for (let i = 0; i < 11; i++) {
        const a = -0.58 + (i / 10) * (Math.PI + 1.16);
        const len = i % 2 ? 0.064 : 0.042;
        const rBase = 0.116;
        k.add(
          sweep(
            [
              { at: [0, 0, 0], w: 0.01, h: 0.0045 },
              { at: [0, len * 0.45, 0], w: 0.0068, h: 0.0035 },
              { at: [0, len, 0], w: 0.001, h: 0.001 },
            ],
            { sides: 6, ends: ["open", 0.001] },
          ),
          i % 2 ? HALO_GOLD : HALO_RAY,
          { x: Math.cos(a) * rBase, y: Math.sin(a) * rBase, rz: a - HALF, glow: true },
        );
      }
    });
  });
}

/** Pleated white war skirt (`tail`) with gold-trimmed border and subtle fold shading. */
function buildSkirt(k: Kit, m: Measures): void {
  const hem = m.hip.y - 0.13;
  const top = m.waist.y + 0.006;
  const long = top - hem;
  const n = 44;
  const pleatCount = 12;
  const row = (t: number): V3[] =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * TAU;
      const pleat = Math.cos(a * pleatCount) * 0.055 * (t ** 0.7);
      const r = (1 + 0.6 * t ** 0.75) * (1 + pleat);
      return [Math.sin(a) * m.waist.w * r, top - t * long, Math.cos(a) * m.waist.h * r * (1 + t * 0.16)];
    });
  const foldDepth = (x: number, z: number): number => 0.5 - Math.cos(Math.atan2(x / m.waist.w, z / m.waist.h) * pleatCount) * 0.5;
  k.part("tail", [0, top, 0], () =>
    k.soft(
      (_x, y) => ((top - y) / long) * 1.25,
      () => {
        k.add(sheet([1, 0.94, 0.9].map((t) => row(t)), 0), (_x, y) => (y < hem + long * 0.055 ? DEEP_GOLD : PLATE), { shine: 0.75, crisp: true });
        k.add(
          sheet([0.9, 0.76, 0.6, 0.42, 0.24, 0].map((t) => row(t)), 0),
          (x, y, z) => (y < hem + long * 0.12 && y > hem + long * 0.095 ? PLATE : tone(WHITE, 0xd4dceb, (1 - foldDepth(x, z)) * ((top - y) / long) * 0.8)),
          { thin: 0.25 },
        );
      },
    ),
  );
}

/** Front and back owner-colour stoles (`x5`) with gold borders and pendant tip. */
function buildStoles(k: Kit, m: Measures, banner: number): void {
  const hem = m.hip.y - 0.17;
  const top = m.waist.y;
  const wide = 0.054;
  const drawStole = (side: 1 | -1): void => {
    const row = (t: number, half: number, out: number): V3[] =>
      [-1, -0.5, 0, 0.5, 1].map((x) => {
        const pleat = (1 - Math.abs(x)) * 0.0045 * t;
        return [
          side * x * half * (0.82 + t * 0.3),
          top - t * (top - hem) - (Math.abs(x) < 0.2 && t === 1 ? 0.032 : Math.abs(x) < 0.6 && t === 1 ? 0.016 : 0),
          side * (m.waist.h * (1.06 + 0.64 * t ** 0.75 * (1 + t * 0.16)) + 0.013 + out + pleat),
        ];
      });
    const rows = (half: number, out: number, end: number): V3[][] => [1, 0.82, 0.62, 0.42, 0.22, 0].map((t) => row(t * end, half, out));
    k.soft(
      (_x, y) => ((top - y) / (top - hem)) * 1.1,
      () => {
        k.add(sheet(rows(wide, 0, 1), 0.004), BRIGHT_GOLD, { shine: 0.8 });
        k.add(
          sheet(rows(wide * 0.76, 0.0055, 0.93), 0.003),
          (x, y) => (Math.abs(x) < 0.01 ? shade(banner, 1.12) : y < hem + 0.04 ? shade(banner, 0.92) : banner),
        );
        k.add(shape.gem(0.01), BRIGHT_GOLD, {
          x: 0,
          y: hem - 0.028,
          z: side * (m.waist.h * 1.82 + 0.018),
          s: [0.9, 1.4, 0.5],
          shine: 0.88,
        });
      },
    );
  };
  k.part("x5", [0, top, 0], () => {
    drawStole(1);
    drawStole(-1);
  });
}

/** Anatomical gold breastplate, gorget, leather belt with sunburst buckle, owner-colour sash, and multi-lame pauldrons. */
function buildChestAndTrunk(k: Kit, m: Measures, banner: number): void {
  const { waist, chest, shoulder, unit: u } = m;

  // Anatomical gold cuirass with sculpted pectoral ridge, waist bevel, and lower rim.
  const cuirass = sweep(
    smooth(
      [
        { at: [0, waist.y - 0.012, 0], w: waist.w * 1.04, h: waist.h * 1.06 },
        { at: [0, waist.y + 0.02, 0], w: waist.w, h: waist.h * 1.02 },
        { at: [0, waist.y + 0.066, 0.004], w: chest.w * 0.94, h: chest.h * 1.02 },
        { at: [0, chest.y + 0.022, 0.012], w: chest.w * 1.03, h: chest.h * 1.18 },
        { at: [0, shoulder.y + 0.002, 0.002], w: chest.w * 0.97, h: chest.h * 0.94 },
        { at: [0, shoulder.y + 0.042 * u, 0], w: 0.05 * u, h: 0.045 * u },
      ],
      10,
    ),
    { sides: 26, ends: ["open", "open"], square: 2.4 },
  );
  const cp = cuirass.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    const [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
    if (z > 0.03 && y > waist.y + 0.04 && y < chest.y + 0.03) {
      const flute = Math.cos((x / chest.w) * Math.PI * 3) * 0.003;
      cp.setZ(i, z + flute);
    }
  }
  cuirass.computeVertexNormals();
  k.add(
    cuirass,
    (x, y, z) => {
      if (y > shoulder.y + 0.018 * u || y < waist.y + 0.005) return DEEP_GOLD;
      if (z > 0.03 && Math.abs(x) < 0.01) return BRIGHT_GOLD;
      return PLATE;
    },
    { shine: 0.9, crisp: true },
  );

  // Sculpted bevelled gorget collar.
  k.add(
    lathe(
      [
        [0.054, 0],
        [0.063, 0.006],
        [0.062, 0.013],
        [0.055, 0.022],
      ],
      22,
      { ends: ["open", 0] },
    ),
    (_x, y) => (y < 0.01 ? BRIGHT_GOLD : DEEP_GOLD),
    { y: shoulder.y + 0.03 * u, s: [u, u, u * 0.9], shine: 0.85, crisp: true },
  );

  // Leather war belt with gold rims, studs, and sculpted buckle.
  const sBelt: V3 = [waist.w * 1.08, 1, waist.h * 1.1];
  k.add(
    lathe(
      [
        [0.98, -0.021],
        [1.09, -0.016],
        [1.09, 0.016],
        [0.98, 0.021],
      ],
      24,
      { square: 2.3, ends: ["open", "open"] },
    ),
    (_x, y) => (Math.abs(y) > 0.012 ? DEEP_GOLD : LEATHER),
    { y: waist.y, s: sBelt, shine: 0.4, crisp: true },
  );
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
    if (d > 0.8 && Math.abs(c) < 0.25) continue;
    stud(k, 0.0055, BRIGHT_GOLD, { x: c * f * sBelt[0] * 1.08, y: waist.y, z: d * f * sBelt[2] * 1.08, ry: Math.atan2(c, d) });
  }
  k.add(plate([[0, -0.028], [0.028, 0], [0, 0.028], [-0.028, 0]], 0.012, 0.003), DEEP_GOLD, { y: waist.y, z: waist.h * 1.16, shine: 0.9 });
  k.add(shape.gem(0.011), BRIGHT_GOLD, { y: waist.y, z: waist.h * 1.22, s: [0.9, 1.1, 0.5], shine: 0.95 });

  // Multi-lame gold pauldrons on both shoulders with deep-gold rims and rivets.
  both((s) =>
    k.group({ x: s * shoulder.x * 1.03, y: shoulder.y + 0.014, rz: -s * 0.4 }, () => {
      const lame = (y: number, r: number, h: number, trim: number): void =>
        void k.add(
          sweep(
            [
              { at: [0, y, 0], w: r * 1.04, h: r * 1.08 },
              { at: [0, y + 0.006 * u, 0], w: r * 1.06, h: r * 1.1 },
              { at: [0, y + h, 0], w: r * 0.91, h: r * 0.95 },
            ],
            { sides: 18, ends: ["open", "open"] },
          ),
          (_x, py) => (py < y + 0.005 * u ? trim : PLATE),
          { shine: 0.9, crisp: true },
        );
      lame(-0.044 * u, 0.056 * u, 0.024 * u, DEEP_GOLD);
      lame(-0.022 * u, 0.054 * u, 0.023 * u, BRIGHT_GOLD);
      k.add(
        sweep(
          [
            { at: [0, -0.002 * u, 0], w: 0.052 * u, h: 0.055 * u },
            { at: [0, 0.012 * u, 0], w: 0.048 * u, h: 0.05 * u },
            { at: [0, 0.028 * u, 0], w: 0.034 * u, h: 0.036 * u },
          ],
          { sides: 18, ends: ["open", 0.012 * u] },
        ),
        PLATE,
        { shine: 0.92 },
      );
      k.add(shape.gem(0.0085 * u), BRIGHT_GOLD, { y: 0.044 * u, shine: 0.95 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        stud(k, 0.0044, BRIGHT_GOLD, { x: Math.cos(a) * 0.056 * u, y: -0.034 * u, z: Math.sin(a) * 0.058 * u, ry: HALF - a });
      }
    }),
  );

  // Broad diagonal sash in owner's colour with gold edge piping + radiant sunburst chest clasp.
  const [w, h] = [chest.w, chest.h];
  const on = (x: number, y: number, out: number): V3 => {
    const t = Math.min(1, Math.max(0, (y - waist.y) / (chest.y + 0.022 - waist.y)));
    const up = Math.max(0, (y - chest.y - 0.022) / (shoulder.y - chest.y - 0.022));
    const [a, d] = [w * (0.83 + t * 0.19), h * (0.86 + t * 0.34 - up * 0.24)];
    return [x, y, 0.012 + out + d * (1 - Math.min(1, Math.abs(x) / a) ** 2.4) ** (1 / 2.4)];
  };
  const line = (o: number, extraOut = 0): V3[] =>
    Array.from({ length: 12 }, (_, i) => {
      const t = i / 11;
      return on(w * (0.8 - t * 1.52) + o * 0.5, shoulder.y - 0.012 - t * (shoulder.y - waist.y - 0.06) + o, 0.01 + extraOut);
    });
  k.add(sheet([line(-0.03), line(0.03)].map((r) => r.reverse()), 0.004), BRIGHT_GOLD, { shine: 0.75 });
  k.add(sheet([line(-0.024, 0.002), line(0, 0.004), line(0.024, 0.002)].map((r) => r.reverse()), 0.003), shade(banner, 1.06));
  const sunZ = on(0, chest.y + 0.018, 0.022)[2];
  k.add(
    plate(
      Array.from({ length: 20 }, (_, i) => {
        const r = i % 2 ? 0.02 : 0.048;
        const a = (i / 20) * TAU;
        return [Math.cos(a) * r, Math.sin(a) * r] as const;
      }),
      0.012,
      0.003,
    ),
    0xffe08a,
    { x: 0, y: chest.y + 0.018, z: sunZ, shine: 0.85 },
  );
  k.add(shape.gem(0.011), shade(banner, 1.2), { x: 0, y: chest.y + 0.018, z: sunZ + 0.008, shine: 0.7 });
}

/** Cream cloth sleeve, articulated golden vambrace with rolled trim & elbow couter, and armoured gauntlet. */
function buildArmPieces(k: Kit, m: Measures, shoulder: V3, mid: V3, end: V3): void {
  const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
  const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });
  const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
  const size = Math.hypot(...way) || 1;
  const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
  const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (m.fore * m.fore);

  k.soft(bent, () => {
    // Pleated cream cloth upper sleeve.
    k.add(
      sweep(
        smooth([up(-0.16, 0.03), up(0.2, 0.039), up(0.84, 0.032), down(0.22, 0.031)], 8),
        { sides: 16, ends: ["open", "open"] },
      ),
      CREAM,
    );
    // Gold forearm vambrace with rolled cuffs + articulated elbow couter.
    k.add(
      sweep(
        [0.14, 0.19, 0.24, 0.5, 0.8, 0.86, 0.91].map((t, i) => down(t, [0.034, 0.037, 0.034, 0.032, 0.026, 0.03, 0.027][i]!)),
        { sides: 16, ends: ["open", "open"] },
      ),
      (x, y, z) => {
        const t = past(x, y, z);
        return t < 0.21 || t > 0.82 ? BRIGHT_GOLD : PLATE;
      },
      { shine: 0.9, crisp: true },
    );
    k.add(new SphereGeometry(0.035 * m.arm, 12, 8), DEEP_GOLD, { x: mid[0], y: mid[1], z: mid[2], shine: 0.88 });
  });
}

/** Articulated golden plate gauntlet with rolled rim, curved knuckle plate and armoured fingers. */
function buildGauntlet(k: Kit, m: Measures, at: V3, from: V3): void {
  const back = (t: number): V3 => [at[0] + (from[0] - at[0]) * t, at[1] + (from[1] - at[1]) * t, at[2] + (from[2] - at[2]) * t];
  k.add(
    sweep(
      [
        { at: back(0.68), w: 0.047 * m.unit },
        { at: back(0.61), w: 0.049 * m.unit },
        { at: back(0.55), w: 0.046 * m.unit },
        { at: back(0.2), w: 0.03 * m.unit },
      ],
      { sides: 16, ends: [0, "open"] },
    ),
    (_x, y) => (y > at[1] + 0.042 ? BRIGHT_GOLD : PLATE),
    { shine: 0.9, crisp: true },
  );
  const size = 0.033 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.76, 10, 7), DARK_LEATHER, { x: c * 0.25, z: d * 0.25, s: [0.9, 1.0, 0.9] });
    // Sculpted curved golden metacarpal + knuckle plate over the back of the hand.
    k.add(
      sweep(
        [
          { at: [c * 0.45, -0.52, d * 0.45], w: 0.32, h: 0.46 },
          { at: [-c * 0.05, 0, -d * 0.05], w: 0.36, h: 0.62 },
          { at: [-c * 0.52, 0.52, -d * 0.52], w: 0.28, h: 0.48 },
        ],
        { sides: 8, ends: [0.1, 0.1], side: [0, 1, 0] },
      ),
      BRIGHT_GOLD,
      { shine: 0.92 },
    );
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
      void k.add(
        sweep(
          [0, 0.25, 0.5, 0.78, 1].map((t): Ring => {
            const e = wrist + a + (b - a) * t;
            return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.16) * (1 + 0.1 * Math.cos(t * 14)) };
          }),
          { sides: 6, ends: ["open", w * 0.45], side: [0, 1, 0] },
        ),
        (_x, _y, z) => (z > -0.1 ? PLATE : DARK_LEATHER),
        { shine: 0.8 },
      );
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.14, 0.84, 0.24));
    finger(0.54, -0.4, -2.05, 0.9, 0.24, 0.15);
  });
}

/** Gold plate greave with rolled rim, sculpted poleyn knee guard, and articulated sabaton. */
function buildLegFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.012 * u, z], w: 0.029 * u },
          { at: [(x + knee[0]) / 2, (y + knee[1]) / 2, (z + knee[2]) / 2 - 0.004], w: 0.038 * u },
          { at: [knee[0], knee[1] - 0.004, knee[2]], w: 0.037 * u },
        ],
        6,
      ),
      { sides: 14, ends: ["open", 0.01] },
    ),
    PLATE,
    { shine: 0.9 },
  );
  // Sculpted knee poleyn with ridge.
  k.group({ x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.02 * u, rx: HALF }, () => {
    k.add(
      sweep(
        [
          { at: [0, -0.01 * u, 0], w: 0.03 * u },
          { at: [0, 0.008 * u, 0], w: 0.027 * u },
          { at: [0, 0.022 * u, 0], w: 0.015 * u },
        ],
        { sides: 12, ends: ["open", 0.006 * u] },
      ),
      (_px, py) => (py < 0 ? BRIGHT_GOLD : DEEP_GOLD),
      { shine: 0.9, crisp: true },
    );
  });
  // Articulated laminar sabaton.
  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.22, s: u }, () => {
    const shoe = smooth(
      [
        { at: [0, 0.022, -0.032], w: 0.024, h: 0.021 },
        { at: [0, 0.026, 0.004], w: 0.031, h: 0.026 },
        { at: [0, 0.018, 0.048], w: 0.029, h: 0.017 },
        { at: [0, 0.012, 0.072], w: 0.014, h: 0.009 },
      ],
      8,
    );
    k.add(
      sweep(shoe, { sides: 12, ends: [0.008, 0.005], square: 2.5 }),
      (_px, _py, pz) => (Math.floor((pz + 0.03) / 0.016) % 2 ? PLATE : DEEP_GOLD),
      { shine: 0.88, crisp: true },
    );
  });
}

/** Sinuous, multi-layered flaming sword with white-hot blade, coiling fire ribbons, and swept golden crossguard. */
function buildFlamingSword(k: Kit, banner: number): void {
  k.group({ rx: 0.24, rz: 0.2 }, () => {
    const flame = (x: number, y: number, long: number, wide: number, lean: number, colour: number, z = 0, curl = 0.015): void => {
      const rings = smooth(
        [
          { at: [0, 0, 0], w: wide * 0.54, h: wide * 0.3 },
          { at: [lean * long * 0.16 + curl * 0.5, long * 0.28, curl * 0.4], w: wide * 0.95, h: wide * 0.44 },
          { at: [lean * long * 0.42 - curl * 0.35, long * 0.62, -curl * 0.3], w: wide * 0.55, h: wide * 0.26 },
          { at: [lean * long * 0.48 + curl * 0.3, long, curl * 0.15], w: 0.0012, h: 0.0012 },
        ],
        7,
      );
      k.add(sweep(rings, { sides: 6, ends: [0.004, "open"] }), colour, { x, y, z, glow: true });
    };

    for (let i = 0; i < 7; i++) {
      both((s) => {
        const y0 = 0.052 + i * 0.041 + (s > 0 ? 0.018 : 0);
        const len = 0.115 - i * 0.003 + (i % 2 ? 0.018 : -0.008);
        const sway = s * (0.68 + (i % 3) * 0.14);
        flame(s * 0.019, y0, len, 0.021, sway, i % 2 ? 0xff6214 : 0xff8c1e, 0, s * 0.014);
        flame(s * 0.014, y0 + 0.006, len * 0.66, 0.013, sway * 0.8, 0xffd250, s * 0.005, -s * 0.008);
      });
    }
    // Two coiling ribbons of fire spiralling up the fuller of the blade.
    both((s) => {
      const spiral = Array.from({ length: 14 }, (_, idx): Ring => {
        const t = idx / 13;
        const a = t * TAU * 1.4 + (s > 0 ? 0 : Math.PI);
        return {
          at: [Math.sin(a) * 0.019 * (1 - t * 0.45), 0.055 + t * 0.295, Math.cos(a) * 0.012 * (1 - t * 0.4)],
          w: 0.0048 * Math.sin(Math.min(1, t * 0.9 + 0.1) * Math.PI),
        };
      });
      k.add(sweep(spiral, { sides: 5, ends: [0.002, 0.002] }), s > 0 ? 0xffb838 : 0xffdf70, { glow: true });
    });

    // Crown of triple layered flame billowing from the blade tip.
    flame(0, 0.305, 0.175, 0.035, 0.25, 0xff6c16, 0, 0.018);
    flame(0, 0.305, 0.125, 0.024, 0.16, 0xffad30, 0.008, -0.012);
    flame(0, 0.305, 0.125, 0.024, 0.32, 0xffdc6a, -0.008, 0.012);

    // White-hot glowing blade with bevelled cross-section.
    k.add(
      sweep(
        [
          { at: [0, 0.045, 0], w: 0.023, h: 0.012 },
          { at: [0, 0.18, 0], w: 0.0215, h: 0.0115 },
          { at: [0, 0.295, 0], w: 0.0195, h: 0.0105 },
          { at: [0, 0.365, 0], w: 0.002, h: 0.002 },
        ],
        { sides: 6 },
      ),
      (x) => (Math.abs(x) < 0.008 ? 0xffffea : 0xfff0aa),
      { glow: true },
    );

    // Swept sculpted golden angel-wing crossguard with central owner gem.
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.072, 0.064, 0], w: 0.007, h: 0.008 },
            { at: [-0.038, 0.045, 0], w: 0.01, h: 0.01 },
            { at: [0, 0.037, 0], w: 0.017, h: 0.015 },
            { at: [0.038, 0.045, 0], w: 0.01, h: 0.01 },
            { at: [0.072, 0.064, 0], w: 0.007, h: 0.008 },
          ],
          9,
        ),
        { sides: 10, ends: [0.005, 0.005], side: [0, 0, 1] },
      ),
      BRIGHT_GOLD,
      { shine: 0.9 },
    );
    k.add(shape.gem(0.008), shade(banner, 1.15), { y: 0.037, z: 0.015, shine: 0.7 });

    // Ribbed leather-and-gold grip + faceted golden pommel.
    k.add(
      lathe(
        Array.from({ length: 10 }, (_, i) => [i % 2 ? 0.014 : 0.0112, -0.05 + i * 0.0092] as const),
        10,
        { ends: ["open", "open"] },
      ),
      (_x, y) => (Math.round((y + 0.05) / 0.0092) % 2 ? DARK_LEATHER : LEATHER),
    );
    k.add(lathe([[0.009, -0.014], [0.021, -0.005], [0.021, 0.005], [0.009, 0.014]], 10), BRIGHT_GOLD, { y: -0.062, rx: HALF, shine: 0.9 });
  });
}

/** Smooth cambered feather with raised central quill ridge. */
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
      const ridge = (1 - Math.abs(e)) * wide * 0.2;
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

/** Lush multi-tiered feathered wing matching the exact `feathers.ts` pivots for both upper and lower wings. */
function buildWing(
  k: Kit,
  s: 1 | -1,
  names: readonly [PartName, PartName],
  { root, size, turn = 0, back = 0.32, sparse = false }: { root: V3; size: number; turn?: number; back?: number; sparse?: boolean },
): void {
  const elbowPt: V3 = [0.105, 0.1, 0];
  const wrist: V3 = [0.2, 0.215, 0.012];
  const end: V3 = [0.245, 0.285, 0.008];
  const flip = ([x, y, z]: V3): V3 => [s * x, y, z];

  const LONG = 0xfdf3d6;
  const SHORT = 0xfffaea;
  const TIP = 0xeebb52;
  const COVERT_SHADE = 0xf8ecc9;
  const wider = sparse ? 1.16 : 1;

  k.group({ x: s * root[0], y: root[1], z: root[2], ry: s * back, rz: s * turn, s: size }, () =>
    k.part(names[0], [0, 0, 0], () => {
      k.add(
        sweep(
          smooth(
            [
              { at: flip([-0.03, -0.02, 0.01]), w: 0.034, h: 0.028 },
              { at: flip([0.04, 0.045, 0.006]), w: 0.035, h: 0.028 },
              { at: flip(elbowPt), w: 0.03, h: 0.025 },
              { at: flip(wrist), w: 0.026, h: 0.022 },
            ],
            7,
          ),
          { sides: 10, ends: [0.01, 0.014], side: [0, 0, 1] },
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
          featherHi(k, s, [at[0], at[1], at[2] + z - i * 0.0013], from + (to - from) * t, l0 + (l1 - l0) * t, wide * wider, colour, endCol, cols, rowsCount);
        }
      };

      const few = sparse ? 2 : 0;
      fan(9 - few, wrist, [-0.01, 0, 0], -0.1, -1.45, 0.275, 0.17, 0.032, -0.012, LONG, TIP, 6, 7);
      fan(8 - few, wrist, [0, 0.01, 0], -0.04, -1.38, 0.165, 0.105, 0.03, 0.011, SHORT, COVERT_SHADE, 5, 6);
      fan(7 - few, wrist, [0, 0.01, 0], -0.06, -1.4, 0.155, 0.098, 0.03, -0.022, COVERT_SHADE, TIP, 4, 5);
      fan(9 - few, wrist, [-0.016, -0.006, 0.002], 0.06, -1.25, 0.092, 0.062, 0.025, 0.019, SHORT, SHORT, 3, 4);
      fan(8 - few, wrist, [-0.016, -0.006, 0.002], 0.04, -1.25, 0.084, 0.056, 0.024, -0.028, SHORT, COVERT_SHADE, 3, 4);

      k.part(names[1], flip(wrist), () => {
        k.add(
          sweep(
            smooth(
              [
                { at: flip(wrist), w: 0.026, h: 0.022 },
                { at: flip(mix(wrist, end, 0.55)), w: 0.021, h: 0.018 },
                { at: flip(end), w: 0.015, h: 0.013 },
              ],
              5,
            ),
            { sides: 10, ends: [0.012, 0.015], side: [0, 0, 1] },
          ),
          SHORT,
          { shine: 0.08, thin: 0.45 },
        );
        fan(10 - few, end, wrist, 1.14, 0.01, 0.365, 0.29, 0.031, -0.01, LONG, TIP, 6, 7);
        fan(8 - few, end, wrist, 1.04, 0.04, 0.19, 0.155, 0.03, 0.012, SHORT, COVERT_SHADE, 5, 6);
        fan(7 - few, end, wrist, 1.02, 0.03, 0.175, 0.145, 0.029, -0.021, COVERT_SHADE, TIP, 4, 5);
        fan(7 - few, end, wrist, 0.94, 0.08, 0.105, 0.085, 0.024, 0.019, SHORT, SHORT, 3, 4);
      });
    }),
  );
}

function buildArchAngel(k: Kit, banner: number): void {
  const m = ARCH_M;
  const reach = m.upper + m.fore;
  const twist = STANCE.twist;

  buildSkirt(k, m);
  buildStoles(k, m, banner);

  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(
        sweep(
          [
            { at: [hip[0], hip[1] - 0.005, hip[2]], w: 0.036 * m.leg },
            { at: [mid[0], mid[1], mid[2]], w: 0.031 * m.leg },
          ],
          { sides: 10, ends: ["open", 0.01] },
        ),
        CREAM,
      );
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildLegFoot(k, m, end, mid));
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
            buildArmPieces(k, m, shoulder, mid, end);
            buildGauntlet(k, m, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, handR, turned(STANCE.elbowR, -twist), () => {
        k.part("weapon", handR, () => k.group({ x: handR[0], y: handR[1], z: handR[2], ry: -twist, s: m.unit }, () => buildFlamingSword(k, banner)));
      });
      buildArm(1, handL, turned(STANCE.elbowL, -twist), () => {});
    });
  });

  k.group({ ry: twist * 0.7 }, () =>
    both((s) => {
      buildWing(k, s, s > 0 ? ["wingL", "tipL"] : ["wingR", "tipR"], {
        root: [0.06, m.shoulder.y - 0.03, -m.chest.h - 0.02],
        size: 1.32,
        turn: -0.06,
      });
      buildWing(k, s, s > 0 ? ["x1", "x3"] : ["x2", "x4"], {
        root: [0.055, m.chest.y - 0.02, -m.chest.h - 0.055],
        size: 1.02,
        turn: -1.12,
        back: 0.45,
        sparse: true,
      });
    }),
  );
}

const BASE = finished("seraph")!;
export const seraph: Finished = {
  ...BASE,
  build: (k, banner) => buildArchAngel(k, banner),
};
