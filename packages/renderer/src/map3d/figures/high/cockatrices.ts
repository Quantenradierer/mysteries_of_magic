// High-detail Cockatrices (docs/art/high-detail.md): feathered avian torso with 7-row layered breast/back plumage
// and 5-tier neck hackles, sculpted rooster head with organic multi-lobed comb, wattles, hooked beak, tongue
// and glowing slit eyes, lush plumed thighs with scaled tarsal shields, rooster spurs and 4-toed taloned feet,
// feathered shoulder coverts on veined cambered dragon wings with finger claws, and 9 broad arched sickle
// plumes over a richly scaled viper tail.
import { SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { sheet, smooth, sweep, type V3 } from "../../shapes";
import { spike } from "../chaos";
import { COCKATRICES } from "../cockatrices";
import type { Finished } from "../finished";
import { blend, between, scales } from "../nature";
import { followsFinger, lock, nearBone, pelt, tone } from "../pelt";
import { both, shade } from "../soldier";

const FEATHER = 0x4fc494;
const DEEP = 0x22805f;
const TEAL = 0x2b86a0;
const GOLD = 0xf2c650;
const CREAM_GOLD = 0xf6e6a0;
const COMB = 0xe03a2a;
const COMB_DARK = 0xa8251a;
const BEAK = 0xf4bd3a;
const BEAK_DARK = 0xb97a26;
const SNAKE = 0x6fbf62;
const SNAKE_DARK = 0x2f7d58;
const WING_EDGE = 0xf6dc7c;
const WING_SKIN = 0x3f9f7c;
const IVORY = 0xf2e8d0;
const TALON = 0x4a3a22;

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const TAIL_RAW = [
  { at: [0, 0.33, -0.13] as V3, w: 0.062 },
  { at: [0, 0.24, -0.24] as V3, w: 0.052 },
  { at: [0.02, 0.2, -0.35] as V3, w: 0.042 },
  { at: [0.035, 0.27, -0.44] as V3, w: 0.034 },
  { at: [0.025, 0.38, -0.44] as V3, w: 0.029 },
  { at: [0, 0.45, -0.38] as V3, w: 0.03 },
] as const;
const TAIL_PIVOT: V3 = smooth(TAIL_RAW, 12)[5]!.at;

/** A sculpted arched rooster sickle tail plume: tall vertical feather vane with a central quill ridge. */
function broadFeather(k: Kit, pts: readonly V3[], h: number, baseCol: number, tipCol: number): void {
  const rings = smooth(pts.map((at, i, all) => {
    const t = i / (all.length - 1);
    const scale = i === all.length - 1 ? 0.06 : 0.45 + Math.sin(Math.pow(t, 0.7) * Math.PI) * 0.65;
    return { at, w: 0.009 * (1 - t * 0.45), h: h * scale };
  }), 9);
  const start = pts[0]!;
  const end = pts[pts.length - 1]!;
  const len = Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]) || 1;
  k.add(sweep(rings, { sides: 6, ends: ["open", "open"], side: [1, 0, 0] }), (x, y, z) => {
    const t = Math.hypot(x - start[0], y - start[1], z - start[2]) / len;
    return tone(baseCol, tipCol, Math.max(0, (t - 0.68) * 3.1));
  }, { thin: 0.25, shine: 0.25 });
}

