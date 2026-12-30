// Very-high-detail Unicorns: sculpted equine anatomy integrated cleanly into the torso,
// smooth articulated legs with contoured hooves and silky fetlock feathering, lush overlapping
// silver-lavender mane and tail, refined dished head with cupped ears and nostrils, and helically
// fluted ivory-and-gold horn.
import { BufferAttribute, CatmullRomCurve3, SphereGeometry, Vector3 } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { tone } from "../pelt";
import { both, shade } from "../soldier";

const COAT = 0xffffff;
const DUSK = 0xd9cbee;
const SOFT_DUSK = 0xede6f7;
const MANE = 0xd3c4ee;
const LIGHT_MANE = 0xefe9fb;
const SILVER_SHEEN = 0xf9f7ff;
const HOOF = 0xa894c4;
const HOOF_DARK = 0x8470a2;
const HORN = 0xfff0c4;
const HORN_WARM = 0xf0d694;
const GOLD = 0xe2ab3c;

/** How far the raised foreleg is off the straight one; matches `unicorn.ts` pivots exactly. */
const RAISED = 0.72;
const FOLDED = 1.35;

/** A sculpted silky lock of hair along `points`, with soft flattened cross-section and gentle taper. */
function lock(
  k: Kit,
  points: readonly V3[],
  w: number,
  colour: number,
  { flat = 0.56, sides = 14, steps = points.length * 8 - 2, tipColour = LIGHT_MANE, ridge = 0.1 }: {
    flat?: number;
    sides?: number;
    steps?: number;
    tipColour?: number;
    ridge?: number;
  } = {},
): void {
  const c = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const pts = c.getPoints(steps);
  const rings: Ring[] = pts.map((p, i) => {
    const t = i / steps;
    const taper = i === steps ? 0.0018 : w * (0.52 + Math.sin(Math.min(1, t * 1.05) * Math.PI) * 0.48) * (1 - t * 0.35);
    return { at: [p.x, p.y, p.z], w: taper * flat, h: taper };
  });
  const g = sweep(rings, { sides, ends: [w * 0.2, "open"] });
  if (ridge > 0 && sides >= 6) {
    const p = g.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < rings.length - 1; j++) {
      const [cx, cy, cz] = rings[j]!.at;
      for (let i = 0; i < sides; i++) {
        if (i % 2 === 1) {
          const idx = j * sides + i;
          p.setXYZ(
            idx,
            cx + (p.getX(idx) - cx) * (1 - ridge),
            cy + (p.getY(idx) - cy) * (1 - ridge),
            cz + (p.getZ(idx) - cz) * (1 - ridge),
          );
        }
      }
    }
    g.computeVertexNormals();
  }
  const end = pts[pts.length - 1]!;
  const root = pts[0]!;
  const len = root.distanceTo(end) || 1;
  const paint: Paint = tipColour === colour
    ? (x, y, z) => {
        const d = Math.hypot(x - root.x, y - root.y, z - root.z) / len;
        return tone(shade(colour, 0.9), colour, Math.min(1, d * 1.4));
      }
    : (x, y, z) => {
        const d = Math.hypot(x - root.x, y - root.y, z - root.z) / len;
        return d < 0.2 ? shade(colour, 0.9) : tone(colour, tipColour, Math.max(0, (d - 0.3) * 1.4));
      };
  k.add(g, paint);
}

