// The battle log (T-045): the results of each act, played one line at a time at the chosen speed and
// skippable. The strike lines come from the difference between two battle views, so the page reads
// no rule to show them: the core's views say what changed.
import type { BattleView } from "client-sdk";

/** The playback speeds: the index of each speed in `DELAY_MS`, and its label key on the screen. */
export const Speed = { Slow: 0, Normal: 1, Fast: 2, Instant: 3 } as const;
export type Speed = (typeof Speed)[keyof typeof Speed];

/** The pause after each line, in milliseconds, by speed. */
export const DELAY_MS: readonly number[] = [900, 400, 120, 0];

/** One line of the battle log: an i18n key and the values it takes. */
export type StrikeLine =
  | { key: "battle/log/figures"; unit: number; figures: number }
  | { key: "battle/log/wounded"; unit: number; health: number }
  | { key: "battle/log/unhurt"; unit: number }
  | { key: "battle/log/fell"; unit: number };

/**
 * What an act changed: a stack that lost figures, one that lost only health, and a stack that fell. A stack in `struck`
 * that lost nothing gets a line too, so a blow without effect is not silent. Nothing without a view before.
 */
export function strikeLines(before: BattleView | undefined, after: BattleView | undefined, struck: readonly number[] = []): StrikeLine[] {
  if (!before || !after) return [];
  const lines: StrikeLine[] = [];
  for (const c of before.combatants) {
    const now = after.combatants.find((a) => a.unit === c.unit);
    const health = now ? (c.figures - now.figures) * Math.max(1, c.hits) + now.wounds - c.wounds : 0;
    if (!now) lines.push({ key: "battle/log/fell", unit: c.unit });
    else if (now.figures < c.figures) lines.push({ key: "battle/log/figures", unit: c.unit, figures: now.figures });
    else if (health > 0) lines.push({ key: "battle/log/wounded", unit: c.unit, health });
    else if (struck.includes(c.unit)) lines.push({ key: "battle/log/unhurt", unit: c.unit });
  }
  return lines;
}

export interface PlaybackOptions<T> {
  /** Shows one item, or nothing when the queue is empty or skipped. */
  show(item: T | undefined): void;
  /** Called once when the queue runs out or is skipped. */
  done?(): void;
  /** Runs `fn` after `ms`; returns a cancel function. Injected so tests need no timers. */
  schedule?(fn: () => void, ms: number): () => void;
}

/** A queue of items shown one by one at the chosen speed; `skip` shows them all at once. */
export class Playback<T> {
  private queue: T[] = [];
  private speed: Speed = Speed.Normal;
  private cancel: (() => void) | undefined;
  private running = false;
  private readonly schedule: (fn: () => void, ms: number) => () => void;

  constructor(private readonly options: PlaybackOptions<T>) {
    this.schedule = options.schedule ?? ((fn, ms) => {
      const id = setTimeout(fn, ms);
      return () => clearTimeout(id);
    });
  }

  setSpeed(speed: Speed): void {
    this.speed = speed;
  }

  /** Adds items to the end of the queue and starts showing them if the queue was idle. */
  push(items: T[]): void {
    this.queue.push(...items);
    if (!this.running && this.queue.length > 0) this.advance();
  }

  /** Shows the rest of the queue at once and reports it done. */
  skip(): void {
    this.cancel?.();
    this.cancel = undefined;
    const was = this.running || this.queue.length > 0;
    this.queue = [];
    this.running = false;
    this.options.show(undefined);
    if (was) this.options.done?.();
  }

  /** Whether items are still waiting to be shown. */
  busy(): boolean {
    return this.running;
  }

  private advance(): void {
    const next = this.queue.shift();
    if (next === undefined) {
      this.running = false;
      this.options.show(undefined);
      this.options.done?.();
      return;
    }
    this.running = true;
    this.options.show(next);
    this.cancel = this.schedule(() => this.advance(), DELAY_MS[this.speed] ?? 0);
  }
}
