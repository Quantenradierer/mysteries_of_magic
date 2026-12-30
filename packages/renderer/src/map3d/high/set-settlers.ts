// High-detail Settlers (docs/art/high-detail.md): Human walker beside a planked covered wagon drawn by a sculpted ox.
import { SphereGeometry, TorusGeometry } from "three";
import { Kit, type ModelGeometry, shape } from "../kit";
import { hair, inHead } from "../figures/body";
import { highMenFine } from "../figures/human-fine";
import { HUMAN } from "../figures/human";
import { hide, lock, tone } from "../figures/pelt";
import { onHead } from "../figures/sets";
import { settlers, WALKER } from "../figures/settlers";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, type Race, GOLD, LEATHER, shade, soldier, WOOD } from "../figures/soldier";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";

export const limit = 24000;

const WALKS_AT = 0.68;
const OX = 0xb98a5e;
const OX_PALE = 0xf0e6d4;
const OX_HORN = 0xede2ca;
const HOOF_DARK = 0x45362c;
const STRAW = 0xe3c478;
const ROPE = 0xd8bd84;
const WAGON_WOOD = 0xa8713f;
const WAGON_TRIM = 0x7a5030;

/** Finer walker equipment set for `highMenFine(2)`: woven straw hat with banner ribbon, hair underneath, leather satchel and knotted staff. */
const FINE_WALKER: EquipmentSet = {
  ...WALKER,

  head(k, f) {
    inHead(k, f.m, () => {
      // Hair under the straw hat at the nape and temples.
      hair(
        k,
        [
          { at: [0, -0.055, -0.026], w: 0.05, h: 0.036 },
          { at: [0, -0.018, -0.02], w: 0.068, h: 0.052 },
          { at: [0, 0.028, -0.01], w: 0.072, h: 0.066 },
        ],
        0x7d4e2b,
        12,
        [0.004, "open"],
        0.08,
      );
    });
    onHead(k, f, () => {
      // Woven straw crown with subtle ribbed braid rings.
      const crown = smooth(
        [
          [0.082, 0.03],
          [0.08, 0.052],
          [0.076, 0.076],
          [0.06, 0.1],
          [0.024, 0.11],
        ].map(([w, y]): Ring => ({ at: [0, y, -0.006], w })),
        9,
      ).map((g, i): Ring => ({ ...g, w: g.w * (1 + (i % 2 ? 0.025 : -0.02)), h: g.w * (1 + (i % 2 ? 0.025 : -0.02)) }));
      k.add(sweep(crown, { sides: 18, ends: ["open", 0.006] }), (_x, y) => shade(STRAW, y > 0.09 ? 1.08 : 0.96));

      // Wide curved straw brim with woven rings.
      const brim = smooth(
        [
          [0.076, 0.03],
          [0.104, 0.025],
          [0.132, 0.019],
          [0.134, 0.025],
          [0.106, 0.033],
          [0.08, 0.04],
        ].map(([w, y]): Ring => ({ at: [0, y, -0.004], w })),
        8,
      );
      k.add(
        sweep(brim, { sides: 20, ends: ["open", "open"] }),
        (x, y, z) => {
          const r = Math.hypot(x, z);
          const weave = (Math.floor(r * 130) + Math.floor((Math.atan2(z, x) / Math.PI) * 10)) % 2 ? 0.94 : 1.03;
          return shade(STRAW, (y < 0.025 ? 0.82 : 1.0) * weave);
        },
        { crisp: true },
      );

      // Owner's banner ribbon around the crown with trailing ribbon tails on the left.
      k.add(lathe([[0.084, 0.037], [0.0845, 0.047], [0.082, 0.057]], 16, { ends: ["open", "open"] }), f.banner, { z: -0.006 });
      k.add(
        sheet(
          [
            [[0.078, 0.048, -0.02], [0.081, 0.048, -0.004]],
            [[0.096, 0.028, -0.028], [0.098, 0.03, -0.01]],
            [[0.106, 0.005, -0.034], [0.104, 0.01, -0.018]],
          ],
          0.002,
        ),
        shade(f.banner, 1.1),
      );
    });
  },

  chest(k, f) {
    const { m } = f;
    // Sculpted leather shoulder strap across the chest with brass buckle.
    const { chest, waist, shoulder } = m;
    const band = (dy: number): V3[] => [
      [-chest.w * 0.74, shoulder.y + 0.02 + dy, 0],
      ...([-0.6, -0.3, 0, 0.3, 0.6, 0.88] as const).map((x, i): V3 => {
        const y = shoulder.y - 0.006 + ((waist.y + 0.006 - shoulder.y) * (i + 0.4)) / 5.4;
        const t = Math.min(1, (y - waist.y) / (chest.y - waist.y));
        const [w, h] = [waist.w + (chest.w - waist.w) * t, waist.h + (chest.h - waist.h) * t];
        return [x * w * 1.06, y + dy, (1 - Math.abs(x) ** 2.3) ** (1 / 2.3) * h * 1.14 + 0.003];
      }),
    ];
    k.add(sheet([band(0.013), band(-0.013)], 0.0035), LEATHER);
    k.add(shape.box(0.018, 0.024, 0.008), GOLD, { x: -0.022, y: chest.y - 0.018, z: chest.h * 1.12, shine: 0.7 });

    // Traveller's hip satchel with flap, buckle and rolled blanket underneath.
    k.group({ x: m.waist.w * 1.2 + 0.008, y: m.waist.y - 0.02, z: 0.004, rz: 0.12 }, () => {
      k.add(
        sweep(
          [
            { at: [0, -0.032, 0], w: 0.016, h: 0.036 },
            { at: [0, 0, 0], w: 0.018, h: 0.038 },
            { at: [0, 0.03, 0], w: 0.014, h: 0.034 },
          ],
          { sides: 8, square: 3, ends: [0.004, 0.004] },
        ),
        0xa8774a,
      );
      k.add(
        plate(
          [
            [-0.036, 0.028],
            [-0.033, -0.006],
            [0, -0.018],
            [0.033, -0.006],
            [0.036, 0.028],
          ],
          0.005,
        ),
        DARK_LEATHER,
        { x: 0.016, ry: Math.PI / 2 },
      );
      k.add(shape.gem(0.005), GOLD, { x: 0.021, y: -0.012, shine: 0.7 });
      // Rolled cloth bedroll tied beneath the satchel.
      k.add(lathe([[0.014, -0.038], [0.016, 0], [0.014, 0.038]], 8, { ends: [0.003, 0.003] }), CREAM, {
        y: -0.044,
        rx: Math.PI / 2,
      });
    });
  },

  weapon(k, f) {
    const foot = -f.handR[1] / f.m.unit + 0.012;
    // Gnarled wooden walking staff with natural curve, knot rings and iron tip ferrule.
    const staffRings = smooth(
      [
        { at: [0, foot, 0], w: 0.0115 },
        { at: [0, foot + 0.04, 0], w: 0.0128 },
        { at: [0.003, 0.02, 0.001], w: 0.0135 },
        { at: [0.005, 0.11, -0.002], w: 0.0138 },
        { at: [-0.003, 0.19, 0.003], w: 0.0148 },
        { at: [-0.005, 0.265, 0.006], w: 0.0165 },
      ],
      11,
    );
    k.add(sweep(staffRings, { sides: 8, ends: [0.004, 0.008] }), (_x, y) => (y < foot + 0.035 ? DARK_STEEL : y > -0.04 && y < 0.04 ? DARK_LEATHER : WOOD), { crisp: true });
  },
};

