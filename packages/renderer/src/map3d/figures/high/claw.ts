// High-detail Claw, the drake hero (docs/art/high-detail.md): sculpted horned dragon head with ringed horns,
// nasal crest, ribbed ear frills, interlocking curved fangs and glowing ember maw; layered bronze scale hauberk
// with individual bevelled scutes; lapped riveted pauldrons; folded owner-colour sash with shoulder clasp and
// hip tassets; smooth muscular limbs with leather straps, fluted greaves and bracers; clawed hands and feet;
// ribbed bat wings with knuckle joints and scalloped translucent membranes; spined tail with scutes; and greatsword.
import { SphereGeometry, type Vector3 } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { dome, elbow, lathe, oval, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix, point } from "../body";
import type { Finished } from "../finished";
import { followsFinger, nearBone, tone } from "../pelt";
import { person, strand } from "../persons";
import { both, DARK_LEATHER, GOLD, LEATHER, type Measures, shade } from "../soldier";

const SCALE = 0xcc5c36;
const SCALE_TOP = 0xd96940;
const SCALE_DARK = 0x8f361b;
const BELLY = 0xebc182;
const BELLY_DARK = 0xd4a462;
const WING = 0x9c3f34;
const WING_DARK = 0x6b241c;
const HORN = 0xf0e2c2;
const HORN_BASE = 0xb59c74;
const BRONZE = 0xc2934a;
const BRONZE_DARK = 0x8c6226;
const HALF = Math.PI / 2;

const ORD = finished("claw")!;

const M: Measures = person(1.24, {
  hip: { x: 0.054, y: 0.212 },
  shoulder: { x: 0.118, y: 0.386 },
  lean: 0.012,
  reach: 0.184,
  arm: 1.25,
  leg: 1.25,
  chest: { y: 0.34, w: 0.108, h: 0.08 },
  waist: { y: 0.258, w: 0.078, h: 0.062 },
  head: { y: 0.488, z: 0.04, r: 0.067 },
});

