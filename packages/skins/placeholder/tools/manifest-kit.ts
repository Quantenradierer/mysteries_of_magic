// Idempotently adds skin keys to manifest.json without reformatting the rest of the file.
import { readFileSync, writeFileSync } from "node:fs";

const path = new URL("../manifest.json", import.meta.url).pathname;

export function addEntries(entries: Record<string, string>): void {
  const lines = readFileSync(path, "utf8").split("\n");
  const have = new Set(lines.map((l) => /^\s*"([^"]+)":/.exec(l)?.[1]).filter(Boolean));
  const fresh = Object.entries(entries).filter(([k]) => !have.has(k));
  for (const [k, v] of Object.entries(entries)) {
    const i = lines.findIndex((l) => l.trimStart().startsWith(`"${k}":`));
    if (i >= 0) lines[i] = lines[i].replace(/:\s*"[^"]*"/, `: "${v}"`);
  }
  if (fresh.length) {
    const end = lines.findLastIndex((l) => l.trim() === "}") - 1; // closing of entries
    const last = lines.findLastIndex((l, i) => i <= end && l.trim() !== "");
    const closeIdx = lines.findLastIndex((l) => l === "  }");
    if (!lines[closeIdx - 1].endsWith(",")) lines[closeIdx - 1] += ",";
    lines.splice(closeIdx, 0, ...fresh.map(([k, v], i) => `    "${k}": "${v}"${i < fresh.length - 1 ? "," : ""}`));
    void last;
  }
  writeFileSync(path, lines.join("\n"));
}
