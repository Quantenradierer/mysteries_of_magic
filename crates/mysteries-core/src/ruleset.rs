//! Ruleset values the core reads from content (design, T-031). Wiring, not state: the caller
//! installs them from the loaded content, as it installs phase rules. Not serialised,
//! not hashed; a loader must install them again before any command runs.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_map::path::CostTable;

/// A buildable item from content: a building or a unit (T-034). The gates after `requires` are
/// data (T-069, design): an empty list gates nothing.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Build {
    /// Production points the item costs.
    pub cost: i64,
    /// A unit is created in the city when the build completes; a building is added to its list.
    pub unit: bool,
    /// Buildings that must already be in the city.
    pub requires: Vec<String>,
    /// Races that may build it. Empty: any race. A city with no race may build only items with
    /// no allow-list.
    pub races: BTreeSet<String>,
    /// Races that may not build it, whatever `races` says.
    pub deny_races: BTreeSet<String>,
    /// Terrain codes the city's own tile must have, one of them. Empty: any terrain.
    pub needs_tile: BTreeSet<u8>,
    /// Terrain codes one of the eight neighbouring tiles must have, one of them. Empty: any.
    pub needs_adjacent: BTreeSet<u8>,
    /// Terrain codes one square of the city's catchment must have, one of them. Empty: any.
    pub needs_catchment: BTreeSet<u8>,
    /// Buildings this one replaces: once it is in a city, these may not be built there.
    pub replaces: BTreeSet<String>,
    /// A unit with the founds-city grant: its Build Outpost order founds a city (CTY-01, design).
    pub founds_city: bool,
    /// Population a city loses when it completes this unit (CTY-05). Zero for no cost.
    pub population_cost: i64,
    /// A special item (Trade Goods; CTY-11, design): it never joins the
    /// city's building list, so it may be built again, and it cannot be bought (CTY-13).
    pub special: bool,
    /// A building may be sold (CTY-15, design). Units and special items are never sold.
    pub sellable: bool,
    /// The divisor of this building's sale refund (City Walls: 6). `None`: the ruleset's
    /// `SellRules::divisor`.
    pub sell_divisor: Option<i64>,
}

/// The component keys of a city the build and farmers commands read and write. The
/// caller sets them from the base ruleset's keys, as it sets everything else here.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct CityKeys {
    /// The population, a whole number of citizens.
    pub population: String,
    /// The farmers, a whole number at most the population.
    pub farmers: String,
    /// The buildings in the city, a list of building IDs.
    pub buildings: String,
    /// The item the city builds next, a build ID; absent when nothing is set.
    pub build: String,
    /// The race ID the city's citizens belong to (T-069). Empty: the city has no race key.
    pub race: String,
    /// The plane the city stands on, a whole number; absent means plane 0. Empty: plane 0.
    pub plane: String,
    /// The houses of an outpost, a whole number (CTY-02). An outpost is a city row with this
    /// component and no population. Empty: the ruleset has no outposts.
    pub houses: String,
    /// The production the city has stocked toward its build, a whole number (T-034). Empty: the
    /// city has no stock key, so nothing can be bought.
    pub stock: String,
    /// The component that marks a capital (T-841). When a wizard becomes a city's owner at setup,
    /// the unowned units standing in a city with this component become the wizard's. Empty: none do.
    pub capital: String,
}

/// Buy price bands (CTY-13, ECO-04, design), in multiples of the remaining cost. Nothing invested
/// costs `empty` times; below `high_num / high_den` of the total cost invested it costs `low`
/// times; from there on, `high` times.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct BuyRules {
    pub empty: i64,
    pub low: i64,
    pub high: i64,
    pub high_num: i64,
    pub high_den: i64,
}

/// Sale refunds (CTY-15, design): the cost divided by `divisor`, at least `minimum` gold.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct SellRules {
    pub divisor: i64,
    pub minimum: i64,
}

/// A unit record's combat profile (design, AT-NFR-02): figures, hit points per figure, melee and
/// defence points per figure. A battle reads it for a unit whose type is set (see `unit_type_key`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct UnitProfile {
    pub figures: u8,
    pub hits: u8,
    pub melee: u8,
    pub defence: u8,
    /// Bonus points added to each attack point's to-hit chance (UNT-01, design). Zero: none.
    pub to_hit: u8,
    /// Bonus points added to each defence point's to-block chance (UNT-01, design). Zero: none.
    pub to_defend: u8,
    /// Strength of the unit record's ranged attack per figure (T-089e). Zero: no ranged attack.
    /// A battle deploys a unit with a non-zero value as ranged when its `combat.ranged` component
    /// is absent.
    pub ranged: u8,
    /// Shots per figure per battle from the record's ranged attack (T-197). Zero: none. A battle
    /// gives a unit with no `combat.ammo` component this many shots.
    pub ammo: u8,
    /// Whether the record's ranged attack is magical (`RangedKind::Magic`), so it ignores
    /// long-range distance penalties (CMB-09).
    pub ranged_magic: bool,
    /// The record's resistance, the base of a resistance roll against this unit (CMB-25, T-203).
    /// Zero: none. Written to the setup only when non-zero, so setups without it keep their bytes.
    pub resistance: u8,
}

