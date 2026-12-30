// The AI Worker pool (T-118a, T-118a1, design; architecture §8, "Time budgets"). Every AI seat plans
// in a Worker that holds an `AiHandle` (`src/wasm-ai`, built by `pnpm wasm:ai`); the game stays in the
// core Worker, behind `AiGameHost`. The page only moves bytes: no rule and no planning runs here.
//
// A turn is played in rounds, the same rounds as `mysteries_ai::parallel` (T-118):
//   1. each Worker takes the batches its seats were sent and plans one command per active seat, all
//      Workers at once;
//   2. the host applies the commands in seat order, one by one. A command the host refuses, and that
//      was the first of its round, ends that seat's turn; a later refusal may be a stale plan, so the
//      seat plans again next round from the newer view;
//   3. the accepted batches are the next round's observations.
// The result depends on neither the number of Workers nor the timing: a Worker's answer is a function
// of its seats' views, and the host sees the commands in seat order.
//
// Wall-clock budget: when `budgetMs` has passed the pool plans no more; the seats that have not finished
// end their turn with the commands already applied (the hard limit of §8). The `TurnReport` says so.
import { decode, encode } from "@msgpack/msgpack";
import type { HotseatReply, SeatViewWire } from "client-sdk";
import tokens from "./ai-tokens.json";

/** What the pool needs of the game: the hotseat inputs of `CoreClient`. */
export interface AiGameHost {
  submit(seat: number, cmd: unknown): Promise<HotseatReply>;
  turnReady(seat: number): Promise<HotseatReply>;
}

/** One seat's work in one round: the batches to take into its view, then whether it plans. */
export interface SeatJob {
  seat: number;
  observe: Uint8Array[];
  plan: boolean;
}

/** What a seat's job answered: the command it sends, or `null` when it is finished. */
export interface SeatResult {
  seat: number;
  cmd: unknown | null;
}

/** A place AI seats plan: a Worker (`WorkerAi`), or this thread (`InlineAi`). */
export interface AiWorker {
  /** Starts the seat from its setup bytes (MessagePack `SetupWire`). */
  init(seat: number, setup: Uint8Array): Promise<void>;
  /** `attitudes` is the MessagePack `AttitudeWire` (hostility and hidden relations) synced before the turn. */
  beginTurn(seat: number, seed: string, work: number, attitudes?: Uint8Array): Promise<void>;
  /** The jobs of one round, in seat order, answered in the same order. */
  round(jobs: SeatJob[]): Promise<SeatResult[]>;
  terminate(): void;
}

/** The `AiHandle` surface the runner needs (`src/wasm-ai/mysteries_wasm.d.ts`). */
export interface AiHandleLike {
  observe(bytes: Uint8Array): void;
  beginTurn(seed: string, work: number): void;
  syncAttitudes?(bytes: Uint8Array): void;
  nextCommand(): Uint8Array;
}

/** Runs seats on the handles it is given: the body of a Worker, and the inline fallback. */
export class AiSeatRunner {
  private readonly handles = new Map<number, AiHandleLike>();
  constructor(private readonly make: (setup: Uint8Array) => AiHandleLike) {}

  init(seat: number, setup: Uint8Array): void {
    this.handles.set(seat, this.make(setup));
  }

  beginTurn(seat: number, seed: string, work: number, attitudes?: Uint8Array): void {
    const handle = this.handle(seat);
    if (attitudes) handle.syncAttitudes?.(attitudes);
    handle.beginTurn(seed, work);
  }

  round(jobs: SeatJob[]): SeatResult[] {
    const out: SeatResult[] = [];
    for (const job of jobs) {
      const handle = this.handle(job.seat);
      for (const batch of job.observe) handle.observe(batch);
      if (!job.plan) continue;
      const step = decode(handle.nextCommand()) as { cmd: unknown | null };
      out.push({ seat: job.seat, cmd: step.cmd });
    }
    return out;
  }

  private handle(seat: number): AiHandleLike {
    const handle = this.handles.get(seat);
    if (!handle) throw new Error(`no AI handle for seat ${seat}`);
    return handle;
  }
}

