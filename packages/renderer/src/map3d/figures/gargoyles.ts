// A Gargoyle (docs/art/models-3d.md, E): a horned demon hewn from grey stone, crouched as if on the edge of a roof, its stone
// wings half raised. Faceted all over, so that it is stone and not hide.
import { type Kit, shape } from "../kit";
import { type Ring, sweep, type V3 } from "../shapes";
import { curve } from "../motion";
import type { Gait } from "../rig";
import { eye, lerp, mix, ring, spike, webbed } from "./chaos";
import { muscle } from "./pelt";
import { both } from "./soldier";

const STONE = 0xc4c6ca;
const DARK = 0x989ca6;
const PALE = 0xe4e1d6;
const SOOT = 0x747988;
const LICHEN = 0xb6be86;
/** Hewn faces, each a little lighter or darker: lichen where rain falls on them, soot where it never comes. */
const hewn = (x: number, y: number, z: number, n: { y: number }): number => {
  const g = Math.abs(x * 41 + y * 59 + z * 47) % 1;
  return mix(mix(STONE, DARK, g), n.y > 0 ? LICHEN : SOOT, n.y > 0 ? (n.y - 0.35) * (0.5 + g) : -n.y * 0.7 - 0.1);
};
const ROUGH = { facet: true, crisp: true } as const;

const TRUNK: readonly Ring[] = [ring(0, 0.2, -0.085, 0.09, 0.09), ring(0, 0.29, -0.075, 0.105, 0.095), ring(0, 0.39, -0.035, 0.135, 0.108), ring(0, 0.47, 0.015, 0.142, 0.1), ring(0, 0.515, 0.045, 0.08, 0.07)];

function leg(k: Kit, s: 1 | -1): void {
  const hip: V3 = [s * 0.075, 0.23, -0.06];
  const knee: V3 = [s * 0.18, 0.285, 0.09];
  const heel: V3 = [s * 0.155, 0.095, -0.015];
  k.part(s > 0 ? "legL" : "legR", hip, () => {
    k.add(sweep(muscle(hip, knee, 0.07, 0.082, 0.045, [0, 1, 0]), { sides: 7, ends: [0.02, 0.02], side: [0, 1, 0] }), hewn, ROUGH);
    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      k.add(sweep(muscle(knee, heel, 0.044, 0.052, 0.028, [0, 0, -1], 0.4), { sides: 7, ends: ["open", 0.01] }), hewn, ROUGH);
      k.add(sweep([{ at: [heel[0], 0.085, heel[2] - 0.012], w: 0.03, h: 0.03 }, { at: [heel[0] + s * 0.01, 0.045, heel[2] + 0.075], w: 0.052, h: 0.034 }], { sides: 6, ends: [0.01, 0.01] }), hewn, ROUGH);
      for (const a of [-0.45, 0.05, 0.55]) spike(k, [heel[0] + s * 0.01 + a * 0.07, 0.045, heel[2] + 0.07], [heel[0] + s * 0.01 + a * 0.15, 0.012, heel[2] + 0.155], 0.024, PALE, 5, 0);
    });
  });
}

function arm(k: Kit, s: 1 | -1): void {
  const shoulder: V3 = [s * 0.145, 0.465, 0.03];
  const elbow: V3 = [s * 0.255, 0.345, 0.045];
  const wrist: V3 = [s * 0.215, 0.23, 0.2];
  k.part(s > 0 ? "armL" : "armR", shoulder, () => {
    k.add(sweep(muscle([s * 0.115, 0.485, 0.025], elbow, 0.062, 0.066, 0.036, [0, 0, 1]), { sides: 7, ends: [0.02, 0.02], side: [0, 0, 1] }), hewn, ROUGH);
    k.part(s > 0 ? "foreL" : "foreR", elbow, () => {
      k.add(sweep(muscle(elbow, wrist, 0.038, 0.058, 0.034, [s, 0, 0]), { sides: 7, ends: ["open", 0.01] }), hewn, ROUGH);
      // A spur of stone at the elbow.
      k.add(shape.cone(0.026, 0.085, 5), hewn, { x: elbow[0] + s * 0.018, y: elbow[1] + 0.012, z: elbow[2] - 0.045, rx: -1.7, facet: true });
      k.add(shape.rock(0.05), hewn, { x: wrist[0], y: wrist[1] - 0.012, z: wrist[2] + 0.02, ...ROUGH });
      for (const a of [-1, 0, 1]) spike(k, [wrist[0] + a * 0.028, wrist[1] - 0.015, wrist[2] + 0.045], [wrist[0] + a * 0.047, wrist[1] - 0.075, wrist[2] + 0.115], 0.021, PALE, 5, 0);
    });
  });
}

