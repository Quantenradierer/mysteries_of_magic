// High-detail horse builder for the five race mounts and cavalry (docs/art/high-detail.md).
// Matches `figures/horse.ts` in joints, pivots, gait, silhouette, proportions and colours so low/high swap seamlessly.
import { BufferAttribute, SphereGeometry, TorusGeometry } from "three";
import { type Kit, type Paint, shape } from "../kit";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { mix } from "../figures/body";
import type { HorseLook } from "../figures/horse";
import { hide, tone } from "../figures/pelt";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, GOLD, LEATHER, shade, STEEL } from "../figures/soldier";

export interface FineHorseLook extends HorseLook {
  /** Metal colour for bridle fittings, stirrups and saddle trim. */
  metal?: number;
  /** Metal shininess for fittings. */
  metalShine?: number;
  /** Bright glowing eyes (dark elves, orcs). */
  glowEyes?: boolean;
  /** Saddle leather colour. */
  saddle?: number;
  /** Optional custom saddle trim colour. */
  saddleTrim?: number;
  /** Optional saddle pad colour, or `false` to omit the pad (e.g. rough clansfolk/orc blankets). */
  padColour?: number | false;
  /** Optional fur/hide hem texture on the blanket. */
  furHem?: boolean;
  /** Optional jagged/notched hem on the blanket. */
  notchedHem?: boolean;
  /** Optional braided / scalloped mane style. */
  maneStyle?: "flowing" | "shaggy" | "spiked" | "elven";
  /** Stirrup iron bottom height (default 0.194; raised to 0.305 when carrying a rider on SADDLE). */
  stirrupY?: number;
  /** Optional extra body/head detail hook in fine-horse coordinates. */
  fineTack?(k: Kit): void;
  fineFace?(k: Kit): void;
}

const TAU = Math.PI * 2;
const HOOF = 0x3b302a;
const HOOF_EDGE = 0x54463d;

/** Sculpted equine mane along `crest` with layered thick locks and dark furrows. */
function fineMane(k: Kit, look: FineHorseLook, side: 1 | -1, crest: readonly V3[]): void {
  const { girth: g = 1, shaggy = false, maneStyle = shaggy ? "shaggy" : "flowing" } = look;
  const n = 13;
  const along = Array.from({ length: n }, (_, i): V3 => {
    const t = (i / (n - 1)) * (crest.length - 1);
    const j = Math.min(crest.length - 2, Math.floor(t));
    return mix(crest[j]!, crest[j + 1]!, t - j);
  });
  const drop = (i: number): number => {
    const arch = Math.sin(((i + 0.5) / n) * Math.PI);
    if (maneStyle === "shaggy") return 0.088 + arch * 0.024 + (i % 2 ? 0 : 0.042);
    if (maneStyle === "spiked") return 0.04 + arch * 0.016 + (i % 2 ? -0.014 : 0.024);
    if (maneStyle === "elven") return 0.068 + arch * 0.024 + (i % 2 ? 0.006 : 0.028);
    return 0.056 + arch * 0.018 + (i % 2 ? 0.002 : 0.028);
  };
  const top = along.map(([, y, z]): V3 => [side * -0.004, y + 0.021, z - 0.006]);
  const bulge = along.map(([, y, z], i): V3 => [side * (0.038 * g - (i % 2 ? 0.008 : -0.003)), y + 0.004 - (i % 2 ? 0.003 : 0), z + 0.007]);
  const ends = along.map(([, y, z], i): V3 => {
    const d = drop(i);
    const sway = Math.sin(i * 1.4) * (maneStyle === "elven" ? 0.007 : 0.003);
    return [side * ((0.058 - (i / (n - 1)) * 0.016) * g - (i % 2 ? 0.012 : -0.002)), y - d, z + 0.02 + d * 0.24 + sway];
  });
  const rows = side > 0 ? [top, bulge, ends] : [ends, bulge, top];
  const dark = new Set(
    [bulge, ends]
      .flatMap((r) => r.filter((_, i) => i % 2))
      .map((p) => p.map(Math.fround).join()),
  );
  const paint: Paint = (x, y, z) => {
    const inFurrow = dark.has([x, y, z].join());
    if (inFurrow) return shade(look.mane, 0.74);
    return y < 0.56 ? shade(look.mane, 1.2) : shade(look.mane, 1.06);
  };
  k.add(sheet(rows, 0.0035), paint);
}

