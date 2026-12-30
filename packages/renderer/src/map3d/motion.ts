// How finished models move: pure functions from "how far through a walk or a blow" to the pose of the parts.
// The battlefield's scheduler sets the pace; nothing here knows the time. Every motion starts and ends in the standing pose.
//
// Turns are about the model's own axes, the figure facing +z: `rx` > 0 tips what points up forward, and swings what hangs
// down back; `ry` > 0 turns to the figure's left; `rz` > 0 lifts the left side.
import type { Gait, Leg, Pose } from "./rig";

/** What a figure is doing; each value runs from 0 to 1, only `walk` counts cells. */
export interface Motion {
  walk?: { at: number; cells: number };
  strike?: number;
  shoot?: number;
  /** A breath or a throw before the blow of its own attack; not when it only strikes back. */
  before?: number;
  /** Struck by another. */
  hit?: number;
  /** A short sign of life: a wing beat, a look around. */
  idle?: number;
  /** For a model that is a whole stack: how far each of its figures has fallen, 0 standing to 1 gone. */
  fallen?: readonly number[];
}

/** How far each figure of a whole model has fallen when `standing` of `all` stand. */
export const fallenOf = (all: number, standing: number): number[] => Array.from({ length: all }, (_, i) => (i < standing ? 0 : 1));
/** The same on the way there from `was`: the lost ones fall, healed ones rise again. One that lies stays down. */
export const fallenAt = (was: readonly number[], standing: number, p: number): number[] => was.map((v, i) => (i < standing ? Math.min(v, 1 - p) : Math.max(v, p)));

export const TAU = Math.PI * 2;
const ease = (t: number): number => t * t * (3 - 2 * t);
const clamp = (t: number): number => Math.min(1, Math.max(0, t));
/** A curve through (time, value) points, smooth at each. */
export function curve(p: number, keys: readonly (readonly [number, number])[]): number {
  let from = keys[0]!;
  for (const to of keys) {
    if (p <= to[0]) return to[0] === from[0] ? to[1] : from[1] + (to[1] - from[1]) * ease((p - from[0]) / (to[0] - from[0]));
    from = to;
  }
  return from[1];
}
/** 0 at both ends and 1 between, so a motion has no jump. */
export const envelope = (at: number, all: number, soft: number): number => ease(clamp(Math.min(at, all - at) / soft));

/** The part of a shot's time in which the archer draws; then the arrow flies. */
export const LOOSE = 0.42;
/** The part of the time before a blow in which the figure draws breath or swings back; then the fire or the axe flies. */
export const RELEASE = 0.35;

/** Adds `b` to `a`: motions run on top of each other. */
export function add(a: Pose, b: Pose): Pose {
  const out: Pose = { ...a };
  for (const [name, turn] of Object.entries(b) as [keyof Pose, NonNullable<Pose[keyof Pose]>][]) {
    const was = out[name] ?? {};
    out[name] = { rx: (was.rx ?? 0) + (turn.rx ?? 0), ry: (was.ry ?? 0) + (turn.ry ?? 0), rz: (was.rz ?? 0) + (turn.rz ?? 0), x: (was.x ?? 0) + (turn.x ?? 0), y: (was.y ?? 0) + (turn.y ?? 0), z: (was.z ?? 0) + (turn.z ?? 0), s: (was.s ?? 1) * (turn.s ?? 1) };
  }
  return out;
}

// ---- Walks: `a` is the phase, `k` how far the motion has faded in ----

function march(a: number, k: number): Pose {
  const s = Math.sin(a) * k;
  const lift = (phase: number): number => Math.max(0, Math.cos(phase)) * k;
  return {
    body: { y: Math.abs(Math.cos(a)) * 0.022 * k, rx: 0.1 * k, rz: s * 0.04 },
    legL: { rx: -s * 0.6 },
    legR: { rx: s * 0.6 },
    shinL: { rx: lift(a) * 0.95 },
    shinR: { rx: lift(a + Math.PI) * 0.95 },
    chest: { ry: s * 0.16 },
    armL: { rx: s * 0.22 },
    armR: { rx: -s * 0.28 },
    weapon: { rx: s * 0.2 },
    head: { ry: -s * 0.1 },
    wingL: { rz: s * 0.1 },
    wingR: { rz: -s * 0.1 },
    tail: { ry: s * 0.25 },
  };
}

