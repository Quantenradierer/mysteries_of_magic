// Very-high-detail War Trolls: hulking armored troll with high-subdivision crossed-band riveted iron pot helm
// and top finial, scalloped mail aventail, ringed bone helmet horns, warty drooping nose and four tusks, three
// riveted iron belly hoops, breastplate and buckled backplate, dual-lame spiked pauldrons with iron spike sockets,
// contoured elbow couters and mail-and-plate forearms, 16x17 pleated banner loincloths, iron greaves with spiked
// knee-cops, three-toed clawed feet, and massive two-handed fuller-grooved notched battle axe.
import { SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix, point } from "../body";
import type { Finished } from "../finished";
import { HALBERDIERS } from "../sets-arms";
import { both, type Measures, shade, spike } from "../soldier";
import { warTrolls as ordinary } from "../war-trolls";

const SKIN = 0x6fae9f;
const NOSE = 0xa3b89a;
const TUSK = 0xf0e6c8;
const IRON = 0x9298a2;
const DARK_IRON = 0x666c77;
const MAIL = 0x7c828c;
const RUST = 0xa5673c;
const WOOD = 0x82603e;
const DARK_LEATHER = 0x5c3e2a;
const TUNIC = 0x7a5a3c;
const EDGE = 0xe3e7ea;

const M: Measures = {
  unit: 1.28,
  hip: { x: 0.068, y: 0.268 },
  thigh: 0.116,
  shin: 0.104,
  shoulder: { x: 0.15, y: 0.505, z: 0.04 },
  upper: 0.148,
  fore: 0.15,
  head: { y: 0.604, z: 0.122, r: 0.073 },
  chest: { y: 0.445, w: 0.136, h: 0.104 },
  waist: { y: 0.328, w: 0.096, h: 0.078 },
  arm: 1.5,
  leg: 1.42,
  lean: 0.04,
};

const STANCE = {
  ...HALBERDIERS.stance,
  twist: -0.5,
  handR: [0.14, -0.26, 0.62] as V3,
  onShaft: [0.24, -0.43, 0.04] as V3,
  feet: { left: 0.07, right: -0.06 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

const links = (colour: number, cell = 0.009, round = 20) => (x: number, y: number, z: number): number =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / (Math.PI * 2) + 1) * round)) % 2 ? 0.85 : 1.12);

