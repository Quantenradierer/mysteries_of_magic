import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { buildCreatePayload, coreOceanCode } from "../src/session";

const PKG = fileURLToPath(new URL("..", import.meta.url));
const MAIN_TS = fileURLToPath(new URL("../src/main.ts", import.meta.url));
const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

async function call<T = Record<string, unknown>>(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  const res = await client.callTool({ name, arguments: args });
  const text = (res.content as { type: string; text?: string }[])[0]?.text ?? "";
  assert.ok(!res.isError, `${name} failed: ${text}`);
  return JSON.parse(text) as T;
}

async function withMcp(fn: (client: Client) => Promise<void>): Promise<void> {
  const transport = new StdioClientTransport({
    command: "node",
    args: ["--import", "tsx", MAIN_TS],
    cwd: PKG,
    stderr: "pipe",
  });
  const client = new Client({ name: "agent-mcp-test", version: "0.1.0" });
  await client.connect(transport);
  try {
    await fn(client);
  } finally {
    try {
      await client.callTool({ name: "stop", arguments: {} });
    } catch {
      /* ignore stop on cleanup */
    }
    await client.close();
  }
}

test("agent-mcp exposes full headless Core, lobby, inspection, and QA tools end-to-end", { timeout: 120_000 }, async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), "agent-mcp-test-"));
  try {
    await withMcp(async (client) => {
      const listed = await client.listTools();
      const names = new Set(listed.tools.map((t) => t.name));
      for (const expected of [
        "start",
        "stop",
        "lobby_auth",
        "lobby_list_games",
        "lobby_open_game",
        "lobby_claim_seat",
        "lobby_unclaim_seat",
        "new_game",
        "join_seat",
        "leave_seat",
        "get_state",
        "view_map",
        "preview_path",
        "list_commands",
        "get_cities",
        "get_armies",
        "get_magic",
        "get_decisions",
        "inspect_tile",
        "list_city_sites",
        "get_reports",
        "get_battle",
        "explain_stat",
        "query_seat",
        "move_units",
        "unit_action",
        "city_action",
        "magic_action",
        "diplomacy_action",
        "item_action",
        "decide",
        "battle_act",
        "end_turn",
        "wait_for_turn",
        "send_command",
        "screenshot",
        "save_script",
        "load_script",
        "errors",
      ]) {
        assert.ok(names.has(expected), `missing tool: ${expected}`);
      }
      const magicTool = listed.tools.find((t) => t.name === "magic_action");
      assert.match(magicTool?.description ?? "", /0–1000.*per-mille/);
      const shareProp = (
        magicTool?.inputSchema as {
          properties?: Record<string, { description?: string; maximum?: number }>;
        }
      )?.properties?.share;
      assert.equal(shareProp?.maximum, 1000);
      assert.match(shareProp?.description ?? "", /0–1000.*per-mille/);
      const explainTool = listed.tools.find((t) => t.name === "explain_stat");
      assert.match(explainTool?.description ?? "", /World.*Wizard.*Unit.*City/);
      const itemTool = listed.tools.find((t) => t.name === "item_action");
      assert.match(itemTool?.description ?? "", /core:itemType\/sword/);
      assert.match(itemTool?.description ?? "", /design\.bonus.*ignored/);
      const inspectTool = listed.tools.find((t) => t.name === "inspect_tile");
      assert.match(inspectTool?.description ?? "", /specialEffects/);

      // 1. Start local mysteries-server on port 0 with Core content.
      const started = await call<{ serverUrl: string; attached: boolean }>(client, "start");
      assert.ok(started.serverUrl.startsWith("http://127.0.0.1:"));
      assert.equal(started.attached, false);

      const oceanCode = coreOceanCode();
      assert.equal(oceanCode, 5, "core:terrain/ocean sorted index");
      const setupWithLand = buildCreatePayload({
        preset: "core-sp",
        seed: 7,
        landPct: 60,
      }) as { setup: { new_game: { ocean: number; map_params: { landPct: number } } } };
      assert.equal(setupWithLand.setup.new_game.ocean, oceanCode);
      assert.equal(setupWithLand.setup.new_game.map_params.landPct, 60);

      // 2. Lobby multiplayer workflow: register -> open game -> list -> claim -> join.
      const account = await call<{ id: number; name: string; token: string }>(client, "lobby_auth", {
        mode: "register",
        name: "AgentTester",
        password: "agent-password-1",
      });
      assert.ok(account.token.length > 0);
      const opened = await call<{ game: number }>(client, "lobby_open_game", {
        seats: ["human", "ai"],
        seed: 7,
        landPct: 40,
      });
      const games = await call<{ game: number }[]>(client, "lobby_list_games");
      assert.ok(games.some((g) => g.game === opened.game));
      await call(client, "lobby_claim_seat", { game: opened.game, seat: 0 });
      const lobbyJoin = await call<{ game: number; seat: number; turn: number }>(client, "join_seat", {
        game: opened.game,
        seat: 0,
      });
      assert.equal(lobbyJoin.game, opened.game);
      assert.equal(lobbyJoin.seat, 0);

      // T-958: remote seat cannot send setup, system, or toy commands over send_command.
      for (const cmd of [
        { t: "SetSeat", seat: 0, controller: { k: "RemoteHuman" } },
        { t: "CreateWizard", seat: 0 },
        { t: "SetCityOwner", city: 1, wizard: 1 },
        { t: "SetStartingGold", wizard: 1, gold: "99999" },
        { t: "SetStartingWizard", wizard: 1, realm_books: {}, skill_points: "100", alchemy: true },
        { t: "SetStartingSpells", wizard: 1, picks: ["core:spell/armageddon"] },
        { t: "SetStartingTraits", wizard: 1, wizardTraits: ["core:wizardTrait/grand-magus"], banner: null },
        { t: "SetStartingGrade", city: 1, key: "grade", grade: "3" },
        { t: "SetAiProfile", wizard: 1, personality: null, objective: null },
        { t: "SysPhase", phase: "core:power", rule: "core:power" },
        { t: "Spawn", x: 1, y: 1 },
        { t: "Move", unit: 1, dx: 1, dy: 0 },
        { t: "Roll", sides: 6 },
      ]) {
        const res = await call<{ accepted: boolean }>(client, "send_command", { seat: 0, command: cmd });
        assert.equal(res.accepted, false, `T-958: ${cmd.t} must be refused`);
      }
      const lobbyState = await call<{ cities: { items: { x: number; y: number }[] } }>(client, "get_state", {
        seat: 0,
      });
      const lobbyTile = await call<{ tile: { terrain: number } }>(client, "inspect_tile", {
        seat: 0,
        plane: 0,
        x: lobbyState.cities.items[0].x,
        y: lobbyState.cities.items[0].y,
      });
      assert.notEqual(lobbyTile.tile.terrain, oceanCode, "lobby_open_game capital must not be on ocean");

      // joining a 2-human lobby game while another human seat is unclaimed explains the
      // wait instead of failing with "the socket did not open".
      const lobbyGame2 = await call<{ game: number }>(client, "lobby_open_game", {
        seats: ["human", "human"],
        seed: 9,
      });
      await call(client, "lobby_claim_seat", { game: lobbyGame2.game, seat: 0 });
      const waitingJoin = await client.callTool({
        name: "join_seat",
        arguments: { game: lobbyGame2.game, seat: 0 },
      });
      const waitingText = (waitingJoin.content as { type: string; text?: string }[])[0]?.text ?? "";
      assert.ok(waitingJoin.isError, `join_seat on a waiting lobby game must fail: ${waitingText}`);
      assert.match(waitingText, /waiting for players/);
      await call(client, "lobby_unclaim_seat", { game: lobbyGame2.game, seat: 0 });

      // Check Core ocean avoidance across core-sp and core-duel on seeds 7, 11, 42.
      for (const preset of ["core-sp", "core-duel"] as const) {
        for (const seed of [7, 11, 42]) {
          const g = await call<{ seats: { seat: number }[] }>(client, "new_game", {
            preset,
            seed,
            landPct: 50,
          });
          for (const s of g.seats) {
            await call(client, "join_seat", { seat: s.seat });
            const st = await call<{ cities: { items: { x: number; y: number }[] } }>(client, "get_state", {
              seat: s.seat,
            });
            assert.ok(st.cities.items.length >= 1, `${preset} seed ${seed} seat ${s.seat} has capital`);
            for (const c of st.cities.items) {
              const t = await call<{ tile: { explored: boolean; terrain: number } }>(client, "inspect_tile", {
                seat: s.seat,
                plane: 0,
                x: c.x,
                y: c.y,
              });
              assert.equal(t.tile.explored, true);
              assert.notEqual(
                t.tile.terrain,
                oceanCode,
                `${preset} seed ${seed} seat ${s.seat} capital at (${c.x},${c.y}) must not sit on ocean`,
              );
            }
          }
        }
      }

      // 3. Direct Core singleplayer vs AI game + rich inspection + actions + turns.
      const created = await call<{ game: number; seats: { seat: number; token: string }[] }>(
        client,
        "new_game",
        { preset: "core-sp", seed: 7 },
      );
      assert.equal(created.seats.length, 1);
      await call(client, "join_seat", { seat: 0 });

      // an invalid SeatQuery fails fast with a clear error instead of hanging forever.
      const badQuery = await client.callTool({
        name: "query_seat",
        arguments: { seat: 0, query: { q: "City", city: 289 } },
      });
      const badQueryText = (badQuery.content as { type: string; text?: string }[])[0]?.text ?? "";
      assert.ok(badQuery.isError, `query_seat with an invalid SeatQuery must fail: ${badQueryText}`);
      assert.match(badQueryText, /likely invalid/);

      const st1 = await call<{
        turn: number;
        wizard: number;
        battle: unknown;
        cities: { total: number; items: { id: number; x: number; y: number }[] };
        units: { total: number; items: { id: number; x: number; y: number; moves_left: number }[] };
      }>(client, "get_state", { seat: 0, detail: "full" });
      assert.equal(st1.turn, 1);
      assert.equal(st1.battle, null);
      assert.ok(st1.cities.total >= 1);
      assert.ok(st1.units.total >= 1);
      const city = st1.cities.items[0];
      const unit = st1.units.items[0];

      // Read views from mysteries-server and ViewHandle.
      const cityView = await call<{ id: number; population: number; farmers: number; farmers_min: number }>(client, "get_cities", {
        seat: 0,
        city: city.id,
      });
      assert.equal(cityView.id, city.id);
      assert.equal(typeof cityView.farmers, "number");
      assert.equal(typeof cityView.farmers_min, "number");
      const armies = await call<{ units: unknown[] }>(client, "get_armies", { seat: 0 });
      assert.ok(armies.units.length >= 1);
      const magic = await call<{ magic: unknown; spells: unknown; tax: unknown }>(client, "get_magic", {
        seat: 0,
        section: "all",
      });
      assert.ok(magic.magic && magic.spells && magic.tax);
      const tileInfo = await call<{ tile: { explored: boolean } }>(client, "inspect_tile", {
        seat: 0,
        plane: 0,
        x: city.x,
        y: city.y,
      });
      assert.equal(tileInfo.tile.explored, true);

      // list_city_sites returns the legal found_city candidates and near-miss blockers
      // around a unit in one call, relaying the server's own can_found/blocker reading.
      {
        const sites = await call<{
          seat: number;
          unit: number;
          from: { x: number; y: number };
          plane: number;
          radius: number;
          surveyed: number;
          candidates: { total: number; items: { x: number; y: number; plane: number; max_size: number | null }[] };
          blocked: { total: number; items: { x: number; y: number; blocker: unknown }[] };
          refusedHint: string;
        }>(client, "list_city_sites", { seat: 0, unit: unit.id });
        assert.equal(sites.seat, 0);
        assert.equal(sites.unit, unit.id);
        assert.deepEqual(sites.from, { x: unit.x, y: unit.y });
        assert.ok(sites.radius >= 1);
        assert.ok(sites.surveyed >= 1, "at least the capital's tile neighbourhood must be explored");
        assert.match(sites.refusedHint, /found_city/);

        // Every candidate re-checks as can_found; every blocked entry carries a real blocker.
        for (const cand of sites.candidates.items) {
          const recheck = await call<{ tile: { can_found: boolean; max_size: number | null } }>(
            client,
            "inspect_tile",
            { seat: 0, plane: cand.plane, x: cand.x, y: cand.y },
          );
          assert.equal(recheck.tile.can_found, true, `candidate (${cand.x},${cand.y}) must re-check as can_found`);
          assert.equal(recheck.tile.max_size, cand.max_size);
        }
        for (const near of sites.blocked.items) {
          assert.ok(near.blocker !== null, `blocked entry (${near.x},${near.y}) must carry a blocker`);
        }
        // The unit stands on/next to the capital: its own tile is a near miss with a reason,
        // so one call alone explains why found_city is refused here (no per-tile probing).
        assert.ok(
          sites.blocked.items.some((near) => near.x === unit.x && near.y === unit.y),
          `the unit's own tile (${unit.x},${unit.y}) must appear as a blocked near miss`,
        );
      }

      const reports = await call<{
        astrologer: unknown;
        history: unknown;
        score: unknown;
        scoreBreakdown: unknown;
      }>(
        client,
        "get_reports",
        { seat: 0 },
      );
      assert.ok(reports.astrologer !== null);
      assert.ok(reports.history !== null);
      assert.ok(reports.score !== null);
      assert.ok(reports.scoreBreakdown !== null);
      assert.deepEqual(reports.score, reports.scoreBreakdown);

      const astrologerOnly = await call<Record<string, unknown>>(client, "get_reports", {
        seat: 0,
        section: "astrologer",
      });
      assert.equal("astrologer" in astrologerOnly, false);
      assert.equal("history" in astrologerOnly, false);
      assert.equal("scoreBreakdown" in astrologerOnly, false);

      const historyOnly = await call<Record<string, unknown>>(client, "get_reports", {
        seat: 0,
        section: "history",
      });
      assert.equal("astrologer" in historyOnly, false);
      assert.equal("history" in historyOnly, false);
      assert.equal("scoreBreakdown" in historyOnly, false);

      const scoreOnly = await call<Record<string, unknown>>(client, "get_reports", {
        seat: 0,
        section: "score",
      });
      assert.equal("astrologer" in scoreOnly, false);
      assert.equal("history" in scoreOnly, false);
      assert.equal("scoreBreakdown" in scoreOnly, false);

      const scoreViaReportAlias = await call<Record<string, unknown>>(client, "get_reports", {
        seat: 0,
        report: "score",
      });
      assert.deepEqual(scoreViaReportAlias, scoreOnly);
      const cmds = await call<{ commandTypes: string[]; movableUnits: unknown[] }>(client, "list_commands", {
        seat: 0,
      });
      assert.ok(cmds.commandTypes.includes("CitySetBuild"));
      assert.ok(cmds.commandTypes.includes("SpellCast"));
      const mapWin = await call<{ grid: string[] }>(client, "view_map", {
        seat: 0,
        x: city.x,
        y: city.y,
        radius: 3,
      });
      assert.ok(mapWin.grid[0]!.startsWith("y\\x:"));
      assert.ok(mapWin.grid.length > 1 && mapWin.grid.length <= 8);
      const whole = await call<{ grid: string[]; mapSize: { width: number; height: number } }>(client, "view_map", {
        seat: 0,
      });
      assert.equal(whole.grid.length, whole.mapSize.height + 1);
      assert.equal(whole.grid[0]!.trim().split(/\s+/).length, whole.mapSize.width + 1);
      assert.equal(new Set(whole.grid.map((line) => line.length)).size, 1);
      for (const bad of [{ x: 0 }, { x: whole.mapSize.width, y: 0 }, { x: 0, y: whole.mapSize.height }]) {
        const res = await client.callTool({ name: "view_map", arguments: { seat: 0, ...bad } });
        assert.ok(res.isError, `view_map must refuse ${JSON.stringify(bad)}`);
      }

      // Headless PNG screenshot.
      const pngPath = join(tmpDir, "map.png");
      const shot = await call<{ path: string; bytes: number }>(client, "screenshot", {
        seat: 0,
        element: "map",
        x: city.x,
        y: city.y,
        radius: 4,
        path: pngPath,
      });
      assert.equal(shot.path, pngPath);
      assert.ok(existsSync(pngPath));
      assert.deepEqual(readFileSync(pngPath).subarray(0, 8), PNG_MAGIC);

      // Gameplay actions: rename city, adjust magic tax/split, and move a unit if movable.
      const renamed = await call<{ accepted: boolean }>(client, "city_action", {
        seat: 0,
        city: city.id,
        action: "rename",
        name: "Agentburg",
      });
      assert.equal(renamed.accepted, true);
      const renamedView = await call<{ name?: string }>(client, "get_cities", {
        seat: 0,
        city: city.id,
      });
      assert.equal(renamedView.name, "Agentburg");

      const taxRes = await call<{ accepted: boolean }>(client, "magic_action", {
        seat: 0,
        action: "set_tax",
        halfGold: 4,
      });
      assert.equal(taxRes.accepted, true);

      // End turn and wait for AI seat 1 -> Turn 2.
      const ended = await call<{ accepted: boolean; turn: number; roundClosed: boolean }>(client, "end_turn", {
        seat: 0,
      });
      assert.equal(ended.accepted, true);
      assert.equal(ended.turn, 2);
      assert.equal(ended.roundClosed, true);

      const ready = await call<{ ready: boolean; turn: number }>(client, "wait_for_turn", { seat: 0 });
      assert.equal(ready.ready, true);
      assert.equal(ready.turn, 2);

      // T-955: On turn 2 of a Core auto_setup game, power > 0 and offered spells include a common realm spell.
      const magicT2 = await call<{
        magic: { power: number; skill: number; books: [string, number][]; wizardTraits: string[] };
        spells: { offered: { id: string; realm: string; rarity: number }[] };
      }>(client, "get_magic", { seat: 0, section: "all" });
      assert.ok(magicT2.magic.power > 0, `expected power > 0, got ${magicT2.magic.power}`);
      const heldRealms = new Set(magicT2.magic.books.map(([r]) => r));
      assert.ok(
        magicT2.spells.offered.some(
          (row) => row.rarity === 0 && (heldRealms.has(row.realm) || row.realm === "core:realm/arcane"),
        ),
        "turn 2 research offers at least one common spell of the wizard's realms (or Arcane)",
      );

      // T-947 & on turn 2 of core-sp, get_state units include type/name/hp/upkeep,
      // at least one starting unit has a reachable neighbour preview_path, and unreachable targets
      // return a structured reasonCode.
      const st2 = await call<{
        units: { items: { id: number; type: string | null; name: string | null; hp: number | null; x: number; y: number }[] };
      }>(client, "get_state", { seat: 0, detail: "full" });
      assert.ok(st2.units.items.length >= 1);
      assert.ok(st2.units.items[0]!.type, "unit includes type");
      assert.ok(st2.units.items[0]!.name, "unit includes name");
      assert.equal(typeof st2.units.items[0]!.hp, "number", "unit includes hp");

      // find an unreachable tile (e.g. ocean/island across water) and verify both
      // preview_path and move_units return a structured reasonCode and reason.
      let unreachable: { x: number; y: number; reasonCode: string } | null = null;
      for (let dy = -6; dy <= 6 && !unreachable; dy++) {
        const ty = st2.units.items[0]!.y + dy;
        if (ty < 0 || ty >= 40) continue;
        for (let dx = -6; dx <= 6; dx++) {
          const tx = (st2.units.items[0]!.x + dx + 60) % 60;
          const p = await call<{ reachable: boolean; reasonCode?: string; reason?: string }>(
            client,
            "preview_path",
            { seat: 0, unit: st2.units.items[0]!.id, x: tx, y: ty },
          );
          if (!p.reachable) {
            assert.ok(p.reasonCode, "unreachable preview_path includes reasonCode");
            assert.ok(p.reason && p.reason.length > 0, "unreachable preview_path includes reason");
            unreachable = { x: tx, y: ty, reasonCode: p.reasonCode! };
            break;
          }
        }
      }
      if (unreachable) {
        const farMove = await call<{ accepted: boolean; reasonCode?: string }>(client, "move_units", {
          seat: 0,
          units: [st2.units.items[0]!.id],
          to: { x: unreachable.x, y: unreachable.y },
        });
        assert.equal(farMove.accepted, false);
        assert.equal(farMove.reasonCode, unreachable.reasonCode);
      }
      let movedUnit: { x: number; y: number; unitId: number } | null = null;
      for (const u of st2.units.items) {
        for (const [dx, dy] of [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
          [1, 1],
          [-1, 1],
          [1, -1],
          [-1, -1],
        ]) {
          const nx = (u.x + dx + 60) % 60;
          const ny = u.y + dy;
          if (ny < 0 || ny >= 40) continue;
          const p = await call<{ path: { plane: number; x: number; y: number }[] } | null>(
            client,
            "preview_path",
            { seat: 0, unit: u.id, x: nx, y: ny },
          );
          if (p && p.path.length > 0) {
            movedUnit = { x: nx, y: ny, unitId: u.id };
            break;
          }
        }
        if (movedUnit) break;
      }
      assert.ok(movedUnit !== null, "turn 2 must have a non-null neighbour preview_path");
      const moved2 = await call<{ accepted: boolean }>(client, "move_units", {
        seat: 0,
        units: [movedUnit.unitId],
        to: { x: movedUnit.x, y: movedUnit.y },
      });
      assert.equal(moved2.accepted, true);

      // a settler game — list_city_sites finds the settler, lists its tile as a blocked
      // near miss (capital spacing), and any listed candidate genuinely accepts found_city.
      {
        const settlerSetup = buildCreatePayload({ preset: "core-sp", seed: 21 }) as {
          setup: { new_game: { capital: { units: string[] } } };
        };
        settlerSetup.setup.new_game.capital.units = ["core:unit/human-settlers"];
        await call(client, "new_game", {
          preset: "core-sp",
          seed: 21,
          setup: settlerSetup.setup as unknown as Record<string, unknown>,
        });
        await call(client, "join_seat", { seat: 0 });

        const stateForSites = await call<{
          units: { total: number; items: { id: number; x: number; y: number; actions: { t: string }[] }[] };
        }>(client, "get_state", { seat: 0, detail: "full" });
        let settlerId: number | null = null;
        for (const u of stateForSites.units.items) {
          const uv = await call<{ record: string | null } | null>(client, "get_armies", {
            seat: 0,
            unit: u.id,
          });
          if (uv && uv.record !== null && uv.record.endsWith("-settlers")) {
            settlerId = u.id;
            break;
          }
        }
        assert.ok(settlerId !== null, "a core game capitalled by a settler must list that settler");
        const settler = stateForSites.units.items.find((u) => u.id === settlerId);
        assert.ok(settler !== undefined);
        assert.deepEqual(
          settler.actions,
          [],
          "settler standing on a TooCloseToCity tile must not report Build in actions",
        );

        const sites = await call<{
          unit: number;
          surveyed: number;
          candidates: { total: number; items: { x: number; y: number; plane: number }[] };
          blocked: { total: number; items: { x: number; y: number; blocker: unknown }[] };
        }>(client, "list_city_sites", { seat: 0, unit: settlerId });
        assert.equal(sites.unit, settlerId);
        assert.ok(sites.surveyed >= 1);
        assert.ok(
          sites.blocked.items.some((near) => near.x === settler.x && near.y === settler.y),
          `the settler's own tile (${settler.x},${settler.y}) sits inside the capital's spacing and must be a blocked near miss`,
        );

        if (sites.candidates.items.length > 0) {
          const cand = sites.candidates.items[0];
          const before = await call<{ cities: { total: number } }>(client, "get_state", { seat: 0 });
          const founded = await call<{ accepted: boolean }>(client, "unit_action", {
            seat: 0,
            action: "found_city",
            unit: settlerId,
          });
          assert.equal(
            founded.accepted,
            true,
            `found_city on a listed candidate (${cand.x},${cand.y}) must be accepted`,
          );
          const after = await call<{ cities: { total: number } }>(client, "get_state", { seat: 0 });
          assert.equal(after.cities.total, before.cities.total + 1);
        }
      }

      // T-955: Explicit `wizards` passes preset per seat through to the server (`"none"` keeps bare).
      await call(client, "new_game", {
        preset: "core-duel",
        seed: 7,
        wizards: ["aldric", "none"],
      });
      await call(client, "join_seat", { seat: 0 });
      await call(client, "join_seat", { seat: 1 });
      const wiz0Magic = await call<{
        books: [string, number][];
        wizardTraits: string[];
        skill: number;
        power: number;
      }>(client, "get_magic", { seat: 0, section: "magic" });
      const books0 = Object.fromEntries(wiz0Magic.books);
      assert.equal(books0["core:realm/life"], 5);
      assert.equal(books0["core:realm/nature"], 5);
      assert.ok(wiz0Magic.wizardTraits.includes("core:wizardTrait/loremaster"));
      const wiz1Magic = await call<{
        books: [string, number][];
        wizardTraits: string[];
      }>(client, "get_magic", { seat: 1, section: "magic" });
      assert.equal(wiz1Magic.books.length, 0);

      // T-949: ViewCore in Core games uses server move_costs (grassland=2; hills/mountains/tundra reachable; 2-step hills move accepted).
      await call(client, "new_game", {
        preset: "core-duel",
        seed: 7,
        width: 40,
        height: 25,
        landPct: 60,
      });
      await call(client, "join_seat", { seat: 0 });
      await call(client, "join_seat", { seat: 1 });
      const t949St = await call<{
        units: { items: { id: number; plane: number; x: number; y: number }[] };
      }>(client, "get_state", { seat: 0, detail: "full" });
      const u949 = t949St.units.items[0];
      const neighbors: { x: number; y: number; terrain: number }[] = [];
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue;
          const x = (u949.x + dx + 40) % 40;
          const y = u949.y + dy;
          if (y < 0 || y >= 25) continue;
          const res = await call<{ tile: { terrain: number } }>(client, "inspect_tile", {
            seat: 0,
            plane: u949.plane,
            x,
            y,
          });
          neighbors.push({ x, y, terrain: res.tile.terrain });
        }
      }
      const adjGrass = neighbors.find(
        (t) => t.terrain === 2 && Math.max(Math.abs(t.x - u949.x), Math.abs(t.y - u949.y)) === 1,
      );
      assert.ok(adjGrass, "expected an adjacent grassland tile around capital");
      const pGrass = await call<{ cost: number; path: unknown[] } | null>(client, "preview_path", {
        seat: 0,
        unit: u949.id,
        x: adjGrass.x,
        y: adjGrass.y,
      });
      assert.equal(pGrass?.cost, 2, "grassland walking cost must be 2");
      const pGrassTo = await call<{ cost: number; path: unknown[] } | null>(client, "preview_path", {
        seat: 0,
        unit: u949.id,
        to: { x: adjGrass.x, y: adjGrass.y },
      });
      assert.deepEqual(pGrassTo, pGrass, "preview_path with to: { x, y } must match x, y");

      // Move 1 step to grassland, end turn, then move_units { to } to another nearby land tile.
      const step1 = await call<{ accepted: boolean }>(client, "move_units", {
        seat: 0,
        units: [u949.id],
        to: { x: adjGrass.x, y: adjGrass.y },
      });
      assert.equal(step1.accepted, true);
      await call(client, "end_turn", { seat: 0, waitForAi: false });
      await call(client, "end_turn", { seat: 1, waitForAi: false });
      let twoStep: { x: number; y: number } | undefined;
      for (const t of neighbors) {
        if (
          t.terrain !== 10 &&
          t.terrain !== 0 &&
          Math.max(Math.abs(t.x - adjGrass.x), Math.abs(t.y - adjGrass.y)) === 2
        ) {
          const preview = await call<{ cost: number; path: unknown[] } | null>(
            client,
            "preview_path",
            { seat: 0, unit: u949.id, to: { x: t.x, y: t.y } },
          );
          if (preview && preview.path.length === 3 && preview.cost <= 4) {
            twoStep = t;
            break;
          }
        }
      }
      assert.ok(twoStep, "expected a 2-step reachable land tile");
      const multiMove = await call<{ accepted: boolean }>(client, "move_units", {
        seat: 0,
        units: [u949.id],
        to: { x: twoStep.x, y: twoStep.y },
      });
      assert.equal(multiMove.accepted, true, "2-step move_units { to } must be accepted");

      // Save play script and replay it on a fresh 2-seat game.
      const scriptPath = join(tmpDir, "session.json");
      await call(client, "new_game", { preset: "core-duel", seed: 11 });
      await call(client, "join_seat", { seat: 0 });
      await call(client, "join_seat", { seat: 1 });
      const duelState = await call<{ cities: { items: { id: number }[] } }>(client, "get_state", { seat: 0 });
      await call(client, "city_action", {
        seat: 0,
        city: duelState.cities.items[0].id,
        action: "rename",
        name: "ReplayKeep",
      });
      await call(client, "end_turn", { seat: 0, waitForAi: false });
      await call(client, "end_turn", { seat: 1, waitForAi: false });

      const saved = await call<{ inputs: number }>(client, "save_script", { path: scriptPath });
      assert.equal(saved.inputs, 3);
      const loaded = await call<{ replayed: number; turn: number }>(client, "load_script", {
        path: scriptPath,
      });
      assert.equal(loaded.replayed, 3);
      assert.equal(loaded.turn, 2);

      // A load that diverges must leave the session it started from, not a partial replay.
      const tampered = JSON.parse(readFileSync(scriptPath, "utf8")) as { inputs: { events: string[] }[] };
      tampered.inputs[2].events = ["NoSuchEvent"];
      const tamperedPath = join(tmpDir, "tampered.json");
      writeFileSync(tamperedPath, JSON.stringify(tampered));
      const failed = await client.callTool({ name: "load_script", arguments: { path: tamperedPath } });
      assert.equal(failed.isError, true, "a diverging script must fail to load");
      const after = await call<{ turn: number }>(client, "get_state", { seat: 0 });
      assert.equal(after.turn, 2);
      const resaved = await call<{ inputs: number }>(client, "save_script", { path: scriptPath });
      assert.equal(resaved.inputs, 3, "the script buffer survives a failed load");

      // T-954: get_battle exposes Move.path format & unitReach; Auto on both sides drives to BattleEnded.
      const battleActTool = listed.tools.find((t) => t.name === "battle_act");
      assert.ok(battleActTool?.description?.includes("Move.path"), "battle_act documents Move.path format");
      await call(client, "new_game", { preset: "core-duel", seed: 42, width: 24, height: 16, landPct: 90 });
      await call(client, "join_seat", { seat: 0 });
      await call(client, "join_seat", { seat: 1 });
      const bSt0 = await call<{ units: { items: { id: number; x: number; y: number }[] } }>(client, "get_state", {
        seat: 0,
        detail: "full",
      });
      const bSt1 = await call<{ units: { items: { id: number; x: number; y: number }[] } }>(client, "get_state", {
        seat: 1,
        detail: "full",
      });
      const ids0 = bSt0.units.items.map((u) => u.id);
      const ids1 = bSt1.units.items.map((u) => u.id);
      const u1Start = bSt1.units.items[0];
      let battleTileCoords = { x: u1Start.x, y: u1Start.y };
      let lastCoords = "";
      let battleStarted = false;
      for (let stepIdx = 0; stepIdx < 20; stepIdx += 1) {
        const cur0 = await call<{ units: { items: { id: number; x: number; y: number }[] } }>(client, "get_state", {
          seat: 0,
          detail: "full",
        });
        const uNow = cur0.units.items.find((u) => u.id === ids0[0]);
        assert.ok(uNow, `seat 0 stack missing at step ${stepIdx}`);
        const cur1 = await call<{ units: { items: { id: number; x: number; y: number }[] } }>(client, "get_state", {
          seat: 1,
          detail: "full",
        });
        const u1Now = cur1.units.items.find((u) => u.id === ids1[0]);
        assert.ok(u1Now, `seat 1 stack missing at step ${stepIdx}`);
        lastCoords = `u0=(${uNow.x},${uNow.y}) u1=(${u1Now.x},${u1Now.y})`;
        const dist = Math.max(Math.abs(uNow.x - u1Now.x), Math.abs(uNow.y - u1Now.y));
        if (dist > 1) {
          await call(client, "move_units", {
            seat: 0,
            units: ids0,
            to: { x: u1Now.x, y: u1Now.y },
            toward: true,
          });
        }
        await call(client, "end_turn", { seat: 0, waitForAi: false });
        await call(client, "wait_for_turn", { seat: 1 });
        const cur0After = await call<{ units: { items: { id: number; x: number; y: number }[] } }>(client, "get_state", {
          seat: 0,
          detail: "full",
        });
        const u0After = cur0After.units.items.find((u) => u.id === ids0[0]);
        assert.ok(u0After, "seat 0 stack present before seat 1 move");
        const distAfter = Math.max(Math.abs(u0After.x - u1Now.x), Math.abs(u0After.y - u1Now.y));
        let m1: { accepted?: boolean; reason?: string };
        if (distAfter <= 1) {
          m1 = await call(client, "move_units", {
            seat: 1,
            units: ids1,
            path: [
              { plane: 0, x: u1Now.x, y: u1Now.y },
              { plane: 0, x: u0After.x, y: u0After.y },
            ],
          });
        } else {
          m1 = await call(client, "move_units", {
            seat: 1,
            units: ids1,
            to: { x: u0After.x, y: u0After.y },
            toward: true,
          });
        }
        lastCoords += ` m1=${JSON.stringify(m1.accepted ?? m1.reason)}`;
        const btCheck = await call<{ view: { battle: number } | null }>(client, "get_battle", { seat: 0 });
        if (btCheck.view !== null) {
          battleStarted = true;
          battleTileCoords = { x: u0After.x, y: u0After.y };
          break;
        }
        await call(client, "end_turn", { seat: 1, waitForAi: false });
        await call(client, "wait_for_turn", { seat: 0 });
      }
      assert.equal(battleStarted, true, `duel battle started (${lastCoords})`);

      const battleOpen = await call<{
        mySide: number | null;
        activeSide: number | null;
        turn: number | null;
        view: {
          battle: number;
          x: number;
          y: number;
          active: number;
          turn: number;
          sides: { seat: number }[];
          combatants: { unit: number }[];
        } | null;
        unitReach: {
          unit: number;
          at: { x: number; y: number };
          adjacentMoveTargets: { x: number; y: number; path: { x: number; y: number }[] }[];
        }[];
      }>(client, "get_battle", { seat: 0 });
      assert.ok(battleOpen.view !== null);
      const stateDuringBattle = await call<{
        battle: { battle: number; combatants: { items: { unit: number }[] } } | null;
      }>(client, "get_state", { seat: 0 });
      assert.ok(stateDuringBattle.battle !== null);
      assert.deepEqual(
        battleOpen.view.combatants.map((c) => c.unit),
        stateDuringBattle.battle.combatants.items.map((c) => c.unit),
        "get_battle view.combatants matches get_state battle.combatants.items",
      );
      assert.equal(battleOpen.mySide, battleOpen.view.sides.findIndex((s) => s.seat === 0));
      assert.equal(battleOpen.activeSide, battleOpen.view.active);
      assert.equal(battleOpen.turn, battleOpen.view.turn);
      assert.deepEqual({ x: battleOpen.view.x, y: battleOpen.view.y }, battleTileCoords);
      assert.ok(battleOpen.unitReach.length > 0, "get_battle exposes unitReach for active combatants");
      assert.ok(
        battleOpen.unitReach[0].adjacentMoveTargets.length > 0 &&
          battleOpen.unitReach[0].adjacentMoveTargets[0].path[0].x === battleOpen.unitReach[0].at.x &&
          battleOpen.unitReach[0].adjacentMoveTargets[0].path[0].y === battleOpen.unitReach[0].at.y,
        "unitReach adjacentMoveTargets includes Move.path starting at unit cell",
      );

      // Enable Auto on attacker (side 1, seat 1) first, then defender (side 0, seat 0) drives the battle to BattleEnded.
      const autoAtk = await call<{ accepted: boolean; autoSteps: number }>(client, "battle_act", {
        seat: 1,
        act: { k: "Auto", side: 1 },
      });
      assert.equal(autoAtk.accepted, true);
      const autoDef = await call<{
        accepted: boolean;
        autoSteps: number;
        battleEnded: { t: string; winner: number | null; losses: [number, number]; casualties: [string[], string[]] }[];
      }>(client, "battle_act", {
        seat: 0,
        act: { k: "Auto", side: 0 },
      });
      assert.equal(autoDef.accepted, true);
      assert.ok(autoDef.autoSteps > 0, "battle_act Auto drove tactical combat steps");
      assert.ok(autoDef.battleEnded.length >= 1, "battle_act Auto returned BattleEnded summary");
      const endedEv = autoDef.battleEnded[0];
      assert.equal(endedEv.t, "BattleEnded");
      assert.ok(endedEv.winner !== null, "grassland Auto duel finished with a winner");
      assert.ok(Array.isArray(endedEv.losses) && endedEv.losses.length === 2);
      assert.ok(Array.isArray(endedEv.casualties) && endedEv.casualties.length === 2);

      const battleAfter = await call<{ view: unknown }>(client, "get_battle", { seat: 0 });
      assert.equal(battleAfter.view, null, "battle closed after Auto completed");

      const battleScriptPath = join(tmpDir, "battle-script.json");
      const savedBattle = await call<{ inputs: number }>(client, "save_script", { path: battleScriptPath });
      assert.ok(savedBattle.inputs > 0);
      const loadedBattle = await call<{ replayed: number; turn: number }>(client, "load_script", {
        path: battleScriptPath,
      });
      assert.equal(loadedBattle.replayed, savedBattle.inputs);

      const errs = await call<{ total: number; items?: unknown[] }>(client, "errors");
      assert.equal(errs.total, 0, JSON.stringify(errs));
    });
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

