// Very-high-detail Grom, the Chaos Warrior: high-subdivision crimson beast-snout helm with notched gold keel,
// sculpted brow visor, glowing ember slits, fangs and ringed great horns in gold cuffs, sculpted Chaos cuirass with
// back carapace plates, Chaos star filigree, 4 riveted fauld lames and fiery gold belly maw, 3-lame riveted pauldrons
// with fluted bone spikes, 16x17 folded owner-colour tabards with 3D claw crest, winged elbow couters and spiked
// iron war-claw, molten-veined jagged blade engulfed in swirling multi-layered flame, and articulated clawed sabatons.
import { SphereGeometry } from "three";
import { type Kit, type Paint } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, point } from "../body";
import type { Finished } from "../finished";
import { CREST } from "../hero-form";
import { measures, openHand } from "../heroes-17";
import { tone } from "../pelt";
import { both, DARK_LEATHER, GOLD, type Measures, shade } from "../soldier";
import { grom as ordinary } from "../grom";

const RED = 0xb93226;
const DARK = 0x5a3436;
const SPIKE = 0xe2d6bd;
const EMBER = 0xffc040;
const EMBER_CORE = 0xfff3a8;

const HALF = Math.PI / 2;
const TAU = Math.PI * 2;
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

const M: Measures = measures({ unit: 1.28, legs: 0.98, trunk: 1.02, wide: 1.36, waist: 1.12, deep: 1.3, head: 0.88, arms: 1.14, arm: 1.34, leg: 1.26, lean: 0.025 });
const STANCE = {
  twist: -0.12,
  handR: [-0.7, -0.36, 0.46] as V3,
  handL: [0.72, -0.46, 0.4] as V3,
  elbowR: [-0.9, -0.5, -0.5] as V3,
  elbowL: [1, -0.2, -0.6] as V3,
  feet: { left: 0.075, right: -0.03 },
};

