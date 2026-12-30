// T-830d: SFX cues reach the audio engine through the bus (SYS-02).
import { describe, expect, it } from "vitest";
import type { AudioEngine, SfxCue } from "../src/audio";
import { startAudio } from "../src/audio-wiring";
import { CUE, emitSfx } from "../src/sfx-bus";

describe("SFX bus", () => {
  it("plays emitted cues until the wiring is disposed", () => {
    const played: SfxCue[] = [];
    const engine = { playSfx: (c: SfxCue) => played.push(c), unlock() {}, setTheme() {}, setSettings() {}, playStinger() {} } as unknown as AudioEngine;
    const handle = startAudio(document, null, undefined, engine);
    emitSfx(CUE.chime);
    emitSfx(CUE.melee);
    handle.dispose();
    emitSfx(CUE.spell);
    expect(played).toEqual(["chime", "melee"]);
  });

  it("does not play a click sound when clicking a button", () => {
    const played: SfxCue[] = [];
    const engine = { playSfx: (c: SfxCue) => played.push(c), unlock() {}, setTheme() {}, setSettings() {}, playStinger() {} } as unknown as AudioEngine;
    const handle = startAudio(document, null, undefined, engine);
    const btn = document.createElement("button");
    document.body.appendChild(btn);
    btn.click();
    handle.dispose();
    btn.remove();
    expect(played).toEqual([]);
  });
});
