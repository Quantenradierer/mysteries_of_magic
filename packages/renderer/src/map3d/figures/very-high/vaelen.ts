// Very-high-detail Vaelen: bent elder sage in an 84-column-per-half fluted grey robe with layered under-hem
// and 56-sided wide draped sleeves, fine gold spectacles, combed wavy side-hair and multi-lock grooved white beard,
// velvet scholar's cap with fringed tassel, illuminated spellbook with arched pages, wax-sealed scrolls,
// and gnarled staff with filigree-cradled armillary light cage.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { byCell, CREST, drape, gaze, hair } from "../hero-form";
import { person, strand } from "../hero-kit-14";
import { both, DARK_LEATHER, type Dress, type Fit, GOLD, type Measures, shade } from "../soldier";

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const SKIN = 0xecc3a0;
const WHITE = 0xf4f3ee;
const ROBE = 0xb4bac4;
const DARK = 0x737f98;

const M = person({ s: 1.2, legs: 1, torso: 1.02, reach: 1.06, shoulder: 0.088, chest: [0.08, 0.066], waist: [0.068, 0.056], hip: 0.042, head: 0.07, headZ: 0.056, arm: 1, leg: 0.95, lean: 0.022, neck: 0.088 });
const CLOTH: Pick<Dress, "legs" | "boots" | "belt"> = { legs: DARK, boots: 0x7a6a5a, belt: 0x8a6238 };
const STANCE = { twist: -0.06, handR: [-0.42, -0.28, 0.62] as V3, handL: [0.02, -0.46, 0.66] as V3, elbowR: [-0.8, -0.6, -0.4] as V3, elbowL: [0.8, -0.8, -0.2] as V3, feet: { left: 0.03, right: -0.02 } };

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const soft = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(profile.map(([w, y]) => ({ at: [0, y, 0], w })), n).map(({ at, w }) => [w, at[1]] as const);

/** Grooved silver-white beard lock with shaded furrows. */
function beardLock(k: Kit, line: readonly V3[], w: readonly number[], flat = 0.56, sides = 28): void {
  const n = 24;
  const rings = smooth(line.map((at, i) => ({ at, w: w[i]!, h: w[i]! * flat })), n);
  const g = sweep(rings, { sides, ends: [0.003, 0.004] });
  const p = g.getAttribute("position");
  for (let j = 0; j < n; j++) {
    for (let i = 1; i < sides; i += 2) {
      const idx = j * sides + i;
      p.setX(idx, rings[j]!.at[0] + (p.getX(idx) - rings[j]!.at[0]) * 0.86);
      p.setZ(idx, rings[j]!.at[2] + (p.getZ(idx) - rings[j]!.at[2]) * 0.86);
    }
  }
  g.computeVertexNormals();
  k.add(g, (_px, y) => (y < -0.2 ? shade(WHITE, 0.94) : WHITE));
}

