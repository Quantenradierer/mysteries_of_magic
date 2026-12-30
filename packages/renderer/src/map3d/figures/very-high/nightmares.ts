// Very-high-detail Nightmares (~8x geometric resolution): muscular demonic winged steed with
// 68-sided sculpted rib striations, 13-spike serrated dorsal spine, 36-sided articulated legs
// with graduated fetlock spurs and cloven ember-cracked hooves, multi-layered 18-sided
// swirling violet flame mane, tail and hoof fires, 52-sided sculpted skull with nasal ridge
// plates, swept brow ridges, full fangs, cupped ears and glowing ember eyes/nostrils, and
// 21x21 pleated veined bat wings with sculpted knuckle joints and hooked claws.
import { BufferAttribute, SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, type Paint, shape } from "../../kit";
import { type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { mix } from "../body";
import type { Finished } from "../finished";
import { type FlameLook, VIOLET_FIRE } from "../flame";
import { followsFinger, hide, nearBone, tone } from "../pelt";
import { both, shade } from "../soldier";

const COAT = 0x4f4966;
const SHEEN = 0x7c74a6;
const DARK = 0x413c4e;
const HOOF = 0x6a5f7e;
const SPIKE = 0x9a93ad;
const FANG = 0xe6dff0;
const HOT: FlameLook = { hot: 0xffe3ff, mid: 0xd873ff, tip: 0x8c38ee };
const SIZE = 1.3;

const coat = hide(SHEEN, COAT, DARK);

const blend = (a: number, b: number, t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  const part = (s: number): number => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s;
  return part(16) | part(8) | part(0);
};

/** Undulating, multi-ring tongue of fire from `foot` to `tip`, with ridged flame cross-section. */
function highFlame(
  k: Kit,
  foot: V3,
  tip: V3,
  w: number,
  look: FlameLook,
  bow: V3 = [0, 0, 0],
  {
    sides = 22,
    steps = 26,
    curl = [0, 0, 0] as V3,
    flute = 0.16,
  }: {
    sides?: number;
    steps?: number;
    curl?: V3;
    flute?: number;
  } = {},
): void {
  const at = (t: number): V3 => {
    const b = Math.sin(t * Math.PI);
    const s = Math.sin(t * Math.PI * 2) * t;
    return [
      foot[0] + (tip[0] - foot[0]) * t + bow[0] * b + curl[0] * s,
      foot[1] + (tip[1] - foot[1]) * t + bow[1] * b + curl[1] * s,
      foot[2] + (tip[2] - foot[2]) * t + bow[2] * b + curl[2] * s,
    ];
  };
  const long = Math.hypot(tip[0] - foot[0], tip[1] - foot[1], tip[2] - foot[2]) || 1;
  const along = Math.abs(tip[0] - foot[0]) > long * 0.8;
  const rings: Ring[] = Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1);
    const r = i === steps - 1 ? w * 0.03 : w * (0.62 + Math.sin(Math.min(1, t * 1.35) * Math.PI) * 0.42) * (1 - t * 0.65);
    return { at: at(t), w: Math.max(0.001, r) };
  });
  const g = sweep(rings, { sides, ends: [w * 0.3, "open"], side: along ? [0, 0, 1] : [1, 0, 0] });
  if (flute > 0 && sides >= 6) {
    const p = g.getAttribute("position") as BufferAttribute;
    for (let j = 0; j < rings.length - 1; j++) {
      const [cx, cy, cz] = rings[j]!.at;
      const twist = j * 0.35;
      for (let i = 0; i < sides; i++) {
        const f = 1 + flute * Math.cos((i / sides) * Math.PI * 4 + twist);
        const idx = j * sides + i;
        p.setXYZ(idx, cx + (p.getX(idx) - cx) * f, cy + (p.getY(idx) - cy) * f, cz + (p.getZ(idx) - cz) * f);
      }
    }
    g.computeVertexNormals();
  }
  k.add(
    g,
    (x, y, z) => {
      const t = Math.hypot(x - foot[0], y - foot[1], z - foot[2]) / long;
      return t < 0.2 ? look.hot : t < 0.48 ? look.mid : look.tip;
    },
    { glow: true },
  );
}

