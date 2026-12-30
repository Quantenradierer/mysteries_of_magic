// Claw, the drake hero (docs/art/models-3d.md, F): rust-red scales, four horns, a coat of bronze scales, great wings and
// a heavy sword; an ember glows in his jaws.
import { type Kit, shape } from "../kit";
import { add, curve, drawnBack, letGo, poseOf } from "../motion";
import { dome, lathe, oval, plate, type Ring, sheet, sweep, type V3 } from "../shapes";
import { bareFoot, belt, eye, inHead, mix, point, tail } from "./body";
import type { Finished } from "./finished";
import { person, strand } from "./persons";
import { both, DARK_LEATHER, type EquipmentSet, fist, GOLD, type Measures, type Race, shade, soldier } from "./soldier";

const SCALE = 0xcc5c36;
const BELLY = 0xebc182;
const WING = 0x9c3f34;
const HORN = 0xf0e2c2;
const BRONZE = 0xc2934a;
const HALF = Math.PI / 2;

/** One wing: arm, four long fingers and the skin between them. */
function wing(k: Kit, m: Measures, s: 1 | -1): void {
  const at = (x: number, y: number, z: number): V3 => [s * x, m.shoulder.y + y, z];
  const [root, elbow, wrist] = [at(0.045, -0.01, -0.062), at(0.17, 0.1, -0.15), at(0.235, 0.29, -0.125)];
  const tips = [at(0.45, 0.36, -0.17), at(0.485, 0.14, -0.21), at(0.41, -0.06, -0.24), at(0.265, -0.155, -0.24)];
  const foot = at(0.035, -0.15, -0.085);
  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    k.add(sweep([{ at: root, w: 0.029 }, { at: mix(root, elbow, 0.55), w: 0.026 }, { at: elbow, w: 0.0185 }, { at: wrist, w: 0.0165 }], { sides: 8, ends: ["open", 0.008], side: [0, 0, 1] }), SCALE);
    k.soft((x) => (Math.abs(x) - 0.04) / 0.11, () => k.add(sheet([[wrist, mix(wrist, elbow, 0.5), elbow, mix(elbow, root, 0.5), root], [mix(wrist, tips[3]!, 0.55), at(0.2, 0.05, -0.2), at(0.155, -0.005, -0.18), at(0.1, -0.045, -0.14), mix(root, foot, 0.5)], [tips[3]!, at(0.2, -0.08, -0.225), at(0.165, -0.13, -0.19), at(0.095, -0.11, -0.145), foot]], 0.005), WING));
    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      const cut = (a: V3, b: V3): V3 => mix(mix(a, b, 0.5), wrist, 0.22);
      const edge = tips.flatMap((t, i) => (i < 3 ? [t, cut(t, tips[i + 1]!)] : [t]));
      // Between the fingers the skin hangs back a little.
      const row = (f: number): V3[] => edge.map((e, i) => { const p = mix(wrist, e, f); return i % 2 ? [p[0], p[1], p[2] - 0.022 * Math.sin(f * Math.PI)] : p; });
      k.add(sheet([row(0.02), row(0.4), row(0.75), row(1)], 0.005), WING);
      for (const tip of tips) k.add(sweep([{ at: wrist, w: 0.0125 }, { at: mix(wrist, tip, 0.5), w: 0.0095 }, { at: tip, w: 0.003 }], { sides: 5, ends: ["open", 0.004], side: [0, 0, 1] }), SCALE);
      k.add(point(wrist, [wrist[0] + s * 0.008, wrist[1] + 0.04, wrist[2] + 0.012], [wrist[0] - s * 0.006, wrist[1] + 0.082, wrist[2] + 0.03], 0.015, { sides: 6, side: [1, 0, 0] }), HORN, { shine: 0.4 });
    });
  });
}