/// The battle fame rules (CMB-27, ECO-14, T-092a1), from `ruleConstants`.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct BattleFame {
    /// Enemy units that must die for the winner to gain 1 fame (`fameKills`, 4).
    pub kills: u32,
    /// The loser loses 1 fame in a battle with that many kills if its fame is above this
    /// (`fameLoserAbove`, 20).
    pub loser_above: i64,
    /// A dead enemy unit of at least this cost gives the winner 1 more fame (`fameExpensiveCost`,
    /// 600).
    pub expensive_cost: u32,
    /// The XP at which each hero level above the first starts (`xpHero1` to `xpHero8`).
    pub hero_levels: Vec<i64>,
}

/// The flee rules (CMB-04, T-092b), from `ruleConstants` and the spell records.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct FleeRules {
    /// Percent chance a fleeing normal or summoned unit is lost (`fleeLossNormal`, 50).
    pub normal_pct: u8,
    /// Percent chance a fleeing hero is lost (`fleeLossHero`, 25).
    pub hero_pct: u8,
    /// A human wizard loses no fleeing unit when the game's difficulty index is at most this
    /// (`fleeProtectedUpTo`, 1: Intro and Easy). AI and neutral units always roll.
    pub protected_up_to: i64,
}

/// The strategic combat formula's constants (CMB-30, T-093b), from `ruleConstants` (`strategic*`)
/// and the unit records. Wiring, not saved. With none, no battle takes the strategic path.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct StrategicRules {
    /// Effective hits per hit point before the defence scale (`strategicHitScale`, 3).
    pub hit_scale: i64,
    /// Percent of the hits that count at defence 0, 1, 2, ... (`strategicDefencePct0` to `3`:
    /// 50, 60, 70, 80). A defence past the table uses the square rule below.
    pub defence_pct: Vec<i64>,
    /// Past the table the percent is `(defence - offset)^2 * square_pct / 100 * 100 / 100`, that
    /// is `(defence - offset)^2 * square_pct` percent (`strategicDefenceOffset` 2,
    /// `strategicDefenceSquarePct` 50).
    pub defence_offset: i64,
    pub defence_square_pct: i64,
    /// Strength per figure at melee or ranged strength 1, 2, ... as numerator and denominator
    /// (`strategicStrengthNum1` and `Den1` to `3`: 40/7, 40/3, 80/3).
    pub low_strength: Vec<(i64, i64)>,
    /// Past the table: `per_point * (strength - offset)` per figure (`strategicStrengthPerPoint`
    /// 20, `strategicStrengthOffset` 2).
    pub strength_per_point: i64,
    pub strength_offset: i64,
    /// Strength a unit's ability adds per figure to its melee strength, by ability ID. Set from the
    /// `strategicMelee.<ability>` keys of `ruleConstants` (CMB-30, T-824); an ability with no key
    /// adds nothing.
    pub melee_terms: BTreeMap<String, i64>,
    /// What a throw or a breath counts in melee strength, in percent of a melee attack of the same
    /// strength (`strategicThrownPct`, 150 as in standard; CMB-30). It never counts as ranged strength.
    pub thrown_pct: i64,
    /// Melee strength a gaze adds once per unit, whatever its figures, by ability ID. Set from the
    /// `strategicGaze.<ability>` keys (standard: 300 a gaze, 1200 for the Rift Fiend's three; CMB-30).
    pub gaze_terms: BTreeMap<String, i64>,
    /// As `melee_terms`, for ranged strength, from the `strategicRanged.<ability>` keys.
    pub ranged_terms: BTreeMap<String, i64>,
    /// Most ranged rounds (`strategicRangedRounds`, 3).
    pub ranged_rounds: u8,
    /// Ranged rounds run while a side's ranged strength is above this, and melee rounds while both
    /// sides' melee strength is above it (`strategicThreshold`, 10).
    pub threshold: i64,
    /// Percent added to every term of an AI wizard in a battle with no human (`strategicAiBonusPct`,
    /// 50).
    pub ai_bonus_pct: i64,
    /// The spell attack a wizard adds each round, in percent of the mana it spends that round
    /// (`strategicSpellPct`). The mana spent is the wizard's casting skill, or what mana it has.
    pub spell_pct: i64,
    /// Healing strength per round, in percent of a side's hits (`strategicHealPct`, CMB-30).
    pub heal_pct: i64,
    /// Book-based spell attack per book, in percent of the wizard's casting skill
    /// (`strategicBookSpellPct`, CMB-30).
    pub book_spell_pct: i64,
    /// Defence a city wall adds to units in the city block (`strategicWallDefence`, CMB-30).
    pub wall_defence: i64,
    /// Strength scale per unit level, in percent (`strategicLevelPct`, CMB-30).
    pub level_pct: i64,
    /// Strength scale per weapon grade above 0, in percent (`strategicGradePct`, CMB-30).
    pub grade_pct: i64,
    /// Strength scale per equipped hero item, in percent (`strategicItemPct`, CMB-30).
    pub item_pct: i64,
    /// Strength scale per unit enchantment, in percent (`strategicEnchantPct`, CMB-30).
    pub enchant_pct: i64,
    /// The cap on a wizard's spell attack, in percent of its mana reserve
    /// (`strategicManaCapPct`, CMB-30).
    pub mana_cap_pct: i64,
    /// Most rounds the melee phase runs before the sides are left as they stand
    /// (`strategicMeleeRounds`, a bound only: the formula ends far sooner).
    pub melee_rounds: u32,
}

