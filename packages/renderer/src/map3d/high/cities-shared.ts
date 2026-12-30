// Shared high-detail architectural builders for city models (docs/art/high-detail.md).
import { CircleGeometry, TorusGeometry } from "three";
import type { Kit, Paint, Placed } from "../kit";
import { shape } from "../kit";
import { lathe, sheet, smooth, sweep, type V3 } from "../shapes";
import {
  around,
  blend,
  block,
  crystal,
  drum,
  faces,
  gable,
  gardenTree,
  GOLD,
  ground,
  HALF,
  leafage,
  LIGHT,
  outward,
  panel,
  pitched,
  rnd,
  shade,
  spire,
  STONE,
  TAU,
  tiles,
  way,
  WOOD,
} from "../places/parts";

export const THATCH = 0xd8b46a;
export const COBBLE = 0xbcb2a0;
export const PLASTER = 0xf4ebd6;
export const IRON = 0x5c636c;

/** A horizontal moulding or cornice ring around a rectangular building at height `y` (no underside). */
export function corniceBox(k: Kit, w: number, h: number, d: number, colour: Paint, at: Placed = {}): void {
  k.add(block(w, h, d), colour, at);
}

/** A waving high-detail flag with smoothly curved folds and a gilded spearhead finial. */
export function flagHi(k: Kit, banner: number, h: number, at: Placed = {}, w = 0.16): void {
  k.group(at, () => {
    k.add(drum(0.01, 0.007, h, 5, true), WOOD);
    k.add(lathe([[0.014, 0], [0.014, 0.012]], 5, { ends: ["open", "open"] }), GOLD, { y: h - w * 0.65, shine: 0.5 });
    const cols = [0, 0.25, 0.5, 0.75, 1];
    const row = (y: number, drop: number): V3[] =>
      cols.map((t) => [
        0.006 + t * w,
        y - t * w * drop + Math.sin(t * 5.8) * w * 0.032,
        Math.sin(t * 5.8) * w * 0.13,
      ]);
    const rowsTop = [row(h, 0.1), row(h - w * 0.31, 0.12), row(h - w * 0.62, 0.14)];
    const paintFront: Paint = (x) => shade(banner, 1.05 - Math.max(0, Math.sin(((x - 0.006) / w) * 5.8 + 0.6)) * 0.25);
    const paintBack: Paint = (x) => shade(banner, 0.85 + Math.max(0, Math.sin(((x - 0.006) / w) * 5.8 + 0.6)) * 0.2);
    k.add(sheet(rowsTop, 0), paintFront, { glow: true });
    k.add(sheet(rowsTop.map((r) => [...r].reverse()), 0), paintBack, { glow: true });
    k.add(crystal(0.013, 0.034, 4, 0.6), GOLD, { y: h - 0.004, shine: 0.6 });
  });
}

/** A recessed glowing window with sill, frame, and central mullion facing +z (6 triangles). */
export function framedWindow(k: Kit, w: number, h: number, frameColour: number, at: Placed = {}, glass = LIGHT): void {
  k.group(at, () => {
    k.add(panel(w + 0.007, h + 0.007), shade(frameColour, 0.92), { y: -0.0035, z: 0.0008 });
    k.add(panel(w, h), glass, { z: 0.0015, glow: true });
    k.add(panel(0.0024, h), frameColour, { z: 0.0021 });
  });
}

/** A pointed Gothic lancet window with recessed stone arch frame and tracery mullion facing +z (11 triangles). */
export function gothicWindow(k: Kit, w: number, h: number, stone: number, at: Placed = {}, glass = LIGHT): void {
  k.group(at, () => {
    const hw = w / 2;
    const spring = h * 0.68;
    const fw = hw + 0.0045;
    k.add(
      faces([[[-fw, -0.004, 0], [fw, -0.004, 0], [fw, spring + 0.002, 0], [0, h + 0.006, 0], [-fw, spring + 0.002, 0]]]),
      shade(stone, 0.88),
      { z: 0.0009 },
    );
    k.add(
      faces([[[-hw, 0, 0], [hw, 0, 0], [hw, spring, 0], [0, h, 0], [-hw, spring, 0]]]),
      glass,
      { z: 0.0016, glow: true },
    );
    k.add(panel(0.003, h * 0.86), shade(stone, 0.86), { z: 0.0022 });
  });
}

/** A gabled roof dormer projecting along +z on a pitched roof (18 triangles). */
function dormer(k: Kit, roof: number, wall: number, at: Placed): void {
  k.group(at, () => {
    k.add(block(0.024, 0.022, 0.026), wall);
    k.add(gable(0.032, 0.017, 0.032), (_x, y) => (y > 0.008 ? shade(roof, 1.08) : shade(roof, 0.88)), { y: 0.021, ry: HALF });
    k.add(panel(0.013, 0.014), LIGHT, { y: 0.004, z: 0.0135, glow: true });
  });
}

