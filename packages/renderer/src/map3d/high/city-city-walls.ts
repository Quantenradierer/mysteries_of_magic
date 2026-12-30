// High-detail walled city (docs/art/high-detail.md): octagonal fortified curtain wall with 10-sided corbelled towers
// and arched gatehouse enclosing the high-detail cathedral, city watchtowers, and half-timbered houses.
import type { ModelGeometry } from "../kit";
import { cityModel } from "../places";
import { shade, still } from "../places/parts";
import { buildHighCity, wallsHi } from "./cities-shared";

export const limit = 8000;
export const low = (banner: number): ModelGeometry => cityModel("city", banner, true);
export const high = (banner: number): ModelGeometry =>
  still((k) => {
    const r = 0.47;
    const roof = shade(banner, 0.95);
    const scale = Math.min(1, (r - 0.035) / 0.48);
    k.group({ s: scale }, () => buildHighCity(k, banner, roof, true));
    wallsHi(k, r, roof, banner);
  });