/** A 12-spoked wagon wheel with chamfered wooden felloe rim, iron tire with bolts, turned spokes and banded hub. */
function fineWheel(k: Kit, r: number, s: 1 | -1): void {
  const rimPts = Array.from({ length: 29 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    return { at: [0, Math.sin(a) * r * 0.89, Math.cos(a) * r * 0.89] as V3, w: 0.0135, h: r * 0.095 };
  });
  k.add(sweep(rimPts, { sides: 8, turn: Math.PI / 8, square: 4, ends: ["open", "open"] }), 0xa06c3c, { facet: true });
  // Outer iron tire band with tire bolts.
  const tirePts = Array.from({ length: 29 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    return { at: [0, Math.sin(a) * r * 0.995, Math.cos(a) * r * 0.995] as V3, w: 0.0145, h: r * 0.025 };
  });
  k.add(sweep(tirePts, { sides: 4, turn: Math.PI / 4, square: 8, ends: ["open", "open"] }), DARK_STEEL, { shine: 0.55 });
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    k.add(shape.gem(0.0042), shade(DARK_STEEL, 1.3), { y: Math.sin(a) * r * 1.02, z: Math.cos(a) * r * 1.02, shine: 0.6 });
  }
  // 12 turned spokes tapering cleanly from the hub to the felloe.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const [dy, dz] = [Math.sin(a), Math.cos(a)];
    k.add(
      sweep(
        [
          { at: [0, dy * 0.026, dz * 0.026], w: 0.0068, h: 0.0085 },
          { at: [0, dy * r * 0.48, dz * r * 0.48], w: 0.0052, h: 0.0068 },
          { at: [0, dy * r * 0.82, dz * r * 0.82], w: 0.0062, h: 0.0075 },
        ],
        { sides: 7, ends: ["open", "open"] },
      ),
      0xb27c48,
    );
  }
  // Turned hub with iron hoops and axle cap.
  k.add(
    lathe(
      [
        [0.026, -0.022],
        [0.032, -0.012],
        [0.034, 0],
        [0.03, 0.014],
        [0.021, 0.024],
        [0.014, 0.03],
      ],
      12,
      { ends: [0, 0.003] },
    ),
    (_x, y) => (Math.abs(y) > 0.018 || (y > -0.016 && y < -0.008) ? DARK_STEEL : 0x8a5a32),
    { rz: s * (-Math.PI / 2), crisp: true },
  );
}