export interface HiHouseLook {
  w?: number;
  d?: number;
  h?: number;
  roof: number;
  wall?: number;
  rise?: number;
  chimney?: boolean;
  floors?: number;
  hidden?: boolean;
  timber?: number;
  dormer?: boolean;
  jetty?: boolean;
  compact?: boolean;
  seed?: number;
}

/** A high-detail medieval townhouse/cottage with stone plinth, timber framing, multi-course roof, ridge, and dormers. */
export function cottageHi(
  k: Kit,
  at: Placed,
  {
    w = 0.14,
    d = 0.105,
    h = 0.075,
    roof,
    wall = PLASTER,
    rise = 0.075,
    chimney = false,
    floors = 1,
    hidden = false,
    timber = 0x7d5531,
    dormer: hasDormer = false,
    jetty = false,
    compact = false,
    seed = 1,
  }: HiHouseLook,
): void {
  k.group(at, () => {
    const upperSplit = !compact && jetty && floors >= 2 ? h * 0.44 : 0;
    const lowerW = upperSplit > 0 ? w * 0.92 : w;
    const lowerD = upperSplit > 0 ? d * 0.92 : d;
    // Stone plinth at ground level when visible.
    if (!hidden) k.add(block(lowerW + 0.008, 0.015, lowerD + 0.008), 0xa49c8e);

    if (upperSplit > 0) {
      k.add(block(lowerW, upperSplit, lowerD), shade(wall, 0.92));
      k.add(block(w, h - upperSplit, d), (_x, y) => (y > (h - upperSplit) * 0.5 ? shade(wall, 1.05) : shade(wall, 0.96)), { y: upperSplit });
    } else {
      k.add(block(w, h, d), (_x, y) => (y > h * 0.5 ? shade(wall, 1.04) : shade(wall, 0.91)));
    }

    // Multi-course tiled pitched roof with bargeboards, gable walls, and ridge cap.
    const rows = compact ? 2 : 3;
    const high = rise * 1.12;
    const wide = d * 1.44;
    const rw = w * 1.22;
    k.group({ y: h - rise * 0.12 }, () => {
      k.add(pitched(rw, high, wide, rows, true, 0.013), tiles(roof, high, rows, shade(timber, 1.25)), { crisp: true });
      // Ridge beam & decorative ridge cap.
      k.add(gable(rw * 1.03, 0.012, 0.022), shade(roof, 0.78), { y: high - 0.004 });
      if (hasDormer) dormer(k, roof, wall, { x: (seed % 2 ? 1 : -1) * w * 0.16, y: high * 0.34, z: wide * 0.25 });
    });

    // Gable infill triangles and timber framing on walls.
    k.add(
      faces([1, -1].map((e): V3[] => {
        const f: V3[] = [[(e * w) / 2, h, d / 2], [(e * w) / 2, h, -d / 2], [(e * w) / 2, h + rise * 0.84, 0]];
        return e > 0 ? f : f.reverse();
      })),
      wall,
    );

    const postH = upperSplit > 0 ? h - upperSplit : h;
    const postY = upperSplit > 0 ? upperSplit : 0;
    for (const e of [1, -1]) {
      if (!compact || e > 0) {
        for (const x of [-0.47, 0.47]) k.add(panel(0.01, postH), timber, { x: x * w, y: postY, z: e * (d / 2 + 0.0012), ry: e > 0 ? 0 : Math.PI });
        k.add(panel(w, 0.008), timber, { y: h - 0.006, z: e * (d / 2 + 0.0012), ry: e > 0 ? 0 : Math.PI });
      }
      k.add(panel(d, 0.009), timber, { x: e * (w / 2 + 0.0012), y: h - 0.006, ry: e * HALF });
      k.add(panel(0.009, rise * 0.74), timber, { x: e * (w / 2 + 0.0012), y: h, ry: e * HALF });
      for (const s of [-1, 1]) {
        k.add(panel(0.007, rise * 0.5), timber, { x: e * (w / 2 + 0.0012), y: h + rise * 0.05, z: s * d * 0.16, ry: e * HALF, rz: e * s * 0.46 });
      }
      if (!compact) for (const z of [-0.46, 0.46]) k.add(panel(0.01, postH), timber, { x: e * (w / 2 + 0.0012), y: postY, z: z * d, ry: e * HALF });
    }

    // Chimney with corbelled stone cap & pot.
    if (chimney) {
      const [cx, cy, cz] = [w * 0.28, h + rise * 0.48, -d * 0.16];
      k.add(block(0.024, 0.06, 0.024), 0xb09b8a, { x: cx, y: cy, z: cz });
      k.add(block(0.032, 0.01, 0.032), 0xcbc0b0, { x: cx, y: cy + 0.056, z: cz });
      if (!compact) k.add(drum(0.007, 0.006, 0.016, 4, true), 0xa85b42, { x: cx, y: cy + 0.066, z: cz });
    }

    // Front door & step (when not hidden behind walls/houses).
    if (!hidden) {
      k.add(panel(0.028, 0.048), 0x5c3a1e, { z: lowerD / 2 + 0.0018 });
      k.add(panel(0.036, 0.012), 0xb5ac9e, { y: 0.001, z: lowerD / 2 + 0.002, rx: -HALF });
    }

    // Framed glowing windows across floors.
    for (let f = hidden ? 1 : 0; f < floors; f++) {
      const y = 0.028 + f * 0.042;
      const onUpper = f > 0 && upperSplit > 0;
      const wz = (onUpper || upperSplit === 0 ? d : lowerD) / 2 + 0.0005;
      const ww = onUpper || upperSplit === 0 ? w : lowerW;
      const xs = compact ? [-0.26, 0.26] : f === 0 ? [-0.32, 0.32] : [-0.3, 0, 0.3];
      for (const x of xs) {
        framedWindow(k, 0.019, 0.022, timber, { x: x * ww, y, z: wz });
      }
      if (f > 0 && !onUpper && !compact) k.add(panel(w, 0.007), timber, { y: f * 0.042 + 0.014, z: d / 2 + 0.0012 });
    }
    // Side & rear upper windows.
    if (!compact) framedWindow(k, 0.018, 0.022, timber, { x: w * 0.2, y: h - 0.044, z: -d / 2 - 0.0005, ry: Math.PI });
    for (const e of [1, -1]) framedWindow(k, 0.018, 0.022, timber, { x: (e * w) / 2 + e * 0.0005, y: h - 0.044, ry: e * HALF });
  });
}