/** Sculpted troll head with warty drooping nose, four tusks, pointed ears, golden eyes, and crossed-band iron pot helm. */
function buildHead(k: Kit): void {
  inHead(k, M, () => {
    k.add(sweep(smooth([
      { at: [0, -0.088, 0.03], w: 0.035, h: 0.029 },
      { at: [0, -0.06, 0.02], w: 0.056, h: 0.05 },
      { at: [0, -0.02, 0.006], w: 0.062, h: 0.062 },
      { at: [0, 0.024, 0], w: 0.057, h: 0.06 },
      { at: [0, 0.058, -0.008], w: 0.038, h: 0.044 },
    ], 26), { sides: 38, ends: [0.006, 0.012] }), SKIN);

    k.add(sweep(smooth([
      { at: [0, 0.018, 0.05], w: 0.013, h: 0.013 },
      { at: [0, -0.008, 0.09], w: 0.02, h: 0.021 },
      { at: [0, -0.03, 0.115], w: 0.031, h: 0.026 },
      { at: [0, -0.048, 0.112], w: 0.021, h: 0.018 },
    ], 22), { sides: 28, ends: ["open", 0.006] }), (_x, y, z) => (z > 0.105 && y < -0.02 ? shade(NOSE, 0.94) : NOSE));
    k.add(new SphereGeometry(0.007, 12, 8), shade(NOSE, 0.88), { x: -0.016, y: -0.022, z: 0.11 });
    k.add(new SphereGeometry(0.0055, 12, 8), shade(NOSE, 0.9), { x: 0.018, y: -0.034, z: 0.108 });
    k.add(new SphereGeometry(0.0045, 10, 7), shade(NOSE, 0.86), { x: 0.006, y: -0.018, z: 0.114 });

    both((s) => {
      k.add(new SphereGeometry(0.014, 18, 12), 0x222e28, { x: s * 0.026, y: 0.004, z: 0.058, s: [0.9, 1.15, 0.65] });
      k.add(new SphereGeometry(0.0125, 20, 14), 0xffd84a, { x: s * 0.027, y: 0.004, z: 0.06, s: [0.88, 1.15, 0.62] });
      k.add(new SphereGeometry(0.0055, 12, 8), 0x22160c, { x: s * 0.027, y: 0.004, z: 0.066, s: [0.6, 1.1, 0.5] });
      k.add(sweep(smooth([
        { at: [s * 0.01, 0.016, 0.066], w: 0.007, h: 0.006 },
        { at: [s * 0.03, 0.024, 0.062], w: 0.009, h: 0.007 },
        { at: [s * 0.048, 0.02, 0.046], w: 0.007, h: 0.005 },
      ], 14), { sides: 14, ends: [0.003, 0.003] }), shade(SKIN, 0.78));

      k.add(sweep(smooth([
        { at: [s * 0.03, -0.074, 0.062], w: 0.0105 },
        { at: [s * 0.036, -0.05, 0.078], w: 0.009 },
        { at: [s * 0.04, -0.014, 0.078], w: 0.002 },
      ], 16), { sides: 18, ends: ["open", "open"], side: [1, 0, 0] }), TUSK);
      k.add(point([s * 0.018, -0.068, 0.066], [s * 0.02, -0.055, 0.076], [s * 0.021, -0.038, 0.076], 0.0055, { sides: 16, side: [1, 0, 0], full: 0.85 }), TUSK);

      k.add(sweep(smooth([
        { at: [s * 0.054, -0.004, -0.004], w: 0.024, h: 0.01 },
        { at: [s * 0.112, 0.026, -0.024], w: 0.022, h: 0.009 },
        { at: [s * 0.164, 0.012, -0.05], w: 0.002, h: 0.002 },
      ], 18), { sides: 22, ends: ["open", "open"], side: [0, 1, 0] }), shade(SKIN, 0.94));
      k.add(shape.box(0.05, 0.005, 0.008), shade(SKIN, 0.72), { x: s * 0.104, y: 0.014, z: -0.02, ry: s * 0.35, rz: s * 0.22 });
    });

    // Riveted iron pot helm with rusty brow rim, crossed crown bands, top finial spike, and scalloped mail aventail.
    k.add(sweep(smooth([
      { at: [0, 0.018, -0.006], w: 0.075, h: 0.077 },
      { at: [0, 0.05, -0.008], w: 0.073, h: 0.075 },
      { at: [0, 0.08, -0.01], w: 0.054, h: 0.057 },
      { at: [0, 0.098, -0.01], w: 0.028, h: 0.03 },
    ], 32), { sides: 64, ends: ["open", 0.006] }), IRON, { shine: 0.68 });
    k.add(lathe([[0.076, 0.01], [0.086, 0.022], [0.076, 0.036]], 44, { ends: ["open", "open"] }), RUST, { z: -0.006, shine: 0.45 });
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      k.add(new SphereGeometry(0.0045, 10, 7), EDGE, { x: Math.cos(a) * 0.085, y: 0.022, z: Math.sin(a) * 0.085 - 0.006, shine: 0.8 });
    }
    // Crossed riveted iron bands over the helm crown + top spike finial.
    const arcZ = Array.from({ length: 25 }, (_, i) => {
      const a = 0.25 + (i / 24) * 2.75;
      return [0, 0.018 + Math.sin(a) * 0.089, -0.008 + Math.cos(a) * 0.083] as V3;
    });
    k.add(sweep(arcZ.map((at) => ({ at, w: 0.011, h: 0.008 })), { sides: 14, ends: [0, 0] }), RUST, { shine: 0.48 });
    const arcX = Array.from({ length: 25 }, (_, i) => {
      const a = 0.35 + (i / 24) * 2.44;
      return [Math.cos(a) * 0.08, 0.018 + Math.sin(a) * 0.088, -0.008] as V3;
    });
    k.add(sweep(arcX.map((at) => ({ at, w: 0.009, h: 0.006 })), { sides: 14, ends: [0, 0], side: [0, 0, 1] }), DARK_IRON, { shine: 0.65 });
    for (let i = 2; i < arcZ.length - 2; i += 4) {
      const p = arcZ[i]!;
      k.add(new SphereGeometry(0.0045, 10, 7), EDGE, { x: p[0], y: p[1] + 0.005, z: p[2], shine: 0.8 });
    }
    k.add(lathe([[0.018, 0.102], [0.014, 0.114], [0.002, 0.145]], 24, { ends: ["open", 0.002] }), DARK_IRON, { z: -0.008, shine: 0.72 });

    // Scalloped mail aventail with relief rings protecting neck and shoulders.
    const mail = sweep(smooth([
      { at: [0, -0.1, -0.03], w: 0.08, h: 0.056 },
      { at: [0, -0.05, -0.026], w: 0.072, h: 0.056 },
      { at: [0, 0.02, -0.022], w: 0.073, h: 0.061 },
    ], 40).map((r, i) => (i > 0 && i < 39 ? { ...r, w: r.w * (i % 2 ? 1.02 : 0.98) } : r)), { sides: 60, ends: ["open", "open"] });
    const mp = mail.getAttribute("position");
    for (let i = 0; i < 60; i++) mp.setY(i, mp.getY(i) + Math.cos((i / 60) * Math.PI * 16) * 0.008);
    mail.computeVertexNormals();
    k.add(mail, links(MAIL, 0.0065, 22), { shine: 0.4, crisp: true });

    // Ringed bone helmet horns in riveted rusty iron sockets.
    both((s) => {
      const hornRings = smooth([
        { at: [s * 0.062, 0.05, -0.006], w: 0.024 },
        { at: [s * 0.104, 0.058, 0], w: 0.022 },
        { at: [s * 0.138, 0.09, 0.012], w: 0.0165 },
        { at: [s * 0.152, 0.138, 0.024], w: 0.0095 },
        { at: [s * 0.144, 0.188, 0.036], w: 0.0015 },
      ], 48).map((r, i) => (i > 6 && i < 42 ? { ...r, w: r.w * (i % 2 ? 1.07 : 0.94) } : r));
      k.add(sweep(hornRings, { sides: 40, ends: ["open", "open"], side: [0, 0, 1] }), (x) => (Math.abs(x) < 0.09 ? shade(TUSK, 0.78) : TUSK), { shine: 0.25 });
      k.add(sweep([
        { at: [s * 0.062, 0.049, -0.006], w: 0.03 },
        { at: [s * 0.086, 0.055, -0.003], w: 0.028 },
      ], { sides: 26, ends: ["open", 0], side: [0, 0, 1] }), RUST, { shine: 0.45 });
    });
  });
}

