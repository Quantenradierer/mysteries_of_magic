//! Content record types for the first slice (architecture §5 "Content as data"): `unit`, `race`,
//! `building`, `terrain`, `ruleConstants`, `turnPipeline` and `startingCity`, plus `difficulty`,
//! `banner`, `realm`, `wizard_trait`, `wizardPreset`, `site`, `spell`, `spellRanks`, `special`, `ability` and
//! `experienceTable`. Every record is a JSON object whose `kind` names its type.
//!
//! Field names are camelCase in JSON. Unknown members are refused. Values are neutral test
//! content only until design is accepted.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use schemars::JsonSchema;
use serde::Deserialize;

/// One content record. The `kind` member selects the type.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Record {
    Unit(Unit),
    Race(Race),
    Building(Building),
    Terrain(Terrain),
    RuleConstants(RuleConstants),
    TurnPipeline(TurnPipeline),
    StartingCity(StartingCity),
    AiProfile(AiProfile),
    Difficulty(Difficulty),
    Banner(Banner),
    Realm(Realm),
    WizardTrait(WizardTrait),
    WizardPreset(WizardPreset),
    Site(Site),
    Spell(Spell),
    SpellRanks(SpellRanks),
    Special(Special),
    Ability(Ability),
    ExperienceTable(ExperienceTable),
    Event(Event),
    ItemType(ItemType),
    ItemPower(ItemPower),
    PrefabItem(PrefabItem),
    CityNames(CityNames),
}

impl Record {
    /// The kind name as it appears in JSON.
    pub fn kind(&self) -> &'static str {
        match self {
            Record::Unit(_) => "unit",
            Record::Race(_) => "race",
            Record::Building(_) => "building",
            Record::Terrain(_) => "terrain",
            Record::RuleConstants(_) => "ruleConstants",
            Record::TurnPipeline(_) => "turnPipeline",
            Record::StartingCity(_) => "startingCity",
            Record::AiProfile(_) => "aiProfile",
            Record::Difficulty(_) => "difficulty",
            Record::Banner(_) => "banner",
            Record::Realm(_) => "realm",
            Record::WizardTrait(_) => "wizardTrait",
            Record::WizardPreset(_) => "wizardPreset",
            Record::Site(_) => "site",
            Record::Spell(_) => "spell",
            Record::SpellRanks(_) => "spellRanks",
            Record::Special(_) => "special",
            Record::Ability(_) => "ability",
            Record::ExperienceTable(_) => "experienceTable",
            Record::Event(_) => "event",
            Record::ItemType(_) => "itemType",
            Record::ItemPower(_) => "itemPower",
            Record::PrefabItem(_) => "prefabItem",
            Record::CityNames(_) => "cityNames",
        }
    }

    /// The namespaced ID, `namespace:kind/name`.
    pub fn id(&self) -> &str {
        match self {
            Record::Unit(r) => &r.id,
            Record::Race(r) => &r.id,
            Record::Building(r) => &r.id,
            Record::Terrain(r) => &r.id,
            Record::RuleConstants(r) => &r.id,
            Record::TurnPipeline(r) => &r.id,
            Record::StartingCity(r) => &r.id,
            Record::AiProfile(r) => &r.id,
            Record::Difficulty(r) => &r.id,
            Record::Banner(r) => &r.id,
            Record::Realm(r) => &r.id,
            Record::WizardTrait(r) => &r.id,
            Record::WizardPreset(r) => &r.id,
            Record::Site(r) => &r.id,
            Record::Spell(r) => &r.id,
            Record::SpellRanks(r) => &r.id,
            Record::Special(r) => &r.id,
            Record::Ability(r) => &r.id,
            Record::ExperienceTable(r) => &r.id,
            Record::Event(r) => &r.id,
            Record::ItemType(r) => &r.id,
            Record::ItemPower(r) => &r.id,
            Record::PrefabItem(r) => &r.id,
            Record::CityNames(r) => &r.id,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Unit {
    pub id: String,
    /// Where the values came from. Optional for old content; test content sets `"test"`.
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub cost: u32,
    pub moves: u16,
    /// A `race` ID.
    pub race: String,
    /// The realm a guardian creature belongs to (WLD-34). Absent: the unit is never a guardian.
    #[serde(default)]
    pub realm: Option<String>,
    /// The creature's cost for guardian budgets (WLD-35, design): standard's unit-table cost of a
    /// summoned creature. Read only by the guardian tables, so it adds no gold upkeep. Absent:
    /// `cost` when above 0, else the cheapest overland cost of a spell that summons the unit.
    #[serde(default)]
    pub guardian_cost: Option<u32>,
    /// The unit's combat profile (T-047a, AT-NFR-02). Absent: the unit has no profile in battle.
    #[serde(default)]
    pub combat: Option<Combat>,
    /// Gold upkeep per turn, set by the record instead of the cost formula (ECO-15). Absent:
    /// cost / `upkeepGoldDivisor`, rounded up.
    #[serde(default)]
    pub upkeep_gold: Option<u32>,
    /// Mana upkeep per turn, paid from the owner's reserve in the upkeep phase (ECO-09, T-071a).
    /// Absent: none.
    #[serde(default)]
    pub upkeep_mana: u32,
    /// Food upkeep per turn (UNT-01, design). Absent: none.
    #[serde(default)]
    pub upkeep_food: u8,
    /// Bonus points added to each attack point's to-hit chance (UNT-01, design). Absent: 0.
    #[serde(default)]
    pub to_hit: u8,
    /// Bonus points added to each defence point's to-block chance (UNT-01, design). Absent: 0.
    #[serde(default)]
    pub to_defend: u8,
    /// What kind of unit this is. Only `normal` units are disbanded on a gold shortfall (ECO-13).
    #[serde(default)]
    pub class: UnitClass,
    /// Whether its Build Outpost order founds a city, the founds-city grant (CTY-01, design).
    /// Absent: the unit founds nothing.
    #[serde(default)]
    pub founds_city: bool,
    /// Population the city loses when it completes this unit (CTY-05, design). Absent: none.
    #[serde(default)]
    pub costs_population: u32,
    /// The unit's ranged attack (UNT-01). Absent: no ranged attack.
    #[serde(default)]
    pub ranged: Option<Ranged>,
    /// Resistance, the base of the unit's resistance stat (UNT-01). Absent: 0.
    #[serde(default)]
    pub resistance: u8,
    /// Ability IDs the unit has (UNT-06). Each names an ability in the core ability registry,
    /// which grants it through the same effect path as an item's or an enchantment's. Absent: none.
    #[serde(default)]
    pub abilities: Vec<String>,
    /// Numbers an ability needs from the record, by ability ID: Doom Gaze's `n` (CMB-10, design),
    /// `Poison n`, `Resistance to All n` or `Holy Bonus n` (T-817). Absent: none. An ID not in
    /// `abilities` has no effect.
    #[serde(default)]
    pub ability_values: BTreeMap<String, u32>,
    /// The spell the unit casts once per battle (e.g. Priests' Healing, Magicians' Fireball,
    /// Warlocks' Doom Bolt). A `spell` ID. Absent: the unit casts no battle spell.
    #[serde(default)]
    pub battle_spell: Option<String>,
    /// The movement profile of the unit (UNT-09, design). Absent: walking.
    #[serde(default)]
    pub movement: Movement,
    /// Land units a ship carries (UNT-09, design). Absent: none. Ships are sailing units.
    #[serde(default)]
    pub transport: u8,
    /// `building` IDs a city must have built before it can build this unit (design, UNT-01).
    /// Absent: none. Checked as references and copied into the unit's build requirements.
    #[serde(default)]
    pub requires: Vec<String>,
    /// The unit is never drawn for a random mercenary or hero offer (UNT-13, HER-09): Steppefolk
    /// Magicians, Drakes Engineers and Gabriel the Chosen. Absent: it can be drawn.
    #[serde(default)]
    pub no_offer: bool,
    /// Books of each realm (`realm` ID to count) the wizard must hold before this hero is offered
    /// (HER-09: Life or Death books for some heroes). Absent: none. Checked as references.
    #[serde(default)]
    pub requires_books: BTreeMap<String, u32>,
    /// How many random abilities a hire of this hero adds (HER-04, T-126e5). Absent: none.
    #[serde(default)]
    pub random_picks: u8,
    /// The `ability` IDs the random picks are drawn from, without the hero's fixed abilities
    /// (HER-04, T-126e5). Absent: none.
    #[serde(default)]
    pub random_table: Vec<String>,
    /// The slot kind of each of a hero's item slots, one entry a slot (ITM-01, T-126e5). Absent:
    /// the unit is no item holder.
    #[serde(default)]
    pub item_slots: Vec<String>,
}

/// A unit's movement profile (UNT-09, design). Walking and sailing move the stack; swimming and
/// flying units survive their ship's loss.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub enum Movement {
    #[default]
    Walking,
    Sailing,
    Swimming,
    Flying,
}

/// A unit's ranged attack (UNT-01): its kind, strength per figure and ammunition.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Ranged {
    pub kind: RangedKind,
    /// Strength of one attack, per figure.
    pub strength: u8,
    /// Shots each figure has per battle. `0` means none, as for magic attacks.
    #[serde(default)]
    pub ammo: u8,
}

