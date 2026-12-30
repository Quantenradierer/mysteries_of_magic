// Very-high-detail Griffins: sculpted eagle-lion body with dense layered plumage, 5-col cambered quill-ridged
// wings with 15 primaries, 15 secondaries, covert tiers and alula, scaled eagle legs with four-toed articulated
// talons, muscled lion haunches and paws, aligned stirrups, 15x29 scalloped banner blanket, and detailed steppefolk rider.
import { type BufferGeometry, SphereGeometry, Vector3 } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, rosy } from "../body";
import type { Finished } from "../finished";
import { griffins as ordinary } from "../griffins";
import { STEPPEFOLK } from "../steppefolk";
import { flesh, hide, lock, pelt, tone } from "../pelt";
import { CAVALRY } from "../sets";
import { both, DARK_LEATHER, GOLD, LEATHER, shade, STEEL } from "../soldier";

const LION = 0xdba452;
const LION_BACK = 0xb87c38;
const PLUME = 0xa9713a;
const WHITE = 0xf7f1e2;
const BEAK = 0xf6bb34;
const CLAW = 0x4a3c34;
const TUFT = 0x7a4626;
const CREAM = 0xe9d2a2;
const QUILL = 0xecd3a0;
const COVERT = 0xc98f4c;

const SKIN = STEPPEFOLK.skin;
const HAIR = 0x3f2c22;
const SAND = 0xf0dcae;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** High-subdivision cambered feather with a central quill ridge, curved along its length. */
function camberedFeather(from: V3, way: V3, long: number, w: number, face: V3, bend = -0.025, arch = 0.004): BufferGeometry {
  const d = new Vector3(...way).normalize();
  const side = new Vector3().crossVectors(d, new Vector3(...face)).normalize();
  const up = new Vector3().crossVectors(side, d).normalize();
  const rows = (
    [
      [0, 0.5],
      [0.14, 0.78],
      [0.28, 0.94],
      [0.44, 0.99],
      [0.6, 1.0],
      [0.74, 0.9],
      [0.86, 0.72],
      [0.94, 0.42],
      [1, 0.1],
    ] as const
  ).map(([t, wide]) => {
    const p = new Vector3(...from).addScaledVector(d, long * t).addScaledVector(up, bend * t * t);
    const r = Math.sin(t * Math.PI) * arch;
    const hw = w * wide;
    return [
      p.clone().addScaledVector(side, -hw).toArray() as V3,
      p.clone().addScaledVector(side, -hw * 0.5).addScaledVector(up, r * 0.65).toArray() as V3,
      p.clone().addScaledVector(up, r).toArray() as V3,
      p.clone().addScaledVector(side, hw * 0.5).addScaledVector(up, r * 0.65).toArray() as V3,
      p.clone().addScaledVector(side, hw).toArray() as V3,
    ];
  });
  return sheet(rows, 0.0045);
}

/** High-detail feathered wing with primaries, secondaries, crisp cream quill band, two covert tiers, and alula. */
function highFeatherWing(k: Kit, s: 1 | -1): void {
  const root: V3 = [0.085, 0.45, -0.08];
  const elbowPt: V3 = [0.23, 0.62, -0.13];
  const wrist: V3 = [0.37, 0.85, -0.09];
  const hand: V3 = [0.45, 0.97, -0.13];
  const first: V3 = [0.55, 0.8, -0.45];
  const middle: V3 = [0.45, 0.02, -1];
  const last: V3 = [0.2, -0.45, -0.9];
  const long: V3 = [0.32, 0.36, 0.25];

  const m = (p: V3): V3 => [s * p[0], p[1], p[2]];
  const span = new Vector3(...wrist).sub(new Vector3(...root));
  const face = new Vector3().crossVectors(span, new Vector3(...middle)).normalize();
  if (face.x > 0) face.negate();
  const n: V3 = [face.x, face.y, face.z];
  const off = (p: V3, by: number): V3 => [p[0] + n[0] * by, p[1] + n[1] * by, p[2] + n[2] * by];

  const lay = (from: V3, way: V3, l: number, w: number, layer: number, tip: number, base: number, bend = -0.028, arch = 0.004): void => {
    const at = off(from, layer);
    const [a, d] = [m(at), new Vector3(...m(way)).normalize()];
    k.add(
      camberedFeather(a, m(way), l, w, m(n), bend, arch),
      (x, y, z) => {
        const proj = (x - a[0]) * d.x + (y - a[1]) * d.y + (z - a[2]) * d.z;
        return proj > l * 0.72 ? tip : base;
      },
      { crisp: true, thin: 0.4 },
    );
  };

  k.part(s > 0 ? "wingL" : "wingR", m(root), () => {
    const armRings = smooth(
      [
        { at: m(root), w: 0.039, h: 0.056 },
        { at: m(lerp(root, elbowPt, 0.5)), w: 0.033, h: 0.045 },
        { at: m(elbowPt), w: 0.029, h: 0.038 },
        { at: m(lerp(elbowPt, wrist, 0.5)), w: 0.025, h: 0.032 },
        { at: m(wrist), w: 0.022, h: 0.028 },
      ],
      18,
    );
    k.add(sweep(armRings, { sides: 24, ends: [0.02, 0.012], side: [0, 0, 1] }), (_x, y) => tone(shade(PLUME, 0.9), PLUME, (y - 0.45) * 2));

    const arm = (t: number): V3 => (t < 0.5 ? lerp(root, elbowPt, t * 2) : lerp(elbowPt, wrist, t * 2 - 1));
    // 15 secondary flight feathers, preserving the bright cream band cleanly.
    for (let i = 0; i < 15; i++) {
      const t = (i + 0.5) / 15;
      const len = (long[2] + (long[1] - long[2]) * t) * (i < 2 ? 0.88 + i * 0.06 : 1);
      lay(arm(t), lerp(last, middle, t), len, 0.025, i * 0.0009, TUFT, QUILL, -0.028, 0.004);
    }
    // Two shorter covert tiers so the cream flight band stays prominent.
    for (const side of [1, -1]) {
      for (let i = 0; i < 12; i++) {
        const t = (i + 0.5) / 12;
        lay(arm(t), lerp(last, middle, t), (long[2] + (long[1] - long[2]) * t) * 0.44, 0.028, side * 0.013, COVERT, COVERT, -0.01, 0.003);
      }
      for (let i = 0; i < 9; i++) {
        const t = (i + 0.5) / 9;
        lay(arm(t), lerp(last, middle, t), (long[2] + (long[1] - long[2]) * t) * 0.25, 0.029, side * 0.02, PLUME, PLUME, -0.007, 0.002);
      }
    }

    k.part(s > 0 ? "tipL" : "tipR", m(wrist), () => {
      k.add(
        sweep(
          smooth(
            [
              { at: m(wrist), w: 0.022, h: 0.028 },
              { at: m(lerp(wrist, hand, 0.5)), w: 0.017, h: 0.022 },
              { at: m(hand), w: 0.012, h: 0.015 },
            ],
            14,
          ),
          { sides: 20, ends: [0.012, 0.012], side: [0, 0, 1] },
        ),
        PLUME,
      );
      // 15 primary flight feathers.
      for (let i = 0; i < 15; i++) {
        const t = i / 14;
        lay(lerp(wrist, hand, t), lerp(middle, first, t), long[1] + (long[0] - long[1]) * t, 0.023, 0.012 - i * 0.0009, TUFT, QUILL, -0.026, 0.004);
      }
      for (const side of [1, -1]) {
        for (let i = 0; i < 10; i++) {
          const t = i / 9;
          lay(
            lerp(wrist, hand, t),
            lerp(middle, first, t),
            (long[1] + (long[0] - long[1]) * t) * 0.41,
            0.026,
            side * 0.015,
            COVERT,
            COVERT,
            -0.009,
            0.003,
          );
        }
        for (let i = 0; i < 8; i++) {
          const t = i / 7;
          lay(
            lerp(wrist, hand, t),
            lerp(middle, first, t),
            (long[1] + (long[0] - long[1]) * t) * 0.24,
            0.024,
            side * 0.021,
            PLUME,
            PLUME,
            -0.006,
            0.002,
          );
        }
      }
      // Alula feathers at the wrist.
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        lay(
          lerp(wrist, hand, 0.08 + t * 0.14),
          lerp(middle, first, 0.45 + t * 0.25),
          0.1 - t * 0.018,
          0.014,
          0.024,
          shade(PLUME, 0.85),
          COVERT,
          -0.009,
          0.002,
        );
      }
    });
  });
}

