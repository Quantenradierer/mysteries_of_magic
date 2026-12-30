// Tool implementations for agent-mcp (T-899): thin formatting, command builders, and headless
// PNG snapshots over ViewClient + OnlineSocket queries. Zero rule logic lives here.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { explainRefusal } from "./refusals";
import {
  builders,
  QueryTimeoutError,
  type Act,
  type BattleInfoView,
  type BattleView,
  type CityView,
  type Command,
  type DecisionRow,
  type DiploOffer,
  type DiploTerms,
  type ExplainQuery,
  type ItemDesign,
  type LegalActs,
  type Order,
  type QuoteView,
  type SeatQuery,
  type TileInfoView,
  type TileRef,
  type TurnStateView,
} from "client-sdk";
import { renderBattlePng, renderMapPng } from "./png";
import { writeScript } from "./script";
import * as session from "./session";
import { REPO_ROOT } from "./view-wasm";

const LIST_CAP = 40;
const PATH_CAP = 30;
export const MAX_RADIUS = 12;

export function jsonText(value: unknown): string {
  return JSON.stringify(value, (_key, v) => (typeof v === "bigint" ? v.toString() : v));
}

function capped<T>(items: readonly T[], cap = LIST_CAP): { total: number; items: T[] } {
  return { total: items.length, items: items.slice(0, cap) };
}

const NEUTRAL_SEAT = 0xffffffff;

export function formatBattleSideSeat(seat: number): number | null {
  return seat >= NEUTRAL_SEAT ? null : seat;
}

export function summariseBattle(view: BattleView | null, legal: LegalActs) {
  if (!view) return null;
  const combatants = capped(view.combatants);
  return {
    battle: view.battle,
    at: { x: view.x, y: view.y },
    turn: view.turn,
    activeSide: view.active,
    field: { width: view.field.width, height: view.field.height },
    sides: view.sides.map((s) => ({ seat: formatBattleSideSeat(s.seat), units: s.units })),
    combatants,
    legalActs: legal.acts.length,
  };
}

type EnchantSummary = {
  id: number;
  record: string;
  spell?: string;
  upkeep: number;
  cancel: boolean;
};

type ArmyUnitSummary = {
  id: number;
  record?: string | null;
  hp: number;
  max_hp: number;
  upkeep: number;
  food_upkeep: number;
  mana_upkeep: number;
  hero: boolean;
  status: string;
  level_label?: string | null;
  enchantments?: EnchantSummary[];
};

function shortUnitName(record: string | null | undefined): string | null {
  if (!record) return null;
  const idx = record.lastIndexOf("/");
  return idx >= 0 ? record.slice(idx + 1) : record;
}

async function enrichUnits(
  seat: number,
  sumUnits: ReturnType<ReturnType<typeof session.seatConn>["view"]["seatSummary"]>["units"],
  armies: ArmyUnitSummary[] | null | undefined,
  piecesUnits: ReturnType<ReturnType<typeof session.seatConn>["view"]["mapPieces"]>["units"],
) {
  const armyById = new Map((armies ?? []).map((u) => [u.id, u]));
  const pieceById = new Map(piecesUnits.filter((u) => u.mine).map((u) => [u.id, u]));
  const settlerTiles = new Map<string, { plane: number; x: number; y: number }>();
  for (const u of sumUnits) {
    if (u.actions.length > 0 || u.moves_left <= 0) continue;
    const record = armyById.get(u.id)?.record ?? pieceById.get(u.id)?.record ?? null;
    if (!record?.includes("settler")) continue;
    const key = `${u.plane},${u.x},${u.y}`;
    if (!settlerTiles.has(key)) settlerTiles.set(key, { plane: u.plane, x: u.x, y: u.y });
  }
  const canFoundByTile = new Map<string, boolean>();
  if (settlerTiles.size > 0) {
    const entries = [...settlerTiles.entries()];
    const answered = await Promise.all(
      entries.map(([, t]) =>
        session.seatQuery<TileInfoView | null>(seat, { q: "Tile", ...t }).catch(() => null),
      ),
    );
    entries.forEach(([key], i) => {
      canFoundByTile.set(key, answered[i]?.can_found === true);
    });
  }
  return sumUnits.map((u) => {
    const army = armyById.get(u.id);
    const piece = pieceById.get(u.id);
    const record = army?.record ?? piece?.record ?? null;
    const actions = [...u.actions];
    if (
      actions.length === 0 &&
      u.moves_left > 0 &&
      record?.includes("settler") &&
      canFoundByTile.get(`${u.plane},${u.x},${u.y}`) === true
    ) {
      actions.push({ t: "Build" } as (typeof actions)[number]);
    }
    return {
      ...u,
      type: record,
      name: shortUnitName(record),
      hp: army?.hp ?? null,
      max_hp: army?.max_hp ?? null,
      upkeep: army?.upkeep ?? null,
      food_upkeep: army?.food_upkeep ?? null,
      mana_upkeep: army?.mana_upkeep ?? null,
      hero: army?.hero ?? false,
      status: army?.status ?? null,
      level_label: army?.level_label ?? null,
      ...(army?.enchantments
        ? {
            enchantments: army.enchantments.map((e) => ({
              ...e,
              spell: e.spell ?? e.record,
            })),
          }
        : {}),
      actions,
      _conn: undefined,
    };
  });
}

export async function getState(opts: { seat: number; detail?: "brief" | "full" }) {
  const conn = session.seatConn(opts.seat);
  const full = opts.detail === "full";
  const cap = full ? LIST_CAP : 10;
  const sum = conn.view.seatSummary();
  const pieces = conn.view.mapPieces();
  const view = conn.view.battleView();
  const legal = conn.view.legalActs();
  const [turnState, decisions, magic, tax, armies] = await Promise.all([
    session.seatQuery<TurnStateView>(opts.seat, { q: "TurnState" }),
    session.seatQuery<DecisionRow[]>(opts.seat, { q: "Decisions" }),
    session.seatQuery<{ researching?: string | null; banished?: boolean; defeated?: boolean }>(opts.seat, { q: "Magic" }).catch(() => null),
    session.seatQuery<{ gold?: number; upkeep?: number }>(opts.seat, { q: "Tax" }).catch(() => null),
    session.seatQuery<{ units?: ArmyUnitSummary[] }>(opts.seat, { q: "Armies" }).catch(() => null),
  ]);
  const units = await enrichUnits(opts.seat, sum.units, armies?.units, pieces.units);

  const foes = [
    ...pieces.units.filter((u) => !u.mine).map((u) => ({ kind: "unit", id: u.id, plane: u.plane, x: u.x, y: u.y, record: u.record ?? null })),
    ...pieces.cities.filter((c) => !c.mine).map((c) => ({ kind: "city", id: c.id, name: c.name ?? null, plane: c.plane, x: c.x, y: c.y })),
  ];
  const sites = capped(pieces.sites, cap);
  const cityBuilds = await session.ownCityBuilds(conn);
  const goldNet = tax && typeof tax.gold === "number" && typeof tax.upkeep === "number"
    ? { treasury: sum.gold, net: tax.gold - tax.upkeep }
    : undefined;
  const myWizard = sum.wizard ?? null;
  const recentRawEvents = conn.events.slice(-50);
  session.rememberNames(conn);
  const scoped = session.scopeEvents(
    recentRawEvents,
    sum.cities,
    myWizard,
    opts.seat,
    conn.events,
  );
  const scopedEvents = scoped.map((e) => e.t);
  const eventDetails = session.detailEvents(scoped, conn.names);
  const disbandedUnits = session.collectDisbandedUnits(recentRawEvents, myWizard);
  const gameEndedEvents = [...conn.events].reverse().filter((e) => e.t === "GameEnded");
  const gameEndedEvent =
    (myWizard !== null
      ? gameEndedEvents.find((e) => (e.raw as { wizard?: number } | undefined)?.wizard === myWizard)
      : undefined) ??
    gameEndedEvents.find((e) => (e.raw as { victory?: boolean } | undefined)?.victory === true);
  const defeated =
    Boolean(magic?.defeated) ||
    Boolean(
      gameEndedEvent &&
        (gameEndedEvent.raw as { wizard?: number; victory?: boolean } | undefined)?.wizard === myWizard &&
        (gameEndedEvent.raw as { victory?: boolean } | undefined)?.victory === false,
    );
  const gameOver = gameEndedEvent
    ? { ended: true, event: gameEndedEvent }
    : defeated
      ? { ended: true, defeated: true, event: null }
      : null;
  const isBetweenTurns = turnState?.battle_policy === "between_turns";
  const pending = session.collectPending({
    events: scopedEvents,
    decisions: (decisions ?? []).map((d) => ({ id: d.id, kind: d.kind })),
    cities: cityBuilds,
    units,
    battleActive: !isBetweenTurns && view !== null,
    hasResearchTarget: magic ? Boolean(magic.researching) : undefined,
    gold: goldNet,
    gameEnded: Boolean(gameEndedEvent) || defeated,
  });
  return {
    seat: conn.seat,
    game: conn.game,
    turn: sum.turn,
    turnState,
    wizard: myWizard,
    banished: Boolean(magic?.banished),
    defeated,
    gameOver,
    gold: sum.gold,
    mana: sum.mana,
    mapSize: {
      width: sum.width,
      height: sum.height,
      planes: sum.planes,
      seats: Math.max(sum.seats, session.gameSeatCount(conn.game)),
    },
    units: capped(
      units.map(({ _conn: _, ...u }) =>
        full
          ? u
          : {
              id: u.id,
              type: u.type,
              name: u.name,
              plane: u.plane,
              x: u.x,
              y: u.y,
              moves_left: u.moves_left,
              hp: u.hp,
              max_hp: u.max_hp,
              upkeep: u.upkeep,
              food_upkeep: u.food_upkeep,
              mana_upkeep: u.mana_upkeep,
              hero: u.hero,
              status: u.status,
              standing_order: u.standing_order ?? null,
              turn_order: u.turn_order ?? null,
              actions: u.actions,
            },
      ),
      cap,
    ),
    cities: capped(sum.cities, cap),
    foes: capped(foes, cap),
    sites,
    decisions: capped((decisions ?? []).map(formatDecision), cap),
    battle: isBetweenTurns ? null : summariseBattle(view, legal),
    batches: conn.batches,
    seq: conn.seq,
    hash: conn.hash,
    events: session.collapseEvents(scopedEvents),
    ...(eventDetails.length > 0 ? { eventDetails } : {}),
    ...(disbandedUnits.length > 0 ? { disbandedUnits } : {}),
    pending,
    refusals: { count: conn.refused, last: conn.lastRefusal },
  };
}

export interface TileUnitSummary {
  id: number;
  mine: boolean;
  record: string | null;
}

/**
 * Index visible units on `plane` by `"x,y"`, preferring an identified unit (`record !== null`) over
 * trailing fogged stack members whose `record` is `null` (so `view_map` legend shows the lead unit).
 */
export function buildTileUnitMap(
  units: readonly { id: number; plane: number; x: number; y: number; mine: boolean; record?: string | null }[],
  plane: number,
): Map<string, TileUnitSummary> {
  const unitMap = new Map<string, TileUnitSummary>();
  for (const u of units) {
    if (u.plane !== plane) continue;
    const key = `${u.x},${u.y}`;
    const record = u.record ?? null;
    const prev = unitMap.get(key);
    if (!prev || (!prev.record && record !== null)) {
      unitMap.set(key, { id: u.id, mine: u.mine, record });
    }
  }
  return unitMap;
}

