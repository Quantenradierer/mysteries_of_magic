// The hotseat start from the page (T-690, LP-09): every wizard of a hotseat game is a local human,
// the core gets one `HotseatHandle` with those seats, and the session shows the handover screen
// between them. `main.ts` calls this from its start path; the Vitest test calls the same function.
import { builders, localHuman, SeatStore, type Command, type ControllerKind, type CoreClient, type HotseatReply, type StartGameRequest } from "client-sdk";
import { english } from "i18n";
import { mountHandover } from "ui";
import type { SeatHud } from "./hotseat-hud";
import { HotseatSession, type AiTurns, type HandoverScreen } from "./hotseat";

/** The controller kind of every seat in a hotseat game: a protocol token, one per local human. */
const HOTSEAT_CONTROLLER_TOKENS: ControllerKind[] = ["local"];

/** The elements the hotseat start mounts in: the handover host, and the map/screen it hides while up. */
export interface HotseatHosts {
  handover: HTMLElement;
  map: HTMLElement;
  /** The unified Playing HUD (`#screen`): hidden alongside `map` during handover (T-828a). */
  screen?: HTMLElement;
  /** The per-seat top bar (T-851), built once the seats exist; absent: no bar. */
  hud?: SeatHud;
  /** Builds the AI pool for the AI seats once the wizards exist (T-808a); absent: the core plays them. */
  ai?: (seats: number[]) => Promise<AiTurns | undefined>;
  /** Called when the active local seat switches (`null` while covered by handover, T-828a). */
  onSeat?(seat: number | null): Promise<void> | void;
  /** Optional wizard names by seat index for the styled handover card (T-828a). */
  names?: string[];
  /** Optional banner colours by seat index for the handover crest (T-828a). */
  colours?: string[];
}

/** Hotseat wizard bounds (T-196b, SET-03): 2 to 14 wizards total; AI is capped at 14 minus humans. */
export const MIN_HOTSEAT_WIZARDS = 2;
export const MAX_HOTSEAT_WIZARDS = 14;

/** The game the page starts: a seed, a size and one local human per wizard. */
export interface HotseatStart {
  seed: string;
  width: number;
  height: number;
  wizards: number;
  /** The seats set to auto in the new-game setup (T-048c1): the core answers their decisions. */
  auto?: number[];
  /** Explicit human count (T-196b, SET-03); defaults to `wizards - auto.length`. */
  humans?: number;
  /** Explicit AI count (T-196b, SET-03); capped at `14 - humans`. */
  ai?: number;
  /** AI vs AI spectator mode: all seats are AI (`humans = 0`). */
  spectate?: boolean;
  /**
   * A Core game (T-851): the single-player start request, built from the content rows. The core
   * then creates every wizard (the human seats are the ones not in `auto`), and the page sends no
   * `SetSeat` or `CreateWizard`. Absent: the toy core, one `CreateWizard` per seat.
   */
  core?: StartGameRequest;
}

/** Validates hotseat counts: at least 1 human, non-negative AI, and `humans + ai` in `[2, 14]`. */
export function validateHotseatCounts(start: Pick<HotseatStart, "wizards" | "auto" | "humans" | "ai" | "spectate">): void {
  const autoCount = start.auto?.length ?? 0;
  const humans = start.humans ?? start.wizards - autoCount;
  const ai = start.ai ?? autoCount;
  const total = humans + ai;
  const minHumans = start.spectate ? 0 : 1;
  const valid =
    Number.isInteger(humans) &&
    Number.isInteger(ai) &&
    humans >= minHumans &&
    ai >= 0 &&
    total >= MIN_HOTSEAT_WIZARDS &&
    total <= MAX_HOTSEAT_WIZARDS &&
    start.wizards === total;
  if (!valid) {
    throw new Error(english.t("ui/new-game/hotseat-cap", { max: MAX_HOTSEAT_WIZARDS, humans, maxAi: Math.max(0, MAX_HOTSEAT_WIZARDS - humans) }));
  }
}

/**
 * Starts a hotseat game in the core, creates each local human's wizard, and shows the first human's
 * view. The returned session takes the turns: its `endTurn` raises the handover on the page.
 */
export async function startHotseatGame(core: CoreClient, start: HotseatStart, hosts: HotseatHosts): Promise<HotseatSession> {
  validateHotseatCounts(start);
  const [localKind] = HOTSEAT_CONTROLLER_TOKENS;
  const controllers: [number, ControllerKind][] = Array.from({ length: start.wizards }, (_, seat) => [seat, localKind!]);
  const auto = start.auto ?? [];
  if (start.core) {
    const humans = start.spectate ? [] : controllers.map(([s]) => s).filter((seat) => !auto.includes(seat));
    await core.hotseatStartCore(start.spectate ? { ...start.core, spectate: true } : start.core, humans);
  } else {
    await core.hotseatInit({ seed: start.seed, width: start.width, height: start.height, debug: false, controllers });
    for (const seat of controllers.map(([s]) => s)) {
      await hotseatOk(core, seat, builders.SetSeat({ seat, controller: localHuman }));
      await hotseatOk(core, seat, builders.CreateWizard({ seat }));
    }
  }
  // With an AI pool the AI seats plan in Workers (T-808a); without one the core answers their decisions.
  const ai = hosts.ai ? await hosts.ai(auto) : undefined;
  if (!ai) {
    for (const seat of auto) {
      const reply = await core.hotseatSetAuto(seat, true);
      if (reply.t !== "Ok") throw new Error(english.t("map/refused", { reply: JSON.stringify(reply) }));
    }
  }

  // The handover screen is mounted once; the page's map is hidden while it is up (AT-MP-01).
  let session: HotseatSession | undefined;
  const mounted = mountHandover(hosts.handover, () => void session?.continue());
  const handover: HandoverScreen = {
    update(state) {
      hosts.map.hidden = state !== null;
      if (hosts.screen) hosts.screen.hidden = state !== null;
      mounted.update(state);
    },
  };
  session = new HotseatSession(core, controllers, new SeatStore(), handover, auto, ai, hosts.hud, {
    onSeat: hosts.onSeat,
    names: hosts.names,
    colours: hosts.colours,
  });
  await session.begin();
  return session;
}

/**
 * The page's one hotseat game (T-851): starting another game, or loading a save, ends it, which
 * stops its AI Workers. Starting replaces the previous game before the new one is built.
 */
export class HotseatSlot {
  private session: HotseatSession | undefined;

  get current(): HotseatSession | undefined {
    return this.session;
  }

  async start(core: CoreClient, start: HotseatStart, hosts: HotseatHosts): Promise<HotseatSession> {
    this.end();
    this.session = await startHotseatGame(core, start, hosts);
    return this.session;
  }

  /** Stops the game's AI Workers and forgets it. Safe to call with no game. */
  end(): void {
    this.session?.dispose();
    this.session = undefined;
  }
}

/** A command from a seat, which must be accepted (setup commands run in turn 1). */
async function hotseatOk(core: CoreClient, seat: number, cmd: Command): Promise<HotseatReply> {
  const reply = await core.hotseatSubmit(seat, cmd);
  if (reply.t !== "Ok") throw new Error(english.t("map/refused", { reply: JSON.stringify(reply) }));
  return reply;
}
