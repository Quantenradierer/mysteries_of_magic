// Very-high-detail Pegasai (~8x geometric resolution): sculpted white winged warhorse with
// 32-sided articulated legs, shaggy sky-blue fetlock feathering, flowing 14-lock mane and
// 9-strand tail, ornate elven bridle, chamfron, 25x15 pleated banner blanket and stirruped
// saddle; luminous cambered 12x5-grid multi-tier feathered wings; and sculpted high-elf
// archer with 28-sided arms and legs, vambraces, baldric, flowing golden hair, 40-sided
// silver leaf circlet, 13x12 pleated cloak, quiver of arrows, and 20-sided recurve bow.
import { BufferAttribute, CatmullRomCurve3, SphereGeometry, Vector3 } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { elbow, lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix, rosy } from "../body";
import type { Finished } from "../finished";
import { HIGH_ELVES } from "../high-elves";
import { tone } from "../pelt";
import { BOWMEN } from "../sets";
import { both, CREAM, DARK_LEATHER, GOLD, LEATHER, shade, STEEL, WOOD } from "../soldier";
import { type BowLook, drawn } from "../special-archery";

const WHITE = 0xf8f8fa;
const PEARL_SHADOW = 0xe1e6f2;
const SKY = 0xb9cdf0;
const SKY_LIGHT = 0xdbe6fa;
const SOCKS = 0xf2f4fa;
const HOOF = 0x4b403c;
const HOOF_RIM = 0x8d95ab;
const ELVEN_GOLD = 0xf0e2b0;
const SADDLE_LEATHER = 0xc9d6ea;
const SADDLE_TRIM = 0x9cb4d8;
const SKIN = HIGH_ELVES.skin;
const HAIR = 0xe9c868;
const HAIR_LIGHT = 0xf7e194;
const SILVER = 0xb9c7d5;
const SLEEVE = 0xeef1f6;
const LEGS_COL = 0xe6eaf2;
const SLACK = 0.043;

const BOW: BowLook = { tip: 0.2, back: 0.075, wood: 0xe2bd6a, recurve: 0.045, thick: 1.25, yaw: 0.2, fletch: 0x7fa8e8 };
const { m } = HIGH_ELVES;
const TWIST = -0.95;
const SEAT = { y: 0.485, z: 0.025, spread: 0.125 };

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

/** Silky hair lock along `points`. */
function lock(
  k: Kit,
  points: readonly V3[],
  w: number,
  colour: number,
  tipColour: number,
  {
    flat = 0.56,
    sides = 14,
    steps = points.length * 6,
    ridge = 0.1,
  }: {
    flat?: number;
    sides?: number;
    steps?: number;
    ridge?: number;
  } = {},
): void {
  const c = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const pts = c.getPoints(steps);
  const rings: Ring[] = pts.map((p, i) => {
    const t = i / steps;
    const taper = i === steps ? 0.0016 : w * (0.52 + Math.sin(Math.min(1, t * 1.05) * Math.PI) * 0.48) * (1 - t * 0.36);
    return { at: [p.x, p.y, p.z], w: taper * flat, h: taper };
  });
  const g = sweep(rings, { sides, ends: [w * 0.2, "open"] });
  if (ridge > 0 && sides >= 6) {
    const p = g.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < rings.length - 1; j++) {
      const [cx, cy, cz] = rings[j]!.at;
      for (let i = 0; i < sides; i++) {
        if (i % 2 === 1) {
          const idx = j * sides + i;
          p.setXYZ(idx, cx + (p.getX(idx) - cx) * (1 - ridge), cy + (p.getY(idx) - cy) * (1 - ridge), cz + (p.getZ(idx) - cz) * (1 - ridge));
        }
      }
    }
    g.computeVertexNormals();
  }
  const root = pts[0]!;
  const end = pts[pts.length - 1]!;
  const len = root.distanceTo(end) || 1;
  k.add(g, (x, y, z) => {
    const d = Math.hypot(x - root.x, y - root.y, z - root.z) / len;
    return d < 0.2 ? shade(colour, 0.9) : tone(colour, tipColour, Math.max(0, (d - 0.3) * 1.4));
  });
}

