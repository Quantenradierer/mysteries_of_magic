// High-detail Riven (docs/art/high-detail.md): dervish hero in seamless 56-column whirling plum-and-sand
// double bell skirts with beaded gold trim, 8-wrap creased silk turban with ornate sarpech brooch and
// notched feathered plumes, striped neck-cloth with fringe, keen marksman's gaze and combed pointed beard,
// crossed-collar vest with tucked khanjar, twisted sash with fringed tails, strapped quiver, and laminated recurve bow.
import { SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { byCell, drape, gaze } from "../hero-form";
import { bracer, person, strand } from "../hero-kit-14";
import { both, CREAM, DARK_LEATHER, type Dress, type Fit, GOLD, type Measures, shade, STEEL } from "../soldier";

const HALF = Math.PI / 2;
const SKIN = 0x9c6540;
const PLUM = 0x8a3f72;
const DEEP = 0x6d3060;
const SAND = 0xf2e0b6;
const HAIR = 0x35262a;

const M = person({ s: 1.2, legs: 1.06, shoulder: 0.094, chest: [0.084, 0.06], waist: [0.064, 0.05], hip: 0.044, head: 0.069, arm: 1.02, leg: 1.05, reach: 1.02 });
const CLOTH: Pick<Dress, "legs" | "boots" | "belt"> = { legs: SAND, boots: 0xb8763c, belt: SAND };
const STANCE = { twist: -0.5, handR: [0.6, -0.04, 0.6] as V3, handL: [-0.3, 0.02, 0.94] as V3, elbowR: [-1, 0.05, 0.3] as V3, elbowL: [1, -0.7, 0] as V3, feet: { left: 0.05, right: -0.05 } };

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
const soft = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(profile.map(([w, y]) => ({ at: [0, y, 0], w })), n).map(({ at, w }) => [w, at[1]] as const);

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Sharp desert-warrior face with weathered cheekbones and slim jawline.
    k.add(
      sweep(
        smooth([
          { at: [0, -0.084, 0.018], w: 0.02, h: 0.018 },
          { at: [0, -0.064, 0.01], w: 0.041, h: 0.041 },
          { at: [0, -0.024, 0.004], w: 0.06, h: 0.062 },
          { at: [0, 0.024, 0], w: 0.065, h: 0.066 },
          { at: [0, 0.058, -0.004], w: 0.051, h: 0.053 },
        ], 10),
        { sides: 20, ends: [0.004, 0.014] },
      ),
      (x, y, z) => (z > 0.02 && Math.abs(x) > 0.024 && y > -0.05 && y < 0 ? shade(SKIN, 0.94) : SKIN),
    );
    k.add(sweep([{ at: [0, -0.13, -0.012], w: 0.036 }, { at: [0, -0.05, -0.006], w: 0.033 }], { sides: 14, ends: ["open", "open"] }), shade(SKIN, 0.88));

    // Aquiline nose with nostrils.
    k.add(
      sweep(
        smooth([
          { at: [0, 0.009, 0.062], w: 0.007, h: 0.007 },
          { at: [0, -0.012, 0.075], w: 0.0115, h: 0.011 },
          { at: [0, -0.025, 0.071], w: 0.0145, h: 0.011 },
        ], 6),
        { sides: 12, ends: ["open", 0.004] },
      ),
      shade(SKIN, 0.95),
    );
    both((s) => {
      k.add(new SphereGeometry(0.0065, 6, 4), shade(SKIN, 0.91), { x: s * 0.01, y: -0.024, z: 0.069 });
      // Keen focused marksman gaze with subtle upper eyelid.
      gaze(k, s, [0.028, -0.001, 0.0585], 0.0124, 0x1a1412, { tall: 0.94 });
      k.add(sweep([{ at: [s * 0.017, 0.007, 0.061], w: 0.0032 }, { at: [s * 0.028, 0.011, 0.062], w: 0.0035 }, { at: [s * 0.039, 0.006, 0.056], w: 0.0025 }], { sides: 5, side: [0, 1, 0] }), shade(SKIN, 0.86));
      // Fierce dark arched eyebrows.
      strand(k, [[s * 0.011, 0.012, 0.066], [s * 0.029, 0.03, 0.063], [s * 0.05, 0.033, 0.047]], [0.0055, 0.0068, 0.002], HAIR, { sides: 7, side: [0, 1, 0] });
      // Curled thin moustache & trimmed jawline sideburn beard.
      strand(k, [[-s * 0.001, -0.034, 0.075], [s * 0.026, -0.038, 0.069], [s * 0.047, -0.025, 0.057]], [0.0062, 0.0068, 0.0018], HAIR, { sides: 8, side: [0, 1, 0] });
      strand(k, [[s * 0.058, 0.008, 0.018], [s * 0.052, -0.032, 0.034], [s * 0.034, -0.062, 0.046]], [0.008, 0.009, 0.005], shade(HAIR, 0.96), { sides: 7, side: [0, 0, 1] });
    });

    // Sleek sculpted pointed black beard with combed groove ridges.
    const beardRings = smooth([
      { at: [0, -0.144, 0.067], w: 0.003, h: 0.003 },
      { at: [0, -0.106, 0.053], w: 0.021, h: 0.016 },
      { at: [0, -0.07, 0.036], w: 0.041, h: 0.032 },
      { at: [0, -0.042, 0.02], w: 0.057, h: 0.05 },
    ], 9);
    const bg = sweep(beardRings, { sides: 18, ends: [0.002, "open"] });
    const bp = bg.getAttribute("position");
    for (let j = 1; j < 9; j++) {
      for (let i = 1; i < 18; i += 2) {
        const idx = j * 18 + i;
        bp.setX(idx, beardRings[j]!.at[0] + (bp.getX(idx) - beardRings[j]!.at[0]) * 0.87);
        bp.setZ(idx, beardRings[j]!.at[2] + (bp.getZ(idx) - beardRings[j]!.at[2]) * 0.87);
      }
    }
    bg.computeVertexNormals();
    k.add(bg, (_x, y) => (y < -0.1 ? shade(HAIR, 1.15) : HAIR));
  });
}