export async function viewMap(opts: {
  seat: number;
  plane?: number;
  x?: number;
  y?: number;
  radius?: number;
}) {
  const { x: cx, y: cy } = opts;
  if ((cx === undefined) !== (cy === undefined)) {
    throw new Error("view_map needs both x and y, or neither for the whole map");
  }
  const conn = session.seatConn(opts.seat);
  if (cx !== undefined && cy !== undefined && (cx >= conn.width || cy >= conn.height)) {
    throw new Error(`view_map: (${cx},${cy}) is off the map; x is 0..${conn.width - 1}, y is 0..${conn.height - 1}`);
  }
  const plane = opts.plane ?? 0;
  const radius = Math.min(opts.radius ?? 5, MAX_RADIUS);
  const pieces = conn.view.mapPieces();
  const unitMap = buildTileUnitMap(pieces.units, plane);
  const cityMap = new Map<string, { id: number; mine: boolean; name: string | null }>();
  for (const c of pieces.cities) {
    if (c.plane === plane) cityMap.set(`${c.x},${c.y}`, { id: c.id, mine: c.mine, name: c.name ?? null });
  }
  const siteMap = new Map<string, (typeof pieces.sites)[number]>();
  for (const s of pieces.sites) {
    if (s.plane === plane) siteMap.set(`${s.x},${s.y}`, s);
  }
  const riverSet = new Set<number>();
  for (const [idx, flags] of pieces.marks) {
    if ((flags & 8) !== 0) riverSet.add(idx);
  }

  const wrapX = (x: number) => (conn.wrapX ? ((x % conn.width) + conn.width) % conn.width : x);
  const planeOffset = plane * conn.width * conn.height;
  // Without a centre the window is the whole plane; with one it is clipped to the map.
  const span = radius * 2 + 1;
  const range = (from: number, length: number) => Array.from({ length }, (_, i) => from + i);
  const columns =
    cx === undefined
      ? range(0, conn.width)
      : conn.wrapX
        ? range(cx - radius, Math.min(span, conn.width)).map(wrapX)
        : range(cx - radius, span).filter((x) => x >= 0 && x < conn.width);
  const lines =
    cy === undefined ? range(0, conn.height) : range(cy - radius, span).filter((y) => y >= 0 && y < conn.height);
  const rows: { y: number; cells: string[] }[] = [];
  const legend: {
    kind: string;
    record?: string;
    lairType?: string;
    id?: number;
    name?: string | null;
    x: number;
    y: number;
    visible?: boolean;
  }[] = [];
  const rivers: { x: number; y: number }[] = [];
  const seenTerrains = new Map<number, string>();

  for (const wy of lines) {
    const cells: string[] = [];
    for (const wx of columns) {
      const idx = planeOffset + wy * conn.width + wx;
      const t = conn.terrain.get(idx);
      if (t === undefined) {
        cells.push("??");
        continue;
      }
      if (!seenTerrains.has(t)) {
        const tName = session.coreTerrainName(t);
        if (tName) seenTerrains.set(t, tName);
      }
      if (riverSet.has(idx)) {
        rivers.push({ x: wx, y: wy });
      }
      const vis = conn.visible.has(idx);
      const key = `${wx},${wy}`;
      const c = cityMap.get(key);
      const u = unitMap.get(key);
      const s = siteMap.get(key);
      if (c) {
        cells.push(c.mine ? "C*" : "C!");
        legend.push({ kind: c.mine ? "own-city" : "foe-city", id: c.id, name: c.name, x: wx, y: wy });
      } else if (u) {
        cells.push(u.mine ? "U*" : "U!");
        legend.push({ kind: u.mine ? "own-unit" : "foe-unit", id: u.id, name: u.record, x: wx, y: wy });
        if (s) {
          legend.push({
            kind: s.kind,
            ...(s.record ? { record: s.record } : {}),
            ...(s.lair_type ? { lairType: s.lair_type } : {}),
            x: wx,
            y: wy,
            visible: vis,
          });
        }
      } else if (s) {
        cells.push(s.kind.startsWith("node-") ? "N+" : s.kind === "tower" ? "Tw" : "Lr");
        legend.push({
          kind: s.kind,
          ...(s.record ? { record: s.record } : {}),
          ...(s.lair_type ? { lairType: s.lair_type } : {}),
          x: wx,
          y: wy,
          visible: vis,
        });
      } else {
        cells.push(`${vis ? "." : "~"}${t}`);
      }
    }
    rows.push({ y: wy, cells });
  }

  // Pad every cell to one width so the x header lines up with its column.
  const cellWidth = Math.max(...columns.map((x) => String(x).length), ...rows.flatMap((r) => r.cells.map((c) => c.length)));
  const gridLine = (label: string, cells: string[]) =>
    `${label.padStart(3, " ")}: ${cells.map((c) => c.padStart(cellWidth, " ")).join(" ")}`;
  const grid = [gridLine("y\\x", columns.map(String)), ...rows.map((r) => gridLine(String(r.y), r.cells))];

  const terrainNames = Object.fromEntries([...seenTerrains.entries()].sort((a, b) => a[0] - b[0]));
  const terrainKey = Object.entries(terrainNames)
    .map(([code, name]) => `${code}:${name}`)
    .join(" ");

  return {
    plane,
    mapSize: { width: conn.width, height: conn.height, wrapX: conn.wrapX },
    ...(cx === undefined ? { wholeMap: true } : { center: { x: cx, y: cy }, radius }),
    grid,
    legend: capped(legend, cx === undefined ? legend.length : undefined),
    rivers,
    terrainNames,
    key:
      "?? unexplored | .N visible terrain N | ~N explored fog | C*/C! own/foe city | U*/U! own/foe unit | N+/Tw/Lr site" +
      (terrainKey ? ` | terrains: ${terrainKey}` : ""),
  };
}

export type NoPathReasonCode =
  | "unknown-unit"
  | "no-moves"
  | "blocked-by-foe"
  | "fogged"
  | "impassable"
  | "MixedStack"
  | "no-cross-plane-route"
  | "no-route-within-known-map";

export interface NoPathDiagnosis {
  reasonCode: NoPathReasonCode;
  reason: string;
  nearestReachable: { x: number; y: number; steps: number } | null;
}

function relevantMoveUnits(
  units: number[],
  piecesUnits: { id: number; record?: string | null }[],
): number[] {
  const sailing = session.coreSailingUnits();
  const shipIds = units.filter((id) => {
    const rec = piecesUnits.find((u) => u.id === id)?.record;
    return rec !== undefined && rec !== null && sailing.has(rec);
  });
  return shipIds.length > 0 ? shipIds : units;
}

export function stackMovesLeft(
  units: number[],
  piecesUnits: { id: number; record?: string | null }[],
  sumUnits: { id: number; moves_left: number }[],
  fallback = 0,
): number {
  const relevant = relevantMoveUnits(units, piecesUnits);
  return Math.min(
    ...relevant.map((id) => sumUnits.find((u) => u.id === id)?.moves_left ?? fallback),
  );
}

export function isNoMovePointsRefusal(refused: unknown): boolean {
  return (
    typeof refused === "object" &&
    refused !== null &&
    (refused as { core?: unknown }).core === "NoMovePoints"
  );
}

export function resolveNoMovePointsReason(
  units: number[],
  piecesUnits: { id: number; record?: string | null }[],
  sumUnits: { id: number; moves_left: number }[],
  defaultReason: string,
): string {
  const relevant = relevantMoveUnits(units, piecesUnits);
  const hasZero = relevant.some((id) => {
    const u = sumUnits.find((su) => su.id === id);
    return u !== undefined && u.moves_left <= 0;
  });
  if (!hasZero) return defaultReason;
  return formatNoMovesReason(relevant, sumUnits, relevant[0] ?? units[0]!);
}

export function formatNoMovesReason(
  ids: number[],
  sumUnits: { id: number; moves_left: number }[],
  fallbackUnitId: number,
): string {
  const zeroUnits = ids.filter((id) => {
    const u = sumUnits.find((su) => su.id === id);
    return u !== undefined && u.moves_left <= 0;
  });
  const blamed = zeroUnits.length > 0 ? zeroUnits : [fallbackUnitId];
  return blamed.length === 1
    ? `unit ${blamed[0]} has 0 moves left this turn`
    : `units ${blamed.join(", ")} have 0 moves left this turn`;
}

export async function diagnoseNoPath(
  seat: number,
  unitIdOrIds: number | number[],
  to: { plane?: number; x: number; y: number },
  opts?: { toward?: boolean },
): Promise<NoPathDiagnosis> {
  const ids = Array.isArray(unitIdOrIds) ? unitIdOrIds : [unitIdOrIds];
  const unitId = ids[0]!;
  const conn = session.seatConn(seat);
  const sum = conn.view.seatSummary();
  const pieces = conn.view.mapPieces();
  const unitPiece = pieces.units.find((u) => u.id === unitId);
  const unitSum = sum.units.find((u) => u.id === unitId);
  if (!unitPiece && !unitSum) {
    return {
      reasonCode: "unknown-unit",
      reason: `unit ${unitId} is not visible or does not belong to seat ${seat}`,
      nearestReachable: null,
    };
  }
  const fromPlane = unitPiece?.plane ?? unitSum?.plane ?? 0;
  const plane = to.plane ?? fromPlane;
  const crossPlane = plane !== fromPlane;
  const from = { x: unitPiece?.x ?? unitSum!.x, y: unitPiece?.y ?? unitSum!.y };
  const sailing = session.coreSailingUnits();
  const isShipInPieces = ids.some((id) => {
    const rec = pieces.units.find((u) => u.id === id)?.record;
    return rec !== undefined && rec !== null && sailing.has(rec);
  });
  const effectiveMovesLeft = stackMovesLeft(ids, pieces.units, sum.units, 4);
  const radius = Math.max(6, Math.ceil(effectiveMovesLeft / 2) + 4);
  const previewFn =
    ids.length > 1 && typeof conn.view.stackPathPreview === "function"
      ? (x: number, y: number) => conn.view.stackPathPreview(ids, x, y)
      : (x: number, y: number) => conn.view.pathPreview(unitId, x, y);
  const closest = crossPlane
    ? null
    : findClosestReachableStep(
        from,
        to,
        { width: sum.width, height: sum.height },
        radius,
        previewFn,
      );
  const nearestReachable = closest
    ? { x: closest.x, y: closest.y, steps: closest.path.length }
    : null;

  const hasRelevantUnit = ids.some((id) => sum.units.some((u) => u.id === id));
  if (hasRelevantUnit && effectiveMovesLeft <= 0) {
    return {
      reasonCode: "no-moves",
      reason: formatNoMovesReason(ids, sum.units, unitId),
      nearestReachable,
    };
  }
  const foeOnTile =
    pieces.units.some((u) => !u.mine && u.plane === plane && u.x === to.x && u.y === to.y) ||
    pieces.cities.some((c) => !c.mine && c.plane === plane && c.x === to.x && c.y === to.y);
  if (foeOnTile) {
    return {
      reasonCode: "blocked-by-foe",
      reason: `target tile (${to.x}, ${to.y}) is occupied by a hostile unit or city`,
      nearestReachable,
    };
  }
  const tile = await session
    .seatQuery<{ explored?: boolean; terrain?: number; blocker?: unknown }>(seat, {
      q: "Tile",
      plane,
      x: to.x,
      y: to.y,
    })
    .catch(() => null);
  if (tile?.explored === false) {
    return {
      reasonCode: "fogged",
      reason: opts?.toward
        ? `target tile (${to.x}, ${to.y}) is unexplored/fogged and no closer reachable tile was found; unit cannot leave its tile`
        : `target tile (${to.x}, ${to.y}) is unexplored/fogged; move adjacent or use toward: true to reveal it`,
      nearestReachable,
    };
  }
  const armies = isShipInPieces
    ? null
    : await session
        .seatQuery<{ units?: { id: number; record?: string | null }[] }>(seat, { q: "Armies" })
        .catch(() => null);
  const hasShip =
    isShipInPieces ||
    ids.some((id) => {
      const rec = armies?.units?.find((u) => u.id === id)?.record ?? null;
      return rec !== null && sailing.has(rec);
    });
  const hasLand =
    ids.length > 1 &&
    ids.some((id) => {
      const piece = pieces.units.find((u) => u.id === id);
      const rec = piece?.record ?? armies?.units?.find((u) => u.id === id)?.record ?? null;
      return rec !== null && !sailing.has(rec);
    });
  const isShip = hasShip;
  if (hasShip && hasLand && tile?.terrain === session.coreOceanCode()) {
    return {
      reasonCode: "MixedStack",
      reason:
        "cannot move ships and land units together in the same stack; move them separately (or board via move_units { to } onto the ship)",
      nearestReachable,
    };
  }
  const isNotLand =
    typeof tile?.blocker === "object" &&
    tile.blocker !== null &&
    "core" in tile.blocker &&
    (tile.blocker as { core?: string }).core === "NotLand";
  if ((isNotLand || tile?.terrain === session.coreOceanCode()) && !isShip) {
    return {
      reasonCode: "impassable",
      reason: `target tile (${to.x}, ${to.y}) is water or impassable terrain; land units can only enter water by boarding a friendly ship`,
      nearestReachable,
    };
  }
  if (isShip && tile?.terrain !== undefined && tile.terrain !== session.coreOceanCode()) {
    return {
      reasonCode: "impassable",
      reason: `target tile (${to.x}, ${to.y}) is land; a ship or sailing stack cannot enter land (move the land unit alone to disembark)`,
      nearestReachable,
    };
  }
  if (crossPlane) {
    return {
      reasonCode: "no-cross-plane-route",
      reason: `no legal cross-plane route from (plane ${fromPlane}, ${from.x}, ${from.y}) to (plane ${plane}, ${to.x}, ${to.y}); cross-plane movement requires a cleared Planar Spire, Planar Travel, or Astral Gate`,
      nearestReachable,
    };
  }
  return {
    reasonCode: "no-route-within-known-map",
    reason: `no legal route within known map from (${from.x}, ${from.y}) to (${to.x}, ${to.y})`,
    nearestReachable,
  };
}