function horseLeg(k: Kit, side: 1 | -1, z: number, front: boolean, step: number): void {
  const top: V3 = [side * (front ? 0.054 : 0.058), front ? 0.35 : 0.36, z];
  const knee: V3 = [side * 0.066, 0.17, z + (front ? 0.012 : -0.034) + step * 0.5];
  const fetlock: V3 = [side * 0.068, 0.045, z + (front ? 0 : -0.012) + step];
  const names = front
    ? ([side > 0 ? "legL" : "legR", side > 0 ? "shinL" : "shinR"] as const)
    : ([side > 0 ? "legBL" : "legBR", side > 0 ? "shinBL" : "shinBR"] as const);

  k.part(names[0], top, () => {
    const upperRings = smooth(
      [
        { at: top, w: 0.034, h: front ? 0.05 : 0.066 },
        { at: [side * 0.061, 0.28, z + (front ? 0.004 : -0.004) + step * 0.2], w: 0.037, h: front ? 0.045 : 0.058 },
        { at: [knee[0], 0.22, (z * 1.3 + knee[2] * 0.7) * 0.5], w: 0.027, h: front ? 0.031 : 0.036 },
        { at: knee, w: 0.023, h: 0.025 },
      ],
      22,
    );
    k.add(sweep(upperRings, { sides: 32, ends: ["open", 0.01] }), (_x, y) => tone(PEARL_SHADOW, WHITE, (y - 0.18) * 4));

    k.part(names[1], knee, () => {
      const lowerRings = smooth(
        [
          { at: knee, w: 0.0225, h: 0.0245 },
          { at: [fetlock[0], 0.115, (knee[2] + fetlock[2]) * 0.5], w: 0.017, h: 0.0185 },
          { at: [fetlock[0], 0.068, fetlock[2] - 0.002], w: 0.0195, h: 0.021 },
          { at: fetlock, w: 0.021, h: 0.023 },
        ],
        22,
      );
      k.add(sweep(lowerRings, { sides: 28, ends: ["open", "open"] }), (_x, y) => tone(SOCKS, WHITE, (y - 0.06) * 8));

      // Shaggy sky-tinted fetlock feathering flowing down over the heel and pastern.
      const tuft = (ox: number, oz: number, yStart: number, drop: number, flare: number, w: number, col: number): void => {
        lock(
          k,
          [
            [fetlock[0] + ox * 0.4, fetlock[1] + yStart, fetlock[2] + oz * 0.4],
            [fetlock[0] + ox * 0.88, fetlock[1] + yStart * 0.2 - drop * 0.35, fetlock[2] + oz * 0.88],
            [fetlock[0] + ox * (1.05 + flare), fetlock[1] - drop, fetlock[2] + oz * (1.05 + flare)],
          ],
          w,
          col,
          WHITE,
          { flat: 0.72, sides: 12, steps: 10, ridge: 0.08 },
        );
      };
      tuft(0, -0.015, 0.036, 0.04, 0.3, 0.017, SKY_LIGHT);
      tuft(side * 0.014, -0.01, 0.032, 0.038, 0.25, 0.014, SKY);
      tuft(-side * 0.014, -0.01, 0.032, 0.038, 0.25, 0.014, SKY);
      tuft(side * 0.016, 0.004, 0.024, 0.032, 0.2, 0.012, SOCKS);

      k.add(
        lathe(
          [
            [0.0315, 0],
            [0.0325, 0.005],
            [0.0295, 0.016],
            [0.0255, 0.034],
            [0.0235, 0.046],
          ],
          28,
          { ends: [0, "open"] },
        ),
        (_x, y) => (y < 0.006 ? HOOF_RIM : y > 0.04 ? SKY_LIGHT : HOOF),
        { x: fetlock[0], z: fetlock[2] + 0.008, shine: 0.35 },
      );
    });
  });
}