/** Detailed front eagle leg: neat hugging trouser plumage, scaled shin, and four-toed articulated talons. */
function frontLeg(k: Kit, s: 1 | -1): void {
  const top: V3 = [s * 0.075, 0.37, 0.14];
  const knee: V3 = [s * 0.092, 0.19, 0.115];
  const foot: V3 = [s * 0.094, 0.012, 0.16];
  k.part(s > 0 ? "legL" : "legR", top, () => {
    const thighRings: Ring[] = smooth(
      [
        { at: [knee[0], knee[1] - 0.01, knee[2]], w: 0.04, h: 0.044 },
        { at: [s * 0.09, 0.27, 0.116], w: 0.056, h: 0.066 },
        { at: top, w: 0.05, h: 0.07 },
      ],
      18,
    );
    k.add(sweep(thighRings, { sides: 36, ends: [0.008, 0.01] }), (_x, y) => tone(shade(PLUME, 0.86), PLUME, (y - knee[1]) * 4));
    // Hugging downward-swept trouser feathers.
    pelt(
      k,
      thighRings,
      [
        { t: 0.16, from: 0, to: Math.PI * 1.85, n: 14 },
        { t: 0.38, from: 0.1, to: Math.PI * 1.85, n: 13 },
        { t: 0.62, from: 0.2, to: Math.PI * 1.85, n: 12 },
      ],
      () => ({ long: 0.038, w: 0.017, flow: [0, -1, 0], lift: 0.08, colour: PLUME, tip: shade(PLUME, 0.86), ridge: 0.3, flat: true }),
    );

    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      const shinRings = smooth(
        [
          { at: [knee[0], knee[1] + 0.02, knee[2]], w: 0.026, h: 0.028 },
          { at: [s * 0.093, 0.1, 0.132], w: 0.02, h: 0.022 },
          { at: [foot[0], foot[1] + 0.02, foot[2]], w: 0.024, h: 0.024 },
        ],
        16,
      );
      k.add(sweep(shinRings, { sides: 30, ends: ["open", "open"] }), BEAK);
      // Avian scute scales down the front of the yellow lower leg.
      for (let i = 0; i < 10; i++) {
        const t = 0.1 + i * 0.082;
        const p = lerp([knee[0], knee[1] + 0.01, knee[2]], [foot[0], foot[1] + 0.02, foot[2]], t);
        k.add(
          sweep(
            smooth(
              [
                { at: [p[0], p[1] + 0.009, p[2] + 0.014], w: 0.015, h: 0.007 },
                { at: [p[0], p[1] - 0.004, p[2] + 0.018], w: 0.013, h: 0.005 },
              ],
              5,
            ),
            { sides: 14, ends: [0.002, 0.003] },
          ),
          shade(BEAK, i % 2 ? 0.92 : 1.04),
          { crisp: true },
        );
      }
      // Four-toed eagle foot with articulated joints, dorsal scales, and curved talons.
      k.group({ x: foot[0], y: foot[1], z: foot[2], s: 0.95 }, () => {
        for (const a of [-0.55, 0, 0.55]) {
          const [sx, cz] = [Math.sin(a + s * 0.1), Math.cos(a)];
          const toe = smooth(
            [
              { at: [0, 0.03, 0], w: 0.018 },
              { at: [sx * 0.038, 0.025, cz * 0.038], w: 0.0165 },
              { at: [sx * 0.068, 0.017, cz * 0.068], w: 0.015 },
              { at: [sx * 0.092, 0.01, cz * 0.092], w: 0.012 },
            ],
            12,
          );
          k.add(sweep(toe, { sides: 18, ends: ["open", 0.004] }), BEAK);
          k.add(
            sweep(
              smooth(
                [
                  { at: [sx * 0.09, 0.011, cz * 0.09], w: 0.0105 },
                  { at: [sx * 0.115, 0.006, cz * 0.115], w: 0.007 },
                  { at: [sx * 0.132, -0.011, cz * 0.128], w: 0.0015 },
                ],
                8,
              ),
              { sides: 14, ends: ["open", "open"], side: [0, 1, 0] },
            ),
            CLAW,
            { shine: 0.3 },
          );
        }
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.028, 0], w: 0.015 },
                { at: [0, 0.018, -0.036], w: 0.012 },
                { at: [0, 0.008, -0.056], w: 0.009 },
                { at: [0, -0.007, -0.072], w: 0.0015 },
              ],
              10,
            ),
            { sides: 14, ends: ["open", "open"] },
          ),
          (_x, _y, z) => (z < -0.04 ? CLAW : BEAK),
          { crisp: true, shine: 0.25 },
        );
      });
    });
  });
}

