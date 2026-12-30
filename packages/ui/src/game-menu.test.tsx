import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SaveEntry } from "client-sdk";
import { english } from "i18n";
import { GameMenuView, GamePage, continueAvailable, formatSaveTimestamp, loadAvailable, type GameMenuState } from "./game-menu";

const entry = (slot: number): SaveEntry => ({
  slot,
  title: "Game in progress",
  turn: 4,
  savedAt: "2026-12-05T10:00:00Z",
  size: 100,
});

const row = (slot: number) =>
  english.t("ui/game/slot-row", { slot, title: "Game in progress", turn: 4, savedAt: "2026-12-05T10:00:00Z" });

const noop = () => undefined;
const view = (state: Partial<GameMenuState>) =>
  renderToStaticMarkup(
    <GameMenuView page={GamePage.Menu} saves={[]} onPage={noop} onSlot={noop} onContinue={noop} {...state} />,
  );

describe("Game menu visibility (SYS-04)", () => {
  it("hides Continue and Load Game when no save exists", () => {
    expect(continueAvailable([])).toBe(false);
    expect(loadAvailable([])).toBe(false);
    const html = view({ saves: [] });
    expect(html).not.toContain(english.t("ui/game/continue"));
    expect(html).not.toContain(english.t("ui/game/load-game"));
    expect(html).toContain(english.t("ui/game/save-game"));
  });

  it("shows Load Game for a named save but not Continue", () => {
    const saves = [entry(3)];
    expect(loadAvailable(saves)).toBe(true);
    expect(continueAvailable(saves)).toBe(false);
    const html = view({ saves });
    expect(html).toContain(english.t("ui/game/load-game"));
    expect(html).not.toContain(english.t("ui/game/continue"));
  });

  it("shows Continue when the Continue save (slot 9) exists", () => {
    const saves = [entry(9)];
    expect(continueAvailable(saves)).toBe(true);
    expect(loadAvailable(saves)).toBe(false);
    expect(view({ saves })).toContain(english.t("ui/game/continue"));
  });
});

describe("Save and load pages", () => {
  it("the save page lists the eight named slots as cards, marking filled ones", () => {
    const html = view({ page: GamePage.Save, saves: [entry(3)] });
    for (let slot = 1; slot <= 8; slot++) {
      expect(html).toContain(`data-slot="${slot}"`);
      expect(html).toContain(english.t("ui/game/slot-number", { slot }));
    }
    expect(html).toContain("Game in progress");
    expect(html).toContain(english.t("ui/game/slot-empty-title"));
    expect(html).toContain('data-panel-size="m"');
  });

  it("the load page lists only filled named slots with formatted timestamps", () => {
    const html = view({ page: GamePage.Load, saves: [entry(3), entry(9)] });
    expect(html).toContain('data-slot="3"');
    expect(html).toContain("Game in progress");
    expect(html).toContain(formatSaveTimestamp("2026-12-05T10:00:00Z"));
    expect(html).not.toContain("2026-12-05T10:00:00Z");
    expect(html).not.toContain(english.t("ui/game/slot-empty-title"));
    expect(html).not.toContain("Slot 9");
  });
});

describe("Resign (T-848)", () => {
  it("offers Resign only when the page handles it", () => {
    const html = (extra: object) =>
      renderToStaticMarkup(
        <GameMenuView page={GamePage.Menu} saves={[]} onPage={noop} onSlot={noop} onContinue={noop} {...extra} />,
      );
    expect(html({})).not.toContain(english.t("ui/game/resign"));
    expect(html({ onResign: noop })).toContain(english.t("ui/game/resign"));
  });
});

describe("shared panel frame (T-873a)", () => {
  it("renders open menu pages in the small modal Panel with header close and sticky footer", () => {
    const menuHtml = view({ page: GamePage.Menu });
    expect(menuHtml).toContain('data-panel=""');
    expect(menuHtml).toContain('data-panel-size="s"');
    expect(menuHtml).toContain('aria-modal="true"');
    expect(menuHtml).toContain("panel-skin-game-menu-panel");
    expect(menuHtml).toContain('class="panel-close"');
    expect(menuHtml).toContain('class="panel-body"');
    expect(menuHtml).toContain(`class="panel-footer"><button type="button">${english.t("ui/button/ok")}</button>`);

    const saveHtml = view({ page: GamePage.Save });
    expect(saveHtml).toContain(`class="panel-footer"><button type="button">${english.t("ui/game/back")}</button>`);
    expect(saveHtml).toContain('data-panel-size="m"');
    expect(view({ page: GamePage.Closed })).toBe("");
  });
});

describe("Report Bug", () => {
  it("offers Report Bug only when the page handles it and renders the report form", () => {
    expect(view({ page: GamePage.Menu })).not.toContain(english.t("ui/game/report-bug"));
    const menuHtml = renderToStaticMarkup(
      <GameMenuView
        page={GamePage.Menu}
        saves={[]}
        onPage={noop}
        onSlot={noop}
        onContinue={noop}
        onReportBug={noop}
      />,
    );
    expect(menuHtml).toContain(english.t("ui/game/report-bug"));

    const reportHtml = renderToStaticMarkup(
      <GameMenuView
        page={GamePage.ReportBug}
        saves={[]}
        onPage={noop}
        onSlot={noop}
        onContinue={noop}
        onReportBug={noop}
      />,
    );
    expect(reportHtml).toContain(english.t("ui/game/report-bug-heading"));
    expect(reportHtml).toContain(english.t("ui/game/report-bug-prompt"));
    expect(reportHtml).toContain("<textarea");
    expect(reportHtml).toContain(english.t("ui/game/report-bug-submit"));

    const directHtml = renderToStaticMarkup(
      <GameMenuView
        page={GamePage.ReportBug}
        reportDirect={true}
        saves={[]}
        onPage={noop}
        onSlot={noop}
        onContinue={noop}
        onReportBug={noop}
      />,
    );
    expect(directHtml).toContain(english.t("ui/cast/cancel"));
  });
});
