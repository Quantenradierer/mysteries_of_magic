// T-830b (SYS-02, UI-06): the procedural audio engine over a mocked AudioContext.
import { describe, expect, it, vi } from "vitest";
import {
  AudioEngine,
  BATTLE_TRACKS,
  OVERLAND_TRACKS,
  TITLE_TRACK,
  type AudioSettings,
  type BiquadFilterLike,
  type ContextLike,
  type DelayLike,
  type GainLike,
  type OscillatorLike,
  type StereoPannerLike,
  type ThemeScore,
} from "../src/audio";

function param() {
  return {
    value: 1,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    cancelScheduledValues() {},
  };
}

function mockContext() {
  const oscs: OscillatorLike[] = [];
  const gains: GainLike[] = [];
  const ctx: ContextLike = {
    currentTime: 0,
    state: "suspended",
    destination: {},
    createOscillator() {
      const o: OscillatorLike = {
        type: "sine",
        frequency: param(),
        onended: null,
        connect() {},
        disconnect() {},
        start() {},
        stop() {
          // The browser fires `ended` after the stop time; the mock fires it at once.
          queueMicrotask(() => o.onended?.());
        },
      };
      oscs.push(o);
      return o;
    },
    createGain() {
      const g: GainLike = { gain: param(), connect() {}, disconnect() {} };
      gains.push(g);
      return g;
    },
    async resume() {
      ctx.state = "running";
    },
  };
  return { ctx, oscs, gains };
}

/** The gain nodes in creation order: the master, then the effects, background and event channels (T-889). */
export function channels(m: { gains: GainLike[] }): { master: GainLike; sfx: GainLike; bg: GainLike; ev: GainLike } {
  const [master, sfx, bg, ev] = m.gains;
  return { master: master!, sfx: sfx!, bg: bg!, ev: ev! };
}

const settings = (over: Partial<AudioSettings["toggles"]> = {}, effects = 100, music = 100, master = 100): AudioSettings => ({
  toggles: { sound_effects: true, background_music: true, event_music: true, ...over },
  sound: { master, effects, music },
});