function gallop(a: number, k: number): Pose {
  const leg = (phase: number, reach: number): { rx: number } => ({ rx: (-Math.sin(phase) * reach + 0.08) * k });
  const fold = (phase: number, by: number): { rx: number } => ({ rx: Math.max(0, Math.cos(phase)) * by * k });
  return {
    body: { y: (0.02 + Math.sin(a + 0.6) * 0.028) * k, rx: Math.sin(a) * 0.09 * k },
    legL: leg(a, 0.75),
    legR: leg(a - 0.7, 0.75),
    shinL: fold(a, 1.2),
    shinR: fold(a - 0.7, 1.2),
    legBL: leg(a + Math.PI - 0.3, 0.7),
    legBR: leg(a + Math.PI - 1, 0.7),
    shinBL: fold(a + Math.PI - 0.3, 0.8),
    shinBR: fold(a + Math.PI - 1, 0.8),
    neck: { rx: (-Math.sin(a) * 0.12 + 0.12) * k },
    head: { rx: -Math.sin(a - 0.5) * 0.08 * k },
    tail: { rx: (0.5 + Math.sin(a) * 0.15) * k },
    rider: { y: Math.max(0, Math.sin(a + 0.2)) * 0.016 * k, rx: (0.12 - Math.sin(a) * 0.07) * k },
    weapon: { rx: 0.25 * k },
  };
}

function beat(a: number, k: number): Pose {
  const s = Math.sin(a) * k;
  const late = Math.sin(a - 0.95) * k;
  return {
    body: { y: -Math.sin(a - 0.5) * 0.045 * k, rx: 0.08 * k },
    wingL: { rz: s * 0.62 - 0.12 * k, ry: late * 0.12 },
    wingR: { rz: -s * 0.62 + 0.12 * k, ry: -late * 0.12 },
    tipL: { rz: late * 0.55 },
    tipR: { rz: -late * 0.55 },
    neck: { rx: s * 0.06 + 0.05 * k },
    head: { rx: -s * 0.05 },
    tail: { rx: -late * 0.12, ry: Math.sin(a * 0.5) * 0.16 * k },
    tailEnd: { ry: Math.sin(a * 0.5 - 0.8) * 0.3 * k },
    // The legs are drawn up and trail behind.
    legL: { rx: 0.8 * k + s * 0.05 },
    legR: { rx: 0.8 * k + s * 0.05 },
    legBL: { rx: 0.85 * k + late * 0.06 },
    legBR: { rx: 0.85 * k + late * 0.06 },
    shinL: { rx: 0.6 * k },
    shinR: { rx: 0.6 * k },
    shinBL: { rx: 0.35 * k },
    shinBR: { rx: 0.35 * k },
  };
}

/** A figure that walks beside its wagon: what moves the whole body in another model moves only the walker here. */
function beside({ body, ...rest }: Pose): Pose {
  return body ? { ...rest, rider: body } : rest;
}

/** How often a wheel turns for each cell of the way. */
const TURNS = 1.35;
/** A wagon under way: the walker marches, the ox plods with its head nodding, and the wheels roll. */
function haul(a: number, k: number, at: number, cells: number): Pose {
  // Whole turns for the whole way, so that the wheels stand as they stood; counted from half a turn back to half a turn on.
  const rolled = (at / cells) * Math.max(1, Math.round(cells * TURNS));
  const wheel = (rolled - Math.round(rolled)) * TAU;
  const step = (phase: number): { rx: number } => ({ rx: -Math.sin(phase) * 0.42 * k });
  return {
    ...beside(march(a, k)),
    wheel: { rx: wheel },
    wheelB: { rx: wheel },
    ox: { y: Math.abs(Math.cos(a)) * 0.008 * k, rz: Math.sin(a) * 0.03 * k },
    oxHead: { rx: (0.1 + Math.sin(a * 2) * 0.08) * k },
    oxLegL: step(a),
    oxLegBR: step(a - 0.5),
    oxLegR: step(a + Math.PI),
    oxLegBL: step(a + Math.PI - 0.5),
  };
}

