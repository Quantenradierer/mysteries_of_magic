// T-945: Save timestamp formatting, parchment Wizard Builder (single Picks left), Summary portrait container, and Surveyor topbar sync.
import { renderToStaticMarkup } from "react-dom/server";
import { plainMarkup } from "./plain-markup.test.util";
import { describe, expect, it } from "vitest";
import { english } from "i18n";
import { GameMenuView, GamePage, formatSaveTimestamp } from "./game-menu";
import { MainMenuView, MenuPage } from "./main-menu";
import { ScreenView, TopScreen } from "./main-screen";
import { SummaryView } from "./summary-screen";
import { emptyCustom, type WizardLists } from "./wizard-creation";
import { WizardScreenView } from "./wizard-screen";
import { WIZARD_THEME } from "./wizard-theme";

const lists: WizardLists = {
  presets: [{ id: "p/lumina", nameKey: "core/wizard-preset/lumina", portrait: "wizard/lumina/portrait", books: { "r/life": 10 }, wizardTraits: [] }],
  realms: [{ id: "r/life", nameKey: "core/realm/life", exclusiveWith: ["r/death"] }],
  wizardTraits: [{ id: "t/alchemy", nameKey: "core/wizard-trait/alchemy", picks: 1 }],
  rules: { picks: 11, maxWizardTraits: 6, maxNameLength: 10, portraitCount: 14, customMinIndex: 1, baseSkill: 5, skillPerBook: 2, maxBooks: 10 },
  ranks: [{ books: 1, counts: [3, 1, 0, 0] }],
};
const noop = () => undefined;

describe("T-945: Lobby, Wizard Builder, timestamps, Summary & Surveyor", () => {
  it("formats save slot timestamps instead of displaying raw T...Z ISO strings", () => {
    const iso = "2026-12-17T23:17:07.693Z";
    const formatted = formatSaveTimestamp(iso);
    expect(formatted).not.toContain("T");
    expect(formatted).not.toContain("Z");
    expect(formatSaveTimestamp("not-a-date")).toBe("not-a-date");

    const saves = [{ slot: 1, title: "Solarius Run", turn: 3, savedAt: iso, size: 120 }];
    const gameMenuHtml = renderToStaticMarkup(
      <GameMenuView page={GamePage.Load} saves={saves} onPage={noop} onSlot={noop} onContinue={noop} />,
    );
    expect(gameMenuHtml).toContain(formatted);
    expect(gameMenuHtml).not.toContain(iso);

    const mainMenuHtml = renderToStaticMarkup(
      <MainMenuView page={MenuPage.Load} saves={saves} onItem={noop} onSlot={noop} onBack={noop} />,
    );
    expect(mainMenuHtml).toContain(formatted);
    expect(mainMenuHtml).not.toContain(iso);
  });

  it("uses the slate Wizard Builder colors, single Picks left in sticky bar, and aligned Summary portrait body", () => {
    expect(WIZARD_THEME.bg).toBe("#211c27");
    const customHtml = renderToStaticMarkup(
      <WizardScreenView
        lists={lists}
        customAllowed={true}
        custom={emptyCustom()}
        onPreset={noop}
        onName={noop}
        onStartCustom={noop}
        onCustomChange={noop}
        onConfirmPreset={noop}
        onConfirmCustom={noop}
        onBack={noop}
      />,
    );
    expect(customHtml.match(/Picks left:/g)).toHaveLength(1);
    expect(customHtml).toContain('class="sticky-picks"');
    expect(customHtml).not.toContain("#241b14");
    expect(customHtml).not.toContain("#241a10");

    const premadeHtml = renderToStaticMarkup(
      <WizardScreenView
        lists={lists}
        customAllowed={true}
        onPreset={noop}
        onName={noop}
        onStartCustom={noop}
        onCustomChange={noop}
        onConfirmPreset={noop}
        onConfirmCustom={noop}
        onBack={noop}
      />,
    );
    expect(premadeHtml).toContain("Select a wizard to inspect its books and wizardTraits.");
    expect(premadeHtml).toContain('class="setup-actions" data-premade="true"');

    const summaryHtml = renderToStaticMarkup(
      <SummaryView
        rows={[{ key: "ui/new-game/summary/wizard", value: "Lumina", edit: "wizard" }]}
        details={{ presetId: "core:wizard/lumina", portraitIndex: 0 }}
        onEdit={noop}
        onStart={noop}
        onBack={noop}
      />,
    );
    expect(summaryHtml).toContain('class="summary-wizard-body"');
  });
});