// spell.target format guidance and end_turn event scoping (pure helpers, no server).
test("formatDecision enriches spell.target rows with answer guidance", async () => {
  const { formatDecision } = await import("../src/tools");
  const row = {
    id: 3,
    kind: "spell.target",
    options: [] as string[],
    default: "",
    deadline: 1,
    turn: 2,
    parts: [
      ["core:target/rule", ["tile"]],
      ["core:target/spell", ["Earthwalk"]],
      ["core:target/wizard", ["1"]],
    ],
  } as Parameters<typeof formatDecision>[0];
  const out = formatDecision(row);
  assert.equal(out.rule, "tile");
  assert.equal(out.spell, "Earthwalk");
  assert.equal(out.optionFormat, "tile:<plane>,<x>,<y>");
  assert.match(out.note ?? "", /cancels/);
  assert.match(out.note ?? "", /not refunded/);

  const cityRow = {
    ...row,
    parts: [["core:target/rule", ["enemy-city"]]] as Parameters<typeof formatDecision>[0]["parts"],
  };
  const cityOut = formatDecision(cityRow);
  assert.equal(cityOut.rule, "enemy-city");
  assert.match(cityOut.optionFormat ?? "", /^city:<id>/);
  assert.match(cityOut.optionFormat ?? "", /realm:/);

  const spellWardRow = {
    ...row,
    parts: [
      ["core:target/rule", ["city"]],
      ["core:target/spell", ["core:spell/spell-ward"]],
    ] as Parameters<typeof formatDecision>[0]["parts"],
  };
  const spellWardOut = formatDecision(spellWardRow);
  assert.equal(spellWardOut.optionFormat, "city:<id>/realm:<n>");
  assert.ok(spellWardOut.realms, "Spell Ward decision should include realms mapping");
  assert.equal(spellWardOut.realms?.[0], "arcane");
  assert.equal(spellWardOut.realms?.[1], "chaos");
  assert.equal(spellWardOut.realms?.[2], "death");
  assert.equal(spellWardOut.realms?.[3], "life");
  assert.equal(spellWardOut.realms?.[4], "nature");
  assert.equal(spellWardOut.realms?.[5], "sorcery");
  assert.match(spellWardOut.note ?? "", /0=arcane/);
  assert.match(spellWardOut.note ?? "", /5=sorcery/);

  const other = { id: 4, kind: "vault.overflow", options: [], default: "", deadline: 1, turn: 2, parts: [] };
  assert.equal(formatDecision(other as Parameters<typeof formatDecision>[0]).optionFormat, undefined);
});