/** Silky fetlock feathering flowing smoothly from the cannon bone down over the heel and sides of the hoof. */
function fetlockFeathering(k: Kit, at: (p: V3, low: boolean) => V3, heel: V3, s: 1 | -1): void {
  const [hx, hy, hz] = heel;
  const tuft = (ox: number, oz: number, yStart: number, drop: number, flare: number, w: number, col: number): void => {
    const p0 = at([hx + ox * 0.4, hy + yStart, hz + oz * 0.4], true);
    const p1 = at([hx + ox * 0.85, hy + yStart * 0.25 - drop * 0.35, hz + oz * 0.85], true);
    const p2 = at([hx + ox * (1.05 + flare), hy - drop, hz + oz * (1.05 + flare)], true);
    lock(k, [p0, p1, p2], w, col, { flat: 0.72, sides: 12, steps: 14, tipColour: SILVER_SHEEN, ridge: 0.08 });
  };
  tuft(0, -0.015, 0.036, 0.048, 0.35, 0.017, LIGHT_MANE);
  tuft(s * 0.013, -0.01, 0.032, 0.044, 0.28, 0.014, MANE);
  tuft(-s * 0.013, -0.01, 0.032, 0.044, 0.28, 0.014, MANE);
  tuft(s * 0.016, 0.005, 0.024, 0.036, 0.22, 0.012, LIGHT_MANE);
  tuft(-s * 0.016, 0.005, 0.024, 0.036, 0.22, 0.012, LIGHT_MANE);
  tuft(s * 0.007, -0.014, 0.034, 0.046, 0.32, 0.012, SILVER_SHEEN);
  tuft(-s * 0.007, -0.014, 0.034, 0.046, 0.32, 0.012, SILVER_SHEEN);
}

