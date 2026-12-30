import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkSkin } from "./check.ts";
import { checkDistinct, checkJoin, checkPalette, checkSeamless, checkSize } from "./checks.ts";
import { blank, fill, type Image } from "./png.ts";
import { parsePalette } from "./palette.ts";
import { repoRoot } from "./skin.ts";
import type { Sprite } from "./sprites.ts";

const palette = parsePalette(
  JSON.stringify({
    solarius: { a: "#6fa84a", b: "#206090" },
    lunarius: { a: "#7a5ca8", b: "#406020" },
  }),
);

function solid(px: number, r: number, g: number, b: number, a = 255): Image {
  const img = blank(px, px);
  fill(img, r, g, b, a);
  return img;
}
const sprite = (key: string, image: Image, scale: "1x" | "2x" = "1x", plane: "solarius" | "lunarius" = "solarius"): Sprite => ({ plane, key, scale, image });
const good = (): Sprite => sprite("terrain/grassland/tile/0", solid(48, 0x6f, 0xa8, 0x4a));

function shaded(px: number, base: number, edge: number): Image {
  const img = solid(px, base, base, base);
  for (let y = 0; y < px; y++)
    for (let x = 0; x < px; x++)
      if (x < 4 || y < 4 || x >= px - 4 || y >= px - 4) img.rgba.set([edge, edge, edge, 255], (y * px + x) * 4);
  return img;
}

describe("join check", () => {
  const tiles = (images: Image[]): Sprite[] => images.map((im, i) => sprite(`terrain/grassland/tile/${i}`, im));
  it("passes on variants with the same flat edge and mean", () => {
    expect(checkJoin(tiles([solid(48, 100, 160, 70), solid(48, 100, 160, 70)]))).toEqual([]);
  });
  it("fails on a vignette (darker edge ring)", () => {
    expect(checkJoin(tiles([shaded(48, 120, 90)])).map((p) => p.check)).toContain("join");
  });
  it("fails when two variants differ in edge colour or brightness", () => {
    expect(checkJoin(tiles([solid(48, 100, 160, 70), solid(48, 112, 160, 70)])).length).toBeGreaterThan(0);
  });
});

