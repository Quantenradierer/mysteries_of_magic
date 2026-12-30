//! Headless simulation core.
//!
//! The core is a pure state machine: `apply(state, envelope) -> (state', events, patch, hash)`
//! (architecture §1). A command arrives in a [`CommandEnvelope`], is validated read-only by its
//! handler, then applied in one transaction that records patch ops (architecture §2, §3). The toy
//! commands (spawn, move, roll, end turn) run on it so the same log can be replayed natively and
//! in WASM and compared hash by hash.
// The `ts` feature (export-only, never shipped to WASM) needs std for ts-rs's generated code.
#![cfg_attr(all(not(test), not(feature = "ts")), no_std)]

extern crate alloc;

use alloc::collections::BTreeMap;
use alloc::string::String;
// Lets `#[derive(Tracked)]` output, which names `::mysteries_core`, compile inside this crate too.
extern crate self as mysteries_core;

use alloc::vec::Vec;
use mysteries_map::TileRef;
use mysteries_std::ids::{SeatId, WizardId};
use script::ScriptFault;
use serde::{Deserialize, Serialize};

pub mod battle;
pub mod cities;
pub mod conquest;
pub mod debug;
pub mod decision;
pub mod diplomacy;
pub mod dispel;
pub mod enchant;
pub mod encounter;
pub mod forge;
pub mod handler;
pub mod items;
pub mod magic;
pub mod mods;
pub mod move_costs;
pub mod node;
pub mod options;
pub mod outcome;
pub mod patch;
pub mod phase;
pub mod portal;
pub mod ruleset;
pub mod script;
pub mod state;
pub mod targeting;
pub mod transport;
pub mod tx;
pub mod units;
pub mod vision;

pub use diplomacy::{DiploOffer, DiploTerms};
pub use handler::CommandHandler;
pub use patch::{Patch, PatchOp};
pub use phase::{DiploHooks, PhaseRule, PhaseRules};
pub use state::{GameState, RuleProfile, SeatController, Unit};
pub use tx::Tx;

/// Toy end-of-turn hook for the spike: the counter moves by a fixed integer rule.
pub const TOY_HOOK: &str = "fn on_end_turn(counter, turn) { (counter * 3 + turn) % 1000 }";

