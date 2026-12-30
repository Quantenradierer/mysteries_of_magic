// Very-high-detail Ren, the war monk: bald square-jawed sage-warrior face with brow furrows,
// gold caste dots, sculpted ears with inner helix and beaded hoop earrings, multi-strand combed
// moustache/beard, muscular chest, back, shoulders and arms with engraved bronze right armlet,
// fine-woven spiral cloth forearm and shin wraps, articulated fists with fingernails, pleated banner
// robe with gold trim, carved prayer beads with collar rings, gold guru bead and multi-strand crimson
// tassel, finely woven conical straw hat with neck cords, folded crimson obi sash, and 5-toed feet.
import { SphereGeometry, TorusGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { elbow, lathe, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { byCell, gaze } from "../hero-form";
import { person } from "../persons";
import { finished } from "..";
import { both, CREAM, type EquipmentSet, type Fit, GOLD, type Measures, shade } from "../soldier";

const SKIN = 0xd79c6c;
const SKIN_SHADE = shade(SKIN, 0.9);
const HAIR = 0x3d322e;
const TROUSERS = 0x6b6470;
const BEAD = 0xa05a30;
const BEAD_LIGHT = 0xd9843c;
const SASH = 0xc8402f;
const STRAW = 0xe2c078;
const STRAW_RIM = 0xb98d45;
const HALF = Math.PI / 2;

const M = person(1.17, {
  hip: { x: 0.052 },
  shoulder: { x: 0.112, y: 0.368 },
  reach: 0.182,
  arm: 1.32,
  leg: 1.2,
  chest: { w: 0.104, h: 0.074, y: 0.328 },
  waist: { w: 0.077, h: 0.06 },
  head: { y: 0.47, z: 0.018, r: 0.068 },
});

const STANCE: EquipmentSet["stance"] = {
  twist: -0.42,
  handR: [-0.3, -0.62, 0.42],
  handL: [0.42, -0.05, 0.8],
  elbowR: [-1, -0.7, -0.2],
  elbowL: [0.9, -0.8, 0],
  feet: { left: 0.085, right: -0.075 },
};

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const turned = ([x, y, z]: V3, a: number): V3 => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];

/** Spiral overlapping cloth bandage wrap along a limb segment from `a` to `b`. */
function spiralWrap(k: Kit, a: V3, b: V3, rA: number, rB: number, turns: number, thick: number): void {
  const dir: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...dir) || 1;
  const [tx, ty, tz] = [dir[0] / len, dir[1] / len, dir[2] / len];
  const flat = Math.hypot(tx, tz) || 1;
  const [sx, sz] = [tz / flat, -tx / flat];
  const [ux, uy, uz] = [ty * sz, tz * sx - tx * sz, -ty * sx];
  const steps = Math.round(turns * 64);
  const pts: Ring[] = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const ang = t * turns * TAU;
    const rad = rA + (rB - rA) * t + 0.0018;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    return {
      at: [
        a[0] + dir[0] * t + (sx * ca + ux * sa) * rad,
        a[1] + dir[1] * t + uy * sa * rad,
        a[2] + dir[2] * t + (sz * ca + uz * sa) * rad,
      ] as V3,
      w: thick,
      h: thick * 0.36,
    };
  });
  k.add(sweep(pts, { sides: 12, ends: [0.002, 0.002], side: [tx, ty, tz] }), (_x, y) => (Math.round(y * 220) % 2 ? CREAM : shade(CREAM, 0.93)));
}