describe("checks", () => {
  it("pass on a good sprite", () => {
    const s = [good()];
    expect(checkSize(s)).toEqual([]);
    expect(checkPalette(s, palette)).toEqual([]);
    expect(checkSeamless(s)).toEqual([]);
    expect(checkDistinct(s)).toEqual([]);
  });
  it("size: fails on wrong dimensions and non-opaque tiles", () => {
    expect(checkSize([sprite("terrain/x/tile/0", solid(49, 0x6f, 0xa8, 0x4a))])[0]!.message).toMatch(/49x49, expected 48x48/);
    expect(checkSize([sprite("terrain/x/tile/0", solid(48, 0x6f, 0xa8, 0x4a), "2x")])[0]!.message).toMatch(/expected 96x96/);
    expect(checkSize([sprite("terrain/x/tile/0", solid(48, 0x6f, 0xa8, 0x4a, 0))])[0]!.message).toMatch(/not opaque/);
    expect(checkSize([sprite("terrain/x/edge/3", solid(48, 0x6f, 0xa8, 0x4a, 0))])).toEqual([]);
  });
  it("size: a relief may be larger than its tile, up to two tiles", () => {
    expect(checkSize([sprite("terrain/x/feature/edge/0", solid(72, 0x6f, 0xa8, 0x4a)), sprite("terrain/x/feature/edge/0", solid(192, 0x6f, 0xa8, 0x4a), "2x")])).toEqual([]);
    expect(checkSize([sprite("terrain/x/feature/edge/0", solid(97, 0x6f, 0xa8, 0x4a))])).toHaveLength(1);
    expect(checkSize([sprite("terrain/x/feature/edge/0", solid(47, 0x6f, 0xa8, 0x4a))])).toHaveLength(1);
  });
  it("distinct: leaves out a terrain whose relief hides its ground", () => {
    const hills = sprite("terrain/hills/tile/0", solid(48, 0x6f, 0xa8, 0x4a));
    expect(checkDistinct([good(), hills])).toHaveLength(1);
    expect(checkDistinct([good(), hills, sprite("terrain/hills/feature/isolated/0", solid(72, 0x6f, 0xa8, 0x4a))])).toEqual([]);
  });
  it("palette: fails on an off-palette pixel, tolerates a near one, ignores transparent", () => {
    const img = solid(48, 0x6f, 0xa8, 0x4a);
    img.rgba[4 * 5] = 0xff;
    const p = checkPalette([sprite("terrain/x/tile/0", img)], palette);
    expect(p).toHaveLength(1);
    expect(p[0]!.message).toMatch(/1 pixel\(s\) outside the palette \(first at \(5, 0\)/);
    expect(checkPalette([sprite("terrain/x/tile/0", solid(48, 0x71, 0xa8, 0x4a))], palette)).toEqual([]);
    expect(checkPalette([sprite("terrain/x/edge/1", solid(48, 1, 2, 3, 0))], palette)).toEqual([]);
    // a blend of two palette colours passes (midpoint of a and b is 0x47 0x84 0x6d); a hue off every blend fails
    expect(checkPalette([sprite("terrain/x/tile/0", solid(48, 0x47, 0x84, 0x6d))], palette)).toEqual([]);
    expect(checkPalette([sprite("terrain/x/tile/0", solid(48, 0xd0, 0x30, 0x30))], palette)).toHaveLength(1);
    // plane matters: the solarius colour is not in the lunarius palette
    expect(checkPalette([sprite("terrain/x/tile/0", solid(48, 0x6f, 0xa8, 0x4a), "1x", "lunarius")], palette)).toHaveLength(1);
  });
  it("seamless: fails when opposite edges differ", () => {
    const img = solid(48, 0x6f, 0xa8, 0x4a);
    for (let y = 0; y < 48; y++) for (let x = 24; x < 48; x++) img.rgba.set([0x20, 0x60, 0x90, 255], (y * 48 + x) * 4);
    expect(checkSeamless([sprite("terrain/x/tile/0", img)])[0]!.message).toMatch(/left and right/);
    const img2 = solid(48, 0x6f, 0xa8, 0x4a);
    for (let y = 24; y < 48; y++) for (let x = 0; x < 48; x++) img2.rgba.set([0x20, 0x60, 0x90, 255], (y * 48 + x) * 4);
    expect(checkSeamless([sprite("terrain/x/tile/0", img2)])[0]!.message).toMatch(/top and bottom/);
  });
  it("distinct: fails on two terrains equal in greyscale", () => {
    const a = sprite("terrain/a/tile/0", solid(48, 100, 100, 100));
    const b = sprite("terrain/b/tile/0", solid(48, 104, 100, 100));
    const p = checkDistinct([a, b]);
    expect(p.length).toBeGreaterThan(0);
    expect(p[0]!.where).toMatch(/a vs b/);
    expect(checkDistinct([a, sprite("terrain/c/tile/0", solid(48, 200, 200, 200))])).toEqual([]);
  });
});

describe("lockfile", () => {
  function tempSkin(): string {
    const root = mkdtempSync(join(tmpdir(), "assets-"));
    mkdirSync(join(root, "packages", "skins"), { recursive: true });
    cpSync(join(repoRoot(), "packages", "skins", "placeholder", "src"), join(root, "packages", "skins", "t", "src"), { recursive: true });
    return root;
  }
  it("fails after a pixel change and passes after --update", { timeout: 300_000 }, async () => {
    const root = tempSkin();
    try {
      expect((await checkSkin("t", false, root)).problems.map((p) => p.check)).toEqual(["lock"]); // no lockfile yet
      expect((await checkSkin("t", true, root)).updated).toBe(true);
      expect((await checkSkin("t", false, root)).problems).toEqual([]);
      // change the palette (read fresh each time; imported modules would be cached by the test runner)
      const file = join(root, "packages", "skins", "t", "src", "palette.json");
      writeFileSync(file, readFileSync(file, "utf8").replace('"grass-base": "#6fa84a"', '"grass-base": "#6fa84b"'));
      const changed = await checkSkin("t", false, root);
      expect(changed.problems.length).toBeGreaterThan(0);
      expect(changed.problems.every((p) => p.check === "lock" && /pixels changed/.test(p.message))).toBe(true);
      expect((await checkSkin("t", true, root)).updated).toBe(true);
      expect((await checkSkin("t", false, root)).problems).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("placeholder skin", () => {
  it("passes `assets check` against its committed lockfile", async () => {
    const r = await checkSkin("placeholder");
    expect(r.problems.map((p) => `[${p.check}] ${p.where}: ${p.message}`)).toEqual([]);
  }, 180_000);
});