/** Detailed covered wagon with planked sides, wooden hoops, ribbed canvas, side gear, cargo and hanging lantern. */
function fineWagon(k: Kit, banner: number): void {
  const [back, front] = [-0.34, 0.0];
  // Two rolling axles (`wheelB` and `wheel` with exact same pivots as `settlers.ts`).
  for (const [name, z, r] of [
    ["wheelB", back, 0.115],
    ["wheel", front, 0.098],
  ] as const) {
    k.part(name, [0, r, z], () => both((s) => k.group({ x: s * 0.176, y: r, z }, () => fineWheel(k, r, s))));
  }

  // Axle beams, bolsters and iron brackets.
  for (const [z, r] of [
    [back, 0.115],
    [front, 0.098],
  ] as const) {
    k.add(shape.box(0.34, 0.026, 0.03), WAGON_TRIM, { y: r, z });
    k.add(shape.box(0.21, 0.048, 0.034), 0x8a5a32, { y: r + 0.032, z });
    both((s) => k.add(shape.box(0.02, 0.03, 0.034), DARK_STEEL, { x: s * 0.145, y: r, z, shine: 0.5 }));
  }

  // Planked wagon bed: 3 distinct plank courses per side, top rail, side stakes with iron bands, floorboards & tailgate.
  const [z0, z1] = [-0.45, 0.085];
  const zMid = (z0 + z1) / 2;
  const halfLen = (z1 - z0) / 2;
  // Floor planks.
  k.add(shape.box(0.246, 0.014, z1 - z0 - 0.02), shade(WAGON_WOOD, 0.78), { y: 0.164, z: zMid });
  // Angled side planks (3 tiers on each side) + top cap rail.
  both((s) => {
    for (let p = 0; p < 3; p++) {
      const y = 0.178 + p * 0.028;
      const x = s * (0.128 + p * 0.0085);
      k.add(shape.box(0.012, 0.025, z1 - z0 - (2 - p) * 0.006), shade(WAGON_WOOD, p === 1 ? 0.94 : 1.02), {
        x,
        y,
        z: zMid,
        rz: -s * 0.24,
      });
    }
    // Top rail along the rim of the wagon box.
    k.add(shape.box(0.019, 0.015, z1 - z0 + 0.012), shade(WAGON_WOOD, 0.76), { x: s * 0.15, y: 0.254, z: zMid });
    // Iron corner plates & vertical wooden side stakes with iron straps.
    for (const z of [-0.43, -0.3, -0.18, -0.05, 0.065]) {
      const corner = z < -0.4 || z > 0.04;
      k.add(shape.box(0.014, 0.092, 0.02), corner ? DARK_STEEL : shade(WAGON_WOOD, 0.72), {
        x: s * 0.144,
        y: 0.208,
        z,
        rz: -s * 0.24,
        shine: corner ? 0.45 : 0,
      });
    }
  });
  // Rear tailgate planks, iron strap hinges & hanging coopered wooden bucket.
  for (let p = 0; p < 2; p++) {
    k.add(shape.box(0.256 + p * 0.016, 0.03, 0.012), shade(WAGON_WOOD, 0.88), { y: 0.185 + p * 0.034, z: z0 + 0.01 });
  }
  both((s) => k.add(shape.box(0.014, 0.072, 0.016), DARK_STEEL, { x: s * 0.08, y: 0.204, z: z0 + 0.008, shine: 0.45 }));
  // Hanging bucket at the back left corner of the wagon.
  k.group({ x: -0.09, y: 0.17, z: z0 - 0.038 }, () => {
    k.add(
      lathe([[0.02, -0.028], [0.025, 0.026]], 10, { ends: [0, "open"] }),
      (x, y, z) => (y > 0.016 || (y > -0.014 && y < -0.008) ? DARK_STEEL : shade(WAGON_WOOD, Math.floor((Math.atan2(z, x) / Math.PI) * 5) % 2 ? 0.9 : 1.06)),
      { crisp: true },
    );
    k.add(new TorusGeometry(0.024, 0.0025, 4, 8, Math.PI), DARK_STEEL, { y: 0.026 });
  });

  // Front driver's plank bench with rolled wool blanket.
  k.add(shape.box(0.24, 0.012, 0.046), shade(WAGON_WOOD, 0.85), { y: 0.268, z: 0.095 });
  k.add(lathe([[0.018, -0.052], [0.02, 0], [0.018, 0.052]], 10, { ends: [0.004, 0.004] }), 0x8e6b4a, {
    x: 0.05,
    y: 0.292,
    z: 0.095,
    rz: Math.PI / 2,
  });

  // Cargo inside the wagon visible through the openings: tied flour sacks, iron-bound chest, rear barrel.
  // Front flour sack.
  k.add(
    sweep(
      [
        { at: [0, 0.258, 0.045], w: 0.048, h: 0.032 },
        { at: [0, 0.298, 0.045], w: 0.044, h: 0.03 },
        { at: [0, 0.318, 0.042], w: 0.014, h: 0.012 },
        { at: [0, 0.338, 0.04], w: 0.024, h: 0.018 },
      ],
      { sides: 9, ends: ["open", 0.005] },
    ),
    (_x, y) => (y > 0.312 && y < 0.324 ? ROPE : 0xd9c49a),
    { crisp: true },
  );
  // Iron-bound supply chest in front.
  k.group({ x: -0.068, y: 0.288, z: 0.022, ry: 0.2 }, () => {
    k.add(shape.box(0.098, 0.056, 0.058), LEATHER);
    k.add(
      sweep(
        [
          { at: [-0.049, 0.028, 0], w: 0.029, h: 0.016 },
          { at: [0.049, 0.028, 0], w: 0.029, h: 0.016 },
        ],
        { sides: 6, ends: [0.002, 0.002], side: [0, 1, 0] },
      ),
      shade(LEATHER, 0.9),
    );
    for (const x of [-0.034, 0.034]) k.add(shape.box(0.008, 0.062, 0.062), DARK_STEEL, { x, y: 0.002, shine: 0.5 });
    k.add(shape.box(0.014, 0.014, 0.008), GOLD, { y: 0.012, z: 0.03, shine: 0.7 });
  });
  // Rear coopered supply barrel with staves & iron hoops.
  k.group({ x: 0.05, y: 0.308, z: -0.42 }, () => {
    k.add(
      lathe([[0.032, -0.046], [0.041, -0.022], [0.044, 0], [0.041, 0.022], [0.032, 0.046]], 12, { ends: [0, 0] }),
      (x, _y, z) => shade(0x9a6536, Math.floor((Math.atan2(z, x) / Math.PI) * 6) % 2 ? 0.9 : 1.05),
      { crisp: true },
    );
    for (const y of [-0.026, 0.026]) k.add(lathe([[0.0425, y - 0.004], [0.0425, y + 0.004]], 12, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.5 });
  });

  // Ribbed canvas cover over 5 wooden bow hoops, sagging naturally between hoops, with banner stripe and tie-down ropes.
  const across = 16;
  const hoop = (z: number, w: number, h: number): V3[] =>
    Array.from({ length: across + 1 }, (_, i) => {
      const a = Math.PI * (i / across);
      return [Math.cos(a) * w * (1 + 0.14 * Math.sin(a) ** 2), 0.258 + Math.sin(a) ** 0.72 * h, z];
    });
  const hoopZ = [-0.505, -0.48, -0.42, -0.355, -0.3, -0.25, -0.175, -0.1, -0.045, 0.01, 0.07, 0.115, 0.14] as const;
  const hoopDims = [
    [0.142, 0.27],
    [0.15, 0.262],
    [0.147, 0.236],
    [0.154, 0.248],
    [0.148, 0.229],
    [0.154, 0.243],
    [0.148, 0.228],
    [0.154, 0.243],
    [0.148, 0.229],
    [0.154, 0.248],
    [0.147, 0.238],
    [0.15, 0.266],
    [0.142, 0.274],
  ] as const;
  const hoops = hoopZ.map((z, i) => hoop(z, hoopDims[i]![0], hoopDims[i]![1]));

  // Visible curved wooden bow ribs inside the front & rear openings + hemmed front/rear canvas edges.
  for (const [z, w, h] of [
    [-0.505, 0.142, 0.27],
    [0.14, 0.142, 0.274],
  ] as const) {
    k.add(sweep(hoop(z, w, h).map((at) => ({ at, w: 0.009 })), { sides: 6, ends: [0, 0], side: [0, 0, 1] }), shade(CREAM, 0.84));
    k.add(sweep(hoop(z - Math.sign(z) * 0.025, w * 0.96, h * 0.95).map((at) => ({ at, w: 0.0055 })), { sides: 4, ends: [0, 0], side: [0, 0, 1] }), WOOD);
  }
  k.add(
    sheet(
      hoops.map((row) => row.reverse()),
      0.0045,
    ),
    (x, y, z) => {
      if (z > -0.25 && z < -0.1) return banner;
      if ((z > -0.262 && z <= -0.25) || (z >= -0.1 && z < -0.088)) return GOLD;
      // Grid-aligned tan canvas patch on the right flank between two hoops.
      if (x > 0.09 && y > 0.36 && y < 0.44 && z > -0.355 && z < -0.25) return 0xd4be94;
      if (z < -0.42 || z > 0.07) return shade(CREAM, 0.92);
      return CREAM;
    },
    { crisp: true },
  );
  // Continuous leather reinforcement straps arching cleanly over the middle hoop ridges.
  for (const [z, w, h] of [
    [-0.355, 0.158, 0.253],
    [-0.045, 0.153, 0.234],
  ] as const) {
    k.add(sweep(hoop(z, w, h).map((at) => ({ at, w: 0.0045, h: 0.004 })), { sides: 4, ends: ["open", "open"], side: [0, 0, 1] }), LEATHER);
  }
  // Canvas tie-down ropes on both sides crisscrossing between the hem and wagon side stakes.
  both((s) => {
    const stakes = [-0.42, -0.3, -0.18, -0.05, 0.065];
    stakes.forEach((z, idx) => {
      k.add(
        sweep(
          [
            { at: [s * 0.148, 0.26, z], w: 0.0035 },
            { at: [s * 0.144, 0.215, z + (idx < stakes.length - 1 ? 0.024 : -0.024)], w: 0.0032 },
          ],
          { sides: 4, ends: ["open", "open"] },
        ),
        ROPE,
      );
      k.add(shape.gem(0.0045), DARK_STEEL, { x: s * 0.146, y: 0.215, z: z + (idx < stakes.length - 1 ? 0.024 : -0.024), shine: 0.4 });
    });
  });

  // Left side (+x): coopered water barrel with staves, iron hoops, tap & wooden cradles.
  k.group({ x: 0.184, y: 0.2, z: -0.18 }, () => {
    k.add(
      lathe([[0.03, -0.052], [0.038, -0.028], [0.041, 0], [0.038, 0.028], [0.03, 0.052]], 14, { ends: [0, 0] }),
      (x, y, z) => {
        const stave = Math.floor((Math.atan2(z, x) / Math.PI) * 7) % 2 ? 0.92 : 1.04;
        return shade(0xa86f3e, (Math.abs(y) > 0.034 ? 0.86 : 1) * stave);
      },
      { crisp: true },
    );
    for (const y of [-0.03, 0, 0.03]) {
      const r = y === 0 ? 0.042 : 0.0395;
      k.add(lathe([[r, y - 0.0045], [r, y + 0.0045]], 14, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.5 });
    }
    k.add(shape.box(0.018, 0.008, 0.008), WOOD, { x: 0.034, y: -0.036, z: 0.028, ry: 0.4 });
  });
  for (const z of [-0.21, -0.15]) {
    k.add(shape.box(0.072, 0.014, 0.014), shade(WAGON_WOOD, 0.68), { x: 0.172, y: 0.143, z });
  }

  // Right side (-x): multi-coil hemp rope and detailed iron-bladed spade.
  k.add(new TorusGeometry(0.032, 0.0095, 6, 16), ROPE, { x: -0.158, y: 0.215, z: -0.09, ry: Math.PI / 2, rz: 0.2 });
  k.add(new TorusGeometry(0.022, 0.007, 5, 14), shade(ROPE, 0.9), { x: -0.164, y: 0.215, z: -0.09, ry: Math.PI / 2, rz: 0.2 });
  k.group({ x: -0.16, y: 0.22, z: -0.26, rx: Math.PI / 2 - 0.08 }, () => {
    k.add(lathe([[0.0075, -0.1], [0.007, 0.085]], 7), WOOD);
    k.add(shape.box(0.01, 0.01, 0.044), WOOD, { y: 0.09 });
    k.add(
      plate(
        [
          [-0.027, -0.048],
          [0, -0.068],
          [0.027, -0.048],
          [0.025, 0],
          [-0.025, 0],
        ],
        0.006,
        0.0015,
      ),
      DARK_STEEL,
      { y: -0.095, ry: Math.PI / 2, shine: 0.65 },
    );
    k.add(lathe([[0.011, -0.102], [0.011, -0.082]], 6, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.5 });
  });

  // Hanging lantern on the front hoop with iron hook, frame bars, cap and warm glowing glass.
  k.group({ x: 0.04, y: 0.475, z: 0.145 }, () => {
    k.add(lathe([[0.004, 0.02], [0.004, 0.05]], 6), DARK_STEEL);
    k.add(lathe([[0.02, 0.012], [0.005, 0.028]], 8, { ends: [0, 0] }), DARK_STEEL, { shine: 0.5 });
    k.add(lathe([[0.021, -0.03], [0.021, -0.022]], 8, { ends: [0, 0] }), DARK_STEEL, { shine: 0.5 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      k.add(shape.box(0.003, 0.036, 0.003), DARK_STEEL, { x: Math.cos(a) * 0.017, y: -0.005, z: Math.sin(a) * 0.017 });
    }
    k.add(lathe([[0.013, -0.022], [0.0155, -0.005], [0.013, 0.012]], 8, { ends: ["open", "open"] }), 0xffd98a, { glow: true });
  });

  // Wagon pole / tongue reaching forward to the ox yoke with iron coupling ring.
  k.add(sweep([{ at: [0, 0.105, 0.03], w: 0.013 }, { at: [0, 0.2, 0.3], w: 0.011 }], { sides: 7, ends: ["open", 0.005] }), WOOD);
  k.add(new TorusGeometry(0.012, 0.003, 4, 10), DARK_STEEL, { y: 0.205, z: 0.305, rx: Math.PI / 2, shine: 0.5 });
  void halfLen;
}

/** Sculpted draught ox with muscled torso, dewlap, cloven hooves, horned head, wooden yoke and banner blanket. */
function fineOx(k: Kit, banner: number): void {
  k.part("ox", [0, 0.2, 0.34], () => {
    // Muscular ox torso with shoulder hump, deep brisket and piebald patches.
    const bodyRings = smooth(
      [
        { at: [0, 0.232, 0.165], w: 0.032, h: 0.034 },
        { at: [0, 0.23, 0.194], w: 0.068, h: 0.072 },
        { at: [0, 0.222, 0.245], w: 0.075, h: 0.076 },
        { at: [0, 0.216, 0.305], w: 0.074, h: 0.074 },
        { at: [0, 0.228, 0.365], w: 0.073, h: 0.086 },
        { at: [0, 0.248, 0.412], w: 0.052, h: 0.066 },
      ],
      11,
    );
    k.add(sweep(bodyRings, { sides: 14, ends: [0.012, 0.02] }), (x, y, z, n) => {
      if (y < 0.174 || Math.sin(x * 60 + 1) * Math.sin(z * 34) > 0.62) return OX_PALE;
      return hide(shade(OX, 0.86), OX, OX_PALE, 0.1)(x, y, z, n);
    });

    // Soft sculpted hanging dewlap beneath the brisket and throat.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.215, 0.36], w: 0.012, h: 0.014 },
            { at: [0, 0.168, 0.388], w: 0.013, h: 0.026 },
            { at: [0, 0.185, 0.422], w: 0.011, h: 0.022 },
            { at: [0, 0.232, 0.448], w: 0.009, h: 0.014 },
          ],
          7,
        ),
        { sides: 8, ends: ["open", 0.004] },
      ),
      shade(OX, 0.9),
    );

    // Braided tail with dark tip tuft.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.26, 0.165], w: 0.01 },
            { at: [0, 0.235, 0.14], w: 0.0085 },
            { at: [0, 0.135, 0.141], w: 0.007 },
            { at: [0, 0.1, 0.142], w: 0.017 },
            { at: [0, 0.072, 0.142], w: 0.003 },
          ],
          8,
        ),
        { sides: 8, ends: ["open", 0.003] },
      ),
      (_x, y) => (y < 0.12 ? shade(OX, 0.68) : shade(OX, 0.82)),
      { crisp: true },
    );

    // Four articulated ox legs (`oxLegL`, `oxLegR`, `oxLegBL`, `oxLegBR` with exact pivots).
    const leg = (name: "oxLegL" | "oxLegR" | "oxLegBL" | "oxLegBR", s: 1 | -1, z: number, step: number): void =>
      void k.part(name, [s * 0.04, 0.2, z], () => {
        const legRings = smooth(
          [
            { at: [s * 0.038, 0.215, z], w: 0.03, h: 0.042 },
            { at: [s * 0.043, 0.158, z + step * 0.2], w: 0.027, h: 0.032 },
            { at: [s * 0.043, 0.104, z + step * 0.4], w: 0.0205, h: 0.0225 },
            { at: [s * 0.043, 0.06, z + step * 0.7], w: 0.0165, h: 0.0175 },
            { at: [s * 0.043, 0.028, z + step], w: 0.02, h: 0.021 },
          ],
          8,
        );
        k.add(sweep(legRings, { sides: 9, ends: ["open", "open"] }), (_x, y) => (y < 0.08 ? OX_PALE : OX), { crisp: true });
        // Cloven bovine hooves (paired left/right toes).
        for (const toe of [-0.01, 0.01]) {
          k.add(
            sweep(
              [
                { at: [s * 0.043 + toe, 0, z + step + 0.006], w: 0.013, h: 0.021 },
                { at: [s * 0.043 + toe * 0.8, 0.032, z + step + 0.003], w: 0.0105, h: 0.015 },
              ],
              { sides: 6, ends: ["open", "open"] },
            ),
            HOOF_DARK,
          );
        }
      });
    leg("oxLegL", 1, 0.365, 0.016);
    leg("oxLegR", -1, 0.365, -0.014);
    leg("oxLegBL", 1, 0.215, -0.018);
    leg("oxLegBR", -1, 0.215, 0.012);

    // Sculpted ox head (`oxHead` with exact pivot `[0, 0.262, 0.4]`).
    k.part("oxHead", [0, 0.262, 0.4], () => {
      k.soft(
        (_x, _y, z) => (z - 0.385) / 0.05,
        () =>
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, 0.246, 0.38], w: 0.048, h: 0.062 },
                  { at: [0, 0.26, 0.422], w: 0.042, h: 0.052 },
                  { at: [0, 0.27, 0.455], w: 0.036, h: 0.043 },
                ],
                6,
              ),
              { sides: 10, ends: ["open", "open"] },
            ),
            OX,
          ),
      );
      k.group({ y: 0.285, z: 0.465, rx: 0.55 }, () => {
        // Sculpted skull, brow, tapering bridge and broad pink-tan muzzle.
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.006, -0.03], w: 0.036, h: 0.034 },
                { at: [0, 0.001, 0.012], w: 0.044, h: 0.043 },
                { at: [0, -0.005, 0.062], w: 0.029, h: 0.031 },
                { at: [0, -0.008, 0.088], w: 0.032, h: 0.029 },
              ],
              8,
            ),
            { sides: 12, ends: [0.008, 0.01] },
          ),
          (_x, _y, z) => (z > 0.07 ? 0xe3c4a8 : OX),
          { crisp: true },
        );
        // Shaggy curly hair locks on the forehead poll between the horns.
        for (const [hx, hz, l] of [
          [0, -0.01, 0.032],
          [-0.014, -0.012, 0.028],
          [0.014, -0.012, 0.028],
          [0, 0.005, 0.026],
        ] as const) {
          lock(
            k,
            { at: [hx, 0.038, hz], out: [0, 0.9, 0.4] },
            { long: l, w: 0.011, flow: [hx * 0.4, 0.1, 1], lift: 0.22, colour: shade(OX, 0.84), tip: OX_PALE },
          );
        }
        // Leather halter strap round the muzzle, cheek straps and brass nose ring.
        k.add(lathe([[1, -0.005], [1, 0.005]], 10, { ends: ["open", "open"] }), DARK_LEATHER, {
          y: -0.006,
          z: 0.058,
          rx: Math.PI / 2,
          s: [0.032, 1, 0.033],
        });
        k.add(new TorusGeometry(0.011, 0.0025, 4, 8), GOLD, { y: -0.015, z: 0.098, shine: 0.75 });
        both((s) => {
          k.add(
            sweep(
              [
                { at: [s * 0.038, 0.012, -0.012], w: 0.0038, h: 0.003 },
                { at: [s * 0.034, 0.002, 0.058], w: 0.0038, h: 0.003 },
              ],
              { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
            ),
            DARK_LEATHER,
          );
          // Curved, ringed horns with dark keratin tips.
          k.add(
            sweep(
              smooth(
                [
                  { at: [s * 0.024, 0.026, -0.016], w: 0.0145 },
                  { at: [s * 0.055, 0.034, -0.015], w: 0.013 },
                  { at: [s * 0.082, 0.052, -0.007], w: 0.0095 },
                  { at: [s * 0.096, 0.082, 0.006], w: 0.0025 },
                ],
                8,
              ),
              { sides: 8, ends: ["open", 0.003], side: [0, 0, 1] },
            ),
            (x) => (Math.abs(x) > 0.082 ? HOOF_DARK : OX_HORN),
            { crisp: true },
          );
          // Cupped bovine ears.
          k.add(
            plate(
              [
                [0, -0.01],
                [0.03, -0.015],
                [0.044, 0],
                [0.028, 0.011],
                [0, 0.009],
              ].map(([x, y]) => [s * x!, y!] as [number, number])[s > 0 ? "slice" : "reverse"](),
              0.008,
              0.002,
            ),
            shade(OX, 0.88),
            { x: s * 0.036, y: 0.006, z: -0.014, rz: -s * 0.35 },
          );
          // Glossy eye with glint & nostrils.
          k.add(new SphereGeometry(0.0095, 7, 5), 0x1c1412, { x: s * 0.039, y: 0.013, z: 0.018 });
          k.add(shape.gem(0.0032), 0xf6f0e6, { x: s * 0.042, y: 0.016, z: 0.021 });
          k.add(shape.rock(0.0072), 0x6a4a3a, { x: s * 0.013, y: -0.002, z: 0.097 });
        });
      });
    });

    // Carved wooden yoke over the neck, leather collar pads, ox-bow loop, brass bell, iron pole ring and traces.
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.09, 0.262, 0.385], w: 0.012 },
            { at: [-0.046, 0.304, 0.385], w: 0.018 },
            { at: [0, 0.312, 0.385], w: 0.02 },
            { at: [0.046, 0.304, 0.385], w: 0.018 },
            { at: [0.09, 0.262, 0.385], w: 0.012 },
          ],
          8,
        ),
        { sides: 8, ends: [0.006, 0.006], side: [0, 0, 1] },
      ),
      0x9a6536,
    );
    // Padded leather collar cushion and brass bell hanging beneath the ox-bow.
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.052, 0.302, 0.385], w: 0.0085 },
            { at: [-0.056, 0.215, 0.395], w: 0.0085 },
            { at: [0, 0.175, 0.402], w: 0.0085 },
            { at: [0.056, 0.215, 0.395], w: 0.0085 },
            { at: [0.052, 0.302, 0.385], w: 0.0085 },
          ],
          8,
        ),
        { sides: 6, ends: ["open", "open"], side: [0, 0, 1] },
      ),
      DARK_LEATHER,
    );
    k.add(lathe([[0.011, -0.016], [0.008, -0.002], [0.004, 0.004]], 8, { ends: ["open", 0.002] }), GOLD, {
      y: 0.165,
      z: 0.404,
      shine: 0.75,
    });
    k.add(new TorusGeometry(0.014, 0.0035, 4, 8), DARK_STEEL, { y: 0.295, z: 0.385, shine: 0.55 });

    // Owner's banner blanket with gold border & pleat folds over the ox's back.
    const over = (z: number): V3[] =>
      [-1.75, -1.3, -0.85, -0.4, 0, 0.4, 0.85, 1.3, 1.75].map((a) => [Math.sin(a) * 0.077, 0.221 + Math.cos(a) * 0.081, z]);
    k.add(
      sheet([over(0.222), over(0.238), over(0.275), over(0.315), over(0.332)].map((row) => row.reverse()), 0.003),
      (_x, _y, z) => (z < 0.237 || z > 0.316 ? GOLD : banner),
      { crisp: true },
    );
    // Leather traces running back to the wagon.
    both((s) =>
      k.add(
        sweep(
          [
            { at: [s * 0.076, 0.252, 0.385], w: 0.0055, h: 0.0035 },
            { at: [s * 0.082, 0.2, 0.25], w: 0.0055, h: 0.0035 },
            { at: [s * 0.082, 0.16, 0.08], w: 0.0055, h: 0.0035 },
          ],
          { sides: 4, ends: ["open", "open"], side: [1, 0, 0] },
        ),
        DARK_LEATHER,
      ),
    );
  });
}

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(WALKER.gait);
  settlers(k, HUMAN, banner);
  return k.build();
};

/** The wagon, the ox and a walker of `race`. */
export function fineSettlers(k: Kit, race: Race, banner: number): void {
  k.group({ x: 0.1 }, () => {
    fineWagon(k, banner);
    fineOx(k, banner);
  });
  k.group({ x: -0.28, z: 0.3, s: WALKS_AT }, () => k.part("rider", [0, 0, 0], () => soldier(k, race, { ...FINE_WALKER, ...race.own?.settlers }, banner)));
}

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(FINE_WALKER.gait);
  fineSettlers(k, highMenFine(4), banner);
  return k.build();
};