function head(k: Kit): void {
  k.part("head", [0, 0.6, 0.13], () => k.group({ y: 0.635, z: 0.155, s: 1.12 }, () => {
    // Sculpted avian cranium with red cheek skin blending into emerald crown plumage.
    k.add(sweep(smooth([
      { at: [0, -0.048, -0.012], w: 0.048, h: 0.05 },
      { at: [0, -0.015, -0.004], w: 0.064, h: 0.066 },
      { at: [0, 0.01, 0], w: 0.066, h: 0.068 },
      { at: [0, 0.042, 0], w: 0.05, h: 0.056 },
    ], 9), { sides: 18, ends: ["open", 0.014] }), (_x, y, z) => (z > 0.02 && y < 0.035 ? tone(COMB, FEATHER, (y - 0.018) * 60) : tone(FEATHER, DEEP, -z * 9)));

    // Sculpted hooked upper beak with cere/nostrils and sharp tip.
    k.add(sweep(smooth([
      { at: [0, 0.012, 0.044], w: 0.036, h: 0.034 },
      { at: [0, 0.014, 0.08], w: 0.031, h: 0.029 },
      { at: [0, 0.01, 0.112], w: 0.022, h: 0.021 },
      { at: [0, -0.014, 0.146], w: 0.01, h: 0.011 },
      { at: [0, -0.046, 0.152], w: 0.002, h: 0.002 },
    ], 12), { sides: 14, ends: ["open", 0.001] }), (_x, y, z) => (z < 0.062 ? shade(BEAK, 0.88) : tone(0x9a6420, BEAK, (y + 0.035) * 22)), { shine: 0.3 });

    // Lower beak (jaw) with dark mouth interior and sculpted tongue.
    k.part("jaw", [0, -0.012, 0.05], () => {
      k.add(sweep(smooth([
        { at: [0, -0.012, 0.045], w: 0.028, h: 0.016 },
        { at: [0, -0.018, 0.082], w: 0.018, h: 0.011 },
        { at: [0, -0.024, 0.114], w: 0.004, h: 0.004 },
      ], 7), { sides: 10, ends: ["open", 0.002] }), (_x, y) => (y > -0.01 ? 0x6b221e : shade(BEAK, 0.82)));
      k.add(sweep([{ at: [0, -0.008, 0.055], w: 0.012, h: 0.005 }, { at: [0, -0.014, 0.095], w: 0.006, h: 0.003 }], { sides: 6, ends: [0.003, 0.003] }), 0xc8483c);
    });

    // Organic sculpted multi-lobed rooster comb (thick fleshy base + 5 rounded undulating lobes).
    k.add(sweep(smooth([
      { at: [0, 0.044, -0.058], w: 0.014, h: 0.016 },
      { at: [0, 0.05, -0.01], w: 0.016, h: 0.018 },
      { at: [0, 0.048, 0.046], w: 0.013, h: 0.015 },
    ], 7), { sides: 10, ends: [0.006, 0.006], side: [1, 0, 0] }), COMB_DARK);
    for (const [zBase, zTip, topY, leanX, w] of [
      [-0.046, -0.072, 0.105, -0.005, 0.012],
      [-0.022, -0.032, 0.128, 0.005, 0.013],
      [0.004, -0.004, 0.126, -0.004, 0.013],
      [0.026, 0.024, 0.118, 0.005, 0.012],
      [0.042, 0.058, 0.088, 0, 0.01],
    ] as const) {
      k.add(sweep(smooth([
        { at: [0, 0.045, zBase], w, h: 0.015 },
        { at: [leanX * 0.6, (0.045 + topY) * 0.52, (zBase + zTip) * 0.5], w: w * 0.92, h: 0.014 },
        { at: [leanX, topY, zTip], w: w * 0.5, h: 0.009 },
      ], 6), { sides: 10, ends: ["open", 0.006], side: [1, 0, 0] }), (_x, y) => (y > topY - 0.022 ? shade(COMB, 1.12) : y < 0.062 ? COMB_DARK : COMB));
    }

    both((s) => {
      // Fierce feathered brow crest.
      k.add(sweep(smooth([
        { at: [s * 0.028, 0.026, 0.06], w: 0.007 },
        { at: [s * 0.056, 0.038, 0.038], w: 0.01 },
        { at: [s * 0.065, 0.033, 0.004], w: 0.005 },
      ], 7), { sides: 8, ends: [0.003, 0.003], side: [0, 1, 0] }), DEEP);
      // Nostril ridge on beak.
      k.add(shape.gem(0.0055), 0x6e4a18, { x: s * 0.018, y: 0.016, z: 0.082 });
      // Large vivid glowing golden-yellow eyes with dark vertical slit pupil.
      k.add(new SphereGeometry(0.0195, 11, 8), 0xffe24a, { x: s * 0.055, y: 0.014, z: 0.03, s: [0.56, 1, 1], glow: true });
      k.add(shape.gem(0.01), 0x1c1a10, { x: s * 0.066, y: 0.014, z: 0.034, s: [0.5, 1.25, 1] });
      // Sculpted fleshy throat wattles + cheek ear-lobe + ear feather tuft.
      k.add(sweep(smooth([
        { at: [s * 0.014, -0.028, 0.05], w: 0.009, h: 0.008 },
        { at: [s * 0.02, -0.062, 0.058], w: 0.019, h: 0.013 },
        { at: [s * 0.018, -0.094, 0.054], w: 0.009, h: 0.007 },
      ], 7), { sides: 10, ends: ["open", 0.005] }), (_x, y) => (y < -0.075 ? shade(COMB, 1.08) : COMB));
      k.add(new SphereGeometry(0.012, 8, 6), 0xf0ebe0, { x: s * 0.062, y: -0.014, z: -0.002, s: [0.45, 0.9, 0.85] });
      lock(k, { at: [s * 0.058, -0.002, -0.014], out: [s, 0, -0.3] }, { long: 0.038, w: 0.014, flow: [0, -0.5, -1], lift: 0.16, colour: DEEP, tip: FEATHER });
    });
  }));
}

