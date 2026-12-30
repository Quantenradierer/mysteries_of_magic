// Bundled mods shipped with the client, imported and enabled by default on first run.
import type { ModChoice } from "ui";
import type { ModsController } from "./mods";

const comFiles = import.meta.glob("../../../../mods/core-rebalance/{mod.json,patches/*.json}", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;
const fishingFiles = import.meta.glob("../../../../mods/fishing/{mod.json,content/*.json,patches/*.json}", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;

interface BuiltinMod {
  id: string;
  label: string;
  root: string;
  files: Record<string, () => Promise<string>>;
}

const BUILTIN_MODS: BuiltinMod[] = [
  { id: "core-rebalance", label: "Core Rebalance", root: "../../../../mods/core-rebalance/", files: comFiles },
  { id: "fishing", label: "Fishing (Water +0.5 food & Fishermen's Guild)", root: "../../../../mods/fishing/", files: fishingFiles },
];

const MOD_LABELS: Record<string, string> = Object.fromEntries(BUILTIN_MODS.map((m) => [m.id, m.label]));

const CRC = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function storeZip(files: Record<string, string>): Uint8Array {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = encoder.encode(content);
    const nameBytes = encoder.encode(name);
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc32(raw), true);
    lv.setUint32(18, raw.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    const entry = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(entry.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc32(raw), true);
    cv.setUint32(20, raw.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    entry.set(nameBytes, 46);
    parts.push(local, raw);
    central.push(entry);
    offset += local.length + raw.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, central.length, true);
  ev.setUint16(10, central.length, true);
  ev.setUint32(12, size, true);
  ev.setUint32(16, offset, true);
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

let seeded: Promise<void> | undefined;

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** Ensures bundled mods are imported (and kept up to date with the bundle) and enabled by default on first run. */
export function ensureBuiltinMods(controller: ModsController): Promise<void> {
  seeded ??= (async () => {
    const list = await controller.list();
    const builtinIds = new Set(BUILTIN_MODS.map((m) => m.id));
    for (const m of list) {
      if (!builtinIds.has(m.id)) await controller.remove(m.id);
    }
    for (const mod of BUILTIN_MODS) {
      const paths = Object.keys(mod.files).sort();
      if (paths.length === 0) continue;
      const files: Record<string, string> = {};
      for (const path of paths) {
        files[path.slice(mod.root.length)] = await mod.files[path]!();
      }
      const zip = storeZip(files);
      const existing = list.find((m) => m.id === mod.id);
      if (!existing || !sameBytes(existing.zip, zip)) {
        await controller.import(zip);
        await controller.setEnabled(mod.id, existing ? existing.enabled : true);
      }
    }
  })();
  return seeded;
}

/** Lists installed mods as NewGame choices. */
export async function modChoices(controller: ModsController): Promise<ModChoice[]> {
  await ensureBuiltinMods(controller);
  return (await controller.list()).map((m) => ({
    id: m.id,
    label: MOD_LABELS[m.id] ?? m.id,
    enabled: m.enabled,
  }));
}
