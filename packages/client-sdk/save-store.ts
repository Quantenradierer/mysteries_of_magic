// Main-thread side of the save store (architecture §12, T-054a): talks to the persistence Worker
// (`serveSaves`, `save-worker.ts`) with `postMessage`, and exports and imports `.myst` files. The save list and the Continue slot
// are the UI's business (T-054b).
import { SaveError, type SaveEntry } from "./save-format";
import type { StoreReply, StoreRequest } from "./save-worker";

// Distributive Omit over the request union: the id is added here.
type Body = StoreRequest extends infer R ? (R extends { id: number } ? Omit<R, "id"> : never) : never;

export class SaveStore {
  private nextId = 1;
  private readonly pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  constructor(private readonly worker: Worker) {
    worker.onmessage = (ev: MessageEvent<StoreReply>) => {
      const reply = ev.data;
      const waiting = this.pending.get(reply.id);
      if (!waiting) return;
      this.pending.delete(reply.id);
      if (reply.ok) waiting.resolve(reply.value);
      else waiting.reject(new SaveError({ kind: reply.kind, slot: reply.slot }));
    };
  }

  private call<T>(body: Body, transfer: Transferable[] = []): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.worker.postMessage({ ...body, id }, transfer);
    });
  }

  /**
   * Asks the browser for persistent storage, so it does not evict saves under pressure; true when
   * granted. Runs on the page: Chromium's Workers have no `StorageManager.persist`. Firefox may
   * leave the request pending until the user answers, so callers do not await it on the save path.
   */
  async persist(): Promise<boolean> {
    return navigator.storage?.persist ? navigator.storage.persist() : false;
  }

  /** Stores the bytes in a slot (1–9) and indexes them. Bytes that are not a save are refused. */
  write(slot: number, bytes: Uint8Array): Promise<SaveEntry> {
    // The Worker gets its own copy, so the caller keeps its buffer.
    const copy = bytes.slice();
    return this.call<SaveEntry>({ op: "write", slot, bytes: copy }, [copy.buffer]);
  }

  /** The slot's bytes, or null when the slot is empty. */
  read(slot: number): Promise<Uint8Array | null> {
    return this.call<Uint8Array | null>({ op: "read", slot });
  }

  remove(slot: number): Promise<void> {
    return this.call<void>({ op: "remove", slot });
  }

  /** The index: every filled slot, in slot order. */
  list(): Promise<SaveEntry[]> {
    return this.call<SaveEntry[]>({ op: "list" });
  }

  /** The slot's save as a `.myst` file, for a download. */
  async exportSave(slot: number): Promise<Blob> {
    const bytes = await this.read(slot);
    if (bytes === null) throw new SaveError({ kind: "slot-empty", slot });
    return new Blob([bytes as BlobPart], { type: "application/octet-stream" });
  }

  /** Stores a `.myst` file (from a file picker or a download) in a slot; the Worker refuses non-saves. */
  async importSave(file: Blob, slot: number): Promise<SaveEntry> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return this.write(slot, bytes);
  }
}