function buildTrunk(k: Kit): void {
  const { waist, chest, shoulder, unit, lean = 0 } = M;
  k.add(sweep(smooth([
    { at: [0, waist.y - 0.05 * unit, 0], w: waist.w * 1.24, h: waist.h * 1.26 },
    { at: [0, waist.y, 0], w: waist.w * 1.1, h: waist.h * 1.1 },
    { at: [0, chest.y, lean], w: chest.w, h: chest.h },
    { at: [0, shoulder.y + 0.04 * unit, lean * 1.3], w: 0.05 * unit, h: 0.046 * unit },
  ], 22), { sides: 36, ends: ["open", "open"], square: 2.3 }), TUNIC);
}

/** Three riveted belly hoops, sculpted breastplate/backplate, pleated banner loincloths, and spiked pauldrons with sockets. */
function buildChestArmor(k: Kit, banner: number, trunkTurn: number): void {
  const { chest, waist, shoulder, unit: u, lean = 0 } = M;
  k.group({ ry: trunkTurn }, () => {
    const back = (y: number): number => lean * (Math.min(1, (y - waist.y) / (chest.y - waist.y)) - 1);
    const hoops = [waist.y - 0.024, waist.y + 0.008, waist.y + 0.04];
    hoops.forEach((y, i) => {
      const w0 = waist.w * (1.27 + i * 0.05);
      const h0 = waist.h * (1.3 + i * 0.07);
      k.add(sweep(smooth([
        { at: [0, y, back(y)], w: w0, h: h0 },
        { at: [0, y + 0.01, back(y)], w: w0, h: h0 },
        { at: [0, y + 0.044, back(y)], w: waist.w * (1.16 + i * 0.08), h: waist.h * (1.18 + i * 0.1) },
      ], 14), { sides: 60, ends: ["open", "open"], square: 2.4 }), (_x, py) => (py < y + 0.011 ? RUST : i === 1 ? shade(IRON, 0.9) : IRON), { crisp: true, shine: 0.62 });
      for (let r = 0; r < 18; r++) {
        const a = ((r + 0.5) / 18) * Math.PI * 2;
        const [c, d] = [Math.cos(a), Math.sin(a)];
        const f = (Math.abs(c) ** 2.4 + Math.abs(d) ** 2.4) ** (-1 / 2.4);
        k.add(new SphereGeometry(0.0055, 10, 7), EDGE, { x: c * f * w0, y: y + 0.018, z: back(y) + d * f * h0, shine: 0.78 });
      }
    });

    const low = waist.y + 0.074;
    k.add(sweep(smooth([
      { at: [0, low, back(low)], w: chest.w * 1.02, h: chest.h * 1.1 },
      { at: [0, low + 0.013, back(low) * 0.8], w: chest.w * 1.05, h: chest.h * 1.14 },
      { at: [0, chest.y + 0.006, 0.004], w: chest.w * 1.11, h: chest.h * 1.24 },
      { at: [0, shoulder.y + 0.006, 0], w: chest.w * 1.03, h: chest.h * 1.06 },
      { at: [0, shoulder.y + 0.036, 0], w: 0.078 * u, h: 0.072 * u },
      { at: [0, shoulder.y + 0.05, 0.004], w: 0.07 * u, h: 0.066 * u },
    ], 28), { sides: 64, ends: ["open", "open"], square: 2.4 }), (_x, y) => (y < low + 0.013 || y > shoulder.y + 0.037 ? RUST : IRON), { crisp: true, shine: 0.72 });
    k.add(plate([[-0.014, -0.064], [0.014, -0.064], [0.02, 0.05], [0, 0.068], [-0.02, 0.05]], 0.014, 0.004), DARK_IRON, { y: chest.y - 0.002, z: chest.h * 1.21, shine: 0.58 });
    both((s) => {
      for (const y of [chest.y + 0.042, chest.y - 0.028]) {
        k.add(new SphereGeometry(0.013, 16, 10), RUST, { x: s * chest.w * 0.6, y, z: chest.h * 1.1, shine: 0.55 });
        k.add(new SphereGeometry(0.0065, 10, 7), EDGE, { x: s * chest.w * 0.6, y, z: chest.h * 1.1 + 0.01, shine: 0.8 });
      }
      k.add(shape.box(0.018, 0.14, 0.012), DARK_LEATHER, { x: s * chest.w * 0.42, y: chest.y, z: -chest.h * 1.16 });
      k.add(shape.box(0.024, 0.018, 0.014), RUST, { x: s * chest.w * 0.42, y: chest.y - 0.01, z: -chest.h * 1.18, shine: 0.5 });
      k.add(new SphereGeometry(0.006, 10, 7), EDGE, { x: s * chest.w * 0.42, y: chest.y - 0.01, z: -chest.h * 1.25, shine: 0.8 });
    });

    for (const s of [1, -1]) {
      const cols = Array.from({ length: 29 }, (_, i) => -1 + (i / 28) * 2);
      const tVals = Array.from({ length: 22 }, (_, j) => (j / 21) * 0.88);
      const mkRow = (t: number, zig = t === 1): V3[] =>
        cols.map((a, i) => [
          a * s * (0.056 + t * 0.019) * u,
          waist.y + 0.004 - t * 0.16 * u - (zig && i % 7 === 0 ? 0.02 : 0),
          s * (waist.h * 1.36 + 0.004 + t * 0.05 + Math.sin(a * Math.PI * 3) * 0.01 * t),
        ]);
      k.add(sheet(tVals.map((t) => mkRow(t)).reverse(), 0.004), (x) => shade(banner, 0.96 + Math.sin(x * 75) * 0.06), { crisp: true });
      k.add(sheet([mkRow(1, true), mkRow(0.88, false)].reverse(), 0.004), shade(banner, 0.7), { crisp: true });
    }
    k.add(plate([[-0.032, -0.024], [0.032, -0.024], [0.036, 0.014], [0, 0.032], [-0.036, 0.014]], 0.016, 0.005), RUST, { y: waist.y + 0.012, z: waist.h * 1.38, s: u, shine: 0.55 });
    k.add(new SphereGeometry(0.011, 14, 10), EDGE, { y: waist.y + 0.012, z: waist.h * 1.38 + 0.015, s: u, shine: 0.8 });
  });

  // Dual-lame iron pauldrons with bright rivets and rusty iron sockets for the bone spikes.
  both((s) => {
    const lame = (x: number, y: number, rz: number, r: number, h: number, metal: number, rim: number, rivets: number): void => {
      k.group({ x, y, rz }, () => {
        k.add(sweep(smooth([
          { at: [0, -h * 0.46, 0], w: r * 1.05 },
          { at: [0, -h * 0.16, 0], w: r * 1.07 },
          { at: [0, h * 0.34, 0], w: r * 0.88 },
          { at: [0, h * 0.78, 0], w: r * 0.5 },
        ], 10), { sides: 38, ends: ["open", h * 0.18] }), (_x, py) => (py < -h * 0.16 ? rim : metal), { shine: 0.74, crisp: true });
        for (let i = 0; i < rivets; i++) {
          const a = (i / rivets) * Math.PI * 2;
          k.add(new SphereGeometry(0.006, 10, 7), EDGE, { x: Math.cos(a) * r * 1.05, y: -h * 0.25, z: Math.sin(a) * r * 1.05, shine: 0.82 });
        }
      });
    };
    lame(s * shoulder.x * 1.08, shoulder.y + 0.012, -s * 0.42, 0.097, 0.092, IRON, RUST, 14);
    lame(s * shoulder.x * 0.98, shoulder.y + 0.05, -s * 0.26, 0.072, 0.066, shade(IRON, 1.1), DARK_IRON, 10);
    // Bone spikes anchored in rusty iron sockets.
    k.add(sweep([
      { at: [s * (shoulder.x + 0.008), shoulder.y + 0.08, 0], w: 0.029 },
      { at: [s * (shoulder.x + 0.02), shoulder.y + 0.104, 0], w: 0.026 },
    ], { sides: 24, ends: ["open", 0] }), RUST, { shine: 0.5 });
    k.add(sweep(smooth([
      { at: [s * (shoulder.x + 0.012), shoulder.y + 0.09, 0], w: 0.023 },
      { at: [s * (shoulder.x + 0.042), shoulder.y + 0.142, 0], w: 0.016 },
      { at: [s * (shoulder.x + 0.054), shoulder.y + 0.2, 0.004], w: 0.0015 },
    ], 18), { sides: 24, ends: ["open", "open"] }), TUSK);
    k.add(sweep([
      { at: [s * (shoulder.x + 0.06), shoulder.y + 0.044, 0], w: 0.026 },
      { at: [s * (shoulder.x + 0.08), shoulder.y + 0.06, 0], w: 0.022 },
    ], { sides: 24, ends: ["open", 0], side: [0, 0, 1] }), RUST, { shine: 0.5 });
    k.add(sweep(smooth([
      { at: [s * (shoulder.x + 0.07), shoulder.y + 0.052, 0], w: 0.02 },
      { at: [s * (shoulder.x + 0.118), shoulder.y + 0.086, 0], w: 0.013 },
      { at: [s * (shoulder.x + 0.15), shoulder.y + 0.134, 0.004], w: 0.0015 },
    ], 18), { sides: 24, ends: ["open", "open"], side: [0, 0, 1] }), TUSK);
  });
}

