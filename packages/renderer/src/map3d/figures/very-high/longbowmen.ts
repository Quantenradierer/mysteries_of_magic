// Very-high-detail Longbowmen: tall slim high elf with sculpted emerald-eyed face,
// golden hair locks framing the cheeks, and pointed ears under a folded gold-trimmed green hood; multi-fold
// green cape pinned by a gemmed leaf brooch; folded banner tunic with belt pouch and dagger sheath;
// high-resolution sleeves with laced archer bracer; brass-banded quiver with 7 fletched arrows; ranger boots;
// and laminated recurve longbow with 3-vane arrow.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { brow, inHead, point, rosy, skull } from "../body";
import type { Finished } from "../finished";
import { HIGH_ELVES } from "../high-elves";
import { BOWMEN } from "../sets";
import { both, CREAM, DARK_LEATHER, GOLD, LEATHER, type Measures, shade, STEEL, withLeg, WOOD } from "../soldier";
import { type BowLook, drawn } from "../special-archery";

const GREEN = 0x3f9150;
const SKIN = HIGH_ELVES.skin;
const HAIR = 0xe9c868;
const SILVER = 0xb9c7d5;
const BOOT = 0x6f9a58;
const BELT = 0x4f8a50;
const LEGS = 0xe6e2d2;
const ELF_LEATHER = 0x5f9150;
const ELF_DARK = 0x567a48;
const LONGBOW: BowLook = { tip: 0.335, back: 0.105, wood: 0xd0a45c, recurve: 0.02, thick: 1.25, fletch: 0xf0ead6 };
const M: Measures = HIGH_ELVES.m;
const TWIST = -0.62;
const STANCE = { ...BOWMEN.stance, twist: TWIST, ...drawn(M, TWIST, [0.03, M.shoulder.y + 0.004, 0.226], LONGBOW) };

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.6) - 0.3);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

function halves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1): BufferGeometry => {
    const [pts, nms]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        pts.push(p.getX(j), p.getY(j), p.getZ(j));
        nms.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    return new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array(pts), 3)).setAttribute("normal", new BufferAttribute(new Float32Array(nms), 3));
  };
  const out = [half(1), half(-1)] as const;
  flat.dispose();
  return out;
}

