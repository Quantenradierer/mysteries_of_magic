// T-829a: the Mana adder sends the chosen extra mana with the cast (it used to send 0).
import { fireEvent, getByRole, waitFor } from "@testing-library/dom";
import { describe, expect, it } from "vitest";
import type { Command, SpellsView } from "client-sdk";
import { mountSpellsScreen } from "ui";

const view: SpellsView = {
  target: null,
  turn: 2,
  wizard: 1,
  mana: 100,
  skill: 10,
  casting: null,
  cast_spent: 0,
  cast_cost: 0,
  cast_turns: null,
  researching: null,
  research_cost: 0,
  research_spent: 0,
  research_turns: null,
  research_income: 5,
  offered: [],
  known: [
    {
      id: "core:spell/dispel-magic",
      realm: "core:realm/chaos",
      rarity: 0,
      category: "overland instant",
      cost: 10,
      turns: 1,
      combat_cost: 10,
      has_target: true,
    },
  ],
};

describe("T-829a: the Mana adder", () => {
  it("casts with the extra mana the slider chose", async () => {
    const sent: Command[] = [];
    const host = document.createElement("div");
    document.body.append(host);
    const panel = mountSpellsScreen(host, async (c) => {
      sent.push(c);
      return { t: "Ok", events: [] } as never;
    });
    panel.show(view);
    fireEvent.click(await waitFor(() => getByRole(host, "button", { name: "Cast" })));
    const slider = await waitFor(() => getByRole(host, "slider"));
    fireEvent.change(slider, { target: { value: "25" } });
    await waitFor(() => expect((slider as HTMLInputElement).value).toBe("25"));
    fireEvent.click(getByRole(getByRole(host, "dialog"), "button", { name: "OK" }));
    await waitFor(() => expect(sent).toEqual([{ t: "SpellCast", wizard: 1, spell: "core:spell/dispel-magic", extra_mana: 25 }]));
    panel.dispose?.();
  });
});