function buildHand(k: Kit, at: V3, from: V3): void {
  const size = 0.033 * M.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 20, 14), shade(SKIN, 0.92), { x: c * 0.3, z: d * 0.3 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => void k.add(sweep(smooth([0, 0.35, 0.7, 1].map((t) => {
      const e = wrist + a + (b - a) * t;
      return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r] as V3, w: w * (1 - t * 0.18) };
    }), 10), { sides: 14, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 0.96));
    [-0.66, -0.22, 0.22, 0.65].forEach((y, i) => finger(y, 0.7, 4 - Math.abs(i - 1.6) * 0.15, 0.86, 0.24));
    finger(0.56, -0.4, -2.1, 0.92, 0.24, 0.15);
  });
}

function buildFoot(k: Kit, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  k.add(sweep(smooth([
    { at: [x, y - 0.014 * M.unit, z], w: 0.022 * M.leg },
    { at: [mix(ankle, knee, 0.6)[0], mix(ankle, knee, 0.6)[1], mix(ankle, knee, 0.6)[2] - 0.004 * M.unit], w: 0.036 * M.leg },
    { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.032 * M.leg },
  ], 18), { sides: 28, ends: ["open", 0.015 * M.leg] }), SKIN);

  k.group({ x, y: y - 0.04 * M.unit, z, ry: Math.sign(x) * 0.22, s: M.unit }, () => {
    k.add(sweep(smooth([
      { at: [0, 0.022, -0.028], w: 0.018 * M.leg, h: 0.019 },
      { at: [0, 0.024, 0.004], w: 0.026 * M.leg, h: 0.024 },
      { at: [0, 0.012, 0.045 * 1.15], w: 0.038 * 1.25 * M.leg, h: 0.013 },
    ], 16), { sides: 24, ends: [0.008, 0.008], square: 2.6 }), SKIN);
    for (const i of [-1, 0, 1]) {
      const tx = i * 0.024 * M.leg * 1.25;
      const tz = 0.045 * 1.15 + 0.005 - Math.abs(i) * 0.006;
      k.add(sweep([
        { at: [tx, 0.012, tz - 0.015], w: 0.011 },
        { at: [tx, 0.01, tz + 0.014], w: 0.0095 },
      ], { sides: 16, ends: ["open", 0.003] }), shade(SKIN, 0.94));
      k.add(spike(0.01, 0.038, 14), TUSK, { x: tx, y: 0.009, z: tz + 0.016, rx: Math.PI / 2 + 0.15, ry: i * 0.25 });
    }
  });

  const at = (t: number, out: number): V3 => [x + (knee[0] - x) * t, y + (knee[1] - y) * t, z + (knee[2] - z) * t + out];
  k.add(sweep(smooth([
    { at: at(0.1, 0.004), w: 0.038 * M.leg },
    { at: at(0.24, 0.003), w: 0.036 * M.leg },
    { at: at(0.62, -0.002), w: 0.043 * M.leg },
    { at: at(0.86, 0), w: 0.042 * M.leg },
    { at: at(0.98, 0.002), w: 0.045 * M.leg },
  ], 12), { sides: 34, ends: ["open", "open"] }), (_x, py) => (py > at(0.86, 0)[1] || py < at(0.24, 0)[1] ? RUST : IRON), { crisp: true, shine: 0.62 });
  for (const t of [0.22, 0.85]) {
    const p = at(t, 0.042 * M.leg);
    k.add(new SphereGeometry(0.0055, 10, 7), EDGE, { x: p[0], y: p[1], z: p[2], shine: 0.78 });
  }
  k.add(sweep(smooth([
    { at: [0, -0.014, 0], w: 0.044 },
    { at: [0, 0.01, 0], w: 0.04 },
    { at: [0, 0.03, 0], w: 0.023 },
  ], 8), { sides: 30, ends: ["open", 0.008] }), (_x, py) => (py < -0.006 ? RUST : IRON), { x: knee[0], y: knee[1] + 0.002, z: knee[2] + 0.034, rx: 1.3, shine: 0.72, crisp: true });
  k.add(sweep([
    { at: [0, 0, 0], w: 0.017 },
    { at: [0, 0.028, 0], w: 0.011 },
    { at: [0, 0.056, 0], w: 0.002 },
  ], { sides: 20, ends: ["open", "open"] }), TUSK, { x: knee[0], y: knee[1] + 0.008, z: knee[2] + 0.06, rx: 1.3 });
}

