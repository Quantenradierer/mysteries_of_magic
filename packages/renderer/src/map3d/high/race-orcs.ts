// High-detail Orcs body (docs/art/high-detail.md): heavy jutting jaw with carved tusks and snaggleteeth,
// flared nostrils, scowling brow over fierce red eyes, pointed ears with iron ring, bound black topknot,
// broad folded tunic with torn hide hem, riveted belt with rough iron buckle and pouch, heavy articulated
// knuckles, and iron-cuffed boots.
import { fineCurvedBlade, fineRoundShield, ironPot } from "./fine-gear";
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { hair, inHead, mix } from "../figures/body";
import { ORCS } from "../figures/orcs";
import { tone } from "../figures/pelt";
import { both, DARK_LEATHER, DARK_STEEL, type EquipmentSet, LEATHER, type Race, shade, soldier, STEEL, withLeg } from "../figures/soldier";

export const limit = 6500;

const SKIN = 0x86b04c;
const SKIN_DARK = shade(SKIN, 0.78);
const SKIN_LIGHT = shade(SKIN, 1.1);
const TUSK = 0xf6ecd2;
const TUSK_ROOT = 0xcbb992;
const IRON = 0x86807c;
const IRON_DARK = 0x5c5754;
const HAIR = 0x35302c;
const HAIR_DARK = 0x201d1a;
const HIDE_TRIM = 0x6f4c32;

const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

/** Splits a symmetric skirt geometry into +x and -x halves so each thigh carries its own side. */
function halves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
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

/** Presses soft cloth folds into a skirt sweep. */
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

