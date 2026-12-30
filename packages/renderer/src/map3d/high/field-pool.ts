// High-detail battlefield pond pool (limit 2,000): scalloped mud-and-moss bank with shoreline stones,
// gleaming rippled teal water, V-notched upturned lily pads with veins, double-ringed lotus blossom and bud,
// and gracefully curving bank sedge blades.
import { propModel } from "../../battle3d/battle-models";
import { between, chance, scenic, tone } from "../../battle3d/scenic";
import { type Kit, type ModelGeometry, shape } from "../kit";
import { boulder } from "../places/parts";
import { lathe, sheet, smooth, sweep, type V3 } from "../shapes";

const TAU = Math.PI * 2;

/** Adds a V-notched heart-shaped lily pad with a gently upturned rim and radiating vein shading. */
function lilyPad(k: Kit, x: number, z: number, r: number, ry: number): void {
  const segs = 13;
  const gap = 0.24; // V-notch half-angle in radians.
  const arc = TAU - gap * 2;
  const hub: V3[] = [];
  const mid: V3[] = [];
  const rim: V3[] = [];

  for (let i = 0; i <= segs; i++) {
    const a = gap + (i / segs) * arc;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    hub.push([c * r * 0.08, 0.001, s * r * 0.08]);
    mid.push([c * r * 0.62, 0.002, s * r * 0.62]);
    rim.push([c * r, 0.006, s * r]);
  }
  // Note: sheet(rows) with hub->rim and increasing +a produces +Y front-facing normals.
  k.add(
    sheet([hub, mid, rim], 0.003),
    (px, _py, pz) => {
      const dist = Math.hypot(px, pz) / r;
      const a = Math.atan2(pz, px);
      const vein = Math.cos(a * 7) > 0.72 && dist > 0.2 ? -0.08 : 0;
      const base = dist > 0.85 ? 0x90c862 : dist < 0.25 ? 0x60983c : 0x7ab450;
      return tone(base, 1 + vein);
    },
    { x, y: 0.021, z, ry },
  );
}

/** Adds a double-tiered cupped water lily blossom with golden stamen crown. */
function lotus(k: Kit, x: number, y: number, z: number): void {
  k.group({ x, y, z }, () => {
    for (const [count, r, h, phase, colInner, colTip] of [
      [7, 0.028, 0.017, 0, 0xf29ec0, 0xffeef6],
      [6, 0.02, 0.022, 0.45, 0xffbcd8, 0xffffff],
    ] as const) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + phase;
        const rows: V3[][] = [
          [[0.004, 0.001, 0.003], [0, 0, 0.002], [-0.004, 0.001, 0.003]],
          [[r * 0.36, h * 0.65, r * 0.56], [0, h * 0.52, r * 0.58], [-r * 0.36, h * 0.65, r * 0.56]],
          [[r * 0.16, h * 1.04, r * 0.96], [0, h, r * 1.04], [-r * 0.16, h * 1.04, r * 0.96]],
        ];
        k.add(
          sheet(rows, 0),
          (_px, _py, pz) => between(colInner, colTip, pz / r),
          { ry: a, thin: 0.35 },
        );
      }
    }
    k.add(lathe([[0.005, 0.003], [0.01, 0.009], [0.004, 0.014]], 6, { ends: ["open", 0.001] }), 0xffcf4a);
  });
}

export const limit = 2000;

export const low = (_banner: number): ModelGeometry => propModel("pool");

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    const n = 30;
    const bank = (i: number, r: number, y: number): V3 => {
      const a = (i / n) * TAU;
      const w = r * (1 + (chance(i % n, 4) - 0.5) * 0.16 + Math.sin(a * 5 + 1.2) * 0.03);
      return [Math.cos(a) * w * 1.12, y, Math.sin(a) * w * 0.86];
    };
    const row = (r: number, y: number): V3[] => Array.from({ length: n + 1 }, (_, i) => bank(i, r, y));

    // Sculpted muddy shoreline bank with damp waterline, mossy rim, and grounded earth skirt.
    k.add(
      sheet([row(0.26, 0.008), row(0.295, 0.018), row(0.33, 0.031), row(0.39, -0.012)], 0),
      (x, y, z) => {
        const noise = 0.93 + chance(Math.round((x + 1) * 60), Math.round((z + 1) * 60)) * 0.14;
        if (y < 0.016) return tone(0x524834, noise);
        if (y > 0.024) return tone(0x887a50, noise);
        return tone(0x6d7c46, noise);
      },
    );

    // Teal-jade pond water surface with subtle ripple rings and sky glint.
    k.add(
      sheet(
        [row(0.0001, 0.018), row(0.1, 0.0185), row(0.18, 0.018), row(0.25, 0.0185), row(0.305, 0.018)],
        0,
      ),
      (x, _y, z) => {
        const d = Math.hypot(x, z * 1.3) / 0.33;
        return between(0x235e5a, 0x76b698, d);
      },
      { shine: 0.45 },
    );

    // Smooth wet river pebbles and a larger moss-topped bank stone along the rim.
    for (const [x, z, r, seed] of [
      [-0.24, 0.15, 0.042, 11],
      [-0.19, 0.19, 0.028, 12],
      [0.24, -0.15, 0.038, 13],
      [0.29, -0.08, 0.026, 14],
      [-0.08, -0.26, 0.034, 15],
      [0.06, -0.265, 0.025, 16],
      [0.21, 0.18, 0.032, 17],
      [-0.31, -0.02, 0.035, 18],
    ] as const) {
      k.add(
        boulder(r, seed, 1, { sunk: 0.45, size: [1.15, 0.72, 0.95] }),
        (_px, py) => (py > r * 0.45 ? 0x8b867d : 0x5c5850),
        { x, y: 0.012, z, ry: seed * 0.9, shine: 0.15 },
      );
    }

    // Four notched lily pads + lotus blossom + closed lotus bud.
    lilyPad(k, 0.12, 0.05, 0.062, 0.4);
    lilyPad(k, 0.02, 0.13, 0.046, 2.0);
    lilyPad(k, -0.15, -0.05, 0.056, 4.0);
    lilyPad(k, -0.08, 0.07, 0.032, 5.2);

    lotus(k, 0.12, 0.025, 0.05);
    // Unopened pink bud resting on the second pad.
    k.add(shape.rock(0.011), 0xffb8d4, { x: -0.14, y: 0.032, z: -0.05, s: [0.85, 1.35, 0.85] });

    // Gracefully arching shoreline sedges along the back-left bank.
    for (let i = 0; i < 10; i++) {
      const x = -0.28 + i * 0.017;
      const z = -0.195 + (i % 3) * 0.028;
      const h = 0.1 + (i % 4) * 0.026;
      const way = i * 1.45 + 0.5;
      const [c, s] = [Math.cos(way), Math.sin(way)];
      k.add(
        sweep(
          smooth([
            { at: [x, 0.005, z], w: 0.011, h: 0.005 },
            { at: [x + c * 0.02, h * 0.55, z + s * 0.02], w: 0.009, h: 0.004 },
            { at: [x + c * 0.042, h * 0.92, z + s * 0.042], w: 0.003, h: 0.002 },
          ], 3),
          { sides: 3, ends: ["open", h * 0.14], side: [-s, 0, c] },
        ),
        i % 2 ? 0x86a24c : 0x6f9244,
      );
    }
  });
