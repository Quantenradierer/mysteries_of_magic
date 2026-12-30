// Very-high-detail Torvald: giant clansfolk hero with 48-sided sculpted musculature,
// fierce face under heavy brows, 72-sided layered combed mane and interwoven 3-strand beard braids,
// ruby gold circlet, multi-row shaggy wolf-fur mantle (178 locks), 72-sided pleated kilt with fur pelt,
// laced fur boots, and notched bearded axes.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { inHead, mix, ragged } from "../body";
import type { Finished } from "../finished";
import { CREST, drape, gaze, hair } from "../hero-form";
import { bracer, person, strand } from "../hero-kit-14";
import { lock } from "../pelt";
import { both, DARK_LEATHER, type Dress, type Fit, GOLD, LEATHER, type Measures, shade, STEEL, withLeg } from "../soldier";

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const SKIN = 0xe0a67c;
const HAIR = 0xe9bd5a;
const FUR = 0xa58468;
const PELT = 0x8f4a38;
const EDGE_STEEL = 0xe8eef4;
const IRON = 0x7e8894;

const M = person({
  s: 1.4,
  legs: 1,
  shoulder: 0.128,
  chest: [0.116, 0.078],
  waist: [0.083, 0.062],
  hip: 0.055,
  head: 0.066,
  headZ: 0.022,
  arm: 1.45,
  leg: 1.25,
  reach: 1.1,
  neck: 0.098,
});
const CLOTH: Pick<Dress, "legs" | "boots" | "belt"> = { legs: 0x8a6a4c, boots: 0x80603f, belt: 0x6e452a };
const STANCE = {
  twist: -0.18,
  handR: [-0.56, -0.5, 0.5] as V3,
  handL: [0.5, -0.62, 0.48] as V3,
  elbowR: [-1, -0.4, -0.5] as V3,
  elbowL: [1, -0.4, -0.4] as V3,
  feet: { left: 0.05, right: -0.045 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

const soft = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(
    profile.map(([w, y]) => ({ at: [0, y, 0], w })),
    n,
  ).map(({ at, w }) => [w, at[1]] as const);

function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.6) - 0.35);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

function splitHalves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1): BufferGeometry => {
    const [pts, nrms]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        pts.push(p.getX(j), p.getY(j), p.getZ(j));
        nrms.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    return new BufferGeometry()
      .setAttribute("position", new BufferAttribute(new Float32Array(pts), 3))
      .setAttribute("normal", new BufferAttribute(new Float32Array(nrms), 3));
  };
  return [half(1), half(-1)];
}

/** Grooved blond beard lock with side furrows and highlighted ridge. */
function beardLock(k: Kit, x: number, w: number, end: number, out: number): void {
  const steps = 24;
  const sides = 30;
  const rings = smooth(
    [
      { at: [x * 0.72, -0.026, 0.044 - Math.abs(x) * 0.35], w: w * 0.85, h: 0.017 },
      { at: [x, -0.064, 0.058 - Math.abs(x) * 0.32], w, h: 0.023 },
      { at: [x * 0.94, (-0.064 + end) / 2, 0.066 + out - Math.abs(x) * 0.25], w: w * 0.82, h: 0.021 },
      { at: [x * 0.82, end, 0.062 + out - Math.abs(x) * 0.15], w: w * 0.25, h: 0.009 },
    ],
    steps,
  );
  const g = sweep(rings, { sides, ends: [0.004, 0.01] });
  const p = g.getAttribute("position");
  for (let j = 0; j < steps; j++) {
    for (let i = 1; i < sides; i += 2) {
      const idx = j * sides + i;
      p.setX(idx, rings[j]!.at[0] + (p.getX(idx) - rings[j]!.at[0]) * 0.86);
      p.setZ(idx, rings[j]!.at[2] + (p.getZ(idx) - rings[j]!.at[2]) * 0.86);
    }
  }
  g.computeVertexNormals();
  k.add(g, (_px, y) => (y < -0.095 ? shade(HAIR, 1.06) : shade(HAIR, 0.94)));
}

