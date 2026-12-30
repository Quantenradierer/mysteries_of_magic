// assets.lock.json: a SHA-256 per rendered sprite PNG (T-867).
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Problem } from "./checks.ts";
import { encodePng } from "./png.ts";
import type { Sprite } from "./sprites.ts";

export interface Lock {
  version: 1;
  sprites: Record<string, string>;
}

export const lockPath = (skinDir: string): string => join(skinDir, "assets.lock.json");

export function computeLock(sprites: Sprite[]): Lock {
  const entries = sprites.map((s) => [`${s.plane}/${s.key}@${s.scale}`, createHash("sha256").update(encodePng(s.image)).digest("hex")] as const);
  entries.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { version: 1, sprites: Object.fromEntries(entries) };
}

export const serializeLock = (lock: Lock): string => JSON.stringify(lock, null, 2) + "\n";

export function readLock(skinDir: string): Lock | undefined {
  const p = lockPath(skinDir);
  return existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as Lock) : undefined;
}

export function writeLock(skinDir: string, lock: Lock): void {
  writeFileSync(lockPath(skinDir), serializeLock(lock));
}

export function diffLock(recorded: Lock | undefined, actual: Lock): Problem[] {
  if (!recorded) return [{ check: "lock", where: "assets.lock.json", message: "missing; run `pnpm assets check <skin> --update`" }];
  const out: Problem[] = [];
  const keys = new Set([...Object.keys(recorded.sprites), ...Object.keys(actual.sprites)]);
  for (const k of [...keys].sort()) {
    const a = recorded.sprites[k];
    const b = actual.sprites[k];
    if (a === undefined) out.push({ check: "lock", where: k, message: "new sprite not in the lockfile" });
    else if (b === undefined) out.push({ check: "lock", where: k, message: "in the lockfile but no longer rendered" });
    else if (a !== b) out.push({ check: "lock", where: k, message: "pixels changed since the lockfile was recorded" });
  }
  return out;
}
