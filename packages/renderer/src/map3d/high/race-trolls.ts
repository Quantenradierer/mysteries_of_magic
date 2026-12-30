// High-detail Trolls body (docs/art/high-detail.md): stooped mottled blue-green giant with bulbous hanging nose,
// scowling brows over amber eyes, curved tusks and teeth, long pointed ears, wild fiery red hair crest and
// cascading back mane, folded tunic with torn hide hem, tusk-buckled belt and pouch, clawed hands and splayed clawed feet.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { hair, inHead, mix, NONE } from "../figures/body";
import { tone } from "../figures/pelt";
import { both, DARK_LEATHER, DARK_STEEL, type EquipmentSet, LEATHER, type Race, shade, soldier, STEEL, withLeg } from "../figures/soldier";
import { TROLLS } from "../figures/trolls";

export const limit = 6500;

const SKIN = 0x6fae9f;
const SKIN_DARK = shade(SKIN, 0.8);
const SKIN_LIGHT = shade(SKIN, 1.12);
const NOSE = 0xa3b89a;
const NOSE_DARK = shade(NOSE, 0.82);
const HAIR = 0xc8562e;
const HAIR_ROOT = 0x8f3416;
const HAIR_TIP = 0xde6b3c;
const HIDE = 0x9a7850;
const TUSK = 0xf0e6c8;
const TUSK_ROOT = 0xc4b592;

const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

/** Subtle mottled troll hide shading for bare limbs and trunk skin. */
const skinCoat = (x: number, y: number, z: number): number => {
  const mottle = Math.max(0, Math.sin(x * 75 + y * 55) * Math.cos(z * 75 - y * 45)) * 0.26;
  return tone(SKIN, SKIN_DARK, mottle);
};

