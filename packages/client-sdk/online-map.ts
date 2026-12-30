// An online seat's map (T-046e, design): what the page draws and what a click on it does. The
// terrain comes from the server's frames (the snapshot's terrain and each batch's tile ops, kept in a
// `SeatStore`); units, cities, visible tiles and path previews are the view core's answers
// (`OnlineCoreClient`, T-046c). Nothing here runs a rule: a click only asks the view core.
import { defaultChosen } from "./stack-choice";
import { builders } from "./commands";
import type { Command } from "./generated/Command";
import type { MapPieces } from "./generated/MapPieces";
import type { PathPreview } from "./generated/PathPreview";
import type { Piece } from "./generated/Piece";
import type { SeatSummary } from "./generated/SeatSummary";
import type { SeatBatch } from "./generated/SeatBatch";
import type { SeatSnapshot } from "./generated/SeatSnapshot";
import { SeatStore } from "./seat-store";

/** The view core's answers the map needs (an `OnlineCoreClient`). */
export interface MapAnswers {
  mapPieces(seat: number): Promise<MapPieces>;
  pathPreview(seat: number, unit: number, x: number, y: number): Promise<PathPreview | null>;
  /** The seat's own units with their moves left and orders. */
  seatSummary?(seat: number): Promise<SeatSummary>;
}

/** What the renderer draws: the shape of `renderer`'s `MapModel`. */
export interface OnlineMapModel {
  /** The plane the tiles and pieces are of (T-849); the tiles are indexed from zero on it. */
  plane: number;
  /** The number of planes the world has. */
  planes: number;
  width: number;
  height: number;
  terrain: ReadonlyMap<number, number>;
  visible: readonly number[];
  units: readonly Piece[];
  cities: readonly Piece[];
}

/** What a click did: the page draws the selection and the path, or sends the move. */
export type PickResult =
  | { t: "none" }
  | { t: "select"; unit: Piece }
  /** An attack that waits: so many of the chosen units have no moves left. */
  | { t: "held"; tired: number }
  | { t: "clear" }
  | { t: "preview"; unit: Piece; to: { x: number; y: number }; preview: PathPreview | null }
  | { t: "move"; unit: number; command: Command };

export class OnlineMap {
  private planes_ = 1;
  private plane_ = 0;
  private readonly store = new SeatStore();
  private seat = -1;
  private size: { width: number; height: number } | undefined;
  private pieces: MapPieces = { units: [], cities: [], visible: [], sites: [], marks: [] };
  private selected: Piece | undefined;
  private target: { x: number; y: number } | undefined;
  private preview_: PathPreview | null = null;
  // The active units of the selected stack (T-842): the ones a move acts on; toggling off the ones
  // that should stay leaves moves only the subset selected here.
  private active_ = new Set<number>();
  private rows = new Map<number, SeatSummary["units"][number]>();
  // The last move sent, until its result is seen: what is left of its path becomes a Go To.
  private sent: { units: number[]; path: PathPreview["path"]; turn: number | undefined } | undefined;
  private turn: number | undefined;

  constructor(private readonly answers: MapAnswers) {}

  /** The seat's first frame: its terrain and the plane's size. A new snapshot starts the map again. */
  snapshot(msg: SeatSnapshot): void {
    this.seat = msg.seat;
    this.size = { width: msg.width, height: msg.height };
    this.planes_ = Math.max(1, msg.planes);
    this.plane_ = 0;
    this.store.load({ entities: msg.entities, terrain: msg.terrain });
    this.pieces = { units: [], cities: [], visible: msg.visible, sites: [], marks: [] };
    this.rows = new Map();
    this.sent = undefined;
    this.drop();
  }

  /** One batch frame: its tile ops change the terrain the seat knows. */
  batch(msg: SeatBatch): void {
    this.store.applyView(msg.patch.ops);
  }