function buildHead(k: Kit, m: Measures, banner: number): void {
  inHead(k, m, () =>
    k.group({ rx: 0.1 }, () => {
      // Sculpted elder sage visage with sunken temples and weathered cheek contours.
      k.add(
        sweep(
          smooth([
            { at: [0, -0.084, 0.018], w: 0.021, h: 0.019 },
            { at: [0, -0.064, 0.01], w: 0.043, h: 0.043 },
            { at: [0, -0.024, 0.004], w: 0.061, h: 0.062 },
            { at: [0, 0.024, 0], w: 0.066, h: 0.066 },
            { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
          ], 44),
          { sides: 64, ends: [0.004, 0.014] },
        ),
        (x, y, z) => (z > 0.02 && Math.abs(x) > 0.025 && y > -0.05 && y < 0 ? shade(SKIN, 0.94) : SKIN),
      );
      k.add(sweep([{ at: [0, -0.13, -0.012], w: 0.036 }, { at: [0, -0.05, -0.006], w: 0.033 }], { sides: 32, ends: ["open", "open"] }), shade(SKIN, 0.88));

      // Aquiline elder nose with bridge & nostrils.
      k.add(
        sweep(
          smooth([
            { at: [0, 0.01, 0.062], w: 0.008, h: 0.008 },
            { at: [0, -0.012, 0.075], w: 0.013, h: 0.013 },
            { at: [0, -0.025, 0.071], w: 0.017, h: 0.013 },
          ], 16),
          { sides: 28, ends: ["open", 0.004] },
        ),
        shade(SKIN, 0.95),
      );

      both((s) => {
        k.add(new SphereGeometry(0.007, 12, 8), shade(SKIN, 0.92), { x: s * 0.011, y: -0.024, z: 0.069 });
        gaze(k, s, [0.028, -0.001, 0.0585], 0.0122, 0x3b5878, { tall: 1.05 });

        // Bushy sculpted white eyebrows.
        strand(k, [[s * 0.01, 0.03, 0.068], [s * 0.032, 0.041, 0.069], [s * 0.06, 0.034, 0.052]], [0.0075, 0.0115, 0.003], WHITE, { side: [0, 1, 0], flat: 0.8, sides: 18 });

        // Delicate round gold spectacles with nose-bridge and temple arms.
        k.add(new TorusGeometry(0.0205, 0.003, 16, 48), GOLD, { x: s * 0.0285, y: -0.003, z: 0.071, ry: s * 0.24, shine: 0.8 });
        k.add(sweep([{ at: [s * 0.048, 0, 0.066], w: 0.0026 }, { at: [s * 0.071, 0.002, 0.004], w: 0.0026 }], { sides: 12 }), GOLD, { shine: 0.8 });

        // Flowing combed silver-white side-hair waves sweeping over the ears.
        strand(k, [[s * 0.056, 0.032, 0.004], [s * 0.076, 0.008, -0.014], [s * 0.078, -0.024, -0.026], [s * 0.064, -0.058, -0.032]], [0.012, 0.02, 0.019, 0.006], WHITE, { sides: 24, side: [0, 0, 1] });
        strand(k, [[s * 0.054, 0.024, -0.02], [s * 0.074, -0.008, -0.032], [s * 0.072, -0.048, -0.042], [s * 0.058, -0.078, -0.044]], [0.011, 0.018, 0.016, 0.005], shade(WHITE, 0.94), { sides: 22, side: [0, 0, 1] });
        strand(k, [[s * 0.048, 0.034, 0.018], [s * 0.064, -0.004, 0.006], [s * 0.064, -0.036, 0.002]], [0.008, 0.011, 0.004], shade(WHITE, 1.02), { sides: 18, side: [0, 0, 1] });
        // Subtle aged eyelids over the gaze behind the spectacles.
        k.add(sweep(smooth([{ at: [s * 0.017, 0.008, 0.061], w: 0.0032 }, { at: [s * 0.028, 0.012, 0.062], w: 0.0036 }, { at: [s * 0.039, 0.007, 0.056], w: 0.0025 }], 8), { sides: 12, side: [0, 1, 0] }), shade(SKIN, 0.88));

        // Flowing moustache strands sweeping smoothly down into the beard.
        strand(k, [[-s * 0.001, -0.033, 0.077], [s * 0.028, -0.045, 0.072], [s * 0.044, -0.085, 0.066], [s * 0.044, -0.128, 0.07]], [0.009, 0.0125, 0.0105, 0.002], shade(WHITE, 1.02), { side: [0, 1, 0], sides: 22 });
      });
      k.add(shape.box(0.018, 0.003, 0.003), GOLD, { y: -0.001, z: 0.077, shine: 0.8 });

      // Combed back white hair under the cap.
      hair(
        k,
        [
          { at: [0, -0.078, -0.044], w: 0.056, h: 0.028 },
          { at: [0, -0.022, -0.034], w: 0.072, h: 0.044 },
          { at: [0, 0.032, -0.022], w: 0.072, h: 0.056 },
        ],
        WHITE,
        { sides: 72, steps: 28, depth: 0.12, tips: 0.02, light: 0.92 },
      );

      // Multi-lock sculpted sage beard down to the belt (7 layered locks).
      beardLock(k, [[0, -0.05, 0.05], [0, -0.095, 0.064], [0, -0.17, 0.07], [0, -0.25, 0.062], [0, -0.295, 0.066]], [0.044, 0.043, 0.032, 0.018, 0.003], 0.52, 32);
      both((s) => {
        beardLock(k, [[s * 0.048, -0.02, 0.026], [s * 0.048, -0.075, 0.046], [s * 0.038, -0.15, 0.064], [s * 0.024, -0.23, 0.068]], [0.015, 0.023, 0.019, 0.003], 0.65, 26);
        beardLock(k, [[s * 0.024, -0.07, 0.058], [s * 0.022, -0.145, 0.07], [s * 0.016, -0.21, 0.069], [s * 0.01, -0.26, 0.066]], [0.014, 0.018, 0.013, 0.002], 0.6, 22);
        beardLock(k, [[s * 0.012, -0.085, 0.064], [s * 0.011, -0.165, 0.072], [s * 0.007, -0.235, 0.069]], [0.01, 0.012, 0.002], 0.58, 18);
      });

      // Soft draped velvet scholar's cap in bright owner's colour with embossed gold brow band, studs, cord, and fringed tassel.
      k.add(
        sweep(
          smooth([
            { at: [0, 0.033, -0.012], w: 0.071, h: 0.069 },
            { at: [0, 0.043, -0.0125], w: 0.075, h: 0.073 },
            { at: [0, 0.053, -0.013], w: 0.074, h: 0.072 },
          ], 10),
          { sides: 64, ends: ["open", "open"] },
        ),
        GOLD,
        { shine: 0.78 },
      );
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        k.add(new SphereGeometry(0.0034, 8, 6), shade(GOLD, 1.18), { x: Math.cos(a) * 0.0745, y: 0.043, z: Math.sin(a) * 0.0725 - 0.012, shine: 0.88 });
      }
      const capCrown = sweep(
        smooth([
          { at: [0, 0.046, -0.016], w: 0.073, h: 0.072 },
          { at: [0.005, 0.066, -0.022], w: 0.09, h: 0.088 },
          { at: [0.01, 0.09, -0.028], w: 0.076, h: 0.075 },
          { at: [0.012, 0.103, -0.03], w: 0.034, h: 0.034 },
        ], 24),
        { sides: 64, ends: ["open", 0.005] },
      );
      k.add(capCrown, banner);

      k.add(new SphereGeometry(0.012, 18, 12), GOLD, { x: 0.012, y: 0.111, z: -0.03, shine: 0.85 });
      strand(k, [[0.012, 0.108, -0.03], [0.07, 0.094, -0.01], [0.094, 0.05, 0.0], [0.096, 0.0, 0.004]], [0.0036, 0.0036, 0.0036, 0.0036], GOLD, { flat: 1, sides: 16, side: [0, 0, 1] });
      k.add(lathe(soft([[0.006, -0.024], [0.013, -0.004], [0.007, 0.012]], 10), 28, { ends: [0.002, 0.002] }), GOLD, { x: 0.096, y: -0.014, z: 0.004, shine: 0.82 });
    }),
  );
}