/** A person on wings: leaning into the flight, the legs trailing. */
function hover(a: number, k: number): Pose {
  const s = Math.sin(a) * k;
  const late = Math.sin(a - 0.9) * k;
  return {
    body: { y: -Math.sin(a - 0.5) * 0.03 * k, rx: 0.3 * k },
    head: { rx: -0.2 * k },
    legL: { rx: 0.35 * k + late * 0.07 },
    legR: { rx: 0.55 * k - late * 0.07 },
    shinL: { rx: 0.5 * k },
    shinR: { rx: 0.35 * k },
    armL: { rx: s * 0.05 },
    armR: { rx: -s * 0.05 },
    wingL: { rz: s * 0.6 - 0.15 * k, ry: late * 0.12 },
    wingR: { rz: -s * 0.6 + 0.15 * k, ry: -late * 0.12 },
    tail: { rx: 0.25 * k - late * 0.12, ry: Math.sin(a * 0.5) * 0.15 * k },
    tailEnd: { ry: Math.sin(a * 0.5 - 0.8) * 0.25 * k },
  };
}

/** Steps, strides or wing beats for each cell. */
/** Steps of a march: pairs per tile. */
export const MARCH_RATE = 1.75;
const RATE = { march: MARCH_RATE, ride: 1, fly: 1, haul: 1.5, hover: 1.5 };
const WALK: Readonly<Record<Gait["walk"], (a: number, k: number, at: number, cells: number) => Pose>> = { march, ride: gallop, fly: beat, haul, hover };

// ---- Blows ----

