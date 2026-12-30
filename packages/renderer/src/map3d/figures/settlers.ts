// Settlers (docs/art/models-3d.md, B): a covered wagon, the ox that draws it, and one walker of the race beside it.
import { type Kit, shape } from "../kit";
import { lathe, plate, sheet, smooth, sweep, type V3 } from "../shapes";
import { baldric, onHead } from "./sets";
import { both, CREAM, DARK_LEATHER, DARK_STEEL, type EquipmentSet, GOLD, LEATHER, type Race, shade, soldier, WOOD } from "./soldier";

/** The walker's own things: a straw hat, a stick and a bag. */
export const WALKER: EquipmentSet = {
  gait: { walk: "haul", strike: "slash" },
  stance: { twist: -0.1, handR: [-0.36, -0.44, 0.6], handL: [0.24, -0.78, 0.34], elbowR: [-0.8, -0.5, -0.5], elbowL: [0.8, -0.2, -0.8], feet: { left: 0.04, right: -0.035 } },
  dress: () => ({ sleeve: 0xe6dcc4, cuff: 0xe6dcc4 }),
  covers: "none",
  head(k, f) {
    onHead(k, f, () => {
      const straw = 0xe3c478;
      k.add(lathe([[0.082, 0.032], [0.078, 0.076], [0.056, 0.104]], 10, { ends: ["open", 0.008] }), straw, { z: -0.006 });
      k.add(lathe([[0.076, 0.03], [0.132, 0.02], [0.131, 0.027], [0.08, 0.042]], 12, { ends: ["open", "open"] }), (_x, y) => (y < 0.026 ? shade(straw, 0.8) : straw), { z: -0.004 });
      k.add(lathe([[0.0835, 0.038], [0.0815, 0.056]], 10, { ends: ["open", "open"] }), f.banner, { z: -0.006 });
    });
  },
  chest(k, f) {
    baldric(k, f, LEATHER);
    k.add(shape.box(0.03 * f.m.unit, 0.06 * f.m.unit, 0.07 * f.m.unit), 0xa8774a, { x: f.m.waist.w * 1.18 + 0.008, y: f.m.waist.y - 0.02, z: 0.004, rz: 0.12 });
  },
  weapon(k, f) {
    const foot = -f.handR[1] / f.m.unit + 0.012;
    k.add(sweep([{ at: [0, foot, 0], w: 0.0125 }, { at: [0.004, 0.1, 0], w: 0.013 }, { at: [-0.004, 0.26, 0.006], w: 0.015 }], { sides: 6, ends: [0, 0.008] }), WOOD);
  },
};

const OX = 0xb98a5e;

/** A wheel standing in the y–z plane, its hub at 0, `s` being the outer side. */
function wheel(k: Kit, r: number, s: 1 | -1): void {
  k.add(sweep(Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return { at: [0, Math.sin(a) * r * 0.9, Math.cos(a) * r * 0.9] as V3, w: 0.012, h: r * 0.1 }; }), { sides: 4, turn: Math.PI / 4, square: 6, ends: ["open", "open"] }), (_x, y, z) => (Math.hypot(y, z) > r * 0.97 ? DARK_STEEL : 0xa06c3c), { crisp: true });
  for (let i = 0; i < 4; i++) k.add(shape.box(0.012, r * 1.72, 0.015), 0xb27c48, { rx: (i * Math.PI) / 4 });
  k.add(lathe([[0.03, -0.018], [0.03, 0.016], [0.018, 0.026]], 7, { ends: [0, 0] }), 0x8a5a32, { rz: s * -Math.PI / 2 });
}

