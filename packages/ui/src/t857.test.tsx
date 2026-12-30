// @vitest-environment happy-dom
// T-857: the two-page tome.
import { createElement, act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { type SpellRow, type SpellsView } from "client-sdk";
import { SpellsScreenView } from "./spells-screen";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) act(() => r.unmount());
  document.body.innerHTML = "";
});

async function mount(el: ReactElement): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(el);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return host;
}

const spell = (id: string, realm: string): SpellRow =>
  ({ id, realm, rarity: 0, category: "", cost: 10, turns: 1, combat_cost: null, has_target: true }) as unknown as SpellRow;
const realms = ["arcane", "chaos", "death", "life", "nature", "sorcery"];
const view = {
  turn: 2,
  wizard: 0,
  known: realms.map((r) => spell(`test:spell/${r}-one`, r)),
  offered: [],
  researching: null,
  research_spent: 0,
  research_cost: 0,
  research_turns: null,
  casting: null,
  cast_spent: 0,
  cast_cost: 0,
  cast_turns: null,
  target: null,
  skill: 5,
  mana: 20,
} as unknown as SpellsView;
const ctx = { run: async () => undefined, message: undefined } as never;

describe("T-857: the two-page tome", () => {
  it("shows a left and a right page side by side", async () => {
    const host = await mount(createElement(SpellsScreenView, { view, ctx }));
    const pages = host.querySelectorAll(".tome-page");
    expect(pages).toHaveLength(2);
    expect(pages[0]!.getAttribute("data-side")).toBe("0");
    expect(pages[1]!.getAttribute("data-side")).toBe("1");
    expect(pages[0]!.getAttribute("data-realm")).toBe("arcane");
    expect(pages[1]!.getAttribute("data-realm")).toBe("chaos");
    expect(pages[0]!.querySelector("[data-spell='test:spell/arcane-one']")).not.toBeNull();
    expect(pages[1]!.querySelector("[data-spell='test:spell/chaos-one']")).not.toBeNull();
  });

  it("turns the page by two realms and disables the ends", async () => {
    const host = await mount(createElement(SpellsScreenView, { view, ctx }));
    const btn = (label: string) => host.querySelector(`button[aria-label='${label}']`) as HTMLButtonElement;
    expect(btn("Previous page").disabled).toBe(true);
    await act(async () => btn("Next page").click());
    const pages = host.querySelectorAll(".tome-page");
    expect(Array.from(pages).map((p) => p.getAttribute("data-realm"))).toEqual(["death", "life"]);
    await act(async () => btn("Next page").click());
    expect(Array.from(host.querySelectorAll(".tome-page")).map((p) => p.getAttribute("data-realm"))).toEqual(["nature", "sorcery"]);
    expect(btn("Next page").disabled).toBe(true);
    await act(async () => btn("Previous page").click());
    expect(host.querySelector(".tome-page")!.getAttribute("data-realm")).toBe("death");
  });

  it("leaves the right page blank when the realm count is odd", async () => {
    const odd = { ...view, known: view.known.slice(0, 3) } as SpellsView;
    const host = await mount(createElement(SpellsScreenView, { view: odd, ctx }));
    await act(async () => (host.querySelector("button[aria-label='Next page']") as HTMLButtonElement).click());
    const pages = host.querySelectorAll(".tome-page");
    expect(pages).toHaveLength(2);
    expect(pages[0]!.getAttribute("data-realm")).toBe("death");
    expect(pages[1]!.getAttribute("data-blank")).toBe("true");
  });
});
