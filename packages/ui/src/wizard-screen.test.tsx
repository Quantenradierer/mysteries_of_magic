import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { english } from "i18n";
import { WizardScreenView } from "./wizard-screen";
import { emptyCustom, type WizardLists } from "./wizard-creation";
import { WIZARD_THEME } from "./wizard-theme";

const lists: WizardLists = {
  presets: [{ id: "p/lumina", nameKey: "core/wizard-preset/lumina", portrait: "wizard/lumina/portrait", books: { "r/life": 10 }, wizardTraits: [] }],
  realms: [{ id: "r/life", nameKey: "core/realm/life", exclusiveWith: ["r/death"] }],
  wizardTraits: [{ id: "t/alchemy", nameKey: "core/wizard-trait/alchemy", picks: 1 }],
  rules: { picks: 11, maxWizardTraits: 6, maxNameLength: 10, portraitCount: 14, customMinIndex: 1, baseSkill: 5, skillPerBook: 2, maxBooks: 10 },
  ranks: [{ books: 1, counts: [3, 1, 0, 0] }],
};

// A richer list set for the T-879 functional tests: two realms and a wizardTrait with a prerequisite.
const richLists: WizardLists = {
  presets: [],
  realms: [
    { id: "r/life", nameKey: "core/realm/life", exclusiveWith: ["r/death"] },
    { id: "r/death", nameKey: "core/realm/death", exclusiveWith: ["r/life"] },
  ],
  wizardTraits: [
    { id: "t/alchemy", nameKey: "core/wizard-trait/alchemy", picks: 1 },
    { id: "t/dark-pact", nameKey: "core/wizard-trait/dark-pact", picks: 2, requires: "books.death >= 4" },
  ],
  rules: { picks: 11, maxWizardTraits: 6, maxNameLength: 10, portraitCount: 14, customMinIndex: 1, baseSkill: 5, skillPerBook: 2, maxBooks: 10 },
  ranks: [
    { books: 1, counts: [3, 1, 0, 0] },
    { books: 2, counts: [5, 2, 1, 0] },
    { books: 3, counts: [6, 3, 2, 1] },
    { books: 4, counts: [7, 4, 3, 2] },
  ],
};

const noop = () => undefined;
const handlers = {
  onPreset: noop,
  onName: noop,
  onStartCustom: noop,
  onCustomChange: noop,
  onConfirmPreset: noop,
  onConfirmCustom: noop,
  onBack: noop,
};