function wagon(k: Kit, banner: number): void {
  const [back, front] = [-0.34, 0.0];
  // Two axles, each a moving part with its wheels.
  for (const [name, z, r] of [["wheelB", back, 0.115], ["wheel", front, 0.098]] as const)
    k.part(name, [0, r, z], () => both((s) => k.group({ x: s * 0.176, y: r, z }, () => wheel(k, r, s))));
  for (const [z, r] of [[back, 0.115], [front, 0.098]] as const) k.add(shape.box(0.33, 0.026, 0.03), 0x7a5030, { y: r, z }).add(shape.box(0.2, 0.05, 0.034), 0x8a5a32, { y: r + 0.034, z });
  // The bed: planks that lean outwards, open above, a chest and sacks on it.
  const wood = 0xa8713f;
  const [z0, z1] = [-0.45, 0.085];
  k.add(sweep([{ at: [0, 0.165, (z0 + z1) / 2], w: 0.125, h: (z1 - z0) / 2 - 0.012 }, { at: [0, 0.255, (z0 + z1) / 2], w: 0.148, h: (z1 - z0) / 2 }], { sides: 4, turn: Math.PI / 4, square: 24, ends: [0, 0] }), wood, { facet: true });
  k.add(sweep([{ at: [0, 0.246, (z0 + z1) / 2], w: 0.154, h: (z1 - z0) / 2 + 0.006 }, { at: [0, 0.264, (z0 + z1) / 2], w: 0.154, h: (z1 - z0) / 2 + 0.006 }], { sides: 4, turn: Math.PI / 4, square: 24, ends: [0, 0] }), shade(wood, 0.78), { facet: true });
  for (const z of [-0.36, -0.18, 0]) both((s) => k.add(shape.box(0.012, 0.09, 0.02), shade(wood, 0.72), { x: s * 0.143, y: 0.208, z, rz: -s * 0.25 }));
  // Seams between the planks of the sides, and iron corners.
  both((s) => k.add(sheet([[-1, 1].map((e): V3 => [s * 0.1385, 0.206, (z0 + z1) / 2 + e * 0.262]), [-1, 1].map((e): V3 => [s * 0.14, 0.212, (z0 + z1) / 2 + e * 0.262])], 0), shade(wood, 0.55)));
  k.add(sweep([{ at: [0, 0.264, 0.045], w: 0.045, h: 0.03 }, { at: [0, 0.31, 0.045], w: 0.04, h: 0.028 }, { at: [0, 0.335, 0.04], w: 0.016, h: 0.014 }], { sides: 7, ends: ["open", 0.006] }), 0xd9c49a);
  k.add(shape.box(0.1, 0.06, 0.06), LEATHER, { x: -0.07, y: 0.29, z: 0.02, ry: 0.2 });
  // The cover: canvas over five hoops, drawn out over both ends, the middle in the owner's colour.
  const across = 12;
  const hoop = (z: number, w: number, h: number): V3[] => Array.from({ length: across + 1 }, (_, i) => { const a = Math.PI * (i / across); return [Math.cos(a) * w * (1 + 0.14 * Math.sin(a) ** 2), 0.258 + Math.sin(a) ** 0.72 * h, z]; });
  // The cloth sags between the hoops, which show as ridges.
  const hoops = [hoop(-0.505, 0.142, 0.27), hoop(-0.48, 0.15, 0.262), hoop(-0.42, 0.147, 0.236), hoop(-0.355, 0.154, 0.248), hoop(-0.3, 0.148, 0.229), hoop(-0.25, 0.154, 0.243), hoop(-0.175, 0.148, 0.228), hoop(-0.1, 0.154, 0.243), hoop(-0.045, 0.148, 0.229), hoop(0.01, 0.154, 0.248), hoop(0.07, 0.147, 0.238), hoop(0.115, 0.15, 0.266), hoop(0.14, 0.142, 0.274)];
  // A hemmed edge at both openings.
  for (const [z, w, h] of [[-0.505, 0.142, 0.27], [0.14, 0.142, 0.274]] as const) k.add(sweep(hoop(z, w, h).map((at) => ({ at, w: 0.0085 })), { sides: 4, ends: [0, 0], side: [0, 0, 1] }), shade(CREAM, 0.82));
  k.add(sheet(hoops.map((row) => row.reverse()), 0.004), (_x, _y, z) => (z > -0.25 && z < -0.1 ? banner : z < -0.42 || z > 0.07 ? shade(CREAM, 0.9) : CREAM), { crisp: true });
  // On the left side a water barrel with iron hoops, on the right a coil of rope and a spade.
  k.group({ x: 0.182, y: 0.2, z: -0.18 }, () => {
    k.add(lathe([[0.03, -0.05], [0.037, -0.03], [0.04, 0], [0.037, 0.03], [0.03, 0.05]], 9, { ends: [0, 0] }), (_x, y) => (Math.abs(y) > 0.03 ? shade(0xa86f3e, 0.86) : 0xa86f3e), { crisp: true });
    for (const y of [-0.03, 0.03]) k.add(lathe([[0.0395, y - 0.005], [0.0395, y + 0.005]], 9, { ends: ["open", "open"] }), DARK_STEEL, { shine: 0.5 });
  });
  k.add(shape.box(0.07, 0.012, 0.08), shade(wood, 0.7), { x: 0.172, y: 0.143, z: -0.18 });
  k.add(shape.ring(0.032, 0.01), 0xd8bd84, { x: -0.158, y: 0.215, z: -0.09, ry: Math.PI / 2, rz: 0.2 });
  k.group({ x: -0.16, y: 0.22, z: -0.26, rx: Math.PI / 2 - 0.08 }, () => {
    k.add(lathe([[0.007, -0.1], [0.007, 0.09]], 5), WOOD);
    k.add(plate([[-0.026, -0.05], [0, -0.066], [0.026, -0.05], [0.024, 0], [-0.024, 0]], 0.006), DARK_STEEL, { y: -0.095, ry: Math.PI / 2, shine: 0.6 });
  });
  // A lantern on the front hoop.
  k.group({ x: 0.04, y: 0.475, z: 0.14 }, () => {
    k.add(lathe([[0.004, 0.05], [0.004, 0.02]].reverse() as [number, number][], 4), DARK_STEEL);
    k.add(lathe([[0.019, 0.012], [0.004, 0.028]], 6, { ends: [0, 0] }), DARK_STEEL, { shine: 0.5 }).add(lathe([[0.02, -0.03], [0.02, -0.022]], 6, { ends: [0, 0] }), DARK_STEEL, { shine: 0.5 });
    k.add(lathe([[0.013, -0.022], [0.015, -0.005], [0.013, 0.012]], 6, { ends: ["open", "open"] }), 0xffd98a, { glow: true });
  });
  // A barrel at the back and the pole to the yoke.
  k.add(lathe([[0.034, -0.045], [0.042, 0], [0.034, 0.045]], 8, { ends: [0, 0] }), 0x9a6536, { x: 0.05, y: 0.31, z: -0.42 });
  k.add(sweep([{ at: [0, 0.105, 0.03], w: 0.013 }, { at: [0, 0.2, 0.3], w: 0.011 }], { sides: 5 }), WOOD);
}

