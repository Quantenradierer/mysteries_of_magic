// High-detail Air Ship (docs/art/high-detail.md): smooth 80-sided gore-cushioned dirigible envelope with
// diamond rope harness, knots, brass hoops and riveted nose/tail caps; ribbed cambered fins; clinker-planked
// gondola with interior ribs, stern gallery and deck cargo; riveted brass portholes; cinched sandbags;
// crow's-foot rigging; cambered 4-blade propeller; torsion stone thrower with ratchet wheel; and sculpted crew.
import { BufferAttribute, SphereGeometry } from "three";
import { finished } from "..";
import { type Kit, shape } from "../../kit";
import { TAU } from "../../motion";
import { boulder, stony } from "../../places/parts";
import { lathe, plate, type Ring, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { DARK_OAK, HALF, IRON, lashing, line, OAK, rivets, ROPE } from "../machines";
import { onHull, type Station, stationAt } from "../ships";
import { both, CREAM, DARK_LEATHER, GOLD, LEATHER, shade } from "../soldier";

const base = finished("air-ship")!;

const STATIONS: readonly Station[] = [
  { z: -0.36, water: 0.03, rail: 0.1, y: 0.33 },
  { z: -0.24, water: 0.05, rail: 0.135, y: 0.305 },
  { z: 0, water: 0.055, rail: 0.15, y: 0.29 },
  { z: 0.2, water: 0.045, rail: 0.13, y: 0.3 },
  { z: 0.34, water: 0.02, rail: 0.07, y: 0.32 },
  { z: 0.42, water: 0.006, rail: 0.012, y: 0.345 },
];
const KEEL = 0.05;
const SILK = 0xf0b64a;
const BRASS = 0xd9a844;
const SKIN = 0xe0ac7e;
const [MID, LONG, WIDE]: [V3, number, number] = [[0, 0.93, 0.02], 0.6, 0.345];
const [PROP, ARM, STONE, FIN] = ["x1", "x2", "x3", "x4"] as const;

const GORES = 20;
const SEG_PER_GORE = 4;
const ENV_SIDES = GORES * SEG_PER_GORE;

/** Builds the envelope profile with exact ring stops at y = ±0.8 * LONG so cap colour boundaries never sawtooth. */
function envelopeRings(): Ring[] {
  const outline = [
    [0.09, -0.985], [0.22, -0.92], [0.33, -0.86], [0.46, -0.78], [0.62, -0.66],
    [0.86, -0.38], [0.985, -0.06], [0.985, 0.2], [0.86, 0.5], [0.6, 0.76],
    [0.44, 0.84], [0.3, 0.92], [0.18, 0.96], [0.07, 0.99],
  ] as const;
  const raw = smooth(outline.map(([r, y]) => ({ at: [0, y * LONG, 0] as V3, w: r * WIDE })), 31);
  // Snap the two rings nearest ±0.795 * LONG to exact boundaries so every triangle lies cleanly on one side.
  const snap = (targetY: number): void => {
    let best = 0;
    for (let i = 1; i < raw.length - 1; i++) {
      if (Math.abs(raw[i]!.at[1] - targetY) < Math.abs(raw[best]!.at[1] - targetY)) best = i;
    }
    raw[best] = { ...raw[best]!, at: [0, targetY, 0] };
  };
  snap(-0.795 * LONG);
  snap(0.795 * LONG);
  return raw;
}

/** Smooth envelope radius at longitudinal fraction t in [-0.98, 0.98], including gore puff allowance. */
function envRadiusAt(rings: readonly Ring[], t: number): number {
  const yTarget = t * LONG;
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i]!;
    const b = rings[i + 1]!;
    if (yTarget >= a.at[1] && yTarget <= b.at[1]) {
      const f = (yTarget - a.at[1]) / (b.at[1] - a.at[1] || 1);
      return a.w * (1 - f) + b.w * f;
    }
  }
  return rings[0]!.w;
}