const STRIKES: Readonly<Record<Gait["strike"], (p: number, gait: Gait) => Pose>> = {
  thrust: (p, { level: tip = 1.42 }) => {
    const arm = curve(p, [[0, 0], [0.32, 0.55], [0.52, -1], [0.66, -1], [1, 0]]);
    const level = curve(p, [[0, 0], [0.28, tip], [0.7, tip], [1, 0]]);
    const turn = curve(p, [[0, 0], [0.32, -0.5], [0.52, 0.55], [0.66, 0.5], [1, 0]]);
    const lean = curve(p, [[0, 0], [0.32, -0.08], [0.52, 0.22], [0.68, 0.2], [1, 0]]);
    return { body: { rx: lean }, chest: { ry: turn }, head: { ry: -turn * 0.8 }, armR: { rx: arm, ry: -turn * 0.6 }, weapon: { rx: level - arm - lean }, armL: { rx: lean, ry: -turn * 0.3 }, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.8 } };
  },
  slash: (p) => {
    const arm = curve(p, [[0, 0], [0.34, -1.75], [0.56, -0.25], [0.7, -0.15], [1, 0]]);
    const blade = curve(p, [[0, 0], [0.34, -0.75], [0.56, 1.35], [0.7, 1.45], [1, 0]]);
    const turn = curve(p, [[0, 0], [0.34, -0.45], [0.56, 0.6], [0.7, 0.55], [1, 0]]);
    const lean = curve(p, [[0, 0], [0.34, -0.1], [0.56, 0.24], [0.7, 0.2], [1, 0]]);
    return { body: { rx: lean }, chest: { ry: turn }, head: { ry: -turn * 0.8 }, armR: { rx: arm, rz: curve(p, [[0, 0], [0.34, -0.3], [0.56, 0.25], [1, 0]]) }, weapon: { rx: blade - arm - lean }, armL: { rx: lean * 0.6, ry: -turn * 0.4 }, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.8 } };
  },
  chop: (p) => {
    const arm = curve(p, [[0, 0], [0.38, -1.7], [0.6, 0.05], [0.74, 0.1], [1, 0]]);
    const blade = curve(p, [[0, 0], [0.38, -0.95], [0.6, 1.5], [0.74, 1.6], [1, 0]]);
    const turn = curve(p, [[0, 0], [0.38, -0.5], [0.6, 0.6], [0.74, 0.55], [1, 0]]);
    const lean = curve(p, [[0, 0], [0.38, -0.16], [0.6, 0.32], [0.74, 0.28], [1, 0]]);
    return { body: { rx: lean, y: curve(p, [[0, 0], [0.45, 0.05], [0.6, 0], [1, 0]]) }, chest: { ry: turn }, head: { ry: -turn * 0.8, rx: -lean * 0.5 }, armR: { rx: arm }, weapon: { rx: blade - arm - lean }, armL: { rx: lean * 0.8, ry: -turn * 0.4 }, legL: { rx: -lean * 1.8 }, legR: { rx: lean * 1.5 } };
  },
  lance: (p) => {
    const level = curve(p, [[0, 0], [0.34, 1.38], [0.72, 1.42], [1, 0]]);
    const rear = curve(p, [[0, 0], [0.3, -0.2], [0.55, 0.06], [1, 0]]);
    const lean = curve(p, [[0, 0], [0.3, 0], [0.55, 0.24], [0.72, 0.2], [1, 0]]);
    return { body: { rx: rear }, rider: { rx: lean - rear * 0.5 }, armR: { rx: curve(p, [[0, 0], [0.34, 0.5], [0.55, -0.35], [0.72, -0.3], [1, 0]]) }, weapon: { rx: level - rear * 0.5 - lean - curve(p, [[0, 0], [0.34, 0.5], [0.55, -0.35], [0.72, -0.3], [1, 0]]), z: curve(p, [[0, 0], [0.34, -0.03], [0.55, 0.06], [1, 0]]) }, legL: { rx: rear * 3.2 }, legR: { rx: rear * 2.2 }, shinL: { rx: -rear * 4 }, shinR: { rx: -rear * 5 }, legBL: { rx: -rear }, legBR: { rx: -rear }, neck: { rx: rear * 0.8 }, tail: { rx: -rear } };
  },
  /** An archer strikes with the bow itself, in a wide sweep from the left; the arrow is off the string meanwhile. */
  sweep: (p) => {
    const turn = curve(p, [[0, 0], [0.32, 0.75], [0.56, -0.75], [0.7, -0.7], [1, 0]]);
    const lean = curve(p, [[0, 0], [0.32, -0.12], [0.56, 0.24], [0.7, 0.2], [1, 0]]);
    const away = curve(p, [[0, 0], [0.14, 1], [0.86, 1], [1, 0]]);
    return { body: { rx: lean }, chest: { ry: turn }, head: { ry: -turn * 0.8 }, armL: { rx: curve(p, [[0, 0], [0.32, -0.25], [0.56, 0.3], [0.7, 0.3], [1, 0]]), ry: curve(p, [[0, 0], [0.32, 0.65], [0.56, -0.1], [1, 0]]) }, armR: { rx: away * 0.9 }, string: { z: away * 0.043 }, arrow: { s: 1 - away }, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.8 } };
  },
  bite: (p) => {
    const lunge = curve(p, [[0, 0], [0.34, -0.42], [0.56, 0.62], [0.68, 0.55], [1, 0]]);
    const up = curve(p, [[0, 0], [0.34, 0.5], [0.6, -0.42], [1, 0]]);
    return { body: { rx: lunge * 0.35, y: curve(p, [[0, 0], [0.34, 0.06], [0.58, -0.015], [1, 0]]) }, neck: { rx: lunge }, head: { rx: -lunge * 0.75 }, jaw: { rx: curve(p, [[0, 0], [0.3, 0.45], [0.5, 0.62], [0.62, 0.05], [1, 0]]) }, wingL: { rz: up }, wingR: { rz: -up }, tipL: { rz: up * 0.6 }, tipR: { rz: -up * 0.6 }, legL: { rx: -lunge * 0.8 }, legR: { rx: -lunge * 0.8 }, tail: { rx: -lunge * 0.3 } };
  },
};

