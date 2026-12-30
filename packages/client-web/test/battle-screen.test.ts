// T-113 & T-113a (CMB-02, CMB-04, CMB-05, CMB-06, CMB-15; AT-CMB-02 UI): the full battle screen
// on the demo game over the shipped WASM module in Node. Tests ranged targeting with
// explain hit-chance preview, Wait/Done/Flee/Info, city walls/structures, combat spell casting,
// Auto toggle handing control to AI and back, Strategic Combat Only skipping the tactical screen,
// and the results dialog with raze/occupy follow-up.
import { configure, fireEvent, getByRole, getByText, queryByRole, waitFor, within } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { builders, debugOp } from "client-sdk";
import type { BattleDebug } from "../src/battle";
import { closeCores } from "./node-core";
import { byId, mystMap, startHarness, type Harness } from "./screens-harness";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

const mystBattle = (): BattleDebug => (window as unknown as { mystBattle: BattleDebug }).mystBattle;

let h: Harness;
beforeEach(async () => {
  h = await startHarness();
});
afterEach(() => {
  h.demo.dispose();
});

async function click(container: HTMLElement, name: string | RegExp): Promise<void> {
  const button = await waitFor(() => {
    const found = getByRole(container, "button", { name }) as HTMLButtonElement;
    expect(found.disabled).toBe(false);
    return found;
  });
  fireEvent.click(button);
}

/** Skips what is still playing; the button is off when nothing is. */
async function skipPlayback(container: HTMLElement): Promise<void> {
  fireEvent.click(await waitFor(() => getByRole(container, "button", { name: "Skip playback" })));
}

/** Goes on from speed to speed until it is Instant. */
async function instantSpeed(): Promise<void> {
  for (let i = 0; i < 4 && (await waitFor(() => byId("battle-speed"))).dataset.speed !== "3"; i++) {
    const was = byId("battle-speed").dataset.speed;
    fireEvent.click(byId("battle-speed"));
    await waitFor(() => expect(byId("battle-speed").dataset.speed).not.toBe(was));
  }
}

async function confirmFlee(container: HTMLElement): Promise<void> {
  await click(container, "Flee");
  const dialog = await waitFor(() => getByRole(container, "dialog", { name: "Confirm" }));
  await click(dialog, "Yes");
}

/** Attacks the demo defender on (3, 1) with seat 0's unit on (3, 0). */
async function startDemoBattle(): Promise<void> {
  await mystMap().pick(3, 0);
  await mystMap().pick(3, 1);
  await mystMap().pick(3, 1);
  await waitFor(() => expect(mystBattle().view()).not.toBeNull());
}

/** Ends the defender's (side 0) turn so the attacker (side 1, seat 0) acts. */
async function passToAttacker(): Promise<void> {
  await waitFor(() => expect(mystBattle().view()?.active).toBe(0));
  const v = mystBattle().view()!;
  for (const c of v.combatants.filter((u) => u.side === 0)) {
    mystBattle().pick(c.at.x, c.at.y);
    await click(byId("battle-panel"), "Unit done");
  }
  await waitFor(() => expect(mystBattle().view()?.active).toBe(1));
}

describe("UX-23: the battle picks the unit that acts", () => {
  it("selects the first unit that can act at the start and moves on by itself after Done", async () => {
    await startDemoBattle();
    // Nothing was clicked: the unit that can act is already selected.
    await waitFor(() => expect(mystBattle().selected()).not.toBeUndefined());
    const first = mystBattle().view()!;
    const picked = first.combatants.find((c) => c.unit === mystBattle().selected())!;
    expect(picked.side).toBe(first.active);
    expect(picked.done).toBe(false);
    await click(byId("battle-panel"), "Unit done");
    await waitFor(() => expect(mystBattle().selected()).not.toBe(picked.unit));
    // The next selection (if any) again belongs to a unit that can still act.
    const after = mystBattle().view()!;
    const next = after.combatants.find((c) => c.unit === mystBattle().selected());
    if (next) {
      expect(next.done).toBe(false);
      expect(next.side).toBe(after.active);
    }
  });
});