function turban(k: Kit, f: Fit): void {
  inHead(k, f.m, () => {
    // Smooth turban crown base in bright owner's colour.
    k.add(
      sweep(
        smooth([
          { at: [0, 0.018, -0.008], w: 0.076, h: 0.073 },
          { at: [0, 0.05, -0.014], w: 0.1, h: 0.096 },
          { at: [0, 0.092, -0.02], w: 0.098, h: 0.094 },
          { at: [0, 0.126, -0.022], w: 0.068, h: 0.066 },
          { at: [0, 0.144, -0.022], w: 0.026, h: 0.026 },
        ], 10),
        { sides: 30, ends: ["open", 0.008] },
      ),
      f.banner,
    );

    // Seven smooth, tightly layered silk turban wraps with woven rib shading and gold edge trim.
    const wraps: readonly [tilt: number, y: number, r: number, w: number, c: number][] = [
      [0.34, 0.048, 0.101, 0.0165, f.banner],
      [-0.34, 0.054, 0.101, 0.0165, shade(f.banner, 1.1)],
      [0.25, 0.073, 0.099, 0.0145, shade(f.banner, 0.94)],
      [-0.22, 0.088, 0.097, 0.0155, SAND],
      [0.18, 0.102, 0.091, 0.0135, f.banner],
      [-0.16, 0.114, 0.083, 0.013, shade(f.banner, 1.08)],
      [0.12, 0.127, 0.069, 0.011, GOLD],
    ];
    for (const [tilt, y, r, w, c] of wraps) {
      k.group({ y, z: -0.016, rz: tilt, rx: -0.08 }, () =>
        k.add(
          sweep(
            Array.from({ length: 33 }, (_, i) => {
              const a = (i / 32) * TAU;
              return { at: [Math.sin(a) * r, 0, Math.cos(a) * r * 0.95] as V3, w, h: w * 0.76 };
            }),
            { sides: 10, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          c,
          { shine: c === GOLD ? 0.8 : 0.05 },
        ),
      );
    }

    // Ornate sarpech gold filigree brooch with bezel beads, faceted ruby, and 3 notched feathered plumes with quill spines.
    k.add(plate([[0, -0.03], [0.023, 0], [0, 0.03], [-0.023, 0]], 0.016, 0.0055), GOLD, { y: 0.066, z: 0.094, rx: -0.12, shine: 0.85 });
    for (const [bx, by] of [[0, 0.024], [0.017, 0], [0, -0.024], [-0.017, 0]] as const) {
      k.add(new SphereGeometry(0.0038, 6, 4), shade(GOLD, 1.18), { x: bx, y: 0.066 + by, z: 0.103, shine: 0.9 });
    }
    k.add(shape.gem(0.0145), 0xd8344a, { y: 0.067, z: 0.104, s: [0.8, 1.2, 0.6], shine: 0.65 });
    for (const [x, rz, long, c] of [
      [0, 0.02, 0.158, CREAM],
      [-0.012, 0.32, 0.122, PLUM],
      [0.012, -0.3, 0.122, PLUM],
    ] as const) {
      k.group({ x, y: 0.09, z: 0.086, rz, rx: -0.2 }, () => {
        // Central feather rachis spine + notched feather vane.
        k.add(
          sweep(
            smooth([
              { at: [0, 0, 0.001], w: 0.003 },
              { at: [0, long * 0.5, 0.002], w: 0.0024 },
              { at: [0, long * 0.96, -0.04], w: 0.0012 },
            ], 6),
            { sides: 5, ends: ["open", 0.001] },
          ),
          shade(c, 1.12),
        );
        k.add(
          sheet(
            [
              [[-0.004, 0, 0], [0, 0, 0.003], [0.004, 0, 0]],
              [[-0.017, long * 0.3, -0.002], [0, long * 0.3, 0.004], [0.017, long * 0.3, -0.002]],
              [[-0.021, long * 0.52, -0.004], [0, long * 0.52, 0.005], [0.021, long * 0.52, -0.004]],
              [[-0.013, long * 0.65, -0.008], [0, long * 0.65, 0.002], [0.018, long * 0.65, -0.008]], // feather notch
              [[-0.015, long * 0.84, -0.019], [0, long * 0.87, -0.013], [0.015, long * 0.84, -0.019]],
              [[-0.002, long, -0.045], [0, long, -0.045], [0.002, long, -0.045]],
            ],
            0.003,
          ),
          (_px, py) => shade(c, 0.93 + Math.sin(py * 210) * 0.08),
        );
      });
    }

    // Striped silk neck-cloth draping in 7 folds down the back with gold border and fringe tassels.
    drape(k, {
      y: 0.03,
      end: -0.262,
      top: 0.058,
      hem: 0.125,
      z: 0.072,
      back: 0.075,
      wrap: [0.03, 0.03],
      folds: 7,
      depth: 0.011,
      from: 0,
      colour: SAND,
      edge: 0.1,
      lining: shade(SAND, 0.7),
      pattern: (a, t) => (t > 0.9 || Math.abs(a) > 0.82 ? GOLD : t > 0.7 ? f.banner : SAND),
    });
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;
  k.add(
    sweep(
      smooth([
        { at: [0, w.y - 0.02 * u, 0], w: w.w * 1.04, h: w.h * 1.04 },
        { at: [0, w.y + 0.01, 0], w: w.w, h: w.h },
        { at: [0, c.y, 0.003], w: c.w, h: c.h },
        { at: [0, s.y + 0.004, 0], w: c.w * 0.97, h: c.h * 0.88 },
        { at: [0, s.y + 0.036 * u, 0], w: 0.042 * u, h: 0.038 * u },
      ], 11),
      { sides: 28, ends: ["open", "open"], square: 2.2 },
    ),
    dress.tunic,
  );

  // Crossed cream-sand silk collar lapels with delicate gold trim + clasp pin at chest cross.
  both((x) =>
    strand(
      k,
      [
        [x * 0.036 * u, s.y + 0.03 * u, 0.026 * u],
        [x * 0.03 * u, s.y - 0.02 * u, c.h * 0.98],
        [-x * 0.018 * u, c.y - 0.03 * u, c.h * 1.05],
        [-x * 0.05 * u, w.y + 0.014, w.h * 0.86],
      ],
      [0.012, 0.012, 0.012, 0.011],
      (_px, py) => (py < c.y - 0.01 * u && py > c.y - 0.025 * u ? GOLD : SAND),
      { flat: 0.45, sides: 10 },
    ),
  );
  k.add(new SphereGeometry(0.0085, 8, 5), GOLD, { y: c.y - 0.022 * u, z: c.h * 1.09, shine: 0.85 });

  // Triple-wound folded desert waist sash with twisted fold texture and gold piping.
  for (const [y, g] of [[-0.018, 1.09], [0.0, 1.07], [0.018, 1.06]] as const) {
    k.add(
      lathe([[1, -0.013 * u], [1.068, 0], [1, 0.013 * u]], 28, { ends: ["open", "open"], square: 2.2 }),
      y === 0 ? shade(dress.belt, 0.9) : dress.belt,
      { y: w.y + y * u, s: [w.w * g, 1, w.h * g] },
    );
  }

  // Curved ornamental khanjar dagger tucked diagonally into the front sash with gold hilt and ruby pommel.
  k.group({ x: -w.w * 0.36, y: w.y + 0.008, z: w.h * 1.15, rz: 0.65, rx: 0.08 }, () => {
    k.add(
      sweep(
        smooth([
          { at: [0, -0.068, 0], w: 0.006, h: 0.004 },
          { at: [0.015, -0.03, 0], w: 0.01, h: 0.006 },
          { at: [0.012, 0.01, 0], w: 0.013, h: 0.008 },
        ], 7),
        { sides: 10, ends: [0.002, "open"] },
      ),
      (_x, y) => (y < -0.045 ? GOLD : DARK_LEATHER),
      { shine: 0.55 },
    );
    k.add(shape.box(0.034, 0.006, 0.014), GOLD, { x: 0.011, y: 0.011, shine: 0.85 });
    k.add(lathe([[0.009, 0.012], [0.011, 0.045], [0.016, 0.058]], 12), GOLD, { x: 0.011, shine: 0.85 });
    k.add(shape.gem(0.0055), 0xd8344a, { x: 0.011, y: 0.06, z: 0.006, shine: 0.8 });
  });
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m } = f;
  const u = m.unit;

  // Ornate quiver with gold rim, embossed bands & studs, and 7 3-vane feathered arrows.
  k.group({ x: -m.waist.w * 1.05 - 0.05, y: m.waist.y + 0.005, z: -0.03, rz: 0.3, rx: -0.5, ry: f.trunk, s: u }, () => {
    k.add(lathe(soft([[0.024, -0.11], [0.03, -0.04], [0.038, 0.075]], 7), 20, { ends: [0.01, "open"] }), DEEP);
    k.add(lathe([[0.04, 0.056], [0.0425, 0.066], [0.04, 0.078]], 20, { ends: ["open", 0] }), GOLD, { shine: 0.8 });
    k.add(lathe([[0.0275, -0.085], [0.029, -0.07]], 18, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.add(new SphereGeometry(0.0032, 5, 4), shade(GOLD, 1.18), { x: Math.cos(a) * 0.042, y: 0.066, z: Math.sin(a) * 0.042, shine: 0.9 });
    }
    const feathers = [SAND, 0xc8402f, SAND, 0xc8402f, SAND, 0xc8402f, SAND];
    feathers.forEach((c, i) => {
      const a = (i / feathers.length) * TAU;
      const [x, z, y] = [Math.cos(a) * 0.021, Math.sin(a) * 0.021, 0.095 + (i % 2) * 0.014];
      k.add(shape.cylinder(0.0032, 0.0032, 0.05, 6), 0xc9a872, { x, y, z });
      for (const ry of [a, a + (TAU / 3), a + (2 * TAU) / 3]) {
        k.add(plate([[-0.012, -0.024], [0.012, -0.024], [0.012, 0.016], [0, 0.026], [-0.012, 0.016]], 0.003), c, { x, y: y + 0.036, z, ry });
      }
    });
  });

  // Flowing owner-colour sash tails at the hip with fluted cloth ripple & gold fringed tassels.
  for (const [x, long, z] of [[0.042, 0.15, 0], [0.062, 0.115, -0.01]] as const) {
    strand(
      k,
      [
        [x * u, m.waist.y - 0.01, m.waist.h * 1.05 + z],
        [x * 1.15 * u, m.waist.y - long * 0.25 * u, m.waist.h * 1.45 + z],
        [x * 1.25 * u, m.waist.y - long * 0.55 * u, m.waist.h * 1.72 + z],
        [x * 1.38 * u, m.waist.y - long * 0.85 * u, m.waist.h * 1.94 + z],
        [x * 1.4 * u, m.waist.y - long * u, m.waist.h * 2 + z],
      ],
      [0.012, 0.016, 0.019, 0.023, 0.025],
      (_a, y) => (y < m.waist.y - long * 0.88 * u ? GOLD : f.banner),
      { flat: 0.3, sides: 12 },
    );
  }
}

/** Seamless 28-column-per-half (56 around) bell skirt half with periodic cosine pleats (zero center-seam kink!). */
function buildBellSkirt(
  k: Kit,
  { m }: Fit,
  side: 1 | -1,
  { colour, trim, wide, deep, hem, edge, fold, follow, bell, gore, trimStuds = false }: {
    colour: number;
    trim: number;
    wide: number;
    deep: number;
    hem: number;
    edge: number;
    fold: number;
    follow: number;
    bell: number;
    gore: number;
    trimStuds?: boolean;
  },
): void {
  const { waist } = m;
  const top = waist.y - 0.002;
  const long = top - hem;
  const at = (t: number, a: number, f: number): V3 => {
    const grow = t ** bell;
    const r = 1 + f * fold * t;
    return [side * Math.max(0, Math.sin(a)) ** 0.92 * waist.w * (0.98 + (wide - 0.98) * grow) * r, top - t * long, Math.cos(a) * waist.h * (0.98 + (deep - 0.98) * grow) * r];
  };
  const n = 28;
  k.soft(
    (x, y) => Math.min(1, Math.abs(x) / (waist.w * 0.8)) * Math.min(1, Math.max(0, (top - y) / long)) * follow,
    () => {
      // Exact periodic wave (Math.cos(a * 6)) ensures smooth tangent at both front (a = 0) and back (a = PI)!
      const rows = [1, 1 - edge, 0.72, 0.44, 0.2, 0].map((t) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const a = (i / n) * Math.PI;
          return at(t, a, Math.cos(a * 6) * 0.85 - 0.25);
        }),
      );
      k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0), byCell(n, (j, i) => (j === 0 ? trim : i % 6 < 3 ? colour : gore)));
      if (trimStuds) {
        for (let i = 1; i < n; i += 2) {
          const a = (i / n) * Math.PI;
          const p = at(1 - edge * 0.5, a, Math.cos(a * 6) * 0.85 - 0.25);
          k.add(new SphereGeometry(0.0042, 6, 4), shade(GOLD, 1.18), { x: p[0], y: p[1], z: p[2], shine: 0.88 });
        }
      }
    },
  );
}

