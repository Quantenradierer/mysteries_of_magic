// High-detail Outpost (docs/art/high-detail.md): sharpened palisade with lashed rails, inner braces and end torches;
// saddle-notched log cabin with shingled roof, rafter tails, framed shuttered windows and stone chimney; braced lookout
// tower with planked deck, ladder, parapet shields and rippling banner; guyed tents with tied flaps; cauldron campfire.
import { type Kit, type ModelGeometry, type Paint, type Placed, shape } from "../kit";
import { cityModel } from "../places";
import { around, blend, block, boulder, crystal, drum, faces, gable, ground, HALF, leafage, LIGHT, panel, pitched, rnd, shade, still, stony, TAU, tiles, way, WOOD } from "../places/parts";
import { lathe, sheet, sweep, type V3 } from "../shapes";

export const limit = 8000;

export const low = (banner: number): ModelGeometry => cityModel("outpost", banner);

const EARTH = 0xbfa676;
const PATH = 0xd2bc8a;
const IRON = 0x5c626b;
const ROPE = 0xd4b680;
const BARK = 0xa67442;
const HEARTWOOD = 0xd6a96e;
const SHUTTER = 0x7c502c;

/** A round timber pole from `a` to `b`. */
function pole(k: Kit, a: V3, b: V3, r: number, colour: Paint, sides = 6, ends: readonly [number | "open", number | "open"] = ["open", "open"], side?: V3): void {
  const dx = Math.abs(b[0] - a[0]);
  const dz = Math.abs(b[2] - a[2]);
  const ref: V3 = side ?? (dx > dz ? [0, 0, 1] : [1, 0, 0]);
  k.add(sweep([{ at: a, w: r }, { at: b, w: r * 0.94 }], { sides, ends, side: ref }), colour);
}

/** A rippling banner flag on a round timber pole with spear finial and halyard collar. */
function bannerFlag(k: Kit, banner: number, h: number, at: Placed, w = 0.17): void {
  k.group(at, () => {
    k.add(drum(0.011, 0.008, h, 8, true), WOOD);
    k.add(lathe([[0.012, 0], [0.014, 0.008], [0.01, 0.014]], 8, { ends: ["open", "open"] }), 0xd9ab3e, { y: h - 0.016, shine: 0.7 });
    k.add(crystal(0.014, 0.036, 5, 0.65), 0xf0bf4a, { y: h - 0.004, shine: 0.75 });
    const cols = [0, 0.18, 0.36, 0.56, 0.78, 1];
    const row = (y: number, drop: number): V3[] =>
      cols.map((t) => [
        0.008 + t * w,
        y - t * w * 0.12 - drop * t + Math.sin(t * 6.2) * w * 0.032,
        Math.sin(t * 6.2) * w * 0.14 + Math.sin(t * 11) * w * 0.018,
      ]);
    const top = row(h, 0);
    const mid = row(h - w * 0.31, 0.002);
    const bot = row(h - w * 0.62, 0.004);
    const paintFront: Paint = (x) => shade(banner, 1.05 - Math.max(0, Math.sin(((x - 0.008) / w) * 6.2 + 0.5)) * 0.28);
    const paintBack: Paint = (x) => shade(banner, 0.85 + Math.max(0, Math.sin(((x - 0.008) / w) * 6.2 + 0.5)) * 0.22);
    k.add(sheet([top, mid, bot], 0), paintFront, { glow: true });
    k.add(sheet([[...top].reverse(), [...mid].reverse(), [...bot].reverse()], 0), paintBack, { glow: true });
  });
}