/** Resolves target coordinates from either `to: { plane?, x, y }` or top-level `plane?, x, y`. */
export function resolveTargetCoords(opts: {
  to?: { plane?: number; x: number; y: number };
  plane?: number;
  x?: number;
  y?: number;
}): { plane?: number; x: number; y: number } | undefined {
  if (opts.to) return opts.to;
  if (opts.x !== undefined && opts.y !== undefined) {
    return opts.plane !== undefined ? { plane: opts.plane, x: opts.x, y: opts.y } : { x: opts.x, y: opts.y };
  }
  if (opts.x !== undefined || opts.y !== undefined) {
    throw new Error("both `x` and `y` are required when passing top-level coordinates");
  }
  return undefined;
}

export async function previewPath(opts: {
  seat: number;
  unit: number;
  to?: { plane?: number; x: number; y: number };
  plane?: number;
  x?: number;
  y?: number;
}) {
  const target = resolveTargetCoords(opts);
  if (!target) {
    throw new Error("provide `to: { x, y }` or top-level `x, y` coordinates");
  }
  const conn = session.seatConn(opts.seat);
  const unitPiece = conn.view.mapPieces().units.find((u) => u.id === opts.unit);
  const unitSum = conn.view.seatSummary().units.find((u) => u.id === opts.unit);
  const unitPlane = unitPiece?.plane ?? unitSum?.plane ?? 0;
  const targetPlane = target.plane ?? unitPlane;
  const path =
    targetPlane !== unitPlane && typeof conn.view.pathPreviewTo === "function"
      ? conn.view.pathPreviewTo(opts.unit, targetPlane, target.x, target.y)
      : conn.view.pathPreview(opts.unit, target.x, target.y);
  if (!path) {
    const diag = await diagnoseNoPath(opts.seat, opts.unit, { ...target, plane: targetPlane });
    return {
      unit: opts.unit,
      reachable: false,
      cost: null,
      totalSteps: 0,
      path: [],
      ...diag,
    };
  }
  const crossesFog = path.path.some(
    (step) => !conn.terrain.has(step.plane * conn.width * conn.height + step.y * conn.width + step.x),
  );
  return {
    unit: opts.unit,
    reachable: true,
    crossesFog,
    cost: path.cost,
    totalSteps: path.path.length,
    path: path.path.slice(0, PATH_CAP),
    ...(crossesFog
      ? { note: "path crosses unexplored fog; terrain under fog is assumed passable until revealed" }
      : {}),
  };
}

export async function listCommands(opts: { seat: number }) {
  const conn = session.seatConn(opts.seat);
  const sum = conn.view.seatSummary();
  const pieces = conn.view.mapPieces();
  const legal = conn.view.legalActs();
  const armies = await session
    .seatQuery<{ units?: ArmyUnitSummary[] }>(opts.seat, { q: "Armies" })
    .catch(() => null);
  const units = await enrichUnits(opts.seat, sum.units, armies?.units, pieces.units);
  return {
    seat: opts.seat,
    wizard: sum.wizard ?? null,
    movableUnits: capped(
      units
        .filter((u) => legal.movable.includes(u.id))
        .map((u) => ({
          id: u.id,
          type: u.type,
          name: u.name,
          x: u.x,
          y: u.y,
          moves_left: u.moves_left,
          actions: u.actions,
        })),
    ),
    battle: legal.battle,
    battleActs: capped((legal.battle == null ? null : await session.seatQuery<LegalActs>(opts.seat, { q: "LegalActs" }))?.acts ?? legal.acts),
    commandTypes: Object.keys(builders),
  };
}

export async function querySeat(opts: { seat: number; query: SeatQuery }) {
  try {
    return await session.seatQuery(opts.seat, opts.query);
  } catch (err) {
    // an invalid SeatQuery used to hang forever; now it fails with a clear reason.
    const why =
      err instanceof QueryTimeoutError
        ? `no answer within ${err.timeoutMs} ms`
        : err instanceof Error
          ? err.message
          : String(err);
    throw new Error(
      `query_seat: the server could not answer query ${JSON.stringify(opts.query)} for seat ${opts.seat} (${why}) ` +
        `— the SeatQuery is likely invalid or the game is not live`,
    );
  }
}

export async function getCities(opts: { seat: number; city?: number }) {
  const conn = session.seatConn(opts.seat);
  const sum = conn.view.seatSummary();
  const ended = session.findGameEndedEvent(conn, sum.wizard ?? null);
  const endedVictory = (ended?.raw as { victory?: boolean } | undefined)?.victory;
  if (endedVictory === false) {
    throw new Error(explainRefusal({ core: "GameOver" }));
  }
  if (!ended && sum.cities.length === 0) {
    const magic = await session.seatQuery<{ defeated?: boolean }>(opts.seat, { q: "Magic" }).catch(() => null);
    if (magic?.defeated) {
      throw new Error(explainRefusal({ core: "GameOver" }));
    }
  }
  if (opts.city !== undefined) {
    const view = await session.seatQuery<CityView>(opts.seat, { q: "CityView", city: opts.city });
    if (view !== null && view.mine && !view.outpost && view.build === null) {
      return {
        ...view,
        note: unsetBuildNote("city_action"),
      };
    }
    return view;
  }
  return session.seatQuery(opts.seat, { q: "CitiesOverview" });
}

/**
 * Explain a `build: null` city (): the field means "unset", not an auto-pick — the rules
 * default (trade goods) applies at next upkeep unless production is set explicitly.
 */
export function unsetBuildNote(tool: string): string {
  return (
    "build: null means no build is set; the rules default (trade goods) applies at next upkeep. " +
    `Set production explicitly with ${tool} (action "set_build", item: "<build id>").`
  );
}

export function enrichArmies(armies: unknown): unknown {
  if (!armies || typeof armies !== "object") return armies;
  const obj = armies as {
    units?: Array<Record<string, unknown> & { id: number; record?: string | null; enchantments?: EnchantSummary[] }>;
    heroes?: Array<Record<string, unknown> & { id: number; record?: string | null }>;
  };
  const units = Array.isArray(obj.units)
    ? obj.units.map((u) =>
        Array.isArray(u.enchantments)
          ? {
              ...u,
              enchantments: u.enchantments.map((e) => ({
                ...e,
                spell: e.spell ?? e.record,
              })),
            }
          : u,
      )
    : obj.units;
  if (!Array.isArray(obj.heroes)) {
    return units !== obj.units ? { ...obj, units } : armies;
  }
  const unitRecordById = new Map(
    (Array.isArray(obj.units) ? obj.units : []).map((u) => [u.id, u.record ?? null]),
  );
  const heroes = obj.heroes.map((h) => {
    const record =
      (typeof h.record === "string" ? h.record : null) ??
      unitRecordById.get(h.id) ??
      null;
    return {
      ...h,
      type: (h.type as string | null | undefined) ?? record,
      name: (h.name as string | null | undefined) ?? shortUnitName(record),
    };
  });
  return { ...obj, ...(units !== obj.units ? { units } : {}), heroes };
}

export async function getArmies(opts: { seat: number; unit?: number }) {
  if (opts.unit !== undefined) return session.seatQuery(opts.seat, { q: "UnitView", unit: opts.unit });
  return enrichArmies(await session.seatQuery(opts.seat, { q: "Armies" }));
}

const TREATY_LABELS: Record<number, string> = {
  0: "None",
  1: "Wizard Pact",
  2: "Alliance",
  3: "War",
};

export function enrichMagicRelations(magic: unknown): unknown {
  if (!magic || typeof magic !== "object") return magic;
  const obj = magic as Record<string, unknown>;
  const mapList = (list: unknown[]) =>
    list.map((r) => {
      if (!r || typeof r !== "object") return r;
      const rel = r as Record<string, unknown>;
      const treaty = typeof rel.treaty === "number" ? rel.treaty : undefined;
      const extra: Record<string, unknown> = {};
      if (treaty !== undefined) {
        extra.treatyLabel = TREATY_LABELS[treaty] ?? "Unknown";
      }
      // Querying-seat-perspective aliases for ExchangeSpells / Tribute:
      // `can_give` = spells you know that the rival can receive (`receivable`),
      // `can_take` = spells the rival knows that you can learn (`exchangeable`).
      if (Array.isArray(rel.receivable)) {
        extra.can_give = rel.receivable;
      }
      if (Array.isArray(rel.exchangeable)) {
        extra.can_take = rel.exchangeable;
      }
      return Object.keys(extra).length > 0 ? { ...rel, ...extra } : rel;
    });
  const mapEnchantList = (list: unknown[]) =>
    list.map((e) => {
      if (!e || typeof e !== "object") return e;
      const row = e as Record<string, unknown>;
      return typeof row.record === "string" && row.spell === undefined
        ? { ...row, spell: row.record }
        : row;
    });
  return {
    ...obj,
    ...(Array.isArray(obj.rivals) ? { rivals: mapList(obj.rivals) } : {}),
    ...(Array.isArray(obj.relations) ? { relations: mapList(obj.relations) } : {}),
    ...(Array.isArray(obj.enchantments) ? { enchantments: mapEnchantList(obj.enchantments) } : {}),
    ...(Array.isArray(obj.unit_enchantments)
      ? { unit_enchantments: mapEnchantList(obj.unit_enchantments) }
      : {}),
  };
}

export async function getMagic(opts: { seat: number; section?: "magic" | "spells" | "tax" | "designer" | "all" }) {
  const section = opts.section ?? "all";
  if (section === "magic") return enrichMagicRelations(await session.seatQuery(opts.seat, { q: "Magic" }));
  if (section === "spells") return session.seatQuery(opts.seat, { q: "Spells" });
  if (section === "tax") return session.seatQuery(opts.seat, { q: "Tax" });
  if (section === "designer") return session.seatQuery(opts.seat, { q: "Designer" });
  const [magic, spells, tax, designer] = await Promise.all([
    session.seatQuery(opts.seat, { q: "Magic" }),
    session.seatQuery(opts.seat, { q: "Spells" }),
    session.seatQuery(opts.seat, { q: "Tax" }),
    session.seatQuery(opts.seat, { q: "Designer" }),
  ]);
  return { magic: enrichMagicRelations(magic), spells, tax, designer };
}

const TARGET_KINDS = ["unit", "city", "wizard", "node", "tile"] as const;
const TARGET_FORMATS: Record<string, string> = {
  unit: "unit:<id>",
  city: "city:<id>",
  wizard: "wizard:<id>",
  node: "node:<id>",
  tile: "tile:<plane>,<x>,<y>",
  enchantment: "enchantment:<id>",
};

/** The target kind from a spell.target rule text (`tile`, `own-city`, `enemy-unit`, ...). */
export function targetKindOf(ruleText: string): string {
  return ruleText.replace(/^(own-|enemy-)/, "");
}

const TREATY_OFFERS: Record<string, string> = {
  "0": "Pact",
  "1": "Alliance",
  "2": "Peace",
  "3": "War",
};

const OFFER_DECISION_KINDS = new Set([
  "core:decision/mercenary",
  "core:decision/hero",
  "core:decision/merchant",
]);