const TWIST = -0.2;
const STANCE = {
  handR: [-0.52, -0.32, 0.56] as V3,
  handL: [0.52, -0.56, 0.42] as V3,
  elbowR: [-0.8, -0.6, -0.3] as V3,
  elbowL: [1, -0.2, -0.5] as V3,
  feet: { left: 0.04, right: -0.03 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

/** Smooth anatomical dragon-hide shading: lighter/warmer along top & front ridges, deeper umber in hollows. */
const dragonHide = (_x: number, _y: number, _z: number, n: Vector3): number => {
  if (n.y > 0.25) return tone(SCALE, SCALE_TOP, (n.y - 0.25) * 1.1);
  if (n.y < -0.2) return tone(SCALE, SCALE_DARK, (-n.y - 0.2) * 0.9);
  return SCALE;
};

/** Ringed horn built from smooth cross-sections with sculpted growth ridges. */
function ringedHorn(k: Kit, pts: readonly V3[], radii: readonly number[], steps = 16, sides = 12): void {
  const baseRings: Ring[] = pts.map((at, i) => ({ at, w: radii[i]!, h: radii[i]! * 0.92 }));
  const sm = smooth(baseRings, steps);
  const ribbed = sm.map((r, i) => {
    if (i === 0 || i === sm.length - 1) return r;
    const ridge = 1 + (i % 2 ? 0.08 : -0.055) * (1 - (i / sm.length) * 0.7);
    return { ...r, w: r.w * ridge, h: r.h! * ridge };
  });
  const root = pts[0]!;
  const tip = pts[pts.length - 1]!;
  const len = Math.hypot(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]) || 1;
  k.add(
    sweep(ribbed, { sides, ends: ["open", 0.003], side: [0, 1, 0] }),
    (x, y, z) => {
      const d = Math.hypot(x - root[0], y - root[1], z - root[2]) / len;
      return tone(HORN_BASE, HORN, Math.min(1, d * 1.45));
    },
    { shine: 0.42 },
  );
}

/** One elder wyrm wing with muscular arm, 4 jointed fingers, wrist claw, and scalloped membranes. */
function buildWing(k: Kit, m: Measures, s: 1 | -1): void {
  const at = (x: number, y: number, z: number): V3 => [s * x, m.shoulder.y + y, z];
  const root = at(0.045, -0.01, -0.062);
  const el = at(0.17, 0.1, -0.15);
  const wrist = at(0.235, 0.29, -0.125);
  const tips: readonly V3[] = [
    at(0.45, 0.36, -0.17),
    at(0.485, 0.14, -0.21),
    at(0.41, -0.06, -0.24),
    at(0.265, -0.155, -0.24),
  ];
  const foot = at(0.035, -0.15, -0.085);

  const bow = 0.038;
  const cut = 0.22;
  const finger = (i: number, t: number): V3 => {
    const p = mix(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * bow * (1 - (i / tips.length) * 0.45);
    return [p[0] + s * b * 0.35, p[1] + b, p[2] - b * 0.25];
  };

  const bones: readonly (readonly [V3, V3])[] = [...tips.map((t) => [wrist, t] as const), [root, el], [el, wrist]];
  const near = nearBone(bones, 0.055);
  const paint: Paint = (x, y, z) => {
    const dist = Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / 0.45;
    const base = tone(WING, WING_DARK, Math.min(1, dist * 0.72));
    return tone(base, SCALE_DARK, near(x, y, z) * 0.55);
  };

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    // Muscular wing-arm from shoulder to elbow to wrist.
    k.add(
      sweep(
        smooth(
          [
            { at: mix(root, el, -0.12), w: 0.035 },
            { at: mix(root, el, 0.45), w: 0.029 },
            { at: el, w: 0.021 },
            { at: mix(el, wrist, 0.5), w: 0.0195 },
            { at: wrist, w: 0.0185 },
          ],
          14,
        ),
        { sides: 14, ends: ["open", 0.008], side: [0, 0, 1] },
      ),
      dragonHide,
    );
    // Subtle dark scale-spur at the elbow (blends cleanly with arm).
    k.add(
      point(el, [el[0] - s * 0.008, el[1] - 0.012, el[2] - 0.018], [el[0] - s * 0.016, el[1] - 0.02, el[2] - 0.034], 0.009, { sides: 6, side: [1, 0, 0] }),
      SCALE_DARK,
    );

    // Inner patagium membrane (follows flank-to-finger smoothly).
    k.soft((x) => (Math.abs(x) - 0.04) / 0.11, () => {
      const along = (u: number): V3 => (u < 0.5 ? mix(root, el, u * 2) : mix(el, wrist, u * 2 - 1));
      const rows = [0, 0.25, 0.5, 0.75, 1].map((t) =>
        [0, 0.25, 0.5, 0.75, 1].map((u): V3 => {
          const arc = Math.sin(u * Math.PI);
          const p = mix(along(u), mix(foot, tips[3]!, u), t * (1 - 0.16 * arc));
          return [p[0], p[1] - 0.01 * arc * t, p[2] - 0.03 * arc * t];
        }),
      );
      if (s > 0) for (const r of rows) r.reverse();
      k.add(sheet(rows, 0.0045), paint, { thin: 0.45 });
    });

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      // Sculpted wing-fingers with anatomical knuckle swellings.
      tips.forEach((_, i) => {
        const rings = [0, 0.22, 0.44, 0.48, 0.72, 1].map((t): Ring => ({
          at: finger(i, t),
          w: (0.0135 - t * 0.0102) * (i === 0 ? 1.1 : 1) * (t === 0.44 || t === 0.48 ? 1.24 : 1),
        }));
        k.add(sweep(smooth(rings, 12), { sides: 8, ends: ["open", 0.003], side: [0, 0, 1] }), dragonHide);
      });

      // Finely scalloped outer wing membranes between fingers (6x7 grid per bay).
      for (let i = 0; i < 3; i++) {
        const rows = [0, 0.18, 0.38, 0.6, 0.82, 1].map((t) =>
          [0, 0.167, 0.333, 0.5, 0.667, 0.833, 1].map((u): V3 => {
            const arc = Math.sin(u * Math.PI);
            const [a, b] = [finger(i, t * (1 - cut * arc)), finger(i + 1, t * (1 - cut * arc))];
            const p = mix(a, b, u);
            return [p[0], p[1] - 0.015 * arc * t, p[2] - 0.04 * arc * t];
          }),
        );
        if (s < 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0.0045), paint, { thin: 0.45 });
      }

      // Curved horn thumb-claw at the wrist (with darker root so it doesn't look detached from behind).
      ringedHorn(
        k,
        [wrist, [wrist[0] + s * 0.008, wrist[1] + 0.04, wrist[2] + 0.012], [wrist[0] - s * 0.006, wrist[1] + 0.084, wrist[2] + 0.032]],
        [0.015, 0.011, 0.002],
        10,
        8,
      );

      // Trailing patagium connecting last finger cleanly to flank.
      k.soft(followsFinger([foot, root, el, wrist], (t) => finger(3, t)), () => {
        const along = (u: number): V3 => (u < 0.5 ? mix(root, el, u * 2) : mix(el, wrist, u * 2 - 1));
        const rows = [0, 0.25, 0.5, 0.75, 1].map((t) =>
          [0, 0.25, 0.5, 0.75, 1].map((u): V3 => {
            const arc = Math.sin(u * Math.PI);
            const p = u === 1 ? finger(3, t) : mix(along(u), mix(foot, tips[3]!, u), t * (1 - 0.16 * arc));
            return [p[0], p[1], p[2] - 0.025 * arc * t];
          }),
        );
        if (s > 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0.004), paint, { thin: 0.45 });
      });
    });
  });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Sculpted dragon cranium with tapered forehead and temporal curves.
    const skull = sweep(
      smooth(
        [
          { at: [0, -0.066, -0.004], w: 0.04, h: 0.04 },
          { at: [0, -0.026, 0], w: 0.06, h: 0.059 },
          { at: [0, 0.02, 0], w: 0.063, h: 0.064 },
          { at: [0, 0.054, -0.004], w: 0.048, h: 0.053 },
        ],
        12,
      ),
      { sides: 22, ends: [0.005, 0.014] },
    );
    k.add(skull, dragonHide);

    // Muscular scaled neck with transverse ventral belly plates.
    const neckG = sweep(
      smooth(
        [
          { at: [0, -0.155, -0.026], w: 0.058, h: 0.056 },
          { at: [0, -0.105, -0.016], w: 0.052, h: 0.05 },
          { at: [0, -0.05, -0.008], w: 0.046, h: 0.045 },
        ],
        10,
      ),
      { sides: 20, ends: ["open", "open"] },
    );
    k.add(neckG, (_x, y, z, n) => (z > 0.018 ? (Math.floor(y * 55) % 2 ? BELLY : BELLY_DARK) : dragonHide(_x, y, z, n)), { crisp: true });

    // Sculpted tapered upper snout with raised nasal bridge.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.004, 0.028], w: 0.055, h: 0.036 },
            { at: [0, -0.008, 0.064], w: 0.045, h: 0.031 },
            { at: [0, -0.011, 0.104], w: 0.037, h: 0.025 },
            { at: [0, -0.013, 0.144], w: 0.031, h: 0.022 },
          ],
          12,
        ),
        { sides: 18, ends: ["open", 0.014], square: 2.2 },
      ),
      dragonHide,
    );
    // Nasal ridge scutes along top of snout.
    for (const [y, z, s] of [[0.023, 0.066, 1], [0.017, 0.095, 0.88], [0.012, 0.122, 0.76]] as const) {
      k.add(shape.cone(0.008 * s, 0.02 * s, 5), SCALE_DARK, { y, z, rx: -0.65, s: [0.6, 1, 1.4] });
    }

    // Articulated lower jaw (`jaw`) with teeth and chin horns.
    k.part("jaw", [0, -0.036, 0.02], () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.043, 0.018], w: 0.048, h: 0.02 },
              { at: [0, -0.046, 0.062], w: 0.038, h: 0.016 },
              { at: [0, -0.045, 0.102], w: 0.031, h: 0.014 },
              { at: [0, -0.043, 0.132], w: 0.024, h: 0.012 },
            ],
            10,
          ),
          { sides: 16, ends: ["open", 0.012], square: 2.2 },
        ),
        (_x, _y, z) => (Math.floor(z * 55) % 2 ? BELLY : BELLY_DARK),
        { crisp: true },
      );
      // Lower teeth curving slightly back.
      for (const z of [0.072, 0.094, 0.114, 0.129]) {
        const big = z > 0.112 ? 1.18 : 0.88;
        both((s) =>
          k.add(shape.cone(0.0045 * big, 0.017 * big, 6), 0xfdf6e4, {
            x: s * (0.029 - (z - 0.072) * 0.18),
            y: -0.031,
            z,
            rx: -0.18,
          }),
        );
      }
      // Chin beard spikes (central long ringed spike + flanking horns).
      ringedHorn(k, [[0, -0.056, 0.09], [0, -0.082, 0.098], [0, -0.11, 0.09]], [0.011, 0.0085, 0.002], 10, 8);
      both((s) => ringedHorn(k, [[s * 0.016, -0.054, 0.072], [s * 0.024, -0.072, 0.076], [s * 0.028, -0.09, 0.068]], [0.007, 0.005, 0.0015], 8, 6));
    });

    // Glowing fire ember inside the maw.
    k.add(new SphereGeometry(0.022, 12, 8), 0xffa030, { y: -0.031, z: 0.09, s: [1.2, 0.6, 1.85], glow: true });
    k.add(new SphereGeometry(0.014, 10, 6), 0xffe488, { y: -0.031, z: 0.096, s: [1.05, 0.5, 1.45], glow: true });

    // Row of upper curved dragon fangs along snout.
    for (const [z, r, h] of [[0.066, 0.0052, 0.019], [0.086, 0.006, 0.023], [0.105, 0.0058, 0.021], [0.123, 0.0065, 0.025], [0.138, 0.0076, 0.029]] as const) {
      both((s) =>
        k.add(shape.cone(r, h, 6), 0xfdf6e4, {
          x: s * (0.038 - (z - 0.066) * 0.18),
          y: -0.035,
          z,
          rx: Math.PI - 0.16,
        }),
      );
    }

    // Both sides: flared nostrils, prominent golden eyes with slit pupils, brow crests, ear frills, and 4 ringed horns.
    both((s) => {
      // Sculpted nostril flare & dark cavity.
      k.add(new SphereGeometry(0.0115, 8, 6), SCALE_DARK, { x: s * 0.016, y: 0.008, z: 0.135, s: [1, 0.78, 1.25] });
      k.add(new SphereGeometry(0.0072, 7, 5), 0x3b1408, { x: s * 0.015, y: 0.005, z: 0.144, s: [1, 0.75, 0.8] });

      // Eye socket & large prominent golden eye (clearly visible from front, side, and game zoom).
      k.add(new SphereGeometry(0.021, 10, 7), SCALE_DARK, { x: s * 0.041, y: 0.013, z: 0.048, s: [0.8, 0.95, 0.88] });
      k.add(new SphereGeometry(0.0175, 12, 8), 0xffd93c, { x: s * 0.048, y: 0.014, z: 0.052, s: [0.95, 1.12, 0.85], glow: true });
      k.add(shape.box(0.006, 0.028, 0.011), 0x1c1410, { x: s * 0.052, y: 0.014, z: 0.065, ry: s * 0.25 });
      k.add(shape.gem(0.0042), 0xffffff, { x: s * 0.052, y: 0.021, z: 0.064, glow: true });

      // Supraorbital brow crest & cheekbone ridge.
      strand(k, [[s * 0.014, 0.027, 0.08], [s * 0.045, 0.04, 0.062], [s * 0.069, 0.053, 0.02]], [0.008, 0.0115, 0.0045], SCALE_DARK, { flat: 1, sides: 8, side: [0, 1, 0] });
      strand(k, [[s * 0.028, -0.006, 0.07], [s * 0.056, -0.009, 0.038], [s * 0.068, -0.004, 0.004]], [0.007, 0.009, 0.004], SCALE_DARK, { flat: 0.8, sides: 7, side: [0, 1, 0] });

      // Four swept ringed horns.
      ringedHorn(
        k,
        [[s * 0.034, 0.044, -0.006], [s * 0.062, 0.088, -0.05], [s * 0.074, 0.142, -0.078], [s * 0.064, 0.2, -0.07]],
        [0.02, 0.018, 0.0125, 0.002],
        16,
        12,
      );
      ringedHorn(
        k,
        [[s * 0.054, 0.008, -0.02], [s * 0.084, 0.022, -0.066], [s * 0.1, 0.056, -0.11]],
        [0.015, 0.0115, 0.002],
        12,
        10,
      );

      // Ribbed ear-frill membrane + spines.
      k.add(
        sheet(
          [
            [[s * 0.05, 0.0, 0.004], [s * 0.05, -0.03, 0.01], [s * 0.046, -0.06, 0.014]],
            [[s * 0.082, -0.002, -0.022], [s * 0.068, -0.033, -0.012], [s * 0.074, -0.072, -0.01]],
            [[s * 0.11, -0.004, -0.046], [s * 0.086, -0.036, -0.032], [s * 0.095, -0.084, -0.032]],
          ],
          0.005,
        ),
        (x) => tone(WING, SCALE_DARK, Math.abs(x) * 4),
      );
      for (const [ey, ez, ty, tz] of [[-0.002, 0.004, -0.004, -0.046], [-0.032, 0.01, -0.036, -0.032], [-0.06, 0.014, -0.084, -0.032]] as const) {
        k.add(sweep([{ at: [s * 0.048, ey, ez], w: 0.0042 }, { at: [s * 0.104, ty, tz], w: 0.0018 }], { sides: 6, ends: ["open", 0.001] }), SCALE_DARK);
      }
    });

    // Dorsal head & neck crest spines.
    for (const [y, z, h] of [[0.064, 0.036, 0.042], [0.074, 0.004, 0.058], [0.068, -0.034, 0.064], [0.036, -0.064, 0.058], [-0.012, -0.066, 0.048], [-0.062, -0.062, 0.042]] as const) {
      k.add(shape.cone(0.015, h, 6), WING, { y, z, rx: -0.35 - (0.03 - z) * 8, s: [0.38, 1, 1.3] });
    }
  });
}