function buildSteed(k: Kit): void {
  // Muscular demonic barrel with sculpted withers, croup, gaunt ribcage striations, and shoulder/haunch contours.
  const trunkRings = smooth(
    [
      { at: [0, 0.38, -0.245], w: 0.049, h: 0.054 },
      { at: [0, 0.376, -0.2], w: 0.09, h: 0.09 },
      { at: [0, 0.37, -0.12], w: 0.1, h: 0.096 },
      { at: [0, 0.36, -0.02], w: 0.091, h: 0.086 },
      { at: [0, 0.362, 0.08], w: 0.096, h: 0.096 },
      { at: [0, 0.372, 0.15], w: 0.092, h: 0.102 },
      { at: [0, 0.385, 0.2], w: 0.067, h: 0.078 },
    ],
    80,
  );
  const torso = sweep(trunkRings, { sides: 84, ends: [0.022, 0.032] });
  const tp = torso.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < tp.count; i++) {
    let [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
    const shoulder = Math.exp(-((z - 0.13) ** 2) / 0.0036) * Math.exp(-((y - 0.37) ** 2) / 0.0036);
    const haunch = Math.exp(-((z + 0.18) ** 2) / 0.004) * Math.exp(-((y - 0.375) ** 2) / 0.004);
    const scapula = Math.exp(-((z - 0.115) ** 2) / 0.0018) * Math.max(0, 1 - Math.abs(y - 0.405) / 0.055) * (Math.abs(x) > 0.04 ? 1 : 0);
    const hipRidge = Math.exp(-((z + 0.17) ** 2) / 0.002) * Math.max(0, 1 - Math.abs(y - 0.415) / 0.05) * (Math.abs(x) > 0.04 ? 1 : 0);
    const ribBand =
      z > -0.09 && z < 0.08 && Math.abs(x) > 0.05 && y < 0.42 && y > 0.29
        ? Math.sin(z * 135) * 0.005 * Math.exp(-((y - 0.355) ** 2) / 0.0028)
        : 0;
    const spine = y > 0.43 ? Math.max(0, 1 - Math.abs(x) / 0.035) * 0.012 : 0;
    x *= 1 + (shoulder + haunch) * 0.11 + (scapula + hipRidge) * 0.08 + ribBand * 14;
    y += spine;
    tp.setXYZ(i, x, y, z);
  }
  torso.computeVertexNormals();
  k.add(torso, coat);

  // Curved dorsal spine spikes rooted naturally into the back.
  for (let i = 0; i < 13; i++) {
    const t = i / 12;
    const z = 0.09 - t * 0.3;
    const y = 0.452 - Math.sin(t * Math.PI) * 0.006;
    const h = 0.018 + Math.sin(t * Math.PI) * 0.012;
    k.add(
      sweep(
        smooth(
          [
            { at: [0, y - 0.012, z + 0.014], w: 0.008, h: 0.013 },
            { at: [0, y + h * 0.5, z - 0.006], w: 0.0045, h: 0.008 },
            { at: [0, y + h, z - 0.024], w: 0.0015, h: 0.0015 },
          ],
          12,
        ),
        { sides: 14, ends: ["open", "open"], side: [1, 0, 0] },
      ),
      (_x, py) => tone(COAT, SPIKE, Math.min(1, (py - y + 0.006) / h)),
      { shine: 0.35 },
    );
  }

  // Four legs in exact steed.ts order: side = 1 (front, back), then side = -1 (front, back).
  for (const side of [1, -1] as const) {
    for (const front of [true, false]) {
      const z = front ? 0.135 : -0.165;
      const top: V3 = [side * 0.056, front ? 0.35 : 0.36, z];
      const knee: V3 = front
        ? side > 0
          ? [0.07, 0.235, 0.255]
          : [-0.07, 0.19, 0.2]
        : side > 0
          ? [0.07, 0.185, -0.215]
          : [-0.07, 0.175, -0.175];
      const hoof: V3 = front
        ? side > 0
          ? [0.072, 0.115, 0.2]
          : [-0.072, 0.075, 0.135]
        : side > 0
          ? [0.072, 0.07, -0.27]
          : [-0.072, 0.055, -0.205];
      const [upper, lower] = front
        ? ([side > 0 ? "legL" : "legR", side > 0 ? "shinL" : "shinR"] as const)
        : ([side > 0 ? "legBL" : "legBR", side > 0 ? "shinBL" : "shinBR"] as const);

      k.part(upper, top, () => {
        const upperRings = smooth(
          [
            { at: mix(top, knee, -0.12), w: 0.03, h: front ? 0.049 : 0.067 },
            { at: mix(top, knee, 0.28), w: 0.043, h: front ? 0.05 : 0.065 },
            { at: mix(top, knee, 0.68), w: 0.031, h: 0.036 },
            { at: knee, w: 0.0265, h: 0.029 },
          ],
          28,
        );
        k.add(sweep(upperRings, { sides: 36, ends: ["open", 0.012] }), coat);

        k.part(lower, knee, () => {
          const lowerRings = smooth(
            [
              { at: mix(knee, hoof, -0.04), w: 0.026, h: 0.0275 },
              { at: mix(knee, hoof, 0.55), w: 0.0195, h: 0.0205 },
              { at: mix(knee, hoof, 0.88), w: 0.0275, h: 0.0295 },
              { at: hoof, w: 0.0235, h: 0.0255 },
            ],
            26,
          );
          k.add(sweep(lowerRings, { sides: 32, ends: ["open", "open"] }), DARK);

          // Graduated fetlock bony spurs behind the shank.
          for (const [dy, dz, r, h] of [
            [0.018, -0.024, 0.0085, 0.038],
            [0.042, -0.02, 0.0065, 0.026],
          ] as const) {
            k.add(shape.cone(r, h, 12), SPIKE, {
              x: hoof[0],
              y: hoof[1] + dy,
              z: hoof[2] + dz,
              rx: -1.85,
              shine: 0.4,
            });
          }

          // Cloven-grooved demonic hoof with glowing violet coronet ember fissure.
          const way = mix(hoof, knee, -0.33);
          const endY = Math.max(hoof[1] - 0.045, way[1]);
          const hoofBot: V3 = [way[0], endY, way[2] + 0.012];
          const hg = sweep(
            [
              { at: hoof, w: 0.025, h: 0.028 },
              { at: mix(hoof, hoofBot, 0.45), w: 0.031, h: 0.034 },
              { at: hoofBot, w: 0.036, h: 0.04 },
            ],
            { sides: 32, ends: ["open", 0] },
          );
          k.add(
            hg,
            (x, y, z) => {
              if (y > hoof[1] - 0.006) return 0xc45cff;
              if (Math.abs(x - hoof[0]) < 0.005 && z > hoof[2]) return 0xd873ff;
              return HOOF;
            },
            { shine: 0.35 },
          );

          // Multi-layered violet flames licking up and back from each hoof.
          const [hx, hy, hz] = hoof;
          highFlame(k, [hx + side * 0.012, hy - 0.018, hz - 0.014], [hx + side * 0.038, hy + 0.095, hz - 0.095], 0.031, HOT, [side * 0.012, -0.008, -0.022], { sides: 20, steps: 22, curl: [side * 0.01, 0.012, -0.012] });
          highFlame(k, [hx - side * 0.014, hy - 0.02, hz - 0.016], [hx - side * 0.018, hy + 0.06, hz - 0.115], 0.024, HOT, [0, -0.012, -0.012], { sides: 18, steps: 20, curl: [-side * 0.008, 0.008, -0.01] });
          highFlame(k, [hx + side * 0.02, hy - 0.016, hz + 0.014], [hx + side * 0.05, hy + 0.07, hz - 0.014], 0.021, HOT, [side * 0.014, -0.004, 0.004], { sides: 18, steps: 20 });
          highFlame(k, [hx - side * 0.018, hy - 0.016, hz + 0.01], [hx - side * 0.036, hy + 0.05, hz - 0.03], 0.017, VIOLET_FIRE, [-side * 0.01, 0.005, -0.01], { sides: 16, steps: 18 });
        });
      });
    }
  }
}

