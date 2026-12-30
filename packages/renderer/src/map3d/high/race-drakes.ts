// High-detail Drakes (docs/art/high-detail.md): sculpted horned snout with nostrils, teeth and ribbed cheek frills,
// articulated clawed hands and three-toed feet, folded scale-trimmed tunic with open-frame buckle, dorsal-ridged tail
// with webbed fin, and cambered translucent wings.
import { BufferAttribute, BufferGeometry, type Vector3 } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { BARE_HEAD, inHead, mix, point } from "../figures/body";
import { DRAKES } from "../figures/drakes";
import { byCell } from "../figures/hero-form";
import { tone } from "../figures/pelt";
import { both, CREAM, DARK_LEATHER, type Dress, type EquipmentSet, GOLD, LEATHER, type Measures, type Race, shade, soldier, spike, withLeg, WOOD } from "../figures/soldier";

export const limit = 6500;

const SCALE = 0x45b096;
const SCALE_DARK = 0x2c7c69;
const SCALE_DEEP = 0x215b4e;
const BELLY = 0xcfe0a4;
const BELLY_SHADE = 0xa8bc7c;
const WING = 0xf4ac68;
const WING_EDGE = 0xd86b38;
const HORN = 0xf0e4c4;
const HORN_TIP = 0x9b8662;
const EYE_GOLD = 0xffd23c;
const EYE_CORE = 0xfff3a8;
const PUPIL = 0x18150c;

const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Rich reptilian scale mottling with subtle dorsal/ventral contrast. */
const scaledCoat = (x: number, y: number, z: number, n?: Vector3): number => {
  const patch = Math.sin(x * 74 + 1.7) * Math.sin(y * 66) * Math.sin(z * 78 + 0.9);
  const base = patch > 0.14 ? SCALE_DARK : patch < -0.32 ? shade(SCALE, 1.08) : SCALE;
  return n && n.y < -0.35 ? tone(base, BELLY, Math.min(0.65, (-n.y - 0.35) * 1.1)) : base;
};

/** Translucent wing membrane: golden-peach near the wing bones, warmer russet-orange at the scalloped trailing edge. */
const webbed = (from: V3, reach: number): Paint => (x, y, z) => {
  const t = Math.min(1, Math.hypot(Math.abs(x) - Math.abs(from[0]), y - from[1], z - from[2]) / reach);
  return tone(shade(WING, 1.06), WING_EDGE, t ** 1.15 * 0.85);
};

/** Halves of a closed-loop sweep at +x and -x so skirt folds follow each leg independently. */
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

/** Horn colour fading from pale ivory at the base to weathered dark horn at the tip. */
const hornFade = (from: V3, tip: V3): Paint => {
  const len = Math.hypot(tip[0] - from[0], tip[1] - from[1], tip[2] - from[2]) || 1;
  return (x, y, z) => {
    const t = Math.min(1, Math.max(0, Math.hypot(x - from[0], y - from[1], z - from[2]) / len));
    const ridge = Math.sin(t * 28) * 0.08;
    return tone(HORN, HORN_TIP, Math.min(1, Math.max(0, t * 0.85 + ridge)));
  };
};

