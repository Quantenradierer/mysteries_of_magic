import { describe, expect, it } from "vitest";
import { CHUNK, chunkGrid, chunksInView, wrapX } from "./geometry";
import { contentBox } from "./geometry";

describe("chunk grid", () => {
  it("covers the map in 16 by 16 chunks, with a partial last column and row", () => {
    expect(CHUNK).toBe(16);
    expect(chunkGrid(60, 40)).toEqual({ chunksX: 4, chunksY: 3 });
    expect(chunkGrid(32, 16)).toEqual({ chunksX: 2, chunksY: 1 });
  });
});

describe("wrapX", () => {
  it("wraps east and west, and keeps non-negative results", () => {
    expect(wrapX(59, 60)).toBe(59);
    expect(wrapX(60, 60)).toBe(0);
    expect(wrapX(-1, 60)).toBe(59);
    expect(wrapX(-61, 60)).toBe(59);
  });
});

describe("chunks in view", () => {
  const view = (originX: number, tilesX = 20, originY = 0, tilesY = 14) => ({ originX, originY, tilesX, tilesY });

  it("lists the chunks a view over the first copy of the map touches", () => {
    const keys = chunksInView(view(0), 60, 40).map((c) => `${c.copy}:${c.cx},${c.cy}`);
    // Tiles 0 to 19 across and 0 to 13 down: chunks 0 and 1 across, row 0 only.
    expect(keys).toEqual(["0:0,0", "0:1,0"]);
  });

  it("wraps a view across the east-west seam into the next copy, at unwrapped positions", () => {
    const placed = chunksInView(view(55, 10), 60, 40);
    // Copy 0 shows its last partial chunk (tiles 48 to 59); copy 1 starts at tile 60.
    expect(placed.find((c) => c.copy === 0 && c.cx === 3)).toMatchObject({ left: 48, width: 12 });
    expect(placed.find((c) => c.copy === 1 && c.cx === 0)).toMatchObject({ left: 60, width: 16 });
    expect(placed.some((c) => c.copy === 1 && c.cx === 1)).toBe(false);
  });

  it("gives no chunk outside the map's rows", () => {
    const rows = chunksInView(view(0, 20, 30, 20), 60, 40).map((c) => c.cy);
    expect(new Set(rows)).toEqual(new Set([1, 2]));
  });
});

describe("contentBox", () => {
  it("skips the bars of a letterboxed canvas", () => {
    expect(contentBox({ left: 10, top: 20, width: 720, height: 504 }, 720, 504)).toEqual({ left: 10, top: 20, scale: 1 });
    // A wide box: bars left and right.
    expect(contentBox({ left: 10, top: 20, width: 800, height: 504 }, 720, 504)).toEqual({ left: 50, top: 20, scale: 1 });
    // A tall box at half size: bars above and below.
    expect(contentBox({ left: 0, top: 0, width: 360, height: 300 }, 720, 504)).toEqual({ left: 0, top: 24, scale: 2 });
  });
});
