// Very-high-detail Guardian Spirit (Life): robed figure of pale gold light with 160-col deeply pleated
// single-silhouette robe and 27x13 flowing side over-drapes, embroidered owner-colour stole with tassels,
// swirling multi-strand ethereal wisp, serene sculpted face in a 64x24 fold-draped golden-trimmed hood,
// 84-seg filigree double-ring halo with 16 radiant spikes, 64-sided pleated bell sleeves with articulated
// guarding hands, three-tier 37-plume light-ray shoulder fans, and razor-sharp concentric star ward.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { elbow, lathe, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { tone } from "../pelt";
import { both, GOLD, shade } from "../soldier";

const ordinary = finished("guardian-spirit")!;

const ROBE = 0xfff0b4;
const FOLD = 0xf2cf72;
const FOLD_DEEP = 0xe3ba56;
const FACE = 0xfff1cf;
const TRIM = 0xe0ab3e;
const TRIM_BRIGHT = 0xffcf4a;
const HALF = Math.PI / 2;

const normV = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** High-subdivision sculpted glowing ray-feather with cambered vane and raised central luminous ridge. */
function lightPlume(
  k: Kit,
  s: 1 | -1,
  at: V3,
  angle: number,
  long: number,
  wide: number,
  colour: number,
  tip: number,
  curl = 0.12,
): void {
  const [c, d] = [Math.cos(angle), Math.sin(angle)];
  const rows = [0, 0.09, 0.18, 0.28, 0.38, 0.48, 0.58, 0.68, 0.76, 0.84, 0.9, 0.96, 1].map((t) => {
    const w = t < 0.3 ? 0.45 + (t / 0.3) * 0.45 : t < 0.75 ? 1 - ((t - 0.3) / 0.45) * 0.24 : ((1 - t) / 0.25) * 0.76 + 0.06;
    return [-1, -0.72, -0.45, -0.22, 0, 0.22, 0.45, 0.72, 1].map((e): V3 => {
      const along = t * long;
      const off = e * w * wide;
      const ridge = (1 - Math.abs(e)) * wide * 0.28 * (1 - t * 0.45);
      return [
        s * (at[0] + c * along - d * off),
        at[1] + d * along + c * off - curl * 0.35 * long * t * t * Math.abs(c),
        at[2] - curl * long * t * t - e * wide * 0.26 - Math.abs(e) * wide * 0.18 + ridge,
      ];
    });
  });
  if (s > 0) for (const r of rows) r.reverse();
  k.add(
    sheet(rows, 0),
    (x, y) => {
      const t = Math.min(1, Math.hypot(x - s * at[0], y - at[1]) / long);
      return t > 0.78 ? tip : tone(shade(colour, 0.92), colour, Math.min(1, t * 1.5));
    },
    { glow: true },
  );
}

