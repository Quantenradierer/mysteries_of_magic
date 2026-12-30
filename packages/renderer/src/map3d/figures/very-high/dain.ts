// Very-high-detail Dain: broad dwarf hero in fluted full plate with gold filigree,
// sculpted face and multi-lock braided beard, contoured couters and winged poleyns, articulated gauntlets,
// ornate double-bladed axe, riveted oval shield with strapped back, curved tassets, and crested cloak.
import { type BufferGeometry, SphereGeometry } from "three";
import { type Kit, shape } from "../../kit";
import { dome, lathe, oval, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import { finished } from "..";
import { inHead, mix } from "../body";
import type { Finished } from "../finished";
import { byCell, CREST, type Drape, gaze } from "../hero-form";
import { onHead, strapped } from "../sets";
import { both, cap as bodyCap, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, type Fit, GOLD, LEATHER, MAIL, type Race, shade, soldier, STEEL, WOOD } from "../soldier";

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const SKIN = 0xd99a74;
const BEARD = 0x9c4a1c;
const PLATE = 0x9aa5b1;
const EDGE_STEEL = 0xdfe6ec;

/** Fine chainmail weave shading without blocky checkerboard edges. */
const fineMail = (colour: number, cell = 0.0022, round = 64) => (x: number, y: number, z: number): number =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.9 : 1.06);

const rows = (rings: readonly Ring[], by: number): Ring[] =>
  rings.map((g, i) => (i === 0 || i === rings.length - 1 ? g : { at: g.at, w: g.w * (1 + (i % 2 ? by : -by)), h: (g.h ?? g.w) * (1 + (i % 2 ? by : -by)) }));

const soft = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(profile.map(([w, y]) => ({ at: [0, y, 0], w })), n).map(({ at, w }) => [w, at[1]] as const);

const ease = (v: number): number => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.6) - 0.35);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

/** High-resolution draped cloak with smooth folds, trim, lining, and back crest. */
function drapeVeryHigh(
  k: Kit,
  { y, end, top, hem, z, back, wrap = [0.05, 0.07], folds: foldCount = 7, depth = 0.015, from = 0.08, torn = 0, colour, trim = colour, edge = 0.07, lining = shade(colour, 0.62), crest }: Drape,
): void {
  const long = y - end;
  const at = (a: number, t: number, fold: number, lift = 0): V3 => {
    const w = top * (0.94 + 0.06 * Math.min(1, t * 8)) + (hem - top) * t ** 1.3;
    const behind = z + back * t ** 1.6 + 0.011 * Math.sin(Math.PI * Math.min(1, t * 2.2));
    return [a * w, y - t * long - Math.abs(a) ** 3 * 0.014 * (1 - t) + a * a * t ** 4 * 0.022 + lift, -behind + a * a * (wrap[0] + (wrap[1] - wrap[0]) * t) + fold];
  };
  const cols = foldCount * 14;
  const down = [0, 0.03, 0.07, 0.11, 0.16, 0.21, 0.27, 0.33, 0.39, 0.45, 0.52, 0.59, 0.66, 0.73, 0.8, 0.86, 1 - edge, 1 - edge * 0.5, 1];
  const deep = (a: number, t: number): number => -Math.cos(a * Math.PI * foldCount) * depth * ease((t - from) / 0.55);
  const across = (i: number): number => (i / cols) * 2 - 1;
  const cloakRows = down.map((t) =>
    Array.from({ length: cols + 1 }, (_, i) => at(across(i), t, deep(across(i), t), t === 1 && i % 4 === 0 ? torn : t === 1 && i % 2 ? torn * 0.5 : 0)),
  );
  k.add(
    sheet(cloakRows, 0),
    byCell(cols, (j, i) => (j >= down.length - 3 || i <= 1 || i >= cols - 2 ? trim : colour)),
  );
  const liningDown = [1 - (torn > 0 ? edge : 0), 0.86, 0.76, 0.66, 0.56, 0.46, 0.36, 0.26, 0.17, 0.09, 0.03, 0];
  k.add(
    sheet(
      liningDown.map((t) => Array.from({ length: 25 }, (_, i) => at(i / 12 - 1, t, depth * ease((t - from) / 0.55) + 0.007))),
      0,
    ),
    lining,
  );
  if (!crest) return;
  const down0 = crest.at ?? 0.36;
  const reach = ((crest.size ?? 0.06) * 1.15) / long;
  const [p, q] = [down0 - reach, down0 + reach].map((t) => at(0, t, deep(0, t))) as [V3, V3];
  k.group({ x: p[0], y: (p[1] + q[1]) / 2, z: (p[2] + q[2]) / 2 - 0.006, ry: Math.PI }, () =>
    k.group({ rx: Math.atan2(p[2] - q[2], p[1] - q[1]) * -1, s: crest.size ?? 0.06 }, () => {
      for (const o of crest.outline) k.add(plate(o, 0.12, 0.025), crest.colour, { shine: 0.65 });
      for (const o of crest.marks ?? []) k.add(plate(o, 0.2), lining);
    }),
  );
}

