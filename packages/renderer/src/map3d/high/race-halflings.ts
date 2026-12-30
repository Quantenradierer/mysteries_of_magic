// High-detail Halflings (docs/art/high-detail.md): chubby rosy face, thick sculpted curls, pointed ears,
// folded rustic tunic with laced collar and belt pouch, articulated hands, and broad hairy feet with toes.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { HALFLINGS } from "../figures/halflings";
import { WALKER } from "../figures/settlers";
import { inHead, rosy } from "../figures/body";
import { both, CREAM, DARK_LEATHER, type Dress, type EquipmentSet, GOLD, LEATHER, type Measures, type Race, shade, soldier, withLeg } from "../figures/soldier";

export const limit = 6500;

const SKIN = 0xf0bf93;
const HAIR = 0xa0622c;
const TAU = Math.PI * 2;

const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

const softProfile = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(profile.map(([w, y]) => ({ at: [0, y, 0], w })), n).map(({ at, w }) => [w, at[1]] as const);

const links = (colour: number, cell = 0.007, round = 22): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.88 : 1.05);

function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.6) - 0.3);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

/** Splits a closed skirt sweep along x = 0 so left and right halves follow each leg cleanly. */
function splitHalves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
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

/** A sculpted lock/curl of halfling hair along a curved path, tucked cleanly at both ends. */
function curl(k: Kit, pts: readonly V3[], w0: number, colour: number, sides = 7): void {
  const rings: Ring[] = pts.map((at, i) => {
    const t = i / (pts.length - 1);
    const w = w0 * (0.62 + Math.sin(t * Math.PI) * 0.52) * (1 - t * 0.25);
    return { at, w, h: w * 0.9 };
  });
  k.add(
    sweep(smooth(rings, 7), { sides, ends: ["open", w0 * 0.25], side: [0, 1, 0] }),
    (_x, y) => (y < pts[0]![1] ? shade(colour, 0.88) : colour),
  );
}

