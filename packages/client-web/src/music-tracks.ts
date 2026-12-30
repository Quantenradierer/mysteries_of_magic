// Procedural music score library (T-830b): 1 title track, 10 distinct overland tracks, and 10 distinct battle tracks.

export type Theme = "title" | "overland" | "battle";
export type Instrument =
  | "pad"
  | "harp"
  | "flute"
  | "horn"
  | "bell"
  | "bass"
  | "timpani"
  | "strings"
  | "oboe"
  | "lute"
  | "choir"
  | "brass"
  | "snare";

export const INST_TOKENS = {
  bass: "bass",
  pad: "pad",
  horn: "horn",
  bell: "bell",
  timpani: "timpani",
  flute: "flute",
  harp: "harp",
  strings: "strings",
  oboe: "oboe",
  lute: "lute",
  choir: "choir",
  brass: "brass",
  snare: "snare",
} as const;

export const MODE_TOKENS = {
  d_dorian: "d_dorian",
  c_lydian: "c_lydian",
  g_mixolydian: "g_mixolydian",
  d_major: "d_major",
  e_dorian: "e_dorian",
  a_aeolian: "a_aeolian",
  fs_dorian: "fs_dorian",
  bb_major: "bb_major",
  c_phrygian: "c_phrygian",
  f_lydian: "f_lydian",
  eb_major: "eb_major",
  d_minor: "d_minor",
  e_phrygian_dom: "e_phrygian_dom",
  a_minor: "a_minor",
  c_minor: "c_minor",
  gs_harmonic_minor: "gs_harmonic_minor",
  f_minor: "f_minor",
  b_dorian: "b_dorian",
  fs_locrian: "fs_locrian",
  e_minor: "e_minor",
  ds_chromatic_minor: "ds_chromatic_minor",
} as const;

export const THEME_TOKENS = {
  title: "title",
  overland: "overland",
  battle: "battle",
} as const;

/** MIDI note number to frequency in Hz (A4 = 69 = 440 Hz). */
export const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

export interface BarSpec {
  /** Chord tones (MIDI) for warm pad sustain. */
  pad: number[];
  /** Bass notes as [beatOffset, midi, durationBeats]. */
  bass: Array<[number, number, number]>;
  /** Arpeggio / accompaniment notes as [beatOffset, midi, durationBeats, pan?, inst?]. */
  arp: Array<[number, number, number, number?, Instrument?]>;
  /** Lead melody notes as [beatOffset, midi, durationBeats, inst?]. */
  lead: Array<[number, number, number, Instrument?]>;
  /** Optional percussion hits as [beatOffset, midi, durationBeats, inst?]. */
  drums?: Array<[number, number, number, Instrument?]>;
}

export interface ThemeScore {
  id: string;
  theme: Theme;
  mode: string;
  bpm: number;
  beatsPerBar: number;
  /** Initial warm drone chord (Hz) heard immediately on startVoice. */
  chord: number[];
  lfo: number;
  level: number;
  padCutoff: number;
  padInst?: Instrument;
  arpInst?: Instrument;
  bassInst?: Instrument;
  drumInst?: Instrument;
  /** Number of bar-sequence cycles before auto-rotating to another track. */
  loops: number;
  bars: BarSpec[];
}

const I = INST_TOKENS;

export const TITLE_TRACK: ThemeScore = {
  id: "title_01",
  theme: THEME_TOKENS.title,
  mode: MODE_TOKENS.d_dorian,
  bpm: 68,
  beatsPerBar: 4,
  chord: [hz(50), hz(57), hz(60), hz(64)],
  lfo: 0.12,
  level: 0.11,
  padCutoff: 720,
  padInst: I.choir,
  arpInst: I.harp,
  loops: 4,
  bars: [
    {
      pad: [50, 57, 60, 64],
      bass: [[0, 38, 3.8]],
      arp: [[0, 62, 0.9, -0.35], [1, 69, 0.9, 0.35], [2, 72, 0.9, -0.25], [3, 69, 0.9, 0.25]],
      lead: [[0, 74, 1.8, I.flute], [2, 72, 0.9, I.flute], [3, 69, 0.9, I.flute]],
    },
    {
      pad: [48, 55, 60, 62],
      bass: [[0, 40, 3.8]],
      arp: [[0, 60, 0.9, -0.35], [1, 67, 0.9, 0.35], [2, 72, 0.9, -0.25], [3, 74, 0.9, 0.25]],
      lead: [[0, 71, 2.5, I.flute], [3, 67, 0.9, I.bell]],
    },
    {
      pad: [46, 53, 57, 62],
      bass: [[0, 34, 3.8]],
      arp: [[0, 58, 0.9, -0.35], [1, 65, 0.9, 0.35], [2, 69, 0.9, -0.25], [3, 74, 0.9, 0.25]],
      lead: [[0, 69, 1.8, I.flute], [2, 70, 1.8, I.flute]],
    },
    {
      pad: [45, 52, 57, 61],
      bass: [[0, 33, 2], [2, 33, 1.8]],
      arp: [[0, 57, 0.9, -0.3], [1, 64, 0.9, 0.3], [2, 69, 0.9, -0.2], [3, 73, 0.9, 0.2]],
      lead: [[0, 69, 1.5, I.horn], [2, 64, 1.8, I.bell]],
    },
  ],
};