describe("wizard screen (T-105a)", () => {
  it("disables custom wizards on the lowest difficulty (AT-SET-07)", () => {
    const html = renderToStaticMarkup(<WizardScreenView lists={lists} customAllowed={false} {...handlers} />);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Custom wizard<\/button>/);
    expect(html).toContain("Custom wizards need a difficulty above the lowest.");
  });

  it("enables custom wizards above it (AT-SET-07)", () => {
    const html = renderToStaticMarkup(<WizardScreenView lists={lists} customAllowed={true} {...handlers} />);
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Custom wizard<\/button>/);
  });

  it("offers 14 portraits and stops the name at 10 characters (AT-SET-08 UI)", () => {
    const html = renderToStaticMarkup(<WizardScreenView lists={lists} customAllowed={true} custom={emptyCustom()} {...handlers} />);
    expect(html.match(/type="radio"/g)?.length).toBe(14);
    expect(html).toContain('maxLength="10"');
  });

  it("keeps Next disabled until every pick is spent (AT-SET-09, T-904)", () => {
    const html = renderToStaticMarkup(<WizardScreenView lists={lists} customAllowed={true} custom={emptyCustom()} {...handlers} />);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Next<\/button>/);
    expect(html).toContain("Picks left: 11");
  });

  it("renders the persistent step header and [Back] before [Next] on premade and custom views (T-904)", () => {
    const premadeHtml = renderToStaticMarkup(<WizardScreenView lists={lists} customAllowed={true} {...handlers} />);
    expect(premadeHtml).toContain('class="step-header"');
    expect(premadeHtml).toContain(english.t("ui/new-game/step/progress", { step: 2, total: 4, name: english.t("ui/new-game/step/wizard") }));
    expect(premadeHtml).toContain('class="setup-actions"');
    expect(premadeHtml.indexOf(">Back</button>")).toBeLessThan(premadeHtml.indexOf(">Next</button>"));

    const customHtml = renderToStaticMarkup(<WizardScreenView lists={lists} customAllowed={true} custom={emptyCustom()} {...handlers} />);
    expect(customHtml).toContain('class="step-header"');
    expect(customHtml).toContain(english.t("ui/new-game/step/progress", { step: 2, total: 4, name: english.t("ui/new-game/step/wizard") }));
    expect(customHtml).toContain("setup-actions");
    expect(customHtml.indexOf(">Back</button>")).toBeLessThan(customHtml.indexOf(">Next</button>"));
  });

  it("shows 14 illustrated portrait cards, never bare numbers, in the premade list too (T-828)", () => {
    const fourteen: WizardLists = {
      ...lists,
      presets: ["lumina", "brynhild", "ra-khen", "qasim", "shakti", "shen-wei", "aldric", "thornwall", "corvus", "kaelen", "zahara", "xaliss", "pyreus", "tezcatl"].map((n) => ({
        id: `p/${n}`,
        nameKey: `core/wizard-preset/${n}`,
        portrait: `wizard/${n}/portrait`,
        books: { "r/life": 10 },
        wizardTraits: [],
      })),
    };
    const html = renderToStaticMarkup(<WizardScreenView lists={fourteen} customAllowed={true} {...handlers} />);
    expect(html.match(/class="portrait-card"/g)).toHaveLength(14);
    expect(html.match(/<svg class="wizard-portrait"/g)).toHaveLength(14);
  });

  it("offers a name entry for the highlighted premade wizard, up to the name limit (T-828)", () => {
    const html = renderToStaticMarkup(<WizardScreenView lists={lists} customAllowed={true} preset="p/lumina" {...handlers} />);
    expect(html).toContain('class="premade-name"');
    expect(html).toContain('maxLength="10"');
    expect(renderToStaticMarkup(<WizardScreenView lists={lists} customAllowed={true} {...handlers} />)).not.toContain('class="premade-name"');
  });

  it("draws the custom wizard's books on a shelf with pips and pick controls (T-879)", () => {
    const custom = { ...emptyCustom(), books: { "r/life": 3 } };
    const html = renderToStaticMarkup(<WizardScreenView lists={lists} customAllowed={true} custom={custom} {...handlers} />);
    expect(html).toContain('class="bookshelf"');
    expect(html).toContain('data-realm="r/life"');
    expect(html.match(/class="pip"/g)).toHaveLength(lists.rules.maxBooks);
    expect(html).toContain(english.t("ui/wizard/add-book", { realm: english.t("core/realm/life") }));
  });

  // T-879 functional tests: prerequisite visibility, live summary updates, and contrast.

  it("shows the prerequisite text on a greyed wizardTrait (T-879, SET-12)", () => {
    // A wizard with only 2 Death books cannot take "Dark Pact" (needs 4).
    const custom = { ...emptyCustom(), books: { "r/death": 2 } };
    const html = renderToStaticMarkup(
      <WizardScreenView lists={richLists} customAllowed={true} custom={custom} {...handlers} />,
    );
    // The wizardTrait card is greyed.
    expect(html).toContain('data-greyed="true"');
    // The prerequisite text is visible in the DOM.
    const needsText = english.t("ui/wizard/needs-realm-books", { count: "4", realm: english.t("core/realm/death") });
    expect(html).toContain(needsText);
    expect(html).toContain('class="wizard-trait-needs"');
  });

  it("updates picks left and casting skill live when books change (T-879, SET-16)", () => {
    // Start with 0 books: picks left = 11, skill = baseSkill (5).
    const empty = emptyCustom();
    const html0 = renderToStaticMarkup(
      <WizardScreenView lists={richLists} customAllowed={true} custom={empty} {...handlers} />,
    );
    expect(html0).toContain(english.t("ui/wizard/summary-picks", { count: 11 }));
    expect(html0).toContain(english.t("ui/wizard/summary-skill", { count: 5 }));

    // Add 3 Death books: picks left = 8, skill = 5 + 3*2 = 11.
    const withBooks = { ...empty, books: { "r/death": 3 } };
    const html3 = renderToStaticMarkup(
      <WizardScreenView lists={richLists} customAllowed={true} custom={withBooks} {...handlers} />,
    );
    expect(html3).toContain(english.t("ui/wizard/summary-picks", { count: 8 }));
    expect(html3).toContain(english.t("ui/wizard/summary-skill", { count: 11 }));

    // Add a wizardTrait that costs 1 pick (t/alchemy): picks left = 7, skill unchanged (no skillBonus).
    const withWizardTrait = { ...withBooks, wizardTraits: ["t/alchemy"] };
    const htmlR = renderToStaticMarkup(
      <WizardScreenView lists={richLists} customAllowed={true} custom={withWizardTrait} {...handlers} />,
    );
    expect(htmlR).toContain(english.t("ui/wizard/summary-picks", { count: 7 }));
    // skill = 5 + 3*2 + 0 (alchemy has no skillBonus) = 11
    expect(htmlR).toContain(english.t("ui/wizard/summary-skill", { count: 11 }));
  });

  /** Parses a `#rrggbb` colour into 0..1 channels. */
  function hexChannels(hex: string): number[] {
    const body = hex.slice(1);
    return [0, 2, 4].map((i) => parseInt(body.slice(i, i + 2), 16) / 255);
  }

  /** The WCAG 2.1 relative luminance of a hex colour. */
  function luminance(hex: string): number {
    const lin = hexChannels(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
  }

  /** The WCAG contrast ratio of two colours, in the range 1..21. */
  function contrastRatio(a: string, b: string): number {
    const lums = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (lums[0]! + 0.05) / (lums[1]! + 0.05);
  }

  it("passes WCAG AA contrast on the Spellbooks legend and group (T-879)", () => {
    // The screen paints its text colours inline (WIZARD_THEME), so the rendered markup carries the
    // exact colour pairs the player sees. Extract them and compute the real WCAG 2.1 contrast
    // ratios: every text colour must reach 4.5:1 (AA for normal text) against the ground.
    const custom = { ...emptyCustom(), books: { "r/life": 1 } };
    const html = renderToStaticMarkup(
      <WizardScreenView lists={richLists} customAllowed={true} custom={custom} {...handlers} />,
    );
    // The Spellbooks fieldset and its legend are present, with the i18n text (not hard-coded).
    expect(html).toContain('class="bookshelf"');
    expect(html).toContain("<legend>" + english.t("ui/wizard/books") + "</legend>");

    // A `#rrggbb` colour, spelled out so the pattern stays readable in the source.
    const hex6 = "[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]";

    // The ground colour: the screen fieldsets carry `background:#rrggbb` inline.
    const bgMatch = new RegExp("background:(#" + hex6 + ")").exec(html);
    expect(bgMatch).not.toBeNull();
    const bg = bgMatch![1]!;

    // Every inline text colour on the screen (body text and greyed wizardTraits) must pass AA on it.
    const textColours = new Set<string>();
    for (const m of html.matchAll(new RegExp("(?:^|[\";])color:(#" + hex6 + ")", "g"))) textColours.add(m[1]!);
    expect(textColours.size).toBeGreaterThan(0);
    for (const colour of textColours) {
      const ratio = contrastRatio(colour, bg);
      expect(ratio, "contrast of " + colour + " on " + bg + " is " + ratio.toFixed(2) + ":1, below AA 4.5:1").toBeGreaterThanOrEqual(4.5);
    }

    // The greyed wizardTrait text specifically (the SET-12 prerequisite line) is one of those colours
    // and must also pass AA, since the prerequisite must stay readable.
    const greyed = new RegExp("class=\"wizard-trait-card\"[^>]*data-greyed=\"true\"[^>]*style=\"color:(#" + hex6 + ")\"").exec(html);
    expect(greyed).not.toBeNull();
    expect(contrastRatio(greyed![1]!, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("shows a premade wizard detail card with spellbooks and wizardTraits, plus a select hint when none chosen (T-905)", () => {
    const detailedLists: WizardLists = {
      ...lists,
      presets: [
        {
          id: "p/aldric",
          nameKey: "core/wizard-preset/aldric",
          portrait: "wizard/aldric/portrait",
          books: { "r/life": 6 },
          wizardTraits: ["t/alchemy"],
        },
      ],
      wizardTraits: [{ id: "t/alchemy", nameKey: "core/wizard-trait/alchemy", descKey: "core/wizard-trait/alchemy/desc", picks: 1 }],
    };
    const unselectedHtml = renderToStaticMarkup(<WizardScreenView lists={detailedLists} customAllowed={true} {...handlers} />);
    expect(unselectedHtml).toContain(english.t("ui/wizard/select-hint"));

    const selectedHtml = renderToStaticMarkup(<WizardScreenView lists={detailedLists} customAllowed={true} preset="p/aldric" {...handlers} />);
    expect(selectedHtml).toContain('class="wizard-detail-card"');
    expect(selectedHtml).toContain('class="detail-book-swatch"');
    expect(selectedHtml).toContain(english.t("core/realm/life"));
    expect(selectedHtml).toContain(english.t("core/wizard-trait/alchemy"));
    expect(selectedHtml).toContain(english.t("core/wizard-trait/alchemy/desc"));
    expect(english.t("core/wizard-trait/alchemy/desc")).not.toContain("Core wizardTrait:");
  });

  it("renders filled vs unfilled book pips, [-] count [+] steppers, collapsed Rarity reach, and sticky validation hint (T-905)", () => {
    const custom = { ...emptyCustom(), books: { "r/life": 2 } };
    const html = renderToStaticMarkup(<WizardScreenView lists={lists} customAllowed={true} custom={custom} {...handlers} />);
    expect(html.match(/data-filled="true"/g)).toHaveLength(2);
    expect(html.match(/data-filled="false"/g)).toHaveLength(lists.rules.maxBooks - 2);
    const stepperStart = html.indexOf('class="shelf-stepper"');
    const minusIdx = html.indexOf(">−<", stepperStart);
    const countIdx = html.indexOf('class="shelf-count"', stepperStart);
    const plusIdx = html.indexOf(">+<", stepperStart);
    expect(minusIdx).toBeLessThan(countIdx);
    expect(countIdx).toBeLessThan(plusIdx);
    expect(html).toContain('<details class="rarity-reach-disclosure">');
    expect(html).toContain('class="setup-actions setup-actions-sticky"');
    expect(html).toContain(english.t("ui/wizard/custom-hint-both", { count: 9 }));

    for (const slug of [
      "alchemy", "grand-magus", "artificer", "ley-weaver", "charismatic", "summoner",
      "sacred-boon", "dark-pact", "renowned", "mana-well", "lunarias",
      "nexus-mastery", "runemaster", "loremaster", "tactician",
      "chaos-mastery", "nature-mastery", "sorcery-mastery",
    ]) {
      const desc = english.t(`core/wizard-trait/${slug}/desc`);
      expect(desc).not.toContain("Core wizardTrait:");
      expect(desc).not.toBe(`core/wizard-trait/${slug}/desc`);
    }
  });

  it("renders detailed magical tome SVGs with realm emblems for custom wizard spellbooks and preset details", () => {
    const custom = { ...emptyCustom(), books: { "r/life": 2, "r/death": 1 } };
    const html = renderToStaticMarkup(<WizardScreenView lists={richLists} customAllowed={true} custom={custom} {...handlers} />);
    expect(html.match(/class="tome-svg tome-svg-filled"/g)).toHaveLength(3);
    expect(html.match(/class="tome-svg tome-svg-empty"/g)).toHaveLength(richLists.rules.maxBooks * 2 - 3);
    expect(html).toContain('data-realm-slug="life"');
    expect(html).toContain('data-realm-slug="death"');
  });
});