function buildEnvelope(k: Kit, banner: number): void {
  const skin = envelopeRings();
  const env = sweep(skin, { sides: ENV_SIDES, ends: ["open", "open"], turn: Math.PI / GORES });
  const pos = env.getAttribute("position") as BufferAttribute;
  // Soft rounded cushion swell across each 4-segment gore: 0=seam, 1=0.707, 2=1.0, 3=0.707.
  for (let j = 0; j < skin.length; j++) {
    const rFactor = skin[j]!.w / WIDE;
    const amp = 0.015 * Math.sin(Math.min(1, rFactor) * Math.PI * 0.55);
    for (let i = 0; i < ENV_SIDES; i++) {
      const idx = j * ENV_SIDES + i;
      const lobe = Math.sin(((i % SEG_PER_GORE) / SEG_PER_GORE) * Math.PI); // 0, 0.707, 1, 0.707
      const swell = 1 - amp * 0.45 + amp * 1.45 * lobe;
      pos.setX(idx, pos.getX(idx) * swell);
      pos.setZ(idx, pos.getZ(idx) * swell);
    }
  }
  env.computeVertexNormals();

  k.add(env, (x, y, z) => {
    const a = (Math.atan2(z, x) + TAU) % TAU;
    const gore = Math.floor((a / TAU) * GORES + 0.5) % GORES;
    const seamDist = Math.abs(((a / TAU) * GORES + 0.5) % 1 - 0.5);
    const seamShade = seamDist > 0.4 ? 0.87 : 1.04;
    const light = (gore % 2 ? 0.95 : 1.05) * seamShade * (1.02 - 0.12 * (y / LONG) ** 2);
    if (y > LONG * 0.795 || y < -LONG * 0.795) return shade(banner, light);
    return shade(gore % 5 < 2 ? banner : SILK, light);
  }, { x: MID[0], y: MID[1], z: MID[2], rx: HALF, crisp: true, shine: 0.12 });

  // Brass nose cap with flanged collar, rivets, concentric rings and prow finial.
  k.group({ x: MID[0], y: MID[1], z: MID[2] + LONG * 0.915, rx: HALF }, () => {
    k.add(lathe([
      [0.148, -0.012], [0.153, 0.002], [0.138, 0.01], [0.102, 0.032],
      [0.088, 0.04], [0.052, 0.06], [0.022, 0.085], [0.004, 0.106],
    ], 20, { ends: ["open", 0.003] }), (_x, y) => (y < 0.008 || (y > 0.036 && y < 0.046) ? shade(GOLD, 0.86) : GOLD), { shine: 0.75, crisp: true });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      k.add(shape.gem(0.0055), BRASS, { x: Math.cos(a) * 0.15, y: 0.001, z: Math.sin(a) * 0.15, shine: 0.8 });
    }
  });

  // Rear brass tail collar & finial (compact so the blue tail gores and fins stay prominent).
  k.group({ x: MID[0], y: MID[1], z: MID[2] - LONG * 0.96, rx: -HALF }, () => {
    k.add(lathe([
      [0.082, -0.008], [0.086, 0.002], [0.068, 0.012], [0.036, 0.028], [0.01, 0.04],
    ], 16, { ends: ["open", 0.003] }), (_x, y) => (y < 0.005 ? shade(GOLD, 0.85) : GOLD), { shine: 0.68, crisp: true });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      k.add(shape.gem(0.0042), BRASS, { x: Math.cos(a) * 0.084, y: 0.001, z: Math.sin(a) * 0.084, shine: 0.8 });
    }
  });

  // Girth hoops sitting cleanly outside the puffed gores + brass harness clasps.
  const hoopTs = [-0.54, -0.24, 0.07, 0.36, 0.62] as const;
  for (const t of hoopTs) {
    const rr = envRadiusAt(skin, t) * 1.024;
    const zPos = MID[2] + t * LONG;
    const pts = Array.from({ length: 37 }, (_, i) => {
      const a = (i / 36) * TAU;
      return { at: [Math.cos(a) * rr, MID[1] + Math.sin(a) * rr, zPos] as V3, w: 0.0095, h: 0.0075 };
    });
    k.add(sweep(pts, { sides: 6, side: [0, 0, 1], ends: ["open", "open"] }), 0x9a6b38);
    both((s) => {
      const a = -0.68;
      k.add(shape.box(0.016, 0.022, 0.022), BRASS, {
        x: s * Math.cos(a) * rr,
        y: MID[1] + Math.sin(a) * rr,
        z: zPos,
        rz: s * (HALF + a),
        shine: 0.7,
      });
    });
  }

  // Longitudinal harness cords + diamond upper rigging net with rope knots.
  const netSteps = [-0.66, -0.54, -0.39, -0.24, -0.09, 0.07, 0.22, 0.36, 0.5, 0.62, 0.72];
  both((s) => {
    // Belly load-bearing catenary rope.
    k.add(sweep(netSteps.map((t) => {
      const a = -0.68;
      const r = envRadiusAt(skin, t) * 1.024;
      return { at: [s * Math.cos(a) * r, MID[1] + Math.sin(a) * r, MID[2] + t * LONG] as V3, w: 0.0085 };
    }), { sides: 5 }), 0x966838);

    // Upper longitudinal ropes + knots on the visible upper/side flank.
    for (const aBase of [0.05, 0.75, 1.32]) {
      k.add(sweep(netSteps.map((t) => {
        const r = envRadiusAt(skin, t) * 1.023;
        return { at: [s * Math.cos(aBase) * r, MID[1] + Math.sin(aBase) * r, MID[2] + t * LONG] as V3, w: 0.0052 };
      }), { sides: 4 }), 0xa47440);
    }
    for (const t of hoopTs) {
      const r = envRadiusAt(skin, t) * 1.026;
      for (const aKnot of [-0.68, 0.05, 0.75, 1.32]) {
        k.add(shape.gem(0.008), 0x85582c, {
          x: s * Math.cos(aKnot) * r,
          y: MID[1] + Math.sin(aKnot) * r,
          z: MID[2] + t * LONG,
        });
      }
    }
    // 5-point curved diagonal diamond cords so they hug the balloon profile cleanly without dipping.
    for (let h = 0; h < hoopTs.length - 1; h++) {
      const t0 = hoopTs[h]!;
      const t1 = hoopTs[h + 1]!;
      for (const [a0, a1] of [[-0.68, 0.05], [0.05, -0.68], [0.05, 0.75], [0.75, 0.05], [0.75, 1.32], [1.32, 0.75]] as const) {
        const pts = [0, 0.25, 0.5, 0.75, 1].map((u) => {
          const t = t0 + (t1 - t0) * u;
          const a = a0 + (a1 - a0) * u;
          const r = envRadiusAt(skin, t) * 1.025;
          return { at: [s * Math.cos(a) * r, MID[1] + Math.sin(a) * r, MID[2] + t * LONG] as V3, w: 0.0042 };
        });
        k.add(sweep(pts, { sides: 4 }), 0xab7c48);
      }
    }
  });
}

