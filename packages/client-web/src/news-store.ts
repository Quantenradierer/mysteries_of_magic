// The news beside a save (B-11): a save holds the game, not what the player was told, so the page
// keeps the last lists by the game's hash. A loaded game finds its news again; one saved elsewhere
// starts with none. Storage that fails or is full costs only the old news.
import type { StoredNews } from "ui";

const STORE_KEY_TOKENS = ["mysteries.news"] as const;
/** How many games' news are kept: every slot, the Continue slot and a few autosaves. */
const KEPT = 24;

type Row = [hash: string, news: StoredNews];

function read(storage: Storage): Row[] {
  try {
    const rows: unknown = JSON.parse(storage.getItem(STORE_KEY_TOKENS[0]) ?? "[]");
    return Array.isArray(rows) ? (rows as Row[]).filter((r) => Array.isArray(r) && Array.isArray(r[1]?.entries)) : [];
  } catch {
    return [];
  }
}

export function storeNews(hash: string, news: StoredNews, storage: Storage = localStorage): void {
  const rows = read(storage).filter(([h]) => h !== hash);
  rows.unshift([hash, news]);
  try {
    storage.setItem(STORE_KEY_TOKENS[0], JSON.stringify(rows.slice(0, KEPT)));
  } catch {
    // No room, or no storage: the game itself is saved.
  }
}

export function newsOf(hash: string, storage: Storage = localStorage): StoredNews | undefined {
  return read(storage).find(([h]) => h === hash)?.[1];
}
