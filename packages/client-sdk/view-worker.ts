// Bootstrap for the view Worker: answers OnlineCoreClient requests with one WASM ViewHandle, built
// from the seat's snapshot frame (T-046c, design). Requests are handled in arrival order, as the
// core Worker's are (architecture §1).
import type { ViewRequest, ViewResponse } from "./view-protocol";

/** The part of a `ViewHandle` (wasm-bindgen) that the Worker uses. */
export interface ViewCoreHandle {
  apply(frame: Uint8Array): void;
  mapPieces(): Uint8Array;
  pathPreview(unit: number, x: number, y: number): Uint8Array;
  battleView(): Uint8Array;
  legalActs(seat: number): Uint8Array;
  seatSummary(seat: number): Uint8Array;
}

/** The wasm-bindgen module, as `init()` leaves it. */
export interface ViewModule {
  ViewHandle: { fromSnapshot(frame: Uint8Array): ViewCoreHandle };
}

interface Port {
  onmessage: ((e: MessageEvent<ViewRequest>) => void) | null;
  postMessage(message: ViewResponse, transfer: Transferable[]): void;
}

export function serveView(load: () => Promise<ViewModule>, port: Port = self as unknown as Port): void {
  let module: Promise<ViewModule> | undefined;
  let view: ViewCoreHandle | undefined;
  let queue: Promise<void> = Promise.resolve();

  const current = (): ViewCoreHandle => {
    if (!view) throw new Error("the view core has no snapshot yet");
    return view;
  };

  const run = async (req: ViewRequest): Promise<ViewResponse> => {
    switch (req.op) {
      case "snapshot": {
        module ??= load();
        const { ViewHandle } = await module;
        view = ViewHandle.fromSnapshot(req.frame);
        return { id: req.id, ok: true, value: null };
      }
      case "batch":
        current().apply(req.frame);
        return { id: req.id, ok: true, value: null };
      case "mapPieces":
        return { id: req.id, ok: true, value: current().mapPieces() };
      case "pathPreview":
        return { id: req.id, ok: true, value: current().pathPreview(req.unit, req.x, req.y) };
      case "battleView":
        return { id: req.id, ok: true, value: current().battleView() };
      case "legalActs":
        return { id: req.id, ok: true, value: current().legalActs(req.seat) };
      case "seatSummary":
        return { id: req.id, ok: true, value: current().seatSummary(req.seat) };
    }
  };

  port.onmessage = (e) => {
    const req = e.data;
    queue = queue.then(async () => {
      let res: ViewResponse;
      try {
        res = await run(req);
      } catch (err) {
        res = { id: req.id, ok: false, error: String(err) };
      }
      const transfer = res.ok && res.value instanceof Uint8Array ? [res.value.buffer as ArrayBuffer] : [];
      port.postMessage(res, transfer);
    });
  };
}