function buildFins(k: Kit, banner: number): void {
  const fin = (turn: number): void => {
    k.group({ x: 0, y: MID[1], z: MID[2], rz: turn }, () => {
      // Ribbed fabric starting cleanly at the hull surface (x=0.145..0.365) with scalloped bays.
      const sparEnds: readonly [number, number][] = [
        [-0.31, -0.6],
        [-0.4, -0.66],
        [-0.49, -0.71],
        [-0.58, -0.75],
      ];
      const cols = 10;
      const rows = 12;
      const grid: V3[][] = Array.from({ length: cols + 1 }, (_, ic) => {
        const u = ic / cols;
        const x = 0.14 + u * 0.225;
        const camber = Math.sin(u * Math.PI) * 0.008;
        return Array.from({ length: rows + 1 }, (_, ir) => {
          const v = ir / rows;
          const zLead = -0.31 - u * 0.29;
          const bay = Math.abs(Math.sin(v * Math.PI * 3));
          const zTrail = -0.58 - u * 0.17 + (1 - bay) * 0.024 * u;
          return [x, camber, zTrail + (zLead - zTrail) * v] as V3;
        });
      });
      k.add(sheet(grid, 0.011), (x, _y, z) => {
        if (x > 0.305) return GOLD;
        if (z < -0.71) return shade(banner, 0.88);
        return x > 0.215 ? shade(banner, 0.92) : banner;
      }, { crisp: true });

      // 4 radiating wooden spars + brass ferrules + root brackets.
      for (const [zRoot, zTip] of sparEnds) {
        line(k, [0.135, 0, zRoot], [0.368, 0, zTip], 0.008, 0x966836, { sides: 6 });
        k.add(shape.gem(0.0105), BRASS, { x: 0.368, y: 0, z: zTip, shine: 0.7 });
      }
      // Curved leading-edge spar.
      k.add(sweep([
        { at: [0.135, 0, -0.31], w: 0.011 },
        { at: [0.25, 0.006, -0.45], w: 0.01 },
        { at: [0.368, 0, -0.6], w: 0.008 },
      ], { sides: 6 }), DARK_OAK);
    });
  };
  fin(0);
  fin(Math.PI);
  k.part(FIN, [0, MID[1], MID[2] - 0.45], () => {
    fin(HALF);
    fin(-HALF);
  });
}

