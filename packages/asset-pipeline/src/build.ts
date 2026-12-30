// `assets build <skin>`: render everything into packages/skins/<skin>/build/ (gitignored).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { encodePng } from "./png.ts";
import { loadSkin, type Skin } from "./skin.ts";
import { renderFeatures, renderTiles, type Sprite } from "./sprites.ts";
import { composeEdges, composeRivers, composeRoads } from "./compose.ts";
import { frameTableJson, packAtlases } from "./atlas.ts";
import { checkerSheets, terrainSheets } from "./sheets.ts";

/** All sprites of a skin. Grows with compose (edges, rivers) in later tickets. */
export function renderAll(skin: Skin): Sprite[] {
  return [...renderTiles(skin), ...composeEdges(skin), ...composeRivers(skin), ...composeRoads(skin), ...renderFeatures(skin)];
}

export function writeFile(path: string, data: Uint8Array | string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
}

export interface BuildResult {
  dir: string;
  sprites: Sprite[];
  files: number;
}

export async function build(name: string, root?: string): Promise<BuildResult> {
  const skin = await loadSkin(name, root);
  const out = join(skin.dir, "build");
  rmSync(out, { recursive: true, force: true });
  const sprites = renderAll(skin);
  let files = 0;
  for (const s of sprites) {
    writeFile(join(out, "sprites", s.plane, `${s.key}@${s.scale}.png`), encodePng(s.image));
    files++;
  }
  for (const [name, image] of [...terrainSheets(sprites), ...checkerSheets(sprites)]) {
    writeFile(join(out, "sheets", `${name}.png`), encodePng(image));
    files++;
  }
  for (const a of packAtlases(sprites)) {
    writeFile(join(out, `atlas-${a.plane}@${a.scale}.png`), encodePng(a.image));
    writeFile(join(out, `atlas-${a.plane}@${a.scale}.json`), frameTableJson(a));
    files += 2;
  }
  return { dir: out, sprites, files };
}
