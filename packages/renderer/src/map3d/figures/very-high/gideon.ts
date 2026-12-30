// Very-high-detail Gideon, the Golden One: chiseled living-gold statue face with
// sculpted lips, nostrils, ears, glowing cyan eyes and 13-rayed sun crown with brow crystal; anatomical
// sculpted cuirass with raised pectoral plates, solar rays radiating from the glowing heart core and dorsal
// backplate ridge; hip faulds and riveted belt; straight-edged pleated owner-colour ceremonial tabards;
// three-tiered riveted pauldrons with stepped triple-blade wing crests and owner-colour shields; muscular
// arms with elbow couters, fluted bracers and five-fingered casting hands cradling haloed cyan orbs; and
// lapped thigh cuisses, winged knee poleyns, ridged greaves and laminated sabaton boots.
import { SphereGeometry, TorusGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { dome, elbow, lathe, oval, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead } from "../body";
import type { Finished } from "../finished";
import { byCell } from "../hero-form";
import { along, band, HALF, mirrored, openHand, PALE_GOLD, trunkOf } from "../heroes-16";
import { both, DARK_LEATHER, type Measures, shade } from "../soldier";

const SKIN = 0xf0c65a;
const SKIN_SHADE = 0xd6a83a;
const ARMOUR = 0xc98a22;
const ARMOUR_DARK = 0x996514;
const LIGHT = 0x86f0ff;
const LIGHT_CORE = 0xe6fdff;

const ORD = finished("gideon")!;

const M: Measures = {
  unit: 1.28,
  hip: { x: 0.066, y: 0.255 },
  thigh: 0.112,
  shin: 0.105,
  shoulder: { x: 0.158, y: 0.475 },
  upper: 0.115,
  fore: 0.112,
  head: { y: 0.612, z: 0.018, r: 0.08 },
  chest: { y: 0.42, w: 0.14, h: 0.094 },
  waist: { y: 0.312, w: 0.09, h: 0.07 },
  arm: 1.42,
  leg: 1.4,
};

const STANCE = {
  handR: [-0.42, -0.4, 0.52] as V3,
  handL: [0.42, -0.4, 0.52] as V3,
  elbowR: [-1, -0.7, -0.6] as V3,
  elbowL: [1, -0.7, -0.6] as V3,
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.086, 0.018], w: 0.028, h: 0.02 },
            { at: [0, -0.064, 0.01], w: 0.054, h: 0.046 },
            { at: [0, -0.024, 0.003], w: 0.065, h: 0.064 },
            { at: [0, 0.022, -0.002], w: 0.068, h: 0.0685 },
            { at: [0, 0.056, -0.006], w: 0.056, h: 0.059 },
            { at: [0, 0.078, -0.008], w: 0.03, h: 0.033 },
          ],
          36,
        ),
        { sides: 96, ends: [0.004, 0.005] },
      ),
      SKIN,
      { shine: 0.45 },
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.155, -0.014], w: 0.056, h: 0.048 },
            { at: [0, -0.1, -0.01], w: 0.048, h: 0.044 },
            { at: [0, -0.05, -0.006], w: 0.042, h: 0.04 },
          ],
          32,
        ),
        { sides: 64, ends: ["open", "open"] },
      ),
      SKIN_SHADE,
      { shine: 0.45 },
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.022, 0.064], w: 0.0075, h: 0.007 },
            { at: [0, -0.014, 0.08], w: 0.0115, h: 0.01 },
            { at: [0, -0.024, 0.066], w: 0.01, h: 0.005 },
          ],
          28,
        ),
        { sides: 40, ends: [0.002, 0.003] },
      ),
      shade(SKIN, 1.05),
      { shine: 0.45 },
    );
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.02, -0.046, 0.053], w: 0.003 },
            { at: [-0.008, -0.045, 0.059], w: 0.0052, h: 0.0046 },
            { at: [0, -0.047, 0.06], w: 0.0062, h: 0.0052 },
            { at: [0.008, -0.045, 0.059], w: 0.0052, h: 0.0046 },
            { at: [0.02, -0.046, 0.053], w: 0.003 },
          ],
          30,
        ),
        { sides: 28, ends: [0.002, 0.002], side: [0, 1, 0] },
      ),
      shade(SKIN, 0.78),
      { shine: 0.3 },
    );

    both((s) => {
      k.add(new SphereGeometry(0.0055, 16, 12), shade(SKIN, 0.98), { x: s * 0.009, y: -0.021, z: 0.072, shine: 0.45 });
      k.add(new SphereGeometry(0.0165, 24, 18), ARMOUR_DARK, { x: s * 0.028, y: -0.001, z: 0.054, s: [1.18, 0.88, 0.55] });
      k.add(new SphereGeometry(0.0135, 26, 20), LIGHT, { x: s * 0.029, y: -0.001, z: 0.0585, s: [1.26, 0.82, 0.62], glow: true });
      k.add(shape.gem(0.0058), LIGHT_CORE, { x: s * 0.029, y: -0.001, z: 0.064, s: [1, 0.7, 0.4], glow: true });

      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.005, 0.015, 0.072], w: 0.0062 },
              { at: [s * 0.03, 0.021, 0.068], w: 0.0085 },
              { at: [s * 0.055, 0.022, 0.044], w: 0.0042 },
            ],
            18,
          ),
          { sides: 20, ends: [0.002, 0.002], side: [0, 1, 0] },
        ),
        ARMOUR,
        { shine: 0.75 },
      );
      k.add(new SphereGeometry(0.016, 22, 16), SKIN, { x: s * 0.067, y: -0.01, z: -0.004, s: [0.5, 1.1, 0.8], shine: 0.4 });
      k.add(new SphereGeometry(0.01, 16, 12), SKIN_SHADE, { x: s * 0.071, y: -0.01, z: -0.002, s: [0.3, 0.85, 0.6] });
    });

    k.add(
      sweep(
        [
          { at: [0, 0.028, -0.002], w: 0.072, h: 0.072 },
          { at: [0, 0.036, -0.002], w: 0.078, h: 0.078 },
          { at: [0, 0.054, -0.004], w: 0.074, h: 0.074 },
          { at: [0, 0.058, -0.004], w: 0.069, h: 0.069 },
        ],
        { sides: 76, ends: ["open", "open"] },
      ),
      (_x, y) => (y > 0.05 || y < 0.032 ? PALE_GOLD : ARMOUR),
      { shine: 0.9, crisp: true },
    );
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * Math.PI * 2;
      if (Math.cos(a) > 0.88 && Math.abs(Math.sin(a)) < 0.25) continue;
      k.add(new SphereGeometry(0.0038, 12, 8), PALE_GOLD, { x: Math.sin(a) * 0.078, y: 0.042, z: Math.cos(a) * 0.078 - 0.003, shine: 0.9 });
    }
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.3;
      const high = i % 2 === 0 ? 0.106 - Math.abs(i) * 0.0065 : 0.064 - Math.abs(i) * 0.003;
      k.group({ x: Math.sin(a) * 0.073, y: 0.047, z: Math.cos(a) * 0.073 - 0.004, ry: a, rx: 0.16 }, () => {
        k.add(
          plate([[-0.0115, 0], [0.0115, 0], [0.0085, high * 0.48], [0, high], [-0.0085, high * 0.48]], 0.0085, 0.0028),
          (x) => (Math.abs(x) < 0.003 ? PALE_GOLD : ARMOUR),
          { shine: 0.85 },
        );
      });
    }
    k.add(lathe([[0.014, 0], [0.0175, 0.004], [0.012, 0.008]], 36), PALE_GOLD, { y: 0.046, z: 0.073, rx: HALF, shine: 0.85 });
    k.add(shape.gem(0.013), LIGHT, { y: 0.046, z: 0.079, s: [0.9, 1.32, 0.6], glow: true });
    k.add(shape.gem(0.007), LIGHT_CORE, { y: 0.046, z: 0.082, s: [0.8, 1.15, 0.5], glow: true });
  });
}