function parseNumericPart(parts: Map<string, string[]>, key: string): number | undefined {
  const raw = parts.get(key)?.[0];
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Enriches a `spell.target` decision row with answer guidance (), decodes
 * `core:decision/treaty` offer codes into human-readable labels, or surfaces top-level
 * `price` (and offer metadata) on `core:decision/{mercenary,hero,merchant}`.
 */
export function formatDecision(
  row: DecisionRow,
): Omit<DecisionRow, "offer"> & {
  spell?: string;
  rule?: string;
  optionFormat?: string;
  realms?: Record<number, string>;
  note?: string;
  from?: string;
  to?: string;
  /** What a hero, mercenary or merchant offer brings; for a treaty the name of the offered treaty. */
  offer?: DecisionRow["offer"] | string;
  offerLabel?: string;
  price?: number;
  unit?: string;
  count?: number;
  level?: number;
  xp?: number;
} {
  if (OFFER_DECISION_KINDS.has(row.kind)) {
    const parts = new Map(row.parts);
    const price = parseNumericPart(parts, "core:offer/price");
    const unit = parts.get("core:offer/record")?.[0];
    const count = parseNumericPart(parts, "core:offer/count");
    const level = parseNumericPart(parts, "core:offer/level");
    const xp = parseNumericPart(parts, "core:offer/xp");
    return {
      ...row,
      ...(price !== undefined ? { price } : {}),
      ...(unit !== undefined ? { unit } : {}),
      ...(count !== undefined ? { count } : {}),
      ...(level !== undefined ? { level } : {}),
      ...(xp !== undefined ? { xp } : {}),
    };
  }
  if (row.kind === "core:decision/treaty") {
    const parts = new Map(row.parts);
    const from = parts.get("core:treaty/from")?.[0];
    const to = parts.get("core:treaty/to")?.[0];
    const rawOffer = parts.get("core:treaty/offer")?.[0];
    const out: Omit<DecisionRow, "offer"> & { from?: string; to?: string; offer?: string; offerLabel?: string } = {
      ...row,
      offer: undefined,
    };
    if (from !== undefined) out.from = from;
    if (to !== undefined) out.to = to;
    if (rawOffer !== undefined) {
      out.offer = rawOffer;
      out.offerLabel = TREATY_OFFERS[rawOffer] ?? rawOffer;
    }
    return out;
  }
  if (row.kind !== "spell.target") return row;
  const parts = new Map(row.parts);
  const rule = parts.get("core:target/rule")?.[0];
  const spell = parts.get("core:target/spell")?.[0];
  const out: DecisionRow & {
    spell?: string;
    rule?: string;
    optionFormat?: string;
    realms?: Record<number, string>;
    note?: string;
  } = {
    ...row,
    note: "an empty option cancels the cast and the mana is not refunded",
  };
  if (spell !== undefined) out.spell = spell;
  if (rule !== undefined) {
    out.rule = rule;
    const kind = targetKindOf(rule);
    const base = TARGET_FORMATS[kind];
    if (base !== undefined) {
      const isSpellWard =
        kind === "city" && (spell === "core:spell/spell-ward" || spell?.endsWith("/spell-ward"));
      if (isSpellWard) {
        const realms = session.coreRealmNames();
        const realmSummary = Object.entries(realms)
          .map(([idx, name]) => `${idx}=${name}`)
          .join(", ");
        out.optionFormat = "city:<id>/realm:<n>";
        out.realms = realms;
        out.note = `realms: ${realmSummary}; an empty option cancels the cast and the mana is not refunded`;
      } else {
        out.optionFormat =
          kind === "city" ? `${base} (Spell Ward instead answers city:<id>/realm:<n>)` : base;
      }
    }
  }
  return out;
}

/**
 * Normalises a `spell.target` answer to its canonical `<kind>:...` form (). Tile shorthand
 * `"<plane>,<x>,<y>"` and `"<plane>:<x>,<y>"` gain the `tile:` prefix. An empty option passes
 * through (it cancels the cast). A known-kind answer missing its prefix throws a clear error
 * showing the expected format instead of sending a doomed command.
 */
export function normalizeTargetOption(option: string, ruleText: string): string {
  if (option === "") return option;
  const kind = targetKindOf(ruleText);
  if (!TARGET_KINDS.includes(kind as (typeof TARGET_KINDS)[number])) return option;
  if (option.startsWith(`${kind}:`)) return option;
  if (kind === "tile") {
    if (/^\d+,\d+,\d+$/.test(option)) return `tile:${option}`;
    if (/^\d+:\d+,\d+$/.test(option)) return `tile:${option.replace(":", ",")}`;
  }
  throw new Error(
    `spell.target answer ${JSON.stringify(option)} is missing its kind prefix; ` +
      `expected ${TARGET_FORMATS[kind]} (rule: ${ruleText === "" ? "unknown" : ruleText}). ` +
      `An empty option cancels the cast without refunding mana.`,
  );
}

export async function getDecisions(opts: { seat: number }) {
  const rows = await session.seatQuery<DecisionRow[] | null>(opts.seat, { q: "Decisions" });
  return capped((rows ?? []).map(formatDecision));
}

export async function inspectTile(opts: { seat: number; plane?: number; x: number; y: number }) {
  const plane = opts.plane ?? 0;
  const conn = session.seatConn(opts.seat);
  const [tile, treasure] = await Promise.all([
    session.seatQuery<TileInfoView | null>(
      opts.seat,
      { q: "Tile", plane, x: opts.x, y: opts.y },
    ),
    session.seatQuery(opts.seat, { q: "Treasure", plane, x: opts.x, y: opts.y }),
  ]);
  const terrainName =
    tile && typeof tile.terrain === "number" ? session.coreTerrainName(tile.terrain) : null;
  const specialName =
    tile && typeof tile.special === "number" ? session.coreSpecialName(tile.special) : null;
  const specialEffects =
    tile && typeof tile.special === "number" ? session.coreSpecialEffects(tile.special) : null;
  const idx = plane * conn.width * conn.height + opts.y * conn.width + opts.x;
  const visible =
    opts.x >= 0 &&
    opts.x < conn.width &&
    opts.y >= 0 &&
    opts.y < conn.height &&
    conn.visible.has(idx);
  const pieces = conn.view.mapPieces();
  const units = pieces.units
    .filter((u) => u.plane === plane && u.x === opts.x && u.y === opts.y)
    // Intentional: `map_pieces` only populates `record` for the seat's own units and the single
    // highest `draw_priority` rival unit per tile (lowest ID on a tie); other rival units on the
    // same tile have `record: null`.
    .map((u) => ({ id: u.id, mine: u.mine, record: u.record ?? null }));
  const city = pieces.cities.find((c) => c.plane === plane && c.x === opts.x && c.y === opts.y) ?? null;
  const site = pieces.sites.find((s) => s.plane === plane && s.x === opts.x && s.y === opts.y) ?? null;
  if (!tile || !tile.explored) {
    return { tile, visible, site, units, city };
  }
  return {
    tile,
    visible,
    ...(terrainName ? { terrainName } : {}),
    ...(specialName ? { specialName } : {}),
    ...(specialEffects ? { specialEffects } : {}),
    treasure,
    site,
    units,
    city,
  };
}

/**
 * every legal found-city site around one of the seat's units in a single call. Pure relay:
 * all legality comes from the server's own `Tile` query (`can_found` / `blocker`), never re-derived
 * here. Tiles within `radius` (default: the unit's remaining movement, capped at `MAX_RADIUS`,
 * +1 ring for near-miss blockers, including the unit's own tile) are surveyed; explored tiles with
 * `can_found` become candidates, explored tiles with a `blocker` become blocked near misses.
 */
export async function listCitySites(opts: {
  seat: number;
  unit: number;
  plane?: number;
  radius?: number;
}) {
  const conn = session.seatConn(opts.seat);
  const sum = conn.view.seatSummary();
  const unit = sum.units.find((u) => u.id === opts.unit);
  if (!unit) throw new Error(`unit ${opts.unit} is not one of seat ${opts.seat}'s units`);
  const plane = opts.plane ?? unit.plane ?? 0;
  const radius = Math.max(1, Math.min(opts.radius ?? Math.max(4, unit.moves_left), MAX_RADIUS));
  const surveyed = radius + 1; // one extra ring carries near-miss blockers

  const tiles: TileInfoView[] = [];
  const seen = new Set<string>();
  const pendingWithDist: { plane: number; x: number; y: number; dist: number }[] = [];
  for (let dy = -surveyed; dy <= surveyed; dy += 1) {
    for (let dx = -surveyed; dx <= surveyed; dx += 1) {
      const dist = Math.abs(dx) + Math.abs(dy);
      if (dist > surveyed) continue; // dist 0 included: the unit's own tile is a valid found site (or a near miss with a reason)
      let x = unit.x + dx;
      let y = unit.y + dy;
      if (conn.wrapX) x = ((x % conn.width) + conn.width) % conn.width;
      if (conn.wrapY) y = ((y % conn.height) + conn.height) % conn.height;
      if (x < 0 || x >= conn.width || y < 0 || y >= conn.height) continue;
      const key = `${plane},${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pendingWithDist.push({ plane, x, y, dist });
    }
  }
  pendingWithDist.sort((a, b) => a.dist - b.dist);
  const pending = pendingWithDist.map(({ plane: p, x, y }) => ({ plane: p, x, y }));
  for (let i = 0; i < pending.length; i += 32) {
    const chunk = pending.slice(i, i + 32);
    const answered = await Promise.all(
      chunk.map((t) => session.seatQuery<TileInfoView | null>(opts.seat, { q: "Tile", ...t })),
    );
    for (const tile of answered) if (tile !== null && tile.explored) tiles.push(tile);
  }

  const candidates = capped(
    tiles
      .filter((t) => t.can_found)
      .map((t) => ({ x: t.x, y: t.y, plane: t.plane, max_size: t.max_size })),
  );
  const blocked = capped(
    tiles
      .filter((t) => !t.can_found && t.blocker !== null)
      .map((t) => ({ x: t.x, y: t.y, plane: t.plane, blocker: t.blocker })),
  );
  return {
    seat: opts.seat,
    unit: opts.unit,
    from: { x: unit.x, y: unit.y },
    plane,
    radius,
    surveyed: tiles.length,
    candidates,
    blocked,
    refusedHint: "use unit_action { action: 'found_city', unit } on a candidate tile",
  };
}

export async function getReports(opts: {
  seat: number;
  section?: "astrologer" | "history" | "score" | "all";
  report?: "astrologer" | "history" | "score" | "all";
}) {
  const section = opts.section ?? opts.report ?? "all";
  if (section === "astrologer") return session.seatQuery(opts.seat, { q: "Astrologer" });
  if (section === "history") return session.seatQuery(opts.seat, { q: "History" });
  if (section === "score") return session.seatQuery(opts.seat, { q: "ScoreBreakdown" });
  const [astrologer, history, scoreBreakdown] = await Promise.all([
    session.seatQuery(opts.seat, { q: "Astrologer" }),
    session.seatQuery(opts.seat, { q: "History" }),
    session.seatQuery(opts.seat, { q: "ScoreBreakdown" }),
  ]);
  return { astrologer, history, score: scoreBreakdown, scoreBreakdown };
}

export function filterBattleLegal(
  legal: LegalActs | null,
  view: BattleView | null,
): LegalActs | null {
  if (!legal) return legal;
  const combatantIds = new Set(view?.combatants.map((c) => c.unit) ?? []);
  const movable = new Set<number>(legal.movable.filter((id) => combatantIds.has(id)));
  for (const act of legal.acts) {
    if (act.k === "Move" && combatantIds.has(act.unit)) {
      movable.add(act.unit);
    }
  }
  return { ...legal, movable: [...movable] };
}

export async function getBattle(opts: {
  seat: number;
  rangedPreview?: { attacker: number; target: number };
  includeAutoStep?: boolean;
}) {
  const conn = session.seatConn(opts.seat);
  const info = await session.seatQuery<BattleInfoView | null>(opts.seat, { q: "BattleInfo" });
  if (info && conn.view.battleView()?.battle !== info.battle) {
    await session.waitForBattleSync(opts.seat, info.battle, 5_000);
  }
  const rawView = conn.view.battleView();
  // The server's list: the replica lacks some of what the checks read and would offer refused acts.
  const legal = filterBattleLegal(await session.seatQuery<LegalActs>(opts.seat, { q: "LegalActs" }), rawView);
  const ranged = opts.rangedPreview
    ? await session.seatQuery(opts.seat, {
        q: "RangedPreview",
        attacker: opts.rangedPreview.attacker,
        target: opts.rangedPreview.target,
      })
    : null;
  const rawAutoStep = opts.includeAutoStep
    ? await session.seatQuery<Command | null>(opts.seat, { q: "BattleAutoStep" })
    : null;
  const autoStep = rawAutoStep && rawAutoStep.t === "BattleAct" ? rawAutoStep.act : null;
  const mySideIdx = rawView ? rawView.sides.findIndex((s) => s.seat === opts.seat) : -1;
  const mySide = mySideIdx >= 0 ? mySideIdx : null;
  const isDefender = mySide === 0;
  const unitReach = computeBattleReach(rawView, info, legal, mySide ?? undefined);
  const activeSide = rawView?.active ?? null;
  const turn = rawView?.turn ?? null;
  const view = rawView
    ? {
        ...rawView,
        ...extractFieldCells(rawView.field),
        sides: rawView.sides.map((s, idx) => ({
          ...s,
          role: idx === 0 ? "defender" : "attacker",
          seat: formatBattleSideSeat(s.seat),
        })),
      }
    : null;
  const defender_seat = view?.sides[0]?.seat ?? null;
  const attacker_seat = view?.sides[1]?.seat ?? null;
  return {
    mySide,
    isDefender,
    activeSide,
    active_side: activeSide,
    defender_seat,
    attacker_seat,
    turn,
    view,
    info,
    legal,
    unitReach,
    rangedPreview: ranged,
    autoStep,
  };
}

export function extractFieldCells(field: BattleView["field"]): {
  wall_cells: { x: number; y: number }[];
  gate_cells: { x: number; y: number }[];
} {
  const wall_cells: { x: number; y: number }[] = [];
  const gate_cells: { x: number; y: number }[] = [];
  for (let y = 0; y < field.height; y += 1) {
    for (let x = 0; x < field.width; x += 1) {
      const idx = y * field.width + x;
      if ((field.walls[idx] ?? 0) !== 0) wall_cells.push({ x, y });
      if ((field.gates[idx] ?? 0) !== 0) gate_cells.push({ x, y });
    }
  }
  return { wall_cells, gate_cells };
}

export function computeBattleReach(
  view: BattleView | null,
  info: BattleInfoView | null,
  legal: LegalActs | null,
  side?: number,
) {
  if (!view) return [];
  const targetSide = side ?? view.active;
  const isActive = targetSide === view.active;
  const occupied = new Map<string, number>();
  for (const c of view.combatants) {
    if (c.figures > 0) occupied.set(`${c.at.x},${c.at.y}`, c.unit);
  }
  const infoMap = new Map(info?.combatants.map((u) => [u.unit, u]) ?? []);
  return view.combatants
    .filter((c) => c.side === targetSide && c.figures > 0 && (!isActive || !c.done))
    .map((c) => {
      const adjacentMoveTargets: { x: number; y: number; path: [typeof c.at, { x: number; y: number }] }[] = [];
      if (isActive && c.moves > 0) {
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (dx === 0 && dy === 0) continue;
            const nx = c.at.x + dx;
            const ny = c.at.y + dy;
            if (nx < 0 || nx >= view.field.width || ny < 0 || ny >= view.field.height) continue;
            if (occupied.has(`${nx},${ny}`)) continue;
            const idx = ny * view.field.width + nx;
            const wall = (view.field.walls[idx] ?? 0) !== 0;
            const gate = (view.field.gates[idx] ?? 0) !== 0;
            if (wall && !(gate && c.side === 0)) continue;
            adjacentMoveTargets.push({ x: nx, y: ny, path: [c.at, { x: nx, y: ny }] });
          }
        }
      }
      const enemies = view.combatants.filter((other) => other.side !== c.side && other.figures > 0);
      const legalRanged =
        legal && c.side === view.active
          ? new Set(
              legal.acts
                .filter((a) => a.k === "Ranged" && a.unit === c.unit)
                .map((a) => (a as { target: number }).target),
            )
          : null;
      const legalMelee =
        legal && c.side === view.active
          ? new Set(
              legal.acts
                .filter((a) => a.k === "Melee" && a.unit === c.unit)
                .map((a) => (a as { target: number }).target),
            )
          : null;
      const meleeTargets = !isActive
        ? []
        : legalMelee !== null
          ? enemies
              .filter((other) => legalMelee.has(other.unit))
              .map((other) => ({ unit: other.unit, at: other.at }))
          : !c.struck
            ? enemies
                .filter((other) => Math.max(Math.abs(other.at.x - c.at.x), Math.abs(other.at.y - c.at.y)) === 1)
                .map((other) => ({ unit: other.unit, at: other.at }))
            : [];
      const unitInfo = infoMap.get(c.unit);
      const rangedTargets = !isActive
        ? []
        : legalRanged !== null
          ? enemies
              .filter((other) => legalRanged.has(other.unit))
              .map((other) => ({ unit: other.unit, at: other.at }))
          : !c.struck &&
              unitInfo &&
              unitInfo.ranged > 0 &&
              (unitInfo.ammo > 0 || c.ammo > 0) &&
              meleeTargets.length === 0
            ? enemies.map((other) => ({ unit: other.unit, at: other.at }))
            : [];
      const canSummon =
        isActive &&
        legal !== null &&
        legal.acts.some((a) => a.k === "Summon" && a.unit === c.unit);
      return {
        unit: c.unit,
        at: c.at,
        moves: c.moves,
        struck: c.struck,
        canSummon,
        adjacentMoveTargets,
        meleeTargets,
        rangedTargets,
      };
    });
}

const STAT_ALIASES: Record<string, number> = {
  food: 201,
  food_produced: 201,
  food_upkeep: 202,
  food_net: 203,
  max_size: 204,
  max_pop: 204,
  growth: 205,
  production: 206,
  gold_tax: 207,
  gold: 208,
  gold_total: 208,
  rebels: 209,
  to_hit: 210,
  to_block: 211,
  melee: 212,
  unit_melee: 212,
  defence: 213,
  defense: 213,
  unit_defence: 213,
  unit_defense: 213,
  ranged: 214,
  unit_ranged: 214,
  ranged_to_hit: 215,
  outpost_growth: 214,
  outpost_shrink: 215,
  unit_gold: 220,
  units_gold: 221,
  range_penalty: 222,
  cast_cost: 230,
  combat_distance_mult: 231,
  research_cost: 232,
  research: 233,
  research_points: 233,
  unit_level: 240,
  heal_parts: 241,
  wizard_power: 242,
  resistance_vs: 243,
  city_power: 244,
  city_research: 245,
  unit_cost: 246,
  unit_cost_pct: 246,
  unit_cost_reduction: 246,
};

export function resolveStatId(
  stat: number | string,
  subjectKind: ExplainQuery["subject"]["kind"],
): number {
  if (typeof stat === "number") {
    return stat;
  }
  const key = stat.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "power") {
    return subjectKind === "Wizard" ? 242 : 244;
  }
  if (key === "research" && subjectKind === "City") {
    return 245;
  }
  if (key === "outpost_growth") return 214;
  if (key === "outpost_shrink") return 215;
  const resolved = STAT_ALIASES[key];
  if (resolved !== undefined) {
    return resolved;
  }
  throw new Error(
    `Unknown stat name "${stat}". Use a numeric StatId (e.g. 201 food, 204 max_pop, 205 growth, 206 production, 208 gold, 209 rebels, 212 melee, 213 defence, 242 wizard_power, 244 city_power, 245 city_research, 246 unit_cost_reduction) or a supported alias.`,
  );
}

export async function explainStat(opts: {
  seat: number;
  stat: number | string;
  subject: ExplainQuery["subject"];
}) {
  const statId = resolveStatId(opts.stat, opts.subject.kind);
  return session.seatQuery(opts.seat, { q: "Explain", query: { stat: statId, subject: opts.subject } });
}

function wrappedDistSq(ax: number, ay: number, bx: number, by: number, width: number): number {
  const rawDx = Math.abs(ax - bx);
  const dx = width > 0 ? Math.min(rawDx, width - rawDx) : rawDx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/**
 * Finds the reachable tile within `radius` of `origin` that gets closest (by wrapped distance)
 * to `target`, strictly closer than `origin` ().
 */
export function findClosestReachableStep(
  origin: { x: number; y: number },
  target: { x: number; y: number },
  size: { width: number; height: number },
  radius: number,
  previewFn: (x: number, y: number) => { path: TileRef[] } | null | undefined,
): { x: number; y: number; path: TileRef[] } | null {
  const originDist = wrappedDistSq(origin.x, origin.y, target.x, target.y, size.width);
  const candidates: Array<{ x: number; y: number; dist: number }> = [];
  const seen = new Set<string>();
  for (let dy = -radius; dy <= radius; dy++) {
    const cy = origin.y + dy;
    if (cy < 0 || cy >= size.height) continue;
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx === 0 && dy === 0) continue;
      const cx = size.width > 0 ? (((origin.x + dx) % size.width) + size.width) % size.width : origin.x + dx;
      const key = `${cx},${cy}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const dist = wrappedDistSq(cx, cy, target.x, target.y, size.width);
      if (dist < originDist) candidates.push({ x: cx, y: cy, dist });
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);
  for (const c of candidates) {
    const p = previewFn(c.x, c.y);
    if (p && p.path.length > 0) return { x: c.x, y: c.y, path: p.path };
  }
  return null;
}

export function selectStackPath(
  unitIds: number[],
  to: { x: number; y: number },
  previewFn: (unitId: number, x: number, y: number) => { path: TileRef[]; cost: number } | null | undefined,
): { unitId: number; path: TileRef[] } | null {
  for (const unitId of unitIds) {
    const preview = previewFn(unitId, to.x, to.y);
    if (preview && preview.path.length > 0) {
      return { unitId, path: preview.path };
    }
  }
  return null;
}

type MoveHistoryEntry = {
  lastFrom?: string;
  lastTurn?: number;
  visitCounts: Map<string, number>;
};

const moveHistory = new Map<string, MoveHistoryEntry>();

export function isFogDetourAway(
  path: TileRef[],
  origin: { x: number; y: number },
  target: { x: number; y: number },
  width: number,
  isExplored: (step: TileRef) => boolean,
): boolean {
  if (path.length < 2) return false;
  const crossesFog = path.some((step) => !isExplored(step));
  if (!crossesFog) return false;
  const end = path[path.length - 1]!;
  return (
    wrappedDistSq(end.x, end.y, target.x, target.y, width) >=
    wrappedDistSq(origin.x, origin.y, target.x, target.y, width)
  );
}

export function checkMoveOscillation(
  history: MoveHistoryEntry | undefined,
  origin: { x: number; y: number },
  path: TileRef[],
  opts?: { toward?: boolean; turn?: number },
): boolean {
  if (!history || path.length < 2) return false;
  if (opts?.toward === false) return false;
  if (opts?.turn !== undefined && history.lastTurn !== undefined && opts.turn - history.lastTurn >= 2) {
    return false;
  }
  const originKey = `${origin.x},${origin.y}`;
  const nextStep = path[1]!;
  const dest = path[path.length - 1]!;
  const nextKey = `${nextStep.x},${nextStep.y}`;
  const destKey = `${dest.x},${dest.y}`;
  if (history.lastFrom === nextKey || history.lastFrom === destKey) return true;
  if ((history.visitCounts.get(originKey) ?? 0) >= 2) return true;
  return path.slice(1).some((step) => (history.visitCounts.get(`${step.x},${step.y}`) ?? 0) >= 1);
}

function recordMoveStep(
  key: string,
  from: { x: number; y: number },
  turn?: number,
  steps?: Array<{ x: number; y: number }>,
) {
  if (moveHistory.size > 500) moveHistory.clear();
  let entry = moveHistory.get(key);
  if (!entry) {
    entry = { visitCounts: new Map() };
    moveHistory.set(key, entry);
  } else if (turn !== undefined && entry.lastTurn !== undefined && turn - entry.lastTurn >= 2) {
    entry.visitCounts.clear();
    entry.lastFrom = undefined;
  }
  const fromKey = `${from.x},${from.y}`;
  entry.lastFrom = fromKey;
  if (turn !== undefined) entry.lastTurn = turn;
  const toRecord = steps && steps.length > 0 ? steps : [from];
  const seenInMove = new Set<string>();
  for (const s of toRecord) {
    const sKey = `${s.x},${s.y}`;
    if (seenInMove.has(sKey)) continue;
    seenInMove.add(sKey);
    entry.visitCounts.set(sKey, (entry.visitCounts.get(sKey) ?? 0) + 1);
  }
}

export async function moveUnits(opts: {
  seat: number;
  units: number[];
  path?: TileRef[];
  to?: { plane?: number; x: number; y: number };
  plane?: number;
  x?: number;
  y?: number;
  toward?: boolean;
}) {
  let path = opts.path;
  const resolvedTarget = resolveTargetCoords(opts);
  if (!path) {
    const target = resolvedTarget;
    if (!target) throw new Error("provide `path`, `to: { x, y }`, or top-level `x, y` coordinates");
    const conn = session.seatConn(opts.seat);
    const pieces = conn.view.mapPieces();
    const unit = pieces.units.find((u) => u.id === opts.units[0]);
    const unitPlane = unit?.plane ?? 0;
    const targetPlane = target.plane ?? unitPlane;
    // Say what is wrong before path finding, which would answer "no route" for a scattered group.
    const apart = unit
      ? pieces.units.filter((u) => opts.units.includes(u.id) && (u.plane !== unit.plane || u.x !== unit.x || u.y !== unit.y))
      : [];
    if (unit && apart.length > 0) {
      const where = apart.map((u) => `${u.id} at (${u.x}, ${u.y}) plane ${u.plane}`).join(", ");
      return {
        seat: opts.seat,
        accepted: false,
        batches: 0,
        refused: null,
        reasonCode: "units-not-together",
        reason: `these units are not on the same tile: ${unit.id} is at (${unit.x}, ${unit.y}) plane ${unit.plane}, but ${where}. Move them separately, or bring them together first`,
        nearestReachable: null,
        badInput: null,
        events: [],
        eventCount: 0,
        battleEnded: [],
      };
    }
    if (unit && unitPlane === targetPlane && unit.x === target.x && unit.y === target.y) {
      return {
        seat: opts.seat,
        accepted: false,
        batches: 0,
        refused: null,
        reasonCode: "already-at-target",
        reason: `unit ${opts.units[0]} is already at (plane ${targetPlane}, ${target.x}, ${target.y})`,
        nearestReachable: null,
        badInput: null,
        events: [],
        eventCount: 0,
        battleEnded: [],
      };
    }
    const previewUnitTo = (id: number, plane: number, x: number, y: number) =>
      plane !== (pieces.units.find((u) => u.id === id)?.plane ?? 0) &&
      typeof conn.view.pathPreviewTo === "function"
        ? conn.view.pathPreviewTo(id, plane, x, y)
        : typeof conn.view.pathPreviewTo === "function"
          ? conn.view.pathPreviewTo(id, plane, x, y)
          : conn.view.pathPreview(id, x, y);
    const previewStackTo = (plane: number, x: number, y: number) =>
      opts.units.length > 1 && typeof conn.view.stackPathPreviewTo === "function"
        ? conn.view.stackPathPreviewTo(opts.units, plane, x, y)
        : opts.units.length > 1 && typeof conn.view.stackPathPreview === "function"
          ? conn.view.stackPathPreview(opts.units, x, y)
          : null;
    const directStack = previewStackTo(targetPlane, target.x, target.y);
    const selected =
      opts.units.length > 1 && typeof conn.view.stackPathPreview === "function"
        ? directStack && directStack.path.length > 0
          ? { unitId: opts.units[0]!, path: directStack.path }
          : null
        : selectStackPath(opts.units, target, (id, x, y) => previewUnitTo(id, targetPlane, x, y));
    let leadUnitId = selected?.unitId ?? opts.units[0];
    if (!selected) {
      const friendlyAtTarget =
        unitPlane === targetPlane &&
        pieces.units.some(
          (u) => u.mine && u.plane === targetPlane && u.x === target.x && u.y === target.y,
        );
      if (unit && friendlyAtTarget) {
        const sum = conn.view.seatSummary();
        const isAdjacent =
          wrappedDistSq(unit.x, unit.y, target.x, target.y, sum.width) <= 2 &&
          Math.abs(unit.y - target.y) <= 1;
        if (isAdjacent) {
          path = [
            { plane: unitPlane, x: unit.x, y: unit.y },
            { plane: targetPlane, x: target.x, y: target.y },
          ];
        } else {
          let bestPath: TileRef[] | null = null;
          let bestCost = Infinity;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = target.y + dy;
            if (ny < 0 || ny >= sum.height) continue;
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx =
                sum.width > 0
                  ? (((target.x + dx) % sum.width) + sum.width) % sum.width
                  : target.x + dx;
              for (const uid of opts.units) {
                const adj = conn.view.pathPreview(uid, nx, ny);
                if (adj && adj.path.length > 0 && adj.cost < bestCost) {
                  bestCost = adj.cost;
                  bestPath = [...adj.path, { plane: targetPlane, x: target.x, y: target.y }];
                  leadUnitId = uid;
                }
              }
            }
          }
          if (bestPath) path = bestPath;
        }
      }
      if (!path && opts.toward && unit && unitPlane === targetPlane) {
        const sum = conn.view.seatSummary();
        if (opts.units.length > 1 && typeof conn.view.stackPathPreview === "function") {
          const minMoves = stackMovesLeft(opts.units, pieces.units, sum.units, 4);
          const radius = Math.max(6, Math.ceil(minMoves / 2) + 4);
          const step = findClosestReachableStep(
            { x: unit.x, y: unit.y },
            target,
            { width: sum.width, height: sum.height },
            radius,
            (x, y) => conn.view.stackPathPreview(opts.units, x, y),
          );
          if (step) path = step.path;
        } else {
          for (const uid of opts.units) {
            const uSum = sum.units.find((u) => u.id === uid);
            const radius = Math.max(6, Math.ceil((uSum?.moves_left ?? 4) / 2) + 4);
            const step = findClosestReachableStep(
              { x: unit.x, y: unit.y },
              target,
              { width: sum.width, height: sum.height },
              radius,
              (x, y) => conn.view.pathPreview(uid, x, y),
            );
            if (step) {
              path = step.path;
              leadUnitId = uid;
              break;
            }
          }
        }
      }
      if (!path) {
        const diag = await diagnoseNoPath(
          opts.seat,
          opts.units,
          { ...target, plane: targetPlane },
          { toward: opts.toward },
        );
        const refused = diag.reasonCode === "MixedStack" ? { core: "MixedStack" } : { core: "NoPath" };
        const subject = opts.units.length > 1 ? `stack [${opts.units.join(", ")}]` : `unit ${opts.units[0]}`;
        return {
          seat: opts.seat,
          accepted: false,
          batches: 0,
          refused,
          reasonCode: diag.reasonCode,
          reason: diag.reason,
          nearestReachable: diag.nearestReachable,
          badInput: null,
          events: [],
          eventCount: 0,
          battleEnded: [],
          note: opts.toward
            ? `no closer reachable tile toward (${target.x}, ${target.y}) for ${subject} (${diag.reasonCode}: ${diag.reason})`
            : `no legal path for ${subject} to (${target.x}, ${target.y}) (${diag.reasonCode}: ${diag.reason})`,
        };
      }
    } else {
      path = selected.path;
    }
    if (path && path.length > 2) {
      const sum = conn.view.seatSummary();
      const useStack = opts.units.length > 1 && typeof conn.view.stackPathPreview === "function";
      const movesLeft = useStack
        ? stackMovesLeft(opts.units, pieces.units, sum.units, 0)
        : (sum.units.find((u) => u.id === leadUnitId)?.moves_left ?? 0);
      const previewAt = (plane: number, x: number, y: number) =>
        useStack
          ? typeof conn.view.stackPathPreviewTo === "function"
            ? conn.view.stackPathPreviewTo(opts.units, plane, x, y)
            : conn.view.stackPathPreview(opts.units, x, y)
          : typeof conn.view.pathPreviewTo === "function"
            ? conn.view.pathPreviewTo(leadUnitId, plane, x, y)
            : conn.view.pathPreview(leadUnitId, x, y);
      if (movesLeft > 0) {
        for (let i = path.length - 1; i >= 1; i--) {
          const prev = path[i - 1]!;
          const prevCost = i === 1 ? 0 : (previewAt(prev.plane, prev.x, prev.y)?.cost ?? Infinity);
          if (prevCost < movesLeft) {
            const sub = previewAt(path[i]!.plane, path[i]!.x, path[i]!.y);
            if (sub && sub.path.length > 0) {
              path = sub.path;
              break;
            }
          }
          if (i === 1) {
            path = path.slice(0, 2);
          }
        }
      }
    }
    if (opts.toward && resolvedTarget && unit && path && path.length >= 2) {
      const sum = conn.view.seatSummary();
      const plane = unit.plane ?? 0;
      const turn = sum.turn;
      const histKey = `${conn.game}:${opts.seat}:${opts.units[0]}:${plane}:${resolvedTarget.x},${resolvedTarget.y}`;
      const hist = moveHistory.get(histKey);
      const oscillating = checkMoveOscillation(hist, { x: unit.x, y: unit.y }, path, { toward: true, turn });
      const isExplored = (step: TileRef) =>
        conn.terrain.has(step.plane * conn.width * conn.height + step.y * conn.width + step.x);
      const fogDetourAway =
        unitPlane === targetPlane &&
        isFogDetourAway(path, { x: unit.x, y: unit.y }, resolvedTarget, sum.width, isExplored);
      if (oscillating || fogDetourAway) {
        let replacement: TileRef[] | null = null;
        if (!oscillating && opts.toward) {
          const useStack = opts.units.length > 1 && typeof conn.view.stackPathPreview === "function";
          const radius = Math.max(6, Math.ceil((sum.units.find((u) => u.id === leadUnitId)?.moves_left ?? 4) / 2) + 4);
          const step = findClosestReachableStep(
            { x: unit.x, y: unit.y },
            resolvedTarget,
            { width: sum.width, height: sum.height },
            radius,
            (x, y) => {
              const p = useStack
                ? conn.view.stackPathPreview(opts.units, x, y)
                : conn.view.pathPreview(leadUnitId, x, y);
              if (!p || p.path.length < 2) return null;
              return checkMoveOscillation(hist, { x: unit.x, y: unit.y }, p.path, { toward: true, turn })
                ? null
                : p;
            },
          );
          if (step) replacement = step.path;
        }
        if (replacement) {
          path = replacement;
        } else {
          return {
            seat: opts.seat,
            accepted: false,
            batches: 0,
            refused: { core: "NoPath" },
            reasonCode: "NoPath",
            reason: !oscillating && fogDetourAway
              ? `no closer reachable tile toward (${resolvedTarget.x}, ${resolvedTarget.y}) from (${unit.x}, ${unit.y}); path crosses unexplored fog and moves away from target`
              : `unit ${leadUnitId} is oscillating or reversing along an unexplored path toward (${resolvedTarget.x}, ${resolvedTarget.y}) (at (${unit.x}, ${unit.y}))`,
            nearestReachable: null,
            badInput: null,
            events: [],
            eventCount: 0,
            battleEnded: [],
            note: !oscillating && fogDetourAway
              ? `stopped before detouring away from (${resolvedTarget.x}, ${resolvedTarget.y}) across unexplored fog from (${unit.x}, ${unit.y}); explore manually or use a ship/flying unit`
              : `aborted oscillating move toward (${resolvedTarget.x}, ${resolvedTarget.y}) from (${unit.x}, ${unit.y}); explore manually or use a ship/flying unit`,
          };
        }
      }
    }
  }
  const conn = session.seatConn(opts.seat);
  const preMoveUnit = resolvedTarget ? conn.view.mapPieces().units.find((u) => u.id === opts.units[0]) : undefined;
  const startTotalEvents = conn.totalEvents;
  let res = await session.sendCommand(opts.seat, builders.UnitMove({ units: opts.units, path }));
  if (!res.accepted && isNoMovePointsRefusal(res.refused)) {
    const sum = conn.view.seatSummary();
    const pieces = conn.view.mapPieces();
    res = {
      ...res,
      reason: resolveNoMovePointsReason(
        opts.units,
        pieces.units,
        sum.units,
        res.reason ?? explainRefusal(res.refused),
      ),
    };
  }
  if (res.accepted && res.events.includes("BattleStarted") && res.battleEnded.length === 0) {
    if (conn.view.battleView() !== null) {
      await new Promise((r) => setTimeout(r, 80));
    }
    const added = Math.max(0, conn.totalEvents - startTotalEvents);
    const slice = conn.events.slice(Math.max(0, conn.events.length - added));
    const ended = slice
      .filter((e) => e.t === "BattleEnded")
      .map((e) => {
        const raw = (e.raw ?? {}) as { winner?: number | null };
        return raw.winner === null ? { ...raw, winnerSide: "defender_or_neutral" } : e.raw;
      });
    const captured = slice
      .filter((e) => e.t === "CityCaptured")
      .map((e) => e.raw);
    if (ended.length > 0 || captured.length > 0) {
      res = {
        ...res,
        ...(ended.length > 0 ? { battleEnded: ended } : {}),
        ...(captured.length > 0 ? { cityCaptured: captured } : {}),
      };
    }
  }
  const target = resolvedTarget ?? (path && path.length > 0 ? path[path.length - 1] : undefined);
  if (target && res.accepted) {
    const conn = session.seatConn(opts.seat);
    const actual = conn.view.mapPieces().units.find((u) => u.id === opts.units[0]);
    if (actual) {
      if (resolvedTarget && preMoveUnit && (actual.x !== preMoveUnit.x || actual.y !== preMoveUnit.y)) {
        const histKey = `${conn.game}:${opts.seat}:${opts.units[0]}:${preMoveUnit.plane}:${resolvedTarget.x},${resolvedTarget.y}`;
        if (opts.toward) {
          const actualIdx = path ? path.findIndex((s) => s.x === actual.x && s.y === actual.y) : -1;
          const traversed = actualIdx > 0 && path ? path.slice(0, actualIdx) : [preMoveUnit];
          recordMoveStep(histKey, { x: preMoveUnit.x, y: preMoveUnit.y }, conn.view.seatSummary().turn, traversed);
        } else {
          moveHistory.delete(histKey);
        }
      }
      const reached = resolvedTarget
        ? { x: actual.x, y: actual.y }
        : { plane: actual.plane, x: actual.x, y: actual.y };
      const planeMismatch = "plane" in target && target.plane !== undefined && actual.plane !== target.plane;
      const stoppedShort = actual.x !== target.x || actual.y !== target.y || planeMismatch;
      const encountered = res.events.some(
        (e) =>
          e === "BattleStarted" ||
          e === "HookRaised" ||
          e === "MoveInterrupted" ||
          e === "DecisionRequired",
      );
      return {
        ...res,
        reached,
        ...(opts.toward && resolvedTarget ? { toward: { target: resolvedTarget, reached } } : {}),
        ...(stoppedShort
          ? {
              note: encountered
                ? `unit ${opts.units[0]} stopped at (${actual.x}, ${actual.y}) before (${target.x}, ${target.y}) on attack or encounter`
                : `unit ${opts.units[0]} stopped at (${actual.x}, ${actual.y}) before (${target.x}, ${target.y}) because movement ran out or path was interrupted`,
            }
          : {}),
      };
    }
  }
  return res;
}

