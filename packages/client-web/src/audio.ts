import data from "./audio-data.json";
import {
  BATTLE_TRACKS,
  INST_TOKENS,
  OVERLAND_TRACKS,
  TITLE_TRACK,
  hz,
  type Instrument,
  type Theme,
  type ThemeScore,
} from "./music-tracks";
// Clean-room procedural audio (T-830b; SYS-02, UI-06, design): every cue is synthesised with Web Audio
// oscillators, so no audio file is shipped. Three channels (SFX, background music, event music) each have
// a GainNode driven by the settings toggles and the 0-100 volume sliders. The context is created and
// resumed on the first user gesture (autoplay policy); without an AudioContext every call is a no-op.

export type SfxCue = "click" | "chime" | "march" | "melee" | "ranged" | "spell" | "city" | "victory" | "defeat";
export type StingerCue = "announcement" | "conquest" | "event" | "ending";
export { BATTLE_TRACKS, OVERLAND_TRACKS, TITLE_TRACK, type Instrument, type Theme, type ThemeScore };

/** The part of `Settings` the engine reads. */
export interface AudioSettings {
  toggles: { sound_effects?: boolean; background_music?: boolean; event_music?: boolean };
  /** Volumes in percent. `master` scales both channels (T-889); an absent master is 100. */
  sound: { master?: number; effects: number; music: number };
}

/** The Web Audio surface the engine uses; a test hands in a mock. */
export interface AudioParamLike {
  value: number;
  setValueAtTime(v: number, t: number): unknown;
  linearRampToValueAtTime(v: number, t: number): unknown;
  exponentialRampToValueAtTime?(v: number, t: number): unknown;
  cancelScheduledValues?(t: number): unknown;
}
export interface AudioNodeLike {
  connect(to: unknown): unknown;
  disconnect(): unknown;
}
export interface OscillatorLike extends AudioNodeLike {
  type: string;
  frequency: AudioParamLike;
  onended: (() => void) | null;
  start(t?: number): void;
  stop(t?: number): void;
}
export interface GainLike extends AudioNodeLike {
  gain: AudioParamLike;
}
export interface BiquadFilterLike extends AudioNodeLike {
  type: string;
  frequency: AudioParamLike;
  Q: AudioParamLike;
}
export interface DelayLike extends AudioNodeLike {
  delayTime: AudioParamLike;
}
export interface StereoPannerLike extends AudioNodeLike {
  pan: AudioParamLike;
}
export interface ContextLike {
  currentTime: number;
  state: string;
  destination: unknown;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
  createBiquadFilter?(): BiquadFilterLike;
  createDelay?(maxDelayTime?: number): DelayLike;
  createStereoPanner?(): StereoPannerLike;
  resume(): Promise<void>;
}
export type ContextFactory = () => ContextLike | undefined;

const FILTER_TOKENS = { lowpass: "lowpass" } as const;
const CHANNEL_TOKENS = { bg: "bg", ev: "ev" } as const;

interface Note {
  f: number;
  at: number;
  dur: number;
  type?: "sine" | "square" | "triangle" | "sawtooth";
  inst?: Instrument;
  gain?: number;
  to?: number;
  pan?: number;
}

const n = (f: number, at: number, dur: number, extra: Partial<Note> = {}): Note => ({ f, at, dur, ...extra });

const SFX: Record<SfxCue, Note[]> = {
  click: [n(180, 0, 0.06, { type: "square", gain: 0.3, to: 90 })],
  chime: [n(660, 0, 0.35, { gain: 0.5 }), n(880, 0.12, 0.45, { gain: 0.5 })],
  march: [n(90, 0, 0.08, { type: "triangle", to: 60 }), n(85, 0.18, 0.08, { type: "triangle", to: 55 })],
  melee: [n(220, 0, 0.14, { type: "sawtooth", gain: 0.6, to: 60 }), n(110, 0.02, 0.1, { type: "square", gain: 0.4, to: 50 })],
  ranged: [n(1100, 0, 0.16, { type: "triangle", gain: 0.4, to: 300 })],
  spell: [n(440, 0, 0.5, { gain: 0.4, to: 1320 }), n(660, 0.1, 0.5, { gain: 0.3, to: 1760 })],
  city: [n(392, 0, 0.2), n(494, 0.15, 0.2), n(587, 0.3, 0.35)],
  victory: [n(523, 0, 0.2), n(659, 0.18, 0.2), n(784, 0.36, 0.2), n(1047, 0.54, 0.5)],
  defeat: [n(330, 0, 0.3, { type: "triangle" }), n(247, 0.28, 0.3, { type: "triangle" }), n(165, 0.56, 0.6, { type: "triangle" })],
};

