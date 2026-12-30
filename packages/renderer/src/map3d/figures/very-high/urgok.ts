// Very-high-detail Urgok, the orc hero: sculpted wedge orc skull with furrowed brow,
// flared nostrils, scarred cheek, snarling teeth, gold-ringed curved tusks, pierced notched ears and 13-lock
// fluted red hair crest with gold rings; riveted V-pointed belly lames, keeled barrel breastplate and spiked
// gorget; three-tier flanged spiked pauldrons; muscled arms with splinted bracers and armoured gauntlets;
// riveted leather-and-iron tasset kilt, torn war cloak with gold claw crest and folded banner tabards;
// articulated thigh cuisses, winged knee poleyns and multi-lame clawed sabatons; and forged double-bevelled
// jagged cleaver great-axe with cheek-plates and rivets.
import { SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { URGOK } from "../urgok";
import { fluted, inHead, mix, point } from "../body";
import type { Finished } from "../finished";
import { CREST as SIGNS, drape } from "../hero-form";
import { bracer, person } from "../hero-kit-14";
import { both, DARK_LEATHER, type Fit, GOLD, LEATHER, type Measures, shade, withLeg } from "../soldier";

const SKIN = 0x7fb043;
const IRON = 0x767b86;
const EDGE = 0xa3a9b4;
const SPIKE = 0xd9d4c8;
const CREST = 0xd2402a;
const HALF = Math.PI / 2;

const MEASURES = person({
  s: 1.34,
  legs: 0.86,
  torso: 1.02,
  reach: 1.22,
  shoulder: 0.134,
  chest: [0.12, 0.092],
  waist: [0.092, 0.074],
  hip: 0.062,
  head: 0.071,
  headZ: 0.078,
  arm: 1.5,
  leg: 1.45,
  lean: 0.03,
  neck: 0.07,
});

const STANCE = {
  twist: -0.12,
  handR: [-0.6, -0.6, 0.42] as V3,
  handL: [0.6, -0.66, 0.36] as V3,
  elbowR: [-1, 0.1, -0.6] as V3,
  elbowL: [1, 0.1, -0.6] as V3,
  feet: { left: 0.05, right: -0.04 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

const goldSpike = (k: Kit, x: number, y: number, z: number, long: number, r: number, turn: { rx?: number; rz?: number } = {}): void => {
  k.group({ x, y, z, ...turn }, () => {
    k.add(sweep(smooth([
      { at: [0, 0, 0], w: r },
      { at: [0, long * 0.55, 0], w: r * 0.55 },
      { at: [0, long, 0], w: 0.0015 },
    ], 12), { sides: 34, ends: ["open", 0.0015] }), (_px, py) => (py > long * 0.65 ? 0xf2ece0 : SPIKE), { shine: 0.65 });
    k.add(lathe([[r * 1.28, -0.006], [r * 1.34, 0], [r * 1.06, 0.009]], 36, { ends: ["open", 0] }), GOLD, { shine: 0.82 });
  });
};

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    const cranium = smooth([
      { at: [0, -0.09, 0.034], w: 0.044, h: 0.037 },
      { at: [0, -0.06, 0.028], w: 0.076, h: 0.062 },
      { at: [0, -0.024, 0.014], w: 0.074, h: 0.065 },
      { at: [0, 0.022, 0], w: 0.065, h: 0.067 },
      { at: [0, 0.056, -0.006], w: 0.047, h: 0.053 },
    ], 34);
    k.add(sweep(cranium, { sides: 68, ends: [0.008, 0.014] }), (x, y, z) => {
      if (x > 0.026 && x < 0.052 && Math.abs(y - 0.008 + (x - 0.035) * 0.8) < 0.004 && z > 0.042) return 0xa8be7a;
      return y < -0.065 && z > 0.04 ? shade(SKIN, 0.9) : SKIN;
    });
    k.add(sweep(smooth([
      { at: [0, -0.122, -0.052], w: 0.07 },
      { at: [0, -0.07, -0.032], w: 0.064 },
      { at: [0, -0.02, -0.014], w: 0.058 },
    ], 16), { sides: 42, ends: ["open", "open"] }), shade(SKIN, 0.86));

    k.add(sweep(smooth([
      { at: [0, 0.008, 0.064], w: 0.012, h: 0.01 },
      { at: [0, -0.01, 0.083], w: 0.0185, h: 0.014 },
      { at: [0, -0.023, 0.077], w: 0.025, h: 0.012 },
    ], 18), { sides: 34, ends: ["open", 0.005] }), shade(SKIN, 0.88));
    both((s) => k.add(new SphereGeometry(0.0058, 12, 8), 0x3b241c, { x: s * 0.01, y: -0.018, z: 0.086 }));

    k.add(sweep(smooth([
      { at: [-0.063, 0.022, 0.04], w: 0.0095 },
      { at: [-0.032, 0.033, 0.065], w: 0.0135 },
      { at: [0, 0.015, 0.075], w: 0.012 },
      { at: [0.032, 0.033, 0.065], w: 0.0135 },
      { at: [0.063, 0.022, 0.04], w: 0.0095 },
    ], 28), { sides: 28, side: [0, 1, 0], ends: [0.004, 0.004] }), shade(SKIN, 0.74));
    both((s) => k.add(shape.box(0.004, 0.016, 0.006), shade(SKIN, 0.65), { x: s * 0.008, y: 0.026, z: 0.071, rz: -s * 0.2 }));

    k.add(sweep(smooth([
      { at: [-0.046, -0.05, 0.062], w: 0.006 },
      { at: [-0.022, -0.052, 0.082], w: 0.0065 },
      { at: [0, -0.053, 0.091], w: 0.007 },
      { at: [0.022, -0.052, 0.082], w: 0.0065 },
      { at: [0.046, -0.05, 0.062], w: 0.006 },
    ], 16), { sides: 22, side: [0, 1, 0] }), 0x3b221b);
    for (const [x, z, h] of [[-0.029, 0.076, 0.013], [-0.019, 0.085, 0.015], [-0.009, 0.091, 0.017], [0, 0.093, 0.014], [0.009, 0.091, 0.017], [0.019, 0.085, 0.015], [0.029, 0.076, 0.013]] as const) {
      k.add(shape.cone(0.0052, h, 16), SPIKE, { x, y: -0.044, z });
    }

    both((s) => {
      k.add(new SphereGeometry(0.016, 24, 18), shade(SKIN, 0.62), { x: s * 0.0285, y: 0.006, z: 0.0615, s: [1.15, 1.02, 0.6] });
      k.add(new SphereGeometry(0.0138, 24, 18), 0xffc62e, { x: s * 0.0285, y: 0.006, z: 0.0655, s: [1.1, 1, 0.6] });
      k.add(shape.gem(0.0062), 0x2a1510, { x: s * 0.0275, y: 0.005, z: 0.0745 });
      k.add(shape.gem(0.0026), 0xffffff, { x: s * 0.0305, y: 0.009, z: 0.0755 });

      const tusk = smooth([
        { at: [s * 0.036, -0.072, 0.074], w: 0.0135 },
        { at: [s * 0.045, -0.046, 0.092], w: 0.013 },
        { at: [s * 0.049, -0.022, 0.095], w: 0.0088 },
        { at: [s * 0.048, 0.002, 0.088], w: 0.0015 },
      ], 28);
      k.add(sweep(tusk, { sides: 34, ends: ["open", 0.001] }), (_x, y) => (y > -0.025 ? 0xffffff : 0xf6ecd2), { shine: 0.32 });
      k.add(sweep([
        { at: [s * 0.044, -0.052, 0.089], w: 0.016 },
        { at: [s * 0.045, -0.045, 0.092], w: 0.017 },
        { at: [s * 0.046, -0.037, 0.093], w: 0.0155 },
      ], { sides: 36, ends: [0, 0] }), GOLD, { shine: 0.85 });

      k.add(point([s * 0.058, -0.008, -0.004], [s * 0.11, 0.012, -0.024], [s * 0.168, 0.026, -0.05], 0.031, { flat: 0.4, full: 0.78, sides: 28 }), shade(SKIN, 0.94));
      k.add(point([s * 0.068, -0.006, 0.001], [s * 0.11, 0.01, -0.018], [s * 0.148, 0.02, -0.038], 0.016, { flat: 0.3, full: 0.7, sides: 20 }), shade(SKIN, 0.7));
      for (const [ex, ey, ez, er] of [[0.116, -0.012, -0.022, 0.0135], [0.132, -0.005, -0.029, 0.011], [0.146, 0.002, -0.036, 0.009]] as const) {
        k.add(lathe([[er, -0.0025], [er + 0.0015, 0], [er, 0.0025]], 32, { ends: [0, 0] }), GOLD, { x: s * ex, y: ey, z: ez, rx: HALF, shine: 0.84 });
      }
    });

    for (let i = 0; i < 13; i++) {
      const a = 1.02 - i * 0.23;
      const [y, z] = [0.006 + Math.cos(a) * 0.066, -0.006 + Math.sin(a) * 0.066];
      const long = 0.074 + Math.sin(((i + 1) / 14) * Math.PI) * 0.058;
      k.group({ y, z, rx: a - 0.25 }, () => {
        const g = fluted(sweep(smooth([
          { at: [0, -0.012, 0], w: 0.015, h: 0.023 },
          { at: [0, long * 0.45, -0.004], w: 0.0135, h: 0.024 },
          { at: [0, long * 0.78, -0.013], w: 0.0085, h: 0.014 },
          { at: [0, long, -0.024], w: 0.002, h: 0.003 },
        ], 26), { sides: 40, ends: ["open", 0.002] }), 40, () => 0.14);
        k.add(g, (_x, h) => (h > long * 0.55 ? shade(CREST, 1.18) : h < long * 0.2 ? shade(CREST, 0.72) : CREST));
        if (i % 3 === 1) {
          k.add(lathe([[0.022, 0.008], [0.024, 0.015], [0.022, 0.022]], 28, { ends: ["open", "open"] }), GOLD, { s: [0.7, 1, 1], shine: 0.8 });
        }
      });
    }
  });
}

