// Very-high-detail Nagas (~8x geometric resolution): 56-sided serpent coils with 273 spine
// steps, ventral belly scute ridge, dense dorsal crest spines and aquatic tail fin;
// anatomical 52-sided reptilian torso with 56-sided overlapping gold scale cuirass, back
// harness and 15x19 pleated banner hip sash; 29x23 fanned cobra hood with sculpted spectacle
// rings and 8x8 scalloped ear-fins; articulated webbed/clawed hands; and ornate barbed
// trident with flowing 36x16 gold-trimmed pennon.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { PartName } from "../../rig";
import type { Finished } from "../finished";
import { nagas as ordinaryNagas } from "../nagas";
import { tone } from "../pelt";
import { both, cap, DARK_LEATHER, GOLD, shade, STEEL } from "../soldier";
import { blend, flow, type Knot } from "../sorcery";

const SKIN = 0x5fb0a4;
const SKIN_DEEP = 0x3b847a;
const COIL = 0x2f8580;
const BACK = 0x1f5c60;
const BELLY = 0xd9e3a8;
const FIN = 0x8ee0cb;
const DARK_STEEL = 0x626c78;
const IVORY = 0xfff6e0;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The snake from the hips to the tip of the tail, matching the ordinary model's spline and joints. */
const COILS: readonly Knot[] = [
  [0, 0.44, 0.05, 0.078, 0.066], [0, 0.32, 0.055, 0.1, 0.09], [0.015, 0.19, 0.06, 0.112, 0.108], [0.1, 0.105, 0.085, 0.108, 0.1],
  [0.225, 0.1, 0.03, 0.105, 0.098], [0.275, 0.096, -0.12, 0.1, 0.094], [0.16, 0.09, -0.235, 0.094, 0.088], [-0.03, 0.084, -0.24, 0.088, 0.082],
  [-0.2, 0.076, -0.26, 0.079, 0.074], [-0.27, 0.066, -0.385, 0.067, 0.064], [-0.16, 0.054, -0.49, 0.053, 0.052], [0.02, 0.042, -0.49, 0.04, 0.04],
  [0.15, 0.036, -0.445, 0.027, 0.027], [0.245, 0.06, -0.44, 0.012, 0.012],
];
const STEPS = 39;
const LINE = flow(COILS, STEPS);
const SUB = 7;
const HI_STEPS = STEPS * SUB;
const HI_LINE = flow(COILS, HI_STEPS);
const JOINTS: readonly (readonly [PartName, number])[] = [["x1", 11], ["x2", 17], ["x3", 23], ["x4", 29], ["x5", 34]];

/** Closest ring index in `HI_LINE` and clean scale/scute coloration. */
const coilScales: Paint = (x, y, z, n) => {
  let [best, near] = [0, 9];
  for (let i = 0; i < HI_LINE.length; i += 2) {
    const at = HI_LINE[i]!.at;
    const d = Math.hypot(at[0] - x, at[1] - y, at[2] - z);
    if (d < near) [best, near] = [i, d];
  }
  const baseIdx = best / SUB;
  // Belly scutes on the front of the upright neck and ventral coil sides.
  const up = baseIdx < 7 ? n.z - 0.36 : -n.y - 0.25;
  if (up > 0) return Math.floor(best / 4) % 2 ? BELLY : shade(BELLY, 0.87);
  // Crisp dorsal saddle bands and subtle geometric lateral scales.
  const dorsal = baseIdx < 7 ? n.z < 0.14 : n.y > 0.22;
  if (dorsal && best % 14 < 7) return best % 14 === 3 ? shade(BACK, 0.84) : BACK;
  const scalePhase = Math.floor(best / 4) + Math.round((n.x + n.y) * 4);
  return scalePhase % 3 === 0 ? tone(COIL, BACK, 0.36) : COIL;
};

