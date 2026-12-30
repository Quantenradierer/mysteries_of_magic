// Helpers for the mod tests (T-122a, T-122a1): a zip writer (stored entries), the sample mods as
// zips, the `wasm-mods` checker over Node, and an in-memory record backend.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { RecordBackend } from "client-sdk";
import init, { checkMods } from "../src/wasm-mods/mysteries_wasm.js";
import { coreSource } from "../src/mods/base-source";
import type { ModChecker } from "../src/mods/mods";
import { zipOf } from "./zip-writer";

const root = join(import.meta.dirname, "../../..");

function readFolder(dir: string, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) Object.assign(out, readFolder(path, `${prefix}${name}/`));
    else out[`${prefix}${name}`] = readFileSync(path, "utf8");
  }
  return out;
}

/** A sample mod of `mods/samples` as a zip, optionally with some files replaced. */
export function sampleZip(name: string, replace: Record<string, string> = {}, deflate = false): Uint8Array {
  return zipOf({ ...readFolder(join(root, "mods/samples", name)), ...replace }, deflate);
}

let ready: Promise<unknown> | undefined;

/** The `wasm-mods` checker over Node. */
export const nodeChecker: ModChecker = async (request) => {
  ready ??= init({ module_or_path: readFileSync(join(import.meta.dirname, "../src/wasm-mods/mysteries_wasm_bg.wasm")) });
  await ready;
  return checkMods(request);
};

export function memoryBackend(): RecordBackend {
  const map = new Map<string, unknown>();
  return {
    get: async (key) => map.get(key),
    put: async (key, value) => void map.set(key, value),
  };
}

export { coreSource, zipOf };
