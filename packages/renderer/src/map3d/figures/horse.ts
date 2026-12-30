// Horses (docs/art/models-3d.md, C): one build for every race's mount, told apart by coat, cover and harness.
import { type Kit, shape } from "../kit";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { hair, mix } from "./body";
import { both, DARK_LEATHER, GOLD, LEATHER, shade, spike } from "./soldier";

export interface HorseLook {
  coat: number;
  mane: number;
  eyes?: number;
  /** The lower legs. */
  socks: number;
  /** The colour of the cloth over its back; none for a bare horse. */
  cover?: number;
  trim?: number;
  /** How far the cloth hangs down at the sides; the pattern's is 0.115. */
  drop?: number;
  /** How stout the trunk, the neck and the legs are against the pattern's. */
  girth?: number;
  /** Long hair over the hooves, and a longer mane. */
  shaggy?: boolean;
  /** A plate covers the nose: what lies under it is left out. */
  masked?: boolean;
  /** Rounder limbs, for a unit of few figures. */
  fine?: boolean;
  /** What only this mount wears: on the body, and on the head (its middle at 0, the muzzle along +z). */
  tack?(k: Kit): void;
  face?(k: Kit): void;
}

/** The top of the saddle, where a rider sits. */
export const SADDLE = { y: 0.475, z: -0.01, spread: 0.125 };

const LEG_SIDES = 5;

/** The mane along `crest`, from the shoulders to the head; the longest locks are in the middle. */
function mane(k: Kit, look: HorseLook, side: 1 | -1, crest: readonly V3[]): void {
  const { girth: g = 1, shaggy = false } = look;
  const n = side < 0 ? 3 : look.fine ? 9 : 7;
  const along = Array.from({ length: n }, (_, i): V3 => {
    const t = (i / (n - 1)) * (crest.length - 1);
    const j = Math.min(crest.length - 2, Math.floor(t));
    return mix(crest[j]!, crest[j + 1]!, t - j);
  });
  // Locks side by side: every second point lies deeper and darker, and ends higher.
  const drop = (i: number): number => (shaggy ? 0.1 : 0.062) + Math.sin(((i + 0.5) / n) * Math.PI) * 0.016 + (i % 2 ? 0 : shaggy ? 0.05 : 0.036);
  const top = along.map(([, y, z]): V3 => [side * -0.008, y + 0.016, z - 0.004]);
  const bulge = along.map(([, y, z], i): V3 => [side * (0.036 * g - (i % 2 ? 0.007 : 0)), y + 0.008, z + 0.006]);
  const ends = along.map(([, y, z], i): V3 => [side * ((0.074 - (i / (n - 1)) * 0.02) * g - (i % 2 ? 0.01 : 0)), y - drop(i), z + 0.022 + drop(i) * 0.3]);
  const rows = side > 0 ? [top, bulge, ends] : [ends, bulge, top];
  const dark = new Set(rows.flatMap((r) => r.filter((_, i) => i % 2)).map((p) => p.map(Math.fround).join()));
  k.add(sheet(rows, 0), (x, y, z) => shade(look.mane, dark.has([x, y, z].join()) ? 0.8 : 1.12));
}

