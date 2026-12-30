// Day-night sun cycle per plane: Solarius has 18 turns of day and 6 of night; Lunarius has 6 of day and 18 of night.
import type { PlaneName } from "../terrain-art";
import { PLANE_LOOKS } from "./plane-look";

/** Total turns in one full day-night cycle. */
export const CYCLE_TURNS = 24;

/** Daytime turns per cycle on each plane (the remainder is night). */
export const PLANE_DAY_TURNS: Readonly<Record<PlaneName, number>> = {
  solarius: 18,
  lunarius: 6,
};

export interface SunState {
  isDay: boolean;
  /** Turn index within the 24-turn cycle (0..23). */
  phase: number;
  /** Progress within the current half-cycle (0..1). */
  progress: number;
  /** Directional light offset from the camera's look-at point. */
  position: readonly [number, number, number];
  sunColor: number;
  sunPower: number;
  skyColor: number;
  bounceColor: number;
  ambient: number;
}

interface LightKeyframe {
  sunColor: number;
  sunPower: number;
  skyColor: number;
  bounceColor: number;
  ambient: number;
}

const SUN_RADIUS = 34;

const SOLARIUS_FRAMES: Record<"morning" | "noon" | "evening" | "night", LightKeyframe> = {
  morning: {
    sunColor: 0xffd79e,
    sunPower: 2.25,
    skyColor: 0xdbe8ff,
    bounceColor: 0x6a5a44,
    ambient: 1.35,
  },
  noon: {
    sunColor: PLANE_LOOKS.solarius.sun,
    sunPower: 2.7,
    skyColor: 0xe6f0ff,
    bounceColor: 0x76644c,
    ambient: 1.6,
  },
  evening: {
    sunColor: 0xff9f5c,
    sunPower: 1.85,
    skyColor: 0xdab4c4,
    bounceColor: 0x5c4248,
    ambient: 1.15,
  },
  night: {
    sunColor: 0x8ea8e8,
    sunPower: 0.75,
    skyColor: 0x4b5d8f,
    bounceColor: 0x26283e,
    ambient: 0.7,
  },
};

const LUNARIUS_FRAMES: Record<"morning" | "noon" | "evening" | "night", LightKeyframe> = {
  morning: {
    sunColor: 0xffd6f4,
    sunPower: 2.35,
    skyColor: 0xe2d4ff,
    bounceColor: 0x6b4e78,
    ambient: 1.55,
  },
  noon: {
    sunColor: 0xfff0fc,
    sunPower: 2.8,
    skyColor: 0xf0e4ff,
    bounceColor: 0x7c5c8a,
    ambient: 1.75,
  },
  evening: {
    sunColor: 0xf0b2ec,
    sunPower: 2.1,
    skyColor: 0xd4c0f8,
    bounceColor: 0x624670,
    ambient: 1.45,
  },
  night: {
    sunColor: 0xc2aee8,
    sunPower: 1.5,
    skyColor: 0xa492d8,
    bounceColor: 0x4b385a,
    ambient: 1.2,
  },
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(lerp(ar, br, t));
  const g = Math.round(lerp(ag, bg, t));
  const bl = Math.round(lerp(ab, bb, t));
  return (r << 16) | (g << 8) | bl;
}

function mixFrames(a: LightKeyframe, b: LightKeyframe, t: number): LightKeyframe {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    sunColor: lerpRgb(a.sunColor, b.sunColor, clamped),
    sunPower: lerp(a.sunPower, b.sunPower, clamped),
    skyColor: lerpRgb(a.skyColor, b.skyColor, clamped),
    bounceColor: lerpRgb(a.bounceColor, b.bounceColor, clamped),
    ambient: lerp(a.ambient, b.ambient, clamped),
  };
}

/** Computes the sun/moon position and lighting state for `plane` at 1-based `turn`. */
export function sunStateAt(plane: PlaneName, turn = 1): SunState {
  const wholeTurn = Number.isFinite(turn) ? Math.floor(turn) : 1;
  const phase = (((wholeTurn - 1) % CYCLE_TURNS) + CYCLE_TURNS) % CYCLE_TURNS;
  const dayTurns = PLANE_DAY_TURNS[plane];
  const nightTurns = CYCLE_TURNS - dayTurns;
  const isDay = phase < dayTurns;
  const frames = plane === "solarius" ? SOLARIUS_FRAMES : LUNARIUS_FRAMES;

  if (isDay) {
    const progress = dayTurns > 1 ? phase / (dayTurns - 1) : 0.5;
    const elev = 0.42 + Math.sin(progress * Math.PI) * 0.76;
    const horiz = -Math.cos(progress * Math.PI);
    const dx = horiz * Math.cos(elev) * SUN_RADIUS;
    const dy = Math.sin(elev) * SUN_RADIUS;
    const dz = 9 + Math.sin(progress * Math.PI) * 3;
    const light = progress < 0.5
      ? mixFrames(frames.morning, frames.noon, progress * 2)
      : mixFrames(frames.noon, frames.evening, (progress - 0.5) * 2);
    return {
      isDay: true,
      phase,
      progress,
      position: [dx, dy, dz],
      ...light,
    };
  }

  const progress = nightTurns > 1 ? (phase - dayTurns) / (nightTurns - 1) : 0.5;
  const elev = 0.55 + Math.sin(progress * Math.PI) * 0.45;
  const horiz = -Math.cos(progress * Math.PI);
  const radius = SUN_RADIUS * 0.85;
  const dx = horiz * Math.cos(elev) * radius;
  const dy = Math.sin(elev) * radius;
  const dz = 10;
  // Ease into midnight from evening and back toward morning before dawn.
  const light = progress < 0.25
    ? mixFrames(frames.evening, frames.night, 0.45 + (progress / 0.25) * 0.55)
    : progress > 0.75
      ? mixFrames(frames.night, frames.morning, ((progress - 0.75) / 0.25) * 0.55)
      : frames.night;

  return {
    isDay: false,
    phase,
    progress,
    position: [dx, dy, dz],
    ...light,
  };
}