function buildHorse(k: Kit, banner: number): void {
  const trunkRings = smooth(
    [
      { at: [0, 0.372, -0.235], w: 0.048, h: 0.05 },
      { at: [0, 0.372, -0.19], w: 0.092, h: 0.092 },
      { at: [0, 0.366, -0.1], w: 0.094, h: 0.09 },
      { at: [0, 0.356, 0.02], w: 0.092, h: 0.086 },
      { at: [0, 0.362, 0.13], w: 0.09, h: 0.1 },
      { at: [0, 0.378, 0.195], w: 0.068, h: 0.08 },
    ],
    72,
  );
  const torso = sweep(trunkRings, { sides: 72, ends: [0.02, 0.034] });
  const tp = torso.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < tp.count; i++) {
    let [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
    const shoulder = Math.exp(-((z - 0.125) ** 2) / 0.0036) * Math.exp(-((y - 0.365) ** 2) / 0.0036);
    const haunch = Math.exp(-((z + 0.175) ** 2) / 0.004) * Math.exp(-((y - 0.37) ** 2) / 0.004);
    x *= 1 + (shoulder + haunch) * 0.09;
    tp.setXYZ(i, x, y, z);
  }
  torso.computeVertexNormals();
  k.add(torso, (_x, y) => (y < 0.31 ? shade(WHITE, 0.89) : WHITE));

  horseLeg(k, 1, 0.135, true, 0.028);
  horseLeg(k, -1, 0.135, true, -0.02);
  horseLeg(k, 1, -0.165, false, -0.03);
  horseLeg(k, -1, -0.165, false, 0.016);

  k.part("neck", [0, 0.4, 0.16], () => {
    const crest: V3[] = [
      [0, 0.448, 0.085],
      [0, 0.51, 0.122],
      [0, 0.57, 0.162],
      [0, 0.628, 0.206],
      [0, 0.686, 0.262],
    ];
    k.soft(
      (_x, y) => (y - 0.36) / 0.12,
      () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.385, 0.145], w: 0.068, h: 0.096 },
                { at: [0, 0.48, 0.205], w: 0.049, h: 0.075 },
                { at: [0, 0.57, 0.25], w: 0.039, h: 0.057 },
                { at: [0, 0.635, 0.285], w: 0.036, h: 0.047 },
              ],
              32,
            ),
            { sides: 40, ends: ["open", "open"] },
          ),
          (_x, _y, _z, n) => tone(WHITE, PEARL_SHADOW, -n.y * 0.22),
        );

        // Lush, fuller sky-blue & pearl-white mane locks cascading on both sides.
        k.add(sweep(smooth(crest.map((at, i): Ring => ({ at, w: 0.016, h: i === 0 || i === 4 ? 0.013 : 0.022 })), 24), { sides: 16, ends: [0.008, 0.008] }), SKY);
        const maneN = 14;
        for (let i = 0; i < maneN; i++) {
          const u = i / (maneN - 1);
          const idx = u * (crest.length - 1);
          const j = Math.min(crest.length - 2, Math.floor(idx));
          const f = idx - j;
          const y = crest[j]![1] + (crest[j + 1]![1] - crest[j]![1]) * f;
          const z = crest[j]![2] + (crest[j + 1]![2] - crest[j]![2]) * f;
          const drop = 0.105 + Math.sin(u * Math.PI) * 0.028;
          const wave = (i % 2 ? 0.014 : -0.004) + Math.sin(u * Math.PI) * 0.01;
          both((s) => {
            lock(
              k,
              [
                [s * 0.004, y + 0.01, z + 0.004],
                [s * 0.042, y - 0.01, z + 0.006],
                [s * 0.064, y - drop * 0.55, z - 0.014 + wave],
                [s * 0.066, y - drop, z - 0.04 + wave],
              ],
              0.03,
              i % 2 ? SKY : SKY_LIGHT,
              WHITE,
              { flat: 0.56, sides: 14, steps: 16 },
            );
          });
        }
      },
    );

    k.part("head", [0, 0.655, 0.285], () =>
      k.group({ y: 0.655, z: 0.29, rx: 0.72 }, () => {
        const headRings = smooth(
          [
            { at: [0, 0.018, -0.036], w: 0.033, h: 0.039 },
            { at: [0, 0.008, 0.016], w: 0.045, h: 0.052 },
            { at: [0, 0.008, 0.075], w: 0.033, h: 0.037 },
            { at: [0, 0.003, 0.125], w: 0.029, h: 0.031 },
            { at: [0, 0.001, 0.145], w: 0.025, h: 0.026 },
          ],
          32,
        );
        k.add(sweep(headRings, { sides: 40, ends: ["open", 0.014] }), (_x, _y, z) => (z > 0.128 ? tone(WHITE, 0xd8c6d2, (z - 0.128) * 35) : WHITE));

        // Ornate elven bridle: noseband, cheek straps, throatlatch, gold studs & bit rings.
        k.add(lathe([[1, -0.006], [1, 0.006]], 32, { ends: ["open", "open"] }), SADDLE_TRIM, { z: 0.09, y: 0.007, rx: Math.PI / 2, s: [0.035, 1, 0.039] });
        both((s) => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [s * 0.033, 0.012, 0.09], w: 0.0038 },
                  { at: [s * 0.042, 0.022, 0.035], w: 0.0038 },
                  { at: [s * 0.034, 0.036, -0.015], w: 0.0038 },
                ],
                12,
              ),
              { sides: 12, ends: ["open", "open"] },
            ),
            SADDLE_TRIM,
          );
          k.add(lathe([[0.007, -0.0018], [0.007, 0.0018]], 20), GOLD, { x: s * 0.032, y: 0.004, z: 0.122, ry: Math.PI / 2, shine: 0.8 });
          k.add(new SphereGeometry(0.0045, 12, 8), GOLD, { x: s * 0.036, y: 0.014, z: 0.092, shine: 0.8 });
          k.add(new SphereGeometry(0.014, 20, 14), 0x1c2138, { x: s * 0.041, y: 0.024, z: 0.028, s: [0.5, 1, 1.18] });
          k.add(new SphereGeometry(0.0042, 12, 8), 0xffffff, { x: s * 0.047, y: 0.029, z: 0.033, glow: true });
          k.add(new SphereGeometry(0.0052, 12, 8), 0x7e6878, { x: s * 0.018, y: 0.011, z: 0.149 });
          const baseEar: V3[][] = [
            [[s * 0.014, 0.042, -0.018], [s * 0.022, 0.044, -0.026], [s * 0.03, 0.042, -0.019]],
            [[s * 0.018, 0.072, -0.026], [s * 0.026, 0.075, -0.036], [s * 0.033, 0.071, -0.027]],
            [[s * 0.024, 0.098, -0.034], [s * 0.027, 0.102, -0.038], [s * 0.03, 0.097, -0.034]],
          ];
          const subR = (r: V3[]): V3[] => [r[0]!, mix(r[0]!, r[1]!, 0.5), r[1]!, mix(r[1]!, r[2]!, 0.5), r[2]!];
          const earRows: V3[][] = [];
          for (let i = 0; i < baseEar.length - 1; i++) {
            const r0 = subR(baseEar[i]!);
            const r1 = subR(baseEar[i + 1]!);
            earRows.push(r0);
            earRows.push(r0.map((p, idx) => mix(p, r1[idx]!, 0.5)));
          }
          earRows.push(subR(baseEar[baseEar.length - 1]!));
          if (s < 0) for (const r of earRows) r.reverse();
          k.add(sheet(earRows, 0), (_x, _y, z, n) => (n.z > 0.15 && z > -0.034 ? 0xebdae4 : WHITE));
        });

        k.group({ y: 0.062, z: 0.03, rx: -1.45 }, () => {
          k.add(plate([[0, -0.036], [0.02, 0], [0, 0.044], [-0.02, 0]], 0.006, 0.0018), GOLD, { shine: 0.85 });
          k.add(new SphereGeometry(0.0065, 16, 12), SKY, { y: 0.004, z: 0.005, s: [0.85, 1.25, 0.6], shine: 0.9 });
        });

        lock(k, [[0, 0.052, -0.006], [0.012, 0.06, 0.022], [0.02, 0.042, 0.054]], 0.015, SKY, SKY_LIGHT, { flat: 0.72, sides: 12, steps: 12 });
        lock(k, [[0, 0.05, -0.004], [-0.01, 0.056, 0.02], [-0.016, 0.04, 0.048]], 0.012, SKY_LIGHT, WHITE, { flat: 0.72, sides: 12, steps: 10 });
      }),
    );
  });

  k.part("tail", [0, 0.42, -0.24], () =>
    k.soft(
      (_x, y) => (0.44 - y) / 0.1,
      () => {
        const strands: readonly (readonly [x: number, out: number, low: number, w: number, col: number])[] = [
          [0, 0.016, 0.115, 0.038, SKY],
          [0.018, 0.01, 0.13, 0.03, SKY_LIGHT],
          [-0.018, 0.01, 0.135, 0.03, SKY_LIGHT],
          [0.03, 0.002, 0.155, 0.026, SKY],
          [-0.03, 0.002, 0.165, 0.026, SKY],
          [0.01, 0.022, 0.16, 0.024, WHITE],
          [-0.01, 0.02, 0.17, 0.024, WHITE],
          [0.024, 0.016, 0.145, 0.02, SKY_LIGHT],
          [-0.024, 0.014, 0.15, 0.02, SKY_LIGHT],
        ];
        for (const [x, out, low, w, col] of strands) {
          lock(
            k,
            [
              [0, 0.43, -0.226],
              [x * 0.35, 0.432, -0.278],
              [x * 0.72, 0.35, -0.324 - out],
              [x * 0.96, 0.24, -0.328 - out],
              [x * 0.85, low, -0.335 - out],
            ],
            w,
            col,
            WHITE,
            { flat: 0.78, sides: 14, steps: 20, ridge: 0.12 },
          );
        }
      },
    ),
  );

  // Royal banner-colored saddle blanket with folded edge, gold trim, saddle & stirrups, and ornate chest strap.
  const [bY, bZ, bHalf, bHigh, bDrop, bLong] = [0.37, 0.02, 0.106, 0.112, 0.09, 0.19];
  const across = Array.from({ length: 25 }, (_, i) => 1 - (i / 24) * 2);
  const rows = Array.from({ length: 15 }, (_, i) => i / 7 - 1).map((e, i) =>
    across.map((a): V3 => {
      const t = Math.abs(a);
      const fold = t > 0.74 ? Math.sin(e * Math.PI * 2 + i * 0.5) * 0.004 : 0;
      if (t > 0.74) return [Math.sign(a) * (bHalf * 1.02 + fold), bY - ((t - 0.74) / 0.26) * bDrop, bZ + (e * bLong) / 2];
      const turn = (a / 0.74) * (Math.PI / 2);
      return [Math.sin(turn) * bHalf, bY + Math.cos(turn) * bHigh, bZ + (e * bLong) / 2];
    }),
  );
  k.add(sheet(rows, 0), (_x, py) => (py < bY - bDrop + 0.028 ? ELVEN_GOLD : banner), { crisp: true });

  k.add(
    sweep(
      smooth(
        [
          { at: [0, 0.492, -0.055], w: 0.062, h: 0.024 },
          { at: [0, 0.474, 0.018], w: 0.065, h: 0.019 },
          { at: [0, 0.494, 0.092], w: 0.048, h: 0.024 },
        ],
        22,
      ),
      { sides: 24, ends: [0.012, 0.012] },
    ),
    (_x, y) => (y > 0.496 ? ELVEN_GOLD : SADDLE_LEATHER),
  );

  both((s) => {
    k.add(
      sweep(
        [
          { at: [s * 0.072, 0.47, 0.03], w: 0.007, h: 0.003 },
          { at: [s * 0.114, 0.37, 0.034], w: 0.006, h: 0.003 },
          { at: [s * 0.12, 0.275, 0.038], w: 0.0055, h: 0.003 },
        ],
        { sides: 10, ends: ["open", "open"] },
      ),
      SADDLE_TRIM,
    );
    k.add(lathe([[0.016, -0.004], [0.018, 0.004]], 22, { ends: ["open", "open"] }), SILVER, { x: s * 0.12, y: 0.268, z: 0.038, ry: Math.PI / 2, shine: 0.8 });
  });

  const turns = Array.from({ length: 17 }, (_, i) => -1.6 + (i / 16) * 3.2);
  const strapAt = (a: number, dy: number): V3 => [Math.sin(a) * 0.1, 0.37 + dy + Math.abs(a) * 0.02, 0.115 + Math.cos(a) * 0.125];
  k.add(sheet([-0.015, -0.0075, 0, 0.0075, 0.015].map((dy) => turns.map((a) => strapAt(a, dy))), 0), 0xf0d890, { shine: 0.55 });
  k.add(lathe([[0.022, -0.004], [0.02, 0.004]], 24), GOLD, { y: 0.37, z: 0.242, rx: Math.PI / 2, shine: 0.75 });
  k.add(new SphereGeometry(0.016, 18, 12), banner, { y: 0.37, z: 0.249, s: [0.9, 1, 0.55], shine: 0.4 });
  both((s) => k.add(new SphereGeometry(0.012, 16, 10), GOLD, { x: strapAt(0.8, 0)[0] * s * 1.03, y: strapAt(0.8, 0)[1], z: strapAt(0.8, 0)[2] + 0.004, shine: 0.75 }));
}

