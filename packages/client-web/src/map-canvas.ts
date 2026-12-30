// Draws the map and the battle in 3D with three.js.
import { createBattle3D, createMap3D, type Battle3DRenderer, type BattleSkin, type Map3DRenderer, type MapOptions } from "renderer";

export type BattleCanvas = Battle3DRenderer;

/** Starts the 3D battlefield canvas in `host`. */
export async function createBattleCanvas(host: HTMLElement, _art?: BattleSkin): Promise<BattleCanvas> {
  return createBattle3D(host);
}

export type MapCanvas = Map3DRenderer;

/** Starts the 3D map canvas in `host`. */
export async function createMapCanvas(host: HTMLElement, options: MapOptions): Promise<MapCanvas> {
  return createMap3D(host, options);
}
