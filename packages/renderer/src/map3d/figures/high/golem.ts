// High-detail Golem (docs/art/high-detail.md): dwarven walking furnace of chiseled ashlar stone masonry,
// riveted iron armor, layered banner pauldrons with clean besagews, glowing grate furnace with coal bed,
// boiler back with pressure gauge, steam pipes and twin chimneys, and articulated gauntleted fists.
import { BufferAttribute, SphereGeometry } from "three";
import { type Kit, type Paint, shape } from "../../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { GOLEM } from "../golem";
import { between, HALF } from "../machines";
import { both, GOLD, shade } from "../soldier";

const TAU = Math.PI * 2;
const STONE = 0xa9a49b;
const PALE = 0xc3bdb1;
const STONE_DARK = 0x868076;
const IRON = 0x788390;
const IRON_DARK = 0x525b65;
const IRON_LIGHT = 0x95a1ae;
const LEATHER = 0x6e472b;
const FIRE = 0xff8a22;
const FIRE_HOT = 0xffe48a;
const [SMOKE, HEART] = ["x1", "x2"] as const;

/** A dome-headed rivet oriented outward along `dir` from `at`, open underneath to avoid wasted faces. */
function rivetOut(k: Kit, at: V3, dir: V3, r: number, colour: number, shine = 0.7): void {
  const len = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  const [nx, ny, nz] = [dir[0] / len, dir[1] / len, dir[2] / len];
  k.group({ x: at[0], y: at[1], z: at[2] }, () => {
    const yaw = Math.atan2(nx, nz);
    const pitch = Math.acos(Math.max(-1, Math.min(1, ny)));
    k.add(lathe([[r, 0], [r * 0.85, r * 0.42], [r * 0.35, r * 0.72]], 7, { ends: ["open", r * 0.15] }), colour, { ry: yaw, rx: pitch, shine });
  });
}

/** Chiseled stone colouring with subtle mineral grain and carved mortar lines. */
function stonePaint(base: number): Paint {
  return (x, y, z) => {
    const grain = Math.sin(x * 89 + y * 31) + Math.sin(y * 67 + z * 43) + Math.sin(z * 83 - x * 29);
    const vein = Math.abs(Math.sin(x * 24 + y * 37 + z * 19));
    if (vein > 0.965) return shade(base, 0.82);
    if (grain > 0.76) return shade(base, 1.12);
    if (grain < -0.92) return shade(base, 0.89);
    return base;
  };
}

/** A bevelled ashlar stone block along `points` with carved horizontal & vertical masonry grooves. */
function stoneBlock(
  k: Kit,
  points: readonly (readonly [at: V3, w: number, h?: number])[],
  colour: number,
  { sides = 16, turn = Math.PI / 16, square = 3.2, ends = ["open", "open"] as readonly [number | "open", number | "open"], groove = true }: {
    sides?: number;
    turn?: number;
    square?: number;
    ends?: readonly [number | "open", number | "open"];
    groove?: boolean;
  } = {},
): void {
  const rings: Ring[] = [];
  points.forEach(([at, w, h], idx) => {
    const hh = h ?? w;
    if (idx === 0) rings.push({ at, w: w * 0.92, h: hh * 0.92 });
    rings.push({ at, w, h: hh });
    if (idx === points.length - 1) rings.push({ at, w: w * 0.92, h: hh * 0.92 });
  });
  const first = rings[0]!;
  const second = rings[1]!;
  const last = rings[rings.length - 1]!;
  const prev = rings[rings.length - 2]!;
  const n1 = Math.hypot(second.at[0] - first.at[0], second.at[1] - first.at[1], second.at[2] - first.at[2]) || 1;
  const n2 = Math.hypot(last.at[0] - prev.at[0], last.at[1] - prev.at[1], last.at[2] - prev.at[2]) || 1;
  const step1 = Math.min(0.011, n1 * 0.14);
  const step2 = Math.min(0.011, n2 * 0.14);
  rings[1] = { ...second, at: [first.at[0] + ((second.at[0] - first.at[0]) / n1) * step1, first.at[1] + ((second.at[1] - first.at[1]) / n1) * step1, first.at[2] + ((second.at[2] - first.at[2]) / n1) * step1] };
  rings[rings.length - 2] = { ...prev, at: [last.at[0] - ((last.at[0] - prev.at[0]) / n2) * step2, last.at[1] - ((last.at[1] - prev.at[1]) / n2) * step2, last.at[2] - ((last.at[2] - prev.at[2]) / n2) * step2] };

  const g = sweep(rings, { sides, turn, square, ends });
  if (groove) {
    const p = g.getAttribute("position") as BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      if (Math.abs(Math.sin(y * 55)) > 0.99) p.setXYZ(i, x * 0.985, y, z * 0.985);
    }
  }
  k.add(g, stonePaint(colour), { facet: true, crisp: true });
}

/** A bevelled riveted iron collar around a limb from `a` to `b` at fraction `t`, open at ends. */
function ironBand(k: Kit, a: V3, b: V3, t: number, w: number, halfThick = 0.02, rivetsCount = 10): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  const dt = halfThick / long;
  const rings: Ring[] = [
    { at: between(a, b, t - dt), w: w * 0.95 },
    { at: between(a, b, t - dt * 0.55), w: w * 1.03 },
    { at: between(a, b, t + dt * 0.55), w: w * 1.03 },
    { at: between(a, b, t + dt), w: w * 0.95 },
  ];
  const midY = between(a, b, t)[1];
  k.add(sweep(rings, { sides: 16, ends: ["open", "open"] }), (_x, y) => (Math.abs(y - midY) > halfThick * 0.62 ? IRON_DARK : IRON), { shine: 0.58, crisp: true });
  const [x, y, z] = between(a, b, t);
  for (let i = 0; i < rivetsCount; i++) {
    const d = (i / rivetsCount) * TAU;
    rivetOut(k, [x + Math.sin(d) * w * 1.01, y, z + Math.cos(d) * w * 1.01], [Math.sin(d), 0, Math.cos(d)], 0.01, GOLD, 0.72);
  }
}