test("normalizeTargetOption accepts tile shorthand and rejects missing prefixes", async () => {
  const { normalizeTargetOption } = await import("../src/tools");
  assert.equal(normalizeTargetOption("0,25,18", "tile"), "tile:0,25,18");
  assert.equal(normalizeTargetOption("0:25,18", "tile"), "tile:0,25,18");
  assert.equal(normalizeTargetOption("tile:0,25,18", "tile"), "tile:0,25,18");
  assert.equal(normalizeTargetOption("", "own-city"), "");
  assert.equal(normalizeTargetOption("unit:9", "own-unit"), "unit:9");
  assert.equal(normalizeTargetOption("25,18", "some-unknown-kind"), "25,18");
  assert.throws(() => normalizeTargetOption("25", "own-city"), /city:<id>/);
  assert.throws(() => normalizeTargetOption("wizard", "tile"), /tile:<plane>,<x>,<y>/);
});

test("scopeSeatEvents drops other seats' CityShrank from the end_turn summary", async () => {
  const { scopeSeatEvents } = await import("../src/session");
  const events = [
    { seq: 1, t: "TurnStarted", raw: { turn: 5 } },
    { seq: 1, t: "CityShrank", raw: { city: 7, population: 3 } },
    { seq: 1, t: "CityShrank", raw: { city: 2, population: 1 } },
    { seq: 1, t: "CityDestroyed", raw: { city: 7 } },
    { seq: 1, t: "CityGrew", raw: { city: 2, population: 4 } },
    { seq: 1, t: "OutpostLost", raw: { city: 8 } },
    { seq: 1, t: "BuildCompleted", raw: { city: 7, item: "core:building/granary" } },
    { seq: 1, t: "BuildCompleted", raw: { city: 2, item: "core:building/barracks" } },
    { seq: 1, t: "BuildSet", raw: { city: 7, item: "core:unit/spearmen" } },
    { seq: 1, t: "SpellCastDone", raw: { wizard: 2, spell: "core:spell/bless" } },
    { seq: 1, t: "SpellCastDone", raw: { wizard: 1, spell: "core:spell/endurance" } },
    { seq: 2, t: "OptionSet", raw: { wizard: 2, option: "tax-rate", value: { t: "Int", v: 2 } } },
    { seq: 2, t: "OptionSet", raw: { wizard: 1, option: "tax-rate", value: { t: "Int", v: 1 } } },
    { seq: 2, t: "DecisionRequired", raw: { decision: 10, seat: 1, kind: "ai.prompt" } },
    { seq: 2, t: "DecisionResolved", raw: { decision: 10, option: "yes" } },
    { seq: 2, t: "DecisionRequired", raw: { decision: 11, seat: 0, kind: "encounter.enter" } },
    { seq: 2, t: "DecisionResolved", raw: { decision: 11, option: "no" } },
    { seq: 3, t: "HookRaised", raw: { hook: "combat.start" } },
    { seq: 4, t: "BattleStarted", raw: { battle: 55 } },
    { seq: 4, t: "HookRaised", raw: { hook: "combat.start" } },
  ];
  assert.deepEqual(scopeSeatEvents(events, [{ id: 2 }], 1, 0), [
    "TurnStarted",
    "CityShrank",
    "CityGrew",
    "BuildCompleted",
    "SpellCastDone",
    "OptionSet",
    "DecisionRequired",
    "DecisionResolved",
    "BattleStarted",
    "HookRaised",
  ]);
  assert.deepEqual(scopeSeatEvents([], [{ id: 1 }], 1, 0), []);
});

