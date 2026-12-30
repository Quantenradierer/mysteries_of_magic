// T-111, T-111a: the decision dialogs' markup and the registry. Clicks and the core's answers run in
// the page tests (packages/client-web/test/decisions.test.ts).
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DecisionRow } from "client-sdk";
import { english } from "i18n";
import { CORE_KINDS, DIALOGS, DecisionDialogs, DialogsViewMarkup, GenericDecision, ResearchDialog, TreasureDialog, dialogFor, missingKinds, modalOf, numberOf, partOf, turnsLeft } from "./decisions";
import kinds from "./decision-kinds.json";
import { nameOf } from "./unit-window";

const row = (kind: string, parts: [string, string[]][] = [], extra: Partial<DecisionRow> = {}): DecisionRow => ({
  id: 1,
  kind,
  options: ["yes", "no"],
  default: "no",
  deadline: 0,
  turn: 3,
  parts,
  ...extra,
});
const ctx = { run: async () => undefined, say: () => undefined };
const html = (rows: DecisionRow[]): string => renderToStaticMarkup(<DecisionDialogs rows={rows} ctx={ctx} />);

describe("the dialog registry (T-111)", () => {
  it("has a dialog of its own for every decision kind the core registers", () => {
    expect(CORE_KINDS).toEqual(kinds.kinds);
    expect(missingKinds()).toEqual([]);
    for (const kind of kinds.kinds) expect(DIALOGS[kind], kind).toBeDefined();
  });

  it("falls back to the generic dialog, with the options as buttons, for a kind a mod registers", () => {
    expect(dialogFor("mod:decision/unheard-of").modal).toBe(true);
    const out = html([row("mod:decision/unheard-of", [["mod:key", ["7"]]], { options: ["left", "right"], default: "left" })]);
    expect(out).toContain(english.t("ui/decision/generic", { kind: "mod:decision/unheard-of" }));
    expect(out).toContain(">left<small class=\"answer-default\"> (default)</small></button>");
    expect(out).toContain(">right</button>");
    expect(out).toContain(english.t("ui/decision/part", { key: "mod:key", value: "7" }));
  });

  it("counts down to a decision's deadline and says nothing when it has none", () => {
    expect(turnsLeft(row("test:probe", [], { deadline: 5 }))).toBe(2);
    expect(turnsLeft(row("test:probe", [], { deadline: 2 }))).toBe(0);
    expect(turnsLeft(row("test:probe"))).toBeUndefined();
    expect(html([row("test:probe", [], { deadline: 5 })])).toContain(english.t("ui/decision/deadline", { left: 2, default: "No" }));
    expect(html([row("test:probe")])).not.toContain('role="timer"');
  });

  it("shows the first modal decision and lists the ones the map or another screen answers as notices", () => {
    const rows = [row("spell.target", [], { id: 1, options: [] }), row("test:probe", [], { id: 3 }), row("encounter.enter", [], { id: 2 })];
    expect(modalOf(rows)?.id).toBe(2);
    const out = html(rows);
    expect(out).toContain('data-kind="encounter.enter"');
    expect(out).not.toContain('data-kind="test:probe" data-decision');
    expect(out).toContain(english.t("ui/decision/target-notice"));
    expect(GenericDecision).toBeDefined();
  });

  it("B-01: a target wait is a banner that names the spell and offers Cancel; the vault wait is a banner too", () => {
    const target = html([row("spell.target", [["core:target/spell", ["core:spell/endurance"]]], { id: 1, options: [] })]);
    expect(target).toContain('class="decision-banner"');
    expect(target).toContain("Endurance is ready");
    expect(target).toContain(`>${english.t("ui/decision/target-cancel")}</button>`);
    expect(html([row("core:decision/item-vault", [], { id: 2, options: [] })])).toContain('class="decision-banner"');
  });

  it("reads a component as text or as a whole number", () => {
    const r = row("test:probe", [["a", ["x", "y"]], ["n", ["12"]]]);
    expect(partOf(r, "a")).toEqual(["x", "y"]);
    expect(partOf(r, "none")).toEqual([]);
    expect(numberOf(r, "n")).toBe(12);
    expect(numberOf(r, "a")).toBe(0);
  });
});

