// High-detail Sir Gawain, the Knight (docs/art/high-detail.md): weathered knightly face with layered brows, sweeping
// handlebar moustache and stranded white beard, fluted steel helm with 3D mail aventail and jeweled 8-point crown,
// riveted plate cuirass with interlocking gold chain of office and bevelled buckle, ermine fur mantle over quartered
// banner cloak, tasseled back banner, fluted couters and plated gauntlets, fullered broadsword with wire-wrapped grip,
// riveted heater shield with proud jeweled crown, and articulated sabatons.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, rosy } from "../body";
import type { Finished } from "../finished";
import { gaze, visage } from "../hero-form";
import { blade, cloak, lock, measures, tabard } from "../heroes-17";
import { strapped } from "../sets";
import { sirGawain as ordinary } from "../sir-gawain";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, GOLD, MAIL, type Measures, shade, WOOD } from "../soldier";

const SKIN = 0xe6ab8a;
const BEARD = 0xf2efe8;
const GREY = 0x98a3af;
const RED = 0xb5342e;
const BELT = 0x7a4a2c;
const LINING = 0xa3423a;

const HALF = Math.PI / 2;
const TAU = Math.PI * 2;
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

const M: Measures = measures({ unit: 1.2, legs: 0.96, trunk: 1.04, wide: 1.14, waist: 1.28, deep: 1.3, head: 1.08, arm: 1.12, leg: 1.1 });
const STANCE = {
  twist: -0.3,
  handR: [-0.62, -0.32, 0.5] as V3,
  handL: [0.0, -0.42, 0.66] as V3,
  elbowR: [-0.8, -0.7, -0.4] as V3,
  elbowL: [1, -0.5, 0.1] as V3,
  feet: { left: 0.055, right: -0.045 },
};

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Sculpted aged face with rosy cheeks, weathered nose and deep blue-grey eyes.
    visage(k, SKIN, 1.12);
    k.add(sweep([
      { at: [0, -0.12, -0.01], w: 0.036, h: 0.036 },
      { at: [0, -0.05, -0.004], w: 0.032, h: 0.032 },
    ], { sides: 14, ends: ["open", "open"] }), shade(SKIN, 0.86));
    k.add(sweep(smooth([
      { at: [0, 0.02, 0.06], w: 0.007, h: 0.008 },
      { at: [0, -0.012, 0.079], w: 0.012, h: 0.014 },
      { at: [0, -0.027, 0.067], w: 0.015, h: 0.01 },
    ], 8), { sides: 12, ends: [0, 0.003] }), rosy(shade(SKIN, 0.96)));
    both((s) => {
      k.add(new SphereGeometry(0.0046, 6, 4), shade(SKIN, 0.94), { x: s * 0.01, y: -0.023, z: 0.068 });
      k.add(new SphereGeometry(0.0145, 9, 6), shade(0xd98a70, 1.04), { x: s * 0.036, y: -0.023, z: 0.049, s: [1, 0.82, 0.6] });
      gaze(k, s, [0.0275, 0.001, 0.0595], 0.0128, 0x3a5a78, { tall: 1.02 });
      // Bushy layered eyebrows, sweeping multi-strand handlebar moustache, and side whiskers.
      for (const [dy, dz, w, c] of [[0, 0, 0.0085, BEARD], [0.004, -0.003, 0.006, 0xffffff]] as const) {
        lock(k, [
          [s * 0.007, 0.024 + dy, 0.07 + dz],
          [s * 0.03, 0.034 + dy, 0.069 + dz],
          [s * 0.056, 0.022 + dy, 0.052 + dz],
        ], w, c, { side: [0, 1, 0], sides: 8 });
      }
      lock(k, [
        [s * 0.002, -0.031, 0.078],
        [s * 0.03, -0.041, 0.078],
        [s * 0.062, -0.045, 0.062],
        [s * 0.088, -0.024, 0.05],
        [s * 0.098, -0.004, 0.045],
      ], 0.0155, 0xffffff, { side: [0, 1, 0], sides: 10, tip: 0.12 });
      lock(k, [
        [s * 0.008, -0.038, 0.074],
        [s * 0.036, -0.048, 0.072],
        [s * 0.068, -0.048, 0.056],
        [s * 0.088, -0.032, 0.046],
      ], 0.01, shade(BEARD, 0.94), { side: [0, 1, 0], sides: 8, tip: 0.1 });
      lock(k, [
        [s * 0.06, -0.006, 0.026],
        [s * 0.056, -0.056, 0.046],
        [s * 0.042, -0.1, 0.065],
        [s * 0.028, -0.144, 0.071],
      ], 0.022, BEARD, { sides: 10 });
      lock(k, [
        [s * 0.044, -0.042, 0.048],
        [s * 0.034, -0.095, 0.068],
        [s * 0.018, -0.155, 0.076],
      ], 0.016, shade(BEARD, 1.03), { sides: 8 });
    });
    // Full multi-strand central beard.
    lock(k, [[0, -0.05, 0.05], [0, -0.086, 0.072], [0, -0.132, 0.084], [0, -0.175, 0.079]], 0.03, shade(BEARD, 0.96), { sides: 12 });
    for (const dx of [-0.016, 0.016]) {
      lock(k, [[dx, -0.054, 0.054], [dx * 1.1, -0.098, 0.074], [dx * 0.85, -0.154, 0.08]], 0.017, 0xffffff, { sides: 8 });
    }

    // Mail aventail behind the helm: sculpted wavy mail rows + crisp fine ring pattern (no blocky checker or sparse O-rings).
    const mailProfile = smooth([
      { at: [0, -0.118, -0.018], w: 0.08, h: 0.062 },
      { at: [0, -0.055, -0.03], w: 0.069, h: 0.051 },
      { at: [0, 0.03, -0.012], w: 0.074, h: 0.066 },
    ], 17).map((g, i) => (i === 0 || i === 16 ? g : { at: g.at, w: g.w * (1 + (i % 2 ? 0.028 : -0.028)), h: (g.h ?? g.w) * (1 + (i % 2 ? 0.028 : -0.028)) }));
    const mail = sweep(mailProfile, { sides: 30, ends: ["open", "open"] });
    const mp = mail.getAttribute("position");
    for (let i = 0; i < 30; i++) mp.setY(i, mp.getY(i) + Math.cos((i / 30) * TAU * 15) * 0.005);
    mail.computeVertexNormals();
    k.add(mail, (x, y, z) => shade(MAIL, (Math.floor(y / 0.007) + Math.floor((Math.atan2(z, x) / TAU + 1) * 28)) % 2 ? 0.88 : 1.06), { shine: 0.45, crisp: true });

    // Round fluted steel helm bowl with raised reinforcing ridges and gold finial orb.
    const helm = sweep(smooth([[0.076, 0.025], [0.0785, 0.05], [0.067, 0.084], [0.041, 0.106], [0.01, 0.117]].map(([w, y]) => ({ at: [0, y, 0] as V3, w })), 12), { sides: 32, ends: ["open", 0.003] });
    k.add(helm, GREY, { z: -0.004, shine: 0.94 });
    // 4 raised radial fluted ribs over the steel dome + gold apex finial.
    for (let r = 0; r < 4; r++) {
      k.group({ ry: (r * Math.PI) / 4, z: -0.004 }, () => {
        k.add(sweep(smooth([
          { at: [0, 0.054, 0.077], w: 0.0055, h: 0.0045 },
          { at: [0, 0.086, 0.061], w: 0.006, h: 0.005 },
          { at: [0, 0.119, 0], w: 0.006, h: 0.005 },
          { at: [0, 0.086, -0.061], w: 0.006, h: 0.005 },
          { at: [0, 0.054, -0.077], w: 0.0055, h: 0.0045 },
        ], 12), { sides: 6, ends: [0.002, 0.002] }), shade(GREY, 1.08), { shine: 0.95 });
      });
    }
    k.add(lathe([[0.014, 0.115], [0.017, 0.12], [0.009, 0.128], [0.002, 0.138]], 12), GOLD, { z: -0.004, shine: 0.88 });

    // Royal bevelled gold crown with beaded molding, 8 fleur-de-lis points, and bezel-set sapphires & rubies.
    k.add(lathe([
      [0.078, 0.019], [0.0865, 0.022], [0.0875, 0.028], [0.085, 0.036],
      [0.085, 0.046], [0.0875, 0.051], [0.08, 0.055],
    ], 32, { ends: ["open", "open"] }), GOLD, { z: -0.004, shine: 0.88 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.group({ x: Math.sin(a) * 0.086, z: Math.cos(a) * 0.086 - 0.004, y: 0.05, ry: a }, () => {
        k.group({ rx: 0.2 }, () => {
          k.add(plate([[-0.03, 0], [0.03, 0], [0.013, 0.017], [0, 0.058], [-0.013, 0.017]], 0.009, 0.0025), GOLD, { shine: 0.88 });
          k.add(new SphereGeometry(0.0085, 8, 6), GOLD, { y: 0.061, shine: 0.88 });
          k.add(lathe([[0.0095, 0], [0.0095, 0.004]], 8), GOLD, { y: -0.013, z: 0.002, rx: HALF, shine: 0.85 });
          k.add(shape.gem(0.0085), i % 2 ? 0x3f7fd0 : 0xd0362e, { y: -0.013, z: 0.0055, s: [0.95, 0.95, 0.6], shine: 0.75 });
        });
      });
    }
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u } = m;
  // 3 overlapping hip lames with gold border & brass rivets set cleanly on the steel rim.
  for (let i = 2; i >= 0; i--) {
    const [top, low] = [w.y + 0.004 - i * 0.022 * u, w.y - 0.032 * u - i * 0.022 * u];
    const grow = (t: number): number => 1 + 0.22 * ((i + t) / 3);
    k.add(sweep([
      { at: [0, low, 0], w: w.w * grow(1.05), h: w.h * grow(1.15) },
      { at: [0, low + 0.007 * u, 0], w: w.w * grow(1), h: w.h * grow(1.1) },
      { at: [0, top, 0], w: w.w * grow(0.1), h: w.h * grow(0.1) },
    ], { sides: 28, ends: ["open", "open"], square: 2.3 }), (_x, y) => (i === 2 && y < low + 0.0065 * u ? GOLD : i % 2 ? shade(GREY, 0.9) : GREY), { shine: 0.88, crisp: true });
    for (let j = 0; j < 12; j++) {
      const a = ((j + 0.5) / 12) * TAU;
      k.add(shape.gem(0.0036), GOLD, { x: Math.sin(a) * w.w * grow(0.99), y: low + 0.009 * u, z: Math.cos(a) * w.h * grow(1.09), shine: 0.85 });
    }
  }

  // Sculpted stout steel breastplate with crisp center keel ridge.
  const front = (x: number, z: number, y: number): number => (z > 0 && Math.abs(x) < c.w * 0.28 && y > w.y + 0.02 * u ? 1.07 : 1);
  k.add(sweep(smooth([
    { at: [0, w.y - 0.004, 0], w: w.w * 1.02, h: w.h * 1.04 },
    { at: [0, w.y + (c.y - w.y) * 0.45, 0.003 * u], w: w.w * 0.45 + c.w * 0.58, h: w.h * 0.45 + c.h * 0.68 },
    { at: [0, c.y + 0.008 * u, 0.006 * u], w: c.w * 1.05, h: c.h * 1.14 },
    { at: [0, s.y - 0.002, 0.003 * u], w: c.w * 1.0, h: c.h * 1.02 },
    { at: [0, s.y + 0.034 * u, 0.002 * u], w: 0.052 * u, h: 0.049 * u },
  ], 14), { sides: 32, ends: ["open", 0], square: 2.35 }), (x, y, z) => shade(GREY, front(x, z, y)), { shine: 0.94 });

  // Gold-rimmed gorget collar with brass rivets.
  k.add(sweep([
    { at: [0, s.y + 0.018 * u, 0.002 * u], w: 0.066 * u, h: 0.06 * u },
    { at: [0, s.y + 0.032 * u, 0.002 * u], w: 0.062 * u, h: 0.057 * u },
    { at: [0, s.y + 0.046 * u, 0.002 * u], w: 0.05 * u, h: 0.047 * u },
  ], { sides: 24, ends: ["open", 0] }), GOLD, { shine: 0.85 });

  // Heavy leather belt with brass studs, bevelled open-frame gold buckle & hanging strap end.
  const bs: V3 = [w.w * 1.06, 1, w.h * 1.09];
  k.add(lathe([[1.0, -0.014 * u], [1.07, -0.008 * u], [1.07, 0.008 * u], [1.0, 0.014 * u]], 28, { square: 2.3, ends: ["open", "open"] }), BELT, { y: w.y, s: bs });
  const frontZ = bs[2] * 1.07;
  k.add(plate([[-0.018, -0.018], [0.018, -0.018], [0.018, 0.018], [-0.018, 0.018]], 0.007, 0.002), GOLD, { y: w.y, z: frontZ, shine: 0.85 });
  k.add(shape.box(0.018, 0.02, 0.008), BELT, { y: w.y, z: frontZ + 0.001 });
  k.add(shape.box(0.016, 0.004, 0.009), GOLD, { x: 0.004, y: w.y, z: frontZ + 0.002, shine: 0.88 });
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    if (cz > 0.82 && Math.abs(cx) < 0.3) continue;
    k.add(shape.gem(0.0042), GOLD, { x: cx * bs[0] * 1.07, y: w.y, z: cz * bs[2] * 1.07, shine: 0.85 });
  }
  // Leather belt pouch on right hip.
  k.group({ x: -w.w * 0.92, y: w.y - 0.026, z: w.h * 0.68, ry: -0.78 }, () => {
    k.add(sweep([{ at: [0, -0.024, 0], w: 0.022, h: 0.014 }, { at: [0, 0, 0], w: 0.025, h: 0.016 }, { at: [0, 0.02, 0], w: 0.02, h: 0.012 }], { sides: 10, square: 3, ends: [0.003, 0.002] }), BELT);
    k.add(plate([[-0.021, 0.018], [-0.018, -0.004], [0, -0.014], [0.018, -0.004], [0.021, 0.018]], 0.005, 0.0015), DARK_LEATHER, { z: 0.016 });
    k.add(shape.gem(0.0055), GOLD, { y: -0.007, z: 0.021, shine: 0.85 });
  });
}