/** A fluted bone spike set into a scalloped gold collar socket with beaded rim. */
function chaosSpike(k: Kit, at: V3, rz: number, rx: number, long: number, r = 0.0135): void {
  k.group({ x: at[0], y: at[1], z: at[2], rz, rx }, () => {
    k.add(lathe([
      [r * 1.38, -0.006], [r * 1.42, 0.0], [r * 1.34, 0.005], [r * 1.08, 0.009],
      [r * 0.88, long * 0.18], [r * 0.72, long * 0.35], [r * 0.56, long * 0.52],
      [r * 0.42, long * 0.68], [r * 0.22, long * 0.86], [0.001, long],
    ], 28, { ends: ["open", 0.001] }), (_x, y) => (y < 0.009 ? GOLD : tone(shade(SPIKE, 0.86), SPIKE, y / long)), {
      shine: 0.48, crisp: true,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.add(new SphereGeometry(r * 0.16, 8, 6), GOLD, { x: Math.cos(a) * r * 1.34, y: 0.004, z: Math.sin(a) * r * 1.34, shine: 0.85 });
    }
  });
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // High-subdivision crimson Chaos beast-helm dome.
    k.add(sweep(smooth([
      { at: [0, -0.1, -0.01], w: 0.07, h: 0.062 },
      { at: [0, -0.05, -0.004], w: 0.07, h: 0.068 },
      { at: [0, 0.02, -0.004], w: 0.077, h: 0.076 },
      { at: [0, 0.062, -0.01], w: 0.062, h: 0.066 },
      { at: [0, 0.088, -0.014], w: 0.028, h: 0.034 },
    ], 32), { sides: 52, ends: [0, 0.006] }), RED, { shine: 0.88 });

    // 4 segmented rear neck-guard lames behind the helm with brass rivets.
    for (let i = 0; i < 4; i++) {
      const yBase = -0.056 - i * 0.015;
      const zBase = -0.031 - i * 0.003;
      const wLame = 0.071 + i * 0.004;
      k.add(sweep(smooth([
        { at: [0, yBase - 0.01, zBase - 0.002], w: wLame, h: 0.044 },
        { at: [0, yBase, zBase], w: wLame - 0.002, h: 0.042 },
      ], 4), { sides: 34, ends: ["open", "open"] }), i === 3 ? GOLD : shade(RED, 0.88), { shine: 0.88 });
      for (let j = -2; j <= 2; j++) {
        const a = Math.PI + j * 0.34;
        k.add(new SphereGeometry(0.0028, 8, 6), GOLD, { x: Math.sin(a) * wLame, y: yBase - 0.004, z: zBase + Math.cos(a) * 0.043, shine: 0.85 });
      }
    }

    // Armored snout with bevelled cheek plates & gold lip trim.
    k.add(sweep(smooth([
      { at: [0, -0.012, 0.052], w: 0.036, h: 0.03 },
      { at: [0, -0.034, 0.088], w: 0.026, h: 0.026 },
      { at: [0, -0.052, 0.109], w: 0.013, h: 0.015 },
    ], 24), { sides: 38, ends: ["open", 0.004], square: 2.6 }), shade(RED, 0.88), { shine: 0.88 });

    // Sculpted gold crest keel running from back crown down the snout tip.
    k.add(sweep(smooth([
      { at: [0, 0.092, -0.02], w: 0.007, h: 0.018 },
      { at: [0, 0.062, 0.048], w: 0.009, h: 0.016 },
      { at: [0, 0.016, 0.078], w: 0.0085, h: 0.012 },
      { at: [0, -0.03, 0.112], w: 0.0034, h: 0.005 },
    ], 30), { sides: 22, ends: [0.002, 0.002] }), GOLD, { shine: 0.85 });

    both((s) => {
      // Deep dark eye cavity + glowing ember slit + bright white-amber core + sculpted angry gold brow ridge.
      k.add(new SphereGeometry(0.017, 22, 16), 0x2a1614, { x: s * 0.037, y: -0.002, z: 0.061, s: [1.25, 0.72, 0.6], rz: s * 0.4 });
      k.add(sweep(smooth([
        { at: [s * 0.021, -0.0055, 0.0755], w: 0.0032 },
        { at: [s * 0.038, -0.0005, 0.072], w: 0.0068 },
        { at: [s * 0.055, 0.009, 0.0585], w: 0.0018 },
      ], 12), { sides: 16, side: [0, 1, 0] }), EMBER, { glow: true });
      k.add(new SphereGeometry(0.004, 14, 10), EMBER_CORE, { x: s * 0.038, y: -0.0005, z: 0.0755, s: [1.4, 0.7, 0.5], glow: true });
      k.add(sweep(smooth([
        { at: [s * 0.014, 0.005, 0.076], w: 0.0045 },
        { at: [s * 0.038, 0.016, 0.07], w: 0.0052 },
        { at: [s * 0.062, 0.022, 0.048], w: 0.004 },
      ], 14), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.85 });

      // Nostril vents on snout.
      k.add(new SphereGeometry(0.0042, 10, 8), 0x1e100e, { x: s * 0.009, y: -0.039, z: 0.106, s: [0.8, 1.3, 0.5] });

      // Jaw fangs protruding sharply downward from the snout rim.
      for (let i = 0; i < 4; i++) {
        k.add(lathe([[0.0072, 0], [0.005, 0.015], [0.001, 0.026 + (i === 0 ? 0.014 : i === 1 ? 0.006 : 0)]], 18), 0xf2ead6, {
          x: s * (0.015 + i * 0.0065),
          y: -0.052 + i * 0.003,
          z: 0.098 - i * 0.011,
          rx: Math.PI,
        });
      }

      // Massive sweeping great horns with ornate gold root cuffs and concentric horn growth rings.
      const hornRaw = smooth([
        { at: [s * 0.058, 0.044, -0.01], w: 0.0245 },
        { at: [s * 0.108, 0.058, -0.016], w: 0.0225 },
        { at: [s * 0.152, 0.098, -0.012], w: 0.0165 },
        { at: [s * 0.162, 0.152, 0.004], w: 0.01 },
        { at: [s * 0.142, 0.202, 0.022], w: 0.0015 },
      ], 48).map((g, idx) => (idx > 4 && idx < 44 ? { ...g, w: g.w * (1 + (idx % 2 ? 0.055 : -0.035)) } : g));
      k.add(sweep(hornRaw, { sides: 34, ends: ["open", 0.001], side: [0, 0, 1] }), (x, y) => (
        y > 0.14 ? shade(SPIKE, 1.06) : Math.abs(x) < 0.085 ? GOLD : shade(SPIKE, 0.82)
      ), { crisp: true, shine: 0.34 });

      // Smaller brow horns & cheek tusks with gold socket rings.
      k.add(point([s * 0.034, 0.066, 0.044], [s * 0.042, 0.1, 0.066], [s * 0.036, 0.142, 0.066], 0.0115, { sides: 22, side: [1, 0, 0] }), SPIKE);
      k.add(lathe([[0.013, -0.004], [0.0145, 0.004]], 24), GOLD, { x: s * 0.036, y: 0.072, z: 0.048, rx: 0.5, shine: 0.85 });
      k.add(point([s * 0.064, -0.05, 0.024], [s * 0.088, -0.074, 0.044], [s * 0.086, -0.108, 0.07], 0.0115, { sides: 20 }), SPIKE);
    });
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
  // 4 articulated hip fauld lames with gold border & dome brass rivets.
  for (let i = 3; i >= 0; i--) {
    const [top, low] = [w.y + 0.004 - i * 0.0195 * u, w.y - 0.026 * u - i * 0.0195 * u];
    const grow = (t: number): number => 1 + 0.36 * ((i + t) / 4);
    k.add(sweep(smooth([
      { at: [0, low, 0], w: w.w * grow(1.05), h: w.h * grow(1.15) },
      { at: [0, low + 0.005 * u, 0], w: w.w * grow(1), h: w.h * grow(1.1) },
      { at: [0, top, 0], w: w.w * grow(0.1), h: w.h * grow(0.1) },
    ], 6), { sides: 48, ends: ["open", "open"], square: 2.3 }), (_x, y) => (i === 3 && y < low + 0.0055 * u ? GOLD : i % 2 ? shade(RED, 0.88) : RED), { shine: 0.88, crisp: true });
    for (let j = 0; j < 18; j++) {
      const a = ((j + 0.5) / 18) * TAU;
      k.add(new SphereGeometry(0.004, 10, 7), GOLD, { x: Math.sin(a) * w.w * grow(1.0), y: low + 0.006 * u, z: Math.cos(a) * w.h * grow(1.1), shine: 0.85 });
    }
  }

  // Heavy sculpted crimson breastplate with central ridge & back carapace shoulder-blade armor plates.
  const front = (x: number, z: number, y: number): number => (z > 0 && Math.abs(x) < c.w * 0.28 && y > w.y + 0.02 * u ? 1.07 : 1);
  k.add(sweep(smooth([
    { at: [0, w.y - 0.004, 0], w: w.w * 1.02, h: w.h * 1.04 },
    { at: [0, w.y + (c.y - w.y) * 0.45, 0.003 * u + lean * 0.5], w: w.w * 0.45 + c.w * 0.58, h: w.h * 0.45 + c.h * 0.78 },
    { at: [0, c.y + 0.008 * u, 0.006 * u + lean], w: c.w * 1.05, h: c.h * 1.24 },
    { at: [0, s.y - 0.002, 0.003 * u + lean], w: c.w * 1.0, h: c.h * 1.02 },
    { at: [0, s.y + 0.034 * u, 0.002 * u + lean * 1.2], w: 0.052 * u, h: 0.049 * u },
  ], 34), { sides: 60, ends: ["open", 0], square: 2.35 }), (x, y, z) => shade(RED, front(x, z, y)), { shine: 0.92 });

  // Sculpted pectoral gold trim & central sternum ridge.
  k.add(sweep(smooth([
    { at: [0, c.y + 0.005 * u, c.h * 1.24 + lean], w: 0.005, h: 0.005 },
    { at: [0, s.y - 0.008, c.h * 1.06 + lean], w: 0.006, h: 0.006 },
  ], 10), { sides: 14, ends: [0.002, 0.002] }), GOLD, { shine: 0.85 });

  // Flush curved back carapace shoulder-blade ridges + gold trim gorget with dome brass rivets.
  both((sd) => {
    k.add(sweep(smooth([
      { at: [sd * 0.024, s.y - 0.012, -c.h * 0.96 + lean], w: 0.006, h: 0.005 },
      { at: [sd * c.w * 0.48, c.y + 0.025, -c.h * 1.04 + lean * 0.7], w: 0.0075, h: 0.006 },
      { at: [sd * c.w * 0.65, c.y - 0.028, -c.h * 0.84 + lean * 0.5], w: 0.0055, h: 0.005 },
    ], 18), { sides: 16, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
    // Pectoral Chaos arc trim on front chest.
    k.add(sweep(smooth([
      { at: [sd * 0.016, s.y + 0.002, c.h * 1.04 + lean], w: 0.004, h: 0.004 },
      { at: [sd * c.w * 0.55, c.y + 0.028, c.h * 1.12 + lean], w: 0.0045, h: 0.0045 },
      { at: [sd * c.w * 0.88, c.y + 0.004, c.h * 0.65 + lean], w: 0.004, h: 0.004 },
    ], 16), { sides: 14, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
  });
  k.add(sweep(smooth([
    { at: [0, s.y + 0.018 * u, 0.002 * u + lean * 1.2], w: 0.066 * u * 1.15, h: 0.06 * u * 1.15 },
    { at: [0, s.y + 0.032 * u, 0.002 * u + lean * 1.2], w: 0.062 * u * 1.15, h: 0.057 * u * 1.15 },
    { at: [0, s.y + 0.046 * u, 0.002 * u + lean * 1.3], w: 0.05 * u * 1.15, h: 0.047 * u * 1.15 },
  ], 10), { sides: 48, ends: ["open", 0] }), GOLD, { shine: 0.85 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    k.add(new SphereGeometry(0.004, 10, 7), shade(GOLD, 1.15), { x: Math.sin(a) * 0.072 * u, y: s.y + 0.024 * u, z: Math.cos(a) * 0.066 * u + lean * 1.2, shine: 0.88 });
  }

  // Heavy dark belt with studs.
  k.add(lathe([[1.0, -0.013 * u], [1.05, -0.008 * u], [1.06, 0], [1.05, 0.008 * u], [1.0, 0.013 * u]], 48, { square: 2.3, ends: ["open", "open"] }), DARK, { y: w.y, s: [w.w * 1.05, 1, w.h * 1.08] });

  // Sculpted Demonic Gold Belly Maw with dark inner throat and 11 sharp fangs.
  k.group({ y: c.y - 0.02, z: c.h * 1.24 + lean }, () => {
    k.add(plate([[-0.064, 0.034], [-0.045, 0.02], [-0.03, 0.012], [0, 0.02], [0.03, 0.012], [0.045, 0.02], [0.064, 0.034], [0.055, 0], [0.046, -0.03], [0.022, -0.044], [0, -0.054], [-0.022, -0.044], [-0.046, -0.03], [-0.055, 0]], 0.014, 0.003), shade(DARK, 0.58), { shine: 0.35 });
    k.add(sweep(smooth([
      [-0.062, 0.032], [-0.03, 0.013], [0, 0.021], [0.03, 0.013], [0.062, 0.032],
      [0.044, -0.028], [0, -0.052], [-0.044, -0.028], [-0.062, 0.032],
    ].map(([x, y]) => ({ at: [x!, y!, 0.009] as V3, w: 0.005 })), 24), { sides: 16, ends: ["open", "open"], side: [0, 0, 1] }), GOLD, { shine: 0.85 });
    for (const [x, y, d] of [
      [-0.046, 0.022, -1], [-0.03, 0.014, -1], [-0.015, 0.017, -1], [0, 0.019, -1], [0.015, 0.017, -1], [0.03, 0.014, -1], [0.046, 0.022, -1],
      [-0.032, -0.031, 1], [-0.012, -0.04, 1], [0.012, -0.04, 1], [0.032, -0.031, 1],
    ] as const) {
      k.add(lathe([[0.0082, 0], [0.0046, 0.02], [0.001, 0.034]], 16), GOLD, { x, y: y + d * 0.004, z: 0.009, rx: d < 0 ? Math.PI : 0, shine: 0.88 });
    }
  });
}

function buildChestGear(k: Kit, m: Measures, banner: number): void {
  // 3-lame Chaos Pauldrons with dome brass rivets, gold edge piping, shoulder dome boss, and 5 spikes each.
  both((s) => {
    k.group({ x: s * m.shoulder.x * 1.03, y: m.shoulder.y + 0.02 * m.unit, z: 0, rz: -s * 0.26, s: m.unit * 1.32 }, () => {
      for (let i = 2; i >= 0; i--) {
        const [y, r] = [-i * 0.02, 0.056 - i * 0.004];
        k.add(sweep(smooth([
          { at: [s * i * 0.004, y - 0.026, 0], w: r, h: r * 1.05 },
          { at: [s * i * 0.004, y - 0.02, 0], w: r, h: r * 1.05 },
          { at: [s * i * 0.004, y + 0.004, 0], w: r * 0.9, h: r * 0.95 },
          { at: [s * i * 0.004, y + 0.024, 0], w: r * 0.5, h: r * 0.52 },
        ], 14), { sides: 38, ends: ["open", 0.008] }), (_x, h) => (i === 0 && h < y - 0.0205 ? GOLD : i % 2 ? shade(RED, 0.88) : RED), { shine: 0.92, crisp: true });
        for (let j = 0; j < 10; j++) {
          const a = ((j + 0.5) / 10) * TAU;
          k.add(new SphereGeometry(0.0032, 8, 6), GOLD, { x: s * i * 0.004 + Math.cos(a) * r, y: y - 0.017, z: Math.sin(a) * r * 1.05, shine: 0.85 });
        }
      }
    });
    const [x, y] = [s * m.shoulder.x * 1.06, m.shoulder.y + 0.03];
    chaosSpike(k, [x - s * 0.018, y + 0.034, 0], -s * 0.12, 0, 0.135, 0.018);
    chaosSpike(k, [x + s * 0.034, y + 0.022, 0.0], -s * 0.72, 0, 0.115, 0.016);
    chaosSpike(k, [x + s * 0.062, y - 0.02, 0.0], -s * 1.3, 0, 0.08, 0.0135);
    chaosSpike(k, [x + s * 0.01, y + 0.01, 0.048], -s * 0.3, 0.8, 0.07, 0.0125);
    chaosSpike(k, [x + s * 0.01, y + 0.01, -0.048], -s * 0.3, -0.8, 0.09, 0.0135);
  });

  // 4 dorsal spine spikes with gold sockets.
  for (let i = 0; i < 4; i++) {
    chaosSpike(k, [0, m.shoulder.y + 0.02 - i * 0.05, -m.chest.h * (1.0 + (i === 1 || i === 2 ? 0.05 : 0))], 0, -1.25 - i * 0.12, 0.1 - i * 0.014, 0.015);
  }

  // High-res folded owner-colour tabards (`x2` front, `x1` back with 3D gold claw crest).
  const drapedTabard = (wide: number, long: number, out: number, way: 1 | -1, pointBy: number): void => {
    const y0 = m.waist.y - 0.008 * m.unit;
    const tVals = Array.from({ length: 16 }, (_, j) => 1 - j / 15);
    const aVals = Array.from({ length: 17 }, (_, i) => -1 + (i / 16) * 2);
    const rows = tVals.map((t, j): V3[] =>
      aVals.map((a) => [
        a * wide * (0.85 + t * 0.3) * way,
        y0 - t * long + (j === 0 ? Math.abs(a) * pointBy : 0),
        way * (m.waist.h * (1.1 + (out - 1.1) * Math.sqrt(t)) + 0.012 - Math.abs(a) * 0.008 + Math.sin(a * Math.PI * 3) * 0.0038 * t),
      ]),
    );
    k.add(sheet(rows, 0.006), (_x, y) => (y < y0 - long * 0.88 ? GOLD : banner), { crisp: true });
  };

  k.part("x2", [0, m.waist.y, m.waist.h], () => drapedTabard(0.062, 0.18, 1.85, 1, -0.045));
  k.part("x1", [0, m.waist.y, -m.waist.h], () => {
    drapedTabard(0.102, 0.17, 2, -1, -0.04);
    for (const o of CREST.claw) k.add(plate(o, 0.12, 0.02), GOLD, { y: m.waist.y - 0.09, z: -m.waist.h * 1.75 - 0.02, rx: 0.3, s: 0.048, shine: 0.78 });
  });

  // Layered draped hip-tassets in owner's colour with gold edge trim & dome brass studs.
  both((s) => {
    const tRows = Array.from({ length: 7 }, (_, j) => j / 6);
    const zVals = Array.from({ length: 7 }, (_, i) => -1 + (i / 6) * 2);
    const rows = tRows.map((t): V3[] =>
      zVals.map((za) => {
        const wFactor = 1.62 - t * 0.52 + (1 - Math.abs(za)) * 0.06 * (1 - t);
        const yOff = -0.135 + t * 0.131 - (1 - Math.abs(za)) * 0.033 * (1 - t);
        const zSpan = 0.046 - t * 0.01;
        return [s * m.waist.w * wFactor, m.waist.y + yOff, za * zSpan];
      }),
    );
    k.add(sheet(rows, 0.006), (_x, y) => (y < m.waist.y - 0.128 ? GOLD : shade(banner, 0.9)), { crisp: true });
    for (const z of [-0.026, -0.009, 0.009, 0.026]) {
      k.add(new SphereGeometry(0.0045, 10, 7), GOLD, { x: s * m.waist.w * 1.24, y: m.waist.y - 0.026, z, shine: 0.85 });
    }
  });

  // Horned Chaos belt boss.
  k.add(lathe([[0.036, -0.006], [0.032, 0.01], [0.008, 0.022]], 32, { ends: ["open", 0.002] }), GOLD, { y: m.waist.y, z: m.waist.h * 1.1, rx: HALF, shine: 0.85 });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3, isClaw: boolean): void {
  const u = m.arm;
  const back = (t: number): V3 => lerp(at, from, t);
  k.add(sweep(smooth([
    { at: back(0.68), w: 0.041 * u },
    { at: back(0.6), w: 0.04 * u },
    { at: back(0.2), w: 0.029 * u },
  ], 10), { sides: 34, ends: [0, "open"] }), RED, { shine: 0.92 });
  k.add(sweep([
    { at: back(0.71), w: 0.043 * u },
    { at: back(0.62), w: 0.043 * u },
  ], { sides: 34, ends: [0, 0] }), GOLD, { shine: 0.85 });

  // Articulated plated gauntlet fingers with knuckle plates.
  const size = 0.032 * u;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 24, 16), shade(RED, 0.85), { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1], shine: 0.9 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = smooth([0, 0.35, 0.7, 1].map((t, idx): Ring => {
        const e = wrist + a + (b - a) * t;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (idx === 1 ? 1.15 : 0.9) * (1 - t * 0.16) };
      }), 10);
      k.add(sweep(pts, { sides: 14, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(RED, 0.92), { shine: 0.9 });
    };
    [-0.65, -0.22, 0.22, 0.65].forEach((y, i) => finger(y, 0.65, 3.85 - Math.abs(i - 1.5) * 0.14, 0.86, 0.24));
    finger(0.54, -0.4, -2.0, 0.92, 0.25, 0.14);
  });

  if (isClaw) {
    openHand(k, 0.028 * m.unit, [at[0] + 0.004, at[1] + 0.012, at[2] + 0.014], [(at[0] - from[0]) * 3, 0.35, 0.85], DARK, { claw: 1.3, thumb: -1 });
  }
}

const tongue = (k: Kit, at: readonly V3[], w: number, colour: Paint, flat = 0.5): void =>
  void k.add(sweep(smooth(at.map((p, i) => ({
    at: p,
    w: i === at.length - 1 ? 0.001 : w * (0.75 + Math.sin(((i + 0.4) / at.length) * Math.PI) * 0.45),
    h: i === at.length - 1 ? 0.001 : w * flat * (0.75 + Math.sin(((i + 0.4) / at.length) * Math.PI) * 0.45),
  })), 28), { sides: 20, ends: [0.004, "open"] }), colour, { glow: true });

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.24, rz: 0.3 }, () => {
    // Jagged dark-crimson blade with bright molten edge & glowing ember fuller vein.
    const side: [number, number][] = [[0.022, 0.05], [0.03, 0.12], [0.02, 0.14], [0.033, 0.22], [0.022, 0.24], [0.028, 0.32]];
    k.add(plate([...side, [0, 0.42], ...side.map(([x, y]) => [-x, y] as [number, number]).reverse()], 0.016, 0.005), (x) => (Math.abs(x) > 0.022 ? 0xa04028 : 0x6a2a20), { shine: 0.72, crisp: true });
    k.add(sweep(smooth([{ at: [0, 0.06, 0], w: 0.0035, h: 0.009 }, { at: [0, 0.32, 0], w: 0.002, h: 0.008 }], 14), { sides: 14 }), EMBER, { glow: true });
    // Sweeping horned gold crossguard & corded dark grip with spiked pommel.
    k.add(sweep(smooth([
      { at: [-0.092, 0.092, 0], w: 0.002 },
      { at: [-0.072, 0.052, 0], w: 0.0135 },
      { at: [0, 0.042, 0], w: 0.0175 },
      { at: [0.072, 0.052, 0], w: 0.0135 },
      { at: [0.092, 0.092, 0], w: 0.002 },
    ], 30), { sides: 24, side: [0, 0, 1] }), GOLD, { shine: 0.85 });
    k.add(lathe(Array.from({ length: 21 }, (_, i) => [0.012 + (i % 2 ? 0.0022 : 0), -0.055 + i * 0.0045] as const), 28), (_x, y) => (Math.round((y + 0.055) / 0.0045) % 2 ? GOLD : DARK), { crisp: true });
    chaosSpike(k, [0, -0.054, 0], Math.PI, 0, 0.052, 0.015);

    k.part("spark", [0, 0.16, 0], () => {
      const hot: Paint = (_x, y) => (y < 0.16 ? 0xfff0a0 : y < 0.28 ? 0xffc83c : 0xff9a28);
      const outer: Paint = (_x, y) => (y < 0.12 ? 0xffb030 : y < 0.27 ? 0xff7a1e : 0xf04a18);
      for (const z of [0.012, -0.012]) tongue(k, [[0, 0.07, z], [0.006, 0.15, z], [-0.006, 0.24, z], [0.004, 0.33, z], [0, 0.41, z * 0.5]], 0.0135, hot, 0.35);
      both((s) => {
        tongue(k, [[s * 0.022, 0.06, 0], [s * 0.042, 0.11, 0], [s * 0.034, 0.17, 0], [s * 0.058, 0.232, 0]], 0.0145, outer);
        tongue(k, [[s * 0.024, 0.16, 0], [s * 0.042, 0.22, 0.004], [s * 0.026, 0.29, 0], [s * 0.05, 0.372, 0]], 0.0155, outer);
        tongue(k, [[s * 0.018, 0.28, 0], [s * 0.028, 0.34, -0.004], [s * 0.008, 0.41, 0], [s * 0.024, 0.476, 0]], 0.0145, outer);
      });
      tongue(k, [[0, 0.33, 0], [-0.004, 0.41, 0], [0.012, 0.47, 0], [0, 0.545, 0]], 0.016, outer);
    });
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
  ], 24), { sides: 38, ends: ["open", 0.008] }), RED, { shine: 0.92 });
  for (const t of [0.28, 0.68]) {
    const p = lerp(ankle, knee, t);
    k.add(lathe([[0.036 * l, -0.004], [0.038 * l, 0], [0.036 * l, 0.004]], 28), DARK_LEATHER, { x: p[0], y: p[1], z: p[2] });
  }
  // Spiked winged knee poleyn.
  k.group({ x: knee[0], y: knee[1], z: knee[2] + 0.018 * l, rx: HALF - 0.1, s: l }, () => {
    k.add(lathe([[0.031, -0.004], [0.027, 0.012], [0.012, 0.024], [0.002, 0.052]], 28, { ends: ["open", 0.002] }), GOLD, { shine: 0.85 });
    k.add(plate([[-0.032, -0.006], [0.032, -0.006], [0.022, 0.012], [-0.022, 0.012]], 0.006, 0.0015), RED, { x: Math.sign(x) * 0.022, y: 0.006, rz: Math.sign(x) * 0.4, shine: 0.9 });
  });
  // Articulated pointed Chaos sabaton with gold ankle collar & sole.
  k.group({ x, y: y - 0.04 * u, z, ry: Math.sign(x) * 0.24, s: u }, () => {
    const w = l / u;
    const shoe = smooth([
      { at: [0, 0.024, -0.034], w: 0.023 * w, h: 0.022 },
      { at: [0, 0.028, 0.004], w: 0.031 * w, h: 0.028 },
      { at: [0, 0.02, 0.044], w: 0.03 * w, h: 0.02 },
      { at: [0, 0.012, 0.0836], w: 0.011 * w, h: 0.01 },
    ], 24);
    k.add(sweep(shoe, { sides: 34, ends: [0.008, 0.006], square: 2.6 }), shade(RED, 0.9), { shine: 0.88 });
    k.add(sweep([
      { at: [0, 0.0215, 0.032], w: 0.0325 * w, h: 0.0225 },
      { at: [0, 0.0205, 0.041], w: 0.032 * w, h: 0.0215 },
    ], { sides: 34, ends: [0, 0], square: 2.6 }), GOLD, { shine: 0.85 });
    k.add(sweep(shoe.map(({ at, w: sw }) => ({ at: [0, 0.0045, at[2] * 1.02] as V3, w: sw * 1.06, h: 0.0045 })), { sides: 14, ends: [0.005, 0.004] }), DARK_LEATHER);
  });
}