test("computeBattleReach returns querying seat's own units when waiting", async () => {
  const { computeBattleReach } = await import("../src/tools");
  const view = {
    battle: 389,
    turn: 1,
    active: 0,
    sides: [
      { seat: 1, wizard: 2 },
      { seat: 0, wizard: 1 },
    ],
    field: { width: 12, height: 10, walls: [], gates: [] },
    combatants: [
      { unit: 373, side: 0, at: { x: 2, y: 4 }, moves: 2, figures: 4, struck: false, done: false },
      { unit: 370, side: 1, at: { x: 9, y: 4 }, moves: 0, figures: 4, struck: false, done: true },
    ],
  } as unknown as NonNullable<Parameters<typeof computeBattleReach>[0]>;

  const waitingReach = computeBattleReach(view, null, null, 1);
  assert.equal(waitingReach.length, 1);
  assert.equal(waitingReach[0]?.unit, 370);
  assert.deepEqual(waitingReach[0]?.at, { x: 9, y: 4 });
  assert.deepEqual(waitingReach[0]?.adjacentMoveTargets, []);

  const activeReach = computeBattleReach(view, null, null, 0);
  assert.equal(activeReach.length, 1);
  assert.equal(activeReach[0]?.unit, 373);
});

test("computeBattleReach includes legal Ranged targets regardless of info or adjacent enemies", async () => {
  const { computeBattleReach } = await import("../src/tools");
  const view = {
    battle: 390,
    turn: 1,
    active: 1,
    sides: [
      { seat: 4294967295, units: [1, 2] },
      { seat: 0, units: [395] },
    ],
    field: { width: 16, height: 16, walls: [], gates: [] },
    combatants: [
      { unit: 1, side: 0, at: { x: 11, y: 13 }, moves: 2, figures: 1, struck: false, done: false, ammo: 0 },
      { unit: 2, side: 0, at: { x: 11, y: 8 }, moves: 2, figures: 4, struck: false, done: false, ammo: 0 },
      { unit: 395, side: 1, at: { x: 11, y: 14 }, moves: 2, figures: 1, struck: false, done: false, ammo: 4 },
    ],
  } as unknown as NonNullable<Parameters<typeof computeBattleReach>[0]>;

  const legal = {
    seat: 0,
    battle: 390,
    movable: [],
    acts: [
      { k: "Melee", unit: 395, target: 1 },
      { k: "Ranged", unit: 395, target: 2 },
    ],
  } as unknown as Parameters<typeof computeBattleReach>[2];

  // Even when BattleInfo is null (or has adjacent melee targets), legal Ranged acts must appear in rangedTargets.
  const reachNoInfo = computeBattleReach(view, null, legal, 1);
  assert.equal(reachNoInfo.length, 1);
  assert.deepEqual(reachNoInfo[0]?.meleeTargets, [{ unit: 1, at: { x: 11, y: 13 } }]);
  assert.deepEqual(reachNoInfo[0]?.rangedTargets, [{ unit: 2, at: { x: 11, y: 8 } }]);

  // Also works when BattleInfo omits ammo or when struck is true if legal.acts still allows Ranged.
  const struckView = {
    ...view,
    combatants: view.combatants.map((c) => (c.unit === 395 ? { ...c, struck: true } : c)),
  } as unknown as NonNullable<Parameters<typeof computeBattleReach>[0]>;
  const reachStruck = computeBattleReach(struckView, null, legal, 1);
  assert.deepEqual(reachStruck[0]?.rangedTargets, [{ unit: 2, at: { x: 11, y: 8 } }]);
});

test("agent-mcp supports core-ai-vs-ai with debug_step_ai, debug_ai_log, debug_game_overview, and debug_inspect_seat", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number; seats: unknown[] }>(client, "new_game", {
      preset: "core-ai-vs-ai",
      seed: 7,
      width: 36,
      height: 24,
    });
    assert.equal(created.seats.length, 0);

    const overview0 = await call<{
      turn: number;
      seats: { seat: number; controller: string; cities: number; wizard_id: number | null; treaties: Record<string, number> }[];
    }>(
      client,
      "debug_game_overview",
      { game: created.game },
    );
    assert.equal(overview0.turn, 1);
    assert.equal(overview0.seats.length, 2);
    assert.equal(overview0.seats[0].controller, "ai");
    assert.deepEqual(overview0.seats[0].treaties, {});
    assert.deepEqual(overview0.seats[1].treaties, {});

    const step = await call<{ turn: number; entries: unknown[] }>(client, "debug_step_ai", {
      game: created.game,
      turns: 5,
    });
    assert.ok(step.turn >= 2);
    assert.ok(step.entries.length > 0);

    const overviewAfter = await call<{
      seats: { seat: number; wizard_id: number | null; treaties: Record<string, number> }[];
    }>(client, "debug_game_overview", { game: created.game });
    const [s0, s1] = overviewAfter.seats;
    if (s0.wizard_id !== null && s1.wizard_id !== null) {
      assert.equal(
        s0.treaties[String(s1.wizard_id)],
        s1.treaties[String(s0.wizard_id)],
        "debug_game_overview treaties must be symmetric between seats",
      );
      assert.notEqual(s0.treaties[String(s1.wizard_id)], 0, "TREATY_NONE (0) must be omitted");
    }

    const log = await call<{ turn: number; next_since: number; entries: unknown[] }>(client, "debug_ai_log", {
      game: created.game,
      since: 0,
    });
    assert.ok(log.entries.length > 0);

    const inspected = await call<{ seat: number; scope: string; turn: number }>(client, "debug_inspect_seat", {
      game: created.game,
      seat: "all",
    });
    assert.equal(inspected.scope, "all");
    assert.ok(inspected.turn >= 2);

    const state = await call<{ turn: number; cities: { total: number; items: { x: number; y: number }[] } }>(
      client,
      "get_state",
      { seat: 0 },
    );
    assert.ok(state.turn >= 2);
    assert.ok(state.cities.total >= 1);

    const map = await call<{ grid: string[] }>(client, "view_map", {
      seat: 0,
      plane: 0,
      x: state.cities.items[0].x,
      y: state.cities.items[0].y,
      radius: 3,
    });
    assert.ok(map.grid.length > 0);

    const allCities = await call<{ cities: { id: number; mine: boolean }[] }>(client, "get_cities", {
      seat: 0,
    });
    const nonOwnCity = allCities.cities.find((c) => !c.mine);
    assert.ok(nonOwnCity, "debug_inspect_seat all must expose non-own cities via get_cities");
    const nonOwnCityView = await call<{ id: number } | null>(client, "get_cities", {
      seat: 0,
      city: nonOwnCity.id,
    });
    assert.equal(nonOwnCityView?.id, nonOwnCity.id);
  });
});