/** Interwoven 3-strand helix beard braid bound with an embossed gold ring and frayed tassel. */
function trueBraid(k: Kit, line: readonly V3[], w: number): void {
  const steps = 56;
  const at = (t: number): V3 => {
    const u = t * (line.length - 1);
    const j = Math.min(line.length - 2, Math.floor(u));
    return mix(line[j]!, line[j + 1]!, u - j);
  };
  for (let sIdx = 0; sIdx < 3; sIdx++) {
    const phase = (sIdx * TAU) / 3;
    const pts: Ring[] = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      const c = at(t);
      const r = w * 0.3 * (1 - t * 0.22);
      const ang = t * Math.PI * 6.5 + phase;
      return { at: [c[0] + Math.cos(ang) * r, c[1], c[2] + Math.sin(ang) * r * 0.85], w: w * 0.48 * (1 - t * 0.2) };
    });
    k.add(sweep(pts, { sides: 20, ends: ["open", 0.004] }), shade(HAIR, sIdx === 0 ? 1.08 : sIdx === 1 ? 0.94 : 0.82));
  }
  const [end, before] = [line[line.length - 1]!, line[line.length - 2]!];
  k.add(
    sweep(
      [
        { at: mix(end, before, 0.22), w: w * 1.1 },
        { at: mix(end, before, -0.14), w: w * 1.1 },
      ],
      { sides: 36, ends: [0.002, 0.002] },
    ),
    GOLD,
    { shine: 0.85 },
  );
  k.add(new SphereGeometry(w * 0.28, 14, 10), shade(GOLD, 1.18), { x: end[0], y: end[1], z: end[2] + w * 1.05, shine: 0.9 });
  strand(k, [mix(end, before, -0.1), mix(end, before, -0.52), mix(end, before, -1.0)], [w * 0.72, w * 0.96, w * 0.14], shade(HAIR, 1.1), {
    flat: 1,
    sides: 18,
  });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Sculpted jaw, cheekbones, brow ridges, and cranium.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.084, 0.018], w: 0.031, h: 0.028 },
            { at: [0, -0.064, 0.01], w: 0.056, h: 0.052 },
            { at: [0, -0.024, 0.004], w: 0.065, h: 0.064 },
            { at: [0, 0.024, 0], w: 0.067, h: 0.066 },
            { at: [0, 0.058, -0.004], w: 0.052, h: 0.054 },
          ],
          28,
        ),
        { sides: 48, ends: [0.004, 0.014] },
      ),
      (x, y, z) => (z > 0.02 && Math.abs(x) > 0.028 && y > -0.05 && y < 0.01 ? shade(SKIN, 0.96) : SKIN),
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.13, -0.012], w: 0.038 },
            { at: [0, -0.05, -0.006], w: 0.035 },
          ],
          8,
        ),
        { sides: 28, ends: ["open", "open"] },
      ),
      shade(SKIN, 0.88),
    );

    // Aquiline nose with nostrils and fierce narrowed glare under thick furrowed brows.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.01, 0.062], w: 0.0075, h: 0.007 },
            { at: [0, -0.011, 0.074], w: 0.0115, h: 0.011 },
            { at: [0, -0.024, 0.071], w: 0.015, h: 0.0115 },
          ],
          18,
        ),
        { sides: 24, ends: ["open", 0.004] },
      ),
      shade(SKIN, 0.94),
    );
    both((s) => {
      k.add(new SphereGeometry(0.0075, 14, 10), shade(SKIN, 0.91), { x: s * 0.01, y: -0.023, z: 0.068 });
      gaze(k, s, [0.028, -0.002, 0.0585], 0.0122, 0x325274, { tall: 0.86 });
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.008, 0.014, 0.067], w: 0.0065, h: 0.005 },
              { at: [s * 0.029, 0.024, 0.065], w: 0.0075, h: 0.0055 },
              { at: [s * 0.05, 0.024, 0.049], w: 0.0038, h: 0.003 },
            ],
            18,
          ),
          { sides: 18, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        shade(HAIR, 0.78),
      );
      k.add(new SphereGeometry(0.0165, 18, 14), shade(SKIN, 0.94), { x: s * 0.067, y: -0.008, z: -0.002, s: [0.5, 1.1, 0.8] });
    });

    // Wild combed blond mane + multi-layered sweeping locks over brow, temples, and back.
    hair(
      k,
      [
        { at: [0, -0.175, -0.09], w: 0.072, h: 0.024 },
        { at: [0, -0.125, -0.084], w: 0.098, h: 0.036 },
        { at: [0, -0.07, -0.062], w: 0.093, h: 0.044 },
        { at: [0, 0.01, -0.03], w: 0.084, h: 0.058 },
        { at: [0, 0.056, -0.008], w: 0.075, h: 0.074 },
        { at: [0, 0.094, -0.008], w: 0.033, h: 0.038 },
      ],
      HAIR,
      { sides: 72, steps: 24, depth: 0.14, tips: 0.038, light: 1.14 },
    );

    both((s) => {
      strand(
        k,
        [
          [s * 0.008, 0.068, 0.056],
          [s * 0.022, 0.088, 0.018],
          [s * 0.026, 0.084, -0.036],
          [s * 0.024, 0.044, -0.072],
        ],
        [0.009, 0.014, 0.014, 0.008],
        shade(HAIR, 1.08),
        { sides: 18, side: [0, 0, 1] },
      );
      strand(
        k,
        [
          [s * 0.012, 0.074, 0.05],
          [s * 0.05, 0.06, 0.042],
          [s * 0.08, 0.0, 0.012],
          [s * 0.088, -0.075, 0.004],
          [s * 0.076, -0.132, 0.016],
        ],
        [0.012, 0.02, 0.021, 0.018, 0.003],
        shade(HAIR, 1.08),
        { sides: 24, side: [0, 0, 1] },
      );
      strand(
        k,
        [
          [s * 0.048, 0.046, 0.044],
          [s * 0.072, -0.01, 0.032],
          [s * 0.076, -0.068, 0.028],
          [s * 0.064, -0.106, 0.034],
        ],
        [0.009, 0.013, 0.011, 0.002],
        shade(HAIR, 0.96),
        { sides: 20, side: [0, 0, 1] },
      );
      strand(
        k,
        [
          [s * 0.042, 0.04, -0.04],
          [s * 0.074, -0.03, -0.048],
          [s * 0.086, -0.11, -0.05],
          [s * 0.072, -0.165, -0.044],
        ],
        [0.01, 0.016, 0.015, 0.003],
        shade(HAIR, 1.04),
        { sides: 20, side: [0, 0, 1] },
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [-s * 0.001, -0.034, 0.075], w: 0.011, h: 0.009 },
              { at: [s * 0.028, -0.042, 0.07], w: 0.015, h: 0.012 },
              { at: [s * 0.05, -0.07, 0.055], w: 0.011, h: 0.009 },
              { at: [s * 0.054, -0.104, 0.052], w: 0.0025, h: 0.0025 },
            ],
            20,
          ),
          { sides: 24, ends: [0.004, 0.003], side: [0, 1, 0] },
        ),
        shade(HAIR, 1.1),
      );
    });

    // Multi-lock grooved beard + interwoven 3-strand braids with gold rings.
    beardLock(k, 0, 0.025, -0.128, 0.004);
    both((s) => {
      beardLock(k, s * 0.032, 0.021, -0.108, 0.001);
      beardLock(k, s * 0.05, 0.016, -0.084, -0.004);
      trueBraid(
        k,
        [
          [s * 0.018, -0.115, 0.062],
          [s * 0.028, -0.15, 0.074],
          [s * 0.03, -0.19, 0.074],
        ],
        0.0145,
      );
    });

    // Ornate gold circlet fitted snugly into the mane, with raised borders, studs, and bezel-set crimson ruby.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.035, -0.012], w: 0.0865, h: 0.0855 },
            { at: [0, 0.044, -0.0115], w: 0.088, h: 0.0868 },
            { at: [0, 0.053, -0.011], w: 0.0825, h: 0.083 },
          ],
          6,
        ),
        { sides: 64, ends: ["open", "open"] },
      ),
      GOLD,
      { shine: 0.85 },
    );
    for (let i = 0; i < 36; i++) {
      const a = ((i + 0.5) / 36) * TAU;
      if (Math.sin(a) > 0.88) continue;
      k.add(new SphereGeometry(0.0036, 14, 10), shade(GOLD, 1.18), {
        x: Math.cos(a) * 0.0875,
        y: 0.044,
        z: Math.sin(a) * 0.086 - 0.011,
        shine: 0.9,
      });
    }
    k.add(
      plate(
        [
          [0, -0.017],
          [0.017, 0],
          [0, 0.021],
          [-0.017, 0],
        ],
        0.013,
        0.004,
      ),
      GOLD,
      { y: 0.045, z: 0.075, shine: 0.85 },
    );
    k.add(new SphereGeometry(0.0105, 18, 14), 0xc8402f, { y: 0.045, z: 0.082, s: [0.85, 1.15, 0.6], shine: 0.85 });
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress, banner: number): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;

  // Sculpted muscular clansfolk torso with anatomical pectoral/rib/spine shading.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, w.y - 0.05 * u, 0], w: w.w * 1.02, h: w.h },
          { at: [0, w.y + 0.012, 0], w: w.w, h: w.h * 0.98 },
          { at: [0, (w.y + c.y) / 2 + 0.008, 0.002], w: w.w * 1.15, h: w.h * 1.05 },
          { at: [0, c.y + 0.012, 0.004], w: c.w * 1.04, h: c.h },
          { at: [0, s.y - 0.002, 0], w: c.w * 0.98, h: c.h * 0.86 },
          { at: [0, s.y + 0.034 * u, 0], w: 0.058 * u, h: 0.044 * u },
        ],
        36,
      ),
      { sides: 64, ends: ["open", "open"], square: 2.3 },
    ),
    (x, y, z) => (Math.abs(x) < 0.016 * u && y > w.y && y < s.y && Math.abs(z) > 0.03 ? shade(SKIN, 0.93) : SKIN),
  );
  both((x) => {
    k.add(new SphereGeometry(0.046 * u, 32, 22), SKIN, {
      x: x * 0.042 * u,
      y: c.y + 0.016 * u,
      z: c.h * 0.72,
      s: [1.05, 0.76, 0.56],
      rz: -x * 0.12,
    });
    for (const i of [0, 1, 2]) {
      k.add(new SphereGeometry(0.0175 * u, 22, 16), shade(SKIN, 0.97), {
        x: x * 0.017 * u,
        y: w.y + (0.014 + i * 0.022) * u,
        z: w.h * 0.96,
        s: [1.02, 0.68, 0.5],
      });
    }
    k.add(new SphereGeometry(0.036 * u, 24, 18), shade(SKIN, 0.97), {
      x: x * 0.044 * u,
      y: c.y + 0.018 * u,
      z: -c.h * 0.66,
      s: [1.1, 0.85, 0.55],
    });
  });

  // Diagonal studded leather chest strap with gold medallion & rivets.
  k.add(
    sweep(
      smooth(
        [
          { at: [c.w * 0.95, s.y + 0.012, 0.012], w: 0.021, h: 0.008 },
          { at: [c.w * 0.56, c.y + 0.045, c.h * 1.02], w: 0.021, h: 0.008 },
          { at: [0, c.y - 0.02, c.h * 1.12], w: 0.021, h: 0.008 },
          { at: [-w.w * 0.72, w.y + 0.02, w.h * 0.86], w: 0.021, h: 0.008 },
        ],
        28,
      ),
      { sides: 20, side: [0.6, 0.8, 0] },
    ),
    LEATHER,
  );
  for (const [sx, sy, sz] of [
    [0.72, 0.026, 0.98],
    [0.35, 0.01, 1.09],
    [-0.35, -0.025, 1.06],
  ] as const) {
    k.add(new SphereGeometry(0.0055, 14, 10), GOLD, { x: c.w * sx, y: c.y + sy, z: c.h * sz + 0.004, shine: 0.85 });
  }
  k.add(
    plate(
      Array.from({ length: 36 }, (_, i) => [Math.cos((i / 36) * TAU) * 0.028, Math.sin((i / 36) * TAU) * 0.028] as [number, number]),
      0.014,
      0.0045,
    ),
    GOLD,
    { y: c.y - 0.016, z: c.h * 1.2, shine: 0.85 },
  );
  k.add(new SphereGeometry(0.0105, 18, 14), 0xc8402f, { y: c.y - 0.016, z: c.h * 1.28, s: [0.9, 0.9, 0.6], shine: 0.85 });

  // Deeply pleated clansfolk kilt in bright owner's colour, moving with the legs.
  const hem = w.y - 0.108 * u;
  const kilt = folds(
    ragged(
      sweep(
        smooth(
          [
            { at: [0, hem, 0], w: w.w * 1.5, h: w.h * 1.62 },
            { at: [0, hem + 0.026 * u, 0], w: w.w * 1.43, h: w.h * 1.52 },
            { at: [0, w.y - 0.03 * u, 0], w: w.w * 1.16, h: w.h * 1.18 },
            { at: [0, w.y, 0], w: w.w * 1.02, h: w.h * 1.02 },
          ],
          24,
        ),
        { sides: 72, ends: ["open", "open"], square: 2.3 },
      ),
      72,
      0.016,
    ),
    9,
    (y) => 0.07 * Math.min(1, Math.max(0, (w.y - y) / (w.y - hem))),
  );
  const kiltPaint = (_x: number, y: number): number => (y < hem + 0.02 * u ? FUR : banner);
  splitHalves(kilt).forEach((half, right) => {
    const legName = right ? "legR" : "legL";
    k.follow(legName, withLeg(m), () => {
      k.add(half, kiltPaint, { crisp: true });
      const count = 30;
      for (let i = 0; i < count; i++) {
        const a = (right ? -1 : 1) * (0.14 + (i / (count - 1)) * (Math.PI - 0.28));
        const fold = 1 + 0.07 * (Math.cos(a * 9) - 0.35);
        const at: V3 = [Math.sin(a) * w.w * 1.46 * fold, hem + 0.007 * u, Math.cos(a) * w.h * 1.56 * fold];
        const out: V3 = [Math.sin(a), 0.2, Math.cos(a)];
        lock(
          k,
          { at, out },
          {
            long: 0.022 * u,
            w: 0.011 * u,
            flow: [Math.sin(a) * 0.22 + Math.sin(i * 3.1) * 0.14, -1, Math.cos(a) * 0.22],
            lift: 0.15,
            colour: i % 2 ? shade(FUR, 0.84) : shade(FUR, 0.94),
            tip: shade(FUR, 1.06),
            ridge: 0.45,
            flat: true,
          },
        );
      }
    });
  });

  // Heavy studded leather belt, bevelled hexagonal gold buckle, and belt pouch.
  const sBelt: V3 = [w.w * 1.05, 1, w.h * 1.05];
  k.add(
    lathe(
      [
        [1.02, -0.014 * u],
        [1.07, 0],
        [1.02, 0.014 * u],
      ],
      60,
      { square: 2.3, ends: ["open", "open"] },
    ),
    dress.belt,
    { y: w.y, s: sBelt },
  );
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) / 32) * TAU;
    const [cA, dA] = [Math.cos(a), Math.sin(a)];
    if (dA > 0.8 && Math.abs(cA) < 0.35) continue;
    k.add(new SphereGeometry(0.005, 14, 10), GOLD, { x: cA * sBelt[0] * 1.07, y: w.y, z: dA * sBelt[2] * 1.07, shine: 0.85 });
  }
  k.add(
    plate(
      [
        [-0.027, -0.023],
        [0.027, -0.023],
        [0.034, 0],
        [0.027, 0.023],
        [-0.027, 0.023],
        [-0.034, 0],
      ],
      0.016,
      0.0055,
    ),
    GOLD,
    { y: w.y, z: w.h * 1.14, s: u, shine: 0.85 },
  );
  k.add(
    plate(
      [
        [-0.014, -0.012],
        [0.014, -0.012],
        [0.018, 0],
        [0.014, 0.012],
        [-0.014, 0.012],
        [-0.018, 0],
      ],
      0.019,
      0.002,
    ),
    DARK_LEATHER,
    { y: w.y, z: w.h * 1.15, s: u },
  );

  // Hanging clansfolk leather pouch at right hip.
  k.group({ x: -w.w * 1.02, y: w.y - 0.036, z: w.h * 0.48, ry: -1.1 }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.03, 0], w: 0.024, h: 0.015 },
            { at: [0, 0, 0], w: 0.027, h: 0.018 },
            { at: [0, 0.024, 0], w: 0.02, h: 0.012 },
          ],
          8,
        ),
        { sides: 28, square: 3, ends: [0.004, 0.003] },
      ),
      LEATHER,
    );
    k.add(
      plate(
        [
          [-0.022, 0.02],
          [-0.018, -0.006],
          [0, -0.016],
          [0.018, -0.006],
          [0.022, 0.02],
        ],
        0.006,
      ),
      DARK_LEATHER,
      { z: 0.018 },
    );
    k.add(new SphereGeometry(0.006, 14, 10), GOLD, { y: -0.009, z: 0.024, shine: 0.8 });
  });
}