/// What a hero record needs from a wizard (HER-09, T-818): its cost, from which the fame needed
/// follows, and the books of each realm.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct HeroRequirement {
    /// The record's cost.
    pub cost: i64,
    /// Books of each realm the wizard must hold.
    pub books: BTreeMap<String, i64>,
}

/// A hero record's random abilities (T-076c, HER-04): a hire or a freed prisoner adds `picks`
/// abilities drawn without repeats from `table`, after the fixed ones.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct HeroRandom {
    /// The abilities the random picks are drawn from.
    pub table: Vec<String>,
    /// How many random abilities one hero gets.
    pub picks: u8,
}

/// A unit record's movement profile and carry capacity (UNT-01, UNT-09, design). Absent from the
/// ruleset: walking, carries nothing.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct UnitMovement {
    /// The movement profile the unit walks or sails with: `walking` or `sailing`. Empty: walking.
    pub profile: String,
    /// Land units a ship of this record carries (UNT-09). Zero: the unit carries nothing.
    pub capacity: u8,
    /// Base overland movement allowance in half points (e.g. 4 for 2 MP). `None`: use `move_points`.
    pub moves: Option<u16>,
}

/// Half-point costs of roads and enchanted roads (WLD-07, design). Set from content.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct RoadCosts {
    /// Cost of entering a road tile, at most the terrain's own cost.
    pub road: u8,
    /// Cost of entering an enchanted road tile (0 in core).
    pub enchanted: u8,
}

/// One flat stat change an enchantment gives its unit in battle (T-654). `stat` is the stat's
/// content name (`unitMelee`, `unitDefence`, `toHit`, `toBlock`); `amount` is added (negative takes
/// away).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct EnchantBonus {
    pub stat: String,
    pub amount: i64,
}