/** A circle of varied medieval houses; three out of four roofs keep the owner's colour. */
export function quarterHi(
  k: Kit,
  n: number,
  r: number,
  from: number,
  size: number,
  h: number,
  roof: number,
  seed: number,
  look: Partial<HiHouseLook> = {},
  skip: (a: number) => boolean = () => false,
): void {
  around(
    n,
    1,
    (x, z, a, i) => {
      if (skip(Math.atan2(z, x))) return;
      const t = (j: number): number => rnd(i, seed + j);
      const aside = i % 3 === 1;
      const [q, s] = [r * (0.95 + t(0) * 0.08), size * (0.9 + t(1) * 0.2)];
      const top = i % 4 === 2 ? [0xb0654a, THATCH, 0x8d8a92][i % 3]! : shade(roof, 0.86 + t(2) * 0.3);
      const high = h * [1, 0.78, 1.22, 0.9][(i * 3 + seed) % 4]!;
      const floors = 1 + Math.floor((high - 0.053) / 0.042);
      const compact = look.compact ?? false;
      cottageHi(
        k,
        { x: x * q, z: z * q, ry: outward(a) + (t(3) - 0.5) * 0.4 + (aside ? HALF : 0) },
        {
          w: (aside ? 0.118 : 0.142) * s,
          d: (aside ? 0.105 : 0.115) * s,
          h: high,
          rise: (aside ? 0.105 : 0.085) * s,
          roof: top,
          wall: [PLASTER, 0xe6d2aa, 0xf0dcc4, 0xe3e0d6][(i + seed) % 4]!,
          chimney: compact ? i % 3 === 0 : i % 2 === 0,
          floors,
          dormer: (compact ? i % 4 === 0 : i % 3 === 0) && !aside,
          jetty: floors >= 2 && i % 2 === 0,
          seed: seed + i,
          ...look,
        },
      );
    },
    from,
  );
}

/** A high-detail cylindrical watchtower with battered plinth, stone string courses, corbelled gallery, and flared roof. */
export function towerHi(
  k: Kit,
  x: number,
  z: number,
  r: number,
  h: number,
  roof: number,
  { wall = STONE, sides = 12, peak = 2.4, y = 0, corbels = 8, dormers = 2 }: { wall?: number; sides?: number; peak?: number; y?: number; corbels?: number; dormers?: number } = {},
): void {
  k.group({ x, y, z }, () => {
    k.add(
      lathe(
        [
          [r * 1.22, 0],
          [r * 1.04, h * 0.16],
          [r * 0.96, h * 0.56],
          [r * 0.93, h * 0.82],
          [r * 1.22, h * 0.88],
          [r * 1.24, h],
        ],
        sides,
        { ends: ["open", "open"] },
      ),
      (_x, py) => (py > h * 0.86 ? shade(wall, 1.12) : blend(shade(wall, 0.82), wall, py / h)),
    );
    around(corbels, r * 1.02, (cx, cz, a) => {
      k.add(block(r * 0.24, h * 0.065, r * 0.26), shade(wall, 0.84), { x: cx, y: h * 0.81, z: cz, ry: outward(a) });
    });
    const up = r * peak;
    k.add(
      lathe([[r * 1.48, 0], [r * 0.96, up * 0.32], [r * 0.48, up * 0.72]], sides, { ends: ["open", up * 0.3] }),
      (_x, py) => blend(shade(roof, 0.82), shade(roof, 1.22), py / up),
      { y: h - 0.002 },
    );
    // Small lucarne dormers on the conical spire roof.
    for (const a of [0.35, 2.45].slice(0, dormers)) {
      k.group({ ry: a }, () => dormer(k, roof, wall, { y: h + up * 0.14, z: r * 1.05, s: 0.75 }));
    }
    k.add(crystal(r * 0.16, r * 0.45, 4, 0.6), GOLD, { y: h + up * 0.96, shine: 0.6 });
    for (const [wy, ryOff] of [[h * 0.66, 0], [h * 0.38, 1.1]] as const) {
      for (const a of [0, 2.2]) {
        k.group({ ry: a + ryOff }, () => {
          framedWindow(k, r * 0.38, r * 0.66, shade(wall, 0.86), { y: wy, z: r * 0.96 });
        });
      }
    }
  });
}