/** Plans on the calling thread: the fallback when no Worker can be made. */
export class InlineAi implements AiWorker {
  constructor(private readonly runner: AiSeatRunner) {}
  init(seat: number, setup: Uint8Array): Promise<void> {
    this.runner.init(seat, setup);
    return Promise.resolve();
  }
  beginTurn(seat: number, seed: string, work: number, attitudes?: Uint8Array): Promise<void> {
    this.runner.beginTurn(seat, seed, work, attitudes);
    return Promise.resolve();
  }
  round(jobs: SeatJob[]): Promise<SeatResult[]> {
    return Promise.resolve(this.runner.round(jobs));
  }
  terminate(): void {}
}

/** Requests to an AI Worker and its answers (`ai.worker.ts`). */
export type AiRequest =
  | { id: number; t: "init"; seat: number; setup: Uint8Array }
  | { id: number; t: "beginTurn"; seat: number; seed: string; work: number; attitudes?: Uint8Array }
  | { id: number; t: "round"; jobs: SeatJob[] };
export type AiAnswer = { id: number; ok: true; results?: SeatResult[] } | { id: number; ok: false; error: string };

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;

/** An AI Worker behind `postMessage`. */
export class WorkerAi implements AiWorker {
  private next = 1;
  private readonly waiting = new Map<number, { ok: (a: AiAnswer & { ok: true }) => void; fail: (e: Error) => void }>();

  constructor(private readonly worker: Worker) {
    worker.onmessage = (e: MessageEvent<AiAnswer>) => {
      const w = this.waiting.get(e.data.id);
      if (!w) return;
      this.waiting.delete(e.data.id);
      if (e.data.ok) w.ok(e.data);
      else w.fail(new Error(e.data.error));
    };
    worker.onerror = (e) => {
      const error = new Error(e.message || tokens.workerFailed);
      for (const w of this.waiting.values()) w.fail(error);
      this.waiting.clear();
    };
  }

  private call(req: WithoutId<AiRequest>): Promise<AiAnswer & { ok: true }> {
    const id = this.next++;
    return new Promise((ok, fail) => {
      this.waiting.set(id, { ok, fail });
      this.worker.postMessage({ ...req, id });
    });
  }

  init(seat: number, setup: Uint8Array): Promise<void> {
    return this.call({ t: "init", seat, setup }).then(() => undefined);
  }
  beginTurn(seat: number, seed: string, work: number, attitudes?: Uint8Array): Promise<void> {
    return this.call({ t: "beginTurn", seat, seed, work, attitudes }).then(() => undefined);
  }
  round(jobs: SeatJob[]): Promise<SeatResult[]> {
    return this.call({ t: "round", jobs }).then((a) => a.results ?? []);
  }
  terminate(): void {
    this.worker.terminate();
    // A terminated Worker never answers: fail what waits, so no promise is left pending.
    const error = new Error(tokens.workerFailed);
    for (const w of this.waiting.values()) w.fail(error);
    this.waiting.clear();
  }
}

/**
 * How many Workers to start for `seats` AI seats: one per seat, at most `hardwareConcurrency - 1` so
 * the page keeps a core, and at least one (§8). `hardwareConcurrency` unknown counts as 2.
 */
export function workerCount(seats: number, hardwareConcurrency: number | undefined): number {
  const cores = hardwareConcurrency && hardwareConcurrency > 0 ? hardwareConcurrency : 2;
  return Math.max(1, Math.min(seats, cores - 1));
}

/**
 * Makes up to `count` Workers with `make`. A Worker that cannot be made ends the list: fewer Workers.
 * The list may be empty; the caller then plans on its own thread (`InlineAi`).
 */
export function makeWorkers(count: number, make: () => AiWorker): AiWorker[] {
  const out: AiWorker[] = [];
  for (let i = 0; i < count; i++) {
    try {
      out.push(make());
    } catch {
      break;
    }
  }
  return out;
}

/** The turn seed of a seat: any fixed function of the turn and the seat, so every run plans alike. */
export function turnSeed(turn: number, seat: number): string {
  return String(BigInt(turn) * 1_000_003n + BigInt(seat) + 1n);
}