test("magic_action cast on unknown enchant-item returns NotKnown instead of UseItemAction", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-duel",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });
    const res = await call<{ accepted: boolean; reasonCode?: string; refused: unknown }>(client, "magic_action", {
      seat: 0,
      action: "cast",
      spell: "core:spell/enchant-item",
    });
    assert.equal(res.accepted, false);
    assert.equal(res.reasonCode, undefined);
    assert.deepEqual(res.refused, { core: { NotKnown: "core:spell/enchant-item" } });
  });
});

test("Round 105-A: magic_action cast refuses combat-only startingSpells overland", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      seed: 1002,
      width: 36,
      height: 24,
      wizards: [
        {
          preset: "lumina",
          books: { sorcery: 10 },
          startingSpells: ["core:spell/phantom-warriors"],
        },
        "aldric",
      ],
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });
    const res = await call<{
      accepted: boolean;
      reasonCode?: string;
      reason?: string;
      refused: unknown;
    }>(client, "magic_action", {
      seat: 0,
      action: "cast",
      spell: "core:spell/phantom-warriors",
    });
    assert.equal(res.accepted, false);
    assert.deepEqual(res.refused, { core: { NoOverlandSpell: "core:spell/phantom-warriors" } });
    assert.match(res.reason ?? "", /combat-only spell/);
  });
});

test("list_city_sites returns seat 1 legal founding sites including unit tile first", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-duel",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });
    await call(client, "join_seat", { game: created.game, seat: 1 });

    for (let turn = 1; turn <= 8; turn++) {
      await call(client, "end_turn", { seat: 0, waitForAi: false });
      const st1 = await call<{ units: { items: { id: number; x: number; y: number }[] } }>(client, "get_state", {
        seat: 1,
      });
      const u = st1.units.items[0];
      if (u.x !== 10 || u.y !== 18) {
        await call(client, "move_units", { seat: 1, units: [u.id], to: { x: 10, y: 18 }, toward: true });
      }
      await call(client, "end_turn", { seat: 1, waitForAi: false });
    }

    const st1 = await call<{ units: { items: { id: number; x: number; y: number }[] } }>(client, "get_state", {
      seat: 1,
    });
    const u = st1.units.items[0];
    assert.deepEqual({ x: u.x, y: u.y }, { x: 10, y: 18 });

    const sites = await call<{
      candidates: { total: number; items: { x: number; y: number; plane: number; max_size: number | null }[] };
    }>(client, "list_city_sites", { seat: 1, unit: u.id, plane: 0, radius: 10 });
    assert.ok(sites.candidates.total > 0, "seat 1 must see legal founding candidates around (10, 18)");
    assert.deepEqual(
      { x: sites.candidates.items[0].x, y: sites.candidates.items[0].y },
      { x: 10, y: 18 },
      "unit's own legal founding tile (10, 18) must be prioritized first",
    );

    const left1 = await call<{ left: boolean; seat: number }>(client, "leave_seat", { seat: 1 });
    assert.deepEqual(left1, { left: true, seat: 1 });
    const left1Again = await call<{ left: boolean; seat: number }>(client, "leave_seat", { seat: 1 });
    assert.deepEqual(left1Again, { left: false, seat: 1 });
  });
});

test("debug_inspect_seat refuses when target seat has an active join_seat connection and succeeds after leave_seat", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-duel",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });

    const blockedAll = await client.callTool({
      name: "debug_inspect_seat",
      arguments: { game: created.game, seat: "all" },
    });
    const blockedAllText = (blockedAll.content as { type: string; text?: string }[])[0]?.text ?? "";
    assert.ok(blockedAll.isError, `debug_inspect_seat("all") while seat 0 is joined must fail: ${blockedAllText}`);
    assert.match(blockedAllText, /join_seat/);
    assert.match(blockedAllText, /leave_seat/);

    await call(client, "leave_seat", { seat: 0 });

    const inspected = await call<{ seat: number; scope: string }>(client, "debug_inspect_seat", {
      game: created.game,
      seat: "all",
    });
    assert.equal(inspected.seat, 0);
    assert.equal(inspected.scope, "all");

    const allCities = await call<{ cities: { id: number; mine: boolean }[] }>(client, "get_cities", {
      seat: 0,
    });
    assert.ok(
      allCities.cities.some((c) => !c.mine),
      "debug_inspect_seat all after leave_seat must expose non-own cities via get_cities",
    );
  });
});

test("new_game rejects unknown ruleset core-sp instead of falling back to test content", async () => {
  await withMcp(async (client) => {
    const res = await client.callTool({
      name: "new_game",
      arguments: { ruleset: "core-sp", width: 48, height: 32, seed: 3401 },
    });
    const text = (res.content as { type: string; text?: string }[])[0]?.text ?? "";
    assert.ok(res.isError, `new_game with ruleset core-sp must fail: ${text}`);
    assert.match(text, /unknown ruleset "core-sp"/);
    assert.match(text, /core-content/);
    assert.match(text, /preset: "core-sp"/);
  });
});

test("save_script and load_script reset script buffer when switching to a lobby game", async () => {
  const tmpDir = mkdtempSync(join(tmpdir(), "mysteries-mcp-script-reset-"));
  try {
    await withMcp(async (client) => {
      // Game 1 via new_game: submit an input so script buffer is non-empty.
      const game1 = await call<{ game: number }>(client, "new_game", {
        preset: "core-duel",
        seed: 101,
        width: 36,
        height: 24,
        landPct: 90,
      });
      await call(client, "join_seat", { game: game1.game, seat: 0 });
      await call(client, "magic_action", { seat: 0, action: "set_tax", halfGold: 3 });

      // Game 2 via lobby_auth + lobby_open_game + lobby_claim_seat + join_seat.
      await call(client, "lobby_auth", { name: "r34-script-tester", password: "secret123" });
      const game2 = await call<{ game: number }>(client, "lobby_open_game", {
        width: 36,
        height: 24,
        seed: 202,
        landPct: 90,
        seats: ["human", "ai"],
      });
      await call(client, "lobby_claim_seat", { game: game2.game, seat: 0 });
      await call(client, "join_seat", { game: game2.game, seat: 0 });

      const game2Tax = await call<{ accepted: boolean }>(client, "magic_action", {
        seat: 0,
        action: "set_tax",
        halfGold: 4,
      });
      assert.equal(game2Tax.accepted, true);

      const scriptPath = join(tmpDir, "game2-only.json");
      const saved = await call<{ inputs: number }>(client, "save_script", { path: scriptPath });
      assert.equal(saved.inputs, 1, "save_script must only contain Game 2 inputs, not Game 1");

      const loaded = await call<{ replayed: number; turn: number }>(client, "load_script", {
        path: scriptPath,
      });
      assert.equal(loaded.replayed, 1);
      assert.equal(loaded.turn, 1);
    });
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Round 37 fixes: InvalidCityName hint, magic_action events, get_magic section, and seats formats", async () => {
  await withMcp(async (client) => {
    // new_game accepts string array seats ["human", "ai"]
    const created = await call<{ game: number; seats: { seat: number; token: string }[] }>(client, "new_game", {
      preset: "core-sp",
      seed: 17,
      width: 36,
      height: 24,
      landPct: 90,
      seats: ["human", "ai"],
    });
    assert.equal(created.seats.length, 1);
    assert.equal(created.seats[0]!.seat, 0);
    await call(client, "join_seat", { game: created.game, seat: 0 });

    // city_action rename > 12 chars returns clear 1 to 12 character hint
    const cities = await call<{ cities: { id: number }[] }>(client, "get_cities", { seat: 0 });
    const cityId = cities.cities[0]!.id;
    const badRename = await call<{ accepted: boolean; refused?: { core?: { InvalidCityName?: number } }; reason?: string }>(client, "city_action", {
      seat: 0,
      city: cityId,
      action: "rename",
      name: "New Aspenford",
    });
    assert.equal(badRename.accepted, false);
    assert.equal(badRename.refused?.core?.InvalidCityName, cityId);
    assert.match(badRename.reason ?? "", /1 to 12 characters/);

    // magic_action set_split, alchemy, cast emit confirmation events
    const splitRes = await call<{ accepted: boolean; events: string[]; eventCount: number }>(client, "magic_action", {
      seat: 0,
      action: "set_split",
      slider: "mana",
      share: 400,
    });
    assert.equal(splitRes.accepted, true);
    assert.ok(splitRes.eventCount >= 1);
    assert.ok(splitRes.events.includes("MagicSplitSet"));

    const alchemyRes = await call<{ accepted: boolean; events: string[]; eventCount: number }>(client, "magic_action", {
      seat: 0,
      action: "alchemy",
      from: "gold",
      amount: 10,
    });
    assert.equal(alchemyRes.accepted, true);
    assert.ok(alchemyRes.eventCount >= 1);
    assert.ok(alchemyRes.events.includes("AlchemyConverted"));

    // get_magic section: "spells" returns top-level known, while default/all nests under spells
    const spellsOnly = await call<{ known: { id: string }[] }>(client, "get_magic", {
      seat: 0,
      section: "spells",
    });
    assert.ok(Array.isArray(spellsOnly.known));
    const allMagic = await call<{ spells: { known: { id: string }[] } }>(client, "get_magic", { seat: 0 });
    assert.ok(Array.isArray(allMagic.spells.known));

    if (spellsOnly.known.length > 0) {
      const castRes = await call<{ accepted: boolean; events: string[]; eventCount: number }>(client, "magic_action", {
        seat: 0,
        action: "cast",
        spell: spellsOnly.known[0]!.id,
      });
      assert.equal(castRes.accepted, true);
      assert.ok(castRes.eventCount >= 1);
      assert.ok(castRes.events.includes("SpellCastStarted"));
    }

    // lobby_open_game accepts { seat, kind } objects too
    await call(client, "lobby_auth", { name: "r37-seats-tester", password: "secret123" });
    const lobbyGame = await call<{ game: number }>(client, "lobby_open_game", {
      width: 36,
      height: 24,
      seed: 19,
      landPct: 90,
      seats: [
        { seat: 0, kind: "remote" },
        { seat: 1, kind: "ai" },
      ],
    });
    assert.ok(lobbyGame.game > 0);
  });
});

test("Round 43: eliminated seat in 3-player sequential game surfaces defeated and gameOver in get_state", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number; seats: { seat: number; token: string }[] }>(client, "new_game", {
      preset: "core-duel",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
      seats: ["human", "human", "human"],
    });
    assert.equal(created.seats.length, 3);
    await call(client, "join_seat", { game: created.game, seat: 0 });
    await call(client, "join_seat", { game: created.game, seat: 1 });
    await call(client, "join_seat", { game: created.game, seat: 2 });

    await call(client, "end_turn", { seat: 0, waitForAi: false });
    await call(client, "wait_for_turn", { seat: 1 });
    await call(client, "end_turn", { seat: 1, waitForAi: false });
    await call(client, "wait_for_turn", { seat: 2 });

    const resignRes = await call<{
      accepted: boolean;
      gameEnded?: { wizard: number | null; victory: boolean }[];
      matchEnded?: boolean;
    }>(client, "send_command", {
      seat: 2,
      command: { t: "Resign" },
    });
    assert.equal(resignRes.accepted, true);
    assert.equal(resignRes.matchEnded, false);
    assert.equal(resignRes.gameEnded?.length, 1);
    assert.equal(resignRes.gameEnded?.[0]?.victory, false);

    const st2AfterResign = await call<{
      defeated: boolean;
      banished: boolean;
      gameOver: { ended: boolean } | null;
      pending: unknown[];
    }>(client, "get_state", { seat: 2 });
    assert.equal(st2AfterResign.defeated, true);
    assert.equal(st2AfterResign.banished, false);
    assert.ok(st2AfterResign.gameOver && st2AfterResign.gameOver.ended === true);
    assert.deepEqual(st2AfterResign.pending, []);

    // Rejoining clears conn.events; get_state must still report defeated: true and non-null gameOver.
    await call(client, "leave_seat", { seat: 2 });
    await call(client, "join_seat", { game: created.game, seat: 2 });
    const magic2 = await call<{ defeated?: boolean; banished?: boolean }>(client, "get_magic", {
      seat: 2,
      section: "magic",
    });
    assert.equal(magic2.defeated, true, `expected get_magic.defeated === true, got ${JSON.stringify(magic2)}`);
    const st2Rejoined = await call<{
      defeated: boolean;
      banished: boolean;
      gameOver: { ended: boolean; defeated?: boolean } | null;
      pending: unknown[];
    }>(client, "get_state", { seat: 2 });
    assert.equal(st2Rejoined.defeated, true);
    assert.equal(st2Rejoined.banished, false);
    assert.deepEqual(st2Rejoined.gameOver, { ended: true, defeated: true, event: null });
    assert.deepEqual(st2Rejoined.pending, []);

    const st0 = await call<{ defeated: boolean; gameOver: unknown }>(client, "get_state", { seat: 0 });
    assert.equal(st0.defeated, false);
    assert.equal(st0.gameOver, null);
  });
});