/** Harmonized fantasy stingers with layered bass, chord pad, and lead voice. */
const STINGERS: Record<StingerCue, Note[]> = {
  // Regal brass + celesta fanfare (C major): warm foundation + bright 5th/octave shimmer
  announcement: [
    n(hz(48), 0, 1.35, { inst: "bass", gain: 0.38 }),
    n(hz(60), 0, 1.25, { inst: "pad", gain: 0.2, pan: -0.25 }),
    n(hz(67), 0, 1.25, { inst: "pad", gain: 0.18, pan: 0.25 }),
    n(hz(67), 0, 0.26, { inst: "horn", gain: 0.34, pan: -0.1 }),
    n(hz(72), 0.22, 0.26, { inst: "horn", gain: 0.36, pan: 0.1 }),
    n(hz(76), 0.44, 0.85, { inst: "horn", gain: 0.4, pan: 0 }),
    n(hz(84), 0.46, 0.9, { inst: "bell", gain: 0.28, pan: 0.2 }),
  ],
  // Dark conquest cadence (Gm -> D): timpani + deep brass
  conquest: [
    n(hz(43), 0, 0.55, { inst: "timpani", gain: 0.5 }),
    n(hz(38), 0.48, 0.95, { inst: "timpani", gain: 0.55 }),
    n(hz(43), 0, 0.55, { inst: "bass", gain: 0.38 }),
    n(hz(38), 0.48, 1.1, { inst: "bass", gain: 0.42 }),
    n(hz(55), 0, 0.52, { inst: "horn", gain: 0.34, pan: -0.2 }),
    n(hz(58), 0, 0.52, { inst: "pad", gain: 0.22, pan: 0.2 }),
    n(hz(50), 0.48, 1.05, { inst: "horn", gain: 0.38, pan: -0.15 }),
    n(hz(57), 0.48, 1.05, { inst: "pad", gain: 0.22, pan: 0.2 }),
  ],
  // Arcane discovery / event (Bm7 -> F#m9 celesta & harp flourish)
  event: [
    n(hz(59), 0, 0.95, { inst: "pad", gain: 0.2, pan: -0.2 }),
    n(hz(66), 0, 0.95, { inst: "pad", gain: 0.18, pan: 0.2 }),
    n(hz(71), 0, 0.35, { inst: "harp", gain: 0.34, pan: -0.35 }),
    n(hz(74), 0.12, 0.35, { inst: "harp", gain: 0.34, pan: 0.15 }),
    n(hz(78), 0.24, 0.55, { inst: "bell", gain: 0.36, pan: -0.1 }),
    n(hz(85), 0.36, 0.75, { inst: "bell", gain: 0.32, pan: 0.3 }),
  ],
  // Grand ending cadence (F -> G -> Cmaj9)
  ending: [
    n(hz(41), 0, 0.55, { inst: "bass", gain: 0.38 }),
    n(hz(43), 0.5, 0.55, { inst: "bass", gain: 0.38 }),
    n(hz(36), 1.0, 1.6, { inst: "bass", gain: 0.44 }),
    n(hz(60), 0, 0.55, { inst: "horn", gain: 0.32, pan: -0.15 }),
    n(hz(64), 0.5, 0.55, { inst: "horn", gain: 0.34, pan: 0.15 }),
    n(hz(67), 1.0, 1.5, { inst: "horn", gain: 0.38, pan: 0 }),
    n(hz(72), 1.0, 1.6, { inst: "pad", gain: 0.24, pan: -0.25 }),
    n(hz(76), 1.02, 1.6, { inst: "pad", gain: 0.22, pan: 0.25 }),
    n(hz(86), 1.05, 1.5, { inst: "bell", gain: 0.26, pan: 0.15 }),
  ],
};

const FADE = 1.6;

interface ReverbBus {
  input: GainLike;
  nodes: AudioNodeLike[];
}

