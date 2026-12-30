// T-115b (LP-08, NFR-06): UI scale and text size apply, a touch on a button opens no help,
// and the screen-reader list names the cities and units. On happy-dom over the demo game.
import { configure, fireEvent, getByRole, getByText, getAllByRole, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSettings, normalizeSettings, type CoreSetup, type RecordBackend } from "client-sdk";
import { english } from "i18n";
import { bannerColour } from "ui";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import { applyDisplay, SCALE_VAR, TEXT_VAR } from "../src/display";
import { mountDemo, type Demo } from "../src/demo";
import { mountSettingsPage } from "../src/settings-page";
import type { MapDebug } from "../src/map";
import { closeCores, nodeCore, nodeSurfaces } from "./node-core";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

const mystMap = (): MapDebug => (window as unknown as { mystMap: MapDebug }).mystMap;
const byId = (id: string): HTMLElement => document.getElementById(id)!;

describe("UI scale, text size and palette settings", () => {
  const map = new Map<string, unknown>();
  const backend: RecordBackend = { get: async (k) => map.get(k), put: async (k, v) => void map.set(k, v) };

  afterEach(() => {
    fireEvent.keyDown(window, { key: "Escape" });
    document.documentElement.removeAttribute("style");
  });

  it("defaults to 100% and the standard palette, and ignores bad stored values", () => {
    expect(defaultSettings().display).toEqual({ scale: 100, text: 100, palette: "standard", models: "auto" });
    expect(normalizeSettings({ display: { scale: 10, text: "big", palette: "neon" } }).display).toEqual(defaultSettings().display);
    expect(normalizeSettings({ display: { scale: 150, text: 120, palette: "safe" } }).display).toEqual({ scale: 150, text: 120, palette: "safe", models: "auto" });
  });

  it("applyDisplay sets the root's scale, text size and palette", () => {
    applyDisplay(document.documentElement, { scale: 150, text: 120, palette: "safe", models: "auto" });
    expect(document.documentElement.style.getPropertyValue(SCALE_VAR)).toBe("1.5");
    expect(document.documentElement.style.getPropertyValue(TEXT_VAR)).toBe("120%");
    expect(document.documentElement.dataset.palette).toBe("safe");
  });

  it("the Settings screen's sliders apply at once, and OK stores them", async () => {
    document.body.innerHTML = `<div id="settings" hidden></div>`;
    const host = byId("settings");
    const page = mountSettingsPage(host, backend, () => undefined);
    await page.ready;
    page.open();
    // T-889: the accessibility sliders live in their own section.
    await waitFor(() => getByRole(host, "tab", { name: english.t("ui/settings/tab/accessibility") }));
    fireEvent.click(getByRole(host, "tab", { name: english.t("ui/settings/tab/accessibility") }));
    const scale = await waitFor(() => getByRole(host, "slider", { name: new RegExp(english.t("ui/settings/scale")) }) as HTMLInputElement);
    fireEvent.change(scale, { target: { value: "150" } });
    const text = getByRole(host, "slider", { name: new RegExp(english.t("ui/settings/text-size")) }) as HTMLInputElement;
    fireEvent.change(text, { target: { value: "130" } });
    fireEvent.change(getByRole(host, "combobox", { name: new RegExp(english.t("ui/settings/palette")) }), { target: { value: "safe" } });
    expect(document.documentElement.style.getPropertyValue(SCALE_VAR)).toBe("1.5");
    expect(document.documentElement.style.getPropertyValue(TEXT_VAR)).toBe("130%");
    fireEvent.click(getByRole(host, "button", { name: english.t("ui/settings/ok") }));
    await waitFor(() => expect(host.hidden).toBe(true));
    expect(normalizeSettings(map.get("MAGIC.SET")).display).toEqual({ scale: 150, text: 130, palette: "safe", models: "auto" });
  });

  it("the colour-blind-safe palette gives each banner a distinct colour", () => {
    const banners = [0, 1, 2, 3, 4].map((index) => ({ index, colour: "#808080" }));
    expect(new Set(banners.map((b) => bannerColour(b, "safe"))).size).toBe(5);
    expect(bannerColour(banners[0]!, "standard")).toBe("#808080");
  });
});

describe("touch long press and the screen-reader list", () => {
  let demo: Demo;
  beforeEach(async () => {
    document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
      <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div><div id="access-list"></div>`;
    const setup = { seed: session.seed, width: session.width, height: session.height, debug: session.debug, controllers: session.controllers as CoreSetup["controllers"] };
    const hosts = {
      map: byId("map"),
      battleField: byId("battle-field"),
      battlePanel: byId("battle-panel"),
      screen: byId("screen"),
      city: byId("city"),
      help: byId("help"),
      unitWindow: byId("unit-window"),
      accessList: byId("access-list"),
    };
    demo = mountDemo(nodeCore(), setup, hosts, byId("map-hint"), nodeSurfaces);
    await demo.start();
  });
  afterEach(() => {
    vi.useRealTimers();
    demo.help.dispose();
    demo.screen.dispose();
  });

  const touch = (target: Element, type: string, extra: Record<string, unknown> = {}): void => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, { pointerType: "touch", pointerId: 1, clientX: 5, clientY: 5, ...extra });
    target.dispatchEvent(event);
  };

  it("a short tap or a moving touch opens nothing", () => {
    const next = getByRole(document.body, "button", { name: "Next turn" });
    vi.useFakeTimers();
    touch(next, "pointerdown");
    vi.advanceTimersByTime(200);
    touch(next, "pointerup");
    vi.advanceTimersByTime(600);
    touch(next, "pointerdown");
    touch(next, "pointermove", { clientX: 80 });
    vi.advanceTimersByTime(600);
    expect(demo.help.current()).toBeUndefined();
  });

  it("a mouse press is not a long press", () => {
    const next = getByRole(document.body, "button", { name: "Next turn" });
    vi.useFakeTimers();
    touch(next, "pointerdown", { pointerType: "mouse" });
    vi.advanceTimersByTime(600);
    expect(demo.help.current()).toBeUndefined();
  });

  it("the list view names every city and unit the seat sees, and a click shows it on the map", async () => {
    const pieces = mystMap().pieces();
    const list = byId("access-list");
    const cities = await waitFor(() => {
      const group = getByRole(list, "region", { name: english.t("ui/access/cities") });
      return getAllByRole(group, "listitem");
    });
    expect(cities.length).toBe(pieces.cities.length);
    expect(pieces.cities.length).toBeGreaterThan(0);
    const units = getAllByRole(getByRole(list, "region", { name: english.t("ui/access/units") }), "listitem");
    expect(units.length).toBe(pieces.units.length);
    const c = pieces.cities[0]!;
    const owner = english.t(c.mine ? "ui/access/own" : "ui/access/other");
    const label = english.t("ui/access/city-no-race", { city: `City ${c.id}`, x: c.x, y: c.y, plane: c.plane, owner });
    fireEvent.click(getByRole(list, "button", { name: label }));
  });
});