/** Cambered, five-column feather with central rachis ridge and high translucency. */
function buildFeather(
  k: Kit,
  s: 1 | -1,
  from: V3,
  way: V3,
  long: number,
  w: number,
  face: V3,
  baseCol: number,
  tipCol: number,
  bend = -0.025,
): void {
  const d = new Vector3(...way).normalize();
  const side = new Vector3().crossVectors(d, new Vector3(...face)).normalize();
  const up = new Vector3().crossVectors(side, d);
  const profile: readonly [number, number][] = [
    [0, 0.48],
    [0.08, 0.64],
    [0.16, 0.78],
    [0.24, 0.89],
    [0.33, 0.96],
    [0.42, 1],
    [0.51, 0.99],
    [0.6, 0.97],
    [0.69, 0.94],
    [0.77, 0.85],
    [0.84, 0.72],
    [0.9, 0.56],
    [0.96, 0.32],
    [1, 0.1],
  ];
  const rows = profile.map(([t, wide]) => {
    const p = new Vector3(...from).addScaledVector(d, long * t).addScaledVector(up, bend * t * t);
    return [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((e): V3 => {
      const arch = e === 0 ? w * 0.1 * (1 - t * 0.5) : Math.abs(e) < 0.8 ? w * 0.03 * (1 - t * 0.4) : -w * 0.05 * wide;
      return p.clone().addScaledVector(side, e * w * wide).addScaledVector(up, arch).toArray();
    });
  });
  if (s < 0) for (const r of rows) r.reverse();
  k.add(
    sheet(rows, 0),
    (x, y, z) => {
      const along = ((x - from[0]) * d.x + (y - from[1]) * d.y + (z - from[2]) * d.z) / long;
      return along > 0.74 ? tone(baseCol, tipCol, (along - 0.74) * 3.8) : tone(shade(baseCol, 0.95), baseCol, Math.min(1, along * 1.6));
    },
    { thin: 0.7 },
  );
}

function buildWing(k: Kit, s: 1 | -1): void {
  const mirror = (p: V3): V3 => [s * p[0], p[1], p[2]];
  const root: V3 = [0.07, 0.44, -0.07];
  const elbowPt: V3 = [0.2, 0.61, -0.12];
  const wrist: V3 = [0.33, 0.83, -0.09];
  const hand: V3 = [0.4, 0.95, -0.13];
  const first: V3 = [0.5, 0.85, -0.5];
  const middle: V3 = [0.42, 0.05, -1];
  const last: V3 = [0.2, -0.42, -0.9];
  const long: V3 = [0.3, 0.33, 0.24];

  const span = new Vector3(...wrist).sub(new Vector3(...root));
  const face = new Vector3().crossVectors(span, new Vector3(...middle)).normalize();
  if (face.x > 0) face.negate();
  const n: V3 = [face.x, face.y, face.z];
  const off = (p: V3, by: number): V3 => [p[0] + n[0] * by, p[1] + n[1] * by, p[2] + n[2] * by];
  const lay = (from: V3, way: V3, l: number, w: number, layer: number, baseCol: number, tipCol: number, bend = -0.025): void => {
    buildFeather(k, s, mirror(off(from, layer)), mirror(way), l, w, mirror(n), baseCol, tipCol, bend);
  };

  k.part(s > 0 ? "wingL" : "wingR", mirror(root), () => {
    k.add(
      sweep(
        smooth(
          [
            { at: mirror(root), w: 0.035, h: 0.052 },
            { at: mirror(elbowPt), w: 0.027, h: 0.036 },
            { at: mirror(wrist), w: 0.021, h: 0.027 },
          ],
          20,
        ),
        { sides: 24, ends: [0.02, 0.012], side: [0, 0, 1] },
      ),
      WHITE,
    );

    const armPt = (t: number): V3 => (t < 0.5 ? mix(root, elbowPt, t * 2) : mix(elbowPt, wrist, t * 2 - 1));
    for (let i = 0; i < 16; i++) {
      const t = (i + 0.5) / 16;
      lay(armPt(t), mix(last, middle, t), long[2] + (long[1] - long[2]) * t, 0.032, i * 0.001, 0xf2f5fc, SKY);
    }
    for (const side of [1, -1]) {
      for (let i = 0; i < 12; i++) {
        const t = (i + 0.5) / 12;
        lay(armPt(t), mix(last, middle, t), (long[2] + (long[1] - long[2]) * t) * 0.52, 0.034, side * 0.016, WHITE, SKY_LIGHT, -0.008);
      }
      for (let i = 0; i < 9; i++) {
        const t = (i + 0.5) / 9;
        lay(armPt(t), mix(last, middle, t), (long[2] + (long[1] - long[2]) * t) * 0.3, 0.032, side * 0.026, WHITE, WHITE, -0.004);
      }
    }

    k.part(s > 0 ? "tipL" : "tipR", mirror(wrist), () => {
      k.add(
        sweep(
          smooth(
            [
              { at: mirror(wrist), w: 0.021, h: 0.027 },
              { at: mirror(hand), w: 0.011, h: 0.015 },
            ],
            14,
          ),
          { sides: 20, ends: [0.012, 0.012], side: [0, 0, 1] },
        ),
        WHITE,
      );
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        lay(mix(wrist, hand, t), mix(middle, first, t), long[1] + (long[0] - long[1]) * t, 0.029, 0.012 - i * 0.0008, 0xf2f5fc, SKY);
      }
      for (const side of [1, -1]) {
        for (let i = 0; i < 10; i++) {
          const t = i / 9;
          lay(mix(wrist, hand, t), mix(middle, first, t), (long[1] + (long[0] - long[1]) * t) * 0.46, 0.032, side * 0.018, WHITE, SKY_LIGHT, -0.008);
        }
      }
    });
  });
}

