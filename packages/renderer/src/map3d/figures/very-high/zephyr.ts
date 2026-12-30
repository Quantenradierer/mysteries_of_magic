// Very-high-detail Zephyr, the warrior mage: noble sculpted face with moustache, layered beard,
// 13-lock swept hair with white streak and filigreed crystal circlet, asymmetric fluted half-cuirass with gold
// trim, rivets and back straps on the right vs embroidered pale collar, scroll pouch and wide lined sleeve on the
// left, 3-lame riveted pauldron with rondel, articulated gauntlet and tassets over mail, winged poleyn and
// lamed sabaton, 7-fold banner cloak with double-layered star crest, 3-ribbon arcane spell (`spark`), and runed sword.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { byCell, CREST, gaze, hair } from "../hero-form";
import { gown, person } from "../persons";
import { finished } from "..";
import { both, DARK_LEATHER, DARK_STEEL, type EquipmentSet, type Fit, GOLD, LEATHER, MAIL, type Measures, shade, STEEL } from "../soldier";

const SKIN = 0xe2b48c;
const SKIN_SHADE = shade(SKIN, 0.9);
const HAIR = 0x5a4038;
const TEAL = 0x4f97a8;
const PALE = 0xb4d6de;
const PLATE = 0xb4bfca;
const SPELL = 0x9fe8ff;
const HALF = Math.PI / 2;

const M = person(1.21, {
  shoulder: { x: 0.1 },
  head: { y: 0.476, z: 0.014, r: 0.067 },
  chest: { w: 0.092, h: 0.066 },
  waist: { w: 0.07, h: 0.054 },
});

