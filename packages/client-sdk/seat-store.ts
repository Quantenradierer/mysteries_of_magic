// The client store: a copy of one seat's view, kept current from patch ops (architecture §11).
// It holds rows as the opaque bytes the core sends, so it never decodes rules data. A field-level
// `Set` cannot be applied to whole-row bytes; `apply` skips it and reports `true` so the caller
// asks the core for a fresh `seatView` (the view is one round trip, see CoreClient).
import type { Event } from "./generated/Event";
import type { PatchOp } from "./generated/PatchOp";
import type { SeatViewWire } from "./generated/SeatView";
import type { TableKey } from "./generated/TableKey";
import type { ViewOp } from "./generated/ViewOp";

type Listener = { select: (s: SeatStore) => unknown; last: unknown; notify: (v: never) => void };

const idOf = (table: TableKey, key: number[]): string => `${table}:${key.join(",")}`;

export class SeatStore {
  private rows = new Map<string, { table: TableKey; key: number[]; row: number[] }>();
  private tiles = new Map<number, number>();
  private events: Event[] = [];
  private listeners = new Set<Listener>();

  load(view: SeatViewWire): void {
    this.rows.clear();
    this.tiles.clear();
    for (const [table, key, row] of view.entities) this.rows.set(idOf(table, key), { table, key, row });
    for (const [index, value] of view.terrain) this.tiles.set(index, value);
    this.notify();
  }

  row(table: TableKey, key: number[]): number[] | undefined {
    return this.rows.get(idOf(table, key))?.row;
  }

  terrain(index: number): number | undefined {
    return this.tiles.get(index);
  }

  /**
   * Applies the filtered ops of one command (the seat's `ViewPatch`, design). The core sends
   * whole rows only, so nothing here needs a re-sync.
   */
  applyView(ops: ViewOp[]): void {
    for (const op of ops) {
      if ("Put" in op) {
        const { table, key, row } = op.Put;
        this.rows.set(idOf(table, key), { table, key, row });
      } else if ("Remove" in op) {
        this.rows.delete(idOf(op.Remove.table, op.Remove.key));
      } else if ("Tile" in op) {
        if (op.Tile.value === null) {
          this.tiles.delete(op.Tile.index);
        } else {
          this.tiles.set(op.Tile.index, op.Tile.value);
        }
      }
    }
    this.notify();
  }

  /**
   * Applies one core batch's ops in order, for callers that still hold unfiltered patches.
   * Returns true if a field-level Set was skipped: the caller must re-fetch the seat view
   * (`applyCorePatch` in seat-sync.ts does this).
   */
  apply(ops: PatchOp[]): boolean {
    let stale = false;
    for (const op of ops) {
      if ("Create" in op) {
        const { table, key, row } = op.Create;
        this.rows.set(idOf(table, key), { table, key, row });
      } else if ("Delete" in op) {
        this.rows.delete(idOf(op.Delete.table, op.Delete.key));
      } else if ("Set" in op) {
        const { table, key, field, value } = op.Set;
        if (field === null) this.rows.set(idOf(table, key), { table, key, row: value });
        else stale = true;
      } else if ("Tile" in op) {
        if (op.Tile.layer === "Terrain") this.tiles.set(op.Tile.index, op.Tile.value);
      }
      // Fog and MoveCost ops are not part of the seat view.
    }
    this.notify();
    return stale;
  }

  /** Queues the events of a batch for presentation (architecture §11, events drive time). */
  enqueue(events: Event[]): void {
    this.events.push(...events);
  }

  drainEvents(): Event[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Calls `notify` with the selected value whenever that value changes (by `Object.is`). */
  subscribe<T>(select: (s: SeatStore) => T, notify: (v: T) => void): () => void {
    const listener: Listener = { select, last: select(this), notify: notify as (v: never) => void };
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  snapshot(): SeatViewWire {
    return {
      entities: [...this.rows.values()].map(({ table, key, row }) => [table, key, row]),
      terrain: [...this.tiles.entries()],
    };
  }

  private notify(): void {
    for (const l of this.listeners) {
      const next = l.select(this);
      if (!Object.is(next, l.last)) {
        l.last = next;
        (l.notify as (v: unknown) => void)(next);
      }
    }
  }
}
