// High-detail Fire Giant (docs/art/high-detail.md): towering colossus of chiseled cooling lava crust
// plates over branching glowing magma seams, deeply pleated owner-coloured kilt with gold trim and
// studded war-belt, layered craggy pauldrons and faceted bracers/greaves, articulated rock-knuckled
// hands cradling a fractured glowing magma boulder, and a craggy face with blazing layered fire hair and beard.
import { BufferAttribute } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { eye, type Fire, fireAt, FLAME, lerp, mix, ring, seam, skin } from "../chaos";
import type { Finished } from "../finished";
import { both, DARK_LEATHER, GOLD, shade } from "../soldier";

const ORDINARY = finished("fire-giant")!;

const HIDE = 0xa8543a;
const HIDE_WARM = 0xb85e3e;
const CRUST = 0x6a4640;
const CRUST_DARK = 0x4f3333;
const CRUST_LIGHT = 0x825850;
const ROCK = 0x76605a;
const HAIR: Fire = { root: 0xffd84a, middle: 0xff9a22, tip: 0xe0481a };

const TRUNK: readonly Ring[] = [
  ring(0, 0.4, 0, 0.125, 0.1),
  ring(0, 0.48, 0.005, 0.135, 0.108),
  ring(0, 0.58, 0.012, 0.172, 0.124),
  ring(0, 0.67, 0.008, 0.2, 0.13),
  ring(0, 0.735, -0.005, 0.158, 0.105),
  ring(0, 0.775, 0, 0.075, 0.072),
];

function crustPaint(x: number, y: number, z: number): number {
  const n = Math.abs(Math.sin(x * 37 + y * 43 + z * 51) * Math.cos(x * 19 - z * 29));
  return n > 0.68 ? CRUST_LIGHT : mix(CRUST, CRUST_DARK, n / 0.68);
}

const hidePaint: Paint = (_x, y, _z, n) =>
  y > 0.44 && n.z > 0.3 ? mix(HIDE, HIDE_WARM, 0.35) : HIDE;

/** A sculpted chiseled volcanic crust slab built from a beveled polygon outline. */
function crustSlab(
  k: Kit,
  s: number,
  at: V3,
  thick: number,
  ry: number,
  rx: number,
  half: readonly (readonly [number, number])[],
): void {
  const outline = half.map(([x, y]): [number, number] => [x * s, y]);
  const pts = s > 0 ? outline : [...outline].reverse();
  const n = pts.length;
  const cx = pts.reduce((a, [x]) => a + x, 0) / n;
  const cy = pts.reduce((a, [, y]) => a + y, 0) / n;
  const far = Math.max(...pts.map(([x, y]) => Math.hypot(x - cx, y - cy))) || 1;
  const ringPts = (scale: number, zOff: number, rockiness: number): V3[] =>
    pts.map(([x, y], i) => {
      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy) / far;
      const bump = Math.sin(i * 2.3 + x * 48 + y * 64) * rockiness;
      return [cx + dx * scale, cy + dy * scale, thick * 0.45 * (1 - r * r * scale * scale * 0.5) + zOff + bump];
    });
  const rows = [
    Array.from({ length: n }, () => [cx, cy, thick * 0.55] as V3),
    ringPts(0.42, thick * 0.34, 0.004),
    ringPts(0.76, thick * 0.12, 0.003),
    ringPts(0.95, -thick * 0.14, 0.002),
    ringPts(1.0, -thick * 0.65, 0),
  ].map((r) => [...r, r[0]!]);

  k.group({ x: s * at[0], y: at[1], z: at[2], ry: s * ry, rx }, () => {
    k.add(
      sheet(rows, 0),
      (x, y, z) => (Math.hypot(x - cx, y - cy) / far > 0.84 ? CRUST_DARK : crustPaint(x, y, z)),
      { facet: true, crisp: true },
    );
  });
}

