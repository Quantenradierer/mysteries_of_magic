// The turn status as markup (T-049a): the turn, the countdown, each seat's ready indicator and the
// Ready button, which is live only for a seat that acts and has not ended its turn.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { english } from "i18n";
import { TurnStatusView } from "./turn-status";

const base = {
  turn: 2,
  seats: [
    { seat: 0, ready: true },
    { seat: 1, ready: false },
  ],
  secondsLeft: 42,
  canReady: true,
};

describe("the turn status", () => {
  it("shows the turn, the countdown and each seat's ready state", () => {
    const html = renderToStaticMarkup(<TurnStatusView {...base} />);
    expect(html).toContain(english.t("ui/turn/heading", { turn: 2 }));
    expect(html).toContain(english.t("ui/turn/timer", { seconds: 42 }));
    expect(html).toContain('data-ready="true"');
    expect(html).toContain('data-ready="false"');
    expect(html).toContain(english.t("ui/turn/ready"));
    expect(html).toContain(english.t("ui/turn/waiting"));
  });

  it("has no countdown until the timer is known", () => {
    const html = renderToStaticMarkup(<TurnStatusView {...base} secondsLeft={null} />);
    expect(html).toContain(english.t("ui/turn/timer-unknown"));
  });

  it("enables Ready only for a seat that still has to end its turn", () => {
    const live = renderToStaticMarkup(<TurnStatusView {...base} />);
    expect(live).not.toContain("disabled");
    const done = renderToStaticMarkup(<TurnStatusView {...base} canReady={false} />);
    expect(done).toContain("disabled");
  });
});