/// The kind of a ranged attack (UNT-01): missile, magic, boulder, thrown or breath.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub enum RangedKind {
    Missile,
    Magic,
    Boulder,
    /// A thrown attack (CMB-10): Clansfolk Berserkers' axes.
    Thrown,
    /// A breath attack (CMB-10): Ember Wyverns' fire breath, Storm Giants' lightning breath.
    Breath,
}

/// The kind of a unit record (ECO-13). Heroes, summons and ships are never disbanded for gold.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub enum UnitClass {
    #[default]
    Normal,
    Hero,
    Summon,
    Ship,
}

/// A unit's combat profile: figures in the stack, hit points per figure, and melee and defence
/// points per figure. Each absent field takes the value its doc names.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Combat {
    /// Figures in the stack (at least 1; default 1).
    #[serde(default = "one")]
    pub figures: u8,
    /// Hit points per figure (default 1).
    #[serde(default = "one")]
    pub hits: u8,
    /// Melee attacks per figure (default 0).
    #[serde(default)]
    pub melee: u8,
    /// Defence per figure (default 0).
    #[serde(default)]
    pub defence: u8,
}

fn one() -> u8 {
    1
}

/// The plane a race starts on (design, SET-13).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub enum RacePlane {
    #[default]
    Solarius,
    Lunarius,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Race {
    pub id: String,
    /// Where the values came from. Optional for old content; test content sets `"test"`.
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub hire_cost: u32,
    /// Added to the city growth bonus sum. Absent means no bonus.
    #[serde(default)]
    pub growth: i64,
    /// Production per worker (design, CTY-10). Absent means the default worker rate from
    /// `ruleConstants`.
    #[serde(default)]
    pub production: Option<i64>,
    /// A boolean expression over the wizard context: the race is offered only when it
    /// holds, for example `has.voyager` (SET-13). A wizard_trait key with `-` is named with `_`:
    /// `core:wizardTrait/chaos-mastery` is `has.chaos_mastery`. Absent means always offered.
    #[serde(default)]
    pub availability: Option<String>,
    /// Whole power per citizen (CTY-17, design). Absent means none. Read by the economy once
    /// power is built (T-071); the record only carries the number.
    #[serde(default)]
    pub power: i64,
    /// Dwarves' trait: the tax term and the mineral gold of the city double before the percentages
    /// (ECO-01). Absent means false.
    #[serde(default)]
    pub double_gold: bool,
    /// The race's outpost growth in percent (CTY-02), such as Halfling +15. Absent means none.
    #[serde(default)]
    pub outpost_growth: i64,
    /// Trade gold of the race in percent (ECO-01): Steppefolk +50, counted in the trade cap. Absent
    /// means none.
    #[serde(default)]
    pub trade_gold: i64,
    /// Food trait: added to a city's food surplus per citizen (CTY-17, design). Absent means
    /// none. Read once the food stat takes race traits.
    #[serde(default)]
    pub food: i64,
    /// A standard race: each of its units is in every race's roster, not only its
    /// own race's. Absent means not standard.
    #[serde(default)]
    pub standard: bool,
    /// A Lunarias race (UNT-13): its mercenaries are offered only to a wizard with a unit or city
    /// on Lunarius, or an owned tower. Absent: an Solarius race.
    #[serde(default)]
    pub lunarias: bool,
    /// The plane the race's capital and cities are on at the start. Absent: Solarius.
    /// A Lunarius race is also `lunarias` (T-825: the two are checked to agree).
    #[serde(default)]
    pub plane: RacePlane,
    /// Stat bonuses every unit of the race gets, keyed by stat (`melee`, `defence`,
    /// `resistance`, `toHit`, `hits`). Empty: none. Race-only units carry their own stats
    ///, so absolute values such as Trolls' 4 hits are not here.
    #[serde(default)]
    pub unit_bonuses: BTreeMap<String, i64>,
    /// `ability` IDs every unit of the race has, such as Halflings' Lucky. Empty: none.
    #[serde(default)]
    pub unit_abilities: Vec<String>,
    /// Food per farmer, replacing the city's farmer food: Halflings 3. Absent: none.
    #[serde(default)]
    pub farmer_food: i64,
    /// Tenths of a power per citizen added to `power`: 5 is the half power of
    /// Beastborn, Drakes and High Elves. Absent means none.
    #[serde(default)]
    pub power_fraction: i64,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Building {
    pub id: String,
    /// Where the values came from. Optional for old content; test content sets `"test"`.
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub cost: u32,
    /// `building` IDs that must exist first.
    #[serde(default)]
    pub requires: Vec<String>,
    /// A boolean expression over `BUILDING_CONTEXT`. Absent means always true.
    #[serde(default)]
    pub condition: Option<String>,
    /// Added to the city growth bonus sum. Absent means no bonus.
    #[serde(default)]
    pub growth: i64,
    /// Percent added to city production (design, CTY-10). Absent means no bonus.
    #[serde(default)]
    pub production_pct: i64,
    /// Percent added to city tax gold (design, ECO-01). Absent means no bonus.
    #[serde(default)]
    pub gold_pct: i64,
    /// Percent added to the yield of the city's specials, such as a Miners' Guild's +50% on mineral
    /// gold (WLD-10). Absent means no bonus.
    #[serde(default)]
    pub special_pct: i64,
    /// Gold upkeep the building costs its city each turn (ECO-03). Absent means none.
    #[serde(default)]
    pub upkeep: u32,
    /// Magic power the building adds to its owner's stock each turn (ECO-07, T-071a), such as a
    /// Shrine's +1 or a Wizards' Guild's +3. Absent means none.
    #[serde(default)]
    pub power: u32,
    /// Research points the building adds each turn (ECO-11, T-071a), such as a Library's +2.
    /// Absent means none.
    #[serde(default)]
    pub research: u32,
    /// Rebels this building removes from a city (CTY-08): a religious building removes one.
    /// Absent means no relief.
    #[serde(default)]
    pub rebel_relief: i64,
    /// The Trade Goods item (CTY-11, design): a special item that is never added to a city's
    /// buildings, may be built again, and turns the city's production into gold. Absent: false.
    #[serde(default)]
    pub trade_goods: bool,
    /// The Housing project (CTY-04): a repeatable special item that boosts population growth while
    /// selected and never completes into the city's buildings list. Absent: false.
    #[serde(default)]
    pub housing: bool,
    /// The weapon grade a city with this building gives the units it completes (UNT-03,
    /// design): 1 Magic. Absent: 0, none.
    #[serde(default)]
    pub weapon_grade: u8,
    /// A building that may not be sold (CTY-15), such as the Summoning Circle. Absent: false.
    #[serde(default)]
    pub unsellable: bool,
    /// The divisor of this building's sale refund (CTY-15, design), such as 6 for City Walls.
    /// Absent: the ruleset's default divisor.
    #[serde(default)]
    pub sell_divisor: Option<i64>,
    /// `race` IDs that may build it (CTY-16, design). Empty: any race.
    #[serde(default)]
    pub races: Vec<String>,
    /// `race` IDs that may not build it (CTY-16). Empty: none.
    #[serde(default)]
    pub deny_races: Vec<String>,
    /// `terrain` IDs the city's own tile must be (CTY-12). Empty: any terrain.
    #[serde(default)]
    pub needs_terrain: Vec<String>,
    /// `terrain` IDs one neighbouring tile must be, for example water for a harbour (CTY-12,
    /// AT-CTY-11). Empty: any terrain.
    #[serde(default)]
    pub needs_adjacent: Vec<String>,
    /// `terrain` IDs one square of the city's catchment must be, for example grassland for Stables,
    /// forest for Sawmill, or hills/mountains for Miners' Guild (CTY-12). Empty: any terrain.
    #[serde(default)]
    pub needs_catchment: Vec<String>,
    /// `building` IDs this one replaces: they may not be built in a city that has this one.
    #[serde(default)]
    pub replaces: Vec<String>,
    /// Sight radius of the city while it has this building (WLD-04): Oracle 4, City Walls 3. The
    /// city sees the largest radius among its buildings and enchantments. Absent: 0, none.
    #[serde(default)]
    pub vision_radius: u8,
    /// The experience level index that units the city completes start at (UNT-04, CTY-14):
    /// Fighters' Guild 1 (Regular), War College 2 (Veteran). Absent: 0, no grant.
    #[serde(default)]
    pub start_level: u8,
    /// Food per farmer, replacing the city's farmer food when higher (CTY-03): Beastkeepers' Guild 3.
    /// Absent: none.
    #[serde(default)]
    pub farmer_food: i64,
    /// Extra food in tenths per catchment tile of each listed terrain ID (e.g. `+5` for `+0.5`
    /// food per water tile from a Fishery). Empty: none.
    #[serde(default)]
    pub terrain_food_tenths: BTreeMap<String, i64>,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Terrain {
    pub id: String,
    /// Where the values came from. Optional for old content; test content sets `"test"`.
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub move_cost: u16,
    /// Per-profile movement costs in full points that replace `move_cost` for those profiles
    /// (T-031). Profiles not listed pay `move_cost`.
    #[serde(default)]
    pub move_costs: BTreeMap<String, u16>,
    /// Food the square gives its city's catchment, in tenths: grassland 1.5 is 15 (WLD-06, CTY-03).
    /// Absent means none.
    #[serde(default)]
    pub food_tenths: u16,
    /// Percent the square adds to its city's production (CTY-10, ECO-01 terrain bonus): Mountain
    /// and Hills 5 and 3, Forest 3, Desert 3 in the rules. Absent means none. Shared squares halve
    /// it (WLD-10); the catchment reads it.
    #[serde(default)]
    pub production_pct: i64,
    /// Sailable water (ECO-01, standard): a square next to it is shore, which
    /// gives its city trade. Absent means false.
    #[serde(default)]
    pub sailable: bool,
    /// Percent of gold a city on the square gains (ECO-01, standard): River 20,
    /// Shore 10; a river by the shore gives `riverMouthTradePct`. Absent means none.
    #[serde(default)]
    pub gold_pct: i64,
}

/// A terrain special (WLD-09): a mineral or wild game square. The map generator places it in a
/// layer code (its content index plus one, so 0 means none) and the city catchment reads its yields
/// (T-067).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Special {
    pub id: String,
    /// Where the values came from. Optional for old content; test content sets `"test"`.
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    /// Gold the city gets from the square each turn (WLD-09: Silver 2, Gold 3, Gems 5). Absent means
    /// none.
    #[serde(default)]
    pub gold: u32,
    /// Maximum population the square adds to its city (WLD-09: Wild Game 2). Absent means none.
    #[serde(default)]
    pub max_size: u32,
    /// The weapon grade the square gives a city's units when the city's building gives one
    /// (UNT-03, design): 2 Mithril, 3 Adamantium. Absent: 0, none.
    #[serde(default)]
    pub weapon_grade: u8,
    /// Outpost growth the square adds to a city's outpost when it is a mineral, in percent
    /// (CTY-02): Iron and Silver 5, other minerals 10. Absent: 0, none.
    #[serde(default)]
    pub outpost_growth: i64,
    /// Power the square adds to its city's output (WLD-09: Mithril 1, Adamantium 2, Moonstone 3,
    /// Starquartz 5). Absent means none.
    #[serde(default)]
    pub power: u32,
    /// Percent the square changes the cost of a city's units (WLD-09: Iron ore −5, Coal −10).
    /// Negative is a reduction. Absent means none.
    #[serde(default)]
    pub unit_cost_pct: i64,
    /// `building` IDs that make the square auto-dispel the curses on its city (WLD-09, Nightshade):
    /// the city must have one of them. Empty: the square dispels nothing.
    #[serde(default)]
    pub dispels_curses_with: Vec<String>,
}

/// A table of named integer constants, such as step tables or option flags (0 or 1).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct RuleConstants {
    pub id: String,
    /// Where the values came from. Optional for old content; test content sets `"test"`.
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub values: BTreeMap<String, i64>,
}

