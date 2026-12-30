// Loads `packages/client-web/src/wasm-view` synchronously in Node and wraps `ViewHandle` with
// typed `@msgpack/msgpack` decoding for one seat.
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { decode } from "@msgpack/msgpack";
import type { BattleView, LegalActs, MapPieces, PathPreview, SeatSummary } from "client-sdk";

interface RawViewHandle {
  apply(frame: Uint8Array | number[]): void;
  battleView(): Uint8Array;
  legalActs(seat: number): Uint8Array;
  mapPieces(): Uint8Array;
  pathPreview(unit: number, x: number, y: number): Uint8Array;
  pathPreviewTo?(unit: number, plane: number, x: number, y: number): Uint8Array;
  stackPathPreview(units: Uint32Array, x: number, y: number): Uint8Array;
  stackPathPreviewTo?(units: Uint32Array, plane: number, x: number, y: number): Uint8Array;
  seatSummary(seat: number): Uint8Array;
  free(): void;
}

interface RawViewModule {
  initSync(input: { module: BufferSource }): unknown;
  ViewHandle: {
    fromSnapshot(frame: Uint8Array | number[]): RawViewHandle;
  };
}

export const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const VIEW_JS = `${REPO_ROOT}packages/client-web/src/wasm-view/mysteries_wasm.js`;
const VIEW_WASM = `${REPO_ROOT}packages/client-web/src/wasm-view/mysteries_wasm_bg.wasm`;

let loaded: Promise<RawViewModule> | undefined;

async function loadViewModule(): Promise<RawViewModule> {
  loaded ??= (async () => {
    if (!existsSync(VIEW_JS) || !existsSync(VIEW_WASM)) {
      throw new Error("wasm-view build missing: run `pnpm wasm:view` or `pnpm build` first");
    }
    const mod = (await import(pathToFileURL(VIEW_JS).href)) as RawViewModule;
    mod.initSync({ module: readFileSync(VIEW_WASM) });
    return mod;
  })();
  return loaded;
}

const decodeMsg = <T>(bytes: Uint8Array): T => decode(bytes) as T;

export class ViewClient {
  private constructor(
    private readonly seat: number,
    private handle: RawViewHandle | null,
  ) {}

  static async fromSnapshot(seat: number, frame: Uint8Array): Promise<ViewClient> {
    const mod = await loadViewModule();
    return new ViewClient(seat, mod.ViewHandle.fromSnapshot(frame));
  }

  private raw(): RawViewHandle {
    if (!this.handle) throw new Error(`seat ${this.seat} view is closed`);
    return this.handle;
  }

  apply(frame: Uint8Array): void {
    this.raw().apply(frame);
  }

  seatSummary(): SeatSummary {
    return decodeMsg<SeatSummary>(this.raw().seatSummary(this.seat));
  }

  mapPieces(): MapPieces {
    return decodeMsg<MapPieces>(this.raw().mapPieces());
  }

  pathPreview(unit: number, x: number, y: number): PathPreview | null {
    return decodeMsg<PathPreview | null>(this.raw().pathPreview(unit, x, y));
  }

  pathPreviewTo(unit: number, plane: number, x: number, y: number): PathPreview | null {
    const raw = this.raw();
    if (typeof raw.pathPreviewTo === "function") {
      return decodeMsg<PathPreview | null>(raw.pathPreviewTo(unit, plane, x, y));
    }
    return this.pathPreview(unit, x, y);
  }

  stackPathPreview(units: number[], x: number, y: number): PathPreview | null {
    return decodeMsg<PathPreview | null>(
      this.raw().stackPathPreview(Uint32Array.from(units), x, y),
    );
  }

  stackPathPreviewTo(units: number[], plane: number, x: number, y: number): PathPreview | null {
    const raw = this.raw();
    if (typeof raw.stackPathPreviewTo === "function") {
      return decodeMsg<PathPreview | null>(
        raw.stackPathPreviewTo(Uint32Array.from(units), plane, x, y),
      );
    }
    return this.stackPathPreview(units, x, y);
  }

  battleView(): BattleView | null {
    return decodeMsg<BattleView | null>(this.raw().battleView());
  }

  legalActs(): LegalActs {
    return decodeMsg<LegalActs>(this.raw().legalActs(this.seat));
  }

  free(): void {
    if (this.handle) {
      this.handle.free();
      this.handle = null;
    }
  }
}