/// Every input — human, AI, network, replay, test — is a command, carried in an envelope
/// (architecture §3). The envelope's `seq` and `seat` come from the session host, never the payload.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CommandEnvelope.d.ts")
)]
pub struct CommandEnvelope {
    /// Total order, assigned by the session host. Crosses as a decimal string.
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub seq: u64,
    /// `SeatId` crosses as a plain number.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub seat: SeatId,
    pub turn: u32,
    pub client_ref: Option<u32>,
    pub cmd: Command,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Command.d.ts")
)]
#[serde(tag = "t")]
pub enum Command {
    Spawn {
        x: u16,
        y: u16,
    },
    Move {
        unit: u32,
        dx: i8,
        dy: i8,
    },
    /// Moves a stack (same tile, one owner) along `path`, which starts on the stack's tile and
    /// lists every tile after it (T-031, design). Stops where the points run out.
    UnitMove {
        units: Vec<u32>,
        path: Vec<TileRef>,
    },
    /// Gives a stack an order (T-031a, design). `Done` and `Wait` last this turn; `Sentry` and
    /// `GoTo` stand until a move or the path's end. Each unit keeps one order of each kind.
    UnitOrder {
        units: Vec<u32>,
        order: units::Order,
    },
    /// The seat's wizard leaves the game (T-848): its units are removed, its cities are released
    /// to no owner, and it is defeated with no conqueror. The last wizard left wins.
    Resign,
    /// Removes a stack from the game (UNT-07). Each unit must be the seat's and not in a battle.
    UnitDisband {
        units: Vec<u32>,
    },
    /// A spirit melds with the node on its tile (WLD-12, WLD-13, design). The unit is used up:
    /// it joins the node, or dies in a lost contest against a guardian.
    Meld {
        unit: u32,
    },
    /// A settler founds an outpost on its tile (CTY-01, UNT-07 Build Outpost, design). The unit
    /// is used up. Needs the founds-city grant and a tile at least `city_spacing` from every city.
    UnitFoundCity {
        unit: u32,
    },
    /// One battle act by the side whose turn it is (T-036, design): a move, a wait or done.
    BattleAct {
        battle: u32,
        act: mysteries_combat::Act,
    },
    /// A combat spell cast by a unit of the side whose turn it is (T-600, MAG-16). The unit
    /// spends its strike and the cast's movement cost; the battle's cast rule pays the mana and
    /// runs `spell.beforeCast` (`combat::cast_combat_spell`).
    BattleCast {
        battle: u32,
        unit: u32,
        spell: String,
        /// The combatant a single-target spell is aimed at (T-710). `None` for a spell that needs
        /// no target (a battlefield enchantment or a summoning).
        target: Option<u32>,
        /// Mana added to the spell's combat cost to strengthen a variable spell (Fire Bolt,
        /// Fireball, Banish and the like, T-814). Zero for a plain cast.
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        extra_mana: u32,
    },
    Roll {
        sides: u32,
    },
    EndTurn,
    /// Runs one turn-pipeline phase: the rule registered under `rule` runs once and the phase
    /// raises `phase.<phase>` (T-023). Host-issued only; a client cannot submit it.
    SysPhase {
        phase: String,
        rule: String,
    },
    /// Setup window only (turn 1): sets what drives a seat.
    SetSeat {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        seat: SeatId,
        controller: SeatController,
    },
    /// Setup window only (turn 1): creates the seat's wizard, with its rule profile fixed here.
    CreateWizard {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        seat: SeatId,
    },
    /// Setup window only (turn 1): makes `wizard` the owner of `city`. The owner is the
    /// city component `OWNER`, so a city with no owner has no such component.
    SetCityOwner {
        city: u32,
        wizard: u32,
    },
    /// Answers an open decision. Only the seat the decision was opened for may answer.
    Decide {
        decision: u32,
        option: String,
    },
    /// Sets what a city builds next (T-034, design). The item is a build ID in the ruleset
    /// (a building or a unit). Only the city's owner may set it; a building must not be in the
    /// city already and its requirements must be.
    CitySetBuild {
        city: u32,
        item: String,
    },
    /// Sets how many of a city's citizens are farmers (T-034, design). Only the owner may set
    /// it, and not above the city's population.
    CitySetFarmers {
        city: u32,
        farmers: u32,
    },
    /// Buys the city's current item with gold (CTY-13, ECO-04, design): the owner pays the buy
    /// price and the stock is filled to the item's cost; the cities phase completes it.
    CityBuy {
        city: u32,
    },
    /// Creates an item at a forge (T-077a, ITM-02): the seat's wizard must know a forge spell, and
    /// pays the design's `paid` mana. The item is a row with no holder.
    ItemCreate {
        design: forge::ItemDesign,
    },
    /// Puts a vault item into a free slot of one of the wizard's heroes (ITM-05, T-078). Sending
    /// it to a hero away from the fortress costs mana.
    ItemEquip {
        item: u32,
        hero: u32,
    },
    /// Takes a held item back to the vault (ITM-05, T-078); refused when the vault is full.
    ItemUnequip {
        item: u32,
    },
    /// Two items trade places, each in the vault or in a hero's slot (ITM-05, T-078).
    ItemSwap {
        item: u32,
        other: u32,
    },
    /// The anvil: destroys an item for a share of its value in mana (ITM-05, T-078).
    ItemBreak {
        item: u32,
    },
    /// Sells one building of the city for gold (CTY-15, design). One sale per city per turn;
    /// a building another building requires cannot be sold.
    CitySell {
        city: u32,
        building: String,
    },
    /// Sets one wizard option. Only the wizard's own seat may send it.
    SetOption {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        option: String,
        value: options::OptionValue,
    },
    /// Debug operation; refused unless the game was created with `Meta.debug` (T-009a).
    Debug {
        op: debug::DebugOp,
    },
    /// Setup window only (turn 1): sets a wizard's starting gold (T-056, design). The caller
    /// takes the amount from the difficulty record. Gold is never negative.
    SetStartingGold {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        gold: i64,
    },
    /// Setup window only (turn 1): writes a wizard's spellbooks by realm and its starting casting
    /// skill points (ECO-07, SET-16; design, design). The caller computes both from the picks.
    /// Only the wizard's own seat may send it.
    SetStartingWizard {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        realm_books: BTreeMap<String, i64>,
        skill_points: i64,
        /// Whether the wizard holds the Alchemy wizard_trait (ECO-12). `false` leaves the option absent.
        alchemy: bool,
    },
    /// Setup window only (turn 1): gives a wizard its starting spells and draws its learnable
    /// pool (MAG-07, design). `picks` become the known spells; then the base ruleset's
    /// `core:spellPool` rule draws the pool from the stored `spellPool` stream, from the
    /// wizard's books. Send it after `SetStartingWizard`. Only the wizard's own seat may send it.
    SetStartingSpells {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        picks: Vec<String>,
    },
    /// Setup window only (turn 1): grants explicit starting spells to a wizard without
    /// running the `core:spellPool` book-count validation (for custom wizard setup).
    GrantStartingSpells {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spells: Vec<String>,
    },
    /// Setup window only (turn 1): sets component `key` to `grade` on each unit of `city` that
    /// lacks it, so a capital's starting units take the Alchemy grade. Only the city's
    /// owner's seat may send it.
    SetStartingGrade {
        city: u32,
        key: String,
        grade: i64,
    },
    /// Sets a wizard's tax rate to one step of the ruleset's `tax_steps` (T-065, ECO-02), in
    /// half gold. Only the wizard's own seat may send it. Logged as `OptionSet` on `TAX_RATE`.
    WizardSetTax {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        half_gold: i64,
    },
    /// Sets one of a wizard's three power shares (ECO-08, design): `slider` is `mana`,
    /// `research` or `skill`, `share` is per mille. The other unlocked shares move to keep the
    /// total at 1000. Only the wizard's own seat may send it.
    MagicSetSplit {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        slider: String,
        share: i64,
    },
    /// Locks or unlocks one of a wizard's power shares (ECO-08). Only the wizard's own seat may
    /// send it.
    MagicSetLock {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        slider: String,
        locked: bool,
    },
    /// Picks the spell a wizard researches next, from the offered list (MAG-04, MAG-05, design).
    /// Refused while a spell is already being researched (design: no switching). Only the
    /// wizard's own seat may send it.
    ResearchPick {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spell: String,
    },
    /// Starts casting a known spell overland (MAG-09, T-083). Refused while another overland cast
    /// is running. The power of each turn goes into it in the `core:spellCasting` phase.
    ///
    /// `extra_mana` is mana added on top of the cost for a variable spell (MAG-08, T-829c); it is
    /// kept in `Meta::accumulators` under [`magic::EXTRA_MANA_PREFIX`] and added to the cost by the
    /// casting phase. Absent in older payloads, it reads as zero.
    SpellCast {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spell: String,
        #[serde(default)]
        extra_mana: u32,
    },
    /// Stops the overland cast in progress (MAG-09, T-083). The mana already spent is kept.
    SpellCancel {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
    },
    /// Cancels an enchantment the seat's wizard cast (MAG-14, T-084). Its upkeep stops with it.
    EnchCancel {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        enchantment: u32,
    },
    /// Attempts to dispel an enchantment (MAG-15, T-086, T-250). `strength` is the dispel mana `D`
    /// and `factor` the cost factor `I` (1..=16), both worked out by the caller from content and
    /// the target's wizard_traits. The chance is `D / (D + I x C)`, rolled on the target's stream. `mana`
    /// is the mana invested, charged to the seat's wizard in the same transaction whatever the
    /// roll (T-250).
    Dispel {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        enchantment: u32,
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        strength: i64,
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        factor: i64,
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        mana: i64,
    },
    /// Opens diplomacy between the seat's wizard and `wizard` (T-095, DIP-01, design). Refused
    /// until the two wizards are in contact; changes no state of its own.
    Parley {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
    },
    /// Proposes a treaty from the seat's wizard to `to` (T-096, DIP-04, DIP-14). An AI answers at
    /// once by the ruleset's thresholds; a refusal changes nothing but the event. An AI may also
    /// propose a pact or alliance to a human: that opens the `core:decision/treaty` decision for
    /// the human's seat (T-101a).
    DiploPropose {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        to: u32,
        offer: DiploOffer,
    },
    /// Converts gold to mana, or mana to gold, at the ruleset's Alchemy ratio (ECO-12). `from` is
    /// `gold` or `mana`, `amount` what leaves that pool. Only the wizard's own seat may send it.
    AlchemyConvert {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        from: String,
        amount: i64,
    },
    /// Setup window only (turn 1): gives an AI wizard its personality and objective (AI-01,
    /// T-097, design). The caller rolls both from the AI profile record and the wizard's books;
    /// the log carries the result. `personality` is the profile's personality key; `objective` is
    /// the position in the profile's objective list. Only the wizard's own seat may send it, and
    /// only for a wizard with the AI rule profile.
    SetAiProfile {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        personality: Option<String>,
        objective: Option<u32>,
    },
    /// Switches the Grand Vizier on or off for a wizard (CTY-14, T-099a): on, the grandVizier phase
    /// picks production for each of the wizard's cities that has none, at the end of the turn. Only
    /// the wizard's own seat may send it. The switch is the wizard option `AUTO_PRODUCTION`, so no
    /// state row changes.
    WizardSetAutoProduction {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        on: bool,
    },
    /// A command a script mod added (architecture §3, T-120a1). The mod's script runs on `args`;
    /// refused if no loaded mod has the command.
    Mod {
        module: String,
        name: String,
        #[cfg_attr(feature = "ts", ts(type = "Array<number>"))]
        args: Vec<i64>,
    },
    /// Names a city (T-844, CTY-01). Only the owner may; the name is trimmed and 1 to 12
    /// characters.
    CityRename {
        city: u32,
        name: String,
    },
    /// A proposal with terms (T-822b, design): the same as `DiploPropose`, and the payload the
    /// tribute, spell-exchange, join-war and break offers need. Appended, so the postcard indices
    /// of the older variants stay.
    DiploProposeTerms {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        to: u32,
        offer: DiploOffer,
        terms: DiploTerms,
    },
    /// Setup window only (turn 1, T-930): applies a wizard's wizard_traits and banner palette index.
    /// Appended after `DiploProposeTerms` so older postcard command indices stay fixed.
    SetStartingTraits {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        wizard_traits: Vec<String>,
        banner: Option<u32>,
    },
    /// Replaces what a city builds after its current build (UX-08, design), first item first.
    /// An empty list clears the queue. Any number of items, each buildable once the ones before
    /// it stand. Appended, so older postcard command indices stay fixed.
    CitySetQueue {
        city: u32,
        items: Vec<String>,
    },
    /// Cancels what a city is currently building (). If the city has a queue, the first
    /// still-buildable queued item becomes the current build; otherwise the city becomes idle.
    CityCancelBuild {
        city: u32,
    },
    /// Swaps a city's current build with the first item in its queue (), keeping the rest
    /// of the queue as far as it can still follow.
    CitySwapBuild {
        city: u32,
    },
}

