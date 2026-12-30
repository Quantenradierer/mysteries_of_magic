// Human-readable names for numeric terrain, mineral special, and node realm codes (T-901).
import { english } from "i18n";
import labels from "./terrain-labels.json";

export function terrainLabel(code: number): string {
  const key = labels.terrains[code];
  return key ? english.t(key) : english.t("ui/terrain/unknown");
}

export function specialLabel(code: number): string {
  const key = labels.specials[code];
  return key ? english.t(key) : english.t("ui/special/unknown");
}

export function realmLabel(code: number): string {
  const key = labels.realms[code];
  return key ? english.t(key) : english.t("ui/realm/unknown");
}
