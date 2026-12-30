// @vitest-environment happy-dom
// The main screen's markup for the slice (UI-01 subset, T-044). Clicks run in the browser test.
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { plainMarkup } from "./plain-markup.test.util";
import { describe, expect, it, vi } from "vitest";
import { english, setLocale } from "i18n";
import type { Piece, SessionReply } from "client-sdk";
import { mountScreen, ScreenView, TopScreen, type Selection } from "./main-screen";
import { buildKeymap } from "./keymap";

const unit = { id: 7, x: 3, y: 0, mine: true, plane: 0 };
const path = [
  { plane: 0, x: 3, y: 0 },
  { plane: 0, x: 4, y: 0 },
];
const withKey = (label: string, key: string): string => english.t("ui/button/with-key", { label: english.t(label), key });
const escape = (text: string): string => text.replace(/[[\]\\^$.*+?()|{}]/g, "\\$&");
const render = (props: Partial<Parameters<typeof ScreenView>[0]> = {}): string =>
  plainMarkup(renderToStaticMarkup(<ScreenView onOrder={() => {}} onContext={() => {}} onRebind={() => {}} onResetKeys={() => {}} onKeysToggle={() => {}} onEndTurn={() => {}} onTop={() => {}} onNameOk={() => {}} onNameCancel={() => {}} onSlot={() => {}} onMinimap={() => {}} {...props} />));