/// The default city names (T-844, CTY-01). The core picks one for each new city from its own RNG
/// stream. Project-authored; each name is at most 12 characters.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct CityNames {
    pub id: String,
    /// Where the names came from.
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub names: Vec<String>,
}

/// The capital every wizard starts with (SET-15, WLD-27; design). Population and farmers are
/// whole numbers; buildings and units name content IDs. A new game places one capital per wizard
/// from this record.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct StartingCity {
    pub id: String,
    /// Where the values came from. Optional for old content; test content sets `"test"`.
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub population: u32,
    pub farmers: u32,
    /// Whether the capital starts with the wizard's fortress.
    pub fortress: bool,
    /// `building` IDs the capital starts with.
    pub buildings: Vec<String>,
    /// `unit` IDs, one starting unit each, for every capital.
    pub units: Vec<String>,
    /// `unit` IDs per `race` ID (SET-15, T-350): a capital takes the list of its wizard's race in
    /// addition to `units`. A race with no entry starts with `units` alone.
    #[serde(default)]
    pub units_by_race: BTreeMap<String, Vec<String>>,
}

/// An AI profile (T-350, design): the profile an AI seat plays with, named by ID. T-097 adds the
/// personalities and objectives the setup rolls from (AI-01, AI-05, AI-06; design). A profile
/// with neither list keeps its wizards without a personality or objective.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiProfile {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description.
    #[serde(default)]
    pub desc_key: Option<String>,
    /// The personalities, in roll order. Empty: no personality is rolled.
    #[serde(default)]
    pub personalities: Vec<AiPersonality>,
    /// The objectives, in roll order. Empty: no objective is rolled.
    #[serde(default)]
    pub objectives: Vec<AiObjective>,
    /// What the AI's city production planner reads (AI-02, AI-06, T-099). Absent: the AI builds
    /// nothing by itself.
    #[serde(default)]
    pub build: Option<AiBuild>,
    /// What the AI's combat spell scoring reads (CMB-29, T-094a1). Absent: it casts no spell.
    #[serde(default)]
    pub combat: Option<AiCombat>,
    /// What the AI's research and overland casting read (AI-02, DIP-06, T-101). Absent: it picks
    /// the cheapest offered spell and casts nothing.
    #[serde(default)]
    pub magic: Option<alloc::boxed::Box<AiMagic>>,
    /// What the AI's hire decisions and treaty proposals read (AI-02, DIP-04, T-101a). Absent: it
    /// declines offers and proposes nothing.
    #[serde(default)]
    pub initiative: Option<AiInitiative>,
    /// What the AI's military planner reads (AI-08, DIP-06, T-822a). Absent: default zeroes.
    #[serde(default)]
    pub military: Option<alloc::boxed::Box<AiMilitary>>,
}

