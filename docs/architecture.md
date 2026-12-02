# Master of Magic Remake – Architecture

Dec 2, 2026 · @Bernd Schmidt

## Summary

The remake is built around one deterministic, headless simulation core written in **Rust**. The same crates compile to WebAssembly for the browser, where the core runs in a Web Worker, and natively for the server. UI, renderer and input stay **TypeScript** (React + PixiJS) and talk to the core only through three seams: **commands in**, **events and patches out**, and a **data-plus-modifier rules engine**. Content is data: Classic 1.31 itself ships as a data mod, community data mods need no toolchain at all, and Rhai scripts are an optional second tier.

Scope: the requirements spec ("Master of Magic – Functional Requirements Specification", SET/WLD/TRN/ECO/CTY/UNT/HER/ITM/MAG/CMB/DIP/AI/EVT/WIN/UI/SYS/NFR requirements, the BUG-01 to BUG-18 list of 1.31 bugs, 196 acceptance tests) is the base product; its Later planned tab (LP-01 to LP-34) is the extension list this design must absorb without a rewrite. Since 2026-12-02, version 1 also includes hotseat and live online play (LP-09, without async), simultaneous turns and their battle rules (LP-10, LP-11), reconnect and AI takeover (LP-12), up to 14 wizards (LP-15) and free map size up to 240 × 160 (from LP-21); see the spec's NFR-01.

### Decisions at a glance

| # | Area | Decision | Main reason |
| --- | --- | --- | --- |
| 1 | Language | Rust core, compiled to WebAssembly for the browser and natively for the server; TypeScript for UI, renderer and input | Determinism, one engine on client and server, speed for 14-wizard AI (ADR-01) |
| 2 | Simulation | Headless core crates: no I/O, no clock, no OS randomness, no floats in rule maths | Replays, multiplayer, tests and AI need bit-identical results |
| 3 | State | Entity tables keyed by integer IDs in ordered collections, plus flat map layers; written only through a transaction that records a patch log | Cheap diffs for UI, network and undo |
| 4 | Input | Every human, AI or network action is a serialisable `Command` enum value; the core validates it and emits `Event`s | One path for play, AI, replay, undo, spectators, tests |
| 5 | Randomness | xoshiro128\*\* streams per subsystem, integer and fixed-point maths, `BTreeMap`/`IndexMap` only | Same seed + same commands ⇒ same state hash, native and WASM |
| 6 | Rules | Content as schema-checked JSON; behaviour as modifiers and triggers in ordered phases; non-decomposable algorithms as Rust rule functions; "why" traces for every number | Retorts, enchantments, globals and mods compose without core changes |
| 7 | Mods | Three tiers: **data mods** (first-class, no toolchain), **Rhai scripts**, official Rust modules; Classic content is itself a data mod; 1.31 bugs as quirk flags | Anyone can mod; Classic stays untouched (ADR-02) |
| 8 | Turns | Pluggable `TurnScheduler`: sequential (classic), hotseat, simultaneous | Simultaneous turns without changing rules |
| 9 | Network | Server-authoritative command log on a native Rust server (axum + tokio) running the same core | Hidden information, cheat resistance, async play (ADR-03) |
| 10 | AI | Rust crate in the core workspace; its own Worker in the browser, a thread on the server; sees only its seat's view; time budget | AI takeover, no cheating by accident |
| 11 | Map | N planes × W × H from day one (classic 2 × 60 × 40), flat struct-of-arrays layers | Larger maps and extra planes are data |
| 12 | Presentation | React + PixiJS in TypeScript, fed by MessagePack patches and events from the core Worker; TS types generated from Rust | Fast rendering, large UI ecosystem |
| 13 | Persistence | Save = setup + command log + snapshots, MessagePack + compression, in OPFS/IndexedDB or the cloud | Replays and migration come for free |
| 14 | Testing | AT-xxx as Rust scenario tests; native vs WASM hash cross-check; property tests; Playwright for the UI | The spec becomes the regression suite |
| 15 | Fidelity | Every documented 1.31 bug is a named quirk in a data registry with a policy (reproduce, fixable, never); Classic ships with all reproducible quirks on; any deviation from 1.31 is a labelled option, never a Classic default (§6) | Classic stays exact (NFR-07); fixes stay one switch away and enter the ruleset lock |
| 16 | Turn pipeline | Classic end of turn is one ordered list of named phases taken from 1.31's Next\_Turn\_Calc, held as data and run as logged SysPhase commands (§7) | Order changes results (events before upkeep, AI moves before growth); mods insert phases without code |

### ADR-01 Rust core, compiled to WebAssembly and native

- **Context.** The game must run in the browser (LP-03) and the same simulation must run on a server for online and asynchronous play. Multiplayer, replays and AI takeover need bit-identical results on every machine. Late-game turns with 14 wizards on maps of 100,000+ tiles put AI and pathfinding under real load.
- **Decision.** All simulation code — core, rules engine, classic rule functions, combat, map, AI, mod host, session host — is Rust in one Cargo workspace. It is compiled to `wasm32-unknown-unknown` with `wasm-bindgen` (packaged by `wasm-pack`) for the browser, and natively for the server and tools. UI, renderer and input stay TypeScript.
- **Why.** *Determinism:* fixed-width integer types, no implicit floats, ordered collections, and Clippy lints that forbid float arithmetic and `HashMap` in rule crates; one source gives one result natively and in WASM, checked in CI. *Server reuse:* the server runs the core natively, with no JavaScript runtime. *Performance:* no garbage-collector pauses and predictable speed for AI and pathfinding, without a second language for hot kernels. *Type safety:* exhaustive `match` over `Command`, `Effect` and `Event` enums; ownership makes the transaction rule enforceable, because rule code receives `&State` and `&mut Tx`, never `&mut State`.
- **Costs.** *The TS↔WASM boundary:* calls must be coarse (a whole command in, patch bytes out), every crossing serialises, and two type systems must stay in sync, so TS types are generated from Rust (§11). *Build complexity:* Cargo + wasm-pack + wasm-opt + pnpm; debugging WASM in the browser is weaker than debugging TypeScript (DWARF support exists only as a Chrome DevTools extension). *Contributor pool:* fewer Rust developers than TypeScript developers; modders are unaffected because data mods and Rhai scripts need no Rust. *Multithreading:* WASM threads need `SharedArrayBuffer`, which needs cross-origin isolation (COOP/COEP headers) and constrains embedding third-party content; version 1 therefore uses no shared-memory threads and gets parallelism from separate Workers, each with its own WASM instance.
- **Not changed.** React + PixiJS remain the UI and renderer: the UI benefits from the web ecosystem (accessibility, i18n, testing), and nothing in the Rust decision requires a Rust UI.

## 1. Layering

The core is a pure state machine: `apply(state, command) → (state′, events, patch)`. It is one set of Rust crates that runs as WebAssembly in a Web Worker in the browser and as native code on the server, and it is the only place game rules execute.

&#91;embedded content: layers and packages · Rust core and host, TypeScript client\]

Read top down: TypeScript clients send commands, the Rust session host orders and checks them, the core applies them and returns events plus a patch; the host filters both per seat before they go back up. Rules data and mods are loaded into the core once per game.

| Layer | Crate or package | Language | Runs in | Must not touch |
| --- | --- | --- | --- | --- |
| Simulation core | `mom-std`, `mom-core`, `mom-rules`, `mom-map`, `mom-combat` | Rust (`no_std` + `alloc`) | Worker (WASM), server (native) | I/O, clock, OS randomness, threads, floats in rule maths, `HashMap` |
| Classic rules | `mom-rules-classic` (rule functions) + `data/classic-content` (a data mod) | Rust + JSON | loaded by the core | — |
| Mod host | `mom-modhost`: loader, validator, patcher, Rhai engine | Rust | inside the core | anything outside its host API |
| Session host | `mom-session` | Rust | Worker locally; inside `mom-server` online | rendering |
| AI | `mom-ai` | Rust | own Worker (WASM), server thread | core internals: it sees a seat view |
| WASM bindings | `mom-wasm` | Rust, generating TS types | core Worker | rule logic |
| Client | `client-web`, `ui`, `renderer`, `client-sdk` | TypeScript | main thread | game rules |
| Persistence | `mom-persist` (format, migrations) + TS storage adapter (OPFS, IndexedDB) | Rust + TS | Worker | game rules |

The dependency rule is enforced by the compiler: the core crates are `#![no_std]` with `alloc`, so file, network, clock and thread APIs do not exist there; `clippy.toml` disallows `HashMap`/`HashSet`; rule crates deny `clippy::float_arithmetic`; Cargo's dependency graph makes upward imports impossible.

```rust
/// Everything the outside world can do with a running game.
pub trait Simulation {
    fn lock(&self) -> &RulesetLock;                          // base ruleset + mods + versions (§6)
    fn apply(&mut self, env: &CommandEnvelope) -> Result<Outcome, Reject>;
    fn view(&self, seat: SeatId) -> SeatView;                // fog-filtered projection for one seat
    fn explain(&self, q: &ExplainQuery, seat: SeatId) -> Result<Explanation, Reject>;
    fn snapshot(&self) -> Snapshot;
    fn hash(&self) -> u64;                                   // xxh3 over the canonical state bytes
}

pub struct Outcome { pub events: Vec<Event>, pub patch: Patch, pub hash: u64 }
```

### The TypeScript ↔ WebAssembly boundary

- **Where the core runs.** `core.worker.ts` instantiates the `mom-wasm` module and holds one `GameHandle`. The main thread never calls WASM directly; it talks to the Worker with `postMessage`, transferring `Uint8Array` buffers (ownership moves, nothing is copied).
- **Coarse calls only.** One crossing per command, per explain query, per view request; never per-entity getters. A command goes in as bytes, a batch of host messages (events + filtered patch + hash) comes out as bytes.
- **One codec.** MessagePack (`rmp-serde` in Rust, `@msgpack/msgpack` in TS) is used at the boundary, on the WebSocket and inside saves, so a message looks the same wherever it travels. JSON is used only for content files and debugging. The canonical state bytes for hashing use `postcard` inside Rust only.
- **Generated types.** Every boundary type derives `serde` and `ts_rs::TS`; the build writes `.d.ts` files into `client-sdk/generated`, and CI fails when the committed files differ from freshly generated ones.
- **Map layers** cross once as raw typed arrays in the seat snapshot, then as tile patches; the renderer keeps its own copy.
- **Explanations** cross like any other result: `Explanation { stat, value, steps: [{ phase, source, label, args, op, operand, result }] }` where `label` is an i18n key and numbers are integers with an explicit scale, so the UI formats and localises them without doing any arithmetic.
- **Online play** sends the same bytes over a WebSocket from the server. The client's Worker then runs the WASM core in *view mode* (its seat view only), which answers tooltips, odds previews and pre-checks locally; the server stays the only authority.

```rust
#[wasm_bindgen]
pub struct GameHandle { host: SessionHost }

#[wasm_bindgen]
impl GameHandle {
    pub fn submit(&mut self, envelope: &[u8]) -> Vec<u8>;   // MessagePack in, MessagePack HostMsg batch out
    pub fn explain(&self, query: &[u8]) -> Vec<u8>;
    pub fn seat_view(&self, seat: u32) -> Vec<u8>;
}
```

## 2. Game state model

State is a set of entity tables keyed by integer IDs in ordered collections, plus flat map layers. It is mutable, but only through a transaction (`Tx`) that records every write as a reversible patch op. This is an "ECS-lite": fixed core fields per entity kind, plus an open component map that data mods and scripts extend.

| Option | For | Against | Verdict |
| --- | --- | --- | --- |
| Persistent immutable structures (`im` crate) | Undo and diffs for free | Allocation per change; AI that tries thousands of hypothetical moves pays for it | Rejected |
| Archetype ECS (`bevy_ecs`, `hecs`) | Fastest bulk iteration, parallel systems | Classic has ≤ 1,000 units and ≤ 100 cities (SYS-06); query scheduling is complexity without payoff; iteration order and change tracking must be re-engineered for determinism | Rejected |
| Trait objects per entity kind | Mirrors the original code | Rules live in methods; mods cannot extend | Rejected |
| **Entity tables + component maps + patch log** | Plain data, `serde`-serialisable and diffable; data mods add components with schemas; patches give undo, network deltas and UI updates | Write API must be generated, not hand-written | **Chosen** |

### Entities and IDs

- **Runtime IDs** are `u32` newtypes from one counter stored in state, never reused within a game, so a command log or replay that names unit 1,207 always means the same unit.
- **Content IDs** are namespaced strings (`classic:unit/spearmen`, `frostlands:spell/frost-nova`). At load they are interned to `u16` indices in sorted-string order, so the index is deterministic for a given ruleset lock. Saves store the strings.
- **Enchantments are entities**, not flags on their target. A global enchantment targets `World`, Flame Blade a unit, Famine a city. Upkeep, dispel, Spell Binding, Detect Magic and "remove on mana shortfall" (ECO-13) then all work on one table.
- **Seats are not wizards.** A seat is a controller slot (local human, remote human, AI profile, empty); a wizard is the in-game entity. ReMoM's reconstruction of 1.31 references the human player index about 1,000 times in 39 files (merchants only for the human, AI difficulty bonuses, flee rules, AI-only spell looting). The remake turns each into a rule keyed on the wizard's `rule_profile` (`ClassicHuman` or `ClassicAi`), fixed at setup. AI takeover changes who sends commands, never which rules apply; in multiplayer every human wizard gets `ClassicHuman`.

Items keep two numbers: `value`, the item's worth used by the anvil, merchants and lair tables, and `paid`, the mana actually charged at the forge. In Classic the anvil returns 50% of `value` (quirk `classic.item-value-ignores-forge-discount`, ITM-05); the fixed rule uses `paid`. Items sit in a hero slot, the 4-slot vault or a battle's loot list; a fifth item opens a decision (ITM-05).

Capacities are rules data, not array sizes: 1,000 units and 100 cities (SYS-06), new units refused above 980 (950 for AI and neutral units, except lair guardians and summoned demons), 6 heroes per wizard, 9 units per stack and garrison, 4 vault items, 250 prefab items. Because unit IDs only grow, "newest first" (the ECO-13 disband order) is simply descending ID.

```rust
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS)]
pub struct UnitId(pub u32);              // likewise CityId, WizardId, EnchId, SiteId, ItemId, BattleId
pub struct DefId<K>(u16, PhantomData<K>); // interned content ID

pub struct GameState {
    pub meta: Meta,                                 // turn, phase, next_id, lock, settings
    pub rng: RngStreams,                            // every stream's state (§4)
    pub wizards: Table<WizardId, Wizard>,
    pub cities: Table<CityId, City>,
    pub units: Table<UnitId, Unit>,                 // heroes = units with a hero component
    pub items: Table<ItemId, Item>,
    pub enchantments: Table<EnchId, Enchantment>,
    pub sites: Table<SiteId, Site>,                 // nodes, lairs, towers, portals
    pub conditions: Table<CondId, Condition>,       // running events: Bad Moon, Plague, Mana Short
    pub battles: Table<BattleId, BattleState>,      // several at once in simultaneous turns (§10)
    pub decisions: Table<DecisionId, Decision>,     // prompts with deadlines (§3)
    pub map: MapState,                              // flat layers per plane (§9)
    pub ext: BTreeMap<ModKey, Value>,               // world-level state owned by mods
}

/// Iteration is always ascending by ID.
pub struct Table<I: Ord, T> { rows: BTreeMap<I, T> }

#[derive(Tracked, Serialize, Deserialize)]           // Tracked generates the recording setters
pub struct Unit {
    pub id: UnitId, pub def: DefId<UnitDef>, pub owner: Owner,
    pub plane: u8, pub x: u16, pub y: u16,
    pub xp: u16, pub damage: u16, pub ammo: u8, pub weapon: WeaponGrade,
    pub orders: Option<UnitOrders>,                  // Go To, Patrol, Build Road (TRN-02)
    pub c: Components,                               // BTreeMap<ComponentKey, Value>
}

pub struct Enchantment {
    pub id: EnchId, pub spell: DefId<SpellDef>, pub caster: WizardId,
    pub target: TargetRef, pub cast_cost: u32, pub upkeep: u32, pub flags: EnchFlags,
}

pub enum TargetRef { World, Wizard(WizardId), City(CityId), Unit(UnitId),
                     Tile { plane: u8, x: u16, y: u16 }, Site(SiteId) }

/// Dynamic values for mod components: no float variant exists.
pub enum Value { Int(i64), Bool(bool), Str(SmolStr), Id(EntityRef), List(Vec<Value>), Map(BTreeMap<SmolStr, Value>) }
```

