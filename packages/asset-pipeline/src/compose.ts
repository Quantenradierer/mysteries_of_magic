// Composition: edge pieces (shape x texture + fringe) and river pieces (T-866).
import { PLANES, hexToRgb, type Plane, type Rgb } from "./palette.ts";
import { substitute } from "./palette.ts";
import { blank, type Image } from "./png.ts";
import { allEdgeShapes, shapeKey, type EdgeShape } from "../../renderer/src/edge-shape.ts";
import { shapeField, shapeVariants, smoothField, type Field } from "./masks.ts";
import { doc, REF_PX, renderSvg, renderSvgStraight, SCALES, type Scale } from "./raster.ts";
import { type Band, type Fringe, type Skin } from "./skin.ts";
import { SCALE_NAMES, tileSvg, type Sprite } from "./sprites.ts";

function colour(skin: Skin, plane: Plane, name: string, file: string): Rgb {
  const hex = skin.palette[plane][name];
  if (hex === undefined) throw new Error(`${file}: fringe uses unknown palette colour "${name}"`);
  return hexToRgb(hex);
}

const smooth = (t: number): number => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};

/** Opacity of a soft band at distance `d` from the boundary: `alpha` at 0, fading smoothly to 0 at `width`. */
const bandAlpha = (b: Band, d: number, k: number, x = 0, y = 0, px = 1): number => {
  if (b.offset === undefined) return (b.alpha ?? 1) * (1 - smooth(d / (b.width * k)));
  const line = 1 - smooth(Math.abs(d - b.offset * k) / ((b.width * k) / 2 + 0.5));
  let gap = 1;
  if (b.dash) {
    const t = Math.sin((2 * Math.PI * (b.dash * x + Math.round(b.dash * 0.67) * y)) / px) + 0.6 * Math.sin((2 * Math.PI * (2 * b.dash * y - b.dash * x)) / px);
    gap = smooth((t + 0.5) / 0.9);
  }
  return (b.alpha ?? 1) * line * gap;
};

/** Straight-alpha "source over" of colour `c` with opacity `a` onto pixel `i` of `img`. */
function over(img: Image, i: number, c: Rgb, a: number): void {
  if (a <= 0) return;
  const da = img.rgba[i * 4 + 3]! / 255;
  const oa = a + da * (1 - a);
  for (let ch = 0; ch < 3; ch++) {
    const v = (c[ch]! * a + img.rgba[i * 4 + ch]! * da * (1 - a)) / oa;
    img.rgba[i * 4 + ch] = Math.round(v);
  }
  img.rgba[i * 4 + 3] = Math.round(oa * 255);
}

const fieldCache = new Map<string, Field>();
function cached(key: string, make: () => Field): Field {
  let f = fieldCache.get(key);
  if (!f) fieldCache.set(key, (f = make()));
  return f;
}
function cachedField(skin: Skin, shape: EdgeShape, variant: number, px: number): Field {
  const part = (mask: number): Field => cached(`${skin.name}/mask-${mask}/${variant}/${px}`, () => smoothField(skin.masks, mask, px, variant));
  return cached(`${skin.name}/${shapeKey(shape)}/${variant}/${px}`, () => shapeField(part, shape, px));
}

/** Shift the boundary of a mask field by a smooth wave that is zero on the tile border (so neighbours still join). */
function wobbled(f: Field, px: number, w: { amp: number; freq: number; seed?: number }, shape: EdgeShape, variant: number): Field {
  const k = px / REF_PX;
  const ph = (w.seed ?? 0) * 1.9 + shape.sides * 0.7 + shape.corners * 1.1 + variant * 2.3;
  const sd = new Float32Array(px * px);
  const soft = new Float32Array(px * px);
  for (let y = 0; y < px; y++)
    for (let x = 0; x < px; x++) {
      const u = (x + 0.5) / px;
      const v = (y + 0.5) / px;
      const win = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
      const n = Math.sin(2 * Math.PI * (w.freq * u + 0.37 * v) + ph) + 0.5 * Math.sin(2 * Math.PI * (2 * w.freq * v - 0.21 * u) + ph * 1.3);
      const i = y * px + x;
      sd[i] = f.sd[i]! + w.amp * k * win * n;
      soft[i] = Math.min(1, Math.max(0, 0.5 - sd[i]!));
    }
  return { soft, sd };
}

/**
 * One edge piece: the terrain texture where the shape covers (anti-aliased), soft colour bands on both sides of
 * the boundary, transparent elsewhere. Band widths are px at 1x and scale with the sprite size.
 */
