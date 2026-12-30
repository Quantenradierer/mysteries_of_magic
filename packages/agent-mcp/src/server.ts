// MCP stdio server registration (T-899): exposes full headless Core gameplay, mysteries-server
// lobby/multiplayer, rich read/inspection queries, and QA replay/PNG capture tools over stdio.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Command, SeatQuery } from "client-sdk";
import { z } from "zod";
import { actSchema } from "./script";
import * as session from "./session";
import * as tools from "./tools";

const nodePowerSchema = z
  .union([z.literal(50), z.literal(100), z.literal(150)])
  .optional()
  .describe("Node power percentage: 50 (Weak), 100 (Normal, default), 150 (Powerful)");

const seat = z.number().int().min(0).max(13);

const ok = (value: unknown) => ({
  content: [{ type: "text" as const, text: tools.jsonText(value) }],
});

const fail = (err: unknown) => ({
  isError: true,
  content: [{ type: "text" as const, text: err instanceof Error ? err.message : String(err) }],
});

async function run(fn: () => unknown | Promise<unknown>) {
  try {
    return ok(await fn());
  } catch (err) {
    return fail(err);
  }
}

const tileRefSchema = z.object({
  plane: z.number().int().min(0),
  x: z.number().int().min(0),
  y: z.number().int().min(0),
});

const orderSchema = z.discriminatedUnion("t", [
  z.object({ t: z.literal("Done") }),
  z.object({ t: z.literal("Wait") }),
  z.object({ t: z.literal("Sentry") }),
  z.object({ t: z.literal("GoTo"), path: z.array(tileRefSchema).min(1) }),
  z.object({ t: z.literal("Patrol") }),
  z.object({ t: z.literal("Explore") }),
  z.object({ t: z.literal("BuildRoad") }),
  z.object({ t: z.literal("AutoRoad") }),
  z.object({ t: z.literal("Purify") }),
  z.object({ t: z.literal("Clear") }),
]);

const itemDesignSchema = z.object({
  record: z
    .string()
    .describe("CamelCase item type record ID, e.g. `core:itemType/sword` (query `Designer` for available types)."),
  bonus: z
    .number()
    .int()
    .min(0)
    .describe("Numeric bonus of the item type (0 in core, where bonus_cost is 0). Core numeric bonuses are `powers`: `core:itemPower/attack-1..6`, `defence-1..6`, `to-hit-1..3`, `moves-1..4`, `resistance-1..6`, `spell-skill-5|10|15|20`, `spell-save-1..4`; one tier per stat, and jewelry pays double for them."),
  powers: z.array(z.string()),
  icon: z.number().int().min(0),
  name: z.string().nullable(),
  spell: z.string().nullable(),
  charges: z.number().int().min(0),
});

const diploOfferSchema = z.enum([
  "Pact",
  "Alliance",
  "Peace",
  "Threat",
  "War",
  "Tribute",
  "ExchangeSpells",
  "AskJoinWar",
  "BreakAlliance",
]);

const diploTermsSchema = z.object({
  gold: z.number().int().optional(),
  give: z.string().nullable().optional(),
  take: z.string().nullable().optional(),
  third: z.number().int().nullable().optional(),
  mana: z.number().int().optional(),
});