function buildHead(k: Kit, m: Measures, covered: "none" | "hair" | "helmet"): void {
  inHead(k, m, () => {
    // Sculpted drake skull with temple hollows and brow contour.
    const cranium = sweep(smooth([
      { at: [0, -0.068, -0.004], w: 0.036, h: 0.037 },
      { at: [0, -0.032, 0.001], w: 0.056, h: 0.056 },
      { at: [0, 0.016, 0], w: 0.061, h: 0.062 },
      { at: [0, 0.046, -0.004], w: 0.05, h: 0.053 },
      { at: [0, 0.06, -0.008], w: 0.03, h: 0.034 },
    ], 8), { sides: covered === "helmet" ? 10 : 14, ends: [0.004, 0.01] });
    const cp = cranium.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      let [x, y, z] = [cp.getX(i), cp.getY(i), cp.getZ(i)];
      if (y > 0.025 && Math.abs(x) < 0.025) y += 0.004; // subtle sagittal ridge
      if (y > -0.01 && y < 0.025 && z > 0.005 && Math.abs(x) > 0.04) x *= 0.92; // temple hollow
      cp.setXYZ(i, x, y, z);
    }
    cranium.computeVertexNormals();
    k.add(cranium, (x, y, z) => {
      if (y < -0.046 && z > 0.005) return tone(BELLY, BELLY_SHADE, Math.min(1, Math.abs(x) * 18));
      return y > 0.036 ? SCALE_DARK : scaledCoat(x, y, z);
    }, { shine: 0.18 });

    // Neck with pale ventral throat scutes when not covered by a helmet.
    if (covered !== "helmet") {
      k.add(sweep(smooth([
        { at: [0, -0.125, -0.012], w: 0.04, h: 0.038 },
        { at: [0, -0.085, -0.008], w: 0.037, h: 0.036 },
        { at: [0, -0.048, -0.004], w: 0.035, h: 0.035 },
      ], 6), { sides: 10, ends: ["open", "open"] }), (_x, y, z) => (z > 0.008 ? (Math.sin(y * 220) > 0 ? BELLY : BELLY_SHADE) : SCALE_DARK), { shine: 0.15 });
    }

    // Upper snout: tapered, sculpted bridge, flaring nostrils.
    const snout = sweep(smooth([
      { at: [0, -0.004, 0.026], w: 0.049, h: 0.034 },
      { at: [0, -0.011, 0.068], w: 0.04, h: 0.025 },
      { at: [0, -0.015, 0.104], w: 0.032, h: 0.02 },
      { at: [0, -0.019, 0.129], w: 0.024, h: 0.015 },
    ], 7), { sides: 12, ends: ["open", 0.007], square: 2.5 });
    k.add(snout, (_x, y, z, n) => (n.y < -0.35 ? BELLY : z > 0.115 && y > -0.012 ? SCALE_DARK : SCALE), { shine: 0.18 });

    // Distinct lower jaw with pale throat/chin scutes and dark inner mouth line.
    k.add(sweep(smooth([
      { at: [0, -0.034, 0.028], w: 0.042, h: 0.018 },
      { at: [0, -0.037, 0.072], w: 0.033, h: 0.015 },
      { at: [0, -0.038, 0.116], w: 0.024, h: 0.012 },
    ], 6), { sides: 10, ends: ["open", 0.006], square: 2.4 }), (_x, y, _z, n) => (n.y > 0.45 ? SCALE_DEEP : y < -0.04 ? BELLY_SHADE : BELLY), { shine: 0.14 });

    // Curved nasal horn with growth ridges.
    const noseFrom: V3 = [0, -0.004, 0.112];
    const noseTip: V3 = [0, 0.034, 0.128];
    k.add(sweep(smooth([
      { at: noseFrom, w: 0.012, h: 0.014 },
      { at: [0, 0.012, 0.122], w: 0.0095, h: 0.011 },
      { at: [0, 0.024, 0.126], w: 0.0055, h: 0.0065 },
      { at: noseTip, w: 0.0018, h: 0.0018 },
    ], 6), { sides: 8, ends: ["open", 0.002] }), hornFade(noseFrom, noseTip), { shine: 0.35 });

    // Subtle canine fangs along the upper lip, plus nostrils and brow crests.
    both((s) => {
      // Nostrils.
      k.add(shape.gem(0.0055), SCALE_DEEP, { x: s * 0.014, y: -0.004, z: 0.12, s: [0.8, 0.7, 1.3] });
      // Subtle canine claw tip peeking over the lower jaw.
      k.add(spike(0.0036, 0.0095, 4), HORN, { x: s * 0.023, y: -0.029, z: 0.106, rx: Math.PI });

      // Eye socket, larger luminous golden eye, vertical slit pupil, and sculpted supraorbital brow ridge.
      k.add(shape.ball(0.017, 8), SCALE_DEEP, { x: s * 0.041, y: 0.007, z: 0.044, s: [0.8, 1.05, 0.9] });
      k.add(shape.ball(0.0145, 9), EYE_GOLD, { x: s * 0.046, y: 0.007, z: 0.047, s: [0.78, 1.12, 0.85], glow: true });
      k.add(shape.gem(0.0072), EYE_CORE, { x: s * 0.049, y: 0.008, z: 0.052, s: [0.65, 1.25, 0.55], glow: true });
      k.add(shape.gem(0.0085), PUPIL, { x: s * 0.051, y: 0.007, z: 0.0555, s: [0.5, 1.65, 0.55] });

      // Heavy brow ridge sweeping into the cheek.
      k.add(sweep(smooth([
        { at: [s * 0.024, 0.012, 0.068], w: 0.006, h: 0.006 },
        { at: [s * 0.047, 0.024, 0.05], w: 0.0075, h: 0.0065 },
        { at: [s * 0.057, 0.02, 0.024], w: 0.0065, h: 0.006 },
      ], 6), { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), SCALE_DARK, { shine: 0.2 });

      // Swept-back main horns with subtle segmentation rings.
      const hFrom: V3 = [s * 0.034, 0.04, -0.012];
      const hTip: V3 = [s * 0.066, 0.13, -0.13];
      const hRings = smooth([
        { at: hFrom, w: 0.0175, h: 0.0175 },
        { at: [s * 0.046, 0.058, -0.042], w: 0.015, h: 0.0145 },
        { at: [s * 0.056, 0.078, -0.072], w: 0.0125, h: 0.012 },
        { at: [s * 0.062, 0.104, -0.102], w: 0.0085, h: 0.0085 },
        { at: hTip, w: 0.002, h: 0.002 },
      ], 10).map((r, idx) => (idx > 0 && idx < 9 ? { ...r, w: r.w * (idx % 2 ? 1.07 : 0.94), h: r.h! * (idx % 2 ? 1.07 : 0.94) } : r));
      k.add(sweep(hRings, { sides: 8, ends: ["open", 0.002], side: [1, 0, 0] }), hornFade(hFrom, hTip), { shine: 0.35, crisp: true });
      // Horn collar scales at root.
      k.add(sweep([{ at: [s * 0.032, 0.036, -0.006], w: 0.02 }, { at: [s * 0.038, 0.045, -0.02], w: 0.018 }], { sides: 7, ends: ["open", "open"], side: [1, 0, 0] }), SCALE_DARK);

      // Ribbed cheek frill: scalloped membrane with 3 bony spines radiating through it.
      const root: V3 = [s * 0.05, -0.014, 0];
      const basePts: V3[] = [
        [s * 0.048, 0.024, -0.01],
        [s * 0.05, 0.012, -0.004],
        [s * 0.05, 0.0, -0.001],
        root,
        [s * 0.05, -0.034, 0.002],
        [s * 0.046, -0.054, 0.004],
      ];
      const edgePts: V3[] = [
        [s * 0.098, 0.06, -0.062],
        [s * 0.084, 0.026, -0.042],
        [s * 0.114, 0.004, -0.068],
        [s * 0.084, -0.02, -0.04],
        [s * 0.104, -0.046, -0.054],
        [s * 0.088, -0.072, -0.046],
      ];
      const midPts = basePts.map((b, i) => mix(b, edgePts[i]!, 0.52));
      k.add(sheet([basePts, midPts, edgePts], 0.0035), webbed(root, 0.085), { thin: 0.35 });
      for (const idx of [0, 2, 4]) {
        k.add(sweep([
          { at: basePts[idx]!, w: 0.0055 },
          { at: midPts[idx]!, w: 0.004 },
          { at: edgePts[idx]!, w: 0.002 },
        ], { sides: 4, ends: ["open", 0.002], side: [0, 1, 0] }), SCALE_DARK);
      }
    });

    // Dorsal crest spines down the crown/neck when uncovered.
    if (covered === "none") {
      for (const [y, z, len, rx] of [
        [0.054, -0.022, 0.024, -1.05],
        [0.024, -0.048, 0.028, -1.25],
        [-0.012, -0.052, 0.024, -1.4],
        [-0.05, -0.044, 0.02, -1.5],
      ] as const) {
        k.add(point([0, y, z + 0.008], [0, y + 0.004, z - len * 0.45], [0, y + Math.cos(rx) * 0.01, z - len], 0.0065, { flat: 0.5, sides: 4, side: [1, 0, 0] }), HORN, { shine: 0.25 });
      }
    }
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress, mounted: boolean): void {
  const { waist, chest, shoulder, unit, lean = 0 } = m;
  const hem = mounted ? waist.y - 0.045 * unit : waist.y - 0.076 * unit;
  const sides = 22;
  const upperRings = smooth([
    ...(mounted ? [{ at: [0, waist.y - 0.035 * unit, 0] as V3, w: waist.w * 1.16, h: waist.h * 1.16 }] : []),
    { at: [0, waist.y, 0], w: waist.w, h: waist.h },
    { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: 0.044 * unit, h: 0.04 * unit },
  ], mounted ? 7 : 6);

  k.add(sweep(upperRings, { sides, ends: ["open", "open"], square: 2.3 }), dress.tunic);

  // Clean 3D V-neck gold collar trim and pale belly-scute chest inset sitting flush on the upper tunic.
  const zNeck = chest.h * 1.16 + lean;
  const zTop = lean + 0.048 * unit;
  const collarTop = shoulder.y + 0.022 * unit;
  const collarBot = chest.y + 0.008 * unit;
  k.add(sheet([
    [[-0.036 * unit, collarTop, zTop], [0, collarBot + 0.004, zNeck + 0.002], [0.036 * unit, collarTop, zTop]],
    [[-0.022 * unit, collarTop + 0.003, zTop - 0.002], [0, collarBot + 0.014, zNeck + 0.001], [0.022 * unit, collarTop + 0.003, zTop - 0.002]],
  ], 0.003), (_x, y) => (Math.sin(y * 240) > 0 ? BELLY : BELLY_SHADE));
  both((s) => {
    k.add(sweep([
      { at: [0, collarBot, zNeck + 0.004], w: 0.006, h: 0.005 },
      { at: [s * 0.036 * unit, collarTop + 0.002, zTop + 0.002], w: 0.006, h: 0.005 },
      { at: [s * 0.038 * unit, collarTop + 0.008, lean - 0.026 * unit], w: 0.0055, h: 0.005 },
      { at: [0, collarTop + 0.006, lean - 0.036 * unit], w: 0.0055, h: 0.005 },
    ], { sides: 6, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.65 });
  });

  if (!mounted) {
    const torn = 0.014 * unit;
    const g = sweep(smooth([
      { at: [0, hem, 0], w: waist.w * 1.4, h: waist.h * 1.45 },
      { at: [0, hem + 0.014 * unit, 0], w: waist.w * 1.37, h: waist.h * 1.41 },
      { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.2, h: waist.h * 1.22 },
      { at: [0, waist.y - 0.01 * unit, 0], w: waist.w, h: waist.h },
    ], 6), { sides, ends: ["open", "open"], square: 2.3 });
    const gp = g.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < gp.count; i++) {
      const [x, y, z] = [gp.getX(i), gp.getY(i), gp.getZ(i)];
      const a = Math.atan2(z, x);
      const t = Math.min(1, Math.max(0, (waist.y - 0.01 * unit - y) / (waist.y - hem)));
      const f = 1 + t * 0.08 * (Math.cos(a * 7) - 0.3);
      const jag = y < hem + 0.006 ? (i % sides % 2 ? torn : -torn * 0.2) : 0;
      gp.setXYZ(i, x * f, y + jag, z * f);
    }
    g.computeVertexNormals();
    const skirtPaint: Paint = (x, y, z) => {
      if (y < hem + 0.016 * unit + torn * 0.5) return GOLD;
      const a = Math.atan2(z, x);
      return Math.cos(a * 7) < -0.4 ? shade(dress.tunic, 0.86) : dress.tunic;
    };
    skirtHalves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(m), () => k.add(half, skirtPaint, { crisp: true })));
  }

  // Bevelled belt, brass studs, open-frame gold buckle, hanging belt strap and scaled hip pouch.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(lathe([[0.99, -0.014 * unit], [1.06, -0.011 * unit], [1.06, 0.011 * unit], [0.99, 0.014 * unit]], 20, { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: waist.y, s });
  if (!mounted) {
    const front = waist.h * 1.13;
    for (let i = 0; i < 14; i++) {
      const a = ((i + 0.5) / 14) * Math.PI * 2;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      if (d > 0.8 && Math.abs(c) < 0.35) continue;
      k.add(shape.gem(0.0042 * unit), GOLD, { x: c * f * s[0] * 1.065, y: waist.y, z: d * f * s[2] * 1.065, shine: 0.8 });
    }
    for (const [w, h, x, y] of [[0.036, 0.006, 0, 0.015], [0.036, 0.006, 0, -0.015], [0.006, 0.03, 0.015, 0], [0.006, 0.03, -0.015, 0], [0.018, 0.004, 0.006, 0]] as const) {
      k.add(shape.box(w * unit, h * unit, 0.007 * unit), GOLD, { x: x * unit, y: waist.y + y * unit, z: front, shine: 0.78 });
    }
    k.add(sheet([
      [[0.022, waist.y + 0.004, front - 0.002], [0.035, waist.y + 0.004, front - 0.004]],
      [[0.025, waist.y - 0.026, front + 0.004], [0.038, waist.y - 0.025, front + 0.001]],
      [[0.027, waist.y - 0.052, front + 0.012], [0.036, waist.y - 0.048, front + 0.009]],
    ], 0.0035), shade(dress.belt, 1.15));
    k.group({ x: -waist.w * 0.86, y: waist.y - 0.024, z: waist.h * 0.82, ry: -0.75 }, () => {
      k.add(sweep([{ at: [0, -0.022, 0], w: 0.018, h: 0.011 }, { at: [0, -0.004, 0], w: 0.021, h: 0.014 }, { at: [0, 0.016, 0], w: 0.016, h: 0.009 }], { sides: 8, square: 3, ends: [0.003, 0.002] }), LEATHER);
      k.add(plate([[-0.018, 0.015], [-0.015, -0.004], [0, -0.011], [0.015, -0.004], [0.018, 0.015]], 0.005), DARK_LEATHER, { z: 0.014 });
      k.add(shape.gem(0.0048), GOLD, { y: -0.006, z: 0.019, shine: 0.75 });
    });
  }
}

