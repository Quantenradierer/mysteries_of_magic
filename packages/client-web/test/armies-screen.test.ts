// T-110 and T-110a: the Armies, hero and vault screens and the item designer on the demo game in
// Node. Equip an item from the vault onto a hero; design an item and see the cost match
// the core's.
import { configure, fireEvent, getByRole, getByText, queryByRole, queryByText, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { builders, debugOp, type ItemDesign } from "client-sdk";
import { closeCores } from "./node-core";
import { byId, mystMap, startHarness, type Harness } from "./screens-harness";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

let h: Harness;
let hero: number;
beforeEach(async () => {
  h = await startHarness();
  // The spearman is a seat unit; the seat's other unit becomes a hero with three slots.
  hero = mystMap().pieces().units.find((u) => u.x === 3 && u.y === 0)!.id;
  await h.debug(debugOp.setUnitOwner(hero, h.me));
  await h.debug(debugOp.setUnitType(hero, "test:unit/hero"));
  await h.debug(debugOp.setUnitComponent(hero, "core:component/hero", 1));
});
// The forge: the wizard knows Enchant Item and has 1000 mana.
const forge = async (): Promise<void> => {
  await h.debug(debugOp.learnSpell(h.me, "test:spell/enchant-item"));
  await h.debug(debugOp.setWizardStat(h.me, "mana", 1000));
};
afterEach(() => {
  h.demo.help.dispose();
  h.demo.screen.dispose();
});

const create = async (design: ItemDesign): Promise<void> => {
  await forge();
  const reply = await h.demo.handle()!.command(builders.ItemCreate({ design }));
  expect(reply.t).toBe("Ok");
  // The demo game has no casting phase, so the debug plane completes the cast.
  await h.debug(debugOp.finishForge(h.me));
};
const sword: ItemDesign = { record: "test:item/sword", bonus: 0, powers: [], icon: 0, name: null, spell: null, charges: 0 };

/** Opens Armies on its Heroes & items tab. */
const gear = async (): Promise<HTMLElement> => {
  const screen = await h.open("Armies", "armies");
  fireEvent.click(await waitFor(() => getByRole(screen, "tab", { name: /^Heroes & items/ })));
  await waitFor(() => byId("armies-gear"));
  return screen;
};
const vaultItem = (): HTMLButtonElement => {
  const found = byId("armies-vault").querySelector<HTMLButtonElement>("[data-item]");
  expect(found).not.toBeNull();
  return found!;
};
const openDesigner = async (): Promise<HTMLElement> => {
  await gear();
  fireEvent.click(await waitFor(() => getByRole(byId("armies"), "button", { name: "Design an item" })));
  return waitFor(() => getByRole(byId("armies"), "region", { name: "Item designer" }));
};

describe("T-110: armies, heroes and the vault", () => {
  it("lists the seat's units with upkeep and facts, switches to Heroes & items, and Go to selects the stack on the map", async () => {
    const screen = await h.open("Armies", "armies");
    await waitFor(() => getByText(screen, "Upkeep: 3 gold · 0 food · 0 mana / turn"));
    const unit = byId("armies-units").querySelector(`li.army-unit-row[data-unit="${hero}"]`) as HTMLElement;
    // Its rank in words, its numbers from the core and its upkeep; no coordinates (B-21).
    getByText(unit, "Hero", { selector: ".army-level-badge" });
    getByText(unit, "Idle");
    for (const label of ["Health: 4/4", "Moves: 1/1", "Melee: 3"]) expect(unit.querySelector(`[aria-label="${label}"]`), label).not.toBeNull();
    getByText(unit, "3 gold");
    const stack = unit.closest(".army-stack") as HTMLElement;
    expect(stack.querySelector(".army-stack-location")!.textContent).toBe("On the march · Solarius");

    // Switching to Heroes shows hero slots and abilities.
    fireEvent.click(getByRole(screen, "tab", { name: /^Heroes & items/ }));
    const card = await waitFor(() => byId("armies-heroes").querySelector(`li[data-hero="${hero}"]`) as HTMLElement);
    expect(Array.from(card.querySelectorAll("li[data-slot]")).map((s) => s.textContent)).toEqual(["Weapon: empty", "Weapon: empty", "Jewel: empty"]);
    getByText(card, "First Strike");

    // Switching back to Units and clicking Go to closes Armies and selects the unit on the map.
    fireEvent.click(getByRole(screen, "tab", { name: /^Units/ }));
    const heroRow = await waitFor(() => byId("armies-units").querySelector(`li.army-unit-row[data-unit="${hero}"]`) as HTMLElement);
    fireEvent.click(getByRole(heroRow, "button", { name: "Go to" }));
    await waitFor(() => expect(byId("armies").hidden).toBe(true));
    await waitFor(() => expect(mystMap().selected()?.id).toBe(hero));
  });

  it("equips an item from the vault onto a hero, and takes it off again, all in one tab (UX-19)", async () => {
    await create(sword);
    const screen = await gear();
    const slot = (): HTMLButtonElement => byId("armies-heroes").querySelector<HTMLButtonElement>(`[data-hero="${hero}"] [data-card-slot="0"]`)!;
    expect(byId("armies-vault").children).toHaveLength(4);
    fireEvent.click(await waitFor(() => vaultItem()));
    const about = await waitFor(() => getByRole(screen, "dialog", { name: "Sword" }));
    fireEvent.click(about.querySelector<HTMLButtonElement>(`[data-give-to="${hero}"]`)!);
    await waitFor(() => expect(slot().getAttribute("aria-label")).toBe("Hero, Weapon slot: Sword"));
    expect(byId("armies-vault").querySelector("[data-item]")).toBeNull();
    fireEvent.click(slot());
    const off = await waitFor(() => {
      const button = screen.querySelector<HTMLButtonElement>("[data-take-off]");
      expect(button).not.toBeNull();
      return button!;
    });
    fireEvent.click(off);
    await waitFor(() => expect(slot().getAttribute("aria-label")).toBe("Hero, Weapon slot: empty"));
    vaultItem();
  });

  it("fills a hero's slot from the slot itself, with only the items that fit", async () => {
    await create(sword);
    await create({ record: "test:item/ring", bonus: 0, powers: [], icon: 0, name: null, spell: null, charges: 0 });
    const screen = await gear();
    const slot = (): HTMLButtonElement => byId("armies-heroes").querySelector<HTMLButtonElement>(`[data-hero="${hero}"] [data-card-slot="0"]`)!;
    fireEvent.click(slot());
    const choice = await waitFor(() => {
      const rows = screen.querySelectorAll<HTMLButtonElement>("[data-give]");
      expect(rows).toHaveLength(1);
      return rows[0]!;
    });
    expect(choice.textContent).toContain("Sword");
    fireEvent.click(choice);
    await waitFor(() => expect(slot().getAttribute("aria-label")).toBe("Hero, Weapon slot: Sword"));
  });

  it("breaks an item at the anvil for mana after confirmation", async () => {
    await create({ record: "test:item/ring", bonus: 2, powers: ["test:power/spark"], icon: 0, name: null, spell: null, charges: 0 });
    await gear();
    fireEvent.click(await waitFor(() => vaultItem()));
    // Worth 60 + 2 x 20 + 40 = 140; the anvil pays half.
    fireEvent.click(await waitFor(() => getByRole(byId("armies"), "button", { name: "Break on the Anvil for 70 mana" })));
    const confirm = await waitFor(() => getByRole(byId("armies"), "dialog", { name: "Confirm" }));
    fireEvent.click(getByRole(confirm, "button", { name: "Yes" }));
    await waitFor(() => getByText(byId("armies"), /^You have no items\./));
  });

  it("shows the full-vault dialog and answers it through the core", async () => {
    for (let i = 0; i < 4; i++) await create(sword);
    await create({ record: "test:item/ring", bonus: 0, powers: [], icon: 0, name: null, spell: null, charges: 0 });
    const screen = await h.open("Armies", "armies");
    const dialog = await waitFor(() => getByRole(byId("armies"), "dialog"));
    getByText(dialog, "The vault is full.", { exact: false });
    // The new ring may go to the hero's jewel slot.
    fireEvent.click(getByRole(dialog, "button", { name: /Give it to/ }));
    await waitFor(() => expect(queryByText(byId("armies"), "The vault is full.", { exact: false })).toBeNull());
    fireEvent.click(getByRole(screen, "tab", { name: /^Heroes & items/ }));
    await waitFor(() => getByRole(byId("armies-heroes"), "button", { name: "Hero, Jewel slot: Ring" }));
  });
});

describe("T-110a: the item designer", () => {
  it("says which spells open the item designer when the wizard knows neither", async () => {
    const screen = await gear();
    getByText(screen, "Learn Enchant Item or Forge Relic to design your own items.");
    expect(queryByRole(screen, "button", { name: "Design an item" })).toBeNull();
  });

  it("previews the cost line by line and casts the item, which arrives when the cast completes", async () => {
    await forge();
    const designer = await openDesigner();
    // The core offers Spark and Flame; Inferno is over the Enchant Item cap.
    expect(queryByText(designer, "Inferno", { exact: false })).toBeNull();
    fireEvent.change(designer.querySelector("select")!, { target: { value: "test:item/sword" } });
    fireEvent.change(designer.querySelector("input[type=number]")!, { target: { value: "3" } });
    fireEvent.click(getByRole(designer, "checkbox", { name: /Flame/ }));
    // Sword 100, three bonus points at 10, Flame 150: 280.
    await waitFor(() => getByText(byId("designer-cost"), "Value: 280"));
    getByText(byId("designer-cost"), "Base: 100");
    getByText(byId("designer-cost"), "Bonus points: 30");
    getByText(byId("designer-cost"), "Flame: 150");
    getByText(byId("designer-cost"), "Mana to pay: 280 (you have 1,000)");
    fireEvent.click(getByRole(designer, "button", { name: "Create item" }));
    // The cast pays the cost over its turns: nothing is paid yet and no second design is taken.
    await waitFor(() => getByText(designer, "Your item is being cast.", { exact: false }));
    getByText(byId("designer-cost"), "Mana to pay: 280 (you have 1,000)");
    expect((getByRole(designer, "button", { name: "Create item" }) as HTMLButtonElement).disabled).toBe(true);
    await h.debug(debugOp.finishForge(h.me));
    fireEvent.click(getByRole(designer, "button", { name: "Close" }));
    const made = await waitFor(() => vaultItem());
    expect(made.textContent).toContain("Sword");
    expect(made.textContent).toContain("Flame");
  });

  it("applies the item-scope wizardTrait reduction to the mana but not to the value", async () => {
    await forge();
    await h.debug(debugOp.setWizardOption(h.me, "test:wizardTrait/artificer", true));
    const designer = await openDesigner();
    fireEvent.change(designer.querySelector("select")!, { target: { value: "test:item/sword" } });
    fireEvent.click(getByRole(designer, "checkbox", { name: /Flame/ }));
    await waitFor(() => getByText(byId("designer-cost"), "Value: 250"));
    getByText(byId("designer-cost"), "Reduction: 50%");
    getByText(byId("designer-cost"), "Mana to pay: 125 (you have 1,000)");
  });

  it("starts a cast the mana in hand cannot cover", async () => {
    await forge();
    await h.debug(debugOp.setWizardStat(h.me, "mana", 10));
    const designer = await openDesigner();
    await waitFor(() => getByText(byId("designer-cost"), "Mana to pay: 60 (you have 10)"));
    fireEvent.click(getByRole(designer, "button", { name: "Create item" }));
    await waitFor(() => getByText(designer, "Your item is being cast.", { exact: false }));
  });
});

describe("T-855: item icon, name and spell charges", () => {
  it("forwards the icon, name, spell and charges and shows the item's own name", async () => {
    await forge();
    await h.debug(debugOp.learnSpell(h.me, "test:spell/spark"));
    const designer = await openDesigner();
    fireEvent.change(designer.querySelector("select")!, { target: { value: "test:item/sword" } });
    fireEvent.click(designer.querySelector('#designer-icon [data-icon="3"]')!);
    fireEvent.change(designer.querySelector("#designer-item-name")!, { target: { value: "Dawnbringer" } });
    fireEvent.change(designer.querySelector("#designer-spell")!, { target: { value: "test:spell/spark" } });
    fireEvent.change(designer.querySelector("#designer-charges")!, { target: { value: "2" } });
    // Sword 100 plus two charges at 40.
    await waitFor(() => getByText(byId("designer-cost"), "Value: 180"));
    fireEvent.click(getByRole(designer, "button", { name: "Create item" }));
    await waitFor(() => getByText(designer, "Your item is being cast.", { exact: false }));
    await h.debug(debugOp.finishForge(h.me));
    fireEvent.click(getByRole(designer, "button", { name: "Close" }));
    const row = await waitFor(() => vaultItem());
    expect(row.textContent).toContain("Dawnbringer");
    expect(row.textContent).not.toContain("test:item/sword");
  });

  it("shows the real name in the hero's slot", async () => {
    await create({ ...sword, name: "Dawnbringer" });
    await gear();
    fireEvent.click(await waitFor(() => vaultItem()));
    const give = await waitFor(() => {
      const button = byId("armies").querySelector<HTMLButtonElement>(`[data-give-to="${hero}"]`);
      expect(button).not.toBeNull();
      return button!;
    });
    fireEvent.click(give);
    await waitFor(() => getByRole(byId("armies-heroes"), "button", { name: "Hero, Weapon slot: Dawnbringer" }));
  });
});
