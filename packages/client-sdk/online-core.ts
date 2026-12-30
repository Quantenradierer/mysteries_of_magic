// The online variant of CoreClient (T-046c, design): the seat's view core runs in a Worker and
// answers the map's `mapPieces` and `pathPreview` from the server's frames. It runs no commands;
// the server stays the only authority (architecture §1). `battleView` is the battle the seat leads a
// side of (T-046b, design).
import { decode } from "@msgpack/msgpack";
import type { BattleView } from "./generated/BattleView";
import type { LegalActs } from "./generated/LegalActs";
import type { MapPieces } from "./generated/MapPieces";
import type { PathPreview } from "./generated/PathPreview";
import type { SeatSummary } from "./generated/SeatSummary";
import type { ViewBody, ViewRequest, ViewResponse } from "./view-protocol";

export class OnlineCoreClient {
  private next = 1;
  private readonly pending = new Map<number, (res: ViewResponse) => void>();
  private seat: number | undefined;

  constructor(private readonly worker: Worker) {
    worker.addEventListener("message", (e: MessageEvent<ViewResponse>) => {
      const settle = this.pending.get(e.data.id);
      this.pending.delete(e.data.id);
      settle?.(e.data);
    });
  }

  /** The seat's first frame. Its batches follow in order through `batch`. */
  async snapshot(seat: number, frame: Uint8Array): Promise<void> {
    this.seat = seat;
    await this.call({ op: "snapshot", frame });
  }

  /** One batch frame (the server's `Batch`), applied in order. Rejects when it is out of sequence. */
  async batch(frame: Uint8Array): Promise<void> {
    await this.call({ op: "batch", frame });
  }

  /** The seat's units, cities and visible tiles. The seat is the one the snapshot named. */
  async mapPieces(seat: number): Promise<MapPieces> {
    this.check(seat);
    const bytes = await this.call({ op: "mapPieces" });
    return decode(bytes!) as MapPieces;
  }

  /** The seat's path for one of its units to a tile, or null (the server's answer, from the view). */
  async pathPreview(seat: number, unit: number, x: number, y: number): Promise<PathPreview | null> {
    this.check(seat);
    const bytes = await this.call({ op: "pathPreview", unit, x, y });
    return bytes ? (decode(bytes) as PathPreview) : null;
  }

  /** The battle the seat leads a side of, or null: the view core's answer, as the server's. */
  async battleView(seat: number): Promise<BattleView | null> {
    this.check(seat);
    const bytes = await this.call({ op: "battleView" });
    return bytes ? (decode(bytes) as BattleView) : null;
  }

  /** The battle acts and movable units the core accepts from the seat now (design, T-149). */
  async legalActs(seat: number): Promise<LegalActs> {
    this.check(seat);
    const bytes = await this.call({ op: "legalActs", seat });
    return decode(bytes!) as LegalActs;
  }

  /** The seat's own state in brief: turn, gold, units and cities (design, T-151). */
  async seatSummary(seat: number): Promise<SeatSummary> {
    this.check(seat);
    const bytes = await this.call({ op: "seatSummary", seat });
    return decode(bytes!) as SeatSummary;
  }

  private check(seat: number): void {
    if (this.seat === undefined) throw new Error("the view core has no snapshot yet");
    if (seat !== this.seat) throw new Error(`the view core holds seat ${this.seat}, not ${seat}`);
  }

  private call(body: ViewBody): Promise<Uint8Array | null> {
    const id = this.next++;
    const req = { ...body, id } as ViewRequest;
    const transfer = Object.values(body)
      .filter((v): v is Uint8Array => v instanceof Uint8Array)
      .map((v) => v.buffer as ArrayBuffer);
    return new Promise((resolve, reject) => {
      this.pending.set(id, (res) => (res.ok ? resolve(res.value) : reject(new Error(res.error))));
      this.worker.postMessage(req, transfer);
    });
  }
}