  /**
   * Asks the view core for the seat's pieces (one crossing) and returns the model to draw, or
   * undefined before the snapshot. A selected unit that left the view is dropped.
   */
  async refresh(): Promise<OnlineMapModel | undefined> {
    if (!this.size) return undefined;
    this.pieces = await this.answers.mapPieces(this.seat);
    const summary = await this.answers.seatSummary?.(this.seat);
    const newTurn = this.turn !== undefined && summary !== undefined && summary.turn !== this.turn;
    this.turn = summary?.turn;
    // A move not seen to happen in its own turn was refused.
    if (this.sent && this.sent.turn !== this.turn) this.sent = undefined;
    this.rows = new Map((summary?.units ?? []).map((u) => [u.id, u]));
    const current = this.selected && this.pieces.units.find((u) => u.id === this.selected?.id);
    if (!current) this.drop();
    else if (current.x !== this.selected?.x || current.y !== this.selected?.y) {
      this.selected = current;
      this.target = undefined;
      this.preview_ = null;
    }
    // A new turn gives everyone moves again: who was left out for having none belongs to the group again.
    if (current && newTurn) this.active_ = this.ready(current);
    return this.model();
  }

  /**
   * After a refresh: the Go To for the rest of the last move, when the stack ran out of moves on the
   * way. Undefined when the move is not answered yet, arrived, or was stopped by someone at its end.
   */
  followUp(): Command | undefined {
    const sent = this.sent;
    const head = sent && this.rows.get(sent.units[0]!);
    if (!sent || !head) return undefined;
    const at = sent.path.findIndex((p) => p.plane === (head.plane ?? 0) && p.x === head.x && p.y === head.y);
    if (at === 0) return undefined;
    this.sent = undefined;
    const rows = sent.units.map((id) => this.rows.get(id));
    const last = sent.path[sent.path.length - 1]!;
    const onLast = (p: { plane?: number; x: number; y: number }): boolean => (p.plane ?? 0) === last.plane && p.x === last.x && p.y === last.y;
    const met = at === sent.path.length - 2 && (this.pieces.units.some((u) => !u.mine && onLast(u)) || this.pieces.sites.some(onLast));
    if (at < 0 || at === sent.path.length - 1 || met) return undefined;
    if (!rows.every((r) => r && r.x === head.x && r.y === head.y && !r.standing_order) || !rows.some((r) => r?.moves_left === 0)) return undefined;
    return builders.UnitOrder({ units: sent.units, order: { t: "GoTo", path: sent.path.slice(at) } }) as Command;
  }

  /** The path to draw: the previewed one, else the route of the selected unit's standing Go To. */
  route(): PathPreview["path"] | undefined {
    if (this.preview_) return this.preview_.path;
    const order = this.selected && this.rows.get(this.selected.id)?.standing_order;
    return order?.t === "GoTo" ? order.path : undefined;
  }

  /** The units of a stack a selection activates: all but those with an order of their own (TRN-02), so a group stays together. */
  private ready(piece: Piece): Set<number> {
    return new Set(defaultChosen(this.stackAt(piece).map((u) => u.id), [...this.rows.values()]));
  }

  /** The number of planes the world has. */
  planes(): number {
    return this.planes_;
  }

  /** The plane on show. */
  plane(): number {
    return this.plane_;
  }

  /** Shows another plane (an out of range one is ignored); the selection is dropped. */
  setPlane(plane: number): void {
    if (plane === this.plane_ || plane < 0 || plane >= this.planes_) return;
    this.plane_ = plane;
    this.drop();
  }

  /** The next plane, round the world (the Plane button and the plane key). */
  togglePlane(): void {
    this.setPlane((this.plane_ + 1) % this.planes_);
  }

  /** The plane on show: its tiles re-indexed from zero (plane 1 follows plane 0 in the indices). */
  model(plane: number = this.plane_): OnlineMapModel | undefined {
    if (!this.size) return undefined;
    const { width, height } = this.size;
    const offset = plane * width * height;
    const on = (index: number): boolean => index >= offset && index < offset + width * height;
    return {
      plane,
      planes: this.planes_,
      ...this.size,
      terrain: new Map([...this.store.snapshot().terrain].filter(([i]) => on(i)).map(([i, v]) => [i - offset, v] as [number, number])),
      visible: this.pieces.visible.filter(on).map((i) => i - offset),
      units: this.pieces.units.filter((u) => (u.plane ?? 0) === plane),
      cities: this.pieces.cities.filter((c) => (c.plane ?? 0) === plane),
    };
  }

