// The postMessage protocol between CoreClient (main thread) and the core Worker (architecture §1).
// Byte fields are Uint8Array and move to the other side as transferred buffers.

export type CoreBody =
  | { op: "init"; seed: string; width: number; height: number; debug: boolean; controllers: Uint8Array; demo: boolean }
  | { op: "submit"; seat: number; cmd: Uint8Array }
  | { op: "seatView"; seat: number }
  | { op: "seatSummary"; seat: number }
  | { op: "explain"; seat: number; query: Uint8Array }
  | { op: "mapPieces"; seat: number }
  | { op: "pathPreview"; seat: number; unit: number; x: number; y: number }
  | { op: "battleView"; seat: number }
  | { op: "cityView"; seat: number; city: number }
  | { op: "unitView"; seat: number; unit: number }
  | { op: "uiView"; seat: number; kind: number; arg: Uint8Array }
  | { op: "hash" }
  | { op: "save"; title: string; savedAt: string; wizards?: Uint8Array }
  | { op: "saveCompact"; title: string; savedAt: string; wizards?: Uint8Array }
  | { op: "load"; bytes: Uint8Array; content?: Uint8Array; contentSchema?: number }
  | { op: "loadWithMods"; bytes: Uint8Array; installed: Uint8Array; removals: Uint8Array; content?: Uint8Array; contentSchema?: number }
  | { op: "startGame"; request: Uint8Array }
  | { op: "hotseatStartCore"; request: Uint8Array; humans: Uint8Array }
  | { op: "hotseatInit"; seed: string; width: number; height: number; debug: boolean; controllers: Uint8Array }
  | { op: "hotseatSubmit"; seat: number; cmd: Uint8Array }
  | { op: "hotseatTurnReady"; seat: number }
  | { op: "hotseatSetAuto"; seat: number; on: boolean }
  | { op: "hotseatSeatView"; seat: number }
  | { op: "hotseatSeatHud"; seat: number }
  | { op: "hotseatActive"; active: boolean };

export type CoreRequest = CoreBody & { id: number };

export type CoreResponse =
  | { id: number; ok: true; value: Uint8Array | string | null }
  | { id: number; ok: false; error: string };