function buildChestGear(k: Kit, m: Measures, banner: number): void {
  // 2-lame stout steel pauldrons with fluted ridges & gold lower edge (cleanly hugging shoulders).
  both((s) => {
    k.group({ x: s * m.shoulder.x * 1.03, y: m.shoulder.y + 0.008 * m.unit, rz: -s * 0.5, s: m.unit * 1.08 }, () => {
      for (let i = 1; i >= 0; i--) {
        const [y, r] = [-i * 0.02, 0.056 - i * 0.004];
        k.add(sweep([
          { at: [s * i * 0.004, y - 0.026, 0], w: r, h: r * 1.05 },
          { at: [s * i * 0.004, y - 0.02, 0], w: r, h: r * 1.05 },
          { at: [s * i * 0.004, y + 0.004, 0], w: r * 0.9, h: r * 0.95 },
          { at: [s * i * 0.004, y + 0.024, 0], w: r * 0.5, h: r * 0.52 },
        ], { sides: 20, ends: ["open", 0.008] }), (_x, h) => (i === 0 && h < y - 0.0205 ? GOLD : i % 2 ? shade(GREY, 0.9) : GREY), { shine: 0.92, crisp: true });
      }
      // Subtle brass boss on top of the pauldron dome.
      k.add(lathe([[0.013, 0.024], [0.007, 0.03], [0.002, 0.034]], 10), GOLD, { shine: 0.88 });
    });
  });

  // Long front & back surcoat/tabard in owner's colour with crisp gold trim.
  for (const way of [1, -1] as const) {
    tabard(k, m, (_x, y) => (y < m.waist.y - 0.115 ? GOLD : banner), { wide: 0.082, long: 0.13, out: 1.3, way, point: 0 });
  }

  // Continuous interlocking gold Chain of Office draped across chest with royal starburst medallion.
  const chainN = 19;
  for (let i = 0; i < chainN; i++) {
    const a = (i / (chainN - 1)) * 2 - 1;
    const p: V3 = [a * 0.084, m.shoulder.y + 0.014 - (1 - a * a) * 0.068, m.chest.h * (1.2 - a * a * 0.42) + 0.006];
    k.add(new TorusGeometry(0.0072, 0.0026, 6, 12), GOLD, { x: p[0], y: p[1], z: p[2], ry: a * 0.75 + (i % 2 ? 0.55 : -0.55), rx: 0.35, shine: 0.88 });
  }
  k.group({ y: m.shoulder.y - 0.068, z: m.chest.h * 1.24, rx: HALF }, () => {
    k.add(lathe([[0.023, -0.004], [0.024, 0.002], [0.017, 0.007]], 16), GOLD, { shine: 0.88 });
    k.add(shape.gem(0.009), RED, { y: 0.008, s: [0.9, 0.5, 0.9], shine: 0.75 });
  });

  // Quartered royal banner cloak (`x1`) with rich folds & gold border.
  const from = m.shoulder.y;
  cloak(k, m, {
    pattern: (a, t) => (Math.abs(a) > 0.9 || t > 0.88 ? GOLD : a > 0 === t < 0.5 ? banner : CREAM),
    end: 0.06,
    top: 0.145,
    hem: 0.235,
    back: 0.12,
    colour: CREAM,
    lining: LINING,
    depth: 0.014,
    edge: 0.12,
    torn: 0.03,
    wrap: 0.045,
    folds: 7,
  });

  // Royal ermine fur mantle across the shoulders (`0xf4efe4` with crisp ermine-tail flecks).
  k.add(sweep(smooth([
    [-0.135, 0.028, -0.048], [-0.075, 0.042, -0.082], [0, 0.052, -0.1], [0.075, 0.042, -0.082], [0.135, 0.028, -0.048],
  ].map(([x, y, z]) => ({ at: [x!, from + y!, z!] as V3, w: 0.025 })), 14), { sides: 14, ends: [0.015, 0.015], side: [0, 1, 0] }), (_x, y) => (y < from + 0.02 ? shade(0xf4efe4, 0.9) : 0xf4efe4));
  for (let i = -3; i <= 3; i++) {
    const t = i / 3.4;
    const [x, y, z] = [t * 0.115, from + 0.046 - t * t * 0.018, -0.122 + t * t * 0.048];
    k.add(shape.gem(0.0055), 0x26201e, { x, y, z, s: [0.55, 1.35, 0.45] });
  }

  // Personal back banner on a brass-ferruled pole with gold spearhead & waving pennant (`x2`).
  k.group({ x: 0.07, y: from - 0.06, z: -m.chest.h * 1.12 - 0.028, rz: -0.12, rx: -0.1 }, () => {
    k.add(lathe([[0.009, -0.05], [0.008, 0.46]], 12), 0x9a6a3a);
    for (const py of [0.14, 0.28, 0.44]) k.add(lathe([[0.01, py - 0.008], [0.0115, py], [0.01, py + 0.008]], 12), GOLD, { shine: 0.85 });
    k.add(sweep([
      { at: [0, 0.45, 0], w: 0.013, h: 0.006 },
      { at: [0, 0.47, 0], w: 0.016, h: 0.007 },
      { at: [0, 0.505, 0], w: 0.001, h: 0.001 },
    ], { sides: 4 }), GOLD, { shine: 0.88, facet: true });
    k.part("x2", [0, 0.36, 0], () => {
      const row = (t: number): V3[] => [0, 0.2, 0.4, 0.6, 0.8, 1].map((a): V3 => [
        0.008 + a * 0.16,
        0.43 - t * 0.13 + (a === 1 ? (t - 0.5) * 0.05 : 0),
        Math.sin(a * 5) * 0.014,
      ]);
      k.add(sheet([row(1), row(0.86), row(0.5), row(0.14), row(0)], 0.004), (_x, y) => (y < 0.318 || y > 0.412 ? GOLD : banner), { crisp: true });
    });
  });
}