/** A swept fiery-orange hair tuft from root to tapered tip. */
function hairTuft(k: Kit, root: V3, mid: V3, tip: V3, w: number, flat = 0.72, sides = 6): void {
  const len = Math.hypot(tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]) || 1;
  k.add(sweep(smooth([
    { at: root, w, h: w * flat },
    { at: mid, w: w * 0.72, h: w * flat * 0.75 },
    { at: tip, w: 0.002, h: 0.002 },
  ], 5), { sides, ends: ["open", 0.002], side: [1, 0, 0] }), (x, y, z) => {
    const t = Math.min(1, Math.max(0, Math.hypot(x - root[0], y - root[1], z - root[2]) / len));
    return tone(HAIR_ROOT, HAIR_TIP, t);
  });
}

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
  ...TROLLS,
  fine: { sides: 14, rings: 10, sleeve: (c) => c },
  coat: skinCoat,

  head(k, m, covered) {
    inHead(k, m, () => {
      const n = covered === "helmet" ? 12 : 18;
      // Narrow-crowned heavy-jawed troll skull.
      k.add(sweep(smooth([
        { at: [0, -0.088, 0.03], w: 0.034, h: 0.028 },
        { at: [0, -0.06, 0.02], w: 0.056, h: 0.05 },
        { at: [0, -0.02, 0.006], w: 0.062, h: 0.062 },
        { at: [0, 0.024, 0], w: 0.057, h: 0.06 },
        { at: [0, 0.058, -0.008], w: 0.038, h: 0.044 },
      ], 9), { sides: n, ends: [0.006, 0.012] }), skinCoat);

      // Thick stooped neck angling forward into the hunched shoulders.
      k.group({ rx: 0.55 }, () => {
        k.add(sweep(smooth([
          { at: [0, -0.16, -0.012], w: 0.062, h: 0.058 },
          { at: [0, -0.095, -0.013], w: 0.054, h: 0.052 },
          { at: [0, -0.03, -0.014], w: 0.046, h: 0.045 },
        ], 6), { sides: 14, ends: ["open", "open"] }), shade(SKIN, 0.9));
      });

      // Signature huge bulbous hanging warty troll nose over the mouth.
      k.add(sweep(smooth([
        { at: [0, 0.018, 0.05], w: 0.013, h: 0.013 },
        { at: [0, -0.006, 0.088], w: 0.02, h: 0.021 },
        { at: [0, -0.029, 0.116], w: 0.031, h: 0.026 },
        { at: [0, -0.049, 0.112], w: 0.021, h: 0.018 },
      ], 8), { sides: 14, ends: ["open", 0.007] }), (_x, y, z) => (y < -0.038 && z > 0.095 ? NOSE_DARK : NOSE));
      // Nostril wings, pits underneath, and subtle warts on the nose.
      both((s) => {
        k.add(new SphereGeometry(0.008, 6, 4), NOSE_DARK, { x: s * 0.018, y: -0.042, z: 0.104, s: [0.9, 0.85, 1] });
        k.add(shape.gem(0.0042), 0x261e1a, { x: s * 0.012, y: -0.051, z: 0.106 });
      });
      k.add(new SphereGeometry(0.005, 5, 4), shade(NOSE, 0.88), { x: 0.014, y: -0.022, z: 0.125 });
      k.add(new SphereGeometry(0.004, 5, 4), shade(NOSE, 0.88), { x: -0.012, y: -0.012, z: 0.113 });

      // Wide mouth recess & jagged lower teeth between the tusks.
      k.add(sweep([
        { at: [-0.034, -0.06, 0.052], w: 0.0055, h: 0.006 },
        { at: [0, -0.063, 0.067], w: 0.0065, h: 0.0065 },
        { at: [0.034, -0.06, 0.052], w: 0.0055, h: 0.006 },
      ], { sides: 5, ends: [0.002, 0.002], side: [0, 1, 0] }), 0x3b221a);
      for (const x of [-0.017, -0.005, 0.007, 0.019]) {
        const z = 0.068 - x * x * 14;
        k.add(sweep([{ at: [x, -0.066, z], w: 0.004 }, { at: [x, -0.055, z + 0.002], w: 0.001 }], { sides: 4, ends: ["open", 0.001] }), TUSK);
      }

      both((s) => {
        // Heavy overhanging scowling brow ridge.
        k.add(sweep(smooth([
          { at: [s * 0.01, 0.016, 0.066], w: 0.007, h: 0.0065 },
          { at: [s * 0.03, 0.024, 0.061], w: 0.008, h: 0.0075 },
          { at: [s * 0.047, 0.02, 0.044], w: 0.007, h: 0.006 },
        ], 5), { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] }), SKIN_DARK);

        // Amber-gold troll eyes under brow ridge.
        if (covered === "helmet") {
          k.add(shape.gem(0.0125), 0xffd84a, { x: s * 0.027, y: 0.004, z: 0.06, s: [0.85, 1.3, 0.6] });
        } else {
          k.add(new SphereGeometry(0.012, 8, 5), 0x241c10, { x: s * 0.027, y: 0.004, z: 0.057, s: [1.05, 0.92, 0.55] });
          k.add(new SphereGeometry(0.009, 7, 5), 0xffd84a, { x: s * 0.027, y: 0.004, z: 0.0605, s: [0.95, 1.05, 0.55] });
          k.add(shape.gem(0.0038), 0x1c140a, { x: s * 0.027, y: 0.004, z: 0.0635, s: [0.7, 1.3, 0.5] });
          k.add(shape.gem(0.0024), 0xfff8dc, { x: s * 0.027 + 0.003, y: 0.007, z: 0.0645 });
        }

        // Curved ivory tusks jutting up from the lower jaw.
        k.add(sweep(smooth([
          { at: [s * 0.03, -0.074, 0.062], w: 0.01, h: 0.0095 },
          { at: [s * 0.035, -0.056, 0.074], w: 0.0085, h: 0.008 },
          { at: [s * 0.038, -0.036, 0.078], w: 0.006, h: 0.0058 },
          { at: [s * 0.04, -0.014, 0.078], w: 0.0018, h: 0.0018 },
        ], 6), { sides: 7, ends: ["open", 0.0015], side: [1, 0, 0] }), (_x, y) => tone(TUSK_ROOT, TUSK, Math.min(1, Math.max(0, (y + 0.07) * 20))), { shine: 0.25 });

        // Long sweeping troll ears with hollow rim, also under a helmet, + bone ear-ring on left ear.
        {
          k.add(sweep(smooth([
            { at: [s * 0.054, -0.004, -0.004], w: 0.022, h: 0.0095 },
            { at: [s * 0.09, 0.018, -0.016], w: 0.021, h: 0.009 },
            { at: [s * 0.128, 0.022, -0.032], w: 0.013, h: 0.0055 },
            { at: [s * 0.162, 0.012, -0.05], w: 0.003, h: 0.0025 },
          ], 7), { sides: 9, ends: ["open", 0.002], side: [0, 1, 0] }), (_x, _y, z) => (z > -0.018 ? shade(SKIN, 0.96) : SKIN_DARK));
          if (s > 0 && covered === "none") {
            k.add(shape.ring(0.009, 0.003), TUSK, { x: s * 0.095, y: 0.002, z: -0.015, ry: Math.PI / 2, rx: 0.3, shine: 0.25 });
          }
        }
      });

      // Wild fiery orange-red hair crest + flowing crown locks when not wearing a helmet.
      if (covered !== "helmet") {
        hair(k, smooth([
          { at: [0, 0.048, 0.018], w: 0.027, h: 0.022 },
          { at: [0, 0.068, -0.008], w: 0.034, h: 0.028 },
          { at: [0, 0.052, -0.04], w: 0.03, h: 0.026 },
        ], 5), HAIR, 12, ["open", "open"], 0.12, 0.002);
        hairTuft(k, [0, 0.048, 0.006], [0, 0.096, 0.016], [0, 0.136, 0.022], 0.021, 0.7);
        hairTuft(k, [-0.02, 0.044, -0.012], [-0.026, 0.096, -0.02], [-0.036, 0.138, -0.036], 0.02, 0.7);
        hairTuft(k, [0.02, 0.044, -0.016], [0.026, 0.092, -0.024], [0.036, 0.134, -0.04], 0.02, 0.7);
        hairTuft(k, [0, 0.038, -0.032], [0, 0.072, -0.064], [0, 0.098, -0.108], 0.022, 0.7);
        hairTuft(k, [0, 0.018, -0.044], [0, 0.016, -0.088], [0, -0.018, -0.122], 0.024, 0.7);
      }
    });
  },

  trunk(k, m, dress, mounted) {
    const { waist, chest, shoulder, unit: u, lean = 0 } = m;
    const hem = mounted ? waist.y - 0.045 * u : waist.y - 0.066 * u;
    const edge = 0.015 * u;
    const torn = 0.026 * u;
    const trimmed = hem + edge / 2 + (torn * 2) / 3;
    const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
    const hips: Ring = { at: [0, waist.y - 0.035 * u, 0], w: waist.w * 1.16, h: waist.h * 1.16 };
    const tunicColour = (_x: number, y: number): number => (!mounted && y < trimmed ? HIDE : dress.tunic);

    // Massive stooped tunic with subtle folds and hide collar trim.
    const upper = smooth([
      ...(mounted ? [hips] : []),
      middle,
      { at: [0, waist.y + (chest.y - waist.y) * 0.5, 0.002 + lean * 0.4], w: (waist.w + chest.w) * 0.5, h: (waist.h + chest.h) * 0.5 },
      { at: [0, chest.y, 0.003 + lean], w: chest.w, h: chest.h },
      { at: [0, shoulder.y + 0.004, lean], w: chest.w * 0.96, h: chest.h * 0.86 },
      { at: [0, shoulder.y + 0.036 * u, lean * 1.3], w: 0.052 * u, h: 0.047 * u },
    ], 11);
    k.add(folds(sweep(upper, { sides: 28, ends: ["open", "open"], square: 2.3 }), 5, (y) => 0.02 * Math.max(0, 1 - Math.abs(y - waist.y - 0.04 * u) / 0.04)), tunicColour, { crisp: true });
    k.add(lathe([[0.98, -0.006], [1.09, 0], [0.98, 0.006]], 20, { ends: ["open", "open"] }), HIDE, { y: shoulder.y + 0.032 * u, z: lean * 1.25, s: [0.055 * u, 1, 0.05 * u] });

    // Pleated ragged kilt/skirt over the hips, split onto legL & legR so knees never clip.
    if (!mounted) {
      const flare = 1.34;
      const sides = 28;
      const g = folds(sweep([
        { at: [0, hem, 0], w: waist.w * flare, h: waist.h * (flare + 0.05) },
        { at: [0, hem + edge + torn * 0.6, 0], w: waist.w * (flare - 0.03), h: waist.h * (flare + 0.01) },
        { at: [0, hem + edge + torn * 1.4, 0], w: waist.w * 1.24, h: waist.h * 1.26 },
        { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
        { ...middle, at: [0, waist.y - 0.012 * u, 0] },
      ], { sides, ends: ["open", "open"], square: 2.3, turn: 0 }), 6, (y) => 0.072 * Math.min(1, Math.max(0, (waist.y - 0.012 * u - y) / (waist.y - hem))));
      const p = g.getAttribute("position") as BufferAttribute;
      for (let i = 0; i < sides; i++) {
        if (i % 2 === 1 && Math.abs(p.getX(i)) > 0.02 * u) p.setY(i, p.getY(i) + torn * (i % 4 === 1 ? 0.92 : 0.56));
      }
      g.computeVertexNormals();
      halves(g).forEach((half, right) => k.follow(right ? "legR" : "legL", withLeg(m), () => k.add(half, tunicColour, { crisp: true })));
    }

    // Heavy hide belt with bone/tusk studs, carved open tusk buckle, hanging hide strap & pouch.
    const beltS: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
    k.add(lathe([[1, -0.015 * u], [1.07, -0.011 * u], [1.07, 0.011 * u], [1, 0.015 * u]], 22, { square: 2.3, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.009 * u ? shade(dress.belt, 0.8) : dress.belt), { y: waist.y, s: beltS });
    const front = waist.h * 1.13;
    for (let i = 0; i < 14; i++) {
      const a = ((i + 0.5) / 14) * Math.PI * 2;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      const [x, z] = [c * f * beltS[0] * 1.075, d * f * beltS[2] * 1.075];
      if (z < front * 0.78 || Math.abs(x) > 0.028 * u) {
        k.add(shape.gem(0.0044 * u), TUSK, { x, y: waist.y, z, shine: 0.3 });
      }
    }
    if (!mounted) {
      for (const [w, h, x, y] of [[0.038, 0.006, 0, 0.016], [0.038, 0.006, 0, -0.016], [0.006, 0.032, 0.016, 0], [0.006, 0.032, -0.016, 0], [0.017, 0.0045, 0.006, 0]] as const) {
        k.add(shape.box(w * u, h * u, 0.007 * u), TUSK, { x: x * u, y: waist.y + y * u, z: front, shine: 0.3 });
      }
      // Hanging hide belt tongue.
      k.add(sheet([
        [[0.024 * u, waist.y + 0.004 * u, front - 0.004], [0.038 * u, waist.y + 0.004 * u, front - 0.006]],
        [[0.028 * u, waist.y - 0.032 * u, front + 0.004], [0.042 * u, waist.y - 0.032 * u, front + 0.001]],
        [[0.032 * u, waist.y - 0.06 * u, front + 0.013], [0.042 * u, waist.y - 0.056 * u, front + 0.01]],
      ], 0.004), shade(dress.belt, 1.15));

      // Rough hide pouch with bone toggle on the right hip.
      k.group({ x: -waist.w * 0.88, y: waist.y - 0.025 * u, z: waist.h * 0.82, ry: -0.75, s: u }, () => {
        k.add(sweep([{ at: [0, -0.024, 0], w: 0.02, h: 0.013 }, { at: [0, -0.004, 0], w: 0.023, h: 0.016 }, { at: [0, 0.018, 0], w: 0.018, h: 0.011 }], { sides: 8, square: 3, ends: [0.003, 0.002] }), LEATHER);
        k.add(plate([[-0.02, 0.017], [-0.017, -0.004], [0, -0.012], [0.017, -0.004], [0.02, 0.017]], 0.005), DARK_LEATHER, { z: 0.016 });
        k.add(shape.gem(0.0055), TUSK, { y: -0.007, z: 0.021, shine: 0.3 });
      });
    }

    // Wild fiery orange-red back mane cascading down the stooped spine in sculpted layered locks.
    const manePlume = (y: number, z: number, len: number, pitch: number, w: number): void => {
      const mid: V3 = [0, y + Math.cos(pitch) * len * 0.52, z + Math.sin(pitch) * len * 0.52];
      const tip: V3 = [0, y + Math.cos(pitch - 0.25) * len, z + Math.sin(pitch - 0.25) * len];
      hair(k, smooth([
        { at: [0, y, z + 0.025], w: w * 1.15, h: w * 0.72 },
        { at: mid, w: w * 0.88, h: w * 0.55 },
        { at: tip, w: 0.004, h: 0.004 },
      ], 6), HAIR, 12, ["open", 0.004], 0.14, 0.003);
      both((s) => hairTuft(k, [s * w * 0.65, y, z + 0.015], [s * w * 0.75, mid[1] - 0.008, mid[2]], [s * w * 0.45, tip[1] - 0.012, tip[2] + 0.008], w * 0.4, 0.65, 5));
    };
    manePlume(shoulder.y + 0.05, lean * 0.7 - 0.005, 0.095, -1.05, 0.042);
    manePlume(shoulder.y + 0.022, lean - chest.h * 0.58, 0.095, -1.45, 0.044);
    manePlume(chest.y + 0.024, lean * 0.8 - chest.h * 0.82, 0.085, -1.85, 0.038);
  },

  hand(k, m, at, from) {
    const size = 0.033 * m.unit;
    const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
    k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
      const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
      k.add(new SphereGeometry(0.84, 9, 6), shade(SKIN, 0.9), { x: c * 0.28, z: d * 0.28, s: [1, 1.06, 1] });
      const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
        k.add(sweep([0, 0.34, 0.7, 1].map((t): Ring => {
          const e = wrist + a + (b - a) * t;
          const knuckle = t > 0.25 && t < 0.75 ? 1.16 : 1;
          return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.18) * knuckle };
        }), { sides: 6, ends: ["open", w * 0.48], side: [0, 1, 0] }), shade(SKIN, 0.96));
        const eTip = wrist + b;
        const eNext = wrist + b + (b - a) * 0.15;
        k.add(sweep([
          { at: [Math.cos(eTip) * r, y + rise, Math.sin(eTip) * r], w: w * 0.46 },
          { at: [Math.cos(eNext) * r * 0.86, y + rise - 0.06, Math.sin(eNext) * r * 0.86], w: 0.05 },
        ], { sides: 4, ends: ["open", 0.02], side: [0, 1, 0] }), TUSK_ROOT);
      };
      [-0.68, -0.24, 0.22, 0.66].forEach((y, i) => finger(y, 0.68, 3.9 - Math.abs(i - 1.6) * 0.15, 0.86, 0.26));
      finger(0.56, -0.38, -2.05, 0.92, 0.26, 0.15);
    });
  },

  foot(k, m, ankle, knee) {
    const [x, y, z] = ankle;
    const u = m.unit;
    const side = Math.sign(x) || 1;
    // Muscular mottled blue-green troll calf + leather ankle wrap.
    const calf = smooth([
      { at: [x, y - 0.014 * u, z], w: 0.022 * m.leg },
      { at: [mix(ankle, knee, 0.34)[0], mix(ankle, knee, 0.34)[1], mix(ankle, knee, 0.34)[2] - 0.002 * u], w: 0.028 * m.leg },
      { at: [mix(ankle, knee, 0.66)[0], mix(ankle, knee, 0.66)[1], mix(ankle, knee, 0.66)[2] - 0.005 * u], w: 0.0365 * m.leg },
      { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.0325 * m.leg },
    ], 7);
    k.add(sweep(calf, { sides: 14, ends: ["open", 0.014 * m.leg] }), skinCoat);
    k.add(sweep([
      { at: [x, y - 0.006 * u, z], w: 0.0245 * m.leg },
      { at: [mix(ankle, knee, 0.16)[0], mix(ankle, knee, 0.16)[1], mix(ankle, knee, 0.16)[2]], w: 0.0265 * m.leg },
    ], { sides: 10, ends: ["open", "open"] }), HIDE);

    // Wide clawed troll foot with 3 articulated toes, curved tusk claws, and heel spur.
    k.group({ x, y: y - 0.04 * u, z, ry: side * 0.22, s: u }, () => {
      k.add(sweep(smooth([
        { at: [0, 0.022, -0.028], w: 0.018 * m.leg, h: 0.018 },
        { at: [0, 0.024, 0.004], w: 0.026 * m.leg, h: 0.023 },
        { at: [0, 0.013, 0.028], w: 0.034 * m.leg, h: 0.013 },
      ], 5), { sides: 10, ends: [0.007, 0.006], square: 2.5 }), skinCoat);

      for (const i of [-1, 0, 1]) {
        const tx = i * 0.026 * m.leg;
        const len = 0.055 - Math.abs(i) * 0.007;
        const rot = i * 0.23;
        const toeEnd: V3 = [tx + Math.sin(rot) * 0.028, 0.011, 0.024 + Math.cos(rot) * (len - 0.024)];
        const clawEnd: V3 = [toeEnd[0] + Math.sin(rot) * 0.024, 0.004, toeEnd[2] + Math.cos(rot) * 0.024];
        k.add(sweep([
          { at: [tx * 0.65, 0.014, 0.022], w: 0.01 * m.leg, h: 0.009 },
          { at: mix([tx * 0.65, 0.014, 0.022], toeEnd, 0.55), w: 0.011 * m.leg, h: 0.0085 },
          { at: toeEnd, w: 0.008 * m.leg, h: 0.007 },
        ], { sides: 7, ends: ["open", 0.003] }), SKIN_DARK);
        k.add(sweep([
          { at: [toeEnd[0], toeEnd[1] - 0.001, toeEnd[2] - 0.002], w: 0.007 * m.leg, h: 0.006 },
          { at: mix(toeEnd, clawEnd, 0.55), w: 0.005 * m.leg, h: 0.005 },
          { at: clawEnd, w: 0.0012, h: 0.0012 },
        ], { sides: 5, ends: ["open", 0.001] }), (_px, _py, pz) => (pz > toeEnd[2] + 0.008 ? TUSK : TUSK_ROOT), { shine: 0.25 });
      }
      // Small heel spur claw.
      k.add(sweep([
        { at: [0, 0.013, -0.03], w: 0.0055, h: 0.0055 },
        { at: [0, 0.009, -0.048], w: 0.0015, h: 0.0015 },
      ], { sides: 4, ends: ["open", 0.001] }), TUSK_ROOT);
    });
  },

  own: {
    settlers: { covers: "helmet" },
    spearmen: { covers: "none", head: NONE },
    swordsmen: {
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe([[0.066, 0.034], [0.06, 0.064], [0.034, 0.09]], 12, { ends: ["open", 0.012] }), STEEL, { z: -0.006, facet: true, shine: 0.8 });
          k.add(lathe([[0.066, 0.028], [0.072, 0.036], [0.066, 0.048]], 12, { ends: ["open", "open"] }), DARK_STEEL, { z: -0.006, facet: true, shine: 0.7 });
          k.add(shape.cone(0.016, 0.055, 6), DARK_STEEL, { y: 0.122, z: -0.006, shine: 0.7 });
        });
      },
    },
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, TROLLS, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
