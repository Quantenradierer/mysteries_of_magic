// High-detail High Elves (docs/art/high-detail.md): aristocratic elven face, almond green eyes, sculpted
// pointed ears, layered flowing golden hair, long tailored elven tunic with silver collar and belt clasp,
// slender articulated hands, and tall cuffed forest-green boots.
import { BufferAttribute, BufferGeometry, SphereGeometry } from "three";
import { Kit, type ModelGeometry, type Paint, shape } from "../kit";
import { lathe, type Ring, sheet, smooth, sweep, type V3 } from "../shapes";
import { HIGH_ELVES } from "../figures/high-elves";
import { inHead, point, rosy } from "../figures/body";
import { both, type Covered, type Dress, type EquipmentSet, type Measures, type Race, shade, soldier, STEEL, withLeg } from "../figures/soldier";

export const limit = 6500;

const SKIN = 0xf3d3b2;
const HAIR = 0xe9c868;
const SILVER = 0xb9c7d5;
const TAU = Math.PI * 2;

const BARE: EquipmentSet = {
  gait: { walk: "march", strike: "slash" },
  stance: { handR: [-0.2, -0.9, 0.25], handL: [0.2, -0.9, 0.25], elbowR: [-0.6, 0, -1], elbowL: [0.6, 0, -1], feet: { left: 0.02, right: -0.02 } },
  dress: () => ({}),
  covers: "none",
};

const links = (colour: number, cell = 0.007, round = 22): Paint => (x, y, z) =>
  shade(colour, (Math.floor(y / cell) + Math.floor((Math.atan2(z, x) / TAU + 1) * round)) % 2 ? 0.88 : 1.05);

const softProfile = (profile: readonly (readonly [number, number])[], n: number): (readonly [number, number])[] =>
  smooth(profile.map(([w, y]) => ({ at: [0, y, 0], w })), n).map(({ at, w }) => [w, at[1]] as const);

function folds(g: BufferGeometry, n: number, deep: (y: number) => number): BufferGeometry {
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const a = Math.atan2(z, x);
    const f = 1 + deep(y) * (Math.cos(a * n + Math.sin(a * 2) * 0.65) - 0.3);
    p.setXYZ(i, x * f, y, z * f);
  }
  g.computeVertexNormals();
  return g;
}

/** Splits a skirt sweep cleanly along x = 0 so each half moves with its leg. */
function splitHalves(g: BufferGeometry): readonly [BufferGeometry, BufferGeometry] {
  const flat = g.toNonIndexed();
  g.dispose();
  const [p, n] = [flat.getAttribute("position"), flat.getAttribute("normal")];
  const half = (side: 1 | -1): BufferGeometry => {
    const [points, normals]: [number[], number[]] = [[], []];
    for (let i = 0; i < p.count; i += 3) {
      if ((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) * side < 0) continue;
      for (let j = i; j < i + 3; j++) {
        points.push(p.getX(j), p.getY(j), p.getZ(j));
        normals.push(n.getX(j), n.getY(j), n.getZ(j));
      }
    }
    return new BufferGeometry()
      .setAttribute("position", new BufferAttribute(new Float32Array(points), 3))
      .setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  };
  return [half(1), half(-1)];
}

/** Fluted flowing hair sweep with lighter crests and shaded furrows; tapers fluting near the crown so there is no pinch. */
function flowingHair(k: Kit, rings: readonly Ring[], colour: number, sides: number, ends: readonly [number | "open", number | "open"], deep = 0.11, tufts = 0.008, smoothTop = false): void {
  const g = sweep(rings, { sides, ends });
  const p = g.getAttribute("position") as BufferAttribute;
  const furrows = new Set<string>();
  rings.forEach(({ at: [x, , z] }, j) => {
    const fade = smoothTop && j >= rings.length - 3 ? Math.max(0, (rings.length - 1 - j) / 2) : 1;
    for (let i = 0; i < sides; i++) {
      const n = j * sides + i;
      const f = i % 2 ? 1 - deep * fade : 1 + deep * 0.35 * fade;
      p.setX(n, x + (p.getX(n) - x) * f);
      p.setZ(n, z + (p.getZ(n) - z) * f);
      if (j === 0) p.setY(n, p.getY(n) + (i % 2 ? tufts : -tufts));
      if (i % 2 && fade > 0.25) furrows.add([p.getX(n), p.getY(n), p.getZ(n)].join());
    }
  });
  g.computeVertexNormals();
  const [light, dark] = [shade(colour, 1.09), shade(colour, 0.76)];
  k.add(g, (x, y, z) => (furrows.has([x, y, z].join()) ? dark : light));
}