/// What happened, for presentation, logs and AI; nothing in the core reacts to it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "EventKind.d.ts")
)]
#[serde(tag = "t")]
pub enum EventKind {
    Spawned {
        unit: u32,
        x: u16,
        y: u16,
    },
    Moved {
        unit: u32,
        x: u16,
        y: u16,
    },
    /// A stack stopped short of `x`, `y`: the tile holds an enemy stack, an enemy city or an
    /// engaged unit that arrived first (T-050, design). No battle starts from it.
    MoveInterrupted {
        x: u16,
        y: u16,
    },
    Rolled {
        sides: u32,
        value: u32,
    },
    TurnStarted {
        turn: u32,
    },
    SeatSet {
        seat: u32,
    },
    WizardCreated {
        wizard: u32,
        seat: u32,
    },
    CityOwnerSet {
        city: u32,
        wizard: u32,
    },
    /// A rule paused on a prompt; the seat answers with `Decide`.
    DecisionRequired {
        decision: u32,
        seat: u32,
        kind: String,
    },
    /// The answer was applied and the rule resumed.
    DecisionResolved {
        decision: u32,
        option: String,
    },
    /// Two wizards in contact opened diplomacy (T-095, DIP-01). Visibility is `All`.
    DiplomacyOpened {
        wizard: u32,
        with: u32,
    },
    /// A treaty proposal was answered (T-096). `accepted` is the AI's answer; visibility `All`.
    DiplomacyProposal {
        from: u32,
        to: u32,
        offer: DiploOffer,
        accepted: bool,
    },
    /// A wizard option was set (`option.set`). Visibility is `All`.
    OptionSet {
        wizard: u32,
        option: String,
        value: options::OptionValue,
    },
    /// A debug operation was applied; `op` names it (`DebugOp::name`).
    DebugApplied {
        op: String,
    },
    /// An overland cast finished and its spell resolved (MAG-09, T-083). Public.
    SpellCastDone {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spell: String,
    },
    /// An overland cast stopped without finishing: cancelled, or its spell has no overland cost
    /// (T-083). `spent` is the mana it had taken. Public.
    SpellCastCancelled {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spell: String,
        spent: i64,
    },
    /// A cast was stopped by a rival's counter-magic before it resolved (MAG-16, T-510). The mana
    /// stays spent; `by` is the enchantment that stopped it. Public.
    SpellCountered {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spell: String,
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        by: u32,
    },
    /// The ultimate spell started casting (MAG-18, T-087b). Every wizard is told. Public.
    UltimateCastStarted {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spell: String,
    },
    /// A wizard's game outcome is decided (WIN-01 – WIN-03, T-104): `victory` is true for the
    /// winner and false for each defeated wizard. `score` and `percent` are the wizard's final
    /// score and its percentage (WIN-05, T-260) when the caller installed a score hook. Public.
    GameEnded {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        victory: bool,
        score: Option<i64>,
        percent: Option<i64>,
    },
    /// The ultimate spell completed: the rivals are banished and the caster wins by magic
    /// (MAG-19, WIN-02, T-087b). Public.
    VictoryMagic {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
    },
    /// An enchantment ended: cancelled by its caster, or removed because the caster could not pay
    /// its mana upkeep (MAG-14, ECO-13, T-084). `shortfall` is true for the upkeep removal. Public.
    EnchantmentRemoved {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        enchantment: u32,
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        shortfall: bool,
    },
    /// A dispel did not remove the enchantment (MAG-15, T-210). `wizard` is its caster. Public.
    DispelFailed {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        enchantment: u32,
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
    },
    /// A global enchantment was cast (MAG-17, T-086a). Public, so every seat sees the announcement.
    GlobalCast {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spell: String,
    },
    /// A wizard has offers and no spell picked to research. Visibility is `Owner`.
    ResearchPickRequired {
        wizard: u32,
    },
    /// A turn-pipeline phase ran (`phase.<phase>`, T-023).
    PhaseRaised {
        phase: String,
    },
    /// A city's build was set (T-034).
    BuildSet {
        city: u32,
        item: String,
    },
    /// A city's farmers were set (T-034).
    FarmersSet {
        city: u32,
        farmers: u32,
    },
    /// The cities phase finished a city's build; its effects count from the next turn (T-034).
    BuildCompleted {
        city: u32,
        item: String,
    },
    /// A city's current item was bought for `price` gold (CTY-13, design).
    CityBought {
        city: u32,
        item: String,
        price: i64,
    },
    /// A building was sold for `refund` gold (CTY-15, design).
    BuildingSold {
        city: u32,
        building: String,
        refund: i64,
    },
    /// The cities phase grew a city by one citizen (T-034).
    CityGrew {
        city: u32,
        population: u32,
    },
    /// The owner renamed a city (T-844).
    CityRenamed {
        city: u32,
        name: String,
    },
    /// A settler founded an outpost (CTY-01, design).
    OutpostFounded {
        city: u32,
    },
    /// The outposts phase changed an outpost's houses (CTY-02, design).
    OutpostChanged {
        city: u32,
        houses: u32,
    },
    /// The outposts phase removed an outpost that lost all its houses (CTY-02).
    OutpostLost {
        city: u32,
    },
    /// The events phase's check fired on `turn` (EVT-03, T-102a).
    EventFired {
        turn: u32,
    },
    /// The event picked after a fired check (EVT-04, T-102b): its record `event` and, for a
    /// victim event, the wizard the lottery chose (`None` when nobody had weight).
    EventChosen {
        turn: u32,
        event: String,
        victim: Option<u32>,
    },
    /// The cities phase destroyed a city whose last citizen finished Settlers (CTY-05, design).
    CityDestroyed {
        city: u32,
    },
    /// The cities phase lost a citizen to a food deficit (ECO-06, T-066).
    CityShrank {
        city: u32,
        population: u32,
    },
    /// A unit was disbanded by its owner (`shortfall: false`), or by the upkeep phase because its
    /// owner could not pay for it (or drowned when its transport was disbanded for upkeep)
    /// (`shortfall: true`, ECO-13, T-066).
    UnitDisbanded {
        unit: u32,
        wizard: u32,
        shortfall: bool,
    },

