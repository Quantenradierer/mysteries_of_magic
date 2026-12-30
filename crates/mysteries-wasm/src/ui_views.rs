//! The views of the magic, spells and armies screens (T-109 to T-110a). Every number is read from
//! the state or from the core rules; the screens only show them. The content they read besides
//! the state (spell costs, unit upkeep) is the map demo's (`mysteries_persist::demo`), as the city
//! panel's is.

use std::collections::BTreeMap;

use mysteries_core::diplomacy;
use mysteries_core::forge::{self, ItemDesign};
use mysteries_core::magic::{extra_mana, gold_per_mana, has_alchemy_wizard_trait, skill_of, split_power};
use mysteries_core::state::{BattleKind, Components, TableKey, TargetRef, Wizard, OWNER};
use mysteries_core::targeting::{Reach, TargetKind, TargetRule};
use mysteries_core::units::Order;
use mysteries_core::{Command, GameState, Reject};
use mysteries_map::{FogLayer, LayerKey, TileRef};
use mysteries_rules::Explanation;
use mysteries_rules_core::combat::{caster_pool, HERO_MANA, MAGIC_RANGED};
use mysteries_rules_core::combat_spell::CombatEffect;
use mysteries_rules_core::overland::{
    evil_omens_applies, reductions_capped, spellbook_with, CastCosts,
};
use mysteries_rules_core::phase::CityContent;
use mysteries_rules_core::research::{
    offered_by_turns, points_with_bonus, research_bonus_pct, research_cost_of, ultimate_cut,
};
use mysteries_rules_core::spells::SpellCatalogue;
use mysteries_session::explain::is_visible;
use mysteries_session::SessionError;
use mysteries_std::ids::{BattleId, ItemId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;
use serde::Serialize;

use crate::game::{city_view_of_scoped, panel_number, wizard_of_seat, CatchmentSquare, EnchantRow};
use crate::unit_card::{card_of, upkeep_of, CardUpkeep, Samples, UnitCard};

/// What the screens read besides the state.
pub struct UiContent {
    pub spells: SpellCatalogue,
    pub costs: CastCosts,
    pub unit_gold: BTreeMap<String, i64>,
    pub unit_food: BTreeMap<String, i64>,
    pub unit_mana: BTreeMap<String, i64>,
    pub building_gold: BTreeMap<String, i64>,
    pub spell_combat_cost: BTreeMap<String, i64>,
    /// The Detect Magic record: with it cast by the viewer, rivals' casting is shown (MAG-16).
    pub detect: String,
    /// The score terms from the content's `ruleConstants`, when it has them (T-829c).
    pub score: Option<mysteries_rules_core::score::ScoreConstants>,
}

impl UiContent {
    pub fn demo() -> UiContent {
        UiContent {
            spells: mysteries_persist::demo::spells(),
            costs: mysteries_persist::demo::cast_costs(),
            unit_gold: mysteries_persist::demo::unit_gold(),
            unit_food: BTreeMap::new(),
            unit_mana: BTreeMap::new(),
            building_gold: BTreeMap::new(),
            spell_combat_cost: BTreeMap::new(),
            detect: mysteries_persist::demo::DETECT_MAGIC.into(),
            score: None,
        }
    }
}

#[cfg(feature = "persist")]
impl UiContent {
    /// What the screens read for a game on the Core content (T-840): the spell catalogue, the
    /// casting costs, each unit record's gold upkeep (its own, else cost over `upkeepGoldDivisor`,
    /// rounded up, as the upkeep phase) and the Detect Magic record. Fails with a short reason.
    pub fn from_content(content: &mysteries_modhost::Content) -> Result<UiContent, String> {
        let spells = mysteries_persist::setup::spell_catalogue(content)
            .map_err(|e| format!("spell catalogue: {e:?}"))?;
        let costs =
            mysteries_persist::setup::casting_costs(content).map_err(|e| format!("{e:?}"))?;
        let values = mysteries_persist::setup::content_rule_constants(content);
        let divisor = values.get("upkeepGoldDivisor").copied().unwrap_or(0);
        let mut unit_gold = BTreeMap::new();
        let mut unit_food = BTreeMap::new();
        let mut unit_mana = BTreeMap::new();
        let mut building_gold = BTreeMap::new();
        let mut spell_combat_cost = BTreeMap::new();
        for entry in content.entries() {
            match &entry.record {
                mysteries_modhost::Record::Unit(u) => {
                    let gold = if u.abilities.iter().any(|a| a == "core:ability/noble") {
                        0
                    } else {
                        mysteries_rules_core::upkeep::unit_gold_from_cost(
                            i64::from(u.cost),
                            u.upkeep_gold.map(i64::from),
                            divisor,
                        )
                    };
                    unit_gold.insert(u.id.clone(), gold);
                    unit_food.insert(u.id.clone(), i64::from(u.upkeep_food));
                    unit_mana.insert(u.id.clone(), i64::from(u.upkeep_mana));
                }
                mysteries_modhost::Record::Building(b) => {
                    building_gold.insert(b.id.clone(), i64::from(b.upkeep));
                }
                mysteries_modhost::Record::Spell(sp) => {
                    if let Some(c) = sp.combat_cost {
                        spell_combat_cost.insert(sp.id.clone(), i64::from(c));
                    }
                }
                _ => {}
            }
        }
        Ok(UiContent {
            spells,
            costs,
            unit_gold,
            unit_food,
            unit_mana,
            building_gold,
            spell_combat_cost,
            detect: mysteries_rules_core::information::DETECT_MAGIC.into(),
            score: mysteries_rules_core::score::score_constants_from_values(&values).ok(),
        })
    }
}

macro_rules! view {
    ($(#[$m:meta])* $name:ident { $($body:tt)* }) => {
        $(#[$m])*
        #[derive(Serialize)]
        #[cfg_attr(feature = "ts", derive(ts_rs::TS), ts(export, export_to = "UiViews.d.ts"))]
        pub struct $name { $($body)* }
    };
}

view!(
    /// The three power shares, per mille, and their locks (ECO-08).
    SplitView {
        pub mana: i32,
        pub research: i32,
        pub skill: i32,
        pub lock_mana: bool,
        pub lock_research: bool,
        pub lock_skill: bool,
    }
);

view!(
    /// A rival wizard the seat has met, with what its Mirror shows (DIP-03, DIP-12).
    RivalView {
        pub id: u32,
        /// 0 none, 1 Wizard Pact, 2 Alliance, 3 war.
        pub treaty: u8,
        /// The rival's diplomacy points toward the seat, and the mood band they fall in (0 to 4).
        pub dp: i32,
        pub mood: u8,
        /// The spell it is casting, while the seat has Detect Magic in effect.
        pub casting: Option<String>,
        pub books: Vec<(String, i32)>,
        pub wizard_traits: Vec<String>,
        #[cfg_attr(feature = "ts", ts(optional))]
        pub banner: Option<u8>,
        pub gold: i32,
        pub mana: i32,
        pub fame: i32,
        pub heroes: Vec<String>,
        pub personality: Option<String>,
        pub objective: Option<i32>,
        /// Spells the rival knows that the seat can learn in an exchange.
        pub exchangeable: Vec<String>,
        /// Spells the seat knows that the rival can learn as tribute or in an exchange.
        pub receivable: Vec<String>,
        pub defeated: bool,
        pub banished: bool,
    }
);

view!(
    /// Mana upkeep breakdown by category (enchantments on units, cities, global, plus summoned units).
    ManaUpkeepBreakdown {
        pub unit: i32,
        pub city: i32,
        pub global: i32,
        pub summons: i32,
        pub total: i32,
    }
);

view!(
    /// One unit enchantment on the Magic screen, naming both the enchantment ID and unit ID.
    UnitEnchantRow {
        pub id: u32,
        pub unit: u32,
        pub record: String,
        pub upkeep: i32,
        pub cancel: bool,
    }
);

view!(
    /// The Magic screen (T-109): the seat's power, shares, alchemy, rivals and enchantments.
    MagicView {
        pub wizard: u32,
        pub gold: i32,
        pub mana: i32,
        pub fame: i32,
        pub skill: i32,
        pub skill_points: i32,
        /// Power a turn, and the mana, research and skill it makes at the current shares.
        pub power: i32,
        pub shares: Vec<i32>,
        pub split: SplitView,
        /// Gold per mana of Alchemy, when the ruleset has it.
        pub alchemy: Option<i32>,
        pub books: Vec<(String, i32)>,
        pub wizard_traits: Vec<String>,
        #[cfg_attr(feature = "ts", ts(optional))]
        pub banner: Option<u8>,
        pub casting: Option<String>,
        pub researching: Option<String>,
        pub detect: bool,
        pub banished: bool,
        pub defeated: bool,
        pub enchantments: Vec<EnchantRow>,
        /// Active unit enchantments cast by this seat (each includes `id` for cancel_enchantment and `unit`).
        #[cfg_attr(feature = "ts", ts(optional))]
        pub unit_enchantments: Option<Vec<UnitEnchantRow>>,
        /// Total mana upkeep per turn across all active unit, city, and global enchantments.
        #[cfg_attr(feature = "ts", ts(optional))]
        pub mana_upkeep: Option<i32>,
        /// Breakdown of mana upkeep across unit, city, and global enchantments plus summoned units.
        #[cfg_attr(feature = "ts", ts(optional))]
        pub upkeep_breakdown: Option<ManaUpkeepBreakdown>,
        pub rivals: Vec<RivalView>,
    }
);

view!(
    /// One spell of the spellbook (T-109a, MAG-08). `cost` is `None` for a spell with no overland cast.
    SpellRow {
        pub id: String,
        pub realm: String,
        pub rarity: u8,
        pub category: String,
        pub cost: Option<i32>,
        pub turns: Option<i32>,
        pub combat_cost: Option<i32>,
        /// Whether casting this spell requires selecting a target.
        pub has_target: bool,
        /// Whether a valid overland target exists (always `true` when no overland target is required).
        #[cfg_attr(feature = "ts", ts(optional))]
        pub target_available: Option<bool>,
    }
);

view!(
    /// One spell offered for research, with the points it costs and the turns it would take.
    ResearchRow {
        pub id: String,
        pub realm: String,
        pub rarity: u8,
        pub category: String,
        pub cost: i32,
        pub turns: Option<i32>,
        pub overland_cost: Option<i32>,
        pub combat_cost: Option<i32>,
    }
);

view!(
    /// An open target prompt of the seat's overland cast (MAG-10): answer it with `Decide`, naming
    /// a target of the rule's kind (`unit`, `city`, `wizard`, `node` or `tile`).
    TargetPrompt {
        pub decision: u32,
        pub spell: String,
        pub rule: String,
        /// Legal target options for this prompt visible to the seat (`tile:p,x,y`, `unit:id`,
        /// `city:id`, `node:id`, `wizard:id`, `enchantment:id`).
        pub valid_targets: Vec<String>,
    }
);

view!(
    /// The research screen and the spellbook (T-109a).
    SpellsView {
        pub target: Option<TargetPrompt>,
        pub turn: u32,
        pub wizard: u32,
        pub mana: i32,
        pub skill: i32,
        pub casting: Option<String>,
        pub cast_spent: i32,
        pub cast_cost: i32,
        pub cast_turns: Option<i32>,
        pub researching: Option<String>,
        pub research_cost: i32,
        pub research_spent: i32,
        pub research_turns: Option<i32>,
        pub research_income: i32,
        pub offered: Vec<ResearchRow>,
        pub known: Vec<SpellRow>,
    }
);

view!(
    /// One unit of the Armies list (UI-02, T-887).
    ArmyUnit {
        pub id: u32,
        pub record: Option<String>,
        pub plane: u8,
        pub x: u16,
        pub y: u16,
        pub city: Option<String>,
        pub hero: bool,
        pub hp: u32,
        pub max_hp: u32,
        pub moves_left: u16,
        pub status: String,
        pub upkeep: i32,
        pub food_upkeep: i32,
        pub mana_upkeep: i32,
        pub xp: i32,
        pub level: u32,
        pub level_label: Option<String>,
        /// The unit's numbers (UX-05).
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "ts", ts(optional))]
        pub card: Option<UnitCard>,
        /// Active enchantments on this unit (each includes `id`, `record`, `upkeep`, `cancel`).
        #[cfg_attr(feature = "ts", ts(optional))]
        pub enchantments: Option<Vec<EnchantRow>>,
    }
);

view!(
    /// One slot of a hero and the item in it.
    SlotRow {
        pub kind: String,
        pub item: Option<u32>,
    }
);

view!(
    /// A hero's detail (HER-04): slots and abilities.
    HeroRow {
        pub id: u32,
        pub record: Option<String>,
        pub xp: i32,
        pub level_label: Option<String>,
        pub slots: Vec<SlotRow>,
        pub abilities: Vec<String>,
    }
);

view!(
    /// An item of the wizard, in the vault (`holder` none) or held. `anvil` is the mana the anvil pays.
    ItemRow {
        pub id: u32,
        pub record: String,
        pub powers: Vec<String>,
        pub value: i32,
        pub kind: Option<String>,
        pub holder: Option<u32>,
        pub anvil: i32,
        pub icon: u32,
        /// The name the forger gave the item, if any.
        pub name: Option<String>,
        pub spell: Option<String>,
        pub charges: u32,
        pub bonuses: BTreeMap<String, i32>,
    }
);

view!(
    /// An item that arrived at a full vault: the seat answers with `Decide` and one of `options`
    /// (`discard`, `equip:<hero>` or `drop:<item>`).
    OverflowPrompt {
        pub decision: u32,
        pub record: String,
        pub powers: Vec<String>,
        pub options: Vec<String>,
        pub icon: u32,
        pub name: Option<String>,
        pub spell: Option<String>,
        pub charges: u32,
    }
);

view!(
    /// The Armies, hero and vault screens (T-110).
    ArmiesView {
        pub overflow: Option<OverflowPrompt>,
        pub units: Vec<ArmyUnit>,
        pub upkeep: i32,
        pub heroes: Vec<HeroRow>,
        pub items: Vec<ItemRow>,
        pub vault_cap: i32,
        /// The vault items waiting for a free slot or a place (a full-vault decision), when open.
        pub hero_limit: i32,
    }
);

view!(
    /// An item type of the designer (ITM-03).
    DesignType {
        pub id: String,
        pub base: i32,
        pub bonus_cost: i32,
        /// Percentage of a numeric power's cost on this type (jewelry pays double).
        pub numeric_cost_pct: i32,
        pub kind: Option<String>,
    }
);

view!(
    /// An item power of the designer: the powers the core offers this wizard.
    DesignPower {
        pub id: String,
        pub cost: i32,
        /// Item type IDs this power may be forged onto (omitted on spell charges).
        #[cfg_attr(feature = "ts", ts(optional))]
        #[serde(skip_serializing_if = "Option::is_none")]
        pub allowed_on: Option<Vec<String>>,
        /// Numeric powers of one group are tiers of one stat: an item takes only one.
        #[cfg_attr(feature = "ts", ts(optional))]
        #[serde(skip_serializing_if = "Option::is_none")]
        pub group: Option<String>,
    }
);

view!(
    /// The item designer's choices (T-110a).
    DesignerView {
        /// Whether the wizard knows a forge spell.
        pub open: bool,
        pub mana: i32,
        pub types: Vec<DesignType>,
        pub powers: Vec<DesignPower>,
        pub max_powers: Option<i32>,
        /// The spells an item may hold, with the mana per charge (ITM-06), the wizard knows.
        pub spells: Vec<DesignPower>,
        pub max_charges: Option<u32>,
        /// How many icons the picker offers.
        pub icons: Option<u32>,
        pub name_max: u32,
        /// Whether a designed item is being cast; it arrives when the cast completes (ITM-03).
        pub casting: bool,
    }
);

view!(
    /// The core's price for one design, line by line, or why it refuses (T-110a).
    QuoteView {
        pub ok: bool,
        pub base: i32,
        pub bonus: i32,
        pub powers: Vec<(String, i32)>,
        pub reduction_pct: i32,
        pub value: i32,
        pub paid: i32,
        pub spell: i32,
        pub error: Option<SessionError>,
    }
);

view!(
    /// An item a merchant offers, with everything it does (UX-13).
    OfferItem {
        pub record: String,
        pub name: Option<String>,
        /// The equipment slot it fits.
        pub kind: Option<String>,
        pub powers: Vec<String>,
        pub bonuses: BTreeMap<String, i32>,
        pub spell: Option<String>,
        pub charges: i32,
    }
);

view!(
    /// What an offer brings and costs (UX-13): units with their numbers, or an item.
    OfferView {
        pub unit: Option<UnitCard>,
        pub count: i32,
        /// Abilities a hero draws on arrival, not known before it is hired.
        pub random_abilities: u32,
        pub item: Option<OfferItem>,
        pub price: i32,
        /// Upkeep each turn of everything offered.
        pub upkeep: Option<CardUpkeep>,
        /// The gold the seat has now.
        pub treasury: i32,
    }
);

view!(
    /// An open decision of the seat (T-111). `parts` are the decision's components as text, a list
    /// flattened to its items; the dialogs of each kind read the keys they know. `turn` is the
    /// current turn, so a dialog can count down to `deadline`.
    DecisionRow {
        /// What a merchant, mercenaries or a hero offer (UX-13); absent for other kinds.
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "ts", ts(optional))]
        pub offer: Option<OfferView>,
        pub id: u32,
        pub kind: String,
        pub options: Vec<String>,
        pub default: String,
        pub deadline: u32,
        pub turn: u32,
        pub parts: Vec<(String, Vec<String>)>,
    }
);

