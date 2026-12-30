// High-detail Galley (docs/art/high-detail.md): broad medieval war galley with 47-station clinker hull,
// interior ribs, carved wooden companionway ladders, capstan, cargo & rope coils, gilded serpent-prow beakhead,
// twin bow anchors, heraldic gunwale shields, timber-braced archers' forecastle with pavise battlements & 3
// detailed archers (`x5`), two masts with crow's-nest tops, coiled yard lashings & bolt-roped lateen sails,
// stern gallery windows & striped fringed awning with lantern, 16 long oars (`x1`/`x2`), steering oars,
// crew sailors and multi-tier bow/oar/stern wake (`x15`).
import { type Kit, shape } from "../../kit";
import type { PartName } from "../../rig";
import { lathe, plate, sheet, smooth, sweep, type V3 } from "../../shapes";
import type { Finished } from "../finished";
import { GALLEY } from "../galley";
import { between, DARK_OAK, HALF, line, OAK, ROPE } from "../machines";
import { HULL, onHull, stationAt, type Station } from "../ships";
import { both, CREAM, GOLD, shade } from "../soldier";

const TAU = Math.PI * 2;
const STATIONS: readonly Station[] = [
  { z: -0.56, water: 0.07, rail: 0.115, y: 0.27 },
  { z: -0.44, water: 0.115, rail: 0.155, y: 0.235 },
  { z: -0.26, water: 0.142, rail: 0.185, y: 0.195 },
  { z: 0, water: 0.15, rail: 0.196, y: 0.18 },
  { z: 0.22, water: 0.135, rail: 0.182, y: 0.19 },
  { z: 0.4, water: 0.085, rail: 0.128, y: 0.215 },
  { z: 0.56, water: 0.012, rail: 0.018, y: 0.25 },
];
const FOAM: PartName = "x15";
const WOOD = 0xa56a3a;
const LOW_WOOD = 0x7a4b2b;
const DECK_WOOD = 0xcfa066;
const WALE_WOOD = 0x3a2a20;
const IRON_DARK = 0x525b65;
const BRONZE = 0xd2913c;

const STEPS = Array.from({ length: 47 }, (_, i) => (i / 46) * (STATIONS.length - 1));

/** Multi-tier frothy wake & bow wave (`x15`), staying flat while the hull rolls. */
function buildFoam(k: Kit): void {
  k.part(FOAM, [0, 0, 0], () => {
    const row = (out: number, y: number, amp: number): V3[] => {
      const side = (s: number): V3[] => STEPS.map((t) => {
        const [x, , z] = onHull(STATIONS, t, 0.08, s);
        const bowPush = t > 4.8 ? out * 0.5 : 0;
        const sternTrail = t < 0.7 ? -out * 1.25 : 0;
        const wave = 1 + amp * Math.sin(t * 4.2 + s * 0.7);
        return [x + s * out * wave, y, z + (t === 0 ? -out * 1.2 + sternTrail : t === STATIONS.length - 1 ? out * 1.2 + bowPush : 0)];
      });
      const round = [...side(1), ...side(-1).reverse()];
      return [...round, round[0]!];
    };
    k.add(sheet([row(0.04, 0.002, 0.36), row(0.02, 0.005, 0.26), row(0.004, 0.009, 0.14), row(-0.009, 0.013, 0.08)], 0), (_x, y) => (y > 0.008 ? 0xf4fbfc : 0xd6eef3));
  });
}