  /**
   * A click on a tile: the first selects one of the seat's units there, the next previews the
   * unit's path to a tile (the view core's answer), the same tile again moves along that path, and
   * the unit's own tile drops the selection.
   */
  async pick(x: number, y: number): Promise<PickResult> {
    if (this.selected && (this.selected.plane ?? 0) !== this.plane_) {
      this.drop();
    }
    if (!this.selected) {
      const own = this.pieces.units.find((u) => u.mine && (u.plane ?? 0) === this.plane_ && u.x === x && u.y === y);
      if (!own) return { t: "none" };
      this.selected = own;
      this.active_ = this.ready(own);
      return { t: "select", unit: own };
    }
    if (this.selected.x === x && this.selected.y === y) {
      this.drop();
      return { t: "clear" };
    }
    if (this.target?.x === x && this.target.y === y && this.preview_) {
      const unit = this.selected.id;
      // The move carries the active subset of the stack, in id order (T-842).
      const units = this.active().length > 0 ? this.active() : [unit];
      let path = this.preview_.path;
      const tired = units.filter((id) => this.rows.get(id)?.moves_left === 0).length;
      // A Go To never attacks: a tired stack walks up to the enemy, and one that stands before it waits for its moves.
      const foe = (p: { plane?: number; x: number; y: number; mine?: boolean }): boolean => !p.mine && (p.plane ?? 0) === this.plane_ && p.x === x && p.y === y;
      if (tired > 0 && (this.pieces.units.some(foe) || this.pieces.cities.some(foe))) {
        if (path.length < 3) return { t: "held", tired };
        path = path.slice(0, -1);
      }
      // Out of moves: the pick becomes the Go To for the next turns and replaces an older one.
      const spent = tired > 0;
      const command = (spent ? builders.UnitOrder({ units, order: { t: "GoTo", path } }) : builders.UnitMove({ units, path })) as Command;
      this.sent = spent ? undefined : { units, path, turn: this.turn };
      this.drop();
      return { t: "move", unit, command };
    }
    const unit = this.selected;
    const preview = await this.answers.pathPreview(this.seat, unit.id, x, y);
    // A newer click may have changed the selection while the answer was on its way.
    if (this.selected !== unit) return { t: "none" };
    this.target = { x, y };
    this.preview_ = preview;
    return { t: "preview", unit, to: { x, y }, preview };
  }

  /** The selected unit, if any. */
  selection(): Piece | undefined {
    return this.selected;
  }

  /** The seat's own units on `piece`'s tile: its stack (T-842). */
  private stackAt(piece: Piece): Piece[] {
    return this.pieces.units.filter(
      (u) => u.mine && (u.plane ?? 0) === (piece.plane ?? 0) && u.x === piece.x && u.y === piece.y,
    );
  }

  /** The active units of the selected stack, in id order (T-842). */
  active(): number[] {
    return [...this.active_].sort((a, b) => a - b);
  }

  /** Selects a unit's stack, showing its plane ("Next unit"). */
  select(unit: number): Piece | undefined {
    const piece = this.pieces.units.find((u) => u.id === unit && u.mine);
    if (!piece) return undefined;
    this.setPlane(piece.plane ?? 0);
    this.selected = piece;
    this.active_ = this.ready(piece);
    this.target = undefined;
    this.preview_ = null;
    return piece;
  }

  /** A click on a stack slot: that unit joins or leaves the active stack; with nothing (or another) selected it selects the unit's stack. */
  toggle(unit: number): void {
    const piece = this.pieces.units.find((u) => u.id === unit && u.mine);
    if (!piece) return;
    if (!this.selected || !this.stackAt(this.selected).some((u) => u.id === unit)) {
      this.selected = piece;
      this.active_ = this.ready(piece);
      this.target = undefined;
      this.preview_ = null;
      return;
    }
    if (this.active_.has(unit)) this.active_.delete(unit);
    else this.active_.add(unit);
    // The stack changed: the previewed path is for the old one.
    this.target = undefined;
    this.preview_ = null;
  }

  /** The previewed path and its cost (half movement points), if any. */
  preview(): PathPreview | null {
    return this.preview_;
  }

  private drop(): void {
    this.selected = undefined;
    this.target = undefined;
    this.preview_ = null;
    this.active_ = new Set();
  }
}