const BODY: Race = {
  m: person(1.24, { hip: { x: 0.054, y: 0.212 }, shoulder: { x: 0.118, y: 0.386 }, lean: 0.012, reach: 0.184, arm: 1.25, leg: 1.25, chest: { y: 0.34, w: 0.108, h: 0.08 }, waist: { y: 0.258, w: 0.078, h: 0.062 }, head: { y: 0.488, z: 0.04, r: 0.067 } }),
  skin: SCALE,
  cloth: { legs: SCALE, boots: SCALE, belt: DARK_LEATHER },
  walk: "hover",
  head(k, m) {
    inHead(k, m, () => {
      k.add(sweep([{ at: [0, -0.066, -0.004], w: 0.04, h: 0.04 }, { at: [0, -0.026, 0], w: 0.059, h: 0.058 }, { at: [0, 0.02, 0], w: 0.062, h: 0.063 }, { at: [0, 0.052, -0.004], w: 0.047, h: 0.052 }], { sides: 12, ends: [0.004, 0.012] }), SCALE);
      k.add(sweep([{ at: [0, -0.15, -0.026], w: 0.056 }, { at: [0, -0.05, -0.008], w: 0.045 }], { sides: 10, ends: ["open", "open"] }), (_x, _y, z) => (z > 0.02 ? BELLY : SCALE));
      // Upper jaw with teeth and nostrils; the lower one opens.
      k.add(sweep([{ at: [0, -0.006, 0.03], w: 0.054, h: 0.034 }, { at: [0, -0.01, 0.085], w: 0.04, h: 0.026 }, { at: [0, -0.012, 0.14], w: 0.034, h: 0.023 }], { sides: 10, ends: ["open", 0.012], square: 2.5 }), SCALE);
      k.part("jaw", [0, -0.036, 0.02], () => {
        k.add(sweep([{ at: [0, -0.043, 0.018], w: 0.047, h: 0.019 }, { at: [0, -0.046, 0.08], w: 0.035, h: 0.014 }, { at: [0, -0.043, 0.13], w: 0.025, h: 0.011 }], { sides: 9, ends: ["open", 0.01], square: 2.5 }), BELLY);
        strand(k, [[0, -0.056, 0.09], [0, -0.08, 0.098], [0, -0.106, 0.09]], [0.011, 0.009, 0.002], HORN, { flat: 1, shine: 0.4 });
      });
      k.add(shape.ball(0.021, 8), 0xffa030, { y: -0.031, z: 0.09, s: [1.25, 0.6, 1.9], glow: true });
      for (const z of [0.09, 0.118, 0.142]) both((s) => k.add(shape.cone(0.0065, 0.024, 4), 0xfdf6e4, { x: s * (0.038 - (z - 0.09) * 0.16), y: -0.036, z, rx: Math.PI }));
      both((s) => {
        k.add(shape.ball(0.0075, 6), 0x5c2c18, { x: s * 0.015, y: 0.006, z: 0.144, s: [1, 0.8, 0.8] });
        eye(k, s, [0.045, 0.014, 0.05], 0xffd93c, 0.0165);
        k.add(shape.box(0.005, 0.026, 0.01), 0x1c1410, { x: s * 0.048, y: 0.014, z: 0.0645, ry: s * 0.2 });
        strand(k, [[s * 0.014, 0.026, 0.078], [s * 0.044, 0.038, 0.06], [s * 0.066, 0.05, 0.02]], [0.007, 0.0105, 0.004], shade(SCALE, 0.76), { flat: 1, side: [0, 1, 0] });
        // Two great horns up and back, two small ones below them.
        strand(k, [[s * 0.034, 0.044, -0.006], [s * 0.062, 0.088, -0.05], [s * 0.074, 0.142, -0.078], [s * 0.064, 0.2, -0.07]], [0.02, 0.018, 0.0125, 0.002], HORN, { flat: 1, sides: 7, shine: 0.4 });
        strand(k, [[s * 0.054, 0.008, -0.02], [s * 0.084, 0.022, -0.066], [s * 0.1, 0.056, -0.11]], [0.015, 0.0115, 0.002], HORN, { flat: 1, shine: 0.4 });
        k.add(sheet([[[s * 0.05, 0.0, 0.004], [s * 0.05, -0.03, 0.01], [s * 0.046, -0.06, 0.014]], [[s * 0.108, -0.004, -0.044], [s * 0.084, -0.036, -0.03], [s * 0.094, -0.082, -0.03]]], 0.005), WING);
      });
      for (const [y, z, h] of [[0.064, 0.036, 0.04], [0.074, 0.004, 0.056], [0.068, -0.034, 0.062], [0.036, -0.064, 0.056]] as const) k.add(shape.cone(0.017, h, 4), WING, { y, z, rx: -0.3 - (0.03 - z) * 9, s: [0.4, 1, 1.25] });
    });
  },
  trunk(k, m) {
    const { waist, chest, shoulder, unit: u, lean = 0 } = m;
    k.add(sweep([{ at: [0, waist.y - 0.03, 0], w: waist.w * 1.08, h: waist.h * 1.08 }, { at: [0, waist.y, 0], w: waist.w, h: waist.h }, { at: [0, chest.y - 0.02, lean], w: chest.w * 0.94, h: chest.h }, { at: [0, chest.y + 0.02, lean], w: chest.w, h: chest.h }, { at: [0, shoulder.y + 0.008, lean], w: chest.w * 0.92, h: chest.h * 0.84 }, { at: [0, shoulder.y + 0.04 * u, lean * 1.4], w: 0.05 * u, h: 0.048 * u }], { sides: 14, ends: ["open", "open"], square: 2.3 }), shade(BRONZE, 0.72), { shine: 0.4 });
    // Rows of lapped bronze scales over the breast.
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      const y = waist.y + 0.026 + t * (shoulder.y - waist.y - 0.03);
      const w = (waist.w + (chest.w - waist.w) * Math.min(1, t * 1.7)) * (t === 1 ? 0.93 : 1);
      const h = (waist.h + (chest.h - waist.h) * Math.min(1, t * 1.7)) * (t === 1 ? 0.93 : 1);
      for (let i = 0; i < 7; i++) {
        const a = (i - 3 + (r % 2) * 0.5) * 0.4;
        if (Math.abs(a) > 1.35) continue;
        const [p, q] = [0.021 + t * 0.006, 0.034];
        k.add(sheet([[[-p, 0.012, 0], [0, 0.016, 0.006], [p, 0.012, 0]], [[-p, -q * 0.45, 0.005], [0, -q * 0.5, 0.013], [p, -q * 0.45, 0.005]], [[-p * 0.2, -q, 0.006], [0, -q * 1.1, 0.012], [p * 0.2, -q, 0.006]]].reverse() as unknown as V3[][], 0), (i + r) % 3 ? BRONZE : shade(BRONZE, 1.22), { x: Math.sin(a) * w * 1.02, y, z: lean * (0.4 + t * 0.6) + Math.cos(a) * h * 1.04, ry: a, shine: 0.85 });
      }
    }
    belt(k, m, DARK_LEATHER, 14);
    k.add(dome(oval(0.036, 0.03, 10), 0.012, 0.006, 1), GOLD, { y: waist.y, z: waist.h * 1.12, shine: 0.85 });
  },
  hand(k, m, at, from) {
    // Bracers of bronze, clawed hands.
    k.add(sweep([{ at: mix(from, at, 0.12), w: 0.041 * m.arm }, { at: mix(from, at, 0.5), w: 0.036 * m.arm }, { at: mix(from, at, 0.8), w: 0.031 * m.arm }], { sides: 10, ends: [0, 0] }), BRONZE, { shine: 0.85 });
    for (const t of [0.14, 0.76]) k.add(sweep([{ at: mix(from, at, t - 0.03), w: (0.044 - t * 0.012) * m.arm }, { at: mix(from, at, t + 0.05), w: (0.044 - t * 0.012) * m.arm }], { sides: 10, ends: [0, 0] }), GOLD, { shine: 0.85 });
    fist(k, shade(SCALE, 0.94), 0.036 * m.unit, at, 8);
    if (at[0] > 0) for (let i = 0; i < 3; i++) k.add(shape.cone(0.01, 0.042, 5), HORN, { x: at[0] + (i - 1) * 0.024, y: at[1] - 0.006, z: at[2] + 0.052, rx: HALF + 0.35, ry: (i - 1) * 0.25, shine: 0.4 });
  },
  foot(k, m, ankle, knee) {
    bareFoot(k, m, ankle, knee, SCALE, { claw: HORN, wide: 1.2, long: 1.15 });
    k.add(sweep([{ at: mix(ankle, knee, 0.24), w: 0.034 * m.leg }, { at: mix(ankle, knee, 0.7), w: 0.0405 * m.leg }, { at: mix(ankle, knee, 1.05), w: 0.036 * m.leg }], { sides: 10, ends: [0, 0.012] }), BRONZE, { shine: 0.85 });
    k.add(point([knee[0], knee[1] - 0.004, knee[2] + 0.024], [knee[0], knee[1] + 0.014, knee[2] + 0.05], [knee[0], knee[1] + 0.048, knee[2] + 0.062], 0.018, { sides: 6, side: [1, 0, 0] }), GOLD, { shine: 0.85 });
  },
  extra(k, m, _dress, twist) {
    const u = m.unit;
    const line: V3[] = [[0, m.hip.y + 0.012, -0.04], [0, 0.17 * u, -0.12], [0, 0.115 * u, -0.2], [0.012, 0.09 * u, -0.28], [0.026, 0.1 * u, -0.36], [0.034, 0.15 * u, -0.425], [0.034, 0.2 * u, -0.45]];
    tail(k, line, 0.054 * u, (_x, _y, _z, n) => (n.y < -0.55 ? BELLY : SCALE), 9);
    k.group({ ry: twist * 0.7 }, () => both((s) => wing(k, m, s)));
  },
};