/** Articulated reptilian clawed hand closed around the weapon/shield grip. */
function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.028 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(shape.ball(0.76, 8), shade(SCALE, 0.88), { x: c * 0.28, z: d * 0.28, s: [1, 1.04, 1], shine: 0.16 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.42, 0.82, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.22) };
      });
      k.add(sweep(pts, { sides: 5, ends: ["open", w * 0.3], side: [0, 1, 0] }), SCALE_DARK);
      const tipE = wrist + b;
      const tipEnd: V3 = [Math.cos(tipE) * (r + 0.1), y + rise, Math.sin(tipE) * (r + 0.1)];
      k.add(sweep([{ at: pts[3]!.at, w: w * 0.42 }, { at: tipEnd, w: 0.04 }], { sides: 4, ends: ["open", 0.03], side: [0, 1, 0] }), HORN_TIP);
    };
    [-0.64, -0.2, 0.24, 0.66].forEach((y, i) => finger(y, 0.68, 3.8 - Math.abs(i - 1.5) * 0.15, 0.84, 0.24));
    finger(0.54, -0.4, -2.05, 0.9, 0.24, 0.14);
  });
}

/** Muscular scaly shin, ankle spur, and three articulated splayed clawed toes. */
function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  k.add(sweep(smooth([
    { at: [x, y - 0.014 * u, z], w: 0.022 * m.leg, h: 0.022 * m.leg },
    { at: mix(ankle, knee, 0.56), w: 0.036 * m.leg, h: 0.038 * m.leg },
    { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.033 * m.leg, h: 0.034 * m.leg },
  ], 5), { sides: 10, ends: ["open", 0.015 * m.leg] }), scaledCoat, { shine: 0.16 });

  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.22, s: u }, () => {
    // Instep & ankle pad + heel spur.
    k.add(sweep([
      { at: [0, 0.024, -0.028], w: 0.018 * m.leg, h: 0.018 },
      { at: [0, 0.026, 0.005], w: 0.026 * m.leg, h: 0.022 },
      { at: [0, 0.016, 0.03], w: 0.028 * m.leg, h: 0.014 },
    ], { sides: 8, ends: [0.008, 0.006], square: 2.5 }), SCALE_DARK, { shine: 0.16 });
    k.add(spike(0.007, 0.024, 4), HORN, { y: 0.024, z: -0.04, rx: -Math.PI / 2 + 0.2 });

    // Three articulated reptilian toes ending in curved horn claws.
    for (const [tx, len] of [[-0.025 * m.leg, 0.068], [0, 0.076], [0.025 * m.leg, 0.068]] as const) {
      k.add(sweep([
        { at: [tx * 0.55, 0.016, 0.022], w: 0.0095 * m.leg, h: 0.009 },
        { at: [tx * 0.9, 0.014, 0.046], w: 0.0085 * m.leg, h: 0.0085 },
        { at: [tx, 0.01, len], w: 0.0072 * m.leg, h: 0.0072 },
      ], { sides: 6, ends: ["open", "open"] }), SCALE);
      k.add(sweep([
        { at: [tx, 0.01, len - 0.002], w: 0.007 * m.leg, h: 0.008 },
        { at: [tx * 1.04, 0.009, len + 0.018], w: 0.0045 * m.leg, h: 0.0055 },
        { at: [tx * 1.06, 0.003, len + 0.034], w: 0.0014, h: 0.0016 },
      ], { sides: 5, ends: ["open", 0.0015] }), (_px, _py, pz) => (pz > len + 0.014 ? HORN_TIP : HORN), { shine: 0.3 });
    }
  });
}

