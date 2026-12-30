// The War Mammoths (docs/art/models-3d.md, D): a shaggy mammoth with great tusks, a cloth in the owner's colour and a wooden
// platform with a roof on its back, and a troll with a long spear in it. Two stand in a cell, so it is narrow for its length.
import { type Kit, shape } from "../kit";
import { curve, envelope, TAU } from "../motion";
import type { Gait, PartName, Pose } from "../rig";
import { type Ring, sheet, sweep, type V3 } from "../shapes";
import { ragged } from "./body";
import { DARK_OAK, mixed, OAK } from "./machines";
import { spearHead } from "./sets";
import { both, CREAM, type EquipmentSet, GOLD, shade, soldier, WOOD } from "./soldier";
import { TROLLS } from "./trolls";

const FUR = 0xb07d52;
const LONG_FUR = 0x8f5f3e;
const SKIN = 0xb98a66;
const IVORY = 0xf6ecd2;
const [TRUNK, TIP, EAR_L, EAR_R] = ["x1", "x2", "x3", "x4"] as const;

const LEGS: readonly (readonly [thigh: PartName, shin: PartName, phase: number])[] = [["legL", "shinL", 0], ["legBR", "shinBR", 0.9], ["legR", "shinR", Math.PI], ["legBL", "shinBL", Math.PI + 0.9]];

/** Heavy steps; head, trunk and the troll sway against them. */
function plod(a: number, k: number): Pose {
  const s = Math.sin(a) * k;
  const out: Pose = {
    body: { y: Math.abs(Math.cos(a)) * 0.016 * k, rz: s * 0.03, rx: Math.sin(a * 2) * 0.012 * k },
    neck: { rx: (0.05 + Math.sin(a * 2 - 0.6) * 0.06) * k, ry: s * 0.05 },
    [TRUNK]: { rx: Math.sin(a - 0.8) * 0.2 * k, rz: s * 0.12 },
    [TIP]: { rx: Math.sin(a - 1.5) * 0.3 * k },
    [EAR_L]: { ry: Math.max(0, Math.sin(a * 2)) * 0.25 * k },
    [EAR_R]: { ry: -Math.max(0, Math.sin(a * 2)) * 0.25 * k },
    tail: { rz: Math.sin(a - 0.5) * 0.3 * k },
    rider: { rz: -s * 0.05, rx: -Math.sin(a * 2) * 0.03 * k },
  };
  for (const [thigh, shin, phase] of LEGS) {
    out[thigh] = { rx: -Math.sin(a + phase) * 0.38 * k };
    out[shin] = { rx: Math.max(0, Math.cos(a + phase)) * 0.55 * k };
  }
  return out;
}

