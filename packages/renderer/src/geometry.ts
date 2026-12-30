// Map geometry for the renderer: chunks of 16 × 16 tiles, east–west wrap, and which chunks a view
// touches (architecture §9, §14: chunked rendering). Pure functions, so the tests need no canvas.

/** Tiles per chunk side (architecture §14). */
export const CHUNK = 16;

/** Pixels per tile in the art (the 1x sprites; the 2x sprites are twice this). Zoom 1 draws a tile this big. */
export const TILE_PX = 48;

/** The zoom a map starts at: tiles 36 px on screen, so the 20 x 14 view is a 720 x 504 canvas. */
export const DEFAULT_ZOOM = 0.75;

export function chunkGrid(width: number, height: number): { chunksX: number; chunksY: number } {
  return { chunksX: Math.ceil(width / CHUNK), chunksY: Math.ceil(height / CHUNK) };
}

/** A tile column, wrapped into 0 … width − 1 (the map wraps east–west, WLD-02). */
export function wrapX(x: number, width: number): number {
  return ((x % width) + width) % width;
}

/**
 * Where a canvas of `width` x `height` pixels shows inside its CSS box. The page fits it with `object-fit: contain`, so
 * a box of another shape has empty bars at two sides. `scale` is canvas pixels per CSS pixel.
 */
export function contentBox(
  box: { left: number; top: number; width: number; height: number },
  width: number,
  height: number,
): { left: number; top: number; scale: number } {
  if (box.width <= 0 || box.height <= 0) return { left: box.left, top: box.top, scale: 1 };
  const scale = Math.max(width / box.width, height / box.height);
  return { left: box.left + (box.width - width / scale) / 2, top: box.top + (box.height - height / scale) / 2, scale };
}

export interface View {
  /** The first visible tile column and row, in unwrapped tile units. */
  originX: number;
  originY: number;
  tilesX: number;
  tilesY: number;
}

/**
 * One chunk drawn at a place in the view. `copy` is the map copy it belongs to (0 for the map
 * itself, 1 for the next copy east, and so on), and `left`/`top` are its unwrapped tile position.
 */
export interface ChunkPlacement {
  copy: number;
  cx: number;
  cy: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The chunks of every map copy that overlap `view`, in drawing order. */
export function chunksInView(view: View, width: number, height: number): ChunkPlacement[] {
  const { chunksX, chunksY } = chunkGrid(width, height);
  const right = view.originX + view.tilesX;
  const bottom = view.originY + view.tilesY;
  const placed: ChunkPlacement[] = [];
  for (let copy = Math.floor(view.originX / width); copy * width < right; copy++) {
    for (let cy = 0; cy < chunksY; cy++) {
      const top = cy * CHUNK;
      const h = Math.min(CHUNK, height - top);
      if (top >= bottom || top + h <= view.originY) continue;
      for (let cx = 0; cx < chunksX; cx++) {
        const left = copy * width + cx * CHUNK;
        const w = Math.min(CHUNK, width - cx * CHUNK);
        if (left >= right || left + w <= view.originX) continue;
        placed.push({ copy, cx, cy, left, top, width: w, height: h });
      }
    }
  }
  return placed;
}
