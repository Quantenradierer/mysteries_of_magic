import { describe, expect, it } from "vitest";
import { PLANES, parsePalette, substitute } from "./palette.ts";
import { encodePng } from "./png.ts";
import { renderSvg } from "./raster.ts";
import { loadSkin } from "./skin.ts";
import { renderTiles, tileSvg } from "./sprites.ts";

const palette = parsePalette(
  JSON.stringify({
    solarius: { "grass-base": "#6fa84a", "grass-light": "#8fc060" },
    lunarius: { "grass-base": "#7a5ca8", "grass-light": "#9a7cc8" },
  }),
);
const src = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="var(--grass-base)"/></svg>`;

describe("substitute", () => {
  it("uses the plane's colour", () => {
    expect(substitute(src, palette, "solarius", "t.svg")).toContain("#6fa84a");
    expect(substitute(src, palette, "lunarius", "t.svg")).toContain("#7a5ca8");
  });
  it("fails on an unknown name and names the file", () => {
    const bad = src.replace("grass-base", "no-such");
    expect(() => substitute(bad, palette, "solarius", "terrain/bad.svg")).toThrow(/terrain\/bad\.svg.*--no-such/);
  });
  it("fails on a colour literal and names the file", () => {
    for (const lit of ["#ff0000", "rgb(1,2,3)", "red"]) {
      const bad = src.replace("var(--grass-base)", lit);
      expect(() => substitute(bad, palette, "solarius", "terrain/lit.svg")).toThrow(/terrain\/lit\.svg/);
    }
  });
  it("rejects palettes whose planes differ", () => {
    expect(() => parsePalette(JSON.stringify({ solarius: { a: "#000000" }, lunarius: { b: "#000000" } }))).toThrow();
  });
});

describe("render", () => {
  it("is byte-identical for the same source", () => {
    const svg = substitute(src, palette, "solarius", "t.svg");
    const a = encodePng(renderSvg(svg, 48));
    const b = encodePng(renderSvg(svg, 48));
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });
  it("renders the placeholder skin twice with identical bytes, at both scales and planes", async () => {
    const skin = await loadSkin("placeholder");
    const first = renderTiles(skin);
    const second = renderTiles(skin);
    expect(first.length).toBeGreaterThan(0);
    expect(new Set(first.map((s) => s.plane))).toEqual(new Set(PLANES));
    expect(new Set(first.map((s) => s.image.width))).toEqual(new Set([48, 96]));
    first.forEach((s, i) => expect(Buffer.from(encodePng(s.image)).equals(Buffer.from(encodePng(second[i]!.image)))).toBe(true));
  }, 120_000);
  it("differs between planes", async () => {
    const skin = await loadSkin("placeholder");
    expect(tileSvg(skin, "grassland", 0, "solarius")).not.toEqual(tileSvg(skin, "grassland", 0, "lunarius"));
  });
});
