// The battlefield's on-demand animation scheduler (T-830a, design). The canvas is drawn on demand
// and its ticker stays stopped; the scheduler starts it only while an animation runs and stops it
// when the last one ends. Animations are pure tweens: a progress 0..1 handed to a frame callback.
// When the matching setting is off, or there is no ticker (headless), an animation completes at
// once: one frame at progress 1, then done, and the ticker never starts.

/** The animation kinds; the first three follow `movement_animations`, the others `spell_animations`. */
export const AnimKind = { Walk: 0, Melee: 1, Ranged: 2, Spell: 3, Breach: 4, Damage: 5 } as const;
export type AnimKind = (typeof AnimKind)[keyof typeof AnimKind];

/** Default duration of each kind at normal speed, in milliseconds. */
export const ANIM_MS: Record<AnimKind, number> = { 0: 260, 1: 220, 2: 300, 3: 420, 4: 360, 5: 700 };

export interface AnimSettings {
  movement: boolean;
  spells: boolean;
  /** Playback speed multiplier; 1 is normal, larger is faster. Zero or less completes at once. */
  speed: number;
}

/** What the scheduler drives: the Pixi ticker's start and stop. */
export interface TickerLike {
  start(): void;
  stop(): void;
}

interface Running {
  kind: AnimKind;
  elapsed: number;
  duration: number;
  frame(progress: number): void;
  done?(): void;
}

export class AnimationScheduler {
  private running: Running[] = [];
  settings: AnimSettings = { movement: true, spells: true, speed: 1 };

  constructor(private readonly ticker: TickerLike | undefined) {}

  /** Whether any animation is still running. */
  get busy(): boolean {
    return this.running.length > 0;
  }

  /**
   * Starts an animation; completes it at once when its setting is off, the speed is zero or there is no ticker.
   * `stretch` makes it that many times as long as its kind usually is.
   */
  play(kind: AnimKind, frame: (progress: number) => void, done?: () => void, stretch = 1): void {
    const on = kind <= AnimKind.Ranged ? this.settings.movement : this.settings.spells;
    if (!on || this.settings.speed <= 0 || !this.ticker) {
      frame(1);
      done?.();
      return;
    }
    const wasIdle = this.running.length === 0;
    this.running.push({ kind, elapsed: 0, duration: (ANIM_MS[kind] * stretch) / this.settings.speed, frame, done });
    frame(0);
    if (wasIdle) this.ticker.start();
  }

  /** Advances every animation by `dtMs`; stops the ticker when the last one finishes. */
  tick(dtMs: number): void {
    const finished: Running[] = [];
    for (const a of this.running) {
      a.elapsed += dtMs;
      const p = Math.min(1, a.elapsed / a.duration);
      a.frame(p);
      if (p >= 1) finished.push(a);
    }
    if (finished.length > 0) {
      this.running = this.running.filter((a) => !finished.includes(a));
      if (this.running.length === 0) this.ticker?.stop();
      for (const a of finished) a.done?.();
    }
  }

  /** Completes every running animation now (the Skip button, a closed battle). */
  finish(): void {
    this.tick(Number.MAX_SAFE_INTEGER);
  }
}
