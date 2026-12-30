// High-detail Storm Giant (docs/art/high-detail.md): sculpted blue giant musculature, billowing storm-cloud crown
// with subtle crackling arcs, layered combed cloud beard and wind-swept locks, embroidered cloak with storm crest,
// leg-following pleated kilt, studded belt with ornate buckle and hip pouch, contoured laced bracers, fur-tufted boots,
// articulated nailed hands, and a multi-pronged crackling lightning bolt.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { inHead, mix, ragged, rosy } from "../body";
import type { Finished } from "../finished";
import { byCell, combed, drape } from "../hero-form";
import { lock, tone } from "../pelt";
import { both, DARK_LEATHER, GOLD, LEATHER, type Measures, shade, withLeg } from "../soldier";
import { blend, flow } from "../sorcery";

const SKIN = 0x8fb6ea;
const DARK = 0x5278b6;
const DEEP_SKIN = 0x3f619b;
const NAVY = 0x3d5590;
const TRIM_BLUE = 0xb9c8e6;
const CLOAK_TRIM = 0xdfe8f8;
const CLOUD = 0xffffff;
const RAIN = 0x65749a;
const BOLT = 0xffd935;
const BOOT = 0x7a5638;
const FUR_CUFF = 0xd8dfee;
const NAIL = 0xdbe6f6;

const ORDINARY = finished("storm-giant")!;

const M: Measures = {
  unit: 1.75,
  hip: { x: 0.095, y: 0.41 },
  thigh: 0.18,
  shin: 0.165,
  shoulder: { x: 0.205, y: 0.705 },
  upper: 0.17,
  fore: 0.165,
  head: { y: 0.885, z: 0.045, r: 0.1 },
  chest: { y: 0.62, w: 0.185, h: 0.13 },
  waist: { y: 0.47, w: 0.142, h: 0.112 },
  arm: 2.1,
  leg: 2.0,
};

const STANCE = {
  twist: -0.2,
  handR: [-0.52, 0.4, 0.42] as V3,
  handL: [0.42, -0.62, 0.42] as V3,
  elbowR: [-1, -0.8, 0.1] as V3,
  elbowL: [1, -0.3, -0.6] as V3,
  feet: { left: 0.06, right: -0.06 },
};

const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

/** Splits a geometry with corners at x = 0 into +x and -x halves so skirt folds follow each leg. */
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

/** A sculpted cloud lobe: bright white where lit from above, stormy rain-slate underneath. */
function cloudLobe(k: Kit, x: number, y: number, z: number, r: number, dark = 0, s: V3 = [1.14, 0.86, 1], detail = 8): void {
  k.add(shape.ball(r, detail), (_px, _py, _pz, n) => blend(CLOUD, RAIN, dark - n.y * 0.52), { x, y, z, s });
}

/** A wavy cloud/beard curl tapering cleanly to a point. */
function cloudLock(k: Kit, pts: readonly V3[], widths: readonly number[], dark = 0.04, sides = 7): void {
  const rings: Ring[] = smooth(pts.map((at, i) => ({ at, w: widths[i]!, h: widths[i]! * 0.84 })), pts.length * 2 - 1);
  k.add(sweep(rings, { sides, ends: [widths[0]! * 0.28, widths[widths.length - 1]! * 0.42], side: [0, 1, 0] }), (_x, _y, _z, n) => blend(CLOUD, RAIN, dark - n.y * 0.48));
}

/** A muscular limb segment between `a` and `b` using smooth cross-sections. */
function muscleSweep(k: Kit, a: V3, b: V3, widths: readonly (readonly [number, number, number?])[], paint: Paint, sides = 20, ends: readonly [number | "open", number | "open"] = ["open", "open"]): void {
  const rings: Ring[] = smooth(
    widths.map(([t, w, h]) => ({ at: mix(a, b, t), w, h: h ?? w })),
    Math.max(9, widths.length * 2 + 1),
  );
  k.add(sweep(rings, { sides, ends }), paint);
}