/** A sturdy ox, its shoulders at `z` 0.36. */
function ox(k: Kit, banner: number): void {
  const pale = 0xf0e6d4;
  k.part("ox", [0, 0.2, 0.34], () => {
    k.add(sweep(smooth([{ at: [0, 0.232, 0.17], w: 0.034, h: 0.036 }, { at: [0, 0.23, 0.198], w: 0.066, h: 0.069 }, { at: [0, 0.216, 0.27], w: 0.073, h: 0.072 }, { at: [0, 0.226, 0.35], w: 0.072, h: 0.082 }, { at: [0, 0.244, 0.405], w: 0.052, h: 0.064 }], 8), { sides: 11, ends: [0.012, 0.02] }), (x, y, z) => (y < 0.176 || Math.sin(x * 60 + 1) * Math.sin(z * 34) > 0.62 ? pale : y > 0.27 ? shade(OX, 0.88) : OX));
    // The loose skin under the neck.
    k.add(plate([[0.36, 0.215], [0.385, 0.15], [0.425, 0.17], [0.46, 0.235], [0.42, 0.25]].map(([z, y]): [number, number] => [-z!, y!]).reverse(), 0.012, 0.004), shade(OX, 0.9), { ry: Math.PI / 2 });
    k.add(sweep([{ at: [0, 0.258, 0.165], w: 0.009 }, { at: [0, 0.225, 0.14], w: 0.008 }, { at: [0, 0.12, 0.142], w: 0.007 }, { at: [0, 0.09, 0.142], w: 0.016 }], { sides: 4, ends: ["open", 0.03] }), shade(OX, 0.75));
    const leg = (name: "oxLegL" | "oxLegR" | "oxLegBL" | "oxLegBR", s: 1 | -1, z: number, step: number): void => void k.part(name, [s * 0.04, 0.2, z], () => {
      k.add(sweep([{ at: [s * 0.038, 0.215, z], w: 0.029, h: 0.04 }, { at: [s * 0.043, 0.158, z + step * 0.2], w: 0.027, h: 0.032 }, { at: [s * 0.043, 0.104, z + step * 0.4], w: 0.0205, h: 0.0225 }, { at: [s * 0.043, 0.06, z + step * 0.7], w: 0.0165, h: 0.0175 }, { at: [s * 0.043, 0.026, z + step], w: 0.02, h: 0.021 }], { sides: 7, ends: ["open", "open"] }), (_x, y) => (y < 0.08 ? pale : OX), { crisp: true });
      k.add(lathe([[0.026, 0], [0.019, 0.034]], 6, { ends: ["open", "open"] }), 0x4a3a30, { x: s * 0.043, z: z + step + 0.004 });
    });
    leg("oxLegL", 1, 0.365, 0.016);
    leg("oxLegR", -1, 0.365, -0.014);
    leg("oxLegBL", 1, 0.215, -0.018);
    leg("oxLegBR", -1, 0.215, 0.012);
    k.part("oxHead", [0, 0.262, 0.4], () => {
      k.soft((_x, _y, z) => (z - 0.385) / 0.05, () => k.add(sweep([{ at: [0, 0.246, 0.38], w: 0.047, h: 0.06 }, { at: [0, 0.27, 0.455], w: 0.036, h: 0.043 }], { sides: 8, ends: ["open", "open"] }), OX));
      k.group({ y: 0.285, z: 0.465, rx: 0.55 }, () => {
        k.add(sweep([{ at: [0, 0.006, -0.03], w: 0.036, h: 0.034 }, { at: [0, 0, 0.012], w: 0.043, h: 0.042 }, { at: [0, -0.006, 0.062], w: 0.029, h: 0.031 }, { at: [0, -0.008, 0.088], w: 0.031, h: 0.028 }], { sides: 8, ends: [0.008, 0.01] }), (_x, _y, z) => (z > 0.07 ? 0xe3c4a8 : OX), { crisp: true });
        both((s) => {
          k.add(sweep([{ at: [s * 0.026, 0.026, -0.016], w: 0.0135 }, { at: [s * 0.072, 0.04, -0.012], w: 0.0115 }, { at: [s * 0.094, 0.078, 0.004], w: 0.003 }], { sides: 5, ends: ["open", 0.004], side: [0, 0, 1] }), pale);
          k.add(plate([[0, -0.009], [0.03, -0.014], [0.042, 0], [0.026, 0.01], [0, 0.008]].map(([x, y]) => [s * x!, y!] as [number, number])[s > 0 ? "slice" : "reverse"](), 0.008), shade(OX, 0.88), { x: s * 0.036, y: 0.006, z: -0.014, rz: -s * 0.35 });
          k.add(shape.gem(0.0085), 0x1c1412, { x: s * 0.039, y: 0.013, z: 0.018 });
          k.add(shape.gem(0.007), 0x6a4a3a, { x: s * 0.013, y: -0.002, z: 0.097 });
        });
      });
    });
    // The yoke over the neck, and a blanket in the owner's colour on the back.
    k.add(sweep([{ at: [-0.088, 0.262, 0.385], w: 0.012 }, { at: [-0.045, 0.302, 0.385], w: 0.017 }, { at: [0.045, 0.302, 0.385], w: 0.017 }, { at: [0.088, 0.262, 0.385], w: 0.012 }], { sides: 6, ends: [0.006, 0.006], side: [0, 0, 1] }), 0x9a6536);
    const over = (z: number): V3[] => [-1.75, -1.1, -0.4, 0.4, 1.1, 1.75].map((a) => [Math.sin(a) * 0.0755, 0.221 + Math.cos(a) * 0.079, z]);
    k.add(sheet([over(0.225), over(0.24), over(0.315), over(0.33)].map((row) => row.reverse()), 0), (_x, _y, z) => (z < 0.239 || z > 0.316 ? GOLD : banner), { crisp: true });
    // The traces back to the wagon.
    both((s) => k.add(sweep([{ at: [s * 0.075, 0.25, 0.385], w: 0.005 }, { at: [s * 0.08, 0.2, 0.25], w: 0.005 }, { at: [s * 0.08, 0.16, 0.08], w: 0.005 }], { sides: 3, ends: ["open", "open"] }), DARK_LEATHER));
  });
}

/** The size of the walker against a soldier: that of a figure in a full stack. */
const WALKS_AT = 0.68;

export function settlers(k: Kit, race: Race, banner: number): void {
  k.group({ x: 0.1 }, () => {
    wagon(k, banner);
    ox(k, banner);
  });
  k.group({ x: -0.28, z: 0.3, s: WALKS_AT }, () => k.part("rider", [0, 0, 0], () => soldier(k, race, { ...WALKER, ...race.own?.settlers }, banner)));
}