function buildTrunk(k: Kit, m: Measures, beltCol: number): void {
  const { waist: w, chest: c, shoulder: s, unit: u, lean = 0 } = m;
  const hem = w.y - 0.085 * u;
  const n = 68;

  k.add(sweep(smooth([
    { at: [0, hem, 0], w: w.w * 1.32, h: w.h * 1.38 },
    { at: [0, w.y - 0.03 * u, 0], w: w.w * 1.18, h: w.h * 1.18 },
    { at: [0, w.y + 0.01, 0], w: w.w, h: w.h },
  ], 10), { sides: n, ends: [0.006, "open"], square: 2.3 }), (_x, y) => (y < hem + 0.014 ? DARK_LEATHER : 0x7d6a58));

  for (let i = 0; i < 4; i++) {
    const y = w.y + (0.004 + i * 0.017) * u;
    const g = 1.03 + i * 0.072;
    k.add(sweep([
      { at: [0, y, lean * i * 0.16], w: w.w * g, h: w.h * g },
      { at: [0, y + 0.01 * u, lean * i * 0.16], w: w.w * (g + 0.022), h: w.h * (g + 0.022) },
      { at: [0, y + 0.02 * u, lean * i * 0.16], w: w.w * (g + 0.03), h: w.h * (g + 0.03) },
    ], { sides: n, ends: [0, 0], square: 2.3 }), i % 2 ? EDGE : IRON, { shine: 0.78 });
    for (let r = 0; r < 14; r++) {
      const a = (r / 14) * Math.PI * 2;
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      const f = (Math.abs(ca) ** 2.3 + Math.abs(sa) ** 2.3) ** (-1 / 2.3);
      k.add(new SphereGeometry(0.0044 * u, 12, 8), GOLD, { x: ca * f * w.w * (g + 0.024), y: y + 0.01 * u, z: lean * i * 0.16 + sa * f * w.h * (g + 0.024), shine: 0.82 });
    }
  }

  k.add(sweep(smooth([
    { at: [0, c.y - 0.022 * u, lean * 0.7], w: c.w * 0.98, h: c.h * 0.98 },
    { at: [0, c.y + 0.008, lean], w: c.w * 1.07, h: c.h * 1.1 },
    { at: [0, s.y + 0.004, lean], w: c.w * 0.99, h: c.h * 0.96 },
    { at: [0, s.y + 0.04 * u, lean * 1.2], w: 0.072 * u, h: 0.06 * u },
  ], 28), { sides: 72, ends: [0, 0], square: 2.4 }), (x, _y, z) => (Math.abs(x) < 0.018 && z > c.h * 0.8 ? EDGE : IRON), { shine: 0.84 });
  k.add(sweep([
    { at: [0, c.y - 0.03 * u, lean * 0.7], w: c.w * 1.01, h: c.h * 1.01 },
    { at: [0, c.y - 0.016 * u, lean * 0.7], w: c.w * 1.04, h: c.h * 1.05 },
  ], { sides: 72, ends: [0, 0], square: 2.4 }), GOLD, { shine: 0.8 });
  k.add(sweep(smooth([
    { at: [0, c.y - 0.018 * u, c.h * 1.05 + lean * 0.8], w: 0.009, h: 0.006 },
    { at: [0, c.y + 0.015 * u, c.h * 1.12 + lean], w: 0.011, h: 0.007 },
    { at: [0, s.y + 0.018 * u, c.h * 0.82 + lean * 1.1], w: 0.008, h: 0.005 },
  ], 12), { sides: 18, side: [1, 0, 0] }), EDGE, { shine: 0.85 });

  k.add(lathe([[1.02, -0.017 * u], [1.06, 0], [1.02, 0.013 * u]], 68, { square: 2.3, ends: ["open", "open"] }), (_x, y) => (Math.abs(y) > 0.01 * u ? DARK_LEATHER : beltCol), { y: w.y, s: [w.w * 1.1, 1, w.h * 1.12] });
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(ca) ** 2.3 + Math.abs(sa) ** 2.3) ** (-1 / 2.3);
    if (sa > 0.8 && Math.abs(ca) < 0.3) continue;
    k.add(new SphereGeometry(0.0058 * u, 12, 8), GOLD, { x: ca * f * w.w * 1.14, y: w.y, z: sa * f * w.h * 1.16, shine: 0.82 });
  }

  k.add(sweep([
    { at: [0, s.y + 0.022 * u, lean * 1.1], w: 0.086 * u, h: 0.074 * u },
    { at: [0, s.y + 0.036 * u, lean * 1.12], w: 0.091 * u, h: 0.078 * u },
    { at: [0, s.y + 0.052 * u, lean * 1.15], w: 0.094 * u, h: 0.081 * u },
  ], { sides: 60, ends: ["open", 0] }), EDGE, { shine: 0.84 });
  for (const a of [0.9, 1.6, 2.3, 3.1416, 3.98, 4.68, 5.38]) {
    goldSpike(k, Math.sin(a) * 0.09 * u, s.y + 0.038 * u, lean * 1.1 + Math.cos(a) * 0.077 * u, 0.04, 0.01, { rx: Math.cos(a) * 1.0, rz: -Math.sin(a) * 1.0 });
  }
}

