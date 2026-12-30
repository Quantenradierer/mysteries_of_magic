// High-detail city (docs/art/high-detail.md): dense medieval town under a stepped-terrace cathedral with flying
// buttresses, rose window tracery, ribbed golden dome, watchtowers, avenue lanterns, and half-timbered houses.
import type { ModelGeometry } from "../kit";
import { cityModel } from "../places";
import { shade, still } from "../places/parts";
import { buildHighCity } from "./cities-shared";

export const limit = 8000;
export const low = (banner: number): ModelGeometry => cityModel("city", banner);
export const high = (banner: number): ModelGeometry => still((k) => buildHighCity(k, banner, shade(banner, 0.95), false));