/** Sculpted equine leg with muscular shoulder/gaskin, defined knee/hock, slender cannon bone, fetlock and shod hoof. */
function fineHorseLeg(k: Kit, look: FineHorseLook, side: 1 | -1, z: number, front: boolean, step: number): void {
  const top: V3 = [side * (front ? 0.054 : 0.058), front ? 0.35 : 0.36, z];
  const knee: V3 = [side * 0.066, 0.17, z + (front ? 0.012 : -0.034) + step * 0.5];
  const fetlock: V3 = [side * 0.068, 0.045, z + (front ? 0 : -0.012) + step];
  const g = look.girth ?? 1;
  const names = front
    ? ([side > 0 ? "legL" : "legR", side > 0 ? "shinL" : "shinR"] as const)
    : ([side > 0 ? "legBL" : "legBR", side > 0 ? "shinBL" : "shinBR"] as const);

  // Exact same part hierarchy and exact same pivot coordinates as `figures/horse.ts`.
  k.part(names[0], top, () => {
    const upperRings = smooth(
      [
        { at: [top[0], top[1] + 0.018, top[2]], w: 0.036 * g, h: (front ? 0.052 : 0.068) * g },
        { at: [mix(top, knee, 0.34)[0], 0.292, mix(top, knee, 0.28)[2]], w: 0.039 * g, h: (front ? 0.048 : 0.062) * g },
        { at: [mix(top, knee, 0.68)[0], 0.232, mix(top, knee, 0.6)[2]], w: 0.031 * g, h: (front ? 0.035 : 0.041) * g },
        { at: knee, w: 0.024 * g, h: 0.026 * g },
      ],
      5,
    );
    k.add(sweep(upperRings, { sides: 9, ends: ["open", 0.008] }), (x, y, pz) => {
      if (front && pz > top[2] + 0.015 && y > 0.26) return shade(look.coat, 1.06);
      if (!front && pz < top[2] - 0.025 && y > 0.24) return shade(look.coat, 0.9);
      return Math.abs(x) < 0.046 ? shade(look.coat, 0.88) : look.coat;
    });

    k.part(names[1], knee, () => {
      const lowerRings = smooth(
        [
          { at: knee, w: 0.024 * g, h: 0.027 * g },
          { at: [mix(knee, fetlock, 0.28)[0], 0.138, mix(knee, fetlock, 0.28)[2]], w: 0.019 * g, h: 0.0215 * g },
          { at: [mix(knee, fetlock, 0.62)[0], 0.095, mix(knee, fetlock, 0.62)[2]], w: 0.0175 * g, h: 0.0195 * g },
          { at: [fetlock[0], 0.062, mix(knee, fetlock, 0.86)[2] - 0.002], w: 0.0215 * g, h: 0.024 * g },
          { at: fetlock, w: look.shaggy ? 0.036 : 0.0235 * g, h: look.shaggy ? 0.038 : 0.0255 * g },
        ],
        5,
      );
      k.add(sweep(lowerRings, { sides: 9, ends: ["open", "open"] }), (_x, y) => (y < 0.11 ? look.socks : tone(look.coat, look.socks, Math.max(0, Math.min(1, (0.17 - y) / 0.06)))));

      // Feathered fetlock tufts for shaggy heavy horses.
      if (look.shaggy) {
        const feather = sweep(
          [
            { at: [fetlock[0], 0.056, fetlock[2]], w: 0.028, h: 0.03 },
            { at: [fetlock[0], 0.034, fetlock[2] + 0.002], w: 0.042, h: 0.044 },
            { at: [fetlock[0], 0.008, fetlock[2] + 0.004], w: 0.048, h: 0.05 },
          ],
          { sides: 8, ends: ["open", "open"] },
        );
        const fp = feather.getAttribute("position") as BufferAttribute;
        for (let i = 0; i < 8; i++) {
          if (i % 2) {
            fp.setY(i, fp.getY(i) + 0.008);
            fp.setX(i, fetlock[0] + (fp.getX(i) - fetlock[0]) * 0.84);
            fp.setZ(i, fetlock[2] + 0.004 + (fp.getZ(i) - fetlock[2] - 0.004) * 0.84);
          }
        }
        feather.computeVertexNormals();
        k.add(feather, (_x, y) => shade(look.socks, y < 0.024 ? 0.84 : 1.04));
      }

      // Angled equine pastern + sculpted hoof with coronet band and dark iron shoe rim.
      const hx = fetlock[0];
      const hz = fetlock[2] + 0.008;
      k.add(
        sweep(
          [
            { at: [hx, 0, hz + 0.003], w: 0.0315, h: 0.033 },
            { at: [hx, 0.0055, hz + 0.0025], w: 0.031, h: 0.032 },
            { at: [hx, 0.032, hz - 0.002], w: 0.0245, h: 0.0255 },
            { at: [hx, 0.047, hz - 0.004], w: 0.023, h: 0.024 },
          ],
          { sides: 9, ends: ["open", "open"] },
        ),
        (_x, y) => (y < 0.005 ? DARK_STEEL : y > 0.036 ? HOOF_EDGE : HOOF),
        { crisp: true, shine: 0.25 },
      );
    });
  });
}