function buildHipTassets(k: Kit, m: Measures, side: 1 | -1): void {
  const { waist: w, unit: u } = m;
  k.follow(side > 0 ? "legL" : "legR", withLeg(m), () => {
    const tSteps = Array.from({ length: 10 }, (_, i) => i / 9);
    const offs = [-0.22, -0.15, -0.075, 0, 0.075, 0.15, 0.22];
    for (const [idx, ang] of [[0, 0.35], [1, 0.95], [2, 1.55], [3, 2.15]] as const) {
      const rows = tSteps.map((t) =>
        offs.map((off): V3 => {
          const a = ang + off;
          return [
            side * Math.sin(a) * w.w * (1.14 + t * 0.34),
            w.y - t * 0.082 * u - (off === 0 && t === 1 ? 0.012 * u : 0),
            Math.cos(a) * w.h * (1.14 + t * 0.34),
          ];
        }),
      );
      k.add(sheet(side > 0 ? rows.reverse() : rows, 0.005), (_x, y) => (y < w.y - 0.066 * u ? IRON : idx % 2 ? DARK_LEATHER : LEATHER), { shine: 0.3 });
      k.add(new SphereGeometry(0.0048 * u, 12, 8), GOLD, { x: side * Math.sin(ang) * w.w * 1.18, y: w.y - 0.016 * u, z: Math.cos(ang) * w.h * 1.18, shine: 0.8 });
    }
  });
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  const u = m.unit;

  drape(k, {
    y: m.shoulder.y - 0.004,
    end: m.waist.y - 0.06,
    top: m.shoulder.x * 0.68,
    hem: m.shoulder.x * 1.14,
    z: m.chest.h * 0.98,
    back: 0.075,
    wrap: [0.015, 0.04],
    folds: 12,
    depth: 0.013,
    torn: 0.042,
    colour: banner,
    trim: GOLD,
    edge: 0.08,
    lining: DARK_LEATHER,
    crest: { outline: SIGNS.claw, colour: GOLD, at: 0.48, size: 0.062 },
  });

  both((s) => k.group({ x: s * m.shoulder.x * 1.06, y: m.shoulder.y + 0.02, z: 0, rz: -s * 0.32 }, () => {
    for (const i of [2, 1, 0]) {
      const yOff = -i * 0.022;
      const xOff = s * i * 0.009;
      const scaleW = (0.064 + i * 0.004) * u;
      const scaleH = (0.068 + i * 0.004) * u;
    k.add(sweep(smooth([
      { at: [xOff, -0.026 + yOff, 0], w: scaleW, h: scaleH },
      { at: [xOff * 0.7, 0.0 + yOff, 0], w: scaleW * 0.95, h: scaleH * 0.95 },
      { at: [0, 0.034 + yOff * 0.8, 0], w: 0.036 * u, h: 0.038 * u },
    ], 24), { sides: 72, ends: ["open", 0.01] }), i === 1 ? EDGE : IRON, { shine: 0.84 });
    k.add(sweep([
      { at: [xOff, -0.03 + yOff, 0], w: scaleW * 1.03, h: scaleH * 1.03 },
      { at: [xOff, -0.022 + yOff, 0], w: scaleW * 1.03, h: scaleH * 1.03 },
    ], { sides: 72, ends: ["open", "open"] }), i === 0 ? GOLD : EDGE, { shine: 0.8 });
      for (let r = 0; r < 10; r++) {
        const a = (r / 10) * Math.PI * 2;
        k.add(new SphereGeometry(0.004 * u, 12, 8), i === 0 ? GOLD : SPIKE, { x: xOff + Math.cos(a) * scaleW * 1.03, y: -0.026 + yOff, z: Math.sin(a) * scaleH * 1.03, shine: 0.82 });
      }
    }
    goldSpike(k, s * 0.012, 0.036, 0, 0.12, 0.022, { rz: -s * 0.1 });
    goldSpike(k, s * 0.03, 0.018, 0.045, 0.08, 0.018, { rx: 0.75, rz: -s * 0.3 });
    goldSpike(k, s * 0.03, 0.018, -0.045, 0.08, 0.018, { rx: -0.75, rz: -s * 0.3 });
    goldSpike(k, s * 0.068, -0.035, 0, 0.056, 0.014, { rz: -s * 1.35 });
  }));

  for (const x of [-0.05, 0, 0.05]) {
    goldSpike(k, x * u, m.chest.y + (0.016 - Math.abs(x) * 0.15) * u, m.chest.h * (1.06 - Math.abs(x) * 1.6), 0.046, 0.0165, { rx: HALF });
  }

  const tabardFolded = (back: boolean): void => {
    const dir = back ? -1 : 1;
    const y0 = m.waist.y - 0.004;
    const half = back ? 0.054 : 0.046;
    const long = 0.152;
    const tSteps = Array.from({ length: 12 }, (_, i) => i / 11);
    const sSteps = Array.from({ length: 17 }, (_, i) => -1 + (2 * i) / 16);
    const rows = tSteps.map((t) =>
      sSteps.map((s): V3 => [
        s * dir * half * u * (0.85 + t * 0.35),
        y0 - t * long * u,
        dir * (m.waist.h * 1.44 + t * 0.032 * u + Math.cos(s * Math.PI * 2) * 0.006 * t),
      ]),
    );
    k.add(sheet(rows.reverse(), 0.005), (_x, y) => (y < y0 - long * u * 0.88 ? GOLD : banner), { crisp: true, ry: f.trunk });
  };
  tabardFolded(false);
  tabardFolded(true);

  k.group({ y: m.waist.y, z: m.waist.h * 1.2 - 0.022 * u, s: u }, () => {
    k.add(sweep(smooth([
      { at: [0, -0.026, 0], w: 0.014, h: 0.012 },
      { at: [0, -0.008, 0], w: 0.021, h: 0.017 },
      { at: [0, 0.014, 0], w: 0.028, h: 0.021 },
    ], 22), { sides: 38, ends: [0.004, 0.012] }), GOLD, { shine: 0.84, z: 0.012 });
    both((s) => k.add(new SphereGeometry(0.0075, 14, 10), 0x2a1d18, { x: s * 0.01, y: 0.006, z: 0.032 }));
    k.add(new SphereGeometry(0.005, 12, 8), 0x2a1d18, { y: -0.006, z: 0.033 });
    for (const tx of [-0.007, 0, 0.007]) k.add(shape.box(0.0035, 0.006, 0.004), SPIKE, { x: tx, y: -0.016, z: 0.028 });
  });
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.0335 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  const side = Math.sign(at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.86, 24, 18), SKIN, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 1] });
    k.add(shape.box(0.32, 1.35, 0.55), IRON, { x: -c * 0.58 + side * 0.3, z: -d * 0.58, ry: -wrist, shine: 0.8 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.14, 0.3, 0.48, 0.65, 0.82, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        const kn = Math.abs(t - 0.3) < 0.08 || Math.abs(t - 0.65) < 0.08 ? 1.2 : 0.92;
        return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.16) * kn };
      });
      k.add(sweep(pts, { sides: 18, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 0.96));
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.68, 3.9 - Math.abs(i - 1.5) * 0.15, 0.85, 0.24));
    finger(0.54, -0.35, -2.05, 0.9, 0.25, 0.15);
  });

  bracer(k, at, from, 0.24, 0.84, 0.029 * m.arm, IRON, 0.84, 1.1);
  bracer(k, at, from, 0.22, 0.31, 0.0315 * m.arm, GOLD, 0.82, 0.86);
  bracer(k, at, from, 0.78, 0.85, 0.033 * m.arm, EDGE, 0.8, 1.05);
  for (const t of [0.42, 0.56, 0.7]) {
    bracer(k, at, from, t, t + 0.05, 0.0305 * m.arm, EDGE, 0.78, 1.04);
  }
  const [x, y, z] = mix(at, from, 0.55);
  for (const i of [0, 1]) {
    goldSpike(k, x + side * 0.036, y, z - 0.02 + i * 0.045, 0.054, 0.0135, { rz: -side * 1.25 });
  }
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  k.add(sweep(smooth([
    { at: [x, y - 0.014, z], w: 0.0315 * m.leg },
    { at: mix(ankle, knee, 0.55), w: 0.0365 * m.leg },
    { at: knee, w: 0.0355 * m.leg },
  ], 30), { sides: 52, ends: ["open", 0.01] }), (_px, py) => (py > knee[1] - 0.02 ? EDGE : IRON), { shine: 0.8 });
  k.add(new SphereGeometry(0.039 * m.leg, 24, 18), EDGE, { x: knee[0], y: knee[1], z: knee[2] + 0.014 * m.leg, s: [0.98, 0.92, 0.65], shine: 0.82 });
  k.add(lathe([[0.038 * m.leg, -0.005], [0.041 * m.leg, 0], [0.038 * m.leg, 0.005]], 36, { ends: [0, 0] }), GOLD, { x: knee[0], y: knee[1], z: knee[2] + 0.008 * m.leg, rx: 0.25, shine: 0.82 });
  goldSpike(k, knee[0], knee[1] + 0.004, knee[2] + 0.034 * m.leg, 0.058, 0.0205, { rx: 1.2 });

  k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.3, s: m.unit }, () => {
    const sabRings = smooth([
      { at: [0, 0.026, -0.034], w: 0.032, h: 0.026 },
      { at: [0, 0.03, 0.006], w: 0.04, h: 0.03 },
      { at: [0, 0.025, 0.03], w: 0.042, h: 0.024 },
      { at: [0, 0.02, 0.054], w: 0.042, h: 0.02 },
    ], 32);
    k.add(sweep(sabRings, { sides: 52, ends: [0.01, 0.012], square: 2.6 }), (_x, _y, pz) => {
      if (pz > 0.022 && pz < 0.032) return GOLD;
      return Math.floor((pz + 0.04) / 0.018) % 2 ? EDGE : shade(IRON, 0.92);
    }, { shine: 0.8, crisp: true });
    for (const i of [-1, 0, 1]) {
      k.add(shape.cone(0.0115, 0.045, 18), SPIKE, { x: i * 0.024, y: 0.014, z: 0.077 - Math.abs(i) * 0.006, rx: HALF, shine: 0.68 });
    }
  });
}

