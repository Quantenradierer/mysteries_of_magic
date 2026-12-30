// The map's tile bookkeeping without PixiJS: the tile states of the last update, the
// chunks each update makes dirty, the redraw counts and the fog of a tile. `MapRenderer` draws the
// dirty chunks it reports; the client's Node tests use it in place of the canvas.
import { FOG_NAMES } from "./palette";
import { wayStates } from "./way-art";
import { dirtyChunks, fogLevel, terrainOf, tileStates, UNEXPLORED } from "./tile-state";

/** What decides the tiles: the terrain of each explored tile and the visible tiles. */
export interface TileModel {
  width: number;
  height: number;
  terrain: ReadonlyMap<number, number>;
  visible: readonly number[];
  /** The road and river bits of the tiles that have any (`way-art.ts`). */
  ways?: ReadonlyMap<number, number>;
}

/** Redraw counts for the debug hook: the total, and the chunks redrawn by the last update. */
export interface MapStats {
  redraws: number;
  lastRedrawn: string[];
}

export class MapTiles {
  private states_: Float64Array | undefined;
  private ways_: Float64Array | undefined;
  private width = 0;
  private readonly stats_: MapStats = { redraws: 0, lastRedrawn: [] };

  /** Takes the new tiles and returns the keys of the chunks whose tiles changed ("cx,cy"). */
  update(model: TileModel): string[] {
    const next = tileStates(model.width, model.height, model.terrain, model.visible);
    const ways = wayStates(model.width, model.height, model.ways);
    const tiles = dirtyChunks(this.states_, next, model.width, model.height);
    const changed = new Set([...tiles, ...dirtyChunks(this.ways_, ways, model.width, model.height)]);
    const dirty = changed.size === tiles.length ? tiles : [...changed];
    this.states_ = next;
    this.ways_ = ways;
    this.width = model.width;
    this.stats_.redraws += dirty.length;
    this.stats_.lastRedrawn = dirty;
    return dirty;
  }

  /** The tile states of the last update, or undefined before the first. */
  states(): Float64Array | undefined {
    return this.states_;
  }

  /** The road and river states of the last update (`wayStates`). */
  ways(): Float64Array | undefined {
    return this.ways_;
  }

  /** The fog level of a tile, by name: what the debug hook and the tests read. */
  fogAt(x: number, y: number): (typeof FOG_NAMES)[number] {
    if (!this.states_) throw new Error("the map has no model yet");
    return FOG_NAMES[fogLevel(this.states_[y * this.width + x])];
  }

  /** The terrain value of a tile the seat knows, or undefined. */
  terrainAt(x: number, y: number): number | undefined {
    if (!this.states_) return undefined;
    const state = this.states_[y * this.width + x];
    return state === UNEXPLORED ? undefined : terrainOf(state);
  }

  stats(): MapStats {
    return { redraws: this.stats_.redraws, lastRedrawn: [...this.stats_.lastRedrawn] };
  }
}