/// Values from `ruleConstants` and terrain records that move and vision rules read.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Ruleset {
    /// Whether the end-of-turn phases that process wizards one by one use a seeded seat order
    /// rotated each turn (architecture §7 rule 4, design). Set by `mysteries_persist::initial_state`
    /// from the game's turn mode, so it is wiring, not state. False: ascending wizard ID order.
    pub seat_rotation: bool,
    /// Refuses phase-0 toy commands (`Spawn`, `Move`, `Roll`) in non-toy rulesets.
    /// `false` in `Ruleset::default()` so phase-0 and unit tests keep working; set to `true` by
    /// content-built rulesets (`mysteries-persist`).
    pub forbid_toy_commands: bool,
    /// Turns between the Continue saves (SYS-04, `ruleConstants` `autosaveInterval`). The autosave
    /// phase takes one when the turn it opens is a multiple of this. 0: no autosave. Wiring, set by
    /// the caller, not state.
    pub autosave_every: u32,
    /// The component a unit keeps its unit record's ID in (T-047a). Empty: no unit has a type.
    /// The caller sets it, as it sets `city_keys`.
    pub unit_type_key: String,
    /// Combat profiles by unit record ID (T-047a). A battle reads a typed unit's profile when
    /// the unit has no combat component of its own.
    pub unit_profiles: BTreeMap<String, UnitProfile>,
    /// The unit record a `Spawn` types its unit with, until units are made from records
    /// (T-073). Empty: a spawned unit has no type.
    pub spawn_type: String,
    /// Buildable items by build ID (T-034).
    pub builds: BTreeMap<String, Build>,
    /// Where a city keeps the components the build and farmers commands read (T-034).
    pub city_keys: CityKeys,
    /// Movement cost per profile and terrain code, in half points. Terrain not set is
    /// closed to the profile.
    pub move_costs: CostTable,
    /// Food yield in tenths per terrain code (WLD-06), populated from content for AI site
    /// evaluation. Empty when content provides no terrain food table.
    pub terrain_food_tenths: BTreeMap<u8, i64>,
    /// Road costs (WLD-07). `None`: roads change no movement.
    pub road_costs: Option<RoadCosts>,
    /// Turns of Build Road work a road takes on one tile, by terrain code. A terrain
    /// not listed takes the default below. Set from content.
    pub road_turns: BTreeMap<u8, u8>,
    /// The Build Road turns of a terrain with no table row (the Core grassland value).
    pub road_turns_default: u8,
    /// Turns of Purify work that remove a tile's corruption (UNT-07, design), by terrain code.
    /// A terrain not listed takes the default below.
    pub purify_turns: BTreeMap<u8, u8>,
    /// The Purify turns of a terrain with no table row (the Core value).
    pub purify_turns_default: u8,
    /// Unit records that may build roads: the grant of the Construction trait.
    pub builders: BTreeSet<String>,
    /// Unit records that may purify: the grant of the Purify trait.
    pub purifiers: BTreeSet<String>,
    /// Movement profile and carry capacity by unit record ID (T-075, design). A record not
    /// listed walks and carries nothing. Units with no type walk.
    pub unit_movement: BTreeMap<String, UnitMovement>,
    /// Ability IDs each unit record has, by record ID (UNT-06, design). Wiring like
    /// `unit_movement`: a record not listed has none, and it is not saved in the state.
    pub unit_abilities: BTreeMap<String, Vec<String>>,
    /// The realm record ID of each unit record that has one (creatures; `unit.realm` in content),
    /// by record ID. Chaos Surge reads it (T-136a1). Wiring like `unit_abilities`: not saved in the
    /// state, and a record not listed has no realm.
    pub unit_realms: BTreeMap<String, String>,
    /// Numbers ability IDs need from a unit record, by record ID then ability ID (CMB-10, design):
    /// Doom Gaze's `n`. Wiring like `unit_abilities`: not saved in the state.
    pub unit_ability_values: BTreeMap<String, BTreeMap<String, u32>>,
    /// Ability IDs an enchantment record grants to the unit it is on, by enchantment record ID
    /// (CMB-17, design). Wiring like `unit_abilities`: a record not listed grants none, and it is
    /// not saved in the state.
    pub enchant_abilities: BTreeMap<String, Vec<String>>,
    /// Flat stat bonuses (or penalties, negative) an enchantment record gives the unit it is on in
    /// battle, by enchantment record ID (T-654). Wiring like `enchant_abilities`: a record not
    /// listed gives none, and it is not saved in the state. `abilities::battle_index` reads them.
    pub enchant_modifiers: BTreeMap<String, Vec<EnchantBonus>>,
    /// The combat effect strings of each spell record that has any, by spell record ID (T-710,
    /// design). Wiring like `enchant_modifiers`: not saved. `combat::cast` applies them on a
    /// resolved cast; `combat::end_battle` clears the enchantments they made.
    pub combat_effects: BTreeMap<String, Vec<String>>,
    /// The overland rules (`city:`, `global:` and `node:` effect strings) of each enchantment
    /// record, as `(key, value)` pairs by spell record ID (T-812). Wiring like `combat_effects`:
    /// not saved. `enchant::sum_on` and `enchant::world_sum` read them from the live rows.
    pub enchant_rules: BTreeMap<String, Vec<(String, i64)>>,
    /// The turn-skip global spell record (T-084c, Time Stop). Empty: no spell skips turns. Wiring,
    /// set by the rules install from the content's Time Stop record.
    pub time_stop_record: String,
    /// Mana per turn the Time Stop enchantment costs its caster (`timeStopManaPerTurn`). Wiring.
    pub time_stop_upkeep: i64,
    /// The ultimate spell's record ID (T-087c, the Spell of Dominion). Empty: no ultimate spell.
    /// Wiring, set by the rules install from the content's Spell of Dominion record. Its cast
    /// start notice is raised by the spell-cast command.
    pub ultimate_record: String,
    /// The ability of an undead unit, and the unit component that lists the abilities a unit was
    /// granted. An undead settler founds no city (standard). Empty: none. Wiring.
    pub undead_ability: String,
    pub granted_abilities_key: String,
    /// The Forester ability ID (WLD-06, T-126e3): a walking stack with a unit that has it moves with
    /// the `forester` profile. Empty: no stack does. Wiring, set by the rules install.
    pub forester_ability: String,
    /// The Mountaineer ability ID (WLD-06): a walking stack with a unit that has it moves with
    /// the `mountaineer` profile (1 MP on hills and mountains). Empty: no stack does. Wiring.
    pub mountaineer_ability: String,
    /// The innate Wind Walking ability ID (T-820): a stack with a unit that has it flies. Empty:
    /// no innate wind walking. Wiring, set by the rules install or the content ruleset.
    pub wind_walking_ability: String,
    /// The innate Pathfinding ability ID (T-820): a walking stack with a unit that has it moves
    /// with the `pathfinding` profile. Empty: no innate pathfinding. Wiring.
    pub pathfinding_ability: String,
    /// The innate Planar Travel ability ID (T-812c): a stack with a unit that has it may step
    /// between planes. Empty: no innate planar travel. Wiring.
    pub planar_travel_ability: String,
    /// The innate Non-Corporeal ability ID: units with it move at 1 MP per tile overland
    /// (including ocean) and survive a ship's loss. Empty: none. Wiring.
    pub non_corporeal_ability: String,
    /// The Suppress Magic global's record ID (T-510). Empty: no rival Suppress Magic stops a cast.
    /// Wiring, set by the rules install from the content's Suppress Magic record.
    pub suppress_magic_record: String,
    /// Suppress Magic's strong dispel strength (T-510). 0: none. Wiring, from content.
    pub suppress_magic_strength: i64,
    /// The Detect Magic and Awareness global records (MAG-16, T-360). Empty: that effect reveals
    /// nothing. Wiring, set by the rules install; the session's views read them.
    pub detect_magic_record: String,
    pub awareness_record: String,
    /// The Spell Ward city enchantment's record ID (T-240). Empty: no ward is set or checked by a
    /// targeted cast. Wiring, set by the rules install.
    pub spell_ward_record: String,
    /// The dispel strength an off-realm combat spell meets on a node's own square (WLD-14, T-091b).
    /// 0: no fizzle. Wiring, from content.
    pub node_fizzle_strength: i64,
    /// The realm ordinal of each node type's realm record ID (T-091b), compared with
    /// `spell_realms`. Wiring, from content; not saved.
    pub node_realms: BTreeMap<String, i64>,
    /// The Counter Magic combat enchantment's record ID (T-600). Empty: no battle has Counter Magic.
    /// Wiring, from content.
    pub counter_magic_record: String,
    /// Mana each spell costs to cast in battle, by spell record ID (T-600, `combatCost`). A spell
    /// absent here cannot be cast in battle. Wiring, from content; not saved.
    pub combat_spell_costs: BTreeMap<String, i64>,
    /// Mana each spell costs to cast overland, by spell record ID (`overlandCost`). When
    /// non-empty, `SpellCast` refuses spells absent here (`Reject::NoOverlandSpell`). Wiring,
    /// from content; not saved.
    pub overland_spell_costs: BTreeMap<String, i64>,
    /// Spell record IDs of overland spells that accept `extra_mana > 0` (`SpellCast`, MAG-08).
    /// Checked when `overland_spell_costs` is non-empty: non-variable overland spells refuse
    /// `extra_mana > 0` with `Reject::Unsupported`. Wiring, from content; not saved.
    pub overland_variable_spells: alloc::collections::BTreeSet<String>,
    /// The unit record a wizard's enchantment raises from the enemy normal units that die in the
    /// battles it wins, by enchantment (spell) record ID (CMB-18, T-092a). Wiring, from the
    /// spell records' `raiseUndead` effect; not saved.
    pub raise_undead: BTreeMap<String, String>,
    /// The battle fame rules. `None`: battles change no fame. Wiring, from content; not saved.
    pub battle_fame: Option<BattleFame>,
    /// The strategic combat formula (CMB-30). `None`: no battle takes the strategic path. Wiring,
    /// from content; not saved.
    pub strategic: Option<StrategicRules>,
    /// The production cost of each unit record (`cost`), by record ID. Battle fame reads it for
    /// the expensive-kill bonus. Wiring, from content; not saved.
    pub unit_costs: BTreeMap<String, u32>,
    /// The flee rules. `None`: no fleeing unit is ever lost by the roll. Wiring, from content;
    /// not saved.
    pub flee: Option<FleeRules>,
    /// Enchantment records whose unit cannot flee and is lost when its side does (Black Sleep,
    /// Confusion, Web), from the spells' `afterCombat:noFlee` effect (CMB-04). Wiring; not saved.
    pub flee_blocked: alloc::collections::BTreeSet<String>,
    /// The combat turn after which a battle still running ends in a defender win
    /// (`combatTurnLimit`, CMB-28). 0: no limit. Wiring, from content; not saved.
    pub combat_turn_limit: u16,
    /// The combat spell and the charges per battle each item power record gives its holder, by
    /// `itemPower` record ID (ITM-06, T-091c). A power not listed gives no charges. Wiring, from
    /// content; not saved.
    pub item_charges: BTreeMap<String, (String, u32)>,
    /// The flat combat stat bonuses (stat name, amount) each `itemPower` record gives the hero that
    /// holds an item carrying it, by record ID (ITM-02, T-809c). A power not listed gives none.
    /// Wiring, from content; not saved. `mysteries_rules_core::items::stat_by_name` names the stats.
    pub item_stats: BTreeMap<String, Vec<(String, i64)>>,
    /// The realm ordinal (index into the content's realm list) of each spell, by spell record ID
    /// (T-651). A Spell Ward on a city refuses a spell of its realm. A spell absent here has no
    /// realm, so no ward refuses it. Wiring, from content; not saved.
    pub spell_realms: BTreeMap<String, i64>,
    /// Evil Omens' percent on a Life or Nature cast (`castingEvilOmensLifeNaturePct`, MAG-12,
    /// T-200). 0: the ruleset has none. Wiring, from content; not saved.
    pub evil_omens_pct: i64,
    /// The Life and Nature spells Evil Omens raises, by spell record ID (T-200). Wiring, from
    /// content; not saved.
    pub evil_omens_spells: BTreeSet<String>,
    /// The `ruleConstants` the combat casting cost reads (`castingBook*`, `castCost*`,
    /// `spellRange*`, T-814), by key. Wiring, from content; not saved.
    pub cast_constants: BTreeMap<String, i64>,
    /// The wizard_trait cast-cost reductions (MAG-12, design) as `(wizard_trait, percent, scope)`, the scope
    /// being `realm:<realm id>`, `summon` or `item`, in the content's order. Wiring; not saved.
    pub cast_reductions: Vec<(String, i64, String)>,
    /// The realm record ID of each spell, by spell record ID (T-814). Wiring, from content.
    pub spell_realm_ids: BTreeMap<String, String>,
    /// The resistance bonuses of each ability and spell record, by record ID: `(bonus, realms)`,
    /// the realms being the attacking realm record IDs it applies against (empty: every attack)
    /// (CMB-25, T-814b). Wiring, from content; not saved.
    pub resistance_bonuses: BTreeMap<String, Vec<(u32, Vec<String>)>>,
    /// Most units in one stack (`maxStackSize`).
    pub max_stack: u8,
    /// Most heroes one wizard may hold (`maxHeroes`, HER-02; standard: six hero slots). Zero: no
    /// hero can be hired or freed.
    pub max_heroes: u8,
    /// Hero unit records a prisoner reward can free, in ID order (T-076b). Empty: a prisoner is
    /// lost. Set from content by the Core hero records (T-124).
    pub prisoner_heroes: Vec<String>,
    /// The random ability draw of each hero record, by record ID (T-076c, HER-04). A record not
    /// listed has no random picks. Wiring, like `unit_abilities`: not saved in the state.
    pub hero_random: BTreeMap<String, HeroRandom>,
    /// The cost and book needs of each hero record, by record ID (HER-09, T-818): a freed prisoner
    /// must meet them like a hire. A record not listed has no needs. Wiring, not saved.
    pub hero_requirements: BTreeMap<String, HeroRequirement>,
    /// Sight radius of a unit, in tile steps (`unitVision`).
    pub vision_radius: u8,
    /// Sight radius a city gets from a building it has or an enchantment on it (WLD-04, T-825),
    /// by record ID: Oracle 4, City Walls 3, Nature's Eye 5. A city sees the largest of these and
    /// `vision_radius`. Empty: every city sees `vision_radius`. Wiring, not saved.
    pub city_vision: BTreeMap<String, u8>,
    /// Half points a unit gets each turn (`unitMovePoints`, design). A combatant gets the same
    /// points in each side's phase until units carry their own combat movement.
    pub move_points: u16,
    /// Battlefield width in cells (`battlefieldWidth`, CMB-20, design).
    pub battle_width: u8,
    /// Battlefield height in cells (`battlefieldHeight`, CMB-20, design).
    pub battle_height: u8,
    /// Base hit and block chance in percent (`combatBaseChance`, CMB-22). A stat's base.
    pub combat_base_chance: u8,
    /// Floor for hit and block chances in percent (`combatMinChance`, CMB-22).
    pub combat_min_chance: u8,
    /// Experience each surviving normal unit of the winner gains per enemy unit killed
    /// (`xpPerKill`, CMB-26; design).
    pub xp_per_kill: u32,
    /// Highest XP a normal unit reaches when battle experience is awarded (`xpNormalCap`,
    /// UNT-04; design). `None`: battle experience has no cap.
    pub xp_normal_cap: Option<i64>,
    /// Highest XP a hero reaches when battle experience is awarded (`xpHeroCap`, UNT-04;
    /// design). `None`: heroes have no battle cap.
    pub xp_hero_cap: Option<i64>,
    /// Magic nodes (WLD-12 to WLD-15, design to design). Empty: the world has no nodes.
    pub nodes: NodeRules,
    /// Sites that refuse a new city (WLD-16, WLD-26; design). Empty: no site refuses.
    pub founding: FoundingRules,
    /// Half-gold tax steps a wizard may set with `WizardSetTax` (T-065, ECO-02), from the
    /// `taxUnrest` table. Empty: no step is set.
    pub tax_steps: BTreeSet<i64>,
    /// Smallest distance, in squares, between a new city and any city (CTY-01, design). A
    /// distance of `city_spacing - 1` or less is refused. Zero: no spacing rule.
    pub city_spacing: u32,
    /// Houses a new outpost starts with (CTY-02, design).
    pub outpost_start: i64,
    /// Default city names, from the `cityNames` records (T-844, CTY-01). Empty: new cities get no
    /// name and the core draws nothing.
    pub city_names: Vec<String>,
    /// Buy price bands (CTY-13, design). `None`: nothing can be bought.
    pub buy: Option<BuyRules>,
    /// Alchemy ratios (ECO-12, T-071). `None`: Alchemy refuses.
    pub alchemy: Option<crate::magic::AlchemyRules>,
    /// Sale refunds (CTY-15, design). `None`: nothing can be sold.
    pub sell: Option<SellRules>,
    /// Conquest rules (T-072, CTY-18). `None`: no city can be taken.
    pub conquest: Option<ConquestRules>,
    /// Treaty thresholds and DP effects for AI acceptance (T-096, DIP-14). `None` refuses every
    /// proposal. Not hashed; the caller installs it from content.
    pub diplomacy: Option<DiploRules>,
    /// Conquest loot a fortress capture pays the conqueror (T-087a, DIP-10). `None`: no loot.
    pub loot: Option<LootRules>,
    /// Weapon grade numbers (UNT-03, design, design). `None`: grades give nothing.
    pub weapon: Option<WeaponRules>,
    /// Forge rules for item creation (T-077a, ITM-02, ITM-03). `None` refuses every design.
    pub forge: Option<crate::forge::ForgeRules>,
    /// Vault, equip and anvil numbers and the site-reward item pool (T-078, ITM-04, ITM-05).
    /// `None`: no vault limit, and every item command is refused.
    pub items: Option<crate::items::ItemRules>,
    /// City catchment shape for `Build::needs_catchment` (CTY-12).
    pub catchment: CatchmentShape,
}