/** A sharpened palisade arc with lashed horizontal rails, outer peg bands, inner braces, and end gateposts. */
function palisade(k: Kit): void {
  const stake = (a: number, r = 0.272): readonly [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
  const count = 21;
  for (let i = 0; i < count; i++) {
    const a = Math.PI + 0.02 + (i / (count - 1)) * (Math.PI - 0.04);
    const [x, z] = stake(a);
    const endPost = i === 0 || i === count - 1;
    const h = endPost ? 0.205 : 0.175 + rnd(i, 32) * 0.034;
    const rad = endPost ? 0.024 : 0.0195 + rnd(i, 41) * 0.003;
    const lean = (rnd(i, 53) - 0.5) * 0.035;
    const tone = 0.92 + rnd(i, 33) * 0.2;
    k.group({ x, z, ry: i * 1.1, rx: lean }, () => {
      k.add(
        lathe(
          [
            [rad * 1.05, -0.01],
            [rad, h * 0.72],
            [rad * 0.92, h * 0.75],
          ],
          8,
          { ends: ["open", h * 0.25] },
        ),
        (_x, y) => shade(y > h * 0.73 ? HEARTWOOD : BARK, (y < 0.02 ? 0.78 : y > h * 0.74 ? 1.05 : 1.02) * tone),
      );
      if (endPost) {
        k.add(lathe([[rad * 1.04, 0], [rad * 1.04, 0.014]], 8, { ends: ["open", "open"] }), IRON, { y: h * 0.65, shine: 0.5 });
        const tx = i === 0 ? -0.02 : 0.02;
        pole(k, [tx * 0.45, h * 0.55, 0.008], [tx, h * 0.68, 0.016], 0.0036, shade(WOOD, 0.9), 5);
        k.add(crystal(0.008, 0.022, 5, 0.72), 0xffa638, { x: tx, y: h * 0.68, z: 0.016, glow: true });
      }
      // Rope lashings at upper and lower rails.
      k.add(lathe([[rad * 1.06, 0], [rad * 1.06, 0.012]], 7, { ends: ["open", "open"] }), ROPE, { y: 0.114 });
      if (i % 2 === 0) k.add(lathe([[rad * 1.06, 0], [rad * 1.06, 0.01]], 7, { ends: ["open", "open"] }), ROPE, { y: 0.058 });
    });
  }
  // Curved horizontal stringer rails (inner structural rail + outer binding rail).
  for (const [r, y, w] of [[0.249, 0.062, 0.0085], [0.249, 0.118, 0.0085], [0.289, 0.116, 0.0055]] as const) {
    const pts = Array.from({ length: 15 }, (_, i) => {
      const [x, z] = stake(Math.PI + 0.02 + (i / 14) * (Math.PI - 0.04), r);
      return { at: [x, y, z] as V3, w, h: w * 0.85 };
    });
    k.add(sweep(pts, { sides: 5, ends: ["open", "open"], side: [0, 1, 0] }), shade(WOOD, r > 0.27 ? 1.08 : 0.88));
  }
  // Angled inner buttress struts bracing the palisade wall.
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + 0.28 + (i / 5) * (Math.PI - 0.56);
    const [ox, oz] = stake(a, 0.247);
    const [ix, iz] = stake(a, 0.195);
    pole(k, [ix, 0.01, iz], [ox, 0.122, oz], 0.0075, shade(BARK, 0.96), 5, ["open", "open"]);
    k.add(crystal(0.009, 0.044, 4, 0.35), shade(WOOD, 0.88), { x: ix * 0.97, y: 0.004, z: iz * 0.97 });
  }
}