function buildHead(k: Kit, m: Measures, covered: Covered): void {
  inHead(k, m, () => {
    // Refined slender elven skull (`jaw: 0.85`).
    k.add(
      sweep(
        smooth(
          [
            { at: [0, -0.082, 0.016], w: 0.019, h: 0.019 },
            { at: [0, -0.064, 0.01], w: 0.038, h: 0.042 },
            { at: [0, -0.026, 0.004], w: 0.059, h: 0.061 },
            { at: [0, 0.02, 0], w: 0.066, h: 0.066 },
            { at: [0, 0.058, -0.004], w: 0.051, h: 0.054 },
          ],
          9,
        ),
        { sides: covered === "helmet" ? 12 : 20, ends: [0.006, 0.016] },
      ),
      rosy(SKIN),
    );
    if (covered !== "helmet") {
      k.add(sweep([{ at: [0, -0.118, -0.008], w: 0.029 }, { at: [0, -0.05, -0.004], w: 0.027 }], { sides: 10, ends: ["open", "open"] }), shade(SKIN, 0.88));
    }

    // Slender straight aristocratic nose.
    k.add(
      sweep(
        [
          { at: [0, 0.014, 0.061], w: 0.0048, h: 0.005 },
          { at: [0, -0.008, 0.068], w: 0.0058, h: 0.007 },
          { at: [0, -0.022, 0.072], w: 0.0068, h: 0.007 },
          { at: [0, -0.029, 0.064], w: 0.0052, h: 0.005 },
        ],
        { sides: 7, ends: ["open", 0.002] },
      ),
      shade(SKIN, 0.96),
    );

    both((s) => {
      // Emerald green almond eyes with pale sclera and fine arched brows.
      if (covered !== "helmet") {
        k.add(new SphereGeometry(0.012, 9, 6), 0xf6f0e4, { x: s * 0.026, y: 0.001, z: 0.057, s: [1.05, 0.9, 0.52] });
        k.add(new SphereGeometry(0.0084, 8, 5), 0x24553a, { x: s * 0.0255, y: 0.001, z: 0.0608, s: [0.95, 1.0, 0.48] });
        k.add(new SphereGeometry(0.005, 7, 4), 0x101c15, { x: s * 0.0255, y: 0.001, z: 0.0628, s: [0.9, 1.0, 0.42] });
        k.add(shape.gem(0.003), 0xffffff, { x: s * 0.0255 + 0.0035, y: 0.005, z: 0.0648 });
        // Graceful tilted eyelid crease and arched golden-blonde brow.
        k.add(
          sweep(
            [-1, 0, 1].map((t) => ({
              at: [s * 0.026 + t * 0.013, 0.01 + t * 0.002 - Math.abs(t) * 0.0035, 0.06 - Math.abs(t) * 0.0045] as V3,
              w: 0.0026,
              h: 0.0028,
            })),
            { sides: 4, ends: ["open", "open"], side: [0, 1, 0] },
          ),
          shade(SKIN, 0.8),
        );
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.013, 0.02, 0.063], w: 0.0035, h: 0.0028 },
                { at: [s * 0.029, 0.027, 0.06], w: 0.0038, h: 0.0028 },
                { at: [s * 0.045, 0.028, 0.051], w: 0.0022, h: 0.002 },
              ],
              5,
            ),
            { sides: 5, ends: [0.001, 0.001], side: [0, 1, 0] },
          ),
          shade(HAIR, 0.8),
        );
      } else {
        k.add(new SphereGeometry(0.011, 7, 5), 0x24553a, { x: s * 0.026, y: 0.001, z: 0.0585, s: [0.95, 1.15, 0.52] });
        k.add(shape.gem(0.003), 0xffffff, { x: s * 0.026 + 0.0035, y: 0.005, z: 0.0638 });
      }

      // Signature long pointed elven ears with sculpted concave inner shell.
      k.add(
        sweep(
          smooth(
            [
              { at: [s * 0.057, -0.015, -0.002], w: 0.014, h: 0.007 },
              { at: [s * 0.088, 0.004, -0.014], w: 0.016, h: 0.0065 },
              { at: [s * 0.122, 0.036, -0.03], w: 0.011, h: 0.0045 },
              { at: [s * 0.15, 0.069, -0.048], w: 0.002, h: 0.0015 },
            ],
            7,
          ),
          { sides: 7, ends: ["open", 0.0015], side: [0, 1, 0] },
        ),
        SKIN,
      );
      k.add(
        sweep(
          [
            { at: [s * 0.068, -0.008, 0.001], w: 0.006, h: 0.0025 },
            { at: [s * 0.106, 0.024, -0.018], w: 0.0055, h: 0.002 },
            { at: [s * 0.132, 0.049, -0.035], w: 0.002, h: 0.0012 },
          ],
          { sides: 4, ends: ["open", 0.001], side: [0, 1, 0] },
        ),
        shade(SKIN, 0.86),
      );
    });

    if (covered !== "helmet") {
      k.add(
        sweep(
          [-0.018, -0.008, 0, 0.008, 0.018].map((x): Ring => ({
            at: [x, -0.045 + Math.abs(x) * 0.09, 0.061 - x * x * 13],
            w: Math.abs(x) > 0.012 ? 0.0016 : 0.0033,
          })),
          { sides: 5, ends: ["open", "open"], side: [0, 1, 0] },
        ),
        0xc7816a,
      );
    }

    if (covered === "hair") return;
    const under = covered === "helmet";
    const backRings: Ring[] = smooth(
      [
        { at: [0, -0.22, -0.052], w: 0.028, h: 0.014 },
        { at: [0, -0.15, -0.052], w: under ? 0.066 : 0.055, h: under ? 0.032 : 0.024 },
        { at: [0, -0.08, -0.046], w: under ? 0.077 : 0.065, h: under ? 0.044 : 0.034 },
        { at: [0, -0.02, -0.03], w: under ? 0.078 : 0.07, h: under ? 0.052 : 0.048 },
        ...(under
          ? [{ at: [0, 0.012, -0.018] as V3, w: 0.076, h: 0.055 }]
          : [
              { at: [0, 0.036, -0.012] as V3, w: 0.073, h: 0.068 },
              { at: [0, 0.068, -0.003] as V3, w: 0.059, h: 0.062 },
              { at: [0, 0.088, -0.004] as V3, w: 0.026, h: 0.029 },
            ]),
      ],
      under ? 8 : 12,
    );
    flowingHair(k, backRings, HAIR, under ? 10 : 20, [0.012, under ? "open" : 0.005], 0.12, 0.01, !under);

    if (!under) {
      // Sculpted parted front locks swept smoothly from the center crown behind the pointed ears + layered back locks.
      both((s) => {
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.004, 0.082, 0.018], w: 0.014, h: 0.011 },
                { at: [s * 0.024, 0.068, 0.036], w: 0.017, h: 0.012 },
                { at: [s * 0.048, 0.046, 0.038], w: 0.016, h: 0.011 },
                { at: [s * 0.064, 0.014, 0.018], w: 0.014, h: 0.01 },
                { at: [s * 0.064, -0.032, -0.018], w: 0.012, h: 0.009 },
                { at: [s * 0.048, -0.105, -0.044], w: 0.0075, h: 0.006 },
              ],
              10,
            ),
            { sides: 8, ends: ["open", 0.004], side: [0, 1, 0] },
          ),
          (_x, y) => (y > 0.04 ? shade(HAIR, 1.1) : HAIR),
        );
        // Layered flowing back lock flanking the center fall.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.042, 0.035, -0.042], w: 0.016, h: 0.011 },
                { at: [s * 0.048, -0.04, -0.056], w: 0.017, h: 0.011 },
                { at: [s * 0.034, -0.125, -0.062], w: 0.013, h: 0.008 },
                { at: [s * 0.02, -0.195, -0.058], w: 0.005, h: 0.004 },
              ],
              8,
            ),
            { sides: 7, ends: ["open", 0.004], side: [1, 0, 0] },
          ),
          shade(HAIR, 1.04),
        );
        // Braided temple plait gathered at the back with a silver ornament.
        k.add(
          sweep(
            smooth(
              [
                { at: [s * 0.042, 0.042, 0.042], w: 0.0058 },
                { at: [s * 0.064, 0.024, 0.012], w: 0.0058 },
                { at: [s * 0.056, 0.012, -0.035], w: 0.0055 },
                { at: [s * 0.016, 0.008, -0.066], w: 0.0055 },
              ],
              6,
            ),
            { sides: 6, ends: ["open", "open"] },
          ),
          shade(HAIR, 1.15),
        );
        k.add(shape.box(0.007, 0.009, 0.009), SILVER, { x: s * 0.061, y: 0.018, z: -0.01, shine: 0.85 });
      });
      // Delicate silver clasp joining the temple braids at the back of the head.
      k.add(shape.gem(0.009), SILVER, { y: 0.008, z: -0.069, s: [1.1, 1.3, 0.6], shine: 0.9 });
    }
  });
}