/// City catchment shape (CTY-03, CTY-12): radius in tiles (2 gives 5x5) and whether the four
/// corners are cut (true gives 21 squares).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CatchmentShape {
    pub radius: i32,
    pub cut_corners: bool,
}

impl Default for CatchmentShape {
    fn default() -> Self {
        Self {
            radius: 2,
            cut_corners: true,
        }
    }
}

/// The bonus one weapon grade adds, in the units the stats use: to-hit in whole percent, attack
/// and defence in points per figure.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct WeaponBonus {
    pub to_hit: i64,
    pub attack: i64,
    pub defence: i64,
}

/// Weapon grade numbers the core reads from content (UNT-03). Grade 1 is Magic, 2 Mithril, 3
/// Adamantium; `bonuses[grade - 1]` is that grade's bonus.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct WeaponRules {
    /// The grade the Alchemy wizard_trait gives a unit built in a city that gives Normal.
    pub wizard_trait_grade: u8,
    pub bonuses: [WeaponBonus; 3],
}

/// What the conqueror of a fortress takes from the victim (T-087a, DIP-10). Percents of the
/// victim's reserves; `spells_max` random spells the victim knew that the conqueror can learn;
/// `fame` added to the conqueror. Numbers only; the effect is in `conquest`.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct LootRules {
    pub mana_share_pct: i64,
    pub gold_share_pct: i64,
    pub spells_max: i64,
    pub fame: i64,
}

