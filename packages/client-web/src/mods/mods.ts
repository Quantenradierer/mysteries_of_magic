// Imported data mods (T-122a, T-122a1, LP-02): the store of imported zips, their validation by the
// Rust loader (the `wasm-mods` module, through a `ModChecker`) and the merged content of the mods a
// game enables. No rules here: the loader decides what is valid, what conflicts and what the rows are.
import { encode } from "@msgpack/msgpack";
import type { RecordBackend, WireInstalledMod } from "client-sdk";
import type { ContentRow } from "../new-game-lists";
import tokens from "./tokens.json";
import { IMPORT_FAILED, readModZip, ZipError, type ImportFailure, type ModFiles } from "./zip";

/** Where the list of imported mods lives in the record backend. */
export const MODS_KEY: string = tokens.storeKey;

/** A mod as stored: its zip as imported, and whether new games use it. */
export interface StoredMod {
  id: string;
  version: string;
  zip: Uint8Array;
  enabled: boolean;
}

/** One source of a check request: where it came from and its files. */
export interface CheckSource {
  label: string;
  files: ModFiles;
}

/** Runs one check: a MessagePack request in, the report as JSON text out (the `wasm-mods` module). */
export type ModChecker = (request: Uint8Array) => Promise<string>;

export interface ModErrorInfo {
  mod: string;
  file: string;
  path: string;
  message: string;
}

export interface ConflictInfo {
  record: string;
  path: string;
  mods: string[];
  winner: string;
}

export interface LoadedModInfo {
  id: string;
  version: string;
  tier: string;
  affectsSim: boolean;
  contentHash: string;
  dependsOn: string[];
  removable: boolean;
}

export interface LockInfo {
  engine: string;
  mods: { id: string; version: string; contentHash: string }[];
  hash: string;
}

/** What a check returns (`mysteries_wasm::mods::Report`). */
export interface ModReport {
  ok: boolean;
  error?: ModErrorInfo;
  mods: LoadedModInfo[];
  conflicts: ConflictInfo[];
  lock?: LockInfo;
  rows: ContentRow[];
}

/** An imported mod with the result of validating it on top of the base content. */
export interface ModEntry extends StoredMod {
  /** Validation of this mod with the base content and the imported mods it depends on. */
  report: ModReport;
}

/** Why an import was refused: `key` is the catalogue key of the reason. */
export class ModImportError extends Error {
  constructor(readonly key: ImportFailure) {
    super(key);
  }
}

/** Builds the MessagePack request for a set of sources. */
export function checkRequest(sources: CheckSource[]): Uint8Array {
  return encode({ sources: sources.map((s) => ({ label: s.label, files: Object.fromEntries(s.files) })) });
}

interface Manifest {
  id: string;
  version: string;
  dependsOn?: Record<string, string>;
}

function manifestOf(files: ModFiles): Manifest {
  const bytes = files.get(tokens.manifest);
  if (!bytes) throw new ModImportError(IMPORT_FAILED.noManifest);
  try {
    const m = JSON.parse(new TextDecoder().decode(bytes)) as Manifest;
    if (typeof m.id !== "string" || m.id === "" || typeof m.version !== "string") throw new Error();
    return m;
  } catch {
    throw new ModImportError(IMPORT_FAILED.badManifest);
  }
}

/** The imported mods, their validation and the merged content of the enabled ones. */
export class ModsController {
  private files = new Map<string, ModFiles>();

  constructor(
    private readonly backend: RecordBackend,
    private readonly checker: ModChecker,
    /** The base content the mods patch (Core), loaded on first use. */
    private readonly base: () => Promise<CheckSource>,
  ) {}