    /// A stack attacked an enemy stack on `(x, y)` and a battle record was opened (T-035).
    BattleStarted {
        battle: u32,
        x: u16,
        y: u16,
    },
    /// A combatant moved, waited or finished in a battle (T-036). Visible on the battle's tile.
    BattleActed {
        battle: u32,
        unit: u32,
    },
    /// A battle ended (CMB-05, T-038). `winner` is the winning side's wizard, or `None` when the
    /// guardians of an encounter site won (T-063a, design); `losses` are the units
    /// each side lost, defender then attacker; `experience` is the XP each surviving normal unit
    /// of the winner gained, as (unit, XP). Fame and gold are zero until T-072 and T-092.
    BattleEnded {
        battle: u32,
        winner: Option<u32>,
        losses: [u32; 2],
        /// The unit record IDs each side lost, defender then attacker (T-858); units without a
        /// record are counted in `losses` only.
        #[serde(default)]
        casualties: [Vec<String>; 2],
        experience: Vec<(u32, u32)>,
        fame: u32,
        gold: u32,
        #[serde(default)]
        mana: u32,
        #[serde(default)]
        items: u32,
    },

    /// A stack entered an encounter site nobody guarded and took what lay there (WLD-36).
    SiteLooted {
        wizard: u32,
        gold: u32,
        mana: u32,
        items: u32,
    },

    /// A city changed hands by conquest: occupied, or razed (`razed`). `gold` is the gold the
    /// attacker gained (CTY-18, T-072).
    CityCaptured {
        city: u32,
        wizard: u32,
        razed: bool,
        gold: i64,
        /// The wizard who held the city until now; `None` for a neutral city.
        #[serde(default)]
        #[cfg_attr(feature = "ts", ts(type = "number | null", optional))]
        from: Option<u32>,
    },

    /// A hero reached `level` (HER-05, T-076): the owner is told, once per level reached.
    HeroLevelUp {
        unit: u32,
        level: i64,
    },

    /// A named hook was raised for everyone to see. `combat.start` follows a battle.
    HookRaised {
        hook: String,
    },
    /// A combat spell fizzled on a node's own square (CMB-13, WLD-14, T-091b). The mana stays
    /// spent. Public.
    SpellFizzled {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spell: String,
    },
    /// Wizard `by` declared war on wizard `on` (T-096c, DIP-16, DIP-17): by a `DiploPropose` war,
    /// an automatic war or an AI's war check. Public.
    WarDeclared {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        by: u32,
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        on: u32,
    },
    /// A script mod called `emit(name, value)` (T-120). Public.
    ModEmitted {
        module: String,
        name: String,
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        value: i64,
    },
    /// A script mod overran a budget (T-120b): it is switched off for the rest of the game and
    /// the call's writes were dropped. `fault` is the deterministic kind. Public.
    ModDisabled {
        module: String,
        fault: ScriptFault,
    },
    /// A spirit attempted to meld with a magic node (`Command::Meld`). `won` is true when the
    /// meld succeeded (always true on a cleared node; 1-in-N on a guardian contest).
    NodeMelded {
        site: u32,
        wizard: u32,
        won: bool,
    },
    /// An item was created directly in a wizard's vault (e.g. `Command::ItemCreate`).
    ItemCreated {
        item: u32,
        wizard: u32,
    },
    /// Alchemy converted `spent` of `from` into `made` of the other currency (ECO-12).
    AlchemyConverted {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        from: String,
        spent: i64,
        made: i64,
    },
    /// A wizard's magic power split changed (ECO-09).
    MagicSplitSet {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        mana: i64,
        research: i64,
        skill: i64,
    },
    /// An overland cast started (MAG-09).
    SpellCastStarted {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spell: String,
    },
    /// A research target was picked (`Command::ResearchPick`, MAG-11).
    ResearchSet {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        spell: String,
    },
    /// A unit order was applied (`Command::UnitOrder`).
    UnitOrderSet {
        units: Vec<u32>,
        order: units::Order,
    },
    /// Where a random event struck (EVT-05, UX-11): the city or square its effect chose. Only the
    /// victim is told; everyone hears of the event itself through `EventChosen`.
    EventPlace {
        turn: u32,
        event: String,
        city: Option<u32>,
        plane: u8,
        x: u16,
        y: u16,
    },
    /// A wizard's city or outpost stopped being theirs without another wizard capturing it: it
    /// turned neutral (raiders, rebellion) or is gone (earthquake, battle, last citizen). One
    /// per city and command, so the owner can be told whatever the cause.
    CityLost {
        city: u32,
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        destroyed: bool,
    },
}