export interface PoolOptions {
  /** Work units per seat and turn (`Budget.work_left`). */
  workPerTurn: number;
  /** Wall-clock budget of one AI turn in ms; `undefined` for none (tests that count hashes). */
  budgetMs?: number;
  /** The clock in ms; `performance.now` by default. */
  now?: () => number;
  /** A bound on rounds per turn, so a runaway ends. */
  maxRounds?: number;
  /**
   * The seat's hostility and hidden relations for this turn, as a MessagePack `AttitudeWire`
   * (`attitudeBytes`); `null` or absent keeps what the AI had (T-808a).
   */
  attitudes?: (seat: number) => Uint8Array | null | Promise<Uint8Array | null>;
}

export interface TurnReport {
  rounds: number;
  /** Commands the host accepted. */
  commands: number;
  /** Commands the host refused. */
  refused: number;
  /** The wall-clock budget ran out before every seat finished. */
  timedOut: boolean;
  ms: number;
  workers: number;
  /** The game's state hash after the turn, from the last batch (decimal string). */
  hash: string;
}

type Batch = { seat: number; patch: unknown; events: unknown[]; hash: string };

export class AiPool {
  private readonly of = new Map<number, AiWorker>();
  private readonly pending = new Map<number, Uint8Array[]>();
  private lastHash = "";
  private turn = 0;
  private disposed = false;

  /** `seats` are the AI seats, in seat order; seat `i` goes to Worker `i mod workers.length`. */
  constructor(
    private readonly workers: AiWorker[],
    private readonly host: AiGameHost,
    private readonly seats: number[],
    private readonly opts: PoolOptions,
  ) {
    if (workers.length === 0) throw new Error("an AI pool needs a Worker");
    seats.forEach((seat, i) => this.of.set(seat, workers[i % workers.length]));
  }

  /** Starts every seat: `setupFor` gives the MessagePack `SetupWire` of a seat. */
  async start(setupFor: (seat: number) => Uint8Array | Promise<Uint8Array>): Promise<void> {
    await Promise.all(this.seats.map(async (seat) => this.of.get(seat)!.init(seat, await setupFor(seat))));
  }

  /** Stops every Worker; promises still waiting on one fail. Safe to call twice. */
  terminate(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const w of this.workers) w.terminate();
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  /**
   * Plays one turn of every AI seat, then ends each seat's turn. A host that lets one seat act at a
   * time (hotseat, the sequential scheduler) refuses the others with `not_your_turn`: those seats wait
   * until the seat before them has ended its turn, then plan again on their newer view.
   */
  async playTurn(): Promise<TurnReport> {
    if (this.disposed) throw new Error(tokens.workerFailed);
    this.turn += 1;
    const now = this.opts.now ?? (() => performance.now());
    const t0 = now();
    const report = { rounds: 0, commands: 0, refused: 0, timedOut: false };
    await Promise.all(
      this.seats.map(async (s) => {
        const attitudes = (await this.opts.attitudes?.(s)) ?? undefined;
        await this.of.get(s)!.beginTurn(s, turnSeed(this.turn, s), this.opts.workPerTurn, attitudes);
      }),
    );
    const deferred = new Set<number>();
    await this.drain(new Set(this.seats), deferred, report, t0, now);
    for (const seat of this.seats) {
      const reply = await this.host.turnReady(seat);
      if (reply.t === "Ok") this.take(reply.batches as Batch[]);
      if (deferred.size > 0 && !report.timedOut) {
        const next = new Set(deferred);
        deferred.clear();
        await this.drain(next, deferred, report, t0, now);
      }
    }
    return { ...report, ms: now() - t0, workers: this.workers.length, hash: this.lastHash };
  }