function buildRiderHead(k: Kit): void {
  inHead(k, m, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.082, 0.016], w: 0.02, h: 0.019 },
            { at: [0, -0.064, 0.01], w: 0.04, h: 0.042 },
            { at: [0, -0.026, 0.004], w: 0.059, h: 0.06 },
            { at: [0, 0.02, 0], w: 0.065, h: 0.065 },
            { at: [0, 0.058, -0.004], w: 0.05, h: 0.052 },
          ],
          22,
        ),
        { sides: 36, ends: [0.006, 0.016] },
      ),
      rosy(SKIN),
    );
    k.add(sweep([{ at: [0, -0.12, -0.01], w: 0.031 }, { at: [0, -0.05, -0.004], w: 0.028 }], { sides: 18, ends: ["open", "open"] }), shade(SKIN, 0.86));
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.012, 0.061], w: 0.005, h: 0.005 },
            { at: [0, -0.01, 0.069], w: 0.0065, h: 0.008 },
            { at: [0, -0.023, 0.072], w: 0.009, h: 0.008 },
            { at: [0, -0.03, 0.065], w: 0.006, h: 0.006 },
          ],
          12,
        ),
        { sides: 14, ends: ["open", 0.002] },
      ),
      shade(SKIN, 0.96),
    );
    k.add(
      sweep(
        [-0.015, -0.008, -0.004, 0, 0.004, 0.008, 0.015].map((x): { at: V3; w: number } => ({
          at: [x, -0.044 + Math.abs(x) * 0.09, 0.059 - x * x * 14],
          w: Math.abs(x) > 0.009 ? 0.001 : 0.0028,
        })),
        { sides: 10, ends: ["open", "open"], side: [0, 1, 0] },
      ),
      0xc8826b,
    );

    both((s) => {
      k.add(new SphereGeometry(0.0115, 18, 14), 0xf4eee4, { x: s * 0.026, y: 0.001, z: 0.056, s: [1.05, 0.95, 0.55] });
      k.add(new SphereGeometry(0.0082, 18, 12), 0x24553a, { x: s * 0.026, y: 0.001, z: 0.0595, s: [0.9, 1.05, 0.5] });
      k.add(new SphereGeometry(0.0032, 10, 8), 0xffffff, { x: s * 0.026 + 0.0035, y: 0.005, z: 0.063 });
      k.add(
        sweep(
          smooth(
            [-1, 0, 1].map((t): { at: V3; w: number; h: number } => ({
              at: [s * 0.026 + t * 0.013, 0.013 - Math.abs(t) * 0.004, 0.059 - Math.abs(t) * 0.005],
              w: 0.0028,
              h: 0.003,
            })),
            8,
          ),
          { sides: 10, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        shade(HAIR, 0.8),
      );

      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.056, -0.014, -0.002], w: 0.017, h: 0.007 },
              { at: [s * 0.1, 0.014, -0.02], w: 0.014, h: 0.006 },
              { at: [s * 0.148, 0.066, -0.046], w: 0.002, h: 0.002 },
            ],
            14,
          ),
          { sides: 14, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        SKIN,
      );
    });

    // Cohesive, fuller golden hair sweeping smoothly down over the shoulders & collar.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.2, -0.036], w: 0.036, h: 0.016 },
            { at: [0, -0.11, -0.042], w: 0.064, h: 0.028 },
            { at: [0, -0.02, -0.024], w: 0.072, h: 0.05 },
            { at: [0, 0.032, -0.01], w: 0.074, h: 0.068 },
            { at: [0, 0.066, -0.002], w: 0.06, h: 0.062 },
            { at: [0, 0.086, -0.004], w: 0.026, h: 0.03 },
          ],
          24,
        ),
        { sides: 36, ends: [0.008, 0.006] },
      ),
      HAIR,
    );
    for (const [x0, x1, x2, z0, drop, w, col] of [
      [0.018, 0.032, 0.028, -0.042, -0.2, 0.026, HAIR_LIGHT],
      [-0.018, -0.032, -0.028, -0.042, -0.2, 0.026, HAIR_LIGHT],
      [0.044, 0.062, 0.052, -0.024, -0.185, 0.024, HAIR],
      [-0.044, -0.062, -0.052, -0.024, -0.185, 0.024, HAIR],
      [0.058, 0.068, 0.058, 0.004, -0.135, 0.018, HAIR_LIGHT],
      [-0.058, -0.068, -0.058, 0.004, -0.135, 0.018, HAIR_LIGHT],
      [0.03, 0.046, 0.04, -0.034, -0.19, 0.02, HAIR_LIGHT],
      [-0.03, -0.046, -0.04, -0.034, -0.19, 0.02, HAIR_LIGHT],
    ] as const) {
      lock(
        k,
        [
          [x0, 0.056, z0 + 0.018],
          [x1, -0.01, z0 - 0.006],
          [x2, drop * 0.65, z0 - 0.012],
          [x2 * 0.85, drop, z0 - 0.004],
        ],
        w,
        col,
        HAIR_LIGHT,
        { flat: 0.56, sides: 14, steps: 16 },
      );
    }

    // Sculpted silver circlet with raised leaf crest and sky gem.
    k.add(lathe([[0.072, 0.024], [0.076, 0.032], [0.073, 0.042]], 40, { ends: ["open", "open"] }), STEEL, { z: -0.005, s: [1.09, 1, 1.12], shine: 0.9 });
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.014, 0.075], w: 0.006, h: 0.004 },
            { at: [0, 0.038, 0.081], w: 0.012, h: 0.005 },
            { at: [0, 0.066, 0.074], w: 0.002, h: 0.002 },
          ],
          16,
        ),
        { sides: 14, ends: ["open", "open"], side: [1, 0, 0] },
      ),
      STEEL,
      { shine: 0.9 },
    );
    k.add(new SphereGeometry(0.0055, 16, 12), SKY, { y: 0.036, z: 0.084, s: [0.8, 1.3, 0.6], shine: 0.9 });
  });
}

