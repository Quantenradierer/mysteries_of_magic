import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { english } from "i18n";
import { SetupChoicesView } from "./setup-choices-screen";
import type { SetupLists } from "./setup-choices";

const lists: SetupLists = {
  realms: [{ id: "r/life", nameKey: "core/realm/life" }],
  spells: [
    { id: "s/bless", nameKey: "core/spell/bless", realm: "r/life", rarity: "common", combatCost: 8, overlandCost: 40, category: "unit enchantment" },
    { id: "s/heroism", nameKey: "core/spell/heroism", realm: "r/life", rarity: "uncommon", category: "unit enchantment" },
  ],
  spellRanks: [{ books: 2, common: 1, uncommon: 0, rare: 0 }],
  races: [{ id: "race/clansfolk", nameKey: "core/race/clansfolk", plane: "solarius" }],
  banners: [{ id: "core:banner/blue", nameKey: "core/banner/blue", index: 0, colour: "#1f5fbf" }],
  playerBanners: 5,
};

const noop = () => undefined;
const handlers = { onSpell: noop, onRace: noop, onBanner: noop, onConfirm: noop, onBack: noop };

describe("starting spells, race and banner screen (T-105a1)", () => {
  it("lists the realm's spells, race and banner from content", () => {
    const html = renderToStaticMarkup(
      <SetupChoicesView lists={lists} books={{ "r/life": 2 }} flags={new Set()} choice={{ spells: {}, race: "", banner: "" }} {...handlers} />,
    );
    expect(html).toContain("Bless");
    expect(html).toContain("Clansfolk");
    expect(html).toContain("Blue");
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Next<\/button>/);
  });

  it("enables Next once spells, race and banner are chosen", () => {
    const html = renderToStaticMarkup(
      <SetupChoicesView
        lists={lists}
        books={{ "r/life": 2 }}
        flags={new Set()}
        choice={{ spells: { "r/life": ["s/bless"] }, race: "race/clansfolk", banner: "core:banner/blue" }}
        {...handlers}
      />,
    );
    expect(html).not.toMatch(/<button[^>]*disabled[^>]*>Next<\/button>/);
    expect(html).toContain('class="step-header"');
    expect(html).toContain('class="setup-actions"');
    expect(html.indexOf(">Back</button>")).toBeLessThan(html.indexOf(">Next</button>"));
  });

  it("names the seat and disables the race and banner an earlier seat took (T-861)", () => {
    const html = renderToStaticMarkup(
      <SetupChoicesView
        lists={lists}
        books={{ "r/life": 2 }}
        flags={new Set()}
        choice={{ spells: {}, race: "", banner: "" }}
        seat={{ number: 2, of: 2 }}
        taken={{ banners: ["core:banner/blue"], races: ["race/clansfolk"] }}
        {...handlers}
      />,
    );
    expect(html).toContain("Seat 2 of 2");
    // T-876: races and banners are segmented controls; a taken option is a disabled radio button.
    expect(html.match(/<button[^>]*role="radio"[^>]*disabled[^>]*>/g)).toHaveLength(2);
  });

  it("renders rarity headers with spellsLeft counters, hides 0-pick rarities, shows spell preview, banner swatches, and inline disabled reasons (T-906)", () => {
    const html = renderToStaticMarkup(
      <SetupChoicesView lists={lists} books={{ "r/life": 2 }} flags={new Set()} choice={{ spells: {}, race: "", banner: "" }} {...handlers} />,
    );
    expect(html).toContain('data-rarity="common"');
    expect(html).toContain(english.t("ui/setup/rarity/common"));
    expect(html).toContain(english.t("ui/setup/rarity-left", { count: 1 }));
    // 0-pick uncommon spell is not rendered to clutter the pickable list.
    expect(html).not.toContain('data-rarity="uncommon"');
    expect(html).not.toContain("Heroism");
    // Spell preview & icon dot
    expect(html).toContain('class="spell-pick-meta"');
    expect(html).toContain("8 combat");
    // Banner true swatch & crest SVG
    expect(html).toContain('class="banner-swatch"');
    expect(html).toContain("#1f5fbf");
    expect(html).toContain('class="banner-crest-svg"');
    // Inline missing requirements next to disabled Next
    expect(html).toContain(english.t("ui/setup/need-realm-spells", { count: 1, realm: "Life", rarity: "Common" }));
    expect(html).toContain(english.t("ui/setup/need-race"));
    expect(html).toContain(english.t("ui/setup/need-banner"));

    // Once picked, rarity counter updates to all picked and locked state shows cleanly.
    const pickedHtml = renderToStaticMarkup(
      <SetupChoicesView
        lists={lists}
        books={{ "r/life": 2 }}
        flags={new Set()}
        choice={{ spells: { "r/life": ["s/bless"] }, race: "race/clansfolk", banner: "core:banner/blue" }}
        {...handlers}
      />,
    );
    expect(pickedHtml).toContain(english.t("ui/setup/rarity-done", { total: 1 }));
    expect(pickedHtml).toContain('data-selected="true"');
    expect(pickedHtml).not.toContain('class="action-hint"');
  });
});