/** Articulated 5-fingered clansfolk hand + laced leather & twin-gold-banded bracer. */
function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.0315 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 24, 18), SKIN, { x: c * 0.25, z: d * 0.25 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.35, 0.7, 1].map((t, idx): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (idx === 1 ? 1.12 : 1 - t * 0.16) };
      });
      k.add(sweep(smooth(pts, 12), { sides: 16, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.03));
    };
    [-0.66, -0.22, 0.22, 0.65].forEach((y, i) => finger(y, 0.65, 3.85 - Math.abs(i - 1.5) * 0.14, 0.86, 0.24));
    finger(0.55, -0.4, -2.05, 0.92, 0.24, 0.14);
  });

  // Laced leather bracer with twin rolled gold cuffs, studs, and crisscrossed straps.
  k.add(
    sweep(
      smooth(
        [
          { at: mix(at, from, 0.86), w: 0.0275 * m.arm * 1.25 },
          { at: mix(at, from, 0.58), w: 0.0275 * m.arm * 1.16 },
          { at: mix(at, from, 0.3), w: 0.0275 * m.arm * 1.04 },
        ],
        18,
      ),
      { sides: 44, ends: [0.004, 0.004] },
    ),
    0x8a5a38,
  );
  for (const t of [0.34, 0.78]) {
    bracer(k, at, from, t, t + 0.09, 0.0285 * m.arm + (t > 0.5 ? 0.005 : 0), GOLD, 0.82, 0.88);
  }
  for (const t of [0.47, 0.59, 0.7]) {
    bracer(k, at, from, t, t + 0.036, 0.028 * m.arm, DARK_LEATHER, 0, 1.12);
  }
}