view!(
    /// What the Surveyor shows of one tile (T-112, WLD-05): its terrain and special codes, and
    /// whether a city may stand there with the largest size it would reach. `blocker` is the
    /// core's reason when none may. Nothing of a tile the seat has not explored.
    TileInfoView {
        pub plane: u8,
        pub x: u16,
        pub y: u16,
        pub explored: bool,
        pub terrain: u32,
        pub special: u32,
        pub road: bool,
        pub enchanted_road: bool,
        pub corrupted: bool,
        pub river: bool,
        pub can_found: bool,
        pub max_size: Option<i32>,
        pub blocker: Option<SessionError>,
        /// The land a city here would work, and the production and gold percent it adds. Empty and 0 where none may
        /// stand. A square the seat has not explored is excluded and counts for nothing.
        pub land: Vec<CatchmentSquare>,
        pub production_pct: i32,
        pub gold_pct: i32,
    }
);

view!(
    /// One wizard's power per turn, from the history phase (WIN-07, T-260a).
    WizardSeries {
        pub wizard: u32,
        pub mine: bool,
        pub points: Vec<(u32, i32)>,
    }
);

view!(
    /// The Historian: every wizard's recorded power, oldest turn first.
    HistoryView {
        pub turn: u32,
        pub series: Vec<WizardSeries>,
    }
);

view!(
    /// One wizard's bars for the Astrologer: army strength (the sum of its units' combat
    /// ratings), magic power and the research points a turn brings.
    AstroRow {
        pub wizard: u32,
        pub mine: bool,
        pub army: i32,
        pub power: i32,
        pub research: i32,
    }
);

view!(
    /// One city's line of the Tax Collector.
    TaxCity {
        pub id: u32,
        /// The city's name (T-844).
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "ts", ts(optional))]
        pub name: Option<String>,
        pub gold: i32,
        pub food: i32,
        pub production: i32,
    }
);

view!(
    /// What one tax rate would bring (B-16): the gold of all cities per turn and their rebels.
    TaxPreview {
        pub rate: i32,
        pub gold: i32,
        pub rebels: i32,
    }
);

view!(
    /// The Tax Collector and Grand Vizier (T-112a): the tax rate with the steps the ruleset
    /// allows, each city's gold and food, and the automatic production switch.
    TaxView {
        pub wizard: u32,
        /// The tax rate and the steps `WizardSetTax` accepts, in half gold.
        pub rate: i32,
        pub steps: Vec<i32>,
        /// Each step's gold and rebels, from the cities' own rules.
        pub previews: Vec<TaxPreview>,
        pub cities: Vec<TaxCity>,
        pub gold: i32,
        /// Gold per turn from Noble heroes (`hero_noble_gold`, ECO-15).
        pub noble_gold: i32,
        pub food: i32,
        /// Gold per turn: `unit_upkeep` (after fame) and `building_upkeep` together (B-16).
        pub upkeep: i32,
        pub unit_upkeep: i32,
        pub building_upkeep: i32,
        pub auto_production: bool,
    }
);

view!(
    /// One reward of a cleared site's treasure (UI-11): `kind` is gold, mana, item, prisoner,
    /// spell, book or wizard_trait; `amount` is its number (gold, mana, item worth, spell rarity,
    /// books, wizard_trait picks).
    TreasureRow {
        pub kind: String,
        pub amount: i32,
    }
);

view!(
    /// One equipped item's charged spell available to a hero in battle (ITM-06).
    BattleItemCharge {
        pub item: u32,
        pub spell: String,
        pub charges_left: u32,
        pub charges_total: u32,
    }
);

view!(
    /// One combatant's extra battle UI info (T-113, T-113a): ranged shots, strength and hero pool.
    BattleUnitInfo {
        pub unit: u32,
        pub record: Option<String>,
        pub ammo: u8,
        pub ranged: u8,
        pub magic_ranged: bool,
        pub hero: bool,
        pub hero_mana: i32,
        /// The unit's numbers as this battle uses them (UX-05).
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "ts", ts(optional))]
        pub card: Option<UnitCard>,
        /// Equipped items with per-battle spell charges held by this hero (ITM-06).
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        pub item_charges: Vec<BattleItemCharge>,
    }
);

view!(
    /// One combat spell castable in the current battle (T-113a, CMB-15).
    BattleSpellRow {
        pub id: String,
        pub base_cost: i32,
        pub cost: i32,
        pub needs_target: bool,
        pub target_friendly: bool,
        pub affordable: bool,
        /// The spell's realm record ID (empty when the ruleset names none), for its icon and label.
        pub realm: String,
    }
);

view!(
    /// Extra battle screen state read from the core (T-113, T-113a): city structures, Auto flags,
    /// unit ranged/caster details and castable combat spells with distance-modified costs.
    BattleInfoView {
        pub battle: u32,
        pub is_city: bool,
        pub city_block: Option<[u8; 3]>,
        pub city_buildings: Vec<String>,
        pub auto: [bool; 2],
        pub wizard_cast_used: [bool; 2],
        pub wizard_mana: [i32; 2],
        /// Each side's wizard casting skill (`magic::skill_of`), 0 for a side with no wizard.
        pub wizard_skill: [i32; 2],
        /// Each side's wizard ID (`None` for site guardians), defender `[0]`, attacker `[1]`.
        pub wizards: [Option<u32>; 2],
        pub combatants: Vec<BattleUnitInfo>,
        pub spells: Vec<BattleSpellRow>,
        /// Enchantments in force on the battle: on its city, on the units fighting, or on the
        /// battle tile (T-829c). `side` is 0 defender, 1 attacker, 2 for the place itself.
        pub enchantments: Vec<BattleEnchantRow>,
        /// Cells of the field that hold a wall (zero on open ground).
        pub wall_cells: u32,
        /// The battlefield size, `[width, height]`.
        pub field_size: [u8; 2],
        /// The node type record on the battle square (`None` off a node), T-858.
        pub node_type: Option<String>,
        /// The node's realm ordinal from the ruleset, the node aura's realm (T-858).
        pub node_realm: Option<i64>,
        /// The terrain code of the battle square, which sets the field's look and modifiers.
        pub terrain: u8,
    }
);

view!(
    /// The final score broken into its terms (WIN-05, T-829c). Every figure is the term's points.
    ScoreBreakdownView {
        pub wizard: u32,
        pub spells_known: i32,
        pub spells_points: i32,
        pub population: i32,
        pub population_points: i32,
        pub wizards_defeated: i32,
        pub defeated_points: i32,
        pub fame: i32,
        pub fame_points: i32,
        /// The date bonus: the turn term while the wizard keeps a fortress and no rival cast Mastery.
        pub turn: i32,
        pub turn_points: i32,
        pub mastery_points: i32,
        pub raw: i32,
        pub difficulty: u8,
        pub difficulty_pct: i32,
        pub score: i32,
        pub percent: i32,
    }
);

view!(
    /// One row of the Cities overview ledger (T-829c). Rival cities the seat sees show size only.
    CityLedgerRow {
        pub id: u32,
        /// The city's name (T-844).
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "ts", ts(optional))]
        pub name: Option<String>,
        pub plane: u8,
        pub x: u16,
        pub y: u16,
        pub mine: bool,
        pub owner: Option<u32>,
        pub race: Option<String>,
        pub outpost: bool,
        pub population: i32,
        /// Maximum population the city can reach (`MAX_SIZE`), for own non-outpost cities.
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "ts", ts(optional))]
        pub max_pop: Option<i32>,
        pub food: i32,
        pub production: i32,
        pub gold: i32,
        pub build: Option<String>,
        pub turns: Option<i32>,
        /// The build never ends (Housing, Trade Goods).
        #[cfg_attr(feature = "ts", ts(optional, as = "Option<bool>"))]
        pub ongoing: bool,
        /// How many builds wait behind it.
        #[cfg_attr(feature = "ts", ts(optional, as = "Option<u32>"))]
        pub queued: u32,
        /// Units on the city's tile, and how many fit.
        #[cfg_attr(feature = "ts", ts(optional, as = "Option<u32>"))]
        pub garrison: u32,
        #[cfg_attr(feature = "ts", ts(optional, as = "Option<i32>"))]
        pub garrison_limit: i32,
        #[cfg_attr(feature = "ts", ts(optional, as = "Option<i32>"))]
        pub rebels: i32,
        #[cfg_attr(feature = "ts", ts(optional, as = "Option<Vec<EnchantRow>>"))]
        #[serde(default)]
        pub enchantments: Vec<EnchantRow>,
    }
);

view!(
    /// The Cities overview: every city the seat sees, in ID order (T-829c).
    CitiesOverviewView {
        pub cities: Vec<CityLedgerRow>,
    }
);

view!(
    /// One enchantment shown in the Combat Info panel (T-829c).
    BattleEnchantRow {
        pub id: u32,
        pub record: String,
        pub caster: u32,
        pub side: u8,
    }
);

view!(
    /// Hit-chance preview for a ranged shot from `attacker` to `target`, explained by the rules (T-113).
    RangedPreviewView {
        pub attacker: u32,
        pub target: u32,
        pub distance: u8,
        pub strength: u8,
        pub hit_chance: i32,
        pub explanation: Explanation,
    }
);

/// The mood band of a diplomacy score: 0 hostile to 4 friendly.
fn mood_of(dp: i64) -> u8 {
    match dp {
        i64::MIN..=-50 => 0,
        -49..=-11 => 1,
        -10..=10 => 2,
        11..=49 => 3,
        _ => 4,
    }
}

fn books_of(w: &Wizard) -> Vec<(String, i32)> {
    w.realm_books
        .iter()
        .filter(|(_, n)| **n > 0)
        .map(|(r, n)| (r.clone(), panel_number(*n)))
        .collect()
}

/// The wizard_traits a wizard holds: its options set on, which name a wizard_trait record.
fn wizard_traits_of(w: &Wizard) -> Vec<String> {
    w.options
        .iter()
        .filter(|(k, v)| {
            k.contains("wizardTrait") && matches!(v, mysteries_core::options::OptionValue::Bool(true))
        })
        .map(|(k, _)| k.clone())
        .collect()
}

fn banner_of(w: &Wizard) -> Option<u8> {
    match w.options.get(mysteries_core::options::WIZARD_BANNER) {
        Some(mysteries_core::options::OptionValue::Int(n)) => u8::try_from(*n).ok(),
        _ => None,
    }
}

fn hero_key() -> &'static str {
    mysteries_rules_core::combat::HERO
}

pub(crate) fn unit_record(s: &GameState, unit: &mysteries_core::state::Unit) -> Option<String> {
    let key = s.ruleset().unit_type_key.as_str();
    match unit.c.get(key) {
        Some(Value::Text(t)) if !key.is_empty() => Some(t.clone()),
        _ => None,
    }
}

pub(crate) fn xp_of(unit: &mysteries_core::state::Unit) -> i32 {
    match unit.c.get(mysteries_rules_core::combat::EXPERIENCE) {
        Some(Value::Int(n)) => panel_number(*n),
        _ => 0,
    }
}

pub(crate) fn unit_level(s: &GameState, unit: UnitId) -> (u32, Option<String>) {
    let Some(levels) = s.battle_rules().levels() else {
        return (0, None);
    };
    let level = mysteries_rules_core::experience::combat_level(levels, s, unit);
    (
        u32::try_from(level).unwrap_or(0),
        mysteries_rules_core::combat::level_label(level).map(String::from),
    )
}

/// The research points a turn brings at the wizard's current share, plus city buildings and heroes.
fn research_income(s: &GameState, id: WizardId, w: &Wizard, city: &CityContent) -> i64 {
    let power = mysteries_rules_core::magic::wizard_power(s, id, w, city);
    let power_share = split_power(power, &w.split).research;
    let buildings = mysteries_rules_core::magic::building_research(s, id, city);
    let hero = mysteries_rules_core::abilities::hero_research(s, id);
    mysteries_rules_core::magic::research_total(power_share, buildings, hero)
        .unwrap_or(power_share + buildings + hero)
}

pub fn magic_view(
    s: &GameState,
    seat: SeatId,
    ui: &UiContent,
    city: &CityContent,
) -> Option<MagicView> {
    let id = wizard_of_seat(s, seat)?;
    let w = s.wizards.get(&id)?;
    let power = mysteries_rules_core::magic::wizard_power(s, id, w, city);
    let shares = split_power(power, &w.split);
    // Detect Magic is the screen content's record or the ruleset's (T-360, the session views' record).
    let detect = mysteries_rules_core::information::global_cast_by(s, id, &ui.detect)
        || (!s.ruleset().detect_magic_record.is_empty()
            && mysteries_rules_core::information::global_cast_by(
                s,
                id,
                &s.ruleset().detect_magic_record,
            ));
    let mut rivals = Vec::new();
    for (rid, r) in s.wizards.iter() {
        if *rid == id || !diplomacy::in_contact(s, id, *rid) {
            continue;
        }
        let dp = r
            .relations
            .get(&id)
            .or_else(|| w.relations.get(rid))
            .map_or(0, |rel| rel.dp);
        let receivable_hook = &s.phase_rules().diplo_hooks().spell_receivable;
        let exchangeable = r
            .known
            .iter()
            .filter(|sp| !w.known.contains(sp.as_str()))
            .filter(|sp| {
                receivable_hook
                    .as_ref()
                    .is_none_or(|f| f(s, id, sp.as_str()))
            })
            .cloned()
            .collect();
        let receivable = w
            .known
            .iter()
            .filter(|sp| !r.known.contains(sp.as_str()))
            .filter(|sp| {
                receivable_hook
                    .as_ref()
                    .is_none_or(|f| f(s, *rid, sp.as_str()))
            })
            .cloned()
            .collect();
        rivals.push(RivalView {
            id: rid.0,
            treaty: diplomacy::status(s, id, *rid),
            dp: panel_number(dp),
            mood: mood_of(dp),
            casting: if detect { r.casting.clone() } else { None },
            books: books_of(r),
            wizard_traits: wizard_traits_of(r),
            banner: banner_of(r),
            gold: if detect { panel_number(r.gold) } else { 0 },
            mana: if detect { panel_number(r.mana) } else { 0 },
            fame: panel_number(r.fame + mysteries_rules_core::offers::enchant_fame(s, *rid)),
            heroes: s
                .units
                .iter()
                .filter(|(uid, u)| {
                    u.owner == Some(*rid)
                        && u.c.contains_key(hero_key())
                        && is_visible(s, seat, TableKey::Units, *uid)
                })
                .filter_map(|(_, u)| unit_record(s, u))
                .collect(),
            personality: r.personality.clone(),
            objective: match r.options.get(mysteries_core::options::AI_OBJECTIVE) {
                Some(mysteries_core::options::OptionValue::Int(n)) => Some(panel_number(*n)),
                _ => None,
            },
            exchangeable,
            receivable,
            defeated: mysteries_core::outcome::is_defeated(s, *rid),
            banished: mysteries_core::conquest::is_banished(s, *rid),
        });
    }
    let mut unit_ench_upkeep = 0i64;
    let mut city_ench_upkeep = 0i64;
    let mut global_ench_upkeep = 0i64;
    let mut enchantments = Vec::new();
    let mut unit_enchantments = Vec::new();
    for (eid, e) in s.enchantments.iter().filter(|(_, e)| e.caster == id) {
        match e.target {
            TargetRef::Unit(uid) => {
                unit_ench_upkeep = unit_ench_upkeep.saturating_add(e.upkeep);
                unit_enchantments.push(UnitEnchantRow {
                    id: eid.0,
                    unit: uid.0,
                    record: e.record.clone(),
                    upkeep: panel_number(e.upkeep),
                    cancel: true,
                });
            }
            TargetRef::City(_) => city_ench_upkeep = city_ench_upkeep.saturating_add(e.upkeep),
            _ => {
                global_ench_upkeep = global_ench_upkeep.saturating_add(e.upkeep);
                enchantments.push(EnchantRow {
                    id: eid.0,
                    record: e.record.clone(),
                    upkeep: panel_number(e.upkeep),
                    cancel: true,
                    parameter: None,
                });
            }
        }
    }
    let summons_upkeep =
        s.units
            .iter()
            .filter(|(_, u)| u.owner == Some(id))
            .fold(0i64, |sum, (_, u)| {
                let mana = unit_record(s, u)
                    .as_ref()
                    .and_then(|r| ui.unit_mana.get(r))
                    .copied()
                    .unwrap_or(0);
                sum.saturating_add(mana)
            });
    let ench_upkeep_total = unit_ench_upkeep
        .saturating_add(city_ench_upkeep)
        .saturating_add(global_ench_upkeep);
    let total_mana_upkeep = ench_upkeep_total.saturating_add(summons_upkeep);
    let upkeep_breakdown = ManaUpkeepBreakdown {
        unit: panel_number(unit_ench_upkeep),
        city: panel_number(city_ench_upkeep),
        global: panel_number(global_ench_upkeep),
        summons: panel_number(summons_upkeep),
        total: panel_number(total_mana_upkeep),
    };
    Some(MagicView {
        wizard: id.0,
        gold: panel_number(w.gold),
        mana: panel_number(w.mana),
        fame: panel_number(w.fame + mysteries_rules_core::offers::enchant_fame(s, id)),
        skill: panel_number(skill_of(w.skill_points)),
        skill_points: panel_number(w.skill_points),
        power: panel_number(power),
        shares: vec![
            panel_number(shares.mana),
            panel_number(shares.research),
            panel_number(shares.skill),
        ],
        split: SplitView {
            mana: panel_number(w.split.mana),
            research: panel_number(w.split.research),
            skill: panel_number(w.split.skill),
            lock_mana: w.split.lock_mana,
            lock_research: w.split.lock_research,
            lock_skill: w.split.lock_skill,
        },
        alchemy: s
            .ruleset()
            .alchemy
            .map(|a| panel_number(gold_per_mana(a, has_alchemy_wizard_trait(&w.options)))),
        books: books_of(w),
        wizard_traits: wizard_traits_of(w),
        banner: banner_of(w),
        casting: w.casting.clone(),
        researching: w.researching.clone(),
        detect,
        banished: mysteries_core::conquest::is_banished(s, id),
        defeated: mysteries_core::outcome::is_defeated(s, id),
        enchantments,
        unit_enchantments: Some(unit_enchantments),
        mana_upkeep: Some(panel_number(total_mana_upkeep)),
        upkeep_breakdown: Some(upkeep_breakdown),
        rivals,
    })
}