export const OVERLAND_TRACKS: readonly ThemeScore[] = [
  // 1. "Realms of Wonder" — C Lydian, 4/4, 76 BPM (pastoral 4X exploration)
  {
    id: "overland_01",
    theme: THEME_TOKENS.overland,
    mode: MODE_TOKENS.c_lydian,
    bpm: 76,
    beatsPerBar: 4,
    chord: [hz(48), hz(55), hz(60), hz(64)],
    lfo: 0.14,
    level: 0.11,
    padCutoff: 800,
    padInst: I.pad,
    arpInst: I.harp,
    loops: 2,
    bars: [
      {
        pad: [48, 55, 59, 64],
        bass: [[0, 36, 2], [2, 43, 1.8]],
        arp: [
          [0, 60, 0.7, -0.4], [0.5, 67, 0.7, 0.3], [1, 71, 0.7, -0.25], [1.5, 76, 0.7, 0.4],
          [2, 72, 0.7, -0.3], [2.5, 67, 0.7, 0.25], [3, 71, 0.7, -0.35], [3.5, 67, 0.7, 0.35],
        ],
        lead: [[0, 76, 1.5, I.flute], [1.5, 79, 0.5, I.flute], [2, 78, 1.8, I.flute]],
      },
      {
        pad: [48, 54, 57, 62],
        bass: [[0, 36, 2], [2, 42, 1.8]],
        arp: [
          [0, 62, 0.7, -0.4], [0.5, 66, 0.7, 0.3], [1, 69, 0.7, -0.25], [1.5, 74, 0.7, 0.4],
          [2, 78, 0.7, -0.3], [2.5, 74, 0.7, 0.25], [3, 69, 0.7, -0.35], [3.5, 66, 0.7, 0.35],
        ],
        lead: [[0, 74, 2.0, I.flute], [2.5, 72, 0.75, I.bell], [3.25, 71, 0.75, I.bell]],
      },
      {
        pad: [45, 52, 59, 60],
        bass: [[0, 33, 2], [2, 40, 1.8]],
        arp: [
          [0, 57, 0.7, -0.4], [0.5, 64, 0.7, 0.3], [1, 67, 0.7, -0.25], [1.5, 71, 0.7, 0.4],
          [2, 72, 0.7, -0.3], [2.5, 71, 0.7, 0.25], [3, 67, 0.7, -0.35], [3.5, 64, 0.7, 0.35],
        ],
        lead: [[0, 72, 1.5, I.flute], [1.5, 71, 0.5, I.flute], [2, 67, 1.8, I.flute]],
      },
      {
        pad: [43, 50, 55, 59],
        bass: [[0, 31, 2], [2, 40, 1.8]],
        arp: [
          [0, 55, 0.7, -0.4], [0.5, 62, 0.7, 0.3], [1, 64, 0.7, -0.25], [1.5, 67, 0.7, 0.4],
          [2, 71, 0.7, -0.3], [2.5, 67, 0.7, 0.25], [3, 64, 0.7, -0.35], [3.5, 62, 0.7, 0.35],
        ],
        lead: [[0, 69, 1.5, I.flute], [2, 67, 1.5, I.bell]],
      },
      {
        pad: [41, 48, 52, 57],
        bass: [[0, 29, 2], [2, 36, 1.8]],
        arp: [
          [0, 57, 0.7, -0.4], [0.5, 60, 0.7, 0.3], [1, 64, 0.7, -0.25], [1.5, 69, 0.7, 0.4],
          [2, 72, 0.7, -0.3], [2.5, 69, 0.7, 0.25], [3, 64, 0.7, -0.35], [3.5, 60, 0.7, 0.35],
        ],
        lead: [[0, 76, 1.2, I.flute], [1.5, 74, 0.5, I.flute], [2, 72, 1.8, I.flute]],
      },
      {
        pad: [40, 47, 50, 55],
        bass: [[0, 40, 2], [2, 35, 1.8]],
        arp: [
          [0, 59, 0.7, -0.4], [0.5, 62, 0.7, 0.3], [1, 67, 0.7, -0.25], [1.5, 71, 0.7, 0.4],
          [2, 74, 0.7, -0.3], [2.5, 71, 0.7, 0.25], [3, 67, 0.7, -0.35], [3.5, 62, 0.7, 0.35],
        ],
        lead: [[0, 71, 2.2, I.flute], [2.5, 74, 1.2, I.bell]],
      },
    ],
  },

  // 2. "Emerald Canopy" — G Mixolydian, 3/4 waltz, 92 BPM (forest glades & elven realms)
  {
    id: "overland_02",
    theme: THEME_TOKENS.overland,
    mode: MODE_TOKENS.g_mixolydian,
    bpm: 92,
    beatsPerBar: 3,
    chord: [hz(43), hz(50), hz(55), hz(59)],
    lfo: 0.16,
    level: 0.11,
    padCutoff: 880,
    padInst: I.strings,
    arpInst: I.lute,
    loops: 2,
    bars: [
      {
        pad: [43, 50, 55, 59],
        bass: [[0, 31, 2.8]],
        arp: [[0, 55, 0.8, -0.3], [1, 62, 0.8, 0.25], [2, 67, 0.8, -0.2]],
        lead: [[0, 74, 1.5, I.oboe], [1.5, 72, 0.5, I.oboe], [2, 71, 0.9, I.oboe]],
      },
      {
        pad: [41, 48, 53, 57],
        bass: [[0, 31, 2.8]],
        arp: [[0, 57, 0.8, -0.3], [1, 65, 0.8, 0.25], [2, 69, 0.8, -0.2]],
        lead: [[0, 69, 1.8, I.oboe], [2, 72, 0.9, I.flute]],
      },
      {
        pad: [48, 55, 60, 64],
        bass: [[0, 36, 2.8]],
        arp: [[0, 60, 0.8, -0.3], [1, 67, 0.8, 0.25], [2, 72, 0.8, -0.2]],
        lead: [[0, 76, 1.5, I.flute], [1.5, 74, 0.5, I.flute], [2, 72, 0.9, I.flute]],
      },
      {
        pad: [45, 50, 57, 60],
        bass: [[0, 38, 2.8]],
        arp: [[0, 57, 0.8, -0.3], [1, 62, 0.8, 0.25], [2, 66, 0.8, -0.2]],
        lead: [[0, 69, 2.4, I.oboe]],
      },
      {
        pad: [40, 47, 55, 59],
        bass: [[0, 40, 2.8]],
        arp: [[0, 59, 0.8, -0.3], [1, 64, 0.8, 0.25], [2, 67, 0.8, -0.2]],
        lead: [[0, 71, 1.0, I.flute], [1, 74, 1.0, I.flute], [2, 79, 0.9, I.bell]],
      },
      {
        pad: [38, 45, 53, 57],
        bass: [[0, 38, 2.8]],
        arp: [[0, 57, 0.8, -0.3], [1, 62, 0.8, 0.25], [2, 65, 0.8, -0.2]],
        lead: [[0, 77, 1.5, I.oboe], [1.5, 74, 0.5, I.oboe], [2, 72, 0.9, I.oboe]],
      },
    ],
  },

  // 3. "Sunlit Steppes" — D Major, 4/4, 88 BPM (open plains & caravans)
  {
    id: "overland_03",
    theme: THEME_TOKENS.overland,
    mode: MODE_TOKENS.d_major,
    bpm: 88,
    beatsPerBar: 4,
    chord: [hz(50), hz(57), hz(62), hz(66)],
    lfo: 0.18,
    level: 0.11,
    padCutoff: 920,
    padInst: I.strings,
    arpInst: I.lute,
    loops: 2,
    bars: [
      {
        pad: [50, 57, 62, 66],
        bass: [[0, 38, 1.8], [2, 45, 1.8]],
        arp: [[0, 62, 0.45, -0.35], [0.5, 66, 0.45, 0.3], [1, 69, 0.45, -0.25], [2, 74, 0.45, 0.35], [2.5, 69, 0.45, -0.3], [3, 66, 0.45, 0.25]],
        lead: [[0, 74, 1.4, I.horn], [1.5, 76, 0.5, I.horn], [2, 78, 1.8, I.horn]],
      },
      {
        pad: [49, 57, 61, 64],
        bass: [[0, 37, 1.8], [2, 45, 1.8]],
        arp: [[0, 61, 0.45, -0.35], [0.5, 64, 0.45, 0.3], [1, 69, 0.45, -0.25], [2, 73, 0.45, 0.35], [2.5, 69, 0.45, -0.3], [3, 64, 0.45, 0.25]],
        lead: [[0, 81, 1.5, I.flute], [1.5, 79, 0.5, I.flute], [2, 76, 1.8, I.flute]],
      },
      {
        pad: [47, 54, 59, 62],
        bass: [[0, 35, 1.8], [2, 42, 1.8]],
        arp: [[0, 59, 0.45, -0.35], [0.5, 62, 0.45, 0.3], [1, 66, 0.45, -0.25], [2, 71, 0.45, 0.35], [2.5, 66, 0.45, -0.3], [3, 62, 0.45, 0.25]],
        lead: [[0, 74, 1.0, I.horn], [1, 71, 1.0, I.horn], [2, 73, 1.8, I.flute]],
      },
      {
        pad: [43, 50, 55, 59],
        bass: [[0, 31, 1.8], [2, 38, 1.8]],
        arp: [[0, 55, 0.45, -0.35], [0.5, 59, 0.45, 0.3], [1, 62, 0.45, -0.25], [2, 67, 0.45, 0.35], [2.5, 62, 0.45, -0.3], [3, 59, 0.45, 0.25]],
        lead: [[0, 71, 1.8, I.flute], [2, 69, 1.8, I.horn]],
      },
      {
        pad: [40, 47, 55, 59],
        bass: [[0, 40, 1.8], [2, 33, 1.8]],
        arp: [[0, 59, 0.45, -0.35], [0.5, 64, 0.45, 0.3], [1, 67, 0.45, -0.25], [2, 69, 0.45, 0.35], [2.5, 64, 0.45, -0.3], [3, 61, 0.45, 0.25]],
        lead: [[0, 76, 1.4, I.flute], [1.5, 74, 0.5, I.flute], [2, 73, 1.8, I.bell]],
      },
    ],
  },

  // 4. "Astral Observatory" — E Dorian, 5/4, 84 BPM (arcane towers & starlight)
  {
    id: "overland_04",
    theme: THEME_TOKENS.overland,
    mode: MODE_TOKENS.e_dorian,
    bpm: 84,
    beatsPerBar: 5,
    chord: [hz(52), hz(59), hz(64), hz(67)],
    lfo: 0.11,
    level: 0.11,
    padCutoff: 760,
    padInst: I.choir,
    arpInst: I.bell,
    loops: 2,
    bars: [
      {
        pad: [52, 59, 64, 67],
        bass: [[0, 40, 2.8], [3, 47, 1.8]],
        arp: [[0, 64, 0.8, -0.4], [1, 71, 0.8, 0.35], [2, 74, 0.8, -0.2], [3, 78, 0.8, 0.3], [4, 71, 0.8, -0.3]],
        lead: [[0, 79, 2.2, I.flute], [3, 76, 1.8, I.harp]],
      },
      {
        pad: [45, 52, 57, 61],
        bass: [[0, 33, 2.8], [3, 40, 1.8]],
        arp: [[0, 61, 0.8, -0.4], [1, 69, 0.8, 0.35], [2, 73, 0.8, -0.2], [3, 76, 0.8, 0.3], [4, 69, 0.8, -0.3]],
        lead: [[0, 78, 1.5, I.flute], [2, 76, 1.0, I.flute], [3, 73, 1.8, I.bell]],
      },
      {
        pad: [48, 55, 60, 64],
        bass: [[0, 36, 2.8], [3, 43, 1.8]],
        arp: [[0, 60, 0.8, -0.4], [1, 67, 0.8, 0.35], [2, 71, 0.8, -0.2], [3, 76, 0.8, 0.3], [4, 71, 0.8, -0.3]],
        lead: [[0, 74, 2.5, I.harp], [3, 72, 1.8, I.flute]],
      },
      {
        pad: [47, 54, 59, 64],
        bass: [[0, 35, 2.8], [3, 42, 1.8]],
        arp: [[0, 59, 0.8, -0.4], [1, 66, 0.8, 0.35], [2, 71, 0.8, -0.2], [3, 74, 0.8, 0.3], [4, 69, 0.8, -0.3]],
        lead: [[0, 71, 2.8, I.flute], [3, 74, 1.8, I.bell]],
      },
    ],
  },

  // 5. "Sunken Archive" — A Aeolian, 4/4, 66 BPM (ancient ruins & forgotten lore)
  {
    id: "overland_05",
    theme: THEME_TOKENS.overland,
    mode: MODE_TOKENS.a_aeolian,
    bpm: 66,
    beatsPerBar: 4,
    chord: [hz(45), hz(52), hz(57), hz(60)],
    lfo: 0.09,
    level: 0.11,
    padCutoff: 680,
    padInst: I.choir,
    arpInst: I.harp,
    loops: 2,
    bars: [
      {
        pad: [45, 52, 57, 60],
        bass: [[0, 33, 3.8]],
        arp: [[0, 69, 0.9, -0.35], [1, 64, 0.9, 0.35], [2, 60, 0.9, -0.2], [3, 64, 0.9, 0.25]],
        lead: [[0, 72, 1.8, I.oboe], [2, 71, 0.9, I.oboe], [3, 69, 0.9, I.oboe]],
      },
      {
        pad: [41, 48, 53, 57],
        bass: [[0, 29, 3.8]],
        arp: [[0, 69, 0.9, -0.35], [1, 65, 0.9, 0.35], [2, 60, 0.9, -0.2], [3, 65, 0.9, 0.25]],
        lead: [[0, 67, 2.5, I.oboe], [3, 64, 0.9, I.bell]],
      },
      {
        pad: [38, 45, 53, 57],
        bass: [[0, 38, 3.8]],
        arp: [[0, 65, 0.9, -0.35], [1, 62, 0.9, 0.35], [2, 57, 0.9, -0.2], [3, 62, 0.9, 0.25]],
        lead: [[0, 65, 1.8, I.oboe], [2, 69, 1.8, I.flute]],
      },
      {
        pad: [40, 47, 52, 59],
        bass: [[0, 40, 3.8]],
        arp: [[0, 64, 0.9, -0.35], [1, 59, 0.9, 0.35], [2, 56, 0.9, -0.2], [3, 59, 0.9, 0.25]],
        lead: [[0, 64, 3.4, I.oboe]],
      },
      {
        pad: [43, 50, 55, 59],
        bass: [[0, 31, 3.8]],
        arp: [[0, 67, 0.9, -0.35], [1, 62, 0.9, 0.35], [2, 59, 0.9, -0.2], [3, 62, 0.9, 0.25]],
        lead: [[0, 71, 1.8, I.flute], [2, 67, 1.8, I.bell]],
      },
    ],
  },

  // 6. "Frostpeak Horizon" — F# Dorian, 6/8 feel (6 beats/bar), 108 BPM (northern mountains)
  {
    id: "overland_06",
    theme: THEME_TOKENS.overland,
    mode: MODE_TOKENS.fs_dorian,
    bpm: 108,
    beatsPerBar: 6,
    chord: [hz(42), hz(49), hz(54), hz(57)],
    lfo: 0.13,
    level: 0.11,
    padCutoff: 780,
    padInst: I.strings,
    arpInst: I.harp,
    loops: 2,
    bars: [
      {
        pad: [42, 49, 54, 57],
        bass: [[0, 30, 2.8], [3, 37, 2.8]],
        arp: [[0, 54, 0.8, -0.4], [1, 57, 0.8, -0.2], [2, 61, 0.8, 0.2], [3, 66, 0.8, 0.4], [4, 61, 0.8, 0.2], [5, 57, 0.8, -0.2]],
        lead: [[0, 66, 2.8, I.horn], [3, 69, 2.8, I.horn]],
      },
      {
        pad: [50, 57, 61, 66],
        bass: [[0, 38, 2.8], [3, 45, 2.8]],
        arp: [[0, 57, 0.8, -0.4], [1, 61, 0.8, -0.2], [2, 66, 0.8, 0.2], [3, 69, 0.8, 0.4], [4, 66, 0.8, 0.2], [5, 61, 0.8, -0.2]],
        lead: [[0, 73, 2.8, I.horn], [3, 71, 2.8, I.flute]],
      },
      {
        pad: [40, 47, 52, 56],
        bass: [[0, 40, 2.8], [3, 35, 2.8]],
        arp: [[0, 56, 0.8, -0.4], [1, 59, 0.8, -0.2], [2, 64, 0.8, 0.2], [3, 68, 0.8, 0.4], [4, 64, 0.8, 0.2], [5, 59, 0.8, -0.2]],
        lead: [[0, 68, 2.8, I.horn], [3, 64, 2.8, I.horn]],
      },
      {
        pad: [49, 56, 61, 64],
        bass: [[0, 37, 2.8], [3, 37, 2.8]],
        arp: [[0, 56, 0.8, -0.4], [1, 61, 0.8, -0.2], [2, 64, 0.8, 0.2], [3, 68, 0.8, 0.4], [4, 64, 0.8, 0.2], [5, 61, 0.8, -0.2]],
        lead: [[0, 66, 5.4, I.horn]],
      },
    ],
  },

  // 7. "Golden Citadel" — Bb Major, 4/4, 82 BPM (capital city & noble diplomacy)
  {
    id: "overland_07",
    theme: THEME_TOKENS.overland,
    mode: MODE_TOKENS.bb_major,
    bpm: 82,
    beatsPerBar: 4,
    chord: [hz(46), hz(53), hz(58), hz(62)],
    lfo: 0.15,
    level: 0.11,
    padCutoff: 860,
    padInst: I.pad,
    arpInst: I.lute,
    loops: 2,
    bars: [
      {
        pad: [46, 53, 58, 62],
        bass: [[0, 34, 1.8], [2, 41, 1.8]],
        arp: [[0, 58, 0.45, -0.3], [0.5, 65, 0.45, 0.3], [1, 62, 0.45, -0.2], [1.5, 65, 0.45, 0.2], [2, 58, 0.45, -0.3], [2.5, 65, 0.45, 0.3], [3, 62, 0.45, -0.2], [3.5, 65, 0.45, 0.2]],
        lead: [[0, 70, 1.4, I.horn], [1.5, 72, 0.5, I.horn], [2, 74, 1.8, I.bell]],
      },
      {
        pad: [45, 53, 57, 60],
        bass: [[0, 33, 1.8], [2, 41, 1.8]],
        arp: [[0, 57, 0.45, -0.3], [0.5, 65, 0.45, 0.3], [1, 60, 0.45, -0.2], [1.5, 65, 0.45, 0.2], [2, 57, 0.45, -0.3], [2.5, 65, 0.45, 0.3], [3, 60, 0.45, -0.2], [3.5, 65, 0.45, 0.2]],
        lead: [[0, 77, 1.5, I.flute], [1.5, 74, 0.5, I.flute], [2, 72, 1.8, I.horn]],
      },
      {
        pad: [43, 50, 55, 58],
        bass: [[0, 31, 1.8], [2, 38, 1.8]],
        arp: [[0, 55, 0.45, -0.3], [0.5, 62, 0.45, 0.3], [1, 58, 0.45, -0.2], [1.5, 62, 0.45, 0.2], [2, 55, 0.45, -0.3], [2.5, 62, 0.45, 0.3], [3, 58, 0.45, -0.2], [3.5, 62, 0.45, 0.2]],
        lead: [[0, 70, 1.0, I.horn], [1, 67, 1.0, I.horn], [2, 74, 1.8, I.bell]],
      },
      {
        pad: [41, 48, 53, 57],
        bass: [[0, 29, 1.8], [2, 36, 1.8]],
        arp: [[0, 53, 0.45, -0.3], [0.5, 60, 0.45, 0.3], [1, 57, 0.45, -0.2], [1.5, 60, 0.45, 0.2], [2, 53, 0.45, -0.3], [2.5, 60, 0.45, 0.3], [3, 57, 0.45, -0.2], [3.5, 60, 0.45, 0.2]],
        lead: [[0, 72, 1.8, I.horn], [2, 69, 1.8, I.flute]],
      },
    ],
  },

  // 8. "Mire of Whispers" — C Phrygian, 4/4, 70 BPM (eerie swamps & dark mana nodes)
  {
    id: "overland_08",
    theme: THEME_TOKENS.overland,
    mode: MODE_TOKENS.c_phrygian,
    bpm: 70,
    beatsPerBar: 4,
    chord: [hz(48), hz(55), hz(60), hz(61)],
    lfo: 0.08,
    level: 0.1,
    padCutoff: 600,
    padInst: I.choir,
    arpInst: I.bell,
    loops: 2,
    bars: [
      {
        pad: [48, 55, 60, 63],
        bass: [[0, 36, 3.8]],
        arp: [[0, 60, 0.9, -0.4], [1.5, 67, 0.9, 0.4], [3, 61, 0.9, -0.2]],
        lead: [[0, 72, 1.5, I.oboe], [1.5, 73, 0.5, I.oboe], [2, 72, 1.8, I.oboe]],
      },
      {
        pad: [49, 56, 61, 65],
        bass: [[0, 37, 3.8]],
        arp: [[0, 61, 0.9, -0.4], [1.5, 68, 0.9, 0.4], [3, 65, 0.9, -0.2]],
        lead: [[0, 68, 2.2, I.oboe], [2.5, 67, 1.3, I.bell]],
      },
      {
        pad: [46, 53, 58, 61],
        bass: [[0, 34, 3.8]],
        arp: [[0, 58, 0.9, -0.4], [1.5, 65, 0.9, 0.4], [3, 61, 0.9, -0.2]],
        lead: [[0, 70, 1.5, I.oboe], [1.5, 68, 0.5, I.oboe], [2, 67, 1.8, I.oboe]],
      },
      {
        pad: [43, 50, 55, 60],
        bass: [[0, 31, 3.8]],
        arp: [[0, 55, 0.9, -0.4], [1.5, 62, 0.9, 0.4], [3, 60, 0.9, -0.2]],
        lead: [[0, 67, 3.2, I.bell]],
      },
    ],
  },

  // 9. "Sapphire Coast" — F Lydian, 3/4, 98 BPM (maritime exploration & islands)
  {
    id: "overland_09",
    theme: THEME_TOKENS.overland,
    mode: MODE_TOKENS.f_lydian,
    bpm: 98,
    beatsPerBar: 3,
    chord: [hz(41), hz(48), hz(53), hz(57)],
    lfo: 0.17,
    level: 0.11,
    padCutoff: 900,
    padInst: I.pad,
    arpInst: I.harp,
    loops: 2,
    bars: [
      {
        pad: [41, 48, 53, 57],
        bass: [[0, 29, 2.8]],
        arp: [[0, 57, 0.45, -0.35], [0.5, 60, 0.45, -0.15], [1, 65, 0.45, 0.15], [1.5, 69, 0.45, 0.35], [2, 65, 0.45, 0.15], [2.5, 60, 0.45, -0.15]],
        lead: [[0, 77, 1.5, I.flute], [1.5, 76, 0.5, I.flute], [2, 74, 0.9, I.flute]],
      },
      {
        pad: [43, 50, 55, 59],
        bass: [[0, 29, 2.8]],
        arp: [[0, 59, 0.45, -0.35], [0.5, 62, 0.45, -0.15], [1, 67, 0.45, 0.15], [1.5, 71, 0.45, 0.35], [2, 67, 0.45, 0.15], [2.5, 62, 0.45, -0.15]],
        lead: [[0, 71, 1.8, I.flute], [2, 74, 0.9, I.bell]],
      },
      {
        pad: [40, 47, 52, 55],
        bass: [[0, 40, 2.8]],
        arp: [[0, 55, 0.45, -0.35], [0.5, 59, 0.45, -0.15], [1, 64, 0.45, 0.15], [1.5, 67, 0.45, 0.35], [2, 64, 0.45, 0.15], [2.5, 59, 0.45, -0.15]],
        lead: [[0, 76, 1.0, I.flute], [1, 79, 1.0, I.flute], [2, 76, 0.9, I.flute]],
      },
      {
        pad: [45, 52, 57, 60],
        bass: [[0, 33, 2.8]],
        arp: [[0, 60, 0.45, -0.35], [0.5, 64, 0.45, -0.15], [1, 69, 0.45, 0.15], [1.5, 72, 0.45, 0.35], [2, 69, 0.45, 0.15], [2.5, 64, 0.45, -0.15]],
        lead: [[0, 72, 2.5, I.bell]],
      },
    ],
  },

  // 10. "Twilight Reverie" — Eb Major, 4/4, 64 BPM (starlit dusk & quiet reflection)
  {
    id: "overland_10",
    theme: THEME_TOKENS.overland,
    mode: MODE_TOKENS.eb_major,
    bpm: 64,
    beatsPerBar: 4,
    chord: [hz(51), hz(58), hz(63), hz(67)],
    lfo: 0.1,
    level: 0.11,
    padCutoff: 740,
    padInst: I.strings,
    arpInst: I.harp,
    loops: 2,
    bars: [
      {
        pad: [51, 58, 63, 67],
        bass: [[0, 39, 3.8]],
        arp: [[0, 63, 0.9, -0.35], [1, 67, 0.9, 0.35], [2, 70, 0.9, -0.25], [3, 74, 0.9, 0.25]],
        lead: [[0, 75, 1.8, I.flute], [2, 74, 0.9, I.flute], [3, 70, 0.9, I.bell]],
      },
      {
        pad: [48, 55, 60, 63],
        bass: [[0, 36, 3.8]],
        arp: [[0, 60, 0.9, -0.35], [1, 67, 0.9, 0.35], [2, 70, 0.9, -0.25], [3, 74, 0.9, 0.25]],
        lead: [[0, 72, 2.5, I.flute], [3, 67, 0.9, I.bell]],
      },
      {
        pad: [44, 51, 56, 60],
        bass: [[0, 32, 3.8]],
        arp: [[0, 56, 0.9, -0.35], [1, 63, 0.9, 0.35], [2, 67, 0.9, -0.25], [3, 72, 0.9, 0.25]],
        lead: [[0, 75, 1.8, I.flute], [2, 72, 1.8, I.flute]],
      },
      {
        pad: [46, 53, 58, 62],
        bass: [[0, 34, 3.8]],
        arp: [[0, 58, 0.9, -0.35], [1, 65, 0.9, 0.35], [2, 70, 0.9, -0.25], [3, 72, 0.9, 0.25]],
        lead: [[0, 74, 2.5, I.bell], [3, 70, 0.9, I.flute]],
      },
    ],
  },
];