export async function unitAction(opts: {
  seat: number;
  action: "order" | "found_city" | "meld" | "disband";
  units?: number[];
  unit?: number;
  order?: Order;
}) {
  const primary = opts.unit ?? opts.units?.[0];
  if (opts.action === "found_city") {
    if (primary === undefined) throw new Error("unit required for found_city");
    return session.sendCommand(opts.seat, builders.UnitFoundCity({ unit: primary }));
  }
  if (opts.action === "meld") {
    if (primary === undefined) throw new Error("unit required for meld");
    return session.sendCommand(opts.seat, builders.Meld({ unit: primary }));
  }
  if (opts.action === "disband") {
    const units = opts.units ?? (primary !== undefined ? [primary] : []);
    if (units.length === 0) throw new Error("units required for disband");
    return session.sendCommand(opts.seat, builders.UnitDisband({ units }));
  }
  const units = opts.units ?? (primary !== undefined ? [primary] : []);
  if (units.length === 0 || !opts.order) throw new Error("units and order required for order action");
  let order = opts.order;
  if (order.t === "GoTo" && order.path.length >= 1) {
    const sum = session.seatConn(opts.seat).view.seatSummary();
    const first = sum.units.find((u) => u.id === units[0]);
    if (
      first &&
      units.every((id) => {
        const u = sum.units.find((s) => s.id === id);
        return u && u.plane === first.plane && u.x === first.x && u.y === first.y;
      })
    ) {
      const head = order.path[0];
      if (head.plane !== first.plane || head.x !== first.x || head.y !== first.y) {
        order = {
          t: "GoTo",
          path: [{ plane: first.plane, x: first.x, y: first.y }, ...order.path],
        };
      }
    }
  }
  const res = await session.sendCommand(opts.seat, builders.UnitOrder({ units, order }));
  if (res.accepted && opts.order.t === "GoTo") {
    const sum = session.seatConn(opts.seat).view.seatSummary();
    const withMoves = units.filter((id) => (sum.units.find((u) => u.id === id)?.moves_left ?? 0) > 0);
    if (withMoves.length > 0) {
      return {
        ...res,
        note: `GoTo order stored; GoTo executes at the start of each turn, so unit(s) ${withMoves.join(", ")} still have moves_left this turn (use move_units to move now)`,
      };
    }
  }
  return res;
}