function buildTrunkAndChest(k: Kit, m: Measures, banner: number): void {
  const { waist: w, chest: c, shoulder: s } = m;
  trunkOf(
    k,
    [
      [w.y - 0.07, w.w * 1.16, w.h * 1.2],
      [w.y - 0.02, w.w * 1.04, w.h * 1.04],
      [w.y + 0.03, w.w * 0.98, w.h, 0.002],
      [c.y - 0.02, c.w * 0.9, c.h * 0.92, 0.004],
      [c.y + 0.02, c.w * 1.02, c.h * 1.02, 0.006],
      [s.y + 0.01, c.w * 0.98, c.h * 0.84],
      [s.y + 0.045, 0.062, 0.056],
    ],
    SKIN,
    { shine: 0.45, sides: 72, square: 2.5 },
  );

  trunkOf(
    k,
    [
      [c.y - 0.04, c.w * 0.9, c.h * 1.02, 0.004],
      [c.y + 0.012, c.w * 1.06, c.h * 1.14, 0.007],
      [s.y + 0.006, c.w * 1.02, c.h * 0.98, 0.002],
      [s.y + 0.044, 0.078, 0.07],
    ],
    ARMOUR,
    { shine: 0.95, sides: 72, square: 2.6 },
  );
  band(k, c.y - 0.036, [c.w * 0.94, c.h * 1.06], 0.0075, PALE_GOLD, 0.88, 68, 2.6);

  const front = c.h * 1.14;
  both((e) => {
    k.add(dome(oval(0.054, 0.044, 52), 0.014, 0.008, 9), ARMOUR, {
      x: e * c.w * 0.45,
      y: c.y + 0.006,
      z: front * 0.95,
      ry: e * 0.34,
      shine: 0.92,
    });
    k.add(dome(oval(0.05, 0.046, 48), 0.012, 0.008, 9), ARMOUR, {
      x: e * c.w * 0.42,
      y: c.y + 0.012,
      z: -c.h * 0.92,
      ry: Math.PI - e * 0.32,
      shine: 0.9,
    });
  });
  k.add(
    sweep(
      smooth(
        [
          { at: [0, c.y - 0.038, -c.h * 0.99], w: 0.016, h: 0.008 },
          { at: [0, c.y + 0.01, -c.h * 1.09], w: 0.018, h: 0.01 },
          { at: [0, s.y + 0.015, -c.h * 0.94], w: 0.014, h: 0.008 },
        ],
        14,
      ),
      { sides: 16, ends: [0.003, 0.003] },
    ),
    PALE_GOLD,
    { shine: 0.88 },
  );

  k.add(
    sweep(
      smooth(
        [
          { at: [0, s.y + 0.03, 0.002], w: 0.084, h: 0.076 },
          { at: [0, s.y + 0.046, 0.002], w: 0.092, h: 0.082 },
          { at: [0, s.y + 0.062, 0.002], w: 0.078, h: 0.07 },
        ],
        20,
      ),
      { sides: 64, ends: ["open", 0] },
    ),
    PALE_GOLD,
    { shine: 0.88 },
  );
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(ca) ** 2.6 + Math.abs(sa) ** 2.6) ** (-1 / 2.6);
    k.add(new SphereGeometry(0.004, 12, 8), PALE_GOLD, { x: ca * f * c.w * 0.96, y: c.y - 0.036, z: sa * f * c.h * 1.08 + 0.004, shine: 0.9 });
  }

  k.add(
    sweep(
      Array.from({ length: 49 }, (_, i): Ring => {
        const a = (i / 48) * Math.PI * 2;
        return { at: [Math.cos(a) * 0.033, Math.sin(a) * 0.033 + c.y + 0.006, front + 0.008], w: 0.0075 };
      }),
      { sides: 20, ends: ["open", "open"], side: [0, 0, 1] },
    ),
    PALE_GOLD,
    { shine: 0.88 },
  );
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    k.add(shape.cone(0.0052, 0.018, 12), PALE_GOLD, {
      x: Math.cos(a) * 0.043,
      y: Math.sin(a) * 0.043 + c.y + 0.006,
      z: front + 0.008,
      rz: a - HALF,
      shine: 0.88,
    });
  }
  k.part("x2", [0, c.y + 0.006, front], () => {
    k.add(new SphereGeometry(0.026, 32, 24), 0xc4f8ff, { y: c.y + 0.006, z: front + 0.007, s: [1, 1, 0.6], glow: true });
    k.add(shape.gem(0.016), LIGHT_CORE, { y: c.y + 0.006, z: front + 0.012, s: [0.85, 0.85, 0.5], glow: true });
  });

  both((e) => {
    k.group({ x: e * s.x * 1.03, y: s.y + 0.012, rz: -e * 0.36 }, () => {
      for (let i = 2; i >= 0; i--) {
        k.add(
          sweep(
            smooth(
              [
                { at: [e * i * 0.006, -0.028 - i * 0.026, 0], w: 0.08 - i * 0.005, h: 0.082 - i * 0.006 },
                { at: [e * i * 0.006, -0.002 - i * 0.024, 0], w: 0.076 - i * 0.005, h: 0.078 - i * 0.006 },
                { at: [e * i * 0.006, 0.03 - i * 0.022, 0], w: 0.046, h: 0.05 },
              ],
              10,
            ),
            { sides: 72, ends: ["open", 0.012] },
          ),
          (_x, py) => (py < -0.022 - i * 0.026 ? PALE_GOLD : i === 1 ? PALE_GOLD : ARMOUR),
          { shine: 0.9, crisp: true },
        );
        for (let r = 0; r < 12; r++) {
          const a = (r / 12) * Math.PI * 2;
          const rw = 0.078 - i * 0.005;
          const rh = 0.08 - i * 0.006;
          k.add(new SphereGeometry(0.0042, 16, 12), PALE_GOLD, {
            x: e * i * 0.006 + Math.cos(a) * rw,
            y: -0.015 - i * 0.025,
            z: Math.sin(a) * rh,
            shine: 0.9,
          });
        }
      }
      k.add(plate(mirrored([[0, 0], [0.05, 0.012], [0.11, 0.082], [0.044, 0.056], [0, 0.045]], e), 0.014, 0.0045), PALE_GOLD, { x: -e * 0.01, shine: 0.88 });
      k.add(plate(mirrored([[0, 0.008], [0.038, 0.018], [0.082, 0.064], [0.032, 0.044], [0, 0.038]], e), 0.018, 0.003), ARMOUR, { x: -e * 0.01, shine: 0.9 });
      k.group({ x: e * 0.048, y: 0.014, z: 0.048, rx: -0.35, ry: e * 0.62 }, () => {
        k.add(plate([[0, -0.02], [0.016, -0.006], [0.014, 0.018], [0, 0.022], [-0.014, 0.018], [-0.016, -0.006]], 0.006, 0.0015), PALE_GOLD, { shine: 0.88 });
        k.add(plate([[0, -0.014], [0.011, -0.004], [0.01, 0.013], [0, 0.016], [-0.01, 0.013], [-0.011, -0.004]], 0.0075, 0.001), banner);
      });
    });

    for (const y of [0.02, 0.046, 0.072]) {
      k.add(new SphereGeometry(0.02, 22, 16), SKIN, { x: e * 0.022, y: w.y + y, z: w.h * 0.98, s: [1.05, 0.62, 0.5], shine: 0.45 });
    }
  });

  band(k, w.y - 0.006, [w.w * 1.08, w.h * 1.12], 0.018, ARMOUR, 0.9, 64);
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const f = (Math.abs(ca) ** 2.3 + Math.abs(sa) ** 2.3) ** (-1 / 2.3);
    if (sa > 0.85 && Math.abs(ca) < 0.35) continue;
    k.add(new SphereGeometry(0.0045, 12, 8), PALE_GOLD, { x: ca * f * w.w * 1.12, y: w.y - 0.006, z: sa * f * w.h * 1.16, shine: 0.9 });
  }
  k.add(dome(oval(0.036, 0.032, 36), 0.015, 0.012, 5), PALE_GOLD, { y: w.y - 0.006, z: w.h * 1.16, shine: 0.9 });
  k.add(shape.gem(0.009), LIGHT, { y: w.y - 0.006, z: w.h * 1.32, s: [0.9, 1.1, 0.5], glow: true });

  for (const f of [1, -1]) {
    const cols = Array.from({ length: 37 }, (_, i) => -1 + (2 * i) / 36);
    const tSteps = Array.from({ length: 24 }, (_, i) => i / 23);
    const nRows = tSteps.length - 1;
    const row = (t: number): V3[] =>
      cols.map((a, i) => {
        const fold = Math.sin(a * Math.PI * 3) * 0.0075 * t;
        return [
          f * a * (0.068 + t * 0.022),
          w.y - 0.012 - t * (0.21 + (Math.abs(a) < 0.4 ? 0.024 : 0)),
          f * (w.h * 1.15 + t * 0.042 + fold - (i === 0 || i === cols.length - 1 ? 0.008 : 0)),
        ];
      });
    const rows = tSteps.map(row);
    k.add(
      sheet(rows, 0.006),
      byCell(cols.length - 1, (j, i) => ((j % nRows) >= nRows - 3 || i === 0 || i === cols.length - 2 ? PALE_GOLD : banner)),
    );
  }
}