/** A faceted volcanic rock chunk with fractured faces. */
function rockChunk(k: Kit, pos: V3, radius: number, scale: V3, rot: V3, detail = 1, paint: Paint = crustPaint): void {
  const g = shape.rock(radius, detail);
  const p = g.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const d = 0.86 + 0.28 * Math.abs(Math.sin(x * 53 + y * 83 + z * 107));
    p.setXYZ(i, x * d, y * d, z * d);
  }
  g.computeVertexNormals();
  k.add(g, paint, { x: pos[0], y: pos[1], z: pos[2], s: scale, rx: rot[0], ry: rot[1], rz: rot[2], facet: true, crisp: true });
}

/** Smooth high-res flame plume for hair and beard. */
function firePlume(
  k: Kit,
  origin: V3,
  {
    height,
    width,
    lean = [0, 0] as readonly [number, number],
    curl = 0.25,
    from = 0,
    sides = 12,
    steps = 11,
    fork = 0,
  }: {
    height: number;
    width: number;
    lean?: readonly [number, number];
    curl?: number;
    from?: number;
    sides?: number;
    steps?: number;
    fork?: number;
  },
): void {
  const wide = [0.64, 1.0, 0.86, 0.52, 0.03];
  const control = [0, 0.22, 0.46, 0.74, 1].map((t, i): Ring => {
    const swing = Math.sin(t * Math.PI * 1.35) * curl * width;
    const far = t * t;
    return ring(origin[0] + lean[0] * far + swing, origin[1] + height * t, origin[2] + lean[1] * far, width * wide[i]!, width * wide[i]!);
  });
  k.add(
    sweep(smooth(control, steps), { sides, ends: [width * 0.28, 0.001] }),
    (_x, y) => fireAt(from + ((y - origin[1]) / height) * (1 - from), HAIR),
    { glow: true },
  );
  if (fork > 0) {
    const sign = Math.sign(curl || 1);
    firePlume(k, [origin[0] + lean[0] * 0.2 + sign * width * 0.3, origin[1] + height * 0.32, origin[2] + lean[1] * 0.2], {
      height: height * fork,
      width: width * 0.52,
      lean: [lean[0] * 0.7 + sign * 0.018, lean[1] * 0.7],
      curl: -curl * 0.8,
      from: Math.min(0.65, from + 0.25),
      sides: Math.max(8, sides - 2),
      steps: Math.max(7, steps - 2),
    });
  }
}

/** Deeply pleated owner-coloured kilt half with gold hem border. */
function kilt(k: Kit, s: 1 | -1, banner: number): void {
  const cols = 19;
  const row = (y: number, r: number, foldAmp = 0, wave = 0): V3[] =>
    Array.from({ length: cols }, (_, i) => {
      const frac = i / (cols - 1);
      const a = s * (Math.PI / 2) - s * (s > 0 ? frac : 1 - frac) * Math.PI;
      const fold = Math.sin(frac * Math.PI * 6) * foldAmp;
      const out = r * (1 + fold);
      const hemDip = Math.cos(frac * Math.PI * 6) * wave * 0.45;
      return [Math.cos(a) * out * 1.12 * s, y - hemDip, Math.sin(a) * out * s + 0.005] as V3;
    });
  const rows = [
    row(0.45, 0.13, 0.01, 0),
    row(0.425, 0.14, 0.025, 0.002),
    row(0.398, 0.152, 0.045, 0.005),
    row(0.365, 0.165, 0.06, 0.009),
    row(0.33, 0.176, 0.07, 0.014),
    row(0.296, 0.186, 0.076, 0.02),
    row(0.278, 0.19, 0.08, 0.023),
    row(0.264, 0.193, 0.082, 0.026),
  ];
  k.soft(
    (x, y) => Math.min(1, Math.abs(x) / 0.075) * Math.min(1, Math.max(0, (0.45 - y) / 0.09)),
    () =>
      k.add(
        sheet(rows, 0.0045),
        (x, y) => {
          if (y < 0.278) return GOLD;
          const pleat = Math.sin(x * 72) * 0.08;
          return shade(banner, 1 + pleat);
        },
        { crisp: true },
      ),
  );
}