/// Who may learn of an event. Every event carries one; the session host filters on it (T-024).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Visibility.d.ts")
)]
pub enum Visibility {
    /// Public.
    All,
    /// Only the wizard that owns the thing it is about.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    Owner(WizardId),
    /// Anyone who can see this map tile.
    Tile { plane: u8, x: u16, y: u16 },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Event.d.ts")
)]
pub struct Event {
    pub kind: EventKind,
    /// The turn after the command was applied.
    pub turn: u32,
    /// The envelope's `seq`, as a decimal string.
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub seq: u64,
    pub vis: Visibility,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Reject.d.ts")
)]
pub enum Reject {
    UnknownUnit(u32),
    /// A unit type with no combat profile in the ruleset (T-047a).
    UnknownUnitType(String),
    UnknownCity(u32),
    OutOfBounds,
    InvalidDie,
    Script(ScriptFault),
    /// No loaded script mod has this command (T-120a1).
    UnknownModCommand {
        module: String,
        name: String,
    },
    /// `SetSeat`, `CreateWizard` and `SetCityOwner` are accepted only in turn 1.
    NotSetupWindow,
    UnknownSeat(u32),
    /// A seat with no controller cannot have a wizard.
    SeatEmpty(u32),
    /// One wizard per seat; a seat that has a wizard keeps its controller through setup.
    SeatHasWizard(u32),
    /// The operation is not implemented yet (view and explain stubs).
    Unsupported,
    UnknownDecision(u32),
    /// `Decide` from a seat other than the one the decision was opened for.
    NotYourDecision(u32),
    /// An option the decision does not list (or a default that is not one of its options).
    InvalidOption(String),
    /// No continuation is registered under this decision kind.
    UnknownDecisionKind(String),
    UnknownWizard(u32),
    /// No enchantment row has this ID (T-084).
    UnknownEnchantment(u32),
    /// The wizard knows no forge spell, so it cannot design items (T-077a).
    NoForgeGrant,
    /// No item row has this ID (T-078).
    UnknownItem(u32),
    /// The item belongs to another wizard, or to none (T-078).
    NotYourItem(u32),
    /// The unit is not a hero with item slots (T-078).
    NotAHero(u32),
    /// The item is already held by a hero (T-078).
    ItemHeld(u32),
    /// The hero (unit ID) has no free slot of the item's kind (T-078).
    NoItemSlot(u32),
    /// The swap or unequip changes nothing: both items are in the same place (T-078).
    NothingToSwap,
    /// The vault has no room (ITM-05, T-078).
    VaultFull,
    /// The design names an item type that the forge rules lack (T-077a).
    UnknownItemType(String),
    /// The design names an item power that the forge rules lack (T-077a).
    UnknownItemPower(String),
    /// The power needs a realm the wizard holds no book of (T-077a, ITM-02).
    PowerNeedsRealm(String),
    /// The power costs more than the wizard's forge grant allows (T-077a1, ITM-03).
    PowerOverLimit(String),
    /// The power cannot be forged onto the design's item type (T-819, ITM-02).
    PowerNotAllowed(String),
    /// The design carries more powers than one item may (T-077a1, ITM-03); the value is the limit.
    TooManyPowers(u32),
    /// The design's item name is empty, too long or holds control characters (T-855, ITM-02).
    BadItemName,
    /// The design's icon is not one of the forge's icons (T-855, ITM-02); the value is the count.
    BadItemIcon(u32),
    /// The design names a spell the forge cannot charge into an item (T-855, ITM-06).
    UnknownItemSpell(String),
    /// The charges are zero with a spell, set without one, or over the limit (T-855, ITM-06); the
    /// value is the most charges an item may hold.
    BadCharges(u32),
    /// `SetOption` from a seat other than the wizard's own.
    NotYourWizard(u32),
    /// An option the registry does not list.
    UnknownOption(String),
    /// A value of a different kind from the option's default.
    WrongOptionKind(String),
    /// A hire that would take the wizard past its hero limit (HER-02, T-076).
    HeroLimit(u32),
    /// A debug command in a game created without debug enabled.
    DebugDisabled,
    /// A gold change whose sum would overflow `i64`.
    Overflow,
    /// A `SysPhase` names a rule no phase registry holds.
    UnknownPhaseRule(String),
    /// A unit ID the stack names twice.
    DuplicateUnit(u32),
    /// A stack with no units.
    EmptyStack,
    /// More units than the ruleset's stack limit.
    StackTooLarge(u8),
    /// A unit the seat's wizard does not own.
    NotYourUnit(u32),
    /// A unit that is not on the first tile of the path.
    NotOnPathStart(u32),
    /// A path of fewer than two tiles.
    PathTooShort,
    /// Step `n` (to the tile at position `n`) is neither a grid neighbour nor a portal.
    PathBroken(u32),
    /// Step `n` enters a tile the unit's profile cannot enter.
    PathBlocked(u32),
    /// The stack has no points for its first step.
    NoMovePoints,
    /// The seat has no wizard to own units.
    NoWizard(u32),
    /// The game has ended, or the seat's wizard is already defeated (T-848).
    GameOver,
    /// Diplomacy with a wizard the seat's wizard has not met (T-095, DIP-01). The ID is the other.
    NoContact(u32),
    /// The diplomacy rules are not installed, so no proposal can be answered (T-096).
    NoDiploRules,
    /// The proposal needs a relation the AI has not set up yet (T-096). The ID is the proposer.
    NoRelation(u32),
    /// The target is not an AI wizard; human answers come later (T-096). The ID is the target.
    NotAi(u32),
    /// Peace needs a war, which the core does not yet keep (T-096b). The ID is the target.
    NoWar(u32),
    /// The unit's record lacks the grant an order needs.
    Incapable(u32),
    /// The tile already has a road, so there is nothing to build.
    AlreadyRoad(u32),
    /// The tile has no corruption, so there is nothing to purify.
    NotCorrupted(u32),
    /// No node lies on the unit's tile (T-062).
    NoNode(u32),
    /// The node is still guarded: it is not cleared (WLD-12).
    NodeGuarded(u32),
    /// The node is warped and cannot be melded (WLD-13).
    NodeWarped(u32),
    /// The wizard already owns the node.
    OwnNode(u32),
    /// The unit is in a battle that has not ended; it takes no commands until it does (T-035).
    Engaged(u32),
    /// A step of the path enters a tile with enemy units. The index is the step's destination.
    EnemyOnPath(u32),
    /// A tile holds enemy units and units that are not enemies, so it cannot be attacked or
    /// entered (T-035).
    MixedStack,
    /// The ship has no room for the units that would board it (T-075, UNT-09). The ID is the ship.
    TransportFull(u32),
    /// No battle has this ID.
    UnknownBattle(u32),
    /// A battle act from the side that is not acting (T-036, design).
    NotYourTurn,
    /// A spawn onto a tile the walking profile cannot enter (T-156, design). Only checked when
    /// the ruleset has a walking cost row.
    SpawnClosed,
    /// A new city would stand closer than the ruleset's spacing to a city (CTY-01).
    TooCloseToCity(u32),
    /// The unit's tile is not land a city may stand on (CTY-01).
    NotLand(u32),
    /// A site on the unit's square refuses a city: an intact lair or a node on its plane, or a
    /// tower on either plane (WLD-16, WLD-26; design).
    FoundingBlocked(u32),
    /// The unit has sent `Done` in this phase.
    UnitDone(u32),
    /// The unit is already waiting this phase.
    AlreadyWaiting(u32),
    /// A battle step enters a cell another combatant holds.
    BattleOccupied(u32),
    /// The battlefield has fewer deployment slots than the side has units.
    TooManyForBattlefield,
    /// A melee target is not an enemy in this battle, or has fallen (T-037).
    NotAnEnemy(u32),
    /// A melee target is not next to the attacker (CMB-07, design).
    NotAdjacent(u32),
    /// The unit has already fought this phase.
    AlreadyStruck(u32),
    /// The side's wizard has already cast a spell this combat turn (CMB-15, T-091).
    AlreadyCast(u32),
    /// The wizard has no fortress, so it cannot cast in battle; only heroes can (MAG-13).
    NoFortress,
    /// No strike rule is registered under the battle's name.
    NoStrikeRule,
    /// No end rule is registered under `combat.end`, so a melee that could end the battle is
    /// refused.
    NoEndRule,
    /// No retreat rule is registered under `combat.retreat`, so a flee is refused (T-092b).
    NoRetreatRule,
    /// No strategic rule is registered under `combat.strategic`, so quick combat is refused
    /// (CMB-30, T-093a).
    NoStrategicRule,
    /// Quick combat is accepted only from the defender before any unit has acted (T-093a).
    BattleUnderway(u32),
    /// The breach target is not a standing wall (CMB-12, T-088).
    NotAWall,
    /// The breach target is a standing wall, but is not adjacent to the acting unit (CMB-12, T-088).
    OutOfRange,
    /// No breach rule is registered under `combat.act.breach` (T-088).
    NoBreachRule,
    /// The unit has no ability to breach walls (CMB-12, T-088).
    CannotBreach(u32),
    /// The battle has no ranged rule registered, so a ranged act cannot resolve (T-089).
    NoRangedRule,
    /// The battle has no cast rule registered, so a combat cast cannot resolve (T-600).
    NoCastRule,
    /// The spell has no combat casting cost in the ruleset, so it cannot be cast in battle (T-600).
    NoCombatSpell(String),
    /// The spell has no overland casting cost in the ruleset, so it cannot be cast overland.
    NoOverlandSpell(String),
    /// The casting wizard does not know the combat spell (T-814).
    SpellNotKnown(String),
    /// The cast would take the wizard's base casting cost in this battle past its casting skill
    /// (CMB-15, T-814).
    OverSkill {
        spent: i64,
        skill: i64,
    },
    /// The unit has no shots left for a ranged attack (CMB-09, T-089).
    NoAmmo(u32),
    /// The stack an encounter prompt was opened for has moved, or the prompt is malformed. The
    /// decision stays open (T-063a, design).
    EncounterMoved,
    /// The seat does not own the city (T-034).
    NotYourCity(u32),
    /// The city is an outpost (zero population) and cannot build, buy, sell, or assign farmers.
    Outpost(u32),
    /// The ruleset has no build with this ID (T-034).
    UnknownBuild(String),
    /// A building's requirement is not in the city (T-034).
    MissingRequirement(String),
    /// The city has no current item to buy, or its item is already paid for (CTY-13).
    NothingToBuy(u32),
    /// The item is special and cannot be bought (CTY-13, design).
    NotBuyable(String),
    /// The wizard's gold is below the buy price (ECO-04).
    InsufficientGold {
        price: i64,
        gold: i64,
    },
    /// The ruleset has no buy or sell rules, so the command has nothing to price with.
    NoRules,
    /// The building is not in the city (CTY-15).
    NotInCity(String),
    /// The building cannot be sold (CTY-15).
    NotSellable(String),
    /// Another building in the city requires this one (CTY-15).
    HasDependants(String),
    /// The city already sold a building this turn (CTY-15).
    SoldThisTurn(u32),
    /// The city already has this building (T-034).
    AlreadyBuilt(String),
    /// The city's race, terrain or buildings rule the item out (T-069, design).
    NotBuildable(String),
    /// More farmers than citizens (T-034).
    FarmersExceedPopulation(u32),
    /// Fewer farmers than the city needs to feed its citizens and units (CTY-06, T-067).
    FarmersBelowMinimum(u32),
    /// A city name that is empty or longer than 12 characters (T-844).
    InvalidCityName(u32),
    /// A starting gold below zero (T-056).
    NegativeGold(i64),
    /// The starting spells do not fit the wizard's books, or the pool cannot be drawn.
    SpellPool(String),
    /// A tax step the ruleset does not list (T-065).
    UnknownTaxStep(i64),
    /// A power slider the game does not have (ECO-08).
    UnknownMagicSlider(String),
    /// The spell is not on the wizard's offered research list (MAG-04).
    NotOffered(String),
    /// An overland cast is already running; cancel it first (MAG-09, T-083).
    AlreadyCasting,
    /// A global enchantment with this record is already in effect; a second copy is refused
    /// (MAG-17, T-086a).
    AlreadyInEffect(String),
    /// No overland cast is running to cancel (T-083).
    NotCasting,
    /// The spell is not known to the wizard, so it cannot be cast (MAG-09, T-083).
    NotKnown(String),
    /// The wizard is banished (no fortress) and the spell is not one it may cast (MAG-13, T-087).
    Banished(String),
    /// The wizard already researches a spell; switching is not allowed.
    AlreadyResearching,
    /// A share outside 0 to 1000, or more than the locked shares leave room for (ECO-08).
    ShareOutOfRange,
    /// The slider is locked (ECO-08).
    SliderLocked(String),
    /// Every other share is locked, so the split cannot total 1000 (ECO-08).
    NoFreeSlider,
    /// An Alchemy amount that converts to nothing (ECO-12).
    NothingToConvert,
    /// The wizard's mana is below the amount to convert (ECO-12).
    InsufficientMana {
        price: i64,
        mana: i64,
    },
    /// An Alchemy source that is neither gold nor mana (ECO-12).
    UnknownResource(String),
    /// A war declared on a wizard already at war with the proposer (T-096c). The ID is the target.
    AlreadyAtWar(u32),
    /// No longer sent: a build queue has no limit. It stays so that the postcard index
    /// of the variants after it is fixed.
    QueueTooLong(u32),
    /// The battle has no summon rule registered, so a creature-summoning act cannot resolve.
    NoSummonRule,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Outcome.d.ts")
)]
pub struct Outcome {
    pub events: Vec<Event>,
    /// The writes of this command: the undo log and the delta for clients (architecture §2).
    pub patch: Patch,
    /// The command explored a tile the seat had not seen before (T-031). Read from the patch:
    /// vision writes an explored bit only when it turns on.
    pub revealed: bool,
    /// Crosses the boundary as a decimal string (see `u64_as_string`).
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub hash: u64,
}

