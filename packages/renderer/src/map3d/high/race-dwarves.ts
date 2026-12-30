// High-detail Dwarves (docs/art/high-detail.md): broad sculpted face with bulbous nose and bushy brows, multi-lock
// combed beard with twin gold-ringed braids and sweeping moustache, steel-trimmed folded tunic with open-frame buckle
// and hip pouch, articulated stout hands, and strapped heavy boots with steel cuffs and toe caps.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { inHead, rosy } from "../figures/body";
import { DWARVES } from "../figures/dwarves";
import { byCell, combed, gaze } from "../figures/hero-form";
import { both, DARK_LEATHER, DARK_STEEL, type Dress, type EquipmentSet, GOLD, LEATHER, type Measures, type Race, shade, soldier, withLeg } from "../figures/soldier";

export const limit = 6500;

const SKIN = 0xdd9c74;
const BEARD = 0xc4672a;
const BEARD_LIGHT = shade(BEARD, 1.18);
const BEARD_DARK = shade(BEARD, 0.78);
const SOLE = 0x3a2a20;

const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

/** Splits a closed-loop skirt sweep into +x and -x halves so folds follow each leg. */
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
    // Broad sculpted dwarven cranium with wide jaw.
    k.add(sweep(smooth([
      { at: [0, -0.082, 0.016], w: 0.029, h: 0.022 },
      { at: [0, -0.062, 0.01], w: 0.056, h: 0.046 },
      { at: [0, -0.024, 0.004], w: 0.066, h: 0.062 },
      { at: [0, 0.02, 0], w: 0.069, h: 0.066 },
      { at: [0, 0.056, -0.004], w: 0.054, h: 0.054 },
    ], 7), { sides: covered === "helmet" ? 10 : 14, ends: [0.006, 0.014] }), rosy(SKIN));

    // Great bulbous dwarven nose with nostril wings.
    k.add(sweep(smooth([
      { at: [0, 0.008, 0.062], w: 0.009, h: 0.008 },
      { at: [0, -0.008, 0.072], w: 0.015, h: 0.014 },
      { at: [0, -0.018, 0.076], w: 0.019, h: 0.016 },
      { at: [0, -0.026, 0.068], w: 0.012, h: 0.01 },
    ], 5), { sides: 8, ends: ["open", 0.004] }), shade(SKIN, 0.93));
    both((s) => k.add(new SphereGeometry(0.0085, 6, 5), shade(SKIN, 0.9), { x: s * 0.013, y: -0.018, z: 0.067 }));

    // Expressive eyes, bushy copper brows, rounded ears, and sculpted beard locks & braids.
    const lock = (x: number, w: number, end: number, out: number, sides = 10): void => {
      const rings = smooth([
        { at: [x * 0.72, -0.026, 0.044 - Math.abs(x) * 0.42], w: w * 0.84, h: 0.02 },
        { at: [x, -0.064, 0.064 - Math.abs(x) * 0.4], w, h: 0.029 },
        { at: [x * 0.95, (-0.064 + end) / 2, 0.078 + out - Math.abs(x) * 0.3], w: w * 0.88, h: 0.028 },
        { at: [x * 0.8, end, 0.068 + out - Math.abs(x) * 0.2], w: w * 0.28, h: 0.01 },
      ], 6);
      k.add(combed(sweep(rings, { sides, ends: ["open", 0.01] }), sides, 6, 0.14, 0), byCell(sides, (j, i) => {
        if (j >= 4) return BEARD_LIGHT;
        return i % 2 ? BEARD_DARK : BEARD;
      }));
    };
    lock(0, 0.034, -0.194, 0.005, 12);

    both((s) => {
      lock(s * 0.038, 0.028, -0.156, 0.002, 10);
      lock(s * 0.062, 0.022, -0.114, -0.005, 8);

      // Fierce narrower eyes under sculpted upper eyelids.
      gaze(k, s, [0.028, 0.002, 0.059], 0.0108, 0x4a3020, { tall: 0.85, turn: 0.22 });
      k.add(sweep([
        { at: [s * 0.017, 0.008, 0.062], w: 0.0042, h: 0.0045 },
        { at: [s * 0.028, 0.011, 0.064], w: 0.0048, h: 0.005 },
        { at: [s * 0.04, 0.007, 0.059], w: 0.004, h: 0.0045 },
      ], { sides: 5, ends: [0.002, 0.002], side: [0, 1, 0] }), shade(SKIN, 0.9));

      // Stern bushy copper eyebrows angled inward toward the nose bridge.
      if (covered !== "helmet") {
        k.add(sweep(smooth([
          { at: [s * 0.008, 0.014, 0.068], w: 0.0075, h: 0.0065 },
          { at: [s * 0.031, 0.022, 0.063], w: 0.0095, h: 0.0075 },
          { at: [s * 0.054, 0.016, 0.046], w: 0.005, h: 0.005 },
        ], 5), { sides: 6, ends: [0.003, 0.003], side: [0, 1, 0] }), BEARD);
      }

      // Sweeping handlebar moustache.
      k.add(sweep(smooth([
        { at: [s * 0.002, -0.033, 0.077], w: 0.013, h: 0.011 },
        { at: [s * 0.028, -0.042, 0.076], w: 0.015, h: 0.012 },
        { at: [s * 0.054, -0.062, 0.064], w: 0.0095, h: 0.0085 },
        { at: [s * 0.068, -0.088, 0.054], w: 0.0025, h: 0.0025 },
      ], 6), { sides: 7, ends: [0.003, 0.003], side: [0, 1, 0] }), BEARD_LIGHT);

      // Braided beard plaits with gold rings.
      const plait: [number, number][] = [];
      for (let i = 0; i < 4; i++) plait.push([0.008, -0.135 - i * 0.016], [0.0135 - i * 0.001, -0.127 - i * 0.016]);
      k.add(lathe(plait.sort((p, q) => p[1] - q[1]), 7, { ends: [0.004, "open"] }), BEARD_LIGHT, { x: s * 0.042, y: 0.01, z: 0.082, rx: 0.1 });
      k.add(lathe([[0.012, -0.007], [0.013, 0], [0.012, 0.007]], 8), GOLD, { x: s * 0.036, y: -0.194, z: 0.072, shine: 0.8 });

      // Rounded ears when uncovered.
      if (covered === "none") {
        k.add(new SphereGeometry(0.016, 7, 5), SKIN, { x: s * 0.067, y: -0.006, z: -0.003, s: [0.55, 1.15, 0.85] });
      }
    });

    if (covered !== "none") return;
    // Thick combed hair cap down the neck, parted forehead fringe, and a braided nape plait.
    const hairRings = smooth([
      { at: [0, -0.072, -0.03], w: 0.058, h: 0.038 },
      { at: [0, -0.024, -0.022], w: 0.071, h: 0.054 },
      { at: [0, 0.032, -0.01], w: 0.076, h: 0.07 },
      { at: [0, 0.068, -0.004], w: 0.058, h: 0.06 },
      { at: [0, 0.08, -0.004], w: 0.028, h: 0.03 },
    ], 7);
    k.add(combed(sweep(hairRings, { sides: 20, ends: [0.004, 0.008] }), 20, 7, 0.16, 0.009), byCell(20, (j, i) => (j < 5 && i % 4 < 2 ? BEARD : BEARD_LIGHT)));
    both((s) => {
      // Parted brow hair locks & temple sideburns sweeping into the beard.
      k.add(sweep(smooth([
        { at: [s * 0.003, 0.056, 0.052], w: 0.012, h: 0.01 },
        { at: [s * 0.034, 0.05, 0.046], w: 0.014, h: 0.011 },
        { at: [s * 0.062, 0.026, 0.024], w: 0.012, h: 0.011 },
        { at: [s * 0.066, -0.016, 0.016], w: 0.008, h: 0.009 },
      ], 6), { sides: 7, ends: [0.003, 0.004], side: [0, 1, 0] }), BEARD_LIGHT);
    });
    // Woven back hair band across the nape/occiput with gold clasps.
    k.add(sweep(smooth([
      { at: [-0.062, -0.018, -0.016], w: 0.01, h: 0.009 },
      { at: [-0.035, -0.026, -0.05], w: 0.011, h: 0.01 },
      { at: [0, -0.028, -0.059], w: 0.012, h: 0.01 },
      { at: [0.035, -0.026, -0.05], w: 0.011, h: 0.01 },
      { at: [0.062, -0.018, -0.016], w: 0.01, h: 0.009 },
    ], 9), { sides: 7, ends: [0.003, 0.003], side: [0, 1, 0] }), BEARD_DARK);
    k.add(lathe([[0.012, -0.006], [0.013, 0], [0.012, 0.006]], 8), GOLD, { y: -0.028, z: -0.061, rz: Math.PI / 2, shine: 0.8 });
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress, mounted: boolean): void {
  const { waist, chest, shoulder, unit, lean = 0 } = m;
  const hem = mounted ? waist.y - 0.045 * unit : waist.y - 0.076 * unit;
  const sides = 20;

  const upperRings = smooth([
    ...(mounted ? [{ at: [0, waist.y - 0.035 * unit, 0] as V3, w: waist.w * 1.16, h: waist.h * 1.16 }] : []),
    { at: [0, waist.y, 0], w: waist.w, h: waist.h },
    { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, lean * 1.3], w: 0.06 * unit, h: 0.054 * unit },
  ], mounted ? 6 : 5);
  k.add(sweep(upperRings, { sides, ends: ["open", "open"], square: 2.3 }), dress.tunic);

  // Iron-edged dwarven collar ring and shoulder yoke trim lying cleanly over the shoulders.
  k.add(lathe([[1.02, -0.007], [1.14, 0], [1.02, 0.007]], 18, { ends: ["open", "open"] }), DARK_STEEL, { y: shoulder.y + 0.026 * unit, s: [0.066 * unit, 1, 0.058 * unit], shine: 0.65 });
  both((s) => {
    k.add(sweep([
      { at: [s * 0.056 * unit, shoulder.y + 0.024 * unit, lean + chest.h * 0.56], w: 0.011, h: 0.006 },
      { at: [s * 0.092 * unit, shoulder.y + 0.018 * unit, lean], w: 0.012, h: 0.006 },
      { at: [s * 0.06 * unit, shoulder.y + 0.024 * unit, lean - chest.h * 0.6], w: 0.011, h: 0.006 },
    ], { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), DARK_STEEL, { shine: 0.65 });
  });

  if (!mounted) {
    const g = sweep(smooth([
      { at: [0, hem, 0], w: waist.w * 1.2, h: waist.h * 1.24 },
      { at: [0, hem + 0.015 * unit, 0], w: waist.w * 1.18, h: waist.h * 1.21 },
      { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.1, h: waist.h * 1.12 },
      { at: [0, waist.y - 0.01 * unit, 0], w: waist.w, h: waist.h },
    ], 6), { sides, ends: ["open", "open"], square: 2.3 });
    const gp = g.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < gp.count; i++) {
      const [x, y, z] = [gp.getX(i), gp.getY(i), gp.getZ(i)];
      const a = Math.atan2(z, x);
      const t = Math.min(1, Math.max(0, (waist.y - 0.01 * unit - y) / (waist.y - hem)));
      const f = 1 + t * 0.075 * (Math.cos(a * 8) - 0.25);
      gp.setXYZ(i, x * f, y, z * f);
    }
    g.computeVertexNormals();
    const skirtPaint: Paint = (x, y, z) => {
      if (y < hem + 0.015 * unit) return DARK_STEEL;
      const a = Math.atan2(z, x);
      return Math.cos(a * 8) < -0.45 ? shade(dress.tunic, 0.85) : dress.tunic;
    };
    skirtHalves(g).forEach((half, right) => {
      k.follow(right ? "legR" : "legL", withLeg(m), () => {
        k.add(half, skirtPaint, { crisp: true, shine: 0.2 });
        // Rivets along the steel skirt hem.
        for (let i = 0; i < 6; i++) {
          const a = ((right ? -1 : 1) * (0.25 + (i / 5) * (Math.PI - 0.5)));
          const [c, d] = [Math.sin(a), Math.cos(a)];
          const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
          const fold = 1 + 0.075 * (Math.cos(Math.atan2(d, c) * 8) - 0.25);
          k.add(shape.gem(0.004 * unit), GOLD, { x: c * f * waist.w * 1.2 * fold, y: hem + 0.008 * unit, z: d * f * waist.h * 1.24 * fold, shine: 0.75 });
        }
      });
    });
  }

  // Heavy bevelled belt with rivets, open gold buckle, hanging belt strap and leather hip pouch.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(lathe([[0.99, -0.016 * unit], [1.07, -0.012 * unit], [1.07, 0.012 * unit], [0.99, 0.016 * unit]], 22, { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: waist.y, s });
  if (!mounted) {
    const front = waist.h * 1.13;
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * Math.PI * 2;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      if (d > 0.82 && Math.abs(c) < 0.34) continue;
      k.add(new SphereGeometry(0.0046 * unit, 5, 4), GOLD, { x: c * f * s[0] * 1.075, y: waist.y, z: d * f * s[2] * 1.075, shine: 0.8 });
    }
    for (const [w, h, x, y] of [[0.038, 0.007, 0, 0.016], [0.038, 0.007, 0, -0.016], [0.007, 0.032, 0.016, 0], [0.007, 0.032, -0.016, 0], [0.019, 0.0045, 0.006, 0]] as const) {
      k.add(shape.box(w * unit, h * unit, 0.008 * unit), GOLD, { x: x * unit, y: waist.y + y * unit, z: front, shine: 0.8 });
    }
    k.add(sheet([
      [[0.024, waist.y + 0.005, front - 0.002], [0.038, waist.y + 0.005, front - 0.004]],
      [[0.027, waist.y - 0.026, front + 0.005], [0.041, waist.y - 0.025, front + 0.002]],
      [[0.029, waist.y - 0.052, front + 0.012], [0.039, waist.y - 0.048, front + 0.009]],
    ], 0.004), shade(dress.belt, 1.15));
    k.group({ x: -waist.w * 0.84, y: waist.y - 0.022, z: waist.h * 0.8, ry: -0.75 }, () => {
      k.add(sweep([{ at: [0, -0.024, 0], w: 0.021, h: 0.013 }, { at: [0, -0.004, 0], w: 0.024, h: 0.016 }, { at: [0, 0.018, 0], w: 0.019, h: 0.011 }], { sides: 8, square: 3, ends: [0.003, 0.002] }), LEATHER);
      k.add(plate([[-0.021, 0.016], [-0.017, -0.004], [0, -0.012], [0.017, -0.004], [0.021, 0.016]], 0.005), DARK_LEATHER, { z: 0.016 });
      k.add(shape.gem(0.0055), GOLD, { y: -0.007, z: 0.021, shine: 0.75 });
    });
    // Leather drinking flask with brass cap at the back hip.
    k.group({ x: waist.w * 0.68, y: waist.y - 0.028, z: -waist.h * 0.92, ry: 2.55, rz: 0.16 }, () => {
      k.add(lathe([[0.016, -0.024], [0.023, -0.006], [0.021, 0.014], [0.009, 0.024]], 10, { ends: [0.004, "open"] }), LEATHER, { s: [1, 1, 0.7] });
      k.add(lathe([[0.011, 0.022], [0.012, 0.032]], 8, { ends: ["open", 0.002] }), GOLD, { shine: 0.75 });
    });
  }
}