/** Detailed hind lion leg: muscular haunch, subtle fur fringe, hock, and four-toed clawed feline paw. */
function backLeg(k: Kit, s: 1 | -1): void {
  const top: V3 = [s * 0.06, 0.38, -0.17];
  const knee: V3 = [s * 0.082, 0.165, -0.225];
  const paw: V3 = [s * 0.084, 0.03, -0.185];
  k.part(s > 0 ? "legBL" : "legBR", top, () => {
    const haunchRings: Ring[] = [
      { at: top, w: 0.052, h: 0.088 },
      { at: [s * 0.086, 0.305, -0.138], w: 0.056, h: 0.08 },
      { at: [s * 0.085, 0.22, -0.182], w: 0.037, h: 0.046 },
      { at: knee, w: 0.027, h: 0.031 },
    ];
    k.add(flesh(haunchRings, 24, { sides: 36, ends: ["open", 0.012] }), hide(LION_BACK, LION, shade(LION, 1.12)));
    pelt(
      k,
      haunchRings,
      [
        { t: 0.35, from: -Math.PI * 0.85, to: -Math.PI * 0.35, n: 8 },
        { t: 0.55, from: -Math.PI * 0.85, to: -Math.PI * 0.35, n: 7 },
      ],
      () => ({
        long: 0.036,
        w: 0.015,
        flow: [0, -1, -0.2],
        lift: 0.1,
        colour: LION_BACK,
        tip: LION,
        flat: true,
      }),
    );

    k.part(s > 0 ? "shinBL" : "shinBR", knee, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: knee, w: 0.027, h: 0.03 },
              { at: [s * 0.084, 0.095, -0.212], w: 0.024, h: 0.026 },
              { at: [paw[0], 0.045, paw[2]], w: 0.03, h: 0.028 },
            ],
            16,
          ),
          { sides: 28, ends: ["open", "open"] },
        ),
        LION,
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [paw[0], 0.03, -0.216], w: 0.031, h: 0.026 },
              { at: [paw[0], 0.034, -0.178], w: 0.043, h: 0.033 },
              { at: [paw[0], 0.024, -0.132], w: 0.038, h: 0.022 },
            ],
            14,
          ),
          { sides: 28, ends: [0.008, 0.012], square: 2.5 },
        ),
        shade(LION, 1.08),
      );
      for (const i of [-1.5, -0.5, 0.5, 1.5]) {
        const tx = paw[0] + i * 0.018;
        const tz = -0.128 - Math.abs(i) * 0.006;
        k.add(
          sweep(
            smooth(
              [
                { at: [tx, 0.02, tz - 0.02], w: 0.011, h: 0.011 },
                { at: [tx, 0.018, tz + 0.01], w: 0.0115, h: 0.011 },
                { at: [tx, 0.013, tz + 0.024], w: 0.008, h: 0.008 },
              ],
              8,
            ),
            { sides: 16, ends: ["open", 0.004] },
          ),
          shade(LION, 1.12),
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [tx, 0.015, tz + 0.02], w: 0.0065 },
                { at: [tx, 0.012, tz + 0.038], w: 0.0045 },
                { at: [tx, 0.003, tz + 0.048], w: 0.0012 },
              ],
              6,
            ),
            { sides: 12, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          CLAW,
          { shine: 0.3 },
        );
      }
    });
  });
}

const NECK: readonly Ring[] = [
  { at: [0, 0.4, 0.14], w: 0.112, h: 0.124 },
  { at: [0, 0.52, 0.21], w: 0.092, h: 0.1 },
  { at: [0, 0.62, 0.26], w: 0.07, h: 0.074 },
  { at: [0, 0.69, 0.285], w: 0.062, h: 0.064 },
];

