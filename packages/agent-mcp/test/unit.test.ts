// Unit tests (): the join_seat lobby pre-check message, without a running server.
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { OpenRow } from "client-sdk";
import { REPO_ROOT } from "../src/view-wasm";
import { buildCreatePayload, buildModZip, coreSpecialEffects, coreSpecialName, extractSpecialEffects, lobbyWaitingMessage, collapseEvents, collectDisbandedUnits, collectPending, normalizeLobbySeats, normalizeNewGameSeats, scopeSeatEvents, scopeEvents, detailEvents } from "../src/session";
import {
  annotateCityRefusal,
  buildDispelParams,
  buildTileUnitMap,
  checkMoveOscillation,
  diplomacyAction,
  enrichArmies,
  enrichMagicRelations,
 
  extractFieldCells,
  filterBattleLegal,
  findClosestReachableStep,
  formatBattleSideSeat,
  formatDecision,
  formatNoMovesReason,
  isFogDetourAway,
  isNoMovePointsRefusal,
  normalizeDiploTerms,
  resolveNoMovePointsReason,
  resolveTargetCoords,
  selectStackPath,
  summariseBattle,
  stackMovesLeft,
  unsetBuildNote,
  writeScreenshotFile,
} from "../src/tools";
import { explainRefusal } from "../src/refusals";

const row = (game: number, seats: { seat: number; kind: "human" | "ai"; claimed: boolean }[]): OpenRow =>
  ({
    game,
    host: "host",
    wizards: seats.length,
    width: 36,
    height: 26,
    turn: "sequential",
    battle_policy: "pause_involved",
    strategic_combat_only: false,
    seats,
  }) as OpenRow;

test("lobbyWaitingMessage explains a 2-human lobby game with an unclaimed seat", () => {
  const rows = [row(5, [
    { seat: 0, kind: "human", claimed: true },
    { seat: 1, kind: "human", claimed: false },
  ])];
  const msg = lobbyWaitingMessage(rows, 5);
  assert.ok(msg !== null, "waiting game must produce a message");
  assert.match(msg, /waiting for players/);
  assert.match(msg, /unclaimed human seat\(s\): 1/);
});

test("lobbyWaitingMessage is null for a started game (not in the open rows)", () => {
  assert.equal(lobbyWaitingMessage([], 5), null);
});

test("lobbyWaitingMessage is null once every human seat is claimed", () => {
  const rows = [row(6, [
    { seat: 0, kind: "human", claimed: true },
    { seat: 1, kind: "human", claimed: true },
  ])];
  assert.equal(lobbyWaitingMessage(rows, 6), null);
});

test("lobbyWaitingMessage ignores unclaimed AI seats", () => {
  const rows = [row(7, [
    { seat: 0, kind: "human", claimed: true },
    { seat: 1, kind: "ai", claimed: false },
  ])];
  assert.equal(lobbyWaitingMessage(rows, 7), null);
});
// --- collapsed events + pending required input ---

test("collapseEvents merges consecutive equal names into runs", () => {
  const names = [...Array(22).fill("PhaseRaised"), "ResearchPickRequired"];
  assert.deepEqual(collapseEvents(names), [
    { t: "PhaseRaised", count: 22 },
    { t: "ResearchPickRequired", count: 1 },
  ]);
});

test("collapseEvents keeps non-adjacent repeats as separate runs", () => {
  assert.deepEqual(collapseEvents(["A", "B", "A"]), [
    { t: "A", count: 1 },
    { t: "B", count: 1 },
    { t: "A", count: 1 },
  ]);
});

test("collapseEvents on an empty list is empty", () => {
  assert.deepEqual(collapseEvents([]), []);
});

test("collectPending flags ResearchPickRequired with the magic_action tool", () => {
  const pending = collectPending({
    events: ["TurnStarted", "PhaseRaised", "ResearchPickRequired"],
    decisions: [],
    cities: [],
    units: [],
    battleActive: false,
  });
  assert.deepEqual(pending, [
    {
      kind: "research_pick",
      detail:
        "a research target must be picked this turn (no active research target; pick one with magic_action)",
      tool: "magic_action",
    },
  ]);
});

test("collectPending flags unset city builds with the city_action tool", () => {
  const pending = collectPending({
    events: [],
    decisions: [],
    cities: [
      { id: 1, build: null },
      { id: 2, build: "workers" },
    ],
    units: [],
    battleActive: false,
  });
  assert.equal(pending.length, 1);
  assert.equal(pending[0].kind, "city_production");
  assert.equal(pending[0].tool, "city_action");
  assert.match(pending[0].detail, /city 1/);
});

test("collectPending flags idle units with moves_left via move_units", () => {
  const pending = collectPending({
    events: [],
    decisions: [],
    cities: [],
    units: [
      { id: 3, moves_left: 2 },
      { id: 4, moves_left: 0 },
      { id: 5, moves_left: 1 },
    ],
    battleActive: false,
  });
  assert.equal(pending.length, 1);
  assert.equal(pending[0].kind, "idle_units");
  assert.equal(pending[0].tool, "move_units");
  assert.match(pending[0].detail, /3, 5/);
});

