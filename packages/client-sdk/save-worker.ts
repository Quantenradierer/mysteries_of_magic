// Persistence Worker (architecture §12, T-054a; `serveSaves`, bootstrapped by client-web's save.worker.ts): `.myst` files in the origin private file system,
// written through synchronous access handles, and the save index in IndexedDB. Game rules never run
// here; the bytes come from the core as they are (architecture §1).
import { checkSlot, readSaveSummary, SaveError, slotFileName, type SaveEntry } from "./save-format";

export type StoreRequest =
  | { id: number; op: "write"; slot: number; bytes: Uint8Array }
  | { id: number; op: "read"; slot: number }
  | { id: number; op: "remove"; slot: number }
  | { id: number; op: "list" };

export type StoreReply =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; kind: string; slot?: number; detail: string };

/** Structural types for the sync access handle and the worker scope: the DOM lib (no webworker lib here) lacks both. */
interface SyncAccessHandle {
  read(buffer: Uint8Array, options?: { at: number }): number;
  write(buffer: Uint8Array, options?: { at: number }): number;
  truncate(size: number): void;
  getSize(): number;
  flush(): void;
  close(): void;
}

interface SyncFileHandle {
  createSyncAccessHandle(): Promise<SyncAccessHandle>;
}

interface StorePort {
  onmessage: ((ev: MessageEvent<StoreRequest>) => void) | null;
  postMessage(message: StoreReply, transfer?: Transferable[]): void;
}

const INDEX_DB = "mysteries-saves";
const INDEX_STORE = "index";

let dbPromise: Promise<IDBDatabase> | undefined;

function openIndex(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(INDEX_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(INDEX_STORE, { keyPath: "slot" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function indexStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const db = await openIndex();
  return db.transaction(INDEX_STORE, mode).objectStore(INDEX_STORE);
}

async function savesFolder(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle("saves", { create: true });
}

/** Writes the whole file: write from offset 0, cut to the length, flush. A short write is an error. */
async function writeFile(slot: number, bytes: Uint8Array): Promise<void> {
  const folder = await savesFolder();
  const handle = await folder.getFileHandle(slotFileName(slot), { create: true });
  const access = await (handle as unknown as SyncFileHandle).createSyncAccessHandle();
  try {
    const written = access.write(bytes, { at: 0 });
    if (written !== bytes.length) throw new SaveError({ kind: "short-write", slot });
    access.truncate(bytes.length);
    access.flush();
  } finally {
    access.close();
  }
}

async function readFile(slot: number): Promise<Uint8Array | null> {
  const folder = await savesFolder();
  let handle: FileSystemFileHandle;
  try {
    handle = await folder.getFileHandle(slotFileName(slot));
  } catch {
    return null;
  }
  const access = await (handle as unknown as SyncFileHandle).createSyncAccessHandle();
  try {
    const bytes = new Uint8Array(access.getSize());
    access.read(bytes, { at: 0 });
    return bytes;
  } finally {
    access.close();
  }
}

async function removeFile(slot: number): Promise<void> {
  const folder = await savesFolder();
  try {
    await folder.removeEntry(slotFileName(slot));
  } catch {
    // No file in the slot: nothing to remove.
  }
}

async function write(slot: number, bytes: Uint8Array): Promise<SaveEntry> {
  checkSlot(slot);
  // Refuse anything that is not a save before the slot is touched.
  const summary = readSaveSummary(bytes);
  await writeFile(slot, bytes);
  const entry: SaveEntry = { slot, ...summary, size: bytes.length };
  await done((await indexStore("readwrite")).put(entry));
  return entry;
}

async function remove(slot: number): Promise<void> {
  checkSlot(slot);
  await removeFile(slot);
  await done((await indexStore("readwrite")).delete(slot));
}

async function list(): Promise<SaveEntry[]> {
  const rows = await done<SaveEntry[]>((await indexStore("readonly")).getAll());
  return rows.sort((a, b) => a.slot - b.slot);
}

async function run(req: StoreRequest): Promise<unknown> {
  switch (req.op) {
    case "write":
      return write(req.slot, req.bytes);
    case "read":
      return readFile(checkSlot(req.slot));
    case "remove":
      return remove(req.slot);
    case "list":
      return list();
  }
}

/** Serves the save store's requests on a port: the Worker's own scope, or a Worker a page made. */
export function serveSaves(port: Worker | StorePort = self as unknown as StorePort): void {
  port.onmessage = (ev: MessageEvent<StoreRequest>) => {
    const req = ev.data;
    run(req).then(
      (value) => {
        const transfer: Transferable[] = value instanceof Uint8Array ? [value.buffer] : [];
        port.postMessage({ id: req.id, ok: true, value } satisfies StoreReply, transfer);
      },
      (err: unknown) =>
        port.postMessage(
          err instanceof SaveError
            ? ({ id: req.id, ok: false, kind: err.kind, slot: err.slot, detail: String(err) } satisfies StoreReply)
            : ({ id: req.id, ok: false, kind: "store-failed", detail: String(err) } satisfies StoreReply),
        ),
    );
  };
}