export function composeEdge(
  skin: Skin,
  texture: Image,
  shape: EdgeShape,
  fringe: Fringe | undefined,
  plane: Plane,
  scale: Scale,
  file: string,
  variant = 0,
): Image {
  const px = SCALES[scale];
  const k = px / REF_PX;
  const out = blank(px, px);
  let field = cachedField(skin, shape, variant, px);
  if (fringe?.wobble) field = wobbled(field, px, fringe.wobble, shape, variant);
  const { soft, sd } = field;
  for (let i = 0; i < px * px; i++) {
    if (soft[i]! <= 0) continue;
    out.rgba.set(texture.rgba.subarray(i * 4, i * 4 + 3), i * 4);
    const f = fringe?.feather ? 1 - smooth(Math.max(0, -sd[i]!) >= fringe.feather * k ? 0 : 1 - Math.max(0, -sd[i]!) / (fringe.feather * k)) : 1;
    out.rgba[i * 4 + 3] = Math.round(soft[i]! * f * 255);
  }
  if (!fringe) return out;
  for (const b of fringe.inner ?? []) {
    const c = colour(skin, plane, b.color, file);
    for (let i = 0; i < px * px; i++) {
      if (soft[i]! <= 0) continue;
      const a = bandAlpha(b, Math.max(0, -sd[i]!), k);
      // tint the land colour only; the pixel's own opacity (anti-aliasing) is kept
      for (let ch = 0; ch < 3; ch++) out.rgba[i * 4 + ch] = Math.round(out.rgba[i * 4 + ch]! * (1 - a) + c[ch]! * a);
    }
  }
  for (const b of fringe.outer ?? []) {
    const c = colour(skin, plane, b.color, file);
    for (let i = 0; i < px * px; i++) {
      if (soft[i]! >= 1 || sd[i]! > (b.width + (b.offset ?? 0)) * k + 1) continue;
      const a = b.offset === undefined ? bandAlpha(b, Math.max(0, sd[i]!), k) * (1 - soft[i]!) : bandAlpha(b, sd[i]!, k, i % px, Math.floor(i / px), px);
      over(out, i, c, a);
    }
  }
  return out;
}

/** All edge (and coast) pieces for every terrain, both planes, both scales: every edge shape with its variants. */
export function composeEdges(skin: Skin): Sprite[] {
  const out: Sprite[] = [];
  for (const plane of PLANES) {
    for (const [id, t] of skin.terrains) {
      const sets: Array<["edge" | "coast", Fringe | undefined]> = [["edge", t.fringe]];
      if (t.coast) sets.push(["coast", t.coast]);
      for (const scale of SCALE_NAMES) {
        const tex = renderSvg(tileSvg(skin, id, 0, plane), SCALES[scale]);
        for (const [set, fringe] of sets) {
          for (const shape of allEdgeShapes()) {
            for (let v = 0; v < shapeVariants(skin.masks, shape); v++) {
              const key = `terrain/${id}/${set}/${shapeKey(shape)}${v === 0 ? "" : `/${v}`}`;
              out.push({ plane, key, scale, image: composeEdge(skin, tex, shape, fringe, plane, scale, t.file, v) });
            }
          }
        }
      }
    }
  }
  return out;
}

// ---------- rivers and roads ----------

function layerOf(svg: string, name: string, file: string): string {
  const m = new RegExp(`<g id="${name}">([\\s\\S]*?)</g>`).exec(svg);
  if (!m) throw new Error(`${file}: missing <g id="${name}"> layer`);
  return m[1]!;
}

/** The skin's feature drawings whose name matches, in name order. */
const drawings = (skin: Skin, name: RegExp): Array<[RegExpExecArray, string]> =>
  [...skin.features.keys()].sort().flatMap((k): Array<[RegExpExecArray, string]> => {
    const m = name.exec(k);
    return m ? [[m, skin.features.get(k)!]] : [];
  });

/** The building blocks of the two roads, one frame per layer: `feature/<road>/<arm|hub>/<edge|top>/<v>`. The renderer turns the arm. */
export function composeRoads(skin: Skin): Sprite[] {
  const out: Sprite[] = [];
  for (const [[file, kind, part, v], svg] of drawings(skin, /^(road|road-enchanted)-(arm|hub)-(\d+)$/))
    for (const layer of ["edge", "top"])
      for (const plane of PLANES) {
        const art = substitute(doc(layerOf(svg, layer, `features/${file}.svg`)), skin.palette, plane, `features/${file}.svg`);
        for (const scale of SCALE_NAMES) out.push({ plane, key: `feature/${kind}/${part}/${layer}/${v}`, scale, image: renderSvgStraight(art, SCALES[scale]) });
      }
  return out;
}

/** The river shapes, `feature/river/<shape>/<v>`: whole transparent tiles in one direction, which the renderer turns. */
export function composeRivers(skin: Skin): Sprite[] {
  const out: Sprite[] = [];
  for (const [[file, shape, v], source] of drawings(skin, /^river-([a-z]+)-(\d+)$/))
    for (const plane of PLANES) {
      const svg = substitute(source, skin.palette, plane, `features/${file}.svg`);
      for (const scale of SCALE_NAMES) out.push({ plane, key: `feature/river/${shape}/${v}`, scale, image: renderSvgStraight(svg, SCALES[scale]) });
    }
  return out;
}