function buildTrunk(k: Kit, m: Measures, banner: number): void {
  const { waist, chest, shoulder, unit: u, lean = 0 } = m;
  // Bronze under-cuirass.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, waist.y - 0.03, 0], w: waist.w * 1.08, h: waist.h * 1.08 },
          { at: [0, waist.y, 0], w: waist.w, h: waist.h },
          { at: [0, chest.y - 0.02, lean], w: chest.w * 0.94, h: chest.h },
          { at: [0, chest.y + 0.02, lean], w: chest.w, h: chest.h },
          { at: [0, shoulder.y + 0.008, lean], w: chest.w * 0.92, h: chest.h * 0.84 },
          { at: [0, shoulder.y + 0.04 * u, lean * 1.4], w: 0.05 * u, h: 0.048 * u },
        ],
        12,
      ),
      { sides: 24, ends: ["open", "open"], square: 2.3 },
    ),
    shade(BRONZE, 0.72),
    { shine: 0.45 },
  );

  // Bronze gorget collar with gold rolled rim.
  k.add(
    lathe(
      [
        [1.02, -0.009],
        [1.15, 0],
        [1.02, 0.009],
      ],
      22,
      { ends: ["open", "open"] },
    ),
    GOLD,
    { y: shoulder.y + 0.028 * u, z: lean * 1.25, s: [0.056 * u, 1, 0.052 * u], shine: 0.85 },
  );

  // Fine dense overlapping bronze scale hauberk all around front & back (9 rows x 16 around).
  const rows = 9;
  const cols = 16;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const y = waist.y + 0.018 + t * (shoulder.y - waist.y - 0.02);
    const w = (waist.w + (chest.w - waist.w) * Math.min(1, t * 1.55)) * (t === 1 ? 0.94 : 1);
    const h = (waist.h + (chest.h - waist.h) * Math.min(1, t * 1.55)) * (t === 1 ? 0.94 : 1);
    const p = 0.0145 + t * 0.003;
    const q = 0.023;
    for (let i = 0; i < cols; i++) {
      const a = ((i + (r % 2) * 0.5) / cols) * Math.PI * 2;
      // Leave space directly under the armpits.
      if (Math.abs(Math.abs(a - Math.PI / 2)) < 0.28 || Math.abs(Math.abs(a - (3 * Math.PI) / 2)) < 0.28) continue;
      const sc = (i + r) % 3 ? BRONZE : shade(BRONZE, 1.2);
      k.add(
        sheet(
          [
            [[-p, 0.008, 0], [0, 0.011, 0.005], [p, 0.008, 0]],
            [[-p, -q * 0.45, 0.004], [0, -q * 0.5, 0.011], [p, -q * 0.45, 0.004]],
            [[-p * 0.25, -q, 0.005], [0, -q * 1.1, 0.01], [p * 0.25, -q, 0.005]],
          ].reverse() as unknown as V3[][],
          0,
        ),
        (_x, py) => (py < -q * 0.78 ? GOLD : sc),
        {
          x: Math.sin(a) * w * 1.015,
          y,
          z: lean * (0.35 + t * 0.65) + Math.cos(a) * h * 1.03,
          ry: a,
          shine: 0.85,
        },
      );
    }
  }

  // Heavy studded leather belt with bevelled gold rims, buckle frame & ruby gem.
  const beltS: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(
    lathe(
      [
        [1.0, -0.017 * u],
        [1.07, -0.013 * u],
        [1.07, 0.013 * u],
        [1.0, 0.017 * u],
      ],
      24,
      { square: 2.3, ends: ["open", "open"] },
    ),
    (_x, y) => (Math.abs(y) > 0.0125 * u ? GOLD : DARK_LEATHER),
    { y: waist.y, s: beltS, crisp: true },
  );
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    if (d > 0.85 && Math.abs(c) < 0.34) continue;
    k.add(new SphereGeometry(0.0042, 6, 4), GOLD, { x: c * beltS[0] * 1.06, y: waist.y, z: d * beltS[2] * 1.06, shine: 0.85 });
  }
  k.add(dome(oval(0.04, 0.034, 16), 0.014, 0.008, 2), GOLD, { y: waist.y, z: waist.h * 1.12, shine: 0.85 });
  k.add(shape.gem(0.0115), 0xc8402f, { y: waist.y, z: waist.h * 1.25, s: [0.9, 1.1, 0.5], shine: 0.7 });

  // Leather belt pouch at left hip.
  k.group({ x: waist.w * 0.88, y: waist.y - 0.025, z: waist.h * 0.76, ry: 0.8 }, () => {
    k.add(
      sweep(
        [
          { at: [0, -0.024, 0], w: 0.02, h: 0.012 },
          { at: [0, -0.004, 0], w: 0.023, h: 0.015 },
          { at: [0, 0.018, 0], w: 0.018, h: 0.01 },
        ],
        { sides: 10, square: 3, ends: [0.003, 0.002] },
      ),
      LEATHER,
    );
    k.add(plate([[-0.02, 0.016], [-0.017, -0.004], [0, -0.014], [0.017, -0.004], [0.02, 0.016]], 0.005), DARK_LEATHER, { z: 0.015 });
    k.add(shape.gem(0.005), GOLD, { y: -0.007, z: 0.02, shine: 0.8 });
  });

  // Folded owner-colour sash over front & back with gold trim border & shoulder brooch.
  const [w, h] = [chest.w, chest.h * 1.26];
  const sashPath = (sign: 1 | -1, d: number, fold: number): V3[] => [
    [-w * 0.64, shoulder.y + 0.022 + d * 0.2, sign * 0.018],
    [-w * 0.56, chest.y + 0.038 + d, sign * h * (sign > 0 ? 0.96 : 0.94) + sign * fold],
    [-0.012, chest.y - 0.012 + d, sign * h * (sign > 0 ? 1.15 : 1.06) + sign * fold],
    [w * 0.52, waist.y + 0.032 + d, sign * h * (sign > 0 ? 0.96 : 0.92) + sign * fold],
    [w * 0.78, waist.y + 0.006 + d * 0.5, sign * h * 0.28],
  ];
  const sashCols = [0.032, 0.018, 0.006, 0, -0.006, -0.018, -0.032] as const;
  const sashFolds = [0, -0.004, 0.005, -0.003, 0.005, -0.004, 0] as const;
  for (const sign of [1, -1] as const) {
    const rows = sashCols.map((d, i) => sashPath(sign, d, sashFolds[i]!));
    k.add(
      sheet(sign > 0 ? rows : rows.reverse(), 0.005),
      (_x, y, z) => {
        const dist = Math.abs(y - (chest.y - 0.012) + z * 0.06);
        return dist > 0.032 && Math.abs(z) < h * 0.55 ? GOLD : shade(banner, 1.05);
      },
      { crisp: true },
    );
  }
  // Ornate gold brooch pinning sash at right chest/shoulder.
  k.add(lathe([[0.02, 0], [0.024, 0.005], [0.014, 0.01]], 12), GOLD, { x: -w * 0.58, y: chest.y + 0.044, z: h * 0.98, rx: HALF - 0.25, ry: -0.45, shine: 0.85 });
  k.add(shape.gem(0.0095), 0xc8402f, { x: -w * 0.58, y: chest.y + 0.044, z: h * 1.01, shine: 0.7 });
}