/** Articulated dervish hand with 4 fingers and thumb + embossed gold bracer with filigree studs. */
function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.027 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 12, 8), SKIN, { x: c * 0.25, z: d * 0.25 });
    const finger = (y: number, a: number, b: number, r: number, w: number): void => {
      const pts = [0, 0.35, 0.7, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y, Math.sin(e) * r], w: w * (1 - t * 0.18) };
      });
      k.add(sweep(pts, { sides: 7, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.03));
    };
    [-0.64, -0.21, 0.21, 0.64].forEach((y, i) => finger(y, 0.65, 3.85 - Math.abs(i - 1.5) * 0.14, 0.84, 0.22));
    finger(0.54, -0.35, -2.0, 0.9, 0.22);
  });
  bracer(k, at, from, 0.26, 0.5, 0.0295 * m.arm, GOLD, 0.82, 0.9);
  const bAt = mix(at, from, 0.38);
  k.add(new SphereGeometry(0.0045, 6, 4), shade(GOLD, 1.18), { x: bAt[0] + Math.sign(at[0]) * 0.029 * m.arm, y: bAt[1], z: bAt[2], shine: 0.9 });
}

/** Baggy harem trousers gathered into gold anklets and curled-toe desert slippers with gold tips. */
function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3, dress: Dress): void {
  const [x, y, z] = ankle;
  k.add(
    sweep(
      smooth([
        { at: [x, y + 0.004, z], w: 0.026 },
        { at: mix(ankle, knee, 0.35), w: 0.052 },
        { at: mix(ankle, knee, 0.7), w: 0.055 },
        { at: knee, w: 0.052 },
      ], 9),
      { sides: 20, ends: ["open", 0.02] },
    ),
    SAND,
  );
  k.add(lathe([[0.029, -0.008], [0.032, 0], [0.029, 0.008]], 16, { ends: ["open", "open"] }), GOLD, { x, y: y + 0.006, z, shine: 0.8 });
  k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.25, s: m.unit }, () => {
    k.add(
      sweep(
        smooth([
          { at: [0, 0.022, -0.03], w: 0.022, h: 0.02 },
          { at: [0, 0.026, 0.004], w: 0.028, h: 0.025 },
          { at: [0, 0.018, 0.05], w: 0.024, h: 0.016 },
          { at: [0, 0.03, 0.082], w: 0.011, h: 0.01 },
          { at: [0, 0.056, 0.082], w: 0.004, h: 0.004 },
        ], 10),
        { sides: 16, ends: [0.01, 0.003] },
      ),
      (_px, py, pz) => (pz > 0.072 && py > 0.032 ? GOLD : dress.boots),
    );
  });
}