function buildHandAndBracer(k: Kit, _m: Measures, at: V3, from: V3, side: 1 | -1): void {
  const on = along(at, from);
  k.add(
    sweep(
      smooth(
        [
          { at: on(0.92), w: 0.053, h: 0.051 },
          { at: on(0.76), w: 0.053, h: 0.051 },
          { at: on(0.55), w: 0.044, h: 0.043 },
          { at: on(0.32), w: 0.036, h: 0.035 },
        ],
        24,
      ),
      { sides: 80, ends: [0, 0] },
    ),
    ARMOUR,
    { shine: 0.9 },
  );
  k.add(
    sweep(
      [
        { at: on(0.98), w: 0.053 },
        { at: on(0.95), w: 0.059 },
        { at: on(0.89), w: 0.054 },
      ],
      { sides: 72, ends: ["open", "open"] },
    ),
    PALE_GOLD,
    { shine: 0.85 },
  );
  k.add(
    sweep(
      [
        { at: on(0.35), w: 0.038 },
        { at: on(0.3), w: 0.037 },
      ],
      { sides: 64, ends: ["open", "open"] },
    ),
    PALE_GOLD,
    { shine: 0.85 },
  );
  k.add(
    sweep(
      [
        { at: on(0.58), w: 0.046 },
        { at: on(0.5), w: 0.043 },
      ],
      { sides: 60, ends: ["open", "open"] },
    ),
    DARK_LEATHER,
  );
  for (const t of [0.68, 0.82]) {
    k.add(sweep([{ at: on(t), w: 0.054 }, { at: on(t - 0.04), w: 0.051 }], { sides: 60, ends: ["open", "open"] }), PALE_GOLD, { shine: 0.88 });
  }
  const dirX = from[0] - at[0];
  const dirY = from[1] - at[1];
  const dirZ = from[2] - at[2];
  const armLen = Math.hypot(dirX, dirY, dirZ) || 1;
  const ax = [dirX / armLen, dirY / armLen, dirZ / armLen] as const;
  const perp1 = Math.hypot(ax[0], ax[2]) > 0.01 ? [-ax[2], 0, ax[0]] : [1, 0, 0];
  const p1Len = Math.hypot(perp1[0]!, perp1[1]!, perp1[2]!) || 1;
  const u1 = [perp1[0]! / p1Len, perp1[1]! / p1Len, perp1[2]! / p1Len] as const;
  const u2 = [ax[1] * u1[2]! - ax[2] * u1[1]!, ax[2] * u1[0]! - ax[0] * u1[2]!, ax[0] * u1[1]! - ax[1] * u1[0]!] as const;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const ribPt = (t: number, r: number): V3 => {
      const base = on(t);
      return [base[0] + (ca * u1[0]! + sa * u2[0]!) * r, base[1] + (ca * u1[1]! + sa * u2[1]!) * r, base[2] + (ca * u1[2]! + sa * u2[2]!) * r];
    };
    k.add(sweep(smooth([{ at: ribPt(0.36, 0.036), w: 0.0038 }, { at: ribPt(0.65, 0.047), w: 0.0044 }, { at: ribPt(0.88, 0.052), w: 0.0042 }], 10), { sides: 12, ends: [0.002, 0.002] }), PALE_GOLD, { shine: 0.9 });
  }

  openHand(k, SKIN, at, from, { size: 0.045, palm: [side * -0.25, 1, 0.35], curl: 0.75, shine: 0.45, side });

  const [x, y, z] = [at[0] - side * 0.004, at[1] + 0.06, at[2] + 0.034];
  k.part(side > 0 ? "x1" : "spark", [x, y, z], () => {
    k.add(new SphereGeometry(0.035, 32, 24), 0xd8fbff, { x, y, z, glow: true });
    k.add(shape.gem(0.02), LIGHT_CORE, { x, y, z, glow: true });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.add(shape.cone(0.0115, 0.05, 14), LIGHT, {
        x: x + Math.cos(a) * 0.039,
        y: y + Math.sin(a) * 0.039,
        z,
        rz: a - HALF,
        glow: true,
      });
    }
    k.add(new TorusGeometry(0.048, 0.0032, 14, 48), LIGHT, { x, y, z, rx: 1.1, ry: side * 0.45, glow: true });
  });
}