### Writes, patches and diffs

Rule code receives `&GameState` for reading and `&mut Tx` for writing, never `&mut GameState`; the borrow checker enforces the discipline. `#[derive(Tracked)]` generates typed setters that apply the write and append a patch op holding the previous value.

```rust
pub enum PatchOp {
    Create { table: TableKey, id: u32, value: Value },
    Delete { table: TableKey, id: u32, prev: Value },
    Set    { table: TableKey, id: u32, field: FieldKey, value: Value, prev: Value },
    Tile   { layer: LayerKey, index: u32, value: u16, prev: u16 },
}

impl Tx<'_> {
    pub fn state(&self) -> &GameState;
    pub fn unit(&mut self, id: UnitId) -> UnitWriter<'_>;    // tx.unit(id).set_damage(3)
    pub fn create_unit(&mut self, u: NewUnit) -> UnitId;     // takes the next ID from meta.next_id
    pub fn destroy(&mut self, e: EntityRef);
    pub fn set_tile(&mut self, layer: LayerKey, index: u32, v: u16);
    pub fn emit(&mut self, e: Event);
}
```

One command produces one `Patch` (a list of ops). The same patch serves four uses:

1. **Undo of safe moves (LP-19):** apply the inverse ops; only allowed if the command was marked `revealed: false, started_combat: false`.
2. **Network and UI deltas:** the session host filters ops by seat visibility and sends them; the client store applies them to its copy of the seat view.
3. **Change notification:** derived caches (catchment food, stack strength, spatial index, unrest) subscribe to table/field keys and invalidate themselves.
4. **Debugging:** a replay viewer shows exactly what each command changed.

**Derived data is never state.** Anything computable from state (max city size, income, unit stats after modifiers) is a memoised query, rebuilt after load and invalidated by patches. Only values the original keeps as running totals — population points, research progress, casting progress, accumulators such as the raider counter (WLD-39) — are stored.

**Canonical bytes and hash:** the state is serialised with `postcard` (ordered maps, fixed-width integers, never `usize`), and the 64-bit xxh3 hash is taken over those bytes. Because nothing platform-sized or unordered is serialised, a native x86-64 build and the wasm32 build produce the same bytes and the same hash.

## 3. Commands and events

Every input — a click, an AI decision, a network message, a replay step, a test step — is a serialisable `Command`. The core checks it against state and rules, applies it in one transaction and returns events plus a patch. There is no other way to change game state.

&#91;embedded content: command → core → event flow · 1 check, 1 transaction\]

Rejected commands change nothing and return a typed reason, which the UI shows and the AI logs. Clients never mutate state; they apply the filtered patch they receive.

```rust
#[derive(Serialize, Deserialize, TS)]
pub struct CommandEnvelope {
    pub seq: u64,                 // total order, assigned by the session host
    pub seat: SeatId,             // authenticated by the host, never trusted from the payload
    pub turn: u32,
    pub client_ref: Option<u32>,  // lets the client match the reply to its request
    pub cmd: Command,
}

#[derive(Serialize, Deserialize, TS)]
#[serde(tag = "t")]
pub enum Command {
    UnitMove { units: Vec<UnitId>, path: Vec<TileRef> },
    UnitOrder { units: Vec<UnitId>, order: UnitOrders },          // Patrol, Build Road, Purify, Meld
    CitySetBuild { city: CityId, item: ContentRef },
    CityBuy { city: CityId },
    CitySetFarmers { city: CityId, farmers: u8 },
    MagicSetSplit { mana: u16, research: u16, skill: u16 },       // per mille
    SpellCast { spell: ContentRef, target: Option<TargetRef>, extra_mana: Option<u32> },
    ResearchPick { spell: ContentRef },
    DiploPropose { to: WizardId, offer: DiploOffer },
    BattleAct { battle: BattleId, act: BattleAction },            // §10
    Decide { decision: DecisionId, option: SmolStr },             // answers to prompts, below
    TurnReady,
    SysPhase { phase: PhaseId },                                  // issued only by the scheduler
    Mod { module: ModKey, name: SmolStr, args: Value },           // script or official-module commands
}

pub trait CommandHandler {
    fn validate(&self, s: &GameState, c: &Command, by: WizardId, r: &Rules) -> Result<(), Reject>;
    fn apply(&self, tx: &mut Tx, c: &Command, by: WizardId, r: &Rules);   // emits events via tx.emit
}

#[derive(Serialize, Deserialize, TS)]
pub struct Event { pub kind: EventKind, pub turn: u32, pub seq: u64, pub vis: Visibility }
pub enum Visibility { All, Owner(WizardId), Tile { plane: u8, x: u16, y: u16 } }
```

