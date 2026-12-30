// High-detail battlefield thrown axe shot (docs/art/high-detail.md): curved carved hickory haft
// with iron butt-cap and leather grip, socketed forged head with hammer poll and top spike,
// leather collar wrap, and a wedge-bevelled steel bearded blade with fuller and honed edge.
import { type ModelGeometry, shape } from "../kit";
import { faces, shade } from "../places/parts";
import { lathe, smooth, sweep, type V3 } from "../shapes";
import { between, scenic, tone } from "../../battle3d/scenic";

export const limit = 2000;

import { shotModel } from "../../battle3d/shots";

export const low = (_banner: number): ModelGeometry => shotModel("axe");

const WOOD = 0xb98650;
const GRIP = 0x7a4b2c;
const DARK_GRIP = 0x56321b;
const STEEL = 0xb7c0ca;
const EDGE = 0xffffff;
const IRON = 0x7b8590;
const BRASS = 0xd9ad46;

const { box, rock } = shape;

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // S-curved carved wooden haft along y (tumbling around x in flight).
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.175, -0.015], w: 0.021, h: 0.023 },
            { at: [0, -0.12, -0.008], w: 0.017, h: 0.019 },
            { at: [0, -0.04, 0.005], w: 0.014, h: 0.017 },
            { at: [0, 0.05, 0.006], w: 0.015, h: 0.018 },
            { at: [0, 0.142, 0], w: 0.016, h: 0.019 },
          ],
          10,
        ),
        { sides: 10, ends: [0.008, 0.008] },
      ),
      (_x, y) => tone(WOOD, 0.92 + Math.sin(y * 36) * 0.08),
    );

    // Iron pommel cap at bottom of haft.
    k.add(
      lathe(
        [
          [0.014, -0.184],
          [0.022, -0.172],
          [0.021, -0.158],
        ],
        8,
        { ends: [0.004, "open"] },
      ),
      IRON,
      { z: -0.015, shine: 0.6 },
    );

    // Cord-bound leather handgrip around the lower haft.
    k.add(
      lathe(
        Array.from({ length: 11 }, (_, i) => [i % 2 ? 0.0225 : 0.0195, -0.15 + i * 0.006] as const),
        10,
        { ends: ["open", "open"] },
      ),
      (_x, y) => (Math.round((y + 0.15) / 0.006) % 2 ? GRIP : DARK_GRIP),
      { z: -0.007 },
    );

    // Brass collar below the axe head.
    k.add(
      lathe(
        [
          [0.017, 0.036],
          [0.021, 0.044],
          [0.017, 0.052],
        ],
        10,
        { ends: ["open", "open"] },
      ),
      BRASS,
      { z: 0.004, shine: 0.75 },
    );

    // Forged iron socket eye, rear hammer poll and top finial spike.
    k.add(box(0.046, 0.08, 0.048), IRON, { y: 0.09, z: 0.002, shine: 0.55 });
    k.add(
      sweep(
        [
          { at: [0, 0.09, -0.02], w: 0.021, h: 0.034 },
          { at: [0, 0.09, -0.044], w: 0.017, h: 0.028 },
        ],
        { sides: 6, ends: ["open", 0.004], side: [1, 0, 0] },
      ),
      shade(IRON, 0.9),
      { shine: 0.6, facet: true },
    );
    k.add(
      sweep(
        [
          { at: [0, 0.132, 0.002], w: 0.012 },
          { at: [0, 0.156, 0.002], w: 0.007 },
        ],
        { sides: 4, ends: ["open", 0.018], side: [1, 0, 0] },
      ),
      STEEL,
      { shine: 0.8 },
    );
    for (const sy of [0.068, 0.112]) {
      for (const sx of [-0.023, 0.023]) {
        k.add(rock(0.0045), BRASS, { x: sx, y: sy, z: 0.004, shine: 0.8 });
      }
    }

    // Wedge-bevelled steel bearded axe blade pointing towards +z.
    // Profile points (z, y) from inside the socket eye out to the sweeping cutting edge.
    const neck: readonly [number, number][] = [
      [0.014, 0.056],
      [0.034, 0.054],
      [0.038, 0.09],
      [0.034, 0.126],
      [0.014, 0.124],
    ];
    const bevelInner: readonly [number, number][] = [
      [0.056, 0.036],
      [0.106, -0.002],
      [0.122, 0.044],
      [0.128, 0.09],
      [0.122, 0.136],
      [0.108, 0.172],
      [0.056, 0.138],
    ];
    const cuttingEdge: readonly [number, number][] = [
      [0.124, -0.014],
      [0.144, 0.038],
      [0.152, 0.09],
      [0.146, 0.142],
      [0.13, 0.186],
    ];

    const list: V3[][] = [];
    // Ensure every polygon on side `s` faces outward (+s * x).
    const pushSide = (s: 1 | -1, poly: V3[]): void => {
      const [a, b, c] = poly as [V3, V3, V3];
      const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const nx = u[1] * v[2] - u[2] * v[1];
      list.push(nx * s >= 0 ? poly : [...poly].reverse());
    };

    // Left and right blade cheeks & bevelled cutting edge.
    for (const s of [-1, 1] as const) {
      const p = (z: number, y: number, w: number): V3 => [s * w, y, z];

      pushSide(s, [p(neck[0]![0], neck[0]![1], 0.018), p(neck[1]![0], neck[1]![1], 0.016), p(bevelInner[1]![0], bevelInner[1]![1], 0.011), p(bevelInner[0]![0], bevelInner[0]![1], 0.012)]);
      pushSide(s, [p(neck[1]![0], neck[1]![1], 0.016), p(neck[2]![0], neck[2]![1], 0.016), p(bevelInner[2]![0], bevelInner[2]![1], 0.011), p(bevelInner[1]![0], bevelInner[1]![1], 0.011)]);
      pushSide(s, [p(neck[2]![0], neck[2]![1], 0.016), p(bevelInner[3]![0], bevelInner[3]![1], 0.011), p(bevelInner[2]![0], bevelInner[2]![1], 0.011)]);
      pushSide(s, [p(neck[2]![0], neck[2]![1], 0.016), p(neck[3]![0], neck[3]![1], 0.016), p(bevelInner[4]![0], bevelInner[4]![1], 0.011), p(bevelInner[3]![0], bevelInner[3]![1], 0.011)]);
      pushSide(s, [p(neck[3]![0], neck[3]![1], 0.016), p(neck[4]![0], neck[4]![1], 0.018), p(bevelInner[5]![0], bevelInner[5]![1], 0.011), p(bevelInner[4]![0], bevelInner[4]![1], 0.011)]);
      pushSide(s, [p(neck[4]![0], neck[4]![1], 0.018), p(bevelInner[6]![0], bevelInner[6]![1], 0.012), p(bevelInner[5]![0], bevelInner[5]![1], 0.011)]);

      // Sharp bevelled edge band from bevelInner[1..5] to cuttingEdge[0..4].
      for (let i = 0; i < 4; i++) {
        const b0 = bevelInner[i + 1]!;
        const b1 = bevelInner[i + 2]!;
        const e0 = cuttingEdge[i]!;
        const e1 = cuttingEdge[i + 1]!;
        pushSide(s, [p(b0[0], b0[1], 0.011), p(e0[0], e0[1], 0.001), p(e1[0], e1[1], 0.001), p(b1[0], b1[1], 0.011)]);
      }
      // Corner triangles connecting bevelInner[0] -> [1] -> cuttingEdge[0] and [5] -> [6] -> cuttingEdge[4].
      pushSide(s, [p(bevelInner[0]![0], bevelInner[0]![1], 0.012), p(bevelInner[1]![0], bevelInner[1]![1], 0.011), p(cuttingEdge[0]![0], cuttingEdge[0]![1], 0.001)]);
      pushSide(s, [p(bevelInner[5]![0], bevelInner[5]![1], 0.011), p(bevelInner[6]![0], bevelInner[6]![1], 0.012), p(cuttingEdge[4]![0], cuttingEdge[4]![1], 0.001)]);
    }
    // Top and bottom thickness faces closing the beard & crown cleanly.
    list.push([
      [-0.018, neck[0]![1], neck[0]![0]],
      [-0.012, bevelInner[0]![1], bevelInner[0]![0]],
      [0.012, bevelInner[0]![1], bevelInner[0]![0]],
      [0.018, neck[0]![1], neck[0]![0]],
    ]);
    list.push([
      [-0.012, bevelInner[0]![1], bevelInner[0]![0]],
      [-0.001, cuttingEdge[0]![1], cuttingEdge[0]![0]],
      [0.001, cuttingEdge[0]![1], cuttingEdge[0]![0]],
      [0.012, bevelInner[0]![1], bevelInner[0]![0]],
    ]);
    list.push([
      [0.018, neck[4]![1], neck[4]![0]],
      [0.012, bevelInner[6]![1], bevelInner[6]![0]],
      [-0.012, bevelInner[6]![1], bevelInner[6]![0]],
      [-0.018, neck[4]![1], neck[4]![0]],
    ]);
    list.push([
      [0.012, bevelInner[6]![1], bevelInner[6]![0]],
      [0.001, cuttingEdge[4]![1], cuttingEdge[4]![0]],
      [-0.001, cuttingEdge[4]![1], cuttingEdge[4]![0]],
      [-0.012, bevelInner[6]![1], bevelInner[6]![0]],
    ]);

    k.add(
      faces(list),
      (_x, _y, z) => (z > 0.112 ? between(STEEL, EDGE, (z - 0.112) / 0.038) : shade(STEEL, 0.92 + (z - 0.02) * 1.4)),
      { shine: 0.88, crisp: true },
    );
  });