/** Sculpted serpent coils: 56-sided contoured sweep with dorsal ridge keel, ventral scute ribs, dorsal fin-crest & tail fin. */
function buildCoils(k: Kit): void {
  const turned = HI_LINE.map(({ at, w, h }) => ({ at, w: h ?? w, h: w }));
  const sides = 56;

  const shapeCoil = (g: ReturnType<typeof sweep>, startIdx: number): ReturnType<typeof sweep> => {
    const p = g.getAttribute("position") as BufferAttribute;
    const rings = Math.floor(p.count / sides);
    for (let r = 0; r < rings; r++) {
      const idx = Math.min(HI_STEPS, startIdx + r);
      const center = HI_LINE[idx]!.at;
      const upright = idx < 49;
      const scuteStep = Math.floor(r / 2) % 2 === 0 ? 1.028 : 0.985;
      for (let i = 0; i < sides; i++) {
        const vIdx = r * sides + i;
        const [vx, vy, vz] = [p.getX(vIdx), p.getY(vIdx), p.getZ(vIdx)];
        const dx = vx - center[0];
        const dy = vy - center[1];
        const dz = vz - center[2];
        const onBelly = upright ? dz > 0.025 : dy < -0.02;
        const onBack = upright ? dz < -0.02 : dy > 0.025;
        let f = 1;
        if (onBelly) f *= scuteStep;
        if (onBack && Math.abs(dx) < 0.026) f *= 1.05;
        if (f !== 1) p.setXYZ(vIdx, center[0] + dx * f, center[1] + dy * f, center[2] + dz * f);
      }
    }
    g.computeVertexNormals();
    return g;
  };

  /** Sleek swept dorsal fin-crest along the spine of the serpent coils. */
  const addDorsalCrest = (from: number, to: number): void => {
    const pts: { base: V3; tip: V3 }[] = [];
    for (let idx = Math.max(9, from); idx <= Math.min(HI_STEPS - 9, to); idx += 2) {
      const { at, w, h = w } = HI_LINE[idx]!;
      const prev = HI_LINE[Math.max(0, idx - 1)]!.at;
      const next = HI_LINE[Math.min(HI_STEPS, idx + 1)]!.at;
      const dx = next[0] - prev[0];
      const dy = next[1] - prev[1];
      const dz = next[2] - prev[2];
      const len = Math.hypot(dx, dy, dz) || 1;
      const [tx, ty, tz] = [dx / len, dy / len, dz / len];
      const upWeight = Math.min(1, Math.max(0, (idx - 9) / 42));
      const ny = upWeight;
      const nz = -(1 - upWeight);
      const nLen = Math.hypot(ny, nz) || 1;
      const [by, bz] = [ny / nLen, nz / nLen];
      const height = Math.max(0.015, w * 0.42) * (idx % 8 < 3 ? 1.15 : 0.72);
      const base: V3 = [at[0], at[1] + by * (h * 0.9), at[2] + bz * (w * 0.9)];
      const tip: V3 = [base[0] - tx * height * 0.55, base[1] + by * height - ty * height * 0.55, base[2] + bz * height - tz * height * 0.55];
      pts.push({ base, tip });
    }
    if (pts.length < 2) return;
    const grid: V3[][] = [0, 0.25, 0.5, 0.75, 1].map((t) => pts.map((p) => lerp(p.base, p.tip, t)));
    k.add(
      sheet(grid, 0.005),
      (_x, y) => {
        const nearTip = pts.some((p) => Math.abs(y - p.tip[1]) < 0.009);
        return nearTip ? FIN : BACK;
      },
      { thin: 0.3 },
    );
  };

  const piece = (from: number, to: number, last: boolean): void => {
    const start = from * SUB;
    const end = Math.min(HI_STEPS, to * SUB + (last ? 0 : 4));
    const g = sweep(turned.slice(start, end + 1), {
      sides,
      ends: ["open", last ? 0.012 : "open"],
      ...(from === 0 ? { side: [0, 0, 1] } : { side: [0, 1, 0], turn: Math.PI / 2 }),
    });
    k.add(shapeCoil(g, start), coilScales, { crisp: true, shine: 0.14 });
    addDorsalCrest(start, end - 1);
    if (last) {
      // Sculpted leaf-like caudal fin at the tip of the tail.
      const tailTip = HI_LINE[HI_STEPS]!.at;
      const tailMid = HI_LINE[HI_STEPS - 14]!.at;
      const midPt = lerp(tailMid, tailTip, 0.5);
      const q1 = lerp(tailMid, tailTip, 0.25);
      const q3 = lerp(tailMid, tailTip, 0.75);
      const finRows: V3[][] = [
        [
          [tailMid[0], tailMid[1] + 0.012, tailMid[2]],
          [q1[0], q1[1] + 0.024, q1[2] + 0.002],
          [midPt[0], midPt[1] + 0.032, midPt[2] + 0.004],
          [q3[0] + 0.01, q3[1] + 0.038, q3[2] + 0.005],
          [tailTip[0] + 0.024, tailTip[1] + 0.04, tailTip[2] + 0.006],
        ],
        [
          [tailMid[0], tailMid[1] + 0.006, tailMid[2]],
          [q1[0], q1[1] + 0.013, q1[2] + 0.001],
          [midPt[0], midPt[1] + 0.019, midPt[2] + 0.002],
          [q3[0] + 0.018, q3[1] + 0.024, q3[2] + 0.003],
          [tailTip[0] + 0.034, tailTip[1] + 0.026, tailTip[2] + 0.004],
        ],
        [
          [tailMid[0], tailMid[1], tailMid[2]],
          [q1[0], q1[1] + 0.003, q1[2]],
          [midPt[0], midPt[1] + 0.006, midPt[2]],
          [q3[0] + 0.022, q3[1] + 0.009, q3[2] + 0.002],
          [tailTip[0] + 0.042, tailTip[1] + 0.012, tailTip[2] + 0.003],
        ],
        [
          [tailMid[0], tailMid[1] - 0.007, tailMid[2]],
          [q1[0], q1[1] - 0.008, q1[2] - 0.001],
          [midPt[0], midPt[1] - 0.006, midPt[2] - 0.002],
          [q3[0] + 0.014, tailTip[1] - 0.003, q3[2] - 0.003],
          [tailTip[0] + 0.03, tailTip[1] - 0.002, tailTip[2] - 0.002],
        ],
        [
          [tailMid[0], tailMid[1] - 0.014, tailMid[2]],
          [q1[0], q1[1] - 0.016, q1[2] - 0.002],
          [midPt[0], midPt[1] - 0.018, midPt[2] - 0.004],
          [q3[0] + 0.008, q3[1] - 0.017, q3[2] - 0.004],
          [tailTip[0] + 0.018, tailTip[1] - 0.016, tailTip[2] - 0.005],
        ],
      ];
      k.add(sheet(finRows, 0.004), (x) => (x > tailMid[0] + 0.07 ? FIN : COIL), { thin: 0.3 });
    }
  };

  const next = (i: number): void => {
    const joint = JOINTS[i];
    if (!joint) return;
    const [part, ring] = joint;
    const [p, q] = [LINE[ring]!.at, LINE[ring + 1]!.at];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    k.part(part, p, () => {
      k.soft(
        (x, y, z) => ((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1]) + (z - p[2]) * (q[2] - p[2])) / long / 0.07,
        () => piece(ring, JOINTS[i + 1]?.[1] ?? STEPS, i === JOINTS.length - 1),
      );
      next(i + 1);
    });
  };
  piece(0, JOINTS[0]![1], false);
  next(0);
}