function buildLeg(k: Kit, s: 1 | -1): void {
  const hip: V3 = [s * 0.11, 0.35, 0];
  const knee: V3 = [s * 0.135, 0.2, 0.025];
  const foot: V3 = [s * 0.145, 0.05, 0];

  k.part(s > 0 ? "legL" : "legR", hip, () => {
    stoneBlock(k, [
      [[s * 0.105, 0.372, 0], 0.072, 0.07],
      [[s * 0.12, 0.295, 0.01], 0.088, 0.084],
      [knee, 0.068, 0.066],
    ], STONE, { sides: 16, turn: Math.PI / 16, ends: ["open", "open"] });

    // Outer & rear iron strapping bars hugging the tapered thigh stone cleanly.
    for (const [dx, dz] of [[s, 0], [0, -1]] as const) {
      const pTop: V3 = [s * 0.108 + dx * 0.068, 0.352, 0.002 + dz * 0.066];
      const pMid: V3 = [s * 0.12 + dx * 0.084, 0.295, 0.01 + dz * 0.08];
      const pBot: V3 = [s * 0.132 + dx * 0.064, 0.228, 0.02 + dz * 0.062];
      k.add(sweep([
        { at: pTop, w: 0.011, h: 0.015 },
        { at: pMid, w: 0.013, h: 0.018 },
        { at: pBot, w: 0.011, h: 0.015 },
      ], { sides: 6, ends: ["open", "open"], side: [0, 0, 1] }), IRON_DARK, { shine: 0.55 });
      for (const p of [pTop, pMid, pBot]) {
        rivetOut(k, [p[0] + dx * 0.008, p[1], p[2] + dz * 0.008], [dx, 0, dz], 0.0085, GOLD, 0.7);
      }
    }

    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      // Sculpted ridged iron knee poleyn with side wings, brass boss & rivets.
      k.group({ x: knee[0], y: knee[1], z: knee[2] + 0.072, rx: -0.1 }, () => {
        k.add(plate([[-0.036, 0.058], [-0.06, 0.014], [-0.04, -0.046], [0, -0.078], [0.04, -0.046], [0.06, 0.014], [0.036, 0.058]], 0.022, 0.009), (x, y) => {
          if (Math.abs(x) < 0.011 && Math.abs(y) < 0.056) return IRON_LIGHT;
          return shade(IRON, 1.02 + y * 2.2);
        }, { shine: 0.65 });
        both((ws) => k.add(plate([[0, 0.032], [ws * 0.035, 0.02], [ws * 0.039, -0.024], [0, -0.038]], 0.012, 0.004), IRON_DARK, { x: ws * 0.046, z: -0.02, ry: ws * 0.78, shine: 0.55 }));
        k.add(lathe([[0.022, 0], [0.016, 0.008], [0.005, 0.016]], 14, { ends: ["open", 0.003] }), GOLD, { y: 0.006, z: 0.01, rx: HALF, shine: 0.78 });
        for (const [rx, ry] of [[-0.036, 0.022], [0.036, 0.022], [-0.028, -0.034], [0.028, -0.034], [0, -0.056]] as const) {
          rivetOut(k, [rx, ry, 0.01], [0, 0, 1], 0.007, GOLD, 0.72);
        }
      });

      // Lower stone shin block.
      stoneBlock(k, [
        [knee, 0.068],
        [[s * 0.142, 0.125, 0.005], 0.094],
        [[s * 0.145, 0.045, 0], 0.084],
      ], PALE, { sides: 16, turn: Math.PI / 16, ends: ["open", "open"] });

      // Front sculpted iron shin greave + rear calf iron plate + leather harness straps.
      k.add(sweep([
        { at: [s * 0.14, 0.162, 0.056], w: 0.054, h: 0.016 },
        { at: [s * 0.143, 0.115, 0.071], w: 0.06, h: 0.018 },
        { at: [s * 0.145, 0.062, 0.062], w: 0.05, h: 0.015 },
      ], { sides: 10, ends: [0.004, 0.004], side: [1, 0, 0] }), (x) => (Math.abs(x - s * 0.143) < 0.014 ? IRON_LIGHT : IRON), { shine: 0.6 });
      k.add(sweep([
        { at: [s * 0.141, 0.155, -0.064], w: 0.046, h: 0.013 },
        { at: [s * 0.143, 0.115, -0.074], w: 0.05, h: 0.015 },
        { at: [s * 0.145, 0.07, -0.066], w: 0.044, h: 0.013 },
      ], { sides: 8, ends: [0.003, 0.003], side: [1, 0, 0] }), IRON_DARK, { shine: 0.52 });
      k.add(sweep([
        { at: [s * 0.142, 0.15, -0.082], w: 0.044, h: 0.01 },
        { at: [s * 0.142, 0.132, -0.084], w: 0.044, h: 0.01 },
      ], { sides: 6, ends: ["open", "open"] }), LEATHER);
      k.add(shape.box(0.024, 0.022, 0.012), GOLD, { x: s * 0.142, y: 0.141, z: -0.092, shine: 0.72 });

      ironBand(k, knee, foot, 0.55, 0.104, 0.022, 10);

      // Heavy bolted dwarven iron sabaton.
      k.add(sweep([
        { at: [s * 0.15, 0.036, -0.088], w: 0.076, h: 0.035 },
        { at: [s * 0.15, 0.046, 0.018], w: 0.094, h: 0.045 },
        { at: [s * 0.154, 0.034, 0.128], w: 0.086, h: 0.031 },
      ], { sides: 12, turn: Math.PI / 12, square: 6, ends: [0.01, 0.014] }), (_x, y) => (y < 0.016 ? IRON_DARK : IRON), { shine: 0.52, facet: true });

      for (let i = 0; i < 3; i++) {
        const z = 0.042 + i * 0.029;
        const w = 0.084 - i * 0.008;
        const y = 0.056 - i * 0.007;
        k.add(sweep([
          { at: [s * 0.152, y - 0.002, z - 0.013], w, h: 0.014 },
          { at: [s * 0.152, y + 0.002, z + 0.013], w: w * 0.96, h: 0.013 },
        ], { sides: 10, square: 4, ends: [0.003, 0.003] }), i === 2 ? IRON_LIGHT : IRON_DARK, { shine: 0.58 });
        both((rs) => rivetOut(k, [s * 0.152 + rs * w * 0.82, y, z], [rs, 0.4, 0], 0.007, GOLD, 0.72));
      }
      k.add(shape.box(0.116, 0.024, 0.026), IRON_DARK, { x: s * 0.154, y: 0.014, z: 0.132, shine: 0.5 });
      k.add(shape.box(0.095, 0.036, 0.022), IRON_DARK, { x: s * 0.15, y: 0.036, z: -0.092, shine: 0.5 });
    });
  });
}