/** Sculpted eagle head: brow ridges, detailed eyes, layered ear tufts, smooth cere, nostrils, and articulated beak. */
function buildHead(k: Kit): void {
  k.part("head", [0, 0.66, 0.27], () => {
    k.group({ y: 0.7, z: 0.3, rx: 0.1, s: 1.3 }, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.02, -0.062], w: 0.045, h: 0.05 },
              { at: [0, 0.006, -0.02], w: 0.065, h: 0.063 },
              { at: [0, 0.008, 0.026], w: 0.058, h: 0.054 },
              { at: [0, 0, 0.06], w: 0.039, h: 0.04 },
            ],
            24,
          ),
          { sides: 48, ends: [0.012, 0.01] },
        ),
        (_x, y, z) => (y > 0.045 && z > 0.01 ? shade(WHITE, 0.96) : WHITE),
      );

      // Upper hooked raptor beak with smooth cere transition and recessed nostrils.
      const upperBeak = smooth(
        [
          { at: [0, 0.004, 0.044], w: 0.039, h: 0.038 },
          { at: [0, 0.005, 0.072], w: 0.033, h: 0.035 },
          { at: [0, 0.002, 0.102], w: 0.026, h: 0.03 },
          { at: [0, -0.016, 0.134], w: 0.017, h: 0.023 },
          { at: [0, -0.05, 0.146], w: 0.007, h: 0.01 },
          { at: [0, -0.075, 0.137], w: 0.001, h: 0.0015 },
        ],
        24,
      );
      k.add(sweep(upperBeak, { sides: 32, ends: ["open", "open"] }), (_x, _y, z) => (z < 0.06 ? shade(BEAK, 0.88) : BEAK), {
        shine: 0.25,
      });

      // Inner mouth palate.
      k.add(
        sweep(
          [
            { at: [0, -0.022, 0.04], w: 0.024, h: 0.01 },
            { at: [0, -0.024, 0.092], w: 0.015, h: 0.007 },
          ],
          { sides: 18, ends: [0.004, 0.004] },
        ),
        0x6b2824,
      );

      k.part("jaw", [0, -0.024, 0.02], () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, -0.034, 0.02], w: 0.032, h: 0.014 },
                { at: [0, -0.034, 0.065], w: 0.026, h: 0.013 },
                { at: [0, -0.033, 0.096], w: 0.017, h: 0.01 },
                { at: [0, -0.029, 0.119], w: 0.006, h: 0.006 },
              ],
              18,
            ),
            { sides: 28, ends: [0.006, 0.004] },
          ),
          shade(BEAK, 0.86),
          { shine: 0.22 },
        );
        k.add(
          sweep(
            [
              { at: [0, -0.026, 0.036], w: 0.016, h: 0.006 },
              { at: [0, -0.026, 0.078], w: 0.008, h: 0.004 },
            ],
            { sides: 14, ends: [0.003, 0.003] },
          ),
          0xa84840,
        );
      });

      both((s) => {
        k.add(new SphereGeometry(0.0055, 14, 10), 0x452d14, { x: s * 0.017, y: 0.016, z: 0.075, s: [0.6, 0.9, 1.4] });
        k.add(new SphereGeometry(0.019, 24, 18), 0x2a2018, { x: s * 0.046, y: 0.016, z: 0.036, s: [0.55, 1.05, 1.05] });
        k.add(new SphereGeometry(0.0175, 24, 18), 0xffbd2e, { x: s * 0.05, y: 0.016, z: 0.037, s: [0.62, 1.02, 1.02] });
        k.add(new SphereGeometry(0.0102, 16, 12), 0x18100c, { x: s * 0.0565, y: 0.016, z: 0.04, s: [0.48, 0.95, 0.95] });
        k.add(new SphereGeometry(0.0042, 12, 8), 0xffffff, { x: s * 0.06, y: 0.022, z: 0.044 });
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.018, 0.034, 0.074], w: 0.009, h: 0.007 },
                { at: [s * 0.048, 0.044, 0.044], w: 0.013, h: 0.009 },
                { at: [s * 0.062, 0.043, 0.004], w: 0.011, h: 0.008 },
                { at: [s * 0.06, 0.036, -0.02], w: 0.006, h: 0.005 },
              ],
              18,
            ),
            { sides: 18, ends: [0.003, 0.004] },
          ),
          shade(WHITE, 0.92),
        );
        // Clean layered ear tufts.
        const tuft = (ox: number, oy: number, oz: number, len: number, w: number, col: number): void => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [s * (0.038 + ox), 0.042 + oy, -0.02 + oz], w: w, h: w * 0.55 },
                  { at: [s * (0.056 + ox * 1.15), 0.088 + oy * 0.8 + len * 0.4, -0.05 + oz], w: w * 0.86, h: w * 0.42 },
                  { at: [s * (0.068 + ox * 1.3), 0.132 + oy * 0.5 + len, -0.092 + oz - len * 0.3], w: 0.0015, h: 0.001 },
                ],
                18,
              ),
              { sides: 18, ends: ["open", "open"] },
            ),
            (_x, y) => (y > 0.115 ? TUFT : col),
          );
        };
        tuft(0, 0, 0, 0.015, 0.02, PLUME);
        tuft(-0.008, -0.006, -0.006, -0.014, 0.014, COVERT);
      });
      // Sculpted crown & nape feathers on top of the head.
      for (const [cx, cy, cz, cw, cl] of [
        [0, 0.058, 0.01, 0.018, 0.044],
        [-0.016, 0.055, 0.006, 0.014, 0.04],
        [0.016, 0.055, 0.006, 0.014, 0.04],
        [-0.028, 0.05, -0.004, 0.013, 0.038],
        [0.028, 0.05, -0.004, 0.013, 0.038],
        [0, 0.05, -0.022, 0.02, 0.046],
        [-0.022, 0.045, -0.028, 0.015, 0.042],
        [0.022, 0.045, -0.028, 0.015, 0.042],
        [0, 0.042, -0.044, 0.018, 0.044],
        [-0.02, 0.038, -0.046, 0.014, 0.04],
        [0.02, 0.038, -0.046, 0.014, 0.04],
      ] as const) {
        lock(
          k,
          { at: [cx, cy, cz], out: [cx * 2, 1, -0.3] },
          {
            long: cl,
            w: cw,
            flow: [cx * 0.5, -0.25, -1],
            lift: 0.14,
            colour: WHITE,
            tip: 0xe6decb,
            ridge: 0.25,
            flat: true,
          },
        );
      }
    });
  });
}