fn owner_of(c: &Components) -> Option<WizardId> {
    match c.get(OWNER) {
        Some(Value::Int(n)) => u32::try_from(*n).ok().map(WizardId),
        _ => None,
    }
}

fn reach_ok(owner: Option<WizardId>, caster: WizardId, reach: Reach) -> bool {
    match reach {
        Reach::Any => true,
        Reach::Own => owner == Some(caster),
        Reach::Enemy => owner != Some(caster),
    }
}

fn has_valid_target(s: &GameState, seat: SeatId, caster: WizardId, rule: TargetRule) -> bool {
    match rule.kind {
        TargetKind::Tile => true,
        TargetKind::Unit => s.units.iter().any(|(uid, u)| {
            reach_ok(u.owner, caster, rule.reach) && is_visible(s, seat, TableKey::Units, uid)
        }),
        TargetKind::City => s.cities.iter().any(|(cid, c)| {
            reach_ok(owner_of(&c.c), caster, rule.reach)
                && is_visible(s, seat, TableKey::Cities, cid)
        }),
        TargetKind::Wizard => s.wizards.iter().any(|(&wid, _)| {
            reach_ok(Some(wid), caster, rule.reach)
                && (wid == caster
                    || (diplomacy::in_contact(s, caster, wid)
                        && !mysteries_core::outcome::is_defeated(s, wid)))
        }),
        TargetKind::Node => {
            let nodes = &s.ruleset().nodes;
            s.sites.iter().any(|(sid, site)| {
                matches!(site.c.get(&nodes.kind_key), Some(Value::Text(k)) if *k == nodes.kind)
                    && reach_ok(owner_of(&site.c), caster, rule.reach)
                    && is_visible(s, seat, TableKey::Sites, sid)
            })
        }
        TargetKind::Enchantment => s.enchantments.iter().any(|(_, e)| {
            e.target == TargetRef::World && reach_ok(Some(e.caster), caster, rule.reach)
        }),
    }
}

fn valid_targets_for(
    s: &GameState,
    seat: SeatId,
    caster: WizardId,
    did: mysteries_std::ids::DecisionId,
    spell: &str,
    rule_text: &str,
    decision: &mysteries_core::state::Decision,
) -> Vec<String> {
    let Some(rule) = TargetRule::parse(rule_text) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    match rule.kind {
        TargetKind::Unit => {
            for (uid, _) in s.units.iter() {
                if !is_visible(s, seat, TableKey::Units, uid) {
                    continue;
                }
                let opt = format!("unit:{}", uid.0);
                if mysteries_core::targeting::is_valid_target(s, did, &opt) {
                    out.push(opt);
                }
            }
        }
        TargetKind::City => {
            for (cid, _) in s.cities.iter() {
                if !is_visible(s, seat, TableKey::Cities, cid) {
                    continue;
                }
                let opt = format!("city:{}", cid.0);
                if mysteries_core::targeting::is_valid_target(s, did, &opt) {
                    out.push(opt);
                }
            }
        }
        TargetKind::Node => {
            for (sid, _) in s.sites.iter() {
                if !is_visible(s, seat, TableKey::Sites, sid) {
                    continue;
                }
                let opt = format!("node:{}", sid.0);
                if mysteries_core::targeting::is_valid_target(s, did, &opt) {
                    out.push(opt);
                }
            }
        }
        TargetKind::Tile => {
            let needs_explored = s.phase_rules().spell_target_check(spell).is_some();
            for (plane, plane_info) in s.map.planes.iter().enumerate() {
                let Ok(p) = u8::try_from(plane) else {
                    continue;
                };
                for y in 0..plane_info.height {
                    for x in 0..plane_info.width {
                        let tile = TileRef { plane: p, x, y };
                        if needs_explored && !is_explored(s, seat, tile) {
                            continue;
                        }
                        let opt = format!("tile:{p},{x},{y}");
                        if mysteries_core::targeting::is_valid_target(s, did, &opt) {
                            out.push(opt);
                        }
                    }
                }
            }
        }
        TargetKind::Wizard => {
            for opt in &decision.options {
                if opt.is_empty() {
                    continue;
                }
                let Some(wid) = opt
                    .strip_prefix("wizard:")
                    .and_then(|n| n.parse::<u32>().ok())
                    .map(WizardId)
                else {
                    continue;
                };
                if wid != caster && !diplomacy::in_contact(s, caster, wid) {
                    continue;
                }
                if mysteries_core::targeting::is_valid_target(s, did, opt) {
                    out.push(opt.clone());
                }
            }
        }
        TargetKind::Enchantment => {
            for (eid, _) in s.enchantments.iter() {
                let opt = format!("enchantment:{}", eid.0);
                if mysteries_core::targeting::is_valid_target(s, did, &opt) {
                    out.push(opt);
                }
            }
        }
    }
    out
}

pub fn spells_view(
    s: &GameState,
    seat: SeatId,
    ui: &UiContent,
    city: &CityContent,
) -> Option<SpellsView> {
    let id = wizard_of_seat(s, seat)?;
    let w = s.wizards.get(&id)?;
    let skill = skill_of(w.skill_points);
    let income = research_income(s, id, w, city);
    let mut offered = Vec::new();
    for spell in offered_by_turns(s, &ui.spells, id, income).unwrap_or_default() {
        let Some(spec) = ui.spells.spell(&spell) else {
            continue;
        };
        let Some(base) = spec.research_cost else {
            continue;
        };
        let cost = research_cost_of(w, ultimate_cut(s, id), &spell, base);
        let remaining = (cost - w.research_spent).max(0);
        let points = points_with_bonus(income.max(0), research_bonus_pct(w, spec)).unwrap_or(0);
        offered.push(ResearchRow {
            id: spell.clone(),
            realm: spec.realm.clone(),
            rarity: spec.rarity as u8,
            category: spec.category.clone(),
            cost: panel_number(cost),
            turns: (points > 0).then(|| panel_number((remaining + points - 1) / points)),
            overland_cost: spec.overland_cost.map(panel_number),
            combat_cost: ui.spell_combat_cost.get(&spell).copied().map(panel_number),
        });
    }
    let book = spellbook_with(
        &ui.spells,
        &ui.costs,
        w,
        evil_omens_applies(s, id),
        reductions_capped(s),
    );
    let known = w
        .known
        .iter()
        .filter_map(|spell| {
            let spec = ui.spells.spell(spell)?;
            let entry = book.iter().find(|e| &e.spell == spell);
            let has_target = if spec.overland_cost.is_some() {
                spec.target.is_some()
            } else {
                s.ruleset()
                    .combat_effects
                    .get(spell)
                    .map(|list| {
                        list.iter()
                            .filter_map(|e| CombatEffect::parse(e))
                            .any(|e| e.needs_target())
                    })
                    .unwrap_or_else(|| spec.target.is_some())
            };
            Some(SpellRow {
                id: spell.clone(),
                realm: spec.realm.clone(),
                rarity: spec.rarity as u8,
                category: spec.category.clone(),
                cost: entry.map(|e| panel_number(e.cost)),
                turns: entry.and_then(|e| e.turns).map(panel_number),
                combat_cost: ui.spell_combat_cost.get(spell).copied().map(panel_number),
                has_target,
                target_available: Some(
                    spec.target
                        .is_none_or(|rule| has_valid_target(s, seat, id, rule)),
                ),
            })
        })
        .collect();
    let cast_cost_i64 = w
        .casting
        .as_deref()
        .and_then(|name| {
            let forge = s.ruleset().forge.as_ref();
            if forge.is_some_and(|f| f.grants.contains(name)) {
                if let Some((_, item)) = mysteries_core::forge::pending(s, id) {
                    return Some(i64::from(item.paid));
                }
            }
            book.iter()
                .find(|e| e.spell == name)
                .map(|entry| entry.cost + extra_mana(s, id.0))
                .or_else(|| {
                    let spec = ui.spells.spell(name)?;
                    let base = spec.overland_cost?;
                    let cost = ui.costs.cost_with(
                        w,
                        &spec.realm,
                        base,
                        evil_omens_applies(s, id),
                        false,
                        reductions_capped(s),
                    );
                    Some(cost + extra_mana(s, id.0))
                })
        })
        .unwrap_or(0);
    let cast_turns = if w.casting.is_some() && cast_cost_i64 > 0 {
        // the real loop pays `turn_spend` from the reserve, refilled by the power phase's
        // mana income, so the pool and the income both matter — not just the skill.
        let mut unit_upkeep = 0i64;
        for (_, u) in s.units.iter().filter(|(_, u)| u.owner == Some(id)) {
            unit_upkeep = unit_upkeep.saturating_add(
                unit_record(s, u)
                    .as_ref()
                    .and_then(|r| ui.unit_mana.get(r))
                    .copied()
                    .unwrap_or(0),
            );
        }
        let income = mysteries_rules_core::magic::mana_income(s, id, w, city, unit_upkeep);
        let rem = (cast_cost_i64 - w.cast_spent).max(0);
        mysteries_rules_core::overland::cast_turns_with(rem, w.mana, skill, income)
            .map(panel_number)
    } else {
        None
    };
    let research_cost = w
        .researching
        .as_deref()
        .and_then(|name| Some((name, ui.spells.spell(name)?.research_cost?)))
        .map_or(0, |(name, base)| {
            research_cost_of(w, ultimate_cut(s, id), name, base)
        });
    let research_turns = w
        .researching
        .as_deref()
        .and_then(|name| ui.spells.spell(name))
        .and_then(|spec| {
            let rem = (research_cost - w.research_spent).max(0);
            let pts = points_with_bonus(income.max(0), research_bonus_pct(w, spec)).unwrap_or(0);
            (pts > 0).then(|| panel_number((rem + pts - 1) / pts))
        });
    let text = |d: &mysteries_core::state::Decision, key: &str| match d.c.get(key) {
        Some(Value::Text(t)) => t.clone(),
        _ => String::new(),
    };
    let target = s
        .decisions
        .iter()
        .find(|(_, d)| d.seat == seat && d.kind == mysteries_core::targeting::SPELL_TARGET_KIND)
        .map(|(did, d)| {
            let spell = text(d, mysteries_core::targeting::SPELL_KEY);
            let rule = text(d, mysteries_core::targeting::RULE_KEY);
            let valid_targets = valid_targets_for(s, seat, id, *did, &spell, &rule, d);
            TargetPrompt {
                decision: did.0,
                spell,
                rule,
                valid_targets,
            }
        });
    Some(SpellsView {
        target,
        turn: s.meta().turn,
        wizard: id.0,
        mana: panel_number(w.mana),
        skill: panel_number(skill),
        casting: w.casting.clone(),
        cast_spent: panel_number(w.cast_spent),
        cast_cost: panel_number(cast_cost_i64),
        cast_turns,
        researching: w.researching.clone(),
        research_cost: panel_number(research_cost),
        research_spent: panel_number(w.research_spent),
        research_turns,
        research_income: panel_number(income),
        offered,
        known,
    })
}

pub fn armies_view(s: &GameState, seat: SeatId, ui: &UiContent) -> Option<ArmiesView> {
    let id = wizard_of_seat(s, seat)?;
    let rules = s.ruleset().items.as_ref();
    let mut units = Vec::new();
    let mut heroes = Vec::new();
    let mut upkeep = 0i64;
    for (uid, u) in s.units.iter().filter(|(_, u)| u.owner == Some(id)) {
        let record = unit_record(s, u);
        let cost = upkeep_of(s, *uid, u, ui);
        upkeep += i64::from(cost.gold);
        let tile = mysteries_core::units::tile_of(u);
        let city = s.cities.iter().find_map(|(cid, _)| {
            (mysteries_core::cities::city_tile(s, cid.0) == Some(tile))
                .then(|| mysteries_core::cities::city_name(s, cid.0))
                .flatten()
                .filter(|name| !name.is_empty())
        });
        let card = card_of(s, *uid, true, Some(ui));
        let (hp, max_hp) = card.as_ref().map_or((0, 0), |c| (c.hp, c.max_hp));
        let status = match mysteries_core::units::turn_order(s, *uid)
            .or_else(|| mysteries_core::units::standing_order(s, *uid))
        {
            Some(Order::Done) => "done",
            Some(Order::Wait) => "wait",
            Some(Order::Sentry) => "sentry",
            Some(Order::Patrol) => "patrol",
            Some(Order::Explore) => "explore",
            Some(Order::GoTo { .. }) => "goto",
            Some(Order::BuildRoad) => "build_road",
            Some(Order::AutoRoad) => "auto_road",
            Some(Order::Purify) => "purify",
            // `Clear` is never stored.
            None | Some(Order::Clear) if u.moves_left > 0 => "idle",
            None | Some(Order::Clear) => "spent",
        };
        let hero = u.c.contains_key(hero_key());
        let (level, level_label) = unit_level(s, *uid);
        let enchantments = crate::game::enchantments_on(s, seat, TargetRef::Unit(*uid), true);
        units.push(ArmyUnit {
            id: uid.0,
            record: record.clone(),
            plane: tile.plane,
            x: u.x,
            y: u.y,
            city,
            hero,
            hp,
            max_hp,
            moves_left: u.moves_left,
            status: status.to_string(),
            upkeep: cost.gold,
            food_upkeep: cost.food,
            mana_upkeep: cost.mana,
            xp: xp_of(u),
            level,
            level_label: level_label.clone(),
            card,
            enchantments: Some(enchantments),
        });
        if hero {
            let kinds = record
                .as_ref()
                .and_then(|r| rules.and_then(|i| i.hero_slots.get(r)))
                .cloned()
                .unwrap_or_default();
            let mut held: Vec<(&ItemId, &mysteries_core::state::Item)> = s
                .items
                .iter()
                .filter(|(_, it)| it.holder == Some(*uid))
                .collect();
            let slots = kinds
                .into_iter()
                .map(|kind| {
                    let at = held.iter().position(|(_, it)| {
                        rules.and_then(|i| i.slot_of.get(&it.record)) == Some(&kind)
                    });
                    SlotRow {
                        item: at.map(|i| held.remove(i).0 .0),
                        kind,
                    }
                })
                .collect();
            heroes.push(HeroRow {
                id: uid.0,
                record,
                xp: xp_of(u),
                level_label,
                slots,
                abilities: mysteries_rules_core::experience::unit_abilities(s, *uid),
            });
        }
    }
    let anvil_pct = rules.map_or(0, |i| i64::from(i.anvil_pct));
    let items = s
        .items
        .iter()
        .filter(|(_, it)| it.owner == Some(id))
        .map(|(iid, it)| {
            let spent = it
                .holder
                .and_then(|h| s.units.get(&h))
                .and_then(
                    |u| match u.c.get(mysteries_rules_core::combat::CHARGES_USED) {
                        Some(Value::Map(m)) => match m.get(&format!("{}", iid.0)) {
                            Some(Value::Int(n)) => u32::try_from(*n).ok(),
                            _ => None,
                        },
                        _ => None,
                    },
                )
                .unwrap_or(0);
            ItemRow {
                id: iid.0,
                record: it.record.clone(),
                powers: it.powers.clone(),
                value: panel_number(i64::from(it.value)),
                kind: rules.and_then(|i| i.slot_of.get(&it.record)).cloned(),
                holder: it.holder.map(|h| h.0),
                anvil: panel_number(i64::from(it.value) * anvil_pct / 100),
                icon: it.icon,
                name: it.name.clone(),
                spell: it.spell.clone(),
                charges: it.charges.saturating_sub(spent),
                bonuses: it
                    .bonuses
                    .iter()
                    .map(|(k, v)| (k.clone(), panel_number(*v)))
                    .collect(),
            }
        })
        .collect();
    let overflow = s
        .decisions
        .iter()
        .find(|(_, d)| d.seat == seat && d.kind == mysteries_core::items::VAULT_KIND)
        .map(|(did, d)| OverflowPrompt {
            decision: did.0,
            record: match d.c.get(mysteries_core::items::RECORD_KEY) {
                Some(Value::Text(t)) => t.clone(),
                _ => String::new(),
            },
            powers: match d.c.get(mysteries_core::items::POWERS_KEY) {
                Some(Value::List(l)) => l
                    .iter()
                    .filter_map(|v| match v {
                        Value::Text(t) => Some(t.clone()),
                        _ => None,
                    })
                    .collect(),
                _ => Vec::new(),
            },
            options: d.options.clone(),
            icon: match d.c.get(mysteries_core::items::ICON_KEY) {
                Some(Value::Int(n)) => u32::try_from(*n).unwrap_or(0),
                _ => 0,
            },
            name: match d.c.get(mysteries_core::items::NAME_KEY) {
                Some(Value::Text(t)) => Some(t.clone()),
                _ => None,
            },
            spell: match d.c.get(mysteries_core::items::SPELL_KEY) {
                Some(Value::Text(t)) => Some(t.clone()),
                _ => None,
            },
            charges: match d.c.get(mysteries_core::items::CHARGES_KEY) {
                Some(Value::Int(n)) => u32::try_from(*n).unwrap_or(0),
                _ => 0,
            },
        });
    let fame = s.wizards.get(&id).map_or(0, |w| {
        (w.fame + mysteries_rules_core::offers::enchant_fame(s, id)).max(0)
    });
    let upkeep = upkeep.saturating_sub(fame).max(0);
    Some(ArmiesView {
        overflow,
        units,
        upkeep: panel_number(upkeep),
        heroes,
        items,
        vault_cap: rules.map_or(0, |i| panel_number(i64::from(i.vault_cap))),
        hero_limit: panel_number(i64::from(s.ruleset().max_heroes)),
    })
}

