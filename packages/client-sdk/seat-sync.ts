// Applies a core patch to a seat store, re-fetching the seat view when the patch holds a
// field-level `Set` the store cannot apply to whole-row bytes (T-042a, design).
import type { CoreClient } from "./core-client";
import type { PatchOp } from "./generated/PatchOp";
import type { SeatStore } from "./seat-store";

export async function applyCorePatch(client: Pick<CoreClient, "seatView">, store: SeatStore, seat: number, ops: PatchOp[]): Promise<void> {
  if (store.apply(ops)) store.load(await client.seatView(seat));
}