export function annotateCityRefusal<T extends { accepted: boolean; refused: unknown; reason?: string }>(
  city: number,
  res: T,
): T {
  if (res.accepted || !res.refused || typeof res.refused !== "object" || !("core" in res.refused)) {
    return res;
  }
  const core = (res.refused as { core?: unknown }).core;
  if (core === "Engaged" || (core && typeof core === "object" && "Engaged" in core)) {
    return {
      ...res,
      reason: `city ${city} is engaged/under siege (an active battle or adjacent enemy unit blocks city commands/production changes); resolve the battle via battle_act / get_battle or clear the threat first`,
    };
  }
  return res;
}

export async function cityAction(opts: {
  seat: number;
  city: number;
  action: "set_build" | "set_farmers" | "buy" | "sell" | "rename";
  item?: string;
  farmers?: number;
  building?: string;
  name?: string;
}) {
  let res;
  switch (opts.action) {
    case "set_build":
      if (!opts.item) throw new Error("item ID required for set_build");
      res = await session.sendCommand(opts.seat, builders.CitySetBuild({ city: opts.city, item: opts.item }));
      break;
    case "set_farmers":
      if (opts.farmers === undefined) throw new Error("farmers count required for set_farmers");
      res = await session.sendCommand(opts.seat, builders.CitySetFarmers({ city: opts.city, farmers: opts.farmers }));
      break;
    case "buy":
      res = await session.sendCommand(opts.seat, builders.CityBuy({ city: opts.city }));
      break;
    case "sell":
      if (!opts.building) throw new Error("building ID required for sell");
      res = await session.sendCommand(opts.seat, builders.CitySell({ city: opts.city, building: opts.building }));
      break;
    case "rename":
      if (!opts.name) throw new Error("name required for rename");
      res = await session.sendCommand(opts.seat, builders.CityRename({ city: opts.city, name: opts.name }));
      break;
  }
  return annotateCityRefusal(opts.city, res);
}