function buildBow(k: Kit, f: Fit): void {
  // Laminated horn-and-wood recurve bow with gold tip ferrules, leather grip, and "string" + 3-vane "arrow".
  const nock: V3 = [-f.shaft[0], -f.shaft[1], -f.shaft[2]];
  const tip = 0.19;
  const back = 0.115;
  const recurve = 0.075;
  const thick = 1.15;
  const at = (t: number): V3 => {
    const a = Math.abs(t);
    return [0, t * tip, 0.012 - back * a * a + (a > 0.7 ? recurve * ((a - 0.7) / 0.3) ** 1.5 : 0)];
  };
  const steps = Array.from({ length: 25 }, (_, i) => -1 + (i / 24) * 2);
  k.add(
    sweep(
      steps.map((t) => ({ at: at(t), w: (0.0155 - Math.abs(t) * 0.0065) * thick, h: (0.0135 - Math.abs(t) * 0.005) * thick })),
      { sides: 14, ends: [0.006, 0.006] },
    ),
    (_x, _y, z) => (z > 0 ? 0x7a4a34 : 0x4e3022),
  );
  k.add(lathe(soft([[0.02, -0.034], [0.0215, 0], [0.02, 0.034]], 5), 16), DARK_LEATHER, { z: 0.012 });
  both((s) => {
    k.add(lathe([[0.021, -0.006], [0.021, 0.006]], 14), GOLD, { y: s * 0.038, z: 0.011, shine: 0.8 });
    k.add(sweep([{ at: at(s * 0.88), w: 0.0135 * thick }, { at: at(s * 1.02), w: 0.0125 * thick }], { sides: 12, ends: [0, 0.005] }), GOLD, { shine: 0.8 });
  });
  const end = (s: number): V3 => at(s * 0.93);
  k.part("string", nock, () => {
    k.soft(
      (_x, y) => 1 - Math.abs(y - nock[1]) / tip,
      () => both((s) => k.add(sweep([{ at: nock, w: 0.0036 }, { at: end(s), w: 0.0036 }], { sides: 6, ends: ["open", "open"] }), 0xf6f0e0)),
    );
    k.part("arrow", nock, () => {
      const head: V3 = [nock[0] * 0.2 - 0.012, nock[1] * 0.2 + 0.006, 0.1];
      k.add(sweep([{ at: nock, w: 0.0062 }, { at: head, w: 0.0062 }], { sides: 10 }), CREAM);
      k.add(shape.cone(0.0165, 0.052, 6), STEEL, { x: head[0], y: head[1], z: head[2] + 0.022, rx: HALF, shine: 0.88 });
      for (const rz of [0, TAU / 3, (2 * TAU) / 3]) {
        k.add(shape.box(0.03, 0.004, 0.045), 0xc8402f, { x: nock[0] * 0.88, y: nock[1] * 0.88, z: nock[2] + 0.034, rz });
      }
    });
  });
}