function leg(k: Kit, s: 1 | -1, banner: number): void {
  const step = s > 0 ? 0.05 : -0.035;
  const hip: V3 = [s * 0.085, 0.4, 0];
  const knee: V3 = [s * 0.118, 0.225, 0.03 + step * 0.6];
  const ankle: V3 = [s * 0.128, 0.065, step];
  k.part(s > 0 ? "legL" : "legR", hip, () => {
    kilt(k, s, banner);
    const thighRings = smooth(
      [
        { at: hip, w: 0.078, h: 0.084 },
        { at: lerp(hip, knee, 0.48), w: 0.079, h: 0.082 },
        { at: knee, w: 0.056, h: 0.058 },
      ],
      13,
    );
    k.add(sweep(thighRings, { sides: 22, ends: ["open", 0.02] }), hidePaint);

    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      const shinControl: Ring[] = [
        { at: knee, w: 0.056, h: 0.058 },
        { at: lerp(knee, ankle, 0.4), w: 0.068, h: 0.072 },
        { at: ankle, w: 0.056, h: 0.058 },
      ];
      k.add(sweep(smooth(shinControl, 13), { sides: 22, ends: [0.02, "open"] }), hidePaint);

      // Chiseled basalt knee-cop & overlapping faceted volcanic greave slabs with glowing seams.
      rockChunk(k, [knee[0], knee[1] + 0.014, knee[2] + 0.044], 0.04, [1.05, 1.15, 0.72], [0.2, s * 0.3, 0], 1);
      const midShin = lerp(knee, ankle, 0.46);
      rockChunk(k, [midShin[0] + s * 0.01, midShin[1] + 0.015, midShin[2] + 0.036], 0.054, [0.95, 1.35, 0.72], [0.05, s * 0.2, 0], 1);
      rockChunk(k, [ankle[0] + s * 0.008, ankle[1] + 0.045, ankle[2] + 0.03], 0.044, [0.92, 1.0, 0.7], [-0.1, s * 0.2, 0], 1);

      for (const a of [0.2, 2.94]) {
        seam(
          k,
          [
            skin(shinControl, 0.1, a, 0.004),
            skin(shinControl, 0.7, a - 0.25, 0.004),
            skin(shinControl, 1.2, a + 0.2, 0.004),
            skin(shinControl, 1.8, a, 0.004),
          ],
          0.0085,
        );
      }

      // Heavy volcanic foot with 4 sculpted faceted basalt toes.
      const foot = [
        ring(ankle[0], 0.04, ankle[2] - 0.055, 0.05, 0.04),
        ring(ankle[0], 0.052, ankle[2] + 0.01, 0.066, 0.052),
        ring(ankle[0] + s * 0.012, 0.036, ankle[2] + 0.09, 0.074, 0.036),
      ];
      k.add(sweep(smooth(foot, 9), { sides: 16, ends: [0.012, 0.018], square: 2.8 }), crustPaint, { facet: true, crisp: true });
      for (const [dx, len] of [
        [-0.048, 0.044],
        [-0.016, 0.052],
        [0.016, 0.052],
        [0.048, 0.042],
      ] as const) {
        const tx = ankle[0] + s * 0.012 + dx;
        const tz = ankle[2] + 0.094;
        k.add(
          sweep(
            [
              { at: [tx, 0.028, tz], w: 0.017, h: 0.015 },
              { at: [tx, 0.02, tz + len * 0.65], w: 0.016, h: 0.013 },
              { at: [tx, 0.012, tz + len], w: 0.01, h: 0.009 },
            ],
            { sides: 8, ends: ["open", 0.004], square: 2.5 },
          ),
          CRUST_DARK,
          { facet: true },
        );
      }
    });
  });
}