/** Sculpted trident: fluted gold socket with sea-scrolls, bevelled fuller-grooved barbed prongs, and flowing gold-trimmed pennon. */
function buildTrident(k: Kit, banner: number): void {
  k.add(
    sweep(
      smooth(
        [
          { at: [0, -0.46, 0], w: 0.0175 },
          { at: [0, -0.2, 0], w: 0.0165 },
          { at: [0, 0.2, 0], w: 0.0155 },
          { at: [0, 0.42, 0], w: 0.0145 },
        ],
        24,
      ),
      { sides: 36, ends: [0.004, "open"] },
    ),
    (_x, y) => (Math.floor(y * 32) % 2 ? 0x9a6638 : shade(0x9a6638, 0.86)),
  );

  // Lower brass butt-spike & collar rings.
  k.add(lathe([[0.003, -0.505], [0.021, -0.465], [0.024, -0.445], [0.018, -0.428]], 32, { ends: [0.001, "open"] }), GOLD, { shine: 0.85 });
  for (const y of [-0.072, -0.044, 0.044, 0.072]) {
    k.add(lathe([[0.017, y - 0.014], [0.0215, y], [0.017, y + 0.014]], 32), DARK_LEATHER);
  }
  for (const y of [-0.092, 0.092, 0.24, 0.355]) {
    k.add(lathe([[0.0175, y - 0.006], [0.022, y], [0.0175, y + 0.006]], 32), GOLD, { shine: 0.8 });
  }

  // Ornate gold socket collar with sculpted sea-scroll lugs & teal sea-gem.
  k.add(
    lathe(
      [
        [0.016, 0.368],
        [0.028, 0.388],
        [0.034, 0.408],
        [0.029, 0.436],
        [0.023, 0.46],
      ],
      40,
    ),
    (_x, y) => (y < 0.394 || y > 0.442 ? shade(GOLD, 0.82) : GOLD),
    { shine: 0.88 },
  );
  both((s) => {
    k.add(new SphereGeometry(0.011, 20, 14), 0x7ff0e0, { x: 0, y: 0.415, z: s * 0.029, s: [0.95, 1.35, 0.6], shine: 0.75 });
    k.add(
      sweep(
        smooth(
          [
            { at: [s * 0.026, 0.415, 0], w: 0.008 },
            { at: [s * 0.052, 0.405, 0], w: 0.007 },
            { at: [s * 0.048, 0.382, 0], w: 0.003 },
          ],
          14,
        ),
        { sides: 16, ends: ["open", 0.002], side: [0, 0, 1] },
      ),
      GOLD,
      { shine: 0.85 },
    );
  });

  // Curved steel cross-bar sweeping up into the outer prongs.
  k.add(
    sweep(
      flow(
        [
          [-0.106, 0.535, 0, 0.0155, 0.011],
          [-0.092, 0.466, 0, 0.0175, 0.012],
          [-0.046, 0.442, 0, 0.0195, 0.013],
          [0, 0.44, 0, 0.021, 0.014],
          [0.046, 0.442, 0, 0.0195, 0.013],
          [0.092, 0.466, 0, 0.0175, 0.012],
          [0.106, 0.535, 0, 0.0155, 0.011],
        ],
        48,
      ),
      { sides: 20, ends: ["open", "open"], side: [0, 0, 1] },
    ),
    (_x, y) => (y < 0.452 ? DARK_STEEL : STEEL),
    { shine: 0.9 },
  );

  // Barbed, bevelled, fuller-grooved trident prongs.
  const prong = (x: number, y0: number, y1: number, scale: number): void => {
    const bladeBase = y1 - 0.1 * scale;
    k.add(
      sweep(
        [
          { at: [x, y0, 0], w: 0.0145 * scale, h: 0.011 * scale },
          { at: [x, bladeBase - 0.01, 0], w: 0.0125 * scale, h: 0.01 * scale },
          { at: [x, bladeBase, 0], w: 0.038 * scale, h: 0.0145 * scale },
          { at: [x, y1 - 0.04 * scale, 0], w: 0.025 * scale, h: 0.01 * scale },
          { at: [x, y1, 0], w: 0.002, h: 0.002 },
        ],
        { sides: 14, ends: ["open", 0.001], side: [1, 0, 0] },
      ),
      (px, py) => {
        if (py < bladeBase) return DARK_STEEL;
        return Math.abs(px - x) < 0.0115 * scale ? DARK_STEEL : STEEL;
      },
      { facet: true, shine: 0.92 },
    );
    both((s) =>
      k.add(
        sweep(
          [
            { at: [x + s * 0.028 * scale, bladeBase + 0.009 * scale, 0], w: 0.0085 * scale, h: 0.006 * scale },
            { at: [x + s * 0.041 * scale, bladeBase - 0.024 * scale, 0], w: 0.002, h: 0.002 },
          ],
          { sides: 10, ends: ["open", 0.001], side: [0, 0, 1] },
        ),
        STEEL,
        { facet: true, shine: 0.9 },
      ),
    );
  };
  prong(0, 0.44, 0.715, 1.05);
  both((s) => prong(s * 0.104, 0.52, 0.658, 0.88));

  // Flowing swallowtail pennon in bright owner banner colour with gold trim.
  const cols = 36;
  const rows = 16;
  const pennonGrid: V3[][] = Array.from({ length: rows }, (_, r) => {
    const v = r / (rows - 1);
    return Array.from({ length: cols }, (_, c) => {
      const t = c / (cols - 1);
      const wave = Math.sin(t * 7.6) * 0.019 * t;
      const swallow = Math.abs(v - 0.5) < 0.28 ? 0.18 * t : 0;
      const taper = 1 - t * 0.52;
      const yTop = 0.378 - t * 0.028;
      const yBot = 0.262 + t * 0.04;
      const y = yTop * (1 - v) + yBot * v + (v - 0.5) * 0.02 * (1 - taper);
      return [-0.008 + wave, y, -0.016 - (0.18 - swallow * 0.22) * t] as V3;
    });
  });
  k.add(
    sheet(pennonGrid, 0.003),
    (_x, y, z) => {
      const edge = z > -0.03 || y > 0.365 || y < 0.275;
      return edge ? GOLD : shade(banner, 1.15);
    },
    { thin: 0.35 },
  );
}