  private async stored(): Promise<StoredMod[]> {
    const raw = await this.backend.get(MODS_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.filter((m): m is StoredMod => typeof m === "object" && m !== null && typeof (m as StoredMod).id === "string" && (m as StoredMod).zip instanceof Uint8Array);
  }

  private async write(list: StoredMod[]): Promise<void> {
    await this.backend.put(MODS_KEY, list);
  }

  private async filesOf(mod: StoredMod): Promise<ModFiles> {
    let files = this.files.get(mod.id);
    if (!files) {
      files = await readModZip(mod.zip);
      this.files.set(mod.id, files);
    }
    return files;
  }

  /** Runs the loader on the base content and the given mods. */
  private async run(mods: StoredMod[]): Promise<ModReport> {
    const sources: CheckSource[] = [await this.base()];
    for (const mod of mods) sources.push({ label: mod.id, files: await this.filesOf(mod) });
    return JSON.parse(await this.checker(checkRequest(sources))) as ModReport;
  }

  /** Imports a mod's zip; a mod with the same ID is replaced. Returns the entry with its validation. */
  async import(zip: Uint8Array): Promise<ModEntry> {
    let files: ModFiles;
    try {
      files = await readModZip(zip);
    } catch (e) {
      if (e instanceof ZipError) throw new ModImportError(e.key);
      throw e;
    }
    const manifest = manifestOf(files);
    const mod: StoredMod = { id: manifest.id, version: manifest.version, zip, enabled: false };
    const others = (await this.stored()).filter((m) => m.id !== mod.id);
    this.files.set(mod.id, files);
    await this.write([...others, mod].sort((a, b) => (a.id < b.id ? -1 : 1)));
    const entry = (await this.list()).find((e) => e.id === mod.id);
    if (!entry) throw new ModImportError(IMPORT_FAILED.badManifest);
    return entry;
  }

  /** The imported mods by ID, each validated on top of the base content and the mods it depends on. */
  async list(): Promise<ModEntry[]> {
    const mods = await this.stored();
    const byId = new Map(mods.map((m) => [m.id, m]));
    const entries: ModEntry[] = [];
    for (const mod of mods) {
      const closure = new Map<string, StoredMod>();
      const visit = async (m: StoredMod): Promise<void> => {
        if (closure.has(m.id)) return;
        closure.set(m.id, m);
        const manifest = manifestOf(await this.filesOf(m));
        for (const dep of Object.keys(manifest.dependsOn ?? {})) {
          const found = byId.get(dep);
          if (found) await visit(found);
        }
      };
      await visit(mod);
      entries.push({ ...mod, report: await this.run([...closure.values()]) });
    }
    return entries;
  }

  async remove(id: string): Promise<void> {
    await this.write((await this.stored()).filter((m) => m.id !== id));
    this.files.delete(id);
  }

  async setEnabled(id: string, enabled: boolean): Promise<void> {
    await this.write((await this.stored()).map((m) => (m.id === id ? { ...m, enabled } : m)));
  }

  /**
   * The patch conflicts between the imported mods that validate: every mod loaded together on top
   * of the base content. `error` is set when the combination does not load.
   */
  async conflicts(entries?: ModEntry[]): Promise<{ conflicts: ConflictInfo[]; error?: ModErrorInfo }> {
    const valid = (entries ?? (await this.list())).filter((e) => e.report.ok);
    if (valid.length < 2) return { conflicts: [] };
    const report = await this.run(valid);
    return { conflicts: report.conflicts, error: report.error };
  }

  /**
   * The merged content of the enabled mods on top of the base, with the lock the game runs under.
   * `null` when no mod is enabled: the page then uses the base content as it is.
   */
  async active(): Promise<ModReport | null> {
    const enabled = (await this.stored()).filter((m) => m.enabled);
    if (enabled.length === 0) return null;
    return this.run(enabled);
  }

  /** The zip of an imported mod, for uploading to a server (T-122). */
  async zipOf(id: string): Promise<Uint8Array | undefined> {
    return (await this.stored()).find((m) => m.id === id)?.zip;
  }

  /** The installed mods (id + data_version) for `loadWithMods` (T-832a). */
  async installedMods(): Promise<WireInstalledMod[]> {
    const mods = await this.stored();
    return mods.map((m) => ({ id: m.id, data_version: 1 }));
  }

  /** The removed mod IDs for `loadWithMods` (T-832a). Currently empty; future: track removals. */
  async removedMods(): Promise<string[]> {
    // TODO: track removed mods when the removal flow is implemented.
    return [];
  }
}
