// The hotseat wiring (T-048c, design, LP-09): several local humans take turns in one core game.
// A human's turn ends through `turnReady`; the next local human then gets the handover screen, which
// hides the map, and the view swaps to that seat's fog-filtered view once it confirms. The store
// holds one seat's view at a time, so the previous seat's data is gone at the handover.
// A seat set to auto (T-048c1) gets no handover: its decisions are answered by the core, and the page
// ends its turn for it (`settleAuto`), since the turn waits for every acting seat.
// No DOM here: the page passes the handover screen (`mountHandover` from `ui`) and hides the map.
import type { SeatHud } from "./hotseat-hud";
import type { Command, ControllerKind, CoreClient, HotseatReply, SeatStore, SeatViewWire } from "client-sdk";

/** The handover screen as the page mounts it: `null` hides it. */
export interface HandoverScreen {
  update(state: { seat: number; wizardName?: string; bannerColour?: string } | null): void;
}

/** Optional UI hooks for wiring the unified Playing HUD and styled handover card (T-828a). */
export interface HotseatUiHooks {
  onSeat?(seat: number | null): Promise<void> | void;
  names?: string[];
  colours?: string[];
}

/** The AI seats' player (T-808a): `AiPool` plays the AI seats' turn, in place of the core answering for them. */
export interface AiTurns {
  playTurn(): Promise<unknown>;
  terminate(): void;
}

/** A view with no rows and no tiles: what the store holds while the map is handed over. */
const EMPTY_VIEW: SeatViewWire = { entities: [], terrain: [] };

export class HotseatSession {
  /** The seat whose view the store shows, or `null` while the handover screen is up. */
  private active: number | null = null;
  /** The next human seat, set once the handover is shown; `null` otherwise. */
  private pending: number | null = null;
  private readonly humans: number[];
  /** The local seats set to auto, in seat order: they never get a handover. */
  private readonly autoSeats: number[];

  constructor(
    private readonly core: CoreClient,
    controllers: [number, ControllerKind][],
    private readonly store: SeatStore,
    private readonly handover: HandoverScreen,
    auto: number[] = [],
    private readonly ai?: AiTurns,
    /** The top bar of the seat on turn (T-851): shown with the seat's view, cleared at a handover. */
    private readonly hud?: SeatHud,
    private readonly ui?: HotseatUiHooks,
  ) {
    const local = controllers.filter(([, kind]) => kind === "local").map(([seat]) => seat).sort((a, b) => a - b);
    this.autoSeats = local.filter((seat) => auto.includes(seat));
    // Local humans in seat order: the handover goes to the next one.
    this.humans = local.filter((seat) => !this.autoSeats.includes(seat));
  }

  /** Stops the AI Workers (a new game or a load replaces this session). Safe to call twice. */
  dispose(): void {
    this.ai?.terminate();
  }

  /** The seat whose view is on screen, or `null` during a handover. */
  get seat(): number | null {
    return this.active;
  }

  get isSpectator(): boolean {
    return this.humans.length === 0;
  }

  /** Shows the first human seat's view (or seat 0 in AI vs AI spectator mode). Call once after `hotseatInit`. */
  async begin(): Promise<void> {
    const first = this.humans[0];
    if (first === undefined) {
      const watch = this.autoSeats[0] ?? 0;
      await this.show(watch);
      await this.ui?.onSeat?.(watch);
      return;
    }
    await this.settleAuto();
    await this.show(first);
    await this.ui?.onSeat?.(first);
  }

  /** Advances one full turn for all AI seats in AI vs AI spectator mode and refreshes the watched seat. */
  async stepAiTurn(): Promise<void> {
    await this.settleAuto();
    const watch = this.active ?? this.autoSeats[0] ?? 0;
    await this.show(watch);
    await this.ui?.onSeat?.(watch);
  }

  /** Switches the watched seat in AI vs AI spectator mode. */
  async watchSeat(seat: number): Promise<void> {
    await this.show(seat);
    await this.ui?.onSeat?.(seat);
  }

  /** A command from the seat whose view is on screen; its batch updates the store. */
  async submit(seat: number, cmd: Command): Promise<HotseatReply> {
    const reply = await this.core.hotseatSubmit(seat, cmd);
    if (reply.t === "Ok" && this.active === seat) {
      const own = reply.batches.find((b) => b.seat === seat);
      if (own) this.store.applyView(own.patch.ops);
      await this.showHud(seat);
    }
    return reply;
  }

  /**
   * The seat has ended its turn: the store is cleared and the handover screen shows the next human
   * seat. A single human simply gets its own view back.
   */
  async endTurn(seat: number): Promise<HotseatReply> {
    const reply = await this.core.hotseatTurnReady(seat);
    if (reply.t !== "Ok") return reply;
    await this.settleAuto();
    this.store.load(EMPTY_VIEW);
    this.hud?.show(null);
    this.active = null;
    this.pending = this.nextHuman(seat);
    await this.ui?.onSeat?.(null);
    const nextState: { seat: number; wizardName?: string; bannerColour?: string } = { seat: this.pending };
    const wizardName = this.ui?.names?.[this.pending];
    const bannerColour = this.ui?.colours?.[this.pending];
    if (wizardName) nextState.wizardName = wizardName;
    if (bannerColour) nextState.bannerColour = bannerColour;
    this.handover.update(nextState);
    return reply;
  }

  /** The next human confirmed it is their seat: the view swaps to that seat's own view. */
  async continue(): Promise<void> {
    if (this.pending === null) return;
    const seat = this.pending;
    this.pending = null;
    await this.showView(seat);
    await this.ui?.onSeat?.(seat);
    this.handover.update(null);
    await this.showHud(seat);
  }

  /**
   * Ends the turn for every auto seat whose turn it is, until no auto seat can act. A seat that is
   * not awaited is refused, which changes nothing, so each pass just offers the ready to all of them.
   */
  private async settleAuto(): Promise<void> {
    if (this.ai) {
      if (this.autoSeats.length > 0) await this.ai.playTurn();
      return;
    }
    let moved = true;
    while (moved) {
      moved = false;
      for (const seat of this.autoSeats) {
        const reply = await this.core.hotseatTurnReady(seat);
        if (reply.t === "Ok") moved = true;
      }
    }
  }

  private async showView(seat: number): Promise<void> {
    const view = await this.core.hotseatSeatView(seat);
    this.store.load(view ?? EMPTY_VIEW);
    this.active = seat;
  }

  private async show(seat: number): Promise<void> {
    await this.showView(seat);
    await this.showHud(seat);
  }

  private async showHud(seat: number): Promise<void> {
    if (this.hud) this.hud.show(await this.core.hotseatSeatHud(seat));
  }

  private nextHuman(seat: number): number {
    const after = this.humans.find((s) => s > seat);
    return after ?? this.humans[0] ?? seat;
  }
}