/** Builds an orthonormal frame along axis `from - at` for flush bracer bands, laces, and rivets. */
function armFrame(at: V3, from: V3): { ax: V3; u: V3; v: V3 } {
  const dx = from[0] - at[0];
  const dy = from[1] - at[1];
  const dz = from[2] - at[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const ax: V3 = [dx / len, dy / len, dz / len];
  const ref: V3 = Math.abs(ax[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1];
  const u0: V3 = [ax[1] * ref[2] - ax[2] * ref[1], ax[2] * ref[0] - ax[0] * ref[2], ax[0] * ref[1] - ax[1] * ref[0]];
  const uLen = Math.hypot(...u0) || 1;
  const u: V3 = [u0[0] / uLen, u0[1] / uLen, u0[2] / uLen];
  const v: V3 = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
  return { ax, u, v };
}

/** Sculpted giant hand gripping or clenched, plus contoured laced leather forearm bracer. */
function buildHandAndBracer(k: Kit, at: V3, from: V3, isRight: boolean): void {
  const back = (t: number): V3 => mix(at, from, t);
  const { u, v } = armFrame(at, from);
  const ringPt = (t: number, r: number, a: number): V3 => {
    const c = back(t);
    return [c[0] + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * r, c[1] + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * r, c[2] + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * r];
  };

  // Contoured leather bracer with recessed stitched middle panel & flared cuffs.
  const bracerRings = smooth([
    { at: back(0.71), w: 0.074 },
    { at: back(0.65), w: 0.072 },
    { at: back(0.47), w: 0.064 },
    { at: back(0.28), w: 0.059 },
    { at: back(0.23), w: 0.061 },
  ], 11);
  k.add(sweep(bracerRings, { sides: 20, ends: [0.006, 0.006] }), byCell(20, (j, i) => {
    if (j === 0 || j === 9) return shade(DARK_LEATHER, 0.9);
    return (i + j) % 2 ? LEATHER : shade(LEATHER, 0.92);
  }), { shine: 0.14 });

  // Smooth bevelled gold rims at upper and lower edges of bracer.
  for (const [t0, t1, w0, w1] of [[0.64, 0.71, 0.076, 0.077], [0.23, 0.3, 0.063, 0.062]] as const) {
    k.add(sweep([
      { at: back(t0 - 0.01), w: w0 * 0.97 },
      { at: back((t0 + t1) / 2), w: (w0 + w1) / 2 + 0.0025 },
      { at: back(t1 + 0.01), w: w1 * 0.97 },
    ], { sides: 20, ends: ["open", "open"] }), GOLD, { shine: 0.82 });
  }

  // Flush gold rivets around both bracer borders.
  for (const [t, r] of [[0.675, 0.078], [0.265, 0.064]] as const) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const p = ringPt(t, r, a);
      k.add(shape.gem(0.0052), shade(GOLD, 1.15), { x: p[0], y: p[1], z: p[2], shine: 0.85 });
    }
  }
  // Leather lacing straps cleanly wrapping the bracer's outer/inner seam.
  for (let i = 0; i < 4; i++) {
    const tA = 0.32 + i * 0.085;
    const tB = tA + 0.055;
    const a0 = isRight ? 2.4 : 0.7;
    k.add(sweep([
      { at: ringPt(tA, 0.066, a0 - 0.38), w: 0.0045 },
      { at: ringPt((tA + tB) / 2, 0.067, a0), w: 0.0045 },
      { at: ringPt(tB, 0.068, a0 + 0.38), w: 0.0045 },
    ], { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), DARK_LEATHER);
  }

  // Hand palm + 4 articulated multi-segment fingers with knuckles & fingernails + thumb.
  const axisH: V3 = isRight ? [0, 1, 0] : [-0.45, 0, 0.89];
  const out: V3 = isRight ? [-0.5, 0, 0.87] : [0.62, -0.72, 0.31];
  const inner: V3 = isRight ? [0.87, 0, 0.5] : [-0.64, -0.69, -0.33];
  const on = (along: number, a: number, r: number): V3 => [0, 1, 2].map((i) => at[i]! + axisH[i]! * along + (out[i]! * Math.cos(a) + inner[i]! * Math.sin(a)) * r) as unknown as V3;

  k.add(sweep(smooth([-0.064, -0.025, 0.025, 0.064].map((d, i) => ({ at: on(d, 0, 0), w: [0.036, 0.052, 0.052, 0.038][i]! })), 7), { sides: 12, ends: [0.012, 0.012], side: out }), SKIN);
  for (let i = 0; i < 4; i++) {
    const off = (i - 1.5) * 0.031;
    const pts = [-0.75, -0.15, 0.55, 1.35, 2.1].map((a, j) => {
      const r = 0.048 - j * 0.002;
      const w = [0.012, 0.019, 0.0185, 0.0155, 0.012][j]!;
      return { at: on(off, a, r), w };
    });
    k.add(sweep(smooth(pts, 7), { sides: 8, ends: [0.004, 0.007], side: axisH }), (_x, _y, _z, n) => shade(SKIN, n.z > 0 ? 1.05 : 0.94));
    // Subtle fingernail on outermost phalanx.
    const nailPt = on(off, 1.75, 0.056);
    k.add(shape.gem(0.0075), NAIL, { x: nailPt[0], y: nailPt[1], z: nailPt[2], s: [0.85, 0.7, 0.5] });
  }
  k.add(sweep(smooth([
    { at: on(0.056, 2.65, 0.032), w: 0.02 },
    { at: on(0.056, 1.8, 0.051), w: 0.0195 },
    { at: on(0.038, 1.15, 0.06), w: 0.016 },
    { at: on(0.026, 0.72, 0.063), w: 0.013 },
  ], 6), { sides: 8, ends: [0.006, 0.007], side: axisH }), SKIN);
  const thumbNail = on(0.03, 0.85, 0.072);
  k.add(shape.gem(0.0085), NAIL, { x: thumbNail[0], y: thumbNail[1], z: thumbNail[2], s: [0.9, 0.7, 0.5] });
}

/** Sculpted head, fierce face, combed cloud beard, stormy cumulus crown with sparks, and flowing back curls. */
function buildHead(k: Kit): void {
  inHead(k, M, () => {
    const skull = sweep(smooth([
      { at: [0, -0.078, 0.012], w: 0.035, h: 0.031 },
      { at: [0, -0.056, 0.008], w: 0.055, h: 0.051 },
      { at: [0, -0.018, 0.003], w: 0.066, h: 0.064 },
      { at: [0, 0.024, 0], w: 0.067, h: 0.067 },
      { at: [0, 0.054, -0.004], w: 0.053, h: 0.055 },
    ], 11), { sides: 24, ends: [0.006, 0.014] });
    k.add(skull, rosy(SKIN));

    // Sculpted nose with bridge, flared nostrils & tip.
    k.add(sweep(smooth([
      { at: [0, 0.018, 0.062], w: 0.01, h: 0.007 },
      { at: [0, 0.0, 0.071], w: 0.011, h: 0.01 },
      { at: [0, -0.016, 0.08], w: 0.016, h: 0.014 },
      { at: [0, -0.024, 0.067], w: 0.014, h: 0.008 },
    ], 8), { sides: 12, ends: [0.003, 0.004] }), shade(SKIN, 0.94));
    both((s) => k.add(new SphereGeometry(0.0075, 8, 6), shade(SKIN, 0.9), { x: s * 0.0125, y: -0.018, z: 0.072 }));

    both((s) => {
      // Recessed socket shadow & large glowing electric-gold eyes.
      k.add(new SphereGeometry(0.016, 9, 7), DEEP_SKIN, { x: s * 0.029, y: 0.004, z: 0.052, s: [1.1, 0.8, 0.5] });
      k.add(new SphereGeometry(0.0135, 11, 8), 0xfff6c0, { x: s * 0.029, y: 0.003, z: 0.0575, s: [1.18, 0.82, 0.6], glow: true });
      k.add(shape.gem(0.006), 0xffffff, { x: s * 0.029, y: 0.003, z: 0.063, s: [1.0, 0.7, 0.5], glow: true });

      // Cheekbone & sculpted ear.
      k.add(new SphereGeometry(0.015, 8, 6), shade(SKIN, 1.03), { x: s * 0.036, y: -0.016, z: 0.048, s: [1.1, 0.7, 0.75] });
      k.add(sweep(smooth([
        { at: [s * 0.065, -0.022, -0.002], w: 0.008, h: 0.006 },
        { at: [s * 0.071, -0.004, -0.004], w: 0.011, h: 0.01 },
        { at: [s * 0.069, 0.014, -0.006], w: 0.009, h: 0.008 },
      ], 6), { sides: 10, ends: [0.004, 0.004], side: [0, 0, 1] }), shade(SKIN, 0.94));

      // Heavy furrowed storm-white eyebrows.
      const brow = combed(sweep(smooth([
        { at: [s * 0.006, 0.013, 0.074], w: 0.0095, h: 0.008 },
        { at: [s * 0.026, 0.025, 0.069], w: 0.014, h: 0.01 },
        { at: [s * 0.048, 0.028, 0.056], w: 0.0115, h: 0.009 },
        { at: [s * 0.066, 0.024, 0.038], w: 0.0045, h: 0.0045 },
      ], 10), { sides: 10, ends: [0.004, 0.003], side: [0, 1, 0] }), 10, 10, 0.14);
      k.add(brow, (_x, _y, _z, n) => blend(CLOUD, RAIN, 0.08 - n.y * 0.35));

      // Thick curling moustache flowing into the beard.
      cloudLock(k, [
        [0, -0.034, 0.076],
        [s * 0.024, -0.039, 0.072],
        [s * 0.048, -0.054, 0.057],
        [s * 0.064, -0.08, 0.035],
      ], [0.013, 0.017, 0.013, 0.0055], 0.05, 10);
    });

    // Lush combed cloud-beard core + swirling side/front locks.
    const beardCore = combed(sweep(smooth([
      { at: [0, -0.175, 0.075], w: 0.016, h: 0.013 },
      { at: [0, -0.144, 0.068], w: 0.037, h: 0.027 },
      { at: [0, -0.105, 0.058], w: 0.058, h: 0.037 },
      { at: [0, -0.068, 0.044], w: 0.07, h: 0.04 },
      { at: [0, -0.04, 0.026], w: 0.063, h: 0.031 },
    ], 10), { sides: 20, ends: [0.008, "open"] }), 20, 10, 0.14, -0.014);
    k.add(beardCore, (_x, _y, _z, n) => blend(CLOUD, RAIN, 0.05 - n.y * 0.48));

    // Billowing beard curls wrapping jaw & cascading down the front.
    for (const [x, y, z, r] of [
      [0, -0.072, 0.062, 0.028],
      [0.036, -0.068, 0.048, 0.026],
      [0.06, -0.044, 0.022, 0.022],
      [0.026, -0.11, 0.063, 0.024],
      [0.048, -0.092, 0.032, 0.021],
    ] as const) {
      for (const s of x < 0.01 ? [1] : [-1, 1]) cloudLobe(k, s * x, y, z, r, 0.04, [1.12, 0.88, 0.96], 8);
    }
    both((s) => {
      cloudLock(k, [
        [s * 0.016, -0.078, 0.068],
        [s * 0.012, -0.12, 0.074],
        [s * 0.006, -0.165, 0.08],
      ], [0.017, 0.014, 0.005], 0.04, 7);
      cloudLock(k, [
        [s * 0.036, -0.072, 0.058],
        [s * 0.03, -0.116, 0.068],
        [s * 0.014, -0.156, 0.077],
      ], [0.016, 0.013, 0.005], 0.05, 7);
      cloudLock(k, [
        [s * 0.054, -0.054, 0.038],
        [s * 0.05, -0.095, 0.045],
        [s * 0.034, -0.132, 0.056],
      ], [0.014, 0.011, 0.0045], 0.08, 7);
    });

    // Storm cloud crown: ring of dark-bellied cumulus billows + sculpted thunderhead peak & crackling sparks.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      cloudLobe(k, Math.sin(a) * 0.067, 0.056 + (i % 2) * 0.014, Math.cos(a) * 0.064 - 0.008, 0.03 + (i % 3) * 0.003, 0.92, [1.12, 0.85, 1.05], 8);
    }
    cloudLobe(k, 0.01, 0.09, -0.006, 0.05, 0.78, [1.14, 0.9, 1.05], 10);
    cloudLobe(k, -0.024, 0.084, -0.012, 0.035, 0.82, [1.1, 0.88, 1.0], 8);
    for (const [a, y] of [[0.5, 0.064], [1.9, 0.068], [3.2, 0.066], [-0.9, 0.066]] as const) {
      const [cx, cz] = [Math.sin(a) * 0.075, Math.cos(a) * 0.073 - 0.006];
      k.add(sweep([
        { at: [cx - 0.012, y - 0.008, cz], w: 0.0022 },
        { at: [cx, y + 0.005, cz + 0.004], w: 0.0034 },
        { at: [cx + 0.012, y - 0.004, cz], w: 0.002 },
      ], { sides: 4, ends: [0.001, 0.001], side: [0, 1, 0] }), BOLT, { glow: true });
    }

    // Organic billowing hair locks at the back of the head (cluster of cloud curls & tapering locks, matching silhouette).
    for (const [x, y, z, r] of [
      [0, -0.016, -0.062, 0.038],
      [0.042, -0.012, -0.046, 0.034],
      [0, -0.066, -0.064, 0.038],
      [0.038, -0.062, -0.05, 0.029],
    ] as const) {
      for (const s of x === 0 ? [1] : [-1, 1]) cloudLobe(k, s * x, y, z, r, 0.14, [1.1, 1.0, 0.9], 8);
    }
    for (const x of [-0.046, -0.022, 0, 0.022, 0.046]) {
      cloudLock(k, [
        [x * 0.9, 0.02, -0.058 + Math.abs(x) * 0.25],
        [x, -0.035, -0.074 + Math.abs(x) * 0.22],
        [x * 1.05, -0.095, -0.068 + Math.abs(x) * 0.2],
      ], [0.021, 0.018, 0.008], 0.16, 7);
    }
  });
}