function buildTrunk(k: Kit, m: Measures, dress: Dress, mounted: boolean): void {
  const { waist, chest, shoulder, unit } = m;
  const hem = mounted ? waist.y - 0.045 * unit : waist.y - 0.13 * unit;
  const trim = 0xe9e4cf;
  const edge = 0.016 * unit;
  const deep = 0.45;
  const middle: Ring = { at: [0, waist.y, 0], w: waist.w, h: waist.h };
  const hips: Ring = { at: [0, waist.y - 0.035 * unit, 0], w: waist.w * (mounted ? 1.16 : 1.34), h: waist.h * (mounted ? 1.16 : 1.16 + deep * 0.8) };

  const colour = (_x: number, y: number): number => {
    if (mounted) return dress.tunic;
    if (y < hem + 0.012 * unit) return trim;
    if (y < hem + 0.0175 * unit) return SILVER;
    return dress.tunic;
  };

  // Tailored aristocratic elven upper tunic.
  const upper = sweep(
    smooth(
      [
        ...(mounted ? [hips] : []),
        middle,
        { at: [0, chest.y, 0.003], w: chest.w, h: chest.h },
        { at: [0, shoulder.y + 0.004, 0], w: chest.w * 0.96, h: chest.h * 0.86 },
        { at: [0, shoulder.y + 0.036 * unit, 0], w: 0.04 * unit, h: 0.036 * unit },
      ],
      10,
    ),
    { sides: 24, ends: ["open", "open"], square: 2.3 },
  );
  k.add(upper, colour, { crisp: true });

  // Standing ivory & silver-edged elven collar + tailored V-yoke piping & emerald chest brooch.
  k.add(
    lathe(
      softProfile(
        [
          [1.02, -0.006],
          [1.14, 0],
          [1.15, 0.008],
          [1.0, 0.011],
        ],
        5,
      ),
      20,
      { ends: ["open", "open"] },
    ),
    (_x, y) => (y > 0.005 ? SILVER : trim),
    { y: shoulder.y + 0.029 * unit, s: [0.045 * unit, 1, 0.041 * unit], shine: 0.7, crisp: true },
  );
  both((s) => {
    // Ivory & silver chest V-trim + shoulder seam piping lying cleanly on the chest surface.
    k.add(
      sweep(
        [
          { at: [s * 0.036 * unit, shoulder.y + 0.024 * unit, 0.032 * unit], w: 0.004 * unit },
          { at: [s * 0.022 * unit, chest.y + 0.028 * unit, chest.h * 0.94], w: 0.0038 * unit },
          { at: [s * 0.006 * unit, chest.y + 0.014 * unit, chest.h * 1.02], w: 0.0038 * unit },
        ],
        { sides: 5, ends: ["open", "open"] },
      ),
      trim,
    );
    k.add(
      sweep(
        [
          { at: [s * 0.042 * unit, shoulder.y + 0.028 * unit, 0.002], w: 0.0036 * unit },
          { at: [s * shoulder.x * 0.9, shoulder.y + 0.011 * unit, 0.002], w: 0.0036 * unit },
        ],
        { sides: 5, ends: ["open", "open"] },
      ),
      SILVER,
      { shine: 0.75 },
    );
  });
  k.add(shape.gem(0.011 * unit), SILVER, { y: chest.y + 0.014 * unit, z: chest.h * 0.99, s: [1.05, 1.35, 0.55], shine: 0.9 });
  k.add(shape.gem(0.0065 * unit), 0x4f8a50, { y: chest.y + 0.014 * unit, z: chest.h * 1.03, s: [0.9, 1.2, 0.55], shine: 0.8 });

  // Long deeply fluted elven skirt with explicit horizontal hem/silver-trim rings, split per leg.
  if (!mounted) {
    const skirt = folds(
      sweep(
        [
          { at: [0, hem, 0], w: waist.w * 1.62, h: waist.h * (1.67 + deep) },
          { at: [0, hem + 0.012 * unit, 0], w: waist.w * 1.6, h: waist.h * (1.65 + deep) },
          { at: [0, hem + 0.0175 * unit, 0], w: waist.w * 1.58, h: waist.h * (1.62 + deep) },
          ...smooth(
            [
              { at: [0, hem + 0.032 * unit, 0], w: waist.w * 1.52, h: waist.h * (1.55 + deep * 0.94) },
              { ...hips, w: hips.w * 1.05, h: hips.h! * 1.05 },
              { ...middle, at: [0, waist.y - 0.012 * unit, 0] },
            ],
            6,
          ),
        ],
        { sides: 28, ends: ["open", "open"], square: 2.3 },
      ),
      9,
      (y) => 0.08 * Math.min(1, Math.max(0, (waist.y - 0.012 * unit - y) / (waist.y - hem))),
    );
    splitHalves(skirt).forEach((half, right) => {
      k.follow(right ? "legR" : "legL", withLeg(m), () => k.add(half, colour, { crisp: true }));
    });
  }

  // Slender elven belt with ornate silver leaf buckle, studs, hanging belt tip, and hip pouch.
  const s: V3 = [waist.w * 1.05, 1, waist.h * 1.05];
  k.add(
    lathe([[1, -0.012 * unit], [1.07, -0.009 * unit], [1.07, 0.009 * unit], [1, 0.012 * unit]], 24, { square: 2.3, ends: ["open", "open"] }),
    dress.belt,
    { y: waist.y, s },
  );
  if (!mounted) {
    const front = waist.h * 1.12;
    // Ornate silver buckle with green/gold center gem.
    k.add(lathe([[0.017, -0.003], [0.02, 0], [0.017, 0.003]], 12), SILVER, { y: waist.y, z: front, s: [unit * 1.15, unit * 0.9, unit], shine: 0.9 });
    k.add(shape.gem(0.0065 * unit), 0x4f8a50, { y: waist.y, z: front + 0.004, s: [0.85, 1.2, 0.55], shine: 0.7 });
    // Hanging belt strap with silver tip chape.
    k.add(
      sheet(
        [
          [[0.015 * unit, waist.y + 0.003 * unit, front - 0.002], [0.025 * unit, waist.y + 0.003 * unit, front - 0.003]],
          [[0.018 * unit, waist.y - 0.036 * unit, front + 0.005], [0.028 * unit, waist.y - 0.036 * unit, front + 0.003]],
          [[0.02 * unit, waist.y - 0.068 * unit, front + 0.014], [0.029 * unit, waist.y - 0.066 * unit, front + 0.012]],
        ],
        0.003,
      ),
      (_x, y) => (y < waist.y - 0.055 * unit ? SILVER : shade(dress.belt, 1.12)),
      { shine: 0.5, crisp: true },
    );
    // Small silver studs round the belt.
    for (let i = 0; i < 14; i++) {
      const a = ((i + 0.5) / 14) * TAU;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      if (d > 0.72 && Math.abs(c) < 0.38) continue;
      const f = (Math.abs(c) ** 2.3 + Math.abs(d) ** 2.3) ** (-1 / 2.3);
      k.add(shape.gem(0.0034 * unit), SILVER, { x: c * f * s[0] * 1.07, y: waist.y, z: d * f * s[2] * 1.07, shine: 0.85 });
    }
    // Slender elven pouch at the right hip.
    k.group({ x: -waist.w * 0.85, y: waist.y - 0.022 * unit, z: waist.h * 0.82, ry: -0.78, s: unit }, () => {
      k.add(sweep([{ at: [0, -0.024, 0], w: 0.016, h: 0.01 }, { at: [0, 0, 0], w: 0.019, h: 0.012 }, { at: [0, 0.016, 0], w: 0.015, h: 0.009 }], { sides: 8, square: 3, ends: [0.003, 0.002] }), 0x567a48);
      k.add(sweep([{ at: [0, 0.014, 0.01], w: 0.015, h: 0.003 }, { at: [0, -0.004, 0.013], w: 0.013, h: 0.003 }, { at: [0, -0.014, 0.012], w: 0.004, h: 0.003 }], { sides: 4, ends: ["open", 0.002] }), shade(0x567a48, 0.82));
      k.add(shape.gem(0.0038), SILVER, { y: -0.01, z: 0.015, shine: 0.85 });
    });
  }
}

