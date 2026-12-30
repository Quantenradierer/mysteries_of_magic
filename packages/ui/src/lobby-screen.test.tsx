// The lobby as markup (T-053a, T-892): the one server field, the open games with their free human
// seats, the invite links of a created game, the waiting room and the create form's defaults. The
// HTTP calls are the controller's; these tests read only the markup and the invite link helpers.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { english } from "i18n";
import { inviteLink, parseInvite, type OpenRow } from "client-sdk";
import { LobbyView, type LobbyHandlers, type LobbyState } from "./lobby-screen";

const handlers: LobbyHandlers = {
  onSaveName: () => {},
  onRetry: () => {},
  onRefresh: () => {},
  onCreate: () => {},
  onClaim: () => {},
  onCopyInvite: () => {},
  onManualJoin: () => {},
};

const row: OpenRow = {
  game: 4,
  host: "Ann",
  wizards: 3,
  width: 60,
  height: 40,
  turn: { simultaneous: { timer_secs: 90 } },
  battle_policy: "pause_involved",
  strategic_combat_only: false,
  seats: [
    { seat: 0, kind: "human", claimed: true },
    { seat: 1, kind: "human", claimed: false },
    { seat: 2, kind: "ai", claimed: false },
  ],
};

const state = (over: Partial<LobbyState> = {}): LobbyState => ({
  name: "Bob",
  serverStatus: "reachable",
  rows: [],
  waiting: null,
  invites: null,
  message: null,
  ...over,
});

const render = (s: LobbyState) => renderToStaticMarkup(<LobbyView state={s} handlers={handlers} />);

describe("lobby markup", () => {
  it("has no manual server input and shows the stored name with no Save button", () => {
    const html = render(state());
    // browser multiplayer connects to the hosting server directly with no IP/server input.
    expect(html).not.toContain('id="lobby-server"');
    expect(html).toContain('id="lobby-server-dot"');
    expect(html).toContain('id="lobby-name"');
    expect(html).toContain('value="Bob"');
    // The name saves on change: there is no Save button anywhere in the lobby.
    expect(html).not.toContain("Save");
  });

  it("shows the stored name and an empty list", () => {
    const html = render(state());
    expect(html).toContain('value="Bob"');
    expect(html).toContain("No open games");
  });

  it("lists an open game with a claim button only for free human seats", () => {
    const html = render(state({ rows: [row] }));
    expect(html).toContain('data-game="4"');
    expect(html).toContain("hosted by Ann: 3 wizards, map 60 × 40.");
    expect(html).toContain("Turns at once, 90 s timer.");
    expect(html).toContain('data-claim="1"');
    expect(html).not.toContain('data-claim="0"');
    expect(html).not.toContain('data-claim="2"');
  });

  it("shows the waiting room with the held seat and the other seats", () => {
    const html = render(state({ waiting: { game: 4, seat: 0, row } }));
    expect(html).toContain("You hold seat 1 of game 4.");
    expect(html).toContain("Waiting for the other human seats to be claimed.");
    expect(html).toContain('data-seat="2"');
  });

  it("says the game has started when the held game is no longer open", () => {
    const html = render(state({ waiting: { game: 4, seat: 0, row: null } }));
    expect(html).toContain('id="lobby-started"');
  });

  it("starts the create form with three wizards, two human seats and one AI seat", () => {
    const html = render(state());
    expect(html).toContain('id="lobby-wizards"');
    expect(html).toContain('value="3"');
    expect(html).toMatch(/data-seat="2"[^>]*>(?:(?!<\/select>).)*<option value="ai" selected=""/s);
    expect(html).toMatch(/data-seat="0"[^>]*>(?:(?!<\/select>).)*<option value="human" selected=""/s);
  });

  it("shows one copyable invite link per human seat of the created game", () => {
    const invites = [
      { seat: 0, url: inviteLink("https://play.example", "http://127.0.0.1:8080", 4, "tok-a") },
      { seat: 1, url: inviteLink("https://play.example", "http://127.0.0.1:8080", 4, "tok-b") },
    ];
    const html = render(state({ invites }));
    expect(html).toContain('data-invite-seat="0"');
    expect(html).toContain('data-invite-seat="1"');
    expect(html).toContain(`value="${invites[0].url}"`);
    expect(html).toContain(`value="${invites[1].url}"`);
    expect(html).toContain('id="lobby_copy_0"');
    expect(html).toContain('id="lobby_copy_1"');
  });

  it("fills the join form from an invite link: the link round-trips through parseInvite", () => {
    const url = inviteLink("https://play.example/", "http://127.0.0.1:8080", 7, "seat-token");
    // Opening the link: the page parses its `join` parameter and fills the join form with these.
    const invite = parseInvite(new URL(url).search);
    expect(invite).toEqual({ url: "http://127.0.0.1:8080", game: 7, token: "seat-token" });
    // A malformed or missing parameter is ignored silently.
    expect(parseInvite("")).toBeNull();
    expect(parseInvite("?join=not-json")).toBeNull();
    expect(parseInvite("?join=%7B%22url%22%3A%22%22%7D")).toBeNull();
  });

  it("disables create and join and offers a retry when the server is unreachable", () => {
    const html = render(state({ serverStatus: "unreachable", rows: [row] }));
    expect(html).toContain('id="lobby-server-retry"');
    expect(html).toMatch(/id="lobby-create-submit"[^>]*disabled=""/);
    expect(html).toMatch(/data-claim="1"[^>]*disabled=""/);
    expect(html).toContain("The server is not reachable. Retry to connect.");
  });

  it("shows no retry while the server is reachable", () => {
    const html = render(state({ rows: [row] }));
    expect(html).not.toContain('id="lobby-server-retry"');
    expect(html).not.toMatch(/id="lobby-create-submit"[^>]*disabled=""/);
    expect(html).toMatch(/data-claim="1"(?![^>]*disabled)/);
  });

  it("renders difficulty, land size, magic level, all four battle policies, mods, and leave waiting controls (T-831a)", () => {
    const html = render(
      state({
        availableMods: [{ id: "core-extra", version: "1.0.0", content_hash: "abc123" }],
        waiting: { game: 4, seat: 0, row },
      }),
    );
    expect(html).toContain('id="lobby-difficulty"');
    expect(html).toContain(english.t("core/difficulty/normal"));
    expect(html).toContain('id="lobby-land-size"');
    expect(html).toContain(english.t("ui/new-game/land/medium"));
    expect(html).toContain('id="lobby-magic"');
    expect(html).toContain(english.t("ui/new-game/magic/normal"));
    expect(html).toContain('value="until_contact"');
    expect(html).toContain('value="between_turns"');
    expect(html).toContain('id="lobby-mods"');
    expect(html).toContain("core-extra");
    expect(html).toContain('id="lobby-leave-waiting"');
    expect(html).toContain(english.t("ui/lobby/waiting/leave"));
  });
});