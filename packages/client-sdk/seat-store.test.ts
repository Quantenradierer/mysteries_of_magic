// Vitest: the client store mirrors a seat view from patch ops (architecture §11, T-042).
import { describe, expect, it } from "vitest";
import { SeatStore } from "./seat-store";
import type { PatchOp } from "./generated/PatchOp";
import type { SeatViewWire } from "./generated/SeatView";

const wire = (entities: SeatViewWire["entities"] = [], terrain: SeatViewWire["terrain"] = []): SeatViewWire => ({ entities, terrain });

describe("SeatStore", () => {
  it("loads a seat view and reads rows back by table and key", () => {
    const store = new SeatStore();
    store.load(wire([["Units", [1], [9, 9]]], [[4, 2]]));
    expect(store.row("Units", [1])).toEqual([9, 9]);
    expect(store.row("Units", [2])).toBeUndefined();
    expect(store.terrain(4)).toBe(2);
  });

  it("creates, replaces and deletes whole rows from patch ops", () => {
    const store = new SeatStore();
    store.load(wire());
    const stale = store.apply([
      { Create: { table: "Cities", key: [7], row: [1] } },
      { Set: { table: "Cities", key: [7], field: null, value: [2, 2], prev: [1] } },
      { Create: { table: "Units", key: [3], row: [0] } },
      { Delete: { table: "Units", key: [3], prev: [0] } },
    ]);
    expect(stale).toBe(false);
    expect(store.row("Cities", [7])).toEqual([2, 2]);
    expect(store.row("Units", [3])).toBeUndefined();
  });

  it("applies terrain tiles on the Terrain layer only", () => {
    const store = new SeatStore();
    store.load(wire([], [[5, 1]]));
    store.apply([
      { Tile: { layer: "Terrain", index: 5, value: 3, prev: 1 } },
      { Tile: { layer: "Flags", index: 5, value: 8, prev: 0 } },
    ]);
    expect(store.terrain(5)).toBe(3);
  });

  it("flags a field-level Set as stale and leaves the row alone", () => {
    const store = new SeatStore();
    store.load(wire([["Wizards", [1], [5]]]));
    const op: PatchOp = { Set: { table: "Wizards", key: [1], field: 2, value: [6], prev: [5] } };
    expect(store.apply([op])).toBe(true);
    expect(store.row("Wizards", [1])).toEqual([5]);
  });

  it("ignores fog and move-cost ops, which the seat view does not hold", () => {
    const store = new SeatStore();
    store.load(wire());
    const stale = store.apply([
      { Fog: { layer: "Visible", seat: 0, index: 1, value: 1, prev: 0 } },
      { MoveCost: { profile: "foot", prev: null, value: [1] } },
    ]);
    expect(stale).toBe(false);
    expect(store.snapshot()).toEqual(wire());
  });

  it("notifies a subscriber only when its selected value changes", () => {
    const store = new SeatStore();
    store.load(wire([["Cities", [1], [1]]]));
    const seen: Array<number | undefined> = [];
    const unsubscribe = store.subscribe((s) => s.row("Cities", [1])?.[0], (v) => seen.push(v));
    store.apply([{ Tile: { layer: "Terrain", index: 0, value: 1, prev: 0 } }]);
    expect(seen).toEqual([]);
    store.apply([{ Set: { table: "Cities", key: [1], field: null, value: [2], prev: [1] } }]);
    expect(seen).toEqual([2]);
    unsubscribe();
    store.apply([{ Set: { table: "Cities", key: [1], field: null, value: [3], prev: [2] } }]);
    expect(seen).toEqual([2]);
  });

  it("queues events from each batch and drains them once", () => {
    const store = new SeatStore();
    store.load(wire());
    const ev = { kind: { Turn: null }, turn: 1, seq: "1", vis: "All" } as never;
    store.enqueue([ev]);
    expect(store.drainEvents()).toEqual([ev]);
    expect(store.drainEvents()).toEqual([]);
  });

  it("reproduces the final view when a patch stream is replayed", () => {
    const start = wire([["Units", [1], [1]]], [[0, 0]]);
    const stream: PatchOp[][] = [
      [{ Create: { table: "Units", key: [2], row: [4] } }],
      [{ Set: { table: "Units", key: [1], field: null, value: [9], prev: [1] } }, { Tile: { layer: "Terrain", index: 0, value: 6, prev: 0 } }],
      [{ Delete: { table: "Units", key: [2], prev: [4] } }],
    ];
    const store = new SeatStore();
    store.load(start);
    for (const ops of stream) store.apply(ops);
    expect(store.snapshot()).toEqual(wire([["Units", [1], [9]]], [[0, 6]]));
  });
});