/// Conquest rules the core reads from content (T-072, CTY-18, ECO-14). Numbers only; the effects
/// are in `conquest`. `None` on the ruleset: no city can be taken.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct ConquestRules {
    /// Population at which each size category starts, ascending. A city's category is the number
    /// of floors it reaches, at least 1: Hamlet 1, Village 2, Town 3, City 4, Capital 5.
    pub size_floors: Vec<i64>,
    /// Fame an occupier gains, by category, from category 1 up. Razing instead costs the size.
    pub occupy_fame: Vec<i64>,
    /// A razed city's buildings return a share of their cost: the cost divided by this.
    pub raze_divisor: i64,
    /// The component that marks a fortress city; taking one raises `city.fortressLost`. Empty:
    /// no city is a fortress.
    pub fortress_key: String,
    /// Buildings whose tenth of cost a razed city returns (standard: from Barracks up, not housing or
    /// Trade Goods). Content lists the IDs; empty: razing returns no building gold.
    pub raze_tenth: BTreeSet<String>,
    /// The build a captured city is set to (Trade Goods in core). Empty: the build is kept.
    pub reset_build: String,
    /// The component that marks a summoned unit (T-087). When a wizard owns no city, its units
    /// with this component are removed. Empty: no unit is a summon.
    pub summon_key: String,
    /// The spells a banished wizard may cast (T-087, MAG-13, the Rite of Recall). Content lists
    /// the IDs; empty: a banished wizard casts nothing.
    pub return_spells: BTreeSet<String>,
}

