// High-detail Beastborn race body (docs/art/high-detail.md): sculpted goat-headed skull with arched pale muzzle,
// ridged swept horns, amber eyes and combed beard, shaggy shoulder mane with pelt locks, folded tunic with leather
// hem, horn-buckled belt with pouch, clawed hands with wrist wraps, and hocked legs with fur tufts and cloven hooves.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { BEASTBORN } from "../figures/beastborn";
import { inHead, mix, ragged } from "../figures/body";
import { pelt, tone } from "../figures/pelt";
import { both, type Dress, type EquipmentSet, type Measures, type Race, shade, soldier, withLeg } from "../figures/soldier";

export const limit = 6500;

/** A body on its own: bare hands and head, plain clothes (copied from map3d/catalogue.ts). */
const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

const TAU = Math.PI * 2;
const HIDE = 0xba8559;
const HIDE_DARK = 0x91623d;
const MANE = 0x7d5640;
const MANE_DARK = 0x5c3e2c;
const MANE_LIGHT = 0x9c7157;
const MUZZLE = 0xd3ad84;
const HORN = 0xf4e9cc;
const HORN_RING = 0xcbb996;
const HOOF = 0x4a3a32;
const LEATHER = 0x8a5a38;
const DARK_LEATHER = 0x5d3f2a;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Rings of mail: light and dark links in turn, for sets that give mail sleeves. */
const links = (colour: number, cell = 0.006, round = 22): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.88 : 1.05);

/** Paint by ring row of a `sweep` of `sides` sides (6 vertices per quad cell, caps come last). */
function byRing(sides: number, of: (ring: number) => number): Paint {
  let n = 0;
  return () => {
    const cell = Math.floor(n++ / 6);
    return of(Math.floor(cell / sides));
  };
}

/** Splits a symmetric skirt geometry (with vertices along x = 0) into left (+x) and right (-x) halves. */
function halves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1): BufferGeometry => {
    const [points, normals]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        points.push(p.getX(j), p.getY(j), p.getZ(j));
        normals.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    return new BufferGeometry()
      .setAttribute("position", new BufferAttribute(new Float32Array(points), 3))
      .setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  };
  return [half(1), half(-1)];
}

/** Presses natural cloth folds into a skirt sweep. */
function folds(g: BufferGeometry, count: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * count + Math.sin(a * 2) * 0.5) - 0.3);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

