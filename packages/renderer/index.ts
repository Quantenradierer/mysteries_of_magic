// The 3D map and battle renderer (three.js).
export { UNIT_KEY, CITY_KEY, MIN_ZOOM, MAX_ZOOM } from "./src/map-types";
export type { MapModel, MapOptions, MapStats, RenderStats } from "./src/map-types";
export type { Map3DRenderer } from "./src/map3d/map3d-renderer";
import type { MapOptions } from "./src/map-types";
import type { Map3DRenderer } from "./src/map3d/map3d-renderer";
/** Starts the 3D map. */
export async function createMap3D(host: HTMLElement, options: MapOptions): Promise<Map3DRenderer> {
  return (await import("./src/map3d/map3d-renderer")).Map3DRenderer.create(host, options);
}
export type { Battle3DRenderer } from "./src/battle3d/battle3d-renderer";
import type { Battle3DRenderer } from "./src/battle3d/battle3d-renderer";
/** Starts the 3D battlefield; three.js loads with the first call, as for the map. */
export async function createBattle3D(host: HTMLElement): Promise<Battle3DRenderer> {
  return (await import("./src/battle3d/battle3d-renderer")).Battle3DRenderer.create(host);
}
export { setModelDetail, type ModelDetail } from "./src/map3d/detail-choice";
export { ChunkCache, TEXTURE_BUDGET } from "./src/chunk-cache";
export { CHUNK, DEFAULT_ZOOM, TILE_PX, chunkGrid, chunksInView, wrapX } from "./src/geometry";
export type { ChunkPlacement, View } from "./src/geometry";
export { MapTiles } from "./src/map-tiles";
export type { TileModel } from "./src/map-tiles";
export { WAY_ENCHANTED_ROAD, WAY_RIVER, WAY_ROAD, WAY_TOWN } from "./src/way-art";
export { dirtyChunks, fogLevel, terrainOf, tileStates, UNEXPLORED } from "./src/tile-state";
export { FOG_NAMES, fogAlpha, terrainColour } from "./src/palette";
export { battleKeys, planChanges, sideColour } from "./src/battle-types";
export type { BattleActionHint, BattleCityOverlay, BattleSelection, BattleSkin, ChangeEffect } from "./src/battle-types";
export { CELL_PX, Hover, ISO_H, ISO_PAD, ISO_W, cellAt, cellCentre, cellDiamond, cityBlockCells, combatantAt, hoverKind, isoSize, neighbours, structurePlacements, wallCells } from "./src/battle-geometry";
export { AnimKind, AnimationScheduler } from "./src/battle-animation";
export type { AnimSettings } from "./src/battle-animation";
export { bannerCrest, formationOffsets } from "./src/battle-sprites";
export type { Cell, StructurePlacement } from "./src/battle-geometry";
export {
  CITY_TIERS,
  CREST_SHAPES,
  FEATURE_KINDS,
  TERRAIN_KINDS,
  UNIT_CATEGORIES,
  allFigureKeys,
  allTerrainKeys,
  cityKeyOf,
  crestShape,
  featureKeyOf,
  hexColour,
  stackBadge,
  stacks,
  terrainKeyOf,
  unitKeyOf,
  visibleFeatures,
} from "./src/sprites";
export type { CityTier, CrestShape, FeatureKind, MapFeature, MapPiece, TerrainKind, UnitCategory } from "./src/sprites";
export { DRAG_THRESHOLD_PX, DragTracker, clampZoom, panOrigin, pinchZoom, wheelZoom } from "./src/view-control";
export { TERRAIN_IDS, idAt, terrainId, tileFrames, tileHash, variantOf } from "./src/terrain-art";
export type { PlaneName } from "./src/terrain-art";
export { lettering, letteringPath } from "./src/start3d/letters";
export { isSoftware, WEBGL, webglKind } from "./src/start3d/probe";
export type { WebGLKind } from "./src/start3d/probe";
export type { Lettering } from "./src/start3d/letters";
export type { StartScene, StartSceneOptions, StartSceneStats } from "./src/start3d/start-scene";
import type { StartScene, StartSceneOptions } from "./src/start3d/start-scene";
/** Starts the scene behind the main menu (docs/ui-visual-guide.md §2); three.js loads with the first call, as for the map. */
export async function createStartScene(host: HTMLElement, options: StartSceneOptions, signal: AbortSignal): Promise<StartScene | undefined> {
  return (await import("./src/start3d/start-scene")).StartScene.create(host, options, signal);
}