/** Articulated Fire Giant hand with rock-knuckle plates. */
function hand(k: Kit, at: V3, s: 1 | -1, open: boolean): void {
  if (open) {
    k.add(
      sweep(
        [
          { at: [at[0], at[1] - 0.01, at[2]], w: 0.045 },
          { at: [at[0], at[1] + 0.025, at[2]], w: 0.068 },
        ],
        { sides: 16, ends: [0.01, 0.008] },
      ),
      HIDE,
    );
    for (const a of [-0.9, -0.25, 0.35, 0.95, 2.55]) {
      const [c, d] = [Math.sin(a), Math.cos(a)];
      k.add(
        sweep(
          smooth(
            [
              { at: [at[0] + c * 0.04, at[1] + 0.015, at[2] + d * 0.04], w: 0.021 },
              { at: [at[0] + c * 0.09, at[1] + 0.035, at[2] + d * 0.09], w: 0.02 },
              { at: [at[0] + c * 0.115, at[1] + 0.08, at[2] + d * 0.115], w: 0.014 },
            ],
            8,
          ),
          { sides: 10, ends: ["open", 0.01] },
        ),
        HIDE,
      );
      rockChunk(k, [at[0] + c * 0.085, at[1] + 0.032, at[2] + d * 0.085], 0.017, [1, 0.9, 1], [a, c, d], 1);
    }
    return;
  }

  k.add(
    sweep(
      smooth(
        [
          { at: [at[0], at[1] + 0.035, at[2] - 0.012], w: 0.046, h: 0.05 },
          { at: [at[0] + s * 0.004, at[1] - 0.015, at[2]], w: 0.054, h: 0.062 },
          { at: [at[0], at[1] - 0.055, at[2] + 0.006], w: 0.044, h: 0.055 },
        ],
        8,
      ),
      { sides: 16, ends: [0.01, 0.014], square: 2.8 },
    ),
    HIDE,
  );
  for (let i = 0; i < 4; i++) {
    const fz = at[2] - 0.036 + i * 0.025;
    k.add(
      sweep(
        [
          { at: [at[0] + s * 0.024, at[1] - 0.006, fz], w: 0.015 },
          { at: [at[0] + s * 0.038, at[1] - 0.032, fz], w: 0.014 },
          { at: [at[0] + s * 0.018, at[1] - 0.058, fz], w: 0.012 },
        ],
        { sides: 9, ends: ["open", 0.008] },
      ),
      HIDE,
    );
    rockChunk(k, [at[0] + s * 0.038, at[1] - 0.028, fz], 0.018, [0.9, 1.0, 0.9], [i * 0.8, s * 0.5, 0.2], 1);
  }
  k.add(
    sweep(
      smooth(
        [
          { at: [at[0] - s * 0.02, at[1] + 0.02, at[2] + 0.05], w: 0.019 },
          { at: [at[0] - s * 0.034, at[1] - 0.03, at[2] + 0.062], w: 0.017 },
        ],
        6,
      ),
      { sides: 9, ends: [0.01, 0.012] },
    ),
    HIDE,
  );
}