function buildGauntlet(k: Kit, m: Measures, at: V3, from: V3): void {
  const u = m.arm;
  const back = (t: number): V3 => lerp(at, from, t);
  k.add(sweep([
    { at: back(0.68), w: 0.038 * u },
    { at: back(0.6), w: 0.037 * u },
    { at: back(0.2), w: 0.026 * u },
  ], { sides: 16, ends: [0, "open"] }), GREY, { shine: 0.92 });
  k.add(sweep([
    { at: back(0.71), w: 0.04 * u },
    { at: back(0.62), w: 0.04 * u },
  ], { sides: 16, ends: [0, 0] }), GOLD, { shine: 0.85 });

  // Articulated steel gauntlet hand with plated fingers & knuckle plate.
  const size = 0.031 * u;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.82, 12, 8), shade(GREY, 0.86), { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1], shine: 0.9 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.35, 0.7, 1].map((t, idx): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (idx === 1 ? 1.15 : 0.9) * (1 - t * 0.16) };
      });
      k.add(sweep(pts, { sides: 7, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(GREY, 0.92), { shine: 0.9 });
    };
    [-0.65, -0.22, 0.22, 0.65].forEach((y, i) => finger(y, 0.65, 3.85 - Math.abs(i - 1.5) * 0.14, 0.86, 0.24));
    finger(0.54, -0.4, -2.0, 0.92, 0.25, 0.14);
  });
}