/** One leg from the body to the hoof, bent at the knee; `bend` is where the knee lies against the straight line. */
function horseLeg(k: Kit, look: HorseLook, side: 1 | -1, z: number, front: boolean, step: number): void {
  const top: V3 = [side * (front ? 0.054 : 0.058), front ? 0.35 : 0.36, z];
  const knee: V3 = [side * 0.066, 0.17, z + (front ? 0.012 : -0.034) + step * 0.5];
  const fetlock: V3 = [side * 0.068, 0.045, z + (front ? 0 : -0.012) + step];
  const g = look.girth ?? 1;
  const sides = look.fine ? 7 : LEG_SIDES;
  const names = front ? ([side > 0 ? "legL" : "legR", side > 0 ? "shinL" : "shinR"] as const) : ([side > 0 ? "legBL" : "legBR", side > 0 ? "shinBL" : "shinBR"] as const);
  k.part(names[0], top, () => {
    k.add(sweep([{ at: top, w: 0.034 * g, h: (front ? 0.05 : 0.066) * g }, { at: [knee[0], 0.25, (z * 1.4 + knee[2] * 0.6) / 2], w: 0.036 * g, h: (front ? 0.041 : 0.05) * g }, { at: knee, w: 0.024 * g, h: 0.026 * g }], { sides, ends: ["open", 0.01] }), look.coat);
    k.part(names[1], knee, () => {
      k.add(sweep([{ at: knee, w: 0.0235 * g, h: 0.025 * g }, { at: [fetlock[0], 0.09, (knee[2] + fetlock[2]) / 2], w: 0.018 * g, h: 0.019 * g }, { at: fetlock, w: look.shaggy ? 0.044 : 0.023 * g, h: look.shaggy ? 0.046 : 0.025 * g }], { sides, ends: ["open", "open"] }), look.socks);
      k.add(lathe([[0.032, 0], [0.024, 0.046]], sides, { ends: [look.fine ? 0 : "open", "open"] }), 0x3b302a, { x: fetlock[0], z: fetlock[2] + 0.008 });
    });
  });
}

