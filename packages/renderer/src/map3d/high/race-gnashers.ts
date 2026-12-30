// High-detail Gnashers (docs/art/high-detail.md): sculpted hyena skull with snarling muzzle, nostrils and fangs,
// cupped notched round ears, layered fur-lock mane down crown and hunched spine, spotted muscled limbs,
// clawed paw-hands and three-toed feet, ragged folded tunic with bone buckle, and bushy fur-tufted tail.
import { BufferAttribute, BufferGeometry, SphereGeometry, type Vector3 } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { BARE_HEAD, inHead, mix, ridge } from "../figures/body";
import { GNASHERS } from "../figures/gnashers";
import { lock, tone } from "../figures/pelt";
import { both, DARK_LEATHER, type Dress, type EquipmentSet, GOLD, LEATHER, type Measures, type Race, shade, soldier, spike, withLeg } from "../figures/soldier";

export const limit = 6500;

const FUR = 0xe0b878;
const FUR_DARK = shade(FUR, 0.5);
const FUR_MID = shade(FUR, 0.78);
const DARK = 0x5c4330;
const DARK_DEEP = 0x3b2a1d;
const PALE = 0xe9d3a4;
const NOSE = 0x241a16;
const EYE_AMBER = 0xf0b030;
const EYE_CORE = 0xffe488;
const PUPIL = 0x1c1512;

const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

const spottedCoat = (x: number, y: number, z: number, n?: Vector3): number => {
  const spot = Math.sin(x * 95 + 1) * Math.sin(y * 80) * Math.sin(z * 90 + 2);
  const base = spot > 0.12 ? FUR_DARK : spot < -0.35 ? FUR_MID : FUR;
  return n && n.y < -0.4 ? tone(base, PALE, Math.min(0.55, (-n.y - 0.4) * 0.9)) : base;
};

function skirtHalves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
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
  const out: readonly [BufferGeometry, BufferGeometry] = [half(1), half(-1)];
  flat.dispose();
  return out;
}