function buildAxe(k: Kit, shaft: V3, twoHands: boolean): void {
  const [x, y, z] = twoHands ? shaft.map((c) => -c) as [number, number, number] : [0, 1, 0];
  const long = Math.hypot(x, y, z);
  k.group({ rx: Math.atan2(z, y), rz: -Math.asin(x / long) }, () => k.group({ y: -0.09 }, () => {
    k.add(sweep([{ at: [0, -0.17, 0], w: 0.018 }, { at: [0, 0.4, 0], w: 0.0165 }], { sides: 28 }), WOOD);
    k.add(lathe([[0.024, -0.19], [0.026, -0.15]], 28), DARK_IRON, { shine: 0.65 });
    k.add(lathe(Array.from({ length: 19 }, (_, i) => [i % 2 ? 0.021 : 0.018, -0.05 + i * 0.0066] as const), 28, { ends: ["open", "open"] }), DARK_LEATHER);

    // Iron langets (cheek straps) running down the wooden haft below the axe head.
    for (const s of [1, -1]) {
      k.add(shape.box(0.008, 0.14, 0.008), DARK_IRON, { x: s * 0.017, y: 0.21, shine: 0.65 });
    }

    k.group({ y: 0.31, ry: 1.3 }, () => {
      for (const s of [1, -1] as const) {
        k.group({ ry: s > 0 ? 0 : Math.PI }, () => k.add(plate([
          [0.01, -0.036], [0.06, -0.05], [0.125, -0.115], [0.155, -0.05],
          [0.164, 0.012], [0.144, 0.026], [0.156, 0.05], [0.128, 0.116],
          [0.06, 0.05], [0.01, 0.036],
        ], 0.024, 0.007), (px) => (px > 0.118 ? EDGE : px < 0.062 ? DARK_IRON : IRON), { shine: 0.88 }));
      }
      k.add(lathe([[0.031, -0.056], [0.031, 0.056]], 30), RUST, { shine: 0.52 });
      for (const py of [-0.034, 0, 0.034]) {
        k.add(new SphereGeometry(0.006, 10, 7), EDGE, { z: 0.031, y: py, shine: 0.82 });
        k.add(new SphereGeometry(0.006, 10, 7), EDGE, { z: -0.031, y: py, shine: 0.82 });
      }
    });
    k.add(shape.cone(0.02, 0.09, 16), IRON, { y: 0.43, shine: 0.85 });
  }));
}