function buildGriffin(k: Kit, banner: number): void {
  const lion = hide(LION_BACK, LION, shade(LION, 1.14));
  const plume = hide(shade(PLUME, 0.84), PLUME, shade(PLUME, 1.14));

  const bodyRings: Ring[] = [
    { at: [0, 0.39, -0.25], w: 0.055, h: 0.055 },
    { at: [0, 0.39, -0.2], w: 0.1, h: 0.098 },
    { at: [0, 0.375, -0.1], w: 0.1, h: 0.092 },
    { at: [0, 0.378, 0.01], w: 0.112, h: 0.106 },
    { at: [0, 0.4, 0.12], w: 0.125, h: 0.13 },
    { at: [0, 0.43, 0.2], w: 0.1, h: 0.105 },
  ];
  k.add(flesh(bodyRings, 36, { sides: 56, ends: [0.02, 0.035] }), (x, y, z, n) => {
    if (z > 0.04) return plume(x, y, z, n);
    if (z > -0.02) return tone(lion(x, y, z, n), plume(x, y, z, n), (z + 0.02) / 0.06);
    return lion(x, y, z, n);
  });

  // Breast feathers confined strictly to the front eagle chest.
  pelt(
    k,
    bodyRings,
    [
      { t: 0.78, from: -2.9, to: -0.24, n: 14 },
      { t: 0.86, from: -2.95, to: -0.18, n: 14 },
      { t: 0.94, from: -3.0, to: -0.14, n: 14 },
    ],
    (t) => ({
      long: 0.048,
      w: 0.02,
      flow: [0, -0.82, -0.56],
      lift: 0.09,
      ridge: 0.28,
      colour: t > 0.88 ? COVERT : PLUME,
      tip: shade(PLUME, 0.82),
      flat: true,
    }),
  );

  both((s) => {
    frontLeg(k, s);
    backLeg(k, s);
    highFeatherWing(k, s);
  });

  k.part("neck", [0, 0.46, 0.15], () => {
    k.soft(
      (_x, y) => (y - 0.4) / 0.14,
      () => {
        const smoothNeck = smooth(NECK, 28);
        k.add(sweep(smoothNeck, { sides: 48, ends: ["open", 0.01] }), (_x, y) =>
          y < 0.455 ? tone(CREAM, WHITE, (y - 0.4) / 0.055) : WHITE,
        );
        // Sleek hugging collar ruff of overlapping feathers.
        pelt(
          k,
          NECK,
          [
            { t: 0.18, from: -3.4, to: 0.3, n: 18 },
            { t: 0.34, from: -3.45, to: 0.34, n: 18 },
            { t: 0.5, from: -3.5, to: 0.38, n: 17 },
            { t: 0.66, from: -3.55, to: 0.45, n: 16 },
            { t: 0.82, from: -3.6, to: 0.5, n: 14 },
          ],
          (t) => ({
            long: 0.092 - t * 0.026,
            w: 0.026 - t * 0.005,
            flow: [0, -1, -0.1],
            lift: 0.11,
            ridge: 0.24,
            colour: t < 0.3 ? CREAM : WHITE,
            tip: t < 0.3 ? 0xc99a5a : 0xe4dccb,
            flat: true,
          }),
        );
      },
    );
    buildHead(k);
  });

  // Lion tail with smooth S-curve and multi-lock tufted tip.
  k.part("tail", [0, 0.41, -0.25], () => {
    k.soft(
      (_x, _y, z) => (-0.24 - z) / 0.06,
      () =>
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.41, -0.235], w: 0.027 },
                { at: [0, 0.38, -0.33], w: 0.02 },
                { at: [0, 0.385, -0.42], w: 0.0175 },
              ],
              20,
            ),
            { sides: 28, ends: ["open", "open"] },
          ),
          LION,
        ),
    );
    k.part("tailEnd", [0, 0.385, -0.42], () => {
      const tipRings = smooth(
        [
          { at: [0, 0.385, -0.42], w: 0.0175 },
          { at: [0, 0.42, -0.475], w: 0.0165 },
          { at: [0, 0.48, -0.503], w: 0.016 },
          { at: [0, 0.53, -0.5], w: 0.015 },
        ],
        20,
      );
      k.add(sweep(tipRings, { sides: 28, ends: ["open", "open"] }), LION);
      const tuftCore = smooth(
        [
          { at: [0, 0.515, -0.502], w: 0.018 },
          { at: [0, 0.565, -0.495], w: 0.038 },
          { at: [0, 0.652, -0.455], w: 0.002 },
        ],
        16,
      );
      k.add(sweep(tuftCore, { sides: 28, ends: ["open", "open"] }), (_x, y) => (y > 0.59 ? shade(TUFT, 0.85) : TUFT));
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        lock(
          k,
          { at: [Math.cos(a) * 0.02, 0.54, -0.498 + Math.sin(a) * 0.02], out: [Math.cos(a), 0.15, Math.sin(a)] },
          {
            long: 0.072,
            w: 0.014,
            flow: [Math.cos(a) * 0.22, 0.9, Math.sin(a) * 0.22 + 0.32],
            lift: 0.2,
            colour: TUFT,
            tip: shade(TUFT, 0.78),
            ridge: 0.42,
          },
        );
      }
    });
  });

  // Crisp scalloped saddle blanket with clean trim band that follows the hem shape.
  const bY = 0.385;
  const bZ = -0.02;
  const half = 0.12;
  const high = 0.112;
  const drop = 0.118;
  const long = 0.195;
  const across = [
    1, 0.97, 0.94, 0.91, 0.88, 0.81, 0.74, 0.62, 0.5, 0.37, 0.25, 0.12, 0, -0.12, -0.25, -0.37, -0.5, -0.62, -0.74, -0.81, -0.88, -0.91,
    -0.94, -0.97, -1,
  ];
  const rows = Array.from({ length: 15 }, (_, i) => (i / 14) * 2 - 1).map((e, i) =>
    across.map((a, c): V3 => {
      const t = Math.abs(a);
      const cut = (c < 5 || c > 19) && i % 2 === 0 ? 0.026 : 0;
      const fold = Math.sin(e * Math.PI * 3) * 0.003 * Math.max(0, t - 0.35);
      if (t > 0.74) return [Math.sign(a) * half * 1.03 + fold, bY - ((t - 0.74) / 0.26) * drop + cut, bZ + (e * long) / 2];
      const turn = (a / 0.74) * (Math.PI / 2);
      return [Math.sin(turn) * half + fold, bY + Math.cos(turn) * high, bZ + (e * long) / 2];
    }),
  );
  k.add(
    sheet(rows, 0.004),
    (x, py, z) => {
      if (Math.abs(x) > half * 0.98 && py < bY - drop + 0.048) return SAND;
      if (py < bY - drop + 0.036) return SAND;
      return shade(banner, 0.98 + Math.sin(z * 36) * 0.04);
    },
    { crisp: true },
  );

  // Sculpted leather saddle with raised pommel/cantle, brass trim, side flaps, and stirrups aligned to the rider's boots.
  const seatY = 0.494;
  k.add(
    sweep(
      smooth(
        [
          { at: [0, seatY + 0.016, bZ - 0.082], w: 0.066, h: 0.026 },
          { at: [0, seatY + 0.002, bZ - 0.045], w: 0.068, h: 0.022 },
          { at: [0, seatY - 0.004, bZ - 0.005], w: 0.068, h: 0.02 },
          { at: [0, seatY + 0.004, bZ + 0.034], w: 0.058, h: 0.021 },
          { at: [0, seatY + 0.018, bZ + 0.062], w: 0.05, h: 0.025 },
        ],
        24,
      ),
      { sides: 32, ends: [0.012, 0.012] },
    ),
    (_x, y, z) => (y > seatY + 0.014 && (z < bZ - 0.068 || z > bZ + 0.052) ? DARK_LEATHER : 0xa8693a),
  );
  k.add(
    sweep(
      smooth(
        [
          { at: [-0.048, seatY + 0.028, bZ - 0.08], w: 0.0045 },
          { at: [0, seatY + 0.04, bZ - 0.086], w: 0.0055 },
          { at: [0.048, seatY + 0.028, bZ - 0.08], w: 0.0045 },
        ],
        16,
      ),
      { sides: 14, ends: [0.003, 0.003] },
    ),
    GOLD,
    { shine: 0.75 },
  );
  both((s) => {
    k.add(
      sheet(
        [
          [
            [s * 0.065, seatY - 0.005, bZ - 0.04],
            [s * 0.055, seatY - 0.005, bZ + 0.03],
          ],
          [
            [s * 0.125, seatY - 0.065, bZ - 0.042],
            [s * 0.118, seatY - 0.065, bZ + 0.028],
          ],
          [
            [s * 0.132, seatY - 0.12, bZ - 0.032],
            [s * 0.128, seatY - 0.12, bZ + 0.022],
          ],
        ],
        0.004,
      ),
      DARK_LEATHER,
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [s * 0.09, seatY - 0.015, 0], w: 0.0045, h: 0.0025 },
            { at: [s * 0.141, 0.39, 0.002], w: 0.0045, h: 0.0025 },
            { at: [s * 0.142, 0.326, 0.004], w: 0.004, h: 0.0025 },
          ],
          10,
        ),
        { sides: 10, ends: ["open", "open"] },
      ),
      LEATHER,
    );
    k.add(
      lathe(
        [
          [0.02, -0.004],
          [0.023, 0.004],
        ],
        20,
        { ends: ["open", "open"] },
      ),
      STEEL,
      { x: s * 0.142, y: 0.306, z: 0.004, rx: Math.PI / 2, ry: Math.PI / 2, shine: 0.8 },
    );
  });

  // Studded leather breastcollar strap with clean brass bosses.
  const cY = 0.375;
  const cZ = 0.12;
  const cW = 0.128;
  const cH = 0.142;
  const turns = Array.from({ length: 25 }, (_, i) => ((i / 24) * 2 - 1) * 1.6);
  const strapAt = (a: number, dy: number): V3 => [Math.sin(a) * cW, cY + dy + Math.abs(a) * 0.02, cZ + Math.cos(a) * cH];
  k.add(sheet([-0.013, 0, 0.013].map((dy) => turns.map((a) => strapAt(a, dy))), 0.0035), 0x8a4e2c);
  k.add(
    lathe(
      [
        [0.015, 0],
        [0.016, 0.004],
        [0.009, 0.009],
      ],
      24,
      { ends: ["open", 0.002] },
    ),
    GOLD,
    { y: cY, z: cZ + cH + 0.004, rx: Math.PI / 2, shine: 0.8 },
  );
  both((s) => {
    const p = strapAt(0.8, 0);
    k.add(
      lathe(
        [
          [0.011, 0],
          [0.012, 0.0035],
          [0.006, 0.007],
        ],
        20,
        { ends: ["open", 0.002] },
      ),
      GOLD,
      { x: p[0] * s * 1.03, y: p[1], z: p[2] + 0.004, rx: Math.PI / 2, ry: s * 0.7, shine: 0.8 },
    );
  });
}