function buildWeapon(k: Kit): void {
  k.group({ rx: 0.3, rz: 0.1, ry: 0.35 }, () => {
    k.add(lathe([[0.017, -0.11], [0.014, 0], [0.017, 0.27]], 42), 0x8a6848);
    for (const y of [-0.07, -0.04, -0.01, 0.02, 0.12]) {
      k.add(lathe([[0.0198, y - 0.008], [0.0198, y + 0.008]], 36, { ends: ["open", "open"] }), 0x6b4a34);
    }
    goldSpike(k, 0, -0.11, 0, 0.054, 0.016, { rx: Math.PI });

    k.add(plate([
      [0.008, 0.15], [0.052, 0.125], [0.075, 0.08], [0.11, 0.1], [0.145, 0.085],
      [0.15, 0.135], [0.172, 0.165], [0.152, 0.2], [0.17, 0.245], [0.14, 0.275],
      [0.145, 0.332], [0.08, 0.3], [0.04, 0.27], [0.008, 0.262],
    ], 0.03, 0.012), (x) => (x > 0.122 ? 0xdfe3e8 : x < 0.055 ? IRON : EDGE), { ry: Math.PI, shine: 0.88 });

    k.add(plate([
      [-0.012, 0.155], [-0.054, 0.145], [-0.078, 0.205], [-0.054, 0.265], [-0.012, 0.258],
    ], 0.034, 0.004), IRON, { shine: 0.8 });
    for (const [rx, ry] of [[-0.035, 0.175], [-0.055, 0.205], [-0.035, 0.238]] as const) {
      for (const rz of [-0.018, 0.018]) {
        k.add(new SphereGeometry(0.0052, 12, 8), GOLD, { x: rx, y: ry, z: rz, shine: 0.85 });
      }
    }

    k.add(sweep(smooth([
      { at: [0.01, 0.21, 0], w: 0.024, h: 0.012 },
      { at: [0.062, 0.224, 0], w: 0.017, h: 0.01 },
      { at: [0.106, 0.174, 0], w: 0.002, h: 0.002 },
    ], 22), { sides: 28, ends: ["open", 0.002], side: [0, 1, 0] }), EDGE, { shine: 0.88 });

    for (const y of [0.165, 0.245]) {
      k.add(lathe([[0.023, y - 0.012], [0.027, y], [0.023, y + 0.012]], 40, { ends: [0, 0] }), GOLD, { shine: 0.84 });
    }
    goldSpike(k, 0, 0.27, 0, 0.06, 0.0175);
  });
}