function buildHead(k: Kit, m: Measures, covered: "none" | "hair" | "helmet"): void {
  inHead(k, m, () => {
    // Broad hyena skull with cheek masseter swell and forehead slope.
    k.add(sweep(smooth([
      { at: [0, -0.064, -0.006], w: 0.039, h: 0.04 },
      { at: [0, -0.024, 0], w: 0.061, h: 0.059 },
      { at: [0, 0.02, 0], w: 0.064, h: 0.063 },
      { at: [0, 0.054, -0.004], w: 0.048, h: 0.05 },
    ], 8), { sides: covered === "helmet" ? 10 : 18, ends: [0.004, 0.012] }), (x, y, z) => (z > 0.035 && y < 0.01 ? DARK : spottedCoat(x, y, z)));

    // Thick hunched neck with ruffed fur tufts when not covered by a helmet.
    if (covered !== "helmet") {
      k.group({ rx: 0.4 }, () => {
        k.add(sweep([
          { at: [0, -0.12, -0.01], w: 0.05, h: 0.048 },
          { at: [0, -0.05, -0.004], w: 0.046, h: 0.046 },
        ], { sides: 12, ends: ["open", "open"] }), (_x, y, z) => (z > 0.01 ? PALE : shade(FUR, 0.86)));
        for (const [ax, ay, az] of [[-0.028, -0.088, 0.032], [0, -0.095, 0.038], [0.028, -0.088, 0.032]] as const) {
          lock(k, { at: [ax, ay, az], out: [ax * 12, -0.2, 1] }, { long: 0.034, w: 0.015, flow: [ax * 0.4, -1, 0.25], colour: PALE, tip: FUR, flat: true });
        }
      });
    }

    // Heavy dark upper muzzle with sculpted snout bridge and whisker pads.
    k.add(sweep(smooth([
      { at: [0, -0.008, 0.034], w: 0.046, h: 0.032 },
      { at: [0, -0.016, 0.072], w: 0.037, h: 0.025 },
      { at: [0, -0.021, 0.104], w: 0.031, h: 0.02 },
      { at: [0, -0.024, 0.123], w: 0.024, h: 0.016 },
    ], 8), { sides: 14, ends: ["open", 0.007], square: 2.4 }), (_x, y, z) => (z > 0.095 ? DARK_DEEP : y > -0.015 ? DARK : shade(DARK, 0.85)));

    // Lower jaw with snarling lip line.
    k.add(sweep(smooth([
      { at: [0, -0.041, 0.036], w: 0.036, h: 0.018 },
      { at: [0, -0.045, 0.078], w: 0.028, h: 0.015 },
      { at: [0, -0.046, 0.114], w: 0.022, h: 0.012 },
    ], 7), { sides: 12, ends: ["open", 0.006], square: 2.4 }), DARK_DEEP);

    // Dark wet nose pad with sculpted nostrils.
    k.add(new SphereGeometry(0.016, 10, 7), NOSE, { y: -0.012, z: 0.131, s: [1.22, 0.82, 0.78] });

    // Incisor teeth along front of muzzle.
    for (const tx of [-0.01, -0.003, 0.003, 0.01]) {
      k.add(spike(0.0032, 0.01, 4), 0xf7efdc, { x: tx, y: -0.038, z: 0.119, rx: Math.PI });
    }

    both((s) => {
      // Nostrils.
      k.add(shape.gem(0.0046), 0x100b09, { x: s * 0.0085, y: -0.012, z: 0.141 });
      // Upper and lower fangs + side premolar teeth.
      k.add(spike(0.0065, 0.023, 4), 0xf7efdc, { x: s * 0.019, y: -0.046, z: 0.112, rx: Math.PI });
      k.add(spike(0.0048, 0.015, 4), 0xf7efdc, { x: s * 0.016, y: -0.038, z: 0.104 });
      k.add(spike(0.0038, 0.011, 4), 0xf7efdc, { x: s * 0.024, y: -0.039, z: 0.09, rx: Math.PI });

      // Recessed dark eye socket, large amber eye, vertical slit pupil, and snarling brow ridge.
      k.add(new SphereGeometry(0.0165, 8, 6), DARK_DEEP, { x: s * 0.037, y: 0.016, z: 0.046, s: [0.9, 1.05, 0.65] });
      k.add(new SphereGeometry(0.0135, 10, 7), EYE_AMBER, { x: s * 0.04, y: 0.016, z: 0.049, s: [0.85, 1.15, 0.65], glow: true });
      k.add(shape.gem(0.0065), EYE_CORE, { x: s * 0.041, y: 0.017, z: 0.054, s: [0.7, 1.2, 0.5], glow: true });
      k.add(shape.gem(0.0074), PUPIL, { x: s * 0.043, y: 0.016, z: 0.057, s: [0.65, 1.55, 0.55] });

      k.add(sweep(smooth([
        { at: [s * 0.016, 0.023, 0.064], w: 0.006, h: 0.0055 },
        { at: [s * 0.038, 0.032, 0.054], w: 0.0075, h: 0.006 },
        { at: [s * 0.056, 0.026, 0.032], w: 0.006, h: 0.0055 },
      ], 6), { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), DARK);

      // Large cupped round hyena ears (notched on the right ear for battle-worn character).
      const earBack = sweep(smooth([
        { at: [s * 0.046, 0.03, -0.014], w: 0.024, h: 0.011 },
        { at: [s * 0.068, 0.062, -0.019], w: 0.033, h: 0.011 },
        { at: [s * 0.084, 0.088, -0.022], w: s < 0 ? 0.026 : 0.031, h: 0.009 },
        { at: [s * 0.094, 0.106, -0.024], w: 0.02, h: 0.006 },
      ], 7), { sides: 10, ends: ["open", 0.006], side: [1, -0.6, 0] });
      k.add(earBack, (_x, y, z) => (y > 0.088 ? DARK : z > -0.018 ? shade(FUR, 0.72) : FUR));
      // Inner ear recess + fur tufts.
      k.add(sweep(smooth([
        { at: [s * 0.05, 0.036, -0.009], w: 0.016, h: 0.006 },
        { at: [s * 0.072, 0.066, -0.013], w: 0.022, h: 0.006 },
        { at: [s * 0.086, 0.09, -0.017], w: 0.014, h: 0.004 },
      ], 5), { sides: 7, ends: ["open", 0.004], side: [1, -0.6, 0] }), DARK_DEEP);
      lock(k, { at: [s * 0.054, 0.042, -0.007], out: [s * 0.2, 0.2, 1] }, { long: 0.034, w: 0.011, flow: [s * 0.7, 0.7, -0.15], colour: PALE, tip: FUR, flat: true });
    });

    // Dense jagged hyena crest mane along the crown when uncovered (ridge core + overlapping fur locks).
    if (covered === "none") {
      const crestPts: readonly [number, number, number, number][] = [
        [0.05, 0.034, 0.052, 1.5],
        [0.062, 0.016, 0.066, 1.75],
        [0.064, -0.01, 0.072, 1.9],
        [0.058, -0.03, 0.076, 2.15],
        [0.04, -0.044, 0.074, 2.4],
        [0.016, -0.054, 0.072, 2.7],
        [-0.012, -0.056, 0.058, 2.9],
      ];
      ridge(k, crestPts, 0.022, DARK);
      crestPts.forEach(([y, z, high, turn], idx) => {
        const flow: V3 = [0, Math.sin(turn), Math.cos(turn)];
        lock(k, { at: [0, y, z], out: flow }, { long: high * 0.72, w: 0.018, flow, lift: 0.12, colour: DARK, tip: DARK_DEEP, ridge: 0.55 });
        both((s) => lock(k, { at: [s * 0.016, y - 0.004, z], out: [s * 0.4, Math.sin(turn), Math.cos(turn)] }, { long: high * (idx % 2 ? 0.65 : 0.52), w: 0.015, flow: [s * 0.25, Math.sin(turn), Math.cos(turn)], lift: 0.22, colour: DARK, tip: FUR_DARK, flat: true }));
      });
    }
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress, mounted: boolean): void {
  const { waist, chest, shoulder, unit, lean = 0 } = m;
  const hem = mounted ? waist.y - 0.045 * unit : waist.y - 0.074 * unit;
  const sides = 24;

  const upperRings = smooth([
    ...(mounted ? [{ at: [0, waist.y - 0.035 * unit, 0] as V3, w: waist.w * 1.16, h: waist.h * 1.16 }] : []),
    { at: [0, waist.y, 0], w: waist.w, h: waist.h },
    { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: 0.052 * unit, h: 0.048 * unit },
  ], mounted ? 6 : 6);

  k.add(sweep(upperRings, { sides, ends: ["open", "open"], square: 2.3 }), dress.tunic);

  // Clean 3D leather-trimmed V-neck collar & pale chest fur tuft sitting flush on the upper tunic.
  const zNeck = chest.h * 1.15 + lean;
  const zTop = lean + 0.056 * unit;
  const collarTop = shoulder.y + 0.02 * unit;
  const collarBot = chest.y + 0.006 * unit;
  k.add(sheet([
    [[-0.035 * unit, collarTop, zTop], [0, collarBot + 0.004, zNeck + 0.004], [0.035 * unit, collarTop, zTop]],
    [[-0.02 * unit, collarTop + 0.004, zTop - 0.002], [0, collarBot + 0.015, zNeck + 0.002], [0.02 * unit, collarTop + 0.004, zTop - 0.002]],
  ], 0.003), PALE);
  both((s) => {
    k.add(sweep([
      { at: [0, collarBot, zNeck + 0.005], w: 0.0065, h: 0.0055 },
      { at: [s * 0.035 * unit, collarTop + 0.002, zTop + 0.002], w: 0.0065, h: 0.0055 },
      { at: [s * 0.04 * unit, collarTop + 0.008, lean - 0.032 * unit], w: 0.006, h: 0.005 },
      { at: [0, collarTop + 0.006, lean - 0.044 * unit], w: 0.006, h: 0.005 },
    ], { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), 0x7a5232);
  });

  if (!mounted) {
    const torn = 0.02 * unit;
    const g = sweep(smooth([
      { at: [0, hem, 0], w: waist.w * 1.4, h: waist.h * 1.45 },
      { at: [0, hem + 0.015 * unit, 0], w: waist.w * 1.37, h: waist.h * 1.41 },
      { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.2, h: waist.h * 1.22 },
      { at: [0, waist.y - 0.01 * unit, 0], w: waist.w, h: waist.h },
    ], 6), { sides, ends: ["open", "open"], square: 2.3 });
    const gp = g.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < gp.count; i++) {
      const [x, y, z] = [gp.getX(i), gp.getY(i), gp.getZ(i)];
      const a = Math.atan2(z, x);
      const t = Math.min(1, Math.max(0, (waist.y - 0.01 * unit - y) / (waist.y - hem)));
      const f = 1 + t * 0.08 * (Math.cos(a * 7) - 0.3);
      const jag = y < hem + 0.008 ? (i % sides % 2 ? torn : -torn * 0.25) : 0;
      gp.setXYZ(i, x * f, y + jag, z * f);
    }
    g.computeVertexNormals();
    const skirtPaint: Paint = (x, y, z) => {
      if (y < hem + 0.016 * unit + torn * 0.5) return 0x7a5232;
      const a = Math.atan2(z, x);
      return Math.cos(a * 7) < -0.4 ? shade(dress.tunic, 0.85) : dress.tunic;
    };
    skirtHalves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(m), () => k.add(half, skirtPaint, { crisp: true })));
  }

  // Belt with bronze studs, bone-and-bronze buckle, hanging leather strap, hip pouch and back bone-trophy.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(lathe([[0.99, -0.014 * unit], [1.06, -0.011 * unit], [1.06, 0.011 * unit], [0.99, 0.014 * unit]], 22, { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: waist.y, s });
  if (!mounted) {
    const front = waist.h * 1.13;
    for (let i = 0; i < 14; i++) {
      const a = ((i + 0.5) / 14) * Math.PI * 2;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      if (d > 0.82 && Math.abs(c) < 0.34) continue;
      k.add(shape.gem(0.0042 * unit), GOLD, { x: c * f * s[0] * 1.065, y: waist.y, z: d * f * s[2] * 1.065, shine: 0.55 });
    }
    k.add(plate([[-0.019, -0.016], [0.019, -0.016], [0.022, 0], [0.019, 0.016], [-0.019, 0.016], [-0.022, 0]], 0.008), PALE, { y: waist.y, z: front, s: unit });
    k.add(shape.box(0.02, 0.014, 0.009), 0xa8743a, { y: waist.y, z: front + 0.002, s: unit, shine: 0.55 });
    k.add(sheet([
      [[0.022, waist.y + 0.004, front - 0.002], [0.035, waist.y + 0.004, front - 0.004]],
      [[0.025, waist.y - 0.026, front + 0.004], [0.038, waist.y - 0.025, front + 0.001]],
      [[0.026, waist.y - 0.052, front + 0.012], [0.035, waist.y - 0.048, front + 0.009]],
    ], 0.0035), shade(dress.belt, 1.15));
    k.group({ x: -waist.w * 0.86, y: waist.y - 0.024, z: waist.h * 0.82, ry: -0.75 }, () => {
      k.add(sweep([{ at: [0, -0.022, 0], w: 0.018, h: 0.011 }, { at: [0, -0.004, 0], w: 0.021, h: 0.014 }, { at: [0, 0.016, 0], w: 0.016, h: 0.009 }], { sides: 8, square: 3, ends: [0.003, 0.002] }), LEATHER);
      k.add(plate([[-0.018, 0.015], [-0.015, -0.004], [0, -0.011], [0.015, -0.004], [0.018, 0.015]], 0.005), DARK_LEATHER, { z: 0.014 });
      k.add(shape.gem(0.0045), PALE, { y: -0.007, z: 0.018 });
    });
  }

  // Dense shaggy dark hyena mane running down the hunched back (continuous ridge core + layered fur locks).
  const [sy, sz] = [shoulder.y, -chest.h + 0.03];
  const spine: readonly [number, number, number, number][] = [
    [sy + 0.052, 0.02, 0.062, 2.2],
    [sy + 0.034, -0.012, 0.076, 2.3],
    [sy + 0.01, sz + 0.008, 0.086, 2.6],
    [chest.y + 0.022, sz, 0.086, 2.95],
    [chest.y, sz, 0.082, 3.1],
    [chest.y - 0.028, sz + 0.004, 0.076, 3.3],
    [waist.y + 0.016, sz + 0.012, 0.034, 3.5],
  ];
  ridge(k, spine, 0.026, DARK);
  spine.forEach(([y, z, high, turn], idx) => {
    const flow: V3 = [0, Math.sin(turn), Math.cos(turn)];
    lock(k, { at: [0, y, z], out: [0, 0.15, -1] }, { long: high * 0.78, w: 0.022, flow, lift: 0.12, colour: DARK, tip: DARK_DEEP, ridge: 0.6 });
    both((side) => {
      lock(k, { at: [side * 0.02, y - 0.002, z + 0.005], out: [side * 0.45, 0.12, -0.88] }, { long: high * (idx % 2 ? 0.74 : 0.64), w: 0.018, flow: [side * 0.3, Math.sin(turn), Math.cos(turn)], lift: 0.2, colour: DARK, tip: FUR_DARK, flat: true });
      if (idx >= 1 && idx <= 4) {
        lock(k, { at: [side * 0.031, y + 0.004, z + 0.01], out: [side * 0.5, 0.12, -0.85] }, { long: 0.044, w: 0.015, flow: [side * 0.22, -0.9, -0.35], lift: 0.16, colour: DARK, tip: FUR_DARK, flat: true });
      }
    });
  });
}

/** Clawed dark paw-hand wrapped around the grip. */
function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.028 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.76, 8, 6), DARK, { x: c * 0.28, z: d * 0.28, s: [1, 1.04, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.42, 0.82, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) };
      });
      k.add(sweep(pts, { sides: 5, ends: ["open", w * 0.3], side: [0, 1, 0] }), DARK);
      const tipE = wrist + b;
      const tipEnd: V3 = [Math.cos(tipE) * (r + 0.1), y + rise, Math.sin(tipE) * (r + 0.1)];
      k.add(sweep([{ at: pts[3]!.at, w: w * 0.45 }, { at: tipEnd, w: 0.04 }], { sides: 4, ends: ["open", 0.03], side: [0, 1, 0] }), PALE);
    };
    [-0.64, -0.2, 0.24, 0.66].forEach((y, i) => finger(y, 0.68, 3.8 - Math.abs(i - 1.5) * 0.15, 0.84, 0.24));
    finger(0.54, -0.4, -2.05, 0.9, 0.24, 0.14);
  });
}