interface Voice {
  gain: GainLike;
  duck: GainLike;
  depth: GainLike;
  filter?: BiquadFilterLike;
  activeOscs: Set<OscillatorLike>;
  extraNodes: Set<AudioNodeLike>;
  noteCleanups: Set<() => void>;
  startTimer?: ReturnType<typeof setTimeout>;
  timer?: ReturnType<typeof setInterval>;
  barIndex: number;
}

export class AudioEngine {
  private ctx: ContextLike | undefined;
  private unlocked = false;
  private master: GainLike | undefined;
  private sfx: GainLike | undefined;
  private bg: GainLike | undefined;
  private ev: GainLike | undefined;
  private bgReverb: ReverbBus | undefined;
  private evReverb: ReverbBus | undefined;
  private duckTimer: ReturnType<typeof setTimeout> | undefined;
  private settings: AudioSettings = { toggles: { background_music: false, event_music: false }, sound: { master: 100, effects: 100, music: 100 } };
  private wanted: Theme | undefined;
  private playing: { theme: Theme; score: ThemeScore; voice: Voice } | undefined;
  private queues: Partial<Record<Theme, ThemeScore[]>> = {};
  private lastTrackId: Partial<Record<Theme, string>> = {};
  private voices = new Set<Voice>();
  private live = new Set<AudioNodeLike>();

  constructor(
    private readonly factory: ContextFactory,
    private readonly rng: () => number = Math.random,
  ) {}

  /** Number of oscillator and gain nodes still connected (tests check that themes do not leak). */
  get activeNodes(): number {
    return this.live.size;
  }

  /** The theme that is sounding (not merely wanted). */
  get theme(): Theme | undefined {
    return this.playing?.theme;
  }