pub fn designer_view(s: &GameState, seat: SeatId) -> Option<DesignerView> {
    let id = wizard_of_seat(s, seat)?;
    let w = s.wizards.get(&id)?;
    let rules = s.ruleset().forge.as_ref()?;
    let open = w.known.iter().any(|k| rules.grants.contains(k));
    let slots = s.ruleset().items.as_ref();
    let offered = forge::offered_powers(s, seat);
    Some(DesignerView {
        open,
        casting: forge::pending(s, id).is_some(),
        mana: panel_number(w.mana),
        types: rules
            .types
            .iter()
            .map(|(tid, t)| DesignType {
                id: tid.clone(),
                base: panel_number(t.base_cost),
                bonus_cost: panel_number(t.bonus_cost),
                numeric_cost_pct: panel_number(
                    rules.numeric_cost_pct.get(tid).copied().unwrap_or(100),
                ),
                kind: slots.and_then(|i| i.slot_of.get(tid)).cloned(),
            })
            .collect(),
        powers: offered
            .into_iter()
            .filter_map(|pid| {
                let power = rules.powers.get(&pid)?;
                let allowed_on = if power.allowed_on.is_empty() {
                    rules.types.keys().cloned().collect()
                } else {
                    power.allowed_on.clone()
                };
                Some(DesignPower {
                    group: rules.numeric.get(&pid).map(|n| n.group.clone()),
                    id: pid,
                    cost: panel_number(power.cost),
                    allowed_on: Some(allowed_on),
                })
            })
            .collect(),
        max_powers: rules.max_powers.map(|m| panel_number(i64::from(m))),
        spells: rules
            .spells
            .iter()
            .filter(|(sid, _)| w.known.contains(*sid))
            .map(|(sid, c)| DesignPower {
                id: sid.clone(),
                cost: panel_number(*c),
                allowed_on: None,
                group: None,
            })
            .collect(),
        max_charges: rules.max_charges,
        icons: rules.icons,
        name_max: forge::NAME_MAX as u32,
    })
}

pub fn quote_view(s: &GameState, seat: SeatId, design: &ItemDesign) -> QuoteView {
    match forge::price(s, seat, design) {
        Ok(p) => QuoteView {
            ok: true,
            base: panel_number(p.base),
            bonus: panel_number(p.bonus),
            powers: p
                .powers
                .into_iter()
                .map(|(id, c)| (id, panel_number(c)))
                .collect(),
            reduction_pct: panel_number(p.reduction_pct),
            value: panel_number(p.value),
            paid: panel_number(p.paid),
            spell: panel_number(p.spell),
            error: None,
        },
        Err(e) => refused(e),
    }
}

fn refused(e: Reject) -> QuoteView {
    QuoteView {
        ok: false,
        base: 0,
        bonus: 0,
        powers: Vec::new(),
        reduction_pct: 0,
        value: 0,
        paid: 0,
        spell: 0,
        error: Some(SessionError::Core(e)),
    }
}

fn text_parts(v: &Value, out: &mut Vec<String>) {
    match v {
        Value::Text(t) => out.push(t.clone()),
        Value::Int(n) => out.push(n.to_string()),
        Value::Bool(b) => out.push(b.to_string()),
        Value::List(items) => items.iter().for_each(|i| text_parts(i, out)),
        Value::Map(entries) => {
            for (k, val) in entries {
                match val {
                    Value::Int(n) if *n > 0 => out.push(format!("{k}: +{n}")),
                    Value::Int(n) => out.push(format!("{k}: {n}")),
                    Value::Text(t) => out.push(format!("{k}: {t}")),
                    Value::Bool(b) => out.push(format!("{k}: {b}")),
                    other => {
                        let mut sub = Vec::new();
                        text_parts(other, &mut sub);
                        if !sub.is_empty() {
                            out.push(format!("{k}: {}", sub.join(", ")));
                        }
                    }
                }
            }
        }
        Value::Fx(_) => {}
    }
}

/// The seat's open decisions, lowest ID first (T-111). Every component is passed as text.
pub fn decisions_view(s: &GameState, seat: SeatId) -> Vec<DecisionRow> {
    decision_rows(s, seat, None)
}

/// What an offer decision brings, read from its parts and shown with the numbers it will have
/// (UX-13). `None` for any other decision.
fn offer_view(
    s: &GameState,
    d: &mysteries_core::state::Decision,
    ui: Option<&UiContent>,
) -> Option<OfferView> {
    use mysteries_rules_core::offers::{
        self as o, HERO_KIND, MERCENARY_KIND, MERCHANT_KIND, OFFER_PRICE,
    };
    let text = |key: &str| match d.c.get(key) {
        Some(Value::Text(t)) => Some(t.clone()),
        _ => None,
    };
    let int = |key: &str| match d.c.get(key) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    };
    let record = text(o::OFFER_RECORD)?;
    let owner = u32::try_from(int(o::OFFER_WIZARD)).ok().map(WizardId);
    let treasury = owner
        .and_then(|w| s.wizards.get(&w))
        .map_or(0, |w| panel_number(w.gold));
    let mut view = OfferView {
        unit: None,
        count: 1,
        random_abilities: 0,
        item: None,
        price: panel_number(int(OFFER_PRICE)),
        upkeep: None,
        treasury,
    };
    match d.kind.as_str() {
        MERCHANT_KIND => {
            view.item = Some(OfferItem {
                kind: s
                    .ruleset()
                    .items
                    .as_ref()
                    .and_then(|i| i.slot_of.get(&record))
                    .cloned(),
                name: text(o::OFFER_NAME),
                powers: match d.c.get(o::OFFER_POWERS) {
                    Some(Value::List(list)) => list
                        .iter()
                        .filter_map(|v| match v {
                            Value::Text(t) => Some(t.clone()),
                            _ => None,
                        })
                        .collect(),
                    _ => Vec::new(),
                },
                bonuses: match d.c.get(o::OFFER_BONUSES) {
                    Some(Value::Map(map)) => map
                        .iter()
                        .filter_map(|(k, v)| match v {
                            Value::Int(n) => Some((k.clone(), panel_number(*n))),
                            _ => None,
                        })
                        .collect(),
                    _ => BTreeMap::new(),
                },
                spell: text(o::OFFER_SPELL),
                charges: panel_number(int(o::OFFER_CHARGES)),
                record,
            });
        }
        MERCENARY_KIND | HERO_KIND => {
            let hero = d.kind == HERO_KIND;
            let c = if hero {
                view.random_abilities = u32::from(o::hero_def(s, &record).random_picks);
                o::offered_hero(s, &record, int(o::OFFER_LEVEL))
            } else {
                view.count = panel_number(int(o::OFFER_COUNT));
                o::offered_mercenary(&record, int(o::OFFER_XP))
            };
            view.unit = Samples::new(s, ui).card(owner, c);
            view.upkeep = view
                .unit
                .as_ref()
                .and_then(|u| u.upkeep)
                .map(|u| CardUpkeep {
                    gold: u.gold * view.count,
                    food: u.food * view.count,
                    mana: u.mana * view.count,
                });
        }
        _ => return None,
    }
    Some(view)
}

fn decision_rows(s: &GameState, seat: SeatId, ui: Option<&UiContent>) -> Vec<DecisionRow> {
    let turn = s.meta().turn;
    s.decisions
        .iter()
        .filter(|(_, d)| d.seat == seat)
        .map(|(id, d)| DecisionRow {
            offer: offer_view(s, d, ui),
            id: id.0,
            kind: d.kind.clone(),
            options: d.options.clone(),
            default: d.default.clone(),
            deadline: d.deadline,
            turn,
            parts: d
                .c
                .iter()
                .map(|(key, value)| {
                    let mut items = Vec::new();
                    text_parts(value, &mut items);
                    (key.clone(), items)
                })
                .collect(),
        })
        .collect()
}

/// [`decisions_view`] enriched with hero gold upkeep (`core:offer/upkeep`) from `ui` ().
pub fn decisions_view_with_upkeep(s: &GameState, seat: SeatId, ui: &UiContent) -> Vec<DecisionRow> {
    let mut rows = decision_rows(s, seat, Some(ui));
    for row in &mut rows {
        if row.kind != mysteries_rules_core::offers::HERO_KIND {
            continue;
        }
        let upkeep = row
            .parts
            .iter()
            .find(|(k, _)| k == "core:offer/record")
            .and_then(|(_, items)| items.first())
            .and_then(|id| ui.unit_gold.get(id).copied())
            .unwrap_or(0);
        row.parts
            .push(("core:offer/upkeep".into(), vec![upkeep.to_string()]));
    }
    rows
}

/// The Surveyor's reading of a tile (T-112): terrain and special, the core's reason a city may not
/// stand there, and the size one would reach from its catchment.
pub fn tile_info(
    s: &GameState,
    seat: SeatId,
    tile: TileRef,
    city: &CityContent,
) -> Option<TileInfoView> {
    tile_info_scoped(
        s,
        mysteries_session::view::ViewScope::Seat(seat),
        tile,
        city,
    )
}

/// [`tile_info`] under `scope` (`ViewScope::All` reveals unexplored tiles for debug inspection).
pub fn tile_info_scoped(
    s: &GameState,
    scope: mysteries_session::view::ViewScope,
    tile: TileRef,
    city: &CityContent,
) -> Option<TileInfoView> {
    tile_info_scoped_at(s, scope, tile.plane, tile.x, tile.y, city)
}

/// [`tile_info_scoped`] by `(plane, x, y)` coordinates.
pub fn tile_info_scoped_at(
    s: &GameState,
    scope: mysteries_session::view::ViewScope,
    plane: u8,
    x: u16,
    y: u16,
    city: &CityContent,
) -> Option<TileInfoView> {
    let tile = TileRef { plane, x, y };
    let index = s.map.index(tile).ok()?;
    let known = |index: u32| match scope {
        mysteries_session::view::ViewScope::All => true,
        mysteries_session::view::ViewScope::Seat(seat) => u8::try_from(seat.0)
            .is_ok_and(|slot| s.map.fog(FogLayer::Explored, slot, index) == Some(1)),
    };
    let explored = match scope {
        mysteries_session::view::ViewScope::All => true,
        mysteries_session::view::ViewScope::Seat(seat) => is_explored(s, seat, tile),
    };
    let mut view = TileInfoView {
        plane: tile.plane,
        x: tile.x,
        y: tile.y,
        explored,
        terrain: 0,
        special: 0,
        road: false,
        enchanted_road: false,
        corrupted: false,
        river: false,
        can_found: false,
        max_size: None,
        blocker: None,
        land: Vec::new(),
        production_pct: 0,
        gold_pct: 0,
    };
    if !view.explored {
        return Some(view);
    }
    view.terrain = s.map.get(LayerKey::Terrain, index).unwrap_or(0);
    view.special = s.map.get(LayerKey::Special, index).unwrap_or(0);
    let flags = s.map.get(LayerKey::Flags, index).unwrap_or(0);
    view.road = flags & u32::from(mysteries_map::flag::ROAD) != 0;
    view.enchanted_road = flags & u32::from(mysteries_map::flag::ENCHANTED_ROAD) != 0;
    view.corrupted = flags & u32::from(mysteries_map::flag::CORRUPTED) != 0;
    view.river = flags & u32::from(mysteries_map::flag::RIVER) != 0;
    match mysteries_core::cities::founding_blocker(s, tile) {
        Some(reject) => view.blocker = Some(SessionError::Core(reject)),
        None => {
            view.can_found = true;
            let reading =
                mysteries_rules_core::catchment::read_site(s, tile, &city.catchment, &city.land);
            let size = (reading.half_food + reading.special_size).clamp(0, city.city.max_size);
            view.max_size = Some(panel_number(size));
            view.land =
                mysteries_rules_core::catchment::squares_at(s, tile, &city.catchment, known)
                    .into_iter()
                    .map(|q| CatchmentSquare::from_square(q, &city.land, None))
                    .collect();
            let seen = mysteries_rules_core::catchment::read_known_site(
                s,
                tile,
                &city.catchment,
                &city.land,
                known,
            );
            view.production_pct = panel_number(seen.production_pct);
            view.gold_pct = panel_number(seen.gold_pct);
        }
    }
    Some(view)
}

/// Whether `me` may read about `other`: itself, or a wizard it has met (UX-07).
fn knows(s: &GameState, me: WizardId, other: WizardId) -> bool {
    me == other || diplomacy::in_contact(s, me, other)
}

/// The recorded power per turn of the seat's wizard and those it has met (WIN-07). A save without the record gives empty series.
pub fn history_view(s: &GameState, seat: SeatId) -> Option<HistoryView> {
    let me = wizard_of_seat(s, seat)?;
    let prefix = format!(
        "{}{}.",
        mysteries_rules_core::history::HISTORY_PREFIX,
        mysteries_rules_core::history::POWER_FIELD
    );
    let mut series: BTreeMap<u32, Vec<(u32, i32)>> = s
        .wizards
        .iter()
        .filter(|(w, _)| knows(s, me, **w))
        .map(|(w, _)| (w.0, Vec::new()))
        .collect();
    for (key, power) in &s.meta().accumulators {
        let Some(rest) = key.strip_prefix(prefix.as_str()) else {
            continue;
        };
        let Some((wizard, turn)) = rest.split_once('.') else {
            continue;
        };
        let (Ok(wizard), Ok(turn)) = (wizard.parse::<u32>(), turn.parse::<u32>()) else {
            continue;
        };
        if let Some(points) = series.get_mut(&wizard) {
            points.push((turn, panel_number(*power)));
        }
    }
    let series = series
        .into_iter()
        .map(|(wizard, mut points)| {
            points.sort();
            WizardSeries {
                wizard,
                mine: wizard == me.0,
                points,
            }
        })
        .collect();
    Some(HistoryView {
        turn: s.meta().turn,
        series,
    })
}

/// A unit's combat rating for the Astrologer: its figures times hits, melee, ranged and defence.
fn unit_rating(s: &GameState, unit: &mysteries_core::state::Unit) -> i64 {
    let Some(record) = unit_record(s, unit) else {
        return 0;
    };
    s.ruleset().unit_profiles.get(&record).map_or(0, |p| {
        i64::from(p.figures)
            * (i64::from(p.hits) + i64::from(p.melee) + i64::from(p.ranged) + i64::from(p.defence))
    })
}