/// Site kinds that refuse a new city (WLD-16, WLD-26; design). The caller sets them from the
/// site records by role.
/// Treaty thresholds (DIP-14): a proposal is accepted when the AI's DP for the proposer is at
/// least `min_dp`; an accepted treaty adds `gain` to that DP.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct DiploRules {
    pub pact_min_dp: i64,
    pub pact_gain: i64,
    pub alliance_min_dp: i64,
    pub alliance_gain: i64,
    /// Added to each of the four temporary modifiers by a threat (DIP-16: -50).
    pub threat_temp: i64,
    /// Added to the core DP by a threat (DIP-16: -30).
    pub threat_core: i64,
    /// Treaty breaking (DIP-15, T-096a). `None`: a broken treaty only ends, with no penalty.
    pub breaking: Option<BreakRules>,
    /// Peace treaty acceptance and truce duration (DIP-14, T-096). `None`: peace cannot be signed.
    pub peace: Option<PeaceRules>,
    /// Tribute, exchange, join-war and threat-payout numbers (T-822b). `None`: those offers
    /// refuse with `NoDiploRules` and a threat only lowers the AI's relation.
    pub offers: Option<OfferRules>,
    /// Default base diplomacy points when a wizard's personality is absent or unnamed (`dip.base.default`).
    pub default_base: i64,
    /// Base diplomacy points by AI personality ID (`dip.base.<personality>`).
    pub bases: BTreeMap<String, i64>,
}