/** Sculpted cobra head with jaw plates, nostrils, glowing eyes, fangs, forked tongue, scalloped ear-fins and sculpted spectacle hood. */
function buildHead(k: Kit): void {
  k.part("head", [0, 0.79, 0.05], () => {
    k.group({ y: 0.87, z: 0.085 }, () => {
      // Sculpted cranium & blunt snout.
      k.add(
        sweep(
          flow(
            [
              [0, -0.005, -0.08, 0.052, 0.05],
              [0, 0.008, -0.03, 0.085, 0.076],
              [0, 0.004, 0.03, 0.083, 0.07],
              [0, -0.014, 0.084, 0.059, 0.045],
              [0, -0.022, 0.118, 0.037, 0.026],
            ],
            48,
          ),
          { sides: 56, ends: [0.02, 0.01], square: 2.3 },
        ),
        (x, y, z, n) => {
          if (n.y > 0.34) return Math.sin(z * 100) > 0.3 ? BACK : COIL;
          if (y < -0.032) return BELLY;
          return Math.abs(x) > 0.055 ? shade(SKIN, 0.92) : SKIN;
        },
        { shine: 0.12 },
      );

      // Lower jaw & oral cavity.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.034, 0.01], w: 0.056, h: 0.014 },
              { at: [0, -0.042, 0.075], w: 0.044, h: 0.012 },
              { at: [0, -0.044, 0.105], w: 0.028, h: 0.008 },
            ],
            18,
          ),
          { sides: 28, ends: [0.006, 0.005] },
        ),
        (_x, _y, _z, n) => (n.y < -0.2 ? BELLY : SKIN_DEEP),
      );
      k.add(
        sweep(
          [
            { at: [0, -0.032, 0.02], w: 0.04, h: 0.008 },
            { at: [0, -0.036, 0.095], w: 0.024, h: 0.006 },
          ],
          { sides: 16 },
        ),
        0x3a141c,
      );

      // Head dorsal crown scales.
      for (const [z, h] of [[0.045, 0.016], [0.012, 0.022], [-0.024, 0.024], [-0.058, 0.018]] as const) {
        k.add(shape.cone(0.013, h * 1.4, 8), BACK, { y: 0.072, z, rx: -0.4, s: [0.45, 1, 1], facet: true });
      }

      both((s) => {
        // Heavy brow ridge & cheekbone scale plates.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.02, 0.026, 0.098], w: 0.009, h: 0.007 },
                { at: [s * 0.056, 0.038, 0.066], w: 0.0155, h: 0.0115 },
                { at: [s * 0.084, 0.046, 0.014], w: 0.0125, h: 0.0095 },
                { at: [s * 0.076, 0.038, -0.036], w: 0.009, h: 0.007 },
              ],
              24,
            ),
            { sides: 18, ends: [0.003, 0.004], side: [0, 1, 0] },
          ),
          BACK,
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.048, -0.016, 0.075], w: 0.01, h: 0.006 },
                { at: [s * 0.072, -0.014, 0.032], w: 0.012, h: 0.007 },
                { at: [s * 0.074, -0.008, -0.016], w: 0.01, h: 0.006 },
              ],
              16,
            ),
            { sides: 14, ends: [0.003, 0.003], side: [0, 1, 0] },
          ),
          COIL,
        );

        // Nostril ridge and dark nostril pit.
        k.add(new SphereGeometry(0.0085, 16, 12), COIL, { x: s * 0.02, y: -0.004, z: 0.114 });
        k.add(new SphereGeometry(0.005, 14, 10), 0x102220, { x: s * 0.022, y: -0.004, z: 0.121 });

        // Large glowing golden eyes with sharp vertical slit pupils.
        k.add(new SphereGeometry(0.0225, 28, 20), 0xffe45c, { x: s * 0.061, y: 0.012, z: 0.062, s: [0.7, 0.98, 1.02], glow: true });
        k.add(shape.box(0.006, 0.031, 0.009), 0x14211c, { x: s * 0.074, y: 0.012, z: 0.072, ry: s * 0.7 });

        // Curved venom fangs + lower/side teeth.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.023, -0.034, 0.106], w: 0.0075 },
                { at: [s * 0.024, -0.052, 0.109], w: 0.005 },
                { at: [s * 0.022, -0.071, 0.105], w: 0.0012 },
              ],
              14,
            ),
            { sides: 14, ends: ["open", 0.001] },
          ),
          IVORY,
          { shine: 0.3 },
        );
        for (const zTooth of [0.086, 0.068, 0.05]) {
          k.add(shape.cone(0.0046, 0.015, 8), IVORY, { x: s * 0.035, y: -0.041, z: zTooth, rx: Math.PI });
        }

        // Scalloped aquatic ear-fins with curved supportive spines.
        const baseFin: V3[][] = [
          [[s * 0.052, 0.03, -0.02], [s * 0.058, 0.05, -0.034], [s * 0.058, 0.066, -0.05], [s * 0.056, 0.074, -0.068]],
          [[s * 0.095, 0.082, -0.022], [s * 0.086, 0.102, -0.046], [s * 0.076, 0.105, -0.072], [s * 0.068, 0.098, -0.095]],
          [[s * 0.136, 0.145, -0.03], [s * 0.114, 0.155, -0.062], [s * 0.094, 0.148, -0.092], [s * 0.076, 0.128, -0.115]],
          [[s * 0.172, 0.215, -0.06], [s * 0.134, 0.196, -0.086], [s * 0.104, 0.176, -0.112], [s * 0.08, 0.154, -0.132]],
        ];
        const subRow = (r: V3[]): V3[] => [r[0]!, lerp(r[0]!, r[1]!, 0.5), r[1]!, lerp(r[1]!, r[2]!, 0.5), r[2]!, lerp(r[2]!, r[3]!, 0.5), r[3]!];
        const finGrid: V3[][] = [];
        for (let i = 0; i < baseFin.length - 1; i++) {
          const r0 = subRow(baseFin[i]!);
          const r1 = subRow(baseFin[i + 1]!);
          finGrid.push(r0);
          finGrid.push(r0.map((p, idx) => lerp(p, r1[idx]!, 0.5)));
        }
        finGrid.push(subRow(baseFin[baseFin.length - 1]!));
        k.add(sheet(s > 0 ? finGrid.map((r) => [...r].reverse()) : finGrid, 0.005), (x, y) => blend(COIL, FIN, Math.hypot(x, y) * 6.5 - 0.35), { thin: 0.4 });
        for (const colIdx of [0, 1, 2, 3]) {
          const ray = baseFin.map((r, rIdx) => ({ at: r[colIdx]!, w: 0.0046 - rIdx * 0.001 }));
          k.add(sweep(smooth(ray, 12), { sides: 12, ends: ["open", 0.001], side: [0, 0, 1] }), BACK);
        }
      });

      // Forked crimson serpent tongue.
      k.add(
        sweep(
          smooth(
            [
              { at: [0, -0.046, 0.09], w: 0.0045, h: 0.003 },
              { at: [0, -0.054, 0.135], w: 0.0042, h: 0.0028 },
              { at: [0, -0.064, 0.166], w: 0.0035, h: 0.0025 },
            ],
            16,
          ),
          { sides: 12, ends: ["open", "open"] },
        ),
        0xd9485a,
      );
      both((s) =>
        k.add(
          sweep(
            smooth(
              [
                { at: [0, -0.064, 0.165], w: 0.0026, h: 0.002 },
                { at: [s * 0.013, -0.082, 0.192], w: 0.001, h: 0.001 },
              ],
              10,
            ),
            { sides: 10, ends: ["open", 0.001] },
          ),
          0xe8586c,
        ),
      );
    });

    // Sculpted cobra hood: 29x23 curved sheet with clean front ribs & sculpted back spectacle rings.
    const baseHood: readonly [number, number, number][] = [
      [0.948, 0.056, 0.01],
      [0.94, 0.088, 0.002],
      [0.928, 0.118, -0.008],
      [0.908, 0.146, -0.016],
      [0.885, 0.168, -0.022],
      [0.858, 0.18, -0.026],
      [0.828, 0.182, -0.03],
      [0.796, 0.176, -0.035],
      [0.766, 0.158, -0.034],
      [0.736, 0.13, -0.032],
      [0.71, 0.095, -0.026],
      [0.692, 0.06, -0.02],
    ];
    const hoodSpec: [number, number, number][] = [];
    for (let i = 0; i < baseHood.length - 1; i++) {
      const [y0, w0, z0] = baseHood[i]!;
      const [y1, w1, z1] = baseHood[i + 1]!;
      hoodSpec.push([y0, w0, z0]);
      hoodSpec.push([(y0 + y1) * 0.5, (w0 + w1) * 0.5, (z0 + z1) * 0.5]);
    }
    hoodSpec.push(baseHood[baseHood.length - 1]!);
    const cols = Array.from({ length: 29 }, (_, i) => -1 + (i / 28) * 2);
    const hoodZ = (a: number, z: number): number => z + a * a * 0.058;
    const hoodRows = hoodSpec.map(([y, w, z], rIdx) =>
      cols.map((a): V3 => {
        const rib = rIdx % 2 ? 0.0025 : -0.001;
        return [a * w, y, hoodZ(a, z) + rib * (1 - Math.abs(a) * 0.55)];
      }),
    );
    k.add(sheet([...hoodRows].reverse(), 0.016), (x, y, _z, n) => {
      const out = Math.hypot(x / 0.184, (y - 0.82) / 0.14);
      if (n.z > 0) return blend(blend(BELLY, FIN, Math.abs(x) * 13 - 0.6), COIL, (out - 0.72) * 2.8);
      return blend(BACK, COIL, (out - 0.44) * 1.6);
    });

    // Crisp sculpted spectacle markings flush on the back of the hood.
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.078, 0.818, -0.034], w: 0.0085, h: 0.005 },
            { at: [-0.04, 0.792, -0.038], w: 0.0095, h: 0.005 },
            { at: [0, 0.785, -0.041], w: 0.0105, h: 0.005 },
            { at: [0.04, 0.792, -0.038], w: 0.0095, h: 0.005 },
            { at: [0.078, 0.818, -0.034], w: 0.0085, h: 0.005 },
          ],
          18,
        ),
        { sides: 14, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      BELLY,
    );
    both((s) => {
      for (const [r, c, out] of [[0.044, BELLY, 0], [0.028, 0xe0a83c, 0.003], [0.015, 0x14302f, 0.006]] as const) {
        k.add(new SphereGeometry(r, 28, 20), c, { x: s * 0.083, y: 0.835, z: -0.039 - out, ry: s * 0.34, s: [0.85, 1.15, 0.14] });
      }
      // Crisp hood rim piping framing the full flare of the hood.
      k.add(sweep(hoodSpec.map(([y, w, z]) => ({ at: [s * w, y, hoodZ(s, z)], w: 0.0055 })), { sides: 14, ends: [0.003, 0.003] }), COIL);
    });
  });
}