function buildHead(k: Kit): void {
  inHead(k, M, () => {
    // Sculpted high-elf face with high cheekbones, lips, emerald eyes, golden side-locks and pointed ears.
    skull(k, rosy(SKIN), 56, 0.85);
    k.add(sweep(smooth([{ at: [0, -0.115, -0.008], w: 0.029 }, { at: [0, -0.05, -0.004], w: 0.027 }], 12), { sides: 26, ends: ["open", "open"] }), shade(SKIN, 0.86));
    k.add(sweep(smooth([
      { at: [0, 0.01, 0.062], w: 0.005, h: 0.005 },
      { at: [0, -0.016, 0.071], w: 0.0085, h: 0.007 },
      { at: [0, -0.025, 0.064], w: 0.006, h: 0.005 },
    ], 14), { sides: 18, ends: ["open", 0.002] }), shade(SKIN, 0.96));
    k.add(sweep(smooth([-0.014, 0, 0.014].map((x): Ring => ({ at: [x, -0.045 + Math.abs(x) * 0.08, 0.059 - x * x * 14], w: 0.0026 })), 10), { sides: 12, ends: ["open", "open"], side: [0, 1, 0] }), 0xc47e66);
    both((s) => {
      k.add(new SphereGeometry(0.0115, 22, 16), 0xf3ece0, { x: s * 0.026, y: 0.001, z: 0.056, s: [1.05, 0.95, 0.55] });
      k.add(new SphereGeometry(0.0075, 18, 12), 0x24553a, { x: s * 0.026, y: 0.001, z: 0.06, s: [0.9, 1.05, 0.5] });
      k.add(new SphereGeometry(0.0036, 10, 8), 0x15100e, { x: s * 0.026, y: 0.001, z: 0.0622 });
      brow(k, s, shade(HAIR, 0.8), 0.24);
      k.add(point([s * 0.058, -0.014, -0.002], [s * 0.102, 0.014, -0.02], [s * 0.15, 0.068, -0.046], 0.018, { flat: 0.4, full: 0.85, sides: 20 }), SKIN);
      // Golden hair tresses framing the cheeks inside the hood.
      k.add(sweep(smooth([
        { at: [s * 0.046, 0.042, 0.036], w: 0.01 },
        { at: [s * 0.062, -0.008, 0.032], w: 0.011 },
        { at: [s * 0.056, -0.072, 0.026], w: 0.007 },
      ], 20), { sides: 18, ends: ["open", 0.003] }), HAIR);
    });

    // Folded forest-green ranger hood with gold-stitched turned-back rim and shoulder cowl.
    const c = shade(GREEN, 0.98);
    k.add(sweep(smooth([
      { at: [0, -0.055, -0.036], w: 0.08, h: 0.063 },
      { at: [0, 0.032, -0.024], w: 0.088, h: 0.084 },
      { at: [0, 0.078, -0.016], w: 0.07, h: 0.078 },
      { at: [0, 0.126, -0.03], w: 0.04, h: 0.04 },
      { at: [0, 0.148, -0.09], w: 0.009, h: 0.011 },
    ], 36), { sides: 52, ends: ["open", 0.01] }), (_x, _y, z) => (z < -0.04 ? shade(c, 0.88) : c));
    k.add(sweep(smooth([-2.1, -1.5, -0.9, -0.35, 0, 0.35, 0.9, 1.5, 2.1].map((a) => ({
      at: [Math.sin(a) * 0.081, 0.004 + Math.cos(a) * 0.07, 0.044 - Math.sin(a) ** 2 * 0.03 + Math.cos(a) * 0.02] as V3,
      w: 0.0085,
    })), 28), { sides: 18, ends: ["open", "open"], side: [0, 0, 1] }), (_x, _y, z) => (z > 0.054 ? GOLD : shade(GREEN, 1.4)), { crisp: true });
    k.add(sweep(smooth([
      { at: [0, -0.122, -0.012], w: 0.112, h: 0.09 },
      { at: [0, -0.088, -0.026], w: 0.08, h: 0.072 },
      { at: [0, -0.02, -0.034], w: 0.072, h: 0.055 },
    ], 26), { sides: 52, ends: ["open", "open"] }), c);
  });
}

function buildTrunk(k: Kit, banner: number): void {
  const { waist, chest, shoulder, unit } = M;
  const hem = waist.y - 0.13 * unit;
  const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
  const hips: Ring = { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * 1.28, h: waist.h * 1.32 };
  const colour: Paint = (_x, y) => (y < hem + 0.016 ? 0xe9e4cf : banner);

  // Upper fitted tunic.
  k.add(sweep(smooth([
    middle,
    { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 },
    { at: [0, shoulder.y + 0.036 * unit, 0], w: 0.042 * unit, h: 0.038 * unit },
  ], 32), { sides: 56, ends: ["open", "open"], square: 2.3 }), colour, { crisp: true });

  // Deep-folded tunic skirt split per leg so knees never clip.
  const g = folds(sweep(smooth([
    { at: [0, hem, 0], w: waist.w * 1.62, h: waist.h * 1.72 },
    { at: [0, hem + 0.015 * unit, 0], w: waist.w * 1.56, h: waist.h * 1.65 },
    { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
    { ...middle, at: [0, waist.y - 0.012 * unit, 0] },
  ], 18), { sides: 64, ends: ["open", "open"], square: 2.3 }), 8, (y) => 0.095 * Math.min(1, Math.max(0, (waist.y - 0.01 - y) / 0.12)));
  halves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(M), () => k.add(half, colour, { crisp: true })));

  // Belt with silver leaf buckle, studs, hip pouch and hunting dagger sheath.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(lathe([[1, -0.013], [1.07, -0.01], [1.07, 0.01], [1, 0.013]], 52, { square: 2.3, ends: ["open", "open"] }), BELT, { y: waist.y, s });
  k.add(plate([[0, -0.018], [0.016, 0], [0, 0.018], [-0.016, 0]], 0.007, 0.002), SILVER, { y: waist.y, z: waist.h * 1.12, shine: 0.85 });
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    if (Math.sin(a) > 0.8 && Math.abs(Math.cos(a)) < 0.35) continue;
    k.add(new SphereGeometry(0.0038, 12, 8), SILVER, { x: Math.cos(a) * s[0] * 1.07, y: waist.y, z: Math.sin(a) * s[2] * 1.07, shine: 0.8 });
  }
  k.group({ x: waist.w * 0.88, y: waist.y - 0.025, z: waist.h * 0.78, ry: 0.75 }, () => {
    k.add(sweep(smooth([{ at: [0, -0.022, 0], w: 0.017, h: 0.01 }, { at: [0, 0.016, 0], w: 0.016, h: 0.009 }], 8), { sides: 20, ends: [0.003, 0.002] }), ELF_LEATHER);
    k.add(plate([[-0.016, 0.014], [-0.014, -0.004], [0, -0.011], [0.014, -0.004], [0.016, 0.014]], 0.004, 0.001), ELF_DARK, { z: 0.011 });
  });
  k.add(sweep(smooth([{ at: [-waist.w * 0.96, waist.y - 0.008, 0], w: 0.008 }, { at: [-waist.w * 1.08, waist.y - 0.078, -0.02], w: 0.004 }], 8), { sides: 14, ends: ["open", 0.002] }), ELF_DARK);
  k.add(lathe([[0.044, -0.005], [0.052, 0], [0.044, 0.005]], 40, { ends: ["open", "open"] }), GOLD, { y: shoulder.y + 0.026 * unit, shine: 0.75 });
}