describe("the site confirmation (UI-11, WLD-16)", () => {
  it("names the guardians, or calls them unknown when none is named", () => {
    const named = html([row("encounter.enter", [["core:encounter/guardians", ["test:unit/spearman", "test:unit/hero"]], ["core:encounter/site", ["0", "5", "6"]]])]);
    expect(named).toContain(english.t("ui/encounter/guarded", { guardians: `${nameOf("test:unit/spearman")}, ${nameOf("test:unit/hero")}` }));
    // The place is in words, given by the page; without them it says nothing rather than coordinates (UX-11).
    const site = row("encounter.enter", [["core:encounter/site", ["0", "5", "6"]]]);
    const placed = renderToStaticMarkup(<DecisionDialogs rows={[site]} ctx={{ run: async () => undefined, say: () => undefined } as never} near={(at) => `near ${at.plane}/${at.x}/${at.y}`} />);
    expect(placed).toContain(english.t("ui/encounter/site", { place: "near 0/5/6" }));
    expect(named).not.toContain("5, 6");
    expect(named).toContain(">Yes</button>");
    expect(named).toContain(">No<small class=\"answer-default\"> (default)</small></button>");
    expect(html([row("encounter.enter")])).toContain(english.t("ui/encounter/unknown"));
  });
});

describe("the offers (UI-12)", () => {
  const offer = (kind: string, parts: [string, string[]][]): string => html([row(kind, parts, { options: ["accept", "decline"], default: "decline" })]);

  it("shows a hero for hire with its fee, Hire and Reject", () => {
    const out = offer("core:decision/hero", [["core:offer/record", ["test:unit/hero"]], ["core:offer/level", ["2"]], ["core:offer/price", ["45"]]]);
    expect(out).toContain(`<strong class="offer-card">${nameOf("test:unit/hero")}</strong>`);
    expect(out).toContain(english.t("ui/offer/gold-amount", { amount: 45 }));
    expect(out).toMatch(/class="primary"[^>]*>Hire<\/button>/);
    expect(out).toContain(">Reject</button>");
  });

  it("shows mercenaries with their number and price, Hire and Reject", () => {
    const out = offer("core:decision/mercenary", [["core:offer/record", ["test:unit/spearman"]], ["core:offer/count", ["3"]], ["core:offer/xp", ["60"]], ["core:offer/price", ["72"]]]);
    expect(out).toContain(english.t("ui/offer/group", { count: 3, unit: nameOf("test:unit/spearman") }));
    expect(out).toContain(">Hire</button>");
  });

  it("shows a merchant's item with its powers and price, Accept and Reject", () => {
    const out = offer("core:decision/merchant", [["core:offer/record", ["test:item/sword"]], ["core:offer/powers", ["test:power/spark"]], ["core:offer/value", ["100"]], ["core:offer/price", ["200"]]]);
    expect(out).toContain(`<strong class="offer-card">${nameOf("test:item/sword")}</strong>`);
    expect(out).toContain(`<li>${nameOf("test:power/spark")}</li>`);
    expect(out).toContain(">Accept</button>");
    expect(out).toContain(">Reject</button>");
  });

  it("asks raze or occupy for a captured city", () => {
    const out = html([row("conquest.razeOrOccupy", [["core:conquest/city", ["4"]]], { options: ["occupy", "raze"], default: "occupy" })]);
    expect(out).toContain(english.t("ui/conquest/prompt", { city: 4 }));
    expect(out).toContain(">Raze</button>");
  });
});

describe("the treasure scroll and the level-up (UI-11, UI-12)", () => {
  it("lists every kind of reward of a cleared site", () => {
    const rows = [
      { kind: "gold", amount: 120 },
      { kind: "mana", amount: 40 },
      { kind: "item", amount: 900 },
      { kind: "prisoner", amount: 1 },
      { kind: "spell", amount: 2 },
      { kind: "book", amount: 1 },
      { kind: "wizardTrait", amount: 1 },
    ];
    const out = renderToStaticMarkup(<TreasureDialog rows={rows} onOk={() => undefined} />);
    for (const r of rows) expect(out).toContain(`data-reward="${r.kind}"`);
    expect(out).toContain(english.t("ui/treasure/gold", { amount: 120 }));
    expect(out).toContain(english.t("ui/treasure/spell", { amount: 2 }));
    expect(out).toContain(">OK</button>");
  });
});