/** Smoothly planked 47-station hull with clinker strakes, gunwale shields, interior ribs, ladders, capstan & cargo. */
function buildHull(k: Kit, banner: number): void {
  const heights = [0, 0.14, 0.29, 0.35, 0.49, 0.63, 0.77, 1];
  const paint = (row: number): number => [
    shade(LOW_WOOD, 0.88), LOW_WOOD, WALE_WOOD, shade(WOOD, 0.88), shade(WOOD, 1.05), shade(WOOD, 0.95), banner,
  ][row]!;
  const last = STATIONS.length - 1;

  both((s) => {
    for (let f = 0; f < heights.length - 1; f++) {
      const outLow = f === 2 ? 0.004 : 0;
      const outHigh = f === 2 ? 0.005 : 0.002;
      k.add(sheet(STEPS.map((t) => [
        [heights[f]!, outLow],
        [heights[f + 1]!, outHigh],
      ].map(([h, off]) => {
        const p = onHull(STATIONS, t, h!, s);
        return [p[0] + s * off!, p[1], p[2]] as V3;
      })[s > 0 ? "slice" : "reverse"]()), 0), paint(f));
    }
    // Moulded gold gunwale rail.
    k.add(sweep(STEPS.map((t) => ({ at: onHull(STATIONS, t, 1, s), w: 0.013, h: 0.011 })), { sides: 8, turn: Math.PI / 8 }), GOLD, { shine: 0.4 });
    // Inner bulwark planking down to the deck.
    k.add(sheet(STEPS.map((t) => {
      const top = onHull(STATIONS, t, 1, s);
      const bot: V3 = [top[0] * 0.94, top[1] - 0.04, top[2]];
      return s > 0 ? [bot, top] : [top, bot];
    }), 0), shade(WOOD, 0.76));

    // Bronze hull nails along the dark wale strake.
    for (let i = 2; i < STEPS.length - 2; i += 3) {
      const p = onHull(STATIONS, STEPS[i]!, 0.32, s);
      k.add(shape.gem(0.0042), BRONZE, { x: p[0] + s * 0.005, y: p[1], z: p[2], shine: 0.6 });
    }

    // Oar-port bolster timber beam along the rowing waist.
    k.add(sweep([
      { at: [s * 0.165, 0.118, -0.34], w: 0.012, h: 0.011 },
      { at: [s * 0.172, 0.118, 0.0], w: 0.013, h: 0.012 },
      { at: [s * 0.158, 0.118, 0.3], w: 0.012, h: 0.011 },
    ], { sides: 8, ends: [0.004, 0.004] }), DARK_OAK);

    // 5 heraldic round/heater shields hung neatly along the upper gunwale waist above the oars.
    for (let i = 0; i < 5; i++) {
      const sz = -0.25 + i * 0.11;
      const p = onHull(STATIONS, stationAt(STATIONS, sz), 0.9, s);
      const face = i % 2 ? CREAM : banner;
      k.group({ x: p[0] + s * 0.008, y: p[1], z: sz, rz: -s * (HALF - 0.12) }, () => {
        k.add(lathe([[0.025, 0], [0.022, 0.005], [0.01, 0.009], [0.003, 0.012]], 14, { ends: ["open", 0.002] }), face, { shine: 0.15 });
        k.add(sweep(Array.from({ length: 15 }, (_, j) => ({ at: [Math.cos((j / 14) * TAU) * 0.025, 0.001, Math.sin((j / 14) * TAU) * 0.025] as V3, w: 0.0035 })), { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), GOLD, { shine: 0.65 });
        k.add(lathe([[0.008, 0.009], [0.003, 0.015]], 8, { ends: ["open", 0.002] }), GOLD, { shine: 0.75 });
      });
    }
  });

  // Cambered planked deck with 16 narrow deck boards.
  const planks = Array.from({ length: 17 }, (_, i) => -1 + (i / 16) * 2);
  for (let i = 1; i < planks.length; i++) {
    k.add(sheet(STEPS.map((t) => [planks[i]!, planks[i - 1]!].map((s): V3 => {
      const [x, y, z] = onHull(STATIONS, t, 1, 1);
      return [s * x * 0.94, y - 0.04 + (1 - Math.abs(s)) * 0.007, z];
    })), 0), shade(DECK_WOOD, i % 2 ? 0.92 : 1.05));
  }
  for (let f = 0; f < heights.length - 1; f++) {
    k.add(sheet([-1, 1].map((s) => [heights[f]!, heights[f + 1]!].map((h) => onHull(STATIONS, 0, h, s))), 0), paint(f));
  }
  k.add(sweep([0, 0.35, 0.7, 1].map((f) => ({ at: onHull(STATIONS, last, f, 0), w: 0.015, h: 0.018 })), { sides: 8 }), shade(WOOD, 0.74));

  // 12 curved interior hull ribs + 9 rowing benches + central gangplank.
  for (let i = 0; i < 9; i++) {
    const z = -0.31 + i * 0.065;
    const t = stationAt(STATIONS, z);
    const [wx, wy] = onHull(STATIONS, t, 1, 1);
    k.add(shape.box(wx * 1.8, 0.012, 0.022), 0x9a6638, { y: wy - 0.032, z });
    both((s) => {
      const rTop = onHull(STATIONS, t, 0.96, s);
      k.add(shape.box(0.01, 0.032, 0.012), DARK_OAK, { x: rTop[0] * 0.92, y: rTop[1] - 0.018, z, rz: -s * 0.18 });
    });
  }
  // Wooden capstan (windlass) with handspike bars forward of the mainmast.
  k.group({ x: 0.055, y: 0.148, z: 0.18 }, () => {
    k.add(lathe([[0.022, 0], [0.015, 0.015], [0.016, 0.035], [0.022, 0.044]], 10, { ends: ["open", 0.004] }), DARK_OAK);
    for (const ry of [0, HALF]) k.add(shape.box(0.062, 0.006, 0.006), OAK, { y: 0.038, ry });
  });

  // Wooden companionway ladders climbing to forecastle and stern deck.
  const ladder = (x: number, y0: number, z0: number, y1: number, z1: number): void => {
    both((ls) => line(k, [x + ls * 0.016, y0, z0], [x + ls * 0.016, y1, z1], 0.0035, DARK_OAK, { sides: 4 }));
    for (let r = 1; r <= 4; r++) {
      const f = r / 5;
      line(k, [x - 0.016, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f], [x + 0.016, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f], 0.0028, OAK, { sides: 4 });
    }
  };
  ladder(0.045, 0.155, 0.19, 0.275, 0.22);
  ladder(-0.045, 0.165, -0.3, 0.255, -0.335);

  // Slatted cargo hatch + iron-bound chest + barrels + coiled hawsers.
  k.add(shape.box(0.088, 0.012, 0.088), DARK_OAK, { y: 0.15, z: -0.06 });
  for (let i = -2; i <= 2; i++) k.add(shape.box(0.078, 0.009, 0.008), DECK_WOOD, { y: 0.156, z: -0.06 + i * 0.016 });

  k.group({ x: -0.065, y: 0.172, z: 0.02 }, () => {
    k.add(shape.box(0.052, 0.036, 0.072), LOW_WOOD);
    for (const bz of [-0.024, 0.024]) k.add(shape.box(0.056, 0.04, 0.007), IRON_DARK, { z: bz, shine: 0.5 });
    k.add(shape.box(0.012, 0.012, 0.008), GOLD, { x: 0.027, y: 0.004, shine: 0.7 });
  });
  for (const [bx, bz] of [[-0.08, -0.14], [-0.095, -0.09]] as const) {
    k.add(lathe([[0.017, 0], [0.022, 0.016], [0.022, 0.032], [0.017, 0.048]], 12, { ends: [0, 0] }), (_x, y) => (Math.abs(y - 0.012) < 0.004 || Math.abs(y - 0.035) < 0.004 ? IRON_DARK : OAK), { x: bx, y: 0.15, z: bz, crisp: true });
  }
  k.add(lathe([[0.016, 0], [0.026, 0.006], [0.024, 0.012], [0.01, 0.012]], 12, { ends: ["open", 0.002] }), ROPE, { x: -0.055, y: 0.152, z: 0.17 });

  // Sculpted gilded dragon-prow beakhead + twin bow anchors.
  k.add(sweep(smooth([
    { at: [0, 0.215, 0.5], w: 0.025, h: 0.023 },
    { at: [0, 0.236, 0.58], w: 0.02, h: 0.02 },
    { at: [0, 0.256, 0.65], w: 0.015, h: 0.018 },
    { at: [0, 0.282, 0.74], w: 0.006, h: 0.01 },
  ], 14), { sides: 12, ends: ["open", 0.005] }), GOLD, { shine: 0.7 });
  // Carved dorsal crest ridge along the beakhead.
  k.add(sweep(smooth([
    { at: [0, 0.242, 0.54], w: 0.004, h: 0.008 },
    { at: [0, 0.264, 0.61], w: 0.004, h: 0.011 },
    { at: [0, 0.286, 0.69], w: 0.003, h: 0.009 },
    { at: [0, 0.292, 0.74], w: 0.002, h: 0.004 },
  ], 8), { sides: 6, ends: ["open", 0.003] }), BRONZE, { shine: 0.72 });
  k.add(lathe([[0.027, 0], [0.025, 0.013]], 12, { ends: ["open", "open"] }), BRONZE, { y: 0.222, z: 0.535, rx: HALF - 0.22, shine: 0.72 });

  both((s) => {
    const catPt = onHull(STATIONS, stationAt(STATIONS, 0.44), 0.96, s);
    k.group({ x: catPt[0] + s * 0.012, y: catPt[1] - 0.01, z: catPt[2], rx: 0.18, rz: -s * 0.18 }, () => {
      line(k, [0, 0.018, 0], [0, -0.055, 0], 0.004, IRON_DARK, { sides: 6 });
      k.add(shape.box(0.036, 0.007, 0.008), DARK_OAK, { y: 0.01 });
      const flukes: readonly V3[] = [[-0.022, -0.042, 0], [0, -0.057, 0], [0.022, -0.042, 0]];
      k.add(sweep(flukes.map((at) => ({ at, w: 0.0045 })), { sides: 5, ends: [0.002, 0.002] }), IRON_DARK, { shine: 0.55 });
    });
  });
}

/** 16 long oars (`x1`/`x2`) with leather oarports and spoon blades, plus twin steering oars. */
function buildOars(k: Kit): void {
  both((s) => {
    const name: PartName = s > 0 ? "x1" : "x2";
    const [x, y, z]: V3 = [0.17, 0.115, -0.3];
    const [count, step, reach]: [number, number, V3] = [8, 0.082, [0.21, 0.108, 0.07]];
    k.part(name, [s * x, y, z], () => k.soft((px) => Math.abs(px - s * x) / reach[0], () => {
      for (let i = 0; i < count; i++) {
        const a: V3 = [s * (x - 0.02), y + 0.006, z + i * step];
        const b: V3 = [s * (x + reach[0]), y - reach[1], z + i * step - reach[2]];
        k.add(sweep([
          { at: between(a, b, 0.04), w: 0.0094 },
          { at: between(a, b, 0.13), w: 0.008 },
        ], { sides: 10, ends: ["open", "open"] }), 0x4e3422);
        k.add(sweep([
          { at: a, w: 0.006 },
          { at: between(a, b, 0.72), w: 0.0052 },
          { at: between(a, b, 0.77), w: 0.017, h: 0.0048 },
          { at: between(a, b, 0.92), w: 0.02, h: 0.005 },
          { at: b, w: 0.016, h: 0.0038 },
        ], { sides: 10, side: [0, 0, 1], ends: ["open", 0.003] }), (px) => (Math.abs(px) > x + reach[0] * 0.75 ? CREAM : OAK), { crisp: true });
      }
    }));

    const topR = onHull(STATIONS, 1, 0.9, s * 1.1);
    const botR: V3 = [s * 0.17, 0.006, -0.56];
    k.add(sweep([
      { at: topR, w: 0.01 },
      { at: between(topR, botR, 0.65), w: 0.0095 },
      { at: between(topR, botR, 0.73), w: 0.022, h: 0.007 },
      { at: botR, w: 0.026, h: 0.007 },
    ], { sides: 10, side: [0, 0, 1], ends: [0, 0.004] }), DARK_OAK);
    line(k, topR, [s * 0.09, topR[1] - 0.008, topR[2] + 0.06], 0.0055, OAK, { sides: 5 });
  });
}

/** Timber-braced bow forecastle with heraldic pavise battlements, arrow racks and 3 sculpted archers (`x5`). */
function buildForecastle(k: Kit, banner: number): void {
  k.group({ z: 0.33 }, () => {
    k.add(shape.box(0.246, 0.09, 0.196), 0x9a6638, { y: 0.225 });
    both((s) => {
      for (const bz of [-0.075, -0.025, 0.025, 0.075]) {
        k.add(shape.box(0.012, 0.092, 0.012), DARK_OAK, { x: s * 0.124, y: 0.225, z: bz });
        k.add(shape.box(0.028, 0.012, 0.014), DARK_OAK, { x: s * 0.132, y: 0.262, z: bz, rz: s * 0.45 });
      }
    });
    for (let i = -4; i <= 4; i++) {
      k.add(shape.box(0.03, 0.02, 0.24), shade(DECK_WOOD, i % 2 ? 0.94 : 1.05), { x: i * 0.032, y: 0.278 });
    }
    k.add(shape.box(0.296, 0.01, 0.246), GOLD, { y: 0.268, shine: 0.42 });

    // Corner finial posts.
    both((s) => {
      for (const cz of [-0.115, 0.115]) {
        k.add(shape.cylinder(0.008, 0.01, 0.095, 6), DARK_OAK, { x: s * 0.142, y: 0.325, z: cz });
        k.add(shape.ball(0.011, 7), GOLD, { x: s * 0.142, y: 0.376, z: cz, shine: 0.7 });
      }
    });

    const board = (x: number, z: number, w: number, turn: number): void => {
      for (let i = 0; i < 4; i++) {
        const tall = i % 2 === 0;
        const h = tall ? 0.076 : 0.056;
        const bw = w / 4 - 0.006;
        const face = i % 2 ? CREAM : banner;
        k.group({ x, y: 0.315 + (tall ? 0.01 : 0), z, ry: turn }, () => {
          const px = ((i - 1.5) * w) / 4;
          k.add(plate([[-bw / 2, -h / 2], [bw / 2, -h / 2], [bw / 2, h / 2], [-bw / 2, h / 2]], 0.016, 0.003), face, { x: px });
          k.add(shape.box(bw + 0.002, 0.006, 0.018), GOLD, { x: px, y: h / 2, shine: 0.58 });
          k.add(shape.gem(0.006), GOLD, { x: px, z: 0.009, shine: 0.72 });
        });
      }
    };
    board(0, 0.115, 0.29, 0);
    both((s) => board(s * 0.14, 0, 0.23, HALF));

    // Three detailed bow archers (`x5`) with curved bows, quivers, arrows & hooded tunics.
    const archer = (at: V3): void => {
      k.group({ x: at[0], y: at[1], z: at[2], s: 1.05 }, () => {
        k.add(lathe([[0.031, 0], [0.024, 0.044], [0.028, 0.075], [0.013, 0.092]], 14, { ends: ["open", 0] }), (_x, y) => (Math.abs(y - 0.042) < 0.006 ? GOLD : banner), { crisp: true });
        k.add(shape.cylinder(0.009, 0.007, 0.052, 8), DARK_OAK, { x: 0.016, y: 0.068, z: -0.022, rx: 0.25, rz: -0.35 });
        for (const af of [-0.003, 0.003]) k.add(shape.box(0.003, 0.012, 0.006), CREAM, { x: 0.024 + af, y: 0.098, z: -0.028 });
        k.add(shape.ball(0.021, 10), 0xe0ac7e, { y: 0.108, z: 0.003 });
        k.add(lathe([[0.025, 0.11], [0.022, 0.128], [0.005, 0.144]], 12, { ends: ["open", 0.003] }), shade(banner, 0.85), { z: -0.002 });
        line(k, [0.025, 0.074, 0.004], [-0.012, 0.074, 0.046], 0.0065, 0xe0ac7e, { sides: 7 });
        line(k, [-0.025, 0.074, 0.004], [-0.004, 0.075, 0.016], 0.0065, 0xe0ac7e, { sides: 7 });
        k.group({ x: -0.014, y: 0.075, z: 0.05 }, () => {
          k.add(sweep([-1, -0.5, 0, 0.5, 1].map((t) => ({ at: [0, t * 0.066, -t * t * 0.026] as V3, w: 0.0052 * (1 - Math.abs(t) * 0.3) })), { sides: 8, ends: [0.002, 0.002] }), 0x7a4a26);
          line(k, [0, 0.065, -0.026], [0, 0, -0.036], 0.0014, CREAM, { sides: 3 });
          line(k, [0, -0.065, -0.026], [0, 0, -0.036], 0.0014, CREAM, { sides: 3 });
          line(k, [0.006, 0, -0.036], [0, 0, 0.024], 0.0022, OAK, { sides: 4 });
          k.add(shape.cone(0.0045, 0.012, 4), IRON_DARK, { y: 0, z: 0.028, rx: HALF });
        });
      });
    };

    k.part("x5", [0, 0.288, -0.01], () => {
      archer([0, 0.288, 0.05]);
      both((s) => archer([s * 0.075, 0.288, -0.02]));
    });
  });
}

/** Stern cabin with arched glowing stern gallery windows, gold mullions, striped awning & bronze lantern. */
function buildSternCabin(k: Kit, banner: number): void {
  k.group({ y: 0.255, z: -0.42 }, () => {
    k.add(shape.box(0.22, 0.08, 0.17), 0x9a6638);
    both((s) => {
      for (const rz of [-0.075, 0, 0.075]) k.add(shape.box(0.012, 0.082, 0.014), DARK_OAK, { x: s * 0.11, z: rz });
      k.add(shape.box(0.01, 0.028, 0.036), 0xffd982, { x: s * 0.111, y: 0.005, z: -0.036, glow: true });
    });
    // Rear stern gallery windows (3 lit windows with gold mullions & stern balcony cornice).
    for (const wx of [-0.06, 0, 0.06]) {
      k.add(shape.box(0.036, 0.04, 0.012), 0xffd982, { x: wx, y: 0.008, z: -0.086, glow: true });
    }
    k.add(shape.box(0.22, 0.012, 0.018), GOLD, { y: -0.018, z: -0.088, shine: 0.55 });
    k.add(shape.box(0.23, 0.012, 0.18), GOLD, { y: 0.036, shine: 0.45 });

    const cols = 16;
    const rows = 12;
    const pts = Array.from({ length: rows + 1 }, (_, j) => {
      const z = -0.11 + (j / rows) * 0.22;
      const sag = Math.sin((j / rows) * Math.PI * 4) * 0.003;
      return Array.from({ length: cols + 1 }, (_, i): V3 => {
        const a = (i / cols) * Math.PI;
        return [Math.cos(a) * 0.125, 0.036 + Math.sin(a) * 0.075 + sag, z];
      });
    });
    k.add(sheet(pts, 0.005), (_x, _y, z) => (z < -0.08 || z > 0.08 || (z < 0.02 && z > -0.02) ? GOLD : CREAM), { crisp: true });
    both((s) => k.add(shape.box(0.01, 0.012, 0.224), banner, { x: s * 0.125, y: 0.035 }));

    line(k, [0, 0.04, -0.09], [0, 0.105, -0.112], 0.0045, BRONZE, { sides: 5 });
    k.add(lathe([[0.009, 0], [0.014, 0.009], [0.012, 0.026]], 10, { ends: ["open", 0.008] }), (_x, y) => (y > 0.022 ? GOLD : 0xffdf8a), { y: 0.1, z: -0.112, glow: true });
  });
}

/** Two masts with iron hoops, coiled-lashed lateen yards, bolt-roped lateen sails, ratline shrouds & pennants (`x3`/`x4`). */
function buildRiggingAndSails(k: Kit, banner: number): void {
  const mast = (z: number, y0: number, y1: number, w: number): void => {
    k.add(sweep([
      { at: [0, y0, z], w },
      { at: [0, (y0 + y1) * 0.5, z], w: w * 0.8 },
      { at: [0, y1, z], w: w * 0.6 },
    ], { sides: 14, ends: ["open", 0.01] }), DARK_OAK);
    for (let i = 1; i <= 3; i++) {
      const hy = y0 + ((y1 - y0) * i) / 4;
      const rw = w * (1 - (i / 4) * 0.35) + 0.002;
      k.add(lathe([[rw, hy - 0.007], [rw, hy + 0.007]], 14, { ends: ["open", "open"] }), IRON_DARK, { z, shine: 0.5 });
    }
    // Masthead fighting block / sheave collar & gold finial cap.
    k.add(shape.box(w * 2.2, 0.02, w * 2.2), DARK_OAK, { y: y1 - 0.04, z });
    k.add(shape.ball(w * 0.85, 8), GOLD, { y: y1 + 0.012, z, shine: 0.7 });
  };

  const lateenSail = (low: V3, high: V3, sheetAt: V3, belly: number): void => {
    const [n, rows] = [22, 16];
    const point = (i: number, j: number): V3 => {
      const [t, v] = [i / n, j / rows];
      const [p, q] = [between(low, high, t), between(low, sheetAt, t)];
      const [x, y, z] = between(p, q, v);
      return [x + belly * Math.sin(Math.PI * Math.min(1, t * 0.92)) * Math.sin(Math.PI * v * 0.88), y, z];
    };
    const cloth = sheet(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => point(i, j))), 0);
    let corner = 0;
    k.add(cloth, () => {
      const patch = Math.floor(corner++ / 6);
      const [i, j] = [patch % n, Math.floor(patch / n)];
      const [t, v] = [(i + 0.5) / n, (j + 0.5) / rows];
      const base = v > 0.74 || (v > 0.25 && v < 0.5) ? CREAM : banner;
      return shade(base, (i % 2 ? 0.94 : 1.03) * (0.9 + 0.12 * Math.sin(Math.PI * v)));
    });
    k.add(sweep(Array.from({ length: n + 1 }, (_, i) => ({ at: point(i, 0), w: 0.0028 })), { sides: 4, ends: ["open", "open"] }), ROPE);
    k.add(sweep(Array.from({ length: rows + 1 }, (_, j) => ({ at: point(n, j), w: 0.0028 })), { sides: 4, ends: ["open", "open"] }), ROPE);
    for (const ri of [5, 10, 15, 19]) {
      k.add(sweep(Array.from({ length: rows + 1 }, (_, j) => ({ at: point(ri, j), w: 0.0018 })), { sides: 3, ends: ["open", "open"] }), ROPE);
    }
    // Compound curved lateen yard with proper torus-style rope lashing rings (no lumps!).
    k.add(sweep([
      { at: between(low, high, -0.07), w: 0.0065 },
      { at: between(low, high, 0.45), w: 0.0135 },
      { at: between(low, high, 1.05), w: 0.0055 },
    ], { sides: 10 }), DARK_OAK);
    for (const f of [0.15, 0.32, 0.5, 0.68, 0.85]) {
      const lp = between(low, high, f);
      const lp2 = between(low, high, f + 0.025);
      k.add(sweep([{ at: lp, w: 0.015 }, { at: lp2, w: 0.015 }], { sides: 10, ends: ["open", "open"] }), ROPE);
    }
  };

  mast(0.1, 0.13, 0.9, 0.018);
  k.group({ z: 0.1, ry: -0.6 }, () => lateenSail([0.024, 0.42, 0.3], [0.024, 1.13, -0.26], [0.06, 0.36, -0.25], 0.13));
  mast(-0.24, 0.14, 0.72, 0.015);
  k.group({ z: -0.24, ry: -0.6 }, () => lateenSail([0.02, 0.4, 0.22], [0.02, 0.91, -0.19], [0.05, 0.41, -0.22], 0.1));

  const shrouds = (z: number, top: number, reach: number): void => {
    both((s) => {
      const feet = [-reach, 0.01].map((d) => onHull(STATIONS, stationAt(STATIONS, z + d), 1, s));
      for (const foot of feet) {
        line(k, foot, [0, top, z], 0.0046, ROPE, { sides: 5 });
        k.add(shape.cylinder(0.009, 0.009, 0.009, 8), DARK_OAK, { x: foot[0], y: foot[1] + 0.012, z: foot[2], rz: HALF });
      }
      for (let i = 1; i < 10; i++) {
        line(k, between(feet[0]!, [0, top, z], i * 0.092), between(feet[1]!, [0, top, z], i * 0.092), 0.0025, ROPE, { sides: 4 });
      }
    });
  };
  shrouds(0.1, 0.86, 0.1);
  shrouds(-0.24, 0.69, 0.09);
  line(k, [0, 0.24, 0.52], [0, 0.86, 0.1], 0.0045, ROPE, { sides: 4 });
  line(k, [0, 0.86, 0.1], [0, 0.69, -0.24], 0.004, ROPE, { sides: 4 });

  const flag = (name: PartName, pat: V3, long: number, high: number): void => {
    k.part(name, pat, () => k.soft((_x, _y, pz) => (pz - pat[2]) / long, () => {
      const cols = 12;
      const rows = 4;
      const pts = Array.from({ length: rows + 1 }, (_, vIdx) => {
        const v = vIdx / rows;
        return Array.from({ length: cols + 1 }, (_, i) => {
          const t = i / cols;
          const fork = Math.abs(v - 0.5) < 0.25 && t > 0.78 ? 0.78 : t;
          return [pat[0] + Math.sin(fork * 5.2) * 0.022, pat[1] + (v - 0.5) * high * (1 - fork * 0.72), pat[2] + fork * long] as V3;
        });
      });
      k.add(sheet(pts, 0), (_x, y) => (Math.abs(y - pat[1]) > high * 0.34 ? banner : GOLD));
    }));
  };
  flag("x3", [0, 0.9, 0.1], 0.17, 0.06);
  flag("x4", [0, 0.72, -0.24], 0.14, 0.05);
}