/** Laced leather boots with layered shaggy wolf-fur cuffs, shin lacing, and thick stitched soles. */
function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3, dress: Dress): void {
  const [x, y, z] = ankle;
  const side = Math.sign(x) || 1;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  // Wrinkled leather boot shaft.
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.012 * m.unit, z], w: 0.028 * m.leg },
          { at: mix(ankle, top, 0.25), w: 0.031 * m.leg },
          { at: mix(ankle, top, 0.55), w: 0.035 * m.leg },
          { at: top, w: 0.041 * m.leg },
        ],
        20,
      ),
      { sides: 38, ends: ["open", 0] },
    ),
    (_px, py) => (py > y + (top[1] - y) * 0.68 ? FUR : dress.boots),
  );
  // Concentric leather straps around the boot shaft.
  for (const t of [0.16, 0.34]) {
    const p = mix(ankle, top, t);
    const p2 = mix(ankle, top, t + 0.08);
    k.add(
      sweep(
        [
          { at: p, w: (0.032 + t * 0.01) * m.leg },
          { at: p2, w: (0.033 + t * 0.01) * m.leg },
        ],
        { sides: 28, ends: [0.002, 0.002] },
      ),
      DARK_LEATHER,
    );
    k.add(new SphereGeometry(0.0042, 12, 8), GOLD, {
      x: p[0] + side * 0.01,
      y: (p[1] + p2[1]) / 2,
      z: p[2] + (0.034 + t * 0.01) * m.leg,
      shine: 0.8,
    });
  }
  // Shaggy layered wolf-fur cuff around upper boot.
  k.add(
    ragged(
      sweep(
        smooth(
          [
            { at: mix(ankle, top, 0.55), w: 0.045 * m.leg },
            { at: mix(ankle, top, 0.8), w: 0.052 * m.leg },
            { at: mix(ankle, top, 1.02), w: 0.044 * m.leg },
          ],
          8,
        ),
        { sides: 56, ends: ["open", 0] },
      ),
      56,
      0.015,
    ),
    (_px, py) => (py < mix(ankle, top, 0.66)[1] ? shade(FUR, 0.88) : FUR),
    { facet: true },
  );
  const cuffAt = mix(ankle, top, 0.85);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    const at: V3 = [cuffAt[0] + Math.sin(a) * 0.05 * m.leg, cuffAt[1], cuffAt[2] + Math.cos(a) * 0.05 * m.leg];
    const out: V3 = [Math.sin(a), 0.2, Math.cos(a)];
    lock(
      k,
      { at, out },
      {
        long: 0.042 * m.unit,
        w: 0.013 * m.unit,
        flow: [Math.sin(a) * 0.22 + Math.sin(i * 2.9) * 0.14, -1, Math.cos(a) * 0.22],
        lift: 0.18,
        colour: i % 2 ? FUR : shade(FUR, 1.12),
        tip: shade(FUR, 1.24),
        ridge: 0.5,
        flat: true,
      },
    );
  }
  // Stitched boot foot & sole.
  k.group({ x, y: y - 0.04 * m.unit, z, ry: side * 0.22, s: m.unit }, () => {
    const shoe = smooth(
      [
        { at: [0, 0.022, -0.03 * m.leg], w: 0.021 * m.leg, h: 0.02 },
        { at: [0, 0.025, 0.004], w: 0.028 * m.leg, h: 0.025 },
        { at: [0, 0.016, 0.05], w: 0.027 * m.leg, h: 0.016 },
      ],
      18,
    );
    k.add(sweep(shoe, { sides: 36, ends: [0.008, 0.012], square: 2.6 }), shade(dress.boots, 0.86));
    k.add(
      sweep(
        shoe.map(({ at, w }) => ({ at: [0, 0.004, at[2] * 1.04] as V3, w: w * 1.08, h: 0.004 })),
        { sides: 16, ends: [0.006, 0.01] },
      ),
      0x3b2a20,
    );
  });
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m } = f;
  const u = m.unit;
  // Folded red-brown pelt cloak on "tail" with ragged fur trim and bevelled gold claw crest.
  const y0 = m.shoulder.y + 0.022 * u;
  const z0 = -m.chest.h * 1.02 - 0.006;
  k.part("tail", [0, y0, z0], () =>
    k.soft(
      (_x, y) => Math.max(0, (y0 - y) / (y0 - 0.07)) ** 1.3,
      () =>
        drape(k, {
          y: y0,
          end: 0.07,
          top: m.shoulder.x * 1.05,
          hem: m.shoulder.x * 1.5,
          z: -z0,
          back: 0.07 * u,
          wrap: [m.chest.h * 0.62, m.chest.h * 0.62 + 0.03],
          folds: 18,
          depth: 0.019,
          torn: 0.03,
          colour: PELT,
          trim: FUR,
          edge: 0.1,
          lining: 0x5c3428,
          crest: { outline: CREST.claw, colour: GOLD, at: 0.55, size: 0.054 },
        }),
    ),
  );

  // Thick fur hide collar base + 4 staggered dense rows of natural shaggy wolf-fur locks.
  k.add(
    ragged(
      sweep(
        smooth(
          [
            { at: [0, m.shoulder.y - 0.04 * u, -0.02], w: m.shoulder.x * 1.25, h: m.chest.h * 1.22 },
            { at: [0, m.shoulder.y + 0.018 * u, -0.012], w: m.shoulder.x * 1.04, h: m.chest.h * 1.08 },
            { at: [0, m.shoulder.y + 0.048 * u, -0.004], w: 0.062 * u, h: 0.054 * u },
          ],
          8,
        ),
        { sides: 60, ends: ["open", "open"] },
      ),
      60,
      0.014 * u,
    ),
    shade(FUR, 0.8),
  );
  for (const [r, y, n, size, lift] of [
    [1.18, -0.032, 56, 0.037, 0.2],
    [1.12, -0.012, 48, 0.036, 0.22],
    [1.01, 0.01, 42, 0.035, 0.24],
    [0.86, 0.032, 32, 0.034, 0.24],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const jitter = Math.sin(i * 4.3 + r * 9) * 0.05;
      const a = Math.PI + (i / (n - 1) - 0.5) * 4.5 + jitter;
      const at: V3 = [
        Math.sin(a) * (m.shoulder.x + 0.012) * r,
        m.shoulder.y + (y + jitter * 0.08) * u - Math.max(0, Math.cos(a)) * 0.05,
        Math.cos(a) * m.chest.h * 1.12 * r,
      ];
      const out: V3 = [Math.sin(a), 0.45, Math.cos(a)];
      lock(
        k,
        { at, out },
        {
          long: size * u * (1.7 + (i % 3) * 0.16),
          w: size * u * 0.48,
          flow: [Math.sin(a) * 0.35 + jitter * 1.4, -1, Math.cos(a) * 0.45],
          lift,
          colour: i % 2 ? FUR : shade(FUR, 1.12),
          tip: shade(FUR, 1.24),
          ridge: 0.52,
          flat: true,
        },
      );
    }
  }

  // Ornate gold cloak clasps + narrower shaggy fur front sporran.
  both((s) => {
    k.add(
      lathe(
        soft(
          [
            [0.022, -0.007],
            [0.027, 0],
            [0.022, 0.007],
          ],
          10,
        ),
        36,
        { ends: [0.004, 0.004] },
      ),
      GOLD,
      { x: s * m.shoulder.x * 0.72, y: m.shoulder.y + 0.012, z: m.chest.h * 1.06, rx: 1.2, shine: 0.85 },
    );
    k.add(new SphereGeometry(0.008, 16, 12), shade(GOLD, 1.15), {
      x: s * m.shoulder.x * 0.72,
      y: m.shoulder.y + 0.012,
      z: m.chest.h * 1.11,
      shine: 0.9,
    });
  });
  const yS = m.waist.y - 0.004;
  k.add(
    sheet(
      [1, 0.88, 0.68, 0.5, 0.25, 0].map((t): V3[] =>
        [-1, -0.5, 0, 0.5, 1].map((s) => [
          s * 0.021 * u * (0.85 + t * 0.3),
          yS - t * 0.088 * u - (t === 1 && s === 0 ? 0.026 * u : 0),
          m.waist.h * 1.22 + t * 0.028 * u + (1 - Math.abs(s)) * 0.006,
        ]),
      ),
      0.006,
    ),
    FUR,
    { ry: f.trunk },
  );
  for (let row = 0; row < 3; row++) {
    for (let col = -2; col <= 2; col++) {
      const at: V3 = [col * 0.009 * u, yS - (0.02 + row * 0.026) * u, m.waist.h * 1.3 + row * 0.01];
      lock(
        k,
        { at, out: [0, 0.15, 1] },
        {
          long: 0.042 * u,
          w: 0.012 * u,
          flow: [col * 0.06, -1, 0.22],
          lift: 0.16,
          colour: (row + col) % 2 ? FUR : shade(FUR, 1.1),
          tip: shade(FUR, 1.22),
          ridge: 0.5,
          flat: true,
        },
      );
    }
  }
}