export function createServer(): McpServer {
  const server = new McpServer({ name: "mysteries-of-magic-agent", version: "0.1.0" });

  // --- Connection & Lobby ---

  server.registerTool(
    "start",
    {
      description: "Start a local mysteries-server on port 0 with Core content, or attach to a running mysteries-server URL (or MYSTERIES_SERVER_URL).",
      inputSchema: { serverUrl: z.string().optional() },
    },
    (args) => run(() => session.start(args)),
  );

  server.registerTool(
    "stop",
    { description: "Close open seat sockets and stop any mysteries-server process started by this session.", inputSchema: {} },
    () => run(() => session.stop()),
  );

  server.registerTool(
    "lobby_auth",
    {
      description: "Create a lobby account or sign in to an existing one on mysteries-server.",
      inputSchema: {
        mode: z.enum(["register", "login"]).default("register"),
        name: z.string().min(1),
        password: z.string().min(1),
      },
    },
    (args) => run(() => session.lobbyAuth(args)),
  );

  server.registerTool(
    "lobby_list_games",
    { description: "List open unstarted games on the mysteries-server lobby.", inputSchema: {} },
    () => run(() => session.lobbyListGames()),
  );

  server.registerTool(
    "lobby_open_game",
    {
      description: "Open a configurable Core or online multiplayer game in the mysteries-server lobby.",
      inputSchema: {
        width: z.number().int().positive().optional(),
        height: z.number().int().positive().optional(),
        seed: z.number().int().optional(),
        seats: z
          .array(
            z.union([
              z.enum(["human", "ai", "remote"]),
              z.object({ seat: seat.optional(), kind: z.enum(["human", "ai", "remote"]) }),
            ]),
          )
          .min(2)
          .max(14)
          .optional()
          .describe("Seat kinds: strings (e.g. [\"human\", \"ai\"]) or { seat?, kind } objects (`remote` maps to `human`)."),
        simultaneous: z.boolean().optional(),
        timerSecs: z.number().int().positive().optional(),
        battlePolicy: z.enum(["pause_involved", "defender_choice", "until_contact", "between_turns"]).optional(),
        strategicCombatOnly: z.boolean().optional(),
        difficulty: z.number().int().min(0).max(4).optional(),
        ocean: z.number().int().min(0).optional(),
        landPct: z.number().int().min(10).max(90).optional(),
        nodePower: nodePowerSchema,
        ruleset: z.string().optional().describe("Ruleset ID: \"core-content\" (Core, default) or \"\" (toy/test ruleset)."),
        autoSetup: z.boolean().optional(),
        wizards: z.array(z.string()).optional(),
      },
    },
    (args) => run(() => session.lobbyOpenGame(args)),
  );

  server.registerTool(
    "lobby_claim_seat",
    {
      description: "Claim a human seat on an open lobby game and store its join token.",
      inputSchema: { game: z.number().int().positive(), seat },
    },
    (args) => run(() => session.lobbyClaimSeat(args)),
  );

  server.registerTool(
    "lobby_unclaim_seat",
    {
      description: "Release a claimed human seat on an open lobby game.",
      inputSchema: { game: z.number().int().positive(), seat },
    },
    (args) => run(() => session.lobbyUnclaimSeat(args)),
  );

  server.registerTool(
    "new_game",
    {
      description: "Create a live game directly via POST /games (defaults to preset `core-sp` with ruleset `core-content`: remote seat 0 vs AI seat 1). Recommended minimum map dimensions for `core-sp`: `width >= 36`, `height >= 24` (smaller maps may fail mapgen with `NewGame(Map(Unreachable))`). Note: `preset` selects the seat/setup template (`core-sp`, `core-duel`, `core-ai-vs-ai`, `slice-duel`), whereas `ruleset` selects the content ruleset (`core-content` or `\"\"` for toy/test). `slice-duel` defaults to `ruleset: \"\"` and `autoSetup: false`, leaving seats without wizards (`wizard: null`) until `CreateWizard` / setup commands are sent via `send_command` (use `preset: \"core-duel\"` for an auto-setup 2-seat duel).",
      inputSchema: {
        preset: z.enum(session.PRESET_NAMES).optional().describe("Setup template: \"core-sp\", \"core-duel\", \"core-ai-vs-ai\", or \"slice-duel\". Do not pass these to `ruleset`."),
        seed: z.number().int().optional(),
        width: z.number().int().positive().optional(),
        height: z.number().int().positive().optional(),
        seats: z
          .array(
            z.union([
              z.enum(["human", "remote", "ai", "local", "passive", "empty"]),
              z.object({ seat, kind: z.enum(["human", "remote", "ai", "local", "passive", "empty"]) }),
            ]),
          )
          .min(1)
          .max(14)
          .optional()
          .describe("Seat definitions: { seat, kind } objects or kind strings (e.g. [\"human\", \"ai\"], where `human` maps to `remote`)."),
        difficulty: z.number().int().min(0).max(4).optional(),
        landPct: z.number().int().min(10).max(90).optional(),
        nodePower: nodePowerSchema,
        ruleset: z.string().optional().describe("Ruleset ID: \"core-content\" (Core, default for core-* presets) or \"\" (toy/test ruleset, default for slice-duel)."),
        battlePolicy: z.enum(["pause_involved", "defender_choice", "until_contact", "between_turns"]).optional(),
        strategicCombatOnly: z.boolean().optional(),
        simultaneous: z.boolean().optional(),
        timerSecs: z.number().int().positive().optional(),
        autoSetup: z.boolean().optional(),
        wizards: z
          .array(
            z.union([
              z.string(),
              z.object({
                preset: z.string().optional(),
                books: z.record(z.string(), z.number().int().min(0)).optional(),
                wizardTraits: z.array(z.string()).optional(),
                startingSpells: z.array(z.string()).optional(),
              }),
            ]),
          )
          .optional()
          .describe("Per-seat wizard presets (e.g. \"lumina\") or custom wizard specs ({ preset?, books?, wizardTraits?, startingSpells? })."),
        races: z
          .array(z.string())
          .optional()
          .describe("Optional capital race IDs or names per active seat (e.g. [\"core:race/high-elves\"], [\"high-elves\"], or [\"Human\"])."),
        setup: z.record(z.string(), z.unknown()).optional(),
      },
    },
    (args) => run(() => session.newGame(args)),
  );

  server.registerTool(
    "join_seat",
    {
      description: "Connect a seat directly over WebSocket to mysteries-server and hydrate its local WASM ViewHandle.",
      inputSchema: {
        game: z.number().int().positive().optional(),
        seat: seat.optional(),
        token: z.string().optional(),
        invite: z.string().optional(),
      },
    },
    (args) => run(() => session.joinSeat(args)),
  );

  server.registerTool(
    "leave_seat",
    { description: "Disconnect a seat's WebSocket and free its ViewHandle.", inputSchema: { seat } },
    ({ seat: s }) => run(() => session.leaveSeat(s)),
  );

  // --- Rich Inspection / Read Tools ---

  server.registerTool(
    "get_state",
    {
      description: "Summary for a connected seat: turn, TurnState, wizard, gold/mana, units, cities, visible foes/sites, decisions, active battle, collapsed events (plus `eventDetails` with the city/unit IDs and names behind them, and `disbandedUnits` with unit IDs when `UnitDisbanded` events occur), pending required inputs (research pick, unset city builds, idle units) with the tool that answers each, and refusals.",
      inputSchema: { seat, detail: z.enum(["brief", "full"]).optional() },
    },
    (args) => run(() => tools.getState(args)),
  );

  server.registerTool(
    "view_map",
    {
      description: "ASCII grid of the seat's map on Solarius (0) or Lunarius (1), with terrain codes, fog, cities, units, and sites. The first grid line gives the x of each column, each later line starts with its y. Omit x and y to get the whole map; give both for a window of `radius` (default 5) around them, clipped to the map.",
      inputSchema: {
        seat,
        plane: z.number().int().min(0).max(1).optional(),
        x: z.number().int().min(0).optional(),
        y: z.number().int().min(0).optional(),
        radius: z.number().int().min(1).max(12).optional(),
      },
    },
    (args) => run(() => tools.viewMap(args)),
  );

  server.registerTool(
    "preview_path",
    {
      description:
        "Shortest overland walking/moving path and half-point cost for one of the seat's units, or null. Accepts `to: { plane?, x, y }` or top-level `plane?, x, y` (defaults to the unit's current plane; pass `plane: 0 | 1` to route across a cleared Planar Spire).",
      inputSchema: {
        seat,
        unit: z.number().int().min(0),
        to: z
          .object({
            plane: z.number().int().min(0).max(1).optional(),
            x: z.number().int().min(0),
            y: z.number().int().min(0),
          })
          .optional(),
        plane: z.number().int().min(0).max(1).optional(),
        x: z.number().int().min(0).optional(),
        y: z.number().int().min(0).optional(),
      },
    },
    (args) => run(() => tools.previewPath(args)),
  );

  server.registerTool(
    "list_commands",
    {
      description: "List movable units, legal battle acts, and all supported Command builder names (note: unit `actions` is currently unpopulated by the view; use `unit_action` for `found_city`, `meld`, `order`, `disband`).",
      inputSchema: { seat },
    },
    (args) => run(() => tools.listCommands(args)),
  );

  server.registerTool(
    "get_cities",
    {
      description: "Read CitiesOverview (all seen cities) or full CityView (farmers, farmers_min, builds, buildings, enchantments, garrison, catchment) when `city` is provided. An own city with `build: null` carries a `note`: the build is unset and the rules default (trade goods) applies at next upkeep.",
      inputSchema: { seat, city: z.number().int().min(0).optional() },
    },
    (args) => run(() => tools.getCities(args)),
  );

  server.registerTool(
    "get_armies",
    {
      description: "Read ArmiesView (`units`, `heroes`, and `items` for the item vault, plus `vault_cap`, `hero_limit`, `upkeep`, `overflow`) or single-unit UnitView when `unit` is provided.",
      inputSchema: { seat, unit: z.number().int().min(0).optional() },
    },
    (args) => run(() => tools.getArmies(args)),
  );

  server.registerTool(
    "get_magic",
    {
      description:
        "Read Magic (power, shares, mana_upkeep, upkeep_breakdown, rivals), Spells (spellbook/research), Tax, or item Designer (including `powers[*].allowed_on` item-type compatibility) views (default: `section: \"all\"`). When `section` is \"all\" (or omitted), returns `{ magic, spells, tax, designer }` with each view nested under its key; when `section` is \"magic\" | \"spells\" | \"tax\" | \"designer\", returns that section's fields directly at the top level. In `magic.rivals[]` (or top-level `rivals[]` when `section: \"magic\"`), `can_give` (alias of `receivable`) lists spells you know that the rival can receive (`give` in Tribute/ExchangeSpells) and `can_take` (alias of `exchangeable`) lists spells the rival knows that you can learn (`take` in ExchangeSpells).",
      inputSchema: { seat, section: z.enum(["magic", "spells", "tax", "designer", "all"]).optional() },
    },
    (args) => run(() => tools.getMagic(args)),
  );

  server.registerTool(
    "get_decisions",
    { description: "List pending Decision prompts requiring a response from this seat as `{ total, items }` (matching other list tools). spell.target rows carry `spell`, `rule`, `optionFormat` (e.g. `tile:<plane>,<x>,<y>`, `unit:<id>`, `city:<id>`, `city:<id>/realm:<n>` for Spell Ward, `wizard:<id>`, `node:<id>`, `enchantment:<id>`) and a note that an empty option cancels the cast without refunding mana.", inputSchema: { seat } },
    (args) => run(() => tools.getDecisions(args)),
  );

  server.registerTool(
    "inspect_tile",
    {
      description:
        "Surveyor TileInfo, specialEffects yield/effect metadata when a map special is present, and any cleared site TreasureView for a tile.",
      inputSchema: {
        seat,
        plane: z.number().int().min(0).max(1).optional(),
        x: z.number().int().min(0),
        y: z.number().int().min(0),
      },
    },
    (args) => run(() => tools.inspectTile(args)),
  );

  server.registerTool(
    "list_city_sites",
    {
      description:
        "List the legal found_city candidate tiles around one of the seat's units (): explored tiles with can_found become `candidates`, nearby explored tiles with a SessionError reason become `blocked` near misses. Relay of the server's own Tile view; no rule logic here.",
      inputSchema: {
        seat,
        unit: z.number().int().min(0),
        plane: z.number().int().min(0).max(1).optional(),
        radius: z.number().int().min(1).max(tools.MAX_RADIUS).optional(),
      },
    },
    (args) => run(() => tools.listCitySites(args)),
  );

  server.registerTool(
    "get_reports",
    {
      description: "Read Astrologer, History, or ScoreBreakdown views (default: `section: \"all\"`).",
      inputSchema: {
        seat,
        section: z.enum(["astrologer", "history", "score", "all"]).optional(),
        report: z.enum(["astrologer", "history", "score", "all"]).optional(),
      },
    },
    (args) => run(() => tools.getReports(args)),
  );

  server.registerTool(
    "get_battle",
    {
      description:
        "Read active BattleView, BattleInfoView, LegalActs, per-unit `unitReach` (adjacent Move paths, meleeTargets, rangedTargets), and optional RangedPreview / BattleAutoStep suggestion (`autoStep` is an `Act` compatible with `battle_act`, or `null`). Also returns `mySide` (`0` = defender, `1` = attacker; pass as `side` to `battle_act` `{ k: 'Auto', side }`), `isDefender`, `activeSide` / `active_side`, `defender_seat`, and `attacker_seat`. For Move acts, `path` must start at the unit's current cell `[{ x, y }, ...]`.",
      inputSchema: {
        seat,
        rangedPreview: z.object({ attacker: z.number().int().min(0), target: z.number().int().min(0) }).optional(),
        includeAutoStep: z.boolean().optional(),
      },
    },
    (args) => run(() => tools.getBattle(args)),
  );

  server.registerTool(
    "explain_stat",
    {
      description:
        "Ask mysteries-server to explain a derived stat (`ExplainQuery`). `stat` accepts a numeric `StatId` or string alias (City: 201 `food`, 202 `food_upkeep`, 203 `food_net`, 204 `max_pop`, 205 `growth`, 206 `production`, 207 `gold_tax`, 208 `gold`, 209 `rebels`, 244 `power`/`city_power`, 245 `research`/`city_research`, 246 `unit_cost`/`unit_cost_pct`/`unit_cost_reduction`; Unit: 210 `to_hit`, 211 `to_block`, 212 `melee`, 213 `defence`, 214 `ranged`, 215 `ranged_to_hit`, 220 `unit_gold`, 240 `unit_level`, 241 `heal_parts`, 243 `resistance_vs`; Wizard: 221 `units_gold`, 230 `cast_cost`, 232 `research_cost`, 233 `research_points`, 242 `power`/`wizard_power`). `subject` must be `{ kind: \"World\" }` or `{ kind: \"Wizard\" | \"Unit\" | \"City\", id: number }` (PascalCase `kind`).",
      inputSchema: {
        seat,
        stat: z.union([z.number().int().min(0), z.string().min(1)]),
        subject: z.discriminatedUnion("kind", [
          z.object({ kind: z.literal("World") }),
          z.object({ kind: z.literal("Wizard"), id: z.number().int().min(0) }),
          z.object({ kind: z.literal("Unit"), id: z.number().int().min(0) }),
          z.object({ kind: z.literal("City"), id: z.number().int().min(0) }),
        ]),
      },
    },
    (args) =>
      run(() =>
        tools.explainStat({
          seat: args.seat,
          stat: args.stat,
          subject: args.subject as Parameters<typeof tools.explainStat>[0]["subject"],
        }),
      ),
  );

  server.registerTool(
    "query_seat",
    {
      description: "Send any typed SeatQuery JSON directly to mysteries-server (escape hatch).",
      inputSchema: { seat, query: z.object({ q: z.string() }).passthrough() },
    },
    (args) => run(() => tools.querySeat({ seat: args.seat, query: args.query as SeatQuery })),
  );

  // --- Gameplay Actions ---

  server.registerTool(
    "move_units",
    {
      description:
        "Move a stack of units along a `path` or auto-resolve the shortest `pathPreview` to `to: { plane?, x, y }` (or top-level `plane?, x, y`). Pass `plane: 0 | 1` to route across a cleared Planar Spire. Set `toward: true` to move as far as legally possible toward the target when the full path is blocked by water or unexplored terrain; note that `toward: true` stops on the adjacent tile before an enemy-occupied tile (initiating an attack requires an explicit `path`, e.g. `[start, destination]`).",
      inputSchema: {
        seat,
        units: z.array(z.number().int().min(0)).min(1),
        path: z.array(tileRefSchema).min(1).optional(),
        to: z
          .object({
            plane: z.number().int().min(0).max(1).optional(),
            x: z.number().int().min(0),
            y: z.number().int().min(0),
          })
          .optional(),
        plane: z.number().int().min(0).max(1).optional(),
        x: z.number().int().min(0).optional(),
        y: z.number().int().min(0).optional(),
        toward: z.boolean().optional(),
      },
    },
    (args) => run(() => tools.moveUnits(args)),
  );

  server.registerTool(
    "unit_action",
    {
      description: "Set a unit order (Done, Wait, Sentry, GoTo, Patrol (hold still), Explore (scout alone), BuildRoad, Purify; pass `order` with `{ t: \"Sentry\" }` discriminator `t`), found a city, meld a node, or disband. Note: GoTo is stored and executes at the start of each turn (move_units first if you want to spend remaining moves this turn). Patrol takes one random step per turn (so it will walk units out of a city; use Sentry to hold a garrison).",
      inputSchema: {
        seat,
        action: z.enum(["order", "found_city", "meld", "disband"]),
        unit: z.number().int().min(0).optional(),
        units: z.array(z.number().int().min(0)).optional(),
        order: orderSchema.optional(),
      },
    },
    (args) => run(() => tools.unitAction(args)),
  );

  server.registerTool(
    "city_action",
    {
      description: "Manage a city: set production build, assign farmers, buy production, sell building, or rename (1–12 characters).",
      inputSchema: {
        seat,
        city: z.number().int().min(0),
        action: z.enum(["set_build", "set_farmers", "buy", "sell", "rename"]),
        item: z.string().optional(),
        farmers: z.number().int().min(0).optional(),
        building: z.string().optional(),
        name: z.string().optional(),
      },
    },
    (args) => run(() => tools.cityAction(args)),
  );

  server.registerTool(
    "magic_action",
    {
      description:
        "Manage wizard magic & economy: set_tax, set_split (slider: \"mana\" | \"research\" | \"skill\"; share: 0–1000 per-mille, summing to 1000 across the three sliders), set_lock, alchemy, research, cast (targeted spells prompt via get_decisions/decide when casting completes), cancel_cast, cancel_enchantment, dispel (mana is spent; strength defaults to mana if omitted), or auto_production.",
      inputSchema: {
        seat,
        wizard: z.number().int().min(0).optional(),
        action: z.enum([
          "set_tax",
          "set_split",
          "set_lock",
          "alchemy",
          "research",
          "cast",
          "cancel_cast",
          "cancel_enchantment",
          "dispel",
          "auto_production",
        ]),
        halfGold: z.number().int().min(0).optional(),
        slider: z
          .string()
          .optional()
          .describe("Slider name for set_split / set_lock: \"mana\", \"research\", or \"skill\""),
        share: z
          .number()
          .int()
          .min(0)
          .max(1000)
          .optional()
          .describe(
            "Target share for set_split on a 0–1000 per-mille scale (summing to 1000 across mana/research/skill; e.g. 500 = 50%, 1000 = 100%)",
          ),
        locked: z.boolean().optional(),
        from: z.string().optional(),
        amount: z.number().int().min(0).optional(),
        spell: z.string().optional(),
        extraMana: z.number().int().min(0).optional(),
        enchantment: z.number().int().min(0).optional(),
        strength: z.number().int().min(0).optional(),
        factor: z.number().int().min(1).optional(),
        mana: z.number().int().min(0).optional(),
        on: z.boolean().optional(),
      },
    },
    (args) => run(() => tools.magicAction(args)),
  );

  server.registerTool(
    "diplomacy_action",
    {
      description:
        "Parley with another wizard or propose treaties/tributes/spell exchange. For Tribute/ExchangeSpells/AskJoinWar, pass terms as a nested object (e.g. { offer: 'Tribute', terms: { gold: 50 } }, or { offer: 'ExchangeSpells', terms: { give: '<your spell from can_give/receivable>', take: '<rival spell from can_take/exchangeable>' } }).",
      inputSchema: {
        seat,
        action: z.enum(["parley", "propose"]),
        to: z.number().int().min(0),
        offer: diploOfferSchema.optional(),
        terms: diploTermsSchema.optional(),
      },
    },
    (args) => run(() => tools.diplomacyAction(args)),
  );

  server.registerTool(
    "item_action",
    {
      description:
        "Quote or forge an item design, or equip, unequip, swap, or break hero/vault items. `create` starts an overland cast (it needs Enchant Item or Forge Relic and no other spell being cast): mana is paid over turns and the item reaches the vault when the cast completes. `design.record` uses camelCase `core:itemType/<name>` (e.g. `core:itemType/sword`, `core:itemType/axe`, `core:itemType/staff`, `core:itemType/wand`, `core:itemType/shield`, `core:itemType/jewelry`). Core item crafting uses `design.powers` (`core:itemPower/*`, e.g. `core:itemPower/flaming`, `core:itemPower/giant-strength`, `core:itemPower/resist-magic`, `core:itemPower/haste`, `core:itemPower/flight`, `core:itemPower/invisibility`) rather than `design.bonus` (`design.bonus` is ignored because `bonus_cost` is `0` in core; pass `0`).",
      inputSchema: {
        seat,
        action: z.enum(["quote", "create", "equip", "unequip", "swap", "break"]),
        design: itemDesignSchema.optional(),
        item: z.number().int().min(0).optional(),
        hero: z.number().int().min(0).optional(),
        other: z.number().int().min(0).optional(),
      },
    },
    (args) => run(() => tools.itemAction(args)),
  );

  server.registerTool(
    "decide",
    {
      description:
        "Answer an open decision prompt (spell target, vault overflow, prisoner, hero/mercenary/merchant offer, etc.). Hero/mercenary/merchant offers accept \"accept\" (requires gold >= price) or \"decline\". For a spell.target decision the option is `<kind>:...` per the decision's `optionFormat` from get_decisions (`tile:<plane>,<x>,<y>`, `unit:<id>`, `city:<id>`, `city:<id>/realm:<n>` for Spell Ward, `wizard:<id>`, `node:<id>`, `enchantment:<id>`); tile shorthand `<plane>,<x>,<y>` is accepted. An empty option cancels the cast and the mana is not refunded.",
      inputSchema: { seat, decision: z.number().int().min(0), option: z.string() },
    },
    (args) => run(() => tools.decide(args)),
  );

  server.registerTool(
    "battle_act",
    {
      description:
        "Execute one tactical battle act or cast a combat spell. `act` requires `k` and its fields: `{ k: 'Auto', side: 0|1 }` (`side` is `0` for defender, `1` for attacker — use `get_battle.mySide`), `{ k: 'Quick', side: 0 }` (defender-only: side 0 before any unit has acted; refused for side 1 / attacker or after any unit acts), `{ k: 'Flee', unit }` (retreats the entire army and ends the battle immediately on the first call; do not send Flee for additional units), `{ k: 'Move', unit, path: [{ x, y }, ...] }`, `{ k: 'Melee', unit, target }`, `{ k: 'Ranged', unit, target }`, `{ k: 'Breach', unit, target: { x, y } }`, `{ k: 'Summon', unit }` (uses Creature Summoning instead of attacking), `{ k: 'Wait', unit }`, or `{ k: 'Done', unit }`. Move.path must start at the unit's current cell and step through adjacent cells. Sending `Auto` enables auto-combat and drives `BattleAutoStep` turns until `BattleEnded`, a non-auto side, or step cap. For `cast`, pass `{ unit, spell?, item?, target?, extraMana? }` where `unit` is the numeric ID of one of your own units (caster or hero) and `target` (when required) is a numeric unit ID (not `\"unit:<id>\"` as in `decide`). To cast from an equipped Wand/Staff's per-battle charges without spending `hero_mana` or wizard mana, pass `item` (from `get_battle.info.combatants[].item_charges` or `get_armies.items`) and optionally omit `spell`.",
      inputSchema: {
        seat,
        act: actSchema.optional(),
        cast: z
          .object({
            unit: z.number().int().min(0).describe("ID of one of your own units (caster or hero)"),
            spell: z.string().optional().describe("Spell ID to cast (optional when `item` is provided)"),
            item: z
              .number()
              .int()
              .min(0)
              .optional()
              .describe("Equipped item ID to cast from its per-battle charges without spending hero_mana or wizard mana"),
            target: z.number().int().min(0).nullable().optional(),
            extraMana: z.number().int().min(0).optional(),
          })
          .optional(),
      },
    },
    (args) => run(() => tools.battleAct(args)),
  );

  server.registerTool(
    "end_turn",
    {
      description: "End this seat's turn (sends Ready) and optionally waits for AI seats to finish their turn so the new turn is ready. Returns `events` collapsed into consecutive runs (e.g. `{ t: \"PhaseRaised\", count: 22 }`), `eventDetails` (which city, unit, wizard or random event, with `cityName`/`unitType` where known), `disbandedUnits` (with unit IDs) when `UnitDisbanded` events occur, plus a `pending` array of required player input (research pick, unset city builds, idle units) with the tool name that answers each.",
      inputSchema: {
        seat,
        waitForAi: z.boolean().optional(),
        timeoutMs: z.number().int().positive().optional(),
      },
    },
    (args) => run(() => session.endTurn(args.seat, { waitForAi: args.waitForAi, timeoutMs: args.timeoutMs })),
  );

  server.registerTool(
    "wait_for_turn",
    {
      description: "Wait until it is `seat`'s turn, an open decision arrives, or an active battle awaits `seat`.",
      inputSchema: { seat, timeoutMs: z.number().int().positive().optional() },
    },
    (args) => run(() => session.waitForTurn(args.seat, args.timeoutMs)),
  );

  server.registerTool(
    "send_command",
    {
      description: "Send any raw Command JSON envelope as a seat (escape hatch).",
      inputSchema: { seat, command: z.object({ t: z.string() }).passthrough() },
    },
    (args) => run(() => tools.rawCommand({ seat: args.seat, command: args.command as Command })),
  );

  // --- QA Extras ---

  server.registerTool(
    "screenshot",
    {
      description: "Render a headless PNG snapshot of the seat's overland map or tactical battlefield and return its file path.",
      inputSchema: {
        seat,
        element: z.enum(["map", "battle"]).optional(),
        plane: z.number().int().min(0).max(1).optional(),
        x: z.number().int().min(0).optional(),
        y: z.number().int().min(0).optional(),
        radius: z.number().int().min(1).max(12).optional(),
        path: z.string().optional(),
      },
    },
    (args) => run(() => tools.screenshot(args)),
  );

  server.registerTool(
    "save_script",
    {
      description: "Save the current game setup and all accepted inputs to a replayable JSON script.",
      inputSchema: { path: z.string().min(1) },
    },
    (args) => run(() => tools.saveScript(args)),
  );

  server.registerTool(
    "load_script",
    {
      description: "Create a fresh game and deterministically replay a saved script, checking batch counts and event kinds. If it fails, the game that was active before stays active.",
      inputSchema: { path: z.string().min(1) },
    },
    (args) => run(() => session.loadScript(args.path)),
  );

  server.registerTool(
    "errors",
    {
      description: "List captured server refusals, bad inputs, and WebSocket errors; pass `since` (`next` cursor) for new errors only.",
      inputSchema: { seat: seat.optional(), since: z.number().int().min(0).optional() },
    },
    (args) => run(() => session.readErrors(args)),
  );

  server.registerTool(
    "debug_step_ai",
    {
      description: "Advance an AI (or AI vs AI) game by `turns` turns (default 1), returning every AI command submitted, any AI refusals, and refreshing any debug-inspected views.",
      inputSchema: {
        game: z.number().int().positive().optional(),
        turns: z.number().int().min(1).max(100).optional(),
      },
    },
    (args) => run(() => session.debugStepAi(args)),
  );

  server.registerTool(
    "debug_ai_log",
    {
      description: "Read the authoritative host command log (`Command`, `TurnReady`, `WindowDone`, `TurnEnd`, `Timeout`) and captured AI command refusals.",
      inputSchema: {
        game: z.number().int().positive().optional(),
        since: z.number().int().min(0).optional(),
        seat: seat.optional(),
        limit: z.number().int().min(1).max(2000).optional(),
      },
    },
    (args) => run(() => session.debugAiLog(args)),
  );

  server.registerTool(
    "debug_game_overview",
    {
      description: "Omniscient overview of all seats/wizards in the current game: turn, ended, active/awaiting seats, gold, mana, power, research, casting, cities, units, heroes, and treaties.",
      inputSchema: {
        game: z.number().int().positive().optional(),
      },
    },
    (args) => run(() => session.debugGameOverview(args)),
  );

  server.registerTool(
    "debug_inspect_seat",
    {
      description: "Open or refresh a read-only debug ViewClient for any numeric seat (including AI seats) or `\"all\"` (omniscient ViewScope::All, bound to numeric `seat: 0`). Note: `get_state`, `view_map`, `get_cities`, `get_armies`, `get_magic`, `get_reports`, `get_battle`, and `screenshot` always take a numeric `seat` ID (use the numeric `seat` returned by this tool).",
      inputSchema: {
        game: z.number().int().positive().optional(),
        seat: z.union([seat, z.literal("all")]).optional(),
      },
    },
    (args) => run(() => session.debugInspectSeat(args)),
  );

  return server;
}
