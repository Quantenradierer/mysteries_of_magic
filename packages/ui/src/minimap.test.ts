import { describe, expect, it } from "vitest";
import { drawMinimap, minimapTileAt } from "./minimap";

describe("drawMinimap viewport wrapping (T-933)", () => {
  it("splits the viewport rectangle across the x=0 world seam", () => {
    const calls: string[] = [];
    const ctx = {
      createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: () => calls.push("put"),
      beginPath: () => calls.push("begin"),
      moveTo: (x: number, y: number) => calls.push(`move(${x},${y})`),
      lineTo: (x: number, y: number) => calls.push(`line(${x},${y})`),
      stroke: () => calls.push("stroke"),
      strokeRect: (x: number, y: number, w: number, h: number) => calls.push(`rect(${x},${y},${w},${h})`),
      strokeStyle: "",
      lineWidth: 1,
    };
    const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
    drawMinimap(canvas, {
      width: 60,
      height: 40,
      tiles: new Array(60 * 40).fill(0x226622),
      viewport: { x: 54, y: 10, width: 16, height: 12 },
    });
    expect(calls).toContain("begin");
    expect(calls).toContain("move(54.5,21.5)");
    expect(calls).toContain("line(54.5,10.5)");
    expect(calls).toContain("line(60,10.5)");
    expect(calls).toContain("move(0,10.5)");
    expect(calls).toContain("line(9.5,10.5)");
    expect(calls).toContain("stroke");
    expect(calls.some((c) => c.startsWith("rect("))).toBe(false);
  });

  it("draws a single strokeRect when the viewport does not cross the seam", () => {
    const calls: string[] = [];
    const ctx = {
      createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: () => calls.push("put"),
      beginPath: () => calls.push("begin"),
      moveTo: () => calls.push("move"),
      lineTo: () => calls.push("line"),
      stroke: () => calls.push("stroke"),
      strokeRect: (x: number, y: number, w: number, h: number) => calls.push(`rect(${x},${y},${w},${h})`),
      strokeStyle: "",
      lineWidth: 1,
    };
    const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
    drawMinimap(canvas, {
      width: 60,
      height: 40,
      tiles: new Array(60 * 40).fill(0x226622),
      viewport: { x: 10, y: 5, width: 16, height: 12 },
    });
    expect(calls).toContain("rect(10.5,5.5,15,11)");
  });
});

describe("drawMinimap viewport rotation and direct click-to-tile mapping ()", () => {
  it("keeps the minimap north-up and rotates only the viewport rectangle around its center", () => {
    const calls: string[] = [];
    const ctx = {
      clearRect: (x: number, y: number, w: number, h: number) => calls.push(`clear(${x},${y},${w},${h})`),
      save: () => calls.push("save"),
      restore: () => calls.push("restore"),
      translate: (x: number, y: number) => calls.push(`translate(${x},${y})`),
      scale: (x: number, y: number) => calls.push(`scale(${x.toFixed(3)},${y.toFixed(3)})`),
      rotate: (a: number) => calls.push(`rotate(${a.toFixed(4)})`),
      fillRect: (x: number, y: number, w: number, h: number) => calls.push(`fill(${x},${y},${w},${h})`),
      beginPath: () => calls.push("begin"),
      moveTo: (x: number, y: number) => calls.push(`move(${x},${y})`),
      lineTo: (x: number, y: number) => calls.push(`line(${x},${y})`),
      stroke: () => calls.push("stroke"),
      strokeRect: (x: number, y: number, w: number, h: number) => calls.push(`rect(${x},${y},${w},${h})`),
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
    };
    const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
    const heading = Math.PI / 2;
    drawMinimap(canvas, {
      width: 60,
      height: 40,
      tiles: new Array(60 * 40).fill(0x226622),
      viewport: { x: 10, y: 5, width: 16, height: 12 },
      heading,
    });
    expect(canvas.width).toBe(240);
    expect(canvas.height).toBe(160);
    expect(calls).toContain("clear(0,0,240,160)");
    // Terrain is drawn north-up at 4x scale before any rotation.
    expect(calls).toContain("scale(4.000,4.000)");
    expect(calls).toContain("fill(0,0,60,40)");
    const fillIdx = calls.indexOf("fill(0,0,60,40)");
    const rotateIdx = calls.indexOf(`rotate(${(-heading).toFixed(4)})`);
    expect(fillIdx).toBeGreaterThan(-1);
    expect(rotateIdx).toBeGreaterThan(fillIdx);
    // Viewport rectangle rotates around its center (10 + 16/2 = 18, 5 + 12/2 = 11).
    expect(calls).toContain("translate(18,11)");
    expect(calls).toContain("translate(-18,-11)");
    expect(calls).toContain("rect(10.5,5.5,15,11)");
    expect(calls).toContain("restore");
  });

  it("wraps the rotated viewport rectangle across the x=0 world seam", () => {
    const calls: string[] = [];
    const ctx = {
      clearRect: () => {},
      save: () => calls.push("save"),
      restore: () => calls.push("restore"),
      translate: (x: number, y: number) => calls.push(`translate(${x},${y})`),
      scale: () => {},
      rotate: (a: number) => calls.push(`rotate(${a.toFixed(4)})`),
      fillRect: () => {},
      strokeRect: (x: number, y: number, w: number, h: number) => calls.push(`rect(${x},${y},${w},${h})`),
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
    };
    const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
    const heading = 0.45;
    drawMinimap(canvas, {
      width: 60,
      height: 40,
      tiles: new Array(60 * 40).fill(0x226622),
      viewport: { x: 54, y: 10, width: 16, height: 12 },
      heading,
    });
    expect(calls).toContain("translate(62,16)");
    expect(calls).toContain("rect(54.5,10.5,15,11)");
    expect(calls).toContain("translate(2,16)");
    expect(calls).toContain("rect(-5.5,10.5,15,11)");
  });

  it("maps normalized clicks directly to world tiles regardless of heading", () => {
    for (const heading of [undefined, 0, Math.PI / 2, -0.75, Math.PI]) {
      const model = { width: 60, height: 40, heading };
      expect(minimapTileAt(model, 0, 0)).toEqual({ x: 0, y: 0 });
      expect(minimapTileAt(model, 0.5, 0.5)).toEqual({ x: 30, y: 20 });
      expect(minimapTileAt(model, 0.999, 0.999)).toEqual({ x: 59, y: 39 });
      expect(minimapTileAt(model, 0.25, 0.75)).toEqual({ x: 15, y: 30 });
      expect(minimapTileAt(model, -0.01, 0.5)).toBeUndefined();
      expect(minimapTileAt(model, 0.5, 1)).toBeUndefined();
    }
  });
});
