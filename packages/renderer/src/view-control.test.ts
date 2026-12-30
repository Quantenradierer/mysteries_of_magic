import { describe, expect, it } from "vitest";
import { clampOriginY, clampZoom, DragTracker, Glide, MAX_ZOOM, MIN_ZOOM, panOrigin, pinchZoom, wheelZoom, zoomOriginAt } from "./view-control";

describe("view control", () => {
  it("keeps the view between the north and south ends", () => {
    expect(clampOriginY(-3, 14, 40)).toBe(0);
    expect(clampOriginY(10, 14, 40)).toBe(10);
    expect(clampOriginY(35, 14, 40)).toBe(26);
    expect(clampOriginY(5, 60, 40)).toBe(0);
  });
  it("clamps zoom and reacts to wheel, trackpad pinch, and touch pinch", () => {
    expect(clampZoom(10)).toBe(MAX_ZOOM);
    expect(clampZoom(0)).toBe(MIN_ZOOM);
    expect(wheelZoom(1, -100)).toBeGreaterThan(1);
    expect(wheelZoom(1, 100)).toBeLessThan(1);
    expect(wheelZoom(1, 0)).toBe(1);
    // Trackpad pinch (ctrlKey) scales smoothly without snapping to full ZOOM_STEP.
    const smoothIn = wheelZoom(1, -10, true);
    expect(smoothIn).toBeGreaterThan(1);
    expect(smoothIn).toBeLessThan(1.25);
    expect(pinchZoom(1, 100, 200)).toBeCloseTo(2);
    expect(pinchZoom(1, 100, 1000)).toBe(MAX_ZOOM);
  });
  it("anchors the tile under the cursor when zooming", () => {
    // Cursor at tile offset (10, 8) from origin (5, 4) at zoom 1 -> world (15, 12).
    // Zooming in to 2 halves the tile offset to (5, 4), so new origin is (10, 8).
    expect(zoomOriginAt(5, 4, 1, 2, 10, 8, 7, 40)).toEqual({ x: 10, y: 8 });
    // Clamps Y at south edge.
    expect(zoomOriginAt(0, 26, 1, 0.5, 0, 0, 28, 40)).toEqual({ x: 0, y: 12 });
  });
  it("tells a click from a drag", () => {
    const d = new DragTracker();
    d.down(10, 10);
    expect(d.move(12, 11)).toEqual({ dx: 0, dy: 0 });
    expect(d.up()).toBe(false);
    d.down(10, 10);
    d.move(30, 10);
    expect(d.dragging).toBe(true);
    expect(d.move(40, 10)).toEqual({ dx: 10, dy: 0 });
    expect(d.up()).toBe(true);
    expect(d.dragging).toBe(false);
  });
  it("pans against the drag", () => {
    const o = panOrigin(5, 5, 32, 0, 1);
    expect(o.x).toBeLessThan(5);
    expect(o.y).toBe(5);
  });
});

describe("Glide", () => {
  const run = (glide: Glide, frames: number, speed = 16) => {
    const steps = Array.from({ length: frames }, () => glide.step(1 / 60, speed));
    return { steps, x: steps.reduce((n, s) => n + s.dx, 0), y: steps.reduce((n, s) => n + s.dy, 0) };
  };

  it("moves by less than half a tile a frame while a key is held, at the asked speed, and comes to rest", () => {
    const glide = new Glide();
    glide.steer(1, 0);
    const held = run(glide, 60);
    expect(Math.max(...held.steps.map((s) => s.dx))).toBeLessThan(0.5);
    expect(Math.min(...held.steps.map((s) => s.dx))).toBeGreaterThan(0);
    expect(held.x).toBeGreaterThan(14);
    expect(held.x).toBeLessThan(17);
    glide.steer(0, 0);
    run(glide, 60);
    expect(glide.moving).toBe(false);
  });

  it("goes exactly the way it was sent, and no faster on a diagonal", () => {
    const glide = new Glide();
    glide.go(3.3, -1.7);
    const way = run(glide, 120);
    expect(way.x).toBeCloseTo(3.3);
    expect(way.y).toBeCloseTo(-1.7);
    expect(glide.moving).toBe(false);
    glide.steer(1, 1);
    const { x, y } = run(glide, 60);
    expect(Math.hypot(x, y)).toBeLessThan(17);
  });

  it("follows the screen when the camera is turned, also while a key is held", () => {
    // Turned by a quarter, the camera stands in the east and looks west: up on the screen is west.
    const glide = new Glide();
    glide.steer(0, -1, Math.PI / 2);
    const first = glide.step(1 / 60, 16, Math.PI / 2);
    expect(first.dx).toBeLessThan(0);
    expect(first.dy).toBeCloseTo(0);
    for (let i = 0; i < 60; i++) glide.step(1 / 60, 16, Math.PI);
    const turned = glide.step(1 / 60, 16, Math.PI);
    expect(turned.dx).toBeCloseTo(0);
    expect(turned.dy).toBeGreaterThan(0.2);
  });

  it("moves on a tap that is over before the next frame, and does not leap after a pause", () => {
    const glide = new Glide();
    glide.steer(0, 1);
    glide.steer(0, 0);
    expect(run(glide, 60).y).toBeCloseTo(0.5);
    glide.steer(1, 0);
    expect(glide.step(10, 16).dx).toBeLessThan(2.2);
  });
});