function buildTrunk(k: Kit, m: Measures, dress: Dress): void {
  const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
  k.add(
    sweep(
      smooth([
        { at: [0, w.y - 0.02 * u, 0], w: w.w * 1.02, h: w.h * 1.04 },
        { at: [0, w.y, 0], w: w.w, h: w.h },
        { at: [0, c.y, lean], w: c.w, h: c.h },
        { at: [0, s.y, lean], w: c.w * 0.97, h: c.h * 0.86 },
        { at: [0, s.y + 0.036 * u, lean * 1.4], w: 0.045 * u, h: 0.042 * u },
      ], 36),
      { sides: 72, ends: ["open", "open"], square: 2.2 },
    ),
    dress.tunic,
  );
  // Leather belt with brass buckle & studs.
  const sBelt: V3 = [w.w * 1.06, 1, w.h * 1.08];
  k.add(lathe([[1, -0.014], [1.07, -0.004], [1.07, 0.006], [1, 0.016]], 56, { ends: ["open", "open"], square: 2.2 }), dress.belt, { y: w.y, s: sBelt });
  k.add(plate([[-0.018, -0.014], [0.018, -0.014], [0.018, 0.014], [-0.018, 0.014]], 0.008, 0.002), GOLD, { y: w.y, z: w.h * 1.15, shine: 0.82 });
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  const u = m.unit;

  // Dark scholar's capelet over the shoulders with clean dedicated gold trim border and border studs.
  k.add(
    sweep(
      smooth([
        { at: [0, m.shoulder.y - 0.042 * u, 0], w: (m.shoulder.x + 0.045) * 1.01, h: m.chest.h * 1.48 },
        { at: [0, m.shoulder.y - 0.014 * u, 0], w: m.shoulder.x + 0.028, h: m.chest.h * 1.3 },
        { at: [0, m.shoulder.y + 0.014 * u, 0], w: m.shoulder.x + 0.012, h: m.chest.h * 1.12 },
        { at: [0, m.shoulder.y + 0.05 * u, 0.012], w: 0.056 * u, h: 0.052 * u },
      ], 22),
      { sides: 64, ends: ["open", "open"], square: 2.2 },
    ),
    DARK,
  );
  k.add(
    sweep(
      [
        { at: [0, m.shoulder.y - 0.05 * u, 0], w: (m.shoulder.x + 0.046) * 1.02, h: m.chest.h * 1.53 },
        { at: [0, m.shoulder.y - 0.039 * u, 0], w: (m.shoulder.x + 0.045) * 1.015, h: m.chest.h * 1.49 },
      ],
      { sides: 64, ends: ["open", "open"], square: 2.2 },
    ),
    GOLD,
    { shine: 0.78 },
  );
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    const [cA, dA] = [Math.cos(a), Math.sin(a)];
    const fn = (Math.abs(cA) ** 2.2 + Math.abs(dA) ** 2.2) ** (-1 / 2.2);
    k.add(new SphereGeometry(0.0038, 8, 6), shade(GOLD, 1.18), { x: cA * fn * (m.shoulder.x + 0.046) * 1.02, y: m.shoulder.y - 0.044 * u, z: dA * fn * m.chest.h * 1.51, shine: 0.88 });
  }

  // Sculpted owner-colour silk stole draping down both sides of his beard with gold runes and fringed tassels.
  both((s) => {
    const line: V3[] = [[0.045, 0.045, 0.03], [0.05, 0.0, m.chest.h * 1.3], [0.044, -0.055, m.chest.h * 1.52]].map(([x, y, z]) => [s * x! * u, m.shoulder.y + y! * u, z!] as V3);
    const pts = smooth(
      [
        ...line.map((at) => ({ at, w: 0.0195 * u, h: 0.006 })),
        { at: [s * 0.036 * u, m.waist.y + 0.01, m.waist.h * 1.42] as V3, w: 0.0195 * u, h: 0.006 },
        { at: [s * 0.042 * u, m.waist.y - 0.085 * u, m.waist.h * 1.7] as V3, w: 0.0215 * u, h: 0.006 },
        { at: [s * 0.043 * u, m.waist.y - 0.1 * u, m.waist.h * 1.76] as V3, w: 0.0215 * u, h: 0.006 },
      ],
      28,
    );
    k.add(sweep(pts, { sides: 22, ends: [0.002, 0.002] }), (_x, y) => (y < m.waist.y - 0.08 * u ? GOLD : banner), { crisp: true });
    for (const dx of [-0.012, -0.006, 0, 0.006, 0.012]) {
      k.add(shape.cone(0.0036, 0.018, 12), GOLD, { x: s * 0.043 * u + dx, y: m.waist.y - 0.112 * u, z: m.waist.h * 1.78, rx: Math.PI, shine: 0.8 });
    }
  });

  // Richly folded cloak on "tail" with 12 lush folds, gold trim, bright owner-colour lining, and star crest.
  const y0 = m.shoulder.y + 0.022 * u;
  const z0 = -m.chest.h * 1.02 - 0.006;
  k.part("tail", [0, y0, z0], () =>
    k.soft(
      (_x, y) => Math.max(0, (y0 - y) / (y0 - 0.03)) ** 1.3,
      () =>
        drape(k, {
          y: y0,
          end: 0.03,
          top: m.shoulder.x * 0.9,
          hem: m.shoulder.x * 1.5,
          z: -z0,
          back: 0.1,
          wrap: [m.chest.h * 0.62, m.chest.h * 0.62 + 0.03],
          folds: 22,
          depth: 0.016,
          colour: DARK,
          trim: GOLD,
          lining: banner,
          from: 0.2,
          crest: { outline: CREST.star, colour: GOLD, at: 0.5, size: 0.064 },
        }),
    ),
  );

  // Detailed parchment scrolls bound with crimson wax ribbons at left hip + brass astrolabe pouch at right hip.
  for (const [x, c] of [[0.02, 0xf0e4c4], [0.046, 0xe6d6ae]] as const) {
    k.group({ x: -m.waist.w * 1.08 - 0.012, y: m.waist.y - 0.03, z: x - 0.01, rx: 0.2 }, () => {
      k.add(lathe([[0.0125, -0.045], [0.0125, 0.045]], 28), c);
      k.add(lathe([[0.007, -0.046], [0.007, 0.046]], 20), shade(c, 0.76));
      k.add(lathe([[0.014, -0.008], [0.014, 0.008]], 28), 0xb8402f);
      k.add(new SphereGeometry(0.006, 14, 10), 0xc83828, { x: -0.013 });
    });
  }
  k.group({ x: m.waist.w * 1.06 + 0.012, y: m.waist.y - 0.035, z: 0.012, ry: 1.4 }, () => {
    k.add(sweep(smooth([{ at: [0, -0.026, 0], w: 0.02, h: 0.013 }, { at: [0, 0, 0], w: 0.022, h: 0.015 }, { at: [0, 0.022, 0], w: 0.016, h: 0.01 }], 8), { sides: 22, square: 3, ends: [0.003, 0.003] }), DARK_LEATHER);
    k.add(plate([[-0.018, 0.016], [-0.014, -0.004], [0, -0.012], [0.014, -0.004], [0.018, 0.016]], 0.005), shade(DARK_LEATHER, 1.25), { z: 0.015 });
    k.add(new SphereGeometry(0.005, 10, 7), GOLD, { y: -0.006, z: 0.02, shine: 0.85 });
  });
}