/** Grooved beard lock with dark side furrows and highlighted central ridge. */
function beardLock(k: Kit, x: number, w: number, end: number, out: number, zBase = 0.052): void {
  const nRings = 28;
  const sides = 44;
  const rings = smooth([
    { at: [x * 0.72, -0.022, zBase - Math.abs(x) * 0.42], w: w * 0.82, h: 0.017 },
    { at: [x, -0.062, 0.068 - Math.abs(x) * 0.4], w, h: 0.025 },
    { at: [x * 0.95, (-0.062 + end) / 2, 0.084 + out - Math.abs(x) * 0.3], w: w * 0.84, h: 0.024 },
    { at: [x * 0.82, end, 0.074 + out - Math.abs(x) * 0.2], w: w * 0.28, h: 0.01 },
  ], nRings);
  const g = sweep(rings, { sides, ends: [0.004, 0.012] });
  const p = g.getAttribute("position");
  for (let j = 0; j < nRings; j++) {
    for (let i = 0; i < sides; i++) {
      if (i % 3 === 1) {
        const idx = j * sides + i;
        const cx = rings[j]!.at[0];
        const cz = rings[j]!.at[2];
        p.setX(idx, cx + (p.getX(idx) - cx) * 0.86);
        p.setZ(idx, cz + (p.getZ(idx) - cz) * 0.86);
      }
    }
  }
  g.computeVertexNormals();
  k.add(g, (_px, y) => (y < -0.095 ? shade(BEARD, 1.16) : BEARD));
}