function buildWeapon(k: Kit): void {
  k.group({ rx: -0.12, rz: 0.2, ry: 0.5 }, () => {
    k.add(
      lathe(
        soft(
          [
            [0.0145, -0.2],
            [0.0125, 0],
            [0.0145, 0.34],
          ],
          24,
        ),
        38,
      ),
      (_x, y) => shade(0x9a6a3c, 0.9 + Math.sin(y * 85) * 0.08),
    );
    for (const y of [-0.04, 0.01, 0.06, 0.11]) {
      k.add(
        lathe(
          [
            [0.0168, y - 0.009],
            [0.0176, y],
            [0.0168, y + 0.009],
          ],
          32,
          { ends: ["open", "open"] },
        ),
        DARK_LEATHER,
      );
    }
    k.add(
      lathe(
        soft(
          [
            [0.012, -0.228],
            [0.023, -0.212],
            [0.019, -0.19],
          ],
          12,
        ),
        32,
        { ends: [0.005, 0] },
      ),
      GOLD,
      { shine: 0.85 },
    );
    for (const y of [0.215, 0.3]) {
      k.add(
        lathe(
          [
            [0.02, y - 0.014],
            [0.024, y],
            [0.02, y + 0.014],
          ],
          32,
          { ends: [0, 0] },
        ),
        GOLD,
        { shine: 0.85 },
      );
    }

    // Bearded axe blade with subtle battle notch and engraved gold cheek plate.
    const blade: [number, number][] = [
      [0.008, 0.225],
      [0.05, 0.205],
      [0.085, 0.14],
      [0.13, 0.105],
      [0.162, 0.16],
      [0.168, 0.205],
      [0.156, 0.222],
      [0.17, 0.242],
      [0.16, 0.3],
      [0.13, 0.355],
      [0.085, 0.315],
      [0.045, 0.295],
      [0.008, 0.29],
    ];
    k.add(plate(blade, 0.024, 0.0095), (x) => (x > 0.128 ? EDGE_STEEL : 0x9aa4ae), { rx: 0, ry: Math.PI, shine: 0.95 });
    k.add(
      plate(
        [
          [0.02, 0.236],
          [0.066, 0.226],
          [0.104, 0.2],
          [0.104, 0.262],
          [0.066, 0.28],
          [0.02, 0.278],
        ],
        0.027,
        0.003,
      ),
      GOLD,
      { ry: Math.PI, shine: 0.82 },
    );
    for (const ry of [0.232, 0.258]) k.add(new SphereGeometry(0.0045, 14, 10), shade(GOLD, 1.2), { x: -0.065, y: ry, z: 0.015, shine: 0.9 });
    k.add(shape.cone(0.02, 0.075, 24), STEEL, { x: 0.052, y: 0.258, rz: -HALF, shine: 0.92 });
    k.add(shape.cone(0.014, 0.05, 24), STEEL, { y: 0.362, shine: 0.92 });
  });
}