/// The AI's military thresholds and raze scoring (AI-08, DIP-06, T-100..T-100b, T-822a).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiMilitary {
    #[serde(default)]
    pub garrison_min: u32,
    #[serde(default)]
    pub capital_garrison_min: u32,
    #[serde(default)]
    pub annoyed_unit_pct: i64,
    #[serde(default)]
    pub annoyed_city_pct: i64,
    #[serde(default)]
    pub warlike_pct: i64,
    #[serde(default)]
    pub jihad_pct: i64,
    #[serde(default)]
    pub site_radius: i64,
    #[serde(default)]
    pub site_clear_pct: i64,
    #[serde(default)]
    pub max_stack: u8,
    #[serde(default)]
    pub retreat_pct: i64,
    #[serde(default)]
    pub retreat_chance_pct: i64,
    #[serde(default)]
    pub raze: AiRaze,
}

/// The AI's raze-or-keep scoring weights (`conquest.razeOrOccupy`, T-072a, design).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiRaze {
    #[serde(default)]
    pub maniacal: i64,
    #[serde(default)]
    pub ruthless: i64,
    #[serde(default)]
    pub aggressive: i64,
    #[serde(default)]
    pub chaotic: i64,
    #[serde(default)]
    pub peaceful: i64,
    #[serde(default)]
    pub lawful_related: i64,
    #[serde(default)]
    pub lawful_unrelated: i64,
    #[serde(default)]
    pub few: i64,
    #[serde(default)]
    pub few_survivors: u32,
    #[serde(default)]
    pub chaotic_floor: i64,
}

/// The AI's research and overland casting priority lists (AI-02, DIP-06, T-101): each list holds
/// spell categories (a record's `category`, also matching `<category> (...)`), best first.
#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiMagic {
    /// The categories the AI researches first, best first. Offered spells of unlisted categories
    /// come last, the cheapest first.
    #[serde(default)]
    pub research: Vec<String>,
    /// The categories the AI casts overland, best first. Unlisted categories are never cast.
    #[serde(default)]
    pub cast: Vec<String>,
    /// Categories cast at most once (enchantments the AI keeps up): a finished cast is not repeated.
    #[serde(default)]
    pub once: Vec<String>,
    /// The categories of spells cast against a hostile wizard (curses), best first. They are cast
    /// before the `cast` list while a wizard at or above `curseHostility` has a city in sight.
    #[serde(default)]
    pub curse: Vec<String>,
    /// The lowest hostility level (2 Annoyed, 3 Warlike, 4 Jihad) at which the AI curses a wizard.
    #[serde(default)]
    pub curse_hostility: u8,
    /// Maximum turns an overland cast may take against current mana + skill (0 defaults to 10).
    #[serde(default)]
    pub max_cast_turns: u32,
}

/// The AI's hire decisions for offers it is asked about, and when it proposes treaties (AI-02,
/// DIP-04, T-101a). Numbers mirror the offers phase's own AI branch (`aiHeroGoldPct` and the
/// mercenary rule), so a seat the AI takes over decides as an AI wizard would.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiInitiative {
    /// A hero is hired when its fee is at most this percent of the AI's gold.
    #[serde(default)]
    pub hero_gold_pct: i64,
    /// Mercenaries are hired from this turn on...
    #[serde(default)]
    pub mercenary_min_turn: u32,
    /// ...while the AI's gold divided by this covers the price. 0 never hires them.
    #[serde(default)]
    pub mercenary_gold_divisor: i64,
    /// A merchant item offer is bought when its price is at most this percent of gold (0 declines).
    #[serde(default)]
    pub merchant_gold_pct: i64,
    /// Turns between two treaty proposals to the same human. 0 proposes nothing.
    #[serde(default)]
    pub proposal_cooldown: u32,
    /// Added to the treaty's minimum DP before the AI proposes it.
    #[serde(default)]
    pub proposal_margin: i64,
}

/// The weights of the AI's combat spell scoring (CMB-29, T-094a1): each castable spell is scored
/// from its effects against the battle, the best score above `minScore` is cast, at most one a
/// turn. All values are whole numbers; a missing weight is 0.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiCombat {
    /// Per hit of direct damage that lands on the target (capped by the target's hits left).
    #[serde(default)]
    pub damage: i64,
    /// Extra for each enemy unit the damage kills, times the unit's strength (figures x hits).
    #[serde(default)]
    pub kill: i64,
    /// Per point of a friendly unit's stat buff, times the unit's figures.
    #[serde(default)]
    pub buff: i64,
    /// Per point of an enemy unit's stat debuff, times the unit's figures.
    #[serde(default)]
    pub debuff: i64,
    /// For an ability or a plain enchantment on a friendly unit, times its figures.
    #[serde(default)]
    pub ability: i64,
    /// For a battlefield enchantment.
    #[serde(default)]
    pub battlefield: i64,
    /// Per 10 points of cost of a summoned unit.
    #[serde(default)]
    pub summon: i64,
    /// Taken off the score per mana the spell costs.
    #[serde(default)]
    pub mana: i64,
    /// Percent added to buff scores while the AI's side defends.
    #[serde(default)]
    pub defending_pct: i64,
    /// Percent added to damage scores for each enemy unit already hurt, as a share of its hits.
    #[serde(default)]
    pub damaged_pct: i64,
    /// No spell is cast when the best score is not above this.
    #[serde(default)]
    pub min_score: i64,
}