export function gargoyle(k: Kit): void {
  both((s) => leg(k, s));
  k.part("chest", [0, 0.25, -0.07], () => {
    k.add(sweep(TRUNK, { sides: 10, ends: [0.03, 0.02] }), hewn, ROUGH);
    // The breast is cut in two plates, the belly in bands.
    both((s) => {
      k.add(shape.rock(0.072, 1), hewn, { x: s * 0.062, y: 0.43, z: 0.07, s: [1.05, 0.72, 0.6], ry: s * 0.35, ...ROUGH });
      // Shoulders like capitals.
      k.add(shape.rock(0.07, 1), hewn, { x: s * 0.142, y: 0.495, z: 0.022, s: [1, 0.85, 1], ...ROUGH });
    });
    for (const [y, z, w] of [[0.355, 0.05, 0.062], [0.315, 0.026, 0.066], [0.275, 0.008, 0.062]] as const) k.add(sweep([{ at: [-w, y + 0.006, z - 0.012], w: 0.016, h: 0.014 }, { at: [0, y - 0.004, z + 0.026], w: 0.019, h: 0.018 }, { at: [w, y + 0.006, z - 0.012], w: 0.016, h: 0.014 }], { sides: 6, ends: [0.006, 0.006], side: [0, 1, 0] }), hewn, ROUGH);
    for (const [y, z] of [[0.49, -0.07], [0.4, -0.15], [0.3, -0.175]] as const) k.add(shape.cone(0.032, 0.1, 5), hewn, { y, z, rx: -1.0, s: [0.6, 1, 1], facet: true });
    both((s) => {
      arm(k, s);
      webbed(k, s, { root: [0.07, 0.47, -0.07], elbow: [0.215, 0.665, -0.16], wrist: [0.34, 0.825, -0.1], tips: [[0.63, 0.77, -0.17], [0.585, 0.545, -0.26], [0.385, 0.37, -0.3]], foot: [0.06, 0.28, -0.15], arm: 0.042, bone: STONE, web: (t) => mix(0x7f8594, 0xd0cec4, t), sides: 6, rows: 4, cols: 4, cut: 0.26, thick: 0.012, claw: 0.11 });
    });
    k.part("head", [0, 0.51, 0.06], () => {
      k.group({ y: 0.56, z: 0.095, s: 1.27 }, () => {
        k.add(sweep([ring(0, 0.01, -0.06, 0.05, 0.05), ring(0, 0.015, -0.01, 0.083, 0.072), ring(0, 0.005, 0.04, 0.075, 0.058), ring(0, -0.012, 0.085, 0.045, 0.036), ring(0, -0.022, 0.118, 0.03, 0.022)], { sides: 9, ends: [0.01, 0.012] }), hewn, ROUGH);
        // A heavy jaw with tusks, a hooked snout.
        k.add(sweep([ring(0, -0.034, 0.02, 0.044, 0.012), ring(0, -0.038, 0.1, 0.03, 0.01)], { sides: 6 }), 0x3a3d48);
        k.add(sweep([ring(0, -0.06, 0.0, 0.055, 0.024), ring(0, -0.07, 0.05, 0.05, 0.022), ring(0, -0.066, 0.095, 0.033, 0.017)], { sides: 7, ends: [0.01, 0.01] }), hewn, ROUGH);
        for (const x of [-0.013, 0.013]) spike(k, [x, -0.058, 0.098], [x, -0.03, 0.102], 0.008, PALE, 4, 0);
        k.add(shape.cone(0.018, 0.055, 4), PALE, { y: -0.03, z: 0.125, rx: 2.5, facet: true });
        both((s) => {
          // Fire behind the stone looks out of deep sockets.
          k.add(shape.rock(0.025), 0x3a3d48, { x: s * 0.043, y: 0.018, z: 0.054, s: [1, 0.85, 0.7] });
          eye(k, [s * 0.044, 0.017, 0.068], 0.0175, 0xffa23c, s, false);
          k.add(sweep([{ at: [s * 0.008, 0.032, 0.08], w: 0.014 }, { at: [s * 0.078, 0.058, 0.032], w: 0.019 }], { sides: 5, ends: [0.006, 0.01] }), hewn, { facet: true });
          spike(k, [s * 0.034, -0.05, 0.088], [s * 0.038, 0.004, 0.1], 0.011, PALE, 4, 0);
          // Horns sweep up and out; ears stand behind them.
          k.add(sweep([{ at: [s * 0.04, 0.06, -0.01], w: 0.028 }, { at: [s * 0.088, 0.12, -0.03], w: 0.023 }, { at: [s * 0.1, 0.19, -0.02], w: 0.013 }, { at: [s * 0.08, 0.235, 0.0], w: 0.002 }], { sides: 6, ends: ["open", 0.001] }), (_x, y) => mix(DARK, PALE, (y - 0.05) * 9), { facet: true });
          k.add(shape.cone(0.032, 0.12, 5), hewn, { x: s * 0.108, y: 0.015, z: -0.03, rz: -s * 1.25, s: [1, 1, 0.5], facet: true });
        });
      });
    });
  });
  k.part("tail", [0, 0.2, -0.13], () => {
    k.add(sweep([ring(0, 0.21, -0.11, 0.05), ring(0.03, 0.12, -0.22, 0.036), ring(0.12, 0.09, -0.3, 0.028), ring(0.23, 0.13, -0.3, 0.022), ring(0.28, 0.21, -0.27, 0.016)], { sides: 6, ends: ["open", 0.01] }), hewn, ROUGH);
    k.add(shape.cone(0.042, 0.1, 4), PALE, { x: 0.293, y: 0.255, z: -0.262, rz: -0.25, s: [1, 1, 0.5], facet: true });
  });
}

export const GARGOYLE_GAIT: Gait = {
  walk: "hover",
  strike: "slash",
  own: {
    // It rears with both claws up, then rakes down with them.
    strike: (p) => {
      const up = curve(p, [[0, 0], [0.34, 1], [0.55, -0.45], [0.7, -0.4], [1, 0]]);
      const lean = curve(p, [[0, 0], [0.34, -0.25], [0.55, 0.42], [0.7, 0.36], [1, 0]]);
      const arm = { rx: -up * 1.7 };
      return { body: { rx: lean * 0.5, y: curve(p, [[0, 0], [0.36, 0.06], [0.58, 0], [1, 0]]) }, chest: { rx: lean * 0.6 }, head: { rx: -lean * 0.7 }, armL: { ...arm, rz: up * 0.3 }, armR: { ...arm, rz: -up * 0.3 }, foreL: { rx: up * 0.4 }, foreR: { rx: up * 0.4 }, tail: { rx: lean * 0.5 } };
    },
  },
};