function draw(p: number): Pose {
  const pull = p < LOOSE ? curve(p, [[0, 0], [LOOSE * 0.8, 1]]) : curve(p, [[LOOSE, 1], [LOOSE + 0.05, 0]]);
  // Half drawn at rest; loosed, the string runs straight until the next arrow is on it.
  const slack = curve(p, [[LOOSE, 0], [LOOSE + 0.05, 1], [0.72, 1], [1, 0]]);
  const hold = curve(p, [[0, 0], [LOOSE * 0.7, 1], [0.62, 1], [1, 0]]);
  // The hand stays back for a moment after it has let go; the next arrow comes with it.
  const hand = p < LOOSE ? pull : curve(p, [[LOOSE, 1], [0.6, 1.15], [1, 0]]);
  return { chest: { rx: -hold * 0.12 }, string: { z: slack * 0.043 - pull * 0.05 }, arrow: { s: p > LOOSE ? curve(p, [[0.84, 0], [0.92, 1]]) : 1 }, armR: { ry: -hand * 0.5 }, foreR: { ry: hand * 0.42, z: -hand * 0.045 } };
}

/** The staff goes up and back while its light grows; thrown forward, the light leaves it. */
function cast(p: number): Pose {
  const arm = curve(p, [[0, 0], [LOOSE * 0.75, -1.15], [LOOSE + 0.04, -0.7], [0.62, -0.62], [1, 0]]);
  const staff = curve(p, [[0, 0], [LOOSE * 0.75, -0.42], [LOOSE + 0.04, 0.72], [0.62, 0.66], [1, 0]]);
  const turn = curve(p, [[0, 0], [LOOSE * 0.75, -0.35], [LOOSE + 0.04, 0.4], [0.62, 0.36], [1, 0]]);
  const lean = curve(p, [[0, 0], [LOOSE * 0.75, -0.14], [LOOSE + 0.04, 0.16], [0.62, 0.14], [1, 0]]);
  const other = curve(p, [[0, 0], [LOOSE * 0.75, -0.8], [LOOSE + 0.04, -0.35], [0.62, -0.3], [1, 0]]);
  return {
    body: { rx: lean },
    chest: { ry: turn },
    head: { ry: -turn * 0.8, rx: -lean * 0.6 },
    armR: { rx: arm },
    weapon: { rx: staff - arm - lean },
    armL: { rx: other, rz: -other * 0.5 },
    spark: { s: curve(p, [[0, 1], [LOOSE * 0.9, 1.75], [LOOSE + 0.03, 0.3], [0.66, 0.3], [1, 1]]) },
    legL: { rx: -lean * 2 },
    legR: { rx: lean * 1.8 },
  };
}
const SHOOT = { bow: draw, cast };

// ---- Before the blow ----

/** Drawn back (1) until just before the breath or the axe leaves, then forward (1) until it is over. */
export const drawnBack = (p: number): number => curve(p, [[0, 0], [RELEASE * 0.85, 1], [RELEASE + 0.1, 0], [1, 0]]);
export const letGo = (p: number): number => curve(p, [[0, 0], [RELEASE * 0.85, 0], [RELEASE + 0.1, 1], [0.86, 1], [1, 0]]);

