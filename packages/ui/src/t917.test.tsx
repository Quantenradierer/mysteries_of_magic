// @vitest-environment happy-dom
// T-917: Lobby single Server bar + status pill, header Back button, honest CreateForm seat rows & stepper,
// collapsed offline create drawer, and Panel-framed OnlineBannerView / DefenderChoiceView with wizard names.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { english } from "i18n";
import { LobbyView, type LobbyHandlers, type LobbyState } from "./lobby-screen";
import { DefenderChoiceView, OnlineBannerView } from "./online-status";
import { forgetWizardNames, rememberWizardName } from "./wizard-names";

afterEach(() => {
  forgetWizardNames();
});

const handlers: LobbyHandlers = {
  onSaveName: () => {},
  onRetry: () => {},
  onRefresh: () => {},
  onCreate: () => {},
  onClaim: () => {},
  onCopyInvite: () => {},
  onManualJoin: () => {},
  onBack: () => {},
};

const baseState = (over: Partial<LobbyState> = {}): LobbyState => ({
  name: "Lumina",
  serverStatus: "reachable",
  rows: [],
  waiting: null,
  invites: null,
  message: null,
  ...over,
});

describe("T-917 LobbyView markup and honest seat controls", () => {
  it("renders a header Back button, Connected status pill with no server input, and no dead seat name/colour inputs", () => {
    const html = renderToStaticMarkup(<LobbyView state={baseState()} handlers={handlers} />);
    expect(html).toContain('id="lobby-back"');
    expect(html).not.toContain('id="lobby-server"');
    expect(html).toContain(english.t("ui/lobby/server/pill-reachable"));
    expect(html).toContain('id="lobby-wizards-dec"');
    expect(html).toContain('id="lobby-wizards-inc"');
    expect(html).not.toContain("lobby_seat_name_");
    expect(html).not.toContain("data-colour");
    expect(html).not.toContain("<ol>");
    expect(html).toContain('<ul class="lobby-seats-list">');
    expect(html).toContain("Seat 1");
  });

  it("collapses and dims the Create drawer when server is unreachable and shows Offline pill", () => {
    const html = renderToStaticMarkup(<LobbyView state={baseState({ serverStatus: "unreachable" })} handlers={handlers} />);
    expect(html).toContain(english.t("ui/lobby/server/pill-unreachable"));
    expect(html).toContain('id="lobby-create-drawer" class="lobby-create-offline"');
    expect(html).not.toContain('id="lobby-create-drawer" open=""');
  });
});

describe("T-917 OnlineBannerView & DefenderChoiceView Panel framing and wizard names", () => {
  it("frames OnlineBannerView and DefenderChoiceView in shared Panel chrome and resolves wizard names", () => {
    rememberWizardName(11, "Pyreus");
    const bannerHtml = renderToStaticMarkup(
      <OnlineBannerView
        connection="reconnecting"
        seats={[{ seat: 0, state: "grace", graceSecs: 30, wizard: 11 }]}
      />,
    );
    expect(bannerHtml).toContain('data-panel=""');
    expect(bannerHtml).toContain(english.t("ui/online/banner/title"));
    expect(bannerHtml).toContain("Pyreus (Seat 1) disconnected (grace: 30 s left)");

    const defenderHtml = renderToStaticMarkup(
      <DefenderChoiceView
        battle={5}
        defender={0}
        defenderWizard={11}
        isDefender={false}
        secondsLeft={15}
        onTactical={() => {}}
        onQuick={() => {}}
      />,
    );
    expect(defenderHtml).toContain('data-panel=""');
    expect(defenderHtml).toContain('data-battle="5"');
    expect(defenderHtml).toContain("Pyreus (Seat 1) is choosing Tactical or Quick battle (15 s left)");
  });
});