/** Smooth muscular trunk, leg-following pleated kilt with crisp trim, studded belt with pouch & ornate buckle. */
function buildTrunk(k: Kit): void {
  const { waist, chest, shoulder } = M;
  const hem = waist.y - 0.165;

  // Pleated kilt with 40 crisp folds & clean border trim, split onto legL/legR via `k.follow` so thighs never clip.
  const nFolds = 40;
  const pleat = (r: number, y: number, deep: number): V3[] =>
    Array.from({ length: nFolds + 1 }, (_, i) => {
      const a = (i / nFolds) * Math.PI * 2;
      const f = r * (1 + (i % 2 ? deep : 0));
      return [Math.sin(a) * f * waist.w, y, Math.cos(a) * f * waist.h * 1.08];
    });
  const kiltOuter = sheet([
    pleat(1.52, hem, 0.095),
    pleat(1.48, hem + 0.016, 0.09),
    pleat(1.45, hem + 0.028, 0.084),
    pleat(1.33, hem + 0.068, 0.058),
    pleat(1.19, waist.y - 0.045, 0.03),
    pleat(1.0, waist.y + 0.005, 0),
  ], 0);
  const kiltPaint: Paint = (_x, y) => {
    if (y < hem + 0.0155) return TRIM_BLUE;
    if (y < hem + 0.0265) return GOLD;
    return tone(NAVY, shade(NAVY, 0.8), Math.max(0, (waist.y - y) * 1.1));
  };
  splitHalves(kiltOuter).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(M, 0.65), () => k.add(half, kiltPaint, { crisp: true })));

  // Lower inner kilt lining (only bottom band needed).
  const innerHem = sheet([pleat(1.49, hem + 0.038, 0.06), pleat(1.52, hem, 0.08)].map((r) => [...r]), 0);
  const idx = innerHem.getIndex();
  if (idx) {
    const arr = idx.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1]!;
      arr[i + 1] = arr[i + 2]!;
      arr[i + 2] = tmp;
    }
  }
  splitHalves(innerHem).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(M, 0.65), () => k.add(half, shade(NAVY, 0.65))));

  // Muscular blue giant torso (smooth 30-sided sweep).
  k.add(sweep(flow([
    [0, waist.y - 0.03, 0, waist.w * 0.98, waist.h * 0.98],
    [0, waist.y + 0.05, 0.004, waist.w * 1.03, waist.h],
    [0, chest.y - 0.02, 0.008, chest.w * 0.98, chest.h * 1.02],
    [0, chest.y + 0.02, 0.008, chest.w * 1.01, chest.h * 1.02],
    [0, shoulder.y - 0.005, 0, chest.w * 1.02, chest.h * 0.95],
    [0, shoulder.y + 0.055, 0, chest.w * 0.62, chest.h * 0.7],
    [0, shoulder.y + 0.11, 0.02, 0.062, 0.06],
  ], 18), { sides: 30, ends: ["open", "open"], square: 2.4 }), (_x, _y, _z, n) => blend(DARK, SKIN, 0.74 + n.z * 0.42));

  both((s) => {
    // Broad sculpted pectoral.
    k.add(new SphereGeometry(0.086, 13, 10), (_x, _y, _z, n) => blend(DARK, SKIN, 0.8 + n.y * 0.25), {
      x: s * 0.082, y: chest.y + 0.035, z: 0.097, s: [1.12, 0.72, 0.52], rz: s * 0.12,
    });
    // Clean sculpted abdominal segments.
    for (const [y, w, zOff] of [[0.506, 0.034, 0.11], [0.544, 0.037, 0.114], [0.58, 0.038, 0.118]] as const) {
      k.add(new SphereGeometry(w, 9, 7), (_x, _y, _z, n) => shade(SKIN, 0.96 + n.y * 0.08), { x: s * 0.034, y, z: zOff, s: [1.05, 0.62, 0.34] });
    }
    // Clavicle & scapula definition.
    k.add(sweep(smooth([
      { at: [s * 0.018, shoulder.y + 0.034, 0.072], w: 0.015, h: 0.011 },
      { at: [s * 0.105, shoulder.y + 0.044, 0.046], w: 0.014, h: 0.011 },
      { at: [s * 0.185, shoulder.y + 0.034, 0.008], w: 0.017, h: 0.012 },
    ], 8), { sides: 10, ends: ["open", "open"], side: [0, 1, 0] }), shade(SKIN, 1.04));
    k.add(new SphereGeometry(0.076, 10, 7), shade(DARK, 1.12), {
      x: s * 0.09, y: chest.y + 0.03, z: -0.092, s: [1.0, 0.9, 0.48], rz: -s * 0.25,
    });
  });

  // Heavy bevelled leather belt with round gold studs, loose hanging strap tongue, hip pouch, and ornate buckle.
  const beltShape = lathe([[1.08, -0.034], [1.14, -0.026], [1.14, 0.026], [1.08, 0.034]], 28, { square: 2.4, ends: ["open", "open"] });
  k.add(beltShape, (_x, y) => (Math.abs(y) > 0.024 ? shade(DARK_LEATHER, 0.78) : DARK_LEATHER), { y: waist.y, s: [waist.w, 1, waist.h] });
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.5) / 20) * Math.PI * 2;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(c) ** 2.4 + Math.abs(d) ** 2.4) ** (-1 / 2.4);
    const [bx, bz] = [c * f * waist.w * 1.15, d * f * waist.h * 1.15];
    if (bz > waist.h * 0.9 && Math.abs(bx) < 0.05) continue;
    k.add(shape.gem(0.0085), GOLD, { x: bx, y: waist.y, z: bz, shine: 0.85 });
  }
  k.add(plate([[-0.038, -0.034], [0.038, -0.034], [0.044, 0], [0.038, 0.034], [-0.038, 0.034], [-0.044, 0]], 0.022, 0.007), GOLD, { y: waist.y, z: waist.h * 1.18, shine: 0.85 });
  k.add(plate([[-0.022, -0.018], [0.022, -0.018], [0.026, 0], [0.022, 0.018], [-0.022, 0.018], [-0.026, 0]], 0.026, 0.004), NAVY, { y: waist.y, z: waist.h * 1.2, shine: 0.3 });
  k.add(shape.gem(0.011), BOLT, { y: waist.y, z: waist.h * 1.32, s: [0.9, 1.2, 0.5], shine: 0.9 });

  // Loose leather belt tongue hanging cleanly down the front-left hip with a gold tip.
  k.follow("legL", withLeg(M, 0.7), () => {
    const fz = waist.h * 1.16;
    k.add(sheet([
      [[0.042, waist.y + 0.005, fz - 0.006], [0.072, waist.y + 0.005, fz - 0.012]],
      [[0.048, waist.y - 0.055, fz + 0.012], [0.076, waist.y - 0.053, fz + 0.004]],
      [[0.052, waist.y - 0.11, fz + 0.028], [0.074, waist.y - 0.106, fz + 0.02]],
    ], 0.007), (_x, y) => (y < waist.y - 0.09 ? GOLD : shade(DARK_LEATHER, 1.15)));
  });

  // Sculpted leather pouch with gold clasp hanging on the right hip.
  k.group({ x: -waist.w * 1.06, y: waist.y - 0.048, z: waist.h * 0.45, ry: -1.1 }, () => {
    k.add(sweep([
      { at: [0, -0.042, 0], w: 0.032, h: 0.022 },
      { at: [0, -0.005, 0], w: 0.038, h: 0.026 },
      { at: [0, 0.032, 0], w: 0.028, h: 0.018 },
    ], { sides: 10, square: 3, ends: [0.006, 0.004] }), LEATHER);
    k.add(plate([[-0.032, 0.028], [-0.028, -0.006], [0, -0.02], [0.028, -0.006], [0.032, 0.028]], 0.009, 0.002), DARK_LEATHER, { z: 0.024 });
    k.add(shape.gem(0.0085), GOLD, { y: -0.011, z: 0.032, shine: 0.85 });
  });
}