/// The Astrologer's bars for the seat's wizard and those it has met (UI-08).
pub fn astrologer_view(s: &GameState, seat: SeatId, city: &CityContent) -> Option<Vec<AstroRow>> {
    let me = wizard_of_seat(s, seat)?;
    Some(
        s.wizards
            .iter()
            .filter(|(id, _)| knows(s, me, **id))
            .map(|(id, w)| {
                let power = mysteries_rules_core::magic::wizard_power(s, *id, w, city);
                AstroRow {
                    wizard: id.0,
                    mine: *id == me,
                    army: panel_number(
                        s.units
                            .iter()
                            .map(|(_, u)| u)
                            .filter(|u| u.owner == Some(*id))
                            .map(|u| unit_rating(s, u))
                            .sum(),
                    ),
                    power: panel_number(power),
                    research: panel_number(split_power(power, &w.split).research),
                }
            })
            .collect(),
    )
}

/// What each tax step would bring the wizard's cities, read from a copy of the state with that rate.
fn tax_previews(s: &GameState, id: WizardId, city: &CityContent) -> Vec<TaxPreview> {
    let mut copy = s.clone();
    let steps: Vec<i64> = s.ruleset().tax_steps.iter().copied().collect();
    let mut out = Vec::new();
    for step in steps {
        let set = mysteries_core::tx::transact(&mut copy, |tx| {
            mysteries_core::state::WizardWriter::new(tx, id).set_option(
                mysteries_core::options::TAX_RATE.into(),
                mysteries_core::options::OptionValue::Int(step),
            );
            Ok::<(), mysteries_core::Reject>(())
        });
        if set.is_err() {
            return Vec::new();
        }
        let (mut gold, mut rebels) = (0, 0);
        for (cid, _) in copy.cities.iter() {
            if mysteries_core::cities::owner_of(&copy, cid.0) != Some(id) {
                continue;
            }
            if let Some(n) = mysteries_rules_core::city_view::city_numbers(&copy, *cid, city) {
                gold += n.gold;
                rebels += n.rebels;
            }
        }
        out.push(TaxPreview {
            rate: panel_number(step),
            gold: panel_number(gold),
            rebels: panel_number(rebels),
        });
    }
    out
}

/// The Tax Collector's and Grand Vizier's view of the seat's wizard (UI-08, CTY-14).
pub fn tax_view(
    s: &GameState,
    seat: SeatId,
    city: &CityContent,
    ui: &UiContent,
) -> Option<TaxView> {
    let id = wizard_of_seat(s, seat)?;
    let w = s.wizards.get(&id)?;
    let mut cities = Vec::new();
    for (cid, _) in s.cities.iter() {
        if mysteries_core::cities::owner_of(s, cid.0) != Some(id) {
            continue;
        }
        let Some(n) = mysteries_rules_core::city_view::city_numbers(s, *cid, city) else {
            continue;
        };
        cities.push(TaxCity {
            id: cid.0,
            name: mysteries_core::cities::city_name(s, cid.0),
            gold: panel_number(n.gold),
            food: panel_number(n.food),
            production: panel_number(n.production),
        });
    }
    let unit_upkeep =
        mysteries_rules_core::upkeep::wizard_unit_gold_upkeep(s, id, &ui.unit_gold);
    let building_upkeep =
        mysteries_rules_core::upkeep::wizard_building_gold_upkeep(s, id, &ui.building_gold, &[]);
    let upkeep = unit_upkeep.saturating_add(building_upkeep);
    let noble_gold = mysteries_rules_core::abilities::hero_noble_gold(s, id);
    Some(TaxView {
        wizard: id.0,
        rate: panel_number(
            mysteries_rules_core::economy::tax_rate(s, id, &city.economy).half_gold(),
        ),
        steps: s
            .ruleset()
            .tax_steps
            .iter()
            .map(|n| panel_number(*n))
            .collect(),
        previews: tax_previews(s, id, city),
        gold: cities.iter().map(|c| c.gold).sum(),
        noble_gold: panel_number(noble_gold),
        food: cities.iter().map(|c| c.food).sum(),
        cities,
        upkeep: panel_number(upkeep),
        unit_upkeep: panel_number(unit_upkeep),
        building_upkeep: panel_number(building_upkeep),
        auto_production: matches!(
            w.options.get(mysteries_core::options::AUTO_PRODUCTION),
            Some(mysteries_core::options::OptionValue::Bool(true))
        ),
    })
}

/// Whether `seat` has explored `tile`.
fn is_explored(s: &GameState, seat: SeatId, tile: TileRef) -> bool {
    let Ok(index) = s.map.index(tile) else {
        return false;
    };
    u8::try_from(seat.0).is_ok_and(|slot| s.map.fog(FogLayer::Explored, slot, index) == Some(1))
}

/// The treasure of the cleared sites on a tile (UI-11), hidden on unexplored tiles.
pub fn treasure_view_for_seat(s: &GameState, seat: SeatId, tile: TileRef) -> Vec<TreasureRow> {
    if !is_explored(s, seat, tile) {
        return Vec::new();
    }
    treasure_view(s, tile)
}

/// The treasure of the cleared sites on a tile (UI-11), as the scroll lists it.
pub fn treasure_view(s: &GameState, tile: TileRef) -> Vec<TreasureRow> {
    use mysteries_rules_core::encounter::Reward;
    mysteries_rules_core::encounter_sites::cleared_rewards(s, tile)
        .into_iter()
        .map(|r| {
            let (kind, amount) = match r {
                Reward::Gold(n) => ("gold", n),
                Reward::Mana(n) => ("mana", n),
                Reward::Item(n) => ("item", n),
                Reward::Prisoner => ("prisoner", 1),
                Reward::Spell(n) => ("spell", u64::from(n)),
                Reward::Book(n) => ("book", u64::from(n)),
                Reward::WizardTrait(n) => ("wizardTrait", u64::from(n)),
            };
            TreasureRow {
                kind: kind.into(),
                amount: panel_number(i64::try_from(amount).unwrap_or(i64::MAX)),
            }
        })
        .collect()
}

fn seat_battle(s: &GameState, seat: SeatId) -> Option<BattleId> {
    mysteries_session::battle_view::seat_battle(s, seat)
}

/// Distance-modified combat cast cost for `wizard` at `site`, or `base` without a fortress.
fn wizard_battle_cost(
    s: &GameState,
    wizard: WizardId,
    site: TileRef,
    spell: &str,
    base: i64,
) -> i64 {
    mysteries_rules_core::combat::battle_cost(s, wizard, site, spell, base).unwrap_or(base)
}