/** Leather & metal bridle around the horse's head (in head local space, center 0, muzzle +z). */
function fineBridle(k: Kit, look: FineHorseLook): void {
  const metal = look.metal ?? GOLD;
  const shine = look.metalShine ?? 0.78;
  const strap = DARK_LEATHER;
  if (!look.masked) {
    k.add(lathe([[1, -0.007], [1.03, 0], [1, 0.007]], 10, { ends: ["open", "open"] }), strap, {
      z: 0.092,
      y: 0.005,
      rx: Math.PI / 2,
      s: [0.0355, 1, 0.0395],
    });
    k.add(
      sweep(
        [-0.042, -0.022, 0, 0.022, 0.042].map((x): Ring => ({
          at: [x, 0.046 - Math.abs(x) * 0.24, 0.015 - x * x * 6.5],
          w: 0.0048,
          h: 0.0035,
        })),
        { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      strap,
    );
    k.add(shape.gem(0.0065), metal, { y: 0.048, z: 0.018, shine });
  }
  both((s) => {
    k.add(
      sweep(
        [
          { at: [s * 0.034, 0.04, -0.016], w: 0.0042, h: 0.0032 },
          { at: [s * 0.045, 0.02, 0.022], w: 0.0042, h: 0.0032 },
          { at: [s * 0.034, 0.004, 0.09], w: 0.004, h: 0.003 },
          { at: [s * 0.032, -0.006, 0.125], w: 0.004, h: 0.003 },
        ],
        { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      strap,
    );
    k.add(new TorusGeometry(0.0085, 0.002, 4, 8), metal, { x: s * 0.034, y: -0.008, z: 0.126, ry: Math.PI / 2, shine });
    k.add(shape.gem(0.0052), metal, { x: s * 0.047, y: 0.02, z: 0.024, shine });
  });
}

/** Sculpted chamfron for armored mounts (dark-elves, orcs). */
export function fineChamfron(k: Kit, colour: number, trim: number, shine = 0.8): void {
  const row = (z: number, w: number, y: number, midBoost = 0.01): V3[] => [
    [-w, y - 0.024, z],
    [-w * 0.48, y - 0.006, z + 0.002],
    [0, y + midBoost, z + 0.004],
    [w * 0.48, y - 0.006, z + 0.002],
    [w, y - 0.024, z],
  ];
  k.add(
    sheet([row(-0.028, 0.036, 0.064), row(0.016, 0.047, 0.071, 0.012), row(0.056, 0.04, 0.061), row(0.102, 0.033, 0.051), row(0.134, 0.021, 0.042)].reverse(), 0.004),
    (x, y, z) => (Math.abs(x) < 0.006 || z > 0.125 || y < 0.032 ? trim : colour),
    { shine, crisp: true },
  );
  // Central ridge crest and cheek rivets.
  k.add(
    sweep(
      [
        { at: [0, 0.074, -0.02], w: 0.004, h: 0.0045 },
        { at: [0, 0.083, 0.02], w: 0.0048, h: 0.0055 },
        { at: [0, 0.065, 0.085], w: 0.004, h: 0.0045 },
        { at: [0, 0.048, 0.13], w: 0.0032, h: 0.0038 },
      ],
      { sides: 4, ends: [0.002, 0.002] },
    ),
    trim,
    { shine },
  );
  both((s) => {
    for (const [z, y, x] of [[0.01, 0.044, 0.044], [0.08, 0.034, 0.034]] as const) {
      k.add(shape.gem(0.0038), trim, { x: s * x, y, z, shine });
    }
  });
}

/** Detailed leather/metal breastplate strap with central medallion or studs. */
export function fineBreastStrap(k: Kit, colour: number, trim: number, wide: number, shine = 0.7, hang?: (at: V3, turn: number) => void): void {
  const at = (a: number): V3 => [Math.sin(a) * 0.102 * wide, 0.348 + Math.abs(a) * 0.032, 0.122 + Math.cos(a) * 0.132];
  const turns = [-1.75, -1.3, -0.85, -0.42, 0, 0.42, 0.85, 1.3, 1.75];
  k.add(
    sheet(
      [-0.014, -0.006, 0.006, 0.014].map((dy) =>
        turns.map((a): V3 => {
          const [x, y, z] = at(a);
          return [x, y + dy, z + (Math.abs(dy) < 0.01 ? 0.002 : 0)];
        }),
      ),
      0.003,
    ),
    (_x, y) => (y < 0.34 || y > 0.405 ? trim : colour),
    { crisp: true },
  );
  // Central chest boss + studs along the strap.
  const mid = at(0);
  k.add(lathe([[0.02, 0], [0.017, 0.005], [0.006, 0.011]], 10, { ends: ["open", 0.002] }), trim, {
    x: mid[0],
    y: mid[1],
    z: mid[2] + 0.003,
    rx: Math.PI / 2,
    shine,
  });
  for (const a of [-1.25, -0.65, 0.65, 1.25]) {
    const [x, y, z] = at(a);
    k.add(shape.gem(0.0045), trim, { x: x * 1.01, y, z: z + 0.003, shine });
  }
  if (hang) for (const a of [-0.8, 0, 0.8]) hang(at(a), a);
}

/** High-detail horse builder: ~3,400–3,850 triangles, matching `figures/horse.ts` joints and silhouette. */
export function fineHorse(k: Kit, look: FineHorseLook): void {
  const { coat, girth: g = 1 } = look;
  const metal = look.metal ?? GOLD;
  const metalShine = look.metalShine ?? 0.8;

  // Sculpted equine trunk: rounded croup, tucked loin, sprung ribcage, deep chest and prominent withers.
  const baseTrunk: Ring[] = [
    { at: [0, 0.376, -0.242], w: 0.044, h: 0.046 },
    { at: [0, 0.378, -0.204], w: 0.088, h: 0.088 },
    { at: [0, 0.376, -0.145], w: 0.098, h: 0.096 },
    { at: [0, 0.366, -0.06], w: 0.096, h: 0.09 },
    { at: [0, 0.356, 0.025], w: 0.095, h: 0.09 },
    { at: [0, 0.364, 0.115], w: 0.094, h: 0.103 },
    { at: [0, 0.376, 0.176], w: 0.084, h: 0.098 },
    { at: [0, 0.388, 0.215], w: 0.052, h: 0.068 },
  ];
  const trunk = smooth(
    baseTrunk.map((r): Ring => ({ ...r, w: r.w * g, h: r.h! * (1 + (g - 1) * 0.5) })),
    12,
  );
  const trunkGeo = sweep(trunk, { sides: 14, ends: [0.018, 0.032] });
  k.add(
    trunkGeo,
    hide(shade(coat, 1.04), coat, shade(coat, 0.82), 0.15),
  );

  // Subtle pectoral muscle swells integrated smoothly into chest front.
  both((s) => {
    k.add(new SphereGeometry(0.046 * g, 6, 4), shade(coat, 0.98), {
      x: s * 0.034 * g,
      y: 0.358,
      z: 0.194,
      s: [0.85, 1.15, 0.9],
    });
  });

  // Four articulated legs (exact same pivots as `horse.ts`).
  fineHorseLeg(k, look, 1, 0.135, true, 0.028);
  fineHorseLeg(k, look, -1, 0.135, true, -0.02);
  fineHorseLeg(k, look, 1, -0.165, false, -0.03);
  fineHorseLeg(k, look, -1, -0.165, false, 0.016);

  // Neck & Head (exact same pivots as `horse.ts`).
  k.part("neck", [0, 0.4, 0.16], () => {
    const crest: V3[] = [
      [0, 0.448, 0.085],
      [0, 0.535, 0.14],
      [0, 0.625, 0.205],
      [0, 0.685, 0.262],
    ];
    k.soft(
      (_x, y) => (y - 0.36) / 0.12,
      () => {
        const neckRings = smooth(
          [
            { at: [0, 0.382, 0.142], w: 0.072 * g, h: 0.102 },
            { at: [0, 0.445, 0.184], w: 0.059 * g, h: 0.088 },
            { at: [0, 0.515, 0.222], w: 0.049 * g, h: 0.072 },
            { at: [0, 0.585, 0.258], w: 0.041 * g, h: 0.058 },
            { at: [0, 0.642, 0.288], w: 0.037 * g, h: 0.048 },
          ],
          8,
        );
        k.add(sweep(neckRings, { sides: 10, ends: ["open", "open"] }), (_x, y, z) => (z < 0.18 && y > 0.5 ? shade(coat, 0.94) : coat));
        fineMane(k, look, 1, crest);
        if (look.shaggy) fineMane(k, look, -1, crest);
      },
    );

    k.part("head", [0, 0.655, 0.285], () => {
      // Soft leather reins looping back from the bit rings toward the lower neck crest.
      k.soft(
        (_x, y, z) => Math.min(1, Math.max(0, (y - 0.5) / 0.12 + (z - 0.22) * 3)),
        () => {
          both((s) => {
            k.add(
              sweep(
                smooth(
                  [
                    { at: [s * 0.038, 0.576, 0.392], w: 0.0038, h: 0.0028 },
                    { at: [s * 0.058 * g, 0.538, 0.31], w: 0.0038, h: 0.0028 },
                    { at: [s * 0.054 * g, 0.506, 0.22], w: 0.0038, h: 0.0028 },
                    { at: [s * 0.036 * g, 0.515, 0.155], w: 0.0038, h: 0.0028 },
                  ],
                  5,
                ),
                { sides: 3, ends: ["open", "open"], side: [0, 1, 0] },
              ),
              DARK_LEATHER,
            );
          });
        },
      );
      k.group({ y: 0.655, z: 0.29, rx: 0.72 }, () => {
        // Sculpted equine head: broad forehead, cheek jowls, tapered bridge, flared muzzle and chin.
        const headRings = smooth(
          [
            { at: [0, 0.018, -0.036], w: 0.034, h: 0.041 },
            { at: [0, 0.012, -0.002], w: 0.045, h: 0.052 },
            { at: [0, 0.009, 0.03], w: 0.044, h: 0.049 },
            { at: [0, 0.009, 0.072], w: 0.033, h: 0.037 },
            { at: [0, 0.006, 0.114], w: 0.029, h: 0.031 },
            { at: [0, 0.001, 0.144], w: 0.0315, h: 0.033 },
          ],
          8,
        );
        k.add(sweep(headRings, { sides: 10, ends: ["open", 0.015] }), (_x, y, z) => {
          if (z > 0.128) return shade(coat, 0.62);
          if (y < -0.012 && z < 0.06) return shade(coat, 0.88);
          return coat;
        });

        if (!look.masked) {
          // Crisp tapering white blaze down the forehead and nasal bridge.
          k.add(
            sheet(
              [
                [[-0.012, 0.056, 0.022], [0, 0.059, 0.022], [0.012, 0.056, 0.022]],
                [[-0.009, 0.049, 0.058], [0, 0.051, 0.058], [0.009, 0.049, 0.058]],
                [[-0.007, 0.043, 0.095], [0, 0.0445, 0.095], [0.007, 0.043, 0.095]],
              ].map((row) => row as unknown as V3[]),
              0,
            ),
            0xf0e6d6,
            { y: 0.0005 },
          );
        }

        fineBridle(k, look);

        both((s) => {
          // Sculpted cheek/jowl muscle swell and supraorbital brow ridge.
          k.add(new SphereGeometry(0.022, 6, 4), shade(coat, 0.96), {
            x: s * 0.029,
            y: -0.004,
            z: 0.008,
            s: [0.75, 1.0, 1.25],
          });
          k.add(
            sweep(
              [
                { at: [s * 0.031, 0.037, 0.016], w: 0.0075, h: 0.006 },
                { at: [s * 0.041, 0.034, 0.031], w: 0.008, h: 0.006 },
                { at: [s * 0.037, 0.026, 0.044], w: 0.006, h: 0.005 },
              ],
              { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
            ),
            shade(coat, 0.9),
          );

          // Large readable eye (kept large for glowing eyes, plus dark pupil/specular glint).
          const eyeColour = look.eyes ?? 0x1c1412;
          if (look.glowEyes) {
            k.add(new SphereGeometry(0.0138, 7, 5), eyeColour, {
              x: s * 0.041,
              y: 0.023,
              z: 0.029,
              s: [0.55, 1.0, 1.25],
              glow: true,
            });
            k.add(shape.gem(0.0055), 0xffffff, {
              x: s * 0.045,
              y: 0.025,
              z: 0.031,
              glow: true,
            });
          } else {
            k.add(new SphereGeometry(0.0125, 7, 5), eyeColour, {
              x: s * 0.041,
              y: 0.023,
              z: 0.029,
              s: [0.55, 1.0, 1.25],
            });
            k.add(shape.gem(0.0038), 0xf6f0e6, {
              x: s * 0.044,
              y: 0.026,
              z: 0.033,
            });
          }

          // Nostrils flared on the muzzle.
          k.add(shape.rock(0.008), shade(coat, 0.42), {
            x: s * 0.023,
            y: 0.016,
            z: 0.136,
            s: [0.65, 0.9, 1.1],
          });

          // Sculpted alert ears with concave inner shell.
          k.group({ x: s * 0.025, y: 0.068, z: -0.026, rx: -0.48, rz: -s * 0.22 }, () => {
            k.add(
              sweep(
                [
                  { at: [0, -0.014, 0], w: 0.015, h: 0.011 },
                  { at: [0, 0.012, 0.002], w: 0.016, h: 0.009 },
                  { at: [0, 0.036, 0.003], w: 0.009, h: 0.005 },
                  { at: [0, 0.052, 0.004], w: 0.0025, h: 0.002 },
                ],
                { sides: 5, ends: ["open", 0.002] },
              ),
              coat,
            );
            k.add(
              sweep(
                [
                  { at: [0, -0.004, 0.005], w: 0.009, h: 0.004 },
                  { at: [0, 0.022, 0.005], w: 0.008, h: 0.003 },
                  { at: [0, 0.04, 0.005], w: 0.003, h: 0.002 },
                ],
                { sides: 4, ends: ["open", 0.001] },
              ),
              shade(coat, 0.7),
            );
          });
        });

        // Layered forelock falling between the ears.
        for (const [fx, fz, w, len] of [[0, 0.012, 0.014, 0.072], [-0.01, 0.01, 0.01, 0.058], [0.01, 0.01, 0.01, 0.058]] as const) {
          k.add(
            sweep(
              [
                { at: [fx, 0.056, 0.002], w, h: w * 0.6 },
                { at: [fx * 1.1, 0.05, 0.034], w: w * 0.85, h: w * 0.5 },
                { at: [fx * 1.2, 0.041, len], w: 0.002, h: 0.002 },
              ],
              { sides: 4, ends: ["open", "open"], side: [1, 0, 0] },
            ),
            shade(look.mane, fx === 0 ? 1.05 : 0.86),
          );
        }

        look.face?.(k);
        look.fineFace?.(k);
      });
    });
  });

  // Flowing sculpted horsehair tail with braided dock and fluted locks.
  k.part("tail", [0, 0.42, -0.24], () => {
    k.soft(
      (_x, y) => (0.44 - y) / 0.1,
      () => {
        const tailRings = smooth(
          [
            { at: [0, 0.432, -0.222], w: 0.018, h: 0.016 },
            { at: [0, 0.415, -0.274], w: 0.03, h: 0.026 },
            { at: [0, 0.355, -0.306], w: 0.044, h: 0.036 },
            { at: [0, 0.27, -0.312], w: 0.046, h: 0.038 },
            { at: [0, 0.185, -0.304], w: 0.032, h: 0.028 },
            { at: [0, 0.125, -0.3], w: 0.004, h: 0.004 },
          ],
          8,
        );
        const gTail = sweep(tailRings, { sides: 12, ends: ["open", 0.008] });
        const tp = gTail.getAttribute("position") as BufferAttribute;
        const furrows = new Set<string>();
        tailRings.forEach(({ at: [x, , z] }, j) => {
          for (let i = 0; i < 12; i++) {
            const idx = j * 12 + i;
            const f = i % 2 ? 0.8 : 1.07;
            tp.setX(idx, x + (tp.getX(idx) - x) * f);
            tp.setZ(idx, z + (tp.getZ(idx) - z) * f);
            if (i % 2) furrows.add([tp.getX(idx), tp.getY(idx), tp.getZ(idx)].join());
          }
        });
        gTail.computeVertexNormals();
        k.add(gTail, (x, y, z) => shade(look.mane, furrows.has([x, y, z].join()) ? 0.74 : y < 0.2 ? 1.24 : 1.06));
        // Dock wrap band at the base of the tail.
        k.add(lathe([[0.021, -0.012], [0.023, 0], [0.021, 0.012]], 8, { ends: ["open", "open"] }), DARK_LEATHER, {
          y: 0.422,
          z: -0.252,
          rx: 1.05,
        });
      },
    );
  });

  // Tack & breastcollar + crupper strap under the tail.
  look.tack?.(k);
  look.fineTack?.(k);

  // Crupper leather strap running from the cantle back to the tail dock.
  if (look.cover !== undefined) {
    k.add(
      sweep(
        [
          { at: [0, 0.478, -0.09], w: 0.008, h: 0.003 },
          { at: [0, 0.464, -0.175], w: 0.008, h: 0.003 },
          { at: [0, 0.435, -0.235], w: 0.008, h: 0.003 },
        ],
        { sides: 4, ends: ["open", "open"], side: [1, 0, 0] },
      ),
      DARK_LEATHER,
    );
  }

  if (look.cover === undefined) return;

  // Draped cloth caparison: sculpted vertical pleats over flanks, crisp border and dagged points.
  const { cover, drop = 0.115 } = look;
  const trim = look.trim ?? GOLD;
  const lengths = [-0.222, -0.184, -0.145, -0.106, -0.067, -0.028, 0.011, 0.05, 0.088];
  const across = [-1, -0.94, -0.78, -0.58, -0.3, 0, 0.3, 0.58, 0.78, 0.94, 1];
  const at = (z: number, a: number, rowIdx: number): V3 => {
    const t = Math.abs(a);
    const wide = 0.114 * Math.max(1, g);
    const arch = 0.121 + Math.max(0, g - 1) * 0.042;
    const pleat = Math.sin(rowIdx * 1.65) * 0.0085;
    if (t > 0.72) {
      const f = (t - 0.72) / 0.28;
      const fold = f * (look.notchedHem ? (rowIdx % 2 ? 0.01 : -0.002) : pleat);
      return [Math.sign(a) * (wide + fold), 0.36 - f * drop, z];
    }
    const turn = (a / 0.72) * (Math.PI / 2);
    return [Math.sin(turn) * wide, 0.36 + Math.cos(turn) * arch, z];
  };
  const hem = (row: V3[], i: number): V3[] =>
    row.map(([x, y, z], c) => {
      if (c <= 1 || c >= row.length - 2) {
        const point = i % 2 ? 0 : look.furHem ? 0.016 : 0.024;
        return [x, y + point, z];
      }
      return [x, y, z];
    });
  const grid = lengths.map((z, i) => hem([...across].reverse().map((a) => at(z, a, i)), i));
  k.add(
    sheet(grid, 0.004),
    (x, y, z) => {
      const hemLine = 0.358 - drop + 0.036;
      if (y < hemLine) return look.furHem ? tone(trim, shade(trim, 0.82), Math.abs(Math.sin(z * 110)) * 0.8) : trim;
      if (y < hemLine + 0.01 && Math.abs(x) > 0.085) return shade(trim, 0.9);
      const foldShade = 1 + Math.sin(((z + 0.222) / 0.31) * (lengths.length - 1) * 1.65) * 0.08;
      return tone(shade(cover, foldShade), shade(cover, 1.08), Math.max(0, y - 0.358) * 4);
    },
    { crisp: true },
  );

  // Saddle pad resting cleanly beneath the saddle (tucked under the seat so it never pokes through).
  if (look.padColour !== false) {
    const padCol = look.padColour ?? CREAM;
    k.add(
      sheet(
        [-0.11, -0.02, 0.072].map((z) =>
          [-0.56, -0.32, 0, 0.32, 0.56].reverse().map((a): V3 => {
            const turn = (a / 0.72) * (Math.PI / 2);
            const wide = 0.113 * Math.max(1, g);
            return [Math.sin(turn) * wide, 0.356 + Math.cos(turn) * (0.117 + Math.max(0, g - 1) * 0.03), z];
          }),
        ),
        0.003,
      ),
      (_x, _y, z) => (z < -0.098 || z > 0.06 ? trim : padCol),
      { crisp: true },
    );
  }

  // Under-girth strap securing the saddle beneath the caparison.
  k.add(lathe([[1.0, -0.008], [1.0, 0.008]], 10, { ends: ["open", "open"] }), DARK_LEATHER, {
    y: 0.358,
    z: 0.012,
    rx: Math.PI / 2,
    s: [0.098 * g, 1, 0.095 * (1 + (g - 1) * 0.5)],
  });

  // Sculpted high-cantle medieval saddle: padded leather seat, cantle & pommel rims, saddle flaps & stirrups.
  const saddleCol = look.saddle ?? LEATHER;
  const trimCol = look.saddleTrim ?? metal;
  k.add(
    sweep(
      smooth(
        [
          { at: [0, 0.494, -0.092], w: 0.062, h: 0.025 },
          { at: [0, 0.482, -0.062], w: 0.066, h: 0.02 },
          { at: [0, 0.476, -0.018], w: 0.066, h: 0.02 },
          { at: [0, 0.48, 0.024], w: 0.058, h: 0.02 },
          { at: [0, 0.494, 0.056], w: 0.048, h: 0.023 },
        ],
        7,
      ),
      { sides: 10, ends: [0.012, 0.012] },
    ),
    (_x, y, z) => (z < -0.072 || z > 0.04 ? (y > 0.492 ? trimCol : shade(saddleCol, 0.85)) : saddleCol),
    { crisp: true },
  );
  // Saddle cantle and pommel raised trim arches (sleek bevelled edging).
  k.add(
    sweep(
      [-0.056, -0.034, 0, 0.034, 0.056].map((x): Ring => ({
        at: [x, 0.486 + (1 - (x / 0.058) ** 2) * 0.025, -0.09 + Math.abs(x) * 0.25],
        w: 0.0058,
        h: 0.0075,
      })),
      { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] },
    ),
    trimCol,
    { shine: metalShine * 0.85 },
  );
  k.add(
    sweep(
      [-0.046, -0.026, 0, 0.026, 0.046].map((x): Ring => ({
        at: [x, 0.484 + (1 - (x / 0.048) ** 2) * 0.026, 0.058 - Math.abs(x) * 0.2],
        w: 0.0055,
        h: 0.007,
      })),
      { sides: 5, ends: [0.003, 0.003], side: [0, 1, 0] },
    ),
    trimCol,
    { shine: metalShine * 0.85 },
  );

  // Saddle flaps with trim piping, buckle and hanging leather stirrup straps with steel stirrup irons.
  const flapBase = 0.114 * Math.max(1, g) + 0.004;
  both((s) => {
    k.group({ x: s * flapBase, y: 0.424, z: -0.012, rz: s * 0.24 }, () => {
      const flap = (s > 0
        ? [
            [[0, 0.045, -0.046], [0, 0.045, 0], [0, 0.045, 0.046]],
            [[0.003, -0.018, -0.044], [0.005, -0.018, 0], [0.003, -0.018, 0.044]],
            [[0.004, -0.056, -0.014], [0.005, -0.064, 0], [0.004, -0.056, 0.014]],
          ]
        : [
            [[0, 0.045, 0.046], [0, 0.045, 0], [0, 0.045, -0.046]],
            [[-0.003, -0.018, 0.044], [-0.005, -0.018, 0], [-0.003, -0.018, -0.044]],
            [[-0.004, -0.056, 0.014], [-0.005, -0.064, 0], [-0.004, -0.056, -0.014]],
          ]) as V3[][];
      k.add(sheet(flap, 0.004), (_x, y, z) => (y < -0.046 || Math.abs(z) > 0.038 ? trimCol : shade(saddleCol, 0.92)), { crisp: true });
      k.add(shape.gem(0.0055), trimCol, { x: s * 0.007, y: 0.032, z: 0.022, shine: metalShine });
    });
    const sx = s * Math.max(0.122, flapBase + 0.008);
    const sy = look.stirrupY ?? 0.194;
    k.add(
      sweep(
        [
          { at: [s * (flapBase - 0.012), 0.454, 0.01], w: 0.007, h: 0.0035 },
          { at: [sx * 0.98, (0.454 + sy + 0.036) * 0.5, 0.018], w: 0.007, h: 0.0035 },
          { at: [sx, sy + 0.034, 0.024], w: 0.0065, h: 0.0035 },
        ],
        { sides: 4, ends: ["open", "open"], side: [1, 0, 0] },
      ),
      DARK_LEATHER,
    );
    k.add(
      sweep(
        [
          { at: [sx, sy + 0.036, 0.024], w: 0.0038, h: 0.0038 },
          { at: [sx, sy + 0.011, 0.004], w: 0.0036, h: 0.0036 },
          { at: [sx, sy, 0.024], w: 0.0055, h: 0.0036 },
          { at: [sx, sy + 0.011, 0.044], w: 0.0036, h: 0.0036 },
          { at: [sx, sy + 0.036, 0.024], w: 0.0038, h: 0.0038 },
        ],
        { sides: 4, ends: ["open", "open"], side: [1, 0, 0] },
      ),
      STEEL,
      { shine: 0.85 },
    );
  });
}