function buildHead(k: Kit, m: Measures, covered: "none" | "hair" | "helmet"): void {
  inHead(k, m, () => {
    // Chubby sculpted skull with fuller cheeks and rounded chin.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.082, 0.016], w: 0.029, h: 0.024 },
            { at: [0, -0.064, 0.01], w: 0.055, h: 0.048 },
            { at: [0, -0.026, 0.005], w: 0.068, h: 0.064 },
            { at: [0, 0.02, 0], w: 0.069, h: 0.067 },
            { at: [0, 0.058, -0.004], w: 0.053, h: 0.055 },
          ],
          8,
        ),
        { sides: covered === "helmet" ? 12 : 16, ends: [0.008, 0.016] },
      ),
      rosy(SKIN),
    );
    if (covered !== "helmet") {
      k.add(sweep([{ at: [0, -0.115, -0.008], w: 0.032 }, { at: [0, -0.05, -0.004], w: 0.03 }], { sides: 10, ends: ["open", "open"] }), shade(SKIN, 0.86));
    }

    // Perky round button nose with nostrils/wings.
    k.add(
      sweep(
        [
          { at: [0, 0.006, 0.063], w: 0.0052, h: 0.0052 },
          { at: [0, -0.011, 0.072], w: 0.0105, h: 0.0105 },
          { at: [0, -0.018, 0.075], w: 0.012, h: 0.01 },
          { at: [0, -0.025, 0.066], w: 0.007, h: 0.006 },
        ],
        { sides: 8, ends: ["open", 0.002] },
      ),
      0xe79a78,
    );
    both((s) => k.add(new SphereGeometry(0.0052, 6, 4), shade(0xe79a78, 0.94), { x: s * 0.0085, y: -0.018, z: 0.068 }));

    both((s) => {
      // Big friendly eyes.
      if (covered !== "helmet") {
        k.add(new SphereGeometry(0.0132, 9, 6), 0xf5efe4, { x: s * 0.027, y: 0.001, z: 0.0585, s: [1.05, 1.05, 0.52] });
        k.add(new SphereGeometry(0.009, 8, 5), 0x5c3a21, { x: s * 0.0265, y: 0.001, z: 0.0622, s: [0.95, 1.05, 0.48] });
        k.add(new SphereGeometry(0.0056, 7, 4), 0x1b120c, { x: s * 0.0265, y: 0.001, z: 0.0644, s: [0.95, 1.05, 0.42] });
        k.add(shape.gem(0.0033), 0xffffff, { x: s * 0.0265 + 0.004, y: 0.006, z: 0.0664 });
        // Warm upper eyelid & lash rim + expressive eyebrow.
        k.add(
          sweep(
            [-1, 0, 1].map((t) => ({
              at: [s * 0.027 + t * 0.013, 0.012 - Math.abs(t) * 0.005, 0.0612 - Math.abs(t) * 0.005] as V3,
              w: 0.0032,
              h: 0.0034,
            })),
            { sides: 5, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          shade(SKIN, 0.8),
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.014, 0.021, 0.064], w: 0.0042, h: 0.0035 },
                { at: [s * 0.028, 0.027, 0.062], w: 0.0045, h: 0.0035 },
                { at: [s * 0.043, 0.022, 0.054], w: 0.003, h: 0.0028 },
              ],
              5,
            ),
            { sides: 5, ends: [0.001, 0.001], side: [0, 1, 0] },
          ),
          HAIR,
        );
      } else {
        k.add(new SphereGeometry(0.012, 7, 5), 0x2a1c14, { x: s * 0.027, y: 0.0, z: 0.0595, s: [0.95, 1.2, 0.55] });
        k.add(shape.gem(0.0034), 0xffffff, { x: s * 0.027 + 0.004, y: 0.005, z: 0.065 });
      }

      // Sculpted pointed halfling ears with inner hollow.
      if (covered !== "hair") {
        k.group({ x: s * 0.068, y: -0.002, z: -0.002, ry: -s * 0.25, rz: -s * 0.18 }, () => {
          k.add(
            sweep(
              [
                { at: [0, -0.016, 0], w: 0.007, h: 0.011 },
                { at: [s * 0.014, 0.002, -0.003], w: 0.006, h: 0.013 },
                { at: [s * 0.025, 0.022, -0.008], w: 0.0035, h: 0.006 },
                { at: [s * 0.029, 0.032, -0.011], w: 0.0015, h: 0.0015 },
              ],
              { sides: 6, ends: ["open", 0.001], side: [0, 0, 1] },
            ),
            SKIN,
          );
          k.add(shape.gem(0.0055), shade(SKIN, 0.85), { x: s * 0.01, y: 0.002, z: 0.003, s: [0.9, 1.4, 0.5] });
        });
      }
    });

    // Cheerful lips when not helmeted.
    if (covered !== "helmet") {
      k.add(
        sweep(
          [-0.018, -0.008, 0, 0.008, 0.018].map((x): Ring => ({
            at: [x, -0.044 + Math.abs(x) * 0.18, 0.062 - x * x * 13],
            w: Math.abs(x) > 0.012 ? 0.0018 : 0.0036,
          })),
          { sides: 5, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        0xb35d49,
      );
    }

    if (covered !== "none") return;

    // Thick wavy hair cap hugging back, crown and nape, plus lush tousled halfling curls!
    const baseCap = sweep(
      smooth(
        [
          { at: [0, -0.058, -0.026], w: 0.058, h: 0.038 },
          { at: [0, -0.01, -0.022], w: 0.075, h: 0.056 },
          { at: [0, 0.035, -0.012], w: 0.078, h: 0.07 },
          { at: [0, 0.068, -0.006], w: 0.066, h: 0.065 },
          { at: [0, 0.088, -0.004], w: 0.036, h: 0.038 },
        ],
        7,
      ),
      { sides: 16, ends: [0.006, 0.016] },
    );
    const hp = baseCap.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < hp.count; i++) {
      const [x, y, z] = [hp.getX(i), hp.getY(i), hp.getZ(i)];
      const wave = 1 + 0.075 * Math.sin(Math.atan2(z, x) * 9 + y * 55);
      hp.setXYZ(i, x * wave, y, z * wave);
    }
    baseCap.computeVertexNormals();
    k.add(baseCap, (_x, y, z) => (y < -0.02 || z < -0.04 ? shade(HAIR, 0.84) : HAIR));

    // Clustered tousled curls across forehead fringe, temples, crown, sides and back.
    both((s) => {
      curl(k, [[s * 0.052, 0.042, 0.022], [s * 0.074, 0.026, 0.024], [s * 0.07, 0.006, 0.016]], 0.022, shade(HAIR, 1.12));
      curl(k, [[s * 0.038, 0.062, 0.036], [s * 0.056, 0.052, 0.048], [s * 0.046, 0.036, 0.056]], 0.022, shade(HAIR, 1.16));
      curl(k, [[s * 0.012, 0.072, 0.04], [s * 0.024, 0.062, 0.056], [s * 0.012, 0.048, 0.064]], 0.02, HAIR);
      curl(k, [[s * 0.052, 0.06, -0.014], [s * 0.076, 0.042, -0.024], [s * 0.07, 0.014, -0.036]], 0.023, shade(HAIR, 1.08));
      curl(k, [[s * 0.032, 0.08, -0.012], [s * 0.052, 0.074, -0.038], [s * 0.038, 0.048, -0.062]], 0.024, shade(HAIR, 1.14));
      curl(k, [[s * 0.044, 0.012, -0.048], [s * 0.052, -0.016, -0.058], [s * 0.036, -0.046, -0.052]], 0.021, shade(HAIR, 0.92));
      curl(k, [[s * 0.022, 0.088, 0.012], [s * 0.034, 0.092, -0.012], [s * 0.024, 0.074, -0.038]], 0.021, shade(HAIR, 1.16));
    });
    // Crown center curls visible from game view.
    curl(k, [[-0.012, 0.09, 0.024], [0.002, 0.098, 0.008], [0.014, 0.09, -0.014]], 0.023, shade(HAIR, 1.18));
    curl(k, [[0.006, 0.078, -0.024], [0, 0.056, -0.056], [-0.008, 0.022, -0.072]], 0.023, HAIR);
    curl(k, [[-0.008, 0.024, -0.068], [0.006, -0.01, -0.072], [0, -0.044, -0.062]], 0.02, shade(HAIR, 0.9));
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress, mounted: boolean): void {
  const { waist, chest, shoulder, unit } = m;
  const hem = mounted ? waist.y - 0.045 * unit : waist.y - 0.074 * unit;
  const trim = 0xf1e2c0;
  const edge = 0.015 * unit;
  const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
  const hips: Ring = { at: [0, waist.y - 0.03 * unit, 0], w: waist.w * 1.14, h: waist.h * 1.14 };

  const colour = (_x: number, y: number): number => (!mounted && y < hem + edge ? trim : dress.tunic);

  // Smooth upper tunic with subtle chest/waist tailoring.
  const upper = sweep(
    smooth(
      [
        ...(mounted ? [hips] : []),
        middle,
        { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
        { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.87 },
        { at: [0, shoulder.y + 0.036 * unit, 0], w: 0.044 * unit, h: 0.04 * unit },
      ],
      8,
    ),
    { sides: 20, ends: ["open", "open"], square: 2.3 },
  );
  k.add(upper, colour, { crisp: true });

  // Rolled cream collar around the neck + front laced opening.
  k.add(
    lathe(
      softProfile(
        [
          [1.0, -0.006],
          [1.14, 0],
          [1.0, 0.006],
        ],
        4,
      ),
      16,
      { ends: ["open", "open"] },
    ),
    trim,
    { y: shoulder.y + 0.028 * unit, s: [0.048 * unit, 1, 0.043 * unit] },
  );
  // Laced collar slit with dark shadow backing at front chest.
  k.add(shape.box(0.01 * unit, 0.042 * unit, 0.005), shade(dress.tunic, 0.65), { y: shoulder.y + 0.002 * unit, z: chest.h * 0.94 + 0.003 });
  for (let i = 0; i < 3; i++) {
    const ly = shoulder.y + (0.016 - i * 0.012) * unit;
    const lz = chest.h * 0.94 + 0.005;
    k.add(shape.box(0.017 * unit, 0.0035 * unit, 0.004), trim, { y: ly, z: lz, rz: i % 2 ? 0.25 : -0.25 });
  }
  // Tailored shoulder seam piping.
  both((s) => {
    k.add(
      sweep(
        [
          { at: [s * 0.04 * unit, shoulder.y + 0.03 * unit, 0.004], w: 0.0035 * unit },
          { at: [s * shoulder.x * 0.88, shoulder.y + 0.012 * unit, 0.002], w: 0.0035 * unit },
        ],
        { sides: 4, ends: ["open", "open"] },
      ),
      shade(dress.tunic, 0.84),
    );
  });

  // Folded tunic skirt split into left/right halves so knees never clip during walks.
  if (!mounted) {
    const skirt = folds(
      sweep(
        [
          { at: [0, hem, 0], w: waist.w * 1.28, h: waist.h * 1.32 },
          { at: [0, hem + edge * 0.7, 0], w: waist.w * 1.26, h: waist.h * 1.3 },
          { at: [0, hem + edge, 0], w: waist.w * 1.24, h: waist.h * 1.27 },
          { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
          { ...middle, at: [0, waist.y - 0.01 * unit, 0] },
        ],
        { sides: 20, ends: ["open", "open"], square: 2.3 },
      ),
      7,
      (y) => 0.09 * Math.min(1, Math.max(0, (waist.y - 0.01 * unit - y) / (waist.y - hem))),
    );
    splitHalves(skirt).forEach((half, right) => {
      k.follow(right ? "legR" : "legL", withLeg(m), () => k.add(half, colour, { crisp: true }));
    });
  }

  // Bevelled leather belt with brass buckle, studs, hanging tongue and rustic hip pouch.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(
    lathe([[1, -0.013 * unit], [1.07, -0.01 * unit], [1.07, 0.01 * unit], [1, 0.013 * unit]], 20, { square: 2.3, ends: ["open", "open"] }),
    dress.belt,
    { y: waist.y, s },
  );
  if (!mounted) {
    const front = waist.h * 1.12;
    const brass = 0xcf9a4a;
    // Open-frame brass buckle + tongue.
    for (const [w, h, x, y] of [
      [0.032, 0.0055, 0, 0.014],
      [0.032, 0.0055, 0, -0.014],
      [0.0055, 0.028, 0.014, 0],
      [0.0055, 0.028, -0.014, 0],
      [0.016, 0.0035, 0.005, 0],
    ] as const) {
      k.add(shape.box(w, h, 0.006), brass, { x: x * unit, y: waist.y + y * unit, z: front, s: unit, shine: 0.65 });
    }
    k.add(
      sheet(
        [
          [[0.018 * unit, waist.y + 0.003 * unit, front - 0.003], [0.03 * unit, waist.y + 0.003 * unit, front - 0.004]],
          [[0.022 * unit, waist.y - 0.024 * unit, front + 0.003], [0.033 * unit, waist.y - 0.024 * unit, front + 0.001]],
          [[0.025 * unit, waist.y - 0.044 * unit, front + 0.009], [0.034 * unit, waist.y - 0.042 * unit, front + 0.007]],
        ],
        0.003,
      ),
      shade(dress.belt, 1.15),
    );
    // Brass rivets around the belt.
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * TAU;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      if (d > 0.75 && Math.abs(c) < 0.35) continue;
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      k.add(new SphereGeometry(0.0036 * unit, 5, 4), brass, { x: c * f * s[0] * 1.07, y: waist.y, z: d * f * s[2] * 1.07, shine: 0.7 });
    }
    // Small belt pouch on right hip.
    k.group({ x: -waist.w * 0.86, y: waist.y - 0.022 * unit, z: waist.h * 0.82, ry: -0.78, s: unit }, () => {
      k.add(sweep([{ at: [0, -0.02, 0], w: 0.017, h: 0.011 }, { at: [0, 0, 0], w: 0.02, h: 0.014 }, { at: [0, 0.016, 0], w: 0.015, h: 0.009 }], { sides: 7, square: 3, ends: [0.003, 0.002] }), LEATHER);
      k.add(sweep([{ at: [0, 0.014, 0.011], w: 0.016, h: 0.003 }, { at: [0, -0.004, 0.014], w: 0.014, h: 0.003 }, { at: [0, -0.011, 0.013], w: 0.006, h: 0.003 }], { sides: 4, ends: ["open", 0.002] }), DARK_LEATHER);
      k.add(shape.gem(0.0042), brass, { y: -0.008, z: 0.017, shine: 0.65 });
    });
  }
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.028 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.86, 7, 5), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
      void k.add(
        sweep(
          [0, 0.25, 0.55, 0.8, 1].map((t): Ring => {
            const e = wrist + a + (b - a) * t;
            return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.16) * (1 + 0.08 * Math.cos(t * 12)) };
          }),
          { sides: 5, ends: ["open", w * 0.45], side: [0, 1, 0] },
        ),
        shade(SKIN, 1.03),
      );
    [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.6) * 0.15, 0.86, 0.26));
    finger(0.55, -0.4, -2.05, 0.92, 0.27, 0.15);
  });
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3, dress: Dress, mounted: boolean): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  const side = Math.sign(x) || 1;
  const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const cuffAt = mix(ankle, knee, 0.28);

  // Bare skin ankle smoothly joining the trousered calf.
  k.add(
    sweep(
      [
        { at: [x, y - 0.012 * u, z], w: 0.021 * m.leg },
        { at: mix(ankle, knee, 0.16), w: 0.0235 * m.leg },
        { at: mix(ankle, knee, 0.34), w: 0.025 * m.leg },
      ],
      { sides: 10, ends: ["open", "open"] },
    ),
    SKIN,
  );

  // Upper trousered calf with crisp horizontal rolled cuff above the bare ankle.
  k.add(
    sweep(
      smooth(
        [
          { at: [cuffAt[0], cuffAt[1] - 0.004, cuffAt[2]], w: 0.0385 * m.leg },
          { at: [cuffAt[0], cuffAt[1] + 0.01, cuffAt[2]], w: 0.0405 * m.leg },
          { at: [cuffAt[0], cuffAt[1] + 0.018, cuffAt[2]], w: 0.0365 * m.leg },
          ...(mounted ? [] : [{ at: mix(ankle, knee, 0.64), w: 0.038 * m.leg }]),
          { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.0335 * m.leg },
        ],
        7,
      ),
      { sides: 12, ends: [0.002, 0.014 * m.leg] },
    ),
    (_px, py) => (py < cuffAt[1] + 0.016 ? shade(dress.legs, 1.18) : dress.legs),
    { crisp: true },
  );

  // Broad bare hairy halfling foot with 5 sculpted toes and feathered instep hair.
  k.group({ x, y: y - 0.04 * u, z, ry: side * 0.22, s: u }, () => {
    const footBody = smooth(
      [
        { at: [0, 0.022, -0.038], w: 0.023 * m.leg, h: 0.019 },
        { at: [0, 0.025, -0.006], w: 0.034 * m.leg, h: 0.023 },
        { at: [0, 0.019, 0.034], w: 0.041 * m.leg, h: 0.016 },
        { at: [0, 0.013, 0.056], w: 0.039 * m.leg, h: 0.011 },
      ],
      6,
    );
    k.add(sweep(footBody, { sides: 10, ends: [0.009, 0.006], square: 2.5 }), (_px, py) => (py < 0.006 ? shade(SKIN, 0.85) : SKIN));

    // Five toes (big toe on inner side: -side * x).
    const toeSpecs: readonly [offset: number, len: number, w: number][] = [
      [-1.35, 0.026, 0.0095],
      [-0.58, 0.025, 0.0075],
      [0.12, 0.022, 0.007],
      [0.78, 0.019, 0.0064],
      [1.38, 0.015, 0.0058],
    ];
    for (const [idx, len, tw] of toeSpecs) {
      const tx = side * idx * 0.0155 * m.leg;
      const tz = 0.054 - Math.abs(idx) * 0.004;
      k.add(
        sweep(
          [
            { at: [tx, 0.011, tz], w: tw, h: tw * 0.85 },
            { at: [tx * 1.04, 0.0085, tz + len * 0.6], w: tw * 0.92, h: tw * 0.78 },
            { at: [tx * 1.06, 0.007, tz + len], w: tw * 0.68, h: tw * 0.6 },
          ],
          { sides: 5, ends: ["open", tw * 0.35] },
        ),
        shade(SKIN, 1.02),
      );
      k.add(shape.gem(tw * 0.42), 0xf7dfc9, { x: tx * 1.05, y: 0.0115, z: tz + len * 0.82, s: [0.9, 0.35, 1.1] });
    }

    // Feathered fluffy hair tuft nestled along the top of the foot.
    for (const [ox, oz, w, len] of [
      [-0.011, 0.016, 0.0095, 0.018],
      [0.009, 0.018, 0.01, 0.02],
      [0, 0.032, 0.011, 0.02],
    ] as const) {
      curl(
        k,
        [
          [ox * 0.9, 0.027, oz - 0.006],
          [ox, 0.0285, oz + len * 0.5],
          [ox * 1.05, 0.021, oz + len],
        ],
        w,
        HAIR,
        5,
      );
    }
  });
}

