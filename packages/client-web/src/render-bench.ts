// The large-map pan and zoom benchmark (T-117a, architecture §14, NFR-04): a 240 × 160 plane drawn
// by the real `MapRenderer` on a canvas, panned across the whole map while the zoom swings between
// 0.5 and 1.5, then the second plane. The page's hook for e2e/render-bench.spec.ts. No game runs:
// the model is synthetic terrain with a few hundred pieces, so the numbers are the renderer's.
import { createMap3D, DEFAULT_ZOOM, type MapModel } from "renderer";
import { placeholder } from "skins-placeholder";
import tokens from "./ai-tokens.json";
import { skinUrls } from "./skin";

export interface RenderBenchOptions {
  width: number;
  height: number;
  frames: number;
  /** Draw the first view for every frame instead of panning: the rate the machine grants this canvas. */
  still?: boolean;
}

export interface RenderBenchReport {
  frames: number;
  /** Frames per second from the animation-frame timestamps. */
  fps: number;
  /** The 95th percentile of the time one frame's own work took (scroll, zoom, culling, drawing), in ms. */
  workP95Ms: number;
  workMaxMs: number;
  /** Texture memory: chunk textures kept at the end, and the cap. */
  textures: number;
  textureBudget: number;
  /** Chunk textures drawn over the whole run, and all the chunks of the two planes for comparison. */
  drawn: number;
  allChunks: number;
}

const TILES_X = 40;
const TILES_Y = 24;

function model(width: number, height: number, plane: number): MapModel {
  const terrain = new Map<number, number>();
  const visible: number[] = [];
  for (let i = 0; i < width * height; i++) {
    terrain.set(i, (i * 7 + plane * 3 + Math.floor(i / width)) % 5);
    if (i % 3 === 0) visible.push(i);
  }
  const piece = (id: number, x: number, y: number) => ({ id, x, y, plane, owner: 0 }) as never;
  const units = Array.from({ length: 400 }, (_, i) => piece(i + 1, (i * 37) % width, (i * 53) % height));
  const cities = Array.from({ length: 40 }, (_, i) => piece(1000 + i, (i * 61) % width, (i * 29) % height));
  return { width, height, terrain, visible, units, cities };
}

const nextFrame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));

export async function runRenderBench(opts: RenderBenchOptions): Promise<RenderBenchReport> {
  const host = document.createElement("div");
  host.style.cssText = tokens.benchHost;
  document.body.appendChild(host);
  const map = await createMap3D(host, { tilesX: TILES_X, tilesY: TILES_Y, skin: placeholder, urls: skinUrls });
  const planes = [model(opts.width, opts.height, 0), model(opts.width, opts.height, 1)];
  const work: number[] = [];
  let first = 0;
  let last = 0;
  let counted = 0;
  try {
    map.update(planes[0]);
    await nextFrame();
    for (let i = 0; i < opts.frames; i++) {
      const t = performance.now();
      if (i === Math.floor(opts.frames / 2)) map.update(planes[1]);
      const phase = opts.still ? 0 : (i % (opts.frames / 2)) / (opts.frames / 2);
      const x = Math.floor(phase * opts.width * 1.2) - 10;
      const y = Math.floor(Math.abs(Math.sin(phase * Math.PI * 3)) * (opts.height - 10));
      const zoom = DEFAULT_ZOOM * (1 + 0.5 * Math.sin(phase * Math.PI * 6));
      map.setView(x, y, zoom);
      work.push(performance.now() - t);
      const stamp = await nextFrame();
      if (counted === 0) first = stamp;
      last = stamp;
      counted += 1;
    }
    const sorted = [...work].sort((a, b) => a - b);
    const stats = map.renderStats();
    return {
      frames: counted,
      fps: counted > 1 ? ((counted - 1) * 1000) / (last - first) : 0,
      workP95Ms: sorted[Math.floor(sorted.length * 0.95)],
      workMaxMs: sorted[sorted.length - 1],
      textures: stats.textures,
      textureBudget: stats.textureBudget,
      drawn: stats.drawn,
      allChunks: 2 * Math.ceil(opts.width / 16) * Math.ceil(opts.height / 16),
    };
  } finally {
    map.destroy();
    host.remove();
  }
}