function buildFootAndGreave(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const at = (t: number, back = 0): V3 => [ankle[0] + (knee[0] - ankle[0]) * t, ankle[1] + (knee[1] - ankle[1]) * t, ankle[2] + (knee[2] - ankle[2]) * t - back];
  const w = 0.027 * m.leg * 1.12;
  k.add(
    sweep(
      smooth(
        [
          { at: at(-0.15), w: w * 0.95 },
          { at: at(0.12), w },
          { at: at(0.55, 0.005), w: w * 1.32 },
          { at: at(0.86), w: w * 1.34 },
        ],
        34,
      ),
      { sides: 80, ends: ["open", 0] },
    ),
    ARMOUR,
    { shine: 0.9 },
  );
  k.add(
    sweep(
      [
        { at: at(0.75), w: w * 1.37 },
        { at: at(0.86), w: w * 1.44 },
        { at: at(0.95), w: w * 1.42 },
      ],
      { sides: 76, ends: ["open", 0] },
    ),
    PALE_GOLD,
    { shine: 0.9 },
  );
  for (const t of [0.32, 0.62]) {
    k.add(sweep([{ at: at(t - 0.03, 0.003), w: w * 1.33 }, { at: at(t + 0.03, 0.003), w: w * 1.33 }], { sides: 60, ends: ["open", "open"] }), DARK_LEATHER);
  }
  k.group({ x: ankle[0], y: 0, z: ankle[2], ry: Math.sign(ankle[0]) * 0.26, s: m.unit }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.022, -0.034], w: 0.024, h: 0.021 },
            { at: [0, 0.028, 0.004], w: 0.032, h: 0.028 },
            { at: [0, 0.019, 0.044], w: 0.031, h: 0.019 },
            { at: [0, 0.013, 0.068], w: 0.017, h: 0.011 },
          ],
          34,
        ),
        { sides: 64, ends: [0.008, 0.008], square: 2.6 },
      ),
      shade(ARMOUR, 0.92),
      { shine: 0.9 },
    );
    for (const [zPos, yPos, rW, rH] of [[0.016, 0.022, 0.027, 0.016], [0.036, 0.019, 0.025, 0.013]] as const) {
      k.add(
        sweep(
          [
            { at: [0, yPos, zPos - 0.005], w: rW, h: rH },
            { at: [0, yPos, zPos + 0.005], w: rW * 0.95, h: rH * 0.94 },
          ],
          { sides: 44, ends: [0.002, 0.002], square: 2.2 },
        ),
        PALE_GOLD,
        { shine: 0.9 },
      );
    }
    k.add(shape.box(0.038, 0.014, 0.022), shade(ARMOUR, 0.72), { y: 0.008, z: -0.03 });
  });
  k.add(dome(oval(0.034, 0.04, 52), 0.017, 0.018, 9), PALE_GOLD, { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.044, rx: -0.1, shine: 0.88 });
  k.add(shape.gem(0.0072), LIGHT, { x: knee[0], y: knee[1] + 0.004, z: knee[2] + 0.062, s: [0.8, 1.2, 0.5], glow: true });
  k.add(
    sweep(
      smooth(
        [
          { at: at(0.08, -w * 1.15), w: 0.008, h: 0.007 },
          { at: at(0.55, -w * 1.38), w: 0.009, h: 0.008 },
          { at: at(0.86, -w * 1.32), w: 0.008, h: 0.007 },
        ],
        12,
      ),
      { sides: 16, ends: [0.003, 0.003] },
    ),
    PALE_GOLD,
    { shine: 0.88 },
  );
}