/** Anatomical torso, layered gold scale cuirass with back straps & rivets, and pleated banner hip sash. */
function buildTorso(k: Kit, banner: number): void {
  k.soft(
    (_x, y) => (y - 0.4) / 0.06,
    () => {
      k.add(
        sweep(
          flow(
            [
              [0, 0.4, 0.05, 0.083, 0.071],
              [0, 0.48, 0.05, 0.081, 0.067],
              [0, 0.58, 0.05, 0.11, 0.084],
              [0, 0.67, 0.045, 0.12, 0.078],
              [0, 0.73, 0.045, 0.061, 0.056],
              [0, 0.8, 0.05, 0.049, 0.049],
            ],
            48,
          ),
          { sides: 52, ends: ["open", "open"] },
        ),
        (_x, y, _z, n) => {
          if (n.z < -0.35 && y > 0.48 && y < 0.7) return tone(SKIN_DEEP, BACK, 0.35);
          return y < 0.54 ? tone(SKIN, SKIN_DEEP, 0.25) : SKIN;
        },
        { shine: 0.08 },
      );
    },
  );

  // Layered, fluted gold cuirass with rolled rim, lower scale band, and spinal back-ridge.
  k.add(
    sweep(
      smooth(
        [
          { at: [0, 0.546, 0.054], w: 0.106, h: 0.087 },
          { at: [0, 0.562, 0.055], w: 0.114, h: 0.094 },
          { at: [0, 0.582, 0.056], w: 0.121, h: 0.097 },
          { at: [0, 0.635, 0.052], w: 0.129, h: 0.096 },
          { at: [0, 0.668, 0.049], w: 0.123, h: 0.089 },
          { at: [0, 0.692, 0.046], w: 0.104, h: 0.075 },
        ],
        32,
      ),
      { sides: 56, ends: ["open", "open"], square: 2.3 },
    ),
    (_x, y, z) => {
      if (y < 0.562 || y > 0.684) return shade(GOLD, 0.78);
      if (Math.abs(y - 0.592) < 0.005) return shade(GOLD, 0.84);
      if (z < -0.028 && Math.abs(_x) < 0.014) return shade(GOLD, 0.82);
      return GOLD;
    },
    { shine: 0.86, crisp: true },
  );

  // Sculpted pectoral plates on front, shoulder-blade straps & gold buckles.
  both((s) => {
    k.add(plate([[0, -0.022], [s * 0.046, -0.018], [s * 0.054, 0.025], [0, 0.018]], 0.011, 0.004), shade(GOLD, 1.08), { x: s * 0.036, y: 0.642, z: 0.138, ry: s * 0.34, rx: -0.1, shine: 0.86 });
    k.add(
      sweep(
        smooth(
          [
            { at: [s * 0.028, 0.688, -0.028], w: 0.011, h: 0.005 },
            { at: [s * 0.068, 0.648, -0.044], w: 0.011, h: 0.005 },
            { at: [s * 0.094, 0.584, -0.039], w: 0.011, h: 0.005 },
          ],
          14,
        ),
        { sides: 14, ends: [0.003, 0.003] },
      ),
      DARK_LEATHER,
    );
    k.add(
      sweep(
        [
          { at: [0, 0.646, -0.048], w: 0.009, h: 0.005 },
          { at: [s * 0.068, 0.648, -0.044], w: 0.009, h: 0.005 },
        ],
        { sides: 14, ends: ["open", 0.003] },
      ),
      DARK_LEATHER,
    );
    k.add(shape.box(0.016, 0.016, 0.008), GOLD, { x: s * 0.068, y: 0.648, z: -0.047, shine: 0.85 });
  });
  k.add(lathe([[0.014, 0], [0.016, 0.006], [0.012, 0.01]], 28), GOLD, { y: 0.646, z: -0.049, rx: Math.PI / 2, shine: 0.85 });
  k.add(
    sweep(
      [
        { at: [0, 0.688, 0.046], w: 0.106, h: 0.077 },
        { at: [0, 0.702, 0.046], w: 0.088, h: 0.066 },
      ],
      { sides: 44, ends: ["open", "open"] },
    ),
    shade(GOLD, 0.85),
    { shine: 0.85 },
  );

  // Rivets around lower gold cuirass hem.
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    k.add(new SphereGeometry(0.0048, 10, 8), shade(GOLD, 1.18), {
      x: Math.cos(a) * 0.115,
      y: 0.562,
      z: 0.055 + Math.sin(a) * 0.094,
      shine: 0.9,
    });
  }

  // Ornate gold bezel + multifaceted sea-gem at sternum.
  k.add(lathe([[0.026, 0], [0.028, 0.008], [0.022, 0.014]], 32), shade(GOLD, 0.88), { y: 0.625, z: 0.143, rx: Math.PI / 2, s: [0.95, 1, 1.25], shine: 0.85 });
  k.add(new SphereGeometry(0.021, 24, 16), 0x7ff0e0, { y: 0.625, z: 0.147, s: [0.9, 1.25, 0.55], shine: 0.85 });

  // Owner's waist sash: sculpted folds wrapping hips, bright owner banner colour!
  k.add(
    sweep(
      smooth(
        [
          { at: [0, 0.396, 0.052], w: 0.105, h: 0.093 },
          { at: [0, 0.415, 0.052], w: 0.111, h: 0.097 },
          { at: [0, 0.436, 0.052], w: 0.11, h: 0.096 },
          { at: [0, 0.454, 0.052], w: 0.103, h: 0.089 },
          { at: [0, 0.47, 0.052], w: 0.093, h: 0.079 },
        ],
        20,
      ),
      { sides: 56, ends: ["open", "open"] },
    ),
    (_x, y) => (y < 0.405 || y > 0.462 ? GOLD : Math.sin(y * 160) > 0 ? shade(banner, 1.1) : banner),
    { crisp: true },
  );

  // Folded front owner-banner apron with gold border trim & sculpted folds.
  const apronU = Array.from({ length: 19 }, (_, i) => (i / 18) * 2 - 1);
  const apronLevels = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    const y = 0.422 - t * 0.237;
    const z = 0.143 + t * 0.085;
    const halfW = 0.05 + Math.sin(t * Math.PI * 0.7) * 0.011;
    return [y, z, halfW] as const;
  });
  const apronRows: V3[][] = apronLevels.map(([y, z, halfW]) =>
    apronU.map((u): V3 => {
      const fold = Math.cos(u * Math.PI * 2.5) * 0.0075 * Math.min(1, (0.43 - y) * 5);
      return [u * halfW, y - Math.abs(u) * 0.015 + (y < 0.22 ? 0.014 * u * u : 0), z + fold - u * u * 0.014];
    }),
  );
  k.add(
    sheet(apronRows.reverse(), 0.007),
    (x, y) => {
      if (y < 0.218) return GOLD;
      return Math.sin(x * 80) > 0.3 ? shade(banner, 1.12) : banner;
    },
    { crisp: true },
  );

  // Draped pleated side & rear banner tassets with gold trim.
  both((s) => {
    const sideRows: V3[][] = Array.from({ length: 7 }, (_, i) => {
      const t = i / 6;
      const yBase = 0.415 - t * 0.13;
      return Array.from({ length: 7 }, (__, j): V3 => {
        const u = j / 6;
        const x = s * (0.09 + 0.032 * t + Math.sin(u * Math.PI) * 0.012);
        const z = 0.065 + t * 0.011 - u * (0.093 + t * 0.021);
        return [x, yBase + (t === 1 && u > 0.3 && u < 0.7 ? -0.01 : 0), z];
      });
    });
    k.add(sheet(s > 0 ? sideRows.reverse() : sideRows.map((r) => [...r].reverse()).reverse(), 0.006), (_x, y) => (y < 0.3 ? GOLD : shade(banner, 1.08)), { crisp: true });
  });
  const backU = Array.from({ length: 19 }, (_, i) => (i / 18) * 2 - 1);
  const backLevels = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10;
    return [0.418 - t * 0.144, -0.035 - t * 0.028, 0.06 + Math.sin(t * Math.PI * 0.7) * 0.008] as const;
  });
  const backRows: V3[][] = backLevels.map(([y, z, halfW]) =>
    backU.map((u): V3 => {
      const fold = Math.cos(u * Math.PI * 2.5) * 0.006 * Math.min(1, (0.42 - y) * 6);
      return [u * halfW, y - Math.abs(u) * 0.01 + (y < 0.29 ? 0.016 * u * u : 0), z - fold + u * u * 0.012];
    }),
  );
  k.add(sheet(backRows, 0.006), (x, y) => (y < 0.296 ? GOLD : Math.sin(x * 80) > 0.3 ? shade(banner, 1.1) : banner), { crisp: true });

  // Ornate gold belt clasp / buckle.
  k.add(lathe([[0.03, 0], [0.032, 0.006], [0.024, 0.012]], 32), GOLD, { y: 0.432, z: 0.146, rx: Math.PI / 2, s: [1.15, 1, 0.9], shine: 0.85 });
  k.add(new SphereGeometry(0.012, 20, 14), 0x7ff0e0, { y: 0.432, z: 0.157, s: [1.1, 0.95, 0.5], shine: 0.8 });
}