const KIT: EquipmentSet = {
  gait: {
    walk: "hover",
    strike: "slash",
    before: "breathe",
    own: {
      // He rears back, then the fire comes with open jaws and spread wings.
      before: (p) => {
        const up = drawnBack(p) * 0.35 - letGo(p) * 0.25;
        return add(poseOf({ walk: "hover", strike: "slash", before: "breathe" }, { before: p }), { jaw: { rx: drawnBack(p) * 0.2 + letGo(p) * 0.6 }, wingL: { rz: up }, wingR: { rz: -up } });
      },
      // The common stroke, with a roar.
      strike: (p) => add(poseOf({ walk: "march", strike: "slash" }, { strike: p * 0.84 }), { jaw: { rx: curve(p, [[0, 0], [0.28, 0.2], [0.5, 0.62], [0.68, 0.55], [0.9, 0], [1, 0]]) }, tail: { ry: curve(p, [[0, 0], [0.34, 0.3], [0.58, -0.35], [1, 0]]) } }),
    },
  },
  stance: { twist: -0.2, handR: [-0.52, -0.32, 0.56], handL: [0.52, -0.56, 0.42], elbowR: [-0.8, -0.6, -0.3], elbowL: [1, -0.2, -0.5], feet: { left: 0.04, right: -0.03 } },
  dress: (_banner, skin) => ({ sleeve: skin, cuff: skin }),
  covers: "none",
  shoulders: true,
  chest(k, f) {
    const { m, banner } = f;
    // Layered shoulder pieces, each with a horn on top.
    both((s) => k.group({ x: s * m.shoulder.x * 1.04, y: m.shoulder.y + 0.012, z: 0.004, rz: -s * 0.4 }, () => {
      for (let i = 2; i >= 0; i--) k.add(sweep([{ at: [s * i * 0.005, -0.026 - i * 0.026, 0], w: 0.066 - i * 0.004, h: 0.07 - i * 0.005 }, { at: [s * i * 0.005, -0.002 - i * 0.022, 0], w: 0.063 - i * 0.004, h: 0.067 - i * 0.005 }, { at: [s * i * 0.005, 0.026 - i * 0.022, 0], w: 0.042, h: 0.045 }], { sides: 10, ends: ["open", 0.012] }), i % 2 ? shade(BRONZE, 0.84) : BRONZE, { shine: 0.85 });
      k.add(sweep([{ at: [0, -0.032, 0], w: 0.069, h: 0.073 }, { at: [0, -0.02, 0], w: 0.07, h: 0.074 }], { sides: 10, ends: ["open", "open"] }), GOLD, { shine: 0.85 });
      strand(k, [[s * 0.004, 0.024, 0], [s * 0.026, 0.056, -0.006], [s * 0.03, 0.096, -0.01]], [0.016, 0.012, 0.002], HORN, { flat: 1, shine: 0.4 });
    }));
    // A sash of the owner's colour from the right shoulder to the left hip.
    const [w, h] = [m.chest.w, m.chest.h * 1.24];
    const line = (d: number): V3[] => [[-w * 0.74, m.shoulder.y + 0.03 + d * 0.3, 0.012], [-w * 0.58, m.chest.y + 0.038 + d, h * 0.86], [-0.012, m.chest.y - 0.012 + d, h * 1.06], [w * 0.52, m.waist.y + 0.034 + d, h * 0.86], [w * 0.78, m.waist.y + 0.006 + d * 0.6, h * 0.3]];
    k.add(sheet([line(0.027), line(0), line(-0.027)], 0.007), banner);
  },
  leg(k, f, side) {
    // Hangings of the owner's colour before and behind, bronze plates on the hips.
    const { m, banner } = f;
    const { waist, unit: u } = m;
    k.soft((_x, y) => Math.min(1, Math.max(0, (waist.y - y) / 0.1)) * 0.6, () => {
      for (const front of [1, -1]) {
        const rows = [1, 0.9, 0.5, 0].map((t) => [0, 0.5, 1].map((a): V3 => [side * a * (0.048 + t * 0.014), waist.y - t * 0.19 * u * (1 - a * 0.16), front * (waist.h * (1.12 + t * 0.62) - a * 0.008 + (a === 0.5 ? 0.006 * t : 0))]));
        k.add(sheet(side * front > 0 ? rows : rows.map((r) => r.reverse()), 0.006), (_x, y) => (y < waist.y - 0.158 * u ? GOLD : banner), { crisp: true });
      }
      for (let i = 1; i >= 0; i--) {
        const row = (t: number): V3[] => [0.72, 1.2, 1.7, 2.2].map((a): V3 => [side * Math.sin(a) * waist.w * (1.16 + t * 0.44), waist.y - 0.006 - t * 0.12 * u, Math.cos(a) * waist.h * (1.12 + t * 0.42)]);
        const rows = [row(0.45 * i + 0.58), row(0.45 * i)];
        k.add(sheet(side > 0 ? rows : rows.map((r) => r.reverse()), 0.008), i ? shade(BRONZE, 0.86) : BRONZE, { shine: 0.85 });
      }
    });
  },
  weapon(k) {
    // A heavy blade, broad towards the tip, with two notches.
    k.group({ rx: 0.28, rz: 0.2, ry: -0.5 }, () => {
      const blade: [number, number][] = [[-0.02, 0.05], [0.02, 0.05], [0.026, 0.16], [0.037, 0.285], [0.03, 0.33], [-0.016, 0.395], [-0.028, 0.3], [-0.018, 0.276], [-0.028, 0.23], [-0.018, 0.206], [-0.024, 0.15]];
      k.add(plate(blade, 0.019, 0.007), (x) => (x > 0.014 ? 0xf0dcc4 : 0xd8a878), { shine: 0.95 });
      k.add(plate([[-0.006, 0.06], [0.006, 0.06], [0.009, 0.27], [0, 0.29], [-0.005, 0.27]], 0.0225), GOLD, { shine: 0.85 });
      both((s) => strand(k, [[0, 0.04, 0], [s * 0.042, 0.044, 0], [s * 0.07, 0.074, 0]], [0.015, 0.0135, 0.003], GOLD, { flat: 1, side: [0, 1, 0], shine: 0.85 }));
      k.add(lathe([[0.013, -0.055], [0.0145, 0.036]], 8), DARK_LEATHER);
      k.add(shape.ball(0.021, 8), GOLD, { y: -0.066, shine: 0.85 });
      k.add(sweep([{ at: [0, 0.05, 0.012], w: 0.012 }, { at: [0, 0.05, -0.012], w: 0.012 }] as Ring[], { sides: 7 }), 0xc8402f, { shine: 0.4 });
    });
  },
};

export const claw: Finished = { gait: { ...KIT.gait }, build: (k, banner) => soldier(k, BODY, KIT, banner), wide: true, lift: 0.16 };