function buildHead(k: Kit, m: Measures): void {
  inHead(k, m, () => {
    // Smooth bald cranium & strong square-jawed monk face with cheek/temple/brow sculpting.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.086, 0.018], w: 0.032, h: 0.022 },
            { at: [0, -0.064, 0.01], w: 0.061, h: 0.048 },
            { at: [0, -0.024, 0.003], w: 0.064, h: 0.064 },
            { at: [0, 0.022, -0.002], w: 0.0675, h: 0.0685 },
            { at: [0, 0.056, -0.006], w: 0.056, h: 0.059 },
            { at: [0, 0.078, -0.008], w: 0.03, h: 0.033 },
          ],
          48,
        ),
        { sides: 80, ends: [0.004, 0.005] },
      ),
      (x, y, z) => {
        if (y < -0.062) return SKIN_SHADE;
        if (z > 0.02 && Math.abs(x) > 0.03 && y > -0.04 && y < 0) return shade(SKIN, 0.96);
        return SKIN;
      },
    );
    k.add(sweep([{ at: [0, -0.13, -0.012], w: 0.043 }, { at: [0, -0.05, -0.006], w: 0.04 }], { sides: 36, ends: ["open", "open"] }), SKIN_SHADE);

    // Sculpted broad nose with flared nostrils & stern mouth.
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.012, 0.06], w: 0.0065 },
            { at: [0, -0.012, 0.072], w: 0.0115, h: 0.01 },
            { at: [0, -0.021, 0.0755], w: 0.0145, h: 0.0115 },
          ],
          18,
        ),
        { sides: 24, ends: ["open", 0.005] },
      ),
      shade(SKIN, 0.95),
    );
    k.add(
      sweep(
        [-0.018, -0.012, -0.006, 0, 0.006, 0.012, 0.018].map((x): Ring => ({
          at: [x, -0.046 - Math.abs(x) * 0.06, 0.059 - x * x * 12],
          w: Math.abs(x) > 0.012 ? 0.0025 : 0.0045,
          h: 0.004,
        })),
        { sides: 12, ends: [0.001, 0.001], side: [0, 1, 0] },
      ),
      0x9a5a44,
    );

    // Brow furrow lines between eyebrows.
    for (const bx of [-0.005, 0.005]) {
      k.add(sweep([{ at: [bx, 0.016, 0.067], w: 0.0018 }, { at: [bx * 1.3, 0.032, 0.065], w: 0.0015 }], { sides: 8, ends: [0.001, 0.001] }), SKIN_SHADE);
    }

    both((s) => {
      gaze(k, s, [0.0275, 0, 0.0595], 0.0125, 0x221a18, { tall: 1.12 });
      // Upper eyelid crease.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.014, 0.008, 0.065], w: 0.0022 },
              { at: [s * 0.028, 0.013, 0.063], w: 0.0026 },
              { at: [s * 0.042, 0.006, 0.054], w: 0.002 },
            ],
            12,
          ),
          { sides: 10, ends: [0.001, 0.001], side: [0, 1, 0] },
        ),
        SKIN_SHADE,
      );
      // Fierce thick stern brows.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.008, 0.026, 0.069], w: 0.0075 },
              { at: [s * 0.03, 0.025, 0.065], w: 0.009 },
              { at: [s * 0.053, 0.016, 0.047], w: 0.0045 },
            ],
            20,
          ),
          { sides: 16, ends: [0.003, 0.003], side: [0, 1, 0] },
        ),
        HAIR,
      );
      // Large monk ears with inner helix & beaded gold hoop earrings.
      k.add(new SphereGeometry(0.0205, 28, 22), shade(SKIN, 0.94), { x: s * 0.069, y: -0.01, z: -0.002, s: [0.5, 1.3, 0.8] });
      k.add(new SphereGeometry(0.012, 20, 16), shade(SKIN, 0.78), { x: s * 0.073, y: -0.009, z: 0.001, s: [0.35, 1.1, 0.65] });
      k.add(new TorusGeometry(0.0115, 0.004, 16, 36), GOLD, { x: s * 0.073, y: -0.042, z: 0.002, ry: HALF, shine: 0.85 });
      k.add(new SphereGeometry(0.0048, 16, 12), GOLD, { x: s * 0.073, y: -0.053, z: 0.002, shine: 0.85 });
      // Multi-strand drooping Fu-Manchu moustache locks.
      for (const [dz, wScale, light] of [[0, 1, 1], [-0.004, 0.65, 1.15], [0.003, 0.45, 0.9]] as const) {
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.004, -0.034, 0.07 + dz], w: 0.0065 * wScale, h: 0.0055 * wScale },
                { at: [s * 0.03, -0.042, 0.069 + dz], w: 0.008 * wScale, h: 0.007 * wScale },
                { at: [s * 0.046, -0.078, 0.066 + dz], w: 0.006 * wScale, h: 0.0055 * wScale },
                { at: [s * 0.05, -0.128, 0.07 + dz], w: 0.0015, h: 0.0015 },
              ],
              24,
            ),
            { sides: 16, ends: [0.002, 0.001], side: [0, 1, 0] },
          ),
          shade(HAIR, light),
        );
      }
      // Small gold moustache rings near chin level.
      k.add(new TorusGeometry(0.0065, 0.0022, 14, 28), GOLD, { x: s * 0.048, y: -0.095, z: 0.068, rx: 1.5, shine: 0.85 });
    });

    // Multi-strand pointed goatee beard + three raised gold caste marks on brow.
    for (const [dx, wScale, light] of [[0, 1, 1], [0.006, 0.6, 1.12], [-0.006, 0.6, 0.9], [0.003, 0.4, 1.18], [-0.003, 0.4, 0.95]] as const) {
      k.add(
        sweep(
          smooth(
            [
              { at: [dx * 0.4, -0.066, 0.052], w: 0.014 * wScale, h: 0.011 * wScale },
              { at: [dx, -0.095, 0.07], w: 0.0135 * wScale, h: 0.011 * wScale },
              { at: [dx * 0.6, -0.14, 0.074], w: 0.008 * wScale, h: 0.007 * wScale },
              { at: [0, -0.182, 0.07], w: 0.0015, h: 0.0015 },
            ],
            24,
          ),
          { sides: 16, ends: [0.003, 0.001] },
        ),
        shade(HAIR, light),
      );
    }
    for (const x of [-0.016, 0, 0.016]) {
      k.add(new SphereGeometry(0.0052, 16, 12), GOLD, { x, y: 0.05 + (x ? 0 : 0.003), z: 0.0575, s: [1, 1, 0.6], shine: 0.85 });
    }
  });
}