function buildNeckAndHead(k: Kit): void {
  k.part("neck", [0, 0.4, 0.16], () => {
    k.soft(
      (_x, y) => (y - 0.36) / 0.12,
      () => {
        k.add(
          sweep(
            smooth(
              [
                { at: [0, 0.385, 0.14], w: 0.074, h: 0.1 },
                { at: [0, 0.48, 0.2], w: 0.055, h: 0.08 },
                { at: [0, 0.57, 0.244], w: 0.044, h: 0.062 },
                { at: [0, 0.64, 0.282], w: 0.041, h: 0.052 },
              ],
              36,
            ),
            { sides: 48, ends: ["open", "open"] },
          ),
          coat,
        );

        // Dense, blazing multi-tiered violet flame mane along the crest.
        const crest: readonly (readonly [number, number, number])[] = [
          [0.425, 0.052, 0.085],
          [0.46, 0.075, 0.105],
          [0.498, 0.1, 0.12],
          [0.538, 0.125, 0.132],
          [0.578, 0.15, 0.142],
          [0.618, 0.178, 0.152],
          [0.656, 0.21, 0.15],
          [0.692, 0.246, 0.14],
          [0.718, 0.275, 0.115],
        ];
        crest.forEach(([y, z, l], i) => {
          const x = i % 2 ? 0.014 : -0.014;
          highFlame(k, [x * 0.35, y - 0.005, z + 0.03], [x * 2.5, y + l * 0.66, z - l * 0.88], 0.036, VIOLET_FIRE, [0, 0.025, -0.004], { sides: 18, steps: 20, curl: [x * 1.1, 0.014, -0.012] });
          highFlame(k, [x * -0.55, y - 0.018, z + 0.034], [x * -3.6, y + l * 0.24, z - l * 0.76], 0.028, VIOLET_FIRE, [x * -0.8, 0.02, 0], { sides: 16, steps: 18, curl: [-x * 0.8, 0.01, -0.008] });
          if (i % 2 === 0) {
            highFlame(k, [0, y + 0.002, z + 0.024], [x * 1.2, y + l * 0.9, z - l * 0.62], 0.018, HOT, [0, 0.018, -0.01], { sides: 14, steps: 16 });
          }
        });
      },
    );

    k.part("head", [0, 0.655, 0.285], () =>
      k.group({ y: 0.655, z: 0.29, rx: 0.66, s: 1.14 }, () => {
        const skull = sweep(
          smooth(
            [
              { at: [0, 0.016, -0.04], w: 0.034, h: 0.041 },
              { at: [0, 0.008, 0.012], w: 0.047, h: 0.055 },
              { at: [0, 0.01, 0.07], w: 0.035, h: 0.041 },
              { at: [0, 0.008, 0.12], w: 0.031, h: 0.031 },
              { at: [0, 0.004, 0.152], w: 0.028, h: 0.025 },
            ],
            44,
          ),
          { sides: 52, ends: ["open", 0.014] },
        );
        const sp = skull.getAttribute("position") as BufferAttribute;
        for (let i = 0; i < sp.count; i++) {
          let [x, y, z] = [sp.getX(i), sp.getY(i), sp.getZ(i)];
          if (z > 0.04 && z < 0.115 && y > 0.02 && Math.abs(x) < 0.018) y -= 0.003;
          if (z > -0.01 && z < 0.035 && y > 0.005 && y < 0.032 && Math.abs(x) > 0.032) x *= 0.92;
          sp.setXYZ(i, x, y, z);
        }
        skull.computeVertexNormals();
        k.add(skull, (_x, _y, z) => (z > 0.135 ? 0x6b6282 : COAT));

        // Segmented bony nasal ridge plates along the snout.
        for (let i = 0; i < 6; i++) {
          const z = 0.034 + i * 0.018;
          const y = 0.04 - i * 0.002;
          k.add(
            sweep(
              [
                { at: [0, y - 0.003, z - 0.008], w: 0.011 - i * 0.001, h: 0.005 },
                { at: [0, y + 0.003, z + 0.002], w: 0.012 - i * 0.001, h: 0.007 },
                { at: [0, y - 0.002, z + 0.008], w: 0.008 - i * 0.0008, h: 0.004 },
              ],
              { sides: 14, ends: ["open", 0.002] },
            ),
            (_x, py) => (py > y + 0.001 ? SPIKE : SHEEN),
            { shine: 0.35 },
          );
        }

        // Upper fangs & molars along the gumline.
        for (const zTooth of [0.105, 0.122, 0.136] as const) {
          const canine = zTooth === 0.136;
          both((s) =>
            k.add(shape.cone(canine ? 0.0044 : 0.003, canine ? 0.016 : 0.009, 10), FANG, {
              x: s * (canine ? 0.019 : 0.02),
              y: -0.018,
              z: zTooth,
              rx: Math.PI,
            }),
          );
        }

        both((s) => {
          // Large burning eyes with bright ember core under sculpted demonic brow ridges.
          k.add(new SphereGeometry(0.016, 24, 18), 0xff5038, { x: s * 0.0415, y: 0.024, z: 0.032, s: [0.6, 0.92, 1.35], glow: true });
          k.add(new SphereGeometry(0.008, 16, 12), 0xffcf6e, { x: s * 0.0468, y: 0.024, z: 0.035, s: [0.5, 0.9, 1.2], glow: true });

          k.add(
            sweep(
              smooth(
                [
                  { at: [s * 0.024, 0.035, 0.066], w: 0.006, h: 0.005 },
                  { at: [s * 0.039, 0.041, 0.03], w: 0.009, h: 0.0075 },
                  { at: [s * 0.038, 0.052, -0.016], w: 0.0045, h: 0.005 },
                ],
                18,
              ),
              { sides: 14, ends: [0.003, 0.002] },
            ),
            SHEEN,
          );

          // Glowing ember nostrils and flared nostril wings.
          k.add(new SphereGeometry(0.0098, 18, 14), 0xff7a4a, { x: s * 0.02, y: 0.018, z: 0.158, glow: true });
          k.add(new SphereGeometry(0.0052, 12, 10), 0xfff0c0, { x: s * 0.021, y: 0.018, z: 0.163, glow: true });

          // Swept-back cupped demonic ears.
          const baseEar: V3[][] = [
            [[s * 0.016, 0.045, -0.018], [s * 0.024, 0.048, -0.028], [s * 0.032, 0.045, -0.02]],
            [[s * 0.024, 0.072, -0.036], [s * 0.03, 0.075, -0.048], [s * 0.036, 0.071, -0.038]],
            [[s * 0.034, 0.098, -0.056], [s * 0.036, 0.102, -0.062], [s * 0.038, 0.097, -0.056]],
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
          k.add(sheet(earRows, 0), (_x, _y, _z, n) => (n.z > 0.1 ? 0x625878 : COAT));

          // Dual cheekbone spikes.
          k.add(
            sweep(
              smooth(
                [
                  { at: [s * 0.044, -0.014, 0.008], w: 0.011, h: 0.01 },
                  { at: [s * 0.052, -0.038, -0.006], w: 0.006, h: 0.006 },
                  { at: [s * 0.059, -0.064, -0.018], w: 0.0015, h: 0.0015 },
                ],
                12,
              ),
              { sides: 14, ends: ["open", "open"] },
            ),
            SPIKE,
            { shine: 0.45 },
          );
          k.add(shape.cone(0.0065, 0.028, 12), SPIKE, { x: s * 0.042, y: -0.024, z: 0.032, rx: -2.0, rz: -s * 0.4, shine: 0.4 });
        });

        // Blazing twin-tongue violet forelock.
        highFlame(k, [0, 0.05, -0.02], [0, 0.144, -0.056], 0.028, VIOLET_FIRE, [0, 0.014, 0.01], { sides: 16, steps: 18 });
        highFlame(k, [0.01, 0.048, -0.012], [0.024, 0.115, -0.046], 0.016, HOT, [0.006, 0.01, 0], { sides: 14, steps: 14 });

        k.part("spark", [0, 0.02, 0], () => {
          k.add(shape.rock(0.01, 2), 0xffc8ff, { y: 0.02, z: 0.0, glow: true });
          for (const [x, y, z] of [[0.012, 0.026, -0.014], [-0.013, 0.022, -0.012], [0, 0.032, -0.006], [0, 0.01, -0.03]] as const) {
            highFlame(k, [x * 0.4, 0.02 + y * 0.1, z * 0.2], [x, 0.02 + y, z], 0.0075, HOT, [0, 0, 0], { sides: 12, steps: 12 });
          }
        });

        k.part("jaw", [0, -0.018, 0.02], () => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, -0.024, 0.02], w: 0.026, h: 0.022 },
                  { at: [0, -0.03, 0.08], w: 0.022, h: 0.015 },
                  { at: [0, -0.024, 0.138], w: 0.02, h: 0.013 },
                ],
                22,
              ),
              { sides: 28, ends: ["open", 0.006] },
            ),
            DARK,
          );
          for (const zTooth of [0.102, 0.118, 0.132] as const) {
            const canine = zTooth === 0.132;
            both((s) =>
              k.add(shape.cone(canine ? 0.004 : 0.0028, canine ? 0.014 : 0.008, 10), FANG, {
                x: s * 0.016,
                y: -0.013,
                z: zTooth,
              }),
            );
          }
        });
      }),
    );
  });
}

