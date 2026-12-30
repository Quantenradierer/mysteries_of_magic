// Multiplayer connection/AI-takeover banner and 20 s defender battle-policy dialog (T-831a).
import { isValidElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { english } from "i18n";
import { DefenderChoiceView, OnlineBannerView } from "./online-status";

function findButton(node: unknown, id: string): (() => void) | undefined {
  if (!node || typeof node !== "object") return undefined;
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findButton(child, id);
      if (hit) return hit;
    }
    return undefined;
  }
  if (!isValidElement(node)) return undefined;
  const el = node as ReactElement<{ id?: string; onClick?: () => void; children?: unknown }>;
  if (el.props.id === id) return el.props.onClick;
  return findButton(el.props.children, id);
}

describe("OnlineBannerView (T-831a)", () => {
  it("renders nothing while connected with no seat notices", () => {
    expect(renderToStaticMarkup(<OnlineBannerView connection="connected" seats={[]} />)).toBe("");
  });

  it("renders reconnecting, disconnected, and per-seat grace/AI-takeover/reclaim messages", () => {
    const html = renderToStaticMarkup(
      <OnlineBannerView
        connection="reconnecting"
        seats={[
          { seat: 1, state: "grace", graceSecs: 45 },
          { seat: 2, state: "ai_taken_over", graceSecs: null },
          { seat: 3, state: "reclaimed", graceSecs: null },
        ]}
      />,
    );
    expect(html).toContain('id="online-status-banner"');
    expect(html).toContain(english.t("ui/online/banner/reconnecting"));
    expect(html).toContain(english.t("ui/online/seat/grace", { seat: 2, seconds: 45 }));
    expect(html).toContain(english.t("ui/online/seat/ai-taken-over", { seat: 3 }));
    expect(html).toContain(english.t("ui/online/seat/reclaimed", { seat: 4 }));

    const disconnected = renderToStaticMarkup(<OnlineBannerView connection="disconnected" seats={[]} />);
    expect(disconnected).toContain(english.t("ui/online/banner/disconnected"));
  });
});

describe("DefenderChoiceView (T-831a)", () => {
  it("shows Tactical and Quick buttons with countdown for the defender and invokes handlers", () => {
    const onTactical = vi.fn();
    const onQuick = vi.fn();
    const tree = DefenderChoiceView({
      battle: 7,
      defender: 1,
      isDefender: true,
      secondsLeft: 20,
      onTactical,
      onQuick,
    });
    const html = renderToStaticMarkup(tree);
    expect(html).toContain('id="defender-choice-dialog"');
    expect(html).toContain(english.t("ui/online/defender/prompt", { battle: 7, seconds: 20 }));
    expect(html).toContain(english.t("ui/online/defender/tactical"));
    expect(html).toContain(english.t("ui/online/defender/quick"));

    findButton(tree, "defender-choice-tactical")?.();
    findButton(tree, "defender-choice-quick")?.();
    expect(onTactical).toHaveBeenCalledTimes(1);
    expect(onQuick).toHaveBeenCalledTimes(1);
  });

  it("shows a waiting notice without action buttons for the non-defender", () => {
    const html = renderToStaticMarkup(
      <DefenderChoiceView
        battle={7}
        defender={1}
        isDefender={false}
        secondsLeft={18}
        onTactical={() => {}}
        onQuick={() => {}}
      />,
    );
    expect(html).toContain(english.t("ui/online/defender/waiting", { seat: 2, seconds: 18 }));
    expect(html).not.toContain('id="defender-choice-tactical"');
    expect(html).not.toContain('id="defender-choice-quick"');
  });
});