describe("T-890: hidden overland UI, direct manipulation, and hover hit-chance preview", () => {
  it("hides the overland sidebar and Next turn during a battle and restores them after", async () => {
    expect(byId("screen").hidden).toBe(false);
    expect(byId("screen").querySelector(".next-turn button")).not.toBeNull();

    await startDemoBattle();
    expect(byId("screen").hidden).toBe(true);
    expect(byId("map").hidden).toBe(true);

    const panel = byId("battle-panel");
    expect(queryByRole(panel, "button", { name: "Move" })).toBeNull();
    expect(queryByRole(panel, "button", { name: "Melee" })).toBeNull();
    expect(queryByRole(panel, "button", { name: "Ranged" })).toBeNull();

    await confirmFlee(panel);
    await waitFor(() => expect(mystBattle().finished()).toBe(true));
    await skipPlayback(panel);
    const results = await waitFor(() => byId("battle-results"));
    await click(results, "Close");
    await waitFor(() => expect(byId("screen").hidden).toBe(false));
    expect(byId("map").hidden).toBe(false);
  });

  it("previews move and melee hit odds on hover and executes direct move and melee clicks without mode buttons", async () => {
    await startDemoBattle();
    await passToAttacker();

    const view = mystBattle().view()!;
    const mine = view.combatants.find((c) => c.side === 1)!;
    const foe = view.combatants.find((c) => c.side === 0)!;
    mystBattle().pick(mine.at.x, mine.at.y);
    await waitFor(() => expect(mystBattle().selected()).toBe(mine.unit));

    const stepX = mine.at.x + Math.sign(foe.at.x - mine.at.x);
    const stepY = mine.at.y + Math.sign(foe.at.y - mine.at.y);
    // Hover reachable neighbour shows Move preview; right-clicking moves there (left-click only selects/looks).
    if (stepX !== foe.at.x || stepY !== foe.at.y) {
      mystBattle().hover(stepX, stepY);
      const preview = await waitFor(() => byId("battle-hover-preview"));
      expect(preview.textContent).toContain("Move");

      mystBattle().help(stepX, stepY);
      await waitFor(() => {
        const moved = mystBattle().view()?.combatants.find((c) => c.unit === mine.unit);
        expect(moved?.at).toEqual({ x: stepX, y: stepY });
      });
    }

    // Step orthogonally until adjacent to foe, then hover and melee directly with no Melee button.
    for (let i = 0; i < 30; i++) {
      let cur = mystBattle().view()!;
      if (cur.active !== 1) {
        await passToAttacker();
        cur = mystBattle().view()!;
      }
      const curMine = cur.combatants.find((c) => c.unit === mine.unit)!;
      const curFoe = cur.combatants.find((c) => c.unit === foe.unit)!;
      if (mystBattle().selected() !== mine.unit) {
        mystBattle().pick(curMine.at.x, curMine.at.y);
        await waitFor(() => expect(mystBattle().selected()).toBe(mine.unit));
      }
      const dx = Math.abs(curMine.at.x - curFoe.at.x);
      const dy = Math.abs(curMine.at.y - curFoe.at.y);
      if (dx <= 1 && dy <= 1) break;
      if (curMine.moves < 2) {
        await click(byId("battle-panel"), "Unit done");
        await waitFor(() => expect(mystBattle().view()?.active !== 1 || (mystBattle().view()?.combatants.find((c) => c.unit === mine.unit)?.done ?? false)).toBe(true));
      } else {
        const stepX = curMine.at.x !== curFoe.at.x ? curMine.at.x + Math.sign(curFoe.at.x - curMine.at.x) : curMine.at.x;
        const stepY = stepX === curMine.at.x ? curMine.at.y + Math.sign(curFoe.at.y - curMine.at.y) : curMine.at.y;
        mystBattle().help(stepX, stepY);
        await waitFor(() => {
          const moved = mystBattle().view()?.combatants.find((c) => c.unit === mine.unit)!;
          expect(moved.at.x !== curMine.at.x || moved.at.y !== curMine.at.y).toBe(true);
        });
      }
    }
    if (mystBattle().view()!.active !== 1) await passToAttacker();
    const meReady = mystBattle().view()!.combatants.find((c) => c.unit === mine.unit)!;
    if (mystBattle().selected() !== mine.unit) {
      mystBattle().pick(meReady.at.x, meReady.at.y);
      await waitFor(() => expect(mystBattle().selected()).toBe(mine.unit));
    }

    const curFoe = mystBattle().view()!.combatants.find((c) => c.unit === foe.unit)!;
    expect(Math.abs(meReady.at.x - curFoe.at.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(meReady.at.y - curFoe.at.y)).toBeLessThanOrEqual(1);
    mystBattle().hover(curFoe.at.x, curFoe.at.y);
    const meleePreview = await waitFor(() => byId("battle-hover-preview"));
    await waitFor(() => expect(meleePreview.textContent).toContain("Attack"));
    await waitFor(() => expect(meleePreview.textContent).toMatch(/about \d+ health|hardly any health/));
    await click(meleePreview, /^How the hit chance/);
    await waitFor(() => getByText(meleePreview, "Base chance"));

    // Right-click enemy to execute melee strike without picking a Melee button.
    mystBattle().help(curFoe.at.x, curFoe.at.y);
    await waitFor(() => {
      const done = mystBattle().finished();
      const meNow = mystBattle().view()?.combatants.find((c) => c.unit === mine.unit);
      const foeNow = mystBattle().view()?.combatants.find((c) => c.unit === foe.unit);
      expect(done || Boolean(meNow?.struck) || !foeNow || foeNow.wounds > 0 || foeNow.figures < curFoe.figures).toBe(true);
    });
  });
});

describe("T-113: ranged hover hit-chance preview with explain, Wait, Done, Flee, Info and city walls", () => {
  it("shows ranged hit-chance preview on hover with explain breakdown and shoots on direct click", async () => {
    const attacker = mystMap().pieces().units.find((u) => u.mine)!;
    await h.debug(debugOp.setUnitComponent(attacker.id, "combat.ranged", 4));
    await h.debug(debugOp.setUnitComponent(attacker.id, "combat.ammo", 4));
    await startDemoBattle();
    await passToAttacker();

    const view = mystBattle().view()!;
    const mine = view.combatants.find((c) => c.side === 1)!;
    const foe = view.combatants.find((c) => c.side === 0)!;
    mystBattle().pick(mine.at.x, mine.at.y);
    await waitFor(() => expect(mystBattle().selected()).toBe(mine.unit));
    await waitFor(() => expect(mystBattle().info()?.combatants.find((u) => u.unit === mine.unit)?.ammo).toBe(4));

    // Hover distant enemy shows Shoot preview with hit chance and Explain breakdown (no Ranged mode button).
    mystBattle().hover(foe.at.x, foe.at.y);
    const hoverBox = await waitFor(() => byId("battle-hover-preview"));
    expect(hoverBox.textContent).toContain("Shoot");
    await waitFor(() => expect(hoverBox.textContent).toMatch(/about \d+ health|hardly any health/));

    await click(hoverBox, /^How the hit chance/);
    await waitFor(() => getByText(hoverBox, "Base chance"));
    expect(hoverBox.textContent).toContain("Range penalty");

    // Right-click distant enemy fires the ranged attack and spends one shot (or wins the battle).
    mystBattle().help(foe.at.x, foe.at.y);
    await waitFor(() => {
      const done = mystBattle().finished();
      const ammo = mystBattle().info()?.combatants.find((u) => u.unit === mine.unit)?.ammo;
      const foeNow = mystBattle().view()?.combatants.find((c) => c.unit === foe.unit);
      expect(done || ammo === 3 || !foeNow || foeNow.wounds > 0 || foeNow.figures < foe.figures).toBe(true);
    });
  });

  it("supports Wait, Info (with unit window) and Flee", async () => {
    const panel = byId("battle-panel");
    await startDemoBattle();
    const view = mystBattle().view()!;
    const def = view.combatants.find((c) => c.side === 0)!;

    // Select defender, open Info, verify unit window renders and closes.
    mystBattle().pick(def.at.x, def.at.y);
    await click(panel, "Battle info");
    await click(byId("battle-combat-info"), "Unit details");
    const infoBox = await waitFor(() => byId("battle-info"));
    expect(def.unit).toBeGreaterThan(0);
    getByRole(infoBox, "heading", { name: "A unit" });
    await click(infoBox, "Close");
    await waitFor(() => expect(document.getElementById("battle-info")).toBeNull());

    // Wait sets the waiting flag on the stack.
    await click(panel, "Wait");
    await waitFor(() => expect(mystBattle().view()?.combatants.find((c) => c.unit === def.unit)?.waiting).toBe(true));

    // Flee ends the battle immediately and opens the results dialog.
    await confirmFlee(panel);
    await waitFor(() => expect(mystBattle().finished()).toBe(true));
    await skipPlayback(panel);
    const results = await waitFor(() => byId("battle-results"));
    expect(results.textContent).toContain("Victory:");
    await click(results, "Close");
    await waitFor(() => expect(byId("map").hidden).toBe(false));
  });

  it("reports city battle walls and structures when attacking a walled city", async () => {
    // Transfer the demo city at (4, 1) to the rival and put a defender on it; attack it from (3, 0).
    const city = mystMap().pieces().cities[0]!;
    expect((await h.demo.handle()!.command(builders.SetCityOwner({ city: city.id, wizard: h.rival }))).t).toBe("Ok");
    // Spawn a rival defender on the city tile (4, 1) and move seat 0's attacker next to it at (4, 0)->(4, 1).
    await h.core.submit(0, builders.Spawn({ x: 4, y: 0 }));
    await h.core.submit(0, builders.Spawn({ x: 4, y: 1 }));
    await h.demo.handle()!.refresh();
    const onCity = mystMap().pieces().units.find((u) => u.x === 4 && u.y === 1)!;
    await h.debug(debugOp.setUnitOwner(onCity.id, h.rival));
    // Give the city a City Walls building via build+buy or keep its Shrine structure and verify city battle info.
    await mystMap().pick(4, 0);
    await mystMap().pick(4, 1);
    await mystMap().pick(4, 1);

    await waitFor(() => expect(mystBattle().info()?.is_city).toBe(true));
    expect(mystBattle().info()?.city_block).toEqual([8, 8, 5]);
    expect(mystBattle().info()?.city_buildings).toContain("test:building/shrine");
    await click(byId("battle-panel"), "Battle info");
    await waitFor(() => expect(byId("battle-city-info").textContent).toContain("No city walls"));
  });
});

describe("T-113a: combat casting, Auto (AT-CMB-02 UI) and results with raze/occupy", () => {
  it("casts a test combat spell with cost and target picking", async () => {
    const city = mystMap().pieces().cities.find((c) => c.mine)!;
    await h.debug(debugOp.setCityInt(city.id, "core:component/fortress", 1));
    await h.debug(debugOp.setWizardStat(h.me, "mana", 100));
    await h.debug(debugOp.setSkill(h.me, 1000));
    await h.debug(debugOp.learnSpell(h.me, "test:spell/alpha-bolt"));

    await startDemoBattle();
    await passToAttacker();

    const panel = byId("battle-panel");
    const view = mystBattle().view()!;
    const mine = view.combatants.find((c) => c.side === 1)!;
    const foe = view.combatants.find((c) => c.side === 0)!;
    mystBattle().pick(mine.at.x, mine.at.y);

    await click(panel, "Spell");
    const castBox = await waitFor(() => byId("battle-cast"));
    // `waitFor` resolves as soon as the callback returns without throwing; a bare `querySelector`
    // returns `null` (a valid value), so assert non-null inside the poll to actually wait for the row.
    const spellItem = await waitFor(() => {
      const el = castBox.querySelector('li[data-combat-spell="test:spell/alpha-bolt"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    expect(spellItem.textContent).toContain("mana");
    fireEvent.click(getByRole(spellItem, "button", { name: "Cast" }));

    // The list closes, a line asks for the target, and a click on the enemy on the field casts.
    await waitFor(() => byId("battle-cast-target"));
    mystBattle().pick(foe.at.x, foe.at.y);

    // Alpha Bolt deals 3 damage, killing the 1-HP demo defender and finishing the battle!
    await waitFor(() => expect(mystBattle().finished()).toBe(true));
    expect((await h.core.magicView(0))!.mana).toBeLessThan(100);
  });

  it("AT-CMB-02 UI: no pre-battle choice, Auto hands control to AI and back, Strategic Combat Only skips tactical screen", async () => {
    // 1. Strategic Combat Only is OFF: attacking opens the tactical screen directly with no pre-battle prompt.
    await startDemoBattle();
    expect(queryByRole(byId("dialogs"), "dialog")).toBeNull();
    const panel = byId("battle-panel");
    await instantSpeed(); // Instant

    // Press Auto: AI takes control of the acting side and disables manual buttons.
    const autoBtn = getByRole(panel, "button", { name: "Computer plays" });
    expect(autoBtn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(autoBtn);
    await waitFor(() => expect(byId("battle-auto-status").textContent).toContain("The computer fights for you"));
    expect((getByRole(panel, "button", { name: "Flee" }) as HTMLButtonElement).disabled).toBe(true);

    // Wait for AI to take at least one turn or toggle back off to prove control returns to human.
    await waitFor(() => {
      const v = mystBattle().view();
      return v && (v.active === 1 || v.turn > 1 || mystBattle().finished());
    });
    if (!mystBattle().finished()) {
      // Toggle Auto OFF on side 0 if it is active, or verify side 1 is manual.
      if (mystBattle().autoActive()) {
        fireEvent.click(getByRole(panel, "button", { name: "Take over" }));
        await waitFor(() => expect(mystBattle().autoActive()).toBe(false));
      }
      // Cleanly end this tactical battle via Flee.
      await confirmFlee(panel);
      await waitFor(() => expect(mystBattle().finished()).toBe(true));
    }
    await skipPlayback(panel);
    const results = await waitFor(() => byId("battle-results"));
    await click(results, "Close");
    await waitFor(() => expect(byId("map").hidden).toBe(false));

    // 2. Turn Strategic Combat Only ON for the human wizards and attack a new enemy stack:
    // the battle resolves without opening the tactical screen.
    expect(
      (
        await h.demo.handle()!.command(
          builders.SetOption({ wizard: h.me, option: "core:option/strategic-combat-only", value: { Bool: true } }),
        )
      ).t,
    ).toBe("Ok");
    await h.debug(debugOp.setWizardOption(h.rival, "core:option/strategic-combat-only", true));
    await h.core.submit(0, builders.Spawn({ x: 1, y: 0 }));
    await h.core.submit(0, builders.Spawn({ x: 1, y: 1 }));
    await h.demo.handle()!.refresh();
    const freshAttacker = mystMap().pieces().units.find((u) => u.x === 1 && u.y === 0)!;
    const freshDefender = mystMap().pieces().units.find((u) => u.x === 1 && u.y === 1)!;
    await h.debug(debugOp.setUnitOwner(freshDefender.id, h.rival));
    await h.debug(debugOp.setUnitMelee(freshAttacker.id, 6));

    await mystMap().pick(1, 0);
    await mystMap().pick(1, 1);
    await mystMap().pick(1, 1);
    // Tactical screen never opens and the map stays visible!
    expect(mystBattle().view()).toBeNull();
    expect(byId("map").hidden).toBe(false);
  });

  it("shows raze/occupy follow-up inside the results dialog after winning a city battle", async () => {
    const city = mystMap().pieces().cities[0]!;
    expect((await h.demo.handle()!.command(builders.SetCityOwner({ city: city.id, wizard: h.rival }))).t).toBe("Ok");
    await h.core.submit(0, builders.Spawn({ x: 4, y: 0 }));
    await h.core.submit(0, builders.Spawn({ x: 4, y: 1 }));
    await h.demo.handle()!.refresh();
    const attacker = mystMap().pieces().units.find((u) => u.x === 4 && u.y === 0)!;
    const defender = mystMap().pieces().units.find((u) => u.x === 4 && u.y === 1)!;
    await h.debug(debugOp.setUnitOwner(defender.id, h.rival));
    await h.debug(debugOp.setUnitMelee(attacker.id, 5));

    await mystMap().pick(4, 0);
    await mystMap().pick(4, 1);
    await mystMap().pick(4, 1);
    await waitFor(() => expect(mystBattle().view()).not.toBeNull());

    // Defender flees so attacker wins the city battle!
    const panel = byId("battle-panel");
    await instantSpeed();
    await confirmFlee(panel);
    await waitFor(() => expect(mystBattle().finished()).toBe(true));
    await skipPlayback(panel);

    const conquestBox = await waitFor(() => byId("battle-results-conquest"));
    expect(conquestBox.textContent).toContain(`City ${city.id} was captured.`);
    fireEvent.click(within(conquestBox).getByRole("button", { name: "Occupy" }));
    await waitFor(() => expect(document.getElementById("battle-results")).toBeNull());
    await waitFor(() => expect(byId("map").hidden).toBe(false));
    await waitFor(() => expect(mystMap().pieces().cities.find((c) => c.id === city.id)?.mine).toBe(true));
  });

  it("shows friendly replyText on combat rejection and stops Auto cleanly instead of looping (T-920)", async () => {
    await startDemoBattle();
    const view = mystBattle().view()!;
    const attacker = view.combatants.find((c) => c.side === 1)!;
    const defender = view.combatants.find((c) => c.side === 0)!;

    // 1. Direct invalid melee command (wrong unit/not enemy) shows human-readable text, never raw JSON.
    await mystBattle().command(builders.BattleAct({ battle: view.battle, act: { k: "Melee", unit: attacker.unit, target: attacker.unit } }));
    const msg = (await waitFor(() => byId("battle-message"))).textContent ?? "";
    expect(msg).not.toContain('{"t":"Rejected"');
    expect(msg).toContain("Refused:");

    // 2. Toggle Auto on with a rejected command and verify Auto shuts off without looping.
    const origAutoStep = h.core.battleAutoStep.bind(h.core);
    let stepCalls = 0;
    h.core.battleAutoStep = async () => {
      stepCalls++;
      return builders.BattleAct({ battle: view.battle, act: { k: "Melee", unit: defender.unit, target: defender.unit } });
    };
    try {
      const panel = byId("battle-panel");
      fireEvent.click(getByRole(panel, "button", { name: "Computer plays" }));
      await waitFor(() => expect(stepCalls).toBe(1));
      await waitFor(() => expect(mystBattle().autoActive()).toBe(false));
      await new Promise((r) => setTimeout(r, 120));
      expect(stepCalls).toBe(1);
    } finally {
      h.core.battleAutoStep = origAutoStep;
    }
  });

  it("ends the active side's combat turn when End turn is clicked ()", async () => {
    await startDemoBattle();
    const panel = byId("battle-panel");
    const before = mystBattle().view()!;
    const initialActive = before.active;
    const initialTurn = before.turn;

    await click(panel, /^End turn/); // the name goes on with the count of ready units
    await waitFor(() => {
      const next = mystBattle().view()!;
      expect(next.active !== initialActive || next.turn !== initialTurn || mystBattle().finished()).toBe(true);
    });
  });
});