/// Placeholders for the `Simulation` stubs; filled by the view (T-024) and explain (T-015) tickets.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SeatView;
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ExplainQuery;
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Explanation;

/// Everything the outside world can do with a running game (architecture §1). `lock`, the
/// ruleset lock, arrives with the rules loader.
pub trait Simulation {
    fn apply(&mut self, env: &CommandEnvelope) -> Result<Outcome, Reject>;
    fn view(&self, seat: SeatId) -> SeatView;
    fn explain(&self, q: &ExplainQuery, seat: SeatId) -> Result<Explanation, Reject>;
    fn snapshot(&self) -> GameState;
    fn hash(&self) -> u64;
}

/// rmp-serde writes the smallest integer encoding, so a bare u64 can arrive in JS as a number
/// or a BigInt depending on its value. A decimal string is the one form that always decodes alike.
mod u64_as_string {
    use alloc::string::String;
    use serde::{Deserialize, Deserializer, Serializer};

    pub fn serialize<S: Serializer>(v: &u64, s: S) -> Result<S::Ok, S::Error> {
        s.collect_str(v)
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<u64, D::Error> {
        let text = String::deserialize(d)?;
        text.parse().map_err(serde::de::Error::custom)
    }
}

/// The `CityLost` events of one command: the cities of `owned` (before it) that no wizard holds
/// now. A capture is told by `CityCaptured` and needs none.
fn lost_cities(
    s: &GameState,
    owned: &[(mysteries_std::ids::CityId, WizardId)],
    raw: &[(EventKind, Visibility)],
) -> Vec<(EventKind, Visibility)> {
    owned
        .iter()
        .filter(|(id, _)| cities::owner_of(s, id.0).is_none())
        .filter(|(id, _)| {
            !raw.iter()
                .any(|(k, _)| matches!(k, EventKind::CityCaptured { city, .. } if *city == id.0))
        })
        .map(|(id, wizard)| {
            let kind = EventKind::CityLost {
                city: id.0,
                wizard: wizard.0,
                destroyed: !s.cities.contains(id),
            };
            (kind, Visibility::All)
        })
        .collect()
}

impl GameState {
    /// Apply a bare command, with seq 0 and the seat 0 envelope the toy replays use.
    pub fn apply(&mut self, cmd: &Command) -> Result<Outcome, Reject> {
        let env = CommandEnvelope {
            seq: 0,
            seat: SeatId(0),
            turn: self.meta().turn,
            client_ref: None,
            cmd: cmd.clone(),
        };
        self.apply_envelope(&env)
    }