function leg(k: Kit, s: 1 | -1): void {
  const [hip, knee, ankle]: [V3, V3, V3] = [[s * 0.07, 0.31, -0.02], [s * 0.095, 0.19, 0.03], [s * 0.095, 0.06, -0.01]];
  k.part(s > 0 ? "legL" : "legR", hip, () => {
    const upperEnd = lerp(knee, ankle, 0.05);
    k.add(sweep(smooth([
      { at: [s * 0.06, 0.35, -0.03], w: 0.04, h: 0.056 },
      { at: between(hip, knee, 0.42), w: 0.053, h: 0.062 },
      { at: knee, w: 0.024, h: 0.026 },
      { at: upperEnd, w: 0.017, h: 0.018 },
    ], 9), { sides: 14, ends: [0.01, "open"] }), (_x, y) => tone(DEEP, FEATHER, (y - 0.25) * 8));

    // Three overlapping tiers of lush feather trousers hugging the thigh.
    for (const [yOff, len, n, rMul] of [[0.3, 0.088, 6, 1.05], [0.266, 0.082, 6, 0.96], [0.236, 0.068, 5, 0.85]] as const) {
      for (let i = 0; i < n; i++) {
        const a = -1.7 + (i / (n - 1)) * 4.5 + (yOff < 0.28 && yOff > 0.25 ? 0.32 : 0);
        lock(k, {
          at: [s * 0.082 + Math.sin(a) * 0.042 * rMul, yOff, Math.cos(a) * 0.048 * rMul],
          out: [Math.sin(a), 0.1, Math.cos(a)],
        }, { long: len, w: 0.025, flow: [0, -1, 0.25], lift: 0.14, colour: DEEP, tip: FEATHER });
      }
    }

    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      // Scaled avian tarsus starting slightly above knee for a seamless joint, with horizontal scute ridges.
      const lowerStart = lerp(knee, hip, 0.08);
      const shankRings = smooth([
        { at: lowerStart, w: 0.018 },
        { at: knee, w: 0.021 },
        { at: lerp(knee, ankle, 0.32), w: 0.018 },
        { at: lerp(knee, ankle, 0.66), w: 0.0165 },
        { at: ankle, w: 0.0155 },
      ], 12).map((r, i) => ({ ...r, w: r.w * (i % 2 ? 1.08 : 0.93) }));
      k.add(sweep(shankRings, { sides: 12, ends: ["open", 0.004] }), (_x, y) => tone(BEAK, BEAK_DARK, Math.abs(Math.sin(y * 145)) * 0.7), { shine: 0.25 });

      // 4 articulated scaled toes (3 forward, 1 rear hallux) + sharp curved dark talons.
      for (const a of [-0.6, 0, 0.6, Math.PI]) {
        const [x, z] = [Math.sin(a), Math.cos(a)];
        const long = a > 1 ? 0.62 : 1;
        const t0: V3 = [ankle[0], ankle[1] - 0.008, ankle[2]];
        const t1: V3 = [ankle[0] + x * 0.036 * long, 0.048, ankle[2] + z * 0.036 * long];
        const t2: V3 = [ankle[0] + x * 0.068 * long, 0.035, ankle[2] + z * 0.068 * long];
        const t3: V3 = [ankle[0] + x * 0.084 * long, 0.025, ankle[2] + z * 0.084 * long];
        const talonTip: V3 = [ankle[0] + x * 0.106 * long, 0.011, ankle[2] + z * 0.106 * long];
        k.add(sweep([
          { at: t0, w: 0.014, h: 0.012 },
          { at: t1, w: 0.0125, h: 0.011 },
          { at: t2, w: 0.011, h: 0.01 },
          { at: t3, w: 0.0085, h: 0.008 },
        ], { sides: 8, ends: ["open", 0.003] }), (_px, py) => tone(BEAK, BEAK_DARK, Math.abs(Math.sin(py * 155)) * 0.55), { shine: 0.22 });
        k.add(sweep([
          { at: t3, w: 0.0072, h: 0.0072 },
          { at: lerp(t3, talonTip, 0.5), w: 0.005, h: 0.005 },
          { at: talonTip, w: 0.001, h: 0.001 },
        ], { sides: 6, ends: ["open", "open"] }), TALON, { shine: 0.35 });
      }
      // Curved rooster ankle spur.
      k.add(sweep([
        { at: [ankle[0], 0.102, ankle[2] - 0.01], w: 0.0095 },
        { at: [ankle[0], 0.106, ankle[2] - 0.032], w: 0.006 },
        { at: [ankle[0], 0.114, ankle[2] - 0.054], w: 0.001 },
      ], { sides: 7, ends: ["open", "open"] }), (_x, _y, z) => (z < ankle[2] - 0.034 ? TALON : IVORY), { shine: 0.3 });
    });
  });
}