export const race: Race = {
  ...ORCS,
  fine: { sides: 14, rings: 10, sleeve: (c) => c },

  head(k, m, covered) {
    inHead(k, m, () => {
      const n = covered === "helmet" ? 12 : 18;
      // Brutal prognathic orc skull: wide jaw, heavy cheekbones, sloping forehead.
      k.add(sweep(smooth([
        { at: [0, -0.08, 0.03], w: 0.039, h: 0.035 },
        { at: [0, -0.056, 0.024], w: 0.064, h: 0.057 },
        { at: [0, -0.022, 0.012], w: 0.066, h: 0.062 },
        { at: [0, 0.022, 0], w: 0.063, h: 0.064 },
        { at: [0, 0.054, -0.006], w: 0.046, h: 0.05 },
      ], 9), { sides: n, ends: [0.006, 0.012] }), (_x, y, z) => {
        if (y < -0.055 && z > 0.02) return SKIN_DARK;
        if (y > 0.015 && z > 0.04) return SKIN_LIGHT;
        return SKIN;
      });

      // Thick muscular orc neck.
      if (covered !== "helmet") {
        k.add(sweep(smooth([
          { at: [0, -0.12, -0.03], w: 0.058, h: 0.054 },
          { at: [0, -0.075, -0.02], w: 0.055, h: 0.052 },
          { at: [0, -0.03, -0.012], w: 0.052, h: 0.048 },
        ], 6), { sides: 16, ends: ["open", "open"] }), SKIN_DARK);
      }

      // Broad flat orc nose with recessed dark nostrils & furrowed brow bridge.
      k.add(sweep(smooth([
        { at: [0, 0.008, 0.064], w: 0.012, h: 0.009 },
        { at: [0, -0.01, 0.075], w: 0.017, h: 0.012 },
        { at: [0, -0.022, 0.071], w: 0.014, h: 0.01 },
      ], 5), { sides: 10, ends: ["open", 0.004], square: 2.5 }), shade(SKIN, 0.9));
      both((s) => {
        k.add(new SphereGeometry(0.0056, 6, 4), SKIN_LIGHT, { x: s * 0.011, y: -0.015, z: 0.074, s: [0.85, 0.8, 0.75] });
        k.add(shape.gem(0.0038), 0x1e1812, { x: s * 0.011, y: -0.0175, z: 0.0775, s: [0.75, 0.85, 0.65] });
      });

      // Heavy overhanging scowling brow ridge + vertical frown creases between the brows.
      k.add(sweep(smooth([
        { at: [-0.056, 0.014, 0.044], w: 0.009, h: 0.008 },
        { at: [-0.028, 0.021, 0.064], w: 0.0115, h: 0.009 },
        { at: [0, 0.016, 0.073], w: 0.0125, h: 0.01 },
        { at: [0.028, 0.021, 0.064], w: 0.0115, h: 0.009 },
        { at: [0.056, 0.014, 0.044], w: 0.009, h: 0.008 },
      ], 11), { sides: 8, ends: [0.003, 0.003], side: [0, 1, 0] }), SKIN_DARK);
      if (covered !== "helmet") {
        both((s) => k.add(shape.box(0.004, 0.016, 0.006), SKIN_DARK, { x: s * 0.006, y: 0.024, z: 0.071, rz: -s * 0.15 }));
      }

      // Grimacing mouth recess + lower jaw lip ridge + upper and lower snaggleteeth.
      k.add(sweep([
        { at: [-0.036, -0.047, 0.062], w: 0.0065, h: 0.007 },
        { at: [0, -0.05, 0.079], w: 0.0075, h: 0.0075 },
        { at: [0.036, -0.047, 0.062], w: 0.0065, h: 0.007 },
      ], { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), 0x3b221a);
      k.add(sweep([
        { at: [-0.034, -0.059, 0.062], w: 0.006, h: 0.0055 },
        { at: [0, -0.062, 0.079], w: 0.007, h: 0.006 },
        { at: [0.034, -0.059, 0.062], w: 0.006, h: 0.0055 },
      ], { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), SKIN_LIGHT);

      for (const x of [-0.02, -0.007, 0.007, 0.02]) {
        const z = 0.08 - x * x * 14;
        k.add(sweep([
          { at: [x, -0.053, z], w: 0.0044 },
          { at: [x, -0.042, z + 0.002], w: 0.0012 },
        ], { sides: 5, ends: ["open", 0.001] }), TUSK, { shine: 0.25 });
      }
      for (const x of [-0.014, 0.014]) {
        const z = 0.08 - x * x * 14;
        k.add(sweep([
          { at: [x, -0.042, z], w: 0.0038 },
          { at: [x, -0.051, z + 0.002], w: 0.001 },
        ], { sides: 4, ends: ["open", 0.001] }), TUSK, { shine: 0.25 });
      }

      both((s) => {
        // Fierce red orc eyes under heavy brow (simplified under helmet).
        if (covered === "helmet") {
          k.add(shape.gem(0.0115), 0xd8341c, { x: s * 0.028, y: 0.0, z: 0.066, s: [0.85, 1.3, 0.6] });
        } else {
          k.add(new SphereGeometry(0.0115, 9, 6), 0x26120c, { x: s * 0.028, y: 0.001, z: 0.062, s: [1.05, 0.9, 0.55] });
          k.add(new SphereGeometry(0.0085, 8, 5), 0xd8341c, { x: s * 0.028, y: 0.0, z: 0.066, s: [0.95, 1.05, 0.55] });
          k.add(shape.gem(0.0036), 0x1c0804, { x: s * 0.028, y: 0.0, z: 0.0695, s: [0.7, 1.2, 0.5] });
          k.add(shape.gem(0.0024), 0xffcc99, { x: s * 0.028 + 0.003, y: 0.003, z: 0.0705 });
        }

        // Large curved upward-jutting ivory tusks.
        k.add(sweep(smooth([
          { at: [s * 0.034, -0.062, 0.074], w: 0.012, h: 0.011 },
          { at: [s * 0.038, -0.044, 0.087], w: 0.01, h: 0.0095 },
          { at: [s * 0.039, -0.022, 0.092], w: 0.007, h: 0.0068 },
          { at: [s * 0.037, 0.006, 0.091], w: 0.002, h: 0.002 },
        ], 7), { sides: 8, ends: ["open", 0.0015], side: [1, 0, 0] }), (_x, y) => tone(TUSK_ROOT, TUSK, Math.min(1, Math.max(0, (y + 0.06) * 20))), { shine: 0.3 });

        // Sculpted pointed orc ears with hollow rim ridge + dangling iron ear-ring on left ear.
        {
          k.add(sweep(smooth([
            { at: [s * 0.058, -0.012, 0], w: 0.024, h: 0.01 },
            { at: [s * 0.092, 0.004, -0.014], w: 0.02, h: 0.0085 },
            { at: [s * 0.122, 0.018, -0.03], w: 0.012, h: 0.0055 },
            { at: [s * 0.148, 0.03, -0.044], w: 0.003, h: 0.0025 },
          ], 7), { sides: 8, ends: ["open", 0.002], side: [0, 1, 0] }), (_x, _y, z) => (z > -0.016 ? shade(SKIN, 0.96) : SKIN_DARK));
          if (s > 0 && covered === "none") {
            k.add(shape.ring(0.01, 0.0032), IRON, { x: s * 0.092, y: -0.014, z: -0.01, ry: Math.PI / 2, rx: 0.35, shine: 0.65 });
          }
        }
      });

      // Bound black topknot cascading in sculpted locks down the back of the head when bareheaded.
      if (covered === "none") {
        k.add(lathe([[0.023, -0.008], [0.025, 0], [0.023, 0.008]], 12, { ends: ["open", "open"] }), LEATHER, { y: 0.058, z: -0.024, rx: -0.35 });
        k.add(lathe([[0.026, -0.003], [0.026, 0.003]], 12, { ends: ["open", "open"] }), IRON, { y: 0.058, z: -0.024, rx: -0.35, shine: 0.65 });
        hair(k, smooth([
          { at: [0, 0.052, -0.022], w: 0.022, h: 0.02 },
          { at: [0, 0.088, -0.034], w: 0.018, h: 0.017 },
          { at: [0, 0.092, -0.072], w: 0.027, h: 0.024 },
          { at: [0, 0.054, -0.106], w: 0.022, h: 0.019 },
          { at: [0, 0.008, -0.126], w: 0.004, h: 0.004 },
        ], 8), HAIR, 14, ["open", 0.003], 0.12, 0.002);
      }
    });
  },

  trunk(k, m, dress, mounted) {
    const { waist, chest, shoulder, unit: u, lean = 0 } = m;
    const hem = mounted ? waist.y - 0.045 * u : waist.y - 0.078 * u;
    const edge = 0.015 * u;
    const torn = 0.022 * u;
    const trimmed = hem + edge / 2 + (torn * 2) / 3;
    const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
    const hips: Ring = { at: [0, waist.y - 0.035 * u, 0], w: waist.w * 1.16, h: waist.h * 1.16 };
    const tunicColour = (_x: number, y: number): number => (!mounted && y < trimmed ? HIDE_TRIM : dress.tunic);

    // Broad muscular tunic with subtle folds and flush studded hide collar trim.
    const upper = smooth([
      ...(mounted ? [hips] : []),
      middle,
      { at: [0, waist.y + (chest.y - waist.y) * 0.5, 0.002 + lean * 0.4], w: (waist.w + chest.w) * 0.5, h: (waist.h + chest.h) * 0.5 },
      { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
      { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
      { at: [0, shoulder.y + 0.036 * u, lean * 1.3], w: 0.056 * u, h: 0.05 * u },
    ], 11);
    k.add(folds(sweep(upper, { sides: 28, ends: ["open", "open"], square: 2.3 }), 6, (y) => 0.02 * Math.max(0, 1 - Math.abs(y - waist.y - 0.04 * u) / 0.04)), tunicColour, { crisp: true });
    k.add(lathe([[0.98, -0.006], [1.09, 0], [0.98, 0.006]], 20, { ends: ["open", "open"] }), HIDE_TRIM, { y: shoulder.y + 0.032 * u, z: lean * 1.25, s: [0.059 * u, 1, 0.053 * u] });

    // Pleated ragged kilt/skirt over the hips, split onto legL & legR so knees never clip.
    if (!mounted) {
      const flare = 1.3;
      const sides = 28;
      const g = folds(sweep([
        { at: [0, hem, 0], w: waist.w * flare, h: waist.h * (flare + 0.05) },
        { at: [0, hem + edge + torn * 0.6, 0], w: waist.w * (flare - 0.03), h: waist.h * (flare + 0.01) },
        { at: [0, hem + edge + torn * 1.4, 0], w: waist.w * 1.22, h: waist.h * 1.24 },
        { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
        { ...middle, at: [0, waist.y - 0.012 * u, 0] },
      ], { sides, ends: ["open", "open"], square: 2.3, turn: 0 }), 6, (y) => 0.072 * Math.min(1, Math.max(0, (waist.y - 0.012 * u - y) / (waist.y - hem))));
      const p = g.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < sides; i++) {
        if (i % 2 === 1 && Math.abs(p.getX(i)) > 0.018 * u) p.setY(i, p.getY(i) + torn * (i % 4 === 1 ? 0.92 : 0.56));
      }
      g.computeVertexNormals();
      halves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(m), () => k.add(half, tunicColour, { crisp: true })));
    }

    // Heavy hide belt with forged iron rivets, rough iron buckle, hanging strap, and hip pouch.
    const beltS: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
    k.add(lathe([[1, -0.016 * u], [1.08, -0.012 * u], [1.08, 0.012 * u], [1, 0.016 * u]], 24, { square: 2.3, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.01 * u ? shade(dress.belt, 0.8) : dress.belt), { y: waist.y, s: beltS });
    const front = waist.h * 1.14;
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * Math.PI * 2;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      const [x, z] = [c * f * beltS[0] * 1.085, d * f * beltS[2] * 1.085];
      if (z < front * 0.78 || Math.abs(x) > 0.028 * u) {
        k.add(shape.gem(0.0046 * u), IRON, { x, y: waist.y, z, shine: 0.65 });
      }
    }
    if (!mounted) {
      for (const [w, h, x, y] of [[0.04, 0.0065, 0, 0.017], [0.04, 0.0065, 0, -0.017], [0.0065, 0.034, 0.017, 0], [0.0065, 0.034, -0.017, 0], [0.018, 0.0045, 0.006, 0]] as const) {
        k.add(shape.box(w * u, h * u, 0.0075 * u), IRON, { x: x * u, y: waist.y + y * u, z: front, shine: 0.65 });
      }
      // Heavy hide strap end hanging from the buckle.
      k.add(sheet([
        [[0.024 * u, waist.y + 0.004 * u, front - 0.004], [0.04 * u, waist.y + 0.004 * u, front - 0.006]],
        [[0.028 * u, waist.y - 0.032 * u, front + 0.004], [0.044 * u, waist.y - 0.032 * u, front + 0.001]],
        [[0.032 * u, waist.y - 0.062 * u, front + 0.014], [0.044 * u, waist.y - 0.056 * u, front + 0.011]],
      ], 0.0045), shade(dress.belt, 1.15));

      // Rough leather pouch with iron clasp on the right hip.
      k.group({ x: -waist.w * 0.88, y: waist.y - 0.025 * u, z: waist.h * 0.82, ry: -0.75, s: u }, () => {
        k.add(sweep([{ at: [0, -0.024, 0], w: 0.02, h: 0.013 }, { at: [0, -0.004, 0], w: 0.023, h: 0.016 }, { at: [0, 0.018, 0], w: 0.018, h: 0.011 }], { sides: 10, square: 3, ends: [0.003, 0.002] }), LEATHER);
        k.add(plate([[-0.02, 0.017], [-0.017, -0.004], [0, -0.012], [0.017, -0.004], [0.02, 0.017]], 0.005), DARK_LEATHER, { z: 0.016 });
        k.add(shape.gem(0.0055), IRON, { y: -0.007, z: 0.021, shine: 0.65 });
      });
    }
  },

  hand(k, m, at, from) {
    const size = 0.033 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.86, 10, 6), SKIN_DARK, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => void k.add(sweep([0, 0.25, 0.5, 0.75, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        const knuckle = t > 0.2 && t < 0.75 ? 1.16 : 1;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.16) * knuckle };
      }), { sides: 7, ends: ["open", w * 0.5], side: [0, 1, 0] }), SKIN);
      [-0.68, -0.24, 0.22, 0.66].forEach((y, i) => finger(y, 0.68, 3.95 - Math.abs(i - 1.6) * 0.15, 0.86, 0.27));
      finger(0.56, -0.38, -2.05, 0.92, 0.27, 0.15);
    });
  },

  foot(k, m, ankle, knee, dress, mounted) {
    const [x, y, z] = ankle;
    const u = m.unit;
    const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
    const on = (t: number, w: number, back = 0): Ring => ({ at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back], w: w * m.leg });
    // Heavy orc boot with iron-banded top cuff, dual shin straps, ankle folds and iron-shod toe.
    k.add(sweep([
      on(-0.14, 0.028),
      on(0.03, 0.03),
      on(0.14, 0.0275),
      on(0.25, 0.0305),
      ...(mounted ? [] : [on(0.55, 0.0345, 0.004)]),
      on(0.75, 0.0355, 0.002),
    ], { sides: 14, ends: ["open", "open"] }), dress.boots);
    // Iron-rimmed top cuff.
    k.add(sweep([
      on(0.68, 0.0385, 0.002),
      on(0.74, 0.0425, 0.001),
      on(0.95, 0.043),
      on(1, 0.039),
      on(0.98, 0.033),
    ], { sides: 14, ends: ["open", "open"] }), (_px, py) => (py > y + (top[1] - y) * 0.88 ? IRON : IRON_DARK), { shine: 0.55, crisp: true });
    // Shin straps + iron buckles.
    for (const t of [0.22, 0.42]) {
      k.add(sweep([on(t - 0.04, 0.034, 0.003), on(t, 0.0365, 0.003), on(t + 0.04, 0.035, 0.003)], { sides: 10, ends: ["open", "open"] }), DARK_LEATHER);
      k.add(shape.box(0.012, 0.012, 0.006), IRON, { x: on(t, 0).at[0], y: on(t, 0).at[1], z: on(t, 0).at[2] + 0.035 * m.leg, shine: 0.6 });
    }

    // Rivets round the iron cuff.
    if (!mounted) {
      const cuffAt = on(0.84, 0.043);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        k.add(shape.gem(0.0034), shade(IRON, 1.2), { x: cuffAt.at[0] + Math.cos(a) * cuffAt.w, y: cuffAt.at[1], z: cuffAt.at[2] + Math.sin(a) * cuffAt.w, shine: 0.7 });
      }
    }

    // Broad iron-toed orc boot foot on a thick lugged sole.
    k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.22, s: u }, () => {
      const shoe = smooth([
        { at: [0, 0.023, -0.031], w: 0.0215 * m.leg, h: 0.02 },
        { at: [0, 0.026, 0.004], w: 0.028 * m.leg, h: 0.025 },
        { at: [0, 0.021, 0.032], w: 0.0285 * m.leg, h: 0.02 },
        { at: [0, 0.018, 0.05], w: 0.027 * m.leg, h: 0.017 },
      ], 7);
      k.add(sweep(shoe, { sides: 12, ends: [0.008, 0.012], square: 2.6 }), (_px, _py, pz) => (pz > 0.028 ? IRON_DARK : shade(dress.boots, 0.9)), { shine: 0.35, crisp: true });
      k.add(sweep(shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.04] as V3, w: w * 1.1, h: 0.0045 })), { sides: 6, turn: Math.PI / 6, ends: [0.006, 0.012] }), 0x2e2520);
    });
  },

  own: {
    settlers: { covers: "hair" },
    swordsmen: {
      head: (k, f) => ironPot(k, f.m),
      weapon: (k) => fineCurvedBlade(k, { wide: 0.042, bend: 0.035, long: 0.31, notch: true }),
      left: (k, f) => fineRoundShield(k, f, 0.12, { rim: STEEL, boss: STEEL, spikes: 5 }),
    },
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, ORCS, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
