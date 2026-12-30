// A small zip reader for imported mods (T-122a): stored and deflate entries, no zip64, no
// encryption. Deflate goes through the platform's `DecompressionStream`, so no library is shipped.
// The mod root is the zip root, or the single top-level folder that holds the manifest (the same
// rule as `mysteries-mod`'s reader).
import tokens from "./tokens.json";

/** A mod's files by path relative to its root. */
export type ModFiles = Map<string, Uint8Array>;

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const MANIFEST: string = tokens.manifest;

/** Why a file is refused as a mod zip: catalogue keys, so the page shows them as they are. */
export const IMPORT_FAILED = {
  notAZip: "ui/mods/import-failed/not-a-zip",
  unsupported: "ui/mods/import-failed/unsupported",
  unsafePath: "ui/mods/import-failed/unsafe-path",
  noManifest: "ui/mods/import-failed/no-manifest",
  badManifest: "ui/mods/import-failed/bad-manifest",
} as const;

export type ImportFailure = (typeof IMPORT_FAILED)[keyof typeof IMPORT_FAILED];

/** A zip that cannot be read; `key` is the catalogue key of the reason. */
export class ZipError extends Error {
  constructor(readonly key: ImportFailure, detail = "") {
    super(`${key}${detail ? `: ${detail}` : ""}`);
  }
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new DecompressionStream(tokens.inflate as CompressionFormat);
  const writer = stream.writable.getWriter();
  void writer.write(data as Uint8Array<ArrayBuffer>).then(() => writer.close());
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

/** Reads every file of a zip, by its path inside the zip. */
export async function readZipEntries(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let at = bytes.length - 22; at >= Math.max(0, bytes.length - 22 - 0xffff); at--) {
    if (view.getUint32(at, true) === EOCD) {
      eocd = at;
      break;
    }
  }
  if (eocd < 0) throw new ZipError(IMPORT_FAILED.notAZip);
  const count = view.getUint16(eocd + 10, true);
  let at = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const out = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== CENTRAL) throw new ZipError(IMPORT_FAILED.notAZip);
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLen = view.getUint16(at + 28, true);
    const extraLen = view.getUint16(at + 30, true);
    const commentLen = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLen)).replaceAll("\\", "/");
    at += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/")) continue;
    if (name.startsWith("/") || name.split("/").some((part) => part === "..")) throw new ZipError(IMPORT_FAILED.unsafePath, name);
    if (local + 30 > bytes.length || view.getUint32(local, true) !== LOCAL) throw new ZipError(IMPORT_FAILED.notAZip);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (method === 0) out.set(name, data.slice());
    else if (method === 8) out.set(name, await inflateRaw(data));
    else throw new ZipError(IMPORT_FAILED.unsupported, String(method));
  }
  return out;
}

/** Reads a mod's zip into its file map, applying the root rule. */
export async function readModZip(bytes: Uint8Array): Promise<ModFiles> {
  const entries = await readZipEntries(bytes);
  let prefix = "";
  if (!entries.has(MANIFEST)) {
    const folders = [...entries.keys()].filter((n) => n.endsWith(`/${MANIFEST}`) && n.split("/").length === 2).map((n) => n.slice(0, n.length - MANIFEST.length));
    if (folders.length !== 1) throw new ZipError(IMPORT_FAILED.noManifest);
    prefix = folders[0]!;
  }
  const files: ModFiles = new Map();
  for (const [name, data] of entries) if (name.startsWith(prefix)) files.set(name.slice(prefix.length), data);
  return files;
}