/** A battlement row: bevelled stone merlons along a wall of length `w`. */
export function teethHi(k: Kit, w: number, y: number, z: number, n: number, colour: number, size = 0.022): void {
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * w;
    k.add(block(size, size, size * 1.1), colour, { x, y, z });
    k.add(gable(size * 1.14, size * 0.35, size * 1.22), shade(colour, 1.08), { x, y: y + size, z });
  }
}

/** A high-detail lush tree for town courtyards and fortress foothills. */
export function gardenTreeHi(k: Kit, x: number, z: number, h: number, green = 0x5f9c40): void {
  const r = h * 0.34;
  k.group({ x, z, ry: x * 40 }, () => {
    k.add(sweep([{ at: [0, -0.02, 0], w: 0.013 }, { at: [0.002, h * 0.16, 0], w: 0.009 }, { at: [0, h * 0.48, 0], w: 0.006 }], { sides: 5, ends: ["open", "open"] }), WOOD);
    for (const [cx, cy, cz, cr, s] of [
      [0, h * 0.66, 0, r, 1],
      [r * 0.52, h * 0.56, r * 0.3, r * 0.72, 2],
      [-r * 0.48, h * 0.58, -r * 0.25, r * 0.68, 3],
    ] as const) {
      k.add(
        leafage(cr, 7, 3, 12 + s, 0.18),
        (_px, py) => blend(shade(green, 0.7), shade(green, 1.32), (cy + py - h * 0.35) / (h * 0.6)),
        { x: cx, y: cy, z: cz, ry: s * 1.4, s: [1.04, 0.94, 1.04] },
      );
    }
  });
}

/** A high-detail pointed steeple with corner spirelets, course banding, and a golden finial. */
export function steepleHi(k: Kit, x: number, y: number, z: number, r: number, h: number, roof: number, wall = 0xf2ead6): void {
  k.group({ x, y, z }, () => {
    // Base flared skirt + crisp pyramid spire with horizontal slate/tile bands.
    k.add(
      lathe([[r * 1.12, 0], [r * 0.88, h * 0.18], [r * 0.52, h * 0.48], [r * 0.22, h * 0.76]], 4, { ends: ["open", h * 0.26], turn: Math.PI / 4 }),
      (_x, py) => {
        const band = Math.floor((py / h) * 8) % 2 ? 0.94 : 1.06;
        return shade(blend(shade(roof, 0.9), shade(roof, 1.24), py / h), band);
      },
      { facet: true },
    );
    // 4 corner stone pinnacles.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        k.add(spire(r * 0.14, h * 0.26, 4), wall, { x: sx * r * 0.64, z: sz * r * 0.64, ry: Math.PI / 4 });
      }
    }
    k.add(crystal(r * 0.12, h * 0.18, 4, 0.6), GOLD, { y: h * 0.96, shine: 0.6 });
  });
}