function buildWarTroll(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);

  const [sx, sy, sz] = STANCE.onShaft;
  const shaft = (right: V3, near: number, tip = 0): V3 => {
    const [dx, dy, dz] = turned([sx, sy, sz + tip], -twist);
    return [right[0] + dx * reach * near, right[1] + dy * reach * near, right[2] + dz * reach * near];
  };
  const within = (at: V3): boolean => Math.hypot(at[0] - M.shoulder.x, at[1] - M.shoulder.y, at[2] - (M.shoulder.z ?? 0)) < reach * 0.99;
  const clear = (a: V3, b: V3): boolean => {
    const past = (y: number, w: number, h: number, middle: number, turn: number): boolean => {
      const t = (y - a[1]) / (b[1] - a[1]);
      const [x, , z] = turned([a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t], turn);
      return Math.hypot(x / w, (z - middle) / h) > 1;
    };
    const lean = M.lean ?? 0;
    const room = 0.022 * M.unit;
    return past(M.chest.y, M.chest.w * 1.14 + room, M.chest.h * 1.2 + room, lean, twist * 0.3) &&
      past(M.waist.y, M.waist.w * 1.17 + room, M.waist.h * 1.2 + room, lean * 0.5, twist * 0.3) &&
      past(M.head.y, M.head.r * 1.15 + room, M.head.r * 1.3 + room, M.head.z, twist);
  };
  let twoHands = within(shaft(hands.R, 1));
  if (twoHands) hands.L = shaft(hands.R, 1);
  else {
    const [x, , z] = STANCE.handR;
    const long = Math.max(0.95, x * x + STANCE.handR[1] ** 2 + z * z);
    let least = Infinity;
    for (let inward = 0; inward < 0.95; inward += 0.05) {
      for (let forward = 0; forward < 0.36; forward += 0.05) {
        const [ax, az] = [x + inward, z + forward];
        const down = long - ax * ax - az * az;
        if (down < 0.01) continue;
        const right = target(-1, [ax, -Math.sqrt(down), az]);
        for (let tip = 0; tip < 0.26; tip += 0.05) {
          for (let near = 1; near > 0.45; near -= 0.05) {
            const at = shaft(right, near, tip);
            const cost = inward + forward + (1 - near) + tip;
            if (cost >= least || !within(at) || !clear(right, at)) continue;
            [least, twoHands, hands.R, hands.L] = [cost, true, right, at];
          }
        }
      }
    }
  }
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], twist);
  const shaftVec = seen(hands.R, hands.L);

  k.group({ s: 1.2 }, () => {
    both((side) => {
      const hip: V3 = [side * M.hip.x, M.hip.y, 0];
      const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
      const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
      k.part(side > 0 ? "legL" : "legR", hip, () => {
        k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
        k.add(sweep(smooth([
          { at: lerp(hip, mid, 0.1), w: 0.036 * M.leg },
          { at: lerp(hip, mid, 0.45), w: 0.039 * M.leg },
          { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
        ], 18), { sides: 32, ends: ["open", 0.015 * M.leg] }), SKIN);
        for (const [y, w, c] of [[-0.058, 0.066, IRON], [-0.004, 0.071, DARK_IRON]] as const) {
          k.add(sweep(smooth([
            { at: [side * M.hip.x * 1.24, M.hip.y + y - 0.04, 0.006], w: w * 1.08, h: w * 1.14 },
            { at: [side * M.hip.x * 1.23, M.hip.y + y - 0.03, 0.006], w: w * 1.08, h: w * 1.14 },
            { at: [side * M.hip.x * 1.14, M.hip.y + y + 0.034, 0], w: w * 0.92, h: w },
          ], 6), { sides: 36, ends: ["open", "open"] }), (_x, py) => (py < M.hip.y + y - 0.03 ? RUST : c), { crisp: true, shine: 0.64 });
          k.add(new SphereGeometry(0.0055, 10, 7), EDGE, { x: side * M.hip.x * 1.24, y: M.hip.y + y - 0.022, z: w * 1.14 + 0.006, shine: 0.8 });
        }
        k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, end, mid));
      });
    });

    k.part("chest", [0, M.waist.y, 0], () => {
      k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k)));
      k.group({ ry: twist }, () => {
        k.group({ z: M.lean ?? 0 }, () => buildChestArmor(k, banner, -twist * 0.3));
        k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k)));

        const buildArm = (side: 1 | -1, handPt: V3, hint: V3, hold: (hand: V3) => void): void => {
          const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
          const { mid, end } = elbow(shoulder, handPt, M.upper, M.fore, hint);
          const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
          const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
          const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
          const size = Math.hypot(...way) || 1;
          const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);
          const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (M.fore * M.fore);
          k.part(side > 0 ? "armL" : "armR", shoulder, () => {
            k.part(side > 0 ? "foreL" : "foreR", mid, () => {
              k.soft(bent, () => {
                k.add(sweep(smooth([
                  up(-0.12, 0.032), up(0.35, 0.041), up(0.86, 0.031),
                  down(0.24, 0.031),
                ], 32), { sides: 48, ends: ["open", "open"] }), SKIN);
                k.add(sweep(smooth([
                  down(0.12, 0.035), down(0.45, 0.034), down(0.82, 0.027),
                ], 36).map((r, i) => (i > 2 && i < 34 ? { ...r, w: r.w * (i % 2 ? 1.02 : 0.98) } : r)), { sides: 52, ends: ["open", "open"] }), (x, y, z) => {
                  const t = past(x, y, z);
                  if (t > 0.72) return RUST;
                  return links(MAIL, 0.0065, 16)(x, y, z);
                }, { shine: 0.4, crisp: true });
                // Contoured iron elbow couter cup + riveted vambrace plate.
                k.add(sweep(smooth([
                  { at: lerp(shoulder, mid, 0.88), w: 0.035 * M.arm },
                  { at: mid, w: 0.038 * M.arm },
                  { at: lerp(mid, end, 0.14), w: 0.033 * M.arm },
                ], 10), { sides: 26, ends: [0.006, 0.006] }), (_x, py) => (py < mid[1] - 0.01 ? RUST : IRON), { shine: 0.72, crisp: true });
                k.add(sweep([
                  { at: lerp(mid, end, 0.34), w: 0.036 * M.arm, h: 0.036 * M.arm },
                  { at: lerp(mid, end, 0.68), w: 0.031 * M.arm, h: 0.031 * M.arm },
                ], { sides: 22, ends: [0.004, 0.004] }), IRON, { shine: 0.72 });
              });
              buildHand(k, end, mid);
              hold(end);
            });
          });
        };

        buildArm(-1, hands.R, hintR, (hand) => {
          k.part("weapon", hand, () => k.group({ x: hand[0], y: hand[1], z: hand[2], ry: -twist, s: M.unit }, () => buildAxe(k, shaftVec, twoHands)));
        });
        buildArm(1, hands.L, hintL, (hand) => {
          if (twoHands) k.grip(hand);
        });
      });
    });
  });
}

export const warTrolls: Finished = {
  gait: ordinary.gait,
  build: buildWarTroll,
};