/** Articulated clawed/webbed Naga hand (`left = true` open splayed claws, `left = false` gripping trident). */
function buildHand(k: Kit, at: V3, from: V3, left: boolean): void {
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: 0.042 }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 24, 18), SKIN, { x: c * 0.22, z: d * 0.22, s: [1.05, 1.0, 0.9] });
    if (left) {
      for (const i of [-1, 0, 1]) {
        const x0 = i * 0.42;
        const z0 = 0.55;
        k.add(
          sweep(
            smooth(
              [
                { at: [x0, 0.15, z0], w: 0.32, h: 0.28 },
                { at: [x0 * 1.45, 0.55, z0 + 0.85], w: 0.25, h: 0.22 },
                { at: [x0 * 1.65, 0.28, z0 + 1.5], w: 0.17, h: 0.16 },
                { at: [x0 * 1.72, -0.15, z0 + 1.95], w: 0.02, h: 0.02 },
              ],
              14,
            ),
            { sides: 18, ends: ["open", 0.02], side: [0, 1, 0] },
          ),
          (_x, _y, z) => (z > z0 + 1.25 ? IVORY : SKIN),
        );
      }
      k.add(
        sheet(
          [
            [[-0.42, 0.15, 0.55], [-0.21, 0.165, 0.565], [0, 0.18, 0.58], [0.21, 0.165, 0.565], [0.42, 0.15, 0.55]],
            [[-0.5, 0.3, 0.85], [-0.25, 0.32, 0.88], [0, 0.34, 0.9], [0.25, 0.32, 0.88], [0.5, 0.3, 0.85]],
            [[-0.58, 0.45, 1.15], [-0.29, 0.48, 1.19], [0, 0.5, 1.22], [0.29, 0.48, 1.19], [0.58, 0.45, 1.15]],
          ],
          0.04,
        ),
        FIN,
        { thin: 0.3 },
      );
      k.add(
        sweep(
          smooth(
            [
              { at: [-0.6, -0.15, 0.2], w: 0.28 },
              { at: [-0.95, -0.35, 0.8], w: 0.2 },
              { at: [-1.05, -0.5, 1.15], w: 0.02 },
            ],
            12,
          ),
          { sides: 16, ends: ["open", 0.02] },
        ),
        (_x, _y, z) => (z > 0.85 ? IVORY : SKIN),
      );
    } else {
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
        const pts = [0, 0.17, 0.35, 0.52, 0.7, 0.85, 1].map((t): Ring => {
          const e = wrist + a + (b - a) * t;
          return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) };
        });
        k.add(sweep(pts, { sides: 18, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.04));
      };
      [-0.64, -0.22, 0.2, 0.62].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.5) * 0.15, 0.84, 0.24));
      finger(0.55, -0.4, -2.05, 0.88, 0.24, 0.14);
    }
  });
}

