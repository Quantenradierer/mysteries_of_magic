// How the two dragons of the start screen fly: their way round the towers, and what every joint does on it. Pure.
import { add, poseOf, TAU } from "../map3d/motion";
import type { Gait, Pose } from "../map3d/rig";
import { about, NECK_CHAIN, TAIL_CHAIN, WING_CHAINS } from "./supple";

const smooth = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

const hash01 = (a: number, b: number, c: number): number => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453123;
  return s - Math.floor(s);
};

/**
 * When a dragon breathes fire: irregular, independent bursts over time.
 * `amount` is the flame strength (0..1), `open` is how wide the jaw opens (0..1),
 * and `phase` is progress through the current burst (0..1).
 */
export function dragonFire(side: 1 | -1, t: number, seed = 0): { amount: number; open: number; phase: number } {
  const slot = 11;
  const k = Math.floor(t / slot);
  // Skip the first moment at seed = 0 so the static backdrop picture stays calm.
  if (seed === 0 && k === 1 && Math.abs(t - 14.4) < 1.2) return { amount: 0, open: 0, phase: 0 };
  if (hash01(k, side, seed) >= 0.58) return { amount: 0, open: 0, phase: 0 };
  const start = k * slot + 1.4 + hash01(k + 17, side, seed) * 6.4;
  const dur = 1.5 + hash01(k + 31, side, seed) * 1.1;
  const u = (t - start) / dur;
  if (u <= -0.15 || u >= 1.1) return { amount: 0, open: 0, phase: 0 };
  // Jaw opens slightly ahead of the flame and closes as it dies away.
  const open = smooth((u + 0.15) / 0.28) * (1 - smooth((u - 0.72) / 0.38));
  if (u <= 0 || u >= 1) return { amount: 0, open, phase: Math.max(0, Math.min(1, u)) };
  const amount = smooth(u / 0.16) * (1 - smooth((u - 0.68) / 0.32));
  return { amount, open, phase: u };
}

/** Where it is: no plain circle, it swings out and in and rises and sinks in an uneven rhythm. */
function way(side: 1 | -1, phase: number, t: number): [number, number, number] {
  const turn = phase - t * 0.17 * side;
  const r = (side < 0 ? 5.1 : 5.6) * (1 + Math.sin(t * 0.23 + phase) * 0.06);
  const lift = side < 0 ? -2.9 + Math.sin(t * 0.31) * 0.5 : 2.7 + Math.sin(t * 0.27 + 2) * 0.45;
  return [Math.cos(turn) * r, lift + Math.sin(t * 0.53 + phase) * 0.12, Math.sin(turn) * r * 0.86];
}