function buildWing(k: Kit, s: 1 | -1): void {
  const m = ([x, y, z]: V3): V3 => [s * x, y, z];
  const root = m([0.07, 0.445, 0.06]);
  const elbowPt = m([0.2, 0.6, -0.03]);
  const wrist = m([0.3, 0.75, 0.05]);
  const foot = m([0.075, 0.4, -0.12]);
  const tips = (
    [
      [0.6, 0.86, -0.06],
      [0.62, 0.64, -0.17],
      [0.47, 0.46, -0.26],
    ] as readonly V3[]
  ).map(m);
  const arm = 0.034;
  const thick = 0.0125;
  const bone = shade(COAT, 1.12);
  const cut = 0.26;
  const bow = 0.04;
  const reach = Math.max(...tips.map((t) => Math.hypot(t[0] - wrist[0], t[1] - wrist[1], t[2] - wrist[2])));
  const near = nearBone([...tips.map((t) => [wrist, t] as const), [root, elbowPt], [elbowPt, wrist]], reach * 0.15);
  const paint: Paint = (x, y, z) =>
    blend(blend(0x55457c, 0xa95ce6, (Math.hypot(x - wrist[0], y - wrist[1], z - wrist[2]) / reach - 0.2) * 1.2), bone, near(x, y, z) * 0.6);
  const finger = (i: number, t: number): V3 => {
    const p = mix(wrist, tips[i]!, t);
    const b = Math.sin(t * Math.PI) * bow * (1 - (i / tips.length) * 0.5);
    return [p[0] + s * b * 0.35, p[1] + b, p[2] - b * 0.3];
  };
  const last = tips.length - 1;

  k.part(s > 0 ? "wingL" : "wingR", root, () => {
    // Muscular wing arm with sculpted elbow joint & spur.
    k.add(
      sweep(
        smooth(
          [
            { at: mix(root, elbowPt, -0.12), w: arm * 1.2 },
            { at: mix(root, elbowPt, 0.5), w: arm * 0.84 },
            { at: elbowPt, w: arm * 0.62 },
            { at: mix(elbowPt, wrist, 0.5), w: arm * 0.54 },
            { at: wrist, w: arm * 0.46 },
          ],
          32,
        ),
        { sides: 34, ends: ["open", arm * 0.3], side: [0, 0, 1] },
      ),
      bone,
    );
    k.add(shape.cone(0.0115, 0.044, 14), 0xc9bfe0, { x: elbowPt[0], y: elbowPt[1] - 0.01, z: elbowPt[2] - 0.02, rx: -1.8, shine: 0.35 });

    k.part(s > 0 ? "tipL" : "tipR", wrist, () => {
      // Sculpted finger bones with raised knuckle joints.
      tips.forEach((_, i) => {
        k.add(
          sweep(
            smooth(
              [0, 0.25, 0.5, 0.75, 1].map((t) => {
                const knuckle = t > 0.2 && t < 0.8 && Math.abs(t - 0.5) < 0.1 ? 1.22 : 1;
                return { at: finger(i, t), w: thick * (1 - t * 0.78) * knuckle };
              }),
              24,
            ),
            { sides: 20, ends: ["open", thick * 0.55], side: [0, 0, 1] },
          ),
          bone,
        );
        for (const kt of [0.34, 0.68]) {
          const kp = finger(i, kt);
          k.add(new SphereGeometry(thick * (1 - kt * 0.65) * 1.15, 14, 10), shade(bone, 1.15), { x: kp[0], y: kp[1], z: kp[2] });
        }
      });

      // Richly tessellated pleated bat-wing membranes (27x27 grid per span).
      for (let i = 0; i < last; i++) {
        const rows = Array.from({ length: 27 }, (_, j) => j / 26).map((t) =>
          Array.from({ length: 27 }, (_, kIdx) => kIdx / 26).map((u): V3 => {
            const arc = Math.sin(u * Math.PI);
            const pleat = Math.sin(u * Math.PI * 3) * 0.005 * t * arc;
            const [a, b] = [finger(i, t * (1 - cut * arc)), finger(i + 1, t * (1 - cut * arc))];
            const p = mix(a, b, u);
            return [p[0], p[1] - 0.016 * arc * t + pleat, p[2] - 0.04 * arc * t - pleat];
          }),
        );
        if (s < 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0), paint, { thin: 0.48 });
      }

      // Hooked pale wing thumb-claw & wrist spur.
      k.add(
        sweep(
          smooth(
            [
              { at: wrist, w: arm * 0.36 },
              { at: [wrist[0], wrist[1] + arm * 1.1, wrist[2] + arm * 0.8], w: arm * 0.24 },
              { at: [wrist[0] - s * arm * 0.3, wrist[1] + arm * 1.75, wrist[2] + arm * 1.95], w: 0.002 },
            ],
            16,
          ),
          { sides: 16, ends: ["open", "open"] },
        ),
        0xc9bfe0,
        { shine: 0.38 },
      );

      k.soft(followsFinger([foot, root, elbowPt, wrist], (t) => finger(last, t)), () => {
        const along = (u: number): V3 => (u < 0.5 ? mix(root, elbowPt, u * 2) : mix(elbowPt, wrist, u * 2 - 1));
        const rows = Array.from({ length: 24 }, (_, j) => j / 23).map((t) =>
          Array.from({ length: 27 }, (_, kIdx) => kIdx / 26).map((u): V3 => {
            const arc = Math.sin(u * Math.PI);
            const pleat = Math.sin(u * Math.PI * 3) * 0.004 * t * arc;
            const p = u === 1 ? finger(last, t) : mix(along(u), mix(foot, tips[last]!, u), t * (1 - cut * arc));
            return [p[0], p[1] + pleat, p[2] - 0.03 * arc * t - pleat];
          }),
        );
        if (s > 0) for (const r of rows) r.reverse();
        k.add(sheet(rows, 0), paint, { thin: 0.48 });
      });
    });
  });
}

