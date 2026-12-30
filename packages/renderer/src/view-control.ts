// Zoom and pan input rules without PixiJS (T-830): wheel and pinch to a zoom level, drag to a pan
// in tiles, and the rule that a drag is not a click. `MapRenderer` wires them to the canvas.
import { TILE_PX } from "./geometry";

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 2;
/** A pointer must move this many pixels before a press becomes a drag. */
export const DRAG_THRESHOLD_PX = 5;
/** The step of the corner `+` and `-` buttons. */
export const ZOOM_STEP = 1.25;

export function clampZoom(level: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, level));
}

/** The zoom after a wheel notch: discrete mouse wheels step by `ZOOM_STEP`; trackpad/pinch scales smoothly. */
export function wheelZoom(zoom: number, deltaY: number, ctrlKey = false): number {
  if (deltaY === 0) return zoom;
  if (!ctrlKey && Math.abs(deltaY) >= 50) {
    return clampZoom(zoom * (deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP));
  }
  const factor = Math.exp(-deltaY * (ctrlKey ? 0.01 : 0.003));
  return clampZoom(zoom * factor);
}

/**
 * Computes the new integer view origin after zooming from `oldZoom` to `newZoom` while keeping
 * the world tile at `(pointerTilesX, pointerTilesY)` (measured in tiles from the view's top-left
 * at `oldZoom`) anchored under the pointer.
 */
export function zoomOriginAt(
  originX: number,
  originY: number,
  oldZoom: number,
  newZoom: number,
  pointerTilesX: number,
  pointerTilesY: number,
  newTilesY: number,
  mapHeight: number,
): { x: number; y: number } {
  const ratio = oldZoom / newZoom;
  const x = Math.round(originX + pointerTilesX * (1 - ratio));
  const y = clampOriginY(Math.round(originY + pointerTilesY * (1 - ratio)), newTilesY, mapHeight);
  return { x, y };
}

/** The zoom after a pinch: the start zoom scaled by how far the two fingers spread. */
export function pinchZoom(startZoom: number, startDistance: number, distance: number): number {
  return startDistance <= 0 ? startZoom : clampZoom(startZoom * (distance / startDistance));
}

/** Tells a click from a drag and turns drag movement into a pan. */
export class DragTracker {
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private lastY = 0;
  private active = false;
  private dragged = false;

  down(x: number, y: number): void {
    this.startX = this.lastX = x;
    this.startY = this.lastY = y;
    this.active = true;
    this.dragged = false;
  }

  /** The movement since the last call, in canvas pixels, once the press has become a drag; else zero. */
  move(x: number, y: number): { dx: number; dy: number } {
    if (!this.active) return { dx: 0, dy: 0 };
    if (!this.dragged) {
      if (Math.hypot(x - this.startX, y - this.startY) < DRAG_THRESHOLD_PX) return { dx: 0, dy: 0 };
      this.dragged = true;
      this.lastX = this.startX;
      this.lastY = this.startY;
    }
    const out = { dx: x - this.lastX, dy: y - this.lastY };
    this.lastX = x;
    this.lastY = y;
    return out;
  }

  /** Ends the press; true when it was a drag, so the release must not pick a tile. */
  up(): boolean {
    const was = this.dragged;
    this.active = false;
    this.dragged = false;
    return was;
  }

  get dragging(): boolean {
    return this.dragged;
  }
}

/** The view's first row, kept on the map: no row above the north end, none below the south end while the map fills the view. */
export function clampOriginY(originY: number, tilesY: number, height: number): number {
  return Math.max(0, Math.min(originY, height - tilesY));
}

/** The view origin after dragging by `dx`, `dy` canvas pixels at `zoom`: the map follows the pointer. */
export function panOrigin(originX: number, originY: number, dx: number, dy: number, zoom: number): { x: number; y: number } {
  const px = TILE_PX * zoom;
  return { x: originX - dx / px, y: originY - dy / px };
}

/** The share of the view's width that a held scroll key covers in a second. */
export const STEER_SPEED = 0.8;
/** The way a key press adds at once, in tiles, so that a short tap still moves the view. */
const TAP = 0.5;
/** The time in which the view covers about two thirds of the way left, in seconds. */
const EASE = 0.07;
/** A frame that took longer counts as this long, in seconds: the view does not leap after a pause. */
const LONGEST_FRAME = 0.1;

/** A way across the screen (right, down) as a way across the map (east, south), under a camera turned by `heading`. */
export function screenToMap(right: number, down: number, heading: number): { x: number; y: number } {
  const [s, c] = [Math.sin(heading), Math.cos(heading)];
  return { x: right * c + down * s, y: down * c - right * s };
}

/** Moves the view without steps: the way still to go, in tiles, is covered a little in every frame. */
export class Glide {
  private x = 0;
  private y = 0;
  private dirX = 0;
  private dirY = 0;

  get moving(): boolean {
    return this.x !== 0 || this.y !== 0 || this.steering;
  }

  private get steering(): boolean {
    return this.dirX !== 0 || this.dirY !== 0;
  }

  /** The direction of the held scroll keys on the screen, each part -1, 0 or 1; both 0 when none is held. */
  steer(dx: number, dy: number, heading = 0): void {
    const length = Math.hypot(dx, dy) || 1;
    const fresh = !this.steering;
    this.dirX = dx / length;
    this.dirY = dy / length;
    if (!fresh) return;
    const way = screenToMap(this.dirX, this.dirY, heading);
    this.x += way.x * TAP;
    this.y += way.y * TAP;
  }

  /** Goes this far from where the view is now, in place of the way still to go. */
  go(dx: number, dy: number): void {
    this.x = dx;
    this.y = dy;
  }

  /** Drops the way still to go; held keys go on. */
  stop(): void {
    this.go(0, 0);
  }

  /** The movement of a frame of `seconds`; held keys add `speed` tiles a second, the way the camera is turned now. */
  step(seconds: number, speed: number, heading = 0): { dx: number; dy: number } {
    const dt = Math.min(LONGEST_FRAME, Math.max(0, seconds));
    const way = screenToMap(this.dirX, this.dirY, heading);
    this.x += way.x * speed * dt;
    this.y += way.y * speed * dt;
    const last = !this.steering && Math.hypot(this.x, this.y) < 0.01;
    const share = last ? 1 : 1 - Math.exp(-dt / EASE);
    const out = { dx: this.x * share, dy: this.y * share };
    this.x = last ? 0 : this.x - out.dx;
    this.y = last ? 0 : this.y - out.dy;
    return out;
  }
}