    /// Whether `seat` could issue `cmd` now: the command's own validation, run alone. It reads
    /// the state and changes nothing; views use it to offer only actions the core would accept.
    pub fn check_command(&self, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        outcome::check_playable(self, seat, cmd)?;
        handler::handler(cmd).validate(self, seat, cmd)
    }

    /// Validate, then apply. A rejected command changes nothing: validation is read-only, and
    /// a failure while applying rolls back the writes made so far.
    pub fn apply_envelope(&mut self, env: &CommandEnvelope) -> Result<Outcome, Reject> {
        let mut outcome = self.apply_envelope_unhashed(env)?;
        outcome.hash = self.hash();
        Ok(outcome)
    }

    /// Like [`apply_envelope`](Self::apply_envelope), but leaves `Outcome.hash` as `0` for
    /// speculative what-if forks that discard the hash.
    pub fn apply_envelope_unhashed(&mut self, env: &CommandEnvelope) -> Result<Outcome, Reject> {
        outcome::check_playable(self, env.seat, &env.cmd)?;
        let handler = handler::handler(&env.cmd);
        handler.validate(self, env.seat, &env.cmd)?;
        let owned: Vec<(mysteries_std::ids::CityId, WizardId)> = self
            .cities
            .iter()
            .filter_map(|(id, _)| Some((*id, cities::owner_of(self, id.0)?)))
            .collect();
        let mut tx = Tx::new(self);
        let mut raw = match handler.apply(&mut tx, env.seat, &env.cmd) {
            Ok(raw) => raw,
            Err(reject) => {
                tx.rollback();
                return Err(reject);
            }
        };
        if let Some(rule) = tx.state().phase_rules().get(handler::SITE_ENTRY_RULE) {
            if let Err(reject) = (*rule)(&mut tx) {
                tx.rollback();
                return Err(reject);
            }
        }
        raw.extend(tx.take_events());
        let lost = lost_cities(tx.state(), &owned, &raw);
        raw.extend(lost);
        let turn = tx.state().meta().turn;
        let patch = tx.commit();
        let revealed = patch.ops.iter().any(|op| {
            matches!(
                op,
                PatchOp::Fog {
                    layer: mysteries_map::FogLayer::Explored,
                    ..
                }
            )
        });
        let events = raw
            .into_iter()
            .map(|(kind, vis)| Event {
                kind,
                turn,
                seq: env.seq,
                vis,
            })
            .collect();
        Ok(Outcome {
            events,
            patch,
            revealed,
            hash: 0,
        })
    }
}

impl Simulation for GameState {
    fn apply(&mut self, env: &CommandEnvelope) -> Result<Outcome, Reject> {
        self.apply_envelope(env)
    }

    fn view(&self, _seat: SeatId) -> SeatView {
        SeatView
    }

    fn explain(&self, _q: &ExplainQuery, _seat: SeatId) -> Result<Explanation, Reject> {
        Err(Reject::Unsupported)
    }