function buildPauldrons(k: Kit, m: Measures): void {
  // Three lapped bronze shoulder plates with gold rims, domed rivets, central crest, and collared ringed horn.
  both((s) =>
    k.group({ x: s * m.shoulder.x * 1.04, y: m.shoulder.y + 0.012, z: 0.004, rz: -s * 0.4 }, () => {
      for (let i = 2; i >= 0; i--) {
        k.add(
          sweep(
            [
              { at: [s * i * 0.005, -0.026 - i * 0.026, 0], w: 0.066 - i * 0.004, h: 0.07 - i * 0.005 },
              { at: [s * i * 0.005, -0.002 - i * 0.022, 0], w: 0.063 - i * 0.004, h: 0.067 - i * 0.005 },
              { at: [s * i * 0.005, 0.026 - i * 0.022, 0], w: 0.042, h: 0.045 },
            ],
            { sides: 20, ends: ["open", 0.012] },
          ),
          (_x, py) => (py < -0.021 - i * 0.026 ? GOLD : i % 2 ? BRONZE_DARK : BRONZE),
          { shine: 0.85, crisp: true },
        );
        // Prominent gold rivets along each lame.
        for (let r = 0; r < 8; r++) {
          const a = (r / 8) * Math.PI * 2;
          const radW = 0.065 - i * 0.004;
          const radH = 0.069 - i * 0.005;
          k.add(new SphereGeometry(0.0046, 6, 4), GOLD, {
            x: s * i * 0.005 + Math.cos(a) * radW,
            y: -0.014 - i * 0.024,
            z: Math.sin(a) * radH,
            shine: 0.9,
          });
        }
      }
      // Bold gold lower rim & horn flange.
      k.add(
        sweep(
          [
            { at: [0, -0.032, 0], w: 0.07, h: 0.074 },
            { at: [0, -0.019, 0], w: 0.071, h: 0.075 },
          ],
          { sides: 20, ends: ["open", "open"] },
        ),
        GOLD,
        { shine: 0.85 },
      );
      k.add(lathe([[0.024, 0.019], [0.027, 0.027], [0.021, 0.034]], 14), GOLD, { shine: 0.85 });
      ringedHorn(k, [[s * 0.004, 0.024, 0], [s * 0.026, 0.056, -0.006], [s * 0.03, 0.1, -0.01]], [0.0165, 0.012, 0.002], 12, 10);
    }),
  );
}