function buildRiderHand(k: Kit, at: V3, from: V3): void {
  const size = 0.026 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.8, 18, 12), SKIN, { x: c * 0.28, z: d * 0.28 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      k.add(
        sweep(
          [0, 0.18, 0.35, 0.52, 0.7, 0.85, 1].map((t) => {
            const e = wrist + a + (b - a) * t;
            return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r] as V3, w: w * (1 - t * 0.2) };
          }),
          { sides: 12, ends: ["open", w * 0.45], side: [0, 1, 0] },
        ),
        shade(SKIN, 1.02),
      );
    };
    [-0.62, -0.2, 0.22, 0.62].forEach((y, i) => finger(y, 0.7, 3.8 - Math.abs(i - 1.5) * 0.15, 0.82, 0.23));
    finger(0.55, -0.4, -2.0, 0.88, 0.23, 0.14);
  });
}

function buildRiderBow(k: Kit): void {
  const { tip, back, wood, recurve = 0, yaw = 0, thick = 1, fletch = 0xc8402f } = BOW;
  const nock = -back - SLACK;
  k.group({ ry: yaw }, () => {
    const depth = 0.018 + recurve + back - 0.012;
    const at = (t: number): V3 => [0, t * tip, 0.012 - depth * t * t + (Math.abs(t) > 0.9 ? recurve : 0)];
    const bowRings = smooth(
      [-1, -0.78, -0.42, 0, 0.42, 0.78, 1].map((t) => ({
        at: at(t),
        w: (0.0155 - Math.abs(t) * 0.006) * thick,
        h: (0.0135 - Math.abs(t) * 0.005) * thick,
      })),
      32,
    );
    k.add(sweep(bowRings, { sides: 20, ends: [0.01, 0.01] }), (_x, y) => (Math.abs(y) > tip * 0.86 ? ELVEN_GOLD : wood));
    k.add(lathe([[0.0195, -0.032], [0.0195, 0.032]], 24), DARK_LEATHER, { z: 0.012 });
    k.part("string", [0, 0, nock], () => {
      k.soft(
        (_x, y) => 1 - Math.abs(y) / tip,
        () => {
          for (const s of [-1, 1]) k.add(sweep([{ at: [0, 0, nock], w: 0.0036 }, { at: [0, s * tip, -back], w: 0.0036 }], { sides: 10, ends: ["open", "open"] }), 0xf4eedd);
        },
      );
      k.part("arrow", [0, 0, nock], () => {
        k.add(sweep([{ at: [0, 0, nock], w: 0.006 }, { at: [0, 0.004, 0.09], w: 0.006 }], { sides: 14 }), CREAM);
        k.add(shape.cone(0.0165, 0.052, 14), STEEL, { y: 0.004, z: 0.112, rx: Math.PI / 2, shine: 0.85 });
        k.add(shape.box(0.032, 0.0045, 0.042), fletch, { z: nock + 0.03 }).add(shape.box(0.0045, 0.032, 0.042), fletch, { z: nock + 0.03 });
      });
    });
  });
}