/** An eight-sided ring of fortified city walls with battlements, corner towers, and a grand front gatehouse. */
export function wallsHi(k: Kit, r: number, roof: number, banner: number): void {
  const n = 8;
  around(
    n,
    r,
    (x, z, a, i) => {
      // 10-sided stone bastion tower with battered base, corbelled gallery, arrow slits, and flared roof.
      k.group({ x, z }, () => {
        k.add(
          lathe(
            [
              [0.056, -0.08],
              [0.045, 0.08],
              [0.042, 0.155],
              [0.055, 0.168],
              [0.056, 0.195],
            ],
            10,
            { ends: ["open", 0] },
          ),
          (_x, y) => (y > 0.16 ? 0xe8e2d4 : blend(0x9b9487, 0xd4cec2, y / 0.14)),
        );
        around(6, 0.047, (cx, cz, ca) => {
          k.add(block(0.011, 0.018, 0.013), 0xb8b0a0, { x: cx, y: 0.148, z: cz, ry: outward(ca) });
        });
        for (const ry of [outward(a) - 0.5, outward(a) + 0.5]) {
          k.group({ ry }, () => {
            k.add(panel(0.011, 0.042), 0xdad3c3, { y: 0.092, z: 0.0435 });
            k.add(panel(0.005, 0.034), 0x2c2622, { y: 0.096, z: 0.0442 });
          });
        }
        k.add(
          lathe([[0.068, 0], [0.048, 0.028], [0.026, 0.06]], 10, { ends: ["open", 0.036] }),
          (_x, y) => blend(shade(roof, 0.85), shade(roof, 1.24), y / 0.095),
          { y: 0.193 },
        );
        k.add(crystal(0.008, 0.022, 4, 0.6), GOLD, { y: 0.285, shine: 0.6 });
      });

      // Curtain wall segment between this tower and the next.
      const b = a + TAU / (n * 2);
      const far = r * Math.cos(TAU / (n * 2));
      k.group({ x: Math.cos(b) * far, y: -0.08, z: Math.sin(b) * far, ry: outward(b) }, () => {
        const segLen = r * 0.77;
        k.add(block(segLen, 0.08, 0.046), 0x8e877a);
        k.add(block(segLen, 0.195, 0.036), (_x, y) => (y > 0.11 ? 0xd5cfbf : 0x9e978a));
        k.add(block(segLen * 0.94, 0.014, 0.046), 0xe4ded0, { y: 0.19 });
        teethHi(k, segLen * 0.78, 0.204, 0.01, 4, 0xe8e2d4, 0.022);
        if (i !== n / 4) {
          for (const cx of [-0.075, 0, 0.075]) {
            k.add(block(0.012, 0.018, 0.012), 0xb8b0a0, { x: cx, y: 0.172, z: 0.02 });
          }
          for (const [bx, by, bw] of [[-0.06, 0.12, 0.038], [0.055, 0.135, 0.036]] as const) {
            k.add(block(bw, 0.018, 0.005), 0xc7c0b2, { x: bx, y: by, z: 0.019 });
          }
          return;
        }
        // Front gatehouse: stepped buttresses, portcullis/studded oak doors, arch stones, and glowing banner crest.
        k.add(block(0.156, 0.272, 0.078), (_x, y) => (y > 0.11 ? 0xe0dad0 : 0xa39c8f));
        k.add(block(0.168, 0.015, 0.088), 0xeae4d6, { y: 0.264 });
        teethHi(k, 0.152, 0.279, 0.024, 4, 0xece6d8, 0.024);
        for (const s of [-1, 1]) {
          k.add(block(0.024, 0.24, 0.016), 0xc5beb0, { x: s * 0.062, z: 0.039 });
          k.add(shape.gem(0.008), LIGHT, { x: s * 0.048, y: 0.17, z: 0.044, glow: true });
        }
        k.add(
          faces([[[-0.046, 0.08, 0], [0.046, 0.08, 0], [0.046, 0.168, 0], [0.026, 0.205, 0], [-0.026, 0.205, 0], [-0.046, 0.168, 0]]]),
          0xcfc8b8,
          { z: 0.0395 },
        );
        k.add(
          faces([[[-0.037, 0.08, 0], [0.037, 0.08, 0], [0.037, 0.162, 0], [0.02, 0.195, 0], [-0.02, 0.195, 0], [-0.037, 0.162, 0]]]),
          0x5b3a22,
          { z: 0.0405 },
        );
        k.add(panel(0.0035, 0.112), 0x2c1c12, { y: 0.08, z: 0.0412 });
        k.add(panel(0.072, 0.008), IRON, { y: 0.12, z: 0.0412 });
        k.add(
          faces([[[-0.025, 0.016, 0], [0, 0, 0], [0.025, 0.016, 0], [0.025, 0.056, 0], [-0.025, 0.056, 0]]]),
          banner,
          { y: 0.205, z: 0.0415, glow: true },
        );
      });
    },
    HALF - (TAU * 2.5) / n,
  );
}