/// The build data of an AI profile (AI-02, AI-06, T-099; standard `core rules`). Category names are
/// `projects`, `gold`, `religion`, `research`, `military`, `production`, `food` and `navy` for
/// buildings; objectives' `buildBumps` also take `combatUnit` and `builder`.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiBuild {
    /// The base weight of a building category.
    #[serde(default)]
    pub base: BTreeMap<String, i64>,
    /// The category of a building, by building ID. A building not listed is a `projects` building.
    #[serde(default)]
    pub categories: BTreeMap<String, String>,
    /// Buildings picked outright by garrison: the item at position `i` once more than `i` units
    /// stand in the city and the building is not built (Barracks, Builders' Hall, Shrine, Smithy,
    /// Granary).
    #[serde(default)]
    pub forced: Vec<String>,
    /// The Trade Goods build item.
    #[serde(default)]
    pub trade_goods: Option<String>,
    /// The Housing build item (weighs double in a city of fewer than 5 citizens).
    #[serde(default)]
    pub housing: Option<String>,
    /// The City Walls build item (prioritized by AI cities once prerequisites are met).
    #[serde(default)]
    pub city_walls: Option<String>,
    /// The tax an AI wizard sets by its gold reserve. Absent: it keeps its tax.
    #[serde(default)]
    pub tax: Option<AiTax>,
    /// Where settlers found cities. Absent: the AI's settlers stay where they are.
    #[serde(default)]
    pub settle: Option<AiSettle>,
}

/// How the AI picks a site for a city (T-099): the best square within `radius` of the settler whose
/// 21-square catchment holds at least `minLand` land squares (`poorMinLand` for an objective that
/// settles poor sites too, standard's Expansionist).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiSettle {
    pub radius: i64,
    pub min_land: i64,
    pub poor_min_land: i64,
}

/// An AI wizard's tax choice by gold reserve (T-099). The steps are the ruleset's tax steps.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiTax {
    /// Below this gold the wizard taxes at `highStep`.
    pub low_gold: i64,
    /// Above this gold the wizard taxes at `lowStep`.
    pub high_gold: i64,
    pub low_step: i64,
    pub normal_step: i64,
    pub high_step: i64,
}

/// The power split an objective prefers, in per mille; the three add up to 1000 (T-099).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiSplit {
    pub mana: i64,
    pub research: i64,
    pub skill: i64,
}

/// One AI personality (AI-01, AI-05): its personality modifier and the weights the setup roll
/// reads. A weight table is keyed by realm record ID (the wizard's primary realm picks the row)
/// or wizard_trait record ID (each wizard_trait the wizard holds adds its weight).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiPersonality {
    /// The short key the rules read it by (`maniacal`, `lawful`, ...): the keys of the `dip.*`
    /// constants (`dip.base.<key>`, `dip.war.personality.<key>`).
    pub id: String,
    /// The personality modifier (PM) of the hostility check (AI-05): Peaceful +20, Maniacal -50.
    pub modifier: i64,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description.
    #[serde(default)]
    pub desc_key: Option<String>,
    /// The weight by primary realm ID; a realm not listed weighs 0.
    #[serde(default)]
    pub realm_weights: BTreeMap<String, i64>,
    /// The weight each wizard_trait the wizard holds adds, by wizard_trait ID.
    #[serde(default)]
    pub wizard_trait_weights: BTreeMap<String, i64>,
    /// Realms whose primary wizards never roll this personality (weight forced to 0).
    #[serde(default)]
    pub barred_realms: Vec<String>,
}

/// One AI objective (AI-01, AI-06): weights like [`AiPersonality`]'s.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiObjective {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description.
    #[serde(default)]
    pub desc_key: Option<String>,
    /// The weight by primary realm ID; a realm not listed weighs 0.
    #[serde(default)]
    pub realm_weights: BTreeMap<String, i64>,
    /// The weight each wizard_trait the wizard holds adds, by wizard_trait ID.
    #[serde(default)]
    pub wizard_trait_weights: BTreeMap<String, i64>,
    /// How this objective bends the city production weights (AI-06, T-099): the bump of a
    /// category, added to a building category's base weight, or (`combatUnit`, `builder`) the
    /// `(bump + 10) / 10` scale of combat units and of settlers and engineers.
    #[serde(default)]
    pub build_bumps: BTreeMap<String, i64>,
    /// The power split this objective prefers. Absent: the wizard keeps its split.
    #[serde(default)]
    pub split: Option<AiSplit>,
    /// Whether this objective settles poor sites too (`build.settle.poorMinLand`).
    #[serde(default)]
    pub settles_poor_sites: bool,
}

/// A new-game difficulty (SET-02, T-056). `index` orders the levels from the easiest; the starting
/// gold is the human wizard's. Later fields hold the AI modifiers (T-097).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Difficulty {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub index: u32,
    pub starting_gold: i64,
    /// The outpost growth percentage of AI outposts (and the human's with the core flag), 100
    /// for none (AI-03, design). Absent means 100.
    #[serde(default)]
    #[serde(rename = "outpostPercent")]
    pub outpost_pct: Option<i64>,
    /// The multipliers an AI wizard's cities take at this difficulty (AI-09, T-097b). Absent: all
    /// 100 percent.
    #[serde(default)]
    pub ai_city: Option<AiCityPercents>,
    /// What an AI wizard starts with at this difficulty (AI-10, WLD-31, T-097b1). Absent: 11
    /// picks, no extra spells, any race.
    #[serde(default)]
    pub ai_start: Option<AiStart>,
}

/// What AI wizards start with at one difficulty (AI-10, WLD-31).
#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiStart {
    /// The picks an AI wizard spends: 11 up to Normal, 13 on Hard, 15 on Impossible. Absent: 11.
    #[serde(default)]
    pub picks: Option<i64>,
    /// Spells added to an AI wizard's known spells by its primary realm ID (Hard and Impossible).
    #[serde(default)]
    pub extra_spells: BTreeMap<String, Vec<String>>,
    /// The races AI wizards that are not Lunarias may start as. Empty: any.
    #[serde(default)]
    pub races: Vec<String>,
    /// Added to the target value of the human's cities when the AI picks what to attack (+5 Hard,
    /// +10 Impossible). Absent: 0.
    #[serde(default)]
    pub target_bonus: Option<i64>,
    /// The realms the extra picks may add books to; with none, extra picks are not spent.
    #[serde(default)]
    pub fill_realms: Vec<String>,
}

/// The percentages an AI wizard's cities take at one difficulty (AI-03, AI-09; the spec tab "AI &
/// diplomacy", "Difficulty multipliers"). Each is a whole percent; 100 or absent means no change.
/// Neutral cities never take them. The outpost growth percentage is `outpostPercent` on the record.
#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct AiCityPercents {
    /// Population growth.
    #[serde(default)]
    pub pop_growth_percent: Option<i64>,
    /// City production.
    #[serde(default)]
    pub production_percent: Option<i64>,
    /// City gold.
    #[serde(default)]
    pub gold_percent: Option<i64>,
    /// Mana (magic power): nodes and the cities' power.
    #[serde(default)]
    pub mana_percent: Option<i64>,
    /// City food produced.
    #[serde(default)]
    pub food_percent: Option<i64>,
    /// Research the buildings give.
    #[serde(default)]
    pub research_percent: Option<i64>,
    /// Building gold upkeep.
    #[serde(default)]
    pub building_upkeep_percent: Option<i64>,
    /// Unit gold upkeep.
    #[serde(default)]
    pub unit_gold_upkeep_percent: Option<i64>,
}