describe("main screen", () => {
  it("shows neither a stack nor a single order while nothing is selected (UX-01, UX-06)", () => {
    const html = render();
    expect(html).not.toContain("stack-box");
    expect(html).not.toContain('class="order-buttons"');
    for (const label of ["ui/button/done", "ui/button/wait", "ui/button/patrol", "ui/button/sentry", "ui/button/go-to"]) {
      expect(html).not.toContain(english.t(label));
    }
    expect(html).not.toMatch(/<button[^>]*disabled/);
  });

  it("names the selected unit with its moves, and offers Go to only once there is a path to confirm (UX-06)", () => {
    const html = render({ unit: { ...unit, name: "Settlers", moves: 2 } as Piece });
    expect(html).toContain("Settlers");
    expect(html).toContain(english.t("ui/stack/moves", { moves: 2 }));
    expect(html).not.toContain(english.t("ui/unit/position", { x: 3, y: 0 }));
    expect(html).toContain(`>${withKey("ui/button/sentry", "Y")}</button>`);
    expect(html).not.toContain('data-order="GoTo"');
    const go = render({ unit, path });
    expect(go).toContain(`>${withKey("ui/button/go-to", "G")}</button>`);
    expect(go).not.toMatch(/data-order="GoTo"[^>]*disabled/);
  });

  it("gives every order button its hotkey, with Wait leading (T-883, UX-06)", () => {
    const html = render({ unit, path });
    for (const [label, key] of [
      ["ui/button/go-to", "G"],
      ["ui/button/wait", "Z"],
      ["ui/button/sentry", "Y"],
      ["ui/button/explore", "X"],
    ] as const) {
      expect(html).toContain(`>${withKey(label, key)}</button>`);
    }
    expect(html.match(/data-order="\w+"/g)?.[0]).toBe('data-order="Wait"');
  });

  it("shows one card per unit with unit sprite, separated name/moves, HP bar, status, and direct info button (T-883, T-907)", () => {
    const stack = [
      { ...unit, id: 326, record: "core:unit/settlers", name: "Settlers", level: 2, hp: 10, maxHp: 20, moves: 3 },
      { ...unit, id: 327, name: "Archers", level: 1, hp: 5, maxHp: 5, moves: 0, order: { t: "Sentry" } },
    ];
    const html = render({ unit: stack[0], stack });
    const cards = html.match(/<button[^>]*class="unit-card[^"]*"/g) ?? [];
    expect(cards).toHaveLength(2);
    expect(html).toContain('class="unit-card-sprite"');
    expect(html).not.toContain('class="wizard-portrait"');
    expect(html).toContain('class="info-icon unit-card-info"');
    expect(html).toContain("Settlers");
    expect(html).toContain("Archers");
    // Only the wounded unit has a bar (B-10).
    expect(html).toContain(english.t("ui/numbers/health-label", { hp: 10, max: 20 }));
    expect(html.match(/class="unit-card-hp"/g)).toHaveLength(1);
    expect(html).toContain(english.t("ui/stack/moves", { moves: 3 }));
    expect(html).toContain(english.t("ui/stack/moves", { moves: 0 }));
    // The HP bar's fill is the health fraction, and the sentry unit carries its status icon.
    expect(html).toContain('style="width:50%"');
    expect(html).toContain(`aria-label="${english.t("ui/stack/status/sentry")}"`);
    // A card is a toggle button for the moving group.
    expect(html).toMatch(/class="unit-card[^"]*"[^>]*aria-pressed="true"/);
  });

  it("keeps the orders above the list of units, so nine units cannot push them away (UX-06)", () => {
    const stack = Array.from({ length: 9 }, (_, i) => ({ ...unit, id: 100 + i }));
    const html = render({ unit: stack[0], stack });
    expect(html.indexOf('class="order-buttons"')).toBeGreaterThan(0);
    expect(html.indexOf('class="order-buttons"')).toBeLessThan(html.indexOf('class="stack-slots"'));
    expect(html).not.toContain('class="stack-head"');
    expect(html).not.toContain(english.t("ui/stack/units", { count: 9 }));
  });

  it("counts the unread news on the bell, which stays compact with none", () => {
    expect(render({ unread: 0 })).not.toContain('class="bell-badge"');
    expect(render({ unread: 3 })).toContain('<span class="bell-badge">3</span>');
  });

  it("never names a unit by its number (B-21)", () => {
    const html = render({ unit, stack: [unit] });
    expect(html).toMatch(new RegExp(`class="unit-card-name">${english.t("ui/unit/unknown")}<`));
  });

  it("always offers Next turn", () => {
    expect(render()).toContain(`>${english.t("ui/button/next-turn")}</button>`);
  });

  it("orders the top bar as the realm's screens, then News and Game, and marks the open one (UX-03, UX-07)", () => {
    const html = render({ open: TopScreen.Cities });
    const bar = html.slice(html.indexOf('class="topbar"'), html.indexOf("</nav>"));
    const at = ["ui/top/cities", "ui/top/armies", "ui/top/spells", "ui/top/magic", "ui/top/wizards", "ui/news/title", "ui/top/game"].map((label) => bar.indexOf(`>${english.t(label)}</button>`));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(bar.match(/<button/g)).toHaveLength(7);
    expect(html).toMatch(new RegExp(`aria-pressed="true"[^>]*>${english.t("ui/top/cities")}</button>`));
  });

  it("does not render large map or surveyor buttons beside the minimap ()", () => {
    const html = render({ minimap: { width: 2, height: 1, tiles: [0xff0000, null] } });
    expect(html).not.toContain(`>${english.t("ui/map/large")}</button>`);
    expect(html).not.toContain(`>${english.t("ui/map/surveyor")}</button>`);
    expect(html).not.toContain('class="map-tools"');

    const withPlane = render({ minimap: { width: 2, height: 1, tiles: [0xff0000, null] }, plane: 0, planes: 2, otherPlane: true });
    const tools = withPlane.slice(withPlane.indexOf('class="map-tools"'));
    expect(tools).toContain('id="plane-switch"');
    expect(tools).not.toContain(`>${english.t("ui/map/large")}</button>`);
    expect(tools).not.toContain(`>${english.t("ui/map/surveyor")}</button>`);
  });

  it("draws the minimap as a labelled canvas only once the page has one", () => {
    expect(render()).not.toContain("<canvas");
    const minimap = { width: 2, height: 1, tiles: [0xff0000, null] };
    expect(render({ minimap })).toContain(`aria-label="${english.t("ui/minimap/label")}"`);
  });

  it("makes each total a button that says what it holds and what a turn changes, and warns of a loss (AT-UI-01, UX-20)", () => {
    const html = render({ power: 11, totals: { gold: 120, goldChange: 15, mana: 40, manaChange: -2, food: 6 } });
    for (const label of [
      english.t("ui/totals/gold", { amount: 120, change: "+15" }),
      english.t("ui/totals/mana", { amount: 40, change: "-2" }),
      english.t("ui/totals/food", { amount: 0, change: "+6" }),
      english.t("ui/totals/power", { amount: 11, change: "+0" }),
    ]) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    expect(html).toMatch(/id="totals-mana" data-negative="true"/);
    expect(html).toMatch(/id="totals-gold" data-negative="false"/);
    expect(render()).toContain(english.t("ui/totals/none"));
  });

  it("offers Build [B] for settlers and Meld for a melding spirit, and nothing for other units (AT-UI-06)", () => {
    const build = render({ unit, actions: [{ t: "Build" }] });
    expect(build).toContain(`>${withKey("ui/button/build", "B")}</button>`);
    expect(build).not.toContain(english.t("ui/button/meld"));
    const meld = render({ unit, actions: [{ t: "Meld" }] });
    expect(meld).toContain(`>${withKey("ui/button/meld", "E")}</button>`);
    expect(meld).not.toContain(english.t("ui/button/build"));
    expect(render({ unit, actions: [] })).not.toMatch(/Build|Meld|Purify/);
    expect(render({ unit: undefined, actions: [{ t: "Build" }] })).not.toContain(english.t("ui/button/build"));
  });

  it("says why settlers cannot found a city here instead of hiding the order (UX-06)", () => {
    const html = render({ unit, actions: [], buildBlocker: { t: "TooClose" } as never });
    expect(html).toMatch(/data-order="Build"[^>]*aria-describedby="order-blocked"[^>]*disabled/);
    expect(html).toContain('id="order-blocked"');
    expect(render({ unit, actions: [{ t: "Build" }] })).not.toContain('id="order-blocked"');
  });

  it("offers a Switch plane order button when the stack can cross planes", () => {
    expect(render({ unit })).not.toContain('data-order="Plane"');
    const html = render({ unit, canPlane: true });
    expect(html).toContain('data-order="Plane"');
    expect(html).toContain(`>${withKey("ui/keys/action/plane", "P")}</button>`);
  });

  it("offers the plane switch only once the other plane is known, and names the plane nowhere else (UX-32)", () => {
    const minimap = { width: 2, height: 1, tiles: [0xff0000, null] };
    expect(render({ minimap, plane: 0, planes: 2 })).not.toContain("Solarius");
    const html = render({ minimap, plane: 1, planes: 2, otherPlane: true });
    expect(html).toContain('id="plane-switch"');
    expect(html.match(new RegExp(english.t("ui/plane/1"), "g"))).toHaveLength(1);
  });

  it("lists the keys with their current binding, the debug ones only in a debug game", () => {
    const keymap = buildKeymap({ wait: "x" });
    const html = render({ keysOpen: true, keymap });
    expect(html).toContain(english.t("ui/keys/current", { action: english.t("ui/keys/action/wait"), key: "X" }));
    expect(html).not.toContain(english.t("ui/keys/action/debug-gold"));
    expect(render({ keysOpen: true, debug: true })).toContain(english.t("ui/keys/action/debug-gold"));
    expect(render({ keysOpen: true, rebinding: "wait" })).toContain(english.t("ui/keys/press", { action: english.t("ui/keys/action/wait") }));
  });

  it("is a top bar and a right sidebar with the turn, the stack slots and Next turn (T-828)", () => {
    const stack = [unit, { ...unit, id: 8 }];
    const html = render({ unit, stack, turn: 12, totals: { gold: 120, goldChange: 14, mana: 85, manaChange: 9, food: 6 } });
    expect(html).toContain('class="topbar"');
    expect(html).toContain('class="sidebar"');
    expect(html.match(/<nav /g)).toHaveLength(1);
    expect(html).toContain(english.t("ui/sidebar/turn", { turn: 12 }));
    expect(html.match(/class="stack-slots"[^>]*>(.*?)<\/ul>/)?.[1]?.match(/<li>/g)).toHaveLength(2);
  });

  it("shows at most nine stack slots", () => {
    const stack = Array.from({ length: 12 }, (_, i) => ({ ...unit, id: 100 + i }));
    const html = render({ unit, stack });
    expect(html.match(/class="stack-slots"[^>]*>(.*?)<\/ul>/)?.[1]?.match(/<li>/g)).toHaveLength(9);
  });

  it("uses compact strip, bottom action bar, minimap corner toggle and unit sheet on phones (T-874)", () => {
    const minimap = { width: 10, height: 10, tiles: Array.from({ length: 100 }, () => 0x226622) };
    const idle = render({
      phoneLayout: true,
      turn: 4,
      minimap,
      totals: { gold: 50, goldChange: 5, mana: 20, manaChange: -1, food: 3 },
    });
    expect(idle).toContain('data-layout="phone"');
    expect(idle).toContain('class="topbar phone-top-strip"');
    expect(idle).toContain('class="phone-overflow-btn"');
    expect(idle).toContain('class="phone-minimap-toggle"');
    expect(idle).toContain(english.t("ui/minimap/toggle"));
    expect(idle).toContain('class="phone-action-bar"');
    expect(idle).not.toContain('id="mover-status"');
    expect(idle).not.toContain('class="sidebar"');
    expect(idle).not.toContain('class="phone-stack-sheet"');
    for (const label of ["ui/top/spells", "ui/top/armies", "ui/top/cities", "ui/top/magic", "ui/button/next-turn"]) {
      expect(idle).toContain(`>${english.t(label)}</button>`);
    }

    const activeHtml = render({
      phoneLayout: true,
      unit,
      stack: [unit, { ...unit, id: 8 }],
      minimap,
      turn: 4,
    });
    expect(activeHtml).toContain('class="phone-stack-sheet"');
    expect(activeHtml).toContain('class="phone-sheet-handle"');
    // The orders are on the sheet's closed state already; the units follow when it opens (UX-06).
    expect(activeHtml).not.toContain('class="stack-slots"');
    expect(activeHtml).toContain('class="order-buttons"');
    expect(activeHtml).toContain(english.t("ui/button/sentry"));
    expect(activeHtml).toContain(english.t("ui/button/wait"));
  });

  it("displays the current mover status on desktop and phone layouts (T-894)", () => {
    const desktop = render({ turn: 3, mover: english.t("ui/mover/seat", { seat: 1 }) });
    expect(desktop).toContain('id="mover-status"');
    expect(desktop).toContain(english.t("ui/sidebar/mover", { mover: english.t("ui/mover/seat", { seat: 1 }) }));

    const phone = render({ phoneLayout: true, turn: 3, mover: english.t("ui/mover/seat", { seat: 2 }) });
    expect(phone).toContain('id="mover-status"');
    expect(phone).toContain(english.t("ui/sidebar/mover", { mover: english.t("ui/mover/seat", { seat: 2 }) }));
  });

  it("locks gameplay controls when uiDisabled is set and shows waiting label in concurrent mode (T-895, T-896)", () => {
    const disabledHtml = render({ unit, mover: english.t("ui/mover/seat", { seat: 2 }), uiDisabled: true, turnMode: "sequential" });
    expect(disabledHtml).toContain('data-ui-disabled="true"');
    expect(disabledHtml).toMatch(/class="primary"[^>]*disabled/);

    const waitingHtml = render({
      unit,
      mover: english.t("ui/mover/waiting", { movers: english.t("ui/mover/seat", { seat: 2 }) }),
      turnMode: "concurrent",
      waitingForOthers: true,
    });
    expect(waitingHtml).not.toContain('data-ui-disabled="true"');
    expect(waitingHtml).toContain(english.t("ui/button/waiting-others"));
  });

  it("renders a single sequential primary turn-flow button: Research -> Idle city -> Next unit -> Next turn (, )", () => {
    const research = [{ kind: "research" as const, title: "Research", need: "Choose", next: "Research" }];
    const idleCity = [{ kind: "city" as const, city: 4, title: "City4", need: "Choose what to build", next: "City4" }];
    const units = [{ kind: "units" as const, title: "1 unit", need: "Can still move", next: "Next unit", units: [7] }];
    const researchHtml = render({ waiting: [...research, ...idleCity, ...units] });
    expect(researchHtml).not.toContain("next-up");
    expect(researchHtml).toMatch(/<p class="next-turn"><button[^>]*class="primary"[^>]*data-turn-step="research"[^>]*>.*Research<\/button><\/p>/);
    expect(researchHtml).not.toMatch(/<p class="next-turn"><button[^>]*disabled/);

    const cityHtml = render({ waiting: [...idleCity, ...units] });
    expect(cityHtml).toMatch(/<p class="next-turn"><button[^>]*class="primary"[^>]*data-turn-step="city"[^>]*>.*City4<\/button><\/p>/);

    const unitsHtml = render({ waiting: units });
    expect(unitsHtml).toMatch(/<p class="next-turn"><button[^>]*class="primary"[^>]*data-turn-step="units"[^>]*>.*Next unit<\/button><\/p>/);

    const turnHtml = render();
    expect(turnHtml).toMatch(/<p class="next-turn"><button[^>]*class="primary"[^>]*data-turn-step="turn"[^>]*>.*Next turn<\/button><\/p>/);

    const phoneHtml = render({ phoneLayout: true, waiting: research });
    expect(phoneHtml).toContain('data-turn-step="research"');
    expect(phoneHtml).not.toContain("next-up");
  });

  it("shows turn progress inside the Next turn button without rendering #turn-progress or '0 of 0' (T-943)", () => {
    const html = render({ turnRunning: true, turnDone: 0, turnTotal: 0 });
    expect(html).not.toContain('id="turn-progress"');
    expect(html).toContain(english.t("ui/turn/ending"));
    expect(html).not.toContain("0 of 0");

    const progressHtml = render({ turnRunning: true, turnDone: 2, turnTotal: 4 });
    expect(progressHtml).not.toContain('id="turn-progress"');
    expect(progressHtml).toContain(english.t("ui/turn/running", { done: 2, total: 4 }));

    const phoneHtml = render({ phoneLayout: true, turnRunning: true, turnDone: 0, turnTotal: 0 });
    expect(phoneHtml).not.toContain('id="turn-progress"');
    expect(phoneHtml).toContain(english.t("ui/turn/ending"));
    expect(phoneHtml).not.toContain("0 of 0");

    const idleHtml = render({ turnRunning: false });
    expect(idleHtml).not.toContain('id="turn-progress"');
    expect(idleHtml).toContain(english.t("ui/button/next-turn"));
  });

  it("marks Patrol active with aria-pressed and advances to the next unit when Patrol succeeds", async () => {
    const orderedHtml = render({ unit: { ...unit, order: { t: "Patrol" } } as NonNullable<Selection["unit"]> });
    expect(orderedHtml).toMatch(/aria-pressed="true"[^>]*>.*Patrol|Patrol.*aria-pressed="true"/s);

    const host = document.createElement("div");
    document.body.append(host);
    const sent: unknown[] = [];
    const onNextUnit = vi.fn();
    const screen = mountScreen(
      host,
      async (cmd) => {
        sent.push(cmd);
        return { t: "Ok", events: [] } as unknown as SessionReply;
      },
      { onNextUnit },
    );
    try {
      await act(async () => {
        screen.update({ unit });
      });
      const sentryBtn = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.includes("Sentry"));
      expect(sentryBtn).toBeDefined();
      await act(async () => {
        sentryBtn!.click();
        await Promise.resolve();
      });
      expect(sent).toContainEqual({ t: "UnitOrder", units: [unit.id], order: { t: "Sentry" } });
      expect(onNextUnit).toHaveBeenCalledTimes(1);
    } finally {
      screen.dispose();
      host.remove();
    }
  });

  it("re-renders mounted screen immediately when setLocale switches to German", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const screen = mountScreen(host, async () => ({ t: "Ok", events: [] }) as unknown as SessionReply);
    try {
      await act(async () => {
        screen.update({ unit });
      });
      expect(host.textContent).toContain("Next turn");
      expect(host.textContent).toContain("Sentry");

      await act(async () => {
        setLocale("de");
      });
      expect(host.textContent).toContain("Nächster Zug");
      expect(host.textContent).toContain("Wache");

      await act(async () => {
        setLocale("en");
      });
      expect(host.textContent).toContain("Next turn");
    } finally {
      setLocale("en");
      screen.dispose();
      host.remove();
    }
  });

  it("leaves Tab to the focus while a window is open, and picks the next unit with it on the bare map", async () => {
    const host = document.createElement("div");
    const overlay = document.createElement("div");
    overlay.className = "overlay-host";
    document.body.append(host, overlay);
    const onNextUnit = vi.fn();
    const screen = mountScreen(host, async () => ({ t: "Ok", events: [] }) as unknown as SessionReply, { onNextUnit });
    try {
      await act(async () => screen.update({}));
      expect(screen.press({ key: "Tab" })).toBe(true);
      expect(onNextUnit).toHaveBeenCalledTimes(1);

      await act(async () => host.querySelector<HTMLButtonElement>(`[data-top="${TopScreen.Armies}"]`)!.click());
      overlay.innerHTML = '<section data-panel role="region"><button>one</button><button>two</button></section>';
      expect(screen.press({ key: "Tab" })).toBe(true);
      expect(document.activeElement?.textContent).toBe("one");
      expect(screen.press({ key: "Tab" })).toBe(false);

      overlay.innerHTML = '<section data-panel role="dialog" aria-modal="true"><button>one</button></section>';
      expect(screen.press({ key: "Tab" })).toBe(false);
      expect(onNextUnit).toHaveBeenCalledTimes(1);
    } finally {
      screen.dispose();
      host.remove();
      overlay.remove();
    }
  });

  it("wires #plane-switch to onView('plane') and [data-order='Plane'] to onCrossPlane independently", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const onView = vi.fn();
    const onCrossPlane = vi.fn();
    const screen = mountScreen(host, async () => ({ t: "Ok", events: [] }) as unknown as SessionReply, { onView, onCrossPlane });
    try {
      await act(async () =>
        screen.update({
          unit,
          minimap: { width: 2, height: 1, tiles: [0xff0000, null] },
          plane: 0,
          planes: 2,
          otherPlane: true,
          canPlane: true,
        }),
      );
      const mapBtn = host.querySelector<HTMLButtonElement>("#plane-switch");
      const orderBtn = host.querySelector<HTMLButtonElement>('[data-order="Plane"]');
      expect(mapBtn).not.toBeNull();
      expect(orderBtn).not.toBeNull();

      await act(async () => mapBtn!.click());
      expect(onView).toHaveBeenCalledWith("plane");
      expect(onCrossPlane).not.toHaveBeenCalled();

      onView.mockClear();
      await act(async () => orderBtn!.click());
      expect(onCrossPlane).toHaveBeenCalledTimes(1);
      expect(onView).not.toHaveBeenCalled();
    } finally {
      screen.dispose();
      host.remove();
    }
  });

  it("asks for the city name in SubDialog over the map view rather than inside the sidebar scroll", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const sent: unknown[] = [];
    const reply = {
      t: "Ok",
      events: [
        { kind: { t: "OutpostFounded", city: 31 }, visibility: "All" },
        { kind: { t: "CityRenamed", city: 31, name: "Aldermoor" }, visibility: "All" },
      ],
    } as unknown as SessionReply;
    const screen = mountScreen(host, async (cmd) => {
      sent.push(cmd);
      return reply;
    });
    try {
      await act(async () =>
        screen.update({
          unit: { id: 9, x: 2, y: 2, mine: true, plane: 0 },
          actions: [{ t: "Build" }],
        }),
      );
      const buildBtn = host.querySelector<HTMLButtonElement>('[data-order="Build"]');
      expect(buildBtn).not.toBeNull();
      await act(async () => buildBtn!.click());

      expect(host.querySelector('.sidebar .scroll-body [data-sub="naming"]')).toBeNull();
      const dialog = host.querySelector('.sub-layer .sub-dialog[data-sub="naming"]');
      expect(dialog).not.toBeNull();
      const input = dialog!.querySelector<HTMLInputElement>("input");
      expect(input?.value).toBe("Aldermoor");

      const okBtn = dialog!.querySelector<HTMLButtonElement>("button.primary");
      await act(async () => okBtn!.click());
      expect(sent).toEqual([
        { t: "UnitFoundCity", unit: 9 },
        { t: "CityRename", city: 31, name: "Aldermoor" },
      ]);
      expect(host.querySelector('[data-sub="naming"]')).toBeNull();
    } finally {
      screen.dispose();
      host.remove();
    }
  });

  it("places a report-bug icon button immediately to the left of the turn number and invokes onReportBug", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const onReportBug = vi.fn();
    const screen = mountScreen(host, async () => ({ t: "Ok" }) as unknown as SessionReply, { onReportBug });
    try {
      await act(async () => screen.update({ turn: 7 }));
      const bugBtn = host.querySelector<HTMLButtonElement>("#report-bug-btn");
      const turnEl = host.querySelector<HTMLElement>("#turn-status");
      expect(bugBtn).not.toBeNull();
      expect(turnEl).not.toBeNull();
      expect(bugBtn!.nextElementSibling).toBe(turnEl);
      expect(bugBtn!.getAttribute("aria-label")).toBe(english.t("ui/game/report-bug"));
      await act(async () => bugBtn!.click());
      expect(onReportBug).toHaveBeenCalledTimes(1);
    } finally {
      screen.dispose();
      host.remove();
    }
  });
});