    fn snapshot(&self) -> GameState {
        self.clone()
    }

    fn hash(&self) -> u64 {
        GameState::hash(self)
    }
}

/// Replay a command log from a fresh state; returns the hash after every command.
pub fn replay(seed: u64, width: u16, height: u16, log: &[Command]) -> Vec<u64> {
    replay_from(GameState::new(seed, width, height), log)
}

/// Replay a command log from the given state; returns the hash after every command.
pub fn replay_from(mut s: GameState, log: &[Command]) -> Vec<u64> {
    log.iter()
        .map(|c| match s.apply(c) {
            Ok(o) => o.hash,
            Err(_) => s.hash(),
        })
        .collect()
}

#[cfg(test)]
mod hook_tests;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::Unit;
    use mysteries_std::ids::UnitId;

    fn sample_log() -> Vec<Command> {
        alloc::vec![
            Command::Spawn { x: 59, y: 0 },
            Command::Move {
                unit: 1,
                dx: 1,
                dy: 0
            },
            Command::Move {
                unit: 1,
                dx: 0,
                dy: -1
            },
            Command::Roll { sides: 10 },
            Command::EndTurn,
            Command::Roll { sides: 512 },
        ]
    }

    #[test]
    fn map_wraps_east_west_but_not_north_south() {
        let mut s = GameState::new(1, 60, 40);
        s.apply(&Command::Spawn { x: 59, y: 0 }).unwrap();
        s.apply(&Command::Move {
            unit: 1,
            dx: 1,
            dy: 0,
        })
        .unwrap();
        assert_eq!(
            s.units.get(&UnitId(1)),
            Some(&Unit {
                x: 0,
                y: 0,
                c: Default::default(),
                owner: None,
                moves_left: 0,
            })
        );
        assert_eq!(
            s.apply(&Command::Move {
                unit: 1,
                dx: 0,
                dy: -1
            })
            .map(|_| ()),
            Err(Reject::OutOfBounds)
        );
    }

    #[test]
    fn rejected_command_changes_nothing() {
        let mut s = GameState::new(1, 60, 40);
        let before = s.hash();
        assert!(s
            .apply(&Command::Move {
                unit: 99,
                dx: 1,
                dy: 0
            })
            .is_err());
        assert_eq!(before, s.hash());
    }

    #[test]
    fn rejected_command_after_writes_changes_nothing() {
        let mut s = GameState::with_hook(1, 60, 40, "fn on_end_turn(c, t) { c * 1.5 }");
        let before = s.hash();
        assert!(s.apply(&Command::EndTurn).is_err());
        assert_eq!(before, s.hash());
    }

    #[test]
    fn apply_patch_inverse_restores_the_previous_hash() {
        let mut s = GameState::new(7, 60, 40);
        let log = sample_log();
        for cmd in &log {
            let before = s.hash();
            let Ok(outcome) = s.apply(cmd) else {
                // A rejected command leaves nothing to invert.
                assert_eq!(s.hash(), before, "rejected {cmd:?} changed the state");
                continue;
            };
            assert_eq!(outcome.hash, s.hash());
            outcome.patch.inverse().apply(&mut s);
            assert_eq!(s.hash(), before, "inverse of {cmd:?}");
            // Re-apply the forward patch to get back to the same state.
            outcome.patch.apply(&mut s);
            assert_eq!(s.hash(), outcome.hash);
        }
    }

    #[test]
    fn end_turn_hook_adjusts_counter() {
        let mut s = GameState::new(1, 60, 40);
        s.apply(&Command::EndTurn).unwrap();
        assert_eq!(s.meta().counter, 2);
        s.apply(&Command::EndTurn).unwrap();
        assert_eq!(s.meta().counter, 9);
    }

    #[test]
    fn float_literal_script_fails_to_compile_and_changes_nothing() {
        let mut s = GameState::with_hook(1, 60, 40, "fn on_end_turn(c, t) { c * 1.5 }");
        let before = s.hash();
        assert_eq!(
            s.apply(&Command::EndTurn).map(|_| ()),
            Err(Reject::Script(ScriptFault::Compile))
        );
        assert_eq!(s.meta().turn, 1);
        assert_eq!(before, s.hash());
    }

    #[test]
    fn runaway_script_is_rejected_deterministically() {
        let mut s = GameState::with_hook(1, 60, 40, "fn on_end_turn(c, t) { loop { } }");
        let before = s.hash();
        let first = s.apply(&Command::EndTurn).map(|_| ());
        assert_eq!(first, Err(Reject::Script(ScriptFault::Limit)));
        assert_eq!(s.apply(&Command::EndTurn).map(|_| ()), first);
        assert_eq!(s.meta().turn, 1);
        assert_eq!(before, s.hash());
    }

    #[test]
    fn script_returning_a_non_integer_is_a_bad_result() {
        let mut s = GameState::with_hook(1, 60, 40, "fn on_end_turn(c, t) { \"x\" }");
        assert_eq!(
            s.apply(&Command::EndTurn).map(|_| ()),
            Err(Reject::Script(ScriptFault::BadResult))
        );
    }

    #[test]
    fn replay_is_deterministic() {
        let a = replay(7, 60, 40, &sample_log());
        let b = replay(7, 60, 40, &sample_log());
        assert_eq!(a, b);
        assert_ne!(a, replay(8, 60, 40, &sample_log()));
    }

    #[test]
    fn outcome_hash_crosses_as_decimal_string() {
        // rmp-serde shrinks small integers, so a bare u64 could arrive as a JS number.
        let o = Outcome {
            events: Vec::new(),
            patch: Patch::default(),
            revealed: false,
            hash: 5,
        };
        assert_eq!(
            serde_json::to_string(&o).unwrap(),
            r#"{"events":[],"patch":{"ops":[]},"revealed":false,"hash":"5"}"#
        );
        let back: Outcome =
            serde_json::from_str(r#"{"events":[],"patch":{"ops":[]},"revealed":false,"hash":"5"}"#)
                .unwrap();
        assert_eq!(back, o);
    }
}

#[cfg(all(test, feature = "ts"))]
mod ts_tests {
    use super::*;
    use ts_rs::TS;

    #[test]
    fn outcome_hash_is_string_and_events_are_tagged() {
        let cfg = ts_rs::Config::default();
        let outcome = <Outcome as TS>::decl(&cfg);
        assert!(outcome.contains("hash: string"), "{outcome}");
        let kind = <EventKind as TS>::decl(&cfg);
        assert!(kind.contains("\"t\""), "{kind}");
    }
}