/** Stout broad dwarven hand with four thick curled fingers and thumb. */
function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.033 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 8, 6), SKIN, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.36, 0.72, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.16) };
      });
      k.add(sweep(pts, { sides: 6, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.03));
    };
    [-0.68, -0.24, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 3.95 - Math.abs(i - 1.5) * 0.15, 0.84, 0.27));
    finger(0.55, -0.4, -2.08, 0.9, 0.27, 0.14);
  });
}

/** Heavy strapped dwarven boots with steel cuffs, ankle folds and iron-capped soles. */
function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3, dress: Dress, mounted: boolean): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  const on = (t: number, w: number, back = 0): Ring => ({
    at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back],
    w: w * m.leg,
  });

  // Boot shaft with ankle folds and steel turned-down cuff.
  const shaft = mounted
    ? [on(-0.15, 0.027), on(0.15, 0.029), on(0.68, 0.036)]
    : [on(-0.15, 0.027), on(0.04, 0.029), on(0.16, 0.027), on(0.28, 0.031), on(0.52, 0.034, 0.003), on(0.7, 0.035, 0.001)];
  k.add(sweep(shaft, { sides: 12, ends: ["open", "open"] }), dress.boots);
  k.add(sweep([on(0.65, 0.037, 0.001), on(0.71, 0.042), on(0.95, 0.042), on(1.0, 0.038), on(0.97, 0.031)], { sides: 12, ends: ["open", "open"] }), DARK_STEEL, { shine: 0.72 });
  // Brass rivets on the steel boot cuff.
  const cuffAt = on(0.84, 0.042);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.add(shape.gem(0.0038), GOLD, { x: cuffAt.at[0] + Math.cos(a) * 0.042 * m.leg, y: cuffAt.at[1], z: cuffAt.at[2] + Math.sin(a) * 0.042 * m.leg, shine: 0.75 });
  }

  // Leather shin strap + brass buckle.
  const mid = on(0.4, 0.035, 0.002);
  k.add(sweep([on(0.35, 0.035, 0.002), mid, on(0.45, 0.035, 0.002)], { sides: 10, ends: ["open", "open"] }), DARK_LEATHER);
  k.add(shape.box(0.012, 0.012, 0.006), GOLD, { x: mid.at[0], y: mid.at[1], z: mid.at[2] + 0.035 * m.leg, shine: 0.75 });

  // Broad dwarven boot foot with thick dark sole, instep laces and steel toe cap.
  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.22, s: u }, () => {
    const shoe = smooth([
      { at: [0, 0.023, -0.031], w: 0.022 * m.leg, h: 0.02 },
      { at: [0, 0.026, 0.004], w: 0.028 * m.leg, h: 0.024 },
      { at: [0, 0.018, 0.049], w: 0.028 * m.leg, h: 0.016 },
    ], 5);
    k.add(sweep(shoe, { sides: 12, ends: [0.008, 0.012], square: 2.6 }), (_px, _py, pz) => (pz > 0.032 ? DARK_STEEL : shade(dress.boots, 0.9)), { shine: 0.35, crisp: true });
    for (let i = 0; i < 3; i++) {
      k.add(shape.box(0.02 * m.leg, 0.0035, 0.004), DARK_LEATHER, { y: 0.038 - i * 0.004, z: 0.012 + i * 0.008 });
    }
    k.add(sweep(shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.05] as V3, w: w * 1.08, h: 0.0045 })), { sides: 6, turn: Math.PI / 6, ends: [0.006, 0.012] }), SOLE);
  });
}

const links = (colour: number, cell = 0.006, round = 22): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * round)) % 2 ? 0.88 : 1.05);

export const race: Race = {
  ...DWARVES,
  fine: { sides: 12, rings: 12, relief: 0.03, sleeve: (c) => links(c) },
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, DWARVES, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