function buildTrunk(k: Kit, m: Measures): void {
  const { waist, chest, shoulder, unit: u } = m;
  const torsoGeo = sweep(
    smooth(
      [
        { at: [0, waist.y - 0.03, 0], w: waist.w, h: waist.h },
        { at: [0, waist.y + 0.03, 0], w: waist.w * 0.98, h: waist.h },
        { at: [0, chest.y, 0.003], w: chest.w * 0.98, h: chest.h },
        { at: [0, chest.y + 0.03, 0.002], w: chest.w, h: chest.h * 0.98 },
        { at: [0, shoulder.y + 0.012, 0], w: chest.w * 0.9, h: chest.h * 0.78 },
        { at: [0, shoulder.y + 0.046 * u, 0], w: 0.042 * u, h: 0.042 * u },
      ],
      48,
    ),
    { sides: 80, ends: ["open", "open"], square: 2.3 },
  );
  const tp = torsoGeo.getAttribute("position");
  for (let i = 0; i < tp.count; i++) {
    const [x, y, z] = [tp.getX(i), tp.getY(i), tp.getZ(i)];
    if (z > 0.025 && y > waist.y + 0.01 && y < chest.y) {
      const centerGroove = Math.exp(-((x / 0.016) ** 2)) * 0.0045;
      const abRow = Math.cos((y - waist.y) * 120) * 0.0025 * Math.max(0, 1 - Math.abs(x) / 0.055);
      tp.setZ(i, z - centerGroove + abRow);
    }
    if (z < -0.025 && y > chest.y - 0.01 && y < shoulder.y + 0.01) {
      const spineDip = Math.exp(-((x / 0.018) ** 2)) * 0.006;
      tp.setZ(i, z + spineDip);
    }
  }
  torsoGeo.computeVertexNormals();
  k.add(torsoGeo, SKIN);
  both((s) => k.add(new SphereGeometry(0.052, 28, 22), SKIN, { x: s * 0.046, y: chest.y + 0.014, z: chest.h * 0.72, s: [1.02, 0.74, 0.64] }));
}