function buildLeg(k: Kit, s: 1 | -1, front: boolean): void {
  const raised = front && s < 0;
  const z = front ? 0.13 : -0.165;
  const step = front ? 0.012 : s > 0 ? -0.045 : 0.018;
  const top: V3 = [s * 0.05, 0.415, z];
  const knee: V3 = [s * 0.058, front ? 0.205 : 0.215, z + (front ? 0.012 : -0.045) + step * 0.5];
  const heel: V3 = [s * 0.06, 0.056, z + (front ? 0.004 : -0.03) + step];

  const turn = ([x, y, d]: V3, [, py, pz]: V3, a: number): V3 => [
    x,
    py + (y - py) * Math.cos(a) - (d - pz) * Math.sin(a),
    pz + (y - py) * Math.sin(a) + (d - pz) * Math.cos(a),
  ];
  const [bend, fold] = raised ? [-RAISED, FOLDED] : [0, 0];
  const at = (p: V3, low: boolean): V3 => turn(low ? turn(p, knee, fold) : p, top, bend);
  const names = front
    ? ([s > 0 ? "legL" : "legR", s > 0 ? "shinL" : "shinR"] as const)
    : ([s > 0 ? "legBL" : "legBR", s > 0 ? "shinBL" : "shinBR"] as const);

  k.part(names[0], top, () => {
    const upperRings = smooth([
      { at: at([s * 0.044, 0.452, z], false), w: 0.033, h: front ? 0.051 : 0.071 },
      { at: at([s * 0.051, 0.372, z + (front ? 0.004 : 0.008)], false), w: 0.038, h: front ? 0.045 : 0.066 },
      { at: at([s * 0.055, 0.3, z + (front ? 0.003 : -0.006)], false), w: 0.0285, h: front ? 0.032 : 0.042 },
      { at: at([s * 0.057, 0.24, (z + knee[2]) * 0.5], false), w: 0.023, h: front ? 0.026 : 0.03 },
      { at: at(knee, false), w: 0.0225, h: 0.0255 },
    ], 32);
    k.add(sweep(upperRings, { sides: 40, ends: ["open", 0.014] }), (_x, y, _z, n) => tone(COAT, SOFT_DUSK, (0.35 - y) * 2.2 - n.y * 0.16));

    const kPos = at(knee, false);
    k.part(names[1], kPos, () => {
      const fetlockPos: V3 = [s * 0.06, 0.076, heel[2] - 0.003];
      const lowerRings = smooth([
        { at: at(knee, true), w: 0.022, h: 0.0245 },
        { at: at([s * 0.0585, 0.165, (knee[2] + heel[2]) * 0.5 - 0.002], true), w: 0.016, h: 0.018 },
        { at: at([s * 0.0595, 0.105, heel[2] - 0.003], true), w: 0.0145, h: 0.0165 },
        { at: at(fetlockPos, true), w: 0.0185, h: 0.0205 },
        { at: at(heel, true), w: 0.0195, h: 0.0215 },
      ], 28);
      k.add(sweep(lowerRings, { sides: 36, ends: ["open", "open"] }), (_x, y) => tone(DUSK, COAT, (y - 0.06) * 8));

      fetlockFeathering(k, at, heel, s);

      // Clean pearlescent lilac-grey hoof with bevelled coronet and subtle dark hoof rim.
      const hoofAt = at([0, 0, heel[2] + 0.008], true);
      k.group({ x: heel[0], y: hoofAt[1], z: hoofAt[2], rx: bend + fold }, () => {
        k.add(
          lathe([
            [0.0325, 0.0],
            [0.0332, 0.005],
            [0.0305, 0.016],
            [0.0265, 0.033],
            [0.024, 0.044],
          ], 36, { ends: [0, "open"] }),
          (_x, y) => (y < 0.008 ? HOOF_DARK : y > 0.039 ? DUSK : HOOF),
          { shine: 0.38 },
        );
      });
    });
  });
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.71, 0.235], () => k.group({ y: 0.722, z: 0.252, rx: 0.86, s: 1.14 }, () => {
    // Sculpted noble equine skull: rounded jowl, smooth dished bridge, soft rose-blush muzzle.
    const skullRings = smooth([
      { at: [0, 0.012, -0.042], w: 0.029, h: 0.035 },
      { at: [0, 0.006, -0.008], w: 0.043, h: 0.052 },
      { at: [0, 0.012, 0.022], w: 0.044, h: 0.049 },
      { at: [0, 0.011, 0.056], w: 0.034, h: 0.038 },
      { at: [0, 0.008, 0.098], w: 0.025, h: 0.0275 },
      { at: [0, 0.003, 0.132], w: 0.027, h: 0.0265 },
      { at: [0, -0.001, 0.149], w: 0.022, h: 0.021 },
    ], 44);
    const skull = sweep(skullRings, { sides: 64, ends: [0.008, 0.008] });
    const sp = skull.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < sp.count; i++) {
      let [x, y, z] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
      if (z > 0.035 && z < 0.115 && y > 0.018 && Math.abs(x) < 0.018) {
        y -= 0.0028 * Math.sin(((z - 0.035) / 0.08) * Math.PI);
      }
      if (z > -0.015 && z < 0.03 && y < -0.008) {
        x *= 1.07;
        y -= 0.004;
      }
      sp.setXYZ(i, x, y, z);
    }
    skull.computeVertexNormals();
    k.add(skull, (_x, y, z) => {
      if (z > 0.112) return tone(COAT, 0xe6b9c4, (z - 0.112) * 24);
      if (y < -0.025 && z < 0.04) return SOFT_DUSK;
      return COAT;
    });

    // Chin/lower lip contour for refined muzzle silhouette.
    k.add(sweep(smooth([
      { at: [0, -0.024, 0.055], w: 0.02, h: 0.01 },
      { at: [0, -0.016, 0.112], w: 0.017, h: 0.009 },
      { at: [0, -0.01, 0.145], w: 0.016, h: 0.008 },
    ], 18), { sides: 24, ends: ["open", 0.006] }), (_x, _y, z) => tone(SOFT_DUSK, 0xe4b2bf, (z - 0.11) * 24));

    both((s) => {
      k.add(sweep(smooth([
        { at: [s * 0.025, 0.034, 0.044], w: 0.0048, h: 0.0038 },
        { at: [s * 0.039, 0.035, 0.024], w: 0.0056, h: 0.0042 },
        { at: [s * 0.037, 0.03, 0.004], w: 0.0045, h: 0.0035 },
      ], 16), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), COAT);

      k.add(new SphereGeometry(0.0158, 26, 20), 0x2b2438, { x: s * 0.0392, y: 0.02, z: 0.026, s: [0.5, 1.08, 1] });
      k.add(new SphereGeometry(0.011, 18, 14), 0x4b3b6b, { x: s * 0.0418, y: 0.0195, z: 0.027, s: [0.45, 1.0, 0.9] });
      k.add(new SphereGeometry(0.0052, 12, 8), 0xffffff, { x: s * 0.0468, y: 0.0268, z: 0.031, glow: true });

      k.add(new SphereGeometry(0.0075, 18, 14), 0xe6b9c4, { x: s * 0.02, y: 0.011, z: 0.144, s: [0.75, 0.95, 1.25] });
      k.add(new SphereGeometry(0.0055, 12, 8), 0x6b4d5a, { x: s * 0.018, y: 0.0115, z: 0.151 });

      // Cupped, pointed equine ears with soft inner blush.
      const earRows: V3[][] = [
        [[s * 0.014, 0.038, -0.022], [s * 0.018, 0.0395, -0.028], [s * 0.022, 0.041, -0.032], [s * 0.026, 0.0395, -0.029], [s * 0.03, 0.038, -0.024]],
        [[s * 0.016, 0.053, -0.027], [s * 0.021, 0.055, -0.035], [s * 0.025, 0.057, -0.039], [s * 0.029, 0.055, -0.035], [s * 0.033, 0.053, -0.029]],
        [[s * 0.018, 0.068, -0.032], [s * 0.022, 0.07, -0.041], [s * 0.027, 0.072, -0.046], [s * 0.031, 0.07, -0.041], [s * 0.035, 0.067, -0.033]],
        [[s * 0.021, 0.081, -0.037], [s * 0.025, 0.084, -0.045], [s * 0.028, 0.085, -0.049], [s * 0.032, 0.083, -0.045], [s * 0.035, 0.08, -0.038]],
        [[s * 0.024, 0.094, -0.042], [s * 0.027, 0.096, -0.048], [s * 0.03, 0.098, -0.052], [s * 0.033, 0.095, -0.048], [s * 0.035, 0.092, -0.042]],
        [[s * 0.03, 0.112, -0.048], [s * 0.0305, 0.113, -0.05], [s * 0.031, 0.114, -0.052], [s * 0.0315, 0.1125, -0.05], [s * 0.032, 0.111, -0.048]],
      ];
      if (s < 0) for (const r of earRows) r.reverse();
      k.add(sheet(earRows, 0.0045), (_x, _y, z, n) => (n.z > 0.2 && z > -0.045 ? 0xeaccd6 : COAT));
    });

    // The signature spiral horn: helically fluted ivory body, crisp inlaid gold spiral fillet, beaded coronet, radiant tip.
    k.group({ y: 0.046, z: 0.016, rx: -0.12 }, () => {
      const long = 0.238;
      const hRings = 96;
      const hSides = 44;
      const hornPts: Ring[] = Array.from({ length: hRings }, (_, j) => {
        const t = j / (hRings - 1);
        const r = 0.019 * (1 - t * 0.88) + 0.002;
        return { at: [0, t * long * 0.94, 0], w: r, h: r };
      });
      const horn = sweep(hornPts, { sides: hSides, ends: ["open", 0.002] });
      const hp = horn.getAttribute("position") as BufferAttribute;
      for (let j = 0; j < hRings; j++) {
        const t = j / (hRings - 1);
        const twist = t * Math.PI * 8;
        for (let i = 0; i < hSides; i++) {
          const a = (i / hSides) * Math.PI * 2;
          const flute = 1 + 0.14 * Math.cos(a * 2 - twist);
          const idx = j * hSides + i;
          hp.setX(idx, hp.getX(idx) * flute);
          hp.setZ(idx, hp.getZ(idx) * flute);
        }
      }
      horn.computeVertexNormals();
      k.add(horn, (_x, y) => tone(HORN_WARM, 0xfff9e2, Math.min(1, y / long)), { shine: 0.45 });

      k.add(sweep(Array.from({ length: 128 }, (_, i): Ring => {
        const t = i / 127;
        const [a, r] = [t * Math.PI * 8, 0.0195 * (1 - t * 0.84)];
        return { at: [Math.cos(a) * r, 0.005 + t * long * 0.89, Math.sin(a) * r], w: 0.0064 * (1 - t * 0.55) };
      }), { sides: 14, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.72 });

      k.add(lathe([[0.0255, -0.005], [0.027, 0.002], [0.024, 0.009], [0.021, 0.014]], 36, { ends: ["open", 0] }), GOLD, { shine: 0.7 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        k.add(new SphereGeometry(0.0036, 12, 8), 0xfff3c4, { x: Math.cos(a) * 0.026, y: 0.002, z: Math.sin(a) * 0.026, shine: 0.8 });
      }
      k.add(new SphereGeometry(0.0085, 18, 14), 0xfffbe0, { y: long * 0.95, s: [0.85, 2.15, 0.85], glow: true });
    });

    // Flowing forelock swept cleanly behind/above the left eye so both eyes remain clearly visible.
    lock(k, [[0, 0.054, -0.028], [0.016, 0.068, 0.006], [0.03, 0.054, 0.04], [0.034, 0.03, 0.068]], 0.016, LIGHT_MANE, { flat: 0.72, sides: 14, steps: 24 });
    lock(k, [[0.006, 0.052, -0.022], [0.024, 0.062, 0.014], [0.038, 0.042, 0.046]], 0.012, MANE, { flat: 0.7, sides: 12, steps: 20 });
  }));
}