impl DiploRules {
    /// Returns the base diplomacy points for an AI wizard with `personality`.
    pub fn base_of(&self, personality: Option<&str>) -> i64 {
        personality
            .and_then(|p| self.bases.get(p).copied())
            .unwrap_or(self.default_base)
    }
}

/// The numbers for the T-822b offers, from content (`dip.offer.*`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct OfferRules {
    /// Tribute: each this many gold raises the AI's DP by 1 (DIP-15).
    pub tribute_gold_per_dp: i64,
    /// A landed threat makes the AI pay this percent of its gold (DIP-16).
    pub threat_payout_pct: i64,
    /// An exchange is listed when the AI's DP is at least this; an alliance halves it (DIP-15).
    pub exchange_min_dp: i64,
    /// The exchange roll passes when `1d100` is at most `roll_base + dp - exchange_min_dp`.
    pub exchange_roll_base: i64,
    /// DP gained by a favourable exchange (+5).
    pub exchange_gain: i64,
    /// Subtracted from the four temporary modifiers by an exchange (-10).
    pub exchange_temp: i64,
    /// Subtracted from the exchange modifier by a failed exchange (-20).
    pub exchange_fail: i64,
    /// The AI joins a war when its DP is at least this (DIP-17).
    pub join_war_min_dp: i64,
    /// DP gained when the AI joins a war.
    pub join_war_gain: i64,
}

/// Peace treaty parameters (DIP-14; standard `core rule`), from content (`dip.peace.*`).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct PeaceRules {
    /// DP added when the AI accepts peace (+40).
    pub gain: i64,
    /// Truce duration base in turns (7); actual duration is `duration_base + 1d(duration_die)`.
    pub duration_base: i64,
    /// Truce duration die sides (6), giving 8–13 turns for base 7.
    pub duration_die: u32,
}

/// What breaking a Wizard Pact or Alliance costs (DIP-15; standard `core rule`), from content.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct BreakRules {
    /// The mutual relation falls by 1d`relation_die` when a treaty was in force (20).
    pub relation_die: u32,
    /// The treaty, exchange and peace modifiers are set to this (-200).
    pub modifier: i64,
    /// Every other wizard's hidden relation changes by this, permanently (-5).
    pub others: i64,
    /// The oath-breaker penalty to the hidden relation for a pact (-10) and an alliance (-20).
    pub oath_pact: i64,
    pub oath_alliance: i64,
    /// The oath-breaker penalty's multiplier by the breaker's personality (Lawful 2); absent: 1.
    pub oath_factors: BTreeMap<String, i64>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct FoundingRules {
    /// The component that names a site's kind (the site-kind component).
    pub kind_key: String,
    /// The node kind's ID: a node on the settler's square, on its plane, refuses. Empty: none.
    pub node: String,
    /// Lair kinds. An intact one (not cleared) on the settler's plane refuses the square.
    pub lairs: BTreeSet<String>,
    /// Tower kinds. A tower on either plane at the same square refuses it.
    pub towers: BTreeSet<String>,
}

/// Node rules the core reads from content (T-062). The caller sets it from the base ruleset.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct NodeRules {
    /// The component that names a site's kind, and the node kind's ID. Empty `kind`: no nodes.
    pub kind_key: String,
    pub kind: String,
    /// The component that holds a node's power, a whole number.
    pub power_key: String,
    /// Power a warped node drains from its owner each turn (WLD-15).
    pub warp_drain: i64,
    /// Unit records with the Meld grant (WLD-12).
    pub melders: BTreeSet<String>,
    /// Unit records whose node a rival can take only on a 1 in `guardian_sides` die (WLD-13).
    pub guardians: BTreeSet<String>,
    /// Sides of the die a rival meld against a guardian rolls (25% is 4).
    pub guardian_sides: u32,
}