function arm(k: Kit, s: 1 | -1): void {
  const right = s < 0;
  const shoulder: V3 = [s * 0.205, 0.69, 0];
  const elbow: V3 = right ? [-0.345, 0.575, 0.02] : [0.3, 0.53, -0.04];
  const wrist: V3 = right ? [-0.34, 0.735, 0.085] : [0.315, 0.39, 0.055];
  k.part(right ? "armR" : "armL", shoulder, () => {
    const upper = smooth([{ at: [s * 0.16, 0.7, 0] as V3, w: 0.068 }, { at: lerp(shoulder, elbow, 0.45), w: 0.078 }, { at: elbow, w: 0.056 }], 13);
    k.add(sweep(upper, { sides: 22, ends: ["open", 0.024], side: [0, 0, 1] }), hidePaint);

    // Layered craggy volcanic shoulder pauldron with chiseled rim and rock spikes.
    k.group({ x: s * 0.212, y: 0.712, z: 0, rz: -s * 0.6 }, () => {
      for (let tier = 1; tier >= 0; tier--) {
        const r = 0.106 - tier * 0.01;
        k.add(
          sweep(
            [
              { at: [0, -0.035 - tier * 0.02, 0], w: r * 1.04 },
              { at: [0, 0.015 - tier * 0.02, 0], w: r * 0.9 },
              { at: [0, 0.062 - tier * 0.015, 0], w: r * 0.5 },
            ],
            { sides: 14, ends: ["open", 0.016] },
          ),
          CRUST,
          { facet: true, crisp: true },
        );
      }
      seam(
        k,
        [
          [-0.07, -0.03, 0.07],
          [0, -0.025, 0.1],
          [0.07, -0.03, 0.07],
        ],
        0.006,
      );
    });
    for (const [x, z, r] of [
      [0.19, 0.035, 0.035],
      [0.25, -0.02, 0.032],
      [0.22, -0.052, 0.024],
    ] as const) {
      k.add(shape.cone(r, 0.105, 8), CRUST_DARK, { x: s * x, y: 0.79 - (x - 0.19) * 0.7, z, rz: -s * (x - 0.05) * 2.4, facet: true });
    }

    k.part(right ? "foreR" : "foreL", elbow, () => {
      const fore = smooth([{ at: elbow, w: 0.056 }, { at: lerp(elbow, wrist, 0.4), w: 0.07 }, { at: wrist, w: 0.05 }], 13);
      k.add(sweep(fore, { sides: 22, ends: [0.02, 0.01], side: [0, 0, 1] }), hidePaint);

      // Overlapping faceted volcanic rock bracer chunks (no banded stripes) + glowing inner seams.
      const mFore = lerp(elbow, wrist, 0.42);
      const uFore = lerp(elbow, wrist, 0.74);
      rockChunk(k, [elbow[0] + s * 0.02, elbow[1] + 0.005, elbow[2] - 0.012], 0.044, [0.88, 1.05, 0.85], [0.2, s * 0.4, 0.3], 1);
      rockChunk(k, [mFore[0] + s * 0.024, mFore[1], mFore[2] - 0.014], 0.056, [0.85, 1.25, 0.92], [-0.3, s * 0.5, -0.2], 1);
      rockChunk(k, [uFore[0] + s * 0.018, uFore[1], uFore[2] - 0.01], 0.046, [0.82, 1.05, 0.86], [0.4, s * 0.2, 0.1], 1);

      const [m, inner] = [lerp(elbow, wrist, 0.45), -s * 0.052];
      seam(
        k,
        [
          [elbow[0] + inner * 0.7, elbow[1] + 0.01, elbow[2] + 0.044],
          [m[0] + inner, m[1] - 0.02, m[2] + 0.05],
          [m[0] + inner * 0.7, m[1] + 0.03, m[2] + 0.066],
          [wrist[0] + inner * 0.6, wrist[1], wrist[2] + 0.044],
        ],
        0.009,
      );

      if (!right) return hand(k, [wrist[0] + 0.004, wrist[1] - 0.03, wrist[2] + 0.012], 1, false);
      k.part("weapon", [wrist[0], wrist[1] + 0.02, wrist[2] + 0.005], () => {
        hand(k, [wrist[0], wrist[1] + 0.02, wrist[2] + 0.005], -1, true);
        const at: V3 = [wrist[0] - 0.005, wrist[1] + 0.165, wrist[2] + 0.012];
        k.part("arrow", at, () => {
          // High-detail fractured magma boulder with deep craggy ledges and glowing lava veins.
          const g = shape.rock(0.132, 3);
          const p = g.getAttribute("position") as BufferAttribute;
          for (let i = 0; i < p.count; i++) {
            const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
            const d = 0.88 + 0.24 * Math.abs(Math.sin(x * 39 + y * 57 + z * 47));
            p.setXYZ(i, x * d, y * d, z * d);
          }
          g.computeVertexNormals();
          k.add(
            g,
            (x, y, z) => mix(ROCK, shade(ROCK, 0.7), Math.abs(x * 37 + y * 53 + z * 41) % 1),
            { x: at[0], y: at[1], z: at[2], s: [1.05, 0.95, 1], ry: 0.4, facet: true, crisp: true },
          );
          for (const [x, y, z, r] of [
            [0.08, 0.05, 0.06, 0.07],
            [-0.07, -0.02, 0.07, 0.075],
            [-0.03, 0.08, -0.05, 0.075],
            [0.04, -0.06, -0.06, 0.062],
            [-0.06, 0.06, 0.04, 0.055],
          ] as const) {
            rockChunk(k, [at[0] + x, at[1] + y, at[2] + z], r, [1, 0.9, 1], [x * 20, 0, y * 20], 1, (px, py, pz) =>
              mix(ROCK, shade(ROCK, 0.72), Math.abs(px * 41 + py * 59 + pz * 37) % 1),
            );
          }
          const on = (a: number, b: number, r = 0.143): V3 => [
            at[0] + Math.sin(a) * Math.cos(b) * r * 1.05,
            at[1] + Math.sin(b) * r,
            at[2] + Math.cos(a) * Math.cos(b) * r,
          ];
          for (const a of [-0.35, 0.75, 2.4, 4.1]) {
            seam(k, [on(a, -0.9), on(a + 0.25, -0.45), on(a - 0.05, -0.1), on(a + 0.22, 0.3)], 0.013);
          }
        });
      });
    });
  });
}