/** Sculpted deck sailors & stern helmsman. */
function buildCrew(k: Kit, banner: number): void {
  const sailor = (at: V3, turn: number, hatColour: number): void => {
    k.group({ x: at[0], y: at[1], z: at[2], ry: turn }, () => {
      k.add(lathe([[0.031, 0], [0.024, 0.045], [0.028, 0.075], [0.013, 0.092]], 12, { ends: ["open", 0] }), (_x, y) => (Math.abs(y - 0.042) < 0.005 ? GOLD : banner), { crisp: true });
      line(k, [-0.024, 0.07, 0], [-0.028, 0.045, 0.014], 0.006, 0xe0ac7e, { sides: 6 });
      line(k, [0.024, 0.07, 0], [0.028, 0.045, 0.014], 0.006, 0xe0ac7e, { sides: 6 });
      k.add(shape.ball(0.022, 10), 0xe0ac7e, { y: 0.108, z: 0.003 });
      k.add(lathe([[0.028, 0.112], [0.02, 0.134]], 12, { ends: ["open", 0.008] }), hatColour, { shine: 0.45 });
    });
  };
  sailor([0.06, 0.15, -0.1], 0.2, 0xd9c49a);
  sailor([-0.08, 0.15, 0.14], -0.4, 0x9aa4ae);
  sailor([0.075, 0.152, -0.27], 0.15, 0x9aa4ae);
  sailor([-0.08, 0.152, -0.25], -0.25, 0xd9c49a);
}

function buildGalley(k: Kit, banner: number): void {
  buildFoam(k);
  k.part(HULL, [0, 0, 0], () => {
    buildHull(k, banner);
    buildOars(k);
    buildForecastle(k, banner);
    buildSternCabin(k, banner);
    buildRiggingAndSails(k, banner);
    buildCrew(k, banner);
  });
}

export const galley: Finished = {
  gait: GALLEY,
  build: buildGalley,
  wide: true,
};