function buildBody(k: Kit): void {
  // Smooth, muscular equine trunk with sculpted withers, back dip, croup, shoulder & haunch contours integrated directly.
  const trunkRings = smooth([
    { at: [0, 0.462, -0.238], w: 0.04, h: 0.048 },
    { at: [0, 0.46, -0.2], w: 0.083, h: 0.087 },
    { at: [0, 0.452, -0.135], w: 0.087, h: 0.085 },
    { at: [0, 0.443, -0.04], w: 0.074, h: 0.073 },
    { at: [0, 0.444, 0.055], w: 0.079, h: 0.084 },
    { at: [0, 0.456, 0.13], w: 0.078, h: 0.095 },
    { at: [0, 0.476, 0.182], w: 0.054, h: 0.07 },
  ], 80);
  const torso = sweep(trunkRings, { sides: 68, ends: [0.018, 0.03] });
  const tp = torso.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < tp.count; i++) {
    let [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
    const withers = Math.exp(-((z - 0.105) ** 2) / 0.004) * Math.max(0, 1 - Math.abs(x) / 0.045);
    if (y > 0.47) y += withers * 0.022;
    const croup = Math.exp(-((z + 0.155) ** 2) / 0.005) * Math.max(0, 1 - Math.abs(x) / 0.075);
    if (y > 0.46) y += croup * 0.012;
    const shoulder = Math.exp(-((z - 0.125) ** 2) / 0.0032) * Math.exp(-((y - 0.445) ** 2) / 0.0032);
    const haunch = Math.exp(-((z + 0.165) ** 2) / 0.0036) * Math.exp(-((y - 0.44) ** 2) / 0.0036);
    x *= 1 + (shoulder + haunch) * 0.11;
    tp.setXYZ(i, x, y, z);
  }
  torso.computeVertexNormals();
  k.add(torso, (_x, _y, _z, n) => tone(COAT, DUSK, -n.y - 0.18));
}