/** Wide pleated bell sleeve and open guarding palm with articulated 3-knuckle fingers. */
function buildArm(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [s * 0.112, 0.478, 0];
  const { mid, end } = elbow(shoulder, [s * 0.205, 0.5, 0.155], 0.112, 0.112, [s * 0.8, -1, -0.2]);
  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [s * 0.085, 0.495, 0], w: 0.044 },
            { at: [(shoulder[0] + mid[0]) / 2, (shoulder[1] + mid[1]) / 2, mid[2] / 2], w: 0.047 },
            { at: mid, w: 0.046 },
          ],
          24,
        ),
        { sides: 44, ends: [0.014, 0.02] },
      ),
      ROBE,
    );
    k.part(s > 0 ? "foreL" : "foreR", mid, () => {
      const to = (t: number, down = 0): V3 => [
        mid[0] + (end[0] - mid[0]) * t,
        mid[1] + (end[1] - mid[1]) * t - down,
        mid[2] + (end[2] - mid[2]) * t,
      ];
      // Fluted bell sleeve with deep drapery folds and wide gold embroidered cuff.
      const sleeveGeo = sweep(
        smooth(
          [
            { at: to(-0.06), w: 0.044 },
            { at: to(0.22, 0.005), w: 0.048, h: 0.052 },
            { at: to(0.46, 0.016), w: 0.052, h: 0.066 },
            { at: to(0.7, 0.029), w: 0.056, h: 0.081 },
            { at: to(0.86, 0.037), w: 0.059, h: 0.089 },
          ],
          36,
        ),
        { sides: 64, ends: ["open", -0.05] },
      );
      const sp = sleeveGeo.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < sp.count; i++) {
        const [x, y, z] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
        const d = Math.hypot(x - mid[0], z - mid[2]) / 0.16;
        const ang = Math.atan2(y - mid[1], x - mid[0]);
        const pleat = Math.cos(ang * 8) * 0.0042 * Math.min(1, d);
        sp.setXYZ(i, x, y + pleat, z + pleat * 0.5);
      }
      sleeveGeo.computeVertexNormals();
      k.add(
        sleeveGeo,
        (_x, y, z) => {
          if (z > to(0.81)[2]) return TRIM;
          if (z > to(0.77)[2]) return TRIM_BRIGHT;
          return y < mid[1] - 0.025 ? FOLD : ROBE;
        },
        { crisp: true },
      );
      // Inner sleeve forearm wrapping cleanly into the wrist.
      k.add(
        sweep(
          smooth(
            [
              { at: to(0.5), w: 0.021 },
              { at: to(1.02), w: 0.019 },
            ],
            12,
          ),
          { sides: 28, ends: ["open", 0.005] },
        ),
        FACE,
      );

      // Sculpted open palm & wrist with 4 articulated 3-knuckle fingers and thumb.
      k.group({ x: end[0], y: end[1] + 0.022, z: end[2] + 0.004, rz: -s * 0.16, rx: -0.12, s: 1.18 }, () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, -0.028, 0], w: 0.018, h: 0.014 },
                { at: [0, -0.004, 0.003], w: 0.032, h: 0.016 },
                { at: [0, 0.022, 0], w: 0.031, h: 0.013 },
              ],
              20,
            ),
            { sides: 32, ends: [0.005, 0.005] },
          ),
          FACE,
        );
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) * 0.0165;
          const len = 0.064 - Math.abs(i - 1.5) * 0.007;
          const p0: V3 = [x, 0.016, 0];
          const p1: V3 = [x * 1.18, 0.016 + (len - 0.016) * 0.4, 0.002];
          const p2: V3 = [x * 1.36, 0.016 + (len - 0.016) * 0.72, 0.003];
          const p3: V3 = [x * 1.52, len, 0.002];
          k.add(
            sweep(
              smooth(
                [
                  { at: p0, w: 0.0088 },
                  { at: p1, w: 0.0084 },
                  { at: p2, w: 0.0076 },
                  { at: p3, w: 0.006 },
                ],
                22,
              ),
              { sides: 24, ends: ["open", 0.0045] },
            ),
            FACE,
          );
        }
        k.add(
          sweep(
            smooth(
              [
                { at: [-s * 0.02, -0.008, 0.002], w: 0.011 },
                { at: [-s * 0.036, 0.006, 0.006], w: 0.0092 },
                { at: [-s * 0.051, 0.021, 0.008], w: 0.0072 },
              ],
              18,
            ),
            { sides: 24, ends: [0.004, 0.0045] },
          ),
          FACE,
        );
      });
    });
  });
}