function buildGreave(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const l = m.leg;
  const u = m.unit;
  k.add(sweep(smooth([
    { at: [x, y - 0.012 * u, z], w: 0.027 * l },
    { at: lerp(ankle, knee, 0.45), w: 0.0365 * l },
    { at: [knee[0], knee[1] - 0.004, knee[2]], w: 0.0345 * l },
  ], 10), { sides: 18, ends: ["open", 0.008] }), GREY, { shine: 0.92 });
  for (const t of [0.22, 0.72]) {
    const p = lerp(ankle, knee, t);
    k.add(lathe([[0.036 * l, -0.004], [0.038 * l, 0], [0.036 * l, 0.004]], 16), BELT, { x: p[0], y: p[1], z: p[2] });
  }
  // Sculpted winged poleyn (knee guard) with gold trim & side fan wing.
  k.group({ x: knee[0], y: knee[1], z: knee[2] + 0.018 * l, rx: HALF - 0.1, s: l }, () => {
    k.add(lathe([[0.031, -0.004], [0.027, 0.012], [0.012, 0.022]], 16, { ends: ["open", 0.002] }), GOLD, { shine: 0.85 });
    k.add(plate([[-0.032, -0.006], [0.032, -0.006], [0.022, 0.012], [-0.022, 0.012]], 0.006, 0.0015), GREY, { x: Math.sign(x) * 0.02, y: 0.006, rz: Math.sign(x) * 0.4, shine: 0.9 });
  });
  // Articulated steel sabaton shoe with gold ankle collar & separate sole.
  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.24, s: u }, () => {
    const w = l / u;
    const shoe = smooth([
      { at: [0, 0.024, -0.034], w: 0.023 * w, h: 0.022 },
      { at: [0, 0.028, 0.004], w: 0.031 * w, h: 0.028 },
      { at: [0, 0.02, 0.044], w: 0.03 * w, h: 0.02 },
      { at: [0, 0.012, 0.0696], w: 0.011 * w, h: 0.01 },
    ], 10);
    k.add(sweep(shoe, { sides: 16, ends: [0.008, 0.006], square: 2.6 }), shade(GREY, 0.9), { shine: 0.88 });
    k.add(sweep([
      { at: [0, 0.0215, 0.032], w: 0.0325 * w, h: 0.0225 },
      { at: [0, 0.0205, 0.041], w: 0.032 * w, h: 0.0215 },
    ], { sides: 16, ends: [0, 0], square: 2.6 }), GOLD, { shine: 0.85 });
    k.add(sweep(shoe.map(({ at, w: sw }) => ({ at: [0, 0.0045, at[2] * 1.02] as V3, w: sw * 1.06, h: 0.0045 })), { sides: 6, ends: [0.005, 0.004] }), DARK_LEATHER);
  });
}

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.26, rz: 0.2 }, () => {
    blade(k, 0.045, 0.33, 0.0255, 0xc6cfd8, 0xe8eef4);
    // Tapered dark-steel fuller strip & gold ricasso collar.
    k.add(sweep([
      { at: [0, 0.05, 0], w: 0.0045, h: 0.0068 },
      { at: [0, 0.21, 0], w: 0.0038, h: 0.0062 },
      { at: [0, 0.27, 0], w: 0.001, h: 0.004 },
    ], { sides: 4, ends: [0, 0.002] }), DARK_STEEL, { shine: 0.72 });
    k.add(sweep(smooth([
      { at: [-0.068, 0.033, 0], w: 0.013 },
      { at: [-0.03, 0.04, 0], w: 0.011 },
      { at: [0, 0.043, 0], w: 0.014 },
      { at: [0.03, 0.04, 0], w: 0.011 },
      { at: [0.068, 0.033, 0], w: 0.013 },
    ], 10), { sides: 12, ends: [0.005, 0.005], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
    // Ribbed crimson leather grip bound with gold wire & jeweled wheel pommel.
    k.add(lathe(Array.from({ length: 11 }, (_, i) => [0.0108 + (i % 2 ? 0.002 : 0), -0.042 + i * 0.0076] as const), 14), (_x, y) => (Math.round((y + 0.042) / 0.0076) % 2 ? GOLD : RED), { crisp: true });
    k.add(lathe([[0.012, -0.009], [0.022, -0.005], [0.022, 0.005], [0.012, 0.009]], 18, { ends: [0.004, 0.004] }), GOLD, { y: -0.054, rx: HALF, shine: 0.85 });
    k.add(shape.gem(0.0075), 0x3f7fd0, { y: -0.054, z: 0.01, shine: 0.8 });
  });
}

function buildShield(k: Kit, f: { m: Measures; banner: number; foreL: V3 }): void {
  const outline: [number, number][] = [
    [0, -0.17], [0.045, -0.135], [0.082, -0.08], [0.102, -0.01], [0.108, 0.06], [0.108, 0.118],
    [0.056, 0.11], [0, 0.124], [-0.056, 0.11], [-0.108, 0.118], [-0.108, 0.06], [-0.102, -0.01],
    [-0.082, -0.08], [-0.045, -0.135],
  ];
  strapped(k, f as never, 0.42, -0.25, () => {
    const bulge = (x: number, y: number): number => 0.04 * (1 - (x * x + y * y) / (0.17 * 0.17));
    // Single clean curved front face: owner's colour inner field, crisp cream border (no double overlapping shells!).
    const frontShells = [0.99, 0.86, 0.75, 0.54, 0.28, 0.02].map((s) =>
      [...outline, outline[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) + 0.004]),
    );
    k.add(sheet(frontShells, 0), (x, y) => {
      const e = Math.max(Math.abs(x) / 0.108, -y / 0.17, y / 0.124);
      return e > 0.76 ? CREAM : f.banner;
    }, { crisp: true });
    // Wooden plank back face (single-sided facing back so zero wasted hidden faces).
    const backShells = [0.02, 0.55, 0.99].map((s) =>
      [...outline, outline[0]!].map(([x, y]): V3 => [x * s, y * s, bulge(x * s, y * s) - 0.004]),
    );
    k.add(sheet(backShells.reverse(), 0), (x) => (Math.floor(x / 0.032 + 5) % 2 ? shade(WOOD, 0.92) : WOOD), { crisp: true });
    // Thick bevelled gold rim with rivets around perimeter.
    const rimPts = [...outline, outline[0]!];
    k.add(sweep(rimPts.map(([x, y]) => ({ at: [x * 1.01, y * 1.01, bulge(x, y)] as V3, w: 0.009, h: 0.011 })), { sides: 8, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.85 });
    for (const [x, y] of outline) {
      k.add(new SphereGeometry(0.0044, 6, 4), shade(GOLD, 1.15), { x: x * 1.01, y: y * 1.01, z: bulge(x, y) + 0.01, shine: 0.88 });
    }
    // Proud bevelled gold royal crown sitting cleanly ON TOP of the front surface (`z = 0.044 + 0.005 = 0.049`)!
    k.group({ y: 0.004, z: 0.049 }, () => {
      k.add(plate([[-0.046, -0.03], [0.046, -0.03], [0.056, 0.036], [0.028, 0.002], [0, 0.05], [-0.028, 0.002], [-0.056, 0.036]], 0.0095, 0.0025), GOLD, { shine: 0.88 });
      k.add(plate([[-0.046, -0.05], [0.046, -0.05], [0.046, -0.037], [-0.046, -0.037]], 0.0095, 0.002), GOLD, { shine: 0.88 });
      for (const [x, y] of [[-0.056, 0.042], [0, 0.056], [0.056, 0.042]] as const) k.add(new SphereGeometry(0.0085, 8, 6), GOLD, { x, y, shine: 0.88 });
      for (const [x, c] of [[-0.028, 0x3f7fd0], [0, RED], [0.028, 0x3f7fd0]] as const) k.add(shape.gem(0.007), c, { x, y: -0.043, z: 0.006, s: [0.9, 0.9, 0.5], shine: 0.75 });
    });
  });
}

function buildSirGawain(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([M.shoulder.x, M.shoulder.y, 0], hands.L, M.upper, M.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], twist);
  const foreL = seen(left.end, left.mid);

  // Legs: right then left.
  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep([
        { at: lerp(hip, mid, 0.08), w: 0.036 * M.leg },
        { at: lerp(hip, mid, 0.55), w: 0.037 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
      ], { sides: 16, ends: ["open", 0.014 * M.leg] }), 0x7c8692);
      const y = M.hip.y;
      k.add(sweep([
        { at: [side * M.hip.x * 1.2, y - M.thigh * 0.8, 0.012 * M.unit], w: 0.04 * M.leg },
        { at: [side * M.hip.x * 1.17, y - M.thigh * 0.68, 0.011 * M.unit], w: 0.041 * M.leg },
        { at: [side * M.hip.x * 0.85, y - M.thigh * 0.05, 0.002], w: 0.036 * M.leg },
      ], { sides: 16, ends: ["open", "open"] }), (_x, h) => (h < y - M.thigh * 0.69 ? GOLD : shade(GREY, 0.92)), { shine: 0.88, crisp: true });
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildGreave(k, M, end, mid));
    });
  });

  // Upper body: chest (with cloak x1 & back banner x2), head, armR -> foreR -> weapon, armL -> foreL.
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, M, banner);
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              k.add(sweep(smooth([up(-0.12, 0.036), up(0.5, 0.034), up(0.86, 0.031), down(0.24, 0.03)], 10), { sides: 18, ends: ["open", "open"] }), GREY, { shine: 0.9 });
              k.add(sweep([down(0.1, 0.034), down(0.82, 0.026)], { sides: 18, ends: ["open", "open"] }), GREY, { shine: 0.9 });
            });
            k.add(new SphereGeometry(0.037 * M.arm, 12, 8), GREY, { x: mid[0], y: mid[1], z: mid[2], shine: 0.92 });
            buildGauntlet(k, M, end, mid);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, () => {
        k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -twist, s: M.unit }, () => buildShield(k, { m: M, banner, foreL }));
      });
    });
  });
}

export const sirGawain: Finished = {
  ...ordinary,
  build: buildSirGawain,
};