/** Saddle-notched log cabin with shingled roof, rafter tails, chimney, and framed shuttered windows. */
function cabin(k: Kit, roof: number): void {
  k.group({ x: -0.075, z: -0.1, ry: 0.25 }, () => {
    const [w, d, h, rise] = [0.18, 0.125, 0.088, 0.088];
    // Dark recessed chinking core so gaps between rounded logs stay solid.
    k.add(block(w - 0.012, h - 0.004, d - 0.012), 0x5c432c);
    // Five courses of notched round logs projecting cleanly past the corners.
    for (let row = 0; row < 5; row++) {
      const y = 0.01 + row * 0.0175;
      const c = shade(0xc28e58, row % 2 ? 1.06 : 0.94);
      const logPaint: Paint = (px, _py, pz, n) => {
        if (Math.abs(n.x) > 0.85 || (Math.abs(pz) > d / 2 && Math.abs(px) < w / 2 - 0.01 && Math.abs(n.z) > 0.85)) return c;
        return Math.abs(px) > w / 2 + 0.011 || Math.abs(pz) > d / 2 + 0.011 ? HEARTWOOD : c;
      };
      for (const e of [1, -1]) {
        k.add(sweep([{ at: [-w / 2 - 0.015, y, (e * d) / 2], w: 0.011 }, { at: [w / 2 + 0.015, y, (e * d) / 2], w: 0.011 }], { sides: 8, side: [0, 0, 1] }), logPaint);
        k.add(sweep([{ at: [(e * w) / 2, y + 0.005, -d / 2 - 0.015], w: 0.011 }, { at: [(e * w) / 2, y + 0.005, d / 2 + 0.015], w: 0.011 }], { sides: 8, side: [1, 0, 0] }), shade(c, 0.96));
      }
    }
    // Timber gable triangles above the top wall logs.
    k.add(faces([1, -1].map((e): V3[] => { const f: V3[] = [[(e * (w - 0.006)) / 2, h, d / 2], [(e * (w - 0.006)) / 2, h, -d / 2], [(e * (w - 0.006)) / 2, h + rise * 0.86, 0]]; return e > 0 ? f : f.reverse(); })), 0xb28250);
    // Shingled pitched roof with 4 courses, overhanging verges, ridge cap, and crossed gable horns.
    const [rows, high, wide] = [4, rise * 1.12, d * 1.44];
    k.group({ y: h - rise * 0.12 }, () => {
      k.add(pitched(w * 1.24, high, wide, rows, true, 0.011), tiles(roof, high, rows, shade(0x885e36, 1.18)), { crisp: true });
      k.add(gable(w * 1.28, 0.014, 0.022), shade(roof, 0.78), { y: high - 0.004 });
      for (const e of [-1, 1]) {
        for (const s of [-1, 1]) {
          k.add(sweep([{ at: [e * (w * 0.625), -0.008, s * (wide * 0.52)], w: 0.0045 }, { at: [e * (w * 0.625), high + 0.016, -s * 0.012], w: 0.0045 }], { sides: 4, side: [1, 0, 0] }), shade(WOOD, 0.92));
        }
      }
    });
    // Exposed rafter tails along front and back eaves.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const rx = ((i / 5) - 0.5) * (w * 1.06);
        k.add(block(0.009, 0.009, 0.022), shade(WOOD, 0.88), { x: rx, y: h - 0.012, z: s * (d * 0.64), rx: s * 0.45 });
      }
    }
    // Stone masonry chimney with stepped shoulder, mortar courses, capstones, and dark flue.
    k.group({ x: w * 0.28, y: h + rise * 0.25, z: -d * 0.16 }, () => {
      k.add(block(0.032, 0.044, 0.034), stony(0x9a8f82, 0xc3b9ab, 0.04));
      k.add(block(0.025, 0.042, 0.026), stony(0xa29789, 0xc9bfb0, 0.04), { y: 0.04 });
      k.add(block(0.033, 0.009, 0.034), 0xcfc4b4, { y: 0.08 });
      k.add(block(0.016, 0.004, 0.016), 0x322b26, { y: 0.087 });
    });
    // Framed front door with iron strap hinges, ring handle, and stone doorstep.
    k.group({ z: d / 2 + 0.0115 }, () => {
      k.add(block(0.046, 0.008, 0.022), 0xa9a194, { y: -0.004, z: 0.008 });
      k.add(block(0.044, 0.06, 0.008), SHUTTER);
      k.add(panel(0.034, 0.055), (px) => shade(0x6e4626, Math.floor((px + 0.02) / 0.009) % 2 ? 0.94 : 1.08), { z: 0.0046, crisp: true });
      for (const y of [0.016, 0.042]) k.add(panel(0.022, 0.0045), IRON, { x: -0.005, y, z: 0.0052, shine: 0.5 });
      k.add(shape.gem(0.0032), 0xd8a63c, { x: 0.011, y: 0.028, z: 0.0058, shine: 0.7 });
    });
    // Framed glowing windows with mullions and open shutters on front, sides, and back.
    const win = (at: Placed, shutters: boolean): void => {
      k.group(at, () => {
        k.add(block(0.03, 0.03, 0.006), SHUTTER);
        k.add(panel(0.022, 0.022), LIGHT, { y: 0.004, z: 0.0036, glow: true });
        k.add(panel(0.022, 0.0035), SHUTTER, { y: 0.013, z: 0.0042 });
        k.add(panel(0.0035, 0.022), SHUTTER, { y: 0.004, z: 0.0042 });
        k.add(block(0.034, 0.005, 0.01), shade(WOOD, 0.9), { z: 0.002 });
        if (shutters) {
          for (const s of [-1, 1]) k.add(block(0.011, 0.024, 0.005), shade(roof, 0.9), { x: s * 0.019, y: 0.003, z: 0.0025, ry: -s * 0.25 });
        }
      });
    };
    for (const x of [-0.056, 0.056]) win({ x, y: 0.032, z: d / 2 + 0.0115 }, true);
    for (const e of [-1, 1]) win({ x: e * (w / 2 + 0.0115), y: 0.034, ry: e * HALF }, false);
    win({ x: 0.032, y: 0.034, z: -d / 2 - 0.0115, ry: Math.PI }, false);
    // Split firewood stacked neatly under the side eaves.
    k.group({ x: w / 2 + 0.018, z: 0.032 }, () => {
      for (const [py, pz] of [[0.008, -0.012], [0.008, 0.004], [0.008, 0.02], [0.02, -0.004], [0.02, 0.012]] as const) {
        k.add(sweep([{ at: [-0.01, py, pz], w: 0.0065 }, { at: [0.012, py, pz], w: 0.0065 }], { sides: 6, side: [0, 0, 1] }), (_x, _y, _z, n) => (Math.abs(n.x) > 0.8 ? HEARTWOOD : BARK));
      }
    });
  });
}