/** Articulated dwarf face, sculpted multi-lock braided beard, and fluted nasal helm. */
function buildHead(k: Kit, m: Race["m"]): void {
  inHead(k, m, () => {
    // Sculpted head with broad dwarf jaw and subtle cheek warmth.
    k.add(
      sweep(
        smooth([
          { at: [0, -0.062, 0.008], w: 0.051, h: 0.047 },
          { at: [0, -0.022, 0.004], w: 0.066, h: 0.062 },
          { at: [0, 0.02, 0], w: 0.07, h: 0.066 },
          { at: [0, 0.056, -0.004], w: 0.056, h: 0.055 },
        ], 32),
        { sides: 56, ends: [0.01, 0.014] },
      ),
      (x, y, z) => (z > 0.02 && Math.abs(x) > 0.026 && y > -0.04 && y < 0.01 ? shade(SKIN, 0.96) : SKIN),
    );

    // Broad dwarf nose with bridge and nostrils.
    k.add(
      sweep(
        smooth([
          { at: [0, 0.008, 0.064], w: 0.0085, h: 0.008 },
          { at: [0, -0.008, 0.073], w: 0.0135, h: 0.0125 },
          { at: [0, -0.019, 0.075], w: 0.0165, h: 0.0135 },
          { at: [0, -0.027, 0.066], w: 0.0105, h: 0.0085 },
        ], 16),
        { sides: 28, ends: ["open", 0.004] },
      ),
      shade(SKIN, 0.93),
    );
    both((s) => {
      k.add(new SphereGeometry(0.01, 18, 14), shade(SKIN, 0.91), { x: s * 0.013, y: -0.018, z: 0.068, s: [0.95, 0.9, 0.85] });
      k.add(new SphereGeometry(0.014, 16, 12), shade(SKIN, 0.96), { x: s * 0.036, y: -0.018, z: 0.051, s: [1.1, 0.8, 0.7] });
      k.add(new SphereGeometry(0.0165, 16, 12), shade(SKIN, 0.94), { x: s * 0.069, y: -0.006, z: -0.004, s: [0.48, 1.05, 0.8] });

      // Deep-set gaze and thick furrowed auburn brows.
      gaze(k, s, [0.028, 0.004, 0.0595], 0.0128, 0x4a3020, { tall: 0.95 });
      k.add(
        sweep(
          smooth([
            { at: [s * 0.008, 0.015, 0.072], w: 0.0068, h: 0.0058 },
            { at: [s * 0.026, 0.023, 0.069], w: 0.0088, h: 0.0068 },
            { at: [s * 0.044, 0.021, 0.06], w: 0.0072, h: 0.0058 },
            { at: [s * 0.058, 0.012, 0.047], w: 0.0038, h: 0.0038 },
          ], 18),
          { sides: 20, ends: [0.003, 0.003], side: [0, 1, 0] },
        ),
        (x, y) => (y < 0.015 || Math.abs(x) < 0.015 ? shade(BEARD, 0.85) : shade(BEARD, 1.08)),
      );
    });

    // Distinct sculpted beard locks with fine longitudinal grooves.
    beardLock(k, 0, 0.031, -0.184, 0.007);
    both((s) => {
      beardLock(k, s * 0.037, 0.026, -0.154, 0.003);
      beardLock(k, s * 0.063, 0.021, -0.114, -0.005);
      // Sideburn lock linking beard to temple.
      beardLock(k, s * 0.072, 0.013, -0.076, -0.014, 0.03);

      // Thick sweeping moustache with tapered tips, joined cleanly under the nose.
      k.add(
        sweep(
          smooth([
            { at: [-s * 0.002, -0.033, 0.081], w: 0.0135, h: 0.0115 },
            { at: [s * 0.029, -0.042, 0.079], w: 0.0155, h: 0.0125 },
            { at: [s * 0.056, -0.066, 0.063], w: 0.009, h: 0.008 },
            { at: [s * 0.07, -0.09, 0.057], w: 0.0022, h: 0.0022 },
          ], 18),
          { sides: 24, ends: [0.004, 0.003], side: [0, 1, 0] },
        ),
        shade(BEARD, 1.22),
      );

      // Braided front beard plait: finely woven strands + embossed gold ring + tassel tip.
      const plait: [number, number][] = [];
      for (let i = 0; i < 18; i++) plait.push([0.0082, -0.132 - i * 0.004], [0.0155 - i * 0.00033, -0.13 - i * 0.004]);
      k.group({ x: s * 0.043, y: 0.014, z: 0.088, rx: 0.12 }, () => {
        k.add(lathe(plait.sort((p, q) => p[1] - q[1]), 32, { ends: [0.004, "open"] }), shade(BEARD, 1.12));
        k.add(lathe([[0.0115, -0.009], [0.0148, -0.005], [0.0155, 0], [0.0148, 0.005], [0.0115, 0.009]], 32), GOLD, { y: -0.214, shine: 0.85 });
        k.add(shape.cone(0.011, 0.022, 24), shade(BEARD, 1.16), { y: -0.228, rx: Math.PI });
      });
    });

    // Back hair / mane tucked cleanly inside and below the mail aventail.
    k.add(
      sweep(
        smooth([
          { at: [0, -0.064, -0.032], w: 0.056, h: 0.036 },
          { at: [0, -0.024, -0.024], w: 0.062, h: 0.042 },
          { at: [0, 0.014, -0.016], w: 0.064, h: 0.046 },
        ], 16),
        { sides: 32, ends: [0.005, "open"] },
      ),
      BEARD,
    );

    // Fluted dwarf steel helmet bowl, gold brow band with rivets, nasal guard, and contoured cheek plates.
    const up = 0.016;
    const bowl = lathe(soft([[0.076, 0.014], [0.079, 0.036], [0.07, 0.07], [0.045, 0.098], [0.014, 0.111]], 34), 76, { ends: ["open", 0.004] });
    k.add(bowl, PLATE, { y: up, z: -0.004, shine: 0.95 });

    // Gold brow band with rolled edges and 24 round gold rivets.
    k.add(lathe(soft([[0.077, 0.004], [0.086, 0.009], [0.087, 0.018], [0.085, 0.027], [0.077, 0.032]], 22), 76, { ends: ["open", "open"] }), GOLD, { y: up, z: -0.004, shine: 0.85 });
    for (let i = 0; i < 24; i++) {
      const a = ((i + 0.5) / 24) * TAU;
      k.add(new SphereGeometry(0.0038, 12, 8), shade(GOLD, 1.16), { x: Math.cos(a) * 0.0875, y: up + 0.018, z: Math.sin(a) * 0.0875 - 0.004, shine: 0.9 });
    }

    // Subtle lateral arch rib over the helmet crown.
    k.group({ y: up, z: -0.004, ry: HALF }, () => {
      k.add(
        sweep(
          smooth([
            { at: [0, 0.031, 0.078], w: 0.007, h: 0.0035 },
            { at: [0, 0.068, 0.069], w: 0.007, h: 0.0035 },
            { at: [0, 0.102, 0.041], w: 0.007, h: 0.0035 },
            { at: [0, 0.113, 0], w: 0.007, h: 0.0035 },
            { at: [0, 0.102, -0.041], w: 0.007, h: 0.0035 },
            { at: [0, 0.068, -0.069], w: 0.007, h: 0.0035 },
            { at: [0, 0.031, -0.078], w: 0.007, h: 0.0035 },
          ], 32),
          { sides: 16, ends: ["open", "open"] },
        ),
        shade(PLATE, 0.88),
        { shine: 0.92 },
      );
    });

    // Bevelled nasal bar with delicate central gold ridge & rivets.
    k.add(plate([[-0.0115, -0.048], [0.0115, -0.048], [0.009, 0.022], [-0.009, 0.022]], 0.013, 0.0035), PLATE, { y: 0.012, z: 0.09, shine: 0.95 });
    k.add(shape.box(0.0035, 0.056, 0.004), GOLD, { y: 0.0, z: 0.097, shine: 0.85 });
    for (const y of [-0.034, -0.012, 0.01]) k.add(shape.gem(0.0032), shade(GOLD, 1.2), { y: 0.012 + y, z: 0.099, shine: 0.9 });

    // Hinged cheek guards with gold trim rim & pivot bosses.
    both((s) => {
      const cheekOutline: readonly [number, number][] = [[-0.021, -0.067], [-0.007, -0.064], [0.007, -0.059], [0.016, -0.024], [0.021, 0.011], [-0.023, 0.011]];
      k.add(plate(cheekOutline, 0.011, 0.0035), shade(PLATE, 0.92), { x: s * 0.077, y: 0.012, z: 0.012, ry: s * HALF, shine: 0.92 });
      k.add(
        sweep([...cheekOutline, cheekOutline[0]!].map(([x, y]) => ({ at: [x * 0.86, y * 0.86, 0.004] as V3, w: 0.0028, h: 0.0028 })), { sides: 10, ends: ["open", "open"], side: [0, 0, 1] }),
        GOLD,
        { x: s * 0.077, y: 0.012, z: 0.012, ry: s * HALF, shine: 0.85 },
      );
      k.add(new SphereGeometry(0.008, 16, 12), GOLD, { x: s * 0.084, y: 0.034, z: 0.012, shine: 0.85 });
      k.add(new SphereGeometry(0.0045, 12, 8), GOLD, { x: s * 0.083, y: -0.044, z: 0.008, shine: 0.85 });
    });

    // Mail neck aventail sitting cleanly outside the back hair, ending above the cape collar.
    const aventail = sweep(
      rows(
        smooth([
          { at: [0, -0.038, -0.026], w: 0.076, h: 0.054 },
          { at: [0, -0.012, -0.02], w: 0.076, h: 0.056 },
          { at: [0, 0.018, -0.012], w: 0.078, h: 0.062 },
        ], 28),
        0.016,
      ),
      { sides: 68, ends: ["open", "open"] },
    );
    k.add(aventail, fineMail(0x747e8a, 0.0024, 56), { shine: 0.45 });
  });
}