test("collectPending skips idle units while a battle is active and flags battle_active ()", () => {
  const pending = collectPending({
    events: [],
    decisions: [],
    cities: [],
    units: [{ id: 3, moves_left: 2 }],
    battleActive: true,
  });
  assert.deepEqual(pending.map((p) => p.kind), ["battle_active"]);
  assert.equal(pending[0]?.tool, "battle_act");
});

test("collectPending flags open decisions with the decide tool", () => {
  const pending = collectPending({
    events: ["TurnStarted"],
    decisions: [{ id: 7, kind: "spell.target" }],
    cities: [{ id: 1, build: "workers" }],
    units: [{ id: 3, moves_left: 0 }],
    battleActive: false,
  });
  assert.deepEqual(pending.map((p) => p.kind), ["decision"]);
  assert.equal(pending[0]?.tool, "decide");
  assert.match(pending[0]?.detail ?? "", /#7 spell\.target/);
});

test("collectPending skips research_pick when hasResearchTarget is true and skips sentry units", () => {
  const pending = collectPending({
    events: ["ResearchPickRequired"],
    decisions: [],
    cities: [{ id: 1, build: "workers" }],
    units: [
      { id: 3, moves_left: 2, status: "sentry" },
      { id: 4, moves_left: 2, status: "patrol" },
      { id: 12, moves_left: 2, status: "explore" },
      { id: 5, moves_left: 2, standing_order: { t: "Sentry" } },
      { id: 6, moves_left: 2, standing_order: { t: "BuildRoad" } },
      { id: 7, moves_left: 2, turn_order: { t: "Done" } },
      { id: 9, moves_left: 2, status: "goto" },
      { id: 10, moves_left: 2, status: "build_road" },
      { id: 11, moves_left: 2, status: "purify" },
    ],
    battleActive: false,
    hasResearchTarget: true,
  });
  assert.deepEqual(pending, []);

  // Wait keeps the unit in idle_units until acted on or marked Done.
  const waiting = collectPending({
    events: [],
    decisions: [],
    cities: [],
    units: [{ id: 8, moves_left: 2, turn_order: { t: "Wait" } }],
    battleActive: false,
    hasResearchTarget: true,
  });
  assert.deepEqual(
    waiting.map((p) => p.kind),
    ["idle_units"],
  );
});

test("collectPending flags research_pick on turn 1 when hasResearchTarget is false and skips outposts", () => {
  const pending = collectPending({
    events: [],
    decisions: [],
    cities: [{ id: 1, build: null, outpost: true }],
    units: [],
    battleActive: false,
    hasResearchTarget: false,
  });
  assert.deepEqual(
    pending.map((p) => p.kind),
    ["research_pick"],
  );
});

test("collectPending is empty when nothing needs input", () => {
  const pending = collectPending({
    events: ["TurnStarted", "PhaseRaised"],
    decisions: [],
    cities: [{ id: 1, build: "workers" }],
    units: [{ id: 3, moves_left: 0 }],
    battleActive: false,
  });
  assert.deepEqual(pending, []);
});

test("unsetBuildNote explains the null build default and names the tool", () => {
  const note = unsetBuildNote("city_action");
  assert.match(note, /trade goods/);
  assert.match(note, /city_action/);
  assert.match(note, /set_build/);
});

test("explainRefusal explains core and session rejection codes with hints ()", () => {
  assert.match(explainRefusal({ core: { Engaged: 298 } }), /298.*engaged.*battle_act/i);
  assert.match(explainRefusal({ core: { TooCloseToCity: 324 } }), /inspect_tile/);
  assert.match(explainRefusal({ core: "FoundingBlocked" }), /inspect_tile/);
  assert.match(explainRefusal({ core: "NotYourTurn" }), /your battle side/);
  assert.match(explainRefusal({ core: "NoMovePoints" }), /no movement points/i);
  assert.match(explainRefusal({ core: { FarmersBelowMinimum: 264 } }), /city 264 needs more farmers/i);
  assert.match(explainRefusal({ core: { MissingRequirement: "core:building/masons-hall" } }), /lacks required prerequisite.*masons-hall/i);
  assert.match(explainRefusal({ core: { UnknownWizard: 1 } }), /wizard ID 1/i);
  assert.match(explainRefusal("not_your_turn"), /not your turn/i);
  assert.match(explainRefusal({ core: { TooCloseToCity: 329 } }), /settler unit 329/);
  assert.match(explainRefusal({ core: { OverSkill: { spent: 65, skill: 20 } } }), /65.*20/);
  assert.match(explainRefusal({ core: "MixedStack" }), /ships and land units/);
  assert.match(explainRefusal({ core: "PathTooShort" }), /at least two tiles/);
  assert.match(explainRefusal({ core: { UnknownUnit: 290 } }), /290.*valid/);
  assert.match(explainRefusal({ core: { BattleUnderway: 1 } }), /defender/);
  assert.match(explainRefusal({ core: { FarmersBelowMinimum: 222 } }), /get_cities with city: 222 for farmers_min/);
  assert.match(explainRefusal({ core: { SpellNotKnown: "core:spell/web" } }), /core:spell\/web.*not known/);
  assert.match(explainRefusal({ core: { InvalidOption: "pending" } }), /earlier treaty offer/);
  assert.match(explainRefusal({ core: { InvalidOption: "in-battle" } }), /battle/);
  assert.match(explainRefusal({ core: { InvalidOption: "not-banished" } }), /banished/);
  assert.match(explainRefusal({ core: { InvalidOption: "use-item-crafting" } }), /item_action/);
  assert.match(explainRefusal({ core: { NoItemSlot: 436 } }), /436.*item slot/i);
  assert.match(explainRefusal({ core: { UnknownItem: 9999 } }), /9999.*vault/i);
  assert.match(explainRefusal({ core: { PathBroken: 1 } }), /step 1.*adjacent.*tower/i);
  assert.match(explainRefusal({ core: { NoRelation: 441 } }), /diplomatic relation.*441/i);
});

test("collectPending returns empty list when gameEnded is true", () => {
  assert.deepEqual(
    collectPending({
      events: ["ResearchPickRequired"],
      decisions: [{ id: 1, kind: "treaty" }],
      cities: [{ id: 1, build: null }],
      units: [{ id: 1, moves_left: 2 }],
      battleActive: true,
      hasResearchTarget: false,
      gameEnded: true,
    }),
    [],
  );
});

test("collectPending suggests lowering tax for starving_city when farmers are at the rebel cap", () => {
  const capped = collectPending({
    events: [],
    decisions: [],
    cities: [{ id: 370, build: "core:build/housing", food: -2, farmers: 5, population: 12, rebels: 7 }],
    units: [],
    battleActive: false,
    hasResearchTarget: true,
  });
  assert.equal(capped.length, 1);
  assert.equal(capped[0].kind, "starving_city");
  assert.equal(capped[0].tool, "magic_action");
  assert.match(capped[0].detail, /set_tax/i);

  const uncapped = collectPending({
    events: [],
    decisions: [],
    cities: [{ id: 370, build: "core:build/housing", food: -2, farmers: 4, population: 12, rebels: 4 }],
    units: [],
    battleActive: false,
    hasResearchTarget: true,
  });
  assert.equal(uncapped.length, 1);
  assert.equal(uncapped[0].kind, "starving_city");
  assert.equal(uncapped[0].tool, "city_action");
  assert.match(uncapped[0].detail, /assign more farmers/i);
});

test("findClosestReachableStep picks the closest reachable tile toward a blocked target ()", () => {
  const step = findClosestReachableStep(
    { x: 10, y: 10 },
    { x: 20, y: 10 },
    { width: 60, height: 40 },
    4,
    (x, y) => (x <= 13 && y === 10 ? { path: [{ plane: 0, x, y }] } : null),
  );
  assert.deepEqual(step, { x: 13, y: 10, path: [{ plane: 0, x: 13, y: 10 }] });
});

test("checkMoveOscillation detects immediate reversal and repeated visits", () => {
  const hist = { lastFrom: "18,9", visitCounts: new Map([["18,9", 1], ["24,9", 2]]) };
  assert.equal(
    checkMoveOscillation(hist, { x: 19, y: 8 }, [
      { plane: 0, x: 19, y: 8 },
      { plane: 0, x: 18, y: 9 },
    ]),
    true,
  );
  assert.equal(
    checkMoveOscillation(hist, { x: 24, y: 9 }, [
      { plane: 0, x: 24, y: 9 },
      { plane: 0, x: 25, y: 9 },
    ]),
    true,
  );
  assert.equal(
    checkMoveOscillation(hist, { x: 19, y: 8 }, [
      { plane: 0, x: 19, y: 8 },
      { plane: 0, x: 20, y: 8 },
    ]),
    false,
  );
});

test("checkMoveOscillation ignores explicit non-toward moves and >= 2 turn gaps", () => {
  const hist = {
    lastFrom: "24,13",
    lastTurn: 28,
    visitCounts: new Map([["23,13", 2]]),
  };
  const adjacentStep = [
    { plane: 0, x: 23, y: 13 },
    { plane: 0, x: 24, y: 13 },
  ];
  assert.equal(checkMoveOscillation(hist, { x: 23, y: 13 }, adjacentStep, { toward: false, turn: 29 }), false);
  assert.equal(checkMoveOscillation(hist, { x: 23, y: 13 }, adjacentStep, { toward: true, turn: 30 }), false);
  assert.equal(checkMoveOscillation(hist, { x: 23, y: 13 }, adjacentStep, { toward: true, turn: 29 }), true);
});

test("formatNoMovesReason names the unit(s) with 0 moves left", () => {
  assert.equal(
    formatNoMovesReason(
      [420, 426],
      [
        { id: 420, moves_left: 2 },
        { id: 426, moves_left: 0 },
      ],
      420,
    ),
    "unit 426 has 0 moves left this turn",
  );
  assert.equal(
    formatNoMovesReason(
      [420, 426],
      [
        { id: 420, moves_left: 0 },
        { id: 426, moves_left: 0 },
      ],
      420,
    ),
    "units 420, 426 have 0 moves left this turn",
  );
});

test("explainRefusal explains not-banished for Rite of Recall", () => {
  assert.equal(
    explainRefusal({ core: { InvalidOption: "not-banished" } }),
    "Rite of Recall can only be cast while banished",
  );
});

test("selectStackPath falls back to a transport unit when units[0] has no path", () => {
  const res = selectStackPath(
    [390, 428],
    { x: 8, y: 25 },
    (unitId, x, y) =>
      unitId === 428 ? { path: [{ plane: 0, x: 8, y: 22 }, { plane: 0, x, y }], cost: 2 } : null,
  );
  assert.deepEqual(res, {
    unitId: 428,
    path: [
      { plane: 0, x: 8, y: 22 },
      { plane: 0, x: 8, y: 25 },
    ],
  });
});

test("formatDecision decodes core:decision/treaty offer codes", () => {
  const row = formatDecision({
    id: 450,
    kind: "core:decision/treaty",
    options: ["accept", "decline"],
    default: "decline",
    deadline: 14,
    turn: 14,
    parts: [
      ["core:treaty/from", ["441"]],
      ["core:treaty/offer", ["0"]],
      ["core:treaty/to", ["440"]],
    ],
  });
  assert.equal(row.from, "441");
  assert.equal(row.to, "440");
  assert.equal(row.offer, "0");
  assert.equal(row.offerLabel, "Pact");
});

test("normalizeDiploTerms defaults omitted fields and converts empty spell strings to null", () => {
  assert.deepEqual(normalizeDiploTerms({ gold: 50 }), {
    gold: 50,
    mana: 0,
    give: null,
    take: null,
    third: null,
  });
  assert.deepEqual(normalizeDiploTerms({ gold: 50, give: "", take: "" }), {
    gold: 50,
    mana: 0,
    give: null,
    take: null,
    third: null,
  });
  assert.deepEqual(
    normalizeDiploTerms({ give: "core:spell/bless", take: "core:spell/stone-skin" }),
    {
      gold: 0,
      mana: 0,
      give: "core:spell/bless",
      take: "core:spell/stone-skin",
      third: null,
    },
  );
});

test("writeScreenshotFile falls back to tmpdir on EROFS/EACCES when default path is used", () => {
  const bytes = new Uint8Array([1, 2, 3]);
  const calls: string[] = [];
  const mockFs = {
    mkdirSync: ((dir: string) => {
      calls.push(`mkdir:${dir}`);
      if (dir.startsWith("/readonly")) {
        const err = new Error("EROFS") as NodeJS.ErrnoException;
        err.code = "EROFS";
        throw err;
      }
      return undefined;
    }) as typeof import("node:fs").mkdirSync,
    writeFileSync: ((path: string) => {
      calls.push(`write:${path}`);
    }) as typeof import("node:fs").writeFileSync,
  };
  const out = writeScreenshotFile("/readonly/test-results/agent-mcp/shot.png", bytes, true, "shot.png", mockFs);
  assert.equal(out, join(tmpdir(), "agent-mcp", "shot.png"));
  assert.ok(calls.includes(`write:${join(tmpdir(), "agent-mcp", "shot.png")}`));
  assert.throws(
    () => writeScreenshotFile("/readonly/explicit.png", bytes, false, "explicit.png", mockFs),
    /EROFS/,
  );
});

test("stackMovesLeft uses ship moves when a stack includes a sailing transport", () => {
  const piecesUnits = [
    { id: 267, record: "core:unit/human-swordsmen" },
    { id: 278, record: "core:unit/sky-isle" },
  ];
  const sumUnits = [
    { id: 267, moves_left: 0 },
    { id: 278, moves_left: 4 },
  ];
  assert.equal(stackMovesLeft([267, 278], piecesUnits, sumUnits), 4);
  assert.equal(stackMovesLeft([267], piecesUnits, sumUnits), 0);
});

test("explainRefusal for tribute-gold mentions nested terms and diplomacyAction validates Tribute terms", async () => {
  const msg = explainRefusal({ core: { InvalidOption: "tribute-gold" } });
  assert.match(msg, /terms:\s*\{\s*gold:\s*50\s*\}/);

  await assert.rejects(
    () => diplomacyAction({ seat: 0, action: "propose", to: 1, offer: "Tribute" }),
    /terms:\s*\{\s*gold:\s*50\s*\}/,
  );
  await assert.rejects(
    () => diplomacyAction({ seat: 0, action: "propose", to: 1, offer: "Tribute", terms: {} }),
    /terms:\s*\{\s*gold:\s*50\s*\}/,
  );
});

test("resolveNoMovePointsReason names 0-MP unit regardless of position in units array", () => {
  const defaultReason = explainRefusal({ core: "NoMovePoints" });
  const piecesUnits = [
    { id: 371, record: "core:unit/human-swordsmen" },
    { id: 370, record: "core:unit/human-spearmen" },
  ];
  assert.equal(isNoMovePointsRefusal({ core: "NoMovePoints" }), true);
  assert.equal(isNoMovePointsRefusal({ core: "NoPath" }), false);
  assert.equal(isNoMovePointsRefusal(null), false);

  assert.equal(
    resolveNoMovePointsReason(
      [371, 370],
      piecesUnits,
      [
        { id: 371, moves_left: 2 },
        { id: 370, moves_left: 0 },
      ],
      defaultReason,
    ),
    "unit 370 has 0 moves left this turn",
  );

  assert.equal(
    resolveNoMovePointsReason(
      [371, 370],
      piecesUnits,
      [
        { id: 371, moves_left: 0 },
        { id: 370, moves_left: 0 },
      ],
      defaultReason,
    ),
    "units 371, 370 have 0 moves left this turn",
  );

  assert.equal(
    resolveNoMovePointsReason(
      [371, 370],
      piecesUnits,
      [
        { id: 371, moves_left: 1 },
        { id: 370, moves_left: 1 },
      ],
      defaultReason,
    ),
    defaultReason,
  );
});

test("filterBattleLegal omits overland movable unit IDs not in battle", () => {
  const legal = {
    battle: 416,
    acts: [],
    movable: [401, 394],
  } as unknown as Parameters<typeof filterBattleLegal>[0];
  const view = {
    battle: 416,
    combatants: [{ unit: 394 }, { unit: 410 }, { unit: 412 }],
  } as unknown as Parameters<typeof filterBattleLegal>[1];
  const filtered = filterBattleLegal(legal, view);
  assert.deepEqual(filtered?.movable, [394]);
});

test("filterBattleLegal populates movable from Move acts in legal.acts", () => {
  const legal = {
    battle: 392,
    acts: [
      { k: "Move", unit: 381, path: [{ x: 1, y: 1 }] },
      { k: "Move", unit: 381, path: [{ x: 1, y: 2 }] },
      { k: "Wait", unit: 381 },
    ],
    movable: [],
  } as unknown as Parameters<typeof filterBattleLegal>[0];
  const view = {
    battle: 392,
    combatants: [{ unit: 381 }, { unit: 192 }],
  } as unknown as Parameters<typeof filterBattleLegal>[1];
  const filtered = filterBattleLegal(legal, view);
  assert.deepEqual(filtered?.movable, [381]);
});

test("formatBattleSideSeat maps neutral u32::MAX sentinel to null", () => {
  assert.equal(formatBattleSideSeat(4294967295), null);
  assert.equal(formatBattleSideSeat(0), 0);
  assert.equal(formatBattleSideSeat(1), 1);
});

test("buildCreatePayload rejects unknown ruleset with preset hint", () => {
  assert.throws(
    () => buildCreatePayload({ ruleset: "core-sp" }),
    /unknown ruleset "core-sp".*core-content.*preset: "core-sp"/,
  );
  assert.throws(
    () => buildCreatePayload({ ruleset: "bogus" }),
    /unknown ruleset "bogus".*core-content/,
  );
});

test("resolveTargetCoords accepts both to: { x, y } and top-level x, y", () => {
  assert.deepEqual(resolveTargetCoords({ to: { x: 4, y: 7 } }), { x: 4, y: 7 });
  assert.deepEqual(resolveTargetCoords({ x: 4, y: 7 }), { x: 4, y: 7 });
  assert.equal(resolveTargetCoords({}), undefined);
  assert.throws(() => resolveTargetCoords({ x: 4 }), /both `x` and `y` are required/);
  assert.throws(() => resolveTargetCoords({ y: 7 }), /both `x` and `y` are required/);
});

test("enrichMagicRelations adds querying-seat can_give and can_take aliases on rivals", () => {
  const enriched = enrichMagicRelations({
    rivals: [
      {
        id: 1,
        treaty: 0,
        exchangeable: ["core:spell/confusion"],
        receivable: ["core:spell/fire-bolt"],
      },
    ],
  }) as { rivals: Array<Record<string, unknown>> };
  assert.equal(enriched.rivals[0]?.treatyLabel, "None");
  assert.deepEqual(enriched.rivals[0]?.exchangeable, ["core:spell/confusion"]);
  assert.deepEqual(enriched.rivals[0]?.receivable, ["core:spell/fire-bolt"]);
  assert.deepEqual(enriched.rivals[0]?.can_take, ["core:spell/confusion"]);
  assert.deepEqual(enriched.rivals[0]?.can_give, ["core:spell/fire-bolt"]);
});

test("buildTileUnitMap keeps identified lead unit over trailing null-record stack members", () => {
  const map = buildTileUnitMap(
    [
      { id: 50, plane: 0, x: 49, y: 8, mine: false, record: "core:unit/gargoyles" },
      { id: 54, plane: 0, x: 49, y: 8, mine: false, record: null },
      { id: 60, plane: 1, x: 49, y: 8, mine: false, record: "core:unit/battle-bears" },
    ],
    0,
  );
  assert.deepEqual(map.get("49,8"), {
    id: 50,
    mine: false,
    record: "core:unit/gargoyles",
  });
});

test("explainRefusal explains InvalidCityName 12-character limit", () => {
  const msg = explainRefusal({ core: { InvalidCityName: 379 } });
  assert.match(msg, /379/);
  assert.match(msg, /1 to 12 characters/);
});

test("normalizeLobbySeats and normalizeNewGameSeats accept both string and object formats", () => {
  assert.deepEqual(normalizeLobbySeats(["human", "ai"]), ["human", "ai"]);
  assert.deepEqual(normalizeLobbySeats(["remote", "ai"]), ["human", "ai"]);
  assert.deepEqual(
    normalizeLobbySeats([
      { seat: 1, kind: "ai" },
      { seat: 0, kind: "remote" },
    ]),
    ["human", "ai"],
  );

  const defaults = [
    { seat: 0, kind: "remote" as const },
    { seat: 1, kind: "ai" as const },
  ];
  assert.deepEqual(normalizeNewGameSeats(["human", "ai"], defaults), [
    { seat: 0, kind: "remote" },
    { seat: 1, kind: "ai" },
  ]);
  assert.deepEqual(
    normalizeNewGameSeats(
      [
        { seat: 0, kind: "human" },
        { seat: 1, kind: "ai" },
      ],
      defaults,
    ),
    [
      { seat: 0, kind: "remote" },
      { seat: 1, kind: "ai" },
    ],
  );

  const payload = buildCreatePayload({ seats: ["human", "ai"] });
  assert.deepEqual(payload.seats, [
    { seat: 0, kind: "remote" },
    { seat: 1, kind: "ai" },
  ]);

  const withRaces = buildCreatePayload({
    preset: "core-sp",
    wizards: ["aldric"],
    races: ["high-elves", "core:race/orcs"],
  });
  assert.deepEqual(withRaces.wizards, ["aldric"]);
  assert.deepEqual(
    (withRaces.setup as { new_game: { capital_races?: string[] } }).new_game.capital_races,
    ["core:race/high-elves", "core:race/orcs"],
  );

  const normalizedRaces = buildCreatePayload({
    preset: "core-sp",
    races: ["Human", "core:race/dark_elves"],
  });
  assert.deepEqual(
    (normalizedRaces.setup as { new_game: { capital_races?: string[] } }).new_game.capital_races,
    ["core:race/human", "core:race/dark-elves"],
  );

  for (const bad of ["elves", "heroes", ""]) {
    assert.throws(
      () => buildCreatePayload({ preset: "core-sp", races: [bad] }),
      (err: unknown) =>
        err instanceof Error &&
        err.message.includes("unknown race") &&
        err.message.includes("valid races:") &&
        err.message.includes("human"),
    );
  }
});

test("buildDispelParams defaults strength from mana when omitted", () => {
  assert.deepEqual(buildDispelParams({ enchantment: 488, mana: 68 }), {
    enchantment: 488,
    strength: 68,
    factor: 1,
    mana: 68,
  });
  assert.deepEqual(buildDispelParams({ enchantment: 488, mana: 68, strength: 100, factor: 2 }), {
    enchantment: 488,
    strength: 100,
    factor: 2,
    mana: 68,
  });
  assert.deepEqual(buildDispelParams({ enchantment: 488 }), {
    enchantment: 488,
    strength: 1,
    factor: 1,
    mana: 0,
  });
});

test("resolveTargetCoords preserves optional plane in to and top-level coords", () => {
  assert.deepEqual(resolveTargetCoords({ to: { plane: 1, x: 25, y: 19 } }), {
    plane: 1,
    x: 25,
    y: 19,
  });
  assert.deepEqual(resolveTargetCoords({ plane: 1, x: 25, y: 19 }), {
    plane: 1,
    x: 25,
    y: 19,
  });
});

test("extractFieldCells extracts intact wall_cells and gate_cells from BattleView field", () => {
  const walls = new Array(16).fill(0);
  const gates = new Array(16).fill(0);
  walls[1 * 4 + 2] = 1; // (2, 1)
  walls[2 * 4 + 3] = 1; // (3, 2)
  gates[1 * 4 + 2] = 1; // (2, 1)
  const cells = extractFieldCells({
    width: 4,
    height: 4,
    walls,
    gates,
    obstacles: new Array(16).fill(0),
    rough: new Array(16).fill(0),
  } as unknown as Parameters<typeof extractFieldCells>[0]);
  assert.deepEqual(cells.wall_cells, [
    { x: 2, y: 1 },
    { x: 3, y: 2 },
  ]);
  assert.deepEqual(cells.gate_cells, [{ x: 2, y: 1 }]);
});

test("coreSpecialName maps 1-based special codes to short names", () => {
  assert.equal(coreSpecialName(0), null);
  assert.equal(coreSpecialName(9), "silver");
  assert.equal(coreSpecialName(10), "starquartz");
  assert.equal(coreSpecialName(999), null);
});

test("coreSpecialEffects returns yield/effect metadata for 1-based special codes", () => {
  assert.equal(coreSpecialEffects(0), null);
  assert.equal(coreSpecialEffects(999), null);
  assert.deepEqual(coreSpecialEffects(2), { unitCostPct: -10, outpostGrowth: 10 });
  assert.deepEqual(coreSpecialEffects(5), { unitCostPct: -5, outpostGrowth: 5 });
  assert.deepEqual(coreSpecialEffects(6), { power: 1, weaponGrade: 2, outpostGrowth: 10 });
  assert.deepEqual(coreSpecialEffects(8), {
    dispelsCursesWith: [
      "core:building/shrine",
      "core:building/temple",
      "core:building/scholars-guild",
      "core:building/beastkeepers-guild",
    ],
  });
  assert.deepEqual(coreSpecialEffects(9), { gold: 2, outpostGrowth: 5 });
  assert.deepEqual(coreSpecialEffects(11), { maxSize: 2 });
  assert.deepEqual(extractSpecialEffects({ food: 2, foodTenths: 20, maxSize: 2 }), {
    food: 2,
    foodTenths: 20,
    maxSize: 2,
  });
  assert.equal(extractSpecialEffects({ food: 0, foodTenths: 0, maxSize: 0 }), null);
});

test("explainRefusal distinguishes NotAWall and OutOfRange", () => {
  assert.match(explainRefusal({ core: "NotAWall" }), /no standing wall/);
  assert.match(explainRefusal({ core: "OutOfRange" }), /out of range/);
});

test("checkMoveOscillation catches multi-step paths revisiting coastal dead-end waypoints", () => {
  const hist = {
    lastFrom: "12,10",
    lastTurn: 2,
    visitCounts: new Map([
      ["10,10", 1],
      ["11,10", 2],
      ["12,10", 1],
    ]),
  };
  assert.equal(
    checkMoveOscillation(
      hist,
      { x: 11, y: 11 },
      [
        { plane: 0, x: 11, y: 11 },
        { plane: 0, x: 11, y: 10 },
        { plane: 0, x: 10, y: 9 },
      ],
      { toward: true, turn: 3 },
    ),
    true,
  );
});

test("collectDisbandedUnits extracts own wizard UnitDisbanded details", () => {
  const events = [
    { t: "PhaseRaised", raw: { t: "PhaseRaised" } },
    { t: "UnitDisbanded", raw: { t: "UnitDisbanded", unit: 413, wizard: 419, shortfall: true } },
    { t: "UnitDisbanded", raw: { t: "UnitDisbanded", unit: 999, wizard: 420, shortfall: true } },
    { t: "UnitDisbanded", raw: { t: "UnitDisbanded", unit: 414, wizard: 419, shortfall: false } },
  ];
  assert.deepEqual(collectDisbandedUnits(events, 419), [
    { unit: 413, wizard: 419, reason: "insufficient gold or mana for upkeep" },
    { unit: 414, wizard: 419, reason: "disbanded by owner" },
  ]);
  assert.deepEqual(collectDisbandedUnits(events, null).length, 3);
});

test("checkMoveOscillation catches 4-tile loops on first revisit", () => {
  const hist = {
    lastFrom: "22,17",
    lastTurn: 4,
    visitCounts: new Map([
      ["20,17", 1],
      ["21,18", 1],
      ["22,17", 1],
    ]),
  };
  assert.equal(
    checkMoveOscillation(
      hist,
      { x: 21, y: 16 },
      [
        { plane: 0, x: 21, y: 16 },
        { plane: 0, x: 20, y: 17 },
      ],
      { toward: true, turn: 5 },
    ),
    true,
  );
});

test("summariseBattle returns null when no battle is active", () => {
  assert.equal(summariseBattle(null, { acts: [] } as never), null);
});

test("formatDecision surfaces top-level price and offer metadata on mercenary/hero/merchant offers", () => {
  const merc = formatDecision({
    id: 42,
    kind: "core:decision/mercenary",
    parts: [
      ["core:offer/wizard", ["1"]],
      ["core:offer/record", ["core:unit/starwardens"]],
      ["core:offer/count", ["2"]],
      ["core:offer/level", ["2"]],
      ["core:offer/xp", ["60"]],
      ["core:offer/price", ["768"]],
    ],
  } as never);
  assert.equal(merc.price, 768);
  assert.equal(merc.unit, "core:unit/starwardens");
  assert.equal(merc.count, 2);
  assert.equal(merc.level, 2);
  assert.equal(merc.xp, 60);

  const hero = formatDecision({
    id: 43,
    kind: "core:decision/hero",
    parts: [
      ["core:offer/record", ["core:unit/hero-dain"]],
      ["core:offer/level", ["1"]],
      ["core:offer/price", ["100"]],
    ],
  } as never);
  assert.equal(hero.price, 100);
  assert.equal(hero.unit, "core:unit/hero-dain");
});

test("enrichArmies adds name and type to heroes entries", () => {
  const enriched = enrichArmies({
    units: [
      { id: 101, record: "core:unit/hero-dain" },
      { id: 102, record: "core:unit/hero-fenris" },
    ],
    heroes: [
      { id: 101, record: "core:unit/hero-dain", xp: 0, level_label: "Hero", slots: [], abilities: [] },
      { id: 102, record: null, xp: 20, level_label: "Hero", slots: [], abilities: [] },
    ],
    items: [],
    upkeep: 0,
    vault_cap: 4,
    hero_limit: 6,
  }) as { heroes: Array<{ id: number; type?: string | null; name?: string | null }> };
  assert.equal(enriched.heroes[0]?.type, "core:unit/hero-dain");
  assert.equal(enriched.heroes[0]?.name, "hero-dain");
  assert.equal(enriched.heroes[1]?.type, "core:unit/hero-fenris");
  assert.equal(enriched.heroes[1]?.name, "hero-fenris");
});

test("annotateCityRefusal and explainRefusal clarify Engaged on cities and magic split refusals", () => {
  const cityRes = annotateCityRefusal(320, {
    accepted: false,
    refused: { core: { Engaged: 320 } },
    reason: explainRefusal({ core: { Engaged: 320 } }),
  });
  assert.match(cityRes.reason ?? "", /city 320.*engaged\/under siege.*battle_act/i);
  assert.match(explainRefusal({ core: { Engaged: 320 } }), /city siege/i);
  assert.match(explainRefusal({ core: "ShareOutOfRange" }), /0 and 1000.*per-mille/i);
  assert.match(explainRefusal({ core: { SliderLocked: "research" } }), /research.*locked/i);
  assert.match(explainRefusal({ core: "NoFreeSlider" }), /unlocked magic slider/i);
  assert.match(explainRefusal({ core: { UnknownMagicSlider: "foo" } }), /mana.*research.*skill/i);
});

test("Round 65-A: scopeSeatEvents preserves CityDestroyed and neutral capture hooks for pre-turn cities", () => {
  const events = [
    { seq: "10", t: "CityDestroyed", raw: { city: 406 } },
    { seq: "10", t: "OutpostLost", raw: { city: 407 } },
    { seq: "10", t: "CityDestroyed", raw: { city: 999 } },
    { seq: "10", t: "HookRaised", raw: { hook: "city.neutralCapture" } },
    { seq: "10", t: "HookRaised", raw: { hook: "wizard.cityLost" } },
    { seq: "10", t: "GameEnded", raw: { wizard: 283, victory: false } },
  ];
  const scoped = scopeSeatEvents(events, [{ id: 406 }, { id: 407 }], 283, 0, events, true);
  assert.deepEqual(scoped, [
    "CityDestroyed",
    "OutpostLost",
    "HookRaised",
    "HookRaised",
    "GameEnded",
  ]);
});

test("Round 67-A: isFogDetourAway catches fog-crossing paths that move farther from target", () => {
  const origin = { x: 17, y: 13 };
  const target = { x: 13, y: 10 };
  const fogPathAway = [
    { plane: 0, x: 17, y: 13 },
    { plane: 0, x: 19, y: 16 },
    { plane: 0, x: 23, y: 20 },
  ];
  const fogPathCloser = [
    { plane: 0, x: 17, y: 13 },
    { plane: 0, x: 15, y: 12 },
  ];
  const explored = new Set(["0,17,13", "0,15,12"]);
  const isExplored = (s: { plane: number; x: number; y: number }) =>
    explored.has(`${s.plane},${s.x},${s.y}`);

  assert.equal(isFogDetourAway(fogPathAway, origin, target, 60, isExplored), true);
  assert.equal(isFogDetourAway(fogPathCloser, origin, target, 60, isExplored), false);
  assert.equal(isFogDetourAway(fogPathAway, origin, target, 60, () => true), false);
});

test("Audit C: item_action description only cites valid core itemTypes/itemPowers and en.json spell descs match rules", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const root = path.resolve(process.cwd(), "../..");
  const serverSrc = fs.readFileSync(path.join(root, "packages/agent-mcp/src/server.ts"), "utf8");
  const itemTypes = new Set(
    (JSON.parse(fs.readFileSync(path.join(root, "data/core-content/content/item-types.json"), "utf8")) as { id: string }[]).map(
      (x) => x.id,
    ),
  );
  const itemPowers = new Set(
    (JSON.parse(fs.readFileSync(path.join(root, "data/core-content/content/item-powers.json"), "utf8")) as { id: string }[]).map(
      (x) => x.id,
    ),
  );
  for (const m of serverSrc.matchAll(/core:itemType\/[a-z0-9-]+/g)) {
    assert.ok(itemTypes.has(m[0]), `server.ts references unknown itemType ${m[0]}`);
  }
  for (const m of serverSrc.matchAll(/core:itemPower\/[a-z0-9-]+/g)) {
    assert.ok(itemPowers.has(m[0]), `server.ts references unknown itemPower ${m[0]}`);
  }
  const en = JSON.parse(fs.readFileSync(path.join(root, "packages/i18n/en.json"), "utf8")) as Record<string, string>;
  assert.match(en["core/spell/blur/desc"], /all friendly units/i);
  assert.doesNotMatch(en["core/spell/giant-strength/desc"], /for the battle/i);
  assert.doesNotMatch(en["core/spell/stone-skin/desc"], /for the battle/i);
  assert.match(en["core/spell/enchant-road/desc"], /roads/i);
  assert.match(en["core/spell/spell-ward/desc"], /chosen realm/i);
});