function head(k: Kit): void {
  k.part("head", [0, 0.78, 0.02], () => {
    k.group({ y: 0.868, z: 0.03, s: 1.12 }, () => {
      k.add(
        sweep(
          smooth(
            [
              ring(0, -0.075, 0.012, 0.054, 0.05),
              ring(0, -0.035, 0.008, 0.077, 0.07),
              ring(0, 0.02, 0, 0.078, 0.077),
              ring(0, 0.06, -0.006, 0.06, 0.06),
            ],
            16,
          ),
          { sides: 26, ends: [0.01, 0.02], square: 2.4 },
        ),
        HIDE,
      );
      k.add(
        sweep([ring(0, 0.018, 0.075, 0.012, 0.012), ring(0, -0.016, 0.086, 0.02, 0.018)], { sides: 12, ends: [0.004, 0.008] }),
        shade(HIDE, 0.9),
      );
      both((s) => {
        eye(k, [s * 0.032, 0.008, 0.068], 0.0155, 0xffe070, s, true);
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.006, 0.02, 0.082], w: 0.013 },
                { at: [s * 0.04, 0.032, 0.077], w: 0.0165 },
                { at: [s * 0.073, 0.022, 0.046], w: 0.011 },
              ],
              8,
            ),
            { sides: 8, ends: [0.004, 0.006], side: [0, 1, 0] },
          ),
          CRUST_DARK,
          { facet: true },
        );
        k.add(
          sweep(
            [
              { at: [s * 0.024, -0.022, 0.072], w: 0.01 },
              { at: [s * 0.058, -0.016, 0.056], w: 0.012 },
              { at: [s * 0.072, -0.004, 0.026], w: 0.008 },
            ],
            { sides: 7, ends: [0.003, 0.003] },
          ),
          shade(HIDE, 0.88),
        );
        k.add(shape.rock(0.018, 1), HIDE, { x: s * 0.082, y: -0.005, z: 0.004, s: [0.6, 1.2, 0.9] });
        k.add(
          sweep(
            smooth(
              [
                { at: [0, -0.034, 0.083], w: 0.011 },
                { at: [s * 0.036, -0.046, 0.077], w: 0.0155 },
                { at: [s * 0.068, -0.082, 0.056], w: 0.004 },
              ],
              8,
            ),
            { sides: 10, ends: ["open", 0.004], side: [0, 1, 0] },
          ),
          HAIR.root,
          { glow: true },
        );
      });

      const down = (x: number, z: number, len: number, w: number, from: number, fork = 0): void =>
        void k.group({ x, y: -0.05, z, rx: Math.PI - 0.12, rz: x * 4.5 }, () =>
          firePlume(k, [0, 0, 0], { height: len, width: w, lean: [0, 0], curl: x < 0 ? 0.35 : -0.35, from, sides: 12, steps: 11, fork }),
        );
      down(0, 0.06, 0.21, 0.039, 0.08, 0.5);
      both((s) => {
        down(s * 0.036, 0.052, 0.17, 0.032, 0.18, 0.45);
        down(s * 0.066, 0.028, 0.125, 0.027, 0.3);
      });

      for (const [x, y, z, h, w, fork] of [
        [0, 0.055, 0.03, 0.13, 0.045, 0.52],
        [0.045, 0.045, 0.005, 0.125, 0.043, 0.46],
        [-0.045, 0.045, 0.005, 0.135, 0.043, 0.46],
        [0.025, 0.05, -0.04, 0.16, 0.05, 0.5],
        [-0.028, 0.05, -0.042, 0.145, 0.05, 0.5],
        [0.055, 0.0, -0.045, 0.125, 0.042, 0.4],
        [-0.055, 0.0, -0.045, 0.13, 0.042, 0.4],
        [0, 0.0, -0.065, 0.135, 0.05, 0.46],
      ] as const) {
        firePlume(k, [x, y, z], { height: h, width: w, lean: [x * 1.3, -0.055], curl: x > 0 ? 0.3 : -0.3, sides: 12, steps: 11, fork });
      }
    });
  });
}