  /** Rounds until every seat in `active` is finished, refused first, deferred or out of budget. */
  private async drain(
    active: Set<number>,
    deferred: Set<number>,
    report: { rounds: number; commands: number; refused: number; timedOut: boolean },
    t0: number,
    now: () => number,
  ): Promise<void> {
    const maxRounds = this.opts.maxRounds ?? 100_000;
    while (active.size > 0) {
      if (this.opts.budgetMs !== undefined && now() - t0 >= this.opts.budgetMs) {
        report.timedOut = true;
        return;
      }
      if (report.rounds >= maxRounds) throw new Error(`the AI turn made no end in ${maxRounds} rounds`);
      report.rounds += 1;
      const results = await this.round(active);
      let fresh = true;
      for (const { seat, cmd } of results) {
        if (cmd === null) {
          active.delete(seat);
          continue;
        }
        const reply = await this.host.submit(seat, cmd);
        if (reply.t === "Ok") {
          fresh = false;
          report.commands += 1;
          this.take(reply.batches as Batch[]);
        } else if (reply.t === "Rejected" && reply.error === "not_your_turn") {
          active.delete(seat);
          deferred.add(seat);
        } else {
          report.refused += 1;
          // Planned from the current view and refused: the host ends the seat's turn. A refusal after
          // another seat's accepted command may be a stale plan, so the seat plans again.
          if (fresh) active.delete(seat);
        }
      }
    }
  }

  /** Gives each Worker its seats' batches and asks every active seat for a command. */
  private async round(active: Set<number>): Promise<SeatResult[]> {
    const jobsBy = new Map<AiWorker, SeatJob[]>();
    for (const seat of this.seats) {
      const observe = this.pending.get(seat) ?? [];
      const plan = active.has(seat);
      if (observe.length === 0 && !plan) continue;
      this.pending.delete(seat);
      const w = this.of.get(seat)!;
      const list = jobsBy.get(w) ?? [];
      list.push({ seat, observe, plan });
      jobsBy.set(w, list);
    }
    const answers = await Promise.all([...jobsBy].map(([w, jobs]) => w.round(jobs)));
    return answers.flat().sort((a, b) => a.seat - b.seat);
  }

  private take(batches: Batch[]): void {
    for (const b of batches) {
      this.lastHash = b.hash;
      if (!this.of.has(b.seat)) continue;
      const list = this.pending.get(b.seat) ?? [];
      list.push(new Uint8Array(encode({ patch: b.patch, events: b.events }, { useBigInt64: true })));
      this.pending.set(b.seat, list);
    }
  }
}

const TEST_PLANE = { key: "test:plane/main" };
/** The two planes of a Core game, which wrap east to west (WLD-01; `PLANE_KEYS` in mysteries-persist). */
const CORE_PLANE_KEYS = [tokens.solarius, tokens.lunarius];
const plane = (id: number, key: string, width: number, height: number, wrapX: boolean, wrapY = false) => ({ id, key, width, height, wrap_x: wrapX, wrap_y: wrapY, temporary: false });

/** The MessagePack `SetupWire` of a seat from the hotseat game's view of it. */
export function setupBytes(opts: {
  seat: number;
  width: number;
  height: number;
  fogSlots: number;
  seed: string;
  view: SeatViewWire;
  profile?: unknown;
  /** The game's plane (default: the test plane). */
  plane?: { key: string; wrapX?: boolean; wrapY?: boolean };
  /** Core content rows, their schema and the AI profile id (T-808): the ruleset comes from them. */
  content?: { rows: unknown[]; schema?: number; profileId: string };
}): Uint8Array {
  return new Uint8Array(
    encode({
      seat: opts.seat,
      planes: opts.content && !opts.plane ? CORE_PLANE_KEYS.map((key, id) => plane(id, key, opts.width, opts.height, true)) : [plane(0, opts.plane?.key ?? TEST_PLANE.key, opts.width, opts.height, opts.plane?.wrapX ?? false, opts.plane?.wrapY ?? false)],
      fog_slots: opts.fogSlots,
      seed: opts.seed,
      entities: opts.view.entities,
      terrain: opts.view.terrain,
      profile: opts.profile ?? {},
      ...(opts.content ? { content: opts.content.rows, ...(opts.content.schema === undefined ? {} : { content_schema: opts.content.schema }), profile_id: opts.content.profileId } : {}),
    }),
  );
}

/** The MessagePack `AttitudeWire` of a seat: its hostility toward and hidden relation with each wizard. */
export function attitudeBytes(hostility: [number, number][], hidden: [number, number][]): Uint8Array {
  return new Uint8Array(encode({ hostility, hidden }));
}
