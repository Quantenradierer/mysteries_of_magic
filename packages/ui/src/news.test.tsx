// @vitest-environment happy-dom
// UX-09, UX-11, B-11, B-12: the news beside the map.
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionReply } from "client-sdk";
import { english } from "i18n";
import { mountScreen, type MountedScreen, type ScreenHooks } from "./main-screen";
import { newsByTurn } from "./news";
import type { LogEntry } from "./turn-log";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const line = (id: number, turn: number, over: Partial<LogEntry> = {}): LogEntry => ({ id, turn, key: "ui/report/city-grew", args: {}, text: `Line ${id}`, ...over });
const at = { plane: 1, x: 12, y: 7 };

let screen: MountedScreen | undefined;
afterEach(() => {
  screen?.dispose();
  document.body.innerHTML = "";
});
async function mount(hooks: ScreenHooks = {}, send: () => Promise<SessionReply> = async () => ({ t: "Ok", events: [] }) as never) {
  const host = document.createElement("div");
  document.body.append(host);
  screen = mountScreen(host, send, hooks);
  await act(async () => screen!.update({ turn: 3, unit: { id: 7, x: 0, y: 0, mine: true, plane: 0 } as never }));
  return host;
}
const bell = (host: HTMLElement) => host.querySelector<HTMLButtonElement>("#notification-bell")!;

describe("the news beside the map (UX-09)", () => {
  it("groups the lines by turn, the newest first", () => {
    expect(newsByTurn([line(1, 2), line(2, 3), line(3, 3)]).map((g) => [g.turn, g.entries.map((e) => e.id)])).toEqual([
      [3, [2, 3]],
      [2, [1]],
    ]);
  });

  it("opens by itself when a turn brought something, blocks nothing, and marks what is new", async () => {
    const host = await mount();
    await act(async () => screen!.setNews([line(1, 2)], { seen: true }));
    expect(host.querySelector("#news")).toBeNull();
    await act(async () => screen!.setNews([line(1, 2), line(2, 3)], { open: true }));
    const news = host.querySelector("#news")!;
    expect(news.getAttribute("role")).toBe("region");
    expect(document.querySelector('[role="dialog"], [aria-modal]')).toBeNull();
    expect(host.querySelector<HTMLButtonElement>(".next-turn button")!.disabled).toBe(false);
    expect(Array.from(news.querySelectorAll("[data-fresh]")).map((l) => l.textContent)).toEqual(["Line 2"]);
  });

  it("shows a line's place on the map through 'Show', with its plane (UX-11)", async () => {
    const onCentre = vi.fn();
    const host = await mount({ onCentre });
    await act(async () => screen!.setNews([line(1, 3, { at }), line(2, 3)], { open: true }));
    const [placed, plain] = Array.from(host.querySelectorAll(".news-line"));
    expect(plain!.querySelector("button")).toBeNull();
    expect(placed!.textContent).toContain(english.t("ui/news/show"));
    await act(async () => placed!.querySelector("button")!.click());
    expect(onCentre).toHaveBeenCalledWith(12, 7, 1);
  });

  it("counts unread lines on the bell, opens on it and on F6, and Esc closes it before it drops the unit", async () => {
    const onRelease = vi.fn();
    const host = await mount({ onRelease });
    await act(async () => screen!.setNews([line(1, 3), line(2, 3)]));
    expect(bell(host).querySelector(".bell-badge")?.textContent).toBe("2");
    await act(async () => bell(host).click());
    expect(host.querySelector("#news")).not.toBeNull();
    await act(async () => void screen!.press({ key: "Escape" }));
    expect(host.querySelector("#news")).toBeNull();
    expect(onRelease).not.toHaveBeenCalled();
    expect(bell(host).querySelector(".bell-badge")).toBeNull();
    await act(async () => void screen!.press({ key: "F6" }));
    expect(host.querySelector("#news")).not.toBeNull();
  });

  it("says what the list is for while it is empty (B-11)", async () => {
    const host = await mount();
    await act(async () => bell(host).click());
    expect(host.querySelector("#news")!.textContent).toContain(english.t("ui/news/empty"));
  });
});

describe("orders and their answers (B-12)", () => {
  it("adds no message for an accepted order, and the core's reason for a refused one", async () => {
    let reply: unknown = { t: "Ok", events: [] };
    const host = await mount({}, async () => reply as SessionReply);
    const sentry = () => host.querySelector<HTMLButtonElement>('[data-order="Sentry"]')!;
    await act(async () => sentry().click());
    expect(host.querySelectorAll("#toasts p")).toHaveLength(0);
    reply = { t: "Rejected", reason: { t: "UnitNotFound" } };
    await act(async () => sentry().click());
    expect(host.querySelectorAll("#toasts p")).toHaveLength(1);
  });
});
