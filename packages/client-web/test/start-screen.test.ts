// The start screen's scene comes and goes with the main menu (docs/ui-visual-guide.md §2). The scene itself is a stand-in
// here; e2e/start-screen.spec.ts runs the real one in a browser.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WEBGL, type StartScene, type StartSceneOptions, type WebGLKind } from "renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountStartScreen, SceneState, type StartScreenHandle } from "../src/start-screen";

const html = readFileSync(join(import.meta.dirname, "../index.html"), "utf8");
const css = readFileSync(join(import.meta.dirname, "../src/start-screen.css"), "utf8");

interface Fake {
  options: StartSceneOptions;
  signal: AbortSignal;
  calls: string[];
}
let made: Fake[];
let handle: StartScreenHandle | undefined;

const el = (id: string): HTMLElement => document.getElementById(id)!;
const state = (): string | undefined => document.querySelector<HTMLElement>(".screen-menu")!.dataset.scene;

/** Mounts the page's own markup; `create` can fail or wait. */
function mount({ kind = WEBGL.hardware as WebGLKind, before = (): Promise<void> => Promise.resolve() } = {}): StartScreenHandle {
  const create = async (host: HTMLElement, options: StartSceneOptions, signal: AbortSignal): Promise<StartScene> => {
    const fake: Fake = { options, signal, calls: [] };
    made.push(fake);
    await before();
    const canvas = document.createElement("canvas");
    host.append(canvas);
    const note = (name: string) => (arg?: unknown): void => void fake.calls.push(arg === undefined ? name : `${name} ${String(arg)}`);
    return { wait: note("wait"), arrive: note("arrive"), pause: note("pause"), destroy: () => { canvas.remove(); fake.calls.push("destroy"); } } as unknown as StartScene;
  };
  handle = mountStartScreen({ screen: document.querySelector<HTMLElement>(".screen-menu")!, stage: el("start-stage"), title: el("shell-title"), menu: el("main-menu"), intro: el("presentation") }, create, () => kind);
  return handle;
}

describe("the start screen's scene", () => {
  beforeEach(() => {
    made = [];
    document.body.innerHTML = html.slice(html.indexOf("<body>") + 6, html.indexOf("<script"));
    document.querySelector(".menu-title-text")!.textContent = "Mysteries of Magic";
    vi.stubGlobal("requestIdleCallback", (run: () => void) => setTimeout(run, 0));
  });
  afterEach(() => {
    handle?.setActive(false);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    history.replaceState(null, "", "/");
  });

  it("starts in loading when hardware WebGL is available, and shows the scene once ready", async () => {
    const screen = mount();
    expect(state()).toBe(SceneState.loading);
    expect(el("shell-title").textContent).toContain("Mysteries of Magic");
    expect(el("shell-title").querySelector("svg path")?.getAttribute("d")).toMatch(/^M/);
    screen.setActive(true);
    expect(made).toHaveLength(0);
    await vi.waitFor(() => expect(state()).toBe(SceneState.live));
    expect(made).toHaveLength(1);
    expect(made[0]!.options.still).toBe(false);
  });

  it("frees the scene on leaving the menu, every time", async () => {
    const screen = mount();
    for (let i = 0; i < 4; i++) {
      screen.setActive(true);
      await vi.waitFor(() => expect(state()).toBe(SceneState.live));
      screen.setActive(false);
      expect(made[i]!.calls.at(-1)).toBe("destroy");
      expect(made[i]!.signal.aborted).toBe(true);
      expect(state()).toBe(SceneState.loading);
      expect(screen.scene()).toBeUndefined();
      expect(document.querySelectorAll("#start-stage canvas")).toHaveLength(0);
    }
    expect(made).toHaveLength(4);
  });

  it("throws away a scene that is ready only after the menu has gone", async () => {
    let go = (): void => {};
    const screen = mount({ before: () => new Promise((r) => (go = r)) });
    screen.setActive(true);
    await vi.waitFor(() => expect(made).toHaveLength(1));
    screen.setActive(false);
    go();
    await vi.waitFor(() => expect(made[0]!.calls).toEqual(["destroy"]));
    expect(state()).toBe(SceneState.loading);
  });

  it("keeps the picture without a graphics card", async () => {
    for (const kind of [WEBGL.none, WEBGL.software]) mount({ kind }).setActive(true);
    await new Promise((r) => setTimeout(r, 30));
    expect(made).toHaveLength(0);
    expect(state()).toBe(SceneState.backdrop);
  });

  it("falls back to the picture when the scene fails or its context is lost", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mount({ before: () => Promise.reject(new Error("no shader")) }).setActive(true);
    await vi.waitFor(() => expect(state()).toBe(SceneState.failed));
    expect(warn).toHaveBeenCalled();
    handle!.setActive(false);

    const screen = mount();
    screen.setActive(true);
    await vi.waitFor(() => expect(state()).toBe(SceneState.live));
    made.at(-1)!.options.onLost!();
    expect(state()).toBe(SceneState.failed);
    expect(screen.scene()).toBeUndefined();
    // The next visit to the menu tries again.
    screen.setActive(false);
    screen.setActive(true);
    await vi.waitFor(() => expect(state()).toBe(SceneState.live));
  });

  it("asks for a still scene when the visitor wants less motion", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: query.includes("reduce") }) as MediaQueryList);
    mount().setActive(true);
    await vi.waitFor(() => expect(made[0]?.options.still).toBe(true));
  });

  it("waits in the clouds while the intro plays, and sets out when it ends", async () => {
    const card = document.createElement("section");
    card.dataset.presentation = "sequence";
    el("presentation").append(card);
    mount().setActive(true);
    await vi.waitFor(() => expect(made[0]?.calls).toContain("wait"));
    expect(made[0]!.calls).not.toContain("arrive");
    card.remove();
    await vi.waitFor(() => expect(made[0]!.calls.at(-1)).toBe("arrive"));
  });

  it("UX-31: the camera arrives out of the clouds on request, with no intro card on screen", async () => {
    const screen = mount();
    screen.arrive();
    screen.setActive(true);
    expect(state()).toBe(SceneState.loading);
    await vi.waitFor(() => expect(state()).toBe(SceneState.live));
    expect(made[0]!.options.wait).toBe(true);
    expect(made[0]!.calls.join()).toContain("wait,arrive");
    expect(el("presentation").children).toHaveLength(0);
  });

  it("stands still while a game loads", async () => {
    const screen = mount();
    screen.setActive(true);
    await vi.waitFor(() => expect(state()).toBe(SceneState.live));
    screen.hold(true);
    screen.hold(false);
    expect(made[0]!.calls.slice(-2)).toEqual(["pause true", "pause false"]);
  });

  it("omits the subtitle below the title and suppresses the backdrop image while live", () => {
    expect(document.querySelector(".menu-title p")).toBeNull();
    expect(css).toMatch(/\.screen-menu\[data-scene="live"\]\s+\.start-stage\s*\{[^}]*background-image:\s*none;/);
  });
});