**Decisions inside a command.** Some rules stop and ask: raze or occupy (CTY-18; a human is asked only while that wizard's Raze City setting is on, an AI answers through its client), hero, mercenary and merchant offers (HER-08, UNT-13, ITM-07), a fifth item with a full vault (ITM-05), a rival's treaty proposal (DIP-04), lair confirmation (WLD-17). These become `Decision` records in state (`{ id, seat, kind, options, default, deadline }`). The core pauses that line of resolution, emits `decision.required`, and continues when a `decide` command arrives. A turn timer, an AI takeover or a hotseat "auto" setting answers with the default, so no prompt can hang a multiplayer game.

**End-of-turn work is commands too.** The scheduler issues `sys.phase` commands for income, growth, research, random events and offers. The log therefore holds the complete history, and a replay needs nothing but the setup and the log.

**Hooks are not events.** Rule hooks (§5) run synchronously inside the transaction and may change state. Events are outputs for presentation, logs and AI; nothing in the core reacts to them, so their order and wording can change without affecting determinism.

| Feature | How it uses the command path |
| --- | --- |
| Multiplayer (LP-09, LP-10) | Host orders commands, applies them once, sends each seat its filtered patch |
| Replays and "what happened while you moved" (LP-14) | Setup + log, re-executed; events re-rendered |
| Undo of safe moves (LP-19) | Inverse of the last patch, allowed only if the command neither revealed a tile nor started a battle (flags set by the handler) |
| Spectators (LP-14) | Observer seat with an "all" or "follow wizard X" view filter |
| AI takeover (LP-12) | The seat's controller changes; the command stream does not |
| Tutorial and advisor (LP-34) | A script mod or official module listens to events and may add a validator that blocks commands outside the lesson |
| Tests (§13) | Scenario = setup + commands + assertions on state, events and explanations |

### Settings that change rules, and debug commands

The 1.31 settings file mixes presentation toggles with switches that change outcomes. The remake splits them. Rule-relevant switches are per-wizard game options held in state and changed only by a logged `SetOption` command: Strategic Combat Only (CMB-02, CMB-30), Raze City (CTY-18) and Random Events (EVT-08, which disables events for the rest of the game). Everything else in SYS-02 (sound, music, message toggles, animations, End of Turn Wait, Enemy Moves, Spell Book Ordering, Expanding Help) is client-only and outside the lock. A replay therefore reproduces battles resolved strategically and cities razed by prompt.

Debug codes (NFR-08: Alt+PWR, Alt+RVL, Alt+P) and the test console the Acceptance tests tab relies on are `Debug` commands. They are refused unless the game was created with debug enabled; that flag is part of the lock, shown in the save list, and excludes the game from the Hall of Fame and leaderboards.

## 4. Determinism

Same setup + same command log ⇒ the same 64-bit state hash after every command, in the native server build and in the WebAssembly build on every browser. CI proves it on every merge (§13). NFR-03 asks only that saves reproduce; multiplayer, replays and AI takeover need the stronger guarantee.

| Source of divergence | Rule in the core crates |
| --- | --- |
| Clock and OS randomness | Core crates are `no_std`: no `std::time`, no `getrandom`, no `thread_rng`. Time exists only in the session host and enters the core as commands (a timer expiry becomes a logged `Decide` with the default option) |
| Floating point | No `f32`/`f64` in rule crates (`#![deny(clippy::float_arithmetic)]`); the `Value` type has no float variant; content schemas accept integers and rationals written as strings (`"3/2"`), never decimals |
| Integer overflow | Rust panics on overflow in debug builds and wraps in release; core crates set `overflow-checks = true` in every profile so all builds behave alike. Deliberate wrap-around happens only in named quirk helpers using `wrapping_*` |
| Hash-ordered collections | `HashMap`/`HashSet` are disallowed (their hasher is randomly seeded per process); tables use `BTreeMap`, `BTreeSet` or `IndexMap` with deterministic insertion; sorts are stable with a total key ending in the entity ID |
| Platform-sized types | `usize` never enters state or serialised data (it is 32-bit in wasm32, 64-bit natively) |
| Library algorithm changes | Random-number distributions are our own code, not `rand`'s `gen_range`, whose algorithm may change between versions; `Cargo.lock` is committed; the engine version is part of the ruleset lock |
| Concurrency | The core is single-threaded. AI runs in parallel Workers or threads, but its output is commands the host orders by `seq` |
| Panics | A panic is a bug, never a rule outcome. Natively the host catches it and rejects the command; in the browser the Worker restarts from the last snapshot plus log. Both paths report the command and hash |
| Mod scripts | Rhai is built integer-only and float-free, with no clock, I/O or randomness registered; see below |

### Random streams

One generator per subsystem, each seeded from `xxh3_128(game_seed, stream_name, key)`. Adding a die roll in combat (say, a flanking mod) then shifts nothing in map generation, random events or other battles, and simultaneous-turn conflict resolution does not change later draws.

```rust
/// Our own distribution code over rand_xoshiro::Xoshiro128StarStar (rand_core API).
pub trait Rng {
    fn below(&mut self, n: u32) -> u32;                         // 0..n, documented rejection sampling
    fn die(&mut self, sides: u32) -> u32;                       // 1..=sides: the spec's 1d10, 1d512, d100
    fn percent(&mut self, p: u32) -> bool;                      // whole percent, classic style
    fn pick<'a, T>(&mut self, xs: &'a [T]) -> &'a T;
    fn weighted<'a, T>(&mut self, xs: &'a [(T, u32)]) -> &'a T;
}

pub struct RngStreams { streams: BTreeMap<StreamKey, Xoshiro128StarStar> }
// Classic stream names: mapgen, city, events, offers, neutral (raiders, monsters),
// diplomacy, combat keyed by battle ID, and mod:<mod-id> for each mod.
```

xoshiro128\*\* has 128 bits of state and uses only 32-bit operations, so it is equally fast in wasm32 and natively. Stream states are part of `GameState` and therefore of saves and hashes. AI clients get a per-turn seed from the host, so AI-only test games (AT-AI-02, AT-AI-04) are reproducible too.

Not a goal: reproducing the original game's exact random sequence. The original seeds from the clock and draws from one global generator in call order; matching it would freeze the remake's call order to the 1994 code. The remake matches distributions and rules, which is what the acceptance tests check (for example AT-CMB-07: 30% hit rate within 1% over 10,000 rounds).

For reference, 1.31 uses one global generator (ReMoM random.c), reseeds it from the timer on every load and swaps in a saved seed for the AI part of end of turn. The remake keeps every stream state in the save instead, so loading and replaying the same inputs gives the same rolls (NFR-03, AT-NFR-03). Acceptance tests phrased as "reload and repeat" (for example AT-CMB-04, flee 100 times) therefore run as loops over seeds, not reloads.

### Deterministic scripts

- **Rhai** is compiled with the `only_i64` and `no_float` features, so scripts cannot even write a float. Its object maps are ordered (`BTreeMap`), so iterating a map gives the same order everywhere. Scripts run on an engine with no standard I/O; the host registers only the mod API (§6), and randomness comes from a host function bound to the mod's own `mod:<id>` stream.
- **Limits are counted, not timed.** Rhai's operation limit counts interpreter operations, so a runaway script stops at the same point on every machine; call depth, string, array and map sizes are capped as well. Exceeding a limit disables the mod for that game through a logged, deterministic event.
- **Lua, if added later,** needs the same guarantees by other means: Lua's `/` always yields a float and the order of `pairs()` over a hash table is unspecified, so a Lua front end would have to remove float division, provide ordered iteration and count instructions instead of time (§6).

### Classic integer behaviour

The original keeps most values in signed 16-bit integers and rounds at specific points. The remake reproduces this deliberately, never by accident:

- **Caps that exist in the rules** are rules data: gold and mana capped at 30,000 at turn end (SYS-06), 1,000 units, 100 cities.
- **Fractions and rounding points** use `Fx(i64)` (milli-units) and `mul_div(a, b, c, Rounding)`, where every call names its rounding (`Floor`, `Trunc`, `HalfUp`). Conjurer's upkeep −25% "rounded up" and the tax unrest steps have explicit rounding in the classic data and an acceptance test each.
- **Overflow and wrap-around** that the original exhibits (ReMoM marks about 1,500 places as `OGBUG` on its main branch of 30 Nov 2026, and its Bugs-And-Quirks-Triage.md checks 491 of them against the 1.31 assembly) are reproduced only through named helpers — `wrap_i16(x)`, `wrap_u8(x)` (the 8-bit relation add after a Peace Treaty, DIP-14; scaled AI city values above 255, AI-09), `trunc_div(a, b)` — and only where a named quirk flag is on (§6). With the flag off, the value is computed in full precision.

## 5. Rules engine

Rules are split three ways: **content** (what exists: 214 spells, 14 races, 35 heroes, buildings, retorts, events) is schema-checked JSON shipped in data mods; **effects** (how content changes numbers and reacts to moments) are declarative modifiers, grants and triggers attached to that content, also data; **rule functions** (the few algorithms that do not decompose, such as melee resolution or map generation) are named Rust functions in `mom-rules-classic`, which a script or official module may wrap or replace. Retorts, enchantments, globals, events and mods all speak the same effect language, so they compose without core changes.

### Content as data

Content types are Rust structs deriving `serde` and `schemars::JsonSchema`; the build publishes one versioned JSON Schema per content kind (`schemaVersion` 1, 2, …), which the validator, the in-browser data editor and any JSON-aware text editor use for checking and autocomplete. Content kinds: `unit`, `race`, `building`, `spell`, `hero`, `itemType`, `itemPower`, `retort`, `terrain`, `special` (minerals), `site` (lairs, nodes, towers), `event`, `aiProfile`, `victory`, `battlefield`, `difficulty`, `component` (new per-entity data fields), `ruleConstants` (tables such as tax unrest steps, distance multipliers, XP thresholds, quirk flags). Files are JSON; YAML is accepted by the mod tools and converted when packing.

### Stats: every number is a query

Any value a rule or tooltip needs is a registered **stat** evaluated against a context: `unit.melee`, `unit.toHit`, `unit.resistanceVs`, `spell.castCost`, `spell.combatDistanceMult`, `spell.researchCost`, `city.food`, `city.maxSize`, `city.unrest`, `city.power.religious`, `node.power`, `wizard.upkeep.mana`, `offer.chance.hero`. Rules never read a stored derived number; they ask `r.stat(id, ctx)`.

```rust
pub struct StatDef {
    pub id: StatId,
    pub ctx: CtxShape,                                   // which context fields it needs: unit, wizard, battle, versus
    pub base: fn(&StatCtx, &Rules) -> Fx,                // from content or a rule table
    pub round: Rounding,                                 // the original's rounding point
    pub clamp: Option<(Fx, Fx)>,
}

#[derive(Deserialize, JsonSchema)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Effect {
    Modifier { key: SmolStr, stat: StatId, scope: Scope, when: Option<Cond>, op: Op, value: Expr,
               phase: Option<Phase>, priority: Option<i16>, group: Option<SmolStr>, round: Option<Rounding> },
    Grant    { key: SmolStr, tag: TagId, scope: Scope, when: Option<Cond> },     // abilities, immunities
    Trigger  { key: SmolStr, on: HookId, scope: Option<Scope>, when: Option<Cond>, act: TriggerBody },
    Restrict { key: SmolStr, command: CommandKind, when: Cond, reason: I18nKey }, // Planar Seal
    Replace  { key: SmolStr, rule: RuleFnId, with: ScriptFn },                   // scripts / official modules
    Around   { key: SmolStr, rule: RuleFnId, with: ScriptFn },
}

pub enum TriggerBody { Actions(Vec<Action>), Script(ScriptFn) }
pub enum Op { Add, Pct, Mul, Cap, Floor, Set }
pub enum Scope { Self_, Target, Owner, OwnerUnits, OwnerCities, AllWizards, OtherWizards,
                 AllUnits, Side, EnemySide, Aura, World }
```

`Expr` and `Cond` are a small typed expression language: a string such as `"max(1, ceil(base * 3 / 4))"` or `"spell.realm in ['life','nature']"` is parsed once at load into an AST that can only read context fields and call whitelisted pure functions. No loops, no state access: it is safe to evaluate inside the core and cheap to explain.

### Collecting and ordering modifiers

Effect **providers** say which effects are live for a context: the unit's own definition, its experience level, its enchantments, its items, hero abilities, its owner's retorts, every wizard's global enchantments, the city's enchantments and buildings, battle enchantments, running conditions (Bad Moon, Mana Short), the tile's terrain and node aura, and mods' always-on effects. Providers keep a per-stat index updated from patches, so evaluation touches only modifiers for that stat.

Modifiers apply in a fixed, total order: **phase**, then **priority**, then **source rank** (base ruleset before mods, mods in load order), then content ID, then entity ID.

| Phase | Op used | Classic examples |
| --- | --- | --- |
| `base` | — | Unit table value, spell table cost, building food |
| `level` | add | Experience levels, hero levels, Warlord and Crusade level steps |
| `flat` | add | Flame Blade +2 melee, Holy Armor +2, items, node aura +2 melee, ranged, defence and resistance for creatures of the node's realm (WLD-14) |
| `pct` | pct (summed per `group`, applied once) | Casting cost: book discount, realm Mastery −15%, Runemaster −25%; item cost: Artificer −50% + Runemaster −25% (ITM-03 says additive) |
| `mult` | mul | Evil Omens ×3/2, Warp Creature ×1/2, combat distance multiplier |
| `cap` | cap / floor | Channeler distance ≤ ×1, city size ≤ 25, to-hit ≥ 10% |
| `set` | set | Berserk defence = 0, Shatter attacks = 1 |
| `round` | — | Stat's own rounding (floor, trunc, round half up) |

Aggregation rules live on the stat or group: most sum, but "best value on each side applies to all its units" (Leadership, Prayermaster, Holy Bonus, Resistance to All) is a group with `aggregate: 'max'`.

### Hooks

Triggers attach to named moments the core and mom-`rules-classic` raise inside the transaction. Classic hook IDs include `turn.start`, `phase.income`, `phase.growth`, `phase.research`, `phase.events`, `phase.offers`, `turn.end`, `spell.beforeCast` (may cancel: Life Force, Tranquility, Suppress Magic dispel checks), `spell.afterCast` (Nature's Wrath punishes the caster), `unit.created` (Doom Mastery adds Chaos Channels), `unit.died`, `city.captured`, `wizard.banished`, `combat.start`, `combat.turnStart` (Wrack, Terror, Call Lightning), `combat.beforeAttack`, `combat.afterDamage`, `combat.end` (Zombie Mastery). Script mods and official modules may declare new hook IDs and raise them from their own rule functions. Triggers on one hook run in the same total order as modifiers.

The list above is illustrative. In Classic every end-of-turn phase in the pipeline of §7 raises its own hook (`phase.<name>`, for example `phase.upkeep`, `phase.xp`, `phase.heal`), so a mod can attach to any step of the 1.31 order. Combat adds `combat.spellCast` on the node square (the WLD-14 fizzle check) and `city.enteredEmpty` (CMB-31).

Declarative actions cover most content: `damage`, `heal`, `resist` (roll with modifier, then branch), `dispel`, `addEnchantment`, `removeEnchantment`, `spawnUnit`, `changeTerrain`, `adjust` (gold, mana, fame, DP), `endCondition`, `emit`. Anything more needs a script (§6).

### Explanation traces ("why")

Every stat can be evaluated in explain mode. The fast path computes only the number; explain mode re-runs the same ordered list and records each step. Tooltips (LP-05), the Tax Collector advisor and hit-odds previews (LP-29) call `sim.explain` on demand, never during simulation.

```rust
#[derive(Serialize, TS)]                         // crosses to the UI as MessagePack (§1)
pub struct Explanation {
    pub stat: StatId, pub value: i64, pub scale: u16,     // value / 10^scale, formatted by the UI
    pub steps: Vec<ExplainStep>,
    pub parts: Vec<Explanation>,                          // sub-stats: rebels = tax + tension − buildings − garrison
}
#[derive(Serialize, TS)]
pub struct ExplainStep { pub phase: Phase, pub source: SourceRef, pub label: I18nKey,
                         pub args: Vec<Value>, pub op: Op, pub operand: i64, pub result: i64 }
```

### Worked examples from the spec

**1. Evil Omens (global that changes every wizard's rules).** "Life and Nature spells cost 50% more"; the 1.31 code applies it to every wizard, caster included (Spell reference tab).

```json
{
  "id": "classic:spell/evil-omens", "realm": "death", "rarity": "veryRare",
  "category": "global", "cost": { "overland": 1100 }, "upkeep": 10,
  "effects": [{
    "kind": "modifier", "stat": "spell.castCost", "scope": "allWizards",
    "when": "spell.realm in ['life','nature']",
    "op": "mul", "value": "3/2", "phase": "mult"
  }]
}
```

The enchantment entity targets `world`; the globals provider offers its effects to every wizard's `spell.castCost` query. A "caster immune" fix is a one-line patch (`scope` → `otherWizards`) in a data mod (§6).

**2. Channeler (retort that caps another rule).** "Combat spells ignore the distance multiplier (max ×1); mana upkeep of enchantments and summoned units −50%" (MAG-11; ECO-15 makes the halving apply to the wizard's whole mana upkeep: units, city and global enchantments).

```json
{
  "id": "classic:retort/channeler", "picks": 2,
  "effects": [
    { "kind": "modifier", "stat": "spell.combatDistanceMult", "scope": "owner", "op": "cap", "value": "1" },
    { "kind": "modifier", "stat": "wizard.upkeep.mana", "scope": "owner",
      "when": "upkeep.source in ['enchantment','summon']", "op": "pct", "value": "-50", "group": "upkeep" }
  ]
}
```

The distance multiplier's base comes from a rule table (`[[0,"1/2"],[5,"1"],[10,"3/2"],[15,"2"],[20,"5/2"],["*","3"]]`, other plane ×3). For AT-MAG-11 (Fire Bolt, 10 mana, battle 8 tiles from the fortress) the trace reads: base 10 → distance ×3/2 = 15 → Channeler caps the multiplier at ×1 = **10**. At the fortress the ×1/2 survives the cap, as the original does.

**3. Bad Moon (random event as a condition entity).** Death wizards' religious buildings +50% power, Life wizards' −50%; ends with chance (turns active − 2) / 20 per turn after its 4th turn (EVT-06).

```json
{
  "id": "classic:event/bad-moon", "kind": "condition", "exclusiveGroup": "moon-conjunction-manashort",
  "effects": [
    { "kind": "modifier", "stat": "city.power.religious", "scope": "allWizards",
      "when": "owner.books.death > 0", "op": "pct", "value": "50", "group": "religious" },
    { "kind": "modifier", "stat": "city.power.religious", "scope": "allWizards",
      "when": "owner.books.life > 0", "op": "pct", "value": "-50", "group": "religious" },
    { "kind": "trigger", "on": "phase.events", "when": "self.turnsActive > 4",
      "do": [{ "chance": "(self.turnsActive - 2) * 5", "then": [{ "endCondition": "self" }] }] }
  ]
}
```

Divine and Infernal Power (+50% in the same `religious` group) and Dark Rituals (×2, phase `mult`) stack with it by the phase rules, with no code aware of the combination.

**4. Chaos Surge with a 1.31 bug as a quirk flag.** "Chaos creatures on all battlefields +2 attack, defence and resistance"; in 1.31 only the human player's Chaos Surge takes effect.

```json
{
  "id": "classic:spell/chaos-surge", "category": "global", "cost": { "overland": 1000 }, "upkeep": 40,
  "enabledIf": { "quirkGate": "classic.chaos-surge-human-only", "require": "caster.ruleProfile == 'classic-human'" },
  "effects": [
    { "kind": "modifier", "stat": "unit.melee",      "scope": "allUnits", "when": "unit.realm == 'chaos' && inBattle", "op": "add", "value": "2" },
    { "kind": "modifier", "stat": "unit.defense",    "scope": "allUnits", "when": "unit.realm == 'chaos' && inBattle", "op": "add", "value": "2" },
    { "kind": "modifier", "stat": "unit.resistance", "scope": "allUnits", "when": "unit.realm == 'chaos' && inBattle", "op": "add", "value": "2" }
  ]
}
```

`quirkGate` reads: while the flag is on, also require the condition. Classic ships with the flag on; a "1.31 bug fixes" data mod turns it off. The rules data never mentions the human player directly, only the rule profile, so the bug behaves the same in multiplayer and after AI takeover.

**5. Unit upkeep (ECO-15): per-unit stats feeding an empire total.** Some 1.31 modifiers act after summing, so the engine has aggregate stats: an aggregate sums a per-entity stat over a scope, then runs its own modifier phases on the total.

- `unit.upkeep.gold` = cost / 50 rounded up, from the unit record (Classic data sets every race's Spearmen and the Dwarven Swordsmen to 0, which is 1.31's load-time patch); `set 0` for Noble heroes, Torin and undead normal units; heroes take their table upkeep; AI wizards `pct −25` on Hard and `−50` on Impossible.
- `wizard.upkeep.units.gold` = sum over the wizard's units, then `add −fame`, then `floor 0`.
- `unit.upkeep.mana` = table upkeep, `pct +50` if undead, Conjurer `mul 3/4` rounded up, plus each unit enchantment's upkeep. `wizard.upkeep.mana` = units + city and global enchantments, then Channeler `mul 1/2` on the whole total.

The upkeep phase (§7) reads these two totals and applies the ECO-13 shortfall rule; the Tax Collector shows the same trace.

## 6. Mod system

**Data mods are the main way to mod the game**: new or changed units, spells, buildings, races, heroes, items, terrain, maps and balance, with no scripting and no Rust or WebAssembly build. Classic 1.31 content itself ships as a data mod. Rhai scripts are an optional second tier for behaviour that data cannot express. A game is defined by a **ruleset lock**: the engine version, the mods in load order with exact versions and content hashes, and the game settings (including quirk flags).

&#91;embedded content: mod loading pipeline · data first, scripts optional\]

Every mod is validated and merged as data before any script loads; a game made only of data mods never starts a script engine. Any step can fail; the game then does not start, and the report names the mod, file and JSON path. Only mods that affect the simulation enter the lock; skins and UI-only mods do not, so two players can use different skins in one online game.

### Mod tiers

| Tier | Contains | Toolchain for the modder | Runs code? | Examples |
| --- | --- | --- | --- | --- |
| **1 Data mod** | Manifest, content records, patches, locales, assets | None: a text editor or the in-browser data editor, then a zip | No: declarative effects and expressions only | Classic 1.31 itself; new races, units, spells, heroes, items, retorts (LP-23); balance rulesets; "1.31 bug fixes"; maps and scenarios (LP-31); AI profiles; seasons tables (LP-22) |
| **2 Script mod** | A data mod plus `.rhai` files bound to hooks, rule-function wraps, new commands, AI scoring hooks | None: scripts are text, interpreted by the engine | Yes, sandboxed Rhai | Flanking and height (LP-28), quests (LP-25), trade routes (LP-26), victory conditions (LP-24) |
| **3 Official module** | A Rust crate in this repository, built into the engine | Rust (project team only) | Native / WASM | Simultaneous-turn scheduler (LP-10), teams (LP-13), hot-path rules |
| Later: plugin | A WebAssembly component built from any language against a published interface | The modder's own compiler | Sandboxed WASM inside the core (for example via a pure-Rust interpreter with fuel metering) | Heavy custom AIs, total conversions |
| Client-only | Skins, UI panels (TypeScript) | Asset tools / TS | In the client only, outside the lock | Classic-look skin, modern UI (LP-04), empire overview (LP-06) |

The project's own LP features use only the public mod API wherever performance allows, which keeps that API honest.

### Data mods in detail

- **Layout.** A folder or `.zip`: `mod.json`, `content/*.json`, `patches/*.json`, `locales/*.json`, `assets/`, and in tier 2 `scripts/*.rhai`.
- **Versioned schema.** One JSON Schema per content kind, generated from the Rust types with `schemars` and published with each engine release. A mod declares the `schemaVersion` it was written for; when the schema changes, the engine upgrades older content with schema migrations, so old data mods keep working.
- **Validator.** The same Rust validation code runs in three places: in the game (WASM) when a mod is enabled, in the `momod validate` command-line tool, and in the web data editor. It checks the schema, that every referenced ID exists, building-prerequisite cycles, that every expression parses and type-checks, and balance lints (warnings only).
- **Editor.** An in-browser data editor (TypeScript UI over the WASM validator) generates forms from the JSON Schema, previews a unit's final stats with the explain trace, and exports the zip. Text-editor users get autocomplete from the `$schema` reference.
- **Classic is a data mod.** The Classic game is the engine + `mom-rules-classic` (stat definitions, rule functions and hooks, in Rust) + the `classic-content@1.31` data mod. Rule functions are referenced from data by name, so a data mod can switch formulas without code.

### Classic content: sources and the original data files

ReMoM reconstructs the 1.31 program, not its data. Unit, hero and creature stats, spell costs, upkeep and research costs, building costs, upkeep and prerequisites, terrain movement costs, the racial unrest table and item power costs live in the original's data files (SPELLDAT.LBX, BUILDDAT.LBX, TERRSTAT.LBX, ITEMPOW.LBX and tables in the executable's data segment), which neither ReMoM nor this project ships. The Classic data mod is therefore authored from the spec's reference tabs and their cited sources.

Every Classic record carries provenance: `{ source, verified, note }`, for example `source: "spec: Units & races / manual Table I"`. The validator lists unverified records; the Classic parity gate (§16) allows none that an acceptance test touches. A developer tool, `momod import-lbx`, reads a licensed copy of the original files (record layouts as in ReMoM's LBX loaders and public format notes) and writes only a diff report against classic-content; records are then corrected by hand with `source: "measured: original data file"`. Whether players may load values from their own copy at run time is an open decision (§17).

Loading is one pipeline for Classic and every mod: discover, resolve load order, parse JSON or YAML, check against the declared schemaVersion and migrate, apply patches in order, intern IDs, check references and prerequisite cycles, compile expressions, freeze into an immutable `Rules` value shared by the core, the AI and explain, and hash the result into the ruleset lock. The spec's own 1.31 load-time patch (Spearmen and Dwarven Swordsmen pay no gold, ECO-15) is simply those records' data.

### Manifest

```json
{
  "id": "frostlands", "version": "1.2.0", "tier": "data",
  "engine": "^1.0.0", "schemaVersion": 1, "base": "classic-content@^1.31",
  "dependsOn": { "qol-core": "^2.0.0" },
  "conflicts": { "grim-balance": "*" },
  "loadAfter": ["qol-core"],
  "affectsSim": true,
  "content": ["content/**/*.json"],
  "patches": ["patches/*.json"],
  "scripts": null,
  "save": { "dataVersion": 3, "migrations": "migrations/", "removable": false }
}
```

A tier-2 mod sets `"tier": "script"` and adds `"scripts": { "files": ["scripts/frost.rhai"], "hooks": { "combat.afterDamage": "on_after_damage" }, "around": { "classic:combat.rangePenalty": "range_penalty" } }`.

### Patch semantics, load order and conflicts

- **Load order:** topological sort over `dependsOn` and `loadAfter`/`loadBefore`, ties broken by mod ID, so the order is identical on every machine. An unsatisfied range or a declared conflict stops the load.
- **Add** a record with a new ID (error if the ID exists). **Merge** small overrides with JSON Merge Patch (RFC 7396). **Patch** precisely with JSON Patch (RFC 6902), extended with key selectors for arrays, because every effect carries a `key`. **Delete** a record only if nothing references it or the same mod patches the references.

```json
[
  { "target": "classic:spell/evil-omens",
    "patch": [{ "op": "replace", "path": "/effects[key=cost]/scope", "value": "otherWizards" }] },
  { "target": "classic:unit/spearmen", "merge": { "cost": 12, "melee": 2 } }
]
```

- **Conflict reporting:** the loader records, for every record and JSON path, which mods wrote it. Two mods writing the same path is a warning that names both and the winner (the later one in load order); the mod browser shows these as conflict hot spots.

### Fidelity layer: 1.31 bugs and deviations

Every 1.31 behaviour the spec calls a bug is a row in a quirk registry, `ruleConstants.quirks` in the Classic data mod. A row names its flag, spec reference, ReMoM function, policy and the rule function or data patch that implements it. Rules read only the flag; they never test for "the human player" (§2).

| Policy | Meaning | In Classic | Examples |
| --- | --- | --- | --- |
| reproduce | 1.31 behaviour kept; a fixed version exists behind the same flag | On | Most rows below |
| fix-only | Must not be reproduced: hangs, reads of undefined memory | Always fixed; listed as a deviation | BUG-08 Warp Creature hang; CMB-30 reads of player −1 |
| host | Save or timing behaviour, applied by the session host | On | SYS-04 autosave keeps moves |
| client | UI-only; outside the lock | On, per client | SET-08 Myrran message; SYS-02 Esc does not write the settings file |

Profiles. "Classic 1.31" turns every reproduce row on; "Classic, bugs fixed" is the official data mod that turns them off; "Custom" exposes each flag in game setup. Flags enter the ruleset lock, so a save or replay records which bugs were live.

Deviations run the other way: remake behaviour 1.31 never had, such as a pre-battle Manual/Auto choice or a simulated tactical auto-resolve (CMB-02), or RNG state kept across loads (NFR-03). Each is a named option in a deviation registry, off in Classic unless the spec makes it the default (only NFR-03 does), and labelled as a deviation in the UI.

Coverage is checked, not hoped for. A CI step scans the spec tabs for "1.31 bug" and BUG-nn mentions and fails when one has no registry row or recorded decision. Every reproduce row has a scenario pair: flag on gives the 1.31 result, flag off the fixed one. Spec items still marked "to verify in a real 1.31 game" (heroes leaving on a gold shortfall, mana-shortfall removal order, Torin's mana upkeep bit test, which guild gives +3 power, the Chaos Channels trigger) are rows with status `unverified`: their default follows ReMoM and flips by data once measured.

Representative rows; the full list lives in data/classic-content/quirks.json:

| Quirk flag | 1.31 behaviour kept | Spec | Implemented in |
| --- | --- | --- | --- |
| classic.melee-block-counted-twice | Defender's to-block bonus is subtracted from the attacker's to-hit and also applied to its blocks | CMB-07 | rule function combat.rollStrike |
| classic.thrown-breath-no-weapon-tohit | Thrown, breath and gaze get no to-hit from weapon quality, Holy Weapon or items | CMB-07 | stat combat.toHit (when clause) |
| classic.ranged-minus-10-mp | A ranged attack removes 10 movement points instead of ending movement, so a unit with more than 10 can shoot again | CMB-06, CMB-24 | rule function combat.actionCost |
| classic.city-defender-extra-3 | Every defender in a city battle gets another +3 defence | CMB-12 | stat combat.defence |
| classic.strategic-combat-131 | Defender's spell attack overwritten; melee-round healing reads the ranged channel; units with 0 melee add nothing for thrown, breath or gaze; books set rather than add per realm; when neither side ends above 10 melee strength every unit in the battle dies (ReMoM's stale-winner analysis) | CMB-30 | rule function combat.strategic |
| classic.node-fizzle-base-cost | A spell fizzled on the node square is charged at its uncut base cost | WLD-14 | hook combat.spellCast |
| classic.item-value-ignores-forge-discount | Artificer and Runemaster lower the mana paid at the forge, not the stored item value; the anvil returns 50% of the stored value, a mana profit with both retorts | ITM-05 | item creation rule; Item.value vs Item.paid (§2) |
| classic.casting-reduction-uncapped | Cost reductions add without a cap; 100% or more makes a spell free or negative | MAG-12 | stat spell.castCost |
| classic.evil-omens-131 | Evil Omens raises its caster's costs too; combat costs ignore it | MAG-12 | modifier scope |
| classic.dispel-131 | Combat Dispel never removes Invulnerability and rates unit enchantments at 5×; the human's Disjunction and Spell Binding apply the target's retorts with the wrong sign | MAG-15 | dispel rule functions |
| classic.mastery-war-roll-dead | The 10% war roll on Spell of Mastery relation loss tests the wrong spell and never fires | MAG-18 | phase diplomacyEnchantments (§7) |
| classic.terrain-change-keeps-move-cost | Changed terrain keeps its old movement cost; a razed city's square costs 1 MP | WLD-08 | movement-cost layers held as state (§9) |
| classic.peace-131 | Peace +40 is an 8-bit add; an AI's truce counter runs down twice a turn | DIP-14 | diplomacy rule functions, wrap\_u8 |
| classic.treaty-break-131 | Oath-breaker penalty has the wrong sign and lands on the victim | DIP-15 | rule function diplomacy.breakTreaties |
| classic.ai-city-wrap-255 | Scaled AI city values above 255 wrap | AI-09 | city stats, wrap\_u8 |
| classic.outpost-multiplier-all | The difficulty outpost multiplier also speeds the human's outposts | AI-03 | phase outposts |
| classic.ai-uses-human-fame | AI mercenary and hero offer rolls use the human's fame | UNT-13, HER-08 | phase offers |
| classic.events-131 | Depletion and New Minerals never fire; The Gift's item for an AI goes to no one | EVT-07 | phase events |
| classic.lair-guardians-nature, classic.treasure-131 | Caves, dungeons, keeps and lairs draw Nature guardians; item value passed as item kind | WLD-34, WLD-44 | classic map generator, lair treasure |
| classic.no-spell-loot-from-human | A wizard banishing the human loots no spells | DIP-10 | conquest rule |
| classic.chaos-surge-human-only | Only the human's Chaos Surge takes effect | Spell reference | quirkGate modifier (§5, example 4) |
| classic.score-no-floor | The 2,000 − 2 per turn term has no floor | WIN-05 | score rule |
| classic.bug-01 … classic.bug-18 | One flag per row of spec §12.1 (BUG-08 is fix-only) | BUG-01 – BUG-18 | combat, overland and diplomacy rule functions |
| classic.autosave-keeps-moves (host) | The Continue save is taken mid turn change, so units keep their moves after loading | SYS-04 | pipeline checkpoint (§7, §12) |

### Choosing the script language

The candidates must run inside the Rust core both natively and as `wasm32-unknown-unknown` (the target `wasm-bindgen` builds for), be deterministic, and be sandboxed with instruction limits.

|  | Rhai | Lua 5.4 via `mlua` | Luau via `mlua` | piccolo (pure-Rust Lua) |
| --- | --- | --- | --- | --- |
| Builds for wasm32-unknown-unknown and native | Yes: pure Rust, `wasm-bindgen` feature | No: C library; WASM only via `wasm32-unknown-emscripten` (the tracking issue is still open) | No: C++, same Emscripten-only route | Pure Rust, so expected yes (not stated by the project; to verify) |
| Integer-only maths | `only_i64` + `no_float` features remove floats from the language | `/` always yields a float; integers by convention | All numbers are doubles; integers by convention | Lua semantics: same as Lua 5.4 |
| Iteration order | Object maps are `BTreeMap`: sorted | `pairs()` order unspecified | `pairs()` order unspecified | Lua semantics, but the VM is ours to fix |
| Sandbox and limits | No ambient I/O; `Engine::new_raw` registers nothing; max operations, call depth, string/array/map sizes | Remove libraries by hand; count hook for instruction limits | Sandbox mode with read-only globals; interrupt handler at calls and loops; memory unlimited by default | Stackless VM stepped with fuel; CPU/RAM sandboxing a stated goal |
| Speed | AST interpreter (Rhai book: 1 million loop iterations in 0.14 s); slowest here | Fast | Fastest interpreter here | Not yet optimised |
| Modder familiarity | Rust/JavaScript-like syntax, less known | Best-known game-modding language | Lua syntax + optional types; Roblox users | Lua syntax, incomplete standard library |
| Maturity | 1.x, actively maintained, extensive book | Mature | Mature (Roblox) | Experimental, pre-1.0, frequent API breakage |

**ADR-02 Data mods first; Rhai as the one script language for now.** *Context:* most mods change content and numbers; behaviour mods need a sandboxed, deterministic language that runs inside the Rust core in the browser and on the server. *Decision:* tier 1 is data mods (above). Tier 2 scripts use **Rhai**, built with `only_i64` and `no_float`, on a raw engine that exposes only the mod API, with operation, call-depth and size limits counted rather than timed. The mod API is a language-neutral Rust trait, so a second language can be added later as an adapter without changing mods' data or the core. Lua is not shipped in version 1: both C-based options (`mlua` with Lua 5.4 or Luau) cannot build for `wasm32-unknown-unknown`, and piccolo is not yet mature. *Consequences:* one script API to document, test and audit for determinism instead of two; modders learn a less familiar syntax, which matters little because most mods need no script; scripts are slower than Lua would be, so hot paths stay declarative or become official modules. *Revisit when:* piccolo (or another pure-Rust Lua) reaches 1.0, builds for both targets and passes the determinism suite; Luau via Emscripten would require moving the whole core to the Emscripten toolchain, which is not worth it for scripting alone.

```rust
/// Language-neutral host API. Rhai binds it today; a Lua front end would bind the same trait.
pub trait ModApi {
    fn stat(&self, id: StatId, ctx: &StatCtx) -> i64;
    fn get(&self, e: EntityRef, field: &str) -> Value;
    fn set(&mut self, e: EntityRef, field: &str, v: Value) -> Result<(), ScriptError>; // declared fields only
    fn has_tag(&self, e: EntityRef, tag: &str) -> bool;
    fn add_enchantment(&mut self, target: TargetRef, spell: &str) -> Result<EnchId, ScriptError>;
    fn rng_below(&mut self, n: u32) -> u32;          // the mod's own stream
    fn emit(&mut self, kind: &str, data: Value);
}

fn script_engine() -> rhai::Engine {
    let mut e = rhai::Engine::new_raw();             // nothing registered but what follows
    e.set_max_operations(200_000);                   // per hook call; a per-turn total is enforced too
    e.set_max_call_levels(32);
    e.set_max_string_size(4_096);
    e.set_max_array_size(1_024);
    e.set_max_map_size(1_024);
    register_mod_api(&mut e);                        // binds ModApi functions for the calling mod
    e
}
```

```rust
// frostlands/scripts/frost.rhai (Rhai syntax)
fn on_after_damage(ev) {
    if ev.attack.element == "cold" && rng_below(100) < 25 {
        add_enchantment(ev.defender, "frostlands:spell/frozen");
    }
}
fn range_penalty(next, c) {
    if has_tag(c.attacker, "frostlands:icebow") { 0 } else { next.call(c) }
}
```

### Versions and save compatibility

- Mods use semver. The lock stores `{ id, version, contentHash }` per mod; multiplayer clients fetch bundles by content hash before joining, so everyone runs byte-identical rules.
- Loading a save with the exact versions present: normal load. With a newer patch or minor version: allowed if the mod ships migrations for its own save data; the save converts and a replay of the old log is marked "different rules". Missing mod: fetch from the workshop (LP-32) or refuse; "load without it" only if the manifest says `removable: true` and supplies a removal migration.
- A mod may never change the meaning of a stored ID; renames go through a migration that rewrites IDs.

## 7. Turns and multiplayer

Turn order is a pluggable `TurnScheduler` in the session host, and the network model is a server-authoritative command log. The core never knows whether a game is single-player, hotseat, online or asynchronous; it only sees an ordered stream of commands.

```rust
pub trait TurnScheduler {
    fn id(&self) -> &'static str;                                  // "classic.sequential", "mp.simultaneous"
    fn begin(&mut self, turn: u32, h: &mut HostCtx);               // sends seat views, starts timers
    fn admit(&mut self, env: &CommandEnvelope, h: &HostCtx) -> Admit;  // Apply | Reject(reason) | Defer
    fn applied(&mut self, env: &CommandEnvelope, out: &Outcome, h: &mut HostCtx); // e.g. a battle started
    fn ready(&mut self, seat: SeatId, h: &mut HostCtx);
    fn timeout(&mut self, seat: SeatId, h: &mut HostCtx);          // answers pending decisions with defaults
    fn next(&mut self, h: &HostCtx) -> Option<Command>;            // the next SysPhase, or None while waiting
}
```

| Scheduler | Order | Use |
| --- | --- | --- |
| `classic.sequential` | Human seats act in seat order; Next Turn then runs the classic pipeline below, in which AI wizards and then the neutral player act inside its aiTurn window (spec §4.1) | Single-player Classic, hotseat, sequential online and async |
| `mp.simultaneous` | All seats act at once; commands applied in arrival order; end-of-turn phases after all are ready or the timer ends | LP-10 |
| `mp.simultaneous-until-contact` | Simultaneous until two wizards' movement ranges overlap, then sequential for that pair (the VCMI rule for Heroes III) | Fair early game without click races later |

Hotseat is the sequential scheduler with several local seats in one client: between seats the UI shows a handover screen and swaps to the next seat's fog-filtered view.

The Classic product shows no hotseat, network or simultaneous-turn options (NFR-01, AT-NFR-01): those entry points appear only when a multiplayer module is enabled, so the base game stays single-player while the engine underneath is the same.

&#91;embedded content: simultaneous turn over the network · 3 seats, 1 battle\]

The server applies each command atomically, in arrival order, against the current state; B's move in step #42 sees A's stack because #41 was already applied.

### Classic turn pipeline

End of turn is an ordered list of named phases, `ruleConstants.turnPipeline` in the Classic data mod. Each phase is a rule function run as one `SysPhase` command: one transaction, one patch, one hash checkpoint. Mods insert phases with before/after anchors, as they insert patches. Within a phase, wizards are processed in ascending wizard index under the sequential scheduler (the rotated order of the simultaneous scheduler is a deviation option). The Classic order is 1.31's, read from ReMoM Next\_Turn\_Calc and Next\_Turn\_Proc (NEXTTURN.c, main branch of 30 Nov 2026):

| # | Phase | What happens | Spec |
| --- | --- | --- | --- |
| 1 | grandVizier | Human cities with the Grand Vizier on pick production | CTY-14 |
| 2 | aiTurn | Window, not one command: each AI seat's client sends commands, then the neutral client moves and spawns raiders and monsters; skipped for others under Time Stop | AI-02, AI-04, WLD-39 – WLD-42, SYS-07 |
| 3 | purify | Purify orders progress | UNT-07 |
| 4 | peace | Peace-treaty counters run down | DIP-14 |
| 5 | gold | Gold income into reserves | ECO-01 |
| 6 | power | Power from fortress, nodes, buildings (Warp Node drains); split into mana, research, skill | ECO-07, ECO-08, ECO-10, WLD-15 |
| 7 | research | Research progress; completed spells; new research pick prompt | ECO-11, MAG-04, MAG-05 |
| 8 | events | One event check, then running events tick and may end | EVT-01 – EVT-08 |
| 9 | upkeep | Gold, mana and food upkeep; shortfall rules (human disbands newest normal units first; random mana removals; AI floored at 0) | ECO-03, ECO-13, ECO-15 |
| 10 | outposts | Outpost growth and shrink rolls | CTY-02, AI-03 |
| 11 | cities | Production, building completion, growth, starvation | CTY-02 – CTY-05, CTY-10, CTY-11 |
| 12 | diplomacyEnchantments | Relation changes from globals; −25 per turn toward a Spell of Mastery caster | MAG-18, DIP-02 |
| 13 | offers | Merchant, then mercenaries, then hero, per wizard | ITM-07, UNT-13, HER-08 |
| 14 | nightshade | Nightshade dispels curses where it applies | WLD-09 |
| 15 | diplomacy | DP drift, first contacts, AI-to-AI treaties, AI proposals to humans (as decisions), hostility updates | DIP-01, DIP-13 – DIP-16, AI-05 – AI-08 |
| 16 | volcanoes | Volcano power and cooling | Terrain table |
| 17 | spellCasting | Overland casting progress, Time Stop cost | MAG-09, SYS-07 |
| 18 | cleanup | Dead units and removed buildings deleted | — |
| 19 | xp | +1 XP for normal units and heroes, Armsmaster bonus | UNT-04 |
| 20 | heal | Healing | UNT-05 |
| 21 | history | Historian record | WIN-07 |
| 22 | caps | Gold and mana capped at 30,000 | SYS-06 |
| 23 | autosave | Host checkpoint every 4th turn | SYS-04 |
| 24 | turnStart | Turn counter, movement reset, the human's completed overland spell cast and targeted, Chancellor report, level-up dialogs | TRN-01, TRN-03, MAG-10, UI-12 |

Two consequences of this order are spec facts the tests pin: events are checked after research and before upkeep (EVT-03), and AI wizards move before cities grow. With `classic.autosave-keeps-moves` on, the Continue snapshot is taken at phase 23, before phase 24 resets movement; off, it is taken after phase 24. Victory and banishment checks (WIN-01 – WIN-03, DIP-07 – DIP-09) run as hooks on `city.captured` and `phase.spellCasting`, not as a phase.

### Conflict rules for simultaneous turns

1. **Atomic, ordered commands.** The host assigns `seq` on arrival; each command sees all earlier ones. There is no merge step and no rollback.
2. **No battle by race.** A path stops before any tile that became enemy-occupied after it was planned (`move.interrupted` event). Combat starts only from an explicit attack command, so two stacks heading for one tile never fight by accident; the first to arrive holds it.
3. **Engagement lock.** When a battle starts, its stacks and city are engaged: commands from anyone that touch them are rejected with `engaged` until it ends. Mutual attacks resolve as "first command wins"; the second is rejected because its units are engaged.
4. **End-of-turn fairness.** Phases that process wizards one by one (overland spell completion, income, offers) use a seat order rotated each turn by a seeded shuffle, so no seat always resolves first. Two overland spells completing on the same target resolve in that order.
5. **Undo** (LP-19) is allowed only for the seat's own last safe command, before `ready`, and only if no later command from any seat touched the same entities (the host checks patch overlap).
6. **Diplomacy** proposals are decisions with deadlines; unanswered ones take the default (refuse).

### Battles during simultaneous turns (LP-11)

A game-setup option picks the policy; all three run on the same tactical sub-simulation (§10).

| Policy | What happens | Good for | Cost |
| --- | --- | --- | --- |
| `pause-involved` | The two players fight now; their other units wait; everyone else keeps playing. Both get turn-timer credit for the battle, capped | Live games with 2–4 humans | Others may finish their turn while the two fight |
| `defender-choice` | The defender chooses tactical (as above) or quick combat (the CMB-30 strategic formula) within 20 s; no answer or an AI defender means strategic resolution | Large games, 8–14 wizards | Fewer tactical battles |
| `between-turns` | Attacks are declared during the turn and the units locked; battles resolve after all are ready, before end-of-turn phases, in seeded order; battles with disjoint participants run in parallel | Async and play-by-cloud | Moves after a declared attack cannot react to its outcome |

Human-vs-human tactical combat uses the same `battle.act` commands. The battle scheduler alternates sides (defender first, as in 1.31), with a per-combat-turn timer; on timeout the classic combat AI plays that side's remaining units for that turn.

### Network model

| Criterion | Deterministic lockstep | Server-authoritative command log |
| --- | --- | --- |
| Hidden information | Every client holds the full state, so a map reveal hack is trivial | The server sends each seat only what it may see |
| Cheating | Each client must detect desyncs; nobody is the judge | The server validates every command |
| Bandwidth | Inputs only, independent of world size | Filtered patches; small for a turn-based game |
| Latency | Everyone waits for the slowest input each step | One round trip per command, about 50–150 ms, fine for turn-based play |
| Asynchronous play | Needs some peer to keep the state | The server or cloud holds it |
| Reconnect, AI takeover | A peer must send state and run the AI | The server sends a seat snapshot and runs the AI natively |
| Determinism requirement | Bit-exact across all players' machines | Only for replays and tests; the server is the truth |

**ADR-03 Server-authoritative, on a native Rust server.** *Context:* a 4X game is mostly hidden information (fog of war, Detect Magic, rival research), turn-based, and must support async play and AI takeover. Lockstep sends only inputs, but every client then needs the full state, which defeats fog of war. *Decision:* one game host per game, running the same `mom-session` + core crates everywhere: in the browser's core Worker (WASM) for single-player and hotseat, offline; natively in `mom-server` (axum + tokio, WebSockets) for online and async games. Each live game is a tokio task that owns its state (an actor); AI and other CPU-heavy work runs on a blocking thread pool. Friends' games may use a peer host: one player's browser runs the session host and WASM core in its Worker and serves the others over WebRTC data channels, labelled "host can see everything". *Consequences:* one small Rust service instead of a Node fleet, with no JavaScript on the server; a server bill that stays low because turn-based games are idle most of the time and an async game is just a database row between commands. Determinism is still kept, for replays, tests and server failover.

### Reconnect, AI takeover, async, spectators, replays

- **Reconnect (LP-12):** the client re-authenticates with its seat token; the host sends a seat-view snapshot, pending decisions and the events since the client's last acknowledged `seq`. Play continues from there.
- **AI takeover (LP-12):** after a grace period (default 60 s live, a configurable deadline in async), the seat's controller switches to its AI profile, running natively on the server's thread pool against the same seat view. The player reclaims the seat at the next command boundary. The wizard's `rule_profile` never changes (§2).
- **Async play-by-cloud (LP-09):** no process stays alive. The game is a database row (latest snapshot + log tail, Postgres) with blobs in object storage; when a command arrives, a request handler loads the snapshot, replays the tail with the native core, applies the command, stores the result and sends notifications (Web Push or email). Because the core also compiles to WASM, the same step could run serverless — a native Rust function, or a WASM edge runtime with one durable object per game — if hosting costs favour it. Sequential and `between-turns` simultaneous both work.
- **Spectators (LP-14):** observer seats with a view filter of "everything" or "follow wizard X", optionally delayed by one turn against ghosting.
- **Replays (LP-14):** setup + lock + log, re-executed by the same engine version, viewable from any seat; "what happened while you moved" is the event list for a seat since its last `ready`.
- **Teams (LP-13):** shared vision is the union of the team's view filters; transfers of cities and units are commands added by the teams module.
- **14 wizards (LP-15):** seat count, banner colours and starting positions are setup data; performance is covered in §14.

## 8. AI architecture

An AI is a client: it receives its seat's fog-filtered view and events, and answers with the same commands a human sends. The AI is the Rust crate `mom-ai` in the core workspace. In the browser each AI seat runs in its own Web Worker with its own WASM instance; on the server it runs natively on a thread pool. It cannot read hidden state by accident and cannot stall the UI.

```rust
pub trait AiPlayer {
    fn id(&self) -> &'static str;                                   // "classic"
    fn init(&mut self, setup: &AiSetup);                            // seat, ai profile, rules on view, seed
    fn observe(&mut self, events: &[Event], patch: &Patch);         // keeps its view up to date
    fn next_command(&mut self, budget: &mut Budget) -> Option<Command>;  // None = turn finished
    fn decide(&mut self, d: &Decision, budget: &mut Budget) -> SmolStr;  // treaties, raze or occupy, hires
    fn next_battle_action(&mut self, v: &BattleView, budget: &mut Budget) -> Option<BattleAction>;
}

pub struct Budget { pub deadline_ms: Option<u64>, pub work_left: u64 }  // wall clock in play, work units in tests
```

The host applies each returned command and feeds back the result before asking for the next, so the AI always plans against the real state, including surprises such as a failed resistance roll.

### What the AI may use

- **The rules engine on its own view.** `mom-ai` links the same rules crates, so it computes `unit.melee`, `spell.castCost` or `city.maxSize` exactly as the core does.
- **Forked what-if views.** A view can be cloned cheaply (copy-on-write tables) to evaluate a candidate plan, or to sample battle outcomes with the combat crate and the AI's own seeded RNG.
- **Sanctioned extra knowledge only.** Classic difficulty gives AIs knowledge of the human's fortress location (AI-03). That becomes an explicit view grant in the difficulty data, not a back door to the full state.

### What is rules, not AI

Anything that decides outcomes for other players lives in `mom-rules-classic` inside the core, because it must be authoritative and deterministic: diplomacy points, hostility levels and treaty thresholds (DIP-13 to DIP-16, AI-05 to AI-08), whether an AI accepts a proposal, AI difficulty multipliers (AI-09, AI-10, as modifiers keyed on `rule_profile`), raider and monster spawning (WLD-39 to WLD-42). The AI client only chooses its own actions: what to build, research, cast, where to move, whom to attack, what to propose.

The same split applies to the difficulty advantages and AI-only rules of 1.31, all as rules data keyed on rule profile and difficulty: AI city multipliers and the building-upkeep discount (AI-09), AI unit gold upkeep −25% on Hard and −50% on Impossible only (ECO-15, AI-03), extra picks and starting spells (AI-10), AI starting gold of 150 (SET-15), +10 points on AI offer chances (UNT-13, HER-08), AI wizards' +50% in strategic battles without a human (CMB-30), the Chaotic d / 300 unprovoked war roll and the war check at ≤ −150 with no AI war on a human before turn 100 (AI-05, DIP-16), Jihad 75% against a Spell of Mastery caster (AI-07) and the −25 relation per turn of Mastery casting (MAG-18). Choices that 1.31 makes inside AI code but that only affect the AI's own side stay in the AI client and use its own seeded stream: raze or keep a captured city (Raze\_Check), when to retreat (AI\_Retreat\_Check), rush-buy multiples (AIBUILD.c) and whether to hire an offered hero.

### Classic AI and modded AI

| Part of the classic AI | Spec | Approach |
| --- | --- | --- |
| Personality and objective | AI-01, AI-05, AI-06 | `aiProfile` records in the Classic data mod: weights for settlers, units, improvements, mana buildings, self-enchantments |
| City production | AI-02, AI-06 | Utility scoring of the build list, weighted by objective |
| Military | AI-08 | Target selection by hostility level and strength ratio; stack assembly; lair clearing |
| Overland magic and research | AI-02 | Priority lists per spell category, as the 1.31 AI does |
| Diplomacy initiative | DIP-04, AI-07 | Proposals and demands driven by the core's DP and hostility values |
| Combat | CMB-29 | Spell scoring and target pickers per the Combat details tab |
| Neutral player | AI-04, WLD-39 to WLD-43 | Separate deterministic client run by the host |

The same planners serve human seats as assistants: the Grand Vizier (CTY-14), the combat Auto toggle (CMB-02, CMB-29), auto-explore (LP-17) and the in-game advisor (LP-34) call them to produce suggested commands.

**Modding the AI goes through the same tiers as everything else.** Data mods add or change `aiProfile` records (weights, priority lists, personalities). Script mods may register Rhai **scoring hooks** through the same mod host (`ai.scoreBuild`, `ai.scoreTarget`, `ai.scoreSpell`), with a larger operation budget than rule hooks; they adjust the classic planners' scores but do not replace the search loop, because an interpreted script is too slow to drive a whole AI turn. Complete replacement AIs are official Rust modules now, and a candidate for the later WebAssembly plugin tier. Any AI can only send commands, and the core validates every one.

### Time budgets

- Each AI gets a per-turn budget (default 2 s on the classic map, configurable per game). It checks the budget between planning steps; at the hard limit the host ends its turn with the commands already applied.
- Under the simultaneous scheduler all AI seats plan in parallel: separate Workers in the browser (up to `hardwareConcurrency − 1`, no shared memory needed), threads on the server. Under the sequential scheduler an AI may pre-plan on its view while others move, then re-check each command before sending.
- Tests run AIs on work units instead of wall-clock time, so AI-only games such as AT-AI-02 and AT-AI-04 are reproducible on any machine.

## 9. Map

The map is N planes of W × H tiles from the first commit, stored as struct-of-arrays typed arrays. Classic is simply `2 × 60 × 40`, east–west wrap, no north–south wrap (WLD-02, WLD-22); larger maps, a third plane or temporary planes (LP-21) are setup data.

```rust
pub struct PlaneDef { pub id: PlaneId, pub key: ContentId, pub width: u16, pub height: u16,
                      pub wrap_x: bool, pub wrap_y: bool, pub temporary: bool }

pub struct MapState {
    pub planes: Vec<PlaneDef>,
    // one entry per tile of every plane; index = offset[plane] + y * width + x
    pub terrain: Vec<u8>,          // terrain content index (interned)
    pub flags: Vec<u16>,           // road, enchanted road, river, river mouth, corrupted, shore …
    pub special: Vec<u8>,          // mineral / wild game / nightshade
    pub site: Vec<u32>,            // site entity ID or 0 (node, lair, tower, city)
    pub explored: Vec<u32>,        // bit per seat: up to 32 seats
    pub remembered: Vec<Vec<u8>>,  // per seat: last-seen terrain, for explored-but-unseen tiles (WLD-04)
    pub ext: BTreeMap<LayerKey, Layer>,   // mod layers: 'seasons:snow', 'tactics:height'
}
```

- **Links between planes are data.** Classic towers stand "at the same coordinates on both planes" (WLD-19); the remake stores them as portal site entities linking `(plane, x, y)` to `(plane, x, y)`. A third plane, Astral Gate or a spell that opens a temporary plane adds portals and planes; nothing assumes two.
- **Size.** Classic is 4,800 tiles. A large mod map of 3 planes × 240 × 160 is 115,200 tiles: about 1 MB of core layers plus 115 KB of remembered terrain per seat, 1.6 MB for 14 seats.
- **Mods add layers** by declaring them in data (`"layers": [{ "key": "seasons:snow", "type": "u8", "default": 0 }]`); layers are serialised, hashed and patched like core layers.

### Map generators

```rust
pub trait MapGenerator {
    fn id(&self) -> &'static str;                         // "classic", "scenario"
    fn params_schema(&self) -> schemars::Schema;          // shown in game setup
    fn generate(&self, p: &Value, rng: &mut dyn Rng, r: &Rules, tx: &mut Tx,
                progress: &mut dyn FnMut(u8));            // percent, for the progress bar
}
```

Data mods can supply generator parameters, terrain tables and whole scenario maps; a new generation algorithm is a script hook or an official module.

The classic generator follows WLD-22 to WLD-38 step by step in the order WLD-23 gives (landmasses, terrain, climate, nodes, towers, lairs, capitals, neutral cities, specials, roads, rivers, shuffle, movement maps, exploration). It runs in the core Worker with a progress callback for the "Building the worlds" bar, on the `mapgen` stream only, so a seed shared for a daily challenge (LP-33) gives the same world everywhere. The scenario editor (LP-31) writes scenario files that replace generation entirely.

### Pathfinding and vision

- **Movement costs** come from the rules: a stat `tile.moveCost` per movement profile (walking, forester, mountaineer, swimming, sailing, flying, non-corporeal, Pathfinding enchantment, Wind Walking). Costs are in half movement points, so roads at 1/2 and enchanted roads at 0 (WLD-07) stay integers. The engine precomputes one `Vec<u8>` cost layer per profile in use and refreshes only tiles touched by patches.
- **Search** is A\* with a wrap-aware heuristic and portal edges. On classic maps a query takes well under a millisecond. For large maps and AI-wide queries it adds hierarchical search (HPA\*: 16 × 16 clusters) and Dijkstra maps per target. Being Rust, it needs no separate kernel language.
- **Vision** is stamped from units, cities and spells (Nature's Eye, Awareness) into a per-seat visibility bitmap each time something moves; the view filter (§7) and the renderer's fog read the same bitmap.

1.31 stores its movement-cost maps in the save and rewrites them only when a road is built or a city removed, which is why changed terrain keeps its old cost (WLD-08). With `classic.terrain-change-keeps-move-cost` on, the per-profile cost layers are therefore state: serialised, hashed, written by map generation, road building and city removal only. With it off they are derived caches refreshed from terrain patches, as described above.

## 10. Tactical combat

A tactical battle is a sub-simulation inside the same core: its own state record, its own command type (`battle.act`), its own RNG stream keyed by battle ID, the same rules engine and the same events. Not every fight is tactical: 1.31 resolves most battles with a strategic formula and has no pre-battle Manual/Auto choice (CMB-02). The core decides the path from state alone, so a replay takes the same path.

### Resolution paths

| Situation | Path | Spec |
| --- | --- | --- |
| A stack moves onto an enemy city with no units | No battle record. After the same treaty-break check an attack makes, rule function `combat.captureEmptyCity` applies the conquest consequences directly: owner loses fame equal to city size, raze-or-occupy decision, gold share; no XP | CMB-31, CTY-18 |
| A human side, Strategic Combat Only off | Tactical sub-simulation. `BattleAction::Auto` hands the human side to the combat AI until toggled off | CMB-02, CMB-29 |
| A human side with Strategic Combat Only on, or no human side (AI vs AI, AI vs neutral) | Rule function `combat.strategic` computes the CMB-30 formula in one step on the battle's RNG stream; no battlefield is built; AI wizards get +50% on every term when no human takes part | CMB-02, CMB-30 |
| "Quick combat" under simultaneous turns | The same `combat.strategic` path | LP-11 |
| Simulated auto-resolve (tactical battle with AI on both sides) | Deviation option, off in Classic, labelled in the UI | CMB-02 |

Both paths end in one `combat.end` step, so consequences cannot drift apart: survivors' XP (2 per enemy killed or raised, CMB-26), fame (CMB-27), hero items to the winner (tactical only; strategic moves none, CMB-30), undead (CMB-18), city capture (CTY-18) and automatic war for capturing an AI city or attacking its fortress (DIP-17). Strategic losses are written through the same Tx as tactical ones: every unit of the loser dies, the winner's damage is spread by weighted random picks.

Retreat (CMB-04) is rule function `combat.retreat`: normal and summoned units survive 50%, heroes 75%, the human's units always on Intro and Easy (a rule keyed on difficulty and rule profile); units under Black Sleep, Confusion or an unbroken Web are lost; surviving attackers return to the square they attacked from; defenders scatter to free adjacent non-lair squares or are lost; at sea, attackers without transport capacity lose every unit that cannot fly or swim.

Action costs (CMB-06) are rule function `combat.actionCost`: melee uses half the unit's full movement rounded up; a hero's cast uses all remaining movement; a ranged attack subtracts 10 movement points (quirk `classic.ranged-minus-10-mp`; with it off, the attack ends movement). Battle movement is kept in half points, like overland movement.

Node battles (WLD-14, CMB-13): the +2 aura bonus is a modifier live on every aura tile. The fizzle check runs only when the battle's tile is the node square itself: hook `combat.spellCast` rolls a 50-point dispel (chance 50 / (cost + 50) before retort modifiers; Node Mastery immune) and charges the base cost (quirk `classic.node-fizzle-base-cost`).

```rust
pub struct BattleState {
    pub id: BattleId, pub site: TileRef, pub kind: BattleKind,      // Field | City | Site | Ocean
    pub sides: [BattleSide; 2],                                     // [defender, attacker]: defender acts first
    pub turn: u16, pub active: u8,                                  // CMB-28: limit from ruleConstants (classic 50)
    pub field: BattleField,
    pub units: Table<CombatantId, Combatant>,                       // battle-local position, moves, ammo, curses
    pub enchantments: Vec<EnchId>,                                  // Prayer, Darkness, Wall of Fire …
    pub cast_this_turn: BTreeSet<CasterKey>,                        // one spell per caster per turn (CMB-15)
}

pub struct Combatant { pub id: CombatantId, pub unit: Option<UnitId>,   // None = combat summon
                       pub x: u8, pub y: u8, pub moves: u8, pub ammo: u8, pub fled: bool, pub c: Components }

pub struct BattleField {
    pub width: u8, pub height: u8,                                  // classic 21 × 22 (CMB-20)
    pub terrain: Vec<u8>, pub obstacle: Vec<u8>, pub wall: Vec<u8>,
    pub ext: BTreeMap<LayerKey, Layer>,                             // 'tactics:height', 'tactics:cover'
}

#[derive(Serialize, Deserialize, TS)]
#[serde(tag = "k")]
pub enum BattleAction {
    Move { who: CombatantId, path: Vec<Cell> },
    Melee { who: CombatantId, target: CombatantId },
    Ranged { who: CombatantId, target: CombatantId },
    Special { who: CombatantId, ability: TagId, target: Option<BattleTarget> },
    Cast { caster: CasterKey, spell: ContentRef, target: Option<TargetRef> },
    Wait { who: CombatantId }, Done { who: CombatantId },
    Flee { side: u8 }, Auto { side: u8 },
    Mod { module: ModKey, name: SmolStr, args: Value },              // e.g. 'tactics.face'
}
```

Combatants reference map units by ID; damage, experience, deaths, items and raised undead are written back to the map when the battle ends (CMB-18, CMB-26, CMB-27, HER-06). Combat summons such as Phantom Warriors exist only in the battle table. Because battles are a table, the `between-turns` and `pause-involved` policies (§7) can hold several at once.

### Pluggable parts

| Part | Classic implementation | Extension point |
| --- | --- | --- |
| Battlefield generator | 21 × 22 from the contested tile; 4 × 4 city area with walls; central structure (CMB-20) | `BattlefieldGenerator` content record + optional script: bigger fields, height and cover layers (LP-28), siege layouts (LP-30) |
| Deployment | 3 rows × 4 slots, melee in front, the >5-ranged rule (CMB-21) | Rule function `combat.deploy` |
| Hit and block rolls | 1d10 per attack and defence point, 30% base, 10% minimum (CMB-22) | Stats `combat.toHit`, `combat.toBlock`; rule function `combat.rollStrike` |
| Range penalty | −10% per full 3 cells, Long Range cap (CMB-23) | Stat `combat.rangePenalty`; flanking/height mods add modifiers with `when: attacker.height > target.height` |
| Resistance | 1d10 vs resistance + modifiers (CMB-25) | Stat `combat.resistanceVs` |
| Turn structure | Alternating sides, defender first; after combat turn 50 the defender wins (CMB-28); quirk classic.bug-12 runs combat-turn start twice when the AI defends | Rule function `combat.nextActor`; a mod could use initiative order |
| Facing, flanking | None | A script mod adds a `facing` component, a `tactics.face` action and modifiers on `combat.toBlock` |

### Odds preview and combat replays (LP-29)

Because every roll goes through stats, the client can ask for `explain('combat.expectedDamage', { attacker, target })`: the rules engine computes the exact distribution (binomial over attack points and shields) without rolling, so the preview shows the same maths the battle will use. A battle's `battle.act` sub-log plus its start state is a self-contained combat replay.

## 11. Presentation

The map and the battlefield are drawn with **PixiJS v8** on a canvas; every screen, panel and dialog is **React** in the DOM above it. Both are driven only by the client store (the seat view plus the event stream), never by the core directly.

| Renderer option | For | Against | Verdict |
| --- | --- | --- | --- |
| **PixiJS v8** | WebGL and WebGPU backends, only the one in use is loaded; sprite batching suits tile maps and iso battlefields | One more dependency to track | **Chosen** |
| Canvas 2D | No dependency, pixel-perfect for the 320 × 200 look | Slows down with many sprites, zoom and large maps | Fallback for the classic-look skin only if needed |
| Phaser | Batteries included | Brings its own game loop, scenes and input that duplicate this architecture | Rejected |
| Three.js | 3D | Not needed for a 2D/iso game | Rejected |
| DOM / SVG map | Accessible | Too slow at 100,000+ tiles | Rejected |

| UI option | For | Against | Verdict |
| --- | --- | --- | --- |
| **React 19** | Largest ecosystem: accessible primitives (React Aria), testing, i18n; easy to hire for; mod authors know it | Coarser updates than signals | **Chosen**: UI updates come from turn events, not 60 fps; the map is in Pixi |
| SolidJS | Fine-grained signals, small bundle | Smaller ecosystem for accessible widgets | Runner-up |
| Svelte 5 | Small, fast, pleasant | Smaller ecosystem; compiler-specific mod UI | Rejected |

### Data flow

- The **client store** (TypeScript, main thread) applies filtered patches from the core Worker to its copy of the seat view; React components subscribe to slices by selector; the renderer subscribes to map-layer patches and redraws only dirty 16 × 16 tile chunks.
- **Events drive presentation time.** The state is already final when events arrive; a presentation queue plays them (movement animation, spell announcements per UI-09, battle effects) at the user's speed setting, skippable (SYS-03). Rules never wait for animations.
- **Input** becomes commands through `client-sdk` builders typed by the generated bindings. Pre-checks for instant feedback (path cost, legal targets) are asked of the core Worker, which evaluates them with the real Rust rules on the seat view; the host's check remains the only one that counts.
- **Accessibility and touch (LP-08):** pointer events throughout; long press = right-click help (UI-03); rebindable keys with the classic hotkeys as defaults (UI-04); UI scale and text size in rem; banner colours from skin tokens with a colour-blind-safe palette; a DOM list view of cities and units mirrors the canvas for screen readers.
- **i18n:** every string is a key; content records carry `nameKey`/`descKey`; translations ship as data mods.

```ts
// client-sdk: the only TypeScript that touches the core. Types come from Rust via ts-rs.
import type { CommandEnvelope, HostMsg, Explanation, ExplainQuery } from './generated';
import { encode, decode } from '@msgpack/msgpack';

export class CoreClient {
  constructor(private worker: Worker) {}
  submit(env: CommandEnvelope): Promise<HostMsg[]> { return this.call('submit', encode(env)); }
  explain(q: ExplainQuery): Promise<Explanation> { return this.call('explain', encode(q)); }
  private call<T>(op: string, bytes: Uint8Array): Promise<T> {
    /* postMessage with the buffer transferred; resolves with decode(reply) as T */
  }
}
```

### Skins

A skin is an asset pack: a manifest mapping logical keys (`unit/spearmen/figure`, `terrain/grassland/autotile`, `ui/button/next-turn`, `sfx/fireball`) to atlases, sounds, fonts and UI theme tokens, plus an optional layout set. Two official skins:

- **Modern** (LP-04): resolution-independent layouts and new, project-owned or licensed art.
- **Classic look:** 320 × 200 layouts scaled by whole numbers, filled from the player's own copy of the original game. The player points the app at their game folder (File System Access API or file picker); an importer in a Worker reads the archive files using a format reader written from public format documentation, converts images and sounds to atlases, and stores them in the browser's private storage (OPFS). Nothing is uploaded; the app never ships or downloads original assets. Missing files fall back to the modern art per key.

### Tooltips that show the maths (LP-05)

The UI asks `CoreClient.explain(query)`. The core Worker evaluates the stat in explain mode with the Rust rules engine on the seat view and returns the `Explanation` (§5) as MessagePack; the UI renders labels from i18n keys and numbers from integer + scale. This works offline and, online, without a server round trip; anything that depends on hidden information is answered by the server, which returns only what that seat may see. A trace renders as a short table, for example for a rebel count:

| Step | Source | Effect | Rebels |
| --- | --- | --- | --- |
| Base | Tax 1.5 gold (30%) of 10 citizens | +3 | 3 |
| Add | Racial tension Halfling vs Dark Elf capital (20%) | +2 | 5 |
| Add | Shrine | −1 | 4 |
| Add | Garrison: 2 normal units | −1 | 3 |
| Round | Rounding as in the original | — | **3** |

(Values follow the CTY-07 and CTY-08 rules; the exact rounding point is defined by the classic `city.unrest` stat and covered by AT-CTY-07 and AT-CTY-08.)

## 12. Persistence

A save is the game's setup, its ruleset lock, periodic snapshots and the command log, serialised with MessagePack and deflate-compressed by `mom-persist` (pure-Rust `miniz_oxide`), so the browser and the server write byte-identical files. The same file is a save, a replay and a bug report.

```rust
#[derive(Serialize, Deserialize)]
pub struct SaveHeader {                 // small, read without unpacking the body (save-slot lists)
    pub magic: [u8; 4],                 // b"MOMR"
    pub format: u16,                    // container format version
    pub engine: SmolStr,                // core semver that wrote it
    pub lock: RulesetLock,              // engine + mods + versions + content hashes + quirk flags
    pub turn: u32, pub seats: Vec<SeatSummary>, pub title: SmolStr, pub saved_at: SmolStr,
    pub thumbnail: Option<Vec<u8>>,
}

#[derive(Serialize, Deserialize)]
pub struct SaveBody {                   // MessagePack, deflated
    pub setup: GameSetup,               // seed, options, map generator params or scenario
    pub snapshots: Vec<(u64, Vec<u8>)>, // (seq, canonical postcard state bytes, §2)
    pub log: Vec<CommandEnvelope>,      // full, or trimmed before the oldest snapshot
    pub hashes: Vec<(u64, u64)>,        // (seq, hash) checkpoints, for replay validation
    pub mod_data: BTreeMap<ModKey, (u32, Vec<u8>)>,   // per-mod data version + bytes
}
```

- **Two save kinds.** A *full* save keeps the whole log (replays, bug reports); a *compact* save keeps the last snapshot and the log since. Classic's eight slots plus Continue (SYS-01, SYS-04: autosave every 4th turn) are a UI over the save store, with the Continue snapshot taken at pipeline phase 23 (§7): before movement reset while classic.autosave-keeps-moves is on, after it when off.
- **Local storage.** Save files live in the origin private file system (OPFS), written by the persistence Worker through synchronous access handles; the save index, settings and the Hall of Fame (SYS-05) live in IndexedDB. The app requests persistent storage so the browser does not evict saves, and offers export/import of `.momr` files.
- **Cloud saves (LP-20).** An account service stores save blobs in object storage with a small metadata row per slot. Sync is last-writer-wins per slot; a conflict keeps both copies. Online and async games never need syncing: the server holds them.
- **Size.** The classic state is small (≤ 1,000 units, ≤ 100 cities, 4,800 tiles); its exact snapshot size will be measured in the vertical slice. Commands average a few dozen bytes, so a 300-turn log stays small next to the snapshots.
- **Settings and Hall of Fame.** 1.31 keeps the 19 toggles, the last new-game options and the Hall of Fame in one file, MAGIC.SET (SYS-05). The remake splits it: client toggles and new-game defaults in IndexedDB (defaults as SYS-05: every toggle on except Strategic Combat Only; Intro, 4 opponents, Normal magic, Medium land); rule-relevant options in game state (§3); the Hall of Fame (10 entries, score as a percentage of 8,000; WIN-05, WIN-06, SYS-08) written from the score rule's result at game end, debug games excluded.
- **Original saves.** SAVE1–SAVE9.GAM are fixed-layout dumps of the game's arrays (players, map layers, nodes, towers, lairs, items, cities, units, movement-cost maps, events, prefab items, hero names; ReMoM LOADSAVE.c). Importing them is optional and an open decision (§17); an importer would map arrays to entities, load the movement-cost maps as state (§9) and start a fresh RNG seed, since 1.31 reseeds on load anyway.

### Migrations

- Three version axes: the container `format`, the `engine` (state schema), and each mod's `dataVersion`; data mods additionally carry the content `schemaVersion` (§6).
- Migrations are pure Rust functions `fn(OldState) -> NewState` chained per axis in `mom-persist`, and in each mod's data (declarative field renames and defaults) or scripts. Every release adds golden saves from the previous version to the test corpus; CI loads them all, natively and in WASM.
- Saves stay loadable within a major engine version (NFR-05). Across majors, a converter runs once and keeps the original file.
- Replays pin the engine version that recorded them. The web app keeps old WASM core builds at versioned URLs and lazy-loads the matching one, and the server keeps old native builds for replay validation, so an old replay re-executes on its own engine instead of being migrated.

## 13. Testing

The spec's 186 acceptance tests become automated scenario tests against the headless core, and CI fails if any `AT-` ID in the spec has no scenario file. Determinism is tested as a property, not assumed.

How the 186 acceptance tests and the spec's untested rules land in the harness:

| Tests | Harness | Notes |
| --- | --- | --- |
| Rules ATs: SET, WLD, TRN, ECO, CTY, UNT, HER, ITM, MAG, CMB, DIP, EVT, WIN, AT-SYS-04 – 05 | Rust scenario runner | Starting state set with `Debug` commands, as the Acceptance tests tab assumes (§3) |
| Statistical ATs (AT-CMB-07, AT-EVT-01, AT-ECO-14, "reload and repeat" such as AT-CMB-04) | Scenario runner, loop over seeds | Tolerance written in the scenario; reloads become seeds (§4) |
| AI ATs (AT-AI-01 – 06) | AI-only games on work-unit budgets | Reproducible on any machine |
| UI ATs (AT-UI-01 – 09, AT-SET-01 – 02, AT-SYS-01 – 03) | Playwright against the real WASM core | Per skin where art matters |
| AT-NFR-01 – 03 | Build check (no multiplayer entry points), data-change test, replay-hash test | AT-NFR-02 edits the Classic data mod only |
| Quirk pairs | Scenario runner | Each reproduce row of the quirk registry: on gives 1.31, off gives the fix (§6) |
| Rules with no AT yet: ECO-15, CMB-30, CMB-31, BUG-01 – BUG-18 | Scenario tests tagged with the requirement ID | Proposed to the spec as new ATs; the traceability report lists them until then |

| Layer | Tool | What it checks | When |
| --- | --- | --- | --- |
| Unit | `cargo test` | `Fx` rounding, RNG streams, expression parser, patch inverse | Every commit |
| Stat tests | `cargo test` + explain | Each classic stat's value and trace for table-driven inputs | Every commit |
| Acceptance scenarios | Rust scenario runner | AT-SET-01 … AT-NFR-03 from the Acceptance tests tab | Every commit |
| Statistical scenarios | Scenario runner, seeded loops | Rates within tolerance, e.g. AT-CMB-07 (30% ± 1% over 10,000 rounds), AT-EVT-01 | Every commit |
| Determinism properties | `proptest` | Random legal command sequences: replay twice ⇒ same hash; save + load mid-game ⇒ same hash; apply + inverse patch ⇒ original hash; serialise + parse ⇒ identity | Every commit (short), nightly (long) |
| Native vs WASM cross-check | Native builds (x86-64 Linux, aarch64 macOS) + wasm32 under Node and in Chromium, Firefox and WebKit (`wasm-bindgen-test`, Playwright) | Golden logs replayed everywhere; hashes compared at every turn checkpoint | Every merge |
| Script determinism | Same matrix | Sample Rhai mods give identical hashes; operation-limit cut-offs land on the same command | Every merge |
| Data mods | `momod validate`, `momod test` | Sample data mods validate; content written for older `schemaVersion`s still loads | Every merge |
| Boundary | `cargo test` + Vitest | Generated TS types are up to date; every boundary type round-trips through MessagePack in Rust and TS | Every commit |
| AI soak | Native | 50 AI-only games × 300 turns per nightly run: no panic, no stuck turn, budgets kept, AT-AI-02 behaviours present | Nightly |
| UI | Vitest + Playwright | UI inventory walk-through (AT-UI-05), hotkeys (AT-UI-07), visual snapshots per skin | Every merge |
| Performance | `criterion` natively, browser benchmarks for WASM | Targets in §14, tracked over time | Every merge |

```rust
#[scenario("AT-MAG-11", covers = ["MAG-11"])]
fn combat_distance_and_channeler(s: &mut Scenario) {
    s.world(WorldSpec::one_plane(60, 40))
     .wizard("A", WizardSpec::default().fortress(10, 10).spells(["classic:spell/fire-bolt"]))
     .battle(BattleSpec::at(18, 10).attacker("A"));                // 8 tiles from the fortress
    let q = StatQuery::combat_cost("classic:spell/fire-bolt", "A");
    s.expect_stat(&q).eq(15);
    s.give_retort("A", "classic:retort/channeler");
    s.expect_stat(&q).eq(10).explain_includes("classic:retort/channeler");
}
```

Scenarios carry the requirement IDs they cover, so the Traceability tab (requirement → test) can be generated from the suite and compared with the spec. Scenarios can also be written as data (JSON or YAML: setup, commands, expected stats) and run with `momod test`, so data-mod authors test their content without any Rust toolchain.

### Golden replays and regressions

A corpus of recorded games (fixed seeds, AI-only and scripted human play) stores a hash per turn. A rules change that alters any hash fails CI with a report: the first diverging command, the patch difference and the explain traces of the stats involved. If the change is intended, the goldens are re-recorded in the same pull request, so every change to classic behaviour is visible in review.

### Differential testing against the original (optional)

Useful where the spec lists open questions (SPELLDAT costs, hero costs, item power costs, outpost start). The harness treats the original game as a black box: run it in DOSBox with a scripted setup, read results from its save files, and compare with the remake's stat values for the same inputs. The ReMoM reconstruction can serve the same role as a compiled oracle for formulas. Neither is linked to or copied into the remake (ReMoM is GPLv3); only input/output pairs enter the test corpus.

## 14. Performance targets

The binding target is the spec's NFR-04: each AI turn under 5 s for any version 1 setup up to 2 × 240 × 160 with 14 wizards, and under 1 s for a classic game (2 × 60 × 40, 5 wizards). The 3-plane column below is for modded games beyond version 1. Reference hardware: a 4-core laptop from 2022 with integrated graphics, and a mid-range 2023 phone for touch.

| Measure | Classic: 2 × 60 × 40, 5 wizards | Large mod: 3 × 240 × 160, 14 wizards |
| --- | --- | --- |
| AI turn, per AI (WASM in browser) | < 1 s | < 5 s; AIs in parallel Workers under simultaneous turns |
| End-of-turn phases, all wizards | < 50 ms | < 500 ms |
| Apply one command (move a stack 10 tiles), including the boundary round trip | < 2 ms | < 5 ms |
| `explain` for a tooltip, including the boundary round trip | < 1 ms | < 1 ms |
| Map rendering, pan and zoom | 60 fps | 60 fps laptop, ≥ 30 fps phone |
| Load a save | < 300 ms | < 2 s |
| WASM core + Classic data mod download (gzip, no art) | < 2 MB | same |

How the design meets them:

- **Rust in WASM** runs the rules, AI and pathfinding at predictable speed without garbage-collector pauses; the native server is faster still.
- **Coarse boundary crossings:** one call per command or query, binary MessagePack, buffers transferred rather than copied; no per-entity calls from TypeScript.
- **Flat map layers** and per-profile cost arrays keep pathfinding allocation-free; HPA\* clusters and Dijkstra maps cover large maps.
- **Per-stat modifier index** plus a memo cache invalidated by patches: a stat evaluation touches only modifiers for that stat and is recomputed only when an input changed. Scripts are called only for hooks a mod registered.
- **Parallel AI** in separate Workers or server threads; each AI's view is its own copy, so there is no shared-memory locking and no need for `SharedArrayBuffer`.
- **Chunked rendering:** 16 × 16 tile chunks cached as textures in PixiJS; only chunks touched by patches redraw.
- **Size budget:** `wasm-opt -Oz`, `panic = "abort"` in the browser build, and a CI check on the compressed WASM size.
- **Budgets in CI:** each target above is a benchmark with a threshold; a pull request that regresses one by more than 10% fails.

## 15. Project structure

One repository with two workspaces: a **Cargo workspace** for everything that simulates, validates or serves, and a **pnpm workspace** (with Turborepo) for the TypeScript client. Dependencies point down toward `mom-std`; the client depends on the Rust side only through the generated bindings package.

| Path | Purpose | Depends on |
| --- | --- | --- |
| `crates/mom-std` | `Fx` maths, RNG streams, xxh3 hashing, IDs, ordered tables (`no_std`) | — |
| `crates/mom-core` | State, `Tx` and patches, command registry, events, `Simulation` trait | `mom-std` |
| `crates/mom-rules` | Stats, effects, expression language, providers, explain | `mom-core` |
| `crates/mom-map` | Map layers, `MapGenerator` trait, A\*/HPA\*, vision | `mom-core` |
| `crates/mom-combat` | Battle sub-simulation | `mom-core`, `mom-rules`, `mom-map` |
| `crates/mom-rules-classic` | Classic stats, rule functions (including combat.strategic, combat.retreat, combat.captureEmptyCity), hooks, the turn pipeline phases, classic map and battlefield generators, quirk and deviation registries | all of the above |
| `crates/mom-modhost` | Manifests, resolver, schema validation, patcher, conflict report, Rhai engine and `ModApi` | `mom-rules` |
| `crates/mom-session` | Game host, turn schedulers, view filter | `mom-core`, `mom-modhost` |
| `crates/mom-ai` | Classic AI and the `AiPlayer` trait | `mom-rules`, `mom-combat` |
| `crates/mom-persist` | Save format, compression, migrations | `mom-core` |
| `crates/mom-server` | axum + tokio: WebSockets, auth, lobbies, async game storage (Postgres via `sqlx`) | `mom-session`, `mom-ai`, `mom-persist` |
| `crates/mom-wasm` | `wasm-bindgen` exports (`GameHandle`, `AiHandle`, validator), ts-rs type export | `mom-session`, `mom-ai`, `mom-persist` |
| `crates/mom-editor` | Map, scenario and data-mod editing operations, exported to WASM for the editor UI | `mom-modhost`, `mom-map` |
| `crates/momod` | Command-line tool for modders: `validate`, `pack`, `test`, `schema`; also `spec-sync` (spec tabs → draft content JSON and AT stubs) | `mom-modhost`, `mom-session` |
| `crates/mom-scenarios` | The AT-xxx scenario suite and golden replays | `mom-rules-classic`, `mom-session` |
| `data/classic-content` | The Classic 1.31 data mod, authored from the spec; no original files | schemas |
| `data/schemas` | Generated JSON Schemas, one folder per `schemaVersion` | — |
| `packages/client-sdk` | Generated TS types, `CoreClient`, Worker bootstrap | `mom-wasm` output |
| `packages/renderer` | PixiJS map and battlefield | `client-sdk` |
| `packages/ui` | React screens and design system | `client-sdk`, `renderer` |
| `packages/skins/*` | Modern skin; classic-look importer for user-supplied files | `renderer` |
| `packages/editor` | Map, scenario and data-mod editor UI (LP-31) over `mom-editor` | `client-sdk`, `ui`, `renderer` |
| `packages/client-web` | App shell, PWA, Worker wiring | everything client-side |
| `mods/official/*` | Official modules (Rust crates) and official data mods (bug fixes, QoL) | public mod API |

**Tooling.** Rust toolchain pinned in `rust-toolchain.toml`; `cargo`, Clippy, rustfmt, `cargo-deny` (licences and advisories: no GPL dependencies); `wasm-pack` with `wasm-bindgen` CLI pinned to the crate version; `wasm-opt` from Binaryen; ts-rs export as a build step. TypeScript side: pnpm, Turborepo, Vite (loading the wasm-pack `web` output), ESLint, Prettier, Vitest, Playwright.

**CI (GitHub Actions)** on every pull request:

1. **Rust:** `cargo fmt --check`, `cargo clippy -D warnings` (with the determinism lints), `cargo test` including all AT scenarios, `cargo deny`.
2. **WASM:** `wasm-pack build --release`, compressed-size budget, `wasm-bindgen-test` in headless Chromium, Firefox and WebKit.
3. **Determinism cross-check:** golden logs and sample Rhai mods replayed natively (Linux x86-64, macOS aarch64) and as WASM (Node and three browsers); every hash checkpoint must match.
4. **Data:** `momod validate` on the Classic data mod and sample mods; content from older schema versions still loads.
5. **TypeScript:** typecheck, lint, Vitest, generated-types drift check, Playwright end-to-end against the real WASM core.
6. **Benchmarks** with thresholds. Nightly: long property runs and the AI soak.

### Licensing

- **Original assets are not ours.** Art, music, sounds, text and data files of the 1994 game remain copyrighted by their rights holders. They are never committed, shipped or downloaded by the app; the classic look uses the player's own files, processed locally (§11).
- **Rules are data we author.** Game mechanics and the numbers in the spec (costs, formulas, tables) are written into `the Classic data mod (data/classic-content)` from the spec and its cited public sources, not extracted from the original data files.
- **AGPL-3.0 code.** Decided 2026-12-02: the remake's code, including the server, is AGPL-3.0-or-later, so anyone running a modified server must share its source; ReMoM's GPL-3.0 code may be combined with it and reused where it helps. ReMoM is translated from the disassembled 1.31 executable, so each reuse is logged and covered by the legal review before the first public release (§17). Authored data (the Classic data mod) and the modern skin are CC BY-SA 4.0, which is one-way compatible with GPL-3.0.
- **The name.** "Master of Magic" is a trademark of its current owner; the product is called "Mysteries of Magic" (decided 2026-12-02). Because its short form MoM matches the original's, the legal review checks confusion risk, and marketing avoids using "MoM" on its own (see §17).

## Team and workflow

Mysteries of Magic is a hobby project built entirely by AI agents, with one human owner; the goal is a game people enjoy, not a product (decided 2026-12-02).

| Role | Who | Does |
| --- | --- | --- |
| Owner | Human | Decides open questions, approves ADRs and phase gates, play-tests, and handles anything that needs a person: accounts, domain, hosting, the licensed copy of the original |
| Builder | AI agent, one per ticket | Implements one ticket on its own branch and opens a small PR that names the requirement IDs and AT tests it closes |
| Reviewer | Separate AI session | Reviews each PR against the spec and the rules in §4 and §5 without having seen how it was written |
| CI | Automated | Final gate: tests, Clippy lints, native-vs-WASM hash check and type-drift check must pass before merge |

- **Context.** Each crate and package has a short CLAUDE.md with its rules; agents load the spec tab or requirement IDs a ticket names, never the whole spec.
- **Tickets.** Sized for one agent session; each links its requirements and AT tests.
- **Decisions.** Anything an agent decides that the docs do not cover becomes a short ADR for the owner to approve, so later agents follow it.
- **Art and sound.** Placeholder art until further notice (decided 2026-12-02). The owner sets the visual direction and the tools for the modern skin later, together with an agent; AI-generated or free assets are fine, and consistency of style matters more than ownership.
- **What tests cannot judge.** Fun, balance and the feel of hotseat and simultaneous turns are checked by the owner's play-tests at each gate.

## 16. Roadmap

Build the seams first, prove them with a small playable slice, then reach full Classic 1.31 parity together with the version 1 multiplayer scope (hotseat, live online with sequential and simultaneous turns, reconnect and AI takeover, 14 wizards, free map size), and only then ship the first mods. The vertical slice should include a two-client online game so the server path is proven early. Every phase ends at a gate defined by tests, not by dates.

&#91;embedded content: roadmap · 6 phases, 5 test gates\]

Phases are not to scale. Durations are not estimated here; the vertical slice should be timed and used to size the rest.

### Build first, so nothing later needs a rewrite

These cost little in phase 0–1 and are expensive to retrofit:

1. **The Rust/WASM toolchain spike, before anything else:** a toy core crate built natively and with wasm-pack, running in a Worker, called from TypeScript through generated types and MessagePack, with a Rhai hook and a hash compared across native and three browsers. It settles build, debugging and size questions while they are cheap.
2. **Seats separate from wizards**, and `rule_profile` instead of "is human" checks (§2) — multiplayer, AI takeover and hotseat depend on it.
3. **The session host and command log even for single-player** (§3, §7) — replays, undo, online play and tests all reuse it.
4. **N planes, portals and arbitrary map size** in the map layout (§9), even while only one plane is generated.
5. **Seeded RNG streams per subsystem** and the state hash (§4), with the native-vs-WASM determinism matrix running from week one.
6. **Stats with explain mode** for every number (§5) — tooltips, odds previews and AI evaluation need it, and bolting it on later means rewriting every formula.
7. **Classic content as a data mod through the public loader** (§6) — if the base content takes a private path, data mods will hit walls nobody noticed.
8. **Battles as a table** and decisions with deadlines (§10, §3) — simultaneous turns need both.
9. **i18n keys and the skin asset-key layer** from the first screen (§11).
10. **The quirk registry, the deviation registry and the turn pipeline as data** (§6, §7) — every 1.31 bug and every phase-order fact then has one place to live, and "Classic, bugs fixed" costs nothing extra.

### Vertical slice gate

The slice is done when the 21 tests below pass in CI, natively and in the browser, and the owner has played one online game between two browsers to the end of a battle (drafted 2026-12-02). It comes right after the toolchain spike, and its duration is used to size the remaining phases.

Scope: one plane, a small generated map, one race (High Men), Spearmen and Swordsmen only, two humans (online or one human plus a passive opponent), placeholder art. Out of scope: magic, heroes, items, diplomacy, events, AI decisions beyond ending its turn.

| Area | Tests that must pass | Proves |
| --- | --- | --- |
| World | AT-WLD-02, AT-WLD-04, AT-WLD-05 | Map layout with wrap, fog of war, movement costs |
| Setup | AT-SET-17 | New game creates a capital from data |
| Turns | AT-TRN-01 | Turn loop and calendar |
| Economy and cities | AT-ECO-01, AT-ECO-05, AT-CTY-04, AT-CTY-09 | Stats and modifiers with explain traces: gold, food, growth, production |
| Units | AT-UNT-07 (Move, Go To, Done, Sentry only), AT-UNT-08 (stack vs stack only) | Commands, validation, attack command starts a battle |
| Combat | AT-CMB-01 (no walls), AT-CMB-05, AT-CMB-07, AT-CMB-18 | Tactical battle on the grid, seeded rolls, results and XP |
| System | AT-SYS-01, AT-NFR-02, AT-NFR-03 | Save and load from the command log, content as data, determinism |
| Multiplayer | AT-MP-02, AT-MP-03, AT-MP-10 | Server-authoritative online turns, no hidden-information leaks, native and WASM replays give the same hash |

## 17. Risks and open decisions

The largest risks are fidelity gaps in the classic data, the Rust/WebAssembly toolchain and skills, the legal position of name and assets, and determinism leaks; each has a concrete mitigation below. Open decisions are listed with a recommendation so work can start on the recommended default.

### Risks

| Risk | Impact | Recommendation |
| --- | --- | --- |
| Classic values the spec could not source (now only item power costs; spell and hero values come from ReMoM's dumps; see the spec's open questions) | Classic is not exactly 1.31 | Mark such records `verified: false` in the Classic data mod; read item power costs from ITEMPOW.LBX of a 1.31 copy; where sources disagree, ReMoM's code wins (spec, open questions); check a real 1.31 game only when a value looks wrong, before the parity gate |
| Some classic formulas apply bonuses in an order the phase model does not express | Off-by-one results against the original | Write those formulas as Rust rule functions with exact order, keep stats for their inputs, and pin each with its AT test |
| Rust skills and contributor pool | Slower hiring, fewer casual contributors | Keep the Rust team small and the TS UI team separate; the boundary is a typed contract; modders need neither Rust nor a build (data mods, Rhai) |
| Debugging WASM in the browser | Slow bug hunts | Debug natively: every browser bug is replayable from its command log on a native build (determinism); install a panic hook that logs the command and hash; DWARF debugging via the Chrome extension when needed |
| TS↔WASM boundary drift or overhead | Type mismatches, slow UI | Generated types with a CI drift check; coarse calls only; boundary round trips in the benchmark suite |
| Determinism leak (a float, a `HashMap`, a `usize`, a dependency upgrade) | Replays and async games break | `no_std` core, Clippy lints, committed `Cargo.lock`, own distribution code, native-vs-WASM CI matrix from phase 0 |
| Rhai is less familiar than Lua; some modders will ask for Lua | Smaller scripting community | Data mods cover most needs; good Rhai docs and examples; language-neutral `ModApi` so Lua can be added later (§6) |
| Rhai speed (AST interpreter) | Slow turns with heavy scripts | Operation budgets per hook and per turn; hot rules stay declarative or become official modules; profile sample mods in CI |
| WASM download size | Slow first start on mobile | `wasm-opt -Oz`, `panic = "abort"`, size budget in CI, lazy-load the AI module |
| Trademark and assets | Takedown | Own product name; no original assets in any build; legal review before the first public release |
| Click races in simultaneous turns | Unfair fast-clicker advantage | Default `simultaneous-until-contact`; first-arrival rules plus engagement locks (§7) |
| Scope creep from the remaining LP items, on top of a version 1 that now includes multiplayer | Classic never ships | Version 1 scope is fixed by the spec's NFR-01 (2026-12-02). Before the version 1 gate, the only official modules built are the simultaneous-turn scheduler (LP-10) and its battle rules (LP-11); every other LP item stays at API spikes until after it |
| Quirk interactions: turning one bug off changes the inputs of other formulas | "Bugs fixed" games drift in ways nobody reviewed | Golden replays per fidelity profile; quirk pairs in CI; registry rows name the flags they depend on |

### Open decisions

| Decision | Options | Recommendation |
| --- | --- | --- |
| Second script language | Rhai only; add Lua later via piccolo (pure Rust); Luau via Emscripten (moves the whole core to the Emscripten toolchain) | Rhai only for version 1; revisit Lua when piccolo reaches 1.0 and passes the determinism suite |
| WASM threads | Shared-memory threads (needs COOP/COEP cross-origin isolation) vs separate Workers | Separate Workers in version 1; revisit only if one AI turn alone misses its budget |
| Plugin tier | WebAssembly component plugins for heavy mods | After Classic parity; evaluate a pure-Rust WASM interpreter with fuel metering for determinism |
| Hosting | One axum service + Postgres; serverless async turns (native Rust functions or a WASM edge runtime with one durable object per game) | One axum service first; move async turns to serverless only if costs favour it |
| Product name | Licence the name, or a new name | Decided 2026-12-02: "Mysteries of Magic" (short: MoM), pending a EUIPO/USPTO/Steam search and the legal review; "inspired by" wording reviewed by a lawyer |
| Project licence | Apache-2.0 / MIT / GPL for code; separate licence for the Classic data mod | Decided 2026-12-02: AGPL-3.0-or-later for all code, server included (compatible with ReMoM's GPL-3.0); CC BY-SA 4.0 for authored data and the modern skin |
| UI framework | React or SolidJS | React (§11); the Rust decision gives no reason to change it |
| Classic AI knowledge | Strict fog for AIs vs. emulate any omniscience the 1.31 AI has | Strict fog plus explicit view grants; add an `ai.omniscient` quirk flag only if measurement shows 1.31 AIs read hidden state |
| Exact RNG emulation | Match the original random sequence vs. match distributions | Distributions (§4) |
| Peer-hosted games | A "listen host" running the WASM core in a player's browser over WebRTC | Yes for friends' games, labelled "host sees everything"; not for ranked |
| Default simultaneous mode | `full`, `until-contact`, sequential | `until-contact` with `pause-involved` battles for 2–4 humans, `defender-choice` above that |
| Access to the original game for testing | Does the team own copies and want DOSBox-based measurement? | Decided 2026-12-02: one 1.31 copy, used to read ITEMPOW.LBX and to spot-check suspicious values; ReMoM's code and data dumps are the main source |
| Undefined 1.31 behaviour (CMB-30 stale winner; reads of player −1) | Reproduce the observed outcome; define a sensible rule; refuse to emulate | Reproduce the observed "every unit dies" outcome behind classic.strategic-combat-131; never emulate memory reads (fix-only) |
| Unverified 1.31 behaviour (heroes leaving on a gold shortfall, mana-shortfall order, Torin's mana upkeep, +3 power guild, Chaos Channels trigger) | Follow ReMoM; follow the manual and Fandom; measure first | Follow ReMoM as unverified registry rows; measure in DOSBox before the parity gate and flip by data |
| Original data files | Authored data only; developer diff against a licensed copy; players load values from their own copy at run time | Authored data plus the developer-only momod import-lbx diff; revisit player import after legal review |
| Original save import (SAVE1–SAVE9.GAM) | None; one-way import into a new remake save | Defer until after the parity gate; cheap once the LBX reader exists |
| Pre-battle Manual/Auto choice, simulated auto-resolve | Never; labelled deviation options in a quality-of-life mod | Quality-of-life mod only, labelled; never in Classic (CMB-02) |
| Rule-relevant options in multiplayer (Strategic Combat Only, Raze City) | Per wizard, as in 1.31; per game, set by the host | Per wizard in single-player and hotseat; Strategic Combat Only per game online, since a battle has two human sides |

## 18. Requirement coverage

Every requirement group of the spec has a home. Rules and data live in mom-rules-classic and the Classic data mod; the engine column names core crates; the last column names host, AI and client parts. The spec's Traceability tab points back here for ECO-15, CMB-30, CMB-31 and ITM-05.

| Requirements | Rules and data | Engine | Host, AI, client |
| --- | --- | --- | --- |
| SET-01 – SET-16 | race, retort, wizard (premade), spellRank and difficulty records; setup rule for starting gold, units, spells and skill | mom-session GameSetup; mom-map generator | Main menu and new-game screens |
| WLD-01 – WLD-44 | terrain, special and site records; classic generator; neutral spawn in aiTurn; lair treasure; WLD quirk rows | mom-map layers, portals, vision, A\*; movement-cost layers (§9) | Neutral AI client |
| TRN-01 – TRN-03 | turnPipeline data; unit orders | SysPhase, TurnScheduler (§7) | Chancellor report from events |
| ECO-01 – ECO-15 | city and wizard income and upkeep stats; phases gold, power, research, upkeep; shortfall rule; fame reduction applied to the empire total | Fx maths; caps as rules data | Magic screen; Tax Collector via explain |
| CTY-01 – CTY-19 | building and racial tension tables; city stats; outposts and cities phases; conquest rule | — | City screen; Grand Vizier planner |
| UNT-01 – UNT-14, HER-01 – HER-11 | unit, hero and ability records; xp, heal and offers phases | Unit table with hero component | Armies screen; offers as decisions |
| ITM-01 – ITM-07 | itemType and itemPower records; forge, anvil and vault rules; item quirk row | Item table with value and paid (§2) | Item designer, vault and anvil |
| MAG-01 – MAG-19 | spell records; castCost and researchCost stats; dispel rules; Spell of Mastery; banishment | Enchantment entities | Spellbook, research and magic screens |
| CMB-01 – CMB-31 | battlefield record; combat stats; rollStrike, actionCost, retreat, strategic, captureEmptyCity; combat AI scoring data | mom-combat sub-simulation (§10) | Combat screen with Auto; combat AI |
| DIP-01 – DIP-17, AI-01 – AI-10 | aiProfile and difficulty records; DP, hostility and treaty rules; diplomacy phases | Decisions with deadlines (§3) | mom-ai planners; diplomacy screen |
| EVT-01 – EVT-08 | event records as condition entities; events phase | events RNG stream | Event dialogs |
| WIN-01 – WIN-07 | victory and score rules; history phase | — | Cinematics, score, Hall of Fame |
| UI-01 – UI-12 | i18n keys and help texts in data | explain; events | ui, renderer, skins; UI inventory walk-through |
| SYS-01 – SYS-08 | caps, Time Stop, rule-relevant options | SetOption and Debug commands | mom-persist; save slots; settings split |
| NFR-01 – NFR-08 | all content as data (NFR-02); quirk registry (NFR-07); debug commands (NFR-08) | determinism (NFR-03); performance (NFR-04) | Save versioning (NFR-05); input (NFR-06) |
| BUG-01 – BUG-18 | classic.bug-nn quirk rows | — | — |
| LP-01 – LP-34 | Mods and official modules (§6, §7) | — | — |

## Sources

- [Master of Magic – Functional Requirements Specification](https://claude.ai/artifact/VTJZbXCuniCBYgLb6wnJdQ): main tab, Later planned (LP-01 to LP-34), Spell reference, Combat details and Acceptance tests tabs read for this design.
- [ReMoM](https://github.com/jbalcomb/ReMoM), C reconstruction of the 1.31 program (GPLv3), read locally (main branch, 30 Nov 2026) for human-player special cases and `OGBUG` notes, the end-of-turn order (NEXTTURN.c Next\_Turn\_Calc, Next\_Turn\_Proc), battle resolution (Combat.c Combat, Strategic\_Combat, Combat\_City\_Capture), the RNG (random.c), the save layout (LOADSAVE.c) and the data files loaded (LOADER.c, MGC\_DATA.c); no code used.
- [Rhai book: features](https://rhai.rs/book/about/features.html) (WASM and `no_std` support, protection against runaway scripts, performance figure) and [Rhai book: optional features](https://rhai.rs/book/start/features.html) (`only_i32`/`only_i64`, `no_float`, `wasm-bindgen`, `unchecked`).
- [Rhai book: maximum number of operations](https://rhai.rs/book/safety/max-operations.html) and [Rhai `Map` type](https://docs.rs/rhai/latest/rhai/type.Map.html) (`BTreeMap`).
- [mlua README](https://github.com/mlua-rs/mlua) (Lua 5.1–5.5, LuaJIT, Luau; WASM via `wasm32-unknown-emscripten`; Luau sandbox) and [mlua issue #23](https://github.com/khvzak/mlua/issues/23) (no `wasm32-unknown-unknown` build).
- [piccolo](https://github.com/kyren/piccolo): experimental stackless pure-Rust Lua VM with fuel-based stepping.
- [Luau sandboxing](https://luau.org/sandbox): removed libraries, read-only globals, interrupts, memory limits.
- [MDN: SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer): shared memory requires a secure, cross-origin isolated context.
- [ts-rs](https://github.com/Aleph-Alpha/ts-rs): TypeScript declarations generated from Rust types, with serde attribute support.
- [Gaffer On Games: Deterministic Lockstep](https://gafferongames.com/post/deterministic_lockstep/): inputs-only networking and its determinism and latency costs.
- [VCMI: Game mechanics – simultaneous turns](https://vcmi.eu/players/Game_Mechanics): per-pair contact detection and the "until contact" rule used in Heroes III remakes.
- [PixiJS v8 launch post](https://pixijs.com/blog/pixi-v8-launches): WebGPU and WebGL backends, loading only the backend in use.
- [MDN: Origin private file system](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system): synchronous access handles in Workers, available across browsers since March 2023.

## Revision notes

Review of 2 Dec 2026 against the corrected spec (third ReMoM pass) and ReMoM itself (main branch, 30 Nov 2026).

- Corrected. Node aura is +2 to melee, ranged, defence and resistance; the 50-point fizzle applies only on the node square (WLD-14). §10 no longer says auto-resolve simulates the tactical battle: 1.31 has no pre-battle choice, Auto is an in-battle toggle, and AI-vs-AI or Strategic Combat Only battles use the CMB-30 formula. "Quick combat" in simultaneous turns is that formula. The prisoner-hero prompt was dropped from the decision list (WLD-38 has none). OGBUG count updated.
- Added. Resolution paths, retreat (CMB-04), action costs with the 10-point ranged rule (CMB-06) and empty-city capture (CMB-31) in §10; the classic turn pipeline in 1.31 order, with hero XP per turn, upkeep (ECO-15), Spell of Mastery relation loss (MAG-18) and the autosave checkpoint (§7); AI difficulty and AI-only rules as rules data (§8); rule-relevant settings and debug commands (§3); item value vs paid for the anvil bug (ITM-05) and capacities (§2); classic content provenance and the original data files (§6); movement-cost layers as state for WLD-08 (§9); settings, Hall of Fame and original saves (§12); AT-to-harness mapping (§13); requirement coverage (§18).
- Refined. The quirk table became a fidelity layer: a registry with policies (reproduce, fix-only, host, client), profiles, a deviation registry and a CI coverage check against the spec.
- Open decisions added: undefined 1.31 behaviour, unverified behaviour, original data files, original save import, pre-battle choice as a labelled deviation, rule-relevant options in multiplayer.