/** High-detail 84-column-per-half pleated bell robe moving cleanly with each leg. */
function buildRobeHalf(k: Kit, { m }: Fit, side: 1 | -1): void {
  const { waist } = m;
  const top = waist.y - 0.002;
  const hem = 0.014;
  const long = top - hem;
  const at = (t: number, a: number, f: number): V3 => {
    const grow = t ** 0.62;
    const r = 1 + f * 0.085 * t;
    return [side * Math.max(0, Math.sin(a)) ** 0.92 * waist.w * (0.98 + 1.12 * grow) * r, top - t * long, Math.cos(a) * waist.h * (0.98 + 1.22 * grow) * r];
  };
  const n = 140;
  k.soft(
    (x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * 0.85,
    () => {
      const tSteps = Array.from({ length: 32 }, (_, j) => 1 - j / 31);
      const rows = tSteps.map((t) =>
        Array.from({ length: n + 1 }, (_, i) => at(t, (i / n) * Math.PI, -Math.sin((i * Math.PI) / 5.0) * 1.15 * Math.cos(i * 0.09))),
      );
      k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), byCell(n, (j, i) => (j <= 2 ? DARK : j <= 5 ? GOLD : i % 20 < 10 ? ROBE : shade(ROBE, 0.94))));
    },
  );
  if (side < 0) return;
  k.soft(
    () => 0,
    () => {
      const half = 0.025 * m.unit;
      const tSteps = Array.from({ length: 14 }, (_, j) => 1.004 - (j / 13) * 1.004);
      const sSteps = Array.from({ length: 9 }, (_, i) => -1 + (i / 8) * 2);
      k.add(
        sheet(
          tSteps.map((t): V3[] =>
            sSteps.map((s) => [s * half * (0.75 + t * 0.6), top - t * long, at(t, 0, 0)[2] + 0.008 - Math.abs(s) * 0.004]),
          ),
          0,
        ),
        shade(ROBE, 0.86),
      );
    },
  );
}