/** Elevated lookout tower with full cross-bracing, ladder, planked deck, parapet shields, and banner. */
function lookout(k: Kit, banner: number, roof: number): void {
  k.group({ x: 0.13, z: -0.155, ry: -0.5 }, () => {
    // Four tapered corner posts from ground up to roof eaves.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        k.add(sweep([{ at: [sx * 0.046, -0.01, sz * 0.046], w: 0.0085 }, { at: [sx * 0.034, 0.295, sz * 0.034], w: 0.0065 }], { sides: 7, ends: ["open", "open"] }), BARK);
      }
    }
    // Mid-level collar beams and diagonal X-braces on all four sides.
    for (let i = 0; i < 4; i++) {
      k.group({ ry: i * HALF }, () => {
        pole(k, [-0.042, 0.088, 0.042], [0.042, 0.088, 0.042], 0.0048, shade(WOOD, 0.95), 5);
        pole(k, [-0.043, 0.02, 0.043], [0.038, 0.165, 0.038], 0.0042, shade(WOOD, 1.1), 4);
        pole(k, [0.043, 0.02, 0.043], [-0.038, 0.165, 0.038], 0.0042, shade(WOOD, 1.04), 4);
      });
    }
    // Access ladder leaning up the front-left side to the deck.
    k.group({ x: -0.018, z: 0.056, rx: -0.12 }, () => {
      for (const s of [-1, 1]) pole(k, [s * 0.013, -0.01, 0], [s * 0.012, 0.185, -0.012], 0.0038, shade(WOOD, 1.1), 4);
      for (let r = 0; r < 6; r++) {
        const y = 0.022 + r * 0.028;
        pole(k, [-0.013, y, -r * 0.0018], [0.013, y, -r * 0.0018], 0.0028, HEARTWOOD, 4);
      }
    });
    // Support joists and planked timber deck at y = 0.17.
    for (const z of [-0.034, 0, 0.034]) k.add(block(0.104, 0.009, 0.008), shade(WOOD, 0.85), { y: 0.162, z });
    for (let i = 0; i < 6; i++) {
      k.add(block(0.098, 0.008, 0.015), shade(0xc49158, i % 2 ? 1.06 : 0.94), { y: 0.17, z: -0.041 + i * 0.0164 });
    }
    // Parapet boards with top cap rail and mounted owner-colour round shields.
    for (let i = 0; i < 4; i++) {
      k.group({ ry: i * HALF }, () => {
        k.add(block(0.088, 0.032, 0.007), 0xb8844c, { y: 0.18, z: 0.045 });
        k.add(block(0.094, 0.006, 0.011), shade(0xb8844c, 1.15), { y: 0.212, z: 0.045 });
        k.add(lathe([[0.017, -0.002], [0.017, 0.002], [0.006, 0.006]], 10, { ends: ["open", "open"] }), (_x, py) => (py > 0.003 ? 0xd0d6de : banner), { y: 0.197, z: 0.05, rx: HALF, shine: 0.35 });
      });
    }
    // Sleek 4-sided pitched shingled roof at y = 0.29 with flush hip ribs.
    k.group({ y: 0.29 }, () => {
      k.add(
        lathe(
          [
            [0.092, -0.006],
            [0.092, 0],
            [0.068, 0.024],
            [0.043, 0.048],
          ],
          4,
          { ends: ["open", 0.038], turn: Math.PI / 4 },
        ),
        (_x, y) => {
          if (y < 0) return shade(roof, 0.68);
          const course = Math.floor(y / 0.024);
          return shade(roof, [0.92, 1.06, 1.15, 1.2][Math.min(3, course)]!);
        },
        { facet: true, crisp: true },
      );
      for (let i = 0; i < 4; i++) {
        k.group({ ry: i * HALF + Math.PI / 4 }, () => pole(k, [0.09, 0.001, 0], [0.006, 0.084, 0], 0.0036, shade(WOOD, 0.85), 4));
      }
      k.add(lathe([[0.016, 0], [0.012, 0.014]], 8, { ends: ["open", 0] }), 0xd9ab3e, { y: 0.076, shine: 0.7 });
    });
    bannerFlag(k, banner, 0.19, { y: 0.36 }, 0.17);
  });
}