function buildSailor(k: Kit, at: V3, banner: number, turn: number, scale: number, pose: "helm" | "gunner"): void {
  k.group({ x: at[0], y: at[1], z: at[2], ry: turn, s: scale }, () => {
    both((s) => k.add(sweep([
      { at: [s * 0.016, 0.002, -0.004], w: 0.012, h: 0.01 },
      { at: [s * 0.016, 0.008, 0.012], w: 0.011, h: 0.009 },
    ], { sides: 6, ends: ["open", 0.004] }), DARK_LEATHER));

    // Coat & tunic in owner's banner colour, belted with brass buckle.
    k.add(lathe([
      [0.034, 0.006], [0.03, 0.038], [0.025, 0.056],
      [0.029, 0.078], [0.026, 0.092], [0.014, 0.098],
    ], 12, { ends: ["open", 0] }), (_x, y) => (y < 0.014 ? GOLD : y > 0.088 ? CREAM : banner), { crisp: true });
    k.add(lathe([[0.0265, 0.044], [0.0265, 0.055]], 10, { ends: ["open", "open"] }), LEATHER);
    k.add(shape.box(0.011, 0.011, 0.006), GOLD, { y: 0.05, z: 0.026, shine: 0.7 });

    both((s) => {
      const shoulder: V3 = [s * 0.028, 0.082, 0];
      const hand: V3 = pose === "helm"
        ? [s * 0.022, 0.074, 0.04]
        : [s * 0.026, s > 0 ? 0.076 : 0.092, s > 0 ? 0.032 : 0.028];
      const elbowPt: V3 = [s * 0.038, 0.068, 0.016];
      k.add(sweep([
        { at: shoulder, w: 0.0095 },
        { at: elbowPt, w: 0.0085 },
        { at: hand, w: 0.007 },
      ], { sides: 7, ends: ["open", 0.004] }), (_x, _y, z) => (z > 0.026 ? DARK_LEATHER : shade(banner, 0.9)));
      k.add(shape.ball(0.0075, 6), SKIN, { x: hand[0], y: hand[1], z: hand[2] });
    });

    k.group({ y: 0.114, z: 0.003 }, () => {
      k.add(new SphereGeometry(0.021, 12, 8), SKIN, { s: [0.95, 1.08, 0.98] });
      k.add(shape.rock(0.005), shade(SKIN, 0.93), { y: -0.002, z: 0.02 });
      k.add(sweep([
        { at: [0, -0.018, 0.015], w: 0.012, h: 0.007 },
        { at: [0, -0.007, 0.018], w: 0.015, h: 0.008 },
      ], { sides: 6, ends: [0.004, "open"] }), 0x6b4226);
      both((s) => {
        k.add(shape.gem(0.0035), 0x1a1412, { x: s * 0.008, y: 0.002, z: 0.018 });
        k.add(shape.box(0.008, 0.003, 0.004), 0x6b4226, { x: s * 0.008, y: 0.007, z: 0.019, rz: s * 0.12 });
      });
      k.add(lathe([
        [0.023, -0.002], [0.024, 0.008], [0.02, 0.02], [0.008, 0.026],
      ], 12, { ends: ["open", 0.003] }), 0x8a5c36);
      both((s) => {
        k.group({ x: s * 0.009, y: 0.012, z: 0.02, rx: HALF - 0.3 }, () => {
          k.add(lathe([[0.0072, -0.003], [0.007, 0.004]], 8, { ends: ["open", "open"] }), GOLD, { shine: 0.8 });
          k.add(lathe([[0.0055, 0.001], [0.0055, 0.003]], 7, { ends: ["open", 0.001] }), 0x9fdcf0, { shine: 0.9 });
        });
      });
    });

    if (pose === "helm") {
      k.group({ y: 0.004, z: 0.048 }, () => {
        k.add(lathe([[0.012, 0], [0.01, 0.068]], 6, { ends: ["open", 0] }), DARK_OAK);
        k.group({ y: 0.072, z: -0.004, rx: -0.25 }, () => {
          const rimPts = Array.from({ length: 13 }, (_, i) => {
            const a = (i / 12) * TAU;
            return { at: [Math.cos(a) * 0.024, Math.sin(a) * 0.024, 0] as V3, w: 0.0035 };
          });
          k.add(sweep(rimPts, { sides: 5, side: [0, 0, 1], ends: ["open", "open"] }), BRASS, { shine: 0.7 });
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI;
            k.add(shape.box(0.003, 0.056, 0.003), GOLD, { rz: a, shine: 0.6 });
          }
          k.add(shape.gem(0.006), GOLD, { shine: 0.7 });
        });
      });
    }
  });
}