function buildChestGear(k: Kit, f: Fit): void {
  const { m, banner } = f;
  const [w, h, sy] = [m.chest.w, m.chest.h, m.shoulder.y];

  // One-shoulder draped robe in owner's colour with diagonal cloth pleats and gold trim piping.
  const band = (front: 1 | -1): void => {
    const ts = Array.from({ length: 24 }, (_, i) => i / 23);
    const vs = Array.from({ length: 23 }, (_, i) => 1 - (i / 22) * 2);
    const row = (v: number): V3[] =>
      ts.map((t): V3 => {
        const x = 0.106 + v * 0.036 - t * (0.2 + v * 0.036);
        const y = sy + 0.04 * (1 - Math.abs(v) * 0.4) - t ** 1.35 * (sy - m.waist.y + 0.045) + v * 0.028 * (t > 0 ? 1 : 0.2) - (v < 0 ? t * 0.02 : 0);
        const side = Math.sqrt(Math.max(0.05, 1 - (Math.abs(x) / (w * 1.22)) ** 2.4));
        const pleat = Math.sin(v * Math.PI * 3) * 0.004 * Math.sin(t * Math.PI);
        return [x, y, front * (t === 0 ? 0.004 : side * h * 1.14 + (front > 0 ? 0.014 * Math.sin(t * Math.PI) : 0.004) + pleat)];
      });
    const rows = vs.map(row);
    if (front > 0) rows.forEach((r) => r.reverse());
    k.add(
      sheet(rows, 0.006),
      byCell(22, (j) => (j === 0 || j === 21 ? shade(banner, 0.9) : banner)),
    );
    for (const v of [1, -1]) {
      k.add(
        sweep(
          row(v)
            .slice(0, front > 0 ? 24 : 21)
            .map((at): Ring => ({ at, w: 0.0065 })),
          { sides: 20, ends: [0.003, 0.003], side: [0, 0, 1] },
        ),
        GOLD,
        { shine: 0.65 },
      );
    }
  };
  band(1);
  band(-1);

  // Carved wooden prayer beads with engraved gold rings between beads, gold guru bead & crimson silk tassel.
  const nBeads = 19;
  const beadPts: Ring[] = Array.from({ length: nBeads + 1 }, (_, i) => {
    const a = (i / nBeads) * TAU;
    const c = Math.cos(a);
    const front = Math.max(0, c);
    return {
      at: [Math.sin(a) * 0.088, sy + 0.026 - front ** 1.5 * 0.105, c > 0 ? 0.036 + c ** 0.6 * (h * 0.82) : c * 0.066 + 0.02] as V3,
      w: 0.0034,
    };
  });
  k.add(sweep(beadPts, { sides: 12, ends: ["open", "open"], side: [0, 1, 0] }), HAIR);
  for (let i = 0; i < nBeads; i++) {
    const p = beadPts[i]!.at;
    const big = i === 0;
    const col = big ? GOLD : i % 4 === 0 ? BEAD_LIGHT : BEAD;
    k.add(new SphereGeometry(big ? 0.0245 : 0.0175, big ? 36 : 28, big ? 28 : 22), col, {
      x: p[0],
      y: p[1],
      z: p[2],
      shine: big ? 0.85 : 0.35,
    });
    if (p[2] > 0.03) {
      k.add(new TorusGeometry(big ? 0.022 : 0.0155, big ? 0.0034 : 0.0024, 18, 40), big ? shade(GOLD, 1.12) : shade(col, 0.72), {
        x: p[0],
        y: p[1],
        z: p[2],
        rx: 0.8,
        ry: p[0] * 4,
        shine: big ? 0.85 : 0.25,
      });
    }
  }
  for (const dx of [-0.009, -0.0045, 0, 0.0045, 0.009]) {
    k.add(
      sweep(
        smooth(
          [
            { at: [dx * 0.3, sy - 0.095, h * 1.35], w: 0.0035 },
            { at: [dx * 0.8, sy - 0.125, h * 1.43], w: 0.0052 },
            { at: [dx * 1.2, sy - 0.16, h * 1.37], w: 0.0025 },
          ],
          16,
        ),
        { sides: 12, ends: [0.002, 0.002] },
      ),
      SASH,
    );
  }

  // Woven conical straw hat hanging behind his shoulders, with finely ribbed lattice weave, banner hatband & neck cords.
  k.group({ x: -0.012, y: m.chest.y + 0.028, z: -h * 1.16, rx: -HALF - 0.12 }, () => {
    const hatGeo = lathe(
      [
        [0.126, 0],
        [0.12, 0.011],
        [0.092, 0.026],
        [0.06, 0.042],
        [0.03, 0.058],
        [0.006, 0.073],
      ],
      112,
      { ends: [-0.022, 0.003] },
    );
    const hp = hatGeo.getAttribute("position");
    for (let i = 0; i < hp.count; i++) {
      const [hx, hy, hz] = [hp.getX(i), hp.getY(i), hp.getZ(i)];
      const r = Math.hypot(hx, hz);
      if (r > 0.01) {
        const rib = 1 + 0.024 * Math.cos(Math.atan2(hz, hx) * 32) + 0.008 * Math.sin(r * 260);
        hp.setXYZ(i, hx * rib, hy, hz * rib);
      }
    }
    hatGeo.computeVertexNormals();
    k.add(hatGeo, (_x, y) => (y < 0.014 ? STRAW_RIM : Math.round(y * 160) % 2 ? STRAW : shade(STRAW, 0.92)), { crisp: true });
    k.add(lathe([[0.072, 0.036], [0.064, 0.043]], 64, { ends: ["open", "open"] }), banner);
    k.add(new TorusGeometry(0.012, 0.0035, 14, 32), STRAW_RIM, { y: 0.07, rx: HALF });
  });
  both((s) =>
    k.add(
      sweep(
        smooth(
          [
            { at: [s * 0.045, sy + 0.01, -h * 0.9], w: 0.003 },
            { at: [s * 0.052, sy + 0.035, 0], w: 0.003 },
            { at: [s * 0.03, sy + 0.022, h * 0.72], w: 0.0028 },
          ],
          16,
        ),
        { sides: 10, ends: [0.001, 0.001], side: [0, 1, 0] },
      ),
      HAIR,
    ),
  );
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  // Overlapping spiral martial-arts cloth forearm wraps.
  spiralWrap(k, mix(from, at, 0.25), mix(from, at, 0.88), 0.0345 * m.arm, 0.029 * m.arm, 4.5, 0.009 * m.arm);

  // Sculpted muscular fist with articulated fingers, knuckles and folded thumb.
  const size = 0.033 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 24, 18), SKIN, { x: c * 0.28, z: d * 0.28, s: [1, 1.05, 0.96] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = [0, 0.14, 0.28, 0.45, 0.62, 0.8, 1].map((t): Ring => {
        const e = wrist + a + (b - a) * t;
        return {
          at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r],
          w: w * (1 - t * 0.2) * (1 + 0.1 * Math.cos(t * 16)),
        };
      });
      k.add(sweep(pts, { sides: 16, ends: ["open", w * 0.45], side: [0, 1, 0] }), shade(SKIN, 1.02));
    };
    [-0.66, -0.22, 0.22, 0.64].forEach((y, i) => finger(y, 0.68, 3.85 - Math.abs(i - 1.5) * 0.14, 0.86, 0.23));
    finger(0.55, -0.35, -2.05, 0.92, 0.24, 0.16);
  });
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const side = Math.sign(x) || 1;
  // Sculpted calf + spiral overlapping cloth shin wraps.
  k.add(
    sweep(
      smooth(
        [
          { at: [x, y - 0.014 * m.unit, z], w: 0.021 * m.leg },
          { at: mix(ankle, knee, 0.55), w: 0.035 * m.leg },
          { at: [knee[0], knee[1] + 0.004, knee[2]], w: 0.0315 * m.leg },
        ],
        22,
      ),
      { sides: 36, ends: ["open", 0.015 * m.leg] },
    ),
    SKIN,
  );
  spiralWrap(k, mix(ankle, knee, 0.04), mix(ankle, knee, 0.78), 0.0325 * m.leg, 0.0385 * m.leg, 5.5, 0.0095 * m.leg);

  // Sculpted bare foot with heel, arch, and 5 distinct articulated toes resting at y = 0.
  k.group({ x, y: y - 0.04 * m.unit, z, ry: side * 0.22, s: m.unit }, () => {
    k.add(
      sweep(
        smooth(
          [
            { at: [0, 0.022, -0.032], w: 0.02 * m.leg, h: 0.018 },
            { at: [0, 0.025, 0.004], w: 0.029 * m.leg, h: 0.023 },
            { at: [0, 0.015, 0.048], w: 0.038 * m.leg, h: 0.013 },
          ],
          18,
        ),
        { sides: 32, ends: [0.008, 0.006], square: 2.5 },
      ),
      SKIN,
    );
    for (let i = 0; i < 5; i++) {
      const tx = -side * (0.032 - i * 0.0165);
      const rToe = i === 0 ? 0.012 : 0.0092 - i * 0.0005;
      const len = 0.046 - i * 0.0025;
      k.add(
        sweep(
          smooth(
            [
              { at: [tx * 0.8, 0.012, 0.042], w: rToe, h: rToe * 0.85 },
              { at: [tx, 0.01, 0.042 + len * 0.6], w: rToe * 0.95, h: rToe * 0.82 },
              { at: [tx, 0.009, 0.042 + len], w: rToe * 0.72, h: rToe * 0.68 },
            ],
            10,
          ),
          { sides: 16, ends: ["open", 0.004] },
        ),
        shade(SKIN, 1.04),
      );
    }
  });
}