/** High-detail Steppefolk rider built with exact CAVALRY + STEPPEFOLK joint pivots. */
function buildRider(k: Kit, banner: number): void {
  const m = STEPPEFOLK.m;
  const seat = { y: 0.508, z: -0.03, spread: 0.142 };
  const reach = m.upper + m.fore;
  const stance = CAVALRY.stance;

  const target = (side: 1 | -1, h: V3): V3 => [
    side * m.shoulder.x + h[0] * reach,
    m.shoulder.y + h[1] * reach,
    (m.shoulder.z ?? 0) + h[2] * reach,
  ];
  const hands = { R: target(-1, stance.handR), L: target(1, stance.handL) };

  const riderTrunk = (): void => {
    const { waist, chest, shoulder, unit } = m;
    const hem = waist.y - 0.045 * unit;
    const coatRings = smooth(
      [
        { at: [0, hem, 0], w: waist.w * 1.18, h: waist.h * 1.18 },
        { at: [0, waist.y, 0], w: waist.w, h: waist.h },
        { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
        { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 },
        { at: [0, shoulder.y + 0.036 * unit, 0], w: 0.04 * unit, h: 0.036 * unit },
      ],
      24,
    );
    k.add(
      sweep(coatRings, { sides: 44, ends: ["open", "open"], square: 2.3 }),
      (_x, y) => (y < hem + 0.012 ? SAND : shade(banner, 0.96 + Math.sin(y * 90) * 0.03)),
      { crisp: true },
    );
    k.add(
      lathe(
        [
          [1.02, -0.015],
          [1.08, -0.01],
          [1.08, 0.01],
          [1.02, 0.015],
        ],
        40,
        { square: 2.3, ends: ["open", "open"] },
      ),
      STEPPEFOLK.cloth.belt,
      { y: waist.y, s: [waist.w * 1.05, 1, waist.h * 1.05] },
    );
    k.add(
      plate(
        [
          [-0.014, -0.014],
          [0.014, -0.014],
          [0.014, 0.014],
          [-0.014, 0.014],
        ],
        0.008,
        0.002,
      ),
      GOLD,
      { y: waist.y, z: waist.h * 1.12, shine: 0.75 },
    );
    k.add(
      sheet(
        [
          [
            [-0.022, waist.y + 0.004, -waist.h * 1.12],
            [0.022, waist.y + 0.004, -waist.h * 1.12],
          ],
          [
            [-0.028, waist.y - 0.03, -waist.h * 1.24],
            [0.028, waist.y - 0.03, -waist.h * 1.24],
          ],
          [
            [-0.032, waist.y - 0.06, -waist.h * 1.38],
            [0.032, waist.y - 0.06, -waist.h * 1.38],
          ],
        ],
        0.003,
      ),
      shade(banner, 0.92),
    );
  };

  const riderChestOverlay = (): void => {
    const { chest, shoulder } = m;
    k.add(
      sweep(
        smooth(
          [
            { at: [0, chest.y - 0.02, 0], w: chest.w * 1.11, h: chest.h * 1.13 },
            { at: [0, (chest.y + shoulder.y) * 0.5, 0], w: chest.w * 1.1, h: chest.h * 1.08 },
            { at: [0, shoulder.y + 0.006, 0], w: chest.w * 1.06, h: chest.h },
            { at: [0, shoulder.y + 0.036, 0], w: 0.046, h: 0.042 },
          ],
          20,
        ),
        { sides: 44, ends: ["open", "open"], square: 2.3 },
      ),
      (x, _y, z) => {
        if (z > 0 && Math.abs(x) < 0.032) return banner;
        if (z > 0 && Math.abs(x) < 0.042) return GOLD;
        return 0xb07a46;
      },
      { crisp: true },
    );
    k.group({ x: m.waist.w * 0.92, y: m.waist.y - 0.02, z: 0.015, rx: 0.45, rz: 0.2 }, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.055, 0], w: 0.007, h: 0.005 },
              { at: [0, 0.01, 0], w: 0.011, h: 0.007 },
            ],
            8,
          ),
          { sides: 14, ends: [0.002, "open"] },
        ),
        DARK_LEATHER,
      );
      k.add(shape.box(0.024, 0.006, 0.012), GOLD, { y: 0.012, shine: 0.75 });
      k.add(
        lathe(
          [
            [0.007, 0.015],
            [0.008, 0.042],
          ],
          16,
        ),
        LEATHER,
      );
    });
  };

  const riderHead = (): void => {
    inHead(k, m, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.082, 0.016], w: 0.023, h: 0.021 },
              { at: [0, -0.064, 0.01], w: 0.045, h: 0.044 },
              { at: [0, -0.026, 0.004], w: 0.062, h: 0.062 },
              { at: [0, 0.02, 0], w: 0.067, h: 0.066 },
            ],
            22,
          ),
          { sides: 38, ends: [0.006, "open"] },
        ),
        rosy(SKIN),
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.012, 0.06], w: 0.006, h: 0.006 },
              { at: [0, -0.012, 0.072], w: 0.009, h: 0.01 },
              { at: [0, -0.025, 0.073], w: 0.011, h: 0.009 },
              { at: [0, -0.031, 0.065], w: 0.007, h: 0.006 },
            ],
            12,
          ),
          { sides: 16, ends: ["open", 0.002] },
        ),
        shade(SKIN, 0.95),
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.108, 0.034], w: 0.012, h: 0.012 },
              { at: [0, -0.074, 0.03], w: 0.044, h: 0.034 },
              { at: [0, -0.04, 0.02], w: 0.058, h: 0.05 },
            ],
            16,
          ),
          { sides: 32, ends: [0.006, "open"] },
        ),
        (_x, y) => (y < -0.08 ? shade(HAIR, 0.85) : HAIR),
      );
      both((s) => {
        k.add(new SphereGeometry(0.0115, 20, 14), 0xf3ece0, { x: s * 0.026, y: 0.001, z: 0.0565, s: [1, 0.95, 0.55] });
        k.add(new SphereGeometry(0.0078, 16, 12), 0x221814, { x: s * 0.0255, y: 0.001, z: 0.0605, s: [0.9, 1.05, 0.5] });
        k.add(new SphereGeometry(0.0032, 10, 8), 0xffffff, { x: s * 0.026 + 0.003, y: 0.005, z: 0.063 });
        k.add(
          sweep(
            smooth(
              [-1, 0, 1].map((t) => ({
                at: [s * 0.027 + t * 0.013, 0.018 - Math.abs(t) * 0.004, 0.061 - Math.abs(t) * 0.005] as V3,
                w: 0.004,
                h: 0.004,
              })),
              8,
            ),
            { sides: 10, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          HAIR,
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.002, -0.036, 0.067], w: 0.005, h: 0.004 },
                { at: [s * 0.018, -0.04, 0.062], w: 0.0055, h: 0.0045 },
                { at: [s * 0.034, -0.05, 0.05], w: 0.002, h: 0.002 },
              ],
              10,
            ),
            { sides: 12, ends: [0.001, "open"], side: [0, 1, 0] },
          ),
          HAIR,
        );
      });
      k.add(
        sweep(
          smooth(
            [
              { at: [0, 0.014, -0.004], w: 0.078, h: 0.075 },
              { at: [0, 0.036, -0.009], w: 0.09, h: 0.086 },
              { at: [0, 0.052, -0.012], w: 0.094, h: 0.089 },
              { at: [0, 0.078, -0.014], w: 0.08, h: 0.076 },
              { at: [0, 0.098, -0.014], w: 0.042, h: 0.04 },
            ],
            24,
          ),
          { sides: 44, ends: ["open", 0.012] },
        ),
        (_x, y) => shade(SAND, 0.96 + Math.sin(y * 180) * 0.05),
        { rx: -0.1 },
      );
      k.add(
        lathe(
          [
            [0.086, 0.026],
            [0.096, 0.034],
            [0.096, 0.049],
            [0.086, 0.058],
          ],
          40,
          { ends: ["open", "open"] },
        ),
        banner,
        { z: -0.007, rx: -0.12, s: [1.02, 1, 0.98] },
      );
      k.add(
        plate(
          [
            [0, -0.014],
            [0.011, 0],
            [0, 0.014],
            [-0.011, 0],
          ],
          0.007,
          0.002,
        ),
        GOLD,
        { y: 0.044, z: 0.086, rx: -0.12, shine: 0.8 },
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.178, -0.08], w: 0.048, h: 0.011 },
              { at: [0, -0.162, -0.075], w: 0.054, h: 0.014 },
              { at: [0, -0.09, -0.05], w: 0.073, h: 0.034 },
              { at: [0, -0.02, -0.03], w: 0.076, h: 0.05 },
              { at: [0, 0.03, -0.018], w: 0.076, h: 0.06 },
            ],
            18,
          ),
          { sides: 32, ends: [0.004, "open"] },
        ),
        (_x, y) => (y < -0.162 ? GOLD : shade(SAND, 0.94)),
        { crisp: true },
      );
    });
  };

  const riderHand = (at: V3, from: V3): void => {
    const size = 0.028 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.82, 20, 14), SKIN, { x: c * 0.3, z: d * 0.3 });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
        void k.add(
          sweep(
            smooth(
              [0, 0.35, 0.7, 1].map((t) => {
                const e = wrist + a + (b - a) * t;
                return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r] as V3, w: w * (1 - t * 0.18) };
              }),
              10,
            ),
            { sides: 14, ends: ["open", w * 0.45], side: [0, 1, 0] },
          ),
          shade(SKIN, 1.03),
        );
      [-0.65, -0.22, 0.2, 0.62].forEach((y, i) => finger(y, 0.7, 4 - Math.abs(i - 1.6) * 0.15, 0.84, 0.23));
      finger(0.55, -0.4, -2.1, 0.9, 0.23, 0.15);
    });
  };

  const riderArm = (side: 1 | -1, targetPt: V3, hint: V3, hold: () => void): void => {
    const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
    const { mid, end } = elbow(shoulder, targetPt, m.upper, m.fore, hint);
    const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
    const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });
    const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
    const size = Math.hypot(...way) || 1;
    const bent = (x: number, y: number, z: number): number =>
      0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
    const past = (x: number, y: number, z: number): number =>
      ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (m.fore * m.fore);
    k.part(side > 0 ? "armL" : "armR", shoulder, () => {
      k.part(side > 0 ? "foreL" : "foreR", mid, () => {
        k.soft(bent, () => {
          const rings = smooth([up(-0.12, 0.036), up(0.45, 0.034), up(0.84, 0.031), down(0.18, 0.031), down(0.65, 0.028), down(0.84, 0.025)], 26);
          k.add(
            sweep(rings, { sides: 32, ends: [0.014 * m.arm, "open"] }),
            (x, y, z) => {
              const t = past(x, y, z);
              if (t > 0.78) return GOLD;
              if (t > 0.65) return shade(SAND, 0.86);
              return SAND;
            },
            { crisp: true },
          );
        });
        riderHand(end, mid);
        hold();
      });
    });
  };

  const riderSpearDetailed = (): void => {
    k.group({ rx: 0.12, rz: 0.06 }, () => {
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.22 / m.unit, 0], w: 0.015 },
              { at: [0, 0.0, 0], w: 0.014 },
              { at: [0, 0.5, 0], w: 0.0115 },
            ],
            16,
          ),
          { sides: 24, ends: [0, "open"] },
        ),
        0xa8743c,
      );
      k.add(
        lathe(
          Array.from({ length: 7 }, (_, i) => [i % 2 ? 0.0165 : 0.0145, -0.05 + i * 0.016] as const),
          24,
          { ends: ["open", "open"] },
        ),
        DARK_LEATHER,
      );
      k.add(
        lathe(
          [
            [0.02, 0.48],
            [0.017, 0.512],
          ],
          24,
          { ends: ["open", "open"] },
        ),
        GOLD,
        { shine: 0.75 },
      );
      k.group({ y: 0.5, s: 1.15 }, () => {
        k.add(
          sweep(
            [
              { at: [0, 0, 0], w: 0.013, h: 0.01 },
              { at: [0, 0.045, 0], w: 0.039, h: 0.013 },
              { at: [0, 0.095, 0], w: 0.022, h: 0.008 },
              { at: [0, 0.15, 0], w: 0.0025, h: 0.0025 },
            ],
            { sides: 12, ends: ["open", 0.002] },
          ),
          (x) => (Math.abs(x) < 0.008 ? shade(STEEL, 0.85) : STEEL),
          { facet: true, shine: 0.92 },
        );
      });
      const folds = 16;
      const pY = 0.47;
      const pLong = 0.24;
      const pHigh = 0.12;
      const at = (t: number, v: number): V3 => {
        const wave = Math.sin(t * 7.2) * 0.017;
        return [pLong * t * 0.72 + wave * 0.7, pY - pHigh * v - pLong * t * 0.1, -0.008 - pLong * t * 0.68 + wave];
      };
      const row = (end: number, v0: number, v1: number): V3[] =>
        Array.from({ length: folds + 2 }, (_, i) => {
          const t = i / (folds + 1);
          return at(t * end, v0 + (v1 - v0) * t);
        });
      k.add(
        sheet(
          [
            row(1, 0, 0.12),
            row(0.92, 0.18, 0.24),
            row(0.84, 0.35, 0.35),
            row(0.7, 0.5, 0.5),
            row(0.84, 0.65, 0.65),
            row(0.92, 0.82, 0.76),
            row(1, 1, 0.88),
          ],
          0.002,
        ),
        shade(banner, 1.3),
        { thin: 0.35 },
      );
    });
  };

  k.group({ y: seat.y - m.hip.y, z: seat.z }, () => {
    k.part("rider", [0, m.hip.y, 0], () => {
      both((side) => {
        const hip: V3 = [side * m.hip.x, m.hip.y + 0.01, 0];
        const { mid, end } = elbow(hip, [side * seat.spread, m.hip.y - (m.thigh + m.shin) * 0.72, 0.03], m.thigh, m.shin, [
          side * 0.5,
          0.2,
          1,
        ]);
        k.add(
          sweep(
            smooth(
              [
                { at: lerp(hip, mid, -0.1), w: 0.042 * m.leg },
                { at: lerp(hip, mid, 0.45), w: 0.039 * m.leg },
                { at: lerp(hip, mid, 1.05), w: 0.033 * m.leg },
              ],
              16,
            ),
            { sides: 28, ends: ["open", 0.015] },
          ),
          STEPPEFOLK.cloth.legs,
        );
        const top: V3 = [mid[0], mid[1] - 0.004, mid[2]];
        k.add(
          sweep(
            smooth(
              [
                { at: [end[0], end[1] - 0.012, end[2]], w: 0.027 * m.leg },
                { at: lerp(end, top, 0.45), w: 0.032 * m.leg },
                { at: top, w: 0.04 * m.leg },
              ],
              16,
            ),
            { sides: 28, ends: ["open", 0] },
          ),
          (_x, py) => (py > end[1] + (top[1] - end[1]) * 0.72 ? shade(STEPPEFOLK.cloth.boots, 1.2) : STEPPEFOLK.cloth.boots),
        );
        k.group({ x: end[0], y: end[1] - 0.04, z: end[2], ry: side * 0.22 }, () => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, 0.022, -0.03], w: 0.021, h: 0.02 },
                  { at: [0, 0.025, 0.004], w: 0.027, h: 0.025 },
                  { at: [0, 0.015, 0.05], w: 0.027, h: 0.015 },
                ],
                14,
              ),
              { sides: 24, ends: [0.008, 0.012], square: 2.6 },
            ),
            shade(STEPPEFOLK.cloth.boots, 0.85),
          );
        });
      });

      k.part("chest", [0, m.waist.y, 0], () => {
        k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, riderTrunk);
        riderChestOverlay();
        riderHead();
        riderArm(-1, hands.R, stance.elbowR, () => {
          k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], s: m.unit }, riderSpearDetailed));
        });
        riderArm(1, hands.L, stance.elbowL, () => {});
      });
    });
  });
}

export const griffins: Finished = {
  gait: ordinary.gait,
  wide: ordinary.wide,
  build(k, banner) {
    buildGriffin(k, banner);
    buildRider(k, banner);
  },
};