function buildHandAndBracer(k: Kit, m: Measures, at: V3, from: V3, side: 1 | -1): void {
  // Sculpted bronze bracer with rolled gold rims, fluted ridge, leather backing strap, and rivets.
  k.add(
    sweep(
      [
        { at: mix(from, at, 0.12), w: 0.041 * m.arm },
        { at: mix(from, at, 0.35), w: 0.038 * m.arm },
        { at: mix(from, at, 0.6), w: 0.034 * m.arm },
        { at: mix(from, at, 0.82), w: 0.031 * m.arm },
      ],
      { sides: 18, ends: [0, 0] },
    ),
    BRONZE,
    { shine: 0.85 },
  );
  for (const t of [0.14, 0.78]) {
    k.add(
      sweep(
        [
          { at: mix(from, at, t - 0.035), w: (0.0445 - t * 0.012) * m.arm },
          { at: mix(from, at, t + 0.055), w: (0.0445 - t * 0.012) * m.arm },
        ],
        { sides: 18, ends: [0, 0] },
      ),
      GOLD,
      { shine: 0.85 },
    );
  }
  // Leather wrap strap round middle of bracer.
  k.add(
    sweep(
      [
        { at: mix(from, at, 0.44), w: 0.0385 * m.arm },
        { at: mix(from, at, 0.52), w: 0.0375 * m.arm },
      ],
      { sides: 16, ends: [0, 0] },
    ),
    DARK_LEATHER,
  );

  // Articulated scaled hand with knuckle joints & curved horn claws.
  const size = 0.034 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 12, 8), shade(SCALE, 0.94), { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, claw: boolean, rise = 0): void => {
      const pts = [0, 0.28, 0.56, 0.8, 1].map((t, idx): Ring => {
        const e = wrist + a + (b - a) * t;
        const knuckle = idx === 1 || idx === 2 ? 1.15 : 1;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.25) * knuckle };
      });
      k.add(sweep(pts, { sides: 7, ends: ["open", w * 0.45], side: [0, 1, 0] }), SCALE);
      if (claw) {
        const last = pts[pts.length - 1]!.at;
        const e = wrist + b;
        k.add(
          sweep(
            [
              { at: last, w: w * 0.65 },
              { at: [last[0] + Math.cos(e) * 0.3, last[1] - 0.05, last[2] + Math.sin(e) * 0.3], w: w * 0.38 },
              { at: [last[0] + Math.cos(e) * 0.62, last[1] - 0.14, last[2] + Math.sin(e) * 0.62], w: 0.04 },
            ],
            { sides: 6, ends: ["open", 0.02], side: [0, 1, 0] },
          ),
          HORN,
          { shine: 0.4 },
        );
      }
    };
    if (side > 0) {
      [-0.65, -0.2, 0.25, 0.68].forEach((y, i) => finger(y, 0.4, 2.3 - Math.abs(i - 1.5) * 0.12, 0.95, 0.24, true));
      finger(0.58, -0.3, -1.65, 0.96, 0.25, true, 0.18);
    } else {
      [-0.68, -0.24, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.15, 0.86, 0.24, true));
      finger(0.55, -0.4, -2.05, 0.92, 0.25, true, 0.15);
    }
  });
}

