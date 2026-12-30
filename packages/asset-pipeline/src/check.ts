// `assets check <skin> [--update]` (T-867).
import { runChecks, type Problem } from "./checks.ts";
import { computeLock, diffLock, readLock, writeLock } from "./lock.ts";
import { renderAll } from "./build.ts";
import { loadSkin } from "./skin.ts";

export interface CheckResult {
  problems: Problem[];
  updated: boolean;
  sprites: number;
}

/** Quality checks always run. With `update`, the lockfile is re-recorded (only when the quality checks pass). */
export async function checkSkin(name: string, update = false, root?: string): Promise<CheckResult> {
  const skin = await loadSkin(name, root);
  const sprites = renderAll(skin);
  const problems = runChecks(sprites, skin.palette);
  const actual = computeLock(sprites);
  if (update) {
    if (problems.length === 0) writeLock(skin.dir, actual);
    return { problems, updated: problems.length === 0, sprites: sprites.length };
  }
  problems.push(...diffLock(readLock(skin.dir), actual));
  return { problems, updated: false, sprites: sprites.length };
}