/** Articulated slender elder wizard hand with 4 fingers, thumb, and a gold signet ring. */
function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.027 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 20, 14), SKIN, { x: c * 0.25, z: d * 0.25 });
    const finger = (y: number, a: number, b: number, r: number, w: number, ring = false): void => {
      const pts = smooth([0, 0.35, 0.7, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y, Math.sin(e) * r], w: w * (1 - t * 0.18) };
      }), 8);
      k.add(sweep(pts, { sides: 14, ends: ["open", w * 0.45], side: [0, 1, 0] }), ring ? (_x, _y, z) => (z > 0.3 ? GOLD : shade(SKIN, 1.03)) : shade(SKIN, 1.03));
    };
    [-0.64, -0.21, 0.21, 0.64].forEach((y, i) => finger(y, 0.65, 3.85 - Math.abs(i - 1.5) * 0.14, 0.84, 0.22, i === 2));
    finger(0.54, -0.35, -2.0, 0.9, 0.22);
  });
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3, dress: Dress): void {
  const [x, y, z] = ankle;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  k.add(
    sweep(
      smooth([
        { at: [x, y - 0.012 * m.unit, z], w: 0.027 * m.leg },
        { at: mix(ankle, top, 0.55), w: 0.033 * m.leg },
        { at: top, w: 0.04 * m.leg },
      ], 14),
      { sides: 32, ends: ["open", 0] },
    ),
    dress.boots,
  );
  k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
    k.add(
      sweep(
        smooth([
          { at: [0, 0.022, -0.03], w: 0.02 * m.leg, h: 0.02 },
          { at: [0, 0.025, 0.004], w: 0.027 * m.leg, h: 0.025 },
          { at: [0, 0.015, 0.05], w: 0.027 * m.leg, h: 0.015 },
        ], 14),
        { sides: 28, ends: [0.008, 0.012], square: 2.6, turn: Math.PI / 6 },
      ),
      shade(dress.boots, 0.85),
    );
  });
}