export function buildUnicorn(k: Kit): void {
  buildBody(k);
  both((s) => {
    buildLeg(k, s, true);
    buildLeg(k, s, false);
  });

  k.part("neck", [0, 0.475, 0.13], () => {
    k.soft((_x, y) => (y - 0.44) / 0.12, () => {
      const neckRings = smooth([
        { at: [0, 0.468, 0.118], w: 0.064, h: 0.09 },
        { at: [0, 0.548, 0.178], w: 0.05, h: 0.07 },
        { at: [0, 0.632, 0.206], w: 0.039, h: 0.053 },
        { at: [0, 0.7, 0.218], w: 0.034, h: 0.045 },
        { at: [0, 0.735, 0.238], w: 0.031, h: 0.038 },
      ], 44);
      k.add(sweep(neckRings, { sides: 48, ends: ["open", 0.014] }), (_x, _y, _z, n) => tone(COAT, SOFT_DUSK, -n.y * 0.25));

      const crest: V3[] = [
        [0, 0.778, 0.206],
        [0, 0.75, 0.172],
        [0, 0.706, 0.152],
        [0, 0.66, 0.14],
        [0, 0.612, 0.124],
        [0, 0.562, 0.092],
      ];
      k.add(sweep(smooth(crest.map((at, i): Ring => ({ at, w: 0.018, h: i === 0 || i === 5 ? 0.015 : 0.026 })), 32), { sides: 20, ends: [0.01, 0.01] }), MANE);

      const maneN = 18;
      for (let i = 0; i < maneN; i++) {
        const u = i / (maneN - 1);
        const idx = u * (crest.length - 1);
        const j = Math.min(crest.length - 2, Math.floor(idx));
        const f = idx - j;
        const y = crest[j]![1] + (crest[j + 1]![1] - crest[j]![1]) * f;
        const z = crest[j]![2] + (crest[j + 1]![2] - crest[j]![2]) * f;
        const wave = (i % 2 ? 0.016 : -0.004) + Math.sin(u * Math.PI) * 0.012;
        const drop = 0.122 + Math.sin(u * Math.PI) * 0.032;
        lock(k, [
          [0.004, y + 0.012, z + 0.006],
          [0.046, y - 0.012, z + 0.006],
          [0.068, y - drop * 0.52, z - 0.016 + wave],
          [0.066, y - drop, z - 0.056 + wave],
        ], 0.034, i % 2 ? LIGHT_MANE : MANE, { flat: 0.56, sides: 16, steps: 24, tipColour: SILVER_SHEEN, ridge: 0.12 });

        if (i < maneN - 1) {
          lock(k, [
            [-0.004, y + 0.012, z + 0.004],
            [-0.044, y - 0.014, z + 0.002],
            [-0.058, y - drop * 0.58, z - 0.026],
          ], 0.03, i % 2 ? MANE : LIGHT_MANE, { flat: 0.56, sides: 14, steps: 20, tipColour: SILVER_SHEEN, ridge: 0.1 });
        }
      }
    });
    buildHead(k);
  });

  // Cohesive, full, multi-layered flowing plume tail sweeping from the croup down toward the hocks.
  k.part("tail", [0, 0.475, -0.235], () => k.soft((_x, _y, z) => (-0.22 - z) / 0.06, () => {
    const strands: readonly (readonly [x: number, out: number, low: number, w: number, col: number])[] = [
      [0, 0.018, 0.085, 0.042, MANE],
      [0.018, 0.012, 0.1, 0.035, LIGHT_MANE],
      [-0.018, 0.012, 0.105, 0.035, LIGHT_MANE],
      [0.034, 0.002, 0.125, 0.033, LIGHT_MANE],
      [-0.034, 0.002, 0.14, 0.033, LIGHT_MANE],
      [0.012, 0.024, 0.135, 0.028, SILVER_SHEEN],
      [-0.012, 0.022, 0.15, 0.028, SILVER_SHEEN],
      [0.026, -0.004, 0.175, 0.026, MANE],
      [-0.026, -0.004, 0.185, 0.026, MANE],
      [0.008, 0.006, 0.115, 0.024, MANE],
      [-0.008, 0.006, 0.12, 0.024, MANE],
      [0.022, 0.016, 0.16, 0.022, LIGHT_MANE],
      [-0.022, 0.016, 0.165, 0.022, LIGHT_MANE],
    ];
    for (const [x, out, low, w, col] of strands) {
      lock(k, [
        [0, 0.482, -0.222],
        [x * 0.3, 0.51, -0.27],
        [x * 0.68, 0.468, -0.324 - out],
        [x * 0.94, 0.35, -0.345 - out],
        [x * 1.04, 0.22, -0.32 - out],
        [x * 0.8, low, -0.36 - out],
      ], w, col, { flat: 0.8, sides: 16, steps: 32, tipColour: SILVER_SHEEN, ridge: 0.14 });
    }
  }));
}

export const unicorns: Finished = {
  ...finished("unicorns")!,
  build: buildUnicorn,
};
