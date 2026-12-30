// High-detail battlefield beast bones (limit 2,000): sculpted horned beast skull with deep eye sockets,
// zygomatic arches, nasal cavity and teeth; ringed curved horns; continuous vertebral column with dorsal spines;
// flat-oval sculpted ribs grounded into the earth; snapped rib stub; and flared condyle femur.
import { BufferAttribute } from "three";
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, smooth, sweep, type V3 } from "../shapes";

const PALE = 0xf2ebd8;
const OLD = 0xd9cfb6;
const SOCKET = 0x2e251f;

const bonePaint: Paint = (x, y, z, n) => {
  const crack = chance(Math.round((x + 1) * 70), Math.round((z + 1) * 70));
  return tone(between(OLD, PALE, 0.35 + n.y * 0.45 + y * 2.5), 0.92 + crack * 0.12);
};

/** Evaluates a point along the curved spine from skull-neck to tail end. */
function spineAt(t: number): V3 {
  const u = 1 - t;
  return [
    u * u * -0.085 + 2 * u * t * 0.06 + t * t * 0.25,
    u * u * 0.032 + 2 * u * t * 0.052 + t * t * 0.014,
    u * u * -0.03 + 2 * u * t * -0.02 + t * t * 0.03,
  ];
}

/** Builds a single weathered vertebra with centrum and dorsal spinous process. */
function addVertebra(k: Kit, at: V3, ry: number, r: number, spinousH: number): void {
  k.group({ x: at[0], y: at[1], z: at[2], ry }, () => {
    k.add(
      lathe([[r * 0.85, -r * 0.65], [r * 0.98, 0], [r * 0.85, r * 0.65]], 7, { ends: [0.002, 0.002] }),
      (_x, y) => (y < 0 ? OLD : PALE),
      { rz: Math.PI / 2 },
    );
    k.add(
      sweep(
        [
          { at: [0, r * 0.5, 0], w: r * 0.38, h: r * 0.48 },
          { at: [-r * 0.35, r * 0.5 + spinousH, 0], w: r * 0.16, h: r * 0.25 },
        ],
        { sides: 4, ends: ["open", 0.003], side: [0, 0, 1] },
      ),
      bonePaint,
    );
  });
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("bones");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Sculpted horned beast skull resting on its maxilla at (-0.19, 0, 0.03).
    k.group({ x: -0.19, z: 0.03, ry: -0.9 }, () => {
      const skull = sweep(
        smooth([
          { at: [0, 0.068, -0.056], w: 0.04, h: 0.035 },
          { at: [0, 0.077, -0.015], w: 0.066, h: 0.058 },
          { at: [0, 0.072, 0.025], w: 0.062, h: 0.055 },
          { at: [0, 0.056, 0.066], w: 0.044, h: 0.038 },
          { at: [0, 0.046, 0.102], w: 0.035, h: 0.029 },
          { at: [0, 0.039, 0.132], w: 0.028, h: 0.022 },
        ], 9),
        { sides: 12, ends: [0.018, 0.012] },
      );
      const sp = skull.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < sp.count; i++) {
        let [x, y, z] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
        if (z > -0.02 && z < 0.03 && y > 0.065) {
          const pinch = Math.max(0, 1 - Math.abs(z - 0.005) / 0.025) * Math.max(0, (Math.abs(x) - 0.038) / 0.03);
          x *= 1 - pinch * 0.22;
        }
        if (y < 0.024) y = 0.014;
        sp.setXYZ(i, x, y, z);
      }
      skull.computeVertexNormals();
      k.add(skull, bonePaint);

      // Deep orbital sockets, brow/zygomatic rim, nasal nostrils, ridged horns, and tucked jaw teeth.
      for (const s of [-1, 1]) {
        k.add(shape.rock(0.023), SOCKET, { x: s * 0.044, y: 0.088, z: 0.032, s: [0.78, 0.96, 1.02] });
        k.add(shape.rock(0.0095), SOCKET, { x: s * 0.013, y: 0.056, z: 0.135 });
        // Zygomatic cheekbone sweeping back under the eye orbit.
        k.add(
          sweep(
            smooth([
              { at: [s * 0.042, 0.065, 0.048], w: 0.006, h: 0.007 },
              { at: [s * 0.059, 0.072, 0.024], w: 0.006, h: 0.007 },
              { at: [s * 0.058, 0.074, -0.002], w: 0.005, h: 0.006 },
            ], 4),
            { sides: 5, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          PALE,
        );
        // Ridged curved horn tapering to a darker tip.
        const hornRings = smooth([
          { at: [s * 0.048, 0.098, -0.016], w: 0.021 },
          { at: [s * 0.086, 0.112, -0.028], w: 0.018 },
          { at: [s * 0.122, 0.135, -0.022], w: 0.014 },
          { at: [s * 0.146, 0.172, -0.004], w: 0.009 },
          { at: [s * 0.155, 0.205, 0.014], w: 0.004 },
        ], 8).map((ring, idx) => ({
          ...ring,
          w: ring.w * (idx === 0 || idx === 7 ? 1 : 1 + (idx % 2 ? 0.08 : -0.06)),
        }));
        k.add(
          sweep(hornRings, { sides: 7, ends: ["open", 0.012], side: [0, 0, 1] }),
          (_x, y) => between(0xcbb68c, 0x7c6748, Math.max(0, (y - 0.1) / 0.11)),
        );
        // Tucked cheek teeth along the upper jaw rim.
        for (let t = 0; t < 3; t++) {
          k.add(shape.box(0.005, 0.009, 0.008), 0xf8f3e4, {
            x: s * (0.028 - t * 0.003),
            y: 0.022,
            z: 0.072 + t * 0.018,
          });
        }
      }
    });

    // Continuous spinal cord core linking every vertebra so no tail segment ever floats.
    k.add(
      sweep(
        [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => ({ at: spineAt(t), w: 0.011 - t * 0.005 })),
        { sides: 5, ends: [0.005, 0.005], side: [0, 0, 1] },
      ),
      OLD,
    );

    // Articulated spine of 10 individual vertebrae with dorsal processes.
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const p = spineAt(t);
      const next = spineAt(Math.min(1, t + 0.05));
      const ry = -Math.atan2(next[2] - p[2], next[0] - p[0]);
      const r = 0.02 - t * 0.008;
      const spinousH = 0.024 - Math.abs(t - 0.35) * 0.018;
      addVertebra(k, p, ry, r, Math.max(0.008, spinousH));
    }

    // Flattened oval ribs curving from the spine cleanly down into the ground, plus a snapped rib stub.
    for (let i = 0; i < 5; i++) {
      const t = 0.12 + i * 0.16;
      const [sx, sy, sz] = spineAt(t);
      const size = 0.125 - Math.abs(i - 1.5) * 0.014;
      for (const s of [-1, 1]) {
        if (i === 3 && s > 0) {
          k.add(
            sweep(
              [
                { at: [sx, sy + 0.006, sz], w: 0.012, h: 0.008 },
                { at: [sx + 0.006, sy + 0.048, sz + 0.038], w: 0.009, h: 0.006 },
              ],
              { sides: 5, ends: ["open", 0.004] },
            ),
            bonePaint,
          );
          continue;
        }
        k.add(
          sweep(
            smooth([
              { at: [sx, sy + 0.005, sz], w: 0.012, h: 0.008 },
              { at: [sx + 0.009, sy + 0.02 + size * 0.68, sz + s * size * 0.48], w: 0.011, h: 0.007 },
              { at: [sx + 0.016, size * 0.72, sz + s * size * 0.96], w: 0.009, h: 0.0055 },
              { at: [sx + 0.011, -0.012, sz + s * size * 0.87], w: 0.0055, h: 0.004 },
            ], 6),
            { sides: 5, ends: ["open", "open"] },
          ),
          bonePaint,
        );
      }
    }

    // Sculpted loose femur with flared condyle ends at (0.13, 0.018, 0.21).
    k.group({ x: 0.13, y: 0.018, z: 0.21, ry: 0.5 }, () => {
      k.add(
        sweep(
          smooth([
            { at: [-0.075, 0, 0], w: 0.021, h: 0.016 },
            { at: [-0.048, 0.001, 0], w: 0.013, h: 0.011 },
            { at: [0, 0.002, 0], w: 0.01, h: 0.009 },
            { at: [0.048, 0.001, 0], w: 0.013, h: 0.011 },
            { at: [0.075, 0, 0], w: 0.02, h: 0.015 },
          ], 7),
          { sides: 8, ends: [0.005, 0.005], side: [0, 0, 1] },
        ),
        bonePaint,
      );
      for (const s of [-1, 1]) {
        for (const z of [-1, 1]) {
          k.add(shape.rock(0.015), PALE, { x: s * 0.078, y: 0.002, z: z * 0.011, s: [1, 0.9, 0.85] });
        }
      }
    });
  });