function buildHand(k: Kit, m: Measures, at: V3, from: V3): void {
  const size = 0.0265 * m.unit;
  const wrist = Math.atan2(from[2] - at[2], from[0] - at[0]);
  k.group({ x: at[0], y: at[1], z: at[2], s: size }, () => {
    const [c, d] = [Math.cos(wrist), Math.sin(wrist)];
    k.add(new SphereGeometry(0.8, 8, 6), SKIN, { x: c * 0.3, z: d * 0.3, s: [1, 1.05, 1] });
    const finger = (y: number, a: number, b: number, r: number, w: number, rise = 0): void =>
      void k.add(
        sweep(
          [0, 0.25, 0.55, 0.8, 1].map((t): Ring => {
            const e = wrist + a + (b - a) * t;
            return { at: [Math.cos(e) * r, y + rise * t, Math.sin(e) * r], w: w * (1 - t * 0.2) * (1 + 0.08 * Math.cos(t * 13)) };
          }),
          { sides: 6, ends: ["open", w * 0.42], side: [0, 1, 0] },
        ),
        shade(SKIN, 1.02),
      );
    [-0.68, -0.25, 0.2, 0.64].forEach((y, i) => finger(y, 0.7, 3.9 - Math.abs(i - 1.6) * 0.15, 0.84, 0.23));
    finger(0.55, -0.4, -2.05, 0.9, 0.24, 0.15);
  });
}