function buildFootAndGreave(k: Kit, m: Measures, ankle: V3, knee: V3, side: 1 | -1): void {
  const [x, y, z] = ankle;
  // Muscular calf & three-toed clawed foot.
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.014 * m.unit, z], w: 0.021 * m.leg },
          { at: mix(ankle, knee, 0.35), w: 0.03 * m.leg },
          { at: [mix(ankle, knee, 0.65)[0], mix(ankle, knee, 0.65)[1], mix(ankle, knee, 0.65)[2] - 0.005 * m.unit], w: 0.037 * m.leg },
          { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.032 * m.leg },
        ],
        8,
      ),
      { sides: 16, ends: ["open", 0.015 * m.leg] },
    ),
    dragonHide,
  );
  k.group({ x, y: y - 0.04 * m.unit, z, ry: side * 0.22, s: m.unit }, () => {
    k.add(
      sweep(
        [
          { at: [0, 0.022, -0.028], w: 0.018 * m.leg, h: 0.018 },
          { at: [0, 0.024, 0.004], w: 0.026 * m.leg, h: 0.023 },
          { at: [0, 0.012, 0.05], w: 0.04 * m.leg, h: 0.012 },
        ],
        { sides: 12, ends: [0.008, 0.008], square: 2.6, turn: Math.PI / 6 },
      ),
      dragonHide,
    );
    // Three articulated toes with curved horn claws.
    for (const i of [-1, 0, 1]) {
      const tx = i * 0.026 * m.leg;
      const tz = 0.048 - Math.abs(i) * 0.006;
      k.add(
        sweep(
          [
            { at: [tx * 0.85, 0.011, tz - 0.014], w: 0.011, h: 0.009 },
            { at: [tx, 0.009, tz + 0.01], w: 0.009, h: 0.008 },
          ],
          { sides: 8, ends: ["open", 0.002] },
        ),
        SCALE_DARK,
      );
      k.add(
        sweep(
          [
            { at: [tx, 0.009, tz + 0.008], w: 0.0085 },
            { at: [tx * 1.04, 0.007, tz + 0.026], w: 0.0055 },
            { at: [tx * 1.06, 0.003, tz + 0.042], w: 0.0015 },
          ],
          { sides: 7, ends: ["open", 0.001] },
        ),
        HORN,
        { shine: 0.4 },
      );
    }
  });

  // Fluted bronze greave with gold upper/lower rims & leather straps.
  k.add(
    sweep(
      smooth(
        [
          { at: mix(ankle, knee, 0.19), w: 0.034 * m.leg },
          { at: mix(ankle, knee, 0.25), w: 0.037 * m.leg },
          { at: mix(ankle, knee, 0.7), w: 0.042 * m.leg },
          { at: mix(ankle, knee, 1.0), w: 0.039 * m.leg },
          { at: mix(ankle, knee, 1.05), w: 0.036 * m.leg },
        ],
        8,
      ),
      { sides: 18, ends: [0, 0.012] },
    ),
    (_px, py) => (py < mix(ankle, knee, 0.27)[1] || py > mix(ankle, knee, 0.95)[1] ? GOLD : BRONZE),
    { shine: 0.85, crisp: true },
  );
  // Leather greave straps.
  for (const t of [0.38, 0.78]) {
    k.add(
      sweep(
        [
          { at: mix(ankle, knee, t - 0.025), w: 0.041 * m.leg },
          { at: mix(ankle, knee, t + 0.025), w: 0.041 * m.leg },
        ],
        { sides: 16, ends: [0, 0] },
      ),
      DARK_LEATHER,
    );
  }
  // Horned knee plate.
  k.add(dome(oval(0.029, 0.035, 14), 0.015, 0.012, 2), BRONZE, { x: knee[0], y: knee[1] + 0.006, z: knee[2] + 0.028, shine: 0.85 });
  k.add(
    point([knee[0], knee[1] - 0.004, knee[2] + 0.026], [knee[0], knee[1] + 0.016, knee[2] + 0.054], [knee[0], knee[1] + 0.052, knee[2] + 0.066], 0.017, { sides: 10, side: [1, 0, 0] }),
    GOLD,
    { shine: 0.85 },
  );
}

