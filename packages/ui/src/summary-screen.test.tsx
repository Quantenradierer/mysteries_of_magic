import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { english } from "i18n";
import type { SummaryRow } from "./guided-setup";
import { SummaryView } from "./summary-screen";

const noop = (): void => undefined;

describe("summary step (T-877, T-904)", () => {
  const rows: SummaryRow[] = [
    { key: "ui/new-game/summary/difficulty", value: "Normal", edit: "world" },
    { key: "ui/new-game/summary/wizard", value: "Aldric", edit: "wizard" },
    { key: "ui/new-game/summary/race", value: "Human", edit: "spells" },
    { key: "ui/new-game/summary/banner", value: "Blue", edit: "spells" },
  ];
  const html = renderToStaticMarkup(
    <SummaryView
      rows={rows}
      details={{ portraitIndex: 2, books: "10 Sorcery", wizardTraits: "Loremaster", spellCount: 3, bannerColour: "#1f5fbf" }}
      onEdit={noop}
      onStart={noop}
      onBack={noop}
    />,
  );

  it("renders 3 grouped cards with 1 Edit button each and details", () => {
    for (const r of rows) {
      expect(html).toContain(english.t(r.key));
      expect(html).toContain(r.value);
    }
    expect(html.match(/class="summary-card"/g)).toHaveLength(3);
    expect(html).toContain(english.t("ui/new-game/summary/group/world"));
    expect(html).toContain(english.t("ui/new-game/summary/group/wizard"));
    expect(html).toContain(english.t("ui/new-game/summary/group/setup"));
    expect(html.match(/class="summary-edit-btn"/g)).toHaveLength(3);
    expect(html).toContain("10 Sorcery");
    expect(html).toContain("Loremaster");
    expect(html).toContain(english.t("ui/new-game/summary/spells-count", { count: 3 }));
    expect(html).toContain('class="summary-swatch"');
    expect(html).toContain('class="setup-actions"');
    expect(html.indexOf(">" + english.t("ui/new-game/step/back") + "</button>")).toBeLessThan(html.indexOf(">" + english.t("ui/new-game/summary/start") + "</button>"));
  });
});