function buildBoat(k: Kit, banner: number): void {
  k.part("x16", [0, 0.7, 0], () => {
    const heights = [0, 0.14, 0.28, 0.42, 0.56, 0.72, 0.86, 1];
    const last = STATIONS.length - 1;
    const steps = Array.from({ length: last * 6 + 1 }, (_, i) => i / 6);
    const paintPlank = (row: number): number => [
      0x754a28, 0x85552f, 0x3a2a20, shade(0xb27743, 0.9), shade(0xb27743, 1.06), 0xc98d54, GOLD,
    ][row] ?? 0xb27743;

    both((s) => {
      // Clinker plank strips with subtle stepped overlap.
      for (let f = 0; f < heights.length - 1; f++) {
        const lapOut = (f % 2) * 0.0025;
        const pts = steps.map((t) => {
          const p0 = onHull(STATIONS, t, heights[f]!, s, KEEL);
          const p1 = onHull(STATIONS, t, heights[f + 1]!, s, KEEL);
          const row0: V3 = [p0[0] + s * lapOut, p0[1], p0[2]];
          const row1: V3 = [p1[0] + s * lapOut * 0.4, p1[1], p1[2]];
          return s > 0 ? [row0, row1] : [row1, row0];
        });
        k.add(sheet(pts, 0), paintPlank(f), { shine: f === 6 ? 0.5 : 0 });
      }
      // Heavy moulded gunwale rail + brass rail trim.
      k.add(sweep(steps.map((t) => ({ at: onHull(STATIONS, t, 1, s, KEEL), w: 0.013, h: 0.011 })), { sides: 7 }), GOLD, { shine: 0.55 });
      // Interior hull ribs rising to the gunwale.
      for (const zRib of [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.28]) {
        const t = stationAt(STATIONS, zRib);
        const low = onHull(STATIONS, t, 0.55, s * 0.92, KEEL);
        const top = onHull(STATIONS, t, 0.98, s * 0.92, KEEL);
        line(k, low, top, 0.007, DARK_OAK, { sides: 5 });
      }
      // Brass decorative rivets along the sheer band.
      for (const zRiv of [-0.31, -0.22, -0.13, -0.04, 0.05, 0.14, 0.23, 0.31]) {
        const pt = onHull(STATIONS, stationAt(STATIONS, zRiv), 0.93, s, KEEL);
        k.add(shape.gem(0.0045), BRASS, { x: pt[0] + s * 0.002, y: pt[1], z: pt[2], shine: 0.7 });
      }
    });

    // Planked deck with recessed plank seams.
    const planks = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
    for (let i = 1; i < planks.length; i++) {
      k.add(sheet(steps.map((t) => [planks[i]!, planks[i - 1]!].map((ps): V3 => {
        const [x, y, z] = onHull(STATIONS, t, 1, 1, KEEL);
        return [ps * x * 0.93, y - 0.05, z];
      })), 0), shade(0xd2a568, i % 2 ? 0.91 : 1.07));
    }

    // Transom stern planks + stern balustrade gallery.
    for (let f = 0; f < heights.length - 1; f++) {
      k.add(sheet([-1, 1].map((s) => [heights[f]!, heights[f + 1]!].map((h) => onHull(STATIONS, 0, h, s, KEEL))), 0), paintPlank(f));
    }
    k.add(shape.box(0.18, 0.02, 0.014), GOLD, { y: 0.34, z: -0.365, shine: 0.55 });
    for (const bx of [-0.075, -0.038, 0, 0.038, 0.075]) {
      k.add(shape.cylinder(0.005, 0.005, 0.038, 6), DARK_OAK, { x: bx, y: 0.32, z: -0.362 });
    }

    // Carved stempost, keel & bowsprit prow ornament.
    k.add(sweep([0, 0.35, 0.7, 1].map((f) => ({ at: onHull(STATIONS, last, f, 0, KEEL), w: 0.015, h: 0.018 })), { sides: 6 }), DARK_OAK);
    k.add(sweep([
      { at: [0, 0.07, -0.37], w: 0.019, h: 0.032 },
      { at: [0, KEEL + 0.005, -0.2], w: 0.023, h: 0.026 },
      { at: [0, KEEL + 0.005, 0.25], w: 0.023, h: 0.026 },
      { at: [0, 0.12, 0.42], w: 0.017, h: 0.032 },
    ], { sides: 6 }), DARK_OAK, { facet: true });
    k.add(shape.gem(0.022), GOLD, { y: 0.352, z: 0.432, s: [0.8, 1.1, 1.5], shine: 0.75 });

    // 4 brass portholes per side + rivets + cinched sandbags + crow's-foot rigging.
    both((s) => {
      for (let i = 0; i < 4; i++) {
        const [x, y, z] = onHull(STATIONS, stationAt(STATIONS, -0.22 + i * 0.13), 0.62, s, KEEL);
        k.group({ x, y, z, rz: -s * (HALF + 0.25) }, () => {
          k.add(lathe([[0.034, -0.008], [0.035, 0.007], [0.025, 0.012]], 16, { ends: ["open", "open"] }), GOLD, { shine: 0.68 });
          k.add(lathe([[0.022, 0], [0.022, 0.012]], 14), 0x9fdcf0, { glow: true });
          for (let r = 0; r < 8; r++) {
            const a = (r / 8) * TAU;
            k.add(shape.gem(0.003), BRASS, { x: Math.cos(a) * 0.03, y: 0.0105, z: Math.sin(a) * 0.03, shine: 0.7 });
          }
        });
      }

      // Shroud ropes + wooden deadeye blocks + V-bridles up to the balloon harness.
      for (const [zGun, zEnv] of [[-0.3, -0.36], [-0.1, -0.2], [0.12, 0.2], [0.3, 0.36]] as const) {
        const railPt = onHull(STATIONS, stationAt(STATIONS, zGun), 1, s, KEEL);
        const midPt: V3 = [
          railPt[0] + (s * 0.24 - railPt[0]) * 0.45,
          railPt[1] + (0.73 - railPt[1]) * 0.45,
          railPt[2] + (zEnv - railPt[2]) * 0.45,
        ];
        line(k, railPt, midPt, 0.0075, ROPE, { sides: 5 });
        k.add(lathe([[0.014, -0.005], [0.014, 0.005]], 8), DARK_OAK, { x: midPt[0], y: midPt[1], z: midPt[2], rz: s * 0.4 });
        line(k, midPt, [s * 0.23, 0.73, zEnv - 0.04], 0.0055, ROPE, { sides: 4 });
        line(k, midPt, [s * 0.24, 0.73, zEnv + 0.04], 0.0055, ROPE, { sides: 4 });
      }

      // Sculpted sandbags with cinched tie cords hanging from the rails.
      for (const zBag of [-0.17, 0.04]) {
        k.group({ x: s * 0.172, y: 0.275, z: zBag }, () => {
          k.add(lathe([
            [0.018, -0.052], [0.032, -0.038], [0.034, -0.018],
            [0.022, 0.006], [0.01, 0.013], [0.018, 0.022], [0.008, 0.028],
          ], 14, { ends: [0.006, 0.002] }), (_x, y) => (y > 0.008 && y < 0.016 ? 0x8a643b : y < -0.035 ? 0xbda87e : 0xd9c49a), { crisp: true });
        });
      }
    });

    // Deck cargo: iron-hooped wooden barrel, coiled rope, and spare ammunition boulders in a timber rack.
    k.group({ x: -0.065, y: 0.242, z: -0.14 }, () => {
      k.add(lathe([[0.024, 0], [0.03, 0.024], [0.024, 0.048]], 12, { ends: ["open", 0] }), (_x, y) => (Math.abs(y - 0.012) < 0.004 || Math.abs(y - 0.036) < 0.004 ? IRON : OAK));
    });
    k.add(lathe([[0.024, 0], [0.026, 0.01], [0.016, 0.012]], 12, { ends: ["open", 0] }), ROPE, { x: 0.065, y: 0.244, z: -0.07 });
    k.group({ x: 0.058, y: 0.242, z: 0.03 }, () => {
      k.add(shape.box(0.055, 0.012, 0.072), DARK_OAK, { y: 0.006 });
      k.add(boulder(0.022, 11, 1, { sunk: 0.4 }), stony(0x8d867c, 0xd0c9bc, 0.022), { x: -0.01, y: 0.018, z: -0.014 });
      k.add(boulder(0.02, 17, 1, { sunk: 0.4 }), stony(0x8d867c, 0xd0c9bc, 0.02), { x: 0.01, y: 0.018, z: 0.014 });
    });

    // Propeller shaft, stern bearing bracket & 4-bladed cambered brass/banner propeller (`x1`).
    line(k, [0, 0.2, -0.33], [0, 0.2, -0.5], 0.022, IRON, { sides: 12, shine: 0.55 });
    line(k, [0, 0.26, -0.36], [0, 0.2, -0.44], 0.01, DARK_OAK, { sides: 6 });
    line(k, [0, 0.12, -0.36], [0, 0.2, -0.44], 0.01, DARK_OAK, { sides: 6 });
    k.part(PROP, [0, 0.2, -0.5], () => {
      k.add(lathe([
        [0.036, -0.022], [0.038, 0.012], [0.022, 0.032], [0.008, 0.052],
      ], 16, { ends: ["open", 0.003] }), GOLD, { y: 0.2, z: -0.5, rx: -HALF, shine: 0.78 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        k.add(shape.gem(0.004), BRASS, { x: Math.cos(a) * 0.035, y: 0.2 + Math.sin(a) * 0.035, z: -0.49, shine: 0.8 });
      }
      for (let i = 0; i < 4; i++) {
        k.group({ y: 0.2, z: -0.5, rz: i * HALF + 0.4 }, () => {
          k.add(sweep([
            { at: [0, 0.02, 0], w: 0.014, h: 0.007 },
            { at: [0, 0.065, 0.004], w: 0.028, h: 0.007 },
            { at: [0, 0.11, 0.007], w: 0.038, h: 0.007 },
            { at: [0, 0.15, 0.01], w: 0.034, h: 0.0065 },
            { at: [0, 0.175, 0.011], w: 0.022, h: 0.005 },
          ], { sides: 8, ends: ["open", 0.008] }), (x, y) => (Math.abs(x) > 0.026 && y > 0.07 ? BRASS : y > 0.13 ? banner : CREAM), { crisp: true, ry: 0.5, shine: 0.2 });
        });
      }
    });

    // Bow stone thrower (`x2` arm, `x3` boulder).
    k.group({ y: 0.255, z: 0.14 }, () => {
      k.add(shape.box(0.14, 0.024, 0.18), DARK_OAK, { y: 0.03 });
      both((s) => {
        line(k, [s * 0.05, 0.03, -0.04], [s * 0.05, 0.135, 0.02], 0.014, OAK, { sides: 6 });
        line(k, [s * 0.05, 0.03, 0.08], [s * 0.05, 0.135, 0.02], 0.014, OAK, { sides: 6 });
        k.add(shape.box(0.024, 0.028, 0.034), IRON, { x: s * 0.05, y: 0.135, z: 0.02, shine: 0.5 });
      });
      // Ratchet wheel on the starboard side of the thrower axle.
      k.add(lathe([[0.028, -0.005], [0.028, 0.005]], 12), IRON, { x: -0.068, y: 0.135, z: 0.02, rz: HALF, shine: 0.6 });
      rivets(k, [[-0.064, 0.135, 0.02], [0.064, 0.135, 0.02], [-0.064, 0.032, -0.04], [0.064, 0.032, -0.04]], 0.005, 0xc3ccd4);
      k.add(shape.cylinder(0.015, 0.015, 0.155, 12), IRON, { y: 0.135, z: 0.02, rz: HALF, shine: 0.55 });
      k.add(sweep(Array.from({ length: 9 }, (_, i) => ({
        at: [-0.04 + i * 0.01, 0.135, 0.02] as V3,
        w: i % 2 ? 0.024 : 0.02,
      })), { sides: 10, side: [0, 0, 1] }), (x) => (Math.floor((x + 0.05) / 0.01) % 2 ? ROPE : shade(ROPE, 0.84)), { crisp: true });

      k.part(ARM, [0, 0.135, 0.02], () => {
        line(k, [0, 0.165, 0.09], [0, 0.09, -0.16], 0.014, 0xc48a50, { sides: 6 });
        lashing(k, { y: 0.13, z: -0.025, rx: 1.85 }, 0.018, -0.02, 0.02, 3);
        k.group({ y: 0.095, z: -0.17, rx: 0.1 }, () => {
          k.add(lathe([[0.02, -0.022], [0.046, 0.004], [0.052, 0.02], [0.042, 0.018], [0.018, -0.006]], 14), (_x, y) => (y > 0.012 ? IRON : DARK_OAK), { shine: 0.35, crisp: true });
        });
        k.part(STONE, [0, 0.13, -0.17], () => k.add(boulder(0.048, 7, 2, { sunk: 9 }), stony(0x8d867c, 0xd0c9bc, 0.048), { y: 0.135, z: -0.17 }));
      });
    });

    buildSailor(k, [0.045, 0.265, -0.2], banner, 0, 1.35, "helm");
    buildSailor(k, [-0.075, 0.245, 0.02], banner, 0.4, 1.3, "gunner");
  });
}

function build(k: Kit, banner: number): void {
  buildEnvelope(k, banner);
  buildFins(k, banner);
  buildBoat(k, banner);
}

export const airShip: Finished = { ...base, build };