function tail(k: Kit): void {
  const line = smooth(TAIL_RAW, 26);
  const scaleSkin: Paint = (_x, _y, z, n) => {
    if (n.y < -0.5) return 0xb8cf7a;
    return Math.floor(z * 40 + 40) % 2 ? SNAKE : SNAKE_DARK;
  };
  k.part("tail", [0, 0.32, -0.12], () => {
    k.soft((_x, _y, z) => (-0.1 - z) / 0.1, () => k.add(sweep(line.slice(0, 13), { sides: 16, ends: ["open", "open"] }), scaleSkin, { shine: 0.25 }));

    // 9 arched iridescent rooster sickle tail plumes fanning gracefully in two overlapping layers.
    const plumes: readonly [x: number, high: number, long: number, h: number, col: number][] = [
      [0, 0.135, 0.265, 0.036, DEEP],
      [0.022, 0.118, 0.255, 0.034, TEAL],
      [-0.022, 0.118, 0.255, 0.034, TEAL],
      [0.044, 0.092, 0.235, 0.031, FEATHER],
      [-0.044, 0.092, 0.235, 0.031, FEATHER],
      [0.064, 0.058, 0.205, 0.028, DEEP],
      [-0.064, 0.058, 0.205, 0.028, DEEP],
      [0.078, 0.028, 0.175, 0.024, TEAL],
      [-0.078, 0.028, 0.175, 0.024, TEAL],
    ];
    for (const [x, high, long, h, col] of plumes) {
      broadFeather(k, [
        [x * 0.5, 0.36, -0.1],
        [x, 0.39 + high, -0.13 - long * 0.36],
        [x * 1.45, 0.35 + high, -0.13 - long * 0.78],
        [x * 1.85, 0.23 + high * 0.8, -0.13 - long],
      ], h, col, GOLD);
    }

    k.part("tailEnd", TAIL_PIVOT, () => {
      k.soft((_x, _y, z) => (line[11]!.at[2] - z) / 0.06, () => k.add(sweep(line.slice(12), { sides: 16, ends: ["open", 0.01] }), scaleSkin, { shine: 0.25 }));

      // Dorsal scale ridge along the serpent loop.
      for (let i = 13; i < line.length - 1; i += 2) {
        const p = line[i]!;
        k.add(shape.cone(0.006, 0.018, 4), SNAKE_DARK, { x: p.at[0], y: p.at[1] + 0.02, z: p.at[2] - 0.02, rx: -0.6 });
      }

      // Sculpted viper head at the tail tip angled cleanly so silhouette separates from sickle plumes.
      k.group({ x: 0, y: 0.465, z: -0.365, rx: 0.1, ry: 0.65 }, () => {
        k.add(sweep(smooth([
          { at: [0, 0, -0.02], w: 0.026, h: 0.024 },
          { at: [0, 0.008, 0.015], w: 0.044, h: 0.027 },
          { at: [0, 0.003, 0.042], w: 0.032, h: 0.021 },
          { at: [0, 0, 0.062], w: 0.022, h: 0.015 },
        ], 8), { sides: 14, ends: [0.006, 0.01], square: 2.3 }), SNAKE, { shine: 0.22 });
        k.add(sweep([{ at: [0, -0.012, 0.004], w: 0.026, h: 0.009 }, { at: [0, -0.015, 0.058], w: 0.014, h: 0.006 }], { sides: 8, ends: [0.005, 0.005] }), 0xb8cf7a);
        both((s) => {
          k.add(new SphereGeometry(0.013, 9, 6), 0xffd23c, { x: s * 0.029, y: 0.022, z: 0.028, glow: true });
          k.add(shape.gem(0.0055), 0x1a1408, { x: s * 0.036, y: 0.022, z: 0.032, s: [0.5, 1.3, 0.5] });
          k.add(sweep([
            { at: [s * 0.02, 0.026, 0.014], w: 0.006 },
            { at: [s * 0.033, 0.028, 0.034], w: 0.0035 },
          ], { sides: 4, ends: ["open", 0.002] }), SNAKE_DARK);
          spike(k, [s * 0.012, -0.003, 0.056], [s * 0.012, -0.019, 0.058], 0.004, IVORY, 4);
          k.add(sweep([
            { at: [s * 0.002, -0.004, 0.064], w: 0.0045 },
            { at: [s * 0.003, -0.004, 0.1], w: 0.0038 },
            { at: [s * 0.019, 0.002, 0.128], w: 0.0018 },
          ], { sides: 4 }), COMB);
        });
      });
    });
  });
}