function buildPelvis(k: Kit, banner: number): void {
  stoneBlock(k, [
    [[0, 0.3, 0], 0.13, 0.095],
    [[0, 0.37, 0], 0.172, 0.122],
    [[0, 0.43, 0], 0.142, 0.11],
  ], STONE, { sides: 14, turn: Math.PI / 14 });

  k.add(sweep([
    { at: [0, 0.372, 0], w: 0.188, h: 0.139 },
    { at: [0, 0.398, 0], w: 0.184, h: 0.14 },
    { at: [0, 0.422, 0], w: 0.178, h: 0.138 },
  ], { sides: 20, square: 2.5, ends: ["open", "open"] }), (_x, y) => (y > 0.41 ? IRON_DARK : IRON), { shine: 0.55, crisp: true });

  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * TAU;
    const [sx, sz] = [Math.sin(a) * 0.185, Math.cos(a) * 0.14];
    if (Math.abs(sx) < 0.07) continue;
    rivetOut(k, [sx, 0.398, sz], [sx, 0, sz], 0.01, GOLD, 0.72);
  }

  // Front and back heraldic tabards in owner's banner colour, built with bevelled plate + vertical folds + gold trim frame.
  for (const zDir of [1, -1] as const) {
    k.group({ y: 0.375, z: zDir * 0.148, rx: -zDir * 0.12 }, () => {
      // Solid bevelled cloth tabard in bright owner colour.
      k.add(plate([[-0.064, 0.032], [-0.074, -0.132], [0, -0.172], [0.074, -0.132], [0.064, 0.032]], 0.016, 0.004), (x, y) => {
        const pleat = Math.cos(x * 80) * 0.06;
        return shade(banner, 1.04 + y * 0.28 + pleat);
      }, { shine: 0.2 });

      // Crisp 3D gold border frame protruding cleanly on the outer face (`zDir * 0.009`).
      const border: readonly V3[] = [
        [-0.064, 0.032, zDir * 0.009],
        [-0.074, -0.132, zDir * 0.009],
        [0, -0.172, zDir * 0.009],
        [0.074, -0.132, zDir * 0.009],
        [0.064, 0.032, zDir * 0.009],
        [-0.064, 0.032, zDir * 0.009],
      ];
      k.add(sweep(border.map((at): Ring => ({ at, w: 0.0075, h: 0.007 })), { sides: 6, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.75 });

      // Raised gold dwarven diamond emblem & top clasp boss clearly in front of the cloth face.
      k.add(plate([[0, 0.002], [0.025, -0.044], [0, -0.092], [-0.025, -0.044]], 0.008, 0.0025), GOLD, { z: zDir * 0.012, shine: 0.78 });
      k.add(lathe([[0.024, 0], [0.019, 0.007], [0.006, 0.014]], 12, { ends: ["open", 0.002] }), GOLD, { y: 0.022, z: zDir * 0.01, rx: zDir * HALF, shine: 0.8 });
    });
  }

  // Three-lame articulated hip tassets with raised gold lower V-trim & brass rivets.
  both((s) => {
    k.group({ x: s * 0.186, y: 0.39, ry: s * HALF }, () => {
      k.add(plate([[-0.064, 0.032], [-0.07, -0.02], [0, -0.034], [0.07, -0.02], [0.064, 0.032]], 0.016, 0.005), (_x, y) => shade(IRON, 1.02 + y * 1.4), { shine: 0.58 });
      k.add(plate([[-0.06, -0.012], [-0.066, -0.056], [0, -0.074], [0.066, -0.056], [0.06, -0.012]], 0.015, 0.004), IRON_DARK, { z: 0.005, shine: 0.55 });
      k.add(plate([[-0.054, -0.046], [-0.058, -0.088], [0, -0.114], [0.058, -0.088], [0.054, -0.046]], 0.013, 0.004), IRON, { z: 0.01, shine: 0.58 });
      const vTrim: readonly V3[] = [[-0.057, -0.088, 0.017], [0, -0.113, 0.017], [0.057, -0.088, 0.017]];
      k.add(sweep(vTrim.map((at): Ring => ({ at, w: 0.0065, h: 0.0055 })), { sides: 5, ends: [0.002, 0.002], side: [0, 0, 1] }), GOLD, { shine: 0.74 });
      for (const rx of [-0.04, 0, 0.04]) rivetOut(k, [rx, 0.012, 0.011], [0, 0, 1], 0.008, GOLD, 0.72);
    });
  });
}