/** The head goes up and back with the jaws opening, then forward with the fire. */
function breathe(gait: Gait, p: number): Pose {
  const [back, out] = [drawnBack(p), letGo(p)];
  if (gait.walk === "march" || gait.walk === "hover") {
    const lean = out * 0.14 - back * 0.1;
    return { body: { rx: lean }, chest: { rx: out * 0.22 - back * 0.3 }, head: { rx: -back * 0.35 - out * 0.12 }, armL: { rx: back * 0.3 - out * 0.1 }, armR: { rx: back * 0.3 - out * 0.1 }, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.8 } };
  }
  const up = back * 0.45 - out * 0.3;
  return {
    body: { rx: out * 0.05 - back * 0.1, z: out * 0.03 - back * 0.05 },
    neck: { rx: out * 0.34 - back * 0.45 },
    head: { rx: out * 0.06 - back * 0.15 },
    jaw: { rx: back * 0.3 + out * 0.5 },
    wingL: { rz: up }, wingR: { rz: -up }, tipL: { rz: up * 0.6 }, tipR: { rz: -up * 0.6 },
    tail: { rx: back * 0.2 - out * 0.12 },
  };
}

/** Overhead and forward, as one throws an axe. A rider throws from the saddle. */
function hurl(gait: Gait, p: number): Pose {
  const [back, out] = [drawnBack(p), letGo(p)];
  const arm = -back * 1.9 - out * 0.45;
  const turn = out * 0.5 - back * 0.45;
  const lean = out * 0.2 - back * 0.14;
  const upper: Pose = { chest: { ry: turn }, head: { ry: -turn * 0.8 }, armR: { rx: arm }, weapon: { rx: out * 0.95 - back * 0.7 - arm - lean }, armL: { ry: -turn * 0.4 } };
  return gait.walk === "ride" ? { ...upper, rider: { rx: lean } } : { ...upper, body: { rx: lean }, legL: { rx: -lean * 2 }, legR: { rx: lean * 1.8 } };
}
const BEFORE = { breathe, throw: hurl };

const flinch = (gait: Gait, p: number): Pose => {
  const k = curve(p, [[0, 0], [0.3, 1], [1, 0]]);
  return gait.walk === "march" || gait.walk === "hover" || gait.walk === "haul" ? { body: { z: -k * 0.03 }, chest: { rx: -k * 0.32 }, head: { rx: k * 0.2 }, armL: { rx: -k * 0.35 }, legR: { rx: k * 0.3 } } : { body: { rx: -k * 0.12, z: -k * 0.03 }, neck: { rx: -k * 0.3 }, head: { rx: k * 0.25 } };
};

const idle = (gait: Gait, p: number): Pose => {
  if (gait.walk === "fly") return beat(p * TAU, envelope(p, 1, 0.2));
  const look = Math.sin(p * TAU) * envelope(p, 1, 0.25);
  if (gait.walk === "hover") {
    const { body, wingL, wingR, tail, tailEnd } = hover(p * TAU * 2, envelope(p, 1, 0.2) * 0.8);
    return { body: { y: body!.y }, wingL, wingR, tail, tailEnd, head: { ry: look * 0.4 } };
  }
  if (gait.walk === "ride") return { neck: { rx: curve(p, [[0, 0], [0.25, 0.28], [0.5, -0.12], [1, 0]]), ry: look * 0.12 }, legR: { rx: curve(p, [[0, 0], [0.3, -0.55], [0.6, 0.1], [1, 0]]) }, shinR: { rx: curve(p, [[0, 0], [0.3, 0.9], [0.6, 0], [1, 0]]) }, tail: { ry: look * 0.5 }, chest: { ry: look * 0.15 } };
  return { head: { ry: look * 0.4 }, chest: { rx: -envelope(p, 1, 0.5) * 0.06, ry: look * 0.1 }, armR: { rx: -envelope(p, 1, 0.4) * 0.22 } };
};