function buildChest(k: Kit, banner: number): void {
  const { chest, shoulder, unit: u } = M;
  const top = shoulder.y + 0.022 * u;
  const cols = Array.from({ length: 25 }, (_, i) => -1 + (i / 24) * 2);
  const row = (t: number): V3[] => cols.map((a, i): V3 => {
    const w = chest.w * 1.12 + (0.135 * u - chest.w * 1.12) * t ** 0.8;
    const deep = (chest.h * 1.02 + 0.012 * u) * (1 - 0.75 * a * a * (1 - t * 0.7));
    return [a * w, top - 0.3 * u * t - Math.abs(a) * 0.012 * (1 - t), -deep - 0.075 * u * t ** 1.4 + Math.cos(i * Math.PI * 0.5) * 0.014 * u * t];
  });
  k.group({ ry: -TWIST * 0.3 * 2.2 }, () => {
    const ts = Array.from({ length: 17 }, (_, i) => i / 16);
    k.soft((_x, y) => 1 - (top - y) / (0.3 * u), () => {
      k.add(sheet(ts.map(row), 0.005), (_x, y) => (y < top - 0.278 * u ? GOLD : GREEN), { crisp: true });
    });
    k.add(sweep(smooth([
      { at: [0, shoulder.y - 0.022 * u, -0.006], w: chest.w * 1.34, h: chest.h * 1.24 },
      { at: [0, shoulder.y + 0.02 * u, -0.004], w: chest.w * 1.12, h: chest.h * 1.12 },
      { at: [0, shoulder.y + 0.05 * u, -0.002], w: 0.046 * u, h: 0.044 * u },
    ], 22), { sides: 44, ends: ["open", "open"] }), shade(GREEN, 1.08));
  });

  // Gemmed gold leaf brooch + leather quiver strap across chest.
  k.add(plate([[0, -0.025], [0.017, 0], [0, 0.025], [-0.017, 0]], 0.007, 0.002), GOLD, { y: shoulder.y - 0.006, z: chest.h * 1.5, rx: -0.3, shine: 0.85 });
  k.add(new SphereGeometry(0.006, 14, 10), banner, { y: shoulder.y - 0.006, z: chest.h * 1.5 + 0.004, shine: 0.88 });

  // Embossed leather quiver with brass rings and 7 individually 3-vaned fletched arrows.
  k.group({ x: -chest.w * 0.35, y: chest.y + 0.03, z: -chest.h - 0.07, rz: 0.42, rx: -0.14, s: u }, () => {
    k.add(lathe([[0.026, -0.1], [0.036, 0.07]], 40), 0xa8743c);
    k.add(lathe([[0.039, 0.05], [0.039, 0.074]], 40, { ends: ["open", 0] }), DARK_LEATHER);
    for (const ry of [-0.05, 0.01]) k.add(lathe([[0.035, ry - 0.005], [0.036, ry + 0.005]], 40, { ends: ["open", "open"] }), GOLD, { shine: 0.75 });
    for (const [x, z, h] of [
      [-0.018, 0.006, 0.008],
      [0.017, 0.012, 0.002],
      [0.004, -0.016, 0.014],
      [-0.008, -0.012, 0.004],
      [0.012, -0.004, 0.01],
      [-0.002, 0.015, 0.006],
      [0.008, 0.003, 0.012],
    ] as const) {
      k.add(sweep([{ at: [x, 0.07, z], w: 0.004 }, { at: [x, 0.112 + h, z], w: 0.004 }], { sides: 12, ends: ["open", "open"] }), WOOD);
      for (let i = 0; i < 3; i++) {
        k.add(plate([[0, -0.024], [0.012, -0.018], [0.012, 0.016], [0, 0.024]], 0.003), h > 0.011 ? CREAM : 0xf0ead6, { x, y: 0.128 + h, z, ry: 0.5 + (i * Math.PI * 2) / 3 });
      }
    }
  });
}