/** Articulated dwarf plate torso with mail skirt, sculpted breastplate, gold gorget, and ornate belt. */
function buildTrunk(k: Kit, m: Race["m"], dress: Race["cloth"]): void {
  const { waist, chest, shoulder } = m;
  const hem = waist.y - 0.1;

  // Fluted mail hauberk skirt in dark tempered iron mail with darker iron trim along the hem.
  const mailRings = rows(
    smooth([
      { at: [0, hem, 0], w: waist.w * 1.16, h: waist.h * 1.15 },
      { at: [0, hem + 0.032, 0], w: waist.w * 1.13, h: waist.h * 1.11 },
      { at: [0, waist.y - 0.035, 0], w: waist.w * 1.1, h: waist.h * 1.07 },
      { at: [0, waist.y + 0.012, 0], w: waist.w, h: waist.h },
    ], 40),
    0.018,
  );
  const skirt = folds(sweep(mailRings, { sides: 80, ends: [0.008, "open"], square: 2.3 }), 10, (y) => 0.04 * Math.min(1, Math.max(0, (waist.y - y) / 0.1)));
  k.add(skirt, (x, y, z) => (y < hem + 0.007 ? 0x59636e : fineMail(0x747e8a, 0.0022, 68)(x, y, z)), { shine: 0.5 });

  // Sculpted breastplate with central keel ridge, rounded ribcage, and waist fauld lames.
  const cuirass = sweep(
    smooth([
      { at: [0, waist.y - 0.01, 0], w: waist.w * 1.02, h: waist.h * 1.02 },
      { at: [0, waist.y + 0.02, 0.003], w: waist.w * 1.07, h: waist.h * 1.06 },
      { at: [0, waist.y + 0.052, 0.007], w: chest.w * 1.01, h: chest.h * 1.07 },
      { at: [0, chest.y + 0.022, 0.009], w: chest.w * 1.03, h: chest.h * 1.11 },
      { at: [0, shoulder.y + 0.006, 0.002], w: chest.w * 0.94, h: chest.h * 0.92 },
      { at: [0, shoulder.y + 0.045, 0.004], w: 0.076, h: 0.066 },
    ], 40),
    { sides: 76, ends: ["open", 0.004], square: 2.5 },
  );
  k.add(cuirass, (_x, y, z) => (Math.abs(z) < 0.02 && y < waist.y + 0.04 ? shade(PLATE, 0.9) : PLATE), { shine: 0.95 });

  // Fluted waist faulds (overlapping horizontal plate bands) above the belt.
  for (let i = 0; i < 4; i++) {
    const fy = waist.y + 0.01 + i * 0.011;
    const f = 1.03 + i * 0.014;
    k.add(
      lathe([[1.01, -0.006], [1.05, -0.0025], [1.03, 0.006]], 64, { square: 2.4, ends: ["open", "open"] }),
      (_x, y) => (y < -0.003 ? GOLD : shade(PLATE, 0.93)),
      { y: fy, s: [waist.w * f, 1, waist.h * f], shine: 0.88, crisp: true },
    );
  }

  // Ornate rolled gold gorget collar with rivets.
  k.add(
    sweep(
      smooth([
        { at: [0, shoulder.y + 0.028, 0.004], w: 0.09, h: 0.078 },
        { at: [0, shoulder.y + 0.043, 0.004], w: 0.095, h: 0.083 },
        { at: [0, shoulder.y + 0.056, 0.004], w: 0.082, h: 0.072 },
      ], 20),
      { sides: 64, ends: ["open", 0] },
    ),
    GOLD,
    { shine: 0.85 },
  );
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    k.add(new SphereGeometry(0.0038, 12, 8), shade(GOLD, 1.18), { x: Math.cos(a) * 0.093, y: shoulder.y + 0.043, z: Math.sin(a) * 0.082 + 0.004, shine: 0.9 });
  }

  // Heavy bevelled leather belt with metal studs and open-frame dwarven gold buckle with ruby gem.
  const s: V3 = [waist.w * 1.06, 1, waist.h * 1.06];
  k.add(lathe([[1, -0.019], [1.08, -0.008], [1.08, 0.008], [1, 0.019]], 68, { square: 2.3, ends: ["open", "open"] }), dress.belt, { y: waist.y, s });
  for (let i = 0; i < 22; i++) {
    const a = ((i + 0.5) / 22) * TAU;
    const [c, d] = [Math.cos(a), Math.sin(a)];
    if (d > 0.78 && Math.abs(c) < 0.35) continue;
    k.add(new SphereGeometry(0.0045, 12, 8), GOLD, { x: c * s[0] * 1.07, y: waist.y, z: d * s[2] * 1.07, shine: 0.85 });
  }
  k.add(plate(oval(0.036, 0.03, 40), 0.017, 0.0055), GOLD, { y: waist.y, z: waist.h * 1.14, shine: 0.88 });
  k.add(plate(oval(0.02, 0.016, 32), 0.02, 0.003), DARK_STEEL, { y: waist.y, z: waist.h * 1.15, shine: 0.65 });
  k.add(shape.gem(0.01), 0xc8382c, { y: waist.y, z: waist.h * 1.24, s: [0.9, 1.1, 0.65], shine: 0.9 });
}