/// Extra battle screen data for `seat`'s active battle (T-113, T-113a).
pub fn battle_info(s: &GameState, seat: SeatId) -> Option<BattleInfoView> {
    let id = seat_battle(s, seat)?;
    let b = s.battles.get(&id)?;
    let is_city = b.kind == BattleKind::City;
    let city_block = if is_city {
        s.battle_rules()
            .city()
            .map(|c| [c.block_x, c.block_y, c.block_size])
    } else {
        None
    };
    let city_buildings = if is_city {
        mysteries_core::conquest::city_at(s, b.site)
            .map(|cid| mysteries_core::cities::buildings_of(s, cid.0))
            .unwrap_or_default()
    } else {
        Vec::new()
    };
    let auto = [
        mysteries_core::battle::is_auto(s, id, 0),
        mysteries_core::battle::is_auto(s, id, 1),
    ];
    let wizard_cast_used = [
        b.sides[0].cast_turn == b.turn,
        b.sides[1].cast_turn == b.turn,
    ];
    let viewer_wizard = wizard_of_seat(s, seat);
    let viewer_side = viewer_wizard.and_then(|wid| {
        b.sides
            .iter()
            .position(|side| side.wizard == Some(wid))
            .map(|i| i as u8)
    });
    let mana_of = |side: usize| {
        if viewer_side != Some(side as u8) {
            return 0;
        }
        b.sides[side]
            .wizard
            .and_then(|w| s.wizards.get(&w))
            .map_or(0, |w| panel_number(w.mana))
    };
    let wizard_mana = [mana_of(0), mana_of(1)];
    let skill_of = |side: usize| {
        if viewer_side != Some(side as u8) {
            return 0;
        }
        let spent = mysteries_core::battle::cast_spent(s, id, side as u8);
        b.sides[side]
            .wizard
            .and_then(|w| s.wizards.get(&w))
            .map_or(0, |w| {
                panel_number(mysteries_core::magic::skill_of(w.skill_points).saturating_sub(spent))
            })
    };
    let wizard_skill = [skill_of(0), skill_of(1)];
    let wizards = [
        b.sides[0].wizard.map(|w| w.0),
        b.sides[1].wizard.map(|w| w.0),
    ];
    let combatants = b
        .combatants
        .iter()
        .map(|(uid, c)| {
            let own =
                viewer_side.is_some_and(|side| b.sides[usize::from(side)].units.contains(uid));
            let row = s.units.get(uid);
            let typed = row.and_then(|u| mysteries_core::battle::record_profile(s.ruleset(), u));
            let card = card_of(s, *uid, own, None);
            let ranged = card.as_ref().map_or_else(
                || row.map_or(0, |u| mysteries_core::battle::ranged_strength(u, typed)),
                |c| u8::try_from(c.ranged.max(0)).unwrap_or(u8::MAX),
            );
            let magic_ranged = card.as_ref().map_or_else(
                || {
                    row.is_some_and(|u| {
                        matches!(u.c.get(MAGIC_RANGED), Some(Value::Bool(true)))
                            || typed.is_some_and(|p| p.ranged_magic)
                    })
                },
                |c| c.magic_ranged,
            );
            let hero = row.is_some_and(|u| u.c.contains_key(hero_key()));
            let hero_mana = if own && hero {
                let pool = match row.and_then(|u| u.c.get(HERO_MANA)) {
                    Some(Value::Int(n)) => *n,
                    _ => caster_pool(s, *uid),
                };
                panel_number(pool)
            } else {
                0
            };
            let item_charges = if own && hero {
                let used_map = row.and_then(|u| {
                    match u.c.get(mysteries_rules_core::combat::CHARGES_USED) {
                        Some(Value::Map(m)) => Some(m),
                        _ => None,
                    }
                });
                let mut out = Vec::new();
                for (iid, it) in s.items.iter().filter(|(_, it)| it.holder == Some(*uid)) {
                    let spent = used_map
                        .and_then(|m| m.get(&format!("{}", iid.0)))
                        .and_then(|v| match v {
                            Value::Int(n) => u32::try_from(*n).ok(),
                            _ => None,
                        })
                        .unwrap_or(0);
                    let mut by_spell: BTreeMap<String, u32> = BTreeMap::new();
                    if let Some(sp) = &it.spell {
                        if it.charges > 0 {
                            *by_spell.entry(sp.clone()).or_insert(0) += it.charges;
                        }
                    }
                    for p in &it.powers {
                        if let Some((sp, n)) = s.ruleset().item_charges.get(p) {
                            if *n > 0 {
                                *by_spell.entry(sp.clone()).or_insert(0) += *n;
                            }
                        }
                    }
                    for (spell, charges_total) in by_spell {
                        out.push(BattleItemCharge {
                            item: iid.0,
                            spell,
                            charges_left: charges_total.saturating_sub(spent),
                            charges_total,
                        });
                    }
                }
                out
            } else {
                Vec::new()
            };
            BattleUnitInfo {
                unit: uid.0,
                record: row.and_then(|u| unit_record(s, u)),
                ammo: if own { c.ammo } else { 0 },
                ranged,
                magic_ranged,
                hero,
                hero_mana,
                card,
                item_charges,
            }
        })
        .collect();
    let city_id = if is_city {
        mysteries_core::conquest::city_at(s, b.site)
    } else {
        None
    };
    let enchantments = s
        .enchantments
        .iter()
        .filter_map(|(eid, e)| {
            let side = match e.target {
                TargetRef::City(c) if Some(c) == city_id => 2,
                TargetRef::Tile(t) if t == b.site => 2,
                TargetRef::Unit(u) => {
                    if b.sides[0].units.contains(&u) {
                        0
                    } else if b.sides[1].units.contains(&u) {
                        1
                    } else {
                        return None;
                    }
                }
                _ => return None,
            };
            Some(BattleEnchantRow {
                id: eid.0,
                record: e.record.clone(),
                caster: e.caster.0,
                side,
            })
        })
        .collect();
    let wall_cells = b.field.walls.iter().filter(|w| **w != 0).count() as u32;
    let field_size = [b.field.width, b.field.height];
    let node_type = s
        .sites
        .iter()
        .find(|(_, n)| {
            n.plane == b.site.plane
                && n.x == b.site.x
                && n.y == b.site.y
                && matches!(n.c.get(mysteries_rules_core::site_mapgen::KIND_KEY), Some(Value::Text(k)) if k == mysteries_rules_core::nodes::NODE_KIND)
        })
        .and_then(|(_, n)| match n.c.get(mysteries_rules_core::site_mapgen::NODE_TYPE_KEY) {
            Some(Value::Text(t)) => Some(t.clone()),
            _ => None,
        });
    let node_realm = node_type
        .as_ref()
        .and_then(|t| s.ruleset().node_realms.get(t).copied());
    let terrain = s
        .map
        .index(b.site)
        .ok()
        .and_then(|i| s.map.get(LayerKey::Terrain, i))
        .map_or(0, |t| t as u8);
    let remaining_skill = viewer_wizard
        .and_then(|wid| s.wizards.get(&wid))
        .map_or(0, |w| {
            mysteries_core::magic::skill_of(w.skill_points).saturating_sub(
                viewer_side.map_or(0, |side| mysteries_core::battle::cast_spent(s, id, side)),
            )
        });
    let spells = viewer_wizard
        .and_then(|wid| s.wizards.get(&wid).map(|w| (wid, w)))
        .map(|(wid, w)| {
            w.known
                .iter()
                .filter_map(|spell| {
                    let base = *s.ruleset().combat_spell_costs.get(spell)?;
                    let cost = wizard_battle_cost(s, wid, b.site, spell, base);
                    let effects: Vec<CombatEffect> = s
                        .ruleset()
                        .combat_effects
                        .get(spell)
                        .map(|list| list.iter().filter_map(|e| CombatEffect::parse(e)).collect())
                        .unwrap_or_default();
                    let needs_target = effects.iter().any(CombatEffect::needs_target);
                    // mirror the engine rule (`check_targets` enforces
                    // `own == effect.own_target()` per target-needing effect).
                    // Every target-needing effect wants the caster's own side;
                    // only spells whose target-needing effects are ALL own-target
                    // (heal, recall, ability, enchant, positive modifier) target
                    // friendly units. Curses/disintegration/etc. are enemy-targeted.
                    let target_friendly = needs_target
                        && effects
                            .iter()
                            .filter(|e| e.needs_target())
                            .all(CombatEffect::own_target);
                    Some(BattleSpellRow {
                        id: spell.clone(),
                        base_cost: panel_number(base),
                        cost: panel_number(cost),
                        needs_target,
                        target_friendly,
                        affordable: w.mana >= cost && remaining_skill >= cost,
                        realm: s
                            .ruleset()
                            .spell_realm_ids
                            .get(spell)
                            .cloned()
                            .unwrap_or_default(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    Some(BattleInfoView {
        battle: id.0,
        is_city,
        city_block,
        city_buildings,
        auto,
        wizard_cast_used,
        wizard_mana,
        wizard_skill,
        wizards,
        combatants,
        spells,
        enchantments,
        wall_cells,
        field_size,
        node_type,
        node_realm,
        terrain,
    })
}

/// A strength of the attacker as its unit card shows it, so a preview never names another number.
fn shown_strength(
    s: &GameState,
    attacker: UnitId,
    pick: fn(&mysteries_rules_core::unit_numbers::UnitNumbers) -> i64,
) -> u8 {
    mysteries_rules_core::unit_numbers::unit_numbers(s, attacker)
        .map_or(0, |n| u8::try_from(pick(&n)).unwrap_or(u8::MAX))
}

/// Ranged hit-chance preview with full `mysteries-rules` explain breakdown (T-113, CMB-09, CMB-23).
pub fn ranged_preview(
    s: &GameState,
    seat: SeatId,
    attacker: UnitId,
    target: UnitId,
) -> Option<RangedPreviewView> {
    let id = seat_battle(s, seat)?;
    let preview = mysteries_rules_core::combat::ranged_hit_preview(s, id, attacker, target)?;
    Some(RangedPreviewView {
        attacker: attacker.0,
        target: target.0,
        distance: preview.distance,
        strength: shown_strength(s, attacker, |n| n.ranged),
        hit_chance: panel_number(preview.hit_chance),
        explanation: preview.explanation,
    })
}

/// Melee hit-chance preview with full `mysteries-rules` explain breakdown (T-890, LP-29).
pub fn melee_preview(
    s: &GameState,
    seat: SeatId,
    attacker: UnitId,
    target: UnitId,
) -> Option<RangedPreviewView> {
    let id = seat_battle(s, seat)?;
    let preview = mysteries_rules_core::combat::melee_hit_preview(s, id, attacker, target)?;
    Some(RangedPreviewView {
        attacker: attacker.0,
        target: target.0,
        distance: preview.distance,
        strength: shown_strength(s, attacker, |n| n.melee),
        hit_chance: panel_number(preview.hit_chance),
        explanation: preview.explanation,
    })
}

/// The next deterministic legal battle command for an `Auto`-controlled side (T-113a, CMB-02).
/// Returns `None` when the acting side does not have `Auto` enabled or no battle is active.
pub fn battle_auto_step(s: &GameState, seat: SeatId) -> Option<Command> {
    let id = seat_battle(s, seat)?;
    let b = s.battles.get(&id)?;
    let active = b.active;
    if !mysteries_core::battle::is_auto(s, id, active) {
        return None;
    }
    let active_idx = usize::from(active);
    let act_seat = b.sides[active_idx]
        .wizard
        .and_then(|w| s.wizards.get(&w).map(|row| row.seat))?;
    // never hand out another seat's commands.
    if act_seat != seat {
        return None;
    }
    let unit = b.sides[active_idx].units.iter().copied().find(|u| {
        b.combatants
            .get(u)
            .is_some_and(|c| c.figures > 0 && !c.done)
    })?;
    let me = *b.combatants.get(&unit)?;
    let foes: Vec<(UnitId, mysteries_combat::Combatant)> = b.sides[1 - active_idx]
        .units
        .iter()
        .filter_map(|u| {
            b.combatants
                .get(u)
                .filter(|c| c.figures > 0)
                .map(|c| (*u, *c))
        })
        .collect();
    let legal = |act: mysteries_combat::Act| -> Option<Command> {
        // gate through `check_act`, which runs the ruleset's `combat.actCheck` rule
        // (ground-vs-flyer melee, blocked shots, breaches without the Wall Crusher), so the
        // auto never emits an act the rules would reject.
        if mysteries_core::battle::check_act(s, act_seat, id, &act).is_err() {
            return None;
        }
        let cmd = Command::BattleAct { battle: id.0, act };
        s.check_command(act_seat, &cmd).is_ok().then_some(cmd)
    };
    let index = mysteries_rules_core::abilities::battle_index(s, id);
    let hp = |c: &mysteries_combat::Combatant| {
        (i64::from(c.figures) * i64::from(c.hits) - i64::from(c.wounds)).max(1)
    };
    let dist = |a: mysteries_combat::Cell, c: mysteries_combat::Cell| {
        a.x.abs_diff(c.x).max(a.y.abs_diff(c.y))
    };
    let can_extra_melee = mysteries_core::battle::has_haste(s, unit) && me.moves > 0;
    if (!me.struck || can_extra_melee) && !foes.is_empty() {
        if !me.struck {
            // Ranged first against the weakest targetable enemy (T-920: skip darkness/invisible targets).
            let mut ranged_foes: Vec<_> = foes
                .iter()
                .filter(|(target, _)| {
                    mysteries_rules_core::combat::can_ranged(s, &index, id, unit, *target)
                })
                .collect();
            ranged_foes.sort_by_key(|(u, c)| (hp(c), u.0));
            for (target, _) in ranged_foes {
                if let Some(cmd) = legal(mysteries_combat::Act::Ranged {
                    unit: unit.0,
                    target: target.0,
                }) {
                    return Some(cmd);
                }
            }
        }
        // Adjacent melee against the weakest enemy this unit may fight in melee (T-920: ground skips flyers).
        let mut melee_foes: Vec<_> = foes
            .iter()
            .filter(|(target, c)| {
                dist(me.at, c.at) == 1
                    && mysteries_rules_core::combat::can_melee(s, &index, unit, *target)
            })
            .collect();
        melee_foes.sort_by_key(|(u, c)| (hp(c), u.0));
        for (target, _) in melee_foes {
            if let Some(cmd) = legal(mysteries_combat::Act::Melee {
                unit: unit.0,
                target: target.0,
            }) {
                return Some(cmd);
            }
        }
    }
    if (!me.struck || can_extra_melee) && me.moves > 0 && !foes.is_empty() {
        let target_at = foes
            // only melee-capable and shootable foes are approached; flyers a ground
            // unit cannot fight are skipped by the `can_melee`/`can_ranged` filter below.
            .iter()
            .filter(|(target, _)| {
                mysteries_rules_core::combat::can_melee(s, &index, unit, *target)
                    || (me.ammo > 0
                        && mysteries_rules_core::combat::can_ranged(
                            s, &index, id, unit, *target,
                        ))
            })
            .min_by_key(|(u, c)| (dist(me.at, c.at), u.0))
            .map(|(_, c)| c.at);
        if let Some(target_at) = target_at {
            let cur = dist(me.at, target_at);
            let mut steps: Vec<mysteries_combat::Cell> = Vec::new();
            for dy in -1i16..=1 {
                for dx in -1i16..=1 {
                    if (dx, dy) == (0, 0) {
                        continue;
                    }
                    if let (Ok(x), Ok(y)) = (
                        u8::try_from(i16::from(me.at.x) + dx),
                        u8::try_from(i16::from(me.at.y) + dy),
                    ) {
                        let cell = mysteries_combat::Cell { x, y };
                        if b.field.contains(cell) && dist(cell, target_at) < cur {
                            steps.push(cell);
                        }
                    }
                }
            }
            steps.sort_by_key(|c| (dist(*c, target_at), c.y, c.x));
            for next in steps {
                if let Some(cmd) = legal(mysteries_combat::Act::Move {
                    unit: unit.0,
                    path: vec![me.at, next],
                }) {
                    return Some(cmd);
                }
            }
        }
    }
    // a breach costs 0 movement points, so a unit with 0 moves left may still breach.
    // `legal` runs the `combat.actCheck` rule, so only a Wall Crusher with city constants emits
    // one — no infinite refusal loop for anyone else.
    if !me.struck {
        for dy in -1i16..=1 {
            for dx in -1i16..=1 {
                if (dx, dy) == (0, 0) {
                    continue;
                }
                if let (Ok(x), Ok(y)) = (
                    u8::try_from(i16::from(me.at.x) + dx),
                    u8::try_from(i16::from(me.at.y) + dy),
                ) {
                    let wall = mysteries_combat::Cell { x, y };
                    if b.field.wall_at(wall) {
                        if let Some(cmd) = legal(mysteries_combat::Act::Breach {
                            unit: unit.0,
                            target: wall,
                        }) {
                            return Some(cmd);
                        }
                    }
                }
            }
        }
    }
    legal(mysteries_combat::Act::Done { unit: unit.0 })
}

/// The score breakdown of `seat`'s wizard (WIN-05, T-829c), or `None` without score constants.
pub fn score_breakdown(s: &GameState, seat: SeatId, ui: &UiContent) -> Option<ScoreBreakdownView> {
    let k = ui.score.as_ref()?;
    let wizard = wizard_of_seat(s, seat)?;
    let i = mysteries_rules_core::score::inputs_for(s, wizard)?;
    let total = mysteries_rules_core::score::score_with(k, &i, false)?;
    let turn_points = if i.fortress_kept && !i.rival_cast_mastery {
        k.turn_base
            .saturating_sub(k.turn_step.saturating_mul(i.turn))
            .max(0)
    } else {
        0
    };
    Some(ScoreBreakdownView {
        wizard: wizard.0,
        spells_known: panel_number(i.spells_known),
        spells_points: panel_number(i.spells_known.saturating_mul(k.per_spell)),
        population: panel_number(i.population),
        population_points: panel_number(i.population / k.population_divisor),
        wizards_defeated: panel_number(i.defeated_wizards),
        defeated_points: panel_number(i.defeated_wizards.saturating_mul(k.per_defeated_wizard)),
        fame: panel_number(i.fame),
        fame_points: panel_number(i.fame.saturating_mul(k.fame_per_point)),
        turn: panel_number(i.turn),
        turn_points: panel_number(turn_points),
        mastery_points: panel_number(if i.cast_mastery { k.mastery_cast } else { 0 }),
        raw: panel_number(total.raw),
        difficulty: i.difficulty as u8,
        difficulty_pct: panel_number(k.difficulty_pct[i.difficulty]),
        score: panel_number(total.score),
        percent: panel_number(total.percent),
    })
}

/// Every city `seat` sees, for the Cities overview ledger (T-829c). The UI sorts the rows.
pub fn cities_overview(s: &GameState, seat: SeatId, city: &CityContent) -> CitiesOverviewView {
    cities_overview_scoped(
        s,
        mysteries_session::view::ViewScope::Seat(seat),
        seat,
        city,
    )
}

/// Every city visible under `scope` (`ViewScope::All` includes unexplored/enemy cities).
pub fn cities_overview_scoped(
    s: &GameState,
    scope: mysteries_session::view::ViewScope,
    seat: SeatId,
    city: &CityContent,
) -> CitiesOverviewView {
    let cities = s
        .cities
        .iter()
        .filter_map(|(id, _)| city_view_of_scoped(s, scope, seat, *id, city))
        .map(|v| CityLedgerRow {
            id: v.id,
            name: v.name,
            plane: v.plane,
            x: v.x,
            y: v.y,
            mine: v.mine,
            owner: v.owner,
            race: v.race,
            outpost: v.outpost,
            population: v.population,
            max_pop: v.max_pop,
            food: v.food,
            production: v.production,
            gold: v.gold,
            build: v.build,
            turns: v.turns,
            ongoing: v.ongoing,
            queued: u32::try_from(v.queue.len()).unwrap_or(0),
            garrison: u32::try_from(v.garrison.len()).unwrap_or(0),
            garrison_limit: v.garrison_limit,
            rebels: v.rebels,
            enchantments: v.enchantments,
        })
        .collect();
    CitiesOverviewView { cities }
}

#[cfg(test)]
mod t920_tests {
    use super::battle_auto_step;
    use mysteries_combat::{Act, Combatant, Field};
    use mysteries_core::state::{
        Battle, BattleKind, BattleSide, Components, GameState, MetaWriter, SeatController, Unit,
        Wizard,
    };
    use mysteries_core::Command;
    use mysteries_std::ids::{BattleId, SeatId, UnitId, WizardId};
    use mysteries_std::value::Value;
    use std::collections::BTreeMap;

    #[test]
    fn battle_auto_step_skips_melee_against_flying_enemy_for_ground_attacker() {
        let mut s = GameState::new(1, 6, 6);
        mysteries_rules_core::install(&mut s);
        let key = s.ruleset().unit_type_key.clone();
        let mut c0 = Components::new();
        c0.insert(key.clone(), Value::Text("ground-unit".into()));
        let mut c1 = Components::new();
        c1.insert(key, Value::Text("flyer-unit".into()));
        s.ruleset_mut().unit_abilities.insert(
            "flyer-unit".into(),
            vec![mysteries_rules_core::abilities::FLYING_ID.into()],
        );
        s.seats.insert(
            SeatId(0),
            mysteries_core::state::Seat {
                controller: SeatController::LocalHuman,
            },
        );
        s.seats.insert(
            SeatId(1),
            mysteries_core::state::Seat {
                controller: SeatController::LocalHuman,
            },
        );
        s.wizards.insert(
            WizardId(1),
            Wizard {
                gold: 0,
                power: 0,
                mana: 0,
                research: 0,
                skill_points: 0,
                split: mysteries_core::magic::MagicSplit::default(),
                seat: SeatId(0),
                rule_profile: mysteries_core::state::RuleProfile::Human,
                options: BTreeMap::new(),
                fame: 0,
                books: 0,
                realm_books: BTreeMap::new(),
                learnable: Default::default(),
                known: Default::default(),
                researching: None,
                research_spent: 0,
                offered: Default::default(),
                personality: None,
                relations: BTreeMap::new(),
                casting: None,
                cast_spent: 0,
            },
        );
        s.wizards.insert(
            WizardId(2),
            Wizard {
                seat: SeatId(1),
                ..s.wizards.get(&WizardId(1)).unwrap().clone()
            },
        );
        s.units.insert(
            UnitId(10),
            Unit {
                x: 1,
                y: 1,
                c: c0,
                owner: Some(WizardId(1)),
                moves_left: 2,
            },
        );
        s.units.insert(
            UnitId(20),
            Unit {
                x: 1,
                y: 1,
                c: c1,
                owner: Some(WizardId(2)),
                moves_left: 2,
            },
        );
        let mut combatants = BTreeMap::new();
        combatants.insert(
            UnitId(10),
            Combatant {
                at: mysteries_combat::Cell { x: 2, y: 2 },
                figures: 1,
                hits: 2,
                wounds: 0,
                melee: 2,
                defence: 1,
                moves: 2,
                ammo: 0,
                waiting: false,
                done: false,
                struck: false,
                to_hit: 0,
                to_block: 0,
            },
        );
        combatants.insert(
            UnitId(20),
            Combatant {
                at: mysteries_combat::Cell { x: 2, y: 3 },
                figures: 1,
                hits: 2,
                wounds: 0,
                melee: 2,
                defence: 1,
                moves: 2,
                ammo: 0,
                waiting: false,
                done: false,
                struck: false,
                to_hit: 0,
                to_block: 0,
            },
        );
        let _ = mysteries_core::tx::transact(&mut s, |tx| {
            let mut all = tx.state().meta().accumulators.clone();
            all.insert(mysteries_core::battle::auto_key(BattleId(1), 0), 1);
            MetaWriter::new(tx, ()).set_accumulators(all);
            Ok(())
        });
        s.battles.insert(
            BattleId(1),
            Battle {
                site: mysteries_map::TileRef {
                    plane: 0,
                    x: 1,
                    y: 1,
                },
                kind: BattleKind::Field,
                turn: 1,
                active: 0,
                sides: [
                    BattleSide {
                        wizard: Some(WizardId(1)),
                        units: vec![UnitId(10)],
                        cast_turn: 0,
                    },
                    BattleSide {
                        wizard: Some(WizardId(2)),
                        units: vec![UnitId(20)],
                        cast_turn: 0,
                    },
                ],
                field: Field::uniform(10, 10, 0),
                combatants,
            },
        );

        let cmd = battle_auto_step(&s, SeatId(0)).expect("auto step returns a command");
        assert!(
            matches!(
                cmd,
                Command::BattleAct {
                    act: Act::Done { unit: 10 },
                    ..
                }
            ),
            "expected ground unit adjacent only to flying enemy to Done rather than Melee, got {cmd:?}"
        );
    }

    #[test]
    fn t950_battle_auto_step_moves_one_mp_unit_on_hills() {
        let mut s = GameState::new(7, 20, 20);
        s.ruleset_mut()
            .move_costs
            .set(mysteries_core::units::WALKING, 3, 4);
        s.ruleset_mut().move_points = 2;
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        s.apply(&Command::SetSeat {
            seat: SeatId(1),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(1) }).unwrap();

        let _ = mysteries_core::tx::transact(&mut s, |tx| {
            let mut all = tx.state().meta().accumulators.clone();
            all.insert(mysteries_core::battle::auto_key(BattleId(1), 0), 1);
            MetaWriter::new(tx, ()).set_accumulators(all);
            Ok(())
        });

        let mut combatants = BTreeMap::new();
        combatants.insert(
            UnitId(10),
            mysteries_combat::Combatant {
                at: mysteries_combat::Cell { x: 2, y: 5 },
                moves: 2,
                waiting: false,
                done: false,
                figures: 8,
                wounds: 0,
                hits: 1,
                melee: 1,
                defence: 2,
                struck: false,
                ammo: 0,
                to_hit: 0,
                to_block: 0,
            },
        );
        combatants.insert(
            UnitId(20),
            mysteries_combat::Combatant {
                at: mysteries_combat::Cell { x: 6, y: 5 },
                moves: 2,
                waiting: false,
                done: false,
                figures: 8,
                wounds: 0,
                hits: 1,
                melee: 1,
                defence: 2,
                struck: false,
                ammo: 0,
                to_hit: 0,
                to_block: 0,
            },
        );
        s.battles.insert(
            BattleId(1),
            Battle {
                site: mysteries_map::TileRef {
                    plane: 0,
                    x: 1,
                    y: 1,
                },
                kind: BattleKind::Field,
                turn: 1,
                active: 0,
                sides: [
                    BattleSide {
                        wizard: Some(WizardId(1)),
                        units: vec![UnitId(10)],
                        cast_turn: 0,
                    },
                    BattleSide {
                        wizard: Some(WizardId(2)),
                        units: vec![UnitId(20)],
                        cast_turn: 0,
                    },
                ],
                field: Field::uniform(10, 10, 3),
                combatants,
            },
        );

        let cmd = battle_auto_step(&s, SeatId(0)).expect("auto step returns a move");
        assert!(
            matches!(
                cmd,
                Command::BattleAct {
                    act: Act::Move { unit: 10, .. },
                    ..
                }
            ),
            "expected 1-MP combatant on hills to move toward foe, got {cmd:?}"
        );
    }

    /// a walled siege setup. `crusher` grants the attacker the Wall Crusher ability,
    /// `moves` is the attacker's remaining combat movement, and `w1_seat` is the seat of the
    /// attacking wizard (the battle's active side). A wall stands at `(3, 2)`, adjacent to the
    /// attacker at `(2, 2)`; the enemy stands far away at `(8, 8)`.
    fn siege_setup(crusher: bool, moves: u16, w1_seat: SeatId) -> GameState {
        let mut s = GameState::new(1, 6, 6);
        mysteries_rules_core::install(&mut s);
        let key = s.ruleset().unit_type_key.clone();
        let mut c0 = Components::new();
        c0.insert(key.clone(), Value::Text("ground-unit".into()));
        let mut c1 = Components::new();
        c1.insert(key, Value::Text("ground-unit".into()));
        if crusher {
            s.ruleset_mut().unit_abilities.insert(
                "ground-unit".into(),
                vec![mysteries_rules_core::abilities::WALL_CRUSHER_ID.to_string()],
            );
        }
        s.seats.insert(
            SeatId(0),
            mysteries_core::state::Seat {
                controller: SeatController::LocalHuman,
            },
        );
        s.seats.insert(
            SeatId(1),
            mysteries_core::state::Seat {
                controller: SeatController::LocalHuman,
            },
        );
        let other_seat = if w1_seat == SeatId(0) {
            SeatId(1)
        } else {
            SeatId(0)
        };
        s.wizards.insert(
            WizardId(1),
            Wizard {
                gold: 0,
                power: 0,
                mana: 0,
                research: 0,
                skill_points: 0,
                split: mysteries_core::magic::MagicSplit::default(),
                seat: w1_seat,
                rule_profile: mysteries_core::state::RuleProfile::Human,
                options: BTreeMap::new(),
                fame: 0,
                books: 0,
                realm_books: BTreeMap::new(),
                learnable: Default::default(),
                known: Default::default(),
                researching: None,
                research_spent: 0,
                offered: Default::default(),
                personality: None,
                relations: BTreeMap::new(),
                casting: None,
                cast_spent: 0,
            },
        );
        s.wizards.insert(
            WizardId(2),
            Wizard {
                seat: other_seat,
                ..s.wizards.get(&WizardId(1)).unwrap().clone()
            },
        );
        s.units.insert(
            UnitId(10),
            Unit {
                x: 2,
                y: 2,
                c: c0,
                owner: Some(WizardId(1)),
                moves_left: 2,
            },
        );
        s.units.insert(
            UnitId(20),
            Unit {
                x: 8,
                y: 8,
                c: c1,
                owner: Some(WizardId(2)),
                moves_left: 2,
            },
        );
        mysteries_rules_core::combat::install_city_battles(
            &mut s,
            mysteries_core::battle::CityBattle {
                block_x: 4,
                block_y: 4,
                block_size: 3,
                walls: "buildings/walls".into(),
                wall_defence: 5,
                city_defence: 1,
                breach_pct: 50,
                breach_ranged_pct: 25,
            },
        );
        let mut combatants = BTreeMap::new();
        combatants.insert(
            UnitId(10),
            Combatant {
                at: mysteries_combat::Cell { x: 2, y: 2 },
                figures: 1,
                hits: 2,
                wounds: 0,
                melee: 2,
                defence: 1,
                moves,
                ammo: 0,
                waiting: false,
                done: false,
                struck: false,
                to_hit: 0,
                to_block: 0,
            },
        );
        combatants.insert(
            UnitId(20),
            Combatant {
                at: mysteries_combat::Cell { x: 8, y: 8 },
                figures: 1,
                hits: 2,
                wounds: 0,
                melee: 2,
                defence: 1,
                moves: 2,
                ammo: 0,
                waiting: false,
                done: false,
                struck: false,
                to_hit: 0,
                to_block: 0,
            },
        );
        let _ = mysteries_core::tx::transact(&mut s, |tx| {
            let mut all = tx.state().meta().accumulators.clone();
            all.insert(mysteries_core::battle::auto_key(BattleId(1), 0), 1);
            MetaWriter::new(tx, ()).set_accumulators(all);
            Ok(())
        });
        let mut field = Field::uniform(10, 10, 0);
        field.set_wall(mysteries_combat::Cell { x: 3, y: 2 }, true);
        s.battles.insert(
            BattleId(1),
            Battle {
                site: mysteries_map::TileRef {
                    plane: 0,
                    x: 1,
                    y: 1,
                },
                kind: BattleKind::Field,
                turn: 1,
                active: 0,
                sides: [
                    BattleSide {
                        wizard: Some(WizardId(1)),
                        units: vec![UnitId(10)],
                        cast_turn: 0,
                    },
                    BattleSide {
                        wizard: Some(WizardId(2)),
                        units: vec![UnitId(20)],
                        cast_turn: 0,
                    },
                ],
                field,
                combatants,
            },
        );
        s
    }

    /// a breach costs 0 movement points, so a Wall Crusher with 0 moves left still
    /// breaches the adjacent wall.
    #[test]
    fn battle_auto_step_allows_zero_move_wall_crusher_breach() {
        let s = siege_setup(true, 0, SeatId(0));
        let cmd = battle_auto_step(&s, SeatId(0)).expect("auto step returns a breach");
        assert!(
            matches!(
                cmd,
                Command::BattleAct {
                    battle: 1,
                    act: Act::Breach {
                        unit: 10,
                        target: mysteries_combat::Cell { x: 3, y: 2 },
                    },
                }
            ),
            "expected a 0-move Wall Crusher breach, got {cmd:?}"
        );
    }

    /// without the Wall Crusher ability the auto never emits a breach (no infinite
    /// refusal loop); it falls through to `Done`.
    #[test]
    fn battle_auto_step_never_breaches_without_wall_crusher() {
        let s = siege_setup(false, 0, SeatId(0));
        let cmd = battle_auto_step(&s, SeatId(0)).expect("auto step returns a command");
        assert!(
            matches!(
                cmd,
                Command::BattleAct {
                    act: Act::Done { unit: 10 },
                    ..
                }
            ),
            "a unit without Wall Crusher must not breach: {cmd:?}"
        );
    }

    /// `battle_auto_step` never returns another seat's commands.
    #[test]
    fn battle_auto_step_returns_none_for_other_seat() {
        // The attacking wizard leads from seat 1; asking for seat 0's command must return None.
        let s = siege_setup(true, 2, SeatId(1));
        assert!(
            battle_auto_step(&s, SeatId(0)).is_none(),
            "seat 0 must get no commands for a battle it does not lead"
        );
        assert!(
            battle_auto_step(&s, SeatId(1)).is_some(),
            "the leading seat still gets its command"
        );
    }

    #[test]
    fn armies_view_subtracts_mid_battle_charges_used_for_held_items() {
        let mut s = GameState::new(1, 8, 8);
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wid = *s.wizards.iter().next().unwrap().0;
        let mut hero_c = Components::new();
        let mut used = BTreeMap::new();
        used.insert(String::from("20"), Value::Int(1));
        hero_c.insert(
            mysteries_rules_core::combat::CHARGES_USED.into(),
            Value::Map(used),
        );
        let hero_id = UnitId(10);
        s.units.insert(
            hero_id,
            Unit {
                owner: Some(wid),
                x: 1,
                y: 1,
                moves_left: 2,
                c: hero_c,
            },
        );
        s.items.insert(
            mysteries_std::ids::ItemId(20),
            mysteries_core::state::Item {
                record: "core:itemType/sword".into(),
                powers: Vec::new(),
                bonuses: BTreeMap::new(),
                value: 100,
                owner: Some(wid),
                holder: Some(hero_id),
                icon: 0,
                name: Some("Confusion Blade".into()),
                spell: Some("core:spell/confusion".into()),
                charges: 1,
                paid: 0,
                pregenerated: false,
            },
        );
        let ui = super::UiContent::demo();
        let view = super::armies_view(&s, SeatId(0), &ui).expect("armies view");
        let item = view.items.iter().find(|it| it.id == 20).expect("item row");
        assert_eq!(
            item.charges, 0,
            "mid-battle charges used must be subtracted from item.charges"
        );

        s.units
            .get_mut(&hero_id)
            .unwrap()
            .c
            .remove(mysteries_rules_core::combat::CHARGES_USED);
        let post_battle = super::armies_view(&s, SeatId(0), &ui).expect("armies view after battle");
        let post_item = post_battle
            .items
            .iter()
            .find(|it| it.id == 20)
            .expect("item row");
        assert_eq!(
            post_item.charges, 1,
            "after battle clears CHARGES_USED, item.charges returns to full"
        );
    }

    #[test]
    fn an_undead_unit_shows_no_food_upkeep() {
        let mut s = GameState::new(1, 8, 8);
        s.ruleset_mut().unit_type_key = mysteries_rules_core::setup::UNIT_TYPE.into();
        mysteries_rules_core::install(&mut s);
        let mut ui = super::UiContent::demo();
        ui.unit_food.insert("core:unit/swordsmen".into(), 1);
        let mut c: mysteries_core::state::Components = [(
            mysteries_rules_core::setup::UNIT_TYPE.into(),
            mysteries_std::value::Value::Text("core:unit/swordsmen".into()),
        )]
        .into_iter()
        .collect();
        let mut samples = crate::unit_card::Samples::new(&s, Some(&ui));
        let living = samples.card(None, c.clone()).expect("a card");
        assert_eq!(living.upkeep.expect("upkeep").food, 1);
        c.insert(
            mysteries_rules_core::experience::ABILITIES.into(),
            mysteries_std::value::Value::List(vec![mysteries_std::value::Value::Text(
                "core:ability/undead".into(),
            )]),
        );
        let undead = samples.card(None, c).expect("a card");
        assert_eq!(undead.upkeep.expect("upkeep").food, 0);
    }

    #[test]
    fn armies_view_subtracts_fame_and_righteous_cause_from_upkeep() {
        let mut s = GameState::new(1, 8, 8);
        s.ruleset_mut().unit_type_key = mysteries_rules_core::setup::UNIT_TYPE.into();
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wid = *s.wizards.iter().next().unwrap().0;
        let mut ui = super::UiContent::demo();
        ui.unit_gold.insert("core:unit/swordsmen".into(), 4);

        let uid = UnitId(50);
        s.units.insert(
            uid,
            mysteries_core::state::Unit {
                owner: Some(wid),
                x: 0,
                y: 0,
                moves_left: 2,
                c: [(
                    mysteries_rules_core::setup::UNIT_TYPE.into(),
                    mysteries_std::value::Value::Text("core:unit/swordsmen".into()),
                )]
                .into_iter()
                .collect(),
            },
        );
        let before = super::armies_view(&s, SeatId(0), &ui).expect("armies view");
        assert_eq!(before.upkeep, 4);

        // Add +1 fame on wizard and +2 fame from Noble Cause global enchantment.
        s.wizards.get_mut(&wid).unwrap().fame = 1;
        s.ruleset_mut().enchant_rules.insert(
            "core:spell/noble-cause".into(),
            vec![("global:fame".into(), 2)],
        );
        s.enchantments.insert(
            mysteries_std::ids::EnchId(1),
            mysteries_core::state::Enchantment {
                record: "core:spell/noble-cause".into(),
                caster: wid,
                target: mysteries_core::state::TargetRef::World,
                upkeep: 0,
                cost: 0,
            },
        );
        let after = super::armies_view(&s, SeatId(0), &ui).expect("armies view with fame");
        assert_eq!(after.upkeep, 1);

        // Excess fame clamps upkeep at 0.
        s.wizards.get_mut(&wid).unwrap().fame = 10;
        let clamped = super::armies_view(&s, SeatId(0), &ui).expect("armies view clamped");
        assert_eq!(clamped.upkeep, 0);
    }

    #[test]
    fn tax_view_reports_noble_hero_gold() {
        let mut s = GameState::new(1, 8, 8);
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wid = *s.wizards.iter().next().unwrap().0;
        let ui = super::UiContent::demo();
        let city = mysteries_persist::demo::content();

        let uid = UnitId(60);
        s.units.insert(
            uid,
            mysteries_core::state::Unit {
                owner: Some(wid),
                x: 0,
                y: 0,
                moves_left: 2,
                c: [
                    (
                        mysteries_rules_core::combat::HERO.into(),
                        mysteries_std::value::Value::Bool(true),
                    ),
                    (
                        mysteries_rules_core::experience::ABILITIES.into(),
                        mysteries_std::value::Value::List(vec![mysteries_std::value::Value::Text(
                            mysteries_rules_core::abilities::NOBLE_ID.into(),
                        )]),
                    ),
                ]
                .into_iter()
                .collect(),
            },
        );
        let tv = super::tax_view(&s, SeatId(0), &city, &ui).expect("tax view");
        assert_eq!(tv.noble_gold, 10);
        assert_eq!(tv.unit_upkeep, 0);
    }

    #[test]
    fn armies_and_magic_views_expose_unit_enchantment_ids_and_upkeep() {
        let mut s = GameState::new(1, 8, 8);
        s.ruleset_mut().unit_type_key = mysteries_rules_core::setup::UNIT_TYPE.into();
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wid = *s.wizards.iter().next().unwrap().0;
        let mut ui = super::UiContent::demo();
        ui.unit_mana
            .insert("core:unit/guardian-spirit".into(), 2);

        let uid = UnitId(77);
        s.units.insert(
            uid,
            mysteries_core::state::Unit {
                owner: Some(wid),
                x: 0,
                y: 0,
                moves_left: 2,
                c: [(
                    mysteries_rules_core::setup::UNIT_TYPE.into(),
                    mysteries_std::value::Value::Text("core:unit/guardian-spirit".into()),
                )]
                .into_iter()
                .collect(),
            },
        );
        s.enchantments.insert(
            mysteries_std::ids::EnchId(409),
            mysteries_core::state::Enchantment {
                record: "core:spell/resist-elements".into(),
                caster: wid,
                target: mysteries_core::state::TargetRef::Unit(uid),
                upkeep: 1,
                cost: 10,
            },
        );

        let armies = super::armies_view(&s, SeatId(0), &ui).expect("armies view");
        assert_eq!(armies.units.len(), 1);
        let unit = &armies.units[0];
        assert_eq!(unit.mana_upkeep, 3);
        let unit_enchs = unit.enchantments.as_deref().unwrap_or(&[]);
        assert_eq!(unit_enchs.len(), 1);
        assert_eq!(unit_enchs[0].id, 409);
        assert_eq!(unit_enchs[0].record, "core:spell/resist-elements");
        assert_eq!(unit_enchs[0].upkeep, 1);
        assert!(unit_enchs[0].cancel);

        let city = mysteries_persist::demo::content();
        let magic = super::magic_view(&s, SeatId(0), &ui, &city).expect("magic view");
        let magic_unit_enchs = magic.unit_enchantments.as_deref().unwrap_or(&[]);
        assert_eq!(magic_unit_enchs.len(), 1);
        assert_eq!(magic_unit_enchs[0].id, 409);
        assert_eq!(magic_unit_enchs[0].unit, 77);
        assert_eq!(magic_unit_enchs[0].record, "core:spell/resist-elements");
        assert_eq!(magic_unit_enchs[0].upkeep, 1);
        assert!(magic_unit_enchs[0].cancel);
        assert_eq!(magic.mana_upkeep, Some(3));
        let b = magic.upkeep_breakdown.as_ref().expect("upkeep_breakdown");
        assert_eq!(b.unit, 1);
        assert_eq!(b.city, 0);
        assert_eq!(b.global, 0);
        assert_eq!(b.summons, 2);
        assert_eq!(b.total, 3);
    }

    #[cfg(all(feature = "persist", feature = "mapgen"))]
    #[test]
    fn tile_info_scoped_all_reveals_unexplored_tile() {
        let mut s = GameState::new(1, 8, 8);
        let tile = mysteries_map::TileRef {
            plane: 0,
            x: 1,
            y: 1,
        };
        mysteries_core::tx::transact(&mut s, |tx| {
            tx.set_tile(tile, mysteries_map::LayerKey::Terrain, 2)?;
            tx.set_tile(tile, mysteries_map::LayerKey::Special, 6)
        })
        .unwrap();
        let files: mysteries_modhost::ModFiles = crate::mapgen::TEST_CONTENT
            .iter()
            .map(|(path, bytes)| (String::from(*path), bytes.to_vec()))
            .collect();
        let loaded = mysteries_modhost::load_mods(
            vec![mysteries_modhost::ModSource {
                label: String::from("data/test-content"),
                files,
            }],
            &semver::Version::new(1, 0, 0),
        )
        .unwrap();
        let content = mysteries_modhost::build_content(&loaded).unwrap();
        let city = mysteries_persist::setup::city_content(&content).unwrap();

        let hidden = super::tile_info(&s, SeatId(0), tile, &city).expect("tile_info");
        assert!(!hidden.explored);
        assert_eq!(hidden.special, 0);

        let all = super::tile_info_scoped(&s, mysteries_session::view::ViewScope::All, tile, &city)
            .expect("tile_info_scoped all");
        assert!(all.explored);
        assert_eq!(all.terrain, 2);
        assert_eq!(all.special, 6);
        assert!(!all.river);

        mysteries_core::tx::transact(&mut s, |tx| {
            tx.set_tile(
                tile,
                mysteries_map::LayerKey::Flags,
                u32::from(mysteries_map::flag::RIVER),
            )
        })
        .unwrap();

        let hidden_river = super::tile_info(&s, SeatId(0), tile, &city).expect("tile_info");
        assert!(!hidden_river.river);

        let all_river =
            super::tile_info_scoped(&s, mysteries_session::view::ViewScope::All, tile, &city)
                .expect("tile_info_scoped all river");
        assert!(all_river.river);
    }

    #[cfg(feature = "mapgen")]
    #[test]
    fn a_site_shows_the_land_a_city_would_work_and_hides_what_is_unexplored() {
        let mut s = GameState::new(1, 12, 12);
        s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 1).unwrap();
        let costs = &mut s.ruleset_mut().move_costs;
        costs.set(mysteries_core::units::WALKING, 0, 2);
        costs.set(mysteries_core::units::WALKING, 2, 2);
        let at = |x, y| mysteries_map::TileRef { plane: 0, x, y };
        let (centre, seen, unseen) = (at(5, 5), at(6, 5), at(4, 5));
        mysteries_core::tx::transact(&mut s, |tx| {
            for t in [centre, seen, unseen] {
                tx.set_tile(t, mysteries_map::LayerKey::Terrain, 2)?;
                tx.set_tile(t, mysteries_map::LayerKey::Special, 6)?;
            }
            tx.set_fog(centre, 0, mysteries_map::FogLayer::Explored, 1)?;
            tx.set_fog(seen, 0, mysteries_map::FogLayer::Explored, 1)
        })
        .unwrap();
        let files: mysteries_modhost::ModFiles = crate::mapgen::TEST_CONTENT
            .iter()
            .map(|(path, bytes)| (String::from(*path), bytes.to_vec()))
            .collect();
        let loaded = mysteries_modhost::load_mods(
            vec![mysteries_modhost::ModSource {
                label: String::from("data/test-content"),
                files,
            }],
            &semver::Version::new(1, 0, 0),
        )
        .unwrap();
        let content = mysteries_modhost::build_content(&loaded).unwrap();
        let mut city = mysteries_persist::setup::city_content(&content).unwrap();
        city.land.production_pct.insert(2, 10);

        let info = super::tile_info(&s, SeatId(0), centre, &city).unwrap();
        assert!(info.can_found);
        assert_eq!(info.land.len(), 21);
        let square = |dx| info.land.iter().find(|q| (q.dx, q.dy) == (dx, 0)).unwrap();
        assert_eq!(
            (square(1).terrain, square(1).special, square(1).excluded),
            (2, 6, false)
        );
        assert_eq!(
            (square(-1).terrain, square(-1).special, square(-1).excluded),
            (0, 0, true)
        );
        assert_eq!(info.production_pct, 20);

        let all =
            super::tile_info_scoped(&s, mysteries_session::view::ViewScope::All, centre, &city)
                .unwrap();
        assert_eq!(all.production_pct, 30);
    }

    #[test]
    fn magic_view_exposes_global_awareness_and_city_view_exposes_spell_ward_parameter() {
        let mut s = GameState::new(1, 8, 8);
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wiz = *s.wizards.iter().next().unwrap().0;
        let city = mysteries_std::ids::CityId(10);
        s.cities.insert(
            city,
            mysteries_core::state::City {
                x: 2,
                y: 2,
                c: [(
                    mysteries_core::state::OWNER.into(),
                    mysteries_std::value::Value::Int(i64::from(wiz.0)),
                )]
                .into_iter()
                .collect(),
            },
        );
        s.ruleset_mut()
            .spell_realms
            .insert(String::from("core:spell/fire-bolt"), 2);
        s.ruleset_mut().spell_realm_ids.insert(
            String::from("core:spell/fire-bolt"),
            String::from("core:realm/chaos"),
        );

        mysteries_core::tx::transact(&mut s, |tx| {
            tx.create_enchantment(mysteries_core::state::Enchantment {
                target: mysteries_core::state::TargetRef::World,
                caster: wiz,
                record: String::from("core:spell/all-seeing"),
                upkeep: 3,
                cost: 500,
            });
            tx.create_enchantment(mysteries_core::state::Enchantment {
                target: mysteries_core::state::TargetRef::City(city),
                caster: wiz,
                record: String::from("core:spell/spell-ward"),
                upkeep: 5,
                cost: 100,
            });
            mysteries_core::targeting::set_ward(tx, city, Some(2))
        })
        .unwrap();

        let ui = super::UiContent::demo();
        let city_content = mysteries_persist::demo::content();
        let magic = super::magic_view(&s, SeatId(0), &ui, &city_content).expect("magic view");
        assert_eq!(magic.enchantments.len(), 1);
        assert_eq!(magic.enchantments[0].record, "core:spell/all-seeing");
        assert_eq!(magic.enchantments[0].upkeep, 3);
        assert!(magic.enchantments[0].cancel);

        let city_enchs = crate::game::enchantments_on(
            &s,
            SeatId(0),
            mysteries_core::state::TargetRef::City(city),
            true,
        );
        assert_eq!(city_enchs.len(), 1);
        assert_eq!(city_enchs[0].record, "core:spell/spell-ward");
        assert_eq!(
            city_enchs[0].parameter.as_deref(),
            Some("core:realm/chaos")
        );
    }

    #[test]
    fn city_view_and_overview_surface_city_enchantments() {
        let mut s = GameState::new(1, 8, 8);
        s.apply(&mysteries_core::Command::SetSeat {
            seat: SeatId(0),
            controller: mysteries_core::state::SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&mysteries_core::Command::CreateWizard { seat: SeatId(0) })
            .unwrap();
        mysteries_persist::demo::install(&mut s);
        let wiz = s.wizards.iter().next().map(|(id, _)| *id).unwrap();
        let city = s.cities.iter().next().map(|(id, _)| *id).unwrap();
        mysteries_core::tx::transact(&mut s, |tx| {
            tx.create_enchantment(mysteries_core::state::Enchantment {
                target: mysteries_core::state::TargetRef::City(city),
                caster: wiz,
                record: String::from("core:spell/wall-of-darkness"),
                upkeep: 5,
                cost: 200,
            });
            tx.create_enchantment(mysteries_core::state::Enchantment {
                target: mysteries_core::state::TargetRef::City(city),
                caster: wiz,
                record: String::from("core:spell/cloud-of-shadow"),
                upkeep: 3,
                cost: 150,
            });
            Ok::<_, mysteries_core::Reject>(())
        })
        .unwrap();

        let city_content = mysteries_persist::demo::content();
        let view = crate::game::city_view_of_scoped(
            &s,
            mysteries_session::view::ViewScope::All,
            SeatId(0),
            city,
            &city_content,
        )
        .expect("city view");
        let records: Vec<&str> = view
            .enchantments
            .iter()
            .map(|e| e.record.as_str())
            .collect();
        assert_eq!(
            records,
            vec![
                "core:spell/wall-of-darkness",
                "core:spell/cloud-of-shadow"
            ]
        );

        let overview = super::cities_overview_scoped(
            &s,
            mysteries_session::view::ViewScope::All,
            SeatId(0),
            &city_content,
        );
        let city_row = overview
            .cities
            .iter()
            .find(|c| c.id == city.0)
            .expect("city in overview");
        let overview_records: Vec<&str> = city_row
            .enchantments
            .iter()
            .map(|e| e.record.as_str())
            .collect();
        assert_eq!(
            overview_records,
            vec![
                "core:spell/wall-of-darkness",
                "core:spell/cloud-of-shadow"
            ]
        );
    }

    #[test]
    fn has_valid_target_wizard_requires_living_contact_for_enemy() {
        let mut s = GameState::new(1, 8, 8);
        for seat in [0u32, 1] {
            s.apply(&mysteries_core::Command::SetSeat {
                seat: SeatId(seat),
                controller: mysteries_core::state::SeatController::LocalHuman,
            })
            .unwrap();
            s.apply(&mysteries_core::Command::CreateWizard { seat: SeatId(seat) })
                .unwrap();
        }
        let mut wids: Vec<WizardId> = s.wizards.iter().map(|(id, _)| *id).collect();
        wids.sort();
        let (caster, rival) = (wids[0], wids[1]);

        let enemy_rule = mysteries_core::targeting::TargetRule {
            kind: mysteries_core::targeting::TargetKind::Wizard,
            reach: mysteries_core::targeting::Reach::Enemy,
        };
        let own_rule = mysteries_core::targeting::TargetRule {
            kind: mysteries_core::targeting::TargetKind::Wizard,
            reach: mysteries_core::targeting::Reach::Own,
        };

        assert!(!super::has_valid_target(&s, SeatId(0), caster, enemy_rule));
        assert!(super::has_valid_target(&s, SeatId(0), caster, own_rule));

        mysteries_core::tx::transact(&mut s, |tx| {
            let mut contacts = tx.state().meta().contacts.clone();
            contacts.insert((caster, rival));
            mysteries_core::state::MetaWriter::new(tx, ()).set_contacts(contacts);
            Ok::<_, mysteries_core::Reject>(())
        })
        .unwrap();
        assert!(super::has_valid_target(&s, SeatId(0), caster, enemy_rule));

        mysteries_core::tx::transact(&mut s, |tx| {
            let mut acc = tx.state().meta().accumulators.clone();
            acc.insert(
                format!("{}{}", mysteries_core::outcome::DEFEATED_PREFIX, rival.0),
                1,
            );
            mysteries_core::state::MetaWriter::new(tx, ()).set_accumulators(acc);
            Ok::<_, mysteries_core::Reject>(())
        })
        .unwrap();
        assert!(!super::has_valid_target(&s, SeatId(0), caster, enemy_rule));
        assert!(super::has_valid_target(&s, SeatId(0), caster, own_rule));
    }

    #[test]
    fn battle_info_ranged_matches_unit_card_with_enchantment_bonus() {
        let mut s = GameState::new(1, 6, 6);
        mysteries_rules_core::install(&mut s);
        for seat in [0u32, 1] {
            s.apply(&Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            })
            .unwrap();
            s.apply(&Command::CreateWizard { seat: SeatId(seat) })
                .unwrap();
        }
        let mut wids: Vec<WizardId> = s.wizards.iter().map(|(id, _)| *id).collect();
        wids.sort();
        let (w0, w1) = (wids[0], wids[1]);
        let key = s.ruleset().unit_type_key.clone();
        let mut c0 = Components::new();
        c0.insert(key.clone(), Value::Text("bowmen".into()));
        c0.insert(mysteries_core::battle::RANGED_KEY.into(), Value::Int(2));
        c0.insert(mysteries_core::battle::AMMO_KEY.into(), Value::Int(8));
        c0.insert(
            mysteries_rules_core::experience::LEVEL.into(),
            Value::Int(2),
        );
        let mut c1 = Components::new();
        c1.insert(key, Value::Text("spearmen".into()));
        s.units.insert(
            UnitId(1),
            Unit {
                x: 2,
                y: 2,
                c: c0,
                owner: Some(w0),
                moves_left: 2,
            },
        );
        s.units.insert(
            UnitId(2),
            Unit {
                x: 2,
                y: 2,
                c: c1,
                owner: Some(w1),
                moves_left: 2,
            },
        );
        s.ruleset_mut().item_stats.insert(
            "core:itemPower/flaming".into(),
            vec![("unitRanged".into(), 2)],
        );
        s.items.insert(
            mysteries_std::ids::ItemId(1),
            mysteries_core::state::Item {
                owner: Some(w0),
                holder: Some(UnitId(1)),
                record: "core:itemType/bow".into(),
                powers: vec!["core:itemPower/flaming".into()],
                value: 100,
                paid: 100,
                icon: 0,
                name: Some("FlamingBow".into()),
                spell: None,
                charges: 0,
                pregenerated: false,
                bonuses: BTreeMap::new(),
            },
        );
        let mut combatants = BTreeMap::new();
        combatants.insert(
            UnitId(1),
            Combatant {
                at: mysteries_combat::Cell { x: 1, y: 1 },
                moves: 4,
                waiting: false,
                done: false,
                figures: 6,
                wounds: 0,
                hits: 1,
                melee: 1,
                defence: 1,
                struck: false,
                ammo: 8,
                to_hit: 0,
                to_block: 0,
            },
        );
        combatants.insert(
            UnitId(2),
            Combatant {
                at: mysteries_combat::Cell { x: 4, y: 1 },
                moves: 4,
                waiting: false,
                done: false,
                figures: 6,
                wounds: 0,
                hits: 1,
                melee: 1,
                defence: 1,
                struck: false,
                ammo: 0,
                to_hit: 0,
                to_block: 0,
            },
        );
        s.battles.insert(
            BattleId(1),
            Battle {
                site: mysteries_map::TileRef {
                    plane: 0,
                    x: 2,
                    y: 2,
                },
                kind: BattleKind::Field,
                turn: 1,
                active: 0,
                sides: [
                    BattleSide {
                        wizard: Some(w0),
                        units: vec![UnitId(1)],
                        cast_turn: 0,
                    },
                    BattleSide {
                        wizard: Some(w1),
                        units: vec![UnitId(2)],
                        cast_turn: 0,
                    },
                ],
                field: Field::uniform(6, 6, 0),
                combatants,
            },
        );
        let info = super::battle_info(&s, SeatId(0)).expect("battle info");
        let u1 = info
            .combatants
            .iter()
            .find(|c| c.unit == 1)
            .expect("unit 1 present");
        let card = u1.card.as_ref().expect("unit 1 card");
        assert_eq!(i32::from(u1.ranged), card.ranged);
        assert!(
            u1.ranged > 2,
            "item ranged bonus must appear on BattleUnitInfo.ranged (got {})",
            u1.ranged
        );
        assert_eq!(u1.magic_ranged, card.magic_ranged);
    }

    #[test]
    fn battle_info_exposes_hero_item_charges_and_subtracts_spent() {
        use mysteries_combat::{Combatant, Field};
        use mysteries_core::state::{Battle, BattleKind, BattleSide, Item, SeatController, Unit};
        use mysteries_core::Command;
        use mysteries_map::TileRef;
        use mysteries_std::ids::{BattleId, ItemId, SeatId, UnitId};

        let mut s = GameState::new(1, 8, 8);
        mysteries_rules_core::install(&mut s);
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::SetSeat {
            seat: SeatId(1),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(1) }).unwrap();
        let w0 = mysteries_std::ids::WizardId(1);
        let w1 = mysteries_std::ids::WizardId(2);
        let mut c0 = mysteries_core::state::Components::new();
        c0.insert(
            mysteries_core::battle::HERO_MARK.into(),
            mysteries_std::value::Value::Bool(true),
        );
        let mut used = BTreeMap::new();
        used.insert(String::from("10"), mysteries_std::value::Value::Int(1));
        c0.insert(
            mysteries_rules_core::combat::CHARGES_USED.into(),
            mysteries_std::value::Value::Map(used),
        );
        s.units.insert(
            UnitId(1),
            Unit {
                owner: Some(w0),
                x: 2,
                y: 2,
                moves_left: 4,
                c: c0,
            },
        );
        s.units.insert(
            UnitId(2),
            Unit {
                owner: Some(w1),
                x: 2,
                y: 2,
                moves_left: 4,
                c: BTreeMap::new(),
            },
        );
        s.items.insert(
            ItemId(10),
            Item {
                owner: Some(w0),
                holder: Some(UnitId(1)),
                record: "core:itemType/wand".into(),
                spell: Some("core:spell/resist-magic".into()),
                charges: 2,
                ..Default::default()
            },
        );
        let mut combatants = BTreeMap::new();
        for (uid, x) in [(UnitId(1), 1), (UnitId(2), 4)] {
            combatants.insert(
                uid,
                Combatant {
                    at: mysteries_combat::Cell { x, y: 2 },
                    moves: 4,
                    waiting: false,
                    done: false,
                    figures: 1,
                    wounds: 0,
                    hits: 5,
                    melee: 2,
                    defence: 2,
                    struck: false,
                    ammo: 0,
                    to_hit: 0,
                    to_block: 0,
                },
            );
        }
        s.battles.insert(
            BattleId(1),
            Battle {
                site: TileRef {
                    plane: 0,
                    x: 2,
                    y: 2,
                },
                kind: BattleKind::Field,
                turn: 1,
                active: 0,
                sides: [
                    BattleSide {
                        wizard: Some(w0),
                        units: vec![UnitId(1)],
                        cast_turn: 0,
                    },
                    BattleSide {
                        wizard: Some(w1),
                        units: vec![UnitId(2)],
                        cast_turn: 0,
                    },
                ],
                field: Field::uniform(6, 6, 0),
                combatants,
            },
        );
        let info = super::battle_info(&s, SeatId(0)).expect("battle info");
        let u1 = info.combatants.iter().find(|c| c.unit == 1).unwrap();
        assert_eq!(u1.item_charges.len(), 1);
        assert_eq!(u1.item_charges[0].item, 10);
        assert_eq!(u1.item_charges[0].spell, "core:spell/resist-magic");
        assert_eq!(u1.item_charges[0].charges_left, 1);
        assert_eq!(u1.item_charges[0].charges_total, 2);
    }
}