function buildWeapon(k: Kit, f: Fit): void {
  const foot = -f.handR[1] / f.m.unit + 0.012;
  k.add(
    sweep(
      smooth([
        { at: [0, foot, 0], w: 0.013 },
        { at: [0.005, foot * 0.6, 0.002], w: 0.0118 },
        { at: [0.004, foot * 0.25, 0.003], w: 0.0115 },
        { at: [-0.002, 0.08, -0.002], w: 0.0125 },
        { at: [0.002, 0.18, 0.001], w: 0.0135 },
        { at: [0, 0.27, 0], w: 0.015 },
      ], 44),
      { sides: 36, ends: [0.004, 0.004] },
    ),
    (_x, y) => shade(0x9a7650, 0.92 + Math.sin(y * 75) * 0.08),
  );
  // Leather grip wrap + bronze butt ferrule + ornate gold lantern socket.
  k.add(lathe([[0.0135, -0.042], [0.015, -0.02], [0.0145, 0.02], [0.0135, 0.042]], 32, { ends: ["open", "open"] }), DARK_LEATHER);
  k.add(lathe([[0.009, foot - 0.008], [0.015, foot + 0.014]], 28, { ends: [0.003, "open"] }), GOLD, { shine: 0.78 });
  k.add(lathe(soft([[0.017, 0.255], [0.026, 0.268], [0.02, 0.286]], 14), 40), GOLD, { shine: 0.85 });

  // Caged arcane crystal orb (part "spark" at y = 0.342 matching ordinary pivot).
  k.group({ y: 0.342 }, () => {
    for (let i = 0; i < 3; i++) {
      k.add(new TorusGeometry(0.054, 0.0046, 20, 64), GOLD, { ry: (i * Math.PI) / 3, shine: 0.85 });
      k.add(new SphereGeometry(0.0055, 14, 10), shade(GOLD, 1.18), { x: Math.cos((i * Math.PI) / 3) * 0.054, z: Math.sin((i * Math.PI) / 3) * 0.054, shine: 0.9 });
    }
    // Four delicate filigree cradle struts supporting the armillary cage from the socket.
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      k.add(
        sweep(
          smooth([
            { at: [ca * 0.02, -0.056, sa * 0.02], w: 0.0032 },
            { at: [ca * 0.048, -0.028, sa * 0.048], w: 0.003 },
            { at: [ca * 0.054, 0, sa * 0.054], w: 0.0028 },
          ], 14),
          { sides: 14, ends: [0.002, 0.002] },
        ),
        GOLD,
        { shine: 0.85 },
      );
    }
    k.part("spark", [0, 0, 0], () => {
      k.add(shape.rock(0.036, 3), 0x9fdcff, { glow: true });
      k.add(new SphereGeometry(0.022, 16, 12), 0xe8f8ff, { glow: true });
    });
    k.add(lathe(soft([[0.014, 0.05], [0.008, 0.072], [0.002, 0.1]], 12), 32, { ends: ["open", 0.002] }), GOLD, { shine: 0.85 });
  });
}