function buildThrowingAxe(k: Kit): void {
  k.part("x1", [0, 0, 0], () =>
    k.group({ rx: 0.35 }, () => {
      k.add(
        lathe(
          soft(
            [
              [0.0125, -0.075],
              [0.0105, 0.02],
              [0.012, 0.155],
            ],
            18,
          ),
          32,
        ),
        0x9a6a3c,
      );
      k.add(
        lathe(
          [
            [0.015, -0.03],
            [0.016, 0],
            [0.015, 0.03],
          ],
          28,
          { ends: ["open", "open"] },
        ),
        DARK_LEATHER,
      );
      k.add(shape.box(0.026, 0.05, 0.03), GOLD, { y: 0.126, shine: 0.82 });
      k.add(
        plate(
          [
            [0.01, -0.018],
            [0.05, -0.05],
            [0.082, -0.058],
            [0.094, -0.012],
            [0.086, 0.036],
            [0.05, 0.022],
            [0.01, 0.018],
          ],
          0.018,
          0.007,
        ),
        (x) => (x > 0.07 ? EDGE_STEEL : IRON),
        { y: 0.128, ry: -HALF, shine: 0.92 },
      );
      k.add(shape.cone(0.012, 0.034, 20), STEEL, { y: 0.128, z: -0.028, rx: -HALF, shine: 0.85 });
    }),
  );
}

