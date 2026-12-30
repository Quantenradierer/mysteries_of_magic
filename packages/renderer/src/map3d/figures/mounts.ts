// The mounts of the other races (docs/art/models-3d.md, C): the horse of `horse.ts`, told apart by build, coat and harness.
import type { Kit } from "../kit";
import { plate, sheet, sweep, type V3 } from "../shapes";
import type { HorseLook } from "./horse";
import { both, DARK_STEEL, GOLD, LEATHER, shade, spike, STEEL } from "./soldier";

/** A plate over the forehead and the nose, bent over the bridge. */
function chamfron(k: Kit, colour: number): void {
  const row = (z: number, w: number, y: number): V3[] => [[-w, y - 0.02, z], [0, y, z], [w, y - 0.02, z]];
  k.add(sheet([row(-0.026, 0.034, 0.062), row(0.022, 0.046, 0.068), row(0.1, 0.032, 0.05), row(0.13, 0.02, 0.04)].reverse(), 0), colour, { shine: 0.8, facet: true });
}

/** A strap round the chest, just before the legs; `hang` puts something at each of its places. */
function breastStrap(k: Kit, colour: number, wide: number, hang?: (at: V3, turn: number) => void): void {
  const at = (a: number): V3 => [Math.sin(a) * 0.098 * wide, 0.346 + Math.abs(a) * 0.03, 0.118 + Math.cos(a) * 0.128];
  const turns = [-1.6, -0.95, -0.36, 0.36, 0.95, 1.6];
  k.add(sheet([-0.012, 0.012].map((dy) => turns.map((a): V3 => { const [x, y, z] = at(a); return [x, y + dy, z]; })), 0), colour);
  if (hang) for (const a of [-0.8, 0, 0.8]) hang(at(a), a);
}

export const MOUNT_LOOKS: Readonly<Record<string, (banner: number) => HorseLook>> = {
  clansfolk: (banner) => ({
    // Heavy and shaggy, with hair over the hooves; a short blanket with a hem of fur.
    coat: 0x8f6a48, mane: 0xd8b98a, socks: 0xe2cba4, girth: 1.24, shaggy: true, cover: banner, trim: 0xcdb48c, drop: 0.062,
    tack: (k) => breastStrap(k, LEATHER, 1.22),
  }),
  "dark-elves": (banner) => ({
    // Black, violet mane and eyes, spikes on the head plate and along the crest.
    coat: 0x3d3947, mane: 0x8a5fc0, socks: 0x34303e, eyes: 0xd9a8ff, girth: 0.96, masked: true, cover: banner, trim: 0xa9afbd,
    face(k) {
      chamfron(k, DARK_STEEL);
      k.add(spike(0.013, 0.082), STEEL, { y: 0.1, z: 0.02, rx: 0.5, shine: 0.9 });
    },
    tack: (k) => breastStrap(k, DARK_STEEL, 1, ([x, y, z], a) => k.add(spike(0.013, 0.05), STEEL, { x: x + Math.sin(a) * 0.022, y, z: z + Math.cos(a) * 0.022, rx: Math.PI / 2, rz: -a, shine: 0.9 })),
  }),
  "high-elves": (banner) => ({
    // White and slim, a pale gold mane, a leaf of silver on the brow.
    coat: 0xf3f0e8, mane: 0xeedaa2, socks: 0xf6f3ec, girth: 0.86, cover: banner, trim: 0xe6ecf2, drop: 0.13,
    face: (k) => k.add(plate([[0, -0.034], [0.017, 0], [0, 0.04], [-0.017, 0]], 0.006), GOLD, { y: 0.062, z: 0.03, rx: -1.45, shine: 0.8 }),
    tack: (k) => breastStrap(k, 0xe6ecf2, 0.88),
  }),
  orcs: (banner) => ({
    // Dark and rough, red eyes, an iron plate with a tusk over the nose; the blanket is hide at its hem.
    coat: 0x6c5b50, mane: 0x4a3c36, socks: 0x574a43, eyes: 0xe04a30, girth: 1.08, masked: true, cover: banner, trim: 0x8a6a4a, drop: 0.085,
    face(k) {
      chamfron(k, shade(DARK_STEEL, 1.05));
      k.add(sweep([{ at: [0, 0.05, 0.086], w: 0.0145 }, { at: [0, 0.084, 0.106], w: 0.0105 }, { at: [0, 0.126, 0.1], w: 0.002 }], { sides: 4, ends: ["open", 0.002] }), 0xf0e6cd);
    },
    tack: (k) => {
      breastStrap(k, 0x6a4a34, 1.08);
      both((s) => k.add(spike(0.013, 0.046), 0xf0e6cd, { x: s * 0.05, y: 0.33, z: 0.236, rx: Math.PI }));
    },
  }),
};