export const BATTLE_TRACKS: readonly ThemeScore[] = [
  // 1. "Clash of Sorcerers" — D Minor, 4/4, 114 BPM (core driving tactical battle)
  {
    id: "battle_01",
    theme: THEME_TOKENS.battle,
    mode: MODE_TOKENS.d_minor,
    bpm: 114,
    beatsPerBar: 4,
    chord: [hz(38), hz(45), hz(50), hz(53)],
    lfo: 1.1,
    level: 0.12,
    padCutoff: 640,
    padInst: I.pad,
    arpInst: I.harp,
    loops: 2,
    bars: [
      {
        pad: [50, 57, 62, 65],
        bass: [[0, 38, 0.45], [0.5, 38, 0.45], [1, 38, 0.45], [2, 38, 0.45], [2.5, 38, 0.45], [3, 45, 0.45], [3.5, 41, 0.45]],
        arp: [[0, 62, 0.4, -0.35], [1, 65, 0.4, 0.35], [2, 69, 0.4, -0.35], [3, 65, 0.4, 0.35]],
        lead: [[0, 62, 1.4, I.horn], [1.5, 65, 0.5, I.horn], [2, 69, 1.8, I.horn]],
        drums: [[0, 50, 0.25], [1.5, 50, 0.2], [2, 50, 0.25], [3, 55, 0.2]],
      },
      {
        pad: [50, 57, 60, 64],
        bass: [[0, 38, 0.45], [0.5, 38, 0.45], [1, 38, 0.45], [2, 36, 0.45], [2.5, 36, 0.45], [3, 36, 0.45], [3.5, 43, 0.45]],
        arp: [[0, 62, 0.4, -0.35], [1, 69, 0.4, 0.35], [2, 67, 0.4, -0.35], [3, 64, 0.4, 0.35]],
        lead: [[0, 67, 1.4, I.horn], [1.5, 65, 0.5, I.horn], [2, 64, 1.8, I.horn]],
        drums: [[0, 50, 0.25], [1.5, 50, 0.2], [2, 48, 0.25], [3, 55, 0.2]],
      },
      {
        pad: [46, 53, 57, 62],
        bass: [[0, 34, 0.45], [0.5, 34, 0.45], [1, 34, 0.45], [2, 34, 0.45], [2.5, 34, 0.45], [3, 41, 0.45], [3.5, 38, 0.45]],
        arp: [[0, 58, 0.4, -0.35], [1, 62, 0.4, 0.35], [2, 65, 0.4, -0.35], [3, 69, 0.4, 0.35]],
        lead: [[0, 70, 1.4, I.horn], [1.5, 69, 0.5, I.horn], [2, 65, 1.8, I.horn]],
        drums: [[0, 46, 0.25], [1.5, 46, 0.2], [2, 46, 0.25], [3, 53, 0.2]],
      },
      {
        pad: [45, 52, 57, 61],
        bass: [[0, 33, 0.45], [0.5, 33, 0.45], [1, 33, 0.45], [2, 33, 0.45], [2.5, 33, 0.45], [3, 40, 0.45], [3.5, 37, 0.45]],
        arp: [[0, 57, 0.4, -0.35], [1, 62, 0.4, 0.35], [2, 61, 0.4, -0.35], [3, 64, 0.4, 0.35]],
        lead: [[0, 64, 1.8, I.horn], [2, 61, 1.8, I.horn]],
        drums: [[0, 45, 0.25], [1, 45, 0.2], [2, 45, 0.25], [3, 52, 0.2], [3.5, 52, 0.2]],
      },
    ],
  },

  // 2. "Iron Phalanx" — E Phrygian Dominant, 4/4, 126 BPM (heavy marching legion)
  {
    id: "battle_02",
    theme: THEME_TOKENS.battle,
    mode: MODE_TOKENS.e_phrygian_dom,
    bpm: 126,
    beatsPerBar: 4,
    chord: [hz(40), hz(47), hz(52), hz(56)],
    lfo: 1.2,
    level: 0.12,
    padCutoff: 700,
    padInst: I.strings,
    arpInst: I.strings,
    loops: 2,
    bars: [
      {
        pad: [52, 59, 64, 68],
        bass: [[0, 40, 0.4], [1, 40, 0.4], [2, 40, 0.4], [3, 41, 0.4], [3.5, 40, 0.4]],
        arp: [[0, 64, 0.35, -0.3], [0.5, 68, 0.35, 0.3], [1, 64, 0.35, -0.3], [2, 65, 0.35, 0.3], [3, 64, 0.35, -0.3]],
        lead: [[0, 64, 0.9, I.brass], [1, 65, 0.9, I.brass], [2, 68, 1.4, I.brass], [3.5, 65, 0.45, I.brass]],
        drums: [[0, 52, 0.25, I.timpani], [1, 64, 0.15, I.snare], [2, 52, 0.25, I.timpani], [3, 64, 0.15, I.snare], [3.5, 64, 0.12, I.snare]],
      },
      {
        pad: [53, 60, 65, 69],
        bass: [[0, 41, 0.4], [1, 41, 0.4], [2, 41, 0.4], [3, 43, 0.4], [3.5, 41, 0.4]],
        arp: [[0, 65, 0.35, -0.3], [0.5, 69, 0.35, 0.3], [1, 65, 0.35, -0.3], [2, 68, 0.35, 0.3], [3, 65, 0.35, -0.3]],
        lead: [[0, 69, 0.9, I.brass], [1, 68, 0.9, I.brass], [2, 65, 1.8, I.brass]],
        drums: [[0, 53, 0.25, I.timpani], [1, 64, 0.15, I.snare], [2, 53, 0.25, I.timpani], [3, 64, 0.15, I.snare], [3.5, 64, 0.12, I.snare]],
      },
      {
        pad: [50, 57, 62, 65],
        bass: [[0, 38, 0.4], [1, 38, 0.4], [2, 38, 0.4], [3, 41, 0.4], [3.5, 40, 0.4]],
        arp: [[0, 62, 0.35, -0.3], [0.5, 65, 0.35, 0.3], [1, 62, 0.35, -0.3], [2, 64, 0.35, 0.3], [3, 62, 0.35, -0.3]],
        lead: [[0, 68, 0.9, I.brass], [1, 69, 0.9, I.brass], [2, 71, 1.8, I.brass]],
        drums: [[0, 50, 0.25, I.timpani], [1, 64, 0.15, I.snare], [2, 50, 0.25, I.timpani], [3, 64, 0.15, I.snare]],
      },
      {
        pad: [52, 59, 64, 68],
        bass: [[0, 40, 0.4], [0.5, 40, 0.4], [1, 47, 0.4], [2, 40, 0.4], [3, 41, 0.4]],
        arp: [[0, 64, 0.35, -0.3], [1, 68, 0.35, 0.3], [2, 71, 0.35, -0.3], [3, 68, 0.35, 0.3]],
        lead: [[0, 72, 0.9, I.brass], [1, 71, 0.9, I.brass], [2, 68, 1.8, I.brass]],
        drums: [[0, 52, 0.25, I.timpani], [1, 64, 0.15, I.snare], [2, 52, 0.25, I.timpani], [2.5, 64, 0.12, I.snare], [3, 64, 0.12, I.snare], [3.5, 64, 0.12, I.snare]],
      },
    ],
  },

  // 3. "Storm of Blades" — A Minor, 3/4, 144 BPM (whirlwind sword duel)
  {
    id: "battle_03",
    theme: THEME_TOKENS.battle,
    mode: MODE_TOKENS.a_minor,
    bpm: 144,
    beatsPerBar: 3,
    chord: [hz(45), hz(52), hz(57), hz(60)],
    lfo: 1.4,
    level: 0.12,
    padCutoff: 780,
    padInst: I.strings,
    arpInst: I.strings,
    loops: 2,
    bars: [
      {
        pad: [45, 52, 57, 60],
        bass: [[0, 33, 0.8], [1, 45, 0.4], [2, 40, 0.4]],
        arp: [[0, 57, 0.4, -0.35], [0.5, 60, 0.4, -0.15], [1, 64, 0.4, 0.15], [1.5, 69, 0.4, 0.35], [2, 64, 0.4, 0.15], [2.5, 60, 0.4, -0.15]],
        lead: [[0, 69, 1.4, I.horn], [1.5, 72, 0.5, I.horn], [2, 71, 0.9, I.horn]],
        drums: [[0, 45, 0.2, I.timpani], [1, 66, 0.12, I.snare], [2, 66, 0.12, I.snare]],
      },
      {
        pad: [41, 48, 53, 57],
        bass: [[0, 29, 0.8], [1, 41, 0.4], [2, 36, 0.4]],
        arp: [[0, 53, 0.4, -0.35], [0.5, 57, 0.4, -0.15], [1, 60, 0.4, 0.15], [1.5, 65, 0.4, 0.35], [2, 60, 0.4, 0.15], [2.5, 57, 0.4, -0.15]],
        lead: [[0, 69, 0.9, I.brass], [1, 67, 0.9, I.brass], [2, 65, 0.9, I.brass]],
        drums: [[0, 41, 0.2, I.timpani], [1, 66, 0.12, I.snare], [2, 66, 0.12, I.snare]],
      },
      {
        pad: [43, 50, 55, 59],
        bass: [[0, 31, 0.8], [1, 43, 0.4], [2, 38, 0.4]],
        arp: [[0, 55, 0.4, -0.35], [0.5, 59, 0.4, -0.15], [1, 62, 0.4, 0.15], [1.5, 67, 0.4, 0.35], [2, 62, 0.4, 0.15], [2.5, 59, 0.4, -0.15]],
        lead: [[0, 67, 1.4, I.horn], [1.5, 71, 0.5, I.horn], [2, 74, 0.9, I.horn]],
        drums: [[0, 43, 0.2, I.timpani], [1, 66, 0.12, I.snare], [2, 66, 0.12, I.snare]],
      },
      {
        pad: [40, 47, 52, 56],
        bass: [[0, 40, 0.8], [1, 40, 0.4], [2, 47, 0.4]],
        arp: [[0, 52, 0.4, -0.35], [0.5, 56, 0.4, -0.15], [1, 59, 0.4, 0.15], [1.5, 64, 0.4, 0.35], [2, 59, 0.4, 0.15], [2.5, 56, 0.4, -0.15]],
        lead: [[0, 76, 1.8, I.brass], [2, 71, 0.9, I.brass]],
        drums: [[0, 40, 0.2, I.timpani], [1, 66, 0.12, I.snare], [2, 66, 0.12, I.snare], [2.5, 66, 0.1, I.snare]],
      },
    ],
  },

  // 4. "Siege of the Citadel" — C Minor, 4/4, 104 BPM (ominous siege engines & doom)
  {
    id: "battle_04",
    theme: THEME_TOKENS.battle,
    mode: MODE_TOKENS.c_minor,
    bpm: 104,
    beatsPerBar: 4,
    chord: [hz(36), hz(43), hz(48), hz(51)],
    lfo: 0.75,
    level: 0.12,
    padCutoff: 580,
    padInst: I.choir,
    arpInst: I.bell,
    loops: 2,
    bars: [
      {
        pad: [48, 55, 60, 63],
        bass: [[0, 36, 1.8], [2, 36, 0.9], [3, 43, 0.9]],
        arp: [[0, 72, 1.5, -0.3], [2, 67, 1.5, 0.3]],
        lead: [[0, 60, 1.8, I.brass], [2, 63, 1.8, I.brass]],
        drums: [[0, 36, 0.45, I.timpani], [2, 36, 0.45, I.timpani], [3, 43, 0.3, I.timpani]],
      },
      {
        pad: [44, 51, 56, 60],
        bass: [[0, 32, 1.8], [2, 32, 0.9], [3, 39, 0.9]],
        arp: [[0, 68, 1.5, -0.3], [2, 63, 1.5, 0.3]],
        lead: [[0, 68, 1.8, I.brass], [2, 67, 1.8, I.brass]],
        drums: [[0, 32, 0.45, I.timpani], [2, 32, 0.45, I.timpani], [3, 39, 0.3, I.timpani]],
      },
      {
        pad: [41, 48, 53, 56],
        bass: [[0, 29, 1.8], [2, 29, 0.9], [3, 36, 0.9]],
        arp: [[0, 65, 1.5, -0.3], [2, 60, 1.5, 0.3]],
        lead: [[0, 65, 1.8, I.horn], [2, 63, 1.8, I.horn]],
        drums: [[0, 29, 0.45, I.timpani], [2, 29, 0.45, I.timpani], [3, 36, 0.3, I.timpani]],
      },
      {
        pad: [43, 50, 55, 59],
        bass: [[0, 31, 1.8], [2, 31, 0.9], [3, 38, 0.9]],
        arp: [[0, 67, 1.5, -0.3], [2, 62, 1.5, 0.3]],
        lead: [[0, 62, 1.8, I.brass], [2, 59, 1.8, I.brass]],
        drums: [[0, 31, 0.45, I.timpani], [2, 31, 0.45, I.timpani], [3, 62, 0.15, I.snare], [3.5, 62, 0.15, I.snare]],
      },
    ],
  },

  // 5. "Arcane Duel" — G# Harmonic Minor, 5/4, 132 BPM (asymmetric spell-slinging)
  {
    id: "battle_05",
    theme: THEME_TOKENS.battle,
    mode: MODE_TOKENS.gs_harmonic_minor,
    bpm: 132,
    beatsPerBar: 5,
    chord: [hz(44), hz(51), hz(56), hz(59)],
    lfo: 1.35,
    level: 0.12,
    padCutoff: 760,
    padInst: I.pad,
    arpInst: I.lute,
    loops: 2,
    bars: [
      {
        pad: [44, 51, 56, 59],
        bass: [[0, 32, 0.9], [1, 32, 0.4], [2, 39, 0.9], [3, 32, 0.9], [4, 39, 0.4]],
        arp: [[0, 56, 0.4, -0.35], [1, 59, 0.4, 0.35], [2, 63, 0.4, -0.25], [3, 68, 0.4, 0.25], [4, 67, 0.4, -0.3]],
        lead: [[0, 68, 1.4, I.oboe], [1.5, 71, 0.5, I.oboe], [2, 75, 1.4, I.bell], [3.5, 74, 1.3, I.oboe]],
        drums: [[0, 44, 0.2, I.timpani], [2, 65, 0.12, I.snare], [3, 44, 0.2, I.timpani], [4, 65, 0.12, I.snare]],
      },
      {
        pad: [49, 56, 61, 64],
        bass: [[0, 37, 0.9], [1, 37, 0.4], [2, 44, 0.9], [3, 37, 0.9], [4, 44, 0.4]],
        arp: [[0, 61, 0.4, -0.35], [1, 64, 0.4, 0.35], [2, 68, 0.4, -0.25], [3, 73, 0.4, 0.25], [4, 68, 0.4, -0.3]],
        lead: [[0, 73, 1.4, I.oboe], [1.5, 76, 0.5, I.oboe], [2, 75, 1.8, I.bell], [4, 71, 0.8, I.oboe]],
        drums: [[0, 49, 0.2, I.timpani], [2, 65, 0.12, I.snare], [3, 49, 0.2, I.timpani], [4, 65, 0.12, I.snare]],
      },
      {
        pad: [43, 50, 55, 59],
        bass: [[0, 39, 0.9], [1, 39, 0.4], [2, 32, 0.9], [3, 39, 0.9], [4, 38, 0.4]],
        arp: [[0, 55, 0.4, -0.35], [1, 59, 0.4, 0.35], [2, 63, 0.4, -0.25], [3, 67, 0.4, 0.25], [4, 63, 0.4, -0.3]],
        lead: [[0, 71, 1.4, I.bell], [1.5, 74, 0.5, I.bell], [2, 75, 2.5, I.oboe]],
        drums: [[0, 44, 0.2, I.timpani], [2, 65, 0.12, I.snare], [3, 44, 0.2, I.timpani], [4, 65, 0.12, I.snare]],
      },
    ],
  },

  // 6. "Dragon's Wrath" — F Minor, 4/4, 138 BPM (high-speed monster boss clash)
  {
    id: "battle_06",
    theme: THEME_TOKENS.battle,
    mode: MODE_TOKENS.f_minor,
    bpm: 138,
    beatsPerBar: 4,
    chord: [hz(41), hz(48), hz(53), hz(56)],
    lfo: 1.5,
    level: 0.12,
    padCutoff: 740,
    padInst: I.strings,
    arpInst: I.strings,
    loops: 2,
    bars: [
      {
        pad: [41, 48, 53, 56],
        bass: [[0, 29, 0.4], [0.5, 29, 0.4], [1, 29, 0.4], [1.5, 29, 0.4], [2, 29, 0.4], [2.5, 36, 0.4], [3, 32, 0.4], [3.5, 36, 0.4]],
        arp: [[0, 65, 0.35, -0.35], [0.5, 68, 0.35, 0.35], [1, 72, 0.35, -0.35], [1.5, 68, 0.35, 0.35], [2, 65, 0.35, -0.35], [2.5, 68, 0.35, 0.35], [3, 72, 0.35, -0.35], [3.5, 75, 0.35, 0.35]],
        lead: [[0, 65, 1.2, I.brass], [1.5, 72, 0.5, I.brass], [2, 75, 1.8, I.brass]],
        drums: [[0, 41, 0.2, I.timpani], [1, 64, 0.12, I.snare], [2, 41, 0.2, I.timpani], [3, 64, 0.12, I.snare], [3.5, 64, 0.1, I.snare]],
      },
      {
        pad: [49, 56, 61, 65],
        bass: [[0, 37, 0.4], [0.5, 37, 0.4], [1, 37, 0.4], [1.5, 37, 0.4], [2, 37, 0.4], [2.5, 44, 0.4], [3, 41, 0.4], [3.5, 44, 0.4]],
        arp: [[0, 61, 0.35, -0.35], [0.5, 65, 0.35, 0.35], [1, 68, 0.35, -0.35], [1.5, 65, 0.35, 0.35], [2, 61, 0.35, -0.35], [2.5, 65, 0.35, 0.35], [3, 68, 0.35, -0.35], [3.5, 73, 0.35, 0.35]],
        lead: [[0, 73, 1.2, I.brass], [1.5, 72, 0.5, I.brass], [2, 68, 1.8, I.brass]],
        drums: [[0, 49, 0.2, I.timpani], [1, 64, 0.12, I.snare], [2, 49, 0.2, I.timpani], [3, 64, 0.12, I.snare], [3.5, 64, 0.1, I.snare]],
      },
      {
        pad: [46, 53, 58, 61],
        bass: [[0, 34, 0.4], [0.5, 34, 0.4], [1, 34, 0.4], [1.5, 34, 0.4], [2, 36, 0.4], [2.5, 36, 0.4], [3, 36, 0.4], [3.5, 43, 0.4]],
        arp: [[0, 58, 0.35, -0.35], [0.5, 61, 0.35, 0.35], [1, 65, 0.35, -0.35], [1.5, 61, 0.35, 0.35], [2, 60, 0.35, -0.35], [2.5, 64, 0.35, 0.35], [3, 67, 0.35, -0.35], [3.5, 72, 0.35, 0.35]],
        lead: [[0, 70, 1.5, I.horn], [2, 72, 1.8, I.brass]],
        drums: [[0, 46, 0.2, I.timpani], [1, 64, 0.12, I.snare], [2, 48, 0.2, I.timpani], [3, 64, 0.12, I.snare]],
      },
    ],
  },

  // 7. "Blood & Banner" — B Dorian, 6/8 feel (6 beats/bar), 152 BPM (galloping cavalry charge)
  {
    id: "battle_07",
    theme: THEME_TOKENS.battle,
    mode: MODE_TOKENS.b_dorian,
    bpm: 152,
    beatsPerBar: 6,
    chord: [hz(47), hz(54), hz(59), hz(62)],
    lfo: 1.25,
    level: 0.12,
    padCutoff: 760,
    padInst: I.strings,
    arpInst: I.strings,
    loops: 2,
    bars: [
      {
        pad: [47, 54, 59, 62],
        bass: [[0, 35, 0.8], [2, 35, 0.4], [3, 42, 0.8], [5, 35, 0.4]],
        arp: [[0, 59, 0.45, -0.3], [1, 62, 0.45, 0.3], [2, 66, 0.45, -0.2], [3, 71, 0.45, 0.2], [4, 66, 0.45, -0.3], [5, 62, 0.45, 0.3]],
        lead: [[0, 71, 2.5, I.horn], [3, 74, 1.8, I.horn], [5, 73, 0.9, I.horn]],
        drums: [[0, 47, 0.22, I.timpani], [2, 66, 0.12, I.snare], [3, 47, 0.22, I.timpani], [5, 66, 0.12, I.snare]],
      },
      {
        pad: [45, 52, 57, 61],
        bass: [[0, 33, 0.8], [2, 33, 0.4], [3, 40, 0.8], [5, 33, 0.4]],
        arp: [[0, 57, 0.45, -0.3], [1, 61, 0.45, 0.3], [2, 64, 0.45, -0.2], [3, 69, 0.45, 0.2], [4, 64, 0.45, -0.3], [5, 61, 0.45, 0.3]],
        lead: [[0, 69, 2.5, I.brass], [3, 71, 2.5, I.brass]],
        drums: [[0, 45, 0.22, I.timpani], [2, 66, 0.12, I.snare], [3, 45, 0.22, I.timpani], [5, 66, 0.12, I.snare]],
      },
      {
        pad: [43, 50, 55, 59],
        bass: [[0, 31, 0.8], [2, 31, 0.4], [3, 38, 0.8], [5, 31, 0.4]],
        arp: [[0, 55, 0.45, -0.3], [1, 59, 0.45, 0.3], [2, 62, 0.45, -0.2], [3, 67, 0.45, 0.2], [4, 62, 0.45, -0.3], [5, 59, 0.45, 0.3]],
        lead: [[0, 74, 2.5, I.horn], [3, 76, 1.8, I.horn], [5, 74, 0.9, I.horn]],
        drums: [[0, 43, 0.22, I.timpani], [2, 66, 0.12, I.snare], [3, 43, 0.22, I.timpani], [5, 66, 0.12, I.snare]],
      },
      {
        pad: [42, 49, 54, 58],
        bass: [[0, 30, 0.8], [2, 30, 0.4], [3, 37, 0.8], [5, 37, 0.4]],
        arp: [[0, 54, 0.45, -0.3], [1, 58, 0.45, 0.3], [2, 61, 0.45, -0.2], [3, 66, 0.45, 0.2], [4, 61, 0.45, -0.3], [5, 58, 0.45, 0.3]],
        lead: [[0, 73, 5.2, I.brass]],
        drums: [[0, 42, 0.22, I.timpani], [2, 66, 0.12, I.snare], [3, 42, 0.22, I.timpani], [4, 66, 0.12, I.snare], [5, 66, 0.12, I.snare]],
      },
    ],
  },

  // 8. "Shadow Ambush" — F# Locrian, 7/8 feel (7 beats/bar), 196 BPM (jagged 2+2+3 skirmish)
  {
    id: "battle_08",
    theme: THEME_TOKENS.battle,
    mode: MODE_TOKENS.fs_locrian,
    bpm: 196,
    beatsPerBar: 7,
    chord: [hz(42), hz(48), hz(54), hz(57)],
    lfo: 1.6,
    level: 0.11,
    padCutoff: 720,
    padInst: I.choir,
    arpInst: I.lute,
    loops: 3,
    bars: [
      {
        pad: [42, 48, 54, 57],
        bass: [[0, 30, 1.5], [2, 30, 1.5], [4, 31, 2.2]],
        arp: [[0, 54, 0.8, -0.35], [2, 60, 0.8, 0.35], [4, 61, 0.8, -0.2], [6, 57, 0.8, 0.2]],
        lead: [[0, 66, 1.8, I.oboe], [2, 67, 1.8, I.oboe], [4, 66, 2.5, I.oboe]],
        drums: [[0, 42, 0.3, I.timpani], [2, 66, 0.2, I.snare], [4, 42, 0.3, I.timpani], [6, 66, 0.2, I.snare]],
      },
      {
        pad: [43, 49, 55, 58],
        bass: [[0, 31, 1.5], [2, 31, 1.5], [4, 30, 2.2]],
        arp: [[0, 55, 0.8, -0.35], [2, 61, 0.8, 0.35], [4, 60, 0.8, -0.2], [6, 55, 0.8, 0.2]],
        lead: [[0, 67, 1.8, I.oboe], [2, 70, 1.8, I.oboe], [4, 69, 2.5, I.bell]],
        drums: [[0, 43, 0.3, I.timpani], [2, 66, 0.2, I.snare], [4, 43, 0.3, I.timpani], [6, 66, 0.2, I.snare]],
      },
      {
        pad: [40, 47, 52, 55],
        bass: [[0, 40, 1.5], [2, 40, 1.5], [4, 36, 2.2]],
        arp: [[0, 52, 0.8, -0.35], [2, 59, 0.8, 0.35], [4, 60, 0.8, -0.2], [6, 55, 0.8, 0.2]],
        lead: [[0, 72, 1.8, I.horn], [2, 70, 1.8, I.horn], [4, 67, 2.5, I.oboe]],
        drums: [[0, 40, 0.3, I.timpani], [2, 66, 0.2, I.snare], [4, 40, 0.3, I.timpani], [5, 66, 0.2, I.snare], [6, 66, 0.2, I.snare]],
      },
    ],
  },

  // 9. "Valkyrie's Ascent" — E Minor, 4/4, 120 BPM (noble tragic-heroic battle)
  {
    id: "battle_09",
    theme: THEME_TOKENS.battle,
    mode: MODE_TOKENS.e_minor,
    bpm: 120,
    beatsPerBar: 4,
    chord: [hz(40), hz(47), hz(52), hz(55)],
    lfo: 0.95,
    level: 0.12,
    padCutoff: 800,
    padInst: I.strings,
    arpInst: I.harp,
    loops: 2,
    bars: [
      {
        pad: [40, 47, 52, 55],
        bass: [[0, 40, 0.9], [1, 40, 0.45], [1.5, 40, 0.45], [2, 40, 0.9], [3, 47, 0.9]],
        arp: [[0, 64, 0.45, -0.35], [1, 67, 0.45, 0.35], [2, 71, 0.45, -0.25], [3, 67, 0.45, 0.25]],
        lead: [[0, 76, 1.5, I.strings], [1.5, 74, 0.5, I.strings], [2, 71, 1.8, I.horn]],
        drums: [[0, 40, 0.25, I.timpani], [1, 64, 0.15, I.snare], [2, 40, 0.25, I.timpani], [3, 64, 0.15, I.snare]],
      },
      {
        pad: [48, 55, 60, 64],
        bass: [[0, 36, 0.9], [1, 36, 0.45], [1.5, 36, 0.45], [2, 36, 0.9], [3, 43, 0.9]],
        arp: [[0, 60, 0.45, -0.35], [1, 64, 0.45, 0.35], [2, 67, 0.45, -0.25], [3, 72, 0.45, 0.25]],
        lead: [[0, 72, 1.5, I.strings], [1.5, 71, 0.5, I.strings], [2, 67, 1.8, I.horn]],
        drums: [[0, 36, 0.25, I.timpani], [1, 64, 0.15, I.snare], [2, 36, 0.25, I.timpani], [3, 64, 0.15, I.snare]],
      },
      {
        pad: [50, 57, 62, 66],
        bass: [[0, 38, 0.9], [1, 38, 0.45], [1.5, 38, 0.45], [2, 38, 0.9], [3, 45, 0.9]],
        arp: [[0, 62, 0.45, -0.35], [1, 66, 0.45, 0.35], [2, 69, 0.45, -0.25], [3, 74, 0.45, 0.25]],
        lead: [[0, 74, 1.0, I.horn], [1, 76, 1.0, I.horn], [2, 78, 1.8, I.horn]],
        drums: [[0, 38, 0.25, I.timpani], [1, 64, 0.15, I.snare], [2, 38, 0.25, I.timpani], [3, 64, 0.15, I.snare]],
      },
      {
        pad: [47, 54, 59, 63],
        bass: [[0, 35, 0.9], [1, 35, 0.45], [1.5, 35, 0.45], [2, 42, 0.9], [3, 35, 0.9]],
        arp: [[0, 59, 0.45, -0.35], [1, 63, 0.45, 0.35], [2, 66, 0.45, -0.25], [3, 71, 0.45, 0.25]],
        lead: [[0, 75, 1.8, I.horn], [2, 71, 1.8, I.strings]],
        drums: [[0, 35, 0.25, I.timpani], [1, 64, 0.15, I.snare], [2, 35, 0.25, I.timpani], [3, 64, 0.15, I.snare], [3.5, 64, 0.12, I.snare]],
      },
    ],
  },

  // 10. "Cataclysm" — D# Minor / Chromatic, 4/4, 146 BPM (apocalyptic wizard war)
  {
    id: "battle_10",
    theme: THEME_TOKENS.battle,
    mode: MODE_TOKENS.ds_chromatic_minor,
    bpm: 146,
    beatsPerBar: 4,
    chord: [hz(39), hz(46), hz(51), hz(54)],
    lfo: 1.7,
    level: 0.12,
    padCutoff: 660,
    padInst: I.choir,
    arpInst: I.bell,
    loops: 2,
    bars: [
      {
        pad: [51, 58, 63, 66],
        bass: [[0, 39, 0.4], [0.5, 39, 0.4], [1, 39, 0.4], [1.5, 39, 0.4], [2, 40, 0.4], [2.5, 40, 0.4], [3, 41, 0.4], [3.5, 42, 0.4]],
        arp: [[0, 63, 0.35, -0.35], [1, 66, 0.35, 0.35], [2, 70, 0.35, -0.35], [3, 75, 0.35, 0.35]],
        lead: [[0, 63, 0.9, I.brass], [1, 66, 0.9, I.brass], [2, 70, 0.9, I.brass], [3, 75, 0.9, I.brass]],
        drums: [[0, 39, 0.2, I.timpani], [0.5, 64, 0.1, I.snare], [1, 64, 0.1, I.snare], [2, 39, 0.2, I.timpani], [3, 64, 0.1, I.snare], [3.5, 64, 0.1, I.snare]],
      },
      {
        pad: [47, 54, 59, 63],
        bass: [[0, 35, 0.4], [0.5, 35, 0.4], [1, 35, 0.4], [1.5, 35, 0.4], [2, 37, 0.4], [2.5, 37, 0.4], [3, 39, 0.4], [3.5, 38, 0.4]],
        arp: [[0, 59, 0.35, -0.35], [1, 63, 0.35, 0.35], [2, 66, 0.35, -0.35], [3, 71, 0.35, 0.35]],
        lead: [[0, 71, 0.9, I.brass], [1, 70, 0.9, I.brass], [2, 66, 1.8, I.brass]],
        drums: [[0, 35, 0.2, I.timpani], [1, 64, 0.1, I.snare], [2, 37, 0.2, I.timpani], [3, 64, 0.1, I.snare], [3.5, 64, 0.1, I.snare]],
      },
      {
        pad: [46, 53, 58, 62],
        bass: [[0, 34, 0.4], [0.5, 34, 0.4], [1, 34, 0.4], [1.5, 34, 0.4], [2, 34, 0.4], [2.5, 41, 0.4], [3, 38, 0.4], [3.5, 34, 0.4]],
        arp: [[0, 58, 0.35, -0.35], [1, 62, 0.35, 0.35], [2, 65, 0.35, -0.35], [3, 70, 0.35, 0.35]],
        lead: [[0, 70, 1.4, I.bell], [1.5, 73, 0.5, I.bell], [2, 74, 1.8, I.brass]],
        drums: [[0, 34, 0.2, I.timpani], [1, 64, 0.1, I.snare], [2, 34, 0.2, I.timpani], [2.5, 64, 0.1, I.snare], [3, 64, 0.1, I.snare], [3.5, 64, 0.1, I.snare]],
      },
    ],
  },
];