/** Smooth muscular leg, detailed leather boot with layered wool/fur cuff, straps with buckles, and thick sole. */
function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const side = Math.sign(x) || 1;
  const top: V3 = [knee[0], knee[1] - 0.022, knee[2]];

  const bootRings = smooth([
    { at: [x, y - 0.022, z], w: 0.056 },
    { at: mix(ankle, top, 0.14), w: 0.059 },
    { at: mix(ankle, top, 0.24), w: 0.057 },
    { at: mix(ankle, top, 0.52), w: 0.072 },
    { at: mix(ankle, top, 0.78), w: 0.076 },
    { at: top, w: 0.075 },
  ], 12);
  k.add(sweep(bootRings, { sides: 20, ends: ["open", 0] }), (_x, py) => (py < y + 0.025 ? shade(BOOT, 0.88) : BOOT));

  // Two leather straps & flush gold buckles around the boot shaft.
  for (const t of [0.24, 0.58]) {
    const at = mix(ankle, top, t);
    const w = 0.064 + t * 0.015;
    k.add(sweep([{ at: [at[0], at[1] - 0.011, at[2]], w }, { at: [at[0], at[1] + 0.011, at[2]], w }], { sides: 18, ends: ["open", "open"] }), DARK_LEATHER);
    k.add(plate([[-0.011, -0.013], [0.011, -0.013], [0.011, 0.013], [-0.011, 0.013]], 0.008, 0.002), GOLD, { x: at[0] + side * (w + 0.002), y: at[1], z: at[2] + 0.006, ry: side * Math.PI * 0.45, shine: 0.85 });
  }

  // Plush layered wool/fur cuff at the top of the boot with organic tufted locks.
  const cuffRings: Ring[] = smooth([
    { at: [knee[0], knee[1] - 0.07, knee[2]], w: 0.085 },
    { at: [knee[0], knee[1] - 0.044, knee[2]], w: 0.09 },
    { at: [knee[0], knee[1] - 0.016, knee[2]], w: 0.086 },
  ], 8);
  k.add(ragged(sweep(cuffRings, { sides: 22, ends: [0.006, 0.006] }), 22, 0.012), (_x, py) => (py < knee[1] - 0.058 ? shade(FUR_CUFF, 0.86) : FUR_CUFF), { facet: true });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    lock(k, {
      at: [knee[0] + cx * 0.086, knee[1] - 0.036, knee[2] + cz * 0.086],
      out: [cx, 0.15, cz],
    }, { long: 0.042, w: 0.018, flow: [cx * 0.2, -1, cz * 0.2], lift: 0.28, colour: FUR_CUFF, tip: shade(FUR_CUFF, 0.88), flat: true });
  }

  // Sculpted kneecap seamlessly covering the shin-to-thigh joint.
  k.add(new SphereGeometry(0.068, 14, 10), (_x, _y, _z, n) => blend(DARK, SKIN, 0.75 + n.z * 0.3), { x: knee[0], y: knee[1] + 0.01, z: knee[2], s: [0.96, 1.05, 0.96] });
  k.add(new SphereGeometry(0.038, 10, 7), shade(SKIN, 1.04), { x: knee[0], y: knee[1] + 0.012, z: knee[2] + 0.046, s: [0.95, 1.05, 0.55] });

  // Sculpted boot foot with toe cap, welt, and thick lugged sole.
  k.group({ x, y: y - 0.04 * M.unit, z, ry: side * 0.25 }, () => {
    const shoeRings = smooth([
      { at: [0, 0.042, -0.064], w: 0.047, h: 0.04 },
      { at: [0, 0.05, 0.01], w: 0.061, h: 0.05 },
      { at: [0, 0.035, 0.085], w: 0.063, h: 0.035 },
      { at: [0, 0.028, 0.118], w: 0.047, h: 0.025 },
    ], 10);
    k.add(sweep(shoeRings, { sides: 20, ends: [0.014, 0.014], square: 2.7 }), (_px, py, pz) => (pz > 0.075 ? shade(BOOT, 0.78) : py < 0.02 ? DARK_LEATHER : shade(BOOT, 0.86)));
    k.add(sweep(shoeRings.map(({ at, w }) => ({ at: [0, 0.01, at[2] * 1.03] as V3, w: w * 1.08, h: 0.01 })), { sides: 12, ends: [0.008, 0.012], square: 3 }), shade(DARK_LEATHER, 0.72));
  });
}