  /** The unique ID of the currently playing track, if any. */
  get trackId(): string | undefined {
    return this.playing?.score.id;
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  setSettings(settings: AudioSettings): void {
    this.settings = settings;
    this.applyLevels();
    this.syncTheme();
  }

  /** Called on the first pointer or key gesture: creates and resumes the context. Never throws. */
  unlock(): void {
    if (this.unlocked) return;
    try {
      const ctx = this.factory();
      if (!ctx) return;
      this.ctx = ctx;
      this.unlocked = true;
      this.master = this.channel();
      this.sfx = this.subchannel(this.master);
      this.bg = this.subchannel(this.master);
      this.ev = this.subchannel(this.master);
      void ctx.resume?.()?.catch?.(() => undefined);
      this.applyLevels();
      this.syncTheme();
    } catch {
      this.ctx = undefined;
      this.unlocked = false;
    }
  }

  /** A short effect; dropped before the first gesture or when sound effects are off. */
  playSfx(cue: SfxCue): void {
    if (this.sfxLevel() > 0) this.playRawNotes(SFX[cue], this.sfx);
  }

  /** A short event-music stinger; ducks active background music briefly. */
  playStinger(cue: StingerCue): void {
    if (this.eventLevel() <= 0 || !this.ctx || !this.ev) return;
    const list = STINGERS[cue];
    const rev = this.ensureReverb(CHANNEL_TOKENS.ev);
    const t0 = this.ctx.currentTime;
    let maxEnd = 0;
    for (const note of list) {
      this.playInstrumentNote(note, this.ev, t0, undefined, rev);
      maxEnd = Math.max(maxEnd, note.at + note.dur);
    }
    this.duckBackground(maxEnd);
  }

  /** Sets the looping background theme (undefined for none); a change crossfades. */
  setTheme(theme: Theme | undefined): void {
    this.wanted = theme;
    this.syncTheme();
  }

  /** Crossfades to the next shuffled track in the active theme (overland or battle). */
  rotateTrack(): void {
    if (!this.ctx || !this.playing) return;
    const theme = this.playing.theme;
    if (theme !== "overland" && theme !== "battle") return;
    const old = this.playing;
    this.playing = undefined;
    this.fadeOut(old.voice);
    const next = this.nextScoreForTheme(theme);
    this.playing = { theme, score: next, voice: this.startVoice(next) };
  }

  /** Stops all active music, clears timers, and releases Web Audio nodes. */
  dispose(): void {
    if (this.duckTimer !== undefined) {
      clearTimeout(this.duckTimer);
      this.duckTimer = undefined;
    }
    this.playing = undefined;
    for (const voice of [...this.voices]) {
      this.stopVoiceImmediate(voice);
    }
    this.voices.clear();
    for (const node of [...this.live]) {
      node.disconnect();
    }
    this.live.clear();
    this.bgReverb = undefined;
    this.evReverb = undefined;
    this.master = undefined;
    this.sfx = undefined;
    this.bg = undefined;
    this.ev = undefined;
    this.ctx = undefined;
    this.unlocked = false;
  }

  /** The master volume in percent; an absent or damaged value is 100 (T-889). */
  private masterLevel(): number {
    const m = this.settings.sound.master;
    return typeof m === "number" && m >= 0 && m <= 100 ? m / 100 : 1;
  }

  private sfxLevel(): number {
    return this.settings.toggles.sound_effects === false ? 0 : (this.settings.sound.effects / 100) * this.masterLevel();
  }

  private musicLevel(): number {
    return (this.settings.sound.music / 100) * this.masterLevel();
  }

  private eventLevel(): number {
    return this.settings.toggles.event_music === false ? 0 : this.musicLevel();
  }

  private bgLevel(): number {
    return this.settings.toggles.background_music === false ? 0 : this.musicLevel();
  }

  private channel(): GainLike {
    const g = this.ctx!.createGain();
    g.connect(this.ctx!.destination);
    this.live.add(g);
    return g;
  }

  /** A channel under `parent` (the master gain), so the master slider scales it (T-889). */
  private subchannel(parent: GainLike): GainLike {
    const g = this.ctx!.createGain();
    g.connect(parent);
    this.live.add(g);
    return g;
  }

  private applyLevels(): void {
    if (!this.ctx) return;
    this.master!.gain.value = this.masterLevel();
    this.sfx!.gain.value = this.settings.toggles.sound_effects === false ? 0 : this.settings.sound.effects / 100;
    this.bg!.gain.value = this.settings.toggles.background_music === false ? 0 : this.settings.sound.music / 100;
    this.ev!.gain.value = this.settings.toggles.event_music === false ? 0 : this.settings.sound.music / 100;
  }

  /** Lightweight stereo feedback delay space (only when the context supports Delay + BiquadFilter). */
  private ensureReverb(channel: "bg" | "ev"): ReverbBus | undefined {
    const ctx = this.ctx;
    const dest = channel === "bg" ? this.bg : this.ev;
    if (!ctx || !dest || !ctx.createDelay || !ctx.createBiquadFilter) return undefined;
    const existing = channel === "bg" ? this.bgReverb : this.evReverb;
    if (existing) return existing;

    const input = ctx.createGain();
    const wet = ctx.createGain();
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    const filterL = ctx.createBiquadFilter();
    const filterR = ctx.createBiquadFilter();
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();

    input.gain.value = 1;
    wet.gain.value = channel === "bg" ? 0.24 : 0.28;
    delayL.delayTime.value = 0.29;
    delayR.delayTime.value = 0.41;
    filterL.type = FILTER_TOKENS.lowpass;
    filterL.frequency.value = 1400;
    filterR.type = FILTER_TOKENS.lowpass;
    filterR.frequency.value = 1250;
    fbL.gain.value = 0.28;
    fbR.gain.value = 0.28;

    const nodes: AudioNodeLike[] = [input, wet, delayL, delayR, filterL, filterR, fbL, fbR];

    input.connect(delayL);
    input.connect(delayR);
    delayL.connect(filterL);
    delayR.connect(filterR);
    filterL.connect(fbL);
    filterR.connect(fbR);
    // Cross-feedback creates a smooth stereo shimmer without convolution.
    fbL.connect(delayR);
    fbR.connect(delayL);

    if (ctx.createStereoPanner) {
      const panL = ctx.createStereoPanner();
      const panR = ctx.createStereoPanner();
      panL.pan.value = -0.55;
      panR.pan.value = 0.55;
      filterL.connect(panL);
      filterR.connect(panR);
      panL.connect(wet);
      panR.connect(wet);
      nodes.push(panL, panR);
    } else {
      filterL.connect(wet);
      filterR.connect(wet);
    }
    wet.connect(dest);
    for (const node of nodes) this.live.add(node);

    const bus: ReverbBus = { input, nodes };
    if (channel === "bg") this.bgReverb = bus;
    else this.evReverb = bus;
    return bus;
  }

  private duckBackground(durationSec: number): void {
    const ctx = this.ctx;
    const voice = this.playing?.voice;
    if (!ctx || !voice) return;
    if (this.duckTimer !== undefined) clearTimeout(this.duckTimer);
    const t = ctx.currentTime;
    voice.duck.gain.cancelScheduledValues?.(t);
    voice.duck.gain.setValueAtTime(voice.duck.gain.value, t);
    voice.duck.gain.linearRampToValueAtTime(0.35, t + 0.14);
    const holdMs = Math.max(200, Math.round(durationSec * 1000));
    this.duckTimer = setTimeout(() => {
      this.duckTimer = undefined;
      if (!this.ctx || this.playing?.voice !== voice) return;
      const now = this.ctx.currentTime;
      voice.duck.gain.setValueAtTime(0.35, now);
      voice.duck.gain.linearRampToValueAtTime(1, now + 0.75);
    }, holdMs);
  }

  private playRawNotes(list: Note[], out: GainLike | undefined): void {
    const ctx = this.ctx;
    if (!ctx || !out) return;
    const t0 = ctx.currentTime;
    for (const note of list) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = note.type ?? (data.wave.sine as OscillatorType);
      osc.frequency.setValueAtTime(note.f, t0 + note.at);
      if (note.to !== undefined) osc.frequency.linearRampToValueAtTime(note.to, t0 + note.at + note.dur);
      const peak = note.gain ?? 0.5;
      env.gain.setValueAtTime(0, t0 + note.at);
      env.gain.linearRampToValueAtTime(peak, t0 + note.at + 0.01);
      env.gain.linearRampToValueAtTime(0, t0 + note.at + note.dur);
      osc.connect(env);
      env.connect(out);
      this.live.add(osc);
      this.live.add(env);
      osc.onended = () => {
        osc.disconnect();
        env.disconnect();
        this.live.delete(osc);
        this.live.delete(env);
      };
      osc.start(t0 + note.at);
      osc.stop(t0 + note.at + note.dur + 0.02);
    }
  }