/** Builds Torvald with the exact same joint hierarchy and pivots as `soldier()`. */
function buildTorvald(k: Kit, banner: number): void {
  const m = M;
  const dress: Dress = { tunic: banner, sleeve: SKIN, cuff: SKIN, ...CLOTH };
  const reach = m.upper + m.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], hands.L, m.upper, m.fore, hintL);
  const seen = (from: V3, to: V3): V3 =>
    turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);
  const fit: Fit = {
    m,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress,
    skin: SKIN,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };
  const held = (hand: V3): { x: number; y: number; z: number; ry: number; s: number } => ({
    x: hand[0],
    y: hand[1],
    z: hand[2],
    ry: -twist,
    s: m.unit,
  });

  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [
      side * 0.15,
      0,
      1,
    ]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(
        sweep(
          smooth(
            [
              { at: lerp(hip, mid, 0.08), w: 0.036 * m.leg },
              { at: lerp(hip, mid, 0.42), w: 0.04 * m.leg },
              { at: lerp(hip, mid, 0.78), w: 0.035 * m.leg },
              { at: lerp(hip, mid, 1.05), w: 0.031 * m.leg },
            ],
            22,
          ),
          { sides: 44, ends: ["open", 0.015 * m.leg] },
        ),
        dress.legs,
      );
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end, mid, dress));
    });
  });

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft(
      (_x, y) => (y - m.waist.y + 0.02) / 0.06,
      () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m, dress, banner)),
    );
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit);
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));

      const buildArm = (side: 1 | -1, handAt: V3, hint: V3, hold: (hand: V3) => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, handAt, m.upper, m.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number =>
          0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          const bandAt = lerp(shoulder, mid, 0.44);
          k.add(
            sweep(
              [
                { at: lerp(shoulder, mid, 0.41), w: 0.0405 * m.arm },
                { at: lerp(shoulder, mid, 0.47), w: 0.0402 * m.arm },
              ],
              { sides: 42, ends: [0.002, 0.002] },
            ),
            GOLD,
            { shine: 0.85 },
          );
          k.add(new SphereGeometry(0.005, 14, 10), shade(GOLD, 1.18), {
            x: bandAt[0] + side * 0.04 * m.arm,
            y: bandAt[1],
            z: bandAt[2],
            shine: 0.9,
          });
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const armRings = smooth(
                [
                  up(-0.16, 0.03),
                  up(0.18, 0.041),
                  up(0.45, 0.0385),
                  up(0.86, 0.03),
                  down(0.16, 0.031),
                  down(0.42, 0.032),
                  down(0.82, 0.0245),
                ],
                32,
              );
              k.add(sweep(armRings, { sides: 48, ends: [0.014 * m.arm, "open"] }), SKIN);
            });
            buildHand(k, m, end, mid);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, turned(STANCE.elbowR, -twist), (handAt) => {
        k.part("weapon", handAt, () => k.group(held(handAt), () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, (handAt) => {
        k.group(held(handAt), () => buildThrowingAxe(k));
      });
    });
  });
}

export const torvald: Finished = {
  gait: finished("torvald")!.gait,
  build: (k, banner) => buildTorvald(k, banner),
};
