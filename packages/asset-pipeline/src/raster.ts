// SVG to pixels with resvg (deterministic, no browser). Art is authored at 48 x 48 and exported at 48 (1x) and 96 (2x); vector, so the source size is only the coordinate system.
import { Resvg } from "@resvg/resvg-js";
import type { Image } from "./png.ts";

export const AUTHOR_PX = 48;
/** Sizes the band widths and feather of a fringe are written for (the old 24 px tile); they scale with the sprite size. */
export const REF_PX = 24;
export const SCALES = { "1x": 48, "2x": 96 } as const;
export type Scale = keyof typeof SCALES;

/** Add `shape-rendering="crispEdges"` to the root element so edges are never blended (palette-exact pixels). */
export function crisp(svg: string): string {
  const open = /<svg\b[^>]*>/.exec(svg);
  if (!open) throw new Error("source is not an <svg> document");
  if (/shape-rendering=/.test(open[0])) return svg;
  return svg.replace("<svg", '<svg shape-rendering="crispEdges"');
}

export function renderSvg(svg: string, px: number): Image {
  const resvg = new Resvg(crisp(svg), { fitTo: { mode: "width", value: px }, font: { loadSystemFonts: false } });
  const out = resvg.render();
  return { width: out.width, height: out.height, rgba: new Uint8Array(out.pixels) };
}

/** Like `renderSvg`, but with straight (not premultiplied) alpha: soft-edged sprites keep their true colour in faint pixels. */
export function renderSvgStraight(svg: string, px: number): Image {
  const img = renderSvg(svg, px);
  const d = img.rgba;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]!;
    if (a === 255) continue;
    if (a < 32) {
      // Too faint to see, and too coarse to hold a true colour (8-bit premultiplied rounding would push it off the palette).
      d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
      continue;
    }
    for (let c = 0; c < 3; c++) d[i + c] = Math.min(255, Math.round((d[i + c]! * 255) / a));
  }
  return img;
}

/** Wrap a body in a 48 x 48 document. */
export function doc(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">${body}</svg>`;
}

/** Strip the outer `<svg>` element and return its content. */
export function innerOf(svg: string): string {
  const m = /<svg\b[^>]*>([\s\S]*)<\/svg>\s*$/.exec(svg.trim());
  if (!m) throw new Error("not an <svg> document");
  return m[1]!;
}