function buildRider(k: Kit, banner: number): void {
  const stance = { ...BOWMEN.stance, twist: TWIST, ...drawn(m, TWIST, [0.105, m.shoulder.y + 0.012, 0.224], BOW) };
  const reach = m.upper + m.fore;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0], TWIST);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -TWIST);
  };
  const hands = { R: target(-1, stance.handR), L: target(1, stance.handL) };
  const hintR = turned(stance.elbowR, -TWIST);
  const hintL = turned(stance.elbowL, -TWIST);
  const trunkTurn = -TWIST * 0.3;

  k.group({ y: SEAT.y - m.hip.y, z: SEAT.z }, () => {
    k.part("rider", [0, m.hip.y, 0], () => {
      // Smooth 28-sided riding thighs & sculpted elven boots.
      both((side) => {
        const hip: V3 = [side * m.hip.x, m.hip.y + 0.01, 0];
        const { mid, end } = elbow(hip, [side * SEAT.spread, m.hip.y - (m.thigh + m.shin) * 0.72, 0.03], m.thigh, m.shin, [side * 0.5, 0.2, 1]);
        k.add(
          sweep(
            smooth(
              [
                { at: lerp(hip, mid, -0.1), w: 0.042 * m.leg },
                { at: lerp(hip, mid, 0.4), w: 0.041 * m.leg },
                { at: lerp(hip, mid, 0.8), w: 0.036 * m.leg },
                { at: lerp(hip, mid, 1.05), w: 0.033 * m.leg },
              ],
              12,
            ),
            { sides: 28, ends: [0.018, 0.015] },
          ),
          LEGS_COL,
        );

        const [x, y, z] = end;
        const top: V3 = [mid[0], mid[1] - 0.004, mid[2]];
        const on = (t: number, w: number, back = 0): { at: V3; w: number } => ({
          at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back],
          w: w * m.leg,
        });
        k.add(sweep(smooth([on(-0.12, 0.026), on(0.05, 0.027), on(0.3, 0.03), on(0.65, 0.034, 0.002)], 10), { sides: 28, ends: ["open", "open"] }), SADDLE_TRIM);
        k.add(sweep(smooth([on(0.6, 0.037), on(0.68, 0.04), on(0.95, 0.041), on(1, 0.035)], 8), { sides: 28, ends: ["open", "open"] }), shade(SADDLE_TRIM, 1.18));
        k.group({ x, y: y - 0.04 * m.unit, z, ry: Math.sign(x) * 0.22, s: m.unit }, () => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, 0.022, -0.028], w: 0.019 * m.leg, h: 0.019 },
                  { at: [0, 0.025, 0.004], w: 0.026 * m.leg, h: 0.024 },
                  { at: [0, 0.016, 0.048], w: 0.025 * m.leg, h: 0.015 },
                ],
                14,
              ),
              { sides: 24, ends: [0.008, 0.012], square: 2.5 },
            ),
            shade(SADDLE_TRIM, 0.9),
          );
        });
      });

      k.part("chest", [0, m.waist.y, 0], () => {
        // Soft-jointed sculpted elven tunic & belt.
        k.soft(
          (_x, y) => (y - m.waist.y + 0.02) / 0.06,
          () =>
            k.group({ ry: TWIST * 0.7 }, () => {
              const hem = m.waist.y - 0.045 * m.unit;
              const rings = smooth(
                [
                  { at: [0, hem, 0] as V3, w: m.waist.w * 1.18, h: m.waist.h * 1.18 },
                  { at: [0, m.waist.y, 0], w: m.waist.w, h: m.waist.h },
                  { at: [0, m.chest.y, 0.003], w: m.chest.w, h: m.chest.h },
                  { at: [0, m.shoulder.y + 0.004, 0], w: m.chest.w * 0.96, h: m.chest.h * 0.86 },
                  { at: [0, m.shoulder.y + 0.036 * m.unit, 0], w: 0.04 * m.unit, h: 0.036 * m.unit },
                ],
                26,
              );
              k.add(sweep(rings, { sides: 44, ends: ["open", "open"], square: 2.3 }), (_x, y) => (y > m.shoulder.y + 0.026 * m.unit ? ELVEN_GOLD : banner), { crisp: true });
              k.add(
                lathe([[1.0, -0.013 * m.unit], [1.06, -0.01 * m.unit], [1.06, 0.01 * m.unit], [1.0, 0.013 * m.unit]], 40, { square: 2.3, ends: ["open", "open"] }),
                HIGH_ELVES.cloth.belt,
                { y: m.waist.y, s: [m.waist.w * 1.05, 1, m.waist.h * 1.05] },
              );
              k.add(plate([[0, -0.016], [0.016, 0], [0, 0.016], [-0.016, 0]], 0.006, 0.0015), SILVER, { y: m.waist.y, z: m.waist.h * 1.12, s: m.unit, shine: 0.85 });
            }),
        );

        k.group({ ry: TWIST }, () => {
          // Baldric strap & elven chest brooch over the tunic.
          const band = (dy: number): V3[] => [
            [-m.chest.w * 0.74, m.shoulder.y + 0.02 + dy, 0],
            ...([-0.6, -0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45, 0.6, 0.73, 0.86] as const).map((x, i): V3 => {
              const y = m.shoulder.y - 0.006 + ((m.waist.y + 0.006 - m.shoulder.y) * (i + 0.4)) / 10.4;
              const t = Math.min(1, (y - m.waist.y) / (m.chest.y - m.waist.y));
              const [w, h] = [m.waist.w + (m.chest.w - m.waist.w) * t, m.waist.h + (m.chest.h - m.waist.h) * t];
              return [x * w * 1.05, y + dy, (1 - Math.abs(x) ** 2.3) ** (1 / 2.3) * h * 1.12 + 0.002];
            }),
          ];
          k.add(sheet([band(0.011), band(0), band(-0.011)], 0), LEATHER);

          // Pleated banner-colored elven cape with gold border & shoulder brooches.
          const u = m.unit;
          const top = m.shoulder.y + 0.022 * u;
          const cols = Array.from({ length: 13 }, (_, i) => (i / 6) - 1);
          const row = (t: number): V3[] =>
            cols.map((a, i): V3 => {
              const w = m.chest.w * 1.12 + (0.105 * u - m.chest.w * 1.12) * t ** 0.8;
              const deep = (m.chest.h * 1.02 + 0.012 * u) * (1 - 0.75 * a * a * (1 - t * 0.7));
              return [a * w, top - 0.15 * u * t - Math.abs(a) * 0.012 * (1 - t), -deep - 0.07 * u * t ** 1.4 + (i % 2 ? 0.014 : -0.01) * u * t];
            });
          k.group({ ry: trunkTurn * 2.2 }, () => {
            k.soft(
              (_x, y) => 1 - (top - y) / Math.max(0.01, 0.05 * u * 6),
              () => {
                k.add(
                  sheet(Array.from({ length: 12 }, (_, i) => i / 11).map(row), 0),
                  (_x, y) => (y < top - 0.15 * u * 0.92 ? ELVEN_GOLD : shade(banner, 0.92)),
                  { crisp: true, thin: 0.25 },
                );
              },
            );
            both((s) => k.add(new SphereGeometry(0.01, 16, 12), SILVER, { x: s * m.chest.w * 0.86, y: m.shoulder.y + 0.016, z: m.chest.h * 0.75, shine: 0.85 }));
          });

          // Ornate quiver angled outside the cape & hair.
          k.group({ x: -m.chest.w * 0.45, y: m.chest.y + 0.02, z: -m.chest.h - 0.055, rz: 0.44, rx: -0.18, s: u }, () => {
            k.add(lathe([[0.025, -0.1], [0.032, -0.01], [0.037, 0.07]], 28), SADDLE_TRIM);
            k.add(lathe([[0.04, 0.052], [0.04, 0.074]], 28, { ends: ["open", 0] }), ELVEN_GOLD, { shine: 0.6 });
            for (const [x, z, h] of [[-0.016, 0.006, 0.006], [0.014, 0.012, 0], [0.004, -0.014, 0.012], [-0.006, 0.014, 0.003], [0.014, -0.008, 0.009]] as const) {
              k.add(sweep([{ at: [x, 0.07, z], w: 0.004 }, { at: [x, 0.11 + h, z], w: 0.0038 }], { sides: 10, ends: ["open", "open"] }), WOOD);
              k.add(plate([[-0.012, -0.024], [0.012, -0.024], [0.012, 0.018], [0, 0.028], [-0.012, 0.018]], 0.004), h > 0.01 ? CREAM : 0xffffff, { x, y: 0.128 + h, z, ry: 0.5 });
            }
          });

          // Rider head.
          k.group({ ry: -TWIST }, () => buildRiderHead(k));

          // Smooth 28-sided rider arms with gold-edged elven vambraces.
          const buildArm = (side: 1 | -1, hand: V3, hint: V3, hold: () => void): void => {
            const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, m.shoulder.z ?? 0];
            const { mid, end } = elbow(shoulder, hand, m.upper, m.fore, hint);
            const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * m.arm });
            const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * m.arm });
            const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
            const size = Math.hypot(...way) || 1;
            const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
            const past = (x: number, y: number, z: number): number => ((x - mid[0]) * (end[0] - mid[0]) + (y - mid[1]) * (end[1] - mid[1]) + (z - mid[2]) * (end[2] - mid[2])) / (m.fore * m.fore);

            k.part(side > 0 ? "armL" : "armR", shoulder, () => {
              k.part(side > 0 ? "foreL" : "foreR", mid, () => {
                k.soft(bent, () => {
                  k.add(sweep(smooth([up(-0.12, 0.036), up(0.35, 0.035), up(0.84, 0.031), down(0.24, 0.03)], 16), { sides: 28, ends: [0.012 * m.arm, "open"] }), SLEEVE);
                  k.add(
                    sweep(
                      smooth(
                        [
                          down(0.14, 0.0345),
                          down(0.2, 0.0365),
                          down(0.5, 0.032),
                          down(0.8, 0.0255),
                          down(0.85, 0.0285),
                        ],
                        14,
                      ),
                      { sides: 28, ends: ["open", "open"] },
                    ),
                    (x, y, z) => {
                      const t = past(x, y, z);
                      return t < 0.19 || t > 0.8 ? ELVEN_GOLD : SADDLE_TRIM;
                    },
                    { crisp: true },
                  );
                });
                buildRiderHand(k, end, mid);
                hold();
              });
            });
          };

          buildArm(-1, hands.R, hintR, () => {});
          buildArm(1, hands.L, hintL, () => {
            k.group({ x: hands.L[0], y: hands.L[1], z: hands.L[2], ry: -TWIST, s: m.unit }, () => buildRiderBow(k));
          });
        });
      });
    });
  });
}

function buildPegasai(k: Kit, banner: number): void {
  buildHorse(k, banner);
  both((s) => buildWing(k, s));
  buildRider(k, banner);
}

export const pegasai: Finished = {
  ...finished("pegasai")!,
  build: buildPegasai,
};