/// A banner colour a wizard picks (SET-14, T-056). `index` is the palette order: the AI wizards
/// take the first colours the human did not pick. `colour` is `#rrggbb`.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Banner {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub index: u32,
    pub colour: String,
}

/// The turn pipeline's phases (architecture §7, design). A phase with no anchor belongs to the
/// base list; a phase with `before` or `after` is inserted into it. Phases name their rule function
/// by its registered name, so this record holds no expressions.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct TurnPipeline {
    pub id: String,
    /// Where the values came from. Optional for old content; test content sets `"test"`.
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub phases: Vec<TurnPhase>,
}

/// One phase of a turn pipeline record.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct TurnPhase {
    /// The phase ID. Its event is `phase.<id>`.
    pub id: String,
    /// The rule function that runs it, by its registered name. A window phase and the host's
    /// `autosave` checkpoint have none (empty).
    #[serde(default)]
    pub rule: String,
    /// A window (T-802): the host opens it for its AI seats instead of running a rule.
    #[serde(default)]
    pub window: bool,
    /// The rule of a window's neutral step, run once its AI seats are done. Only a
    /// window may name one.
    #[serde(default)]
    pub neutral: Option<String>,
    /// Insert this phase just before the named phase.
    #[serde(default)]
    pub before: Option<String>,
    /// Insert this phase just after the named phase.
    #[serde(default)]
    pub after: Option<String>,
}

/// The schema files of the current schema version, committed under `data/schemas/<version>/`: the
/// union of all records, then one per type.
/// Generated from the Rust types, so a changed type without a regenerated file fails the drift test.
pub fn schema_files() -> Vec<(&'static str, String)> {
    fn text<T: JsonSchema>() -> String {
        let schema = schemars::schema_for!(T);
        let mut out = serde_json::to_string_pretty(&schema).expect("schema serialises");
        out.push('\n');
        out
    }
    alloc::vec![
        ("record.json", text::<Record>()),
        ("unit.json", text::<Unit>()),
        ("race.json", text::<Race>()),
        ("building.json", text::<Building>()),
        ("terrain.json", text::<Terrain>()),
        ("ruleConstants.json", text::<RuleConstants>()),
        ("turnPipeline.json", text::<TurnPipeline>()),
        ("startingCity.json", text::<StartingCity>()),
        ("aiProfile.json", text::<AiProfile>()),
        ("difficulty.json", text::<Difficulty>()),
        ("banner.json", text::<Banner>()),
        ("realm.json", text::<Realm>()),
        ("wizard_trait.json", text::<WizardTrait>()),
        ("site.json", text::<Site>()),
        ("spell.json", text::<Spell>()),
        ("spellRanks.json", text::<SpellRanks>()),
        ("special.json", text::<Special>()),
        ("ability.json", text::<Ability>()),
        ("experienceTable.json", text::<ExperienceTable>()),
        ("event.json", text::<Event>()),
        ("itemType.json", text::<ItemType>()),
        ("itemPower.json", text::<ItemPower>()),
        ("prefabItem.json", text::<PrefabItem>()),
        ("cityNames.json", text::<CityNames>()),
    ]
}

/// Whether an event is a one-off (`instant`) or stays on as a timed condition (`condition`), EVT-01.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum EventKind {
    Instant,
    Condition,
}

/// Who an event may pick as its victim (EVT-04). `None` means the event has no victim.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum EventVictim {
    #[default]
    None,
    /// A wizard, chosen by a lottery on the Astrologer total (EVT-04).
    Wizard,
}

/// A random event (EVT-01 to EVT-08, T-102). Effects and the end trigger stay as JSON until the
/// effect records (T-103 and later) read them; the framework only checks the shape of this record.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Event {
    pub id: String,
    /// Where the values came from. Optional for old content; test content sets `"test"`.
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    /// `instant` or `condition`. Named apart from the record's `kind` member (JSON `eventKind`).
    pub event_kind: EventKind,
    /// Relative weight in the type lottery (EVT-04).
    pub weight: u32,
    /// Good events lean toward trailing wizards, bad ones toward the leader (EVT-01).
    pub good: bool,
    /// The victim rule. Absent means none.
    #[serde(default)]
    pub victim: EventVictim,
    /// Events in the same group never run together. Absent means no group.
    #[serde(default)]
    pub exclusivity_group: Option<String>,
    /// First turn the event may fire on (EVT-05). Absent means turn 0.
    #[serde(default)]
    pub minimum_turn: u32,
    /// The effects, as content JSON until the effect records read them.
    #[serde(default)]
    pub effects: Vec<serde_json::Value>,
    /// How a condition ends (EVT-06), as content JSON. Absent for instant events.
    #[serde(default)]
    pub end_trigger: Option<serde_json::Value>,
}

/// A spellbook realm (SET-09, T-057). Realms named in `exclusiveWith` cannot be held with this one.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Realm {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    /// `realm` IDs that may not be held together with this one.
    #[serde(default)]
    pub exclusive_with: Vec<String>,
}

/// A wizard wizard_trait (SET-08, SET-12, T-057). It costs `picks`; `requires` is a boolean expression
/// over the wizard's book counts and wizard_traits, absent when it has no prerequisite. A key
/// with `-` is named with `_`: `books.death_magic` is `core:realm/death-magic`.
/// `skillBonus` is added to the starting casting skill (SET-16, Grand Magus).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct WizardTrait {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub picks: u32,
    #[serde(default)]
    pub requires: Option<String>,
    #[serde(default)]
    pub skill_bonus: i64,
    /// Percentages the wizard_trait takes off the mana cost of matching casts (MAG-12, design). Empty
    /// when it takes none.
    #[serde(default)]
    pub cast_cost: Vec<CastReduction>,
    /// Numeric effects beyond `castCost` and `skillBonus` (SET-08, T-825), by effect name (see
    /// the wizard_trait table of the spec): percentages are whole numbers (`-50` is a halving), a flag
    /// is 1. Empty when there are none. The rule that reads a key is named in the spec's
    /// requirement; the record only carries the number.
    #[serde(default)]
    pub effects: BTreeMap<String, i64>,
    /// `spell` IDs the wizard starts knowing with the wizard_trait (Artificer). Empty: none.
    #[serde(default)]
    pub start_spells: Vec<String>,
}

/// A premade wizard the new-game screen offers (SET-07, T-125h; content kind `wizardPreset`).
/// `books` gives each realm ID with its book count and `wizard_traits` the wizard_trait IDs it takes. The
/// portrait is a skin key (`wizard/<slug>/portrait`), not a file.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct WizardPreset {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    pub portrait: String,
    /// `realm` IDs with their book counts.
    #[serde(default)]
    pub books: BTreeMap<String, u32>,
    /// `wizard_trait` IDs the wizard starts with.
    #[serde(default)]
    pub wizard_traits: Vec<String>,
}

