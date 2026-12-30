// The screen router (T-827, AT-UI-01): one route at a time, no replay dump on `/`, and the page's own
// index.html carries every route as a section.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { mountRouter, Route } from "../src/router";

const html = readFileSync(join(import.meta.dirname, "../index.html"), "utf8");

const shown = (root: HTMLElement): string[] =>
  Array.from(root.querySelectorAll<HTMLElement>("[data-screen]"))
    .filter((el) => !el.hidden)
    .map((el) => el.dataset.screen ?? "");

describe("screen router (T-827)", () => {
  beforeEach(() => {
    document.body.innerHTML = html.slice(html.indexOf("<body>") + 6, html.indexOf("<script"));
  });

  it("has every route as a section of the shell", () => {
    const root = document.getElementById("app")!;
    const names = Array.from(root.querySelectorAll<HTMLElement>("[data-screen]")).map((el) => el.dataset.screen);
    for (const route of [Route.MainMenu, Route.Setup, Route.Lobby, Route.Playing, Route.Settings]) expect(names).toContain(route);
    expect(names).not.toContain("mods");
    expect(names).not.toContain("editor");
  });

  it("shows only the active route as it moves between the routes", () => {
    const root = document.getElementById("app")!;
    const router = mountRouter(root);
    expect(shown(root)).toEqual([Route.MainMenu]);
    for (const route of [Route.Setup, Route.Lobby, Route.Playing, Route.Settings, Route.MainMenu]) {
      router.go(route);
      expect(shown(root)).toEqual([route]);
      expect(router.current()).toBe(route);
      expect(root.dataset.route).toBe(route);
    }
  });

  it("tells listeners the route it left", () => {
    const root = document.getElementById("app")!;
    const router = mountRouter(root);
    const seen: string[] = [];
    const off = router.onChange((to, from) => seen.push(`${from}>${to}`));
    router.go(Route.Setup);
    off();
    router.go(Route.Playing);
    expect(seen).toEqual(["main-menu>setup"]);
  });

  it("has no replay dump, spike heading or debug page on the home route", () => {
    expect(document.querySelectorAll("#out, #save-out, #explain, #online-out")).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/spike/i);
    expect(document.querySelector("template#dev-replays")).not.toBeNull();
  });

  it("shows the replay harness with the menu and the game shell on the dev route", () => {
    const root = document.getElementById("app")!;
    const router = mountRouter(root);
    router.go(Route.Dev);
    expect(new Set(shown(root))).toEqual(new Set([Route.Dev, Route.MainMenu, Route.Lobby, Route.Playing]));
  });
});