const STANCE: EquipmentSet["stance"] = {
  twist: 0.08,
  handR: [-0.5, -0.5, 0.42],
  handL: [0.3, -0.22, 0.68],
  elbowR: [-0.8, -0.5, -0.5],
  elbowL: [0.8, -1, -0.2],
  feet: { left: 0.03, right: -0.03 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const ease = (v: number): number => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

const shell = (m: Measures, out: number, a0: number, a1: number, cols: number, low = 0): V3[][] => {
  const { waist: w, chest: c, shoulder: s } = m;
  const base: [number, number, number][] = [
    [w.y + low, w.w * 1.04, w.h * 1.04],
    [w.y + 0.04, w.w * 1.06, w.h * 1.1],
    [c.y, c.w, c.h * 1.06],
    [c.y + 0.03, c.w * 1.01, c.h * 1.03],
    [s.y + 0.012, c.w * 0.9, c.h * 0.82],
  ];
  const rings: [number, number, number][] = [];
  for (let r = 0; r < base.length - 1; r++) {
    const [y0, w0, h0] = base[r]!;
    const [y1, w1, h1] = base[r + 1]!;
    for (let k = 0; k < 3; k++) {
      const t = k / 3;
      rings.push([y0 + (y1 - y0) * t, w0 + (w1 - w0) * t, h0 + (h1 - h0) * t]);
    }
  }
  rings.push(base[base.length - 1]!);
  return rings.map(([y, rw, rh]) =>
    Array.from({ length: cols }, (_, i): V3 => {
      const a = a0 + ((a1 - a0) * i) / Math.max(1, cols - 1);
      return [Math.sin(a) * rw * out, y, Math.cos(a) * rh * out + 0.002];
    }),
  );
};

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.018], w: 0.025, h: 0.021 },
            { at: [0, -0.064, 0.01], w: 0.052, h: 0.047 },
            { at: [0, -0.024, 0.004], w: 0.0625, h: 0.0635 },
            { at: [0, 0.024, 0], w: 0.066, h: 0.066 },
            { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
          ],
          34,
        ),
        { sides: 60, ends: [0.005, "open"] },
      ),
      (x, y, z) => {
        if (y < -0.062) return SKIN_SHADE;
        if (z > 0.02 && Math.abs(x) > 0.028 && y > -0.04 && y < 0) return shade(SKIN, 0.95);
        return SKIN;
      },
    );
    k.add(sweep(smooth([{ at: [0, -0.13, -0.012], w: 0.036 }, { at: [0, -0.05, -0.006], w: 0.033 }], 12), { sides: 32, ends: ["open", "open"] }), SKIN_SHADE);

    // Sculpted aquiline nose & resolute lips.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.012, 0.06], w: 0.006 },
            { at: [0, -0.012, 0.072], w: 0.01, h: 0.009 },
            { at: [0, -0.02, 0.075], w: 0.0125, h: 0.01 },
          ],
          18,
        ),
        { sides: 24, ends: ["open", 0.005] },
      ),
      shade(SKIN, 0.95),
    );
    k.add(
      sweep(
        smooth([-0.018, -0.008, 0, 0.008, 0.018].map((x): Ring => ({
          at: [x, -0.046 + Math.abs(x) * 0.03, 0.0595 - x * x * 12],
          w: Math.abs(x) > 0.012 ? 0.0025 : 0.0048,
          h: 0.0042,
        })), 14),
        { sides: 16, ends: [0.001, 0.001], side: [0, 1, 0] },
      ),
      0xa8664e,
    );

    both((s) => {
      gaze(k, s, [0.0275, 0, 0.0595], 0.0125, 0x23506a, { tall: 1.12 });
      k.add(
        sweep(
          smooth([
            { at: [s * 0.014, 0.008, 0.065], w: 0.002 },
            { at: [s * 0.028, 0.012, 0.063], w: 0.0024 },
            { at: [s * 0.042, 0.006, 0.054], w: 0.0018 },
          ], 10),
          { sides: 12, ends: [0.001, 0.001], side: [0, 1, 0] },
        ),
        SKIN_SHADE,
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.009, 0.025, 0.069], w: 0.0058 },
              { at: [s * 0.03, 0.025, 0.065], w: 0.0074 },
              { at: [s * 0.052, 0.018, 0.047], w: 0.0036 },
            ],
            16,
          ),
          { sides: 16, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        HAIR,
      );
      k.add(new SphereGeometry(0.016, 22, 16), shade(SKIN, 0.94), { x: s * 0.067, y: -0.006, z: -0.004, s: [0.5, 1.05, 0.8] });
      // Tapered moustache & sideburns framing jaw.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.004, -0.037, 0.064], w: 0.0045 },
              { at: [s * 0.02, -0.045, 0.059], w: 0.0055 },
              { at: [s * 0.028, -0.065, 0.05], w: 0.003 },
            ],
            14,
          ),
          { sides: 14, ends: [0.002, 0.001], side: [0, 1, 0] },
        ),
        HAIR,
      );
      k.add(
        sweep(
          smooth([
            { at: [s * 0.06, 0.012, 0.016], w: 0.007 },
            { at: [s * 0.056, -0.028, 0.022], w: 0.006 },
            { at: [s * 0.042, -0.06, 0.032], w: 0.003 },
          ], 14),
          { sides: 14, ends: [0.002, 0.001] },
        ),
        HAIR,
      );
    });

    // Multi-strand sculpted pointed beard.
    for (const [dx, wScale, light] of [[0, 1, 1], [0.011, 0.72, 1.12], [-0.011, 0.72, 0.92]] as const) {
      k.add(
        sweep(
          smooth(
            [
              { at: [dx * 0.7, -0.056, 0.048], w: 0.016 * wScale, h: 0.011 * wScale },
              { at: [dx, -0.084, 0.058], w: 0.015 * wScale, h: 0.01 * wScale },
              { at: [dx * 0.4, -0.116, 0.056], w: 0.0025, h: 0.0025 },
            ],
            20,
          ),
          { sides: 20, ends: [0.002, 0.002], side: [1, 0, 0] },
        ),
        shade(HAIR, light),
      );
    }

    // Combed swept-back hair + 13 sculpted swept-over crown locks including his iconic silver-white lock.
    hair(
      k,
      [
        { at: [0, -0.12, -0.05], w: 0.045, h: 0.022 },
        { at: [0, -0.07, -0.04], w: 0.06, h: 0.036 },
        { at: [0, -0.01, -0.024], w: 0.069, h: 0.051 },
        { at: [0, 0.036, -0.014], w: 0.0725, h: 0.063 },
        { at: [0, 0.07, -0.012], w: 0.062, h: 0.066 },
        { at: [0, 0.092, -0.014], w: 0.034, h: 0.042 },
      ],
      HAIR,
      { sides: 72, steps: 36, depth: 0.1, tips: 0.024 },
    );
    for (let i = 0; i < 13; i++) {
      const x = (i - 6) * 0.0095;
      const white = i === 7 || i === 8;
      const c = white ? 0xeef2f4 : i % 2 ? HAIR : shade(HAIR, 1.24);
      k.add(
        sweep(
          smooth(
            [
              { at: [x, 0.052, 0.052 - Math.abs(x) * 0.3], w: 0.006, h: 0.005 },
              { at: [x * 1.15, 0.096 - Math.abs(x) * 0.25, 0.034], w: 0.0105, h: 0.0085 },
              { at: [x * 1.25, 0.114 - Math.abs(x) * 0.45, -0.014], w: 0.0115, h: 0.0095 },
              { at: [x * 1.3, 0.09 - Math.abs(x) * 0.3, -0.068], w: 0.0095, h: 0.0075 },
              { at: [x * 1.22, 0.015 - (i % 2) * 0.014, -0.088], w: white ? 0.007 : 0.005, h: 0.005 },
              { at: [x * 1.05, -0.095 - (i % 3) * 0.012, -0.074], w: 0.002, h: 0.002 },
            ],
            32,
          ),
          { sides: 20, ends: [0.002, 0.002], side: [1, 0, 0] },
        ),
        c,
      );
    }

    // Ornate filigreed gold brow circlet with temple wing accents, bezel & glowing arcane crystal.
    k.add(
      sweep(
        Array.from({ length: 65 }, (_, i): Ring => {
          const a = (i / 64) * TAU;
          return { at: [Math.sin(a) * 0.0765, 0.037 - Math.cos(a) * 0.002, Math.cos(a) * 0.0725 - 0.006], w: 0.0065 };
        }),
        { sides: 20, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      GOLD,
      { shine: 0.85 },
    );
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU;
      if (Math.cos(a) > 0.8) continue;
      k.add(new SphereGeometry(0.004, 12, 8), shade(GOLD, 1.15), { x: Math.sin(a) * 0.081, y: 0.037 - Math.cos(a) * 0.002, z: Math.cos(a) * 0.077 - 0.006, shine: 0.85 });
    }
    both((s) =>
      k.add(
        plate([[0, -0.008], [s * 0.022, 0.006], [s * 0.014, 0.016], [0, 0.006]], 0.005, 0.001),
        GOLD,
        { x: s * 0.068, y: 0.044, z: 0.012, ry: s * 1.2, shine: 0.85 },
      ),
    );
    k.add(plate([[0, -0.015], [0.011, 0], [0, 0.015], [-0.011, 0]], 0.008, 0.002), GOLD, { y: 0.039, z: 0.069, shine: 0.85 });
    k.add(shape.gem(0.0115), SPELL, { y: 0.039, z: 0.0725, s: [0.8, 1.2, 0.6], glow: true });
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist, shoulder, unit: u, chest } = m;
  k.add(
    sweep(
      smooth(
        [
          { at: [0, waist.y - 0.02, 0], w: waist.w, h: waist.h },
          { at: [0, waist.y + 0.03, 0], w: waist.w, h: waist.h * 1.03 },
          { at: [0, chest.y, 0.003], w: chest.w * 0.97, h: chest.h },
          { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.93, h: chest.h * 0.86 },
          { at: [0, shoulder.y + 0.04 * u, 0], w: 0.044 * u, h: 0.042 * u },
        ],
        52,
      ),
      { sides: 76, ends: ["open", "open"], square: 2.2 },
    ),
    TEAL,
  );

  // Sculpted steel half-breastplate on the right (-x) side with fluted ridge, gold borders, rivets & back straps.
  const cuirass = shell(m, 1.09, -Math.PI, 0.16, 48);
  k.add(sheet(cuirass, 0.008), PLATE, { shine: 0.95 });
  for (const a of [0.16, -Math.PI]) {
    k.add(sweep(shell(m, 1.1, a, a, 1).map((r): Ring => ({ at: r[0]!, w: 0.008 })), { sides: 16, ends: [0.003, 0.003] }), GOLD, { shine: 0.85 });
  }
  const topRim = cuirass[cuirass.length - 1]!;
  k.add(sweep(topRim.map((at): Ring => ({ at, w: 0.007 })), { sides: 16, ends: [0.003, 0.003], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
  // Fluted steel chest ridge + rivets along the gold border + leather side-straps with brass buckles.
  k.add(
    sweep(
      shell(m, 1.12, -0.55, -0.55, 1).map((r): Ring => ({ at: r[0]!, w: 0.0055 })),
      { sides: 14, ends: [0.002, 0.002] },
    ),
    shade(PLATE, 1.12),
    { shine: 0.95 },
  );
  const rivetCols = shell(m, 1.11, -Math.PI, 0.16, 11);
  for (let r = 0; r < rivetCols.length; r += 3) {
    for (const cIdx of [1, 10]) {
      const pt = rivetCols[r]![cIdx]!;
      k.add(new SphereGeometry(0.0036, 12, 8), GOLD, { x: pt[0], y: pt[1], z: pt[2], shine: 0.85 });
    }
  }
  // Leather cuirass straps wrapping across the front/back edge.
  for (const ry of [waist.y + 0.035, chest.y - 0.01]) {
    k.add(
      sweep(
        smooth([
          { at: [0.008, ry, chest.h * 1.12], w: 0.006 },
          { at: [0.038, ry, chest.h * 1.04], w: 0.006 },
        ], 8),
        { sides: 14, ends: [0.002, 0.002] },
      ),
      DARK_LEATHER,
    );
    k.add(shape.box(0.009, 0.012, 0.006), GOLD, { x: 0.025, y: ry, z: chest.h * 1.1, shine: 0.85 });
  }

  // High folded pale-blue robe collar on the left (+x) side with gold piping.
  const collarRows = Array.from({ length: 7 }, (_, r) => r / 6).map((t) =>
    Array.from({ length: 13 }, (__, c) => c / 12).map((u): V3 => {
      const x = (0.012 + t * 0.018) * (1 - u) + (0.052 + t * 0.03) * Math.sin(u * Math.PI * 0.65);
      const y = (shoulder.y + 0.044 + u * 0.01) * (1 - t) + (chest.y + 0.012 + u * 0.01 + (u > 0.4 ? 0.032 * t : 0)) * t;
      const z = (0.046 * (1 - u) - 0.024 * u) * (1 - t) + (0.078 * (1 - u) - 0.03 * u) * t;
      return [x, y, z];
    }),
  );
  k.add(sheet([...collarRows].reverse(), 0.006), PALE);
  k.add(sweep(collarRows[collarRows.length - 1]!.map((at) => ({ at, w: 0.0038 })), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.85 });

  // Sculpted leather belt with open engraved gold buckle, arcane crystal & scroll case on left hip.
  k.add(lathe([[1.0, -0.015 * u], [1.06, -0.009 * u], [1.06, 0.009 * u], [1.0, 0.015 * u]], 56, { square: 2.3, ends: ["open", "open"] }), DARK_LEATHER, { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.05] });
  for (const [bw, bh, bx, by] of [[0.032, 0.0055, 0, 0.014], [0.032, 0.0055, 0, -0.014], [0.0055, 0.028, 0.014, 0], [0.0055, 0.028, -0.014, 0]] as const) {
    k.add(shape.box(bw, bh, 0.008), GOLD, { x: bx, y: waist.y + by, z: waist.h * 1.11, s: u, shine: 0.85 });
  }
  k.add(shape.gem(0.007 * u), SPELL, { y: waist.y, z: waist.h * 1.14, s: [0.8, 1.1, 0.55], glow: true });
  // Brass-capped leather scroll case at left hip with parchment roll & belt strap.
  k.group({ x: waist.w * 1.12, y: waist.y - 0.032, z: 0.025, rx: 0.4, rz: -0.22, s: u }, () => {
    k.add(shape.cylinder(0.013, 0.013, 0.078, 32), LEATHER);
    for (const sy of [-0.038, 0.032]) k.add(shape.cylinder(0.015, 0.015, 0.01, 32), GOLD, { y: sy, shine: 0.85 });
    k.add(shape.cylinder(0.009, 0.009, 0.016, 28), 0xf1e6cc, { y: 0.043 });
    k.add(shape.box(0.006, 0.028, 0.016), DARK_LEATHER, { x: -0.012, y: 0.022 });
  });
}

function buildCloak(k: Kit, m: Measures, banner: number): void {
  const y0 = m.shoulder.y + 0.026 * m.unit;
  const z0 = m.chest.h * 1.12;
  const end = 0.075;
  const top = m.shoulder.x * 1.12;
  const hem = m.shoulder.x * 1.55;
  const back = 0.1;
  const wrap: readonly [number, number] = [m.chest.h * 0.95, m.chest.h * 0.95 + 0.035];
  const folds = 7;
  const depth = 0.017;
  const from = 0.08;
  const edge = 0.075;
  const long = y0 - end;

  const at = (a: number, t: number, fold: number): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const behind = z0 + back * t ** 1.6 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [
      a * w + 0.032 * (1 - Math.abs(a)) + 0.02 * t,
      y0 - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022,
      -behind + a * a * (wrap[0] + (wrap[1] - wrap[0]) * t) + fold - 0.02,
    ];
  };

  k.part("tail", [0, y0, -z0], () =>
    k.soft(
      (_x, y) => Math.max(0, (y0 - y) / (y0 - end)) ** 1.3,
      () => {
        const cols = folds * 24;
        const down = Array.from({ length: 36 }, (_, i) => i / 35);
        const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * folds) * depth * ease((t - from) / 0.55);
        const across = (i: number): number => (i / cols) * 2 - 1;
        const rows = down.map((t) => Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t))));
        k.add(
          sheet(rows, 0),
          byCell(cols, (j, i) => (j >= down.length - 3 || i <= 1 || i >= cols - 2 ? GOLD : j === down.length - 4 ? PALE : banner)),
        );
        const liningDown = Array.from({ length: 18 }, (_, i) => (1 - edge) * (1 - i / 17));
        k.add(
          sheet(liningDown.map((t) => Array.from({ length: 29 }, (_, i) => at((i / 14) - 1, t, depth * ease((t - from) / 0.55) + 0.007))), 0),
          TEAL,
        );

        // Multi-layered 3D arcane star crest on the central fold (pale star + inner gold star + glowing crystal).
        const down0 = 0.42;
        const size = 0.075;
        const reach = (size * 1.15) / long;
        const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
        k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.007, ry: Math.PI }, () =>
          k.group({ rx: Math.atan2(p[2] - q[2], p[1] - q[1]) * -1, s: size }, () => {
            for (const o of CREST.star) k.add(plate(o, 0.1, 0.018), PALE, { shine: 0.65 });
            for (const o of CREST.star) k.add(plate(o, 0.14, 0.012), GOLD, { s: 0.54, z: 0.04, shine: 0.85 });
            k.add(shape.gem(0.18), SPELL, { z: 0.12, glow: true });
          }),
        );
      },
    ),
  );
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  buildCloak(k, m, banner);

  // Draped owner-coloured cloak wrap over left shoulder + ornate gold brooch with arcane gem.
  k.add(
    sweep(
      smooth(
        [
          { at: [0.088, m.shoulder.y - 0.018, 0.05], w: 0.034, h: 0.018 },
          { at: [0.118, m.shoulder.y + 0.012, 0.034], w: 0.05, h: 0.026 },
          { at: [0.118, m.shoulder.y + 0.026, -0.024], w: 0.055, h: 0.024 },
          { at: [0.09, m.shoulder.y + 0.018, -0.074], w: 0.045, h: 0.016 },
        ],
        28,
      ),
      { sides: 38, ends: [0.01, 0.01] },
    ),
    banner,
  );
  k.add(lathe([[0.019, 0], [0.016, 0.01], [0.005, 0.015]], 36, { ends: ["open", 0.002] }), GOLD, { x: 0.074, y: m.shoulder.y - 0.02, z: m.chest.h * 1.08, rx: HALF, shine: 0.85 });
  k.add(shape.gem(0.008), SPELL, { x: 0.074, y: m.shoulder.y - 0.02, z: m.chest.h * 1.08 + 0.016, glow: true });

  // Three overlapping steel pauldron lames on the right shoulder with fluted ridge, gold trim on all lames, and rivets.
  k.group({ x: -m.shoulder.x * 1.08, y: m.shoulder.y + 0.014, rz: 0.42 }, () => {
    for (let i = 2; i >= 0; i--) {
      const rW = 0.064 - i * 0.004;
      const rH = 0.068 - i * 0.005;
      k.add(
        sweep(
          smooth([
            { at: [-i * 0.004, -0.024 - i * 0.026, 0], w: rW, h: rH },
            { at: [-i * 0.004, 0 - i * 0.022, 0], w: rW - 0.003, h: rH - 0.003 },
            { at: [-i * 0.004, 0.028 - i * 0.022, 0], w: 0.04, h: 0.043 },
          ], 12),
          { sides: 54, ends: ["open", 0.012] },
        ),
        (_x, py) => (py < -0.02 - i * 0.026 ? GOLD : i % 2 ? shade(PLATE, 0.86) : PLATE),
        { shine: 0.95, crisp: true },
      );
      for (let r = 0; r < 6; r++) {
        const a = ((r / 5) * 2 - 1) * 1.1;
        k.add(new SphereGeometry(0.0034, 12, 8), GOLD, { x: -i * 0.004 - Math.cos(a) * rW * 0.96, y: -0.016 - i * 0.024, z: Math.sin(a) * rH * 0.96, shine: 0.85 });
      }
    }
    k.add(sweep([{ at: [0, -0.029, 0], w: 0.067, h: 0.071 }, { at: [0, -0.018, 0], w: 0.068, h: 0.072 }], { sides: 54, ends: ["open", "open"] }), GOLD, { shine: 0.85 });
    k.add(new SphereGeometry(0.0085, 18, 12), GOLD, { y: 0.04, shine: 0.85 });
  });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3, side: 1 | -1): void {
  const u = m.unit;
  if (side > 0) {
    // Wide flowing teal mage sleeve with pale-blue silk lining & gold embroidered cuff piping.
    const way: V3 = [at[0] - from[0], at[1] - from[1], at[2] - from[2]];
    const long = Math.hypot(...way);
    const [tx, ty, tz] = way.map((v) => v / long) as unknown as V3;
    const flat = Math.hypot(tx, tz) || 1;
    const [sx, sz] = [tz / flat, -tx / flat];
    const up: V3 = [ty * sz, tz * sx - tx * sz, -ty * sx];
    const sides = 72;
    const ring = (t: number, w: number, hang: number): V3[] =>
      Array.from({ length: sides + 1 }, (_, i): V3 => {
        const a = -Math.PI / 2 + (i / sides) * TAU;
        const under = Math.max(0, -Math.sin(a)) * hang;
        const fold = 1 + 0.06 * Math.sin(a * 6) * hang;
        const [x, y] = [Math.cos(a) * w * (1 - 0.35 * hang - 0.3 * under) * fold, Math.sin(a) * w * fold];
        const along = t * long - under * 0.075 * u * 0.35;
        return [
          from[0] + tx * along + sx * x + up[0] * y,
          from[1] + ty * along + up[1] * y - under ** 1.3 * 0.075 * u,
          from[2] + tz * along + sz * x + up[2] * y,
        ];
      });
    const sleeveRows = Array.from({ length: 12 }, (_, r) => {
      const t = -0.12 + (r / 11) * 0.92;
      const uT = r / 11;
      return ring(t, (0.033 + uT * 0.033) * u, uT ** 1.15);
    });
    const rim = sleeveRows[sleeveRows.length - 1]!;
    k.add(sheet(sleeveRows, 0), TEAL);
    k.add(sheet([rim, ring(0.65, 0.045 * u, 0.75), ring(0.5, 0.026 * u, 0.5)], 0), shade(PALE, 0.72));
    k.add(sweep(rim.map((p): Ring => ({ at: p, w: 0.0055 * u })), { sides: 14, ends: ["open", "open"], side: [tx, ty, tz] }), PALE, { shine: 0.3 });
    k.add(sweep(ring(0.75, 0.064 * u, 0.94).map((p): Ring => ({ at: p, w: 0.0028 * u })), { sides: 12, ends: ["open", "open"], side: [tx, ty, tz] }), GOLD, { shine: 0.8 });

    // Open spellcasting hand with 4 tapered arched fingers & thumb.
    k.group({ x: at[0], y: at[1], z: at[2], s: 0.03 * u, rx: -0.35 }, () => {
      k.add(sweep(smooth([{ at: [0, -0.1, -0.7], w: 0.55, h: 0.45 }, { at: [0, -0.1, 0], w: 0.85, h: 0.42 }, { at: [0, 0, 0.55], w: 0.8, h: 0.34 }], 12), { sides: 26, ends: [0.2, 0.15] }), SKIN);
      for (let i = 0; i < 4; i++) {
        k.add(
          sweep(
            smooth(
              [
                { at: [(i - 1.5) * 0.42, 0, 0.5], w: 0.21 },
                { at: [(i - 1.5) * 0.5, 0.14, 1.12], w: 0.19 },
                { at: [(i - 1.5) * 0.52, 0.48, 1.54], w: 0.12 },
              ],
              18,
            ),
            { sides: 18, ends: ["open", 0.08], side: [1, 0, 0] },
          ),
          SKIN,
        );
      }
      k.add(
        sweep(
          smooth(
            [
              { at: [0.65, 0, -0.1], w: 0.24 },
              { at: [1.15, 0.22, 0.25], w: 0.21 },
              { at: [1.25, 0.62, 0.45], w: 0.13 },
            ],
            18,
          ),
          { sides: 18, ends: ["open", 0.09], side: [0, 1, 0] },
        ),
        SKIN,
      );
    });
    return;
  }

  // Right arm: sculpted steel vambrace with gold rim & winged elbow couter, plus articulated steel gauntlet.
  k.add(
    sweep(
      smooth([
        { at: mix(from, at, 0.05), w: 0.034 * m.arm },
        { at: mix(from, at, 0.3), w: 0.041 * m.arm },
        { at: mix(from, at, 0.74), w: 0.031 * m.arm },
        { at: mix(from, at, 0.8), w: 0.039 * m.arm },
      ], 24),
      { sides: 46, ends: ["open", 0] },
    ),
    PLATE,
    { shine: 0.95 },
  );
  k.add(sweep([{ at: mix(from, at, 0.24), w: 0.043 * m.arm }, { at: mix(from, at, 0.32), w: 0.0435 * m.arm }], { sides: 46, ends: [0, 0] }), GOLD, { shine: 0.85 });
  k.add(sweep([{ at: mix(from, at, 0.75), w: 0.0395 * m.arm }, { at: mix(from, at, 0.81), w: 0.0405 * m.arm }], { sides: 42, ends: [0, 0] }), GOLD, { shine: 0.85 });
  k.add(new SphereGeometry(0.038 * m.arm, 26, 18), PLATE, { x: from[0], y: from[1], z: from[2], shine: 0.95 });
  k.add(new TorusGeometry(0.036 * m.arm, 0.0038 * m.arm, 14, 32), GOLD, { x: from[0], y: from[1], z: from[2], ry: HALF, shine: 0.85 });

  const size = 0.032 * u;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 24, 18), shade(PLATE, 0.85), { x: c * 0.28, z: d * 0.28, s: [1, 1.04, 0.96], shine: 0.92 });
    k.add(shape.box(0.55, 1.1, 0.45), PLATE, { x: -c * 0.35, z: -d * 0.35, ry: wrist, shine: 0.95 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = Array.from({ length: 12 }, (_, idx): Ring => {
        const t = idx / 11;
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.22) * (1 + 0.16 * Math.cos(t * 20)) };
      });
      k.add(sweep(pts, { sides: 16, ends: ["open", w * 0.45], side: [0, 1, 0] }), PLATE, { shine: 0.92 });
    };
    [-0.65, -0.22, 0.22, 0.62].forEach((y, i) => finger(y, 0.68, 3.8 - Math.abs(i - 1.5) * 0.14, 0.86, 0.23));
    finger(0.55, -0.35, -2.0, 0.92, 0.24, 0.15);
  });
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const steel = x < 0;
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.014, z], w: 0.03 * m.leg },
          { at: mix(ankle, knee, steel ? 0.55 : 0.25), w: (steel ? 0.0365 : 0.032) * m.leg },
          { at: mix(ankle, knee, steel ? 0.98 : 0.4), w: (steel ? 0.0365 : 0.03) * m.leg },
        ],
        24,
      ),
      { sides: 46, ends: ["open", 0.01] },
    ),
    steel ? PLATE : LEATHER,
    { shine: steel ? 0.95 : 0 },
  );
  if (steel) {
    const midShin = mix(ankle, knee, 0.55);
    k.add(
      sweep(
        smooth([
          { at: [x, y + 0.005, z + 0.032 * m.leg], w: 0.0045 },
          { at: [midShin[0], midShin[1], midShin[2] + 0.038 * m.leg], w: 0.005 },
          { at: [knee[0], knee[1] - 0.01, knee[2] + 0.038 * m.leg], w: 0.0045 },
        ], 12),
        { sides: 14, ends: [0.002, 0.002] },
      ),
      GOLD,
      { shine: 0.85 },
    );
    k.add(sweep(smooth([{ at: [0, -0.012, 0], w: 0.035 }, { at: [0, 0.008, 0], w: 0.032 }, { at: [0, 0.028, 0], w: 0.018 }], 12), { sides: 34, ends: ["open", 0.007] }), GOLD, { x: knee[0], y: knee[1], z: knee[2] + 0.028, rx: HALF, shine: 0.85 });
    k.add(shape.cylinder(0.013, 0.013, 0.006, 28), GOLD, { x: knee[0] - 0.036, y: knee[1], z: knee[2] + 0.01, rz: HALF, shine: 0.85 });
  }
  k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
    const shoe = smooth(
      [
        { at: [0, 0.024, -0.034], w: 0.025, h: 0.023 },
        { at: [0, 0.028, 0.004], w: 0.032, h: 0.028 },
        { at: [0, 0.019, 0.045], w: 0.031, h: 0.019 },
        { at: [0, 0.013, 0.072], w: 0.018, h: 0.012 },
      ],
      26,
    );
    k.add(
      sweep(shoe, { sides: 40, ends: [0.008, 0.008], square: 2.6 }),
      steel ? (_px, _py, pz) => (pz > 0.012 && Math.round(pz * 160) % 2 ? PLATE : shade(PLATE, 0.84)) : shade(LEATHER, 0.88),
      { shine: steel ? 0.92 : 0, crisp: steel },
    );
  });
}

