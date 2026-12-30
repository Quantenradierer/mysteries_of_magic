// The placeholder skin's files, served by Vite and keyed by their path inside the skin.
// Panels show WebP pictures of 3D models (docs/art/pictures-3d.md) and UI SVG icons.
const skinFiles = import.meta.glob("../../skins/placeholder/ui/**/*.svg", { eager: true, query: "?url", import: "default" });
const pictures = import.meta.glob("../../skins/placeholder/**/*.webp", { eager: true, query: "?url&no-inline", import: "default" });

export const skinUrls: Record<string, string> = Object.fromEntries(
  Object.entries({ ...skinFiles, ...pictures }).map(([path, url]) => [path.replace(/^.*\/skins\/placeholder\//, ""), url as string]),
);

// The React UI asks for skin images by key (`spell/fireball/icon`); answer from the same files.
import { assetFor, placeholder } from "skins-placeholder";
import { setSkinResolver } from "ui";
setSkinResolver((key) => {
  const file = assetFor(placeholder, key);
  return file === undefined ? undefined : skinUrls[file];
});