function buildThrowingAxe(k: Kit): void {
  k.part("x1", [0, 0, 0], () => k.group({ rx: 0.35 }, () => {
    k.add(lathe([[0.0125, -0.075], [0.0105, 0.02], [0.012, 0.155]], 32), 0x8a6848);
    k.add(lathe([[0.015, -0.03], [0.015, 0.03]], 32, { ends: ["open", "open"] }), DARK_LEATHER);
    k.add(shape.box(0.026, 0.05, 0.03), GOLD, { y: 0.126, shine: 0.8 });
    k.add(plate([
      [0.01, -0.018], [0.05, -0.05], [0.082, -0.058], [0.094, -0.012],
      [0.086, 0.036], [0.05, 0.022], [0.01, 0.018],
    ], 0.018, 0.007), (x) => (x > 0.07 ? 0xdfe3e8 : EDGE), { y: 0.128, ry: -Math.PI / 2, shine: 0.9 });
    for (const ry of [0.116, 0.14]) {
      both((s) => k.add(new SphereGeometry(0.0038, 12, 8), GOLD, { x: s * 0.011, y: ry, z: 0.03, shine: 0.85 }));
    }
    k.add(shape.cone(0.012, 0.034, 22), 0xaab4bf, { y: 0.128, z: -0.028, rx: -Math.PI / 2, shine: 0.82 });
  }));
}