export const WAR_MAMMOTHS: Gait = {
  walk: "ride",
  strike: "lance",
  own: {
    walk: (at, cells, offset) => plod((at * 1.2 + offset * 0.3) * TAU, envelope(at, cells, 0.3)),
    // It lowers its head and heaves its tusks up under the enemy, while the troll thrusts his spear over its brow.
    strike: (p) => {
      const heave = curve(p, [[0, 0], [0.32, 0.36], [0.56, -0.5], [0.7, -0.42], [1, 0]]);
      const rear = curve(p, [[0, 0], [0.32, -0.02], [0.55, -0.1], [0.72, -0.07], [1, 0]]);
      const level = curve(p, [[0, 0], [0.3, 0.62], [0.72, 0.66], [1, 0]]);
      const arm = curve(p, [[0, 0], [0.32, 0.5], [0.55, -0.55], [0.7, -0.5], [1, 0]]);
      return {
        body: { rx: rear, z: curve(p, [[0, 0], [0.32, -0.05], [0.56, 0.1], [0.72, 0.08], [1, 0]]) },
        neck: { rx: heave },
        [TRUNK]: { rx: curve(p, [[0, 0], [0.32, 0.25], [0.56, -1.1], [0.72, -1], [1, 0]]) },
        [TIP]: { rx: curve(p, [[0, 0], [0.32, 0.2], [0.58, -0.8], [0.72, -0.7], [1, 0]]) },
        [EAR_L]: { ry: curve(p, [[0, 0], [0.5, -0.5], [1, 0]]) },
        [EAR_R]: { ry: curve(p, [[0, 0], [0.5, 0.5], [1, 0]]) },
        legL: { rx: rear * 3 }, legR: { rx: rear * 1.5 }, legBL: { rx: -rear }, legBR: { rx: -rear },
        rider: { rx: curve(p, [[0, 0], [0.32, -0.08], [0.55, 0.18], [0.72, 0.15], [1, 0]]) },
        armR: { rx: arm },
        weapon: { rx: level - arm },
      };
    },
    hit: (p) => {
      const k = curve(p, [[0, 0], [0.28, 1], [1, 0]]);
      return { body: { rx: -k * 0.05, z: -k * 0.04 }, neck: { rx: -k * 0.22, ry: k * 0.12 }, [TRUNK]: { rx: -k * 0.5 }, [EAR_L]: { ry: -k * 0.4 }, [EAR_R]: { ry: k * 0.4 }, rider: { rx: -k * 0.12 } };
    },
    // The trunk goes up and the ears flap.
    idle: (p) => {
      const k = envelope(p, 1, 0.25);
      return { neck: { rx: curve(p, [[0, 0], [0.45, -0.18], [0.65, -0.16], [1, 0]]), ry: Math.sin(p * TAU) * 0.1 * k }, [TRUNK]: { rx: curve(p, [[0, 0], [0.45, -0.9], [0.65, -0.85], [1, 0]]) }, [TIP]: { rx: curve(p, [[0, 0], [0.5, -0.9], [0.65, -0.8], [1, 0]]) }, [EAR_L]: { ry: -Math.abs(Math.sin(p * TAU * 1.5)) * 0.45 * k }, [EAR_R]: { ry: Math.abs(Math.sin(p * TAU * 1.5)) * 0.45 * k }, tail: { rz: Math.sin(p * TAU * 2) * 0.35 * k }, head: { ry: Math.sin(p * TAU) * 0.35 * k } };
    },
  },
};

/** The troll in the platform: bare, with a broad strap in the owner's colour and a long spear. */
const DRIVER: EquipmentSet = {
  gait: WAR_MAMMOTHS,
  stance: { handR: [-0.35, -0.4, 0.55], handL: [0.3, -0.62, 0.55], elbowR: [-0.8, -0.3, -0.6], elbowL: [1, -0.3, -0.4], feet: { left: 0, right: 0 } },
  dress: (banner) => ({ tunic: banner }),
  covers: "none",
  weapon(k, f) {
    k.group({ rx: 0.95, ry: 0.12 }, () => {
      k.add(sweep([{ at: [0, -0.22, 0], w: 0.017 }, { at: [0, 0.46, 0], w: 0.013 }], { sides: 5, ends: [0, "open"] }), WOOD);
      k.group({ y: 0.45, s: 1.35 }, () => spearHead(k, 0));
      k.add(sheet([[[0.004, 0.44, -0.012], [0.014, 0.42, -0.09], [-0.012, 0.4, -0.16]], [[0.004, 0.34, -0.012], [0.014, 0.36, -0.09], [-0.012, 0.39, -0.16]]], 0.002), f.banner);
    });
  },
};

/** Locks of hair: each strip round the body has its own shade. */
const lock = (x: number, z: number, n = 24): number => 1 + 0.13 * Math.sin(Math.floor((Math.atan2(z, x) / TAU) * n) * 2.4);
const pelt = (x: number, y: number, z: number): number => shade(mixed(LONG_FUR, FUR, (y - 0.42) * 5), 1 + 0.1 * Math.sin(z * 47 + x * 31));
/** A tier of long hair with a torn hem, dark at the tips and paler where it grows. */
const tier = (k: Kit, rings: readonly Ring[], sides: number, torn: number, low: number, high: number): void => void k.add(ragged(sweep(rings, { sides, ends: ["open", "open"], square: 2.4 }), sides, torn), (x, y, z) => shade(mixed(shade(LONG_FUR, 0.86), FUR, (y - low) / (high - low)), lock(x, z, sides)), { facet: true, crisp: true });

