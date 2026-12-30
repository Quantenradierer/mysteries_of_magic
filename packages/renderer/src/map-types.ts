// Pure map types and constants shared with the 3D map renderer and client-web.
import type { TileRef } from "client-sdk";
import type { SkinManifest } from "skins-placeholder";
import type { MapStats } from "./map-tiles";
import type { MapFeature, MapPiece } from "./sprites";
import type { PlaneName } from "./terrain-art";
import { MAX_ZOOM, MIN_ZOOM } from "./view-control";

export type { MapStats };
export { MIN_ZOOM, MAX_ZOOM };

/** What the last frames cost: textures kept, chunks drawn by the last render, sprites in use (T-117a). */
export interface RenderStats {
  textures: number;
  textureBudget: number;
  chunksInView: number;
  lastDrawn: number;
  drawn: number;
  sprites: number;
}

/** The skin key of a unit's figure. Units carry no kind until unit content arrives. */
export const UNIT_KEY = "unit/spearman/figure";
/** The skin key of a city's figure. */
export const CITY_KEY = "city/town/figure";

/** What the seat sees: the terrain of each explored tile, the visible tiles and the pieces. */
export interface MapModel {
  width: number;
  height: number;
  terrain: ReadonlyMap<number, number>;
  visible: readonly number[];
  units: readonly MapPiece[];
  cities: readonly MapPiece[];
  /** The road, river, and town bits of the tiles the seat knows (`WAY_ROAD`, `WAY_ENCHANTED_ROAD`, `WAY_RIVER`, `WAY_TOWN`), drawn joined up. */
  ways?: ReadonlyMap<number, number>;
  /** Nodes, towers, lairs, ruins, corruption and minerals the seat knows (T-830). */
  features?: readonly MapFeature[];
  /** The `show_node_owners` setting: node features show their owner's banner only when true. */
  showNodeOwners?: boolean;
  /** The plane being shown; it picks the terrain art. Default solarius. */
  planeName?: PlaneName;
  /** Current 1-based game turn, used to advance the sun's day-night cycle. */
  turn?: number;
  /** Optional tile-by-tile routes for units that just moved, keyed by unit ID. */
  walkPaths?: ReadonlyMap<number, readonly TileRef[]>;
}

export interface MapOptions {
  tilesX: number;
  tilesY: number;
  skin: SkinManifest;
  /** Where the skin's files are served: skin path to URL. */
  urls: Readonly<Record<string, string>>;
  /** When true, watch the host size and fill it whenever `--map-fit: 1` is active (T-874). */
  fitHost?: boolean;
}