/** Multi-pronged crackling 3D lightning bolt with glowing white core and golden plasma branches. */
function buildBolt(k: Kit): void {
  const line: readonly (readonly [x: number, y: number, w: number])[] = [
    [-0.05, -0.36, 0.005],
    [0.042, -0.17, 0.035],
    [-0.046, -0.12, 0.039],
    [0.036, 0.08, 0.046],
    [-0.052, 0.12, 0.046],
    [0.058, 0.41, 0.005],
  ];
  const shapeOf = (f: number): [number, number][] => [
    ...line.map(([x, y, w]): [number, number] => [x + w * f, y - w * f * 0.35]),
    ...[...line].reverse().map(([x, y, w]): [number, number] => [x - w * f, y + w * f * 0.35]),
  ];
  k.add(plate(shapeOf(1), 0.036, 0.01), BOLT, { glow: true });
  k.add(plate(shapeOf(0.44), 0.048, 0.004), 0xffffff, { glow: true });

  const branch = (pts: readonly V3[], w: number): void => {
    k.add(sweep(pts.map((at, i) => ({ at, w: w * (1 - (i / (pts.length - 1)) * 0.85) })), { sides: 6, ends: ["open", 0.002], side: [0, 0, 1] }), 0xfff3a0, { glow: true });
  };
  branch([[0.03, -0.14, 0], [0.095, -0.1, 0.02], [0.135, -0.04, 0.01]], 0.011);
  branch([[-0.035, -0.02, 0], [-0.095, 0.02, 0.022], [-0.14, 0.07, 0.005]], 0.012);
  branch([[0.032, 0.14, 0], [0.098, 0.21, -0.012], [0.145, 0.28, -0.022]], 0.012);
  branch([[-0.035, 0.2, 0], [-0.092, 0.27, 0.015], [-0.125, 0.34, 0.02]], 0.011);
  branch([[0.022, -0.25, 0], [-0.03, -0.31, -0.018], [-0.06, -0.39, -0.02]], 0.009);
  branch([[0.01, 0.28, 0], [0.065, 0.34, 0.018], [0.1, 0.39, 0.012]], 0.0085);
}