test("Round 65-A: get_cities rejects with GameOver after GameEnded (victory: false)", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number; seats: { seat: number; token: string }[] }>(client, "new_game", {
      preset: "core-duel",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
      seats: ["human", "human", "human"],
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });
    await call(client, "join_seat", { game: created.game, seat: 1 });
    await call(client, "join_seat", { game: created.game, seat: 2 });

    const cities2Before = await call<{ cities: { id: number }[] }>(client, "get_cities", { seat: 2 });
    const cityId = cities2Before.cities[0]!.id;

    await call(client, "end_turn", { seat: 0, waitForAi: false });
    await call(client, "wait_for_turn", { seat: 1 });
    await call(client, "end_turn", { seat: 1, waitForAi: false });
    await call(client, "wait_for_turn", { seat: 2 });

    const resignRes = await call<{
      accepted: boolean;
      gameEnded?: { wizard: number | null; victory: boolean }[];
      matchEnded?: boolean;
    }>(client, "send_command", {
      seat: 2,
      command: { t: "Resign" },
    });
    assert.equal(resignRes.accepted, true);
    assert.equal(resignRes.matchEnded, false);
    assert.equal(resignRes.gameEnded?.length, 1);
    assert.equal(resignRes.gameEnded?.[0]?.victory, false);

    await assert.rejects(
      () => call(client, "get_cities", { seat: 2, city: cityId }),
      /the game has ended or your wizard has been defeated/,
    );
    await assert.rejects(
      () => call(client, "get_cities", { seat: 2 }),
      /the game has ended or your wizard has been defeated/,
    );

    // Rejoining clears conn.events; get_cities must still reject via Magic.defeated.
    await call(client, "leave_seat", { seat: 2 });
    await call(client, "join_seat", { game: created.game, seat: 2 });
    await assert.rejects(
      () => call(client, "get_cities", { seat: 2, city: cityId }),
      /the game has ended or your wizard has been defeated/,
    );
  });
});

test("Round 43: battle_act Auto against AI defender drives AI side 0 to BattleEnded", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number; seats: { seat: number; token: string }[] }>(client, "new_game", {
      preset: "core-sp",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
      seats: ["human", "ai"],
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });
    // Inspect AI seat 1 so it is hydrated in session.seats (read-only debug connection).
    await call(client, "debug_inspect_seat", { game: created.game, seat: 1 });

    // March seat 0's starting army into seat 1's capital/army.
    let battleOpened = false;
    for (let turn = 0; turn < 25 && !battleOpened; turn += 1) {
      const st1 = await call<{
        cities: { items: { x: number; y: number }[] };
        units: { items: { x: number; y: number }[] };
      }>(client, "get_state", { seat: 1 });
      const target = st1.units.items[0] ?? st1.cities.items[0];
      assert.ok(target, "AI seat 1 must have a city or unit");

      const st0 = await call<{
        units: { items: { id: number; x: number; y: number }[] };
        battle: { battle: number | null } | null;
      }>(client, "get_state", { seat: 0 });
      if (st0.battle?.battle !== null && st0.battle?.battle !== undefined) {
        battleOpened = true;
        break;
      }
      const unitIds = st0.units.items.map((u) => u.id);
      assert.ok(unitIds.length > 0, "human seat 0 must have units");
      const moveRes = await call<{ accepted: boolean }>(client, "move_units", {
        seat: 0,
        units: unitIds,
        to: { x: target.x, y: target.y },
        toward: true,
      });
      assert.equal(moveRes.accepted, true);
      const st0After = await call<{ battle: { battle: number | null } | null }>(client, "get_state", { seat: 0 });
      if (st0After.battle?.battle !== null && st0After.battle?.battle !== undefined) {
        battleOpened = true;
        break;
      }
      await call(client, "end_turn", { seat: 0, waitForAi: true });
      await call(client, "debug_inspect_seat", { game: created.game, seat: 1 });
      const st0Next = await call<{ battle: { battle: number | null } | null }>(client, "get_state", { seat: 0 });
      if (st0Next.battle?.battle !== null && st0Next.battle?.battle !== undefined) {
        battleOpened = true;
        break;
      }
    }
    assert.ok(battleOpened, "human seat 0 must engage AI seat 1 in battle");

    const battleState = await call<{
      view: { battle: number; sides: { seat: number }[]; active: number } | null;
      mySide: number | null;
    }>(client, "get_battle", { seat: 0 });
    assert.ok(battleState.view, "battle must be open");
    const mySide = battleState.mySide ?? battleState.view.sides.findIndex((s) => s.seat === 0);
    assert.equal(mySide, 1, "attacker seat 0 must be battle side 1");

    const autoRes = await call<{
      accepted: boolean;
      stoppedReason?: string;
      battleEnded: unknown[];
    }>(client, "battle_act", {
      seat: 0,
      act: { k: "Auto", side: mySide },
    });
    assert.equal(autoRes.accepted, true);
    assert.notEqual(autoRes.stoppedReason, "side_0_not_auto");
    assert.notEqual(autoRes.stoppedReason, "ai_pending");
    assert.ok(autoRes.battleEnded.length > 0, "battle_act Auto must resolve battle against AI defender");
  });
});

test("Round 50 fixes: get_state(brief) includes hero, status, and standing_order", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
      seats: ["human", "ai"],
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });

    const before = await call<{
      units: {
        items: {
          id: number;
          hero?: boolean;
          status?: string | null;
          standing_order?: { t: string } | null;
          turn_order?: { t: string } | null;
        }[];
      };
    }>(client, "get_state", { seat: 0, detail: "brief" });
    const unit = before.units.items[0];
    assert.ok(unit, "must have at least one starting unit");
    assert.equal(typeof unit.hero, "boolean");
    assert.equal(unit.standing_order, null);
    assert.equal(unit.turn_order, null);

    const orderRes = await call<{ accepted: boolean }>(client, "unit_action", {
      seat: 0,
      action: "order",
      unit: unit.id,
      order: { t: "Sentry" },
    });
    assert.equal(orderRes.accepted, true);

    const after = await call<{
      units: {
        items: {
          id: number;
          hero?: boolean;
          status?: string | null;
          standing_order?: { t: string } | null;
        }[];
      };
    }>(client, "get_state", { seat: 0, detail: "brief" });
    const updated = after.units.items.find((u) => u.id === unit.id);
    assert.ok(updated);
    assert.equal(updated.hero, false);
    assert.equal(updated.status, "sentry");
    assert.deepEqual(updated.standing_order, { t: "Sentry" });
  });
});

test("Round 53 fixes: get_state surfaces disbandedUnits and get_armies documents items vault", async () => {
  await withMcp(async (client) => {
    const { tools } = await client.listTools();
    const getArmiesTool = tools.find((t) => t.name === "get_armies");
    assert.ok(getArmiesTool, "get_armies tool must be registered");
    assert.match(getArmiesTool.description ?? "", /`items`.*vault/);

    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
      seats: ["human", "ai"],
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });

    const armies = await call<{ units: { id: number }[]; items: unknown[] }>(client, "get_armies", { seat: 0 });
    assert.ok(Array.isArray(armies.items), "get_armies must return items array");
    assert.ok(armies.units.length >= 2, "must have at least two starting units");

    const disbandIds = armies.units.slice(0, 2).map((u) => u.id);
    const disbandRes = await call<{ accepted: boolean; events: { t: string; count: number }[] }>(
      client,
      "unit_action",
      {
        seat: 0,
        action: "disband",
        units: disbandIds,
      },
    );
    assert.equal(disbandRes.accepted, true);

    const state = await call<{
      events: { t: string; count: number }[];
      disbandedUnits?: { unit: number | null; wizard: number | null; reason: string }[];
    }>(client, "get_state", { seat: 0, detail: "full" });
    const disbandRun = state.events.find((e) => e.t === "UnitDisbanded");
    assert.ok(disbandRun && disbandRun.count === 2, "get_state events should collapse UnitDisbanded");
    assert.deepEqual(
      (state.disbandedUnits ?? []).map((d) => d.unit),
      disbandIds,
      "get_state must surface disbandedUnits with unit IDs when UnitDisbanded events occur",
    );
    for (const d of state.disbandedUnits ?? []) {
      assert.equal(
        d.reason,
        "disbanded by owner",
        "manual disband must not be labeled as upkeep shortfall",
      );
    }
  });
});

test("Round 58-C: explain_stat explains Unit stats (212, 213) and rejects city stats on Unit subject", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", { preset: "core-sp" });
    await call(client, "join_seat", { game: created.game, seat: 0 });
    const armies = await call<{ units: { id: number; stats: { stat: number }[] }[] }>(
      client,
      "get_armies",
      { seat: 0 },
    );
    const unit = armies.units[0];
    assert.ok(unit, "expected at least one starting unit");

    for (const stat of [210, 211, 212, 213, 220, 240, 241]) {
      const reply = await call<{ t: string; explanation?: { stat: number; value: number } }>(
        client,
        "explain_stat",
        { seat: 0, stat, subject: { kind: "Unit", id: unit.id } },
      );
      assert.equal(reply.t, "Ok", `explain_stat should accept unit stat ${stat}`);
      assert.equal(reply.explanation?.stat, stat);
    }

    for (const [alias, expectedStat] of [
      ["to_hit", 210],
      ["to_block", 211],
      ["heal_parts", 241],
    ] as const) {
      const reply = await call<{ t: string; explanation?: { stat: number; value: number } }>(
        client,
        "explain_stat",
        { seat: 0, stat: alias, subject: { kind: "Unit", id: unit.id } },
      );
      assert.equal(reply.t, "Ok", `explain_stat should accept unit alias ${alias}`);
      assert.equal(reply.explanation?.stat, expectedStat);
    }

    const cityStatReply = await call<{ t: string; error?: { unknown_stat?: number } }>(
      client,
      "explain_stat",
      { seat: 0, stat: 201, subject: { kind: "Unit", id: unit.id } },
    );
    assert.equal(cityStatReply.t, "Rejected");
    assert.deepEqual(cityStatReply.error, { unknown_stat: 201 });
  });
});

test("Round 68-D: explain_stat accepts string stat aliases and documents StatId/subject schema", async () => {
  await withMcp(async (client) => {
    const { tools } = await client.listTools();
    const explainTool = tools.find((t) => t.name === "explain_stat");
    assert.ok(explainTool, "explain_stat tool must be registered");
    assert.match(explainTool.description ?? "", /244 `power`\/`city_power`/);
    assert.match(explainTool.description ?? "", /PascalCase `kind`/);

    const created = await call<{ game: number }>(client, "new_game", { preset: "core-sp" });
    await call(client, "join_seat", { game: created.game, seat: 0 });
    const armies = await call<{ units: { id: number }[] }>(client, "get_armies", { seat: 0 });
    const unit = armies.units[0];
    assert.ok(unit, "expected at least one starting unit");

    const meleeReply = await call<{ t: string; explanation?: { stat: number } }>(
      client,
      "explain_stat",
      { seat: 0, stat: "melee", subject: { kind: "Unit", id: unit.id } },
    );
    assert.equal(meleeReply.t, "Ok");
    assert.equal(meleeReply.explanation?.stat, 212);

    const cities = await call<{ cities: { id: number }[] }>(client, "get_cities", { seat: 0 });
    const city = cities.cities[0];
    assert.ok(city, "expected at least one starting city");

    const powerReply = await call<{ t: string; explanation?: { stat: number } }>(
      client,
      "explain_stat",
      { seat: 0, stat: "power", subject: { kind: "City", id: city.id } },
    );
    assert.equal(powerReply.t, "Ok");
    assert.equal(powerReply.explanation?.stat, 244);

    const unitCostReply = await call<{ t: string; explanation?: { stat: number } }>(
      client,
      "explain_stat",
      { seat: 0, stat: "unit_cost_reduction", subject: { kind: "City", id: city.id } },
    );
    assert.equal(unitCostReply.t, "Ok");
    assert.equal(unitCostReply.explanation?.stat, 246);

    const badRes = await client.callTool({
      name: "explain_stat",
      arguments: { seat: 0, stat: "nonexistent_stat", subject: { kind: "City", id: city.id } },
    });
    assert.equal(badRes.isError, true, "unknown string stat should return tool error");
  });
});