function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.027 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.8, 18, 14), SKIN, { x: c * 0.3, z: d * 0.3 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => void k.add(sweep([0, 0.17, 0.35, 0.52, 0.7, 0.85, 1].map((t): Ring => {
      const e = wrist + a + (b - a) * t;
      return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) };
    }), { sides: 16, ends: ["open", w * 0.4], side: [0, 1, 0] }), shade(SKIN, 1.02));
    [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.6) * 0.15, 0.82, 0.22));
    finger(0.55, -0.4, -2.1, 0.88, 0.22, 0.15);
  });
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  const on = (t: number, w: number, back = 0): Ring => ({ at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back], w: w * M.leg });
  k.add(sweep(smooth([on(-0.15, 0.026), on(0.05, 0.0285), on(0.18, 0.0265), on(0.32, 0.0295), on(0.55, 0.0325, 0.003), on(0.75, 0.034)], 22), { sides: 40, ends: ["open", "open"] }), BOOT);
  k.add(sweep(smooth([on(0.68, 0.037, 0.001), on(0.95, 0.04), on(1, 0.036)], 16), { sides: 40, ends: ["open", "open"] }), shade(BOOT, 1.18));
  k.add(shape.box(0.011, 0.012, 0.006), GOLD, { x: on(0.45, 0).at[0], y: on(0.45, 0).at[1], z: on(0.45, 0).at[2] + 0.034 * M.leg, shine: 0.75 });
  k.group({ x, y: y - 0.04 * M.unit, z, ry: Math.sign(x) * 0.22, s: M.unit }, () => {
    const shoe = smooth([{ at: [0, 0.022, -0.028], w: 0.02 * M.leg, h: 0.018 }, { at: [0, 0.025, 0.004], w: 0.026 * M.leg, h: 0.022 }, { at: [0, 0.017, 0.052], w: 0.023 * M.leg, h: 0.015 }], 18);
    k.add(sweep(shoe, { sides: 30, ends: [0.007, 0.01], square: 2.4 }), shade(BOOT, 0.88));
    k.add(sweep(shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.05] as V3, w: w * 1.08, h: 0.0045 })), { sides: 8, turn: Math.PI / 4, ends: [0.006, 0.01] }), 0x334028);
  });
}

