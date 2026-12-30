// The base content the mods patch: Core, read as the files the loader reads (T-122a). The files
// load on first use, as separate chunks, so the page does not carry them until a mod is checked.
import type { CheckSource } from "./mods";
import tokens from "./tokens.json";

const files = import.meta.glob("../../../../data/core-content/{mod.json,content/*.json}", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;

/** The prefix of every glob key: the folder the content lives in. */
const ROOT: string = tokens.coreRoot;

export async function coreSource(): Promise<CheckSource> {
  const encoder = new TextEncoder();
  const out = new Map<string, Uint8Array>();
  for (const [path, load] of Object.entries(files)) out.set(path.slice(ROOT.length), encoder.encode(await load()));
  return { label: tokens.baseLabel, files: out };
}
