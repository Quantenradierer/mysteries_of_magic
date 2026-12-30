// The Core content rows for the tests: every record of `data/core-content/content/*.json`.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { ContentRow } from "../src/new-game-lists";

const dir = join(import.meta.dirname, "../../../data/core-content/content");

export function contentRows(): ContentRow[] {
  return readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .sort()
    .flatMap((n) => JSON.parse(readFileSync(join(dir, n), "utf8")) as ContentRow[]);
}
