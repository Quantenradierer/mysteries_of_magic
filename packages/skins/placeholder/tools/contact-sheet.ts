// Dev tool: renders figures onto a terrain-coloured background as a contact sheet PNG.
// `node tools/contact-sheet.ts <out.png> <scale-px> <cols> <bg-hex> <figure.svg>...`
import { readFileSync, writeFileSync } from "node:fs";
import { blank, encodePng, fill, overlay } from "../../../asset-pipeline/src/png.ts";
import { renderSvg } from "../../../asset-pipeline/src/raster.ts";

const [out, px, cols, bg, ...files] = process.argv.slice(2);
const size = Number(px);
const c = Number(cols);
const rows = Math.ceil(files.length / c);
const img = blank(c * size, rows * size);
const hex = bg!.replace("#", "");
fill(img, parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16));
files.forEach((f, i) => {
  const r = renderSvg(readFileSync(f, "utf8"), size);
  overlay(img, r, (i % c) * size, Math.floor(i / c) * size);
});
writeFileSync(out!, encodePng(img));
