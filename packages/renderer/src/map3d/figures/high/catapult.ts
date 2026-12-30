// High-detail Catapult (docs/art/high-detail.md): bevelled oak chassis with bolted iron gusset straps and
// dome rivets, 8-spoke iron-straked siege wheels with hub bands and linchpins, braided torsion rope skein with
// spoked tensioner ratchets, leather-wrapped stop-pad with buckle straps, folded heraldic side banners with
// brass rings, toothed 20-tooth winch ratchet with coiled drum, iron-fingered throwing spoon with high-detail
// boulders in a foredeck ammo cradle, riveted front heraldic shield, and swallowtail pennon.
import { SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { boulder, stony } from "../../places/parts";
import { lathe, plate, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { DARK_OAK, HALF, IRON, line, OAK, ROPE } from "../machines";
import { both, CREAM, DARK_LEATHER, GOLD, shade } from "../soldier";

const base = finished("catapult")!;

const R = 0.135;
const AXLES = [["wheel", 0.235], ["wheelB", -0.235]] as const;
const FRAME = "x16";
const PIN: V3 = [0, 0.27, -0.02];
const FLAG = "x3";

/** A heavy 8-spoke iron-shod medieval siege wheel with iron strake plates, tire bolts, turned nave hub and linchpin. */
function siegeWheel(k: Kit, r: number, s: 1 | -1): void {
  const wide = 0.026;
  const thick = 0.26;
  const round = 32;
  // Wooden felloe ring + outer iron tyre band.
  k.add(
    sweep(
      Array.from({ length: round + 1 }, (_, i) => {
        const a = (i / round) * TAU;
        const m = r * (1 - thick / 2);
        return { at: [0, Math.sin(a) * m, Math.cos(a) * m] as V3, w: wide, h: (r * thick) / 2 };
      }),
      { sides: 8, turn: Math.PI / 8, square: 6, ends: ["open", "open"] },
    ),
    (_x, y, z) => (Math.hypot(y, z) > r * (1 - thick * 0.22) ? IRON : OAK),
    { crisp: true, shine: 0.3 },
  );

  // 8 iron rim strake plates with paired rivets around the outer felloe face.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    k.add(shape.box(wide * 2.04, 0.012, 0.032), shade(IRON, 0.9), {
      y: Math.sin(a) * (r * 0.87),
      z: Math.cos(a) * (r * 0.87),
      rx: -a,
      shine: 0.45,
    });
    for (const da of [-0.08, 0.08]) {
      k.add(shape.gem(0.0044), 0xc3ccd4, {
        x: s * wide * 1.05,
        y: Math.sin(a + da) * (r * 0.87),
        z: Math.cos(a + da) * (r * 0.87),
        shine: 0.65,
      });
    }
  }

  // 16 dome-headed iron tire bolts around the outer iron tyre.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    k.add(shape.gem(0.0055), shade(IRON, 1.3), {
      y: Math.sin(a) * r,
      z: Math.cos(a) * r,
      s: [1.3, 0.7, 0.7],
      shine: 0.65,
    });
  }

  // 8 turned baluster-profile spokes with flared tenons at hub and felloe.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.group({ rx: a }, () => {
      k.add(
        sweep(
          [
            { at: [0, r * 0.21, 0], w: wide * 0.46, h: 0.0135 },
            { at: [0, r * 0.3, 0], w: wide * 0.33, h: 0.0095 },
            { at: [0, r * 0.48, 0], w: wide * 0.42, h: 0.012 },
            { at: [0, r * 0.66, 0], w: wide * 0.33, h: 0.0095 },
            { at: [0, r * 0.78, 0], w: wide * 0.44, h: 0.0135 },
          ],
          { sides: 8, ends: ["open", "open"] },
        ),
        shade(OAK, i % 2 ? 1.08 : 1.02),
      );
    });
  }

  // Turned nave hub with iron binding bands, rivets & protruding axle linchpin.
  k.add(
    lathe(
      [
        [r * 0.24, -wide * 1.35],
        [r * 0.28, -wide * 0.85],
        [r * 0.28, wide * 0.85],
        [r * 0.22, wide * 1.45],
        [r * 0.14, wide * 2.15],
      ],
      18,
      { ends: [0, 0] },
    ),
    (_x, y) => (Math.abs(y) > wide * 1.02 && Math.abs(y) < wide * 1.42 ? IRON : DARK_OAK),
    { rz: -s * HALF, crisp: true, shine: 0.35 },
  );
  // 8 rivets on outer iron hub ring + linchpin.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    k.add(shape.gem(0.0038), 0xc3ccd4, {
      x: s * wide * 1.25,
      y: Math.sin(a) * r * 0.25,
      z: Math.cos(a) * r * 0.25,
      shine: 0.65,
    });
  }
  k.add(shape.box(0.006, 0.04, 0.007), IRON, { x: s * wide * 1.85, shine: 0.6 });
}