function buildNightmare(k: Kit): void {
  k.group({ s: SIZE }, () => {
    buildSteed(k);
    buildNeckAndHead(k);
    k.part("tail", [0, 0.42, -0.25], () =>
      k.soft(
        (_x, _y, z) => (-0.22 - z) / 0.08,
        () => {
          highFlame(k, [0, 0.42, -0.24], [0, 0.34, -0.63], 0.052, VIOLET_FIRE, [0, 0.092, 0], { sides: 20, steps: 24, curl: [0.016, 0.016, 0] });
          highFlame(k, [0.014, 0.41, -0.25], [0.07, 0.2, -0.52], 0.039, VIOLET_FIRE, [0.014, 0.052, -0.02], { sides: 18, steps: 22, curl: [0.018, 0.012, 0] });
          highFlame(k, [-0.014, 0.41, -0.25], [-0.06, 0.25, -0.57], 0.037, VIOLET_FIRE, [-0.014, 0.062, -0.01], { sides: 18, steps: 22, curl: [-0.018, 0.012, 0] });
          highFlame(k, [0, 0.43, -0.25], [0.012, 0.56, -0.54], 0.035, VIOLET_FIRE, [0, 0.026, -0.02], { sides: 16, steps: 20, curl: [0.01, 0.01, 0] });
          highFlame(k, [0.012, 0.425, -0.25], [0.05, 0.49, -0.5], 0.025, HOT, [0.012, 0.032, -0.01], { sides: 14, steps: 18 });
          highFlame(k, [-0.012, 0.425, -0.25], [-0.048, 0.46, -0.49], 0.025, HOT, [-0.012, 0.032, -0.01], { sides: 14, steps: 18 });
          highFlame(k, [0.018, 0.415, -0.25], [0.088, 0.34, -0.46], 0.022, HOT, [0.015, 0.02, 0], { sides: 14, steps: 16 });
          highFlame(k, [-0.018, 0.415, -0.25], [-0.084, 0.36, -0.45], 0.022, HOT, [-0.015, 0.02, 0], { sides: 14, steps: 16 });
          highFlame(k, [0, 0.41, -0.25], [0.01, 0.22, -0.52], 0.025, VIOLET_FIRE, [0, 0.045, -0.02], { sides: 16, steps: 18 });
        },
      ),
    );
    both((s) => buildWing(k, s));
  });
}

export const nightmares: Finished = {
  ...finished("nightmares")!,
  build: buildNightmare,
};