function buildUrgok(k: Kit, banner: number): void {
  const m = MEASURES;
  const reach = m.upper + m.fore;
  const twist = STANCE.twist;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], hands.L, m.upper, m.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / m.unit, (to[1] - from[1]) / m.unit, (to[2] - from[2]) / m.unit], twist);
  const fit: Fit = {
    m,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: banner, sleeve: SKIN, cuff: SKIN, legs: 0x6c6a70, boots: IRON, belt: 0x5f4430 },
    skin: SKIN,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };

  both((side) => {
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * m.hip.x * 1.35, m.hip.y - (m.thigh + m.shin) * 0.985, forward], m.thigh, m.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(sweep(smooth([
        { at: lerp(hip, mid, 0.08), w: 0.038 * m.leg },
        { at: lerp(hip, mid, 0.45), w: 0.041 * m.leg },
        { at: lerp(hip, mid, 1.05), w: 0.033 * m.leg },
      ], 24), { sides: 48, ends: ["open", 0.015 * m.leg] }), 0x6c6a70);
      for (const [t0, t1, c] of [[0.26, 0.52, IRON], [0.5, 0.78, EDGE]] as const) {
        k.add(sweep([
          { at: lerp(hip, mid, t0), w: 0.043 * m.leg, h: 0.045 * m.leg },
          { at: lerp(hip, mid, t1), w: 0.039 * m.leg, h: 0.041 * m.leg },
        ], { sides: 40, ends: [0, 0] }), c, { shine: 0.78 });
      }
      buildHipTassets(k, m, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, m, end, mid));
    });
  });

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, m, 0x5f4430)));
    k.group({ ry: twist }, () => {
      k.group({ z: m.lean ?? 0 }, () => buildChestGear(k, m.lean ? { ...fit, m: { ...m, shoulder: { ...m.shoulder, z: 0 } } } : fit));
      k.group({ ry: -twist }, () => k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m)));

      const buildArm = (side: 1 | -1, handPt: V3, hint: V3, hold: (hand: V3) => void): void => {
        const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, handPt, m.upper, m.fore, hint);
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const rings = smooth([
                { at: lerp(shoulder, mid, -0.12), w: 0.032 * m.arm },
                { at: lerp(shoulder, mid, 0.25), w: 0.042 * m.arm },
                { at: lerp(shoulder, mid, 0.55), w: 0.038 * m.arm },
                { at: lerp(shoulder, mid, 0.85), w: 0.031 * m.arm },
                { at: lerp(mid, end, 0.22), w: 0.033 * m.arm },
                { at: lerp(mid, end, 0.55), w: 0.03 * m.arm },
                { at: lerp(mid, end, 0.82), w: 0.025 * m.arm },
              ], 56);
              k.add(sweep(rings, { sides: 68, ends: ["open", "open"] }), SKIN);
            });
            buildHand(k, m, end, mid);
            hold(end);
          });
        });
      };

      buildArm(-1, hands.R, hintR, (handPt) => {
        k.part("weapon", handPt, () => k.group({ x: handPt[0], y: handPt[1], z: handPt[2], ry: -twist, s: m.unit }, () => buildWeapon(k)));
      });
      buildArm(1, hands.L, hintL, (handPt) => {
        k.group({ x: handPt[0], y: handPt[1], z: handPt[2], ry: -twist, s: m.unit }, () => buildThrowingAxe(k));
      });
    });
  });
}

export const urgok: Finished = {
  gait: URGOK.gait,
  build: buildUrgok,
};