/** The pose of a figure; `offset` (0 to 1) lets the figures of a stack keep step a little loosely. */
export function poseOf(gait: Gait, motion: Motion, offset = 0): Pose {
  let pose: Pose = {};
  const whole = (p: Pose): Pose => (gait.walk === "haul" ? beside(p) : p);
  // The blows of a stack do not fall at the same moment: each figure uses its own part of the time.
  const own = (p: number): number => clamp((p - offset * 0.16) / 0.84);
  if (motion.walk) {
    const { at, cells } = motion.walk;
    pose = add(pose, gait.own?.walk?.(at, cells, offset) ?? WALK[gait.walk]((at * RATE[gait.walk] + offset * 0.18) * TAU, envelope(at, cells, 0.25), at, cells));
  }
  if (motion.strike !== undefined) pose = add(pose, gait.own?.strike?.(own(motion.strike)) ?? whole(STRIKES[gait.strike](own(motion.strike), gait)));
  // Wings go up with the arm and down with the blow.
  if (gait.walk === "hover" && motion.strike !== undefined) {
    const up = curve(own(motion.strike), [[0, 0], [0.34, 0.45], [0.58, -0.6], [1, 0]]);
    pose = add(pose, { wingL: { rz: up }, wingR: { rz: -up } });
  }
  if (gait.walk === "hover" && motion.shoot !== undefined) {
    const { wingL, wingR } = hover(motion.shoot * TAU * 2, envelope(motion.shoot, 1, 0.2) * 0.5);
    pose = add(pose, { wingL: wingL!, wingR: wingR! });
  }
  if (motion.shoot !== undefined && gait.shoot) pose = add(pose, gait.own?.shoot?.(motion.shoot) ?? whole(SHOOT[gait.shoot](motion.shoot)));
  if (motion.before !== undefined && gait.before) pose = add(pose, gait.own?.before?.(motion.before) ?? BEFORE[gait.before](gait, motion.before));
  if (motion.hit !== undefined) pose = add(pose, gait.own?.hit?.(own(motion.hit)) ?? whole(flinch(gait, own(motion.hit))));
  if (motion.idle !== undefined) pose = add(pose, gait.own?.idle?.(own(motion.idle)) ?? whole(idle(gait, own(motion.idle))));
  motion.fallen?.forEach((p, i) => {
    if (p > 0 && gait.own?.fall) pose = add(pose, gait.own.fall(i, p));
  });
  if (gait.stride !== undefined) for (const leg of ["legL", "legR", "shinL", "shinR"] as const) if (pose[leg]) pose[leg] = { ...pose[leg], rx: (pose[leg].rx ?? 0) * gait.stride };
  if (motion.walk && gait.legs && (gait.walk === "march" || gait.walk === "haul")) pose = planted(gait, gait.legs, pose, envelope(motion.walk.at, motion.walk.cells, 0.25));
  return pose;
}

/** A walking pose with both legs swinging evenly about the upright, and the figure as low as its lower sole needs. */
function planted(gait: Gait, legs: readonly Leg[], pose: Pose, k: number): Pose {
  const out: Pose = { ...pose };
  let sole = Infinity;
  for (const { name, hip, knee, ankle } of legs) {
    // At rest one foot stands before the other.
    const rest = Math.atan2(ankle[1] - hip[1], hip[0] - ankle[0]);
    const rx = (pose[name]?.rx ?? 0) + rest * k;
    out[name] = { ...pose[name], rx };
    const bend = rx + (pose[name === "legL" ? "shinL" : "shinR"]?.rx ?? 0);
    const down = (y: number, z: number, a: number): number => y * Math.cos(a) - z * Math.sin(a);
    // Heel and toe, both on the ground at rest.
    for (const z of [-0.7, 1.7]) sole = Math.min(sole, hip[0] + down(knee[0] - hip[0], knee[1] - hip[1], rx) + down(-knee[0], ankle[1] - knee[1] + z * ankle[0], bend));
  }
  if (gait.twoHands) for (const name of ["armR", "weapon"] as const) out[name] = { ...pose[name], rx: (pose[name]?.rx ?? 0) * 0.35 };
  const whole = gait.walk === "haul" ? "rider" : "body";
  out[whole] = { ...pose[whole], y: -sole };
  return out;
}