function buildFoot(k: Kit, m: Measures, ankle: V3, knee: V3, dress: Dress, mounted: boolean): void {
  const [x, y, z] = ankle;
  const u = m.unit;
  const side = Math.sign(x) || 1;
  const top: V3 = [knee[0], knee[1] - 0.004, knee[2]];
  const on = (t: number, w: number, back = 0): Ring => ({
    at: [x + (top[0] - x) * t, y + (top[1] - y) * t, z + (top[2] - z) * t - back],
    w: w * m.leg,
  });
  const cuff = shade(dress.boots, 1.18);

  // Tall sculpted elven boot shaft with ankle creases and calf contour.
  k.add(
    sweep(
      smooth(
        [
          on(-0.14, 0.025),
          on(0.02, 0.027),
          on(0.11, 0.0245),
          on(0.22, 0.0275),
          ...(mounted ? [] : [on(0.52, 0.033, 0.004)]),
          on(0.74, 0.0355, 0.002),
        ],
        8,
      ),
      { sides: 14, ends: ["open", "open"] },
    ),
    dress.boots,
  );

  // Distinct rolled/pointed turned-down boot cuff.
  k.add(
    sweep(
      [
        on(0.68, 0.0375, 0.002),
        on(0.73, 0.0415, 0.001),
        on(0.95, 0.0415),
        on(1.01, 0.038),
        on(0.98, 0.032),
      ],
      { sides: 14, ends: ["open", "open"] },
    ),
    (_px, py) => (py < y + (top[1] - y) * 0.72 ? shade(cuff, 0.92) : cuff),
    { crisp: true },
  );

  // Boot strap around ankle + silver clasp + front instep laces.
  k.add(sweep([on(0.35, 0.032, 0.003), on(0.39, 0.0335, 0.003), on(0.45, 0.033, 0.003)], { sides: 10, ends: ["open", "open"] }), shade(dress.boots, 0.78));
  k.add(shape.box(0.011, 0.012, 0.005), SILVER, { x: on(0.4, 0).at[0], y: on(0.4, 0).at[1], z: on(0.4, 0).at[2] + 0.032 * m.leg, shine: 0.85 });
  for (let i = 0; i < 3; i++) {
    const lace = on(0.14 + i * 0.07, 0);
    k.add(shape.box(0.014 * m.leg, 0.003 * u, 0.004), 0xe9e4cf, { x: lace.at[0], y: lace.at[1], z: lace.at[2] + 0.025 * m.leg, rz: i % 2 ? 0.2 : -0.2 });
  }

  // Slender pointed elven boot foot with dark sole and heel.
  k.group({ x, y: y - 0.04 * u, z, ry: side * 0.22, s: u }, () => {
    const shoe = smooth(
      [
        { at: [0, 0.023, -0.032], w: 0.02 * m.leg, h: 0.018 },
        { at: [0, 0.026, 0.004], w: 0.026 * m.leg, h: 0.023 },
        { at: [0, 0.018, 0.044], w: 0.022 * m.leg, h: 0.014 },
        { at: [0, 0.013, 0.064], w: 0.012 * m.leg, h: 0.009 },
      ],
      6,
    );
    k.add(sweep(shoe, { sides: 12, ends: [0.008, 0.008], square: 2.4 }), shade(dress.boots, 0.92));
    k.add(
      sweep(
        shoe.map(({ at, w }) => ({ at: [0, 0.0045, at[2] * 1.04] as V3, w: w * 1.08, h: 0.0045 })),
        { sides: 5, turn: Math.PI / 5, ends: [0.006, 0.008] },
      ),
      0x34422a,
    );
  });
}