function buildBook(k: Kit): void {
  // Open leather-bound arcane tome with brass corner mounts, arched parchment pages, ink script lines hugging the curve cleanly, and ribbon bookmark.
  k.group({ y: 0.043, z: 0.014, rx: 0.5, s: 1.12 }, () => {
    both((s) => {
      k.group({ rz: s * 0.16 }, () => {
        k.add(shape.box(0.088, 0.008, 0.118), 0xa8482f, { x: s * 0.045, y: 0 });
        const pageH = (t: number): number => 0.008 + Math.sin(t * 2.6) * 0.014;
        const pageT = Array.from({ length: 12 }, (_, i) => i / 11);
        const pageY = Array.from({ length: 10 }, (_, j) => 0.052 - (j / 9) * 0.104);
        const page = (y: number): V3[] => pageT.map((t) => [s * t * 0.08, pageH(t), y]);
        const rows = pageY.map(page);
        k.add(sheet(s > 0 ? rows : rows.map((r) => r.reverse()), 0.012), 0xfaf3dc);
        // Ink script lines curved cleanly over the arched page surface.
        for (const z of [-0.032, -0.013, 0.006, 0.025]) {
          k.add(
            sweep(
              [0.2, 0.35, 0.5, 0.65, 0.8, 0.92].map((t) => ({ at: [s * t * 0.08, pageH(t) + 0.0034, z] as V3, w: 0.0034, h: 0.0014 })),
              { sides: 8, ends: ["open", "open"], side: [0, 0, 1] },
            ),
            0x7c6c5c,
          );
        }
        // Illuminated crimson initial drop-cap hugging the page curve.
        if (s > 0) {
          k.add(
            sweep(
              [0.14, 0.24, 0.34].map((t) => ({ at: [s * t * 0.08, pageH(t) + 0.0038, -0.032] as V3, w: 0.0065, h: 0.0014 })),
              { sides: 8, ends: ["open", "open"], side: [0, 0, 1] },
            ),
            0xc8402f,
          );
        }
        for (const z of [-0.054, 0.054]) {
          k.add(shape.box(0.019, 0.012, 0.015), GOLD, { x: s * 0.082, y: 0, z, shine: 0.8 });
        }
      });
    });
    k.add(plate([[-0.006, -0.055], [0.006, -0.055], [0.006, 0.055], [-0.006, 0.055]], 0.003), 0xc8402f, { y: 0.012, z: 0.024, rx: HALF });
  });
}