/** Spotted muscular shin with ankle fur tufts transitioning to dark paw with three clawed toes and heel dewclaw. */
function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  k.add(sweep(smooth([
    { at: [x, y - 0.014 * u, z], w: 0.021 * m.leg },
    { at: mix(ankle, knee, 0.56), w: 0.036 * m.leg },
    { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.033 * m.leg },
  ], 6), { sides: 12, ends: ["open", 0.015 * m.leg] }), (px, py, pz) => (py < y + 0.018 * u ? DARK : spottedCoat(px, py, pz)));

  // Fur tufts around the back/sides of the calf.
  const calf = mix(ankle, knee, 0.55);
  for (let a = 0; a < 5; a++) {
    const ang = Math.PI * 0.6 + (a / 4) * Math.PI * 0.8;
    lock(k, { at: [calf[0] + Math.cos(ang) * 0.026 * m.leg, calf[1], calf[2] + Math.sin(ang) * 0.026 * m.leg], out: [Math.cos(ang), 0.1, Math.sin(ang)] }, { long: 0.026 * u, w: 0.009 * m.leg, flow: [Math.cos(ang) * 0.3, -1, Math.sin(ang) * 0.3], colour: FUR, tip: FUR_DARK, flat: true });
  }

  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.22, s: u }, () => {
    k.add(sweep([
      { at: [0, 0.024, -0.028], w: 0.017 * m.leg, h: 0.018 },
      { at: [0, 0.026, 0.005], w: 0.025 * m.leg, h: 0.022 },
      { at: [0, 0.015, 0.028], w: 0.026 * m.leg, h: 0.014 },
    ], { sides: 8, ends: [0.008, 0.006], square: 2.5 }), DARK);
    k.add(spike(0.006, 0.02, 4), PALE, { y: 0.024, z: -0.038, rx: -Math.PI / 2 + 0.2 });

    for (const [tx, len] of [[-0.023 * m.leg, 0.064], [0, 0.072], [0.023 * m.leg, 0.064]] as const) {
      k.add(sweep([
        { at: [tx * 0.55, 0.015, 0.02], w: 0.009 * m.leg, h: 0.0085 },
        { at: [tx * 0.9, 0.013, 0.044], w: 0.008 * m.leg, h: 0.008 },
        { at: [tx, 0.009, len], w: 0.0068 * m.leg, h: 0.0068 },
      ], { sides: 6, ends: ["open", "open"] }), DARK);
      k.add(sweep([
        { at: [tx, 0.009, len - 0.002], w: 0.0065 * m.leg, h: 0.0072 },
        { at: [tx * 1.04, 0.008, len + 0.016], w: 0.004 * m.leg, h: 0.005 },
        { at: [tx * 1.06, 0.003, len + 0.03], w: 0.0014, h: 0.0016 },
      ], { sides: 5, ends: ["open", 0.0015] }), PALE);
    }
  });
}