function buildLegGear(k: Kit, f: Fit, side: 1 | -1): void {
  const { m, banner } = f;
  const hip: V3 = [side * m.hip.x, m.hip.y, 0];
  const fwd = side > 0 ? 0.085 : -0.075;
  const knee: V3 = [side * m.hip.x * 1.2, m.hip.y - m.thigh * 0.95, fwd * 0.52 + 0.012];

  // Baggy martial-arts trousers gathered below the knee with vertical cloth folds.
  const trouserGeo = sweep(
    smooth(
      [
        { at: [hip[0] * 0.95, hip[1] + 0.02, 0], w: 0.05 * m.leg },
        { at: mix(hip, knee, 0.45), w: 0.059 * m.leg },
        { at: mix(hip, knee, 0.92), w: 0.061 * m.leg },
        { at: [knee[0], knee[1] - 0.018, knee[2]], w: 0.036 * m.leg },
      ],
      44,
    ),
    { sides: 72, ends: [0.01, 0.004] },
  );
  const trp = trouserGeo.getAttribute("position");
  for (let i = 0; i < trp.count; i++) {
    const [tx, ty, tz] = [trp.getX(i), trp.getY(i), trp.getZ(i)];
    const a = Math.atan2(tz - knee[2], tx - knee[0]);
    const fold = 1 + 0.065 * Math.cos(a * 8);
    trp.setXYZ(i, knee[0] + (tx - knee[0]) * fold, ty, knee[2] + (tz - knee[2]) * fold);
  }
  trouserGeo.computeVertexNormals();
  k.add(trouserGeo, TROUSERS);

  // Pleated owner-coloured robe skirt panels with deep pleats and embroidered gold border.
  const { waist } = m;
  k.soft(
    (_x, y) => Math.min(1, Math.max(0, (waist.y - y) / 0.1)) * 0.8,
    () => {
      for (const front of [1, -1]) {
        const cols = 32;
        const ts = Array.from({ length: 22 }, (_, i) => 1 - i / 21);
        const rows = ts.map((t) =>
          Array.from({ length: cols }, (_, i): V3 => {
            const a = (i / (cols - 1)) * 0.94;
            const fold = Math.sin(i * Math.PI * 0.25) * 0.006 * t;
            return [
              side * waist.w * a * (1.06 + t * 0.28),
              waist.y - t * 0.135 * m.unit * (1 - a * 0.18),
              front * (waist.h * Math.sqrt(1 - a ** 2.6 * 0.8) * (1.06 + t * 0.62) + fold + 0.004),
            ];
          }),
        );
        k.add(
          sheet(side * front > 0 ? rows : rows.map((r) => r.reverse()), 0.005),
          (_x, y) => (y < waist.y - 0.11 * m.unit ? GOLD : y < waist.y - 0.1 * m.unit ? shade(banner, 0.82) : banner),
          { crisp: true },
        );
      }
    },
  );

  if (side < 0) return;
  // Layered folded crimson obi sash + sculpted multi-loop tied knot + gold-tipped sash tails.
  k.soft(
    () => 0,
    () => {
      k.add(
        lathe([[1.02, -0.024], [1.1, -0.013], [1.07, -0.004], [1.11, 0.006], [1.08, 0.014], [1.1, 0.022], [1.02, 0.024]], 64, { square: 2.3, ends: ["open", "open"] }),
        (_x, y) => (Math.abs(y + 0.004) < 0.003 || Math.abs(y - 0.014) < 0.003 ? shade(SASH, 0.8) : SASH),
        { y: waist.y, s: [waist.w * 1.06, 1, waist.h * 1.1] },
      );
    },
  );
  k.soft(
    () => 0.4,
    () => {
      k.group({ x: 0.05, y: waist.y, z: waist.h * 1.08, rz: -0.25 }, () => {
        k.add(sweep([{ at: [0, -0.016, 0], w: 0.014, h: 0.014 }, { at: [0, 0.016, 0], w: 0.014, h: 0.014 }], { sides: 20, ends: [0.003, 0.003] }), shade(SASH, 0.9));
        both((s) =>
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, 0, 0], w: 0.008, h: 0.01 },
                  { at: [s * 0.024, s * 0.006, 0.004], w: 0.016, h: 0.014 },
                  { at: [s * 0.032, s * 0.008, 0.002], w: 0.006, h: 0.008 },
                ],
                12,
              ),
              { sides: 16, ends: ["open", 0.003], side: [0, 1, 0] },
            ),
            SASH,
          ),
        );
      });
      for (const [x, l] of [[0.044, 0.132], [0.07, 0.108]] as const) {
        k.add(
          sweep(
            smooth(
              [
                { at: [0.05, waist.y, waist.h * 1.08], w: 0.012, h: 0.004 },
                { at: [x, waist.y - l * 0.5, waist.h * 1.5], w: 0.017, h: 0.0045 },
                { at: [x + 0.006, waist.y - l, waist.h * 1.62], w: 0.019, h: 0.0045 },
              ],
              22,
            ),
            { sides: 16, ends: [0.003, 0.003], side: [1, 0, 0] },
          ),
          (_px, py) => (py < waist.y - l * 0.84 ? GOLD : SASH),
          { crisp: true },
        );
      }
    },
  );
}