test("Round 55 fixes: get_armies list view includes numeric level and move_units documents toward stopping short of enemies", async () => {
  await withMcp(async (client) => {
    const { tools } = await client.listTools();
    const moveUnitsTool = tools.find((t) => t.name === "move_units");
    assert.ok(moveUnitsTool, "move_units tool must be registered");
    assert.match(moveUnitsTool.description ?? "", /toward: true.*adjacent tile before an enemy-occupied tile/);
    assert.match(moveUnitsTool.description ?? "", /explicit `path`/);

    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
      seats: ["human", "ai"],
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });

    const armies = await call<{
      units: { id: number; xp: number; level: number; level_label: string | null }[];
    }>(client, "get_armies", { seat: 0 });
    assert.ok(armies.units.length >= 1, "must have at least one starting unit");
    for (const u of armies.units) {
      assert.equal(typeof u.level, "number", "get_armies list view must include numeric level");
      const detail = await call<{ level: number; level_label: string | null }>(client, "get_armies", {
        seat: 0,
        unit: u.id,
      });
      assert.equal(u.level, detail.level, "get_armies list view level must match single-unit UnitView level");
      assert.equal(u.level_label, detail.level_label, "get_armies list view level_label must match UnitView");
    }
  });
});

test("Round 56 fixes: nodePower validation, slice-duel mapSize.seats, and get_battle autoStep schema", async () => {
  await withMcp(async (client) => {
    // 1. nodePower: 1 must be rejected by Zod validation (only 50 | 100 | 150 allowed).
    const badNodePower = await client.callTool({
      name: "new_game",
      arguments: {
        preset: "core-sp",
        seed: 5603,
        width: 36,
        height: 24,
        landPct: 80,
        nodePower: 1,
      },
    });
    assert.equal(badNodePower.isError, true, "new_game with nodePower: 1 must fail validation");

    // 2. slice-duel reports mapSize.seats === 2 even before wizards are created.
    const sliceCreated = await call<{ game: number }>(client, "new_game", {
      preset: "slice-duel",
      seed: 1001,
    });
    await call(client, "join_seat", { game: sliceCreated.game, seat: 0 });
    const sliceState = await call<{
      wizard: number | null;
      mapSize: { width: number; height: number; planes: number; seats: number };
    }>(client, "get_state", { seat: 0 });
    assert.equal(sliceState.wizard, null);
    assert.equal(sliceState.mapSize.seats, 2, "slice-duel get_state.mapSize.seats must be 2");

    // 3. get_battle({ includeAutoStep: true }) returns autoStep as an Act compatible with battle_act.
    const battleCreated = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
      seats: ["human", "ai"],
    });
    await call(client, "join_seat", { game: battleCreated.game, seat: 0 });
    await call(client, "debug_inspect_seat", { game: battleCreated.game, seat: 1 });

    let battleId: number | null = null;
    for (let turn = 0; turn < 25 && battleId === null; turn += 1) {
      const st1 = await call<{
        cities: { items: { x: number; y: number }[] };
        units: { items: { x: number; y: number }[] };
      }>(client, "get_state", { seat: 1 });
      const target = st1.units.items[0] ?? st1.cities.items[0];
      assert.ok(target);
      const st0 = await call<{
        units: { items: { id: number }[] };
        battle: { battle: number | null } | null;
      }>(client, "get_state", { seat: 0 });
      if (st0.battle?.battle !== null && st0.battle?.battle !== undefined) {
        battleId = st0.battle.battle;
        break;
      }
      await call(client, "move_units", {
        seat: 0,
        units: st0.units.items.map((u) => u.id),
        to: { x: target.x, y: target.y },
        toward: true,
      });
      const st0After = await call<{ battle: { battle: number | null } | null }>(client, "get_state", { seat: 0 });
      if (st0After.battle?.battle !== null && st0After.battle?.battle !== undefined) {
        battleId = st0After.battle.battle;
        break;
      }
      await call(client, "end_turn", { seat: 0, waitForAi: true });
      await call(client, "debug_inspect_seat", { game: battleCreated.game, seat: 1 });
      const st0Next = await call<{ battle: { battle: number | null } | null }>(client, "get_state", { seat: 0 });
      if (st0Next.battle?.battle !== null && st0Next.battle?.battle !== undefined) {
        battleId = st0Next.battle.battle;
        break;
      }
    }
    assert.ok(battleId !== null, "human seat 0 must engage AI seat 1 in battle");

    const bvBefore = await call<{ mySide: number | null; activeSide: number | null }>(client, "get_battle", {
      seat: 0,
    });
    assert.ok(bvBefore.mySide !== null && bvBefore.activeSide === bvBefore.mySide);

    // Enable auto-combat on seat 0 via raw BattleAct so get_battle can inspect BattleAutoStep before driving.
    await call(client, "send_command", {
      seat: 0,
      command: { t: "BattleAct", battle: battleId, act: { k: "Auto", side: bvBefore.mySide } },
    });

    const bvWithAuto = await call<{ autoStep: { k?: string; [key: string]: unknown } | null }>(client, "get_battle", {
      seat: 0,
      includeAutoStep: true,
    });
    assert.ok(bvWithAuto.autoStep && typeof bvWithAuto.autoStep.k === "string", "autoStep must have Act discriminator k");
    assert.equal((bvWithAuto.autoStep as { t?: unknown }).t, undefined, "autoStep must not be wrapped in Command envelope");

    const stepRes = await call<{ accepted: boolean }>(client, "battle_act", {
      seat: 0,
      act: bvWithAuto.autoStep,
    });
    assert.equal(stepRes.accepted, true, "passing get_battle.autoStep directly to battle_act must succeed");
  });
});

test("Round 59-B fixes: manual setup (autoSetup: false) and get_battle isDefender/role metadata", async () => {
  await withMcp(async (client) => {
    const manual = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      autoSetup: false,
      seed: 4,
      width: 36,
      height: 24,
    });
    assert.ok(manual.game > 0);
    await call(client, "join_seat", { game: manual.game, seat: 0 });

    const createWiz = await call<{ accepted: boolean }>(
      client,
      "send_command",
      {
        seat: 0,
        command: { t: "CreateWizard", seat: 0 },
      },
    );
    assert.equal(createWiz.accepted, true, "CreateWizard must be accepted when autoSetup is false");
    const stateAfterCreate = await call<{ wizard: number | null }>(client, "get_state", { seat: 0 });
    const wizardId = stateAfterCreate.wizard;
    assert.equal(typeof wizardId, "number", "get_state.wizard must be a number after CreateWizard");

    const setWiz = await call<{ accepted: boolean }>(client, "send_command", {
      seat: 0,
      command: {
        t: "SetStartingWizard",
        wizard: wizardId,
        realm_books: { "core:realm/nature": 2 },
        skill_points: 4,
        alchemy: false,
      },
    });
    assert.equal(setWiz.accepted, true, "SetStartingWizard must be accepted when autoSetup is false");

    const setTraits = await call<{ accepted: boolean }>(client, "send_command", {
      seat: 0,
      command: {
        t: "SetStartingTraits",
        wizard: wizardId,
        wizardTraits: ["core:wizardTrait/tactician"],
        banner: 1,
      },
    });
    assert.equal(setTraits.accepted, true, "SetStartingTraits must be accepted when autoSetup is false");

    const setSpells = await call<{ accepted: boolean }>(client, "send_command", {
      seat: 0,
      command: {
        t: "SetStartingSpells",
        wizard: wizardId,
        picks: ["core:spell/giant-strength"],
      },
    });
    assert.equal(setSpells.accepted, true, "SetStartingSpells must be accepted when autoSetup is false");

    // Also verify get_battle exposes isDefender & side roles on an active battle.
    const duel = await call<{ game: number }>(client, "new_game", {
      preset: "slice-duel",
      seed: 1,
      width: 24,
      height: 16,
      landPct: 90,
    });
    await call(client, "join_seat", { game: duel.game, seat: 0 });
    await call(client, "join_seat", { game: duel.game, seat: 1 });
    for (const s of [0, 1]) {
      await call(client, "send_command", {
        seat: s,
        command: { t: "SetSeat", seat: s, controller: { k: "RemoteHuman" } },
      });
      await call(client, "send_command", { seat: s, command: { t: "CreateWizard", seat: s } });
    }
    await call(client, "send_command", { seat: 0, command: { t: "Spawn", x: 4, y: 4 } });
    await call(client, "end_turn", { seat: 0 });
    await call(client, "send_command", { seat: 1, command: { t: "Spawn", x: 5, y: 4 } });
    const units1 = (
      await call<{ units: { items: { id: number }[] } }>(client, "get_state", { seat: 1 })
    ).units.items;
    await call(client, "move_units", {
      seat: 1,
      units: [units1[0].id],
      path: [
        { plane: 0, x: 5, y: 4 },
        { plane: 0, x: 4, y: 4 },
      ],
    });
    const battle0 = await call<{
      mySide: number | null;
      isDefender: boolean;
      activeSide: number | null;
      active_side: number | null;
      defender_seat: number | string | null;
      attacker_seat: number | string | null;
      view: { sides: { role: string }[] } | null;
    }>(client, "get_battle", { seat: 0 });
    assert.equal(battle0.mySide, 0);
    assert.equal(battle0.isDefender, true);
    assert.equal(battle0.active_side, battle0.activeSide);
    assert.equal(battle0.defender_seat, 0);
    assert.equal(battle0.attacker_seat, 1);
    assert.equal(battle0.view?.sides[0]?.role, "defender");
    assert.equal(battle0.view?.sides[1]?.role, "attacker");

    const battle1 = await call<{
      mySide: number | null;
      isDefender: boolean;
      activeSide: number | null;
      active_side: number | null;
      defender_seat: number | string | null;
      attacker_seat: number | string | null;
    }>(client, "get_battle", { seat: 1 });
    assert.equal(battle1.mySide, 1);
    assert.equal(battle1.isDefender, false);
    assert.equal(battle1.active_side, battle1.activeSide);
    assert.equal(battle1.defender_seat, 0);
    assert.equal(battle1.attacker_seat, 1);
  });
});

test("Round 62-A fix: get_armies single-unit UnitView exposes turn_order and standing_order", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
      seats: ["human", "ai"],
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });

    const armies = await call<{ units: { id: number }[] }>(client, "get_armies", { seat: 0 });
    const unitId = armies.units[0]?.id;
    assert.ok(unitId !== undefined, "must have at least one starting unit");

    const idle = await call<{
      order: { t: string } | null;
      turn_order: { t: string } | null;
      standing_order: { t: string } | null;
    }>(client, "get_armies", { seat: 0, unit: unitId });
    assert.equal(idle.order, null);
    assert.equal(idle.turn_order, null);
    assert.equal(idle.standing_order, null);

    await call(client, "unit_action", {
      seat: 0,
      action: "order",
      unit: unitId,
      order: { t: "Sentry" },
    });
    const sentry = await call<{
      order: { t: string } | null;
      turn_order: { t: string } | null;
      standing_order: { t: string } | null;
    }>(client, "get_armies", { seat: 0, unit: unitId });
    assert.deepEqual(sentry.order, { t: "Sentry" });
    assert.equal(sentry.turn_order, null);
    assert.deepEqual(sentry.standing_order, { t: "Sentry" });

    await call(client, "unit_action", {
      seat: 0,
      action: "order",
      unit: unitId,
      order: { t: "Wait" },
    });
    const wait = await call<{
      order: { t: string } | null;
      turn_order: { t: string } | null;
      standing_order: { t: string } | null;
    }>(client, "get_armies", { seat: 0, unit: unitId });
    assert.deepEqual(wait.order, { t: "Wait" });
    assert.deepEqual(wait.turn_order, { t: "Wait" });
    assert.deepEqual(wait.standing_order, { t: "Sentry" });
  });
});

test("Round 66-A: enrichArmies and enrichMagicRelations expose unit enchantment id, spell, and upkeep", async () => {
  const { enrichArmies, enrichMagicRelations } = await import("../src/tools");
  const armiesOut = enrichArmies({
    units: [
      {
        id: 404,
        record: "core:unit/swordsmen",
        mana_upkeep: 1,
        enchantments: [{ id: 409, record: "core:spell/resist-elements", upkeep: 1, cancel: true }],
      },
    ],
    heroes: [],
  }) as {
    units: Array<{ id: number; mana_upkeep: number; enchantments: Array<{ id: number; spell: string; upkeep: number }> }>;
  };
  assert.equal(armiesOut.units[0]?.mana_upkeep, 1);
  assert.equal(armiesOut.units[0]?.enchantments[0]?.id, 409);
  assert.equal(armiesOut.units[0]?.enchantments[0]?.spell, "core:spell/resist-elements");
  assert.equal(armiesOut.units[0]?.enchantments[0]?.upkeep, 1);

  const magicOut = enrichMagicRelations({
    enchantments: [{ id: 405, record: "core:spell/detect-magic", upkeep: 5, cancel: true }],
    unit_enchantments: [{ id: 409, unit: 404, record: "core:spell/resist-elements", upkeep: 1, cancel: true }],
  }) as {
    enchantments: Array<{ id: number; spell: string; upkeep: number }>;
    unit_enchantments: Array<{ id: number; unit: number; spell: string; upkeep: number }>;
  };
  assert.equal(magicOut.enchantments[0]?.spell, "core:spell/detect-magic");
  assert.equal(magicOut.unit_enchantments[0]?.id, 409);
  assert.equal(magicOut.unit_enchantments[0]?.unit, 404);
  assert.equal(magicOut.unit_enchantments[0]?.spell, "core:spell/resist-elements");
  assert.equal(magicOut.unit_enchantments[0]?.upkeep, 1);
});