describe("audio engine", () => {
  it("defers playback until the first gesture, then plays", () => {
    const m = mockContext();
    const e = new AudioEngine(() => m.ctx);
    e.setSettings(settings());
    e.playSfx("click");
    expect(m.oscs).toHaveLength(0);
    e.unlock();
    expect(e.isUnlocked).toBe(true);
    e.playSfx("click");
    expect(m.oscs.length).toBeGreaterThan(0);
  });

  it("starts the wanted theme on unlock and is a no-op without an AudioContext", () => {
    const m = mockContext();
    const e = new AudioEngine(() => m.ctx);
    e.setSettings(settings());
    e.setTheme("overland");
    expect(e.theme).toBeUndefined();
    e.unlock();
    expect(e.theme).toBe("overland");
    const none = new AudioEngine(() => undefined);
    none.setSettings(settings());
    none.unlock();
    none.playSfx("chime");
    none.playStinger("ending");
    none.setTheme("battle");
    expect(none.isUnlocked).toBe(false);
    expect(none.activeNodes).toBe(0);
  });

  it("respects toggles and volume scaling in real time", () => {
    const m = mockContext();
    const e = new AudioEngine(() => m.ctx);
    e.setSettings(settings({}, 40, 70));
    e.unlock();
    // T-889: the master gain is first, then the effects, background and event channels.
    const { master, sfx, bg, ev } = channels(m);
    expect(master.gain.value).toBe(1);
    expect(sfx.gain.value).toBe(0.4);
    expect(bg.gain.value).toBe(0.7);
    expect(ev.gain.value).toBe(0.7);
    e.setSettings(settings({ sound_effects: false, event_music: false }, 40, 70));
    expect(sfx.gain.value).toBe(0);
    expect(ev.gain.value).toBe(0);
    const before = m.oscs.length;
    e.playSfx("melee");
    e.playStinger("conquest");
    expect(m.oscs.length).toBe(before);
    e.setSettings(settings({}, 40, 0));
    e.playStinger("event");
    expect(m.oscs.length).toBe(before);
  });

  it("scales the sfx-bus and the music gains by the master volume (T-889)", () => {
    const m = mockContext();
    const e = new AudioEngine(() => m.ctx);
    e.setSettings(settings({}, 50, 80, 50));
    e.unlock();
    const { master, sfx, bg, ev } = channels(m);
    expect(master.gain.value).toBe(0.5);
    expect(sfx.gain.value).toBe(0.5);
    expect(bg.gain.value).toBe(0.8);
    expect(ev.gain.value).toBe(0.8);
    // A drag of the master slider only moves the master gain, live.
    e.setSettings(settings({}, 50, 80, 25));
    expect(master.gain.value).toBe(0.25);
    expect(sfx.gain.value).toBe(0.5);
    // A master of 0 silences everything: no cue is built at all.
    e.setSettings(settings({}, 50, 80, 0));
    const quiet = m.oscs.length;
    e.playSfx("click");
    e.playStinger("announcement");
    expect(m.oscs.length).toBe(quiet);
    // A record without a master (an older MAGIC.SET) is read as 100.
    e.setSettings({ toggles: {}, sound: { effects: 100, music: 100 } });
    expect(master.gain.value).toBe(1);
  });

  it("plays harmonized stingers when event music is on and cleans up", async () => {
    const m = mockContext();
    const e = new AudioEngine(() => m.ctx);
    e.setSettings(settings());
    e.unlock();
    e.playStinger("announcement");
    expect(m.oscs.length).toBeGreaterThan(3);
    await Promise.resolve();
    await Promise.resolve();
    expect(e.activeNodes).toBe(4);
  });

  it("keeps background and event music off by default", () => {
    const m = mockContext();
    const e = new AudioEngine(() => m.ctx);
    e.unlock();
    e.setTheme("overland");
    e.playStinger("event");
    expect(e.theme).toBeUndefined();
    expect(m.oscs).toHaveLength(0);
    expect(e.activeNodes).toBe(4);
  });

  it("supports title/overland/battle themes, sequencer bars, and dispose()", async () => {
    vi.useFakeTimers();
    try {
      const m = mockContext();
      const e = new AudioEngine(() => m.ctx);
      e.setSettings(settings());
      e.unlock();
      e.setTheme("title");
      expect(e.theme).toBe("title");
      const oscCountBeforeBar = m.oscs.length;
      vi.advanceTimersByTime(25);
      expect(m.oscs.length).toBeGreaterThan(oscCountBeforeBar);
      e.setTheme("overland");
      expect(e.theme).toBe("overland");
      vi.advanceTimersByTime(25);
      e.dispose();
      expect(e.theme).toBeUndefined();
      expect(e.isUnlocked).toBe(false);
      expect(e.activeNodes).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses filters, stereo panning, delay reverb, and stinger ducking when supported", async () => {
    vi.useFakeTimers();
    try {
      const base = mockContext();
      const filters: BiquadFilterLike[] = [];
      const delays: DelayLike[] = [];
      const panners: StereoPannerLike[] = [];
      const richCtx: ContextLike = {
        ...base.ctx,
        createBiquadFilter() {
          const f: BiquadFilterLike = { type: "lowpass", frequency: param(), Q: param(), connect() {}, disconnect() {} };
          filters.push(f);
          return f;
        },
        createDelay() {
          const d: DelayLike = { delayTime: param(), connect() {}, disconnect() {} };
          delays.push(d);
          return d;
        },
        createStereoPanner() {
          const p: StereoPannerLike = { pan: param(), connect() {}, disconnect() {} };
          panners.push(p);
          return p;
        },
      };
      const e = new AudioEngine(() => richCtx);
      e.setSettings(settings());
      e.unlock();
      e.setTheme("overland");
      vi.advanceTimersByTime(25);
      expect(filters.length).toBeGreaterThan(0);
      expect(delays.length).toBe(2);
      expect(panners.length).toBeGreaterThan(0);
      e.playStinger("conquest");
      vi.advanceTimersByTime(1600);
      e.dispose();
      expect(e.activeNodes).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("switches themes without leaking nodes", async () => {
    const m = mockContext();
    const e = new AudioEngine(() => m.ctx);
    e.setSettings(settings());
    e.unlock();
    e.setTheme("overland");
    const one = e.activeNodes;
    for (let i = 0; i < 5; i++) {
      e.setTheme(i % 2 ? "overland" : "battle");
      await Promise.resolve();
      await Promise.resolve();
    }
    expect(e.activeNodes).toBe(one);
    e.setSettings(settings({ background_music: false }));
    await Promise.resolve();
    await Promise.resolve();
    expect(e.theme).toBeUndefined();
    expect(e.activeNodes).toBe(4);
  });

  it("provides 10 musically distinct overland tracks and 10 distinct battle tracks", () => {
    expect(TITLE_TRACK.theme).toBe("title");
    expect(OVERLAND_TRACKS).toHaveLength(10);
    expect(BATTLE_TRACKS).toHaveLength(10);

    const assertDistinctPool = (pool: readonly ThemeScore[], expectedTheme: "overland" | "battle") => {
      const ids = new Set(pool.map((t) => t.id));
      const modes = new Set(pool.map((t) => t.mode));
      const bpms = new Set(pool.map((t) => t.bpm));
      const meters = new Set(pool.map((t) => t.beatsPerBar));
      const chords = new Set(pool.map((t) => t.chord.map((f) => f.toFixed(2)).join(",")));
      const leads = new Set(
        pool.map((t) => t.bars.flatMap((b) => b.lead.map((n) => `${n[1]}:${n[3] ?? ""}`)).join("|")),
      );
      const padInsts = new Set(pool.map((t) => t.padInst));

      expect(ids.size).toBe(10);
      expect(modes.size).toBe(10);
      expect(bpms.size).toBeGreaterThanOrEqual(8);
      expect(meters.size).toBeGreaterThanOrEqual(3);
      expect(chords.size).toBe(10);
      expect(leads.size).toBe(10);
      expect(padInsts.size).toBeGreaterThanOrEqual(3);

      for (const track of pool) {
        expect(track.theme).toBe(expectedTheme);
        expect(track.bars.length).toBeGreaterThanOrEqual(3);
        expect(track.bpm).toBeGreaterThan(50);
        for (const bar of track.bars) {
          expect(bar.pad.length).toBeGreaterThanOrEqual(3);
          expect(bar.bass.length).toBeGreaterThanOrEqual(1);
          expect(bar.lead.length).toBeGreaterThanOrEqual(1);
          if (expectedTheme === "battle") {
            expect(bar.drums?.length ?? 0).toBeGreaterThanOrEqual(1);
          }
        }
      }
    };

    assertDistinctPool(OVERLAND_TRACKS, "overland");
    assertDistinctPool(BATTLE_TRACKS, "battle");
  });

  it("rotates through all 10 overland and 10 battle tracks without immediate repeats", async () => {
    const m = mockContext();
    let seed = 1;
    const detRng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const e = new AudioEngine(() => m.ctx, detRng);
    e.setSettings(settings());
    e.unlock();

    const seenOverland: string[] = [];
    const seenBattle: string[] = [];

    for (let i = 0; i < 12; i++) {
      e.setTheme("overland");
      expect(e.trackId).toBeDefined();
      seenOverland.push(e.trackId!);
      await Promise.resolve();

      e.setTheme("battle");
      expect(e.trackId).toBeDefined();
      seenBattle.push(e.trackId!);
      await Promise.resolve();
    }

    // First 10 plays of each theme cover all 10 unique tracks.
    expect(new Set(seenOverland.slice(0, 10)).size).toBe(10);
    expect(new Set(seenBattle.slice(0, 10)).size).toBe(10);

    // No track repeats immediately on bag refill.
    for (let i = 1; i < seenOverland.length; i++) {
      expect(seenOverland[i]).not.toBe(seenOverland[i - 1]);
    }
    for (let i = 1; i < seenBattle.length; i++) {
      expect(seenBattle[i]).not.toBe(seenBattle[i - 1]);
    }

    e.dispose();
    expect(e.activeNodes).toBe(0);
  });

  it("automatically rotates to a different track when a track finishes its bar cycle", async () => {
    vi.useFakeTimers();
    try {
      const m = mockContext();
      const e = new AudioEngine(() => m.ctx, () => 0.42);
      e.setSettings(settings());
      e.unlock();
      e.setTheme("battle");
      const firstId = e.trackId!;
      const firstTrack = BATTLE_TRACKS.find((t) => t.id === firstId)!;
      const barMs = Math.round(firstTrack.beatsPerBar * (60 / firstTrack.bpm) * 1000);
      const totalBars = firstTrack.bars.length * firstTrack.loops;

      // Advance past the initial 15ms delay + all bars of the first track + one more bar trigger.
      vi.advanceTimersByTime(25 + totalBars * barMs);
      await Promise.resolve();
      await Promise.resolve();

      expect(e.theme).toBe("battle");
      expect(e.trackId).toBeDefined();
      expect(e.trackId).not.toBe(firstId);

      e.dispose();
      expect(e.activeNodes).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
