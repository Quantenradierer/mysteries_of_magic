// Skin manifest: logical asset keys to placeholder files (architecture §11, Skins). Art is
// placeholder only; the key names are the contract the renderer uses.
import manifestJson from "./manifest.json" with { type: "json" };

export interface SkinManifest {
  name: string;
  entries: Record<string, string>;
}

export const placeholder: SkinManifest = manifestJson;

/** The file for a logical key, or undefined when the skin does not provide it. */
export function assetFor(skin: SkinManifest, key: string): string | undefined {
  return Object.hasOwn(skin.entries, key) ? skin.entries[key] : undefined;
}