  /** Synthesizes an expressive instrument note with ADSR, optional low-pass filter, pan, and reverb send. */
  private playInstrumentNote(
    note: Note,
    out: GainLike,
    t0: number,
    voice?: Voice,
    reverb?: ReverbBus,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const inst = note.inst ?? INST_TOKENS.bell;
    const start = t0 + note.at;
    const dur = Math.max(0.06, note.dur);
    const peak = note.gain ?? 0.3;

    const env = ctx.createGain();
    const noteNodes: AudioNodeLike[] = [env];
    const noteOscs: OscillatorLike[] = [];

    // ADSR envelope shaping per instrument family
    const attack = inst === "pad" ? Math.min(0.45, dur * 0.35)
      : inst === "choir" ? Math.min(0.38, dur * 0.32)
      : inst === "strings" ? Math.min(0.18, dur * 0.25)
      : inst === "flute" || inst === "horn" || inst === "oboe" ? Math.min(0.075, dur * 0.25)
      : inst === "brass" ? Math.min(0.04, dur * 0.18)
      : inst === "bass" ? 0.022
      : 0.008;
    const sustain = inst === "pad" || inst === "horn" || inst === "strings" || inst === "choir" || inst === "brass" ? peak * 0.74
      : inst === "flute" || inst === "oboe" ? peak * 0.68
      : inst === "bass" ? peak * 0.6
      : inst === "snare" ? peak * 0.12
      : peak * 0.24;
    const decayEnd = start + attack + Math.min(0.18, dur * 0.4);
    const releaseStart = Math.max(decayEnd, start + dur - Math.min(0.18, dur * 0.3));

    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(peak, start + attack);
    env.gain.linearRampToValueAtTime(sustain, decayEnd);
    env.gain.setValueAtTime(sustain, releaseStart);
    env.gain.linearRampToValueAtTime(0, start + dur);

    // Optional gentle low-pass filter + stereo panner
    let head: AudioNodeLike = env;
    if (ctx.createBiquadFilter) {
      const filter = ctx.createBiquadFilter();
      filter.type = FILTER_TOKENS.lowpass;
      const cutoff = inst === "bass" || inst === "timpani" ? 420
        : inst === "pad" ? 780
        : inst === "choir" ? 1100
        : inst === "horn" ? 1200
        : inst === "oboe" ? 1500
        : inst === "strings" ? 1600
        : inst === "brass" ? 1800
        : inst === "flute" ? 1900
        : inst === "harp" ? 2400
        : inst === "lute" ? 2600
        : inst === "snare" ? 2400
        : 3000;
      filter.frequency.setValueAtTime(cutoff, start);
      if (inst === "harp" || inst === "lute") filter.frequency.linearRampToValueAtTime(650, start + dur);
      filter.Q.value = inst === "oboe" ? 1.4 : inst === "brass" ? 1.3 : inst === "horn" ? 1.1 : 0.7;
      filter.connect(head);
      head = filter;
      noteNodes.push(filter);
    }

    let tail: AudioNodeLike = env;
    if (ctx.createStereoPanner && note.pan !== undefined) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = note.pan;
      tail.connect(panner);
      tail = panner;
      noteNodes.push(panner);
    }
    tail.connect(out);
    if (reverb && inst !== "bass" && inst !== "timpani" && inst !== "snare") {
      tail.connect(reverb.input);
    }