/** Cloak in owner's banner colour with gold storm crest, cloud shoulder mantle, baldric strap & ornate storm brooch. */
function buildChestGear(k: Kit, banner: number): void {
  const boltCrest: readonly [number, number][] = [
    [-0.18, -1.1],
    [0.24, -0.35],
    [-0.08, -0.25],
    [0.26, 0.52],
    [-0.12, 0.58],
    [0.22, 1.2],
    [-0.36, 0.42],
    [-0.02, 0.35],
    [-0.38, -0.45],
  ];
  drape(k, {
    y: M.shoulder.y + 0.045,
    end: 0.13,
    top: 0.195,
    hem: 0.3,
    z: 0.14,
    back: 0.175,
    wrap: [0.05, 0.12],
    folds: 9,
    depth: 0.022,
    colour: banner,
    trim: CLOAK_TRIM,
    edge: 0.06,
    crest: { outline: [boltCrest], colour: GOLD, at: 0.42, size: 0.095 },
  });

  // Billowing storm-cloud shoulder mantle.
  for (const [x, y, z, r] of [
    [0, 0.076, -0.1, 0.06],
    [0.085, 0.07, -0.09, 0.057],
    [0.16, 0.06, -0.05, 0.054],
    [0.205, 0.062, 0.015, 0.049],
    [0.045, 0.086, -0.115, 0.043],
    [0.13, 0.082, -0.08, 0.039],
  ] as const) {
    for (const s of x === 0 ? [1] : [-1, 1]) cloudLobe(k, s * x, M.shoulder.y + y, z, r, 0.15, [1.15, 0.86, 1], 9);
  }

  // Diagonal baldric strap in owner's banner colour with crisp gold border strips & embossed storm brooch.
  const strap = (d: number): V3[] => [
    [-0.15, M.shoulder.y + 0.03 + d, 0.075],
    [-0.095, M.chest.y + 0.07 + d, 0.142],
    [0.0, M.chest.y - 0.005 + d, 0.147],
    [0.09, M.waist.y + 0.06 + d, 0.118],
    [0.135, M.waist.y + 0.015 + d, 0.06],
  ];
  k.add(sheet([strap(-0.023), strap(-0.016), strap(0.016), strap(0.023)], 0.009), byCell(4, (j) => (j === 0 || j === 2 ? GOLD : banner)));
  k.group({ x: -0.045, y: M.chest.y + 0.032, z: 0.147, rx: 0.15, ry: -0.25 }, () => {
    k.add(lathe([[0.036, 0], [0.038, 0.008], [0.028, 0.015], [0.014, 0.018]], 18, { ends: ["open", 0.004] }), GOLD, { rx: Math.PI / 2, shine: 0.85 });
    k.add(shape.gem(0.015), shade(banner, 1.3), { z: 0.016, s: [0.9, 1.15, 0.5], shine: 0.9 });
  });
}