function leg(k: Kit, s: 1 | -1, front: boolean): void {
  const z = front ? 0.17 : -0.27;
  const top: V3 = [s * 0.105, front ? 0.42 : 0.4, z];
  const knee: V3 = [s * 0.125, 0.2, z + (front ? 0.012 : -0.012)];
  k.part(front ? (s > 0 ? "legL" : "legR") : s > 0 ? "legBL" : "legBR", top, () => {
    k.add(sweep([{ at: [top[0], 0.46, z], w: 0.085, h: 0.115 }, { at: [s * 0.12, 0.32, z], w: 0.09, h: 0.1 }, { at: knee, w: 0.075, h: 0.08 }], { sides: 8, ends: ["open", 0.02] }), pelt);
    k.part(front ? (s > 0 ? "shinL" : "shinR") : s > 0 ? "shinBL" : "shinBR", knee, () => {
      // Long hair hangs over the foot.
      k.add(ragged(sweep([{ at: [knee[0], 0.05, knee[2]], w: 0.092, h: 0.098 }, { at: [knee[0], 0.15, knee[2]], w: 0.082, h: 0.088 }, { at: [knee[0], 0.25, knee[2]], w: 0.07, h: 0.075 }], { sides: 8, ends: ["open", "open"] }), 8, 0.03), (x, y, z) => shade(LONG_FUR, (y < 0.12 ? 0.92 : 1.12) * lock(x - knee[0], z - knee[2], 8)), { facet: true, crisp: true });
      k.add(sweep([{ at: [knee[0], 0, knee[2] + 0.004], w: 0.084, h: 0.09 }, { at: [knee[0], 0.09, knee[2]], w: 0.07, h: 0.076 }], { sides: 8, ends: ["open", "open"] }), shade(SKIN, 0.88));
      for (const a of [-0.65, 0, 0.65]) k.add(shape.rock(0.024), IVORY, { x: knee[0] + Math.sin(a) * 0.076, y: 0.019, z: knee[2] + 0.006 + Math.cos(a) * 0.082, s: [1, 0.85, 0.7] });
    });
  });
}

function trunkRings(from: number, to: number): Ring[] {
  const all: Ring[] = [{ at: [0, 0.6, 0.6], w: 0.07 }, { at: [0, 0.5, 0.675], w: 0.063 }, { at: [0, 0.38, 0.705], w: 0.052 }, { at: [0, 0.26, 0.7], w: 0.044 }, { at: [0, 0.16, 0.71], w: 0.038 }, { at: [0, 0.095, 0.755], w: 0.033 }, { at: [0, 0.1, 0.81], w: 0.028 }];
  return all.slice(from, to);
}

