// @vitest-environment happy-dom
// UX-03, UX-32, B-08: the large map and the survey, which were the Info window's Cartographer and Surveyor.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PALETTES, type DisplaySettings } from "client-sdk";
import { english } from "i18n";
import { AtlasView, mountSurvey, type AtlasHooks, type AtlasState } from "./map-tools";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {
  document.body.innerHTML = "";
});
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const newHost = (): HTMLElement => document.body.appendChild(document.createElement("div"));

async function atlas(state: Partial<AtlasState> = {}, hooks: Partial<AtlasHooks> = {}, palette?: DisplaySettings["palette"]) {
  const host = newHost();
  const all: AtlasHooks = {
    world: async () => ({ minimap: { width: 10, height: 10, tiles: new Array<number>(100).fill(0) }, cities: [{ x: 3, y: 4, mine: true }, { x: 5, y: 5, mine: false }] }),
    onCentre: () => undefined,
    onClose: () => undefined,
    palette: () => palette,
    ...hooks,
  };
  await act(async () => createRoot(host).render(createElement(AtlasView, { state: { plane: 0, otherPlane: false, tick: 0, ...state }, hooks: all })));
  await settle();
  return host;
}

describe("the large map", () => {
  it("marks the cities and takes the map to a click", async () => {
    const onCentre = vi.fn();
    const host = await atlas({}, { onCentre });
    expect(host.querySelectorAll(".atlas-city")).toHaveLength(2);
    const canvas = host.querySelector<HTMLCanvasElement>(".cartographer-canvas")!;
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect;
    await act(async () => void canvas.dispatchEvent(new MouseEvent("click", { clientX: 55, clientY: 45, bubbles: true })));
    expect(onCentre).toHaveBeenCalledWith({ plane: 0, x: 5, y: 4 });
  });

  it("names the other plane only once it is known (UX-32)", async () => {
    expect((await atlas()).textContent).not.toContain(english.t("ui/plane/1"));
    const world = vi.fn(async () => ({ minimap: { width: 1, height: 1, tiles: [null] }, cities: [] }));
    const host = await atlas({ otherPlane: true }, { world });
    await act(async () => host.querySelectorAll<HTMLButtonElement>(".atlas-planes button")[1]!.click());
    expect(world).toHaveBeenLastCalledWith(1);
  });

  it("follows the colour-blind palette in its legend (T-857)", async () => {
    const fills = (host: HTMLElement) => Array.from(host.querySelectorAll("#atlas-legend [data-marker]")).map((m) => m.getAttribute("fill"));
    const standard = fills(await atlas());
    expect(fills(await atlas({}, {}, PALETTES[1]))).toEqual(["#0072b2", "#e69f00"]);
    expect(standard).not.toContain("#0072b2");
  });
});

describe("the survey card", () => {
  const info = { plane: 0, x: 4, y: 5, explored: true, terrain: 3, special: 7, can_found: true, max_size: 12, blocker: null };
  const show = async (tile = info) => {
    const host = newHost();
    const onClose = vi.fn();
    const survey = mountSurvey(host, { tile: async () => tile as never, onClose });
    await act(async () => survey.show({ tile: { plane: 0, x: 4, y: 5 }, tick: 0 }));
    await settle();
    return { host, onClose, survey };
  };

  it("names the land and its find, and never a code or a coordinate", async () => {
    const { host } = await show();
    expect(host.textContent).toContain("Hills");
    expect(host.textContent).toContain("Mithril");
    expect(host.querySelector("#surveyor-city")!.textContent).toBe(english.t("ui/surveyor/can-found", { size: 12 }));
    expect(host.querySelector("#surveyor-tile")!.textContent).not.toMatch(/\b[457]\b/);
  });

  it.each(["Escape", "c"])("leaves the mode on %s (B-08)", async (key) => {
    const { onClose, survey } = await show();
    await act(async () => void document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
    expect(onClose).toHaveBeenCalledTimes(1);
    survey.dispose();
  });
});
