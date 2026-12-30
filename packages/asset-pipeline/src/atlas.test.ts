import { describe, expect, it } from "vitest";
import { ATLAS_MAX_HEIGHT, ATLAS_WIDTH, frameTableJson, packAtlases, shelfPack } from "./atlas.ts";
import { encodePng } from "./png.ts";
import { loadSkin } from "./skin.ts";
import { renderAll } from "./build.ts";

describe("atlas packing", () => {
  it("never overlaps frames and stays inside the atlas", () => {
    const items = Array.from({ length: 200 }, (_, i) => ({ key: `k${i}`, w: 24, h: i % 3 === 0 ? 24 : 12 }));
    const { frames, height } = shelfPack(items);
    const list = Object.values(frames);
    expect(list.length).toBe(200);
    for (const f of list) expect(f.x + f.w <= ATLAS_WIDTH && f.y + f.h <= height).toBe(true);
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i]!, b = list[j]!;
        expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
      }
  });

  it("keeps empty pixels around a padded sprite", () => {
    const { frames, height } = shelfPack([{ key: "a", w: 24, h: 24 }, { key: "b", w: 24, h: 24, pad: 1 }, { key: "c", w: 24, h: 24 }]);
    expect(frames).toEqual({ a: { x: 0, y: 0, w: 24, h: 24 }, b: { x: 25, y: 1, w: 24, h: 24 }, c: { x: 50, y: 0, w: 24, h: 24 } });
    expect(height).toBe(26);
  });

  it("is independent of input order", () => {
    const items = Array.from({ length: 30 }, (_, i) => ({ key: `k${i}`, w: 24, h: 24 }));
    expect(shelfPack(items)).toEqual(shelfPack([...items].reverse()));
  });

  it("packs the placeholder skin deterministically, one atlas per plane and scale", async () => {
    const skin = await loadSkin("placeholder");
    const a = packAtlases(renderAll(skin));
    const b = packAtlases(renderAll(skin));
    expect(a.map((x) => `${x.plane}@${x.scale}`)).toEqual(["solarius@1x", "solarius@2x", "lunarius@1x", "lunarius@2x"]);
    expect(a.map((x) => encodePng(x.image).toString("base64"))).toEqual(b.map((x) => encodePng(x.image).toString("base64")));
    expect(a.map(frameTableJson)).toEqual(b.map(frameTableJson));
    // A larger texture fails to upload on some GPUs and the terrain turns black.
    for (const x of a) expect(x.image.width <= ATLAS_WIDTH && x.image.height <= ATLAS_MAX_HEIGHT).toBe(true);
    expect(Object.keys(a[0]!.frames)).toContain("terrain/grassland/tile/0");
  }, 180_000);
});