function buildExtra(k: Kit, m: Measures, _dress: Dress, twist: number): void {
  const u = m.unit;
  // Tail with exact same root & middle pivots as ordinary DRAKES.
  const line: V3[] = [
    [0, m.hip.y + 0.012, -0.036],
    [0, 0.17 * u, -0.1],
    [0, 0.125 * u, -0.17],
    [0.012, 0.12 * u, -0.235],
    [0.02, 0.15 * u, -0.3],
    [0.022, 0.196 * u, -0.34],
  ];
  const root = line[0]!;
  const middle = line[2]!;
  const baseCurve = smooth(line.slice(0, 3).map((at) => ({ at, w: 0.02 })), 5);
  const endCurve = smooth(line.slice(2).map((at) => ({ at, w: 0.01 })), 6);
  const tailRadius = (t: number): number => 0.044 * u * (1 - t ** 1.15 * 0.92);
  const tailPaint: Paint = (_x, _y, z, n) => (z < -0.31 ? WING : n.y < -0.45 ? BELLY : SCALE);

  k.part("tail", root, () => {
    k.soft((_x, _y, z) => (root[2] - z) / 0.06 + 0.2, () => {
      k.add(sweep(baseCurve.map((r, i) => ({ at: r.at, w: tailRadius((i / 4) * 0.4) })), { sides: 10, ends: ["open", "open"] }), tailPaint, { shine: 0.16 });
      for (const t of [0.35, 0.72]) {
        const idx = Math.round(t * 4);
        const at = baseCurve[idx]!.at;
        k.add(point([at[0], at[1] + 0.014 * u, at[2]], [at[0], at[1] + 0.032 * u, at[2] - 0.012], [at[0], at[1] + 0.036 * u, at[2] - 0.026], 0.006, { flat: 0.4, sides: 4, side: [1, 0, 0] }), (_x, y) => (y > at[1] + 0.028 * u ? HORN_TIP : SCALE_DARK));
      }
    });
    k.part("tailEnd", middle, () => {
      k.soft((_x, y, z) => Math.hypot(y - middle[1], z - middle[2]) / 0.05, () => {
        k.add(sweep(endCurve.map((r, i) => ({ at: r.at, w: tailRadius(0.4 + (i / 5) * 0.6) })), { sides: 10, ends: ["open", 0.004] }), tailPaint, { shine: 0.16 });
        for (const [idx, h] of [[1, 0.02], [2, 0.018], [3, 0.015]] as const) {
          const at = endCurve[idx]!.at;
          k.add(point([at[0], at[1] + 0.008 * u, at[2]], [at[0], at[1] + h, at[2] - 0.01], [at[0], at[1] + h * 1.15, at[2] - 0.022], 0.0048, { flat: 0.4, sides: 4, side: [1, 0, 0] }), (_x, y) => (y > at[1] + h * 0.85 ? HORN_TIP : SCALE_DARK));
        }
        // Webbed dragon tail-fin along the tip.
        const tipA = endCurve[2]!.at;
        const tipB = endCurve[4]!.at;
        const tipC = endCurve[5]!.at;
        k.add(sheet([
          [tipA, tipB, tipC],
          [[tipA[0], tipA[1] + 0.024, tipA[2] + 0.004], [tipB[0], tipB[1] + 0.036, tipB[2] + 0.006], [tipC[0], tipC[1] + 0.026, tipC[2] - 0.014]],
          [[tipB[0], tipB[1] - 0.014, tipB[2] + 0.004], [tipC[0], tipC[1] - 0.008, tipC[2] - 0.01], [tipC[0], tipC[1] - 0.018, tipC[2] - 0.018]],
        ], 0.003), byCell(2, (r) => (r === 1 ? WING_EDGE : WING)), { thin: 0.35 });
      });
    });
  });

  // Wings with exact same root (`wingR`/`wingL`) and wrist (`tipR`/`tipL`) pivots as ordinary DRAKES.
  k.group({ ry: twist * 0.7 }, () => both((s) => {
    const at = (x: number, y: number, z: number): V3 => [s * x, m.shoulder.y + y, z];
    const wRoot = at(0.038, -0.012, -0.05);
    const wElbow = at(0.125, 0.085, -0.125);
    const wWrist = at(0.185, 0.215, -0.105);
    const tips: readonly [V3, V3, V3] = [at(0.35, 0.228, -0.152), at(0.328, 0.042, -0.194), at(0.205, -0.078, -0.196)];
    const foot = at(0.03, -0.12, -0.075);

    k.part(s > 0 ? "wingL" : "wingR", wRoot, () => {
      // Muscled wing arm.
      const armCurve = smooth([
        { at: wRoot, w: 0.023, h: 0.02 },
        { at: mix(wRoot, wElbow, 0.45), w: 0.0185, h: 0.017 },
        { at: wElbow, w: 0.0145, h: 0.014 },
        { at: mix(wElbow, wWrist, 0.5), w: 0.013, h: 0.012 },
        { at: wWrist, w: 0.0125, h: 0.012 },
      ], 8);
      k.add(sweep(armCurve, { sides: 8, ends: ["open", 0.007], side: [0, 0, 1] }), scaledCoat, { shine: 0.16 });
      // Subtle elbow spur.
      k.add(point(wElbow, [wElbow[0] + s * 0.006, wElbow[1] - 0.004, wElbow[2] - 0.012], [wElbow[0] + s * 0.008, wElbow[1] - 0.008, wElbow[2] - 0.022], 0.005, { sides: 4, side: [1, 0, 0] }), HORN_TIP);

      // Cambered inner wing membrane (4x3 grid so it curves gracefully with scalloped bottom edge).
      const leading = [wWrist, mix(wWrist, wElbow, 0.5), wElbow, mix(wElbow, wRoot, 0.55), wRoot];
      const trailing: V3[] = [
        tips[2],
        at(0.155, -0.012, -0.172),
        at(0.118, -0.056, -0.145),
        at(0.072, -0.088, -0.112),
        foot,
      ];
      const innerRows: V3[][] = [0, 0.35, 0.72, 1].map((t) =>
        leading.map((lead, i) => {
          const p = lerp(lead, trailing[i]!, t);
          // Slight camber puff backward (-z) in the middle of the membrane.
          return [p[0], p[1], p[2] - Math.sin(t * Math.PI) * 0.014];
        }),
      );
      k.soft((x) => (Math.abs(x) - 0.03) / 0.09, () => {
        k.add(sheet(innerRows, 0.0035), webbed(wElbow, 0.21), { thin: 0.38 });
      });

      k.part(s > 0 ? "tipL" : "tipR", wWrist, () => {
        // Outer wing membrane: subdivided radially and circumferentially with scalloped arcs between fingers.
        const cut = (a: V3, b: V3): V3 => {
          const mPt = mix(a, b, 0.5);
          return mix(mPt, wWrist, 0.26);
        };
        const outerEdge: V3[] = [
          tips[0],
          mix(tips[0], cut(tips[0], tips[1]), 0.52),
          cut(tips[0], tips[1]),
          mix(cut(tips[0], tips[1]), tips[1], 0.48),
          tips[1],
          mix(tips[1], cut(tips[1], tips[2]), 0.52),
          cut(tips[1], tips[2]),
          mix(cut(tips[1], tips[2]), tips[2], 0.48),
          tips[2],
        ];
        const outerRows: V3[][] = [0.02, 0.38, 0.72, 1].map((t) =>
          outerEdge.map((e, idx) => {
            const p = lerp(wWrist, e, t);
            const arch = idx % 4 === 0 ? Math.sin(t * Math.PI) * 0.01 : Math.sin(t * Math.PI) * 0.012;
            const lift = idx % 4 === 0 ? Math.sin(t * Math.PI) * 0.012 : 0;
            return [p[0], p[1] + lift, p[2] + (idx % 4 === 0 ? arch * 0.8 : -arch)];
          }),
        );
        k.add(sheet(outerRows, 0.0035), webbed(wWrist, 0.3), { thin: 0.38 });

        // Curved, tapered finger spars matching the membrane leading edge.
        for (const tip of tips) {
          const midFinger = lerp(wWrist, tip, 0.5);
          const bowed: V3 = [midFinger[0], midFinger[1] + 0.012, midFinger[2] + 0.008];
          k.add(sweep(smooth([
            { at: wWrist, w: 0.0095 },
            { at: bowed, w: 0.0065 },
            { at: tip, w: 0.0025 },
          ], 5), { sides: 5, ends: ["open", 0.002], side: [0, 0, 1] }), SCALE_DARK, { shine: 0.16 });
        }

        // Curved wrist thumb claw with scaly sheath.
        k.add(sweep([{ at: [wWrist[0], wWrist[1], wWrist[2]], w: 0.011 }, { at: [wWrist[0] + s * 0.005, wWrist[1] + 0.022, wWrist[2] + 0.004], w: 0.009 }], { sides: 6, ends: ["open", "open"] }), SCALE_DARK);
        k.add(point([wWrist[0] + s * 0.005, wWrist[1] + 0.02, wWrist[2] + 0.004], [wWrist[0] + s * 0.01, wWrist[1] + 0.044, wWrist[2] + 0.012], [wWrist[0] + s * 0.018, wWrist[1] + 0.062, wWrist[2] + 0.022], 0.008, { sides: 5, side: [1, 0, 0] }), HORN, { shine: 0.3 });
      });
    });
  }));
}