function buildLegGear(k: Kit, f: Fit, side: 1 | -1): void {
  const { m, banner } = f;
  if (side > 0) {
    gown(k, f, 1, {
      wide: 1.75,
      deep: 1.7,
      cols: 84,
      fold: 0.11,
      colour: (t, a) => (t > 0.94 ? PALE : t > 0.89 ? GOLD : a < 0.36 ? PALE : TEAL),
    });
    return;
  }

  // Right leg: 3 riveted & gold-trimmed steel tasset lames + long banner battle flap.
  const { waist } = m;
  k.soft(
    (_x, y) => Math.min(1, Math.max(0, (waist.y - y) / 0.1)) * 0.9,
    () => {
      for (let i = 2; i >= 0; i--) {
        const row = (t: number): V3[] =>
          Array.from({ length: 21 }, (_, c) => -0.15 + (c / 20) * 2.0).map((a): V3 => [
            -Math.sin(a) * waist.w * (1.1 + t * 0.32 - i * 0.02),
            waist.y - 0.006 - t * 0.115 * m.unit,
            Math.cos(a) * waist.h * (1.14 + t * 0.42 - i * 0.02),
          ]);
        const lameRows = [0, 0.25, 0.5, 0.75, 1].map((u) => row(0.3 * i + u * 0.42));
        k.add(sheet(lameRows, 0.007), i % 2 ? shade(PLATE, 0.86) : PLATE, { shine: 0.95 });
        k.add(sweep(lameRows[lameRows.length - 1]!.map((at) => ({ at, w: 0.0032 })), { sides: 12, ends: [0.001, 0.001], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
        for (const rIdx of [3, 10, 17]) {
          const rp = lameRows[0]![rIdx]!;
          k.add(new SphereGeometry(0.0032, 12, 8), GOLD, { x: rp[0] - 0.003, y: rp[1] - 0.008, z: rp[2] + 0.003, shine: 0.85 });
        }
      }
      const flap = (t: number): V3[] =>
        Array.from({ length: 13 }, (_, c) => c / 12).map((a): V3 => [-0.03 + a * 0.052, waist.y - t * 0.215 * m.unit, waist.h * (1.2 + t * 0.72) + (Math.abs(a - 0.5) < 0.15 ? 0.008 : 0)]);
      k.add(sheet(Array.from({ length: 16 }, (_, r) => 1 - r / 15).map(flap), 0.0055), (_x, y) => (y < waist.y - 0.19 * m.unit ? GOLD : banner), { crisp: true });
    },
  );
}

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.24, rz: 0.24, ry: -0.35 }, () => {
    const bladeRings: Ring[] = [
      { at: [0, 0.045, 0], w: 0.0235, h: 0.0085 },
      { at: [0, 0.18, 0], w: 0.0215, h: 0.0078 },
      { at: [0, 0.3, 0], w: 0.0195, h: 0.007 },
      { at: [0, 0.35, 0], w: 0.011, h: 0.005 },
      { at: [0, 0.388, 0], w: 0.002, h: 0.002 },
    ];
    const blade = sweep(bladeRings, { sides: 8, ends: ["open", 0.001] });
    const bp = blade.getAttribute("position");
    for (let j = 0; j < bladeRings.length - 1; j++) {
      if (j > 2) continue;
      for (const idx of [2, 6]) {
        const kIdx = j * 8 + idx;
        bp.setZ(kIdx, bp.getZ(kIdx) * 0.52);
      }
      for (const idx of [1, 3, 5, 7]) {
        const kIdx = j * 8 + idx;
        bp.setX(kIdx, bp.getX(kIdx) * 0.65);
        bp.setZ(kIdx, bp.getZ(kIdx) * 1.15);
      }
    }
    blade.computeVertexNormals();
    k.add(blade, (x) => (Math.abs(x) < 0.006 ? 0x9aa6b4 : 0xd4dee6), { facet: true, shine: 0.95 });
    for (const y of [0.095, 0.145, 0.195, 0.245]) {
      k.add(shape.gem(0.0115), SPELL, { y, s: [0.8, 1.6, 1.25], glow: true });
    }
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.074, 0.068, 0], w: 0.008 },
            { at: [-0.04, 0.042, 0], w: 0.0105 },
            { at: [0, 0.036, 0], w: 0.0135 },
            { at: [0.04, 0.042, 0], w: 0.0105 },
            { at: [0.074, 0.068, 0], w: 0.008 },
          ],
          32,
        ),
        { sides: 24, ends: [0.004, 0.004], side: [0, 1, 0] },
      ),
      GOLD,
      { shine: 0.85 },
    );
    k.add(shape.gem(0.007), SPELL, { y: 0.038, z: 0.012, glow: true });
    k.add(lathe(Array.from({ length: 17 }, (_, i) => [i % 2 ? 0.0135 : 0.011, -0.05 + i * 0.00525] as const), 34, { ends: ["open", "open"] }), DARK_LEATHER);
    k.add(lathe([[0.01, -0.072], [0.019, -0.06], [0.018, -0.052], [0.01, -0.048]], 34, { ends: [0.004, "open"] }), GOLD, { shine: 0.85 });
    k.add(shape.gem(0.008), SPELL, { y: -0.074, glow: true });
  });
}