test("A-626: server.ts documents battle_act cast.item and BattleInfoView.item_charges", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const root = path.resolve(process.cwd(), "../..");
  const serverSrc = fs.readFileSync(path.join(root, "packages/agent-mcp/src/server.ts"), "utf8");
  assert.match(serverSrc, /item_charges/);
  assert.match(serverSrc, /cast:[\s\S]*item:/);
});

test("event details name the town and unit behind an event, and another wizard's loss is left out", () => {
  const events = [
    { seq: "1", t: "CityLost", raw: { t: "CityLost", city: 4, wizard: 7, destroyed: true } },
    { seq: "1", t: "CityLost", raw: { t: "CityLost", city: 5, wizard: 8, destroyed: false } },
    { seq: "1", t: "UnitDisbanded", raw: { t: "UnitDisbanded", unit: 9, wizard: 7, shortfall: true } },
    { seq: "1", t: "PhaseRaised", raw: { t: "PhaseRaised", phase: "x" } },
  ];
  const scoped = scopeEvents(events, [], 7, 0);
  const names = { cities: new Map([[4, "Quietwater"]]), units: new Map([[9, "core:unit/swordsmen"]]) };
  assert.deepEqual(detailEvents(scoped, names), [
    { t: "CityLost", city: 4, wizard: 7, destroyed: true, cityName: "Quietwater" },
    { t: "UnitDisbanded", unit: 9, wizard: 7, shortfall: true, unitType: "core:unit/swordsmen" },
  ]);
});
