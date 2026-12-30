// Vitest: the online core client and its view Worker (T-046c, design). A fake Worker and a fake
// ViewHandle stand in for the browser and the WASM module; the wire bytes are real MessagePack.
import { encode } from "@msgpack/msgpack";
import { describe, expect, it } from "vitest";
import { OnlineCoreClient } from "./online-core";
import { serveView, type ViewModule } from "./view-worker";
import type { ViewRequest, ViewResponse } from "./view-protocol";

/** Connects an OnlineCoreClient to serveView in-process, with the same postMessage shape as a Worker. */
function harness(module: ViewModule) {
  const listeners: ((e: MessageEvent<ViewResponse>) => void)[] = [];
  const port = {
    onmessage: null as ((e: MessageEvent<ViewRequest>) => void) | null,
    postMessage(message: ViewResponse) {
      for (const l of listeners) l({ data: message } as MessageEvent<ViewResponse>);
    },
  };
  serveView(async () => module, port);
  const worker = {
    addEventListener: (_: string, l: (e: MessageEvent<ViewResponse>) => void) => listeners.push(l),
    postMessage: (req: ViewRequest) => port.onmessage?.({ data: req } as MessageEvent<ViewRequest>),
  };
  return new OnlineCoreClient(worker as unknown as Worker);
}

const pieces = { units: [{ id: 4, x: 1, y: 2, mine: true }], cities: [], visible: [2, 3] };

describe("OnlineCoreClient", () => {
  it("answers map pieces and paths from the view, for the seat its snapshot named", async () => {
    const seen: string[] = [];
    const core = harness({
      ViewHandle: {
        fromSnapshot: (frame) => {
          seen.push(`snapshot:${frame.length}`);
          return {
            apply: (frame) => seen.push(`batch:${frame.length}`),
            mapPieces: () => new Uint8Array(encode(pieces)),
            pathPreview: (unit, x, y) => (unit === 4 && x === 3 ? new Uint8Array(encode({ path: [], cost: 6 })) : new Uint8Array([0xc0])),
            battleView: () => new Uint8Array([0xc0]),
            legalActs: (seat) => new Uint8Array(encode({ seat, battle: null, acts: [], movable: [4] })),
            seatSummary: (seat) => new Uint8Array(encode({ seat, turn: 1, gold: 0, units: [], cities: [] })),
          };
        },
      },
    });
    await expect(core.mapPieces(0)).rejects.toThrow("no snapshot");
    await core.snapshot(0, new Uint8Array([1, 2, 3]));
    await core.batch(new Uint8Array([9]));
    expect(await core.mapPieces(0)).toEqual(pieces);
    expect(await core.pathPreview(0, 4, 3, 1)).toEqual({ path: [], cost: 6 });
    expect(await core.pathPreview(0, 4, 0, 0)).toBeNull();
    expect(await core.battleView(0)).toBeNull();
    expect(await core.legalActs(0)).toEqual({ seat: 0, battle: null, acts: [], movable: [4] });
    expect(await core.seatSummary(0)).toEqual({ seat: 0, turn: 1, gold: 0, units: [], cities: [] });
    await expect(core.mapPieces(1)).rejects.toThrow("holds seat 0");
    expect(seen).toEqual(["snapshot:3", "batch:1"]);
  });

  it("passes a refused batch on as an error and keeps the view", async () => {
    const core = harness({
      ViewHandle: {
        fromSnapshot: () => ({
          apply: () => {
            throw new Error("batch 5 is out of sequence, expected 4");
          },
          mapPieces: () => new Uint8Array(encode(pieces)),
          pathPreview: () => new Uint8Array([0xc0]),
          battleView: () => new Uint8Array([0xc0]),
          legalActs: () => new Uint8Array([0xc0]),
          seatSummary: () => new Uint8Array([0xc0]),
        }),
      },
    });
    await core.snapshot(0, new Uint8Array([1]));
    await expect(core.batch(new Uint8Array([2]))).rejects.toThrow("out of sequence");
    expect(await core.mapPieces(0)).toEqual(pieces);
  });
});
