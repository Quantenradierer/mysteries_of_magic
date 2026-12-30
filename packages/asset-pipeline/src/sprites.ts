// Turning a skin's sources into rendered sprites (T-865). Edge and river pieces are added by compose.ts (T-866).
import { substitute, PLANES, type Plane } from "./palette.ts";
import type { Image } from "./png.ts";
import { AUTHOR_PX, renderSvg, renderSvgStraight, SCALES, type Scale } from "./raster.ts";
import { variantCount, type Skin } from "./skin.ts";

export interface Sprite {
  plane: Plane;
  /** Logical key, e.g. `terrain/grassland/tile/0`. */
  key: string;
  scale: Scale;
  image: Image;
}

export const SCALE_NAMES = Object.keys(SCALES) as Scale[];

/** The substituted SVG for one terrain variant on one plane. */
export function tileSvg(skin: Skin, id: string, variant: number, plane: Plane): string {
  const t = skin.terrains.get(id);
  if (!t) throw new Error(`unknown terrain "${id}"`);
  return substitute(t.default(variant), skin.palette, plane, `${t.file} (variant ${variant})`);
}

/** Every base tile of the skin, both planes, both scales. */
export function renderTiles(skin: Skin): Sprite[] {
  const out: Sprite[] = [];
  for (const plane of PLANES) {
    for (const [id, t] of skin.terrains) {
      for (let v = 0; v < variantCount(t); v++) {
        const svg = tileSvg(skin, id, v, plane);
        for (const scale of SCALE_NAMES) {
          out.push({ plane, key: `terrain/${id}/tile/${v}`, scale, image: renderSvg(svg, SCALES[scale]) });
        }
      }
    }
  }
  return out;
}

/** The width of a sprite's canvas in author units, from its viewBox: a feature sprite may be larger than its tile. */
export function authorWidth(svg: string): number {
  const m = /<svg\b[^>]*\bviewBox="0 0 ([\d.]+) [\d.]+"/.exec(svg);
  return m ? Number(m[1]) : AUTHOR_PX;
}

/** Feature-layer sprites (tall forests, hills, mountains, volcano) and glow frames: `terrain/<id>/feature/<group>/<v>`. */
export function renderFeatures(skin: Skin): Sprite[] {
  const out: Sprite[] = [];
  for (const plane of PLANES) {
    for (const [id, t] of skin.terrains) {
      if (!t.feature) continue;
      const items: Array<[string, string]> = [];
      for (const g of t.featureGroups ?? []) {
        for (let v = 0; v < (t.featureVariants ?? 2); v++) {
          items.push([`terrain/${id}/feature/${g}/${v}`, t.feature(g, v)]);
        }
      }
      if (t.glow) items.push([`terrain/${id}/glow/0`, t.glow()]);
      for (const [key, raw] of items) {
        const svg = substitute(raw, skin.palette, plane, `${t.file} (${key})`);
        const width = authorWidth(svg);
        for (const scale of SCALE_NAMES) out.push({ plane, key, scale, image: renderSvgStraight(svg, Math.round((SCALES[scale] * width) / AUTHOR_PX)) });
      }
    }
  }
  return out;
}