/** High-detail dragon wing with shoulder covert feathers, propatagium flap, jointed finger bones, membrane veins and golden edge. */
function fineDragonWing(k: Kit, s: 1 | -1): void {
  const flip = ([x, y, z]: V3): V3 => [s * x, y, z];
  const root = flip([0.075, 0.43, 0.0]);
  const elbow = flip([0.19, 0.56, -0.1]);
  const wrist = flip([0.27, 0.77, -0.05]);
  const foot = flip([0.055, 0.34, -0.12]);
  const tips = ([
    [0.47, 0.82, -0.12],
    [0.49, 0.57, -0.21],
    [0.33, 0.39, -0.25],
  ] as const).map(flip);
  const thick = 0.023;
  const order = (rows: V3[][]): V3[][] => (s < 0 ? rows.map((r) => [...r].reverse()) : rows);
  const far = Math.max(...tips.map((t) => Math.hypot(t[0] - wrist[0], t[1] - wrist[1], t[2] - wrist[2])));
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbow], [elbow, wrist]], far * 0.16);
  const paint: Paint = (x, y, z) => {
    const d = Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / far;
    const vein = Math.pow(Math.abs(Math.sin(d * 22 + (x - wrist[0]) * 18)), 8) * 0.14;
    return blend(blend(WING_SKIN, WING_EDGE, (d - 0.22) * 1.2 + vein), DEEP, near(x, y, z) * 0.8);
  };
  const rows = 10;
  const cols = 12;
  const steps = (n: number): number[] => Array.from({ length: n }, (_, i) => i / (n - 1));

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep(smooth([
      { at: root, w: thick * 1.72 },
      { at: between(root, elbow, 0.45), w: thick * 1.48 },
      { at: elbow, w: thick * 0.96 },
      { at: between(elbow, wrist, 0.4), w: thick * 1.1 },
      { at: wrist, w: thick * 0.85 },
    ], 10), { sides: 12, ends: ["open", 0.006], side: [0, 0, 1] }), DEEP);
    // Feathered shoulder coverts bridging the wing root to the avian back.
    for (const u of [0.15, 0.38, 0.62]) {
      const p = between(root, elbow, u);
      lock(k, { at: [p[0], p[1] + 0.015, p[2] - 0.012], out: [0, 1, -0.5] }, { long: 0.056, w: 0.02, flow: [s * 0.5, -0.3, -1], lift: 0.18, colour: DEEP, tip: FEATHER });
    }
    // Leading-edge propatagium membrane flap.
    const prop = [0, 0.33, 0.67, 1].map((t) => [0, 0.5, 1].map((u): V3 => {
      const top = between(root, wrist, u);
      const mid = u < 0.5 ? between(root, elbow, u * 2) : between(elbow, wrist, u * 2 - 1);
      return between(mid, [top[0], top[1] + 0.012 * Math.sin(u * Math.PI), top[2] + 0.018 * Math.sin(u * Math.PI)], t);
    }));
    k.add(sheet(order(prop), 0.003), paint, { thin: 0.4 });
    spike(k, elbow, [elbow[0] - s * 0.012, elbow[1] - 0.016, elbow[2] - 0.03], thick * 0.5, DEEP, 5);

    const last = tips[tips.length - 1]!;
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      const top = [wrist, between(wrist, elbow, 0.5), elbow, between(elbow, root, 0.5), root];
      const hem = [last, between(last, foot, 0.25), between(last, foot, 0.5), between(last, foot, 0.75), foot];
      const innerRows = steps(rows).map((t) => top.map((p, i) => between(p, hem[i]!, t * [1, 0.88, 0.8, 0.86, 1][i]!)));
      const share = innerRows.flatMap((row, j) => row.map((p, i) => ({ p, by: i === 0 ? 1 : (1 - i / 4) * (j / (rows - 1)) })));
      const reachDist = (x: number, y: number, z: number, p: V3): number => Math.hypot(x - p[0], y - p[1], z - p[2]);
      k.soft((x, y, z) => share.reduce((a, b) => (reachDist(x, y, z, b.p) < reachDist(x, y, z, a.p) ? b : a)).by, () => k.add(sheet(order(innerRows), 0.004), paint, { thin: 0.4 }));

      for (let i = 1; i < tips.length; i++) {
        const [a, b] = [tips[i - 1]!, tips[i]!];
        const panelAt = (t: number, u: number): V3 => {
          const arc = Math.sin(u * Math.PI);
          const edge = between(wrist, between(a, b, u), 1 - 0.24 * arc);
          const p = between(wrist, edge, Math.max(0.02, t));
          return [p[0], p[1] + 0.008 * arc * t, p[2] - 0.014 * arc * t];
        };
        const panelRows = steps(rows).map((t) => steps(cols).map((u) => panelAt(t, u)));
        k.add(sheet(order(panelRows), 0.004), paint, { thin: 0.4 });
        // Physical membrane vein ribs across each panel.
        for (const uVein of [0.33, 0.67]) {
          k.add(sweep(steps(5).map((t) => ({ at: panelAt(0.15 + t * 0.72, uVein), w: 0.0034 * (1 - t * 0.55) })), { sides: 4, ends: ["open", 0.001] }), DEEP);
        }
      }

      for (const tip of tips) {
        const fRings = [0, 0.2, 0.45, 0.7, 0.85, 1].map((t) => {
          const kBulge = Math.abs(t - 0.45) < 0.06 || Math.abs(t - 0.7) < 0.06 ? 1.24 : 1;
          return { at: between(wrist, tip, t), w: thick * 0.7 * (1 - t * 0.8) * kBulge };
        });
        k.add(sweep(fRings, { sides: 7, ends: ["open", 0.006], side: [0, 0, 1] }), DEEP);
        spike(k, tip, [tip[0] + s * 0.014, tip[1] - 0.008, tip[2] - 0.014], thick * 0.34, IVORY, 5);
      }
      k.add(sweep([
        { at: wrist, w: thick * 0.75 },
        { at: [wrist[0], wrist[1] + 0.028, wrist[2] + 0.006], w: thick * 0.45 },
        { at: [wrist[0] - s * 0.008, wrist[1] + 0.055, wrist[2] + 0.012], w: 0.001 },
      ], { sides: 7, ends: ["open", "open"] }), IVORY, { shine: 0.3 });
    });
  });
}