function buildExtra(k: Kit, m: Measures): void {
  // Exact same tail & tailEnd pivots as ordinary GNASHERS: line[0] and line[1] of 4-point line.
  const root: V3 = [0, m.hip.y + 0.02, -0.05];
  const middle: V3 = [0, 0.17, -0.095];
  const p2: V3 = [0, 0.115, -0.12];
  const tip: V3 = [0, 0.06, -0.125];
  const upperCurve = smooth([{ at: root, w: 0.025 }, { at: mix(root, middle, 0.5), w: 0.022 }, { at: middle, w: 0.018 }], 5);
  const lowerCurve = smooth([{ at: middle, w: 0.018 }, { at: p2, w: 0.013 }, { at: tip, w: 0.006 }], 6);

  k.part("tail", root, () => {
    k.soft((_x, _y, z) => (root[2] - z) / 0.06 + 0.2, () => {
      k.add(sweep(upperCurve, { sides: 12, ends: ["open", "open"] }), FUR);
    });
    k.part("tailEnd", middle, () => {
      k.soft((_x, y, z) => Math.hypot(y - middle[1], z - middle[2]) / 0.05, () => {
        k.add(sweep(lowerCurve, { sides: 12, ends: ["open", 0.004] }), (_x, y) => (y < 0.13 ? DARK : FUR));
        // Bushy fur tufts flaring along the lower tail.
        for (const [idx, sLen, colour] of [[1, 0.036, FUR], [2, 0.044, DARK], [3, 0.048, DARK], [4, 0.05, DARK_DEEP]] as const) {
          const at = lowerCurve[idx]!.at;
          for (let a = 0; a < 6; a++) {
            const ang = (a / 6) * Math.PI * 2;
            const out: V3 = [Math.cos(ang), 0.15, Math.sin(ang)];
            lock(k, { at, out }, { long: sLen, w: 0.012, flow: [Math.cos(ang) * 0.48, -1, Math.sin(ang) * 0.48 - 0.2], lift: 0.22, colour, tip: DARK_DEEP, flat: true });
          }
        }
      });
    });
  });
}

const links = (colour: number, cell = 0.006, round = 20): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * round)) % 2 ? 0.88 : 1.05);

export const race: Race = {
  ...GNASHERS,
  coat: spottedCoat,
  fine: { sides: 12, rings: 12, relief: 0.025, sleeve: (c) => links(c) },
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
  extra: buildExtra,
  own: { spearmen: BARE_HEAD, bowmen: BARE_HEAD, settlers: { covers: "hair" } },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, GNASHERS, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