/** Articulated steel gauntlet with flared gold-rimmed cuff, contoured couter at elbow, and armored fingers. */
function buildHand(k: Kit, _m: Race["m"], at: V3, from: V3): void {
  const back = (t: number): V3 => mix(at, from, t);
  const side = Math.sign(at[0]) || 1;
  // Articulated steel vambrace over forearm.
  k.add(
    sweep(
      smooth([
        { at: back(0.86), w: 0.044, h: 0.043 },
        { at: back(0.62), w: 0.052, h: 0.051 },
        { at: back(0.42), w: 0.047, h: 0.046 },
        { at: back(0.18), w: 0.038, h: 0.037 },
      ], 28),
      { sides: 48, ends: [0, "open"] },
    ),
    PLATE,
    { shine: 0.95 },
  );
  // Rolled gold cuff band.
  k.add(sweep(smooth([{ at: back(0.67), w: 0.055 }, { at: back(0.59), w: 0.057 }, { at: back(0.54), w: 0.054 }], 10), { sides: 44, ends: [0, 0] }), GOLD, { shine: 0.85 });
  // Contoured elbow couter (steel sphere + flush curved gold outer wing cap).
  k.add(new SphereGeometry(0.043, 34, 24), PLATE, { x: from[0], y: from[1], z: from[2], shine: 0.95 });
  k.add(bodyCap(0.034, 0.026, 40), GOLD, { x: from[0] + side * 0.018, y: from[1], z: from[2] - 0.012, rz: -side * HALF, shine: 0.85 });

  // Armored gauntlet hand: backplate + articulated 4 fingers + thumb gripping cleanly.
  const size = 0.041;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.84, 26, 18), shade(PLATE, 0.84), { x: c * 0.25, z: d * 0.25, shine: 0.92 });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void => {
      const pts = smooth(
        [0, 0.35, 0.7, 1].map((t, idx): Ring => {
          const e = wrist + a + (b - a) * t;
          return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (idx === 1 ? 1.12 : 1 - t * 0.16) };
        }),
        14,
      );
      k.add(sweep(pts, { sides: 20, ends: ["open", w * 0.45], side: [0, 1, 0] }), (x, py) => (Math.abs(py - y) < 0.08 && x > 0 ? GOLD : shade(PLATE, 0.82)), { shine: 0.9 });
    };
    [-0.66, -0.22, 0.22, 0.65].forEach((y, i) => finger(y, 0.65, 3.85 - Math.abs(i - 1.5) * 0.14, 0.86, 0.24));
    finger(0.55, -0.4, -2.05, 0.92, 0.24, 0.14);
  });
}

/** Articulated steel greave, winged gold-rimmed poleyn knee cop, and laminated sabaton boot. */
function buildFoot(k: Kit, _m: Race["m"], ankle: V3, knee: V3): void {
  const [x, y, z] = ankle;
  const side = Math.sign(x) || 1;
  k.add(
    sweep(
      smooth([
        { at: [x, y - 0.012, z], w: 0.043, h: 0.044 },
        { at: [(x + knee[0]) / 2, (y + knee[1]) / 2, (z + knee[2]) / 2 - 0.004], w: 0.053, h: 0.055 },
        { at: [knee[0], knee[1] - 0.006, knee[2]], w: 0.047, h: 0.048 },
      ], 26),
      { sides: 48, ends: ["open", 0.01] },
    ),
    PLATE,
    { shine: 0.95 },
  );
  // Winged poleyn knee guard (gold dome + side flange + steel central boss).
  k.add(bodyCap(0.038, 0.036, 44), GOLD, { x: knee[0], y: knee[1] + 0.002, z: knee[2] + 0.03, rx: HALF, shine: 0.85 });
  k.add(new SphereGeometry(0.018, 28, 20), PLATE, { x: knee[0], y: knee[1] + 0.003, z: knee[2] + 0.044, s: [0.95, 0.95, 0.7], shine: 0.95 });
  k.add(
    plate([[-0.012, -0.022], [0.004, -0.019], [0.016, -0.014], [0.018, 0], [0.016, 0.014], [0.004, 0.019], [-0.012, 0.022]], 0.008, 0.0025),
    GOLD,
    { x: knee[0] + side * 0.036, y: knee[1] + 0.002, z: knee[2] + 0.016, ry: side * 0.6, shine: 0.85 },
  );

  // Articulated steel sabaton with overlapping lame ridges, gold toe cap rim, and heavy dark sole.
  k.group({ x, y: y - 0.04, z, ry: side * 0.28 }, () => {
    const sab = smooth([
      { at: [0, 0.03, -0.046], w: 0.035, h: 0.031 },
      { at: [0, 0.036, 0.008], w: 0.046, h: 0.037 },
      { at: [0, 0.027, 0.06], w: 0.045, h: 0.027 },
      { at: [0, 0.018, 0.089], w: 0.028, h: 0.016 },
    ], 28);
    k.add(sweep(sab, { sides: 48, ends: [0.01, 0.008], square: 2.8 }), (_px, py, pz) => (pz > 0.045 && pz < 0.063 && py > 0.015 ? GOLD : shade(PLATE, 0.88)), { shine: 0.9, crisp: true });
    k.add(sweep(smooth([{ at: [0, 0.005, -0.046], w: 0.036, h: 0.006 }, { at: [0, 0.005, 0.01], w: 0.048, h: 0.006 }, { at: [0, 0.005, 0.088], w: 0.03, h: 0.006 }], 12), { sides: 16, square: 2.8, ends: [0.006, 0.006] }), 0x2f2520);
  });
}