/// One percentage a wizard_trait takes off the casting cost of the casts its scope names (MAG-12).
/// `percent` is positive: 15 takes 15% off.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct CastReduction {
    pub percent: i64,
    pub scope: CastScope,
}

/// Which casts a cast-cost reduction applies to (MAG-12): every spell of one realm (a realm
/// mastery, Runemaster for Arcane), every summoning spell (Summoner) or every item spell (Artificer).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub enum CastScope {
    /// A `realm` ID.
    Realm(String),
    Summon,
    Item,
}

/// A spell's rarity (MAG-01, MAG-02). Ordered from the most common to the rarest.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub enum Rarity {
    Common,
    Uncommon,
    Rare,
    VeryRare,
}

/// A spell (MAG-03, T-080; content kind `spell`). `realm` is a `realm` ID and `rarity` says how
/// many spells of its realm share its rank. Costs are mana: `overlandCost` and `combatCost` are
/// absent when the spell has no such cast. Values the spec tabs do not give are absent.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Spell {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    /// A `realm` ID.
    pub realm: String,
    pub rarity: Rarity,
    /// The spell's category as the spec names it, such as `unit enchantment`. Free text until
    /// the spell rules read it (T-081 and later).
    pub category: String,
    /// Mana to research the spell. Absent: the spec tabs do not give it.
    #[serde(default)]
    pub research_cost: Option<u32>,
    /// Mana to cast overland. Absent: the spell is not cast overland.
    #[serde(default)]
    pub overland_cost: Option<u32>,
    /// Mana to cast in battle. Absent: the spell is not cast in battle.
    #[serde(default)]
    pub combat_cost: Option<u32>,
    /// Mana per turn while the spell is in force (MAG-14). Absent means none.
    #[serde(default)]
    pub upkeep: Option<u32>,
    /// The target type, such as `unit` or `city`. Absent means no target.
    #[serde(default)]
    pub targets: Option<String>,
    /// Effect IDs the spell applies, in order. Read by the spell rules (T-081 and later).
    #[serde(default)]
    pub effects: Vec<String>,
    /// Resistance bonuses the spell gives its target (CMB-25). Empty means none.
    #[serde(default)]
    pub resistance: Vec<ResistanceBonus>,
    /// A global enchantment (MAG-16, MAG-17): a completed overland cast goes through
    /// `defense::cast_global`. Absent means false.
    #[serde(default)]
    pub global: bool,
    /// An enchantment spell (MAG-14): a completed cast creates its enchantment row. Absent means
    /// false.
    #[serde(default)]
    pub enchantment: bool,
    /// Sight radius a city gets while this city enchantment is on it (WLD-04, Nature's Eye 5).
    /// Absent: 0, none.
    #[serde(default)]
    pub vision_radius: u8,
    /// The experience level index that normal units the city completes start at while this city
    /// enchantment is on it (UNT-04, Altar of Battle 3, Elite). Absent: 0, no grant.
    #[serde(default)]
    pub start_level: u8,
}

/// One row of the spell ranks table (SET-10, SET-11, MAG-02; content kind `spellRanks`). The
/// row applies from `books` books in a realm up to the next row's count; the top row applies to
/// every count above it. The counts are the spells of each rarity that become learnable, and
/// the `start*` counts are the starting spells the player picks from them (SET-11).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct SpellRanks {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    /// The book count this row starts at.
    pub books: u32,
    pub common: u32,
    pub uncommon: u32,
    pub rare: u32,
    pub very_rare: u32,
    /// Starting common picks. Absent means none.
    #[serde(default)]
    pub start_common: u32,
    /// Starting uncommon picks. Absent means none.
    #[serde(default)]
    pub start_uncommon: u32,
    /// Starting rare picks. Absent means none.
    #[serde(default)]
    pub start_rare: u32,
    /// Percent off the research cost of this row's realm (MAG-07, 01-spell-reference). Absent
    /// means none.
    #[serde(default)]
    pub research_cut_pct: u32,
    /// Percent off the casting cost of this row's realm (MAG-12). Absent means none.
    #[serde(default)]
    pub cast_cut_pct: u32,
}

/// One unit ability from the glossary (UNT-04, UNT-06, HER-04; content kind `ability`). `name` is
/// the table's name without the hero marker; `effect` is the table's wording. The engine effect is
/// the ability registry's tag for the ID (T-073), or none until a rule hook exists.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Ability {
    pub id: String,
    /// The ability's name in English, as the spec table gives it.
    pub name: String,
    /// The effect in English, as the spec table words it.
    pub effect: String,
    /// True for hero-only abilities (marked H in the table). Absent means false.
    #[serde(default)]
    pub hero_only: bool,
    /// The bonus of the Super form in percent (hero abilities: 50). Absent means no Super form.
    #[serde(default)]
    pub super_form_bonus_pct: Option<u32>,
    /// Resistance bonuses the ability gives its unit (CMB-25). Empty means none.
    #[serde(default)]
    pub resistance: Vec<ResistanceBonus>,
}

/// One resistance bonus (CMB-25): `bonus` is added to the target's resistance in a roll against
/// an attack of one of the realms in `against`. Absent or empty `against` means every attack.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ResistanceBonus {
    /// Points added to the resistance.
    pub bonus: u32,
    /// Realm IDs of the attacks the bonus applies to. Absent means all attacks.
    #[serde(default)]
    pub against: Vec<String>,
}

/// One level row of an experience table (UNT-04, HER-05; content kind `experienceTable`).
/// Bonuses are the ones the table gives; a dash is absent, which means zero.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExperienceLevel {
    /// The level's name in English, as the table gives it.
    pub name: String,
    /// XP at which the level starts. Absent when the spec does not give it.
    #[serde(default)]
    pub xp: Option<u32>,
    /// Melee bonus. Absent means zero.
    #[serde(default)]
    pub melee: u32,
    /// To-hit bonus. Absent means zero.
    #[serde(default)]
    pub to_hit: u32,
    /// Defence bonus. Absent means zero.
    #[serde(default)]
    pub defence: u32,
    /// Resistance bonus. Absent means zero.
    #[serde(default)]
    pub resistance: u32,
    /// Hit points bonus. Absent means zero.
    #[serde(default)]
    pub hits: u32,
}

/// One experience table: the normal-unit levels or the hero levels, in order.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ExperienceTable {
    pub id: String,
    /// The levels, lowest first.
    pub levels: Vec<ExperienceLevel>,
}

/// The role of a map site (architecture §9, WLD-24 to WLD-26, WLD-32). A node is a magic node,
/// a tower a Planar Tower (a portal pair), a lair an encounter record.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum SiteRole {
    Node,
    Tower,
    Lair,
}

/// One plane's share of a site kind: how many, the power range, and the type rebalance (WLD-24,
/// WLD-25). `typeCap` is the most sites of the first type the plane may hold before converting
/// (WLD-25); `typeFloor` is what each other type is raised to by the conversion.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct PlaneSites {
    pub count: u32,
    pub power_min: u32,
    pub power_max: u32,
    #[serde(default)]
    pub type_cap: Option<u32>,
    #[serde(default)]
    pub type_floor: Option<u32>,
}

/// The minimum distance, in squares, from a site of `of` to a site of this kind.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct SiteSpacing {
    pub of: SiteRole,
    pub min: u32,
}

/// A node type with its roll weight (WLD-25): the die it is rolled on.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct SiteType {
    pub id: String,
    pub weight: u32,
}