/** Draped canvas tent with stitched seam bands, rolled entrance flaps, bedroll inside, ridge pole, and guy ropes. */
function tent(k: Kit, x: number, z: number, turn: number, cloth: number, stripe: number): void {
  k.group({ x, z, ry: turn }, () => {
    const [half, high, foot] = [0.082, 0.135, 0.074];
    // Descending zStops so outward face normals point OUT of the tent on both sides.
    const zStops = [half, half * 0.65, half * 0.42, 0, -half * 0.42, -half * 0.65, -half];
    const sag = (t: number): number => Math.sin(((t + half) / (half * 2)) * Math.PI) * 0.0045;
    for (const s of [1, -1]) {
      const rows = zStops.map((zp): V3[] => [
        [0, high - sag(zp) * 0.7, zp],
        [s * 0.015, high * 0.76 - sag(zp), zp],
        [s * 0.031, high * 0.48 - sag(zp), zp],
        [s * 0.052, high * 0.22 - sag(zp) * 0.4, zp],
        [s * foot, 0, zp],
      ]);
      const ordered = s > 0 ? rows : rows.map((r) => [...r].reverse());
      k.add(sheet(ordered, 0.002), (_x, y, zp) => {
        const band = Math.abs(zp) < half * 0.42 ? stripe : cloth;
        const seam = Math.abs(Math.abs(zp) - half * 0.42) < 0.005 ? 0.88 : 1;
        return shade(band, (0.9 + (y / high) * 0.24) * seam);
      }, { crisp: true });
    }
    // Back wall and folded entrance flaps framing the dark interior.
    k.add(faces([
      [[0, high, -half], [foot, 0, -half], [-foot, 0, -half]],
      [[0, high, half], [-0.026, high * 0.52, half], [-foot, 0, half], [-0.036, 0, half + 0.013]],
      [[0, high, half], [0.036, 0, half + 0.013], [foot, 0, half], [0.026, high * 0.52, half]],
    ]), shade(cloth, 0.92));
    k.add(faces([[[0, high * 0.94, half - 0.004], [-0.04, 0, half - 0.004], [0.04, 0, half - 0.004]]]), 0x33241f);
    k.add(sweep([{ at: [-0.022, 0.011, 0.018], w: 0.011 }, { at: [0.022, 0.011, 0.018], w: 0.011 }], { sides: 6, side: [0, 0, 1] }), 0x9c744c);
    // Ridge pole and lashed crossed end poles.
    k.add(sweep([{ at: [0, high - 0.002, -half - 0.024], w: 0.0058 }, { at: [0, high - 0.002, half + 0.024], w: 0.0058 }], { sides: 6 }), WOOD);
    for (const e of [1, -1]) {
      for (const s of [1, -1]) {
        k.add(drum(0.0055, 0.004, 0.17, 5, true), WOOD, { x: s * 0.018, z: e * (half + 0.012), rz: s * 0.18 });
      }
      k.add(lathe([[0.008, 0], [0.008, 0.01]], 5, { ends: ["open", "open"] }), ROPE, { y: high - 0.005, z: e * (half + 0.012) });
    }
    // Guy ropes and wooden tent pegs staked along both sides.
    for (const s of [-1, 1]) {
      for (const zp of [-half * 0.42, half * 0.42]) {
        pole(k, [s * foot, 0.012, zp], [s * (foot + 0.022), 0.002, zp], 0.0014, ROPE, 3);
        k.add(crystal(0.0038, 0.018, 4, 0.4), shade(WOOD, 0.82), { x: s * (foot + 0.022), y: -0.002, z: zp, rz: -s * 0.25 });
      }
    }
  });
}