function resolveWizard(seat: number, wizard?: number): bigint | number {
  if (wizard !== undefined) return wizard;
  const id = session.seatConn(seat).view.seatSummary().wizard;
  if (id === undefined || id === null) throw new Error(`seat ${seat} has no wizard yet`);
  return id;
}

export function buildDispelParams(opts: {
  enchantment: number;
  strength?: number;
  factor?: number;
  mana?: number;
}) {
  return {
    enchantment: opts.enchantment,
    strength: opts.strength ?? opts.mana ?? 1,
    factor: opts.factor ?? 1,
    mana: opts.mana ?? 0,
  };
}

export async function magicAction(opts: {
  seat: number;
  wizard?: number;
  action:
    | "set_tax"
    | "set_split"
    | "set_lock"
    | "alchemy"
    | "research"
    | "cast"
    | "cancel_cast"
    | "cancel_enchantment"
    | "dispel"
    | "auto_production";
  halfGold?: number;
  slider?: string;
  share?: number;
  locked?: boolean;
  from?: string;
  amount?: number;
  spell?: string;
  extraMana?: number;
  enchantment?: number;
  strength?: number;
  factor?: number;
  mana?: number;
  on?: boolean;
}) {
  const w = Number(resolveWizard(opts.seat, opts.wizard));
  switch (opts.action) {
    case "set_tax":
      if (opts.halfGold === undefined) throw new Error("halfGold required for set_tax");
      return session.sendCommand(opts.seat, builders.WizardSetTax({ wizard: w, half_gold: BigInt(opts.halfGold) }));
    case "set_split":
      if (!opts.slider || opts.share === undefined) throw new Error("slider and share required for set_split");
      return session.sendCommand(opts.seat, builders.MagicSetSplit({ wizard: w, slider: opts.slider, share: BigInt(opts.share) }));
    case "set_lock":
      if (!opts.slider || opts.locked === undefined) throw new Error("slider and locked required for set_lock");
      return session.sendCommand(opts.seat, builders.MagicSetLock({ wizard: w, slider: opts.slider, locked: opts.locked }));
    case "alchemy":
      if (!opts.from || opts.amount === undefined) throw new Error("from and amount required for alchemy");
      return session.sendCommand(opts.seat, builders.AlchemyConvert({ wizard: w, from: opts.from, amount: BigInt(opts.amount) }));
    case "research":
      if (!opts.spell) throw new Error("spell ID required for research");
      return session.sendCommand(opts.seat, builders.ResearchPick({ wizard: w, spell: opts.spell }));
    case "cast":
      if (!opts.spell) throw new Error("spell ID required for cast");
      if (opts.spell === "core:spell/enchant-item" || opts.spell === "core:spell/forge-relic") {
        const spells = await session
          .seatQuery<{ known?: { id?: string }[] }>(opts.seat, { q: "Spells" })
          .catch(() => null);
        if (spells?.known?.some((s) => s.id === opts.spell)) {
          return {
            seat: opts.seat,
            accepted: false,
            batches: 0,
            refused: { core: { InvalidOption: "use-item-action" } },
            reasonCode: "UseItemAction",
            reason: `use item_action { action: "create", ... } to craft items instead of magic_action cast (${opts.spell})`,
            badInput: null,
            events: [],
            eventCount: 0,
            battleEnded: [],
          };
        }
      }
      return session.sendCommand(opts.seat, builders.SpellCast({ wizard: w, spell: opts.spell, extra_mana: opts.extraMana ?? 0 }));
    case "cancel_cast":
      return session.sendCommand(opts.seat, builders.SpellCancel({ wizard: w }));
    case "cancel_enchantment":
      if (opts.enchantment === undefined) throw new Error("enchantment ID required for cancel_enchantment");
      return session.sendCommand(opts.seat, builders.EnchCancel({ enchantment: opts.enchantment }));
    case "dispel":
      if (opts.enchantment === undefined) throw new Error("enchantment ID required for dispel");
      return session.sendCommand(
        opts.seat,
        builders.Dispel(
          buildDispelParams({
            enchantment: opts.enchantment,
            strength: opts.strength,
            factor: opts.factor,
            mana: opts.mana,
          }),
        ),
      );
    case "auto_production":
      if (opts.on === undefined) throw new Error("on boolean required for auto_production");
      return session.sendCommand(opts.seat, builders.WizardSetAutoProduction({ wizard: w, on: opts.on }));
  }
}

export type DiploTermsInput = {
  gold?: number;
  mana?: number;
  give?: string | null;
  take?: string | null;
  third?: number | null;
};

export function normalizeDiploTerms(terms: DiploTermsInput): DiploTerms {
  return {
    gold: terms.gold ?? 0,
    mana: terms.mana ?? 0,
    give: terms.give && terms.give.length > 0 ? terms.give : null,
    take: terms.take && terms.take.length > 0 ? terms.take : null,
    third: terms.third ?? null,
  };
}