/** Multi-turn braided rope lashing around a frame member. */
function richLashing(k: Kit, at: { x?: number; y?: number; z?: number; rx?: number }, w: number, from: number, to: number, turns = 6): void {
  k.group(at, () => {
    for (let i = 0; i < turns; i++) {
      const y = from + ((to - from) * (i + 0.5)) / turns;
      const h = (to - from) / turns / 2;
      k.add(lathe([[w * 0.94, y - h], [w * 1.1, y], [w * 0.94, y + h]], 12, { ends: ["open", "open"] }), i % 2 ? shade(ROPE, 0.85) : ROPE);
    }
  });
}

/** Dome-headed iron bolts placed at a list of coordinates. */
function domeBolts(k: Kit, points: readonly V3[], size = 0.0075, colour = 0xc3ccd4): void {
  for (const [x, y, z] of points) {
    k.add(new SphereGeometry(size, 5, 3), colour, { x, y, z, shine: 0.65 });
  }
}

function build(k: Kit, banner: number): void {
  k.part(FRAME, [0, 0, 0], () => {
    // Axles & 4 siege wheels (`wheel`, `wheelB`).
    for (const [name, z] of AXLES) {
      line(k, [-0.255, R, z], [0.255, R, z], 0.02, DARK_OAK, { sides: 10 });
      k.part(name, [0, R, z], () =>
        both((s) => k.group({ x: s * 0.262, y: R, z }, () => siegeWheel(k, R, s))),
      );
    }

    // Main bed rails, bolted iron gussets, A-frame uprights, braces & draped heraldic banners.
    both((s) => {
      // Bevelled longitudinal bed beam with iron end-caps.
      k.add(
        sweep(
          [
            { at: [s * 0.185, 0.185, -0.37], w: 0.033, h: 0.039 },
            { at: [s * 0.185, 0.185, 0.37], w: 0.033, h: 0.039 },
          ],
          { sides: 8, turn: Math.PI / 8, square: 14, ends: [0, 0] },
        ),
        (_x, _y, z) => (Math.abs(z) > 0.335 ? IRON : OAK),
        { crisp: true, shine: 0.2 },
      );
      for (const zCap of [-0.352, 0.352]) {
        k.add(shape.box(0.072, 0.084, 0.052), IRON, { x: s * 0.185, y: 0.185, z: zCap, shine: 0.45 });
      }

      // Upright A-frame post & diagonal front/rear braces with iron foot brackets.
      k.add(
        sweep(
          [
            { at: [s * 0.185, 0.2, 0.05], w: 0.031, h: 0.045 },
            { at: [s * 0.17, 0.63, 0.05], w: 0.027, h: 0.036 },
          ],
          { sides: 8, turn: Math.PI / 8, square: 14 },
        ),
        shade(OAK, 1.08),
        { facet: true },
      );
      line(k, [s * 0.185, 0.21, 0.3], [s * 0.172, 0.56, 0.06], 0.033, OAK, { sides: 8 });
      line(k, [s * 0.185, 0.21, -0.23], [s * 0.172, 0.56, 0.03], 0.033, OAK, { sides: 8 });

      // Forged iron corner gusset straps & dome rivets.
      k.add(shape.box(0.072, 0.054, 0.094), IRON, { x: s * 0.17, y: 0.6, z: 0.05, shine: 0.45 });
      k.add(shape.box(0.07, 0.042, 0.076), IRON, { x: s * 0.185, y: 0.215, z: 0.05, shine: 0.45 });
      k.add(shape.box(0.07, 0.032, 0.054), IRON, { x: s * 0.185, y: 0.205, z: 0.29, shine: 0.45 });
      k.add(shape.box(0.07, 0.032, 0.054), IRON, { x: s * 0.185, y: 0.205, z: -0.22, shine: 0.45 });

      richLashing(k, { x: s * 0.178, z: 0.05 }, 0.057, 0.5, 0.57, 6);
      richLashing(k, { x: s * 0.185, y: 0.21, z: 0.3, rx: -0.6 }, 0.05, 0.008, 0.064, 5);
      richLashing(k, { x: s * 0.185, y: 0.21, z: -0.23, rx: 0.66 }, 0.05, 0.008, 0.064, 5);

      domeBolts(k, [
        [s * 0.222, 0.165, 0.352], [s * 0.222, 0.205, 0.352], [s * 0.185, 0.228, 0.352],
        [s * 0.222, 0.165, -0.352], [s * 0.222, 0.205, -0.352], [s * 0.185, 0.228, -0.352],
        [s * 0.207, 0.6, 0.025], [s * 0.207, 0.6, 0.075], [s * 0.17, 0.628, 0.05],
        [s * 0.221, 0.215, 0.03], [s * 0.221, 0.215, 0.07],
        [s * 0.221, 0.205, 0.275], [s * 0.221, 0.205, 0.305],
        [s * 0.221, 0.205, -0.205], [s * 0.221, 0.205, -0.235],
      ]);

      // Axle bearing brackets & under-bed struts.
      for (const zAx of [-0.235, 0.235]) {
        k.add(shape.box(0.048, 0.038, 0.05), IRON, { x: s * 0.185, y: R + 0.025, z: zAx, shine: 0.45 });
      }
      for (const z of [0.12, -0.12]) {
        line(k, [s * 0.15, R, z * 1.9], [s * 0.15, 0.17, z * 0.8], 0.015, DARK_OAK, { sides: 6 });
      }

      // Draped heraldic side banner in owner's colour with smooth vertical folds, hanging rod, brass rings & uniform gold hem.
      const cols = 10;
      const rows = 7;
      const grid: V3[][] = Array.from({ length: rows + 1 }, (_, ir) => {
        const v = ir / rows;
        const yBase = 0.275 + v * 0.245;
        const wide = 0.112 - v * 0.037;
        const out = 0.012 * (1 - v);
        return Array.from({ length: cols + 1 }, (_, ic) => {
          const t = (ic / cols) * 2 - 1;
          const wave = Math.sin((ic / cols) * Math.PI * 4) * 0.009 * (1 - v * 0.55);
          const sag = (1 - v) * (1 - t * t) * 0.028;
          return [s * (0.214 + out + wave), yBase - sag, 0.045 + t * wide] as V3;
        });
      });
      k.add(sheet(grid, 0.003), (_x, y, z) => {
        const t = Math.min(1, Math.abs(z - 0.045) / 0.112);
        const bottomAtZ = 0.275 - (1 - t * t) * 0.028;
        return y < bottomAtZ + 0.028 ? GOLD : banner;
      }, { crisp: true });
      line(k, [s * 0.212, 0.522, -0.035], [s * 0.212, 0.522, 0.125], 0.0045, DARK_OAK, { sides: 5 });
      for (const tRing of [-0.8, -0.4, 0, 0.4, 0.8]) {
        k.add(shape.gem(0.005), GOLD, { x: s * 0.215, y: 0.522, z: 0.045 + tRing * 0.075, shine: 0.7 });
      }
      // Top A-frame rivets visible from above.
      domeBolts(k, [[s * 0.158, 0.628, 0.03], [s * 0.182, 0.628, 0.03], [s * 0.158, 0.628, 0.07], [s * 0.182, 0.628, 0.07]], 0.0055);

      // Spoked iron torsion tensioner collar & locking pawl around the skein ends (aligned at y = 0.22).
      k.add(
        sweep(
          [
            { at: [s * 0.205, 0.22, PIN[2]], w: 0.05 },
            { at: [s * 0.23, 0.22, PIN[2]], w: 0.05 },
          ],
          { sides: 16, side: [0, 0, 1] },
        ),
        IRON,
        { shine: 0.55 },
      );
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        k.add(shape.box(0.008, 0.011, 0.011), 0xc3ccd4, {
          x: s * 0.232,
          y: 0.22 + Math.sin(a) * 0.046,
          z: PIN[2] + Math.cos(a) * 0.046,
          rx: -a,
          shine: 0.65,
        });
      }
    });

    // Cross-beams & 6 bevelled deck planks with iron nail heads.
    for (const z of [0.32, -0.32]) k.add(shape.box(0.4, 0.05, 0.06), DARK_OAK, { y: 0.19, z });
    for (let i = 0; i < 6; i++) {
      const pz = 0.095 + i * 0.046;
      k.add(shape.box(0.31, 0.02, 0.041), shade(0xc99258, i % 2 ? 0.94 : 1.05), { y: 0.215, z: pz });
      domeBolts(k, [[-0.13, 0.226, pz], [0.13, 0.226, pz]], 0.004, IRON);
    }

    // Top stop-bar with iron end collars, smooth hide cushion pad & buckled leather straps (zero sawtooth!).
    k.add(shape.box(0.42, 0.052, 0.052), shade(OAK, 1.1), { y: 0.645, z: 0.05 });
    both((s) => k.add(shape.box(0.052, 0.076, 0.072), IRON, { x: s * 0.194, y: 0.645, z: 0.05, shine: 0.45 }));
    k.add(
      sweep(
        smooth(
          [
            { at: [-0.082, 0.645, 0.044], w: 0.036 },
            { at: [-0.065, 0.645, 0.044], w: 0.052 },
            { at: [0, 0.645, 0.044], w: 0.054 },
            { at: [0.065, 0.645, 0.044], w: 0.052 },
            { at: [0.082, 0.645, 0.044], w: 0.036 },
          ],
          11,
        ),
        { sides: 14, side: [0, 0, 1] },
      ),
      0xc8a57a,
    );
    for (const sx of [-0.045, 0.045]) {
      k.add(lathe([[0.055, -0.006], [0.055, 0.006]], 14), DARK_LEATHER, { x: sx, y: 0.645, z: 0.044, rz: HALF });
      k.add(shape.box(0.014, 0.016, 0.006), GOLD, { x: sx, y: 0.698, z: 0.044, shine: 0.7 });
    }

    // Braided torsion rope skein (`PIN`).
    k.add(
      sweep(
        Array.from({ length: 21 }, (_, i) => ({
          at: [-0.16 + i * 0.016, PIN[1] - 0.03, PIN[2]] as V3,
          w: i % 2 ? 0.043 : 0.034,
        })),
        { sides: 14, side: [0, 0, 1] },
      ),
      (x) => (Math.floor((x + 0.2) / 0.016) % 2 ? ROPE : shade(ROPE, 0.82)),
      { crisp: true },
    );

    // Throwing arm (`arm`) and payload boulder (`x1`).
    k.part("arm", [PIN[0], PIN[1] - 0.03, PIN[2]], () => {
      k.group({ y: PIN[1] - 0.03, z: PIN[2], rx: -1.12 }, () => {
        k.add(
          sweep(
            [
              { at: [0, -0.07, 0], w: 0.031 },
              { at: [0, 0.1, 0], w: 0.036, h: 0.032 },
              { at: [0, 0.42, 0], w: 0.026, h: 0.024 },
            ],
            { sides: 8, turn: Math.PI / 8, square: 12 },
          ),
          0xc48a50,
          { facet: true },
        );
        for (const y of [0.13, 0.28, 0.4]) k.add(shape.box(0.066, 0.026, 0.06), IRON, { y, shine: 0.45 });
        domeBolts(k, [[0.036, 0.13, 0], [-0.036, 0.13, 0], [0.036, 0.28, 0], [-0.036, 0.28, 0], [0.036, 0.4, 0], [-0.036, 0.4, 0]], 0.0065);
        richLashing(k, {}, 0.044, 0.18, 0.35, 7);
        // Iron-rimmed wooden throwing cup with forged iron cradle straps & rivets.
        k.group({ y: 0.485, z: 0.012, rx: HALF - 0.45 }, () => {
          k.add(
            lathe([[0.035, -0.045], [0.078, -0.012], [0.094, 0.032], [0.074, 0.028], [0.03, -0.012]], 20),
            (_x, y) => (y > 0.02 ? IRON : y < -0.02 ? shade(DARK_OAK, 0.9) : shade(DARK_OAK, 1.15)),
            { shine: 0.35, crisp: true },
          );
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU;
            k.add(sweep([
              { at: [Math.cos(a) * 0.036, -0.042, Math.sin(a) * 0.036], w: 0.0045 },
              { at: [Math.cos(a) * 0.08, -0.01, Math.sin(a) * 0.08], w: 0.0045 },
              { at: [Math.cos(a) * 0.094, 0.03, Math.sin(a) * 0.094], w: 0.005 },
            ], { sides: 4 }), IRON, { shine: 0.5 });
            k.add(shape.gem(0.0046), 0xc3ccd4, { x: Math.cos(a) * 0.093, y: 0.028, z: Math.sin(a) * 0.093, shine: 0.65 });
          }
        });
        k.part("x1", [0, 0.5, 0.05], () =>
          k.add(boulder(0.088, 5, 2, { sunk: 9 }), stony(0x8d867c, 0xd0c9bc, 0.088), { y: 0.505, z: 0.055 }),
        );
      });
    });

    // Rear winch (`x2`) with coiled rope drum, 16-tooth ratchet gear & 4-spoked capstan cranks.
    const w: V3 = [0, 0.255, -0.34];
    both((s) => k.add(shape.box(0.032, 0.12, 0.072), OAK, { x: s * 0.17, y: 0.25, z: w[2] }));
    k.part("x2", w, () => {
      k.add(sweep([{ at: [-0.245, w[1], w[2]], w: 0.016 }, { at: [0.245, w[1], w[2]], w: 0.016 }], { sides: 12, side: [0, 0, 1] }), DARK_OAK);
      k.add(
        sweep(
          Array.from({ length: 17 }, (_, i) => ({
            at: [-0.072 + i * 0.009, w[1], w[2]] as V3,
            w: i % 2 ? 0.032 : 0.027,
          })),
          { sides: 14, side: [0, 0, 1] },
        ),
        (x) => (Math.floor((x + 0.09) / 0.009) % 2 ? ROPE : shade(ROPE, 0.84)),
        { crisp: true },
      );
      k.add(lathe([[0.038, -0.006], [0.038, 0.006]], 16), IRON, { x: 0.142, y: w[1], z: w[2], rz: HALF, shine: 0.55 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        k.add(shape.box(0.01, 0.01, 0.008), shade(IRON, 1.2), {
          x: 0.142,
          y: w[1] + Math.sin(a) * 0.04,
          z: w[2] + Math.cos(a) * 0.04,
          rx: -a,
          shine: 0.6,
        });
      }
      both((s) => {
        for (const rx of [0.4, 0.4 + HALF]) {
          k.add(
            lathe([[0.009, -0.098], [0.013, -0.078], [0.009, -0.045], [0.009, 0.045], [0.013, 0.078], [0.009, 0.098]], 8),
            OAK,
            { x: s * 0.235, y: w[1], z: w[2], rx },
          );
        }
        k.add(lathe([[0.026, -0.01], [0.026, 0.01]], 14), IRON, { x: s * 0.235, y: w[1], z: w[2], rz: HALF, shine: 0.5 });
      });
    });

    // Spare boulders in a timber cradle chock on the foredeck.
    k.add(shape.box(0.24, 0.018, 0.018), DARK_OAK, { y: 0.228, z: 0.29 });
    both((s) => k.add(shape.box(0.018, 0.02, 0.16), DARK_OAK, { x: s * 0.125, y: 0.228, z: 0.21 }));
    for (const [x, z, r] of [[-0.09, 0.2, 0.055], [0.06, 0.24, 0.06], [-0.01, 0.13, 0.05]] as const) {
      k.add(boulder(r * 1.08, Math.round(z * 100), 2, { sunk: 0.7 }), stony(0x8d867c, 0xcdc6b9, r), { x, y: 0.225 + r * 0.7, z });
    }

    // Flagpole with iron mounting bands, gold finial & gold-edged swallowtail pennon (`x3`).
    line(k, [-0.17, 0.64, 0.05], [-0.17, 0.95, 0.05], 0.011, DARK_OAK, { sides: 8 });
    for (const fy of [0.68, 0.76]) {
      k.add(lathe([[0.014, -0.008], [0.014, 0.008]], 8), IRON, { x: -0.17, y: fy, z: 0.05, shine: 0.55 });
    }
    k.add(shape.gem(0.021), GOLD, { x: -0.17, y: 0.965, z: 0.05, shine: 0.65 });
    k.part(FLAG, [-0.17, 0.88, 0.05], () => {
      const cols = 10;
      const rows = 6;
      const grid: V3[][] = Array.from({ length: rows + 1 }, (_, j) => {
        const v = j / rows;
        return Array.from({ length: cols + 1 }, (_, i) => {
          const u = i / cols;
          const z = 0.04 - u * 0.24;
          const x = -0.17 + Math.sin(u * Math.PI * 1.7) * 0.017 * u;
          const yTop = 0.94 - u * 0.065;
          const yBot = 0.8 + u * 0.06;
          return [x, yBot + (yTop - yBot) * v, z] as V3;
        });
      });
      k.add(sheet(grid, 0.003), (_x, y, z) => {
        const u = Math.max(0, (0.04 - z) / 0.24);
        const yTop = 0.94 - u * 0.065;
        const yBot = 0.8 + u * 0.06;
        const v = (y - yBot) / (yTop - yBot || 1);
        return u > 0.805 || v < 0.162 || v > 0.838 ? GOLD : banner;
      }, { crisp: true });
    });

    // Bevelled heraldic front shield in owner's colour with cream border, gold cross rib & dome rivets.
    k.add(plate([[-0.062, -0.052], [0, -0.072], [0.062, -0.052], [0.062, 0.052], [-0.062, 0.052]], 0.014, 0.003), CREAM, { y: 0.2, z: 0.383 });
    k.add(plate([[-0.045, -0.037], [0, -0.053], [0.045, -0.037], [0.045, 0.037], [-0.045, 0.037]], 0.014, 0.003), banner, { y: 0.2, z: 0.39 });
    k.add(shape.box(0.01, 0.068, 0.006), GOLD, { y: 0.195, z: 0.397, shine: 0.65 });
    k.add(shape.box(0.068, 0.01, 0.006), GOLD, { y: 0.205, z: 0.397, shine: 0.65 });
    domeBolts(k, [[-0.052, 0.242, 0.392], [0.052, 0.242, 0.392], [0, 0.142, 0.392]], 0.005, GOLD);
  });
}

export const catapult: Finished = { ...base, build };