function buildRen(k: Kit, banner: number): void {
  const reach = M.upper + M.fore;
  const twist = STANCE.twist ?? 0;
  const target = (side: 1 | -1, h: V3): V3 => {
    const [x, y, z] = turned([side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], twist);
    return turned([x + h[0] * reach, y + h[1] * reach, z + h[2] * reach], -twist);
  };
  const hands = { R: target(-1, STANCE.handR), L: target(1, STANCE.handL) };
  const hintR = turned(STANCE.elbowR, -twist);
  const hintL = turned(STANCE.elbowL, -twist);
  const left = elbow([M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0], hands.L, M.upper, M.fore, hintL);
  const seen = (from: V3, to: V3): V3 => turned([(to[0] - from[0]) / M.unit, (to[1] - from[1]) / M.unit, (to[2] - from[2]) / M.unit], twist);
  const fit: Fit = {
    m: M,
    banner,
    handR: hands.R,
    handL: hands.L,
    dress: { tunic: banner, sleeve: SKIN, cuff: SKIN, legs: TROUSERS, boots: CREAM, belt: GOLD },
    skin: SKIN,
    foreL: seen(left.end, left.mid),
    shaft: seen(hands.R, hands.L),
    trunk: -twist * 0.3,
    twoHands: false,
  };

  both((side) => {
    const hip: V3 = [side * M.hip.x, M.hip.y, 0];
    const forward = side > 0 ? STANCE.feet.left : STANCE.feet.right;
    const { mid, end } = elbow(hip, [side * M.hip.x * 1.35, M.hip.y - (M.thigh + M.shin) * 0.985, forward], M.thigh, M.shin, [side * 0.15, 0, 1]);
    k.part(side > 0 ? "legL" : "legR", hip, () => {
      k.stand(side > 0 ? "legL" : "legR", hip, mid, end);
      buildLegGear(k, fit, side);
      k.part(side > 0 ? "shinL" : "shinR", mid, () => buildFoot(k, M, end, mid));
    });
  });

  k.part("chest", [0, M.waist.y, 0], () => {
    k.soft((_x, y) => (y - M.waist.y + 0.02) / 0.06, () => k.group({ ry: twist * 0.7 }, () => buildTrunk(k, M)));
    k.group({ ry: twist }, () => {
      buildChestGear(k, fit);
      k.group({ ry: -twist }, () => k.part("head", [0, M.head.y - M.head.r * 1.1, M.head.z * 0.5], () => buildHead(k, M)));

      const buildArm = (side: 1 | -1, hand: V3, hint: V3): void => {
        const shoulder: V3 = [side * M.shoulder.x, M.shoulder.y, M.shoulder.z ?? 0];
        const { mid, end } = elbow(shoulder, hand, M.upper, M.fore, hint);
        const up = (t: number, w: number): Ring => ({ at: lerp(shoulder, mid, t), w: w * M.arm });
        const down = (t: number, w: number): Ring => ({ at: lerp(mid, end, t), w: w * M.arm });
        const way = [0, 1, 2].map((i) => (mid[i]! - shoulder[i]!) / M.upper + (end[i]! - mid[i]!) / M.fore);
        const size = Math.hypot(...way) || 1;
        const bent = (x: number, y: number, z: number): number => 0.5 + ((x - mid[0]) * way[0]! + (y - mid[1]) * way[1]! + (z - mid[2]) * way[2]!) / size / (0.036 * M.arm);

        k.part(side > 0 ? "armL" : "armR", shoulder, () => {
          k.part(side > 0 ? "foreL" : "foreR", mid, () => {
            k.soft(bent, () => {
              const armRings = smooth(
                [up(-0.16, 0.032), up(0.18, 0.042), up(0.55, 0.038), up(0.88, 0.031), down(0.16, 0.033), down(0.45, 0.033), down(0.84, 0.025)],
                48,
              );
              k.add(sweep(armRings, { sides: 64, ends: [0.015 * M.arm, "open"] }), SKIN);
            });
            // Bronze warrior armlet on bare right upper arm with raised rim beads.
            if (side < 0) {
              k.add(
                sweep([up(0.42, 0.041), up(0.5, 0.041)], { sides: 40, ends: [0.002, 0.002] }),
                GOLD,
                { shine: 0.85 },
              );
              k.add(sweep([up(0.415, 0.0425), up(0.428, 0.0425)], { sides: 36, ends: [0.001, 0.001] }), shade(GOLD, 1.12), { shine: 0.88 });
              k.add(sweep([up(0.492, 0.0425), up(0.505, 0.0425)], { sides: 36, ends: [0.001, 0.001] }), shade(GOLD, 1.12), { shine: 0.88 });
            }
            buildHand(k, M, end, mid);
          });
        });
      };

      buildArm(-1, hands.R, hintR);
      buildArm(1, hands.L, hintL);
    });
  });
}

export const ren: Finished = {
  gait: finished("ren")!.gait,
  build: (k, banner) => buildRen(k, banner),
};