export async function diplomacyAction(opts: {
  seat: number;
  action: "parley" | "propose";
  to: number;
  offer?: DiploOffer;
  terms?: DiploTermsInput;
}) {
  if (opts.action === "parley") {
    return session.sendCommand(opts.seat, builders.Parley({ wizard: opts.to }));
  }
  if (!opts.offer) throw new Error("offer required for propose");
  if (opts.offer === "Tribute") {
    const hasTerms =
      opts.terms !== undefined &&
      ((typeof opts.terms.gold === "number" && opts.terms.gold > 0) ||
        (typeof opts.terms.mana === "number" && opts.terms.mana > 0) ||
        (typeof opts.terms.give === "string" && opts.terms.give.length > 0));
    if (!hasTerms) {
      throw new Error(
        "Tribute requires nested terms with gold, mana, or give (e.g. { offer: 'Tribute', terms: { gold: 50 } }, terms: { mana: 50 }, or terms: { give: '<spell>' })",
      );
    }
  }
  const conn = session.seatConn(opts.seat);
  const startTotalEvents = conn.totalEvents;
  const cmd = opts.terms
    ? builders.DiploProposeTerms({
        to: opts.to,
        offer: opts.offer,
        terms: normalizeDiploTerms(opts.terms),
      })
    : builders.DiploPropose({ to: opts.to, offer: opts.offer });
  const outcome = await session.sendCommand(opts.seat, cmd);
  const added = Math.max(0, conn.totalEvents - startTotalEvents);
  const proposalEv = conn.events
    .slice(Math.max(0, conn.events.length - added))
    .reverse()
    .find((e) => e.t === "DiplomacyProposal");
  const proposal = proposalEv?.raw as { accepted?: boolean } | undefined;
  return proposal && typeof proposal.accepted === "boolean"
    ? { ...outcome, proposalAccepted: proposal.accepted, proposal }
    : outcome;
}

export async function itemAction(opts: {
  seat: number;
  action: "quote" | "create" | "equip" | "unequip" | "swap" | "break";
  design?: ItemDesign;
  item?: number;
  hero?: number;
  other?: number;
}) {
  switch (opts.action) {
    case "quote": {
      if (!opts.design) throw new Error("design required for quote");
      const quote = await session.seatQuery<QuoteView>(opts.seat, { q: "Quote", design: opts.design });
      if (opts.design.bonus > 0 && quote?.ok && quote.bonus === 0) {
        return {
          ...quote,
          note: "design.bonus is ignored (bonus_cost: 0 in this ruleset); use powers instead",
        };
      }
      return quote;
    }
    case "create": {
      if (!opts.design) throw new Error("design required for create");
      const outcome = await session.sendCommand(opts.seat, builders.ItemCreate({ design: opts.design }));
      if (!outcome.accepted) return outcome;
      const notes = [
        "the item is being cast: its cost is paid from mana over the following turns and it reaches the vault when the cast completes",
      ];
      if (opts.design.bonus > 0) {
        const quote = await session
          .seatQuery<QuoteView>(opts.seat, { q: "Quote", design: opts.design })
          .catch(() => null);
        if (quote?.ok && quote.bonus === 0) {
          notes.push("design.bonus is ignored (bonus_cost: 0 in this ruleset); use powers instead");
        }
      }
      return { ...outcome, note: notes.join("; ") };
    }
    case "equip":
      if (opts.item === undefined || opts.hero === undefined) throw new Error("item and hero required for equip");
      return session.sendCommand(opts.seat, builders.ItemEquip({ item: opts.item, hero: opts.hero }));
    case "unequip":
      if (opts.item === undefined) throw new Error("item required for unequip");
      return session.sendCommand(opts.seat, builders.ItemUnequip({ item: opts.item }));
    case "swap":
      if (opts.item === undefined || opts.other === undefined) throw new Error("item and other required for swap");
      return session.sendCommand(opts.seat, builders.ItemSwap({ item: opts.item, other: opts.other }));
    case "break":
      if (opts.item === undefined) throw new Error("item required for break");
      return session.sendCommand(opts.seat, builders.ItemBreak({ item: opts.item }));
  }
}

export async function decide(opts: { seat: number; decision: number; option: string }) {
  const conn = session.seatConn(opts.seat);
  let option = opts.option;
  const rows = await session.seatQuery<DecisionRow[] | null>(opts.seat, { q: "Decisions" });
  const row = (rows ?? []).find((d) => d.id === opts.decision);
  if (row?.kind === "spell.target") {
    const rule = new Map(row.parts).get("core:target/rule")?.[0] ?? "";
    option = normalizeTargetOption(option, rule);
  }
  return session.sendCommand(opts.seat, builders.Decide({ decision: opts.decision, option }));
}

export async function battleAct(opts: {
  seat: number;
  act?: Act;
  cast?: { unit: number; spell?: string; item?: number; target?: number | null; extraMana?: number };
}) {
  const conn = session.seatConn(opts.seat);
  let view = conn.view.battleView();
  let cachedInfo: BattleInfoView | null = null;
  if (!view) {
    cachedInfo = await session.seatQuery<BattleInfoView | null>(opts.seat, { q: "BattleInfo" });
    if (cachedInfo) {
      await session.waitForBattleSync(opts.seat, cachedInfo.battle);
      view = conn.view.battleView();
    }
  }
  if (!view) throw new Error(`seat ${opts.seat} has no open battle`);
  const startTotalEvents = conn.totalEvents;
  let res: session.Outcome;
  if (opts.cast) {
    let spell = opts.cast.spell;
    if (opts.cast.item !== undefined) {
      const info = cachedInfo ?? (await session.seatQuery<BattleInfoView | null>(opts.seat, { q: "BattleInfo" }));
      const unitInfo = info?.combatants.find((c) => c.unit === opts.cast?.unit);
      const charges = unitInfo?.item_charges ?? [];
      const matchingItem = charges.filter((ch) => ch.item === opts.cast?.item);
      if (matchingItem.length === 0) {
        return {
          accepted: false,
          refused: { core: "UnknownItem" },
          reason: `item ${opts.cast.item} is not an equipped charged item on unit ${opts.cast.unit}`,
        };
      }
      const selected = spell ? matchingItem.find((ch) => ch.spell === spell) : matchingItem[0];
      if (!selected) {
        return {
          accepted: false,
          refused: { core: "InvalidOption" },
          reason: `item ${opts.cast.item} holds ${matchingItem.map((m) => m.spell).join(", ")}, not ${spell}`,
        };
      }
      if (selected.charges_left <= 0) {
        return {
          accepted: false,
          refused: { core: "InsufficientMana" },
          reason: `item ${opts.cast.item} (${selected.spell}) has no remaining charges this battle`,
        };
      }
      spell = selected.spell;
    }
    if (!spell) {
      return {
        accepted: false,
        refused: { core: "InvalidOption" },
        reason: "provide cast.spell (or cast.item for an equipped charged item)",
      };
    }
    res = await session.sendCommand(
      opts.seat,
      builders.BattleCast({
        battle: view.battle,
        unit: opts.cast.unit,
        spell,
        target: opts.cast.target ?? null,
        extra_mana: opts.cast.extraMana ?? 0,
      }),
    );
  } else {
    if (!opts.act) throw new Error("provide either `act` or `cast`");
    const initial = await session.sendCommand(opts.seat, builders.BattleAct({ battle: view.battle, act: opts.act }));
    if (
      !initial.accepted &&
      (opts.act.k === "Auto" || opts.act.k === "Quick") &&
      (initial.refused as { core?: string } | null)?.core === "NotYourTurn"
    ) {
      const mySide = view.sides.findIndex((s) => s.seat === opts.seat);
      if (mySide >= 0 && mySide !== opts.act.side) {
        return {
          ...initial,
          reason: `side ${opts.act.side} is not your battle side (your side is ${mySide}); pass side: ${mySide}`,
        };
      }
    }
    res =
      opts.act.k === "Auto" && initial.accepted
        ? await session.driveBattleAuto(opts.seat, view.battle, initial, opts.act.side)
        : initial;
  }
  if (res.accepted) {
    const added = Math.max(0, conn.totalEvents - startTotalEvents);
    const slice = conn.events.slice(Math.max(0, conn.events.length - added));
    const cities = conn.view.mapPieces().cities;
    const cityCaptured = slice
      .filter((e) => e.t === "CityCaptured")
      .map((e) => {
        const raw = (e.raw ?? {}) as { city?: number };
        const cityPiece = typeof raw.city === "number" ? cities.find((c) => c.id === raw.city) : undefined;
        return cityPiece?.name ? { ...raw, cityName: cityPiece.name } : e.raw;
      });
    const myWizard = conn.view.seatSummary().wizard ?? null;
    const endedEvents = [...slice].reverse().filter((e) => e.t === "GameEnded");
    const gameEndedEvent =
      (myWizard !== null
        ? endedEvents.find((e) => (e.raw as { wizard?: number } | undefined)?.wizard === myWizard)
        : undefined) ??
      endedEvents.find((e) => (e.raw as { victory?: boolean } | undefined)?.victory === true);
    let breachResult:
      | { target: { x: number; y: number }; breached: boolean; wall_cells_remaining: number }
      | undefined;
    if (opts.act?.k === "Breach") {
      const postView = conn.view.battleView();
      if (postView) {
        const { x, y } = opts.act.target;
        const idx = y * postView.field.width + x;
        const intact = (postView.field.walls[idx] ?? 0) !== 0;
        const wall_cells_remaining = postView.field.walls.filter((w) => w !== 0).length;
        breachResult = {
          target: { x, y },
          breached: !intact,
          wall_cells_remaining,
        };
      }
    }
    if (cityCaptured.length > 0 || gameEndedEvent || breachResult) {
      return {
        ...res,
        ...(breachResult ? { breach: breachResult } : {}),
        ...(cityCaptured.length > 0 ? { cityCaptured } : {}),
        ...(gameEndedEvent ? { gameOver: { ended: true, event: gameEndedEvent } } : {}),
      };
    }
  }
  return res;
}

export async function screenshot(opts: {
  seat: number;
  element?: "map" | "battle";
  plane?: number;
  x?: number;
  y?: number;
  radius?: number;
  path?: string;
}) {
  const conn = session.seatConn(opts.seat);
  const sum = conn.view.seatSummary();
  const battle = conn.view.battleView();
  const kind = opts.element ?? (battle ? "battle" : "map");

  let bytes: Uint8Array;
  let width = 0;
  let height = 0;
  if (kind === "battle") {
    if (!battle) throw new Error(`seat ${opts.seat} is not in a battle`);
    const info = await session.seatQuery<BattleInfoView>(opts.seat, { q: "BattleInfo" });
    if (!info) throw new Error(`seat ${opts.seat} has no battle info`);
    bytes = renderBattlePng(battle, info);
    width = battle.field.width * 16;
    height = battle.field.height * 16;
  } else {
    const pieces = conn.view.mapPieces();
    const radius = Math.min(opts.radius ?? 8, MAX_RADIUS);
    const defaultPos = sum.units[0] ?? sum.cities[0] ?? { x: Math.floor(conn.width / 2), y: Math.floor(conn.height / 2) };
    const cx = opts.x ?? defaultPos.x;
    const cy = opts.y ?? defaultPos.y;
    bytes = renderMapPng({
      width: conn.width,
      height: conn.height,
      wrapX: conn.wrapX,
      plane: opts.plane ?? 0,
      cx,
      cy,
      radius,
      terrain: conn.terrain,
      visible: conn.visible,
      pieces,
    });
    const side = (radius * 2 + 1) * 14;
    width = side;
    height = side;
  }

  const fileName = `${kind}-seat${opts.seat}-t${conn.turn}-${Date.now()}.png`;
  const defaultPath = join(REPO_ROOT, "test-results", "agent-mcp", fileName);
  const filePath = writeScreenshotFile(
    opts.path ?? defaultPath,
    bytes,
    opts.path === undefined,
    fileName,
  );
  return { path: filePath, element: kind, width, height, bytes: bytes.length };
}

export function writeScreenshotFile(
  filePath: string,
  bytes: Uint8Array,
  allowTmpFallback: boolean,
  fileName: string,
  write: { mkdirSync: typeof mkdirSync; writeFileSync: typeof writeFileSync } = {
    mkdirSync,
    writeFileSync,
  },
): string {
  try {
    write.mkdirSync(join(filePath, ".."), { recursive: true });
    write.writeFileSync(filePath, bytes);
    return filePath;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code;
    if (allowTmpFallback && (code === "EROFS" || code === "EACCES" || code === "EPERM")) {
      const fallbackDir = join(tmpdir(), "agent-mcp");
      write.mkdirSync(fallbackDir, { recursive: true });
      const fallbackPath = join(fallbackDir, fileName);
      write.writeFileSync(fallbackPath, bytes);
      return fallbackPath;
    }
    throw err;
  }
}

export function saveScript(opts: { path: string }) {
  const fullPath = opts.path.startsWith("/") ? opts.path : `${REPO_ROOT}${opts.path}`;
  const script = session.buildScript();
  writeScript(fullPath, script);
  return { path: fullPath, inputs: script.inputs.length };
}

export async function rawCommand(opts: { seat: number; command: Command }) {
  return session.sendCommand(opts.seat, opts.command);
}
