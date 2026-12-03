// The postMessage protocol between CoreClient (main thread) and the core Worker (architecture §1).
// Byte fields are Uint8Array and move to the other side as transferred buffers.

export type CoreBody =
  | { op: "init"; seed: string; width: number; height: number; debug: boolean; controllers: Uint8Array }
  | { op: "submit"; seat: number; cmd: Uint8Array }
  | { op: "seatView"; seat: number }
  | { op: "hash" };

export type CoreRequest = CoreBody & { id: number };

export type CoreResponse =
  | { id: number; ok: true; value: Uint8Array | string | null }
  | { id: number; ok: false; error: string };