/** Serene sculpted face, layered draped golden-trimmed hood, and ornate double-ring spiked halo. */
function buildHead(k: Kit): void {
  k.part("head", [0, 0.53, 0], () =>
    k.group({ y: 0.61, z: 0.012, s: 1.28 }, () => {
      // Sculpted serene face with contoured cheeks and jawline.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.078, 0.014], w: 0.023, h: 0.021 },
              { at: [0, -0.06, 0.009], w: 0.044, h: 0.043 },
              { at: [0, -0.022, 0.004], w: 0.06, h: 0.06 },
              { at: [0, 0.02, 0], w: 0.063, h: 0.062 },
              { at: [0, 0.054, -0.004], w: 0.05, h: 0.052 },
            ],
            36,
          ),
          { sides: 56, ends: [0.006, 0.014] },
        ),
        (x, y, z) => (z > 0.02 && Math.abs(x) > 0.026 && y > -0.045 && y < -0.005 ? 0xffe4b8 : FACE),
      );
      // Sculpted straight nose with gentle wings.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.014, 0.058], w: 0.005, h: 0.005 },
              { at: [0, -0.01, 0.066], w: 0.0068, h: 0.0075 },
              { at: [0, -0.022, 0.07], w: 0.0105, h: 0.009 },
              { at: [0, -0.028, 0.062], w: 0.0065, h: 0.006 },
            ],
            12,
          ),
          { sides: 20, ends: ["open", 0.002] },
        ),
        shade(FACE, 0.95),
      );
      // Calm gentle lips.
      k.add(
        sweep(
          smooth(
            [-0.014, -0.005, 0, 0.005, 0.014].map((x) => ({
              at: [x, -0.044 + Math.abs(x) * 0.08, 0.055 - x * x * 14] as V3,
              w: Math.abs(x) > 0.009 ? 0.0012 : 0.0032,
            })),
            12,
          ),
          { sides: 14, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        0xc08a42,
      );

      both((s) => {
        k.add(new SphereGeometry(0.013, 24, 18), 0x6a4a1e, { x: s * 0.026, y: 0.003, z: 0.053, s: [0.9, 1.25, 0.55] });
        k.add(new SphereGeometry(0.0052, 14, 10), 0xffffff, { x: s * 0.026 + 0.003, y: 0.009, z: 0.0605, glow: true });
        k.add(
          sweep(
            smooth(
              [-1, 0, 1].map((t) => ({
                at: [s * 0.026 + t * 0.013, 0.025 - Math.abs(t) * 0.004, 0.056 - Math.abs(t) * 0.005] as V3,
                w: 0.0035,
                h: 0.0038,
              })),
              10,
            ),
            { sides: 14, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          0xcf9c4a,
        );
      });

      // Deep fold-draped hood with embossed golden trim and studs.
      const rim = (r: number, z: number, foldAmp = 0): V3[] =>
        Array.from({ length: 64 }, (_, i) => {
          const a = -0.64 + (i / 63) * (Math.PI + 1.28);
          const wave = Math.sin(a * 5) * foldAmp;
          return [Math.cos(a) * (r + wave), Math.sin(a) * (r * 1.12 + wave * 0.5) - 0.004, z - Math.max(0, -Math.sin(a)) * 0.032];
        });
      const hoodProfile = [
        [0.069, 0.05, 0],
        [0.072, 0.047, 0.0008],
        [0.075, 0.044, 0.0015],
        [0.078, 0.037, 0.0022],
        [0.08, 0.03, 0.003],
        [0.082, 0.019, 0.0035],
        [0.084, 0.008, 0.004],
        [0.0845, -0.004, 0.0038],
        [0.084, -0.016, 0.0035],
        [0.081, -0.029, 0.003],
        [0.078, -0.042, 0.0025],
        [0.071, -0.054, 0.002],
        [0.064, -0.066, 0.0015],
        [0.053, -0.075, 0.0008],
        [0.042, -0.084, 0],
        [0.03, -0.09, 0],
        [0.018, -0.096, 0],
        [0.012, -0.101, 0],
        [0.006, -0.106, 0],
      ] as const;
      k.add(
        sheet(
          hoodProfile.map(([r, z, f]) => rim(r, z, f)),
          0.0035,
        ),
        (_x, y, z) => (z < -0.03 || y < -0.04 ? FOLD : ROBE),
      );
      k.add(sweep(rim(0.072, 0.05, 0).map((at) => ({ at, w: 0.008 })), { sides: 24, ends: [0.004, 0.004], side: [0, 0, 1] }), TRIM, {
        shine: 0.65,
      });
      rim(0.072, 0.05, 0).forEach((at, i) => {
        if (i % 4 === 2 && i > 3 && i < 60) {
          k.add(new SphereGeometry(0.004, 14, 10), TRIM_BRIGHT, { x: at[0], y: at[1], z: at[2] + 0.005, shine: 0.8 });
        }
      });

      // Ornate filigree double-ring halo studded with 16 radiant light spikes.
      k.add(new TorusGeometry(0.077, 0.0082, 24, 84), 0xffd95e, { y: 0.128, z: -0.014, rx: HALF - 0.16, glow: true });
      k.add(new TorusGeometry(0.062, 0.003, 18, 68), 0xfff5cc, { y: 0.128, z: -0.014, rx: HALF - 0.16, glow: true });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        const rIn = 0.082;
        const rOut = i % 2 === 0 ? 0.126 : 0.105;
        k.group({ y: 0.128, z: -0.014, rx: HALF - 0.16 }, () => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [Math.cos(a) * rIn, Math.sin(a) * rIn, 0], w: i % 2 === 0 ? 0.0048 : 0.0032 },
                  { at: [Math.cos(a) * rOut, Math.sin(a) * rOut, 0], w: 0.0008 },
                ],
                6,
              ),
              { sides: 12, ends: ["open", 0.0008], side: [0, 0, 1] },
            ),
            0xfff4c2,
            { glow: true },
          );
        });
      }
    }),
  );
}