/** Shared high-detail Cathedral + Terrace + Street Plaza for the `city` tier (both open and walled). */
export function buildHighCity(k: Kit, banner: number, roof: number, hidden: boolean): void {
  const compact = hidden;
  ground(k, 0.49, COBBLE, { sides: compact ? 24 : 36, seed: 38, wild: 0.008 });
  k.group({ y: 0.028 }, () => {
    // Grand paved avenue with kerb stones & flagstone slabs leading to cathedral steps.
    way(k, [[0, 0.48], [0.008, 0.34], [0, 0.2]], 0.112, 0xd6cab2);
    for (let i = 0; i < (compact ? 3 : 5); i++) {
      const z = 0.235 + i * (compact ? 0.075 : 0.048);
      k.add(block(0.076, 0.007, 0.036), i % 2 ? 0xdfd4be : 0xd0c4ac, { x: (i % 2 ? 0.004 : -0.004), y: 0.005, z });
    }
    // Glowing avenue street lanterns.
    for (const s of [-1, 1]) {
      for (const z of compact ? [0.25] : [0.25, 0.36]) {
        k.group({ x: s * 0.068, z }, () => {
          k.add(drum(0.006, 0.004, 0.058, 5, true), IRON);
          k.add(shape.gem(0.009), LIGHT, { y: 0.062, glow: true });
          k.add(spire(0.011, 0.012, 4), IRON, { y: 0.068, ry: Math.PI / 4 });
        });
      }
    }

    quarterHi(k, 16, 0.415, HALF, 0.94, 0.115, roof, 42, { hidden, compact }, (a) => Math.abs(a - HALF) < 0.25);
    quarterHi(k, 10, 0.285, HALF + 0.3, 0.92, 0.165, roof, 47, { hidden: true, compact }, (a) => Math.abs(a - HALF) < 0.3);

    // Cathedral stepped stone terrace + grand front stair flight.
    k.add(block(0.326, 0.022, 0.366), 0xb8af9c, { z: -0.03 });
    k.add(block(0.314, 0.036, 0.354), 0xd4cbb8, { y: 0.022, z: -0.03 });
    k.add(block(0.33, 0.01, 0.37), 0xe6decb, { y: 0.054, z: -0.03 });
    // Front stairs from plaza (z = 0.205) up to terrace (z = 0.15).
    for (let i = 0; i < 4; i++) {
      k.add(block(0.11 - i * 0.006, 0.014 * (i + 1), 0.018), i % 2 ? 0xe0d8c6 : 0xcfc7b4, { z: 0.198 - i * 0.014 });
    }
    for (const s of [-1, 1]) k.add(block(0.016, 0.058, 0.064), 0xd8d0be, { x: s * 0.062, z: 0.175 });

    // Cathedral body on its terrace (same scale & placement as ordinary `city`).
    const white: Paint = (_x, y) => blend(0xdfd5c0, 0xfcf6e8, y / 0.16);
    const drumSides = compact ? 12 : 16;
    k.group({ y: 0.06, z: -0.03, s: [1.08, 1.3, 1.04] }, () => {
      // Nave walls, plinth, eaves cornice, and multi-course roof with gable coping & ridge.
      k.add(block(0.158, 0.024, 0.308), 0xcac0ac);
      k.add(block(0.15, 0.24, 0.3), white);
      k.add(block(0.158, 0.012, 0.306), 0xebe3d0, { y: 0.23 });
      k.group({ y: 0.235, ry: HALF }, () => {
        k.add(pitched(0.322, 0.12, 0.194, compact ? 3 : 4, false, 0.012), tiles(roof, 0.12, compact ? 3 : 4, 0xf2ead8), { crisp: true });
        k.add(gable(0.33, 0.014, 0.022), shade(roof, 0.8), { y: 0.116 });
      });
      // Rear apse gable + triple lancet window + rear buttresses so the back view shines.
      k.add(faces([[[-0.075, 0.24, -0.15], [0.075, 0.24, -0.15], [0, 0.352, -0.15]]]), 0xefe7d4);
      gothicWindow(k, 0.034, 0.115, 0xdfd6c2, { y: 0.075, z: -0.151, ry: Math.PI }, 0x9fd8ff);
      for (const s of [-1, 1]) {
        if (!compact) gothicWindow(k, 0.02, 0.088, 0xdfd6c2, { x: s * 0.04, y: 0.075, z: -0.151, ry: Math.PI }, 0x9fd8ff);
        k.add(block(0.018, 0.18, 0.018), 0xe6decb, { x: s * 0.068, z: -0.154 });
      }

      // Transept walls, plinth, buttresses, and roof.
      k.add(block(0.278, 0.024, 0.108), 0xcac0ac, { z: -0.05 });
      k.add(block(0.27, 0.19, 0.1), white, { z: -0.05 });
      k.group({ y: 0.185, z: -0.05 }, () => {
        k.add(pitched(0.284, 0.09, 0.134, compact ? 2 : 3, false, 0.01), tiles(roof, 0.09, compact ? 2 : 3, 0xf2ead8), { crisp: true });
        k.add(gable(0.292, 0.012, 0.02), shade(roof, 0.8), { y: 0.086 });
      });
      // Transept stone gable triangles & Gothic windows.
      for (const s of [-1, 1]) {
        const tri: V3[] = [[s * 0.135, 0.19, -0.1], [s * 0.135, 0.19, 0], [s * 0.135, 0.272, -0.05]];
        k.add(faces([s > 0 ? tri.reverse() : tri]), 0xefe7d4);
        gothicWindow(k, 0.032, 0.09, 0xdfd6c2, { x: s * 0.1355, y: 0.05, z: -0.05, ry: s * HALF });
      }

      // Flank nave buttresses & gothic windows.
      for (const s of [-1, 1]) {
        for (const bz of compact ? [-0.11, 0.05, 0.11] : [-0.11, -0.01, 0.05, 0.11]) {
          k.add(block(0.018, 0.17, 0.018), 0xe6decb, { x: s * 0.08, z: bz });
          k.add(gable(0.018, 0.024, 0.022), 0xd8cfbc, { x: s * 0.08, y: 0.17, z: bz, ry: HALF });
        }
        for (const z of [0.02, 0.08]) gothicWindow(k, 0.024, 0.105, 0xdfd6c2, { x: s * 0.0755, y: 0.068, z, ry: s * HALF });
      }

      // Crossing Drum with engaged columns, clerestory lights, ribbed golden dome, cupola, and finial.
      k.add(drum(0.08, 0.078, 0.142, drumSides, true), 0xf6f0e0, { y: 0.27, z: -0.05 });
      k.add(lathe([[0.086, 0], [0.086, 0.014]], drumSides, { ends: ["open", 0] }), 0xe8e0cd, { y: 0.398, z: -0.05 });
      around(compact ? 4 : 8, 0.079, (cx, cz, a) => {
        k.add(drum(0.0055, 0.005, 0.13, 4, true), 0xe2dac6, { x: cx, y: 0.272, z: cz - 0.05 });
        k.group({ ry: outward(a + TAU / (compact ? 8 : 16)) }, () => k.add(panel(0.016, 0.045), LIGHT, { y: 0.315, z: 0.0795, glow: true }));
      });
      k.add(
        lathe(
          [[0.09, 0], [0.09, 0.014], [0.084, 0.045], [0.066, 0.076], [0.036, 0.098]],
          drumSides,
          { ends: ["open", 0.02] },
        ),
        (_x, y) => blend(0xd9982e, 0xffe288, y / 0.11),
        { y: 0.406, z: -0.05, shine: 0.65 },
      );
      // Prominent raised ribs over the golden dome.
      around(4, 1, (_rx, _rz, a) => {
        k.add(
          sweep(
            [
              { at: [-0.092, 0.415, 0], w: 0.0045 },
              { at: [-0.072, 0.48, 0], w: 0.0045 },
              { at: [0, 0.526, 0], w: 0.0045 },
              { at: [0.072, 0.48, 0], w: 0.0045 },
              { at: [0.092, 0.415, 0], w: 0.0045 },
            ],
            { sides: compact ? 3 : 4, ends: ["open", "open"], side: [0, 0, 1] },
          ),
          0xffe07c,
          { z: -0.05, ry: a, shine: 0.7 },
        );
      });
      // Lantern cupola with glowing openings + finial.
      k.add(drum(0.024, 0.022, 0.034, 8, true), 0xf6f0e0, { y: 0.505, z: -0.05 });
      around(4, 0.0225, (cx, cz, a) => {
        k.add(panel(0.012, 0.022), LIGHT, { x: cx, y: 0.51, z: cz - 0.05, ry: outward(a), glow: true });
      });
      k.add(crystal(0.015, 0.076, 4, 0.55), GOLD, { y: 0.535, z: -0.05, shine: 0.65 });

      // Twin Front Bell Towers.
      for (const s of [-1, 1]) {
        const tx = s * 0.085;
        k.add(block(0.082, 0.03, 0.082), 0xd4cbb6, { x: tx, z: 0.14 });
        k.add(block(0.075, 0.42, 0.075), white, { x: tx, z: 0.14 });
        for (const cy of [0.18, 0.31, 0.408]) k.add(block(0.085, 0.012, 0.085), 0xe6dcc6, { x: tx, y: cy, z: 0.14 });
        steepleHi(k, tx, 0.42, 0.14, 0.064, 0.235, roof);
        gothicWindow(k, 0.026, 0.084, 0xdfd6c2, { x: tx, y: 0.265, z: 0.1785 });
        gothicWindow(k, 0.022, 0.065, 0xdfd6c2, { x: tx + s * 0.0385, y: 0.28, z: 0.14, ry: s * HALF });
        gothicWindow(k, 0.02, 0.055, 0xdfd6c2, { x: tx, y: 0.12, z: 0.1785 });
      }

      // Grand Stepped Front Portal + Rose Window with radial stone spokes.
      k.add(block(0.074, 0.098, 0.014), 0xd8cfbb, { z: 0.148 });
      k.add(gable(0.084, 0.04, 0.018), 0xebe3d0, { y: 0.098, z: 0.148 });
      k.add(faces([[[-0.026, 0, 0], [0.026, 0, 0], [0.026, 0.066, 0], [0, 0.092, 0], [-0.026, 0.066, 0]]]), 0x5c381c, { z: 0.156 });
      k.add(panel(0.004, 0.088), 0x2a180c, { z: 0.157 });
      k.add(panel(0.048, 0.006), IRON, { y: 0.034, z: 0.157 });
      // Rose window frame, stained glass, and 8 radial stone spokes.
      k.group({ y: 0.17, z: 0.152 }, () => {
        k.add(new CircleGeometry(0.031, 12), 0x9fd8ff, { glow: true });
        k.add(new TorusGeometry(0.032, 0.004, 4, 12), 0xeae2cf);
        for (let i = 0; i < 4; i++) k.add(panel(0.003, 0.06), 0xe2dac6, { y: -0.03, z: 0.001, rz: (i * Math.PI) / 4 });
      });
    });

    // Four Outer City Watchtowers (corbelled, multi-course flared roofs).
    const towerOpts = compact ? { sides: 9, corbels: 5, dormers: 0 } : {};
    towerHi(k, 0.27, -0.27, 0.052, 0.46, roof, towerOpts);
    towerHi(k, -0.28, -0.25, 0.054, 0.54, roof, towerOpts);
    towerHi(k, 0.33, 0.14, 0.047, 0.34, roof, towerOpts);
    towerHi(k, -0.34, 0.12, 0.048, 0.38, roof, towerOpts);
  });

  flagHi(k, banner, 0.8, { x: -0.28, z: -0.25 }, 0.18);
  if (hidden) return;
  flagHi(k, banner, 0.71, { x: 0.27, z: -0.27 }, 0.18);
  for (const s of [-1, 1]) {
    k.add(block(0.03, 0.03, 0.03), 0xcbc2b0, { x: s * 0.085, y: 0.02, z: 0.45 });
    flagHi(k, banner, 0.3, { x: s * 0.085, z: 0.45 }, 0.13);
  }
}