function buildHipTassets(k: Kit, m: Measures, banner: number, side: 1 | -1): void {
  const { waist, unit: u } = m;
  k.soft(
    (_x, y) => Math.min(1, Math.max(0, (waist.y - y) / 0.1)) * 0.6,
    () => {
      // Richly folded owner-colour loincloth banners front & back with gold embroidery borders.
      for (const front of [1, -1]) {
        const rows = [1, 0.9, 0.72, 0.5, 0.25, 0].map((t) =>
          [0, 0.167, 0.333, 0.5, 0.667, 0.833, 1].map((a): V3 => {
            const fold = Math.sin(a * Math.PI * 3) * 0.007 * t;
            return [
              side * a * (0.049 + t * 0.016),
              waist.y - t * 0.194 * u * (1 - a * 0.16),
              front * (waist.h * (1.13 + t * 0.62) - a * 0.008 + fold),
            ];
          }),
        );
        k.add(
          sheet(side * front > 0 ? rows : rows.map((r) => r.reverse()), 0.006),
          (_x, y) => (y < waist.y - 0.158 * u ? GOLD : banner),
          { crisp: true },
        );
      }
      // Three lapped bronze tasset plates on each hip with gold rims & rivets.
      for (let i = 2; i >= 0; i--) {
        const row = (t: number): V3[] =>
          [0.68, 0.95, 1.25, 1.55, 1.88, 2.22].map((a): V3 => [
            side * Math.sin(a) * waist.w * (1.16 + t * 0.44),
            waist.y - 0.006 - t * 0.12 * u,
            Math.cos(a) * waist.h * (1.12 + t * 0.42),
          ]);
        const rows = [row(0.32 * i + 0.38), row(0.32 * i)];
        k.add(
          sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.007),
          (_x, y) => (y < waist.y - 0.006 - (0.32 * i + 0.32) * 0.12 * u ? GOLD : i % 2 ? BRONZE_DARK : BRONZE),
          { shine: 0.85, crisp: true },
        );
      }
    },
  );
}

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.28, rz: 0.2, ry: -0.5 }, () => {
    // Broad notched blade with crisp bevels and diamond thickness.
    const blade: [number, number][] = [
      [-0.02, 0.05],
      [0.02, 0.05],
      [0.026, 0.16],
      [0.037, 0.285],
      [0.03, 0.33],
      [-0.016, 0.395],
      [-0.028, 0.3],
      [-0.018, 0.276],
      [-0.028, 0.23],
      [-0.018, 0.206],
      [-0.024, 0.15],
    ];
    k.add(plate(blade, 0.015, 0.0065), (x) => (x > 0.013 ? 0xf2dfc8 : 0xd8a878), { shine: 0.95 });
    // Raised gold spine/fuller ridge with bevel.
    k.add(plate([[-0.007, 0.06], [0.007, 0.06], [0.01, 0.275], [0, 0.295], [-0.006, 0.275]], 0.021, 0.0025), GOLD, { shine: 0.85 });
    // Horned gold crossguard.
    both((s) => ringedHorn(k, [[0, 0.04, 0], [s * 0.044, 0.045, 0], [s * 0.074, 0.08, 0]], [0.015, 0.013, 0.003], 10, 8));
    // Cord-wrapped leather grip.
    k.add(lathe(Array.from({ length: 11 }, (_, i) => [i % 2 ? 0.0155 : 0.013, -0.055 + i * 0.0093] as const), 14), (_x, y) => (Math.round((y + 0.055) / 0.0093) % 2 ? DARK_LEATHER : shade(DARK_LEATHER, 1.38)), { crisp: true });
    // Faceted gold pommel & ruby cap.
    k.add(lathe([[0.01, -0.01], [0.024, -0.004], [0.024, 0.004], [0.01, 0.01]], 14), GOLD, { y: -0.066, rx: Math.PI / 2, shine: 0.85 });
    k.add(sweep([{ at: [0, 0.05, 0.013], w: 0.012 }, { at: [0, 0.05, -0.013], w: 0.012 }] as Ring[], { sides: 12 }), 0xc8402f, { shine: 0.55 });
  });
}