export function horse(k: Kit, look: HorseLook): void {
  const { coat, girth: g = 1 } = look;
  // The trunk: deep chest, tucked belly, round quarters.
  const trunk = ([
    { at: [0, 0.372, -0.235], w: 0.05, h: 0.052 },
    { at: [0, 0.372, -0.19], w: 0.094, h: 0.094 },
    { at: [0, 0.366, -0.1], w: 0.096, h: 0.092 },
    { at: [0, 0.356, 0.02], w: 0.094, h: 0.088 },
    { at: [0, 0.362, 0.13], w: 0.092, h: 0.102 },
    { at: [0, 0.378, 0.195], w: 0.07, h: 0.082 },
  ] as { at: V3; w: number; h: number }[]).map((r): Ring => ({ ...r, w: r.w * g, h: r.h * (1 + (g - 1) * 0.5) }));
  k.add(sweep(look.fine ? smooth(trunk, 9) : trunk, { sides: look.fine ? 11 : 8, ends: [0.02, 0.034] }), (_x, y) => (y < 0.31 ? shade(coat, 0.86) : coat));
  horseLeg(k, look, 1, 0.135, true, 0.028);
  horseLeg(k, look, -1, 0.135, true, -0.02);
  horseLeg(k, look, 1, -0.165, false, -0.03);
  horseLeg(k, look, -1, -0.165, false, 0.016);

  k.part("neck", [0, 0.4, 0.16], () => {
    const crest: V3[] = [[0, 0.448, 0.085], [0, 0.535, 0.14], [0, 0.625, 0.205], [0, 0.685, 0.262]];
    k.soft((_x, y) => (y - 0.36) / 0.12, () => {
      k.add(sweep([{ at: [0, 0.385, 0.145], w: 0.07 * g, h: 0.098 }, { at: [0, 0.48, 0.205], w: 0.05 * g, h: 0.076 }, { at: [0, 0.57, 0.25], w: 0.04 * g, h: 0.058 }, { at: [0, 0.635, 0.285], w: 0.037 * g, h: 0.048 }], { sides: look.fine ? 9 : 7, ends: ["open", "open"] }), coat);
      // The mane falls to the left; a shaggy one to both sides.
      mane(k, look, 1, crest);
      if (look.shaggy) mane(k, look, -1, crest);
    });
    k.part("head", [0, 0.655, 0.285], () => {
      k.group({ y: 0.655, z: 0.29, rx: 0.72 }, () => {
        k.add(sweep([{ at: [0, 0.018, -0.035], w: 0.034, h: 0.04 }, { at: [0, 0.008, 0.02], w: 0.045, h: 0.052 }, { at: [0, 0.008, 0.085], w: 0.032, h: 0.036 }, { at: [0, 0.002, 0.142], w: 0.03, h: 0.032 }], { sides: 7, ends: ["open", 0.016] }), (_x, _y, z) => (z > 0.13 ? shade(coat, 0.62) : coat));
        // A white blaze, bridle and eyes.
        if (!look.masked) {
          k.add(sheet([[[-0.011, 0.054, 0.03], [0.011, 0.054, 0.03]], [[-0.009, 0.044, 0.09], [0.009, 0.044, 0.09]].map((p) => p as unknown as V3)] as V3[][], 0), 0xf0e6d6, { y: 0.0005 });
          k.add(lathe([[1, -0.007], [1, 0.007]], 7, { ends: ["open", "open"] }), DARK_LEATHER, { z: 0.09, y: 0.007, rx: Math.PI / 2, s: [0.0345, 1, 0.0385] });
        }
        both((s) => {
          k.add(shape.gem(0.0135), look.eyes ?? 0x1c1412, { x: s * 0.041, y: 0.024, z: 0.028, s: [0.5, 1, 1.2] });
          k.add(spike(0.018, 0.056), coat, { x: s * 0.024, y: 0.076, z: -0.026, rx: -0.55, rz: -s * 0.22, s: [1, 1, 0.6] });
        });
        look.face?.(k);
        // The forelock.
        k.add(spike(0.02, 0.07), look.mane, { y: 0.052, z: 0.008, rx: 1.75, s: [1, 1, 0.7] });
      });
    });
  });

  k.part("tail", [0, 0.42, -0.24], () => k.soft((_x, y) => (0.44 - y) / 0.1, () => hair(k, [{ at: [0, 0.43, -0.222], w: 0.016 }, { at: [0, 0.41, -0.276], w: 0.03 }, { at: [0, 0.31, -0.31], w: 0.043, h: 0.036 }, { at: [0, 0.2, -0.302], w: 0.03, h: 0.026 }, ...(look.fine ? [{ at: [0, 0.13, -0.3] as V3, w: 0.003 }] : [])], look.mane, 6, ["open", look.fine ? "open" : 0.06], 0.16)));

  look.tack?.(k);
  if (look.cover === undefined) return;
  // The cloth cover hangs over the back in one piece, its hem in points, with a trimmed border.
  const { cover, drop = 0.115 } = look;
  const lengths = [-0.215, -0.14, -0.065, 0.01, 0.085];
  const across = [-1, -0.94, -0.72, -0.36, 0, 0.36, 0.72, 0.94, 1];
  const at = (z: number, a: number): V3 => {
    const t = Math.abs(a);
    // Close to the shoulders and the quarters, in soft folds between.
    const wide = 0.107 * Math.max(1, g);
    if (t > 0.72) return [Math.sign(a) * (wide + ((t - 0.72) / 0.28) * (lengths.indexOf(z) % 2 ? 0.007 : -0.007)), 0.36 - ((t - 0.72) / 0.28) * drop, z];
    const turn = (a / 0.72) * (Math.PI / 2);
    return [Math.sin(turn) * wide, 0.36 + Math.cos(turn) * (0.118), z];
  };
  const hem = (row: V3[], i: number): V3[] => row.map(([x, y, z], c) => [x, c <= 1 || c >= row.length - 2 ? y + (i % 2 ? 0 : 0.024) : y, z]);
  const trim = look.trim ?? GOLD;
  k.add(sheet(lengths.map((z, i) => hem([...across].reverse().map((a) => at(z, a)), i)), 0), (_x, y) => (y < 0.36 - drop + 0.036 ? trim : cover), { crisp: true });
  // Saddle: seat, high front and back.
  k.add(sweep([{ at: [0, 0.478, -0.085], w: 0.062, h: 0.022 }, { at: [0, 0.468, -0.02], w: 0.066, h: 0.018 }, { at: [0, 0.482, 0.05], w: 0.05, h: 0.022 }], { sides: 5, ends: [0.01, 0.01] }), LEATHER);
}

export const HUMAN_HORSE = (banner: number): HorseLook => ({ coat: 0x9a6038, mane: 0x4a2f1e, socks: 0xe9dfd0, cover: banner });