function head(k: Kit): void {
  k.part("neck", [0, 0.66, 0.24], () => {
    // A high dome over a short neck, a tuft of hair on top.
    k.add(sweep([{ at: [0, 0.6, 0.2], w: 0.16, h: 0.18 }, { at: [0, 0.665, 0.35], w: 0.158, h: 0.2 }, { at: [0, 0.68, 0.47], w: 0.15, h: 0.19 }, { at: [0, 0.65, 0.57], w: 0.115, h: 0.135 }, { at: [0, 0.6, 0.63], w: 0.074, h: 0.08 }], { sides: 12, ends: ["open", 0.012] }), (x, y, z) => (y > 0.77 ? LONG_FUR : shade(FUR, 1 + 0.08 * Math.sin(x * 60 + z * 40))));
    // A mane behind the ears.
    k.group({ z: 0.27 }, () => tier(k, [{ at: [0, 0.46, 0], w: 0.185, h: 0.13 }, { at: [0, 0.62, 0], w: 0.186, h: 0.14 }, { at: [0, 0.8, 0.03], w: 0.13, h: 0.09 }], 16, 0.06, 0.46, 0.7));
    for (const [x, y, z, h, t] of [[0, 0.9, 0.42, 0.13, 0.75], [-0.055, 0.88, 0.38, 0.12, 0.35], [0.055, 0.88, 0.38, 0.12, 0.35], [0, 0.88, 0.33, 0.12, -0.3]] as const) k.add(shape.cone(0.05, h, 5), LONG_FUR, { x, y, z, rx: t, rz: -x * 5, facet: true });
    both((s) => {
      k.add(shape.rock(0.02), 0x241814, { x: s * 0.128, y: 0.665, z: 0.545, s: [0.7, 1.15, 1] });
      k.add(shape.box(0.03, 0.018, 0.07), LONG_FUR, { x: s * 0.128, y: 0.7, z: 0.54, rx: 0.2, rz: -s * 0.3 });
      // Cheeks out of which the tusks grow: down, forward, up and in again.
      const tusk: [number, number, number, number][] = [[0.085, 0.545, 0.56, 0.05], [0.14, 0.41, 0.655, 0.046], [0.19, 0.31, 0.79, 0.041], [0.185, 0.32, 0.93, 0.034], [0.135, 0.42, 1.03, 0.025], [0.07, 0.54, 1.05, 0.003]];
      k.add(sweep(tusk.map(([x, y, z, w]) => ({ at: [s * x, y, z] as V3, w })), { sides: 8, ends: ["open", "open"] }), (_x, _y, z) => mixed(shade(IVORY, 0.8), IVORY, (z - 0.6) * 6), { shine: 0.45 });
      for (const i of [1, 2]) { const [x, y, z, w] = tusk[i]!; const [a, b] = [tusk[i - 1]!, tusk[i + 1]!]; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]].map((v) => (v / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) * 0.014) as [number, number, number]; k.add(sweep([-1, 1].map((e) => ({ at: [s * (x + d[0] * e), y + d[1] * e, z + d[2] * e] as V3, w: w * 1.2 })), { sides: 8 }), GOLD, { shine: 0.7 }); }
      // Small ears.
      const ear = (x: number, y: number, z: number): V3 => [s * x, y, z];
      k.part(s > 0 ? EAR_L : EAR_R, ear(0.14, 0.7, 0.42), () => k.add(sheet([[ear(0.13, 0.79, 0.43), ear(0.14, 0.7, 0.44), ear(0.13, 0.62, 0.43)], [ear(0.205, 0.795, 0.385), ear(0.225, 0.69, 0.38), ear(0.19, 0.58, 0.395)], [ear(0.235, 0.75, 0.33), ear(0.25, 0.67, 0.32), ear(0.215, 0.57, 0.35)]].map((r) => (s > 0 ? r : [...r].reverse())), 0.016), (_x, _y, _z, n) => (n.z > 0 ? SKIN : LONG_FUR)));
    });
    k.part(TRUNK, [0, 0.6, 0.6], () => {
      k.add(sweep(trunkRings(0, 4), { sides: 8, ends: [0.02, 0.02] }), (_x, y) => mixed(SKIN, FUR, (y - 0.4) * 5));
      k.part(TIP, [0, 0.26, 0.7], () => k.add(sweep(trunkRings(3, 7), { sides: 8, ends: [0.02, 0.008] }), SKIN));
    });
    // The beard under its mouth.
    k.add(ragged(sweep([{ at: [0, 0.35, 0.52], w: 0.05, h: 0.035 }, { at: [0, 0.45, 0.53], w: 0.085, h: 0.06 }, { at: [0, 0.54, 0.53], w: 0.09, h: 0.07 }], { sides: 8, ends: ["open", "open"] }), 8, 0.05), LONG_FUR, { facet: true });
  });
}