/** Smooth high-detail faceted crag rock base for the fortress. */
export function fortressRockHi(k: Kit): void {
  const n = 40;
  const row = (r: number, y: number, rough: number): V3[] =>
    Array.from({ length: n + 1 }, (_, i): V3 => {
      const a = (i / n) * TAU;
      const w = r * (1 + (Math.sin(a * 5 + 1) * 0.5 + (rnd(i % n, 61 + Math.round(y * 90)) - 0.5)) * rough);
      return [Math.cos(a) * w, y + (rnd(i % n, 62) - 0.5) * rough * 0.12, Math.sin(a) * w];
    });
  const crag: Paint = (x, y, z, m) =>
    m.y > 0.75 ? 0x9fa06c : blend(0x766c60, 0xc2b8a8, y / 0.17 + (Math.sin(x * 40 + z * 31) * 0.5 + 0.5) * 0.25);
  k.add(
    sheet(
      [
        [...row(0.0001, 0.17, 0)],
        row(0.362, 0.17, 0.01),
        row(0.37, 0.135, 0.045),
        row(0.388, 0.105, 0.07),
        row(0.415, 0.07, 0.085),
        row(0.428, 0.025, 0.075),
        row(0.452, -0.03, 0.05),
      ],
      0,
    ),
    crag,
    { facet: true },
  );
  // Carved front stone stairway with side cheek walls & step nosings.
  for (let i = 0; i < 8; i++) {
    const w = 0.118 - i * 0.003;
    const z = 0.464 - i * 0.024;
    k.add(block(w, 0.022 * (i + 1) + 0.03, 0.026), (_x, y) => shade(0xcfc7b6, y > 0.05 ? 1.04 : 0.8), { y: -0.03, z });
  }
  for (const s of [-1, 1]) {
    k.add(
      sweep(
        [
          { at: [s * 0.062, 0.015, 0.475], w: 0.012, h: 0.022 },
          { at: [s * 0.052, 0.185, 0.305], w: 0.012, h: 0.022 },
        ],
        { sides: 4, ends: [0, 0], side: [1, 0, 0] },
      ),
      0xd8d0be,
    );
  }
}