/** Hearth stone ring, charred logs, hot embers, bright flames, cooking tripod with suspended kettle, and log seat. */
function campfire(k: Kit): void {
  k.group({ x: -0.015, z: 0.12 }, () => {
    around(9, 0.036, (x, z, a, i) => {
      k.add(boulder(0.012 + rnd(i, 7) * 0.004, 20 + i, 1, { sunk: 0.35, size: [1.1, 0.72, 0.9] }), stony(0x787066, 0xb8afa2, 0.015), { x, y: 0.003, z, ry: a });
    });
    // Ash bed and glowing hot coals.
    k.add(lathe([[0.032, 0.001], [0.024, 0.005]], 10, { ends: ["open", 0] }), 0x3b322d);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      k.add(shape.gem(0.0065), i % 2 ? 0xff7824 : 0xffb438, { x: Math.cos(a) * 0.012, y: 0.006, z: Math.sin(a) * 0.012, glow: true });
    }
    // Charred firewood logs.
    for (let i = 0; i < 4; i++) {
      k.add(sweep([{ at: [-0.03, 0.007, 0], w: 0.0075 }, { at: [0.006, 0.026, 0], w: 0.0065 }], { sides: 5, side: [0, 0, 1] }), (x) => (x > -0.004 ? 0x453024 : shade(WOOD, 0.88)), { ry: i * 1.57 + 0.3 });
    }
    // Tall timber tripod and high-slung iron kettle so bright flames lick cleanly beneath it.
    around(3, 0.046, (x, z) => pole(k, [x, 0, z], [0, 0.115, 0], 0.0035, shade(WOOD, 0.94), 4), 0.4);
    k.add(lathe([[0.006, 0], [0.006, 0.01]], 5, { ends: ["open", "open"] }), ROPE, { y: 0.108 });
    pole(k, [0, 0.108, 0], [0, 0.074, 0], 0.0018, IRON, 4);
    k.add(lathe([[0.009, 0], [0.014, 0.01], [0.012, 0.02], [0.014, 0.024], [0.009, 0.022]], 10, { ends: [0.002, 0] }), IRON, { y: 0.052, shine: 0.55 });
    // Sculpted layered flame tongues rising brightly beneath and around the pot.
    for (const [x, z, h, r, c] of [
      [0, 0, 0.078, 0.018, 0xff781c],
      [0.008, 0.006, 0.056, 0.011, 0xffcc4e],
      [-0.008, -0.004, 0.052, 0.011, 0xff9828],
      [0.002, -0.008, 0.044, 0.009, 0xffe070],
    ] as const) {
      k.add(crystal(r, h, 5, 0.75), (_px, py) => blend(0xffe068, c, py / h), { x, y: 0.006, z, glow: true });
    }
    // Hefty log bench beside the fire to sit on.
    k.group({ x: -0.055, z: 0.048, ry: 0.65 }, () => {
      k.add(sweep([{ at: [-0.032, 0.011, 0], w: 0.011 }, { at: [0.032, 0.011, 0], w: 0.011 }], { sides: 7, side: [0, 0, 1] }), (_x, _y, _z, n) => (Math.abs(n.x) > 0.85 ? HEARTWOOD : BARK));
    });
  });
}