describe("the research dialog (T-873a)", () => {
  it("renders in the shared panel with offered spells and footer message", () => {
    const notice = {
      t: "research" as const,
      wizard: 0,
      offered: [
        {
          id: "test:spell/fireball",
          realm: "chaos",
          rarity: 0,
          category: "combat instant",
          cost: 40,
          turns: 2,
          overland_cost: null,
          combat_cost: 15,
        },
      ],
    };
    const ctx = { run: async () => undefined, message: "Choose next research" } as unknown as Parameters<typeof ResearchDialog>[0]["ctx"];
    const out = renderToStaticMarkup(<ResearchDialog notice={notice} ctx={ctx} />);
    expect(out).toContain('data-panel=""');
    expect(out).toContain('data-panel-size="l"');
    expect(out).toContain('data-notice="research"');
    expect(out).toContain("panel-skin-research-dialog");
    expect(out).toContain('class="panel-header"');
    expect(out).toContain('class="panel-body"');
    expect(out).toContain('class="research-list"');
    expect(out).toContain('class="research-option"');
    expect(out).toContain('class="panel-footer"');
    expect(out).toContain('class="decision-message"');
  });

  it("renders only one notice modal at a time (T-931)", () => {
    const ctx = { run: async () => undefined } as unknown as Parameters<typeof DialogsViewMarkup>[0]["ctx"];
    const out = renderToStaticMarkup(<DialogsViewMarkup view={{ decisions: [], notices: [{ t: "treasure", rows: [] }, { t: "research", wizard: 0, offered: [] }] }} ctx={ctx} onDismiss={() => undefined} />);
    expect(out.match(/data-notice="/g)?.length).toBe(1);
    expect(out).toContain('data-notice="treasure"');
  });

  it("groups duplicate guardians, hides 0-turn deadlines and aligns Reject (T-933)", () => {
    const encOut = html([
      row("encounter.enter", [
        ["core:encounter/guardians", ["core:unit/hell-hounds", "core:unit/hell-hounds", "core:unit/hell-hounds", "core:unit/hell-hounds"]],
        ["core:encounter/site", ["0", "5", "6"]],
      ]),
    ]);
    expect(encOut).toContain("4× Hell Hounds");
    expect(encOut).not.toContain("Hell Hounds, Hell Hounds");

    const zeroDeadline = html([row("encounter.enter", [], { deadline: 3, turn: 3 })]);
    expect(zeroDeadline).not.toContain('role="timer"');
    expect(zeroDeadline).not.toContain("within 0 turns");

    const heroDeadline = html([
      row("core:decision/hero", [["core:offer/record", ["test:unit/hero"]], ["core:offer/level", ["2"]], ["core:offer/price", ["45"]]], {
        options: ["accept", "decline"],
        default: "decline",
        deadline: 5,
        turn: 3,
      }),
    ]);
    expect(heroDeadline).toContain(english.t("ui/offer/lapses-in", { left: 2 }));
    expect(heroDeadline).not.toContain("default");

    const heroWithUpkeepWarning = renderToStaticMarkup(
      <DialogsViewMarkup
        view={{
          decisions: [
            row(
              "core:decision/hero",
              [
                ["core:offer/record", ["test:unit/hero"]],
                ["core:offer/level", ["2"]],
                ["core:offer/price", ["45"]],
                ["core:offer/upkeep", ["4"]],
              ],
              { options: ["accept", "decline"], default: "decline" },
            ),
          ],
          notices: [{ t: "research", wizard: 0, offered: [] }],
          gold: 100,
          goldPerTurn: 1,
        }}
        ctx={{ run: async () => undefined } as unknown as Parameters<typeof DialogsViewMarkup>[0]["ctx"]}
        onDismiss={() => undefined}
      />,
    );
    expect(heroWithUpkeepWarning).toMatch(/data-cost="upkeep".*4 gold/);
    expect(heroWithUpkeepWarning).toContain("Warning: hiring will leave your gold income negative (-3 per turn).");
    expect(heroWithUpkeepWarning).not.toContain("Choose a spell to research");

    const researchWithLater = renderToStaticMarkup(
      <DialogsViewMarkup
        view={{
          decisions: [],
          notices: [{ t: "research", wizard: 0, offered: [] }],
        }}
        ctx={{ run: async () => undefined } as unknown as Parameters<typeof DialogsViewMarkup>[0]["ctx"]}
        onDismiss={() => undefined}
      />,
    );
    expect(researchWithLater).toContain("Later");
  });
});