function buildHead(k: Kit, m: Measures, covered: "none" | "hair" | "helmet"): void {
  inHead(k, m, () => {
    const rich = covered !== "helmet";
    const n = covered === "helmet" ? 10 : 14;

    // Sculpted caprine cranium with strong brow and tapered jaw.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.068, -0.004], w: 0.036, h: 0.036 },
            { at: [0, -0.03, 0], w: 0.055, h: 0.057 },
            { at: [0, 0.02, 0], w: 0.062, h: 0.063 },
            { at: [0, 0.056, -0.002], w: 0.047, h: 0.05 },
          ],
          rich ? 7 : 5,
        ),
        { sides: n, ends: [0.004, 0.012] },
      ),
      (_x, y, z) => (y < -0.045 || z < -0.035 ? HIDE_DARK : HIDE),
    );
    if (rich) {
      k.add(
        sweep(
          [
            { at: [0, -0.126, -0.012], w: 0.044, h: 0.04 },
            { at: [0, -0.05, -0.004], w: 0.039, h: 0.036 },
          ],
          { sides: 10, ends: ["open", "open"] },
        ),
        HIDE_DARK,
      );
    }

    // Long arched goat muzzle blending smoothly into the pale nose/lips.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.008, 0.032], w: 0.046, h: 0.043 },
            { at: [0, -0.022, 0.064], w: 0.036, h: 0.034 },
            { at: [0, -0.033, 0.094], w: 0.031, h: 0.029 },
            { at: [0, -0.044, 0.124], w: 0.027, h: 0.024 },
          ],
          7,
        ),
        { sides: 12, ends: ["open", 0.008], square: 2.3 },
      ),
      (_x, y, z) => tone(HIDE, MUZZLE, Math.max((z - 0.085) * 28, (-0.046 - y) * 25)),
    );

    // Sculpted dark snout tip, nostrils, philtrum groove, and lower jaw/mouth crease.
    k.add(
      sweep(
        [
          { at: [0, -0.031, 0.123], w: 0.017, h: 0.008 },
          { at: [0, -0.038, 0.132], w: 0.015, h: 0.007 },
        ],
        { sides: 8, ends: [0.003, 0.003], square: 2.4 },
      ),
      0x3a2620,
    );
    k.add(shape.box(0.004, 0.016, 0.008), 0x2b1b17, { y: -0.046, z: 0.128, rx: -0.25 });
    k.add(
      sweep(
        [-0.018, -0.008, 0, 0.008, 0.018].map((x) => ({
          at: [x, -0.056 + Math.abs(x) * 0.16, 0.118 - Math.abs(x) * 0.3] as V3,
          w: 0.0024,
        })),
        { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      0x3a2620,
    );

    // Combed shaggy goat beard with lock furrows and a brass beard ring.
    const beard = sweep(
      smooth(
        [
          { at: [0, -0.134, 0.09], w: 0.004, h: 0.004 },
          { at: [0, -0.102, 0.095], w: 0.016, h: 0.014 },
          { at: [0, -0.074, 0.096], w: 0.021, h: 0.018 },
          { at: [0, -0.054, 0.096], w: 0.019, h: 0.016 },
        ],
        6,
      ),
      { sides: 10, ends: [0.004, "open"] },
    );
    const bp = beard.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < bp.count; i++) {
      const f = i % 10 % 2 ? 0.86 : 1.08;
      bp.setX(i, bp.getX(i) * f);
    }
    beard.computeVertexNormals();
    k.add(beard, (x, y) => (Math.abs(x) < 0.006 ? MANE_DARK : y < -0.105 ? MANE_LIGHT : MANE));
    k.add(lathe([[0.0155, -0.005], [0.0175, 0], [0.0155, 0.005]], 10, { ends: [0, 0] }), 0xc08a3e, {
      y: -0.098,
      z: 0.095,
      shine: 0.75,
    });

    // Dorsal mane crest running from between the horns down the back of the neck (when no helmet/hood hides it).
    if (covered === "none") {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.125, -0.048], w: 0.028, h: 0.024 },
              { at: [0, -0.048, -0.052], w: 0.03, h: 0.028 },
              { at: [0, 0.022, -0.046], w: 0.026, h: 0.024 },
              { at: [0, 0.064, -0.018], w: 0.018, h: 0.018 },
            ],
            6,
          ),
          { sides: 8, ends: [0.006, 0.006] },
        ),
        (_x, y) => (y > 0.02 ? MANE_LIGHT : MANE),
      );
    }

    both((s) => {
      // Dark eye socket & upper brow ridge giving a fierce beastborn scowl.
      k.add(new SphereGeometry(0.016, 7, 5), 0x3b261c, { x: s * 0.038, y: 0.004, z: 0.05, s: [0.7, 1.0, 0.9] });
      // Large amber-gold eye with horizontal/slit goat pupil and highlight.
      k.add(new SphereGeometry(0.013, 8, 6), 0xf0b23a, { x: s * 0.041, y: 0.004, z: 0.052, s: [0.85, 1.15, 0.85] });
      k.add(shape.box(0.006, 0.019, 0.012), 0x1f1613, { x: s * 0.046, y: 0.003, z: 0.058, ry: s * 0.5 });
      k.add(shape.gem(0.003), 0xffffff, { x: s * 0.046, y: 0.009, z: 0.055 });
      // Heavy brow ridge sweeping above the eye.
      k.add(
        sweep(
          [
            { at: [s * 0.018, 0.018, 0.06], w: 0.007, h: 0.006 },
            { at: [s * 0.04, 0.022, 0.05], w: 0.008, h: 0.006 },
            { at: [s * 0.052, 0.014, 0.03], w: 0.005, h: 0.005 },
          ],
          { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        HIDE_DARK,
      );

      // Sculpted drooping caprine ear with dark inner groove.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.05, 0.006, -0.012], w: 0.02, h: 0.011 },
              { at: [s * 0.098, 0.002, -0.022], w: 0.022, h: 0.009 },
              { at: [s * 0.142, -0.028, -0.026], w: 0.004, h: 0.003 },
            ],
            6,
          ),
          { sides: 8, ends: ["open", 0.002], side: [0, 1, 0] },
        ),
        (_x, y, z) => (y < -0.002 && z > -0.02 ? MUZZLE : HIDE_DARK),
      );

      // Ridged swept goat horns: 15-ring curve with crisp annular keratin bands and dark tips.
      const hornRings = smooth(
        [
          { at: [s * 0.032, 0.04, 0.016], w: 0.028 },
          { at: [s * 0.062, 0.098, 0.004], w: 0.025 },
          { at: [s * 0.108, 0.146, -0.026], w: 0.019 },
          { at: [s * 0.148, 0.182, -0.078], w: 0.002 },
        ],
        15,
      ).map((r, i, all) => {
        if (i === 0 || i === all.length - 1) return r;
        const ridge = i % 2 ? 1.075 : 0.925;
        return { ...r, w: r.w * ridge, h: r.w * ridge };
      });
      k.add(
        sweep(hornRings, { sides: 10, ends: ["open", 0.002] }),
        byRing(10, (row) => (row >= 12 ? HOOF : row >= 10 ? 0x877662 : row % 2 ? HORN_RING : HORN)),
        { shine: 0.35 },
      );
    });
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress, mounted: boolean): void {
  const { waist, chest, shoulder, unit, lean = 0 } = m;
  const hem = mounted ? waist.y - 0.045 * unit : waist.y - 0.086 * unit;
  const edge = 0.015 * unit;
  const sides = 20;
  const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
  const hips: Ring = { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.16, h: waist.h * 1.16 };

  // Smooth upper tunic in the owner's colour with subtle waist folds.
  const upper: Ring[] = smooth(
    [
      ...(mounted ? [hips] : []),
      middle,
      { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
      { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
      { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: 0.04 * unit, h: 0.036 * unit },
    ],
    7,
  );
  k.add(
    folds(sweep(upper, { sides, ends: ["open", "open"], square: 2.3 }), 5, (y) => 0.018 * Math.max(0, 1 - Math.abs(y - waist.y - 0.03) / 0.04)),
    dress.tunic,
  );

  // Leather-trimmed V-placket showing beastborn hide and rawhide lacing at the throat.
  const collarY = shoulder.y + 0.02 * unit;
  const notchY = chest.y + 0.006 * unit;
  const chestZ = chest.h * 0.98 + lean;
  k.add(
    sheet(
      [
        [
          [-0.022 * unit, collarY, chest.h * 0.65 + lean],
          [0, collarY - 0.004 * unit, chest.h * 0.72 + lean],
          [0.022 * unit, collarY, chest.h * 0.65 + lean],
        ],
        [
          [-0.016 * unit, (collarY + notchY) * 0.5, chestZ * 0.93],
          [0, (collarY + notchY) * 0.5, chestZ * 0.97],
          [0.016 * unit, (collarY + notchY) * 0.5, chestZ * 0.93],
        ],
        [
          [-0.006 * unit, notchY, chestZ * 1.03],
          [0, notchY - 0.005 * unit, chestZ * 1.05],
          [0.006 * unit, notchY, chestZ * 1.03],
        ],
      ],
      0.004,
    ),
    HIDE,
  );
  both((s) =>
    k.add(
      sweep(
        [
          { at: [s * 0.024 * unit, collarY, chest.h * 0.66 + lean], w: 0.005 * unit, h: 0.004 * unit },
          { at: [s * 0.016 * unit, (collarY + notchY) * 0.5, chestZ * 0.95], w: 0.0045 * unit, h: 0.004 * unit },
          { at: [0, notchY - 0.005 * unit, chestZ * 1.05], w: 0.005 * unit, h: 0.004 * unit },
        ],
        { sides: 5, ends: [0.002, 0.002], side: [0, 0, 1] },
      ),
      DARK_LEATHER,
    ),
  );
  for (let i = 0; i < 3; i++) {
    const t = (i + 0.5) / 3;
    k.add(shape.box(0.024 * unit * (0.45 + t * 0.55), 0.0035 * unit, 0.006 * unit), HORN, {
      y: notchY + t * (collarY - notchY) * 0.72,
      z: chestZ * (1.03 - t * 0.14),
      rz: i % 2 ? 0.24 : -0.24,
    });
  }

  // Folded skirt / kilt split onto left and right legs, with ragged stitched leather hem.
  if (!mounted) {
    const flare = 1.5;
    const torn = 0.018 * unit;
    const trimmed = hem + edge * 0.6 + torn * 0.7;
    const g = folds(
      sweep(
        smooth(
          [
            { at: [0, hem, 0], w: waist.w * flare, h: waist.h * (flare + 0.05) },
            { at: [0, hem + edge + torn, 0], w: waist.w * (flare - 0.03), h: waist.h * (flare + 0.01) },
            { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
            { ...middle, at: [0, waist.y - 0.012 * unit, 0] },
          ],
          7,
        ),
        { sides, ends: ["open", "open"], square: 2.3, turn: 0 },
      ),
      6,
      (y) => 0.1 * Math.min(1, Math.max(0, (waist.y - 0.012 * unit - y) / (waist.y - hem))),
    );
    ragged(g, sides, torn);
    halves(g).forEach((half, right) =>
      k.follow(right ? "legR" : "legL", withLeg(m), () =>
        k.add(
          half,
          (_x, y) => (y < trimmed ? (y < hem + torn * 0.45 ? DARK_LEATHER : LEATHER) : dress.tunic),
          { crisp: true },
        ),
      ),
    );
  }

  // Thick leather belt with brass studs, carved horn buckle, hanging tongue, and leather pouch.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(
    lathe(
      [
        [0.98, -0.015 * unit],
        [1.07, -0.012 * unit],
        [1.07, 0.012 * unit],
        [0.98, 0.015 * unit],
      ],
      20,
      { square: 2.3, ends: ["open", "open"] },
    ),
    (_x, y) => (Math.abs(y) > 0.01 * unit ? DARK_LEATHER : dress.belt),
    { y: waist.y, s },
  );
  const front = waist.h * 1.13;
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
    const [rx, rz] = [c * f * s[0] * 1.075, d * f * s[2] * 1.075];
    if (rz < front * 0.8 || Math.abs(rx) > 0.025) {
      k.add(new SphereGeometry(0.0038, 6, 4), HORN, { x: rx, y: waist.y, z: rz, shine: 0.35 });
    }
  }
  if (!mounted) {
    // Open-frame carved horn buckle.
    for (const [w, h, x, y] of [
      [0.036, 0.006, 0, 0.016],
      [0.036, 0.006, 0, -0.016],
      [0.006, 0.032, 0.016, 0],
      [0.006, 0.032, -0.016, 0],
      [0.018, 0.004, 0.006, 0],
    ] as const) {
      k.add(shape.box(w, h, 0.0075), HORN, { x: x * unit, y: waist.y + y * unit, z: front, s: [unit, unit, 1], shine: 0.3 });
    }
  }
  k.add(
    sheet(
      [
        [
          [0.022, waist.y + 0.004, front - 0.004],
          [0.036, waist.y + 0.004, front - 0.006],
        ],
        [
          [0.026, waist.y - 0.03, front + 0.005],
          [0.039, waist.y - 0.03, front + 0.002],
        ],
        [
          [0.03, waist.y - 0.06, front + 0.013],
          [0.04, waist.y - 0.058, front + 0.01],
        ],
      ],
      0.004,
    ),
    shade(dress.belt, 1.15),
  );
  // Small bone-clasped pouch on the hip.
  k.group({ x: -waist.w * 0.85, y: waist.y - 0.026 * unit, z: waist.h * 0.82, ry: -0.75, s: unit }, () => {
    k.add(
      sweep(
        [
          { at: [0, -0.023, 0], w: 0.018, h: 0.011 },
          { at: [0, -0.004, 0], w: 0.021, h: 0.014 },
          { at: [0, 0.017, 0], w: 0.016, h: 0.009 },
        ],
        { sides: 8, square: 3, ends: [0.003, 0.002] },
      ),
      LEATHER,
    );
    k.add(plate([[-0.018, 0.015], [-0.015, -0.004], [0, -0.012], [0.015, -0.004], [0.018, 0.015]], 0.005), DARK_LEATHER, { z: 0.014 });
    k.add(shape.gem(0.0045), HORN, { y: -0.007, z: 0.019, shine: 0.3 });
  });

  // Shaggy beastborn mane over the upper shoulders with combed fur locks (clear of swinging arms).
  const drop = 0.032;
  const wide = 1.2;
  const mantleSides = 18;
  const mantleRings: Ring[] = [
    { at: [0, shoulder.y - drop * unit, lean], w: chest.w * wide, h: chest.h * 1.32 },
    { at: [0, shoulder.y + 0.016 * unit, lean], w: chest.w * (wide - 0.1), h: chest.h * 1.18 },
    { at: [0, shoulder.y + 0.072 * unit, lean * 1.4], w: 0.048 * unit, h: 0.046 * unit },
  ];
  const mantleGeo = ragged(sweep(mantleRings, { sides: mantleSides, ends: ["open", "open"] }), mantleSides, 0.02 * unit);
  const mp = mantleGeo.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < mp.count; i++) {
    const [x, y, z] = [mp.getX(i), mp.getY(i), mp.getZ(i)];
    if (y > shoulder.y + 0.06 * unit) continue;
    const ridge = (i % mantleSides) % 2 ? 0.96 : 1.04;
    mp.setXYZ(i, x * ridge, y, lean + (z - lean) * ridge);
  }
  mantleGeo.computeVertexNormals();
  k.add(mantleGeo, (_x, y) => tone(MANE_DARK, MANE, (y - (shoulder.y - drop * unit)) / (drop * 1.6 * unit)));

  pelt(
    k,
    mantleRings,
    [
      { t: 0.6, from: 0.35, to: Math.PI - 0.35, n: 8 },
      { t: 0.6, from: Math.PI + 0.35, to: TAU - 0.35, n: 8 },
      { t: 0.28, from: 0.6, to: Math.PI - 0.6, n: 7 },
      { t: 0.28, from: Math.PI + 0.6, to: TAU - 0.6, n: 7 },
    ],
    (t, turn) => ({
      long: (t > 0.4 ? 0.036 : 0.042) * unit,
      w: 0.014 * unit,
      flow: [Math.cos(turn) * 0.32, -1, Math.sin(turn) * 0.32],
      lift: 0.14,
      colour: MANE,
      tip: MANE_LIGHT,
      ridge: 0.45,
      flat: true,
    }),
  );

  // Braided leather chest cord with central bronze-rimmed bone clasp securing the mane.
  k.add(
    sweep(
      [
        { at: [-shoulder.x * 0.46, shoulder.y + 0.008 * unit, chest.h * 1.02 + lean], w: 0.006 * unit, h: 0.0035 * unit },
        { at: [0, shoulder.y - 0.01 * unit, chest.h * 1.12 + lean], w: 0.0065 * unit, h: 0.004 * unit },
        { at: [shoulder.x * 0.46, shoulder.y + 0.008 * unit, chest.h * 1.02 + lean], w: 0.006 * unit, h: 0.0035 * unit },
      ],
      { sides: 5, ends: ["open", "open"], side: [0, 1, 0] },
    ),
    DARK_LEATHER,
  );
  k.add(lathe([[0.012, -0.003], [0.014, 0], [0.011, 0.004]], 8, { ends: ["open", 0.002] }), HORN, {
    y: shoulder.y - 0.01 * unit,
    z: chest.h * 1.12 + lean,
    rx: 1.2,
    s: unit,
    shine: 0.35,
  });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.03 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  const palm = shade(HIDE, 0.85);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 7, 5), palm, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
      void k.add(
        sweep(
          [0, 0.3, 0.65, 0.88, 1].map((t): Ring => {
            const e = wrist + a + (b - a) * t;
            return {
              at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r],
              w: w * (t > 0.84 ? 0.65 : 1 - t * 0.12) * (1 + 0.08 * Math.cos(t * 12)),
            };
          }),
          { sides: 5, ends: ["open", w * 0.28], side: [0, 1, 0] },
        ),
        (_x, _y, z) => (z < 0.05 ? shade(palm, 1.04) : palm),
      );
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.6) * 0.15, 0.86, 0.25));
    finger(0.54, -0.4, -2.05, 0.9, 0.25, 0.15);
  });

  // Compact leather wrist wrap at the very end of the forearm (clear of steel plate cuffs when armoured).
  const ring = (t: number, r: number): Ring => ({ at: lerp(from, at, t), w: r * m.arm });
  k.add(sweep([ring(0.82, 0.0265), ring(0.88, 0.027), ring(0.93, 0.0245)], { sides: 10, ends: [0.002, 0.002] }), DARK_LEATHER);
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3, _dress: Dress, mounted: boolean): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  const side = Math.sign(x) || 1;
  const hock: V3 = [x, y + 0.032 * u, z - 0.026 * u];
  const top: V3 = [knee[0], knee[1] + 0.006, knee[2]];

  // Muscular shaggy lower goat leg with prominent rear hock and slender cannon bone.
  const shinRings: Ring[] = smooth(
    [
      { at: [x, y - 0.012 * u, z + 0.009 * u], w: 0.021 * m.leg },
      { at: hock, w: 0.024 * m.leg, h: 0.026 * m.leg },
      { at: mix(ankle, knee, 0.52), w: 0.034 * m.leg },
      { at: mix(ankle, knee, 0.82), w: 0.038 * m.leg },
      { at: top, w: 0.033 * m.leg },
    ],
    7,
  );
  k.add(
    sweep(shinRings, { sides: 12, ends: ["open", 0.01] }),
    (_px, py) => (py < y + 0.012 * u ? MANE_DARK : MANE),
  );
  // Combed fur locks down the back and outer side of the shaggy calf.
  if (!mounted) {
    pelt(
      k,
      shinRings,
      [
        { t: 0.65, from: side > 0 ? -0.9 : Math.PI - 0.6, to: side > 0 ? 0.6 : Math.PI + 0.9, n: 4 },
        { t: 0.42, from: 0.9, to: Math.PI + 0.8, n: 4 },
      ],
      (_t, turn) => ({
        long: 0.032 * u,
        w: 0.011 * u,
        flow: [Math.cos(turn) * 0.2, -1, Math.sin(turn) * 0.2],
        lift: 0.14,
        colour: MANE,
        tip: MANE_LIGHT,
        ridge: 0.4,
        flat: true,
      }),
    );
  }

  // Shaggy downward fur tufts around the upper calf / below the knee (and fetlock tuft above the hoof).
  if (!mounted) {
    k.add(
      ragged(
        sweep(
          [
            { at: mix(ankle, knee, 0.58), w: 0.041 * m.leg },
            { at: mix(ankle, knee, 0.78), w: 0.042 * m.leg },
            { at: mix(ankle, knee, 0.96), w: 0.037 * m.leg },
          ],
          { sides: 14, ends: ["open", 0] },
        ),
        14,
        0.009 * u,
      ),
      MANE_LIGHT,
    );
  }
  // Fetlock fur tuft at the back of the pastern.
  k.add(shape.cone(0.012 * m.leg, 0.024 * u, 5), MANE_DARK, {
    x,
    y: y + 0.004 * u,
    z: z - 0.012 * u,
    rx: Math.PI + 0.3,
  });

  // Sculpted cloven goat hoof resting cleanly on y = 0.
  k.group({ x, y: y - 0.0395 * u, z: z + 0.014 * u, ry: side * 0.14 }, () => {
    both((toe) =>
      k.add(
        sweep(
          [
            { at: [toe * 0.013 * m.leg, 0, 0.004 * u], w: 0.015 * m.leg, h: 0.026 * u },
            { at: [toe * 0.011 * m.leg, 0.018 * u, 0.001 * u], w: 0.014 * m.leg, h: 0.023 * u },
            { at: [toe * 0.009 * m.leg, 0.034 * u, -0.002 * u], w: 0.012 * m.leg, h: 0.018 * u },
          ],
          { sides: 7, ends: [0, 0], square: 2.4 },
        ),
        (_hx, hy) => (hy < 0.012 * u ? shade(HOOF, 0.85) : HOOF),
        { shine: 0.25 },
      ),
    );
  });
}

export const race: Race = {
  ...BEASTBORN,
  fine: {
    sides: 14,
    rings: 12,
    relief: 0.028,
    sleeve: (c) => links(c),
  },
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, BEASTBORN, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