function cockatrice(k: Kit): void {
  const body = [
    { at: [0, 0.445, 0.13] as V3, w: 0.07 },
    { at: [0, 0.4, 0.1] as V3, w: 0.108, h: 0.11 },
    { at: [0, 0.36, 0.03] as V3, w: 0.12, h: 0.118 },
    { at: [0, 0.34, -0.06] as V3, w: 0.1, h: 0.095 },
    { at: [0, 0.33, -0.15] as V3, w: 0.06, h: 0.056 },
  ];
  const smoothBody = smooth(body, 16);
  k.add(sweep(smoothBody, { sides: 20, ends: [0.02, 0.02] }), (_x, y) => blend(0xe8dc90, FEATHER, (y - 0.26) * 9));

  // Layered plumage across back, flanks and upper breast, lying smoothly along the body without belly bumps.
  pelt(k, smoothBody, [
    { t: 0.18, from: -3.1, to: 0.35, n: 10 },
    { t: 0.32, from: -3.25, to: 0.55, n: 11 },
    { t: 0.46, from: -3.4, to: 0.75, n: 12 },
    { t: 0.6, from: -3.5, to: 0.65, n: 11 },
    { t: 0.74, from: -3.55, to: 0.5, n: 10 },
    { t: 0.86, from: -3.5, to: 0.3, n: 8 },
  ], (_t, turn) => {
    const breast = Math.max(0, Math.sin(turn));
    return {
      long: 0.066,
      w: 0.026,
      flow: [0, -0.15, -1],
      lift: 0.11,
      flat: true,
      colour: tone(FEATHER, GOLD, breast * 0.85),
      tip: tone(DEEP, CREAM_GOLD, breast * 1.15),
    };
  });

  k.part("neck", [0, 0.43, 0.09], () => {
    k.soft((_x, y) => (y - 0.4) / 0.12, () => {
      k.add(sweep([
        { at: [0, 0.4, 0.085], w: 0.092, h: 0.09 },
        { at: [0, 0.5, 0.115], w: 0.07, h: 0.066 },
        { at: [0, 0.61, 0.145], w: 0.05, h: 0.048 },
      ], { sides: 16, ends: ["open", "open"] }), DEEP);
      // 5 overlapping staggered tiers of pointed rooster neck hackles cascading cleanly over chest and back.
      scales(k, [
        { at: [0, 0.625, 0.147], w: 0.052 },
        { at: [0, 0.555, 0.128], w: 0.068 },
        { at: [0, 0.49, 0.11], w: 0.088 },
        { at: [0, 0.425, 0.095], w: 0.114 },
      ], {
        rows: 5,
        sides: 18,
        tip: 0.026,
        stand: 1.05,
        shine: 0.12,
        colour: (i) => [GOLD, 0xe8bd45, 0xc4c852, 0x8bc268, FEATHER][i]!,
      });
    });
    head(k);
  });

  tail(k);
  both((s) => {
    leg(k, s);
    fineDragonWing(k, s);
  });
}

export const cockatrices: Finished = {
  ...COCKATRICES,
  build: cockatrice,
};