export const race: Race = {
  ...HALFLINGS,
  fine: { sides: 12, rings: 12, relief: 0.025, sleeve: (c) => links(c) },
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
  own: {
    settlers: {
      covers: "hair",
      head(k, f) {
        WALKER.head!(k, f);
        inHead(k, f.m, () => {
          k.add(sweep([{ at: [0, -0.062, -0.028], w: 0.06, h: 0.038 }, { at: [0, 0.03, -0.016], w: 0.078, h: 0.06 }], { sides: 12, ends: [0.006, "open"] }), HAIR);
          both((s) => {
            curl(k, [[s * 0.054, 0.026, 0.022], [s * 0.068, 0.014, 0.024], [s * 0.062, -0.002, 0.018]], 0.016, shade(HAIR, 1.12));
            curl(k, [[s * 0.018, 0.026, 0.054], [s * 0.028, 0.014, 0.058], [s * 0.016, 0.006, 0.058]], 0.014, shade(HAIR, 1.1));
          });
        });
      },
    },
    spearmen: {
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe(softProfile([[0.074, 0.022], [0.068, 0.058], [0.044, 0.098]], 6), 14, { ends: ["open", 0.012] }), LEATHER, { z: -0.004 });
          k.add(lathe(softProfile([[0.066, 0.016], [0.114, 0.012], [0.07, 0.026]], 5), 16, { ends: ["open", "open"] }), shade(LEATHER, 1.12), { z: -0.002 });
          k.add(lathe([[0.078, 0.022], [0.073, 0.044]], 14, { ends: ["open", "open"] }), f.banner, { z: -0.004 });
          k.add(sweep(smooth([{ at: [0.068, 0.034, -0.01], w: 0.006, h: 0.004 }, { at: [0.088, 0.09, -0.036], w: 0.018, h: 0.004 }, { at: [0.084, 0.13, -0.074], w: 0.002 }], 6), { sides: 6, side: [0, 0, 1] }), CREAM);
          k.add(sweep([{ at: [0, -0.062, -0.028], w: 0.058, h: 0.036 }, { at: [0, 0.024, -0.016], w: 0.075, h: 0.058 }], { sides: 12, ends: [0.006, "open"] }), HAIR);
          both((s) => curl(k, [[s * 0.056, 0.018, 0.018], [s * 0.068, 0.004, 0.016], [s * 0.06, -0.012, 0.012]], 0.015, shade(HAIR, 1.1)));
        });
      },
    },
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, HALFLINGS, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