/** High-detail windmill for town/village surroundings (if needed). */
export function windmillHi(k: Kit, x: number, z: number, turn: number, roof: number): void {
  k.group({ x, z, ry: turn }, () => {
    k.add(lathe([[0.058, 0], [0.048, 0.1], [0.038, 0.2]], 12, { ends: ["open", 0] }), (_x, y) => blend(0xd8cdb8, 0xfaf3e2, y / 0.12));
    k.add(lathe([[0.052, 0], [0.044, 0.03]], 12, { ends: [0, 0.032] }), (_x, y) => shade(roof, y > 0.02 ? 1.12 : 0.9), { y: 0.198 });
    k.add(panel(0.026, 0.046), 0x6b4426, { z: 0.056, rx: -0.09 });
    framedWindow(k, 0.018, 0.022, WOOD, { y: 0.12, z: 0.0465, rx: -0.09 });
    k.add(sweep([{ at: [0, 0.212, 0.03], w: 0.009 }, { at: [0, 0.216, 0.066], w: 0.008 }], { sides: 6 }), 0x7d5531);
    for (let i = 0; i < 4; i++) {
      k.group({ y: 0.216, z: 0.06, rz: i * HALF + 0.5 }, () => {
        k.add(block(0.006, 0.135, 0.005), 0x7d5531);
        k.add(
          sheet(
            [[[0.002, 0.13, 0.002], [0.034, 0.13, 0.008]], [[0.002, 0.03, 0.002], [0.034, 0.03, 0.008]]].map(
              (r) => [...r].reverse() as unknown as V3[],
            ),
            0.004,
          ),
          0xfaf4e4,
        );
      });
    }
  });
}

// Re-export helpers commonly used by individual city files.
export { around, blend, block, crystal, drum, faces, gardenTree, GOLD, ground, HALF, LIGHT, outward, panel, pitched, rnd, shade, spire, STONE, TAU, tiles, way, WOOD };
export { CircleGeometry, smooth, sweep, shape, lathe, sheet, type V3 };
