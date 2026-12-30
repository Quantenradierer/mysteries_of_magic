// The core for the Node tests: the page's own `CoreClient` and client-sdk's `serveCore`,
// joined by a `MessageChannel` in place of the Worker, over the shipped game module
// (`src/wasm-session`, built by `pnpm wasm:session`). Only the Worker thread is missing.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MessageChannel, type MessagePort } from "node:worker_threads";
import { CoreClient, serveCore } from "client-sdk";
import { clampZoom, MapTiles } from "renderer";
import init, { GameHandle, HotseatHandle } from "../src/wasm-session/mysteries_wasm.js";
import type { BattleSurface } from "../src/battle";
import type { MapSurface, Surfaces } from "../src/map";

const ports: MessagePort[] = [];

export function nodeCore(): CoreClient {
  const { port1, port2 } = new MessageChannel();
  ports.push(port1, port2);
  serveCore(async () => {
    await init({ module_or_path: readFileSync(join(import.meta.dirname, "../src/wasm-session/mysteries_wasm_bg.wasm")) });
    return { GameHandle, HotseatHandle };
  }, port2 as never);
  const client = new CoreClient(port1 as unknown as Worker);
  port1.start();
  return client;
}

/** Closes every core's channel, so the test process can end. */
export function closeCores(): void {
  for (const port of ports.splice(0)) port.close();
}

/**
 * Stand-in canvases: the map keeps its tiles in the renderer's own `MapTiles` (the chunk redraws and
 * the fog the debug hook reports), and nothing is drawn. The battle field draws nothing.
 */
export const nodeSurfaces: Surfaces = {
  map: async (): Promise<MapSurface> => {
    const tiles = new MapTiles();
    let zoom = 1;
    return {
      update: (model) => void tiles.update(model),
      select: () => {},
      setPath: () => {},
      onPick: () => {},
      onHelp: () => {},
      scrollTo: () => {},
      fogAt: (x, y) => tiles.fogAt(x, y),
      stats: () => tiles.stats(),
      setZoom: (level) => {
        zoom = clampZoom(level);
      },
      zoomLevel: () => zoom,
    };
  },
  battle: async (): Promise<BattleSurface> => ({ update: () => {}, onPick: () => {} }),
};