function build(k: Kit, banner: number): void {
  both((s) => leg(k, s, banner));

  // Heavy studded leather belt & ornate 3D embossed gold buckle.
  k.add(
    sweep(
      [
        ring(0, 0.424, 0, 0.143, 0.118),
        ring(0, 0.445, 0, 0.15, 0.125),
        ring(0, 0.472, 0.002, 0.145, 0.119),
      ],
      { sides: 26, ends: ["open", "open"] },
    ),
    DARK_LEATHER,
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    if (Math.sin(a) > 0.75 && Math.abs(Math.cos(a)) < 0.35) continue;
    k.add(shape.gem(0.008), GOLD, { x: Math.cos(a) * 0.151, y: 0.448, z: Math.sin(a) * 0.126, shine: 0.75 });
  }
  k.group({ y: 0.449, z: 0.124 }, () => {
    for (const [w, h, x, y] of [
      [0.076, 0.013, 0, 0.028],
      [0.076, 0.013, 0, -0.028],
      [0.013, 0.068, 0.032, 0],
      [0.013, 0.068, -0.032, 0],
    ] as const) {
      k.add(shape.box(w, h, 0.018), GOLD, { x, y, shine: 0.75 });
    }
    k.add(shape.box(0.056, 0.048, 0.01), shade(GOLD, 0.75), { z: -0.002, shine: 0.6 });
    k.add(shape.gem(0.015), 0xff8020, { z: 0.009, s: [0.9, 1.1, 0.6], glow: true });
  });

  // Prominent owner-coloured folded center kilt tabard following legL gently so it moves cleanly in a step.
  k.follow("legL", (x, y) => Math.min(1, Math.max(0, (0.445 - y) / 0.12)) * Math.max(0, 0.5 + x * 3), () => {
    const tabardRows = [0, 0.25, 0.55, 0.82, 1].map((t) =>
      [-1, -0.5, 0, 0.5, 1].map((a): V3 => [a * (0.044 + t * 0.015), 0.445 - t * 0.18, 0.126 + t * 0.032 - a * a * 0.012]),
    );
    k.add(sheet(tabardRows.reverse(), 0.005), (_x, y) => (y < 0.28 ? GOLD : banner), { crisp: true });
  });

  k.part("chest", [0, 0.48, 0], () => {
    k.add(sweep(smooth(TRUNK, 26), { sides: 30, ends: [0.03, 0.01] }), hidePaint);

    both((s) => {
      crustSlab(k, s, [0.012, 0.668, 0.143], 0.042, 0.44, -0.08, [
        [0.012, -0.03],
        [0.05, -0.052],
        [0.118, -0.036],
        [0.15, 0.012],
        [0.128, 0.052],
        [0.05, 0.062],
        [0.012, 0.04],
      ]);
      crustSlab(k, s, [0.01, 0.573, 0.137], 0.036, 0.36, 0.14, [
        [0.012, -0.022],
        [0.07, -0.018],
        [0.092, 0.012],
        [0.07, 0.03],
        [0.012, 0.024],
      ]);
      crustSlab(k, s, [0.01, 0.512, 0.124], 0.036, 0.36, 0.14, [
        [0.012, -0.024],
        [0.055, -0.022],
        [0.078, 0.008],
        [0.068, 0.026],
        [0.012, 0.022],
      ]);
      crustSlab(k, s, [0.132, 0.568, 0.045], 0.026, 1.15, 0.1, [
        [-0.036, -0.028],
        [0.036, -0.024],
        [0.042, 0.018],
        [0, 0.032],
        [-0.038, 0.014],
      ]);
      // Broad upper back slabs + lower lumbar slabs.
      crustSlab(k, -s, [-0.012, 0.64, -0.134], 0.048, Math.PI + 0.4, 0, [
        [0.014, -0.1],
        [0.06, -0.075],
        [0.125, 0.0],
        [0.13, 0.055],
        [0.06, 0.08],
        [0.014, 0.05],
      ]);
      crustSlab(k, -s, [-0.012, 0.515, -0.114], 0.03, Math.PI + 0.35, 0.08, [
        [0.014, -0.034],
        [0.056, -0.028],
        [0.078, 0.014],
        [0.042, 0.038],
        [0.014, 0.028],
      ]);
      seam(
        k,
        [
          skin(TRUNK, 3.7, s > 0 ? 1.0 : 2.14, 0.004),
          skin(TRUNK, 2.55, s > 0 ? 0.75 : 2.39, 0.005),
          skin(TRUNK, 2.0, s > 0 ? 1.0 : 2.14, 0.007),
          skin(TRUNK, 1.2, s > 0 ? 0.75 : 2.39, 0.005),
        ],
        0.011,
      );
    });

    // Sculpted basalt spinal ridge plates down the back.
    for (const [y, z, r] of [
      [0.71, -0.11, 0.018],
      [0.645, -0.136, 0.022],
      [0.575, -0.13, 0.02],
      [0.51, -0.116, 0.016],
    ] as const) {
      rockChunk(k, [0, y, z], r, [0.85, 1.35, 1.15], [-0.2, 0, 0], 1);
    }

    seam(k, [skin(TRUNK, 3.7, 1.57, 0.005), skin(TRUNK, 2.9, 1.52, 0.013), skin(TRUNK, 2.2, 1.62, 0.013), skin(TRUNK, 1.1, 1.57, 0.005)], 0.012, FLAME.middle);
    seam(k, [skin(TRUNK, 2.35, 0.8, 0.011), skin(TRUNK, 2.25, 1.57, 0.019), skin(TRUNK, 2.35, 2.34, 0.011)], 0.01);
    seam(k, [skin(TRUNK, 3.8, 4.71, 0.005), skin(TRUNK, 2.8, 4.65, 0.017), skin(TRUNK, 1.6, 4.76, 0.007)], 0.012);

    both((s) => arm(k, s));
    head(k);
  });
}

export const fireGiant: Finished = { ...ORDINARY, build };