    const addOsc = (wave: string, freq: number, oscGainVal: number, glideTo?: number): void => {
      const osc = ctx.createOscillator();
      osc.type = wave as OscillatorType;
      osc.frequency.setValueAtTime(freq, start);
      if (glideTo !== undefined) osc.frequency.linearRampToValueAtTime(glideTo, start + Math.min(0.18, dur));
      if (oscGainVal < 1) {
        const g = ctx.createGain();
        g.gain.value = oscGainVal;
        osc.connect(g);
        g.connect(head);
        noteNodes.push(g);
      } else {
        osc.connect(head);
      }
      noteNodes.push(osc);
      noteOscs.push(osc);
      voice?.activeOscs.add(osc);
    };

    if (inst === "pad") {
      addOsc(data.wave.triangle, note.f * 0.997, 0.7);
      addOsc(data.wave.sawtooth, note.f * 1.003, 0.35);
    } else if (inst === "strings") {
      addOsc(data.wave.sawtooth, note.f * 0.996, 0.45);
      addOsc(data.wave.triangle, note.f * 1.004, 0.55);
    } else if (inst === "choir") {
      addOsc(data.wave.sine, note.f * 0.998, 0.55);
      addOsc(data.wave.triangle, note.f * 1.002, 0.4);
      addOsc(data.wave.sine, note.f * 2, 0.14);
    } else if (inst === "horn") {
      addOsc(data.wave.sawtooth, note.f, 0.7);
      addOsc(data.wave.triangle, note.f * 0.5, 0.35);
    } else if (inst === "brass") {
      addOsc(data.wave.sawtooth, note.f * 0.998, 0.6);
      addOsc(data.wave.sawtooth, note.f * 1.003, 0.35);
      addOsc(data.wave.triangle, note.f * 0.5, 0.3);
    } else if (inst === "flute") {
      addOsc(data.wave.sine, note.f, 0.75);
      addOsc(data.wave.triangle, note.f, 0.28);
    } else if (inst === "oboe") {
      addOsc(data.wave.sawtooth, note.f, 0.55);
      addOsc(data.wave.triangle, note.f, 0.45);
    } else if (inst === "harp") {
      addOsc(data.wave.triangle, note.f, 0.8);
      addOsc(data.wave.sine, note.f * 2, 0.22);
    } else if (inst === "lute") {
      addOsc(data.wave.triangle, note.f, 0.75);
      addOsc(data.wave.sine, note.f * 2, 0.28);
      addOsc(data.wave.sine, note.f * 3, 0.12);
    } else if (inst === "bell") {
      addOsc(data.wave.sine, note.f, 0.78);
      addOsc(data.wave.sine, note.f * 2, 0.22);
    } else if (inst === "bass") {
      addOsc(data.wave.triangle, note.f, 0.75);
      addOsc(data.wave.sine, note.f * 0.5, 0.35);
    } else if (inst === "snare") {
      addOsc(data.wave.triangle, note.f * 1.5, 0.55, note.f * 0.75);
      addOsc(data.wave.square, note.f * 2.1, 0.28, note.f * 0.9);
    } else {
      // timpani
      addOsc(data.wave.sine, note.f, 0.85, note.f * 0.48);
      addOsc(data.wave.triangle, note.f * 1.5, 0.18, note.f * 0.75);
    }