function buildBow(k: Kit): void {
  k.group({ rz: 0.1 }, () => {
    const SLACK = 0.043;
    const nock = -LONGBOW.back - SLACK;
    const depth = 0.018 + (LONGBOW.recurve ?? 0) + LONGBOW.back - 0.012;
    const at = (t: number): V3 => [0, t * LONGBOW.tip, 0.012 - depth * t * t + (Math.abs(t) > 0.9 ? LONGBOW.recurve! : 0)];
    const limbPts = [-1, -0.82, -0.58, -0.32, 0, 0.32, 0.58, 0.82, 1].map((t) => ({
      at: at(t),
      w: (0.0155 - Math.abs(t) * 0.0065) * 1.25,
      h: (0.0135 - Math.abs(t) * 0.0055) * 1.25,
    }));
    k.add(sweep(smooth(limbPts, 52), { sides: 36, ends: [0.012, 0.012] }), (_x, y) => (Math.abs(y) > LONGBOW.tip * 0.88 ? CREAM : Math.abs(y) < 0.06 ? GOLD : LONGBOW.wood), { shine: 0.25 });
    k.add(lathe(Array.from({ length: 15 }, (_, i) => [i % 2 ? 0.0205 : 0.0185, -0.032 + i * 0.0045] as const), 30, { ends: ["open", "open"] }), DARK_LEATHER, { z: 0.012 });
    k.part("string", [0, 0, nock], () => {
      k.soft((_x, y) => 1 - Math.abs(y) / LONGBOW.tip, () => {
        for (const s of [-1, 1]) k.add(sweep([{ at: [0, 0, nock], w: 0.0036 }, { at: [0, s * LONGBOW.tip, -LONGBOW.back], w: 0.0036 }], { sides: 10, ends: ["open", "open"] }), 0xf4eedd);
      });
      k.part("arrow", [0, 0, nock], () => {
        k.add(sweep([{ at: [0, 0, nock], w: 0.006 }, { at: [0, 0.004, 0.09], w: 0.006 }], { sides: 18 }), CREAM);
        k.add(sweep([{ at: [0, 0.004, 0.088], w: 0.0155, h: 0.0065 }, { at: [0, 0.004, 0.14], w: 0.001, h: 0.001 }], { sides: 8, ends: [0, "open"] }), STEEL, { facet: true, shine: 0.92 });
        for (let i = 0; i < 3; i++) {
          k.add(plate([[0, 0], [0.016, 0.008], [0.016, 0.038], [0, 0.044]], 0.003), 0xf0ead6, { z: nock + 0.008, rx: Math.PI / 2, ry: (i * Math.PI * 2) / 3 });
        }
      });
    });
  });
}

function buildLongbowman(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, 0], TWIST);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -TWIST);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -TWIST);
  const hintL = turned(STANCE.elbowL, -TWIST);
  const sleeve = shade(banner, 0.86);

  // Legs first (right then left, matching soldier.ts).
  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, 0.1), w: 0.036 * M.leg },
        { at: lerp(hip, mid, 0.45), w: 0.038 * M.leg },
        { at: lerp(hip, mid, 0.8), w: 0.033 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
      ], 26), { sides: 46, ends: ["open", 0.014 * M.leg] }), LEGS);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
    });
  });

  // Chest -> head, armR -> foreR, armL -> foreL (with string & arrow inside left bow).
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: TWIST * 0.7 }, () => buildTrunk(k, banner)));
    k.group({ ry: TWIST }, () => {
      buildChest(k, banner);
      k.group({ ry: -TWIST }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
        const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (M.fore * M.fore);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            const rings = smooth([
              { at: lerp(shoulder, mid, -0.16), w: 0.029 * M.arm },
              { at: lerp(shoulder, mid, 0.2), w: 0.0385 * M.arm },
              { at: lerp(shoulder, mid, 0.86), w: 0.03 * M.arm },
              { at: lerp(mid, end, 0.15), w: 0.0305 * M.arm },
              { at: lerp(mid, end, 0.42), w: 0.0315 * M.arm },
              { at: lerp(mid, end, 0.82), w: 0.024 * M.arm },
            ], 48);
            k.soft(bent, () => {
              k.add(sweep(rings, { sides: 50, ends: [0.014 * M.arm, "open"] }), (x, y, z) => (past(x, y, z) > 0.145 ? ELF_LEATHER : sleeve), { crisp: true });
              // Laced archer bracer cuffs with gold trim on both forearms.
              k.add(sweep([
                { at: lerp(mid, end, 0.16), w: 0.0345 * M.arm },
                { at: lerp(mid, end, 0.22), w: 0.0365 * M.arm },
                { at: lerp(mid, end, 0.78), w: 0.028 * M.arm },
                { at: lerp(mid, end, 0.84), w: 0.026 * M.arm },
              ], { sides: 34, ends: ["open", "open"] }), (x, y, z) => {
                const p = past(x, y, z);
                return p < 0.21 || p > 0.79 ? GOLD : ELF_LEATHER;
              }, { crisp: true });
            });
            buildHand(k, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {});
      buildArm(1, hands.L, hintL, () => {
        k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -TWIST, s: M.unit }, () => buildBow(k));
      });
    });
  });
}

export const longbowmen: Finished = { gait: BOWMEN.gait, build: buildLongbowman };
