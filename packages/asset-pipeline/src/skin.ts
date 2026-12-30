// Loading a skin's sources from packages/skins/<skin>/src/ (T-865).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parsePalette, type PaletteFile } from "./palette.ts";

/** How an edge fringe looks. Colours are palette names; widths are px at 1x (scaled for 2x). */
export interface Band {
  color: string;
  /** Distance from the boundary at which the band has faded out completely. */
  width: number;
  /** Opacity at the boundary (default 1); it fades smoothly to 0 at `width`. */
  alpha?: number;
  /** A thin line instead of a fade: `width` is its thickness (px at 1x), centred `offset` px from the boundary. */
  offset?: number;
  /** Break a line into dashes: this many dash cycles across a tile (an integer, so pieces continue into each other). */
  dash?: number;
}
export interface Fringe {
  /** Soft bands inside the mask, from the boundary inward. Drawn in order, later bands on top. */
  inner?: Band[];
  /** Soft bands outside the mask, drawn onto the lower tile, from the boundary outward. Later on top. */
  outer?: Band[];
  /** Fade the piece itself in from nothing at the boundary to full opacity this many px (1x) inside, for a wide soft transition. */
  feather?: number;
  /**
   * Extra waviness of the boundary, so each terrain has its own edge character. `amp` is px at 1x, `freq` is
   * wave cycles across a tile, `seed` shifts the phase. The wobble fades to zero at the tile border, so edges still join.
   */
  wobble?: { amp: number; freq: number; seed?: number };
}

export interface TerrainModule {
  /** Full 48 x 48 SVG for a variant (0-based). Sources use `var(--name)` only. */
  default: (variant: number) => string;
  /** Number of variants (default 4). */
  variants?: number;
  /** Edge fringe when this terrain is drawn over a lower land or water terrain. */
  fringe?: Fringe;
  /** Edge fringe when drawn over shore or ocean (the coastline); a separate edge set `coast`. */
  coast?: Fringe;
  /** Palette name of the base colour used for the greyscale distinctness check. */
  base?: string;
  /** Pixels (at 48 px) the feature sprites are drawn above their tile. */
  overhang?: number;
  /** Feature groups (isolated, edge, interior) this terrain has sprites for. */
  featureGroups?: string[];
  /** Number of variants per feature group (default 2). */
  featureVariants?: number;
  /** Full 48 x 48 transparent SVG of a feature sprite. */
  feature?: (group: string, variant: number) => string;
  /** Animated glow frame (volcano). */
  glow?: () => string;
}

export interface Skin {
  name: string;
  dir: string;
  palette: PaletteFile;
  /** Terrain id to module, sorted by id. */
  terrains: Map<string, TerrainModule & { file: string }>;
  /** Mask number (one corner: 1, 2, 4, 8; one side: 3, 6, 9, 12) to the SVG sources of its shape variants (index 0 is `mask-NN.svg`, then `mask-NN-V.svg`). */
  masks: Map<number, string[]>;
  /** Feature name (file stem) to SVG source. */
  features: Map<string, string>;
}

export function repoRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
}

export function skinDir(name: string, root = repoRoot()): string {
  return join(root, "packages", "skins", name);
}

function listSorted(dir: string, ext: RegExp): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => ext.test(f)).sort();
}

export async function loadSkin(name: string, root = repoRoot()): Promise<Skin> {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`bad skin name "${name}"`);
  const dir = skinDir(name, root);
  const src = join(dir, "src");
  if (!existsSync(src)) throw new Error(`skin "${name}" has no src/ directory (${src})`);
  const palette = parsePalette(readFileSync(join(src, "palette.json"), "utf8"));
  const terrains = new Map<string, TerrainModule & { file: string }>();
  for (const f of listSorted(join(src, "terrain"), /\.(ts|svg)$/)) {
    const id = f.replace(/\.(ts|svg)$/, "");
    const file = `terrain/${f}`;
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`${file}: terrain id must match [a-z0-9-]+`);
    if (terrains.has(id)) throw new Error(`${file}: duplicate terrain "${id}"`);
    if (f.endsWith(".svg")) {
      const text = readFileSync(join(src, "terrain", f), "utf8");
      terrains.set(id, { default: () => text, variants: 1, file });
    } else {
      const mod = (await import(pathToFileURL(join(src, "terrain", f)).href)) as TerrainModule;
      if (typeof mod.default !== "function") throw new Error(`${file}: must default-export (variant) => svg`);
      terrains.set(id, { ...mod, file });
    }
  }
  const masks = new Map<number, string[]>();
  for (const f of listSorted(join(src, "masks"), /^mask-\d+(-\d+)?\.svg$/)) {
    const [, m, v] = /^mask-(\d+)(?:-(\d+))?\.svg$/.exec(f)!;
    const list = masks.get(Number(m)) ?? [];
    list[v === undefined ? 0 : Number(v)] = readFileSync(join(src, "masks", f), "utf8");
    masks.set(Number(m), list);
  }
  for (const [m, list] of masks) {
    for (let i = 0; i < list.length; i++) if (list[i] === undefined) throw new Error(`masks: mask ${m} lacks variant ${i}`);
  }
  const features = new Map<string, string>();
  for (const f of listSorted(join(src, "features"), /\.svg$/)) {
    features.set(f.replace(/\.svg$/, ""), readFileSync(join(src, "features", f), "utf8"));
  }
  return { name, dir, palette, terrains, masks, features };
}

export function variantCount(t: TerrainModule): number {
  return t.variants ?? 4;
}
