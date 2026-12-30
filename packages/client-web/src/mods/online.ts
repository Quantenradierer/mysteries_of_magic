// Joining an online game with mods (T-122, LP-02): read the game's lock, fetch the bundles the
// player lacks by content hash, check each is byte-identical (the loader's hash of its files must be
// the hash the lock names), and hand back the lock hash to join with. A mod that cannot be had (the
// bundle is gone, or its hash is not the lock's) is a warning the player may continue past (design,
// owner decision 2026-12-06); the join is never refused.
import { fetchBundle, fetchLock } from "client-sdk";
import type { ModEntry, ModsController } from "./mods";

/** A mod the game's lock names that this client could not get. */
export interface MissingLockedMod {
  id: string;
  version: string;
}

/** Shows the warning for the missing mods and resolves when the player presses Continue. */
export type WarnMissing = (missing: MissingLockedMod[]) => Promise<void>;

function hashOf(entry: ModEntry): string | undefined {
  return entry.report.mods.find((m) => m.id === entry.id)?.contentHash;
}

/**
 * Makes sure every mod the game's lock names is imported, fetching the missing ones, and returns the
 * lock hash to join with. A fetched mod is not enabled for new games. A mod that cannot be fetched, or
 * whose bundle's hash is not the lock's (it is removed again), is reported to `warn`, which resolves
 * when the player continues; the join then goes ahead without the lock hash (`undefined`).
 */
export async function ensureBundles(
  mods: ModsController,
  serverUrl: string,
  game: number,
  fetcher: typeof fetch = fetch,
  warn?: WarnMissing,
): Promise<string | undefined> {
  const lock = await fetchLock(serverUrl, game, fetcher);
  if (lock.mods.length === 0) return lock.hash;
  const held = new Set((await mods.list()).map(hashOf));
  const missing: MissingLockedMod[] = [];
  for (const mod of lock.mods) {
    if (held.has(mod.content_hash)) continue;
    try {
      const entry = await mods.import(await fetchBundle(serverUrl, mod.content_hash, fetcher));
      if (entry.id === mod.id && hashOf(entry) === mod.content_hash) continue;
      await mods.remove(entry.id);
    } catch {
      // Not fetchable or not importable: the same warning.
    }
    missing.push({ id: mod.id, version: mod.version });
  }
  if (missing.length === 0) return lock.hash;
  await warn?.(missing);
  return undefined;
}