test("Round 68-E: new_game accepts custom wizard books, wizardTraits, and startingSpells", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      seed: 1001,
      width: 36,
      height: 24,
      wizards: [
        {
          preset: "lumina",
          books: { sorcery: 10 },
          startingSpells: ["banish"],
        },
        "aldric",
      ],
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });
    const res = await call<{
      magic: { books: [string, number][] };
      spells: { known: (string | { id?: string; record?: string })[] };
    }>(client, "get_magic", { seat: 0, section: "all" });
    const books = Object.fromEntries(res.magic.books);
    assert.equal(books["core:realm/sorcery"], 10);
    assert.ok(
      res.spells.known.some((s) =>
        typeof s === "string"
          ? s === "core:spell/banish"
          : (s.id ?? s.record) === "core:spell/banish",
      ),
      `expected core:spell/banish in known: ${JSON.stringify(res.spells.known)}`,
    );
  });
});

test("Round 69-A fixes: get_decisions returns { total, items } and get_battle/battle_act document side fields", async () => {
  await withMcp(async (client) => {
    const listed = await client.listTools();
    const getDecisionsTool = listed.tools.find((t) => t.name === "get_decisions");
    const getBattleTool = listed.tools.find((t) => t.name === "get_battle");
    const battleActTool = listed.tools.find((t) => t.name === "battle_act");
    assert.ok(getDecisionsTool?.description?.includes("{ total, items }"), "get_decisions documents { total, items }");
    assert.ok(getBattleTool?.description?.includes("mySide"), "get_battle documents mySide");
    assert.ok(getBattleTool?.description?.includes("active_side"), "get_battle documents active_side");
    assert.ok(battleActTool?.description?.includes("get_battle.mySide"), "battle_act documents get_battle.mySide");

    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      seed: 42,
      width: 36,
      height: 24,
      landPct: 90,
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });
    const decisions = await call<{ total: number; items: unknown[] }>(client, "get_decisions", { seat: 0 });
    assert.equal(typeof decisions.total, "number");
    assert.ok(Array.isArray(decisions.items));
    assert.equal(decisions.total, decisions.items.length);
  });
});

test("Round 82-A: core:spell/corruption on Lunarius (plane 1) corrupts target tile via decide", { timeout: 60_000 }, async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      seed: 7,
      wizards: [
        {
          preset: "pyreus",
          race: "core:race/trolls",
          books: { chaos: 8 },
          wizardTraits: ["core:wizardTrait/lunarias"],
          startingSpells: ["corruption"],
        },
        "aldric",
      ],
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });

    const cities = await call<{ cities?: { plane: number; x: number; y: number }[]; items?: { plane: number; x: number; y: number }[] }>(
      client,
      "get_cities",
      { seat: 0 },
    );
    const myCity = (cities.cities ?? cities.items ?? [])[0];
    assert.ok(myCity, "expected starting city");
    assert.equal(myCity.plane, 1, "Lunarias wizard starts on plane 1");
    const targetX = myCity.x + 1;
    const targetY = myCity.y;

    const magic0 = await call<{ spells: { offered?: { id: string }[] } }>(client, "get_magic", { seat: 0, section: "all" });
    await call(client, "magic_action", { seat: 0, action: "set_split", slider: "mana", share: 500 });
    await call(client, "magic_action", { seat: 0, action: "set_split", slider: "skill", share: 500 });
    await call(client, "magic_action", { seat: 0, action: "set_split", slider: "research", share: 0 });
    const offered = magic0.spells.offered?.[0]?.id;
    if (offered) {
      await call(client, "magic_action", { seat: 0, action: "research", spell: offered });
    }

    const castRes = await call<{ accepted: boolean }>(client, "magic_action", {
      seat: 0,
      action: "cast",
      spell: "core:spell/corruption",
    });
    assert.equal(castRes.accepted, true);

    let targetDecisionId: number | undefined;
    for (let t = 0; t < 10; t++) {
      const dec = await call<{ total: number; items: { id: number; kind: string }[] }>(client, "get_decisions", { seat: 0 });
      const targetDec = dec.items.find((d) => d.kind === "spell.target");
      if (targetDec) {
        targetDecisionId = targetDec.id;
        break;
      }
      await call(client, "end_turn", { seat: 0 });
    }
    assert.ok(targetDecisionId !== undefined, "expected spell.target decision to open");

    const decideRes = await call<{ accepted: boolean }>(client, "decide", {
      seat: 0,
      decision: targetDecisionId,
      option: `tile:1,${targetX},${targetY}`,
    });
    assert.equal(decideRes.accepted, true);

    const tileAfter = await call<{ tile: { corrupted: boolean } }>(client, "inspect_tile", {
      seat: 0,
      plane: 1,
      x: targetX,
      y: targetY,
    });
    assert.equal(tileAfter.tile.corrupted, true, "Lunarius (plane 1) tile must be corrupted");
  });
});

test("A-651: Order::GoTo advances step-by-step on turn advance and clears upon arrival", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", {
      preset: "core-sp",
      seed: 424242,
      width: 36,
      height: 24,
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });

    const armies0 = await call<{
      units: { id: number; plane: number; x: number; y: number; moves_left: number; status: string }[];
    }>(client, "get_armies", { seat: 0 });
    const unit = armies0.units.find((u) => u.moves_left === 2) ?? armies0.units[0];
    assert.ok(unit, "expected starting unit");

    // 1) Find a 2-step reachable path from preview_path (starts at unit's current tile).
    let preview: { reachable: boolean; path: { plane: number; x: number; y: number }[] } | undefined;
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
      const p = await call<{ reachable: boolean; path: { plane: number; x: number; y: number }[] }>(
        client,
        "preview_path",
        { seat: 0, unit: unit.id, plane: unit.plane, x: unit.x + dx, y: unit.y + dy },
      );
      if (p.reachable && p.path.length === 3) {
        preview = p;
        break;
      }
    }
    assert.ok(preview && preview.path.length === 3, "expected a 2-step reachable path");

    // Issue GoTo with path directly from preview_path (includes starting tile).
    const order1 = await call<{ accepted: boolean }>(client, "unit_action", {
      seat: 0,
      action: "order",
      unit: unit.id,
      order: { t: "GoTo", path: preview.path },
    });
    assert.equal(order1.accepted, true);

    await call(client, "end_turn", { seat: 0 });
    const armies1 = await call<{
      units: { id: number; x: number; y: number; status: string }[];
    }>(client, "get_armies", { seat: 0 });
    const after1 = armies1.units.find((u) => u.id === unit.id)!;
    assert.deepEqual({ x: after1.x, y: after1.y }, { x: preview.path[1].x, y: preview.path[1].y });
    assert.equal(after1.status, "goto");

    await call(client, "end_turn", { seat: 0 });
    const armies2 = await call<{
      units: { id: number; x: number; y: number; status: string }[];
    }>(client, "get_armies", { seat: 0 });
    const after2 = armies2.units.find((u) => u.id === unit.id)!;
    assert.deepEqual({ x: after2.x, y: after2.y }, { x: preview.path[2].x, y: preview.path[2].y });
    assert.notEqual(after2.status, "goto", "GoTo must clear upon arrival");

    await call(client, "end_turn", { seat: 0 });
    const armies3 = await call<{
      units: { id: number; status: string; moves_left: number }[];
    }>(client, "get_armies", { seat: 0 });
    const after3 = armies3.units.find((u) => u.id === unit.id)!;
    assert.equal(after3.status, "idle");

    // 2) Issue GoTo with path starting at the NEXT tile (without unit's current tile).
    const returnStep = preview.path[1];
    const order2 = await call<{ accepted: boolean }>(client, "unit_action", {
      seat: 0,
      action: "order",
      unit: unit.id,
      order: { t: "GoTo", path: [returnStep] },
    });
    assert.equal(order2.accepted, true);

    await call(client, "end_turn", { seat: 0 });
    const armies4 = await call<{
      units: { id: number; x: number; y: number; status: string }[];
    }>(client, "get_armies", { seat: 0 });
    const after4 = armies4.units.find((u) => u.id === unit.id)!;
    assert.deepEqual({ x: after4.x, y: after4.y }, { x: returnStep.x, y: returnStep.y });
    assert.notEqual(after4.status, "goto", "next-tile GoTo must clear upon arrival");
  });
});

test("simultaneous between_turns queues PvP battle and allows both seats to end_turn", async () => {
  await withMcp(async (client) => {
    const created = await call<{ game: number }>(client, "new_game", {
      preset: "slice-duel",
      width: 24,
      height: 16,
      landPct: 90,
      seed: 1,
      simultaneous: true,
      timerSecs: 600,
      battlePolicy: "between_turns",
      seats: [
        { seat: 0, kind: "remote" },
        { seat: 1, kind: "remote" },
      ],
    });
    await call(client, "join_seat", { game: created.game, seat: 0 });
    await call(client, "join_seat", { game: created.game, seat: 1 });

    for (const s of [0, 1]) {
      await call(client, "send_command", {
        seat: s,
        command: { t: "SetSeat", seat: s, controller: { k: "RemoteHuman" } },
      });
      await call(client, "send_command", { seat: s, command: { t: "CreateWizard", seat: s } });
    }
    const sp0 = await call<{ accepted: boolean }>(client, "send_command", {
      seat: 0,
      command: { t: "Spawn", x: 4, y: 4 },
    });
    const sp1 = await call<{ accepted: boolean }>(client, "send_command", {
      seat: 1,
      command: { t: "Spawn", x: 5, y: 4 },
    });
    assert.equal(sp0.accepted, true, "seat 0 Spawn accepted");
    assert.equal(sp1.accepted, true, "seat 1 Spawn accepted");

    const st0 = await call<{
      turn: number;
      turnState: { mode: string; awaiting: number[]; battle_policy?: string };
      units: { items: { id: number; x: number; y: number }[] };
    }>(client, "get_state", { seat: 0, detail: "full" });
    const st1 = await call<{
      turn: number;
      turnState: { mode: string; awaiting: number[]; battle_policy?: string };
      units: { items: { id: number; x: number; y: number }[] };
    }>(client, "get_state", { seat: 1, detail: "full" });
    assert.equal(st0.turnState.mode, "concurrent");
    assert.equal(st0.turnState.battle_policy, "between_turns");
    assert.deepEqual(st0.turnState.awaiting, [0, 1]);

    const u0 = st0.units.items[0];
    const u1 = st1.units.items[0];
    assert.ok(u0 && u1, "both seats have starting units");

    // Seat 1 attacks seat 0 mid-turn; BattleStarted must not block end_turn on either seat.
    const moveRes = await call<{ accepted: boolean; events: string[] }>(client, "move_units", {
      seat: 1,
      units: [u1.id],
      path: [
        { plane: 0, x: u1.x, y: u1.y },
        { plane: 0, x: u0.x, y: u0.y },
      ],
    });
    const battleDeclared = moveRes.accepted && moveRes.events.includes("BattleStarted");
    assert.equal(battleDeclared, true, "seat 1 declared a between_turns battle mid-turn");

    // Neither seat sees a tactical battle_active blocker in get_state.
    const post0 = await call<{
      turn: number;
      turnState: { awaiting: number[]; battle_policy?: string };
      battle: unknown;
      pending: { kind: string }[];
    }>(client, "get_state", { seat: 0 });
    assert.deepEqual(post0.turnState.awaiting, [0, 1]);
    assert.equal(post0.battle, null);
    assert.equal(
      post0.pending.some((p) => p.kind === "battle_active"),
      false,
    );

    // Both seats can end_turn cleanly; the round closes and advances to the next turn.
    const end1 = await call<{ accepted: boolean; refused: unknown; roundClosed: boolean }>(client, "end_turn", {
      seat: 1,
      waitForAi: false,
    });
    assert.equal(end1.accepted, true);
    assert.equal(end1.refused, null);
    assert.equal(end1.roundClosed, false);

    const end0 = await call<{ accepted: boolean; refused: unknown; roundClosed: boolean; turn: number }>(
      client,
      "end_turn",
      { seat: 0, waitForAi: false },
    );
    assert.equal(end0.accepted, true);
    assert.equal(end0.refused, null);
    assert.equal(end0.roundClosed, true);
    assert.equal(end0.turn, post0.turn + 1);
  });
});