function buildArm(k: Kit, s: 1 | -1, banner: number): void {
  const shoulder: V3 = [s * 0.135, 0.67, 0.045];
  const hand: V3 = s < 0 ? [-0.255, 0.56, 0.2] : [0.24, 0.5, 0.2];
  const { mid, end } = elbow(shoulder, hand, 0.125, 0.125, [s, -0.6, -0.5]);

  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: lerp(shoulder, mid, -0.1), w: 0.043 },
            { at: lerp(shoulder, mid, 0.32), w: 0.051 },
            { at: lerp(shoulder, mid, 0.72), w: 0.044 },
            { at: lerp(shoulder, mid, 1.04), w: 0.036 },
          ],
          20,
        ),
        { sides: 38, ends: [0.018, 0.016] },
      ),
      SKIN,
    );

    // Two-lame overlapping gold pauldron with rolled border, rivets & sea-gem.
    k.group({ x: shoulder[0] + s * 0.004, y: shoulder[1] + 0.008, z: shoulder[2], rz: -s * 0.4 }, () => {
      k.add(cap(0.065, 0.056, 38), (_x, y) => (y < -0.01 ? shade(GOLD, 0.8) : GOLD), { shine: 0.86, crisp: true });
      k.add(
        sweep(
          [
            { at: [0, -0.038, 0], w: 0.068 },
            { at: [0, -0.025, 0], w: 0.07 },
            { at: [0, -0.012, 0], w: 0.064 },
          ],
          { sides: 38, ends: ["open", "open"] },
        ),
        (_x, y) => (y < -0.028 ? shade(GOLD, 0.78) : shade(GOLD, 0.92)),
        { shine: 0.84, crisp: true },
      );
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        k.add(new SphereGeometry(0.004, 10, 8), shade(GOLD, 1.18), { x: Math.cos(a) * 0.068, y: -0.024, z: Math.sin(a) * 0.068, shine: 0.9 });
      }
      k.add(new SphereGeometry(0.0085, 18, 12), 0x7ff0e0, { y: 0.044, shine: 0.82 });
    });

    k.part(s > 0 ? "foreL" : "foreR", mid, () => {
      const at = (t: number): V3 => lerp(mid, end, t);
      k.add(
        sweep(
          smooth(
            [
              { at: at(-0.1), w: 0.037 },
              { at: at(0.35), w: 0.044 },
              { at: at(0.92), w: 0.031 },
            ],
            20,
          ),
          { sides: 38, ends: ["open", 0.012] },
        ),
        SKIN,
      );
      k.add(new SphereGeometry(0.036, 24, 18), GOLD, { x: mid[0], y: mid[1], z: mid[2], shine: 0.82 });

      // Ornate gold vambrace with rolled cuffs extending smoothly to wrist.
      k.add(
        sweep(
          smooth(
            [
              { at: at(0.34), w: 0.044 },
              { at: at(0.4), w: 0.049 },
              { at: at(0.6), w: 0.046 },
              { at: at(0.8), w: 0.042 },
              { at: at(0.86), w: 0.038 },
            ],
            18,
          ),
          { sides: 38, ends: [0.004, 0.004] },
        ),
        (_x, y) => {
          const t = (y - mid[1]) / (end[1] - mid[1] || 1);
          return t < 0.42 || t > 0.78 ? shade(GOLD, 0.8) : GOLD;
        },
        { shine: 0.85, crisp: true },
      );

      buildHand(k, end, mid, s > 0);
      if (s < 0) {
        k.part("weapon", end, () => k.group({ x: end[0], y: end[1], z: end[2], rx: 0.06, rz: 0.05 }, () => buildTrident(k, banner)));
      }
    });
  });
}

function build(k: Kit, banner: number): void {
  buildCoils(k);
  k.part("chest", [0, 0.42, 0.05], () => {
    buildTorso(k, banner);
    buildHead(k);
    both((s) => buildArm(k, s, banner));
  });
}

export const nagas: Finished = { gait: ordinaryNagas.gait, build, wide: true };