function buildClaw(k: Kit, banner: number): void {
  const m = M;
  const reach = m.upper + m.fore;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], TWIST);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -TWIST);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -TWIST);
  const hintL = turned(STANCE.elbowL, -TWIST);

  // Legs (right then left, matching soldier.ts).
  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(
        sweep(
          smooth(
            [
              { at: lerp(hip, mid, 0.05), w: 0.044 * m.leg },
              { at: lerp(hip, mid, 0.45), w: 0.047 * m.leg },
              { at: lerp(hip, mid, 0.8), w: 0.039 * m.leg },
              { at: lerp(hip, mid, 1.05), w: 0.033 * m.leg },
            ],
            10,
          ),
          { sides: 18, ends: ["open", 0.015 * m.leg] },
        ),
        dragonHide,
      );
      buildHipTassets(k, m, banner, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFootAndGreave(k, m, end, mid, side));
    });
  });

  // Chest -> head, arms, then extra (tail & wings).
  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: TWIST * 0.7 }, () => buildTrunk(k, m, banner)));
    k.group({ ry: TWIST }, () => {
      k.group({ z: m.lean ?? 0 }, () => buildPauldrons(k, m));
      k.group({ ry: -TWIST }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: (h: V3) => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, m.upper, m.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              k.add(
                sweep(
                  smooth(
                    [
                      { at: lerp(shoulder, mid, -0.14), w: 0.032 * m.arm },
                      { at: lerp(shoulder, mid, 0.35), w: 0.041 * m.arm },
                      { at: lerp(shoulder, mid, 0.85), w: 0.031 * m.arm },
                      { at: lerp(mid, end, 0.25), w: 0.032 * m.arm },
                      { at: lerp(mid, end, 0.82), w: 0.025 * m.arm },
                    ],
                    14,
                  ),
                  { sides: 18, ends: ["open", "open"] },
                ),
                dragonHide,
              );
            });
            buildHandAndBracer(k, m, end, mid, side);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, hintR, (hand) => {
        k.part("weapon", hand, () => k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -TWIST, s: m.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });

  // Tail (matching exact pivots: line[0] and line[3] of ordinary Claw) + ventral scutes & spined ridge.
  const u = m.unit;
  const tailLine: V3[] = [
    [0, m.hip.y + 0.012, -0.04],
    [0, 0.17 * u, -0.12],
    [0, 0.115 * u, -0.2],
    [0.012, 0.09 * u, -0.28],
    [0.026, 0.1 * u, -0.36],
    [0.034, 0.15 * u, -0.425],
    [0.034, 0.2 * u, -0.45],
  ];
  const root = tailLine[0]!;
  const mid = tailLine[3]!;
  const tailRings = (pts: readonly V3[], startT: number, endT: number, steps: number): Ring[] =>
    smooth(
      pts.map((p, i) => {
        const t = startT + (i / (pts.length - 1)) * (endT - startT);
        return { at: p, w: 0.056 * u * (1 - t ** 1.2 * 0.94) };
      }),
      steps,
    );
  const tailPaint: Paint = (_x, _y, z, n) => {
    if (n.y < -0.5) return Math.floor(z * 48) % 2 ? BELLY : BELLY_DARK;
    return dragonHide(_x, _y, z, n);
  };

  k.part("tail", root, () => {
    k.soft(
      (_x, _y, z) => (root[2] - z) / 0.06 + 0.2,
      () => {
        const seg1 = tailRings(tailLine.slice(0, 4), 0, 0.5, 14);
        k.add(sweep(seg1, { sides: 18, ends: ["open", "open"] }), tailPaint, { crisp: true });
        for (let i = 1; i < 8; i++) {
          const p = seg1[Math.min(seg1.length - 1, Math.round((i / 8) * (seg1.length - 1)))]!;
          k.add(shape.cone(0.012, 0.038 - i * 0.002, 5), WING, { x: p.at[0], y: p.at[1] + p.w * 0.85, z: p.at[2], rx: -0.35, s: [0.35, 1, 1.3] });
        }
      },
    );
    k.part("tailEnd", mid, () =>
      k.soft(
        (_x, y, z) => Math.hypot(y - mid[1], z - mid[2]) / 0.05,
        () => {
          const seg2 = tailRings(tailLine.slice(3), 0.5, 1, 14);
          k.add(sweep(seg2, { sides: 16, ends: ["open", 0.005] }), tailPaint, { crisp: true });
          for (let i = 0; i < 7; i++) {
            const p = seg2[Math.min(seg2.length - 2, Math.round((i / 7) * (seg2.length - 2)) + 1)]!;
            k.add(shape.cone(0.009 - i * 0.0008, 0.028 - i * 0.002, 5), WING, { x: p.at[0], y: p.at[1] + p.w * 0.85, z: p.at[2], rx: -0.45, s: [0.35, 1, 1.3] });
          }
          // Spaded tail barb with central ridge.
          const tip = tailLine[6]!;
          k.add(plate([[-0.028, -0.012], [0, 0.048], [0.028, -0.012], [0, 0.004]], 0.01, 0.003), WING, { x: tip[0], y: tip[1], z: tip[2], rx: 0.4 });
        },
      ),
    );
  });

  // Wings (built after tail, matching BODY.extra order).
  k.group({ ry: TWIST * 0.7 }, () => both((s) => buildWing(k, m, s)));
}

export const claw: Finished = {
  gait: ORD.gait,
  wide: ORD.wide,
  lift: ORD.lift,
  build: (k, banner) => buildClaw(k, banner),
};