/** Stacked bark-textured logs with cut rings, chopping stump with embedded axe, coopered barrels, crate, weapon rack, and bushes. */
function campProps(k: Kit): void {
  // Stacked timber logs + chopping stump with axe.
  k.group({ x: -0.225, z: -0.035, ry: 0.2 }, () => {
    const stack: readonly [number, number][] = [[-0.026, 0.011], [0, 0.011], [0.026, 0.011], [-0.013, 0.031], [0.013, 0.031], [0, 0.05]];
    stack.forEach(([px, py], i) => {
      k.add(sweep([{ at: [px, py, -0.052], w: 0.012 }, { at: [px, py, 0.052], w: 0.012 }], { sides: 8 }), (_x, _y, _z, n) => (Math.abs(n.z) > 0.88 ? HEARTWOOD : shade(BARK, i % 2 ? 1.06 : 0.92)));
    });
    k.group({ x: 0.048, z: 0.032 }, () => {
      k.add(lathe([[0.017, -0.004], [0.014, 0.026]], 8, { ends: ["open", 0] }), (_x, y) => (y > 0.024 ? HEARTWOOD : BARK));
      k.add(block(0.004, 0.034, 0.005), WOOD, { x: 0.006, y: 0.036, rz: -0.65 });
      k.add(block(0.016, 0.012, 0.005), 0xb8c0c8, { y: 0.027, rz: -0.65, shine: 0.7 });
    });
  });
  // Coopered barrels with iron hoops + strapped supply crate.
  for (const [x, z] of [[0.045, -0.05], [0.075, -0.035]] as const) {
    k.group({ x, z }, () => {
      k.add(lathe([[0.014, 0], [0.0185, 0.018], [0.014, 0.036], [0.011, 0.034]], 10, { ends: ["open", 0] }), 0xa46e3c);
      for (const y of [0.008, 0.028]) k.add(lathe([[0.0175, 0], [0.0175, 0.004]], 10, { ends: ["open", "open"] }), IRON, { y, shine: 0.5 });
    });
  }
  k.group({ x: 0.062, z: -0.076, ry: 0.35 }, () => {
    k.add(block(0.032, 0.024, 0.026), 0xb58550);
    for (const s of [-1, 1]) k.add(block(0.005, 0.025, 0.027), shade(WOOD, 0.78), { x: s * 0.011 });
  });
  // Small timber spear rack beside the cabin door.
  k.group({ x: 0.032, z: -0.008, ry: -0.4 }, () => {
    for (const s of [-1, 1]) pole(k, [s * 0.018, 0, 0], [s * 0.018, 0.054, -0.008], 0.0032, WOOD, 4);
    pole(k, [-0.022, 0.046, -0.006], [0.022, 0.046, -0.006], 0.003, WOOD, 4);
    for (const sx of [-0.009, 0.009]) {
      pole(k, [sx, 0.002, 0.01], [sx, 0.076, -0.01], 0.0024, HEARTWOOD, 4);
      k.add(crystal(0.004, 0.016, 4, 0.7), 0xc8d0d8, { x: sx, y: 0.074, z: -0.01, rx: -0.25, shine: 0.75 });
    }
  });
  // Multi-clustered foliage bushes.
  for (const [x, z, r, green, seed] of [[-0.09, 0.265, 0.022, 0x5a9440, 11], [0.255, 0.115, 0.02, 0x6a9a48, 17]] as const) {
    k.group({ x, z }, () => {
      k.add(leafage(r, 7, 3, seed, 0.22), (_x, y) => shade(green, y > 0 ? 1.15 : 0.8), { y: r * 0.55 });
      k.add(leafage(r * 0.72, 6, 2, seed + 5, 0.24), (_x, y) => shade(green, y > 0 ? 1.2 : 0.85), { x: r * 0.55, y: r * 0.38, z: r * 0.25 });
    });
  }
}

export function buildHighOutpost(k: Kit, banner: number): void {
  const roof = shade(banner, 0.95);
  ground(k, 0.31, EARTH, { sides: 36, seed: 31, wild: 0.05 });
  palisade(k);
  k.group({ y: 0.028 }, () => {
    way(k, [[0.02, 0.29], [0.01, 0.22], [0.0, 0.17], [-0.025, 0.11], [-0.05, 0.05], [-0.055, -0.02]], 0.06, PATH);
    // Scattered stepping stones and pebbles along the path & yard.
    for (const [x, z, r, s] of [[0.032, 0.24, 0.012, 1], [-0.015, 0.2, 0.01, 2], [0.022, 0.13, 0.011, 3], [-0.038, 0.08, 0.009, 4], [-0.135, 0.23, 0.012, 5], [0.22, 0.15, 0.011, 6]] as const) {
      k.add(boulder(r, s + 30, 0, { sunk: 0.45, size: [1.2, 0.45, 0.9] }), stony(0x9a8f7e, 0xc7bea9, r), { x, y: 0.005, z, ry: s });
    }
    cabin(k, roof);
    lookout(k, banner, roof);
    tent(k, 0.175, 0.03, -0.75, roof, 0xf3ead2);
    tent(k, -0.18, 0.1, 0.8, roof, 0xf3ead2);
    tent(k, 0.1, 0.2, -2.6, 0xf0e6cc, roof);
    campfire(k);
    campProps(k);
  });
}

export const high = (banner: number): ModelGeometry => still((k) => buildHighOutpost(k, banner));