export const race: Race = {
  ...HIGH_ELVES,
  fine: { sides: 14, rings: 12, relief: 0.03, sleeve: (c) => links(c) },
  head: buildHead,
  trunk: buildTrunk,
  hand: buildHand,
  foot: buildFoot,
  own: {
    spearmen: {
      covers: "none",
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(lathe(softProfile([[0.074, 0.024], [0.076, 0.033], [0.075, 0.042]], 4), 18, { ends: ["open", "open"] }), STEEL, { z: -0.005, s: [1.09, 1, 1.12], shine: 0.9 });
          k.add(point([0, 0.014, 0.074], [0, 0.038, 0.082], [0, 0.068, 0.074], 0.013, { flat: 0.4, side: [1, 0, 0], full: 1.3 }), STEEL, { shine: 0.9 });
          k.add(shape.gem(0.0075), 0x4f8a50, { y: 0.034, z: 0.083, s: [0.85, 1.3, 0.6], shine: 0.85 });
        });
      },
    },
    swordsmen: {
      head(k, f) {
        inHead(k, f.m, () => {
          k.add(
            sweep(
              smooth(
                [
                  { at: [0, 0.01, -0.004], w: 0.074, h: 0.074 },
                  { at: [0, 0.05, -0.006], w: 0.068, h: 0.07 },
                  { at: [0, 0.095, -0.01 - 0.03 * 0.4], w: 0.038, h: 0.042 },
                  { at: [0, 0.205, -0.01 - 0.03], w: 0.004, h: 0.004 },
                ],
                8,
              ),
              { sides: 16, ends: ["open", 0.004] },
            ),
            STEEL,
            { shine: 0.9 },
          );
          k.add(lathe(softProfile([[0.076, 0.002], [0.082, 0.013], [0.075, 0.026]], 4), 18, { ends: ["open", "open"] }), 0xefd88e, { z: -0.004, shine: 0.8 });
          k.add(shape.box(0.014, 0.052, 0.01), 0xefd88e, { y: 0.004, z: 0.08, rx: 0.06, shine: 0.8 });
          both((s) =>
            k.add(
              sheet(
                [
                  [[s * 0.073, 0.008, 0.03], [s * 0.076, 0.008, -0.012]],
                  [[s * 0.056, -0.075, 0.036], [s * 0.066, -0.05, -0.012]],
                ],
                0.006,
              ),
              STEEL,
              { shine: 0.8 },
            ),
          );
        });
      },
    },
  },
};

export const low = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, HIGH_ELVES, BARE, banner);
  return k.build();
};

export const high = (banner: number): ModelGeometry => {
  const k = new Kit(BARE.gait);
  soldier(k, race, BARE, banner);
  return k.build();
};