function platform(k: Kit, banner: number): void {
  // The cloth over its back, hanging down on both sides with a hem of gold.
  const across = [-1, -0.88, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.88, 1];
  const cloth = (z: number, a: number): V3 => {
    const t = Math.abs(a);
    const ridge = 0.822 + z * 0.12;
    return t > 0.6 ? [Math.sign(a) * (0.25 + (t - 0.6) * 0.04), ridge - 0.19 - (t - 0.6) * 0.6, z] : [Math.sin((a / 0.6) * 1.45) * 0.252, ridge - (0.19 * (1 - Math.cos((a / 0.6) * 1.45))) / (1 - Math.cos(1.45)), z];
  };
  k.add(sheet([-0.33, -0.295, -0.18, -0.07, 0.05, 0.16, 0.195].map((z) => [...across].reverse().map((a) => cloth(z, a))), 0.008), (x, y, z) => ((Math.abs(x) > 0.24 && y < 0.462 + z * 0.12) || z < -0.3 || z > 0.17 ? GOLD : banner), { crisp: true });
  // A floor with low walls of planks, four posts and a roof of hide.
  k.group({ y: 0.832, z: -0.07 }, () => {
    k.add(shape.box(0.36, 0.035, 0.37), DARK_OAK);
    both((s) => {
      k.add(shape.box(0.022, 0.1, 0.37), OAK, { x: s * 0.175, y: 0.06 });
      k.add(shape.box(0.35, 0.1, 0.022), OAK, { y: 0.06, z: s * 0.175 });
      k.add(shape.box(0.03, 0.018, 0.4), GOLD, { x: s * 0.176, y: 0.116 });
      k.add(shape.box(0.35, 0.018, 0.03), GOLD, { y: 0.116, z: s * 0.176 });
      // Two round shields on each side wall.
      for (const z of [-0.09, 0.09]) k.add(shape.cylinder(0.052, 0.062, 0.018, 8), z < 0 ? CREAM : banner, { x: s * 0.192, y: 0.058, z, rz: -s * (Math.PI / 2) }).add(shape.rock(0.017), GOLD, { x: s * 0.204, y: 0.058, z, shine: 0.6 });
    });
  });
}

export function warMammoths(k: Kit, banner: number): void {
  k.group({ z: -0.2 }, () => {
    // High shoulders, a back that slopes to the tail; fur in two layers, the lower one long and torn.
    k.add(sweep([{ at: [0, 0.5, -0.42], w: 0.11, h: 0.12 }, { at: [0, 0.525, -0.36], w: 0.18, h: 0.185 }, { at: [0, 0.545, -0.22], w: 0.215, h: 0.21 }, { at: [0, 0.565, 0], w: 0.222, h: 0.22 }, { at: [0, 0.59, 0.15], w: 0.215, h: 0.225 }, { at: [0, 0.6, 0.27], w: 0.17, h: 0.19 }], { sides: 12, ends: [0.03, 0.03] }), pelt);
    k.group({ z: -0.08 }, () => k.add(ragged(sweep([{ at: [0, 0.2, 0], w: 0.226, h: 0.36 }, { at: [0, 0.36, 0], w: 0.243, h: 0.375 }, { at: [0, 0.55, 0], w: 0.212, h: 0.34 }], { sides: 24, ends: ["open", "open"], square: 2.4 }), 24, 0.085), (x, y, z) => shade(mixed(shade(LONG_FUR, 0.86), FUR, (y - 0.3) * 4), lock(x, z)), { facet: true, crisp: true }));
    // Shorter tiers over it at the rump and the shoulders.
    k.group({ z: -0.3 }, () => tier(k, [{ at: [0, 0.4, 0], w: 0.225, h: 0.172 }, { at: [0, 0.55, 0.01], w: 0.208, h: 0.15 }, { at: [0, 0.68, 0.04], w: 0.13, h: 0.1 }], 18, 0.06, 0.4, 0.62));
    k.group({ z: 0.16 }, () => tier(k, [{ at: [0, 0.42, 0.01], w: 0.238, h: 0.165 }, { at: [0, 0.58, 0.01], w: 0.228, h: 0.16 }, { at: [0, 0.74, 0], w: 0.16, h: 0.115 }], 18, 0.06, 0.42, 0.66));
    both((s) => { leg(k, s, true); leg(k, s, false); });
    head(k);
    k.part("tail", [0, 0.58, -0.44], () => k.add(sweep([{ at: [0, 0.59, -0.42], w: 0.03 }, { at: [0, 0.47, -0.485], w: 0.02 }, { at: [0, 0.36, -0.49], w: 0.034 }, { at: [0, 0.25, -0.48], w: 0.004 }], { sides: 5, ends: ["open", "open"] }), LONG_FUR));
    platform(k, banner);
    // The troll sits in the platform: smaller than on foot, or he would tower over his beast.
    k.group({ y: 0.882, z: -0.08, s: 0.72 }, () => soldier(k, TROLLS, DRIVER, banner, { y: 0, z: 0, spread: 0.1 }));
  });
}