function buildGideon(k: Kit, banner: number): void {
  const m = M;
  const reach = m.upper + m.fore;
  const feet = {
    L: { x: 0.105, z: 0.02, knee: [0.35, 0, 1] as V3 },
    R: { x: -0.105, z: -0.01, knee: [-0.35, 0, 1] as V3 },
  };

  both((side) => {
    const foot = side > 0 ? feet.L : feet.R;
    const hip: V3 = [side * m.hip.x, m.hip.y, 0];
    const { mid, end } = elbow(hip, [foot.x, 0.04 * m.unit, foot.z], m.thigh, m.shin, foot.knee);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      k.add(
        sweep(
          smooth(
            [
              { at: lerp(hip, mid, -0.05), w: 0.044 * m.leg },
              { at: lerp(hip, mid, 0.35), w: 0.046 * m.leg },
              { at: lerp(hip, mid, 0.8), w: 0.038 * m.leg },
              { at: lerp(hip, mid, 1.05), w: 0.034 * m.leg },
            ],
            34,
          ),
          { sides: 72, ends: ["open", 0.014 * m.leg] },
        ),
        SKIN,
        { shine: 0.45 },
      );
      k.add(
        sweep(
          smooth(
            [
              { at: lerp(hip, mid, 0.02), w: 0.068 },
              { at: lerp(hip, mid, 0.28), w: 0.071 },
            ],
            8,
          ),
          { sides: 72, ends: ["open", 0.008] },
        ),
        ARMOUR,
        { shine: 0.9 },
      );
      k.add(sweep([{ at: lerp(hip, mid, 0.22), w: 0.073 }, { at: lerp(hip, mid, 0.28), w: 0.074 }], { sides: 72, ends: ["open", "open"] }), PALE_GOLD, { shine: 0.9 });
      k.add(
        sweep(
          smooth(
            [
              { at: lerp(hip, mid, 0.28), w: 0.067 },
              { at: lerp(hip, mid, 0.56), w: 0.068 },
            ],
            8,
          ),
          { sides: 72, ends: ["open", 0.008] },
        ),
        ARMOUR_DARK,
        { shine: 0.9 },
      );
      k.add(sweep([{ at: lerp(hip, mid, 0.5), w: 0.07 }, { at: lerp(hip, mid, 0.56), w: 0.071 }], { sides: 72, ends: ["open", "open"] }), PALE_GOLD, { shine: 0.9 });
      const rMid = lerp(hip, mid, 0.25);
      for (let r = 0; r < 10; r++) {
        const a = (r / 10) * Math.PI * 2;
        k.add(new SphereGeometry(0.0038, 12, 8), PALE_GOLD, { x: rMid[0] + Math.cos(a) * 0.074, y: rMid[1], z: rMid[2] + Math.sin(a) * 0.074, shine: 0.9 });
      }
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFootAndGreave(k, m, end, mid));
    });
  });

  k.part("chest", [0, m.waist.y, 0], () => {
    k.soft((_x, y) => (y - m.waist.y + 0.02) / 0.06, () => buildTrunkAndChest(k, m, banner));
    k.part("head", [0, m.head.y - m.head.r * 1.1, m.head.z * 0.5], () => buildHead(k, m));

    const target = (side: 1 | -1, h: V3): V3 => [side * m.shoulder.x + h[0] * reach, m.shoulder.y + h[1] * reach, h[2] * reach];
    const buildArm = (side: 1 | -1, hand: V3, hint: V3): void => {
      const shoulder: V3 = [side * m.shoulder.x, m.shoulder.y, 0];
      const { mid, end } = elbow(shoulder, hand, m.upper, m.fore, hint);
      const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / m.upper + (end[i]! - mid[i]!) / m.fore);
      const size = Math.hypot(...way) || 1;
      const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * m.arm);
      k.part(side > 0 ? "armL" : "armR", shoulder, () => {
        k.part(side > 0 ? "foreL" : "foreR", mid, () => {
          k.soft(bent, () => {
            k.add(
              sweep(
                smooth(
                  [
                    { at: lerp(shoulder, mid, -0.16), w: 0.029 * m.arm },
                    { at: lerp(shoulder, mid, 0.24), w: 0.041 * m.arm },
                    { at: lerp(shoulder, mid, 0.86), w: 0.031 * m.arm },
                    { at: lerp(mid, end, 0.16), w: 0.032 * m.arm },
                    { at: lerp(mid, end, 0.42), w: 0.033 * m.arm },
                    { at: lerp(mid, end, 0.82), w: 0.025 * m.arm },
                  ],
                  48,
                ),
                { sides: 76, ends: ["open", "open"] },
              ),
              SKIN,
              { shine: 0.45 },
            );
          });
          k.add(dome(oval(0.026, 0.03, 44), 0.014, 0.008, 8), PALE_GOLD, { x: mid[0], y: mid[1], z: mid[2] - 0.034, ry: Math.PI, shine: 0.9 });
          buildHandAndBracer(k, m, end, mid, side);
        });
      });
    };

    buildArm(-1, target(-1, STANCE.handR), STANCE.elbowR);
    buildArm(1, target(1, STANCE.handL), STANCE.elbowL);
  });
}

export const gideon: Finished = {
  gait: ORD.gait,
  build: (k, banner) => buildGideon(k, banner),
};