/** Multi-strand swirling ethereal wisp, single graceful deeply pleated robe with vertical side over-drapes, and tasseled stole. */
export function buildGuardianSpirit(k: Kit, banner: number): void {
  const line: [number, number, number][] = [
    [0.3, 0, 0.09],
    [0.21, -0.004, 0.092],
    [0.14, -0.03, 0.074],
    [0.09, -0.085, 0.054],
    [0.064, -0.155, 0.037],
    [0.066, -0.225, 0.023],
    [0.1, -0.28, 0.012],
    [0.145, -0.29, 0.003],
  ];
  const wisp = (from: number, to: number, steps: number) =>
    smooth(
      line.slice(from, to).map(([y, z, w]) => ({ at: [Math.max(0, 0.2 - y) * 0.14, y, z] as V3, w, h: w * 0.82 })),
      steps,
    );

  k.part("tail", [0, 0.3, 0], () => {
    k.soft(
      (_x, y) => (0.32 - y) / 0.14,
      () => {
        k.add(sweep(wisp(0, 4, 28), { sides: 48, ends: ["open", "open"] }), (_x, y) => (y < 0.13 ? 0xffe9a6 : FOLD), { glow: true });
        for (const phase of [0, Math.PI * 0.67, Math.PI * 1.33]) {
          const ribbon = Array.from({ length: 18 }, (_, i) => {
            const t = i / 17;
            const y = 0.26 - t * 0.17;
            const z = -t * 0.085;
            const r = 0.095 - t * 0.035;
            const a = phase + t * 2.5;
            return {
              at: [Math.cos(a) * r + Math.max(0, 0.2 - y) * 0.14, y, z + Math.sin(a) * r * 0.8] as V3,
              w: 0.011 * (1 - t * 0.3),
              h: 0.005,
            };
          });
          k.add(sweep(ribbon, { sides: 16, ends: [0.002, "open"], side: [0, 1, 0] }), 0xfff5cc, { glow: true });
        }
      },
    );

    k.part("tailEnd", [0.015, 0.09, -0.085], () =>
      k.soft(
        (_x, _y, z) => (-0.06 - z) / 0.08,
        () => {
          k.add(sweep(wisp(3, 8, 42), { sides: 48, ends: ["open", 0.004] }), (_x, y, z) => (z < -0.2 || y > 0.1 ? 0xfffbe6 : 0xffe9a6), {
            glow: true,
          });
          for (const phase of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
            const pts = wisp(3, 8, 22);
            const tendril = pts.map((p, idx) => {
              const t = idx / (pts.length - 1);
              const a = phase + t * 4.1;
              const r = p.w * (1.28 - t * 0.32);
              return { at: [p.at[0] + Math.cos(a) * r, p.at[1] + Math.sin(a) * r * 0.72, p.at[2]] as V3, w: 0.0085 * (1 - t * 0.82), h: 0.004 };
            });
            k.add(sweep(tendril, { sides: 14, ends: ["open", 0.001], side: [0, 1, 0] }), 0xfffbe8, { glow: true });
          }
        },
      ),
    );

    // Graceful full-length deeply pleated robe + vertical open-front side drapes + embroidered banner stole.
    k.soft(
      (_x, y) => ((0.34 - y) / 0.2) * 0.7,
      () => {
        const [n, folds] = [160, 9];
        const deep = (a: number): number => Math.cos(a * folds + Math.sin(a * 2) * 0.55) + 0.22 * Math.cos(a * folds * 2);
        const row = (t: number, out = 0): V3[] =>
          Array.from({ length: n + 1 }, (_, i): V3 => {
            const a = (i / n) * TAU;
            const r = (0.08 + 0.094 * t ** 1.15) * (1 + deep(a) * 0.085 * t) + out;
            return [Math.sin(a) * r, 0.355 - t * (0.264 + deep(a) * 0.028), Math.cos(a) * r * (0.8 + t * 0.09) - 0.012 * t];
          });
        const ts = Array.from({ length: 28 }, (_, i) => 1 - i / 27);
        k.add(
          sheet(
            ts.map((t) => row(t)),
            0,
          ),
          (x, y, z) => {
            const t = (0.355 - y) / 0.27;
            if (t > 0.94) return TRIM;
            if (t > 0.9) return TRIM_BRIGHT;
            return tone(ROBE, FOLD, (0.36 - deep(Math.atan2(x, z)) * 0.84) * Math.min(1, t * 1.8));
          },
        );

        // Flowing side & back over-drape panels parting cleanly on either side of the front stole.
        both((s) => {
          const panelRows = ts.slice(1).map((t) =>
            Array.from({ length: 13 }, (_, i) => i / 12).map((u): V3 => {
              const a = s * (0.48 + u * 2.35);
              const flare = 0.008 * Math.sin(u * Math.PI) * t;
              const r = (0.082 + 0.095 * t ** 1.15) * (1 + deep(a) * 0.08 * t) + flare;
              return [Math.sin(a) * r, 0.355 - t * (0.258 + deep(a) * 0.026), Math.cos(a) * r * (0.8 + t * 0.09) - 0.012 * t];
            }),
          );
          if (s < 0) for (const r of panelRows) r.reverse();
          k.add(sheet(panelRows, 0), (x, y, z) => {
            const t = (0.355 - y) / 0.26;
            const a = Math.abs(Math.atan2(x, z));
            if (a < 0.55 || t > 0.9) return TRIM;
            return tone(ROBE, FOLD_DEEP, (0.32 - deep(Math.atan2(x, z)) * 0.75) * Math.min(1, t * 1.8));
          });
        });

        // Hanging owner-colour banner stole with embossed gold border, emblems, and tassels.
        both((s) => {
          const strip = (half: number, out: number, low: number): V3[][] =>
            Array.from({ length: 15 }, (_, i) => low + (i / 14) * (0.352 - low)).map((y) =>
              [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map(
                (e) => [s * 0.034 + e * half, y, 0.075 + (0.352 - y) * 0.36 + out - (y < 0.15 ? 0.002 : 0)] as V3,
              ),
            );
          k.add(sheet(strip(0.026, 0, 0.128), 0.004), TRIM, { shine: 0.55 });
          k.add(sheet(strip(0.0195, 0.0045, 0.142), 0.002), (_x, y) => shade(banner, 0.96 + Math.sin(y * 60) * 0.06));
          k.add(new SphereGeometry(0.0075, 16, 12), GOLD, { x: s * 0.034, y: 0.175, z: 0.146, s: [0.9, 1.3, 0.4], shine: 0.75 });
          for (const off of [-0.015, -0.009, -0.003, 0.003, 0.009, 0.015]) {
            k.add(
              sweep(
                smooth(
                  [
                    { at: [s * 0.034 + off, 0.132, 0.153], w: 0.0028 },
                    { at: [s * 0.034 + off * 1.12, 0.102, 0.162], w: 0.0012 },
                  ],
                  6,
                ),
                { sides: 10, ends: ["open", 0.001] },
              ),
              TRIM_BRIGHT,
              { shine: 0.55 },
            );
          }
        });
      },
    );
  });

  k.part("chest", [0, 0.35, 0], () => {
    // Sculpted upper torso robe.
    k.soft(
      (_x, y) => (y - 0.32) / 0.06,
      () => {
        const torso = sweep(
          smooth(
            [
              { at: [0, 0.335, 0], w: 0.083, h: 0.066 },
              { at: [0, 0.37, 0], w: 0.081, h: 0.065 },
              { at: [0, 0.44, 0.004], w: 0.106, h: 0.077 },
              { at: [0, 0.492, 0], w: 0.108, h: 0.069 },
              { at: [0, 0.535, -0.002], w: 0.05, h: 0.045 },
            ],
            32,
          ),
          { sides: 64, ends: ["open", "open"], square: 2.2 },
        );
        k.add(torso, (_x, y, z) => (z < -0.03 ? FOLD : y < 0.37 ? shade(ROBE, 0.96) : ROBE));
      },
    );

    // Ornate contoured golden waist girdle with raised front medallion.
    k.add(
      lathe(
        smooth(
          [
            [1, -0.015],
            [1.08, -0.008],
            [1.1, 0],
            [1.08, 0.008],
            [1, 0.015],
          ].map(([w, y]) => ({ at: [0, y, 0] as V3, w })),
          14,
        ).map(({ at, w }) => [w, at[1]] as const),
        64,
        { ends: ["open", "open"] },
      ),
      TRIM,
      {
        y: 0.355,
        s: [0.085, 1, 0.07],
        shine: 0.7,
      },
    );
    k.add(new SphereGeometry(0.016, 22, 16), TRIM_BRIGHT, { y: 0.355, z: 0.078, s: [0.9, 1.15, 0.5], shine: 0.85 });

    // Owner-colour stole draped cleanly over both shoulders.
    both((s) => {
      const pts: [number, number, number][] = [
        [0.352, 0.034, 0.074],
        [0.381, 0.0345, 0.078],
        [0.41, 0.035, 0.082],
        [0.435, 0.0385, 0.081],
        [0.46, 0.042, 0.08],
        [0.481, 0.047, 0.072],
        [0.502, 0.052, 0.064],
        [0.514, 0.057, 0.048],
        [0.526, 0.062, 0.032],
        [0.525, 0.063, 0.01],
        [0.524, 0.064, -0.012],
      ];
      const strip = (half: number, out: number): V3[][] =>
        pts.map(([y, x, z]) =>
          [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map(
            (e) => [s * x! + e * half, y! + (z! < 0.04 ? out : 0) - e * s * (z! < 0.04 ? 0.01 : 0), z! + out] as V3,
          ),
        );
      k.add(sheet(strip(0.026, 0.002), 0.004), TRIM, { shine: 0.55 });
      k.add(sheet(strip(0.0195, 0.0065), 0.002), banner);
      k.add(new SphereGeometry(0.0068, 16, 12), GOLD, { x: s * 0.037, y: 0.435, z: 0.089, s: [0.9, 1.25, 0.4], shine: 0.75 });
    });

    // Three-tier luminous light-ray shoulder fans + golden filigree shoulder crest.
    both((s) =>
      k.part(s > 0 ? "wingL" : "wingR", [s * 0.05, 0.47, -0.07], () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.04, 0.49, -0.065], w: 0.01 },
                { at: [s * 0.07, 0.455, -0.08], w: 0.009 },
                { at: [s * 0.08, 0.405, -0.092], w: 0.006 },
              ],
              12,
            ),
            { sides: 16, ends: [0.003, 0.003] },
          ),
          TRIM,
          { shine: 0.7 },
        );
        for (let i = 0; i < 15; i++) {
          lightPlume(
            k,
            s,
            [0.05 + i * 0.0015, 0.484 - i * 0.0055, -0.084 - i * 0.0018],
            1.25 - i * 0.132,
            0.278 - Math.abs(i - 5.5) * 0.012,
            0.02,
            i % 2 ? 0xffe093 : 0xffe9ae,
            0xfffbe8,
          );
        }
        for (let i = 0; i < 13; i++) {
          lightPlume(
            k,
            s,
            [0.046 + i * 0.0015, 0.485 - i * 0.006, -0.075 - i * 0.0015],
            1.18 - i * 0.14,
            0.188 - Math.abs(i - 5) * 0.008,
            0.018,
            i % 2 ? 0xffebaa : 0xfff4cc,
            0xffffff,
          );
        }
        for (let i = 0; i < 9; i++) {
          lightPlume(
            k,
            s,
            [0.044 + i * 0.0015, 0.485 - i * 0.0068, -0.068 - i * 0.0014],
            1.08 - i * 0.18,
            0.118 - Math.abs(i - 4) * 0.005,
            0.017,
            0xfff8de,
            0xffffff,
          );
        }
      }),
    );

    buildHead(k);
    both((s) => buildArm(k, s));

    // Sacred protective ward between the hands.
    k.part("spark", [0, 0.475, 0.2], () => {
      k.add(new TorusGeometry(0.035, 0.0046, 24, 84), TRIM_BRIGHT, { y: 0.475, z: 0.2, glow: true });
      k.add(new TorusGeometry(0.024, 0.0016, 16, 68), 0xfff6d2, { y: 0.475, z: 0.2, glow: true });
      k.add(shape.rock(0.007, 3), 0xffffff, { y: 0.475, z: 0.2, glow: true });
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const len = i % 2 === 0 ? 0.034 : 0.021;
        const w = i % 2 === 0 ? 0.0036 : 0.0024;
        const dir = normV([Math.sin(a), Math.cos(a), 0]);
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.475, 0.2], w },
                { at: [dir[0] * len, 0.475 + dir[1] * len, 0.2], w: 0.0005 },
              ],
              8,
            ),
            { sides: 12, ends: ["open", 0.0005], side: [0, 0, 1] },
          ),
          i % 2 === 0 ? 0xfffbe8 : 0xffe89e,
          { glow: true },
        );
      }
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        k.add(new SphereGeometry(0.0045, 14, 10), 0xffffff, { x: Math.sin(a) * 0.035, y: 0.475 + Math.cos(a) * 0.035, z: 0.2, glow: true });
      }
    });
  });
}

export const guardianSpirit: Finished = {
  gait: ordinary.gait,
  plain: ordinary.plain,
  wide: ordinary.wide,
  lift: ordinary.lift,
  whole: ordinary.whole,
  ghost: ordinary.ghost,
  build: buildGuardianSpirit,
};