function buildRiven(k: Kit, banner: number): void {
  const m = M;
  const dress: Dress = { tunic: PLUM, sleeve: PLUM, cuff: SAND, ...CLOTH };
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
      k.add(
        sweep(
          smooth([
            { at: lerp(hip, mid, 0.1), w: 0.036 * m.leg },
            { at: lerp(hip, mid, 0.45), w: 0.039 * m.leg },
            { at: lerp(hip, mid, 1.05), w: 0.031 * m.leg },
          ], 7),
          { sides: 16, ends: ["open", 0.015 * m.leg] },
        ),
        dress.legs,
      );
      buildBellSkirt(k, fit, side, { colour: PLUM, trim: GOLD, wide: 2.75, deep: 3.1, hem: m.waist.y - 0.165 * m.unit, edge: 0.1, fold: 0.11, follow: 0.4, bell: 0.7, gore: DEEP, trimStuds: true });
      buildBellSkirt(k, fit, side, { colour: SAND, trim: DEEP, wide: 2.15, deep: 2.45, hem: m.waist.y - 0.2 * m.unit, edge: 0.12, fold: 0.07, follow: 0.55, bell: 0.7, gore: SAND });
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end, mid, dress));
    });
  });

  // Upper body: chest -> head, armR -> foreR, armL -> foreL -> string -> arrow.
  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m, dress)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit);
      k.group({ ry: -twist }, () =>
        k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => {
          buildHead(k, m);
          turban(k, fit);
        }),
      );

      const buildArm = (side: 1 | -1, handAt: V3, hint: V3, hold: (hand: V3) => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, handAt, m.upper, m.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
        const past = (x: number, y: number, z: number): number =>
          ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (m.fore * m.fore);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const armRings = smooth([
                up(-0.16, 0.03),
                up(0.2, 0.041),
                up(0.86, 0.032),
                down(0.15, 0.033),
                down(0.42, 0.034),
                down(0.82, 0.0245),
              ], 13);
              k.add(sweep(armRings, { sides: 22, ends: [0.014 * m.arm, "open"] }), (x, y, z) => (past(x, y, z) > 0.145 ? dress.cuff : dress.sleeve), { crisp: true });
            });
            buildHand(k, m, end, mid);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, turned(STANCE.elbowR, -twist), () => {});
      buildArm(1, hands.L, hintL, (handAt) => {
        k.group(held(handAt), () => buildBow(k, fit));
      });
    });
  });
}

export const riven: Finished = {
  gait: finished("riven")!.gait,
  build: (k, banner) => buildRiven(k, banner),
};
