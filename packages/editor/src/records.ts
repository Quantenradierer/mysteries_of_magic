// The records of a mod's content files (T-123a): each `content/*.json` is a JSON array of records.
// The editor lists them, edits one and writes its file back; nothing else of the file changes.
// `parseFile` and `encoder` are module-local here: every record helper in this file uses them.

export interface RecordRef {
  file: string;
  index: number;
  id: string;
  kind: string;
}

type Files = Map<string, Uint8Array>;

const decoder = new TextDecoder();
const encoder = new TextEncoder();

function parseFile(files: Files, file: string): unknown[] | undefined {
  const bytes = files.get(file);
  if (!bytes) return undefined;
  try {
    const value: unknown = JSON.parse(decoder.decode(bytes));
    return Array.isArray(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Every record of the mod's content files, in file then array order. */
export function recordsOf(files: Files): RecordRef[] {
  const out: RecordRef[] = [];
  for (const file of [...files.keys()].filter((f) => f.startsWith("content/") && f.endsWith(".json")).sort()) {
    (parseFile(files, file) ?? []).forEach((row, index) => {
      if (typeof row !== "object" || row === null) return;
      const { id, kind } = row as { id?: unknown; kind?: unknown };
      if (typeof id === "string" && typeof kind === "string") out.push({ file, index, id, kind });
    });
  }
  return out;
}

/** The record at `ref`, as JSON. */
export function recordAt(files: Files, ref: RecordRef): Record<string, unknown> | undefined {
  const row = parseFile(files, ref.file)?.[ref.index];
  return typeof row === "object" && row !== null ? (row as Record<string, unknown>) : undefined;
}

/** A copy of `files` with the record at `ref` replaced. */
export function replaceRecord(files: Files, ref: RecordRef, record: Record<string, unknown>): Files {
  const rows = parseFile(files, ref.file);
  if (!rows) return files;
  rows[ref.index] = record;
  const next = new Map(files);
  next.set(ref.file, encoder.encode(`${JSON.stringify(rows, null, 2)}\n`));
  return next;
}

/** A copy of `files` with the record at `ref` removed. */
export function deleteRecord(files: Files, ref: RecordRef): Files {
  const rows = parseFile(files, ref.file);
  if (!rows) return files;
  rows.splice(ref.index, 1);
  const next = new Map(files);
  next.set(ref.file, encoder.encode(`${JSON.stringify(rows, null, 2)}\n`));
  return next;
}

/** A copy of `files` with `record` appended to the array of `file` (created when absent). */
export function addRecord(files: Files, file: string, record: Record<string, unknown>): Files {
  const rows = parseFile(files, file) ?? [];
  rows.push(record);
  const next = new Map(files);
  next.set(file, encoder.encode(`${JSON.stringify(rows, null, 2)}\n`));
  return next;
}

/** A copy of `files` without `file`. */
export function removeFile(files: Files, file: string): Files {
  const next = new Map(files);
  next.delete(file);
  return next;
}

/** The record kinds the build publishes a JSON Schema for (`data/schemas/<version>/<kind>.json`). */
export const SUPPORTED_KINDS = ["unit", "spell", "building", "race", "terrain", "item"] as const;
export type SupportedKind = (typeof SUPPORTED_KINDS)[number];

/** The content file a kind's records live in. */
export function fileForKind(kind: string): string {
  return `content/${kind}s.json`;
}

/** Whether `kind` is one of the supported record kinds. */
export function isSupportedKind(kind: string): kind is SupportedKind {
  return (SUPPORTED_KINDS as readonly string[]).includes(kind);
}

/**
 * The content file name a new file must have to hold records: `content/<kind>s.json` for a
 * supported kind. Returns the kind when it fits, `undefined` otherwise.
 */
export function kindForFile(name: string): SupportedKind | undefined {
  const m = /^content\/([a-z]+)s\.json$/.exec(name);
  if (!m) return undefined;
  const kind = m[1]!;
  return isSupportedKind(kind) ? kind : undefined;
}

/** A loader error's path (`[0].combat.melee`) as the record index and the field path (`/combat/melee`). */
export function splitPath(path: string): { index: number | undefined; field: string } {
  const parts = path.split(/[.[\]/]+/).filter((p) => p !== "");
  const first = parts[0];
  if (first !== undefined && /^\d+$/.test(first)) {
    return { index: Number(first), field: parts.slice(1).map((p) => `/${p}`).join("") };
  }
  return { index: undefined, field: parts.map((p) => `/${p}`).join("") };
}
