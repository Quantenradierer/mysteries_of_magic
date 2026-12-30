// Vitest: a field-level Set in a core patch makes the caller re-fetch the seat view through
// CoreClient (T-042a, design). A fake Worker answers `seatView` with MessagePack, as core-worker does.
import { encode } from "@msgpack/msgpack";
import { describe, expect, it } from "vitest";
import { CoreClient } from "./core-client";
import { applyCorePatch } from "./seat-sync";
import { SeatStore } from "./seat-store";
import type { PatchOp } from "./generated/PatchOp";
import type { SeatViewWire } from "./generated/SeatView";
import type { CoreRequest, CoreResponse } from "./protocol";

const fresh: SeatViewWire = { entities: [["Wizards", [1], [7, 7]]], terrain: [] };

/** A Worker stand-in: records each request and answers `seatView` with `fresh`. */
function fakeWorker() {
  const listeners: ((e: MessageEvent<CoreResponse>) => void)[] = [];
  const requests: CoreRequest[] = [];
  const worker = {
    addEventListener: (_: string, fn: (e: MessageEvent<CoreResponse>) => void) => listeners.push(fn),
    postMessage: (req: CoreRequest) => {
      requests.push(req);
      const value = new Uint8Array(encode(fresh));
      queueMicrotask(() => listeners.forEach((fn) => fn({ data: { id: req.id, ok: true, value } } as MessageEvent<CoreResponse>)));
    },
  };
  return { worker: worker as unknown as Worker, requests };
}

describe("applyCorePatch", () => {
  it("re-fetches the seat view when a field-level Set is in the patch", async () => {
    const { worker, requests } = fakeWorker();
    const client = new CoreClient(worker);
    const store = new SeatStore();
    store.load({ entities: [["Wizards", [1], [5, 5]]], terrain: [] });
    const ops: PatchOp[] = [{ Set: { table: "Wizards", key: [1], field: 0, value: [7], prev: [5] } }];
    await applyCorePatch(client, store, 0, ops);
    expect(requests.map((r) => r.op)).toEqual(["seatView"]);
    expect(store.snapshot()).toEqual(fresh);
  });

  it("applies a whole-row patch without asking the core", async () => {
    const { worker, requests } = fakeWorker();
    const client = new CoreClient(worker);
    const store = new SeatStore();
    store.load({ entities: [], terrain: [] });
    const ops: PatchOp[] = [{ Create: { table: "Wizards", key: [1], row: [7, 7] } }];
    await applyCorePatch(client, store, 0, ops);
    expect(requests).toEqual([]);
    expect(store.row("Wizards", [1])).toEqual([7, 7]);
  });
});
