import data from "./audio-data.json";
// Connects the audio engine to the page (T-830b): first-gesture unlock, UI click cues, settings changes,
// presentation stingers and the overland/battle themes.
import type { PresentationQueue } from "ui";
import { onSfx } from "./sfx-bus";
import type { AudioSettings, StingerCue, Theme } from "./audio";
import { AudioEngine, browserContextFactory } from "./audio";

export interface AudioHandle {
  engine: AudioEngine;
  /** Pushes new settings (toggles, volumes) into the engine. */
  settings(next: AudioSettings): void;
  dispose(): void;
}

function stingerFor(item: { t: string; kind?: string }): StingerCue {
  if (item.t === "announcement") return data.stinger.announcement as StingerCue;
  if (item.kind === "conquest") return data.stinger.conquest as StingerCue;
  if (item.kind === "return") return data.stinger.event as StingerCue;
  return data.stinger.ending as StingerCue;
}

export function startAudio(
  doc: Document,
  mapHost: HTMLElement | null,
  presentation: PresentationQueue | undefined,
  engine = new AudioEngine(browserContextFactory()),
): AudioHandle {
  // Context creation and the music start run a moment after the first gesture, off the click path,
  // so game start (the map render) never competes with audio init.
  let scheduled = false;
  let unlockTimer: ReturnType<typeof setTimeout> | undefined;
  const unlock = (): void => {
    if (scheduled) return;
    scheduled = true;
    unlockTimer = setTimeout(() => {
      unlockTimer = undefined;
      engine.unlock();
      engine.setTheme(mapHost?.hidden ? (data.theme.battle as Theme) : (data.theme.overland as Theme));
    }, 1500);
  };
  doc.addEventListener("pointerdown", unlock);
  doc.addEventListener("keydown", unlock);
  doc.addEventListener("click", unlock);
  const syncTheme = (): void => engine.setTheme(mapHost?.hidden ? (data.theme.battle as Theme) : (data.theme.overland as Theme));
  const observer = mapHost && typeof MutationObserver !== "undefined" ? new MutationObserver(syncTheme) : undefined;
  if (mapHost) observer?.observe(mapHost, { attributes: true, attributeFilter: [data.attr.hidden] });
  const unsubSfx = onSfx((cue) => engine.playSfx(cue));
  let last: unknown;
  const unsub = presentation?.subscribe((item) => {
    if (item && item !== last) engine.playStinger(stingerFor(item));
    last = item;
  });
  return {
    engine,
    settings: (next) => engine.setSettings(next),
    dispose() {
      if (unlockTimer !== undefined) {
        clearTimeout(unlockTimer);
        unlockTimer = undefined;
      }
      doc.removeEventListener("pointerdown", unlock);
      doc.removeEventListener("keydown", unlock);
      doc.removeEventListener("click", unlock);
      observer?.disconnect();
      unsub?.();
      unsubSfx();
      (engine as { dispose?: () => void }).dispose?.();
    },
  };
}