function buildStormGiant(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);

  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      muscleSweep(k, hip, mid, [[0.06, 0.074, 0.076], [0.35, 0.08, 0.084], [0.7, 0.072, 0.074], [1.0, 0.064, 0.066]], (_x, _y, _z, n) => blend(DARK, SKIN, 0.72 + n.z * 0.35), 18);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, banner);
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
        const skinPaint: Paint = (_x, _y, _z, n) => blend(DARK, SKIN, 0.76 + n.y * 0.28 + n.z * 0.2);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.add(new SphereGeometry(0.088, 15, 11), skinPaint, { x: shoulder[0] + side * 0.015, y: shoulder[1] - 0.01, z: shoulder[2], s: [0.95, 1.1, 0.98] });
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const armRings = smooth([
                { at: mix(shoulder, mid, -0.1), w: 0.064 },
                { at: mix(shoulder, mid, 0.25), w: 0.084 },
                { at: mix(shoulder, mid, 0.6), w: 0.078 },
                { at: mix(shoulder, mid, 0.88), w: 0.064 },
                { at: mix(mid, end, 0.16), w: 0.068 },
                { at: mix(mid, end, 0.44), w: 0.068 },
                { at: mix(mid, end, 0.82), w: 0.052 },
              ], 14);
              k.add(sweep(armRings, { sides: 18, ends: [0.025, "open"] }), skinPaint);
            });
            buildHandAndBracer(k, end, mid, side < 0);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => k.group({ s: 1 / 1.45, rx: 0.25, rz: 0.12, ry: 0.25 }, () => buildBolt(k))));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });
}

export const stormGiant: Finished = {
  gait: ORDINARY.gait,
  build: (k, banner) => buildStormGiant(k, banner),
};
