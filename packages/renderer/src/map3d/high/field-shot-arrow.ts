// High-detail battlefield arrow shot (docs/art/high-detail.md): tapered wooden shaft with horn nock,
// sinew fletching bindings, three curved feather vanes with quill shafts and cock-feather colour,
// brass ferrule, and a bevelled barbed steel broadhead.
import { type Kit, type ModelGeometry } from "../kit";
import { faces, shade } from "../places/parts";
import { lathe, sheet, sweep, type V3 } from "../shapes";
import { between, scenic, tone } from "../../battle3d/scenic";

export const limit = 2000;

import { shotModel } from "../../battle3d/shots";

export const low = (_banner: number): ModelGeometry => shotModel("arrow");

const WOOD = 0xb98650;
const DARK_WOOD = 0x7e552d;
const STEEL = 0xe2e8ee;
const DARK_STEEL = 0x8f9aa6;
const BRASS = 0xe5b84b;
const RED_FEATHER = 0xf0584a;
const CREAM_FEATHER = 0xfbf6ea;
const BINDING = 0x6b3a2c;
const HORN = 0x423832;

/** A single curved feather fletching along z with a quill rib and gentle aerodynamic twist. */
function fletching(k: Kit, colour: number): void {
  // Quill shaft along the wooden arrow shaft.
  k.add(
    sweep(
      [
        { at: [0, 0.011, -0.215], w: 0.0026 },
        { at: [0, 0.011, -0.102], w: 0.0022 },
      ],
      { sides: 4, ends: [0.002, 0.003], side: [1, 0, 0] },
    ),
    CREAM_FEATHER,
  );

  // Tapered feather vane with slight wind twist.
  const zs = [-0.242, -0.224, -0.202, -0.178, -0.154, -0.128, -0.104];
  const hs = [0.052, 0.062, 0.063, 0.058, 0.048, 0.032, 0.012];
  const twist = [0.008, 0.0065, 0.005, 0.0035, 0.002, 0.001, 0];
  const grid: V3[][] = [
    zs.map((z) => [0, 0.011, z]),
    zs.map((z, i) => [twist[i]! * 0.4, 0.011 + (hs[i]! - 0.011) * 0.55, z]),
    zs.map((z, i) => [twist[i]!, hs[i]!, z]),
  ];
  k.add(
    sheet(grid, 0.0035),
    (_x, y, z) => {
      const barb = Math.sin((z + y * 0.6) * 240) * 0.07;
      const tip = Math.max(0, (y - 0.012) / 0.05);
      return tone(colour, 0.92 + tip * 0.1 + barb);
    },
    { thin: 0.45 },
  );
}

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Tapered wooden shaft with horn nock collar and notched tail.
    k.add(
      sweep(
        [
          { at: [0, 0, -0.226], w: 0.0115 },
          { at: [0, 0, -0.1], w: 0.0132 },
          { at: [0, 0, 0.08], w: 0.0142 },
          { at: [0, 0, 0.185], w: 0.0135 },
        ],
        { sides: 10, ends: [0.003, "open"], side: [1, 0, 0] },
      ),
      (_x, _y, z) => tone(WOOD, 0.92 + Math.sin(z * 28) * 0.08),
    );

    // Horn nock prongs at the rear (-z).
    for (const s of [-1, 1]) {
      k.add(
        sweep(
          [
            { at: [s * 0.005, 0, -0.222], w: 0.0045, h: 0.0095 },
            { at: [s * 0.0065, 0, -0.244], w: 0.0025, h: 0.006 },
          ],
          { sides: 5, ends: ["open", 0.002], side: [0, 1, 0] },
        ),
        HORN,
      );
    }

    // Sinew/thread binding rings fore and aft of the fletching, plus brass socket ferrule.
    for (const [z0, z1, col] of [
      [-0.224, -0.21, BINDING],
      [-0.106, -0.094, BINDING],
      [0.178, 0.204, BRASS],
    ] as const) {
      k.add(
        lathe(
          [
            [0.014, z0],
            [0.0165, (z0 + z1) * 0.5],
            [0.014, z1],
          ],
          10,
          { ends: ["open", "open"] },
        ),
        col,
        { rx: Math.PI / 2, shine: col === BRASS ? 0.8 : 0.1 },
      );
    }

    // Steel socket collar and sculpted barbed broadhead with central spine ridge.
    k.add(
      lathe(
        [
          [0.013, 0.198],
          [0.017, 0.212],
          [0.012, 0.232],
        ],
        8,
        { ends: ["open", "open"] },
      ),
      DARK_STEEL,
      { rx: Math.PI / 2, shine: 0.85 },
    );

    const base: V3 = [0, 0, 0.225];
    const midL: V3 = [-0.016, 0, 0.245];
    const midR: V3 = [0.016, 0, 0.245];
    const barbL: V3 = [-0.044, 0, 0.202];
    const barbR: V3 = [0.044, 0, 0.202];
    const spineT: V3 = [0, 0.014, 0.242];
    const spineB: V3 = [0, -0.014, 0.242];
    const tip: V3 = [0, 0, 0.324];
    k.add(
      faces([
        [barbL, tip, spineT, midL],
        [midR, spineT, tip, barbR],
        [barbL, midL, spineB, tip],
        [midR, tip, spineB, barbR],
        [spineT, base, midL],
        [spineT, midR, base],
        [spineB, midL, base],
        [spineB, base, midR],
      ]),
      (x, y, z) => {
        if (Math.abs(x) < 0.01 && Math.abs(y) > 0.005) return tone(DARK_STEEL, 1.18);
        return between(0xeef3f8, 0xffffff, Math.max(0, (z - 0.22) / 0.1));
      },
      { shine: 0.92, facet: true },
    );

    // Three curved fletchings around the tail (one red cock feather, two cream hen feathers).
    for (let i = 0; i < 3; i++) {
      k.group({ rz: (i * Math.PI * 2) / 3 }, () => {
        fletching(k, i === 0 ? RED_FEATHER : CREAM_FEATHER);
      });
    }

    // Subtle dark-wood ring near the midshaft for visual break-up.
    k.add(
      lathe(
        [
          [0.0145, 0.05],
          [0.0145, 0.075],
        ],
        10,
        { ends: ["open", "open"] },
      ),
      shade(DARK_WOOD, 1.05),
      { rx: Math.PI / 2 },
    );
  });