function buildVaelen(k: Kit, banner: number): void {
  const m = M;
  const dress: Dress = { tunic: ROBE, sleeve: ROBE, cuff: ROBE, ...CLOTH };
  const reach = m.upper + m.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], hands.L, m.upper, m.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);
  const fit: Fit = { m, banner, handR: hands.R, handL: hands.L, dress, skin: SKIN, foreL: seen(left.end, left.mid), shaft: seen(hands.R, hands.L), trunk: -twist * 0.3, twoHands: false };
  const held = (hand: V3): { x: number; y: number; z: number; ry: number; s: number } => ({ x: hand[0], y: hand[1], z: hand[2], ry: -twist, s: m.unit });

  // Legs (right then left, matching soldier.ts).
  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      buildRobeHalf(k, fit, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end, mid, dress));
    });
  });

  // Upper body: chest -> tail, head, armR -> foreR -> weapon -> spark, armL -> foreL.
  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m, dress)));
    k.group({ ry: twist }, () => {
      const lean = m.lean ?? 0;
      k.group({ z: lean }, () => buildChestGear(k, lean === 0 ? fit : { ...fit, m: { ...m, shoulder: { ...m.shoulder, z: 0 } } }));
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m, banner)));

      const buildArm = (side: 1 | -1, handAt: V3, hint: V3, hold: (hand: V3) => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, handAt, m.upper, m.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              // 76-sided wide folded wizard sleeve with flared gold-trimmed bell cuff.
              const sleeveRings = smooth([
                up(-0.16, 0.03),
                up(0.2, 0.0385),
                up(0.86, 0.031),
                down(0.14, 0.034),
                down(0.55, 0.044),
                down(0.84, 0.052),
                down(0.88, 0.053),
              ], 56);
              const sleeveGeo = sweep(sleeveRings, { sides: 76, ends: [0.014 * m.arm, -0.03 * m.arm] });
              const sp = sleeveGeo.getAttribute("position");
              for (let j = 28; j < 56; j++) {
                const t = (j - 28) / 27;
                for (let i = 0; i < 76; i++) {
                  const idx = j * 76 + i;
                  const f = 1 + 0.07 * t * Math.cos((i / 76) * TAU * 5);
                  sp.setX(idx, sleeveRings[j]!.at[0] + (sp.getX(idx) - sleeveRings[j]!.at[0]) * f);
                  sp.setZ(idx, sleeveRings[j]!.at[2] + (sp.getZ(idx) - sleeveRings[j]!.at[2]) * f);
                }
              }
              sleeveGeo.computeVertexNormals();
              const past = (x: number, y: number, z: number): number =>
                ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (m.fore * m.fore);
              k.add(sleeveGeo, (x, y, z) => (past(x, y, z) > 0.78 ? GOLD : past(x, y, z) > 0.7 ? DARK : dress.cuff), { crisp: true });
            });
            buildHand(k, m, end, mid);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, turned(STANCE.elbowR, -twist), (handAt) => {
        k.part("weapon", handAt, () => k.group(held(handAt), () => buildWeapon(k, fit)));
      });
      buildArm(1, hands.L, hintL, (handAt) => {
        k.group(held(handAt), () => buildBook(k));
      });
    });
  });
}

export const vaelen: Finished = {
  gait: finished("vaelen")!.gait,
  build: (k, banner) => buildVaelen(k, banner),
};