/** Flight path, bank and pitch, and the pose of a circling dragon with the joints of `supple.ts`. */
export function flyerFlight(side: 1 | -1, phase: number, t: number, gait: Gait, fire = 0): {
  position: [number, number, number];
  rotation: [number, number, number];
  pose: Pose;
} {
  const h = 0.05;
  const [here, before, after] = [way(side, phase, t), way(side, phase, t - h), way(side, phase, t + h)];
  const [vx, climb, vz] = [0, 1, 2].map((i) => (after[i]! - before[i]!) / (2 * h)) as [number, number, number];
  const bank = (side < 0 ? 0 : Math.PI) + (0.38 + Math.sin(t * 0.45 + phase) * 0.09) * side;

  // It beats its wings for a while and then glides. The glide stills the wings, not the rest of it.
  const beat = t * 0.62 + phase;
  const a = (50 + beat) * TAU;
  const glide = smooth((Math.sin(t * 0.45 + phase) - 0.35) * 3);
  const power = 1 - glide * 0.8;
  const base = poseOf(gait, { walk: { at: 50 + beat, cells: 100_000 } });
  for (const p of Object.values(base)) for (const k of ["rx", "ry", "rz", "y"] as const) if (p[k] !== undefined) p[k] *= power;

  const look = Math.sin(t * 0.55 + phase);
  const lookLead = Math.sin(t * 0.55 + phase + 0.4);
  // Slow waves that never stop, also in a glide.
  const drift = t * 1.35 + phase;
  const flex: Pose = {
    // Stretched out along its way, not upright as it stands on the map; the body rises with the downstroke.
    body: { rx: 0.42 + Math.cos(a) * 0.065 * power, ry: -look * 0.04, rz: look * 0.055, y: Math.cos(a) * 0.04 * power, z: -0.22 },
    chest: { rx: Math.sin(a - 0.5) * 0.115 * power + Math.sin(drift) * 0.04, ry: -0.05 + look * 0.09, rz: Math.sin(drift * 0.8) * 0.06 },
    head: {
      rx: -0.52 + Math.sin(a - 1.9) * 0.14 * (1 - glide * 0.4) + side * climb * 0.38 - fire * 0.12,
      ry: -0.14 + lookLead * 0.2,
      rz: 0.12 + lookLead * 0.12,
    },
    jaw: { rx: (0.04 + Math.max(0, Math.sin(a - 0.6)) * 0.1) * (1 - glide * 0.5) + smooth((Math.sin(t * 0.37 + phase) - 0.8) * 5) * 0.3 + fire * 0.55 },
  };
  // Waves run out along neck and tail: each joint does what the one before it did a moment ago.
  NECK_CHAIN.forEach((name, i) => {
    flex[name] = {
      rx: 0.09 + Math.sin(a - 0.6 - i * 0.55) * 0.105 * (1 - glide * 0.45) + Math.sin(drift - i * 0.65) * 0.05 + side * climb * 0.16 - fire * 0.03,
      ry: -0.05 + Math.sin(t * 0.55 + phase - 0.3 + i * 0.16) * 0.075 + Math.sin(drift * 0.9 - i * 0.75) * 0.055,
      rz: look * 0.03 + Math.sin(drift * 0.7 - i * 0.5) * 0.03,
    };
  });
  TAIL_CHAIN.forEach((name, i) => {
    const loose = 1 + i * 0.18;
    flex[name] = {
      rx: -0.03 + Math.sin(a - 1.2 - i * 0.65) * 0.105 * loose * (1 - glide * 0.4) + Math.sin(drift * 0.8 - i * 0.55) * 0.045,
      ry: 0.05 + Math.sin(drift - i * 0.68) * 0.135 * loose,
      rz: Math.sin(drift * 0.9 - i * 0.6) * 0.035 * loose,
    };
  });
  // The air bends the wings: the tips follow late, fold in a little on the way up and are pressed up while it glides.
  const up = Math.max(0, Math.cos(a)) * power;
  const stroke = Math.sin(a - 0.8) * power;
  for (const [s, sign] of [["L", 1], ["R", -1]] as const) {
    flex[`wing${s}`] = { rz: sign * (glide * 0.11 + Math.sin(drift + (sign < 0 ? 0.5 : 0)) * 0.065 * glide + stroke * 0.05), ry: sign * up * 0.18 };
    flex[`tip${s}`] = { ry: sign * up * 0.26, rz: -sign * (up * 0.15 - stroke * 0.06) };
    WING_CHAINS[s].forEach((name, i) => {
      const bend = Math.sin(a - 1.55 - i * 0.55) * (0.4 + i * 0.11) * power + glide * (0.12 + Math.sin(t * 3.1 + i * 0.8 + sign) * 0.045);
      // About the line from the wrist to the last finger, so that the skin arches instead of being pulled along itself.
      flex[name] = about(0, 0.75, 0.66, sign * bend);
    });
    flex[`leg${s}`] = { rx: 0.34 + Math.sin(a - 1.1 + sign * 0.2) * 0.08 * power, rz: -sign * 0.07 };
    flex[`legB${s}`] = { rx: 0.36 + Math.sin(a - 1.4 + sign * 0.3) * 0.11 };
    flex[`shinB${s}`] = { rx: 0.18 + Math.sin(a - 2.1 + sign * 0.3) * 0.15 };
  }
  return { position: here, rotation: [-climb * 1.35, Math.atan2(vx, vz), bank], pose: add(base, flex) };
}