    for (const node of noteNodes) this.live.add(node);

    const cleanupNote = (): void => {
      for (const node of noteNodes) {
        node.disconnect();
        this.live.delete(node);
      }
      voice?.noteCleanups.delete(cleanupNote);
    };
    voice?.noteCleanups.add(cleanupNote);

    let remaining = noteOscs.length;
    for (const osc of noteOscs) {
      osc.onended = () => {
        voice?.activeOscs.delete(osc);
        if (--remaining === 0) {
          cleanupNote();
          if (voice && voice.activeOscs.size === 0) this.cleanupVoice(voice);
        }
      };
      osc.start(start);
      osc.stop(start + dur + 0.03);
    }
  }

  private nextScoreForTheme(theme: Theme): ThemeScore {
    if (theme === "title") return TITLE_TRACK;
    const pool = theme === "overland" ? OVERLAND_TRACKS : BATTLE_TRACKS;
    let queue = this.queues[theme];
    if (!queue || queue.length === 0) {
      queue = [...pool];
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [queue[i], queue[j]] = [queue[j]!, queue[i]!];
      }
      const prevId = this.lastTrackId[theme];
      if (prevId && queue.length > 1 && queue[0]!.id === prevId) {
        const swapIdx = 1 + Math.floor(this.rng() * (queue.length - 1));
        [queue[0], queue[swapIdx]] = [queue[swapIdx]!, queue[0]!];
      }
      this.queues[theme] = queue;
    }
    const next = queue.shift()!;
    this.lastTrackId[theme] = next.id;
    return next;
  }

  private syncTheme(): void {
    if (!this.ctx) return;
    const want = this.bgLevel() > 0 ? this.wanted : undefined;
    if (this.playing?.theme === want) return;
    const old = this.playing;
    this.playing = undefined;
    if (old) this.fadeOut(old.voice);
    if (want) {
      const score = this.nextScoreForTheme(want);
      this.playing = { theme: want, score, voice: this.startVoice(score) };
    }
  }

  private startVoice(def: ThemeScore): Voice {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    const duck = ctx.createGain();
    const depth = ctx.createGain();
    const activeOscs = new Set<OscillatorLike>();
    const extraNodes = new Set<AudioNodeLike>([gain, duck, depth]);

    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(def.level, t + FADE);
    duck.gain.setValueAtTime(1, t);

    gain.connect(duck);
    duck.connect(this.bg!);
    const reverb = this.ensureReverb(CHANNEL_TOKENS.bg);
    if (reverb) duck.connect(reverb.input);

    let padDest: AudioNodeLike = gain;
    let filter: BiquadFilterLike | undefined;
    if (ctx.createBiquadFilter) {
      filter = ctx.createBiquadFilter();
      filter.type = FILTER_TOKENS.lowpass;
      filter.frequency.setValueAtTime(def.padCutoff, t);
      filter.Q.value = 0.7;
      filter.connect(gain);
      padDest = filter;
      extraNodes.add(filter);
    }

    const lfo = ctx.createOscillator();
    lfo.frequency.setValueAtTime(def.lfo, t);
    depth.gain.setValueAtTime(def.level * 0.35, t);
    lfo.connect(depth);
    depth.connect(gain.gain);
    lfo.start(t);
    activeOscs.add(lfo);

    def.chord.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = (i % 2 ? data.wave.triangle : data.wave.sine) as OscillatorType;
      osc.frequency.setValueAtTime(f, t);
      osc.connect(padDest);
      osc.start(t);
      activeOscs.add(osc);
    });

    for (const node of extraNodes) this.live.add(node);
    for (const osc of activeOscs) this.live.add(osc);

    const voice: Voice = { gain, duck, depth, filter, activeOscs, extraNodes, noteCleanups: new Set(), barIndex: 0 };
    this.voices.add(voice);
    const beatSec = 60 / def.bpm;
    const barMs = Math.round(def.beatsPerBar * beatSec * 1000);

    const padInst = def.padInst ?? INST_TOKENS.pad;
    const arpInst = def.arpInst ?? INST_TOKENS.harp;
    const bassInst = def.bassInst ?? INST_TOKENS.bass;
    const drumInst = def.drumInst ?? INST_TOKENS.timpani;
    const totalBars = def.bars.length * Math.max(1, def.loops);

    const scheduleBar = (): void => {
      if (!this.ctx || this.playing?.voice !== voice) return;
      if (def.theme !== "title" && voice.barIndex >= totalBars) {
        this.rotateTrack();
        return;
      }
      const bar = def.bars[voice.barIndex % def.bars.length]!;
      voice.barIndex += 1;
      const barStart = this.ctx.currentTime + 0.04;
      const barDur = def.beatsPerBar * beatSec;

      for (const midi of bar.pad) {
        this.playInstrumentNote(n(hz(midi), 0, barDur * 0.96, { inst: padInst, gain: 0.14 }), duck, barStart, voice, reverb);
      }
      for (const [beat, midi, beats] of bar.bass) {
        this.playInstrumentNote(n(hz(midi), beat * beatSec, beats * beatSec, { inst: bassInst, gain: 0.24 }), duck, barStart, voice);
      }
      for (const [beat, midi, beats, pan, inst] of bar.arp) {
        this.playInstrumentNote(n(hz(midi), beat * beatSec, beats * beatSec, { inst: inst ?? arpInst, gain: 0.16, pan }), duck, barStart, voice, reverb);
      }
      for (const [beat, midi, beats, inst] of bar.lead) {
        this.playInstrumentNote(n(hz(midi), beat * beatSec, beats * beatSec, { inst: inst ?? INST_TOKENS.flute, gain: 0.22, pan: 0.08 }), duck, barStart, voice, reverb);
      }
      if (bar.drums) {
        for (const [beat, midi, beats, inst] of bar.drums) {
          this.playInstrumentNote(n(hz(midi), beat * beatSec, beats * beatSec, { inst: inst ?? drumInst, gain: 0.24 }), duck, barStart, voice);
        }
      }
    };

    // Defer bar-0 scheduling slightly so synchronous theme-switch checks see uniform initial voices.
    voice.startTimer = setTimeout(() => {
      voice.startTimer = undefined;
      scheduleBar();
      voice.timer = setInterval(scheduleBar, barMs);
    }, 15);

    return voice;
  }

  private clearVoiceTimers(voice: Voice): void {
    if (voice.startTimer !== undefined) {
      clearTimeout(voice.startTimer);
      voice.startTimer = undefined;
    }
    if (voice.timer !== undefined) {
      clearInterval(voice.timer);
      voice.timer = undefined;
    }
  }

  private cleanupVoice(voice: Voice): void {
    for (const node of voice.extraNodes) {
      node.disconnect();
      this.live.delete(node);
    }
    voice.extraNodes.clear();
    this.voices.delete(voice);
  }

  private fadeOut(voice: Voice): void {
    this.clearVoiceTimers(voice);
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    voice.gain.gain.linearRampToValueAtTime(0, t + FADE);
    if (voice.activeOscs.size === 0) {
      this.cleanupVoice(voice);
      return;
    }
    for (const osc of [...voice.activeOscs]) {
      const prevOnEnded = osc.onended;
      osc.onended = () => {
        if (prevOnEnded) {
          prevOnEnded();
        } else {
          osc.disconnect();
          this.live.delete(osc);
          voice.activeOscs.delete(osc);
          if (voice.activeOscs.size === 0) this.cleanupVoice(voice);
        }
      };
      osc.stop(t + FADE);
    }
  }

  private stopVoiceImmediate(voice: Voice): void {
    this.clearVoiceTimers(voice);
    for (const osc of [...voice.activeOscs]) {
      osc.onended = null;
      try {
        osc.stop(0);
      } catch {
        // Ignore if already stopped.
      }
      osc.disconnect();
      this.live.delete(osc);
    }
    voice.activeOscs.clear();
    for (const cleanup of [...voice.noteCleanups]) {
      cleanup();
    }
    voice.noteCleanups.clear();
    this.cleanupVoice(voice);
  }
}

/** The browser's AudioContext, or none (Node, jsdom). */
export function browserContextFactory(): ContextFactory {
  return () => {
    const g = globalThis as unknown as { AudioContext?: new () => ContextLike; webkitAudioContext?: new () => ContextLike };
    const Ctor = g.AudioContext ?? g.webkitAudioContext;
    return Ctor ? new Ctor() : undefined;
  };
}