function buildSpell(k: Kit): void {
  k.part("spark", [0.004, 0.066, 0.02], () =>
    k.group({ x: 0.004, y: 0.066, z: 0.02 }, () => {
      k.add(shape.rock(0.034, 3), SPELL, { glow: true });
      k.add(shape.rock(0.02, 2), 0xffffff, { glow: true });
      for (const rz of [-0.4, 0.4, 1.1]) {
        k.add(
          sheet(
            [0, 0.25, 0.5, 0.75, 1].map((v) =>
              Array.from({ length: 49 }, (_, i): V3 => {
                const a = (i / 48) * 4.6;
                return [Math.cos(a) * (0.056 - v * 0.006), Math.sin(a) * 0.02 + v * 0.008, Math.sin(a) * (0.052 - v * 0.005)];
              }),
            ),
            0.002,
          ),
          0xd8f6ff,
          { glow: true, rz },
        );
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU;
        k.add(shape.gem(0.0055), 0xffffff, { x: Math.cos(a) * 0.048, y: (i % 2 ? 1 : -1) * 0.022, z: Math.sin(a) * 0.048, glow: true });
      }
    }),
  );
}

function buildZephyr(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], hands.L, M.upper, M.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], twist);
  const fit: Fit = {
    m: M,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: TEAL, sleeve: TEAL, cuff: STEEL, legs: DARK_STEEL, boots: LEATHER, belt: DARK_LEATHER },
    skin: SKIN,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };

  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      if (side < 0) {
        const thighRings = smooth(
          [
            { at: lerp(hip, mid, 0.1), w: 0.036 * M.leg },
            { at: lerp(hip, mid, 0.45), w: 0.038 * M.leg },
            { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
          ],
          24,
        );
        k.add(sweep(thighRings, { sides: 44, ends: ["open", 0.015 * M.leg] }), (_x, y) => (Math.round(y * 190) % 2 ? MAIL : DARK_STEEL), { crisp: true });
      }
      buildLegGear(k, fit, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, M, end, mid));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit);
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              if (side > 0) {
                const sleeveRings = smooth([up(-0.16, 0.029), up(0.2, 0.0385), up(0.86, 0.03), down(0.14, 0.033), down(0.88, 0.054)], 52);
                k.add(sweep(sleeveRings, { sides: 64, ends: [0.014 * M.arm, -0.03 * M.arm] }), TEAL);
              } else {
                const armRings = smooth([up(-0.16, 0.029), up(0.22, 0.0385), up(0.86, 0.03), down(0.24, 0.03)], 44);
                k.add(sweep(armRings, { sides: 58, ends: [0.014 * M.arm, "open"] }), TEAL);
              }
            });
            buildHand(k, M, end, mid, side);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, () => {
        k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -twist, s: M.unit }, () => buildSpell(k));
      });
    });
  });
}

export const zephyr: Finished = {
  gait: finished("zephyr")!.gait,
  build: (k, banner) => buildZephyr(k, banner),
};
