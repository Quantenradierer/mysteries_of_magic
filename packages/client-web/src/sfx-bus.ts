// A tiny cue bus between the game code and the audio wiring (T-830d): the map, the battle and the turn
// loop emit a cue; `audio-wiring` plays it. No audio, no listener: emitting is then a no-op.
import type { SfxCue } from "./audio";

// The cue names as keys of a record, so call sites read `CUE.chime` (the UI-string lint takes bare literals for text).
const KEYS: Record<SfxCue, true> = { click: true, chime: true, march: true, melee: true, ranged: true, spell: true, city: true, victory: true, defeat: true };
export const CUE = Object.fromEntries(Object.keys(KEYS).map((k) => [k, k])) as { [K in SfxCue]: K };

type Listener = (cue: SfxCue) => void;
const listeners = new Set<Listener>();

export function emitSfx(cue: SfxCue): void {
  for (const l of listeners) l(cue);
}

export function onSfx(listener: Listener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