/// A site kind's guardians (T-063a; WLD-33 to WLD-37): the budget roll, the realm draw, and the
/// weighted treasure table. Absent on a kind that holds no guardians.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Guardians {
    /// The budget roll `base + step × 1d{sides}`, before the difficulty factor (WLD-33).
    pub budget: GuardianBudget,
    /// The budget roll on Lunarius, when it differs from `budget` (strong and weak lairs, WLD-33).
    /// Absent means `budget` on every plane.
    #[serde(default)]
    pub lunarius_budget: Option<GuardianBudget>,
    /// The realm draw: realm IDs with their weights.
    pub realms: Vec<RealmWeight>,
    /// The d15 treasure table: kinds with their weights (WLD-36).
    pub treasure: Vec<TreasureWeight>,
    /// The rarity of the spell a site always gives first (towers, WLD-37). Absent means none.
    #[serde(default)]
    pub first_spell: Option<u32>,
    /// Sides of the die that draws the rarity of that first spell (towers: 1d4, WLD-37), used
    /// when `firstSpell` is absent. Absent means no die.
    #[serde(default)]
    pub first_spell_die: Option<u32>,
    /// Where a book reward's realm comes from: a realm ID for a fixed realm (dungeon,
    /// keep, ruins: Death; temple: Life), or `uniform` for a uniform colour realm (cave). Absent
    /// means the realm the guardians were drawn from (a node).
    #[serde(default)]
    pub book_realm: Option<String>,
}

/// A lair type (design; WLD-34, WLD-37): the guardian realm draw and the book realm of a lair
/// of this type. Each type is equally likely (a d7 over the lair's types).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct LairType {
    pub id: String,
    /// The guardian realm draw for this type, with its weights.
    pub realms: Vec<RealmWeight>,
    /// The book realm: a realm ID, or `uniform`.
    #[serde(default)]
    pub book_realm: Option<String>,
}

/// A guardian budget formula: `base + step × 1d{sides}`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct GuardianBudget {
    pub base: u32,
    pub step: u32,
    pub sides: u32,
}

/// A realm with its draw weight.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct RealmWeight {
    pub id: String,
    pub weight: u32,
}

/// A treasure kind with its weight in the d15 table (WLD-36).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct TreasureWeight {
    pub kind: TreasureKind,
    pub weight: u32,
}

/// The kinds of treasure a site may give (WLD-36).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub enum TreasureKind {
    Gold,
    Mana,
    Item,
    Prisoner,
    Spell,
    Book,
}

/// A kind of map site (content kind `site`; WLD-11, WLD-24 to WLD-26, WLD-32; design).
/// Nodes give `perPlane` (one entry per plane, in plane order); towers and lairs give `count`
/// over the whole map. `relaxEvery` relaxes the kind's own spacing by one square per that many
/// failed tries (WLD-26).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Site {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    pub role: SiteRole,
    /// Sites of this kind over the map (towers, lairs). Absent means none.
    #[serde(default)]
    pub count: u32,
    /// Per-plane counts and power ranges (nodes).
    #[serde(default)]
    pub per_plane: Vec<PlaneSites>,
    /// Minimum distances to sites of each role.
    #[serde(default)]
    pub spacing: Vec<SiteSpacing>,
    /// Failed tries per square of relaxation of the kind's own spacing. Absent means none.
    #[serde(default)]
    pub relax_every: Option<u32>,
    /// Squares from the top and bottom edge a site must keep (nodes).
    #[serde(default)]
    pub edge_min: Option<u32>,
    /// Node types, first type first (WLD-25); empty for other roles.
    #[serde(default)]
    pub types: Vec<SiteType>,
    /// Configured terrain of the site's tile (towers: grassland, WLD-26). Absent means none.
    #[serde(default)]
    pub terrain: Option<String>,
    /// The site's guardians and treasure (T-063a). Absent means the kind has none.
    #[serde(default)]
    pub guardians: Option<Guardians>,
    /// A lair's types: each lair draws one, uniformly (a d7 over seven), when the map
    /// is made; the type gives its guardian realm and book realm. Empty on other roles.
    #[serde(default)]
    pub lair_types: Vec<LairType>,
}

/// An item type (ITM-01): the slot kind an item of this type takes in a hero, and its base cost.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ItemType {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    /// The slot kind an item of this type occupies, e.g. `test:slot/hand`. Hero classes list the
    /// slot kinds they have (`mysteries_rules_core::items::hero_slots`).
    pub slot: String,
    /// The mana an item of this type costs before its powers are added.
    pub base_cost: u32,
}

/// One effect of an item power on its holder: `bonus` is added to the stat named `stat`
/// (`mysteries_rules_core::items::stat_by_name` names the stats an item can change).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct StatBonus {
    pub stat: String,
    pub bonus: i64,
}

/// An item power (ITM-02): a power an item can carry, its cost and its requirements, and the
/// stat bonuses it gives the holder.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct ItemPower {
    pub id: String,
    /// Catalogue key of the name, in `packages/i18n/en.json` (architecture §11, T-042b).
    #[serde(default)]
    pub name_key: Option<String>,
    /// Catalogue key of the description (architecture §11, T-042b).
    #[serde(default)]
    pub desc_key: Option<String>,
    /// The mana the power adds to an item's cost.
    pub cost: u32,
    /// The realm a wizard needs to forge the power. Absent means any realm.
    #[serde(default)]
    pub realm: Option<String>,
    /// The number of magic books a wizard needs to forge the power. Absent means none.
    #[serde(default)]
    pub min_books: u32,
    /// The stat bonuses the holder gets while it carries the item. Empty means none.
    #[serde(default)]
    pub stats: Vec<StatBonus>,
    /// Set on a numeric stat tier (ITM-02): an item takes one power of a group, the bonus is
    /// written on the forged item, and the stat `attack` follows the item type.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group: Option<String>,
    /// The combat spell record the power lets the holder cast (ITM-06). Absent means none.
    #[serde(default)]
    pub spell: Option<String>,
    /// The casts of `spell` per battle, without the wizard's mana (ITM-06). Zero means none.
    #[serde(default)]
    pub charges: u32,
    /// The `itemType` records this power may be forged onto (ITM-02, T-819). Empty means any item type.
    #[serde(default)]
    pub allowed_on: Vec<String>,
}

/// A Core/modded premade magic relic (ITM-04, ITM-07, WLD-36, EVT-05; T-810a, design).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct PrefabItem {
    pub id: String,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub name_key: Option<String>,
    #[serde(default)]
    pub desc_key: Option<String>,
    /// The `itemType` record this prefab instantiates (e.g. `core:itemType/sword`).
    pub item_type: String,
    /// The `itemPower` records carried by this prefab.
    #[serde(default)]
    pub powers: Vec<String>,
    /// Value in mana/gold used for merchant pricing and lair treasure tiers.
    pub value: u32,
    /// Realm book requirements (`realm -> min books`) needed for this prefab to be offered.
    #[serde(default)]
    pub requires_books: BTreeMap<String, u32>,
    /// Embedded combat spell cast from charges per battle (ITM-06, T-819). Absent means none.
    #[serde(default)]
    pub spell: Option<String>,
    /// Charges per battle for `spell` (ITM-06, T-819). Zero means none.
    #[serde(default)]
    pub charges: u32,
}