function buildChestCore(k: Kit): void {
  // Three overlapping articulated belly lames with rolled edges & brass rivets.
  for (const [y, w, h] of [[0.428, 0.17, 0.142], [0.464, 0.194, 0.16], [0.498, 0.212, 0.172]] as const) {
    k.add(sweep([
      { at: [0, y - 0.02, 0.005], w: w + 0.008, h: h + 0.008 },
      { at: [0, y, 0.006], w: w + 0.006, h: h + 0.006 },
      { at: [0, y + 0.02, 0.006], w, h },
    ], { sides: 24, square: 2.5, ends: ["open", "open"] }), (_x, py) => (py < y - 0.009 ? IRON_DARK : shade(IRON, 0.96 + (py - y) * 3)), { shine: 0.56, crisp: true });
    for (const a of [-0.85, -0.42, 0, 0.42, 0.85]) {
      rivetOut(k, [Math.sin(a) * w * 1.03, y, 0.006 + Math.cos(a) * h * 1.03], [Math.sin(a), 0, Math.cos(a)], 0.008, GOLD, 0.72);
    }
  }

  // Sculpted iron-and-gold neck gorget collar.
  k.add(sweep([
    { at: [0, 0.772, 0.005], w: 0.168, h: 0.148 },
    { at: [0, 0.805, 0.014], w: 0.156, h: 0.138 },
    { at: [0, 0.828, 0.02], w: 0.142, h: 0.13 },
    { at: [0, 0.834, 0.02], w: 0.115, h: 0.105 },
  ], { sides: 22, ends: ["open", "open"] }), (_x, y) => (y > 0.818 ? GOLD : y < 0.79 ? IRON_DARK : IRON), { shine: 0.62, crisp: true });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    rivetOut(k, [Math.sin(a) * 0.15, 0.808, 0.014 + Math.cos(a) * 0.135], [Math.sin(a), 0.3, Math.cos(a)], 0.008, GOLD, 0.72);
  }

  // Main riveted iron barrel torso.
  k.add(sweep([
    { at: [0, 0.41, 0], w: 0.152, h: 0.126 },
    { at: [0, 0.52, 0.01], w: 0.218, h: 0.176 },
    { at: [0, 0.66, 0.008], w: 0.246, h: 0.186 },
    { at: [0, 0.76, -0.01], w: 0.202, h: 0.152 },
    { at: [0, 0.81, -0.02], w: 0.112, h: 0.1 },
  ], { sides: 28, square: 2.6, ends: ["open", 0] }), (_x, y) => shade(IRON, 0.9 + (y - 0.41) * 0.68), { shine: 0.55 });

  // Conforming curved pectoral armor ribs + over-the-shoulder leather straps with brass buckles.
  both((s) => {
    // Curved pectoral armor plate hugging the barrel torso on left and right of the furnace.
    const pecRings: Ring[] = [0.22, 0.48, 0.74, 0.96].map((a) => {
      const ang = s * a;
      return { at: [Math.sin(ang) * 0.226, 0.655 - Math.abs(a - 0.58) * 0.02, 0.008 + Math.cos(ang) * 0.176] as V3, w: 0.012, h: 0.044 - Math.abs(a - 0.58) * 0.022 };
    });
    k.add(sweep(pecRings, { sides: 8, ends: [0.004, 0.004], side: [0, 1, 0] }), IRON_LIGHT, { shine: 0.62 });
    rivetOut(k, [s * Math.sin(0.55) * 0.236, 0.655, 0.008 + Math.cos(0.55) * 0.184], [s * 0.5, 0, 1], 0.0085, GOLD, 0.74);

    // Over-the-shoulder leather & brass-buckled harness strap securing front chest to back boiler.
    k.add(sweep(smooth([
      { at: [s * 0.128, 0.72, 0.122], w: 0.022, h: 0.008 },
      { at: [s * 0.142, 0.785, 0.03], w: 0.022, h: 0.008 },
      { at: [s * 0.135, 0.75, -0.105], w: 0.022, h: 0.008 },
    ], 8), { sides: 8, ends: ["open", "open"] }), LEATHER);
    k.add(shape.box(0.036, 0.024, 0.014), GOLD, { x: s * 0.134, y: 0.742, z: 0.118, ry: s * 0.38, rx: -0.35, shine: 0.75 });
  });

  // Heavy riveted chest & waist iron strapping bands.
  for (const [y, w, h] of [[0.525, 0.218, 0.176], [0.712, 0.242, 0.184]] as const) {
    k.add(sweep([
      { at: [0, y - 0.016, 0.006], w: w * 0.99, h: h * 0.99 },
      { at: [0, y, 0.006], w: w + 0.008, h: h + 0.005 },
      { at: [0, y + 0.016, 0.006], w: w * 0.99, h: h * 0.99 },
    ], { sides: 24, square: 2.6, ends: ["open", "open"] }), IRON_DARK, { shine: 0.56 });
    for (const a of [-1.05, -0.68, -0.35, 0.35, 0.68, 1.05, Math.PI - 1.05, Math.PI - 0.65, Math.PI - 0.3, Math.PI + 0.3, Math.PI + 0.65, Math.PI + 1.05]) {
      rivetOut(k, [Math.sin(a) * w * 1.11, y, 0.006 + Math.cos(a) * h * 1.11], [Math.sin(a), 0, Math.cos(a)], 0.012, GOLD, 0.72);
    }
  }

  // Rear boiler door, hinges, latch, spoked pressure wheel, pressure gauge dial, pipes & lower ash vent.
  k.group({ y: 0.605, z: -0.176, ry: Math.PI }, () => {
    k.add(lathe([[0.092, 0], [0.092, 0.016], [0.072, 0.026], [0.056, 0.028]], 22, { ends: ["open", 0.005] }), (x, _y, z) => (Math.hypot(x, z) > 0.072 ? IRON_DARK : IRON_LIGHT), { rx: HALF, shine: 0.6, crisp: true });
    k.add(shape.box(0.036, 0.022, 0.016), IRON_DARK, { x: -0.078, y: 0.03, z: 0.018, shine: 0.5 });
    k.add(shape.box(0.036, 0.022, 0.016), IRON_DARK, { x: -0.078, y: -0.03, z: 0.018, shine: 0.5 });
    k.add(shape.box(0.026, 0.028, 0.018), GOLD, { x: 0.082, z: 0.02, shine: 0.72 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      rivetOut(k, [Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0.018], [0, 0, 1], 0.009, GOLD, 0.72);
    }
    k.add(sweep(Array.from({ length: 19 }, (_, i) => ({ at: [Math.cos((i / 18) * TAU) * 0.042, Math.sin((i / 18) * TAU) * 0.042, 0.046] as V3, w: 0.0085 })), { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.72 });
    for (const rz of [0, HALF, Math.PI / 4, -Math.PI / 4]) k.add(shape.box(0.078, 0.008, 0.008), GOLD, { z: 0.044, rz, shine: 0.68 });
    k.add(shape.cylinder(0.013, 0.013, 0.032, 10), IRON_DARK, { z: 0.033, rx: HALF, shine: 0.5 });
    rivetOut(k, [0, 0, 0.048], [0, 0, 1], 0.011, GOLD, 0.78);

    // Brass pressure gauge above the boiler door.
    k.group({ x: 0, y: 0.118, z: 0.005 }, () => {
      k.add(lathe([[0.028, 0], [0.028, 0.012], [0.021, 0.014]], 14, { ends: ["open", 0.002] }), (x, _y, z) => (Math.hypot(x, z) > 0.02 ? GOLD : 0xf4ecd8), { rx: HALF, shine: 0.72, crisp: true });
      k.add(shape.box(0.004, 0.016, 0.004), 0x2c221e, { x: 0.003, y: 0.004, z: 0.015, rz: -0.6 });
    });
  });

  // Lower rear ash-vent grille with glowing ember slit.
  k.group({ y: 0.495, z: -0.172, ry: Math.PI }, () => {
    k.add(shape.box(0.112, 0.05, 0.014), IRON_DARK, { shine: 0.5 });
    k.add(shape.box(0.088, 0.032, 0.008), FIRE, { z: 0.006, glow: true });
    for (const x of [-0.03, 0, 0.03]) k.add(shape.box(0.01, 0.044, 0.012), IRON, { x, z: 0.008, shine: 0.55 });
  });

  // Brass steam pipes curving from boiler into chimneys + chimney mounting brackets.
  both((s) => {
    k.add(sweep(smooth([
      { at: [s * 0.055, 0.64, -0.18], w: 0.014 },
      { at: [s * 0.095, 0.66, -0.198], w: 0.014 },
      { at: [s * 0.095, 0.74, -0.172], w: 0.013 },
    ], 10), { sides: 10, ends: ["open", "open"] }), GOLD, { shine: 0.72 });
    k.add(shape.box(0.026, 0.024, 0.06), IRON_DARK, { x: s * 0.095, y: 0.82, z: -0.125, shine: 0.55 });
  });

  // Chest furnace fire behind bolted iron grate (`HEART`, x2).
  k.group({ y: 0.6, z: 0.188, rx: -0.06 }, () => {
    k.part(HEART, [0, 0, 0], () => {
      k.add(plate(Array.from({ length: 20 }, (_, i): [number, number] => [Math.cos((i / 20) * TAU) * 0.09, Math.sin((i / 20) * TAU) * 0.09]), 0.014), (x, y) => {
        const d = Math.hypot(x, y);
        return d < 0.05 ? FIRE_HOT : d < 0.072 ? FIRE : 0xe35514;
      }, { glow: true, z: 0.004 });
      for (let i = 0; i < 7; i++) {
        const fx = (i - 3) * 0.02;
        const fh = 0.068 - Math.abs(i - 3) * 0.012;
        k.add(sweep([
          { at: [fx, -0.045, 0.011], w: 0.012, h: 0.008 },
          { at: [fx * 0.75, -0.005, 0.013], w: 0.01, h: 0.007 },
          { at: [fx * 0.5, -0.045 + fh, 0.011], w: 0.002, h: 0.002 },
        ], { sides: 5, ends: ["open", 0.002] }), Math.abs(i - 3) <= 1 ? FIRE_HOT : FIRE, { glow: true });
      }
    });
    k.add(sweep(Array.from({ length: 27 }, (_, i) => ({ at: [Math.cos((i / 26) * TAU) * 0.097, Math.sin((i / 26) * TAU) * 0.097, 0.011] as V3, w: 0.018, h: 0.014 })), { sides: 10, ends: ["open", "open"], side: [0, 0, 1] }), IRON_DARK, { shine: 0.6 });
    k.add(sweep(Array.from({ length: 27 }, (_, i) => ({ at: [Math.cos((i / 26) * TAU) * 0.084, Math.sin((i / 26) * TAU) * 0.084, 0.016] as V3, w: 0.0065, h: 0.0065 })), { sides: 6, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.75 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      rivetOut(k, [Math.cos(a) * 0.099, Math.sin(a) * 0.099, 0.022], [0, 0, 1], 0.008, GOLD, 0.75);
    }
    for (const x of [-0.046, 0, 0.046]) {
      const h = 0.168 - Math.abs(x) * 0.65;
      k.add(shape.box(0.012, h, 0.014), IRON_DARK, { x, z: 0.024, shine: 0.55 });
    }
    k.add(shape.box(0.165, 0.011, 0.013), IRON_DARK, { z: 0.025, shine: 0.55 });
  });

  // Twin tall tapered chimneys with riveted bands, flared soot-darkened rims & organic multi-lobed steam puffs.
  both((s) => {
    k.add(sweep([
      { at: [s * 0.09, 0.68, -0.14], w: 0.048 },
      { at: [s * 0.095, 0.84, -0.155], w: 0.04 },
      { at: [s * 0.095, 0.948, -0.165], w: 0.037 },
      { at: [s * 0.095, 0.968, -0.166], w: 0.055 },
      { at: [s * 0.095, 1.012, -0.168], w: 0.055 },
      { at: [s * 0.095, 1.014, -0.168], w: 0.033 },
    ], { sides: 18, ends: ["open", 0] }), (_x, y) => (y > 0.96 ? IRON_DARK : Math.abs(y - 0.84) < 0.014 ? GOLD : IRON), { shine: 0.52, crisp: true });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      rivetOut(k, [s * 0.095 + Math.cos(a) * 0.054, 0.988, -0.167 + Math.sin(a) * 0.054], [Math.cos(a), 0, Math.sin(a)], 0.006, GOLD, 0.68);
    }
  });

  k.part(SMOKE, [0, 0.95, -0.165], () => both((s) => {
    k.add(shape.rock(0.026, 1), 0xf4f1eb, { x: s * 0.095, y: 0.964, z: -0.166 });
    k.add(shape.rock(0.02, 1), 0xded9cf, { x: s * 0.084, y: 0.956, z: -0.174 });
    k.add(shape.rock(0.019, 1), 0xeae6de, { x: s * 0.106, y: 0.958, z: -0.158 });
    k.add(shape.rock(0.016, 1), 0xf7f5f0, { x: s * 0.092, y: 0.976, z: -0.164 });
  }));
}

function buildHead(k: Kit): void {
  k.part("head", [0, 0.8, 0.03], () => {
    stoneBlock(k, [
      [[0, 0.79, 0.035], 0.086, 0.08],
      [[0, 0.86, 0.045], 0.102, 0.094],
      [[0, 0.93, 0.03], 0.086, 0.078],
    ], PALE, { sides: 16, turn: Math.PI / 16 });

    // Heavy iron helmet dome with bevelled lower brow.
    k.add(sweep([
      { at: [0, 0.892, 0.042], w: 0.111, h: 0.102 },
      { at: [0, 0.934, 0.035], w: 0.102, h: 0.094 },
      { at: [0, 0.968, 0.028], w: 0.062, h: 0.056 },
    ], { sides: 20, turn: Math.PI / 20, ends: ["open", 0.01] }), (_x, y) => (y < 0.905 ? IRON_DARK : IRON), { shine: 0.62, facet: true, crisp: true });

    // Sculpted cheek guards hugging the sides of the head cleanly + ear bolts.
    both((s) => {
      k.add(plate([[-0.02, 0.034], [0.022, 0.034], [0.024, -0.026], [-0.012, -0.034]], 0.014, 0.004), IRON_DARK, { x: s * 0.096, y: 0.858, z: 0.076, ry: s * 0.92, shine: 0.58 });
      rivetOut(k, [s * 0.108, 0.91, 0.042], [s, 0, 0], 0.013, GOLD, 0.74);
      rivetOut(k, [s * 0.076, 0.902, 0.116], [s * 0.5, 0, 1], 0.008, GOLD, 0.74);
    });

    // Raised gold comb crest hugging the crown contour closely.
    k.add(sweep(smooth([
      { at: [0, 0.908, 0.14], w: 0.012, h: 0.011 },
      { at: [0, 0.954, 0.112], w: 0.014, h: 0.012 },
      { at: [0, 0.978, 0.035], w: 0.015, h: 0.013 },
      { at: [0, 0.956, -0.045], w: 0.012, h: 0.01 },
    ], 8), { sides: 6, ends: [0.004, 0.004], side: [1, 0, 0] }), GOLD, { shine: 0.74 });

    // Deep recessed eye-slit with large glowing furnace eyes + nasal divider.
    k.add(shape.box(0.148, 0.04, 0.024), 0x221d1b, { y: 0.873, z: 0.128 });
    k.add(shape.box(0.022, 0.044, 0.016), IRON_DARK, { y: 0.874, z: 0.138, shine: 0.6 });
    both((s) => {
      k.add(shape.box(0.042, 0.026, 0.014), 0xffb83a, { x: s * 0.037, y: 0.873, z: 0.137, glow: true });
      k.add(shape.box(0.022, 0.014, 0.008), 0xfff0a8, { x: s * 0.037, y: 0.873, z: 0.142, glow: true });
    });

    // Heavy bolted furnace-grille jaw guard.
    k.add(sweep([
      { at: [0, 0.796, 0.108], w: 0.07, h: 0.03 },
      { at: [0, 0.822, 0.115], w: 0.076, h: 0.034 },
      { at: [0, 0.846, 0.112], w: 0.072, h: 0.03 },
    ], { sides: 10, square: 6, ends: [0.004, 0.004] }), IRON, { shine: 0.56 });
    for (const x of [-0.036, -0.012, 0.012, 0.036]) {
      k.add(shape.box(0.01, 0.036, 0.012), 0x2d3238, { x, y: 0.822, z: 0.144 });
    }
    both((s) => rivetOut(k, [s * 0.062, 0.824, 0.134], [s * 0.3, 0, 1], 0.009, GOLD, 0.72));
  });
}

function buildArm(k: Kit, s: 1 | -1, banner: number): void {
  const shoulder: V3 = [s * 0.265, 0.72, -0.005];
  const elbow: V3 = [s * 0.36, 0.52, 0.015];
  const fist: V3 = [s * 0.37, 0.29, 0.07];

  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    stoneBlock(k, [
      [[s * 0.2, 0.72, -0.005], 0.09],
      [[s * 0.28, 0.725, -0.005], 0.125],
      [[s * 0.36, 0.69, 0], 0.085],
    ], STONE, { sides: 14, turn: Math.PI / 14 });

    // Layered banner-coloured dwarven pauldrons with fluted brass ribs, bevelled trim & finial.
    k.group({ x: s * 0.285, y: 0.75, z: -0.004, rz: -s * 0.42 }, () => {
      k.add(lathe([[0.152, -0.044], [0.156, -0.03], [0.138, 0.008]], 26, { ends: ["open", "open"] }), (_x, y) => (y < -0.036 ? IRON_DARK : IRON), { shine: 0.58 });
      k.add(lathe([[0.145, -0.002], [0.149, 0.006], [0.143, 0.018]], 26, { ends: ["open", "open"] }), GOLD, { shine: 0.72 });
      k.add(lathe([[0.141, 0.014], [0.128, 0.046], [0.11, 0.064]], 26, { ends: ["open", "open"] }), (_x, y) => shade(banner, y < 0.03 ? 0.88 : 1.06), { shine: 0.28 });
      k.add(lathe([[0.115, 0.056], [0.114, 0.067], [0.087, 0.089], [0.046, 0.102]], 26, { ends: ["open", 0.006] }), (_x, y) => (y < 0.063 ? GOLD : shade(banner, 1.1)), { shine: 0.3, crisp: true });
      for (const ry of [0, HALF]) {
        k.add(sweep([
          { at: [-0.112, 0.062, 0], w: 0.0065, h: 0.0055 },
          { at: [-0.075, 0.09, 0], w: 0.0065, h: 0.0055 },
          { at: [0, 0.105, 0], w: 0.0075, h: 0.0065 },
          { at: [0.075, 0.09, 0], w: 0.0065, h: 0.0055 },
          { at: [0.112, 0.062, 0], w: 0.0065, h: 0.0055 },
        ], { sides: 6, ends: ["open", "open"] }), GOLD, { ry, shine: 0.74 });
      }
      k.add(lathe([[0.034, 0.098], [0.028, 0.114], [0.012, 0.125]], 14, { ends: ["open", 0.006] }), GOLD, { shine: 0.78 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        rivetOut(k, [Math.cos(a) * 0.148, -0.018, Math.sin(a) * 0.148], [Math.cos(a), 0.3, Math.sin(a)], 0.01, GOLD, 0.72);
      }
    });

    // Clean armpit besagew roundel (separate iron disc + gold rim ring + brass spike boss — no jagged vertex-color teeth).
    k.group({ x: s * 0.222, y: 0.662, z: 0.12, ry: s * 0.34, rx: -0.16 }, () => {
      k.add(lathe([[0.036, 0], [0.032, 0.009], [0.008, 0.016]], 16, { ends: ["open", 0.002] }), IRON_DARK, { rx: HALF, shine: 0.62 });
      k.add(sweep(Array.from({ length: 17 }, (_, i) => ({ at: [Math.cos((i / 16) * TAU) * 0.038, Math.sin((i / 16) * TAU) * 0.038, 0.004] as V3, w: 0.006, h: 0.006 })), { sides: 6, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.74 });
      rivetOut(k, [0, 0, 0.015], [0, 0, 1], 0.011, GOLD, 0.78);
    });

    // Upper arm stone block.
    stoneBlock(k, [
      [between(shoulder, elbow, 0.25), 0.068],
      [between(shoulder, elbow, 0.75), 0.078],
      [elbow, 0.062],
    ], PALE, { sides: 14, turn: Math.PI / 14 });

    k.part(s > 0 ? "foreL" : "foreR", elbow, () => {
      // Sculpted iron elbow cop with winged outer plate & brass pivot bolt.
      k.group({ x: elbow[0], y: elbow[1], z: elbow[2] }, () => {
        k.add(new SphereGeometry(0.068, 16, 10), IRON, { shine: 0.6 });
        k.add(plate([[-0.038, 0.046], [-0.058, 0], [-0.038, -0.046], [0.012, -0.032], [0.012, 0.032]], 0.014, 0.005), IRON_LIGHT, { x: s * 0.058, ry: -s * 0.35, shine: 0.64 });
        rivetOut(k, [s * 0.068, 0, 0.008], [s, 0, 0.15], 0.012, GOLD, 0.75);
      });

      // Forearm stone vambrace + conforming flush iron reinforcement ribs + bolted band.
      stoneBlock(k, [
        [elbow, 0.062],
        [between(elbow, fist, 0.48), 0.102],
        [between(elbow, fist, 0.78), 0.092],
      ], STONE, { sides: 16, turn: Math.PI / 16 });
      for (const a of [0, s * 0.9, -s * 0.9]) {
        const p0 = elbow;
        const p1 = between(elbow, fist, 0.48);
        const p2 = between(elbow, fist, 0.78);
        k.add(sweep([
          { at: [p0[0] + Math.sin(a) * 0.055, p0[1], p0[2] + Math.cos(a) * 0.055], w: 0.01, h: 0.008 },
          { at: [p1[0] + Math.sin(a) * 0.094, p1[1], p1[2] + Math.cos(a) * 0.094], w: 0.013, h: 0.01 },
          { at: [p2[0] + Math.sin(a) * 0.085, p2[1], p2[2] + Math.cos(a) * 0.085], w: 0.01, h: 0.008 },
        ], { sides: 6, ends: ["open", "open"] }), IRON_DARK, { shine: 0.56 });
      }
      ironBand(k, elbow, fist, 0.5, 0.114, 0.024, 10);

      // Massive articulated stone-and-iron gauntlet fist.
      k.group({ x: fist[0], y: fist[1], z: fist[2], rx: -0.25 }, () => {
        k.add(lathe([[0.078, 0.048], [0.086, 0.068], [0.074, 0.082]], 16, { ends: ["open", "open"] }), IRON_DARK, { shine: 0.6 });
        k.add(sweep([
          { at: [0, -0.068, 0], w: 0.074, h: 0.084 },
          { at: [0, 0, 0], w: 0.095, h: 0.104 },
          { at: [0, 0.056, 0], w: 0.074, h: 0.084 },
        ], { sides: 12, turn: Math.PI / 12, square: 4.5, ends: [0.01, 0.01] }), stonePaint(PALE), { facet: true });

        // Curved bevelled iron knuckle guard across outer back of the hand.
        k.add(sweep([
          { at: [s * 0.072, -0.025, -0.08], w: 0.016, h: 0.028 },
          { at: [s * 0.088, -0.025, -0.025], w: 0.018, h: 0.032 },
          { at: [s * 0.088, -0.025, 0.025], w: 0.018, h: 0.032 },
          { at: [s * 0.072, -0.025, 0.08], w: 0.016, h: 0.028 },
        ], { sides: 6, ends: [0.004, 0.004], side: [1, 0, 0] }), IRON, { shine: 0.62 });

        // 4 bulky articulated stone fingers with iron knuckle rings & brass studs.
        for (let i = 0; i < 4; i++) {
          const fz = -0.069 + i * 0.046;
          rivetOut(k, [s * 0.096, -0.034, fz], [s, -0.2, 0], 0.013, GOLD, 0.74);
          k.add(sweep([
            { at: [s * 0.025, -0.054, fz], w: 0.022, h: 0.021 },
            { at: [-s * 0.038, -0.072, fz], w: 0.023, h: 0.021 },
            { at: [-s * 0.06, -0.098, fz], w: 0.019, h: 0.018 },
          ], { sides: 10, ends: ["open", 0.005], side: [0, 0, 1] }), i % 2 ? STONE : STONE_DARK, { facet: true });
          k.add(sweep([
            { at: [-s * 0.022, -0.068, fz], w: 0.025, h: 0.023 },
            { at: [-s * 0.042, -0.074, fz], w: 0.025, h: 0.023 },
          ], { sides: 10, ends: ["open", "open"], side: [0, 0, 1] }), IRON_DARK, { shine: 0.56 });
        }

        // Chunky articulated stone thumb with brass stud.
        k.add(sweep([
          { at: [-s * 0.034, 0.006, 0.082], w: 0.026, h: 0.023 },
          { at: [-s * 0.064, -0.024, 0.098], w: 0.024, h: 0.022 },
          { at: [-s * 0.056, -0.058, 0.086], w: 0.019, h: 0.018 },
        ], { sides: 10, ends: ["open", 0.005] }), STONE, { facet: true });
        rivetOut(k, [-s * 0.068, -0.022, 0.106], [-s, 0, 1], 0.01, GOLD, 0.74);
      });
    });
  });
}

function buildGolem(k: Kit, banner: number): void {
  both((s) => buildLeg(k, s));
  buildPelvis(k, banner);
  k.part("chest", [0, 0.42, 0], () => {
    buildChestCore(k);
    buildHead(k);
    both((s) => buildArm(k, s, banner));
  });
}

export const golem: Finished = {
  gait: GOLEM,
  build: buildGolem,
};