function buildGrom(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);

  // Legs: right then left.
  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, 0.08), w: 0.036 * M.leg },
        { at: lerp(hip, mid, 0.55), w: 0.037 * M.leg },
        { at: lerp(hip, mid, 1.05), w: 0.031 * M.leg },
      ], 12), { sides: 34, ends: ["open", 0.014 * M.leg] }), DARK);
      // Fluted crimson thigh cuisse with gold lower edge.
      const y = M.hip.y;
      k.add(sweep(smooth([
        { at: [side * M.hip.x * 1.2, y - M.thigh * 0.8, 0.012 * M.unit], w: 0.04 * M.leg },
        { at: [side * M.hip.x * 1.17, y - M.thigh * 0.68, 0.011 * M.unit], w: 0.041 * M.leg },
        { at: [side * M.hip.x * 0.85, y - M.thigh * 0.05, 0.002], w: 0.036 * M.leg },
      ], 12), { sides: 34, ends: ["open", "open"] }), (_x, h) => (h < y - M.thigh * 0.69 ? GOLD : shade(RED, 0.92)), { shine: 0.88, crisp: true });
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildGreave(k, M, end, mid));
    });
  });

  // Upper body: chest (with x2 front tabard & x1 rear tabard), head, armR -> foreR -> weapon (with spark), armL -> foreL.
  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M)));
    k.group({ ry: twist }, () => {
      k.group({ z: M.lean ?? 0 }, () => buildChestGear(k, { ...M, shoulder: { ...M.shoulder, z: 0 } }, banner));
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              k.add(sweep(smooth([up(-0.12, 0.036), up(0.5, 0.035), up(0.86, 0.032), down(0.24, 0.031)], 26), { sides: 36, ends: ["open", "open"] }), RED, { shine: 0.9 });
              k.add(sweep(smooth([down(0.1, 0.035), down(0.82, 0.027)], 12), { sides: 36, ends: ["open", "open"] }), RED, { shine: 0.9 });
            });
            // Spiked winged elbow couter guard.
            k.add(new SphereGeometry(0.038 * M.arm, 24, 16), RED, { x: mid[0], y: mid[1], z: mid[2], shine: 0.92 });
            chaosSpike(k, [mid[0] + side * 0.024 * M.arm, mid[1], mid[2] - 0.028 * M.arm], -side * 0.9, -0.7, 0.048, 0.011);
            buildHand(k, M, end, mid, side > 0);
            hold();
          });
        });
      };

      buildArm(-1, hands.R, hintR, () => {
        k.part("weapon", hands.R, () => k.group({ x: hands.R[0], y: hands.R[1], z: hands.R[2], ry: -twist, s: M.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, () => {});
    });
  });
}

export const grom: Finished = {
  ...ordinary,
  build: buildGrom,
};