const DWARF_VERY_HIGH: Race = {
  m: {
    unit: 1.25,
    hip: { x: 0.072, y: 0.175 },
    thigh: 0.075,
    shin: 0.068,
    shoulder: { x: 0.152, y: 0.37, z: -0.005 },
    upper: 0.1,
    fore: 0.1,
    head: { y: 0.478, z: 0.03, r: 0.088 },
    chest: { y: 0.315, w: 0.142, h: 0.108 },
    waist: { y: 0.222, w: 0.122, h: 0.1 },
    arm: 1.28,
    leg: 1.25,
  },
  skin: SKIN,
  cloth: { legs: DARK_STEEL, boots: PLATE, belt: DARK_LEATHER },
  fine: { sides: 52, rings: 38, relief: 0.015, sleeve: (c) => (c === MAIL ? fineMail(c) : c) },
  head: buildHead,
  trunk: (k, m, dress) => buildTrunk(k, m, dress),
  hand: buildHand,
  foot: buildFoot,
};

/** Three-lame articulated dwarven pauldron with rolled gold rims, rivets, and smooth gold finial boss. */
function pauldron(k: Kit, { m }: Fit, s: 1 | -1): void {
  k.group({ x: s * m.shoulder.x * 1.02, y: m.shoulder.y + 0.012, z: m.shoulder.z ?? 0, rz: -s * 0.42 }, () => {
    for (let i = 2; i >= 0; i--) {
      const lame = sweep(
        smooth([
          { at: [s * i * 0.005, -0.031 - i * 0.026, 0], w: 0.078 - i * 0.004, h: 0.081 - i * 0.005 },
          { at: [s * i * 0.005, -0.004 - i * 0.022, 0], w: 0.075 - i * 0.004, h: 0.078 - i * 0.005 },
          { at: [s * i * 0.005, 0.026 - i * 0.022, 0], w: 0.05, h: 0.052 },
        ], 18),
        { sides: 56, ends: ["open", 0.012] },
      );
      k.add(lame, i % 2 ? shade(PLATE, 0.9) : PLATE, { shine: 0.95 });
    }
    k.add(sweep(smooth([{ at: [0, -0.037, 0], w: 0.081, h: 0.084 }, { at: [0, -0.024, 0], w: 0.082, h: 0.085 }], 8), { sides: 56, ends: ["open", "open"] }), GOLD, { shine: 0.85 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      k.add(new SphereGeometry(0.0036, 12, 8), shade(GOLD, 1.18), { x: Math.cos(a) * 0.082, y: -0.03, z: Math.sin(a) * 0.085, shine: 0.9 });
    }
    // Rounded gold finial boss.
    k.add(new SphereGeometry(0.014, 32, 22), GOLD, { y: 0.037, shine: 0.85 });
    k.add(lathe([[0.016, 0.024], [0.017, 0.03], [0.014, 0.034]], 40), shade(PLATE, 0.9), { shine: 0.95 });
  });
}

const KIT_VERY_HIGH: EquipmentSet = {
  gait: finished("dain")!.gait,
  stance: { twist: -0.2, handR: [-0.56, -0.42, 0.58], handL: [0.42, -0.5, 0.7], elbowR: [-1, -0.6, -0.4], elbowL: [1, -0.5, -0.1], feet: { left: 0.05, right: -0.045 } },
  dress: () => ({ sleeve: STEEL, cuff: STEEL }),
  covers: "helmet",
  shoulders: true,

  head(k, f) {
    // Rich fluted horsehair crest in owner's colour over a clean contoured gold crest base.
    onHead(k, f, () => {
      const row = (r: number, x: number): V3[] =>
        Array.from({ length: 52 }, (_, i) => {
          const t = i / 51;
          const a = 0.2 + t * 2.55;
          const rad = 0.082 + r * (1 - t * 0.4);
          return [x, 0.048 + Math.sin(a) * rad, -0.004 + Math.cos(a) * rad] as V3;
        });
      const crestPaint = (_x: number, y: number, z: number): number =>
        shade(f.banner, (y > 0.145 ? 1.15 : 1.0) * (Math.sin(z * 180 + y * 100) > 0 ? 1.04 : 0.94));
      k.add(sheet([row(-0.02, 0.012), row(-0.006, 0.0115), row(0.006, 0.0108), row(0.018, 0.01), row(0.029, 0.0085), row(0.038, 0.0065), row(0.045, 0.0038), row(0.05, 0)], 0.002), crestPaint);
      k.add(sheet([row(0.05, 0), row(0.045, -0.0038), row(0.038, -0.0065), row(0.029, -0.0085), row(0.018, -0.01), row(0.006, -0.0108), row(-0.006, -0.0115), row(-0.02, -0.012)], 0.002), crestPaint);
      // Smooth contoured gold crest saddle flush on the crown.
      const basePts = Array.from({ length: 48 }, (_, i) => {
        const a = 0.28 + (i / 47) * 2.38;
        return { at: [0, 0.048 + Math.sin(a) * 0.077, -0.004 + Math.cos(a) * 0.077] as V3, w: 0.014, h: 0.007 };
      });
      k.add(sweep(basePts, { sides: 24, ends: [0.003, 0.003] }), GOLD, { shine: 0.85 });
    });
  },

  chest(k, f) {
    const { m, banner } = f;
    both((s) => pauldron(k, f, s));

    // Sculpted bevelled gold chest straps + central medallion on the breastplate.
    both((s) => {
      const strap = [
        { at: [s * 0.02, m.waist.y + 0.035, m.chest.h * 1.18] as V3, w: 0.009, h: 0.004 },
        { at: [s * 0.074, m.chest.y - 0.001, m.chest.h * 1.11] as V3, w: 0.009, h: 0.004 },
        { at: [s * 0.112, m.chest.y + 0.05, m.chest.h * 0.81] as V3, w: 0.009, h: 0.004 },
      ];
      k.add(sweep(smooth(strap, 20), { sides: 16, ends: [0.002, 0.002], side: [0, 1, 0] }), GOLD, { shine: 0.85 });
    });
    k.add(plate([[0, -0.026], [0.011, -0.012], [0.02, 0], [0.011, 0.012], [0, 0.026], [-0.011, 0.012], [-0.02, 0], [-0.011, -0.012]], 0.01, 0.003), GOLD, { y: m.chest.y + 0.01, z: m.chest.h * 1.15, shine: 0.85 });
    k.add(shape.gem(0.0085), shade(banner, 1.25), { y: m.chest.y + 0.01, z: m.chest.h * 1.22, s: [0.85, 1.15, 0.65], shine: 0.9 });

    // Rich owner-coloured front tabard with smooth drape & delicate gold hem tip.
    const y0 = m.waist.y - 0.012;
    const cols = 17;
    const nDown = 16;
    const tabRows: V3[][] = Array.from({ length: nDown }, (_, j) => {
      const t = j / (nDown - 1);
      const halfW = 0.048 + 0.007 * Math.sin(t * Math.PI * 0.85);
      const baseZ = 0.12 + 0.021 * Math.pow(t, 0.75);
      return Array.from({ length: cols }, (_, i) => {
        const a = (i / (cols - 1)) * 2 - 1;
        const pointDrop = t > 0.7 ? (t - 0.7) / 0.3 : 0;
        const yPos = y0 - t * 0.114 - pointDrop * (1 - Math.abs(a)) * 0.021;
        const zFold = baseZ + (1 - a * a) * 0.006 + Math.cos(a * Math.PI * 3) * 0.0018 * t;
        return [a * halfW, yPos, zFold] as V3;
      });
    });
    k.add(sheet(tabRows.reverse(), 0.008), byCell(cols - 1, (j) => (j <= 1 ? GOLD : banner)));

    // Richly folded hero cloak behind with gold trim, fur collar roll, and hammer crest.
    drapeVeryHigh(k, {
      y: m.shoulder.y + 0.03,
      end: m.shoulder.y - 0.262,
      top: 0.122,
      hem: 0.198,
      z: 0.112,
      back: 0.064,
      wrap: [0.03, 0.06],
      folds: 7,
      depth: 0.015,
      from: 0.18,
      colour: banner,
      trim: GOLD,
      edge: 0.09,
      crest: { outline: CREST.hammer, colour: GOLD, at: 0.48, size: 0.074 },
    });
    k.add(
      sweep(
        smooth([
          { at: [-0.112, m.shoulder.y + 0.036, -0.078], w: 0.018 },
          { at: [-0.056, m.shoulder.y + 0.039, -0.102], w: 0.026 },
          { at: [0, m.shoulder.y + 0.04, -0.113], w: 0.031 },
          { at: [0.056, m.shoulder.y + 0.039, -0.102], w: 0.026 },
          { at: [0.112, m.shoulder.y + 0.036, -0.078], w: 0.018 },
        ], 24),
        { sides: 26, ends: [0.016, 0.016], side: [0, 1, 0] },
      ),
      0x7d5f45,
    );
    both((s) => k.add(new SphereGeometry(0.014, 18, 14), GOLD, { x: s * 0.098, y: m.shoulder.y + 0.036, z: -0.072, shine: 0.85 }));
  },

  leg(k, f, side) {
    // Curved steel hip tasset moving with the leg so it never clips during steps.
    const { m } = f;
    k.group({ x: side * (m.hip.x + 0.052), y: m.waist.y - 0.036, rz: side * 0.22 }, () => {
      for (let i = 0; i < 3; i++) {
        k.add(
          dome(
            [[-0.036, -0.016], [0, -0.019], [0.036, -0.016], [0.04, 0.013], [0, 0.015], [-0.04, 0.013]],
            0.014,
            0.008,
            5,
          ),
          (_x, y) => (y < -0.01 ? GOLD : PLATE),
          { y: -i * 0.026, ry: side * HALF, shine: 0.92, crisp: true },
        );
      }
    });
  },

  weapon(k) {
    // Ornate dwarven double-bladed battleaxe with bevelled keen edges, gold cheek inlays, laced haft, and spear finial.
    k.group({ rx: 0.22, rz: 0.16 }, () => {
      k.add(lathe(soft([[0.0145, -0.14], [0.0125, 0], [0.0135, 0.29]], 22), 36), (_x, y) => shade(WOOD, 0.9 + Math.sin(y * 90) * 0.08));
      for (const y of [-0.045, -0.02, 0.005, 0.03, 0.055, 0.08]) {
        k.add(lathe([[0.0168, y - 0.008], [0.0176, y], [0.0168, y + 0.008]], 32, { ends: ["open", "open"] }), DARK_LEATHER);
      }
      k.add(lathe(soft([[0.012, -0.166], [0.022, -0.152], [0.02, -0.132]], 14), 36, { ends: [0.006, 0] }), GOLD, { shine: 0.85 });
      k.add(lathe(soft([[0.022, 0.178], [0.027, 0.192], [0.027, 0.26], [0.021, 0.275]], 16), 36), GOLD, { shine: 0.85 });
      k.add(shape.cone(0.0175, 0.062, 28), STEEL, { y: 0.319, shine: 0.95 });

      k.group({ ry: 1.3 }, () =>
        both((s) => {
          const blade: [number, number][] = [
            [0.012, -0.026],
            [0.032, -0.031],
            [0.052, -0.042],
            [0.072, -0.058],
            [0.088, -0.076],
            [0.105, -0.094],
            [0.118, -0.074],
            [0.129, -0.052],
            [0.135, -0.026],
            [0.137, 0],
            [0.135, 0.026],
            [0.129, 0.052],
            [0.118, 0.074],
            [0.105, 0.094],
            [0.088, 0.076],
            [0.072, 0.058],
            [0.052, 0.042],
            [0.032, 0.031],
            [0.012, 0.026],
          ];
          const outline = s > 0 ? blade : blade.map(([x, y]) => [-x, y] as [number, number]).reverse();
          k.add(plate(outline, 0.022, 0.0095), (x) => (Math.abs(x) > 0.102 ? EDGE_STEEL : 0x98a3af), { y: 0.226, shine: 0.95 });
          k.add(plate(outline.map(([x, y]) => [s * 0.02 + (x - s * 0.02) * 0.5, y * 0.42]), 0.024, 0.0025), GOLD, { y: 0.226, shine: 0.85 });
          for (const ry of [-0.016, 0.016]) k.add(new SphereGeometry(0.0036, 12, 8), shade(GOLD, 1.2), { x: s * 0.056, y: 0.226 + ry, z: 0.013, shine: 0.9 });
        }),
      );
    });
  },

  left(k, f) {
    // Very-high-detail oval dwarf shield: smooth dome in bright owner's colour, wood planks + leather arm straps behind, gold border with neat rivets, and fluted boss.
    strapped(k, f, 0.4, -0.6, () =>
      k.group({ s: 0.8 }, () => {
        const n = 104;
        const rim = oval(0.122, 0.152, n);
        k.add(
          dome(rim, 0.04, 0.014, 18),
          (x, y, z) => (z < 0.005 ? shade(WOOD, Math.floor(x / 0.03 + 5) % 2 ? 0.92 : 1.06) : shade(f.banner, Math.hypot(x / 0.122, y / 0.152) > 0.78 ? 0.9 : 1.08)),
          { crisp: true },
        );
        const edge = (w: number, h: number, z: number, thick: number, colour: number, sides: number): void =>
          void k.add(sweep([...oval(w, h, sides), [w, 0] as [number, number]].map(([x, y]) => ({ at: [x, y, z] as V3, w: thick })), { sides: 20, ends: ["open", "open"], side: [0, 0, 1] }), colour, { shine: 0.85 });
        edge(0.121, 0.151, 0, 0.0108, GOLD, 104);
        edge(0.074, 0.092, 0.0305, 0.0058, GOLD, 72);
        // Sculpted steel central boss with flange collar and rivets.
        k.add(sweep(smooth([{ at: [0, 0, 0.03], w: 0.045, h: 0.051 }, { at: [0, 0, 0.045], w: 0.04, h: 0.046 }, { at: [0, 0, 0.066], w: 0.02, h: 0.024 }], 20), { sides: 60, ends: ["open", 0.006] }), STEEL, { shine: 0.95 });
        for (let i = 0; i < 16; i++) {
          const a = ((i + 0.5) / 16) * TAU;
          k.add(new SphereGeometry(0.0062, 12, 8), CREAM, { x: Math.cos(a) * 0.101, y: Math.sin(a) * 0.126, z: 0.017, shine: 0.65 });
        }
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          k.add(new SphereGeometry(0.005, 12, 8), GOLD, { x: Math.cos(a) * 0.038, y: Math.sin(a) * 0.044, z: 0.038, shine: 0.85 });
        }
        // Wooden vertical cross-brace and leather grip handle on the inside of the shield.
        k.add(shape.box(0.016, 0.18, 0.008), DARK_LEATHER, { z: 0.004 });
      }),
    );
  },
};

export const dain: Finished = {
  gait: finished("dain")!.gait,
  build: (k, banner) => soldier(k, DWARF_VERY_HIGH, KIT_VERY_HIGH, banner),
};
