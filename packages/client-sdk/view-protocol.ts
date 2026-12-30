// The postMessage protocol between OnlineCoreClient (main thread) and the view Worker (T-046c,
// design). Frames are the server's MessagePack bytes; they move to the Worker as transferred buffers.

export type ViewBody =
  | { op: "snapshot"; frame: Uint8Array }
  | { op: "batch"; frame: Uint8Array }
  | { op: "mapPieces" }
  | { op: "pathPreview"; unit: number; x: number; y: number }
  | { op: "battleView" }
  | { op: "legalActs"; seat: number }
  | { op: "seatSummary"; seat: number };

export type ViewRequest = ViewBody & { id: number };

export type ViewResponse =
  | { id: number; ok: true; value: Uint8Array | null }
  | { id: number; ok: false; error: string };