export const race: Race = {
  ...DRAKES,
  coat: scaledCoat,
  fine: {
    sides: 12,
    rings: 12,
    relief: 0.025,
    sleeve: (c) => (x, y, z) => shade(c, (Math.floor(y / 0.008) + Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * 18)) % 2 ? 0.88 : 1.05),
  },
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
  extra: buildExtra,
  own: {
    spearmen: BARE_HEAD,
    bowmen: {
      ...BARE_HEAD,
      chest(k, { m }) {
        k.group({ x: -m.waist.w * 1.25, y: m.waist.y - 0.016, z: 0.004, rx: -0.5, rz: 0.12, s: m.unit * 0.85 }, () => {
          k.add(lathe([[0.024, -0.095], [0.034, 0.07]], 10), LEATHER);
          k.add(lathe([[0.037, 0.054], [0.037, 0.074]], 10, { ends: ["open", 0] }), DARK_LEATHER);
          for (const [x, z, colour] of [[-0.014, 0.006, 0xc8402f], [0.012, -0.006, CREAM]] as const) {
            k.add(shape.box(0.005, 0.05, 0.005), WOOD, { x, y: 0.09, z })
              .add(plate([[-0.013, -0.022], [0.013, -0.022], [0.013, 0.016], [0, 0.026], [-0.013, 0.016]], 0.005), colour, { x, y: 0.126, z, ry: 0.5 });
          }
        });
      },
    },
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, DRAKES, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
