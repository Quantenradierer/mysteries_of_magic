// High-detail battlefield thrown spear shot (docs/art/high-detail.md): tapered ash shaft with
// bronze butt-cap, leather-wrapped grip, gold socket collar with cross-lugs, and a fluted
// leaf-bladed steel spearhead with raised central midrib.
import { type ModelGeometry, shape } from "../kit";
import { faces, shade } from "../places/parts";
import { lathe, sweep, type V3 } from "../shapes";
import { between, scenic, tone } from "../../battle3d/scenic";

export const limit = 2000;

import { shotModel } from "../../battle3d/shots";

export const low = (_banner: number): ModelGeometry => shotModel("spear");

const HALF = Math.PI / 2;
const WOOD = 0xb98650;
const LEATHER = 0x764829;
const DARK_LEATHER = 0x52311a;
const STEEL = 0xe2e8ee;
const DARK_STEEL = 0x939fab;
const GOLD = 0xf0c14e;

const { rock } = shape;

export const high = (_banner: number): ModelGeometry =>
  scenic((k) => {
    // Tapered wooden spear shaft along z.
    k.add(
      sweep(
        [
          { at: [0, 0, -0.32], w: 0.011 },
          { at: [0, 0, -0.14], w: 0.0145 },
          { at: [0, 0, 0], w: 0.016 },
          { at: [0, 0, 0.14], w: 0.0145 },
          { at: [0, 0, 0.23], w: 0.013 },
        ],
        { sides: 10, ends: ["open", "open"], side: [1, 0, 0] },
      ),
      (_x, _y, z) => tone(WOOD, 0.92 + Math.sin(z * 26) * 0.08),
    );

    // Bronze/gold butt-ferrule spike at the rear (-z).
    k.add(
      lathe(
        [
          [0.0115, -0.305],
          [0.0145, -0.312],
          [0.009, -0.33],
        ],
        8,
        { ends: ["open", -0.018] },
      ),
      GOLD,
      { rx: HALF, shine: 0.8 },
    );

    // Ribbed leather hand-grip around the balance point.
    k.add(
      lathe(
        Array.from({ length: 13 }, (_, i) => [i % 2 ? 0.0182 : 0.0164, -0.06 + i * 0.01] as const),
        10,
        { ends: ["open", "open"] },
      ),
      (_x, _y, z) => (Math.round((z + 0.06) / 0.01) % 2 ? LEATHER : DARK_LEATHER),
      { rx: HALF },
    );

    // Turned gold socket collar with raised bands and cross-lugs.
    k.add(
      lathe(
        [
          [0.014, 0.195],
          [0.022, 0.206],
          [0.018, 0.215],
          [0.024, 0.224],
          [0.017, 0.238],
        ],
        10,
        { ends: ["open", "open"] },
      ),
      GOLD,
      { rx: HALF, shine: 0.85 },
    );
    for (const s of [-1, 1]) {
      k.add(
        sweep(
          [
            { at: [s * 0.016, 0, 0.222], w: 0.008, h: 0.008 },
            { at: [s * 0.04, 0, 0.212], w: 0.004, h: 0.004 },
          ],
          { sides: 5, ends: ["open", 0.006], side: [0, 1, 0] },
        ),
        GOLD,
        { shine: 0.85 },
      );
      k.add(rock(0.0045), shade(GOLD, 1.15), { x: s * 0.018, y: 0.01, z: 0.215, shine: 0.9 });
    }

    // Leaf-shaped steel spearhead with raised central midrib and bevelled cutting edges.
    const zBase = 0.232;
    const zShoulder = 0.268;
    const zMid = 0.315;
    const zTip = 0.405;
    const ribBase: V3 = [0, 0.013, zBase];
    const ribSh: V3 = [0, 0.015, zShoulder];
    const ribMid: V3 = [0, 0.009, zMid];
    const tip: V3 = [0, 0, zTip];
    const eBaseL: V3 = [-0.016, 0, zBase];
    const eShL: V3 = [-0.046, 0, zShoulder];
    const eMidL: V3 = [-0.032, 0, zMid];
    const eBaseR: V3 = [0.016, 0, zBase];
    const eShR: V3 = [0.046, 0, zShoulder];
    const eMidR: V3 = [0.032, 0, zMid];

    const list: V3[][] = [];
    for (const s of [-1, 1]) {
      const m = ([x, y, z]: V3): V3 => [x, s * y, z];
      const push = (poly: V3[]): void => void list.push(s > 0 ? poly : [...poly].reverse());
      push([m(eBaseL), m(eShL), m(ribSh), m(ribBase)]);
      push([m(eShL), m(eMidL), m(ribMid), m(ribSh)]);
      push([m(eMidL), tip, m(ribMid)]);
      push([m(ribBase), m(ribSh), m(eShR), m(eBaseR)]);
      push([m(ribSh), m(ribMid), m(eMidR), m(eShR)]);
      push([m(ribMid), tip, m(eMidR)]);
    }
    k.add(
      faces(list),
      (x, _y, z) => {
        if (Math.abs(x) < 0.012 && z < 0.34) return DARK_STEEL;
        return between(STEEL, 0xffffff, Math.max(0, (z - 0.24) / 0.16));
      },
      { shine: 0.92, facet: true },
    );
  });
