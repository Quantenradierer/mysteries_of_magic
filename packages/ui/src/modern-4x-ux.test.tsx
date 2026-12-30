// @vitest-environment happy-dom
import { renderToStaticMarkup } from "react-dom/server";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CitiesOverviewView, Piece } from "client-sdk";
import { english } from "i18n";
import { CitiesScreenView } from "./cities-screen";
import { ScreenView, ToastRegion, TopScreen } from "./main-screen";
import { UnitCard } from "./unit-cards";

function piece(id: number, extra: Partial<Piece & { moves?: number; hp?: number; maxHp?: number }> = {}): Piece {
  return { id, plane: 0, x: 2, y: 3, mine: true, owner: 0, record: "spearmen", ...extra } as Piece;
}

describe("Modern 4X UX upgrades", () => {
  const roots: Array<{ unmount(): void }> = [];
  afterEach(() => {
    while (roots.length > 0) roots.pop()?.unmount();
    document.body.innerHTML = "";
  });

  it("shows how many of the stack act and how long the path is", () => {
    const u1 = piece(1, { moves: 2 });
    const u2 = piece(2, { moves: 2 });
    const html = renderToStaticMarkup(
      <ScreenView
        unit={u1}
        stack={[u1, u2]}
        active={[1]}
        path={[
          { plane: 0, x: 2, y: 3 },
          { plane: 0, x: 3, y: 3 },
          { plane: 0, x: 4, y: 3 },
        ]}
        onOrder={() => {}}
        onContext={() => {}}
        onEndTurn={() => {}}
        onTop={() => {}}
        onSlot={() => {}}
        onMinimap={() => {}}
        onRebind={() => {}}
        onResetKeys={() => {}}
        onKeysToggle={() => {}}
        onNameOk={() => {}}
        onNameCancel={() => {}}
      />,
    );
    expect(html).toContain(english.t("ui/stack/path-steps", { count: 2 }));
  });

  it("names the shortcuts of Spells, Magic and the plane switch", () => {
    const html = renderToStaticMarkup(
      <ScreenView
        open={TopScreen.Game}
        minimap={{ width: 1, height: 1, tiles: [] } as never}
        plane={0}
        otherPlane
        onOrder={() => {}}
        onContext={() => {}}
        onEndTurn={() => {}}
        onTop={() => {}}
        onSlot={() => {}}
        onMinimap={() => {}}
        onRebind={() => {}}
        onResetKeys={() => {}}
        onKeysToggle={() => {}}
        onNameOk={() => {}}
        onNameCancel={() => {}}
      />,
    );
    expect(html).toContain('aria-keyshortcuts="k"');
    expect(html).toContain('aria-keyshortcuts="m"');
    expect(html).toContain('aria-keyshortcuts="p"');
  });

  it("marks exhausted and damaged unit cards with semantic attributes", () => {
    const html = renderToStaticMarkup(
      <UnitCard unit={{ id: 5, x: 1, y: 1, hp: 3, maxHp: 6, moves: 0 }} active={false} onToggle={() => {}} />,
    );
    expect(html).toContain('data-exhausted="true"');
    expect(html).toContain('data-damaged="true"');
  });

  it("tells notices and refusals apart by role and mark", () => {
    const toastHtml = renderToStaticMarkup(
      <ToastRegion
        toasts={[
          { id: 1, text: "Saved", rejected: false },
          { id: 2, text: "Not enough gold", rejected: true },
        ]}
        onDismiss={() => {}}
      />,
    );
    expect(toastHtml).toContain('role="status"');
    expect(toastHtml).toContain('role="alert"');
    expect(toastHtml).toContain("✓");
    expect(toastHtml).toContain("⚠");
  });

  it("has a Locate button in CitiesScreenView", () => {
    const onOpen = vi.fn();
    const onLocate = vi.fn();
    const overview: CitiesOverviewView = {
      cities: [
        {
          id: 10,
          name: "Solis",
          plane: 0,
          x: 4,
          y: 5,
          mine: true,
          owner: 0,
          race: "human",
          outpost: false,
          population: 5,
          food: 4,
          production: 6,
          gold: 5,
          build: "building/barracks",
          turns: 3,
        },
      ],
    };
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    roots.push(root);
    act(() => {
      root.render(<CitiesScreenView view={overview} onOpen={onOpen} onLocate={onLocate} />);
    });
    host.querySelector<HTMLButtonElement>(".cities-locate-btn")?.click();
    expect(onLocate).toHaveBeenCalledWith(10);
    expect(onOpen).not.toHaveBeenCalled();
  });
});
