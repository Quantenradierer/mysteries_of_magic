//! The power phase (T-071, T-071a, T-146; ECO-07 to ECO-11): each wizard's power stock gets its
//! sources for the turn, then the power is split by the shares into mana (the reserve, ECO-09),
//! research points (ECO-11) and casting skill points (ECO-10). The Grand Magus and Mana Well
//! wizard_traits change only their own share.
//!
//! The power itself is the stat [`WIZARD_POWER`] (T-146): a flat sum of named terms, so the explain
//! trace lists each source. Its terms are the stock, the fortress's books and Lunarius bonus, each
//! owned city's building power, the Sacred Boon or Dark Pact share of the religious buildings
//! (standard x1.5) and the townsfolk. The split and the skill thresholds are integer maths in
//! `mysteries_core::magic`; this module reads the state and the building table and writes through `Tx`.
//!
//! The pipeline names the phase `core:power`. It is registered with the city content, because
//! the building table gives the power and research.

use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_core::options::OptionValue;
use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{GameState, Wizard, WizardWriter, OWNER};
use mysteries_core::{magic, PhaseRules, Reject, Tx};
use mysteries_map::LayerKey;
use mysteries_rules::{
    ContentId, CtxShape, Explanation, I18nKey, Rules, RulesError, StatCtx, StatDef, StatId,
};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{CityId, WizardId};
use mysteries_std::value::Value;

use crate::catchment;
use crate::city::flat;
use crate::phase::{BuildingBonus, CityContent};
use crate::setup::{BUILDINGS, FORTRESS, POPULATION};
use crate::site_mapgen::NODE_TYPE_KEY;
use crate::world_mapgen::{day_night_race_code, plane_of, RACE_KEY};

/// The power phase's rule name (architecture §7, "power").
pub const POWER: &str = "core:power";

/// The wizard's magic power this turn, in whole points (ECO-07, T-146). A flat stat of named terms.
pub const WIZARD_POWER: StatId = StatId(242);
/// One city's contribution to its owner's magic power this turn (`T-908`).
pub const CITY_POWER: StatId = StatId(244);
/// One city's contribution to its owner's research points this turn (`T-908`).
pub const CITY_RESEARCH: StatId = StatId(245);
/// The stock the wizard carried into the turn (`power` on the wizard row).
const STOCK: ContentId = ContentId(1020);
/// The fortress's spellbook power (ECO-07, one per book).
const FORTRESS_BOOKS: ContentId = ContentId(1021);
/// The Lunarius bonus of a fortress on Lunarius (ECO-07).
const LUNARIUS_FORTRESS: ContentId = ContentId(1022);
/// The Sacred Boon or Dark Pact share: half the religious buildings' power again (standard x1.5).
pub(crate) const SACRED_BOON: ContentId = ContentId(1023);
/// Townsfolk power of a city by race (standard): Dark Elves all, others half.
const TOWNSFOLK: ContentId = ContentId(1024);
/// Mineral power of a city's catchment: its mithril, adamantium, moonstone and starquartz squares (T-146a).
const MINERALS: ContentId = ContentId(1025);
/// The power of the wizard's owned, unwarped magic nodes (design, standard).
const NODES: ContentId = ContentId(1026);
/// The drain of the wizard's warped nodes (design, WLD-15): `-warp_drain` each.
const WARPED_NODES: ContentId = ContentId(1027);
/// The volcanoes the wizard owns (design, standard): one each.
const VOLCANOES: ContentId = ContentId(1028);

/// The option that marks the Grand Magus wizard_trait (ECO-10). Set at setup from the wizard's wizard_traits.
pub const GRAND_MAGUS_WIZARD_TRAIT: &str = "core:wizardTrait/grand-magus";
/// The option that marks the Mana Well wizard_trait (ECO-09). Set at setup from the wizard's wizard_traits.
pub const MANA_WELL_WIZARD_TRAIT: &str = "core:wizardTrait/mana-well";
/// The Sacred Boon wizard_trait (ECO-07, T-146): religious buildings give 50% more power.
pub const SACRED_BOON_WIZARD_TRAIT: &str = "core:wizardTrait/sacred-boon";
/// The Dark Pact wizard_trait: as Sacred Boon (ECO-07, T-146).
pub const DARK_PACT_WIZARD_TRAIT: &str = "core:wizardTrait/dark-pact";

/// The core power a fortress makes per spellbook, used when the content has no
/// `fortressPowerPerBook` (ECO-07, standard).
const DEFAULT_FORTRESS_POWER_PER_BOOK: i64 = 1;
/// The core extra power of a Lunarius fortress, used when the content has no `fortressLunariusPower`.
const DEFAULT_LUNARIUS_FORTRESS_POWER: i64 = 5;
/// The core Grand Magus skill share in percent, used when the content has no `grandMagusPointsPct`.
const DEFAULT_GRAND_MAGUS_SKILL_PCT: i64 = 150;
/// The core Mana Well share in percent, used when the content has no `manaWellPct`.
const DEFAULT_MANA_WELL_PCT: i64 = 125;

/// The power numbers of `ruleConstants` (T-825): a fortress's power, Grand Magus and Mana Well.
/// An absent key takes its core value, so content that lists none behaves as before.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PowerConstants {
    /// Power a fortress makes per spellbook its wizard holds (`fortressPowerPerBook`).
    pub fortress_per_book: i64,
    /// Extra power when the fortress stands on Lunarius (`fortressLunariusPower`).
    pub fortress_lunarius: i64,
    /// Grand Magus: skill improvement points from power, in percent (`grandMagusPointsPct`).
    pub grand_magus_skill_pct: i64,
    /// Mana Well: mana from the mana share, in percent (`manaWellPct`).
    pub mana_well_pct: i64,
}

impl PowerConstants {
    /// Reads the power keys from a `ruleConstants` table; an absent key takes its default.
    pub fn from_values(
        values: &alloc::collections::BTreeMap<alloc::string::String, i64>,
    ) -> PowerConstants {
        let get = |key: &str, default: i64| values.get(key).copied().unwrap_or(default);
        PowerConstants {
            fortress_per_book: get("fortressPowerPerBook", DEFAULT_FORTRESS_POWER_PER_BOOK),
            fortress_lunarius: get("fortressLunariusPower", DEFAULT_LUNARIUS_FORTRESS_POWER),
            grand_magus_skill_pct: get("grandMagusPointsPct", DEFAULT_GRAND_MAGUS_SKILL_PCT),
            mana_well_pct: get("manaWellPct", DEFAULT_MANA_WELL_PCT),
        }
    }
}

/// The religious buildings Sacred Boon and Dark Pact scale (standard: Shrine,
/// Temple, Parthenon, Cathedral). Their power is summed, then the share is added once.
pub(crate) const RELIGIOUS_BUILDINGS: [&str; 4] = [
    "core:building/shrine",
    "core:building/temple",
    "core:building/parthenon",
    "core:building/cathedral",
];
/// Whether a building record is a religious building (Shrine to Cathedral).
pub(crate) fn is_religious(id: &str) -> bool {
    RELIGIOUS_BUILDINGS.contains(&id)
}
/// The nexus-mastery wizard_trait doubles every node's power; each realm's mastery doubles its own nodes'.
pub(crate) const NEXUS_MASTERY: &str = "core:wizardTrait/nexus-mastery";
const REALM_MASTERIES: [(&str, &str); 3] = [
    ("core:realm/chaos", "core:wizardTrait/chaos-mastery"),
    ("core:realm/nature", "core:wizardTrait/nature-mastery"),
    ("core:realm/sorcery", "core:wizardTrait/sorcery-mastery"),
];
/// The Miners' Guild building and the dwarf race: they multiply a mineral square's power (T-146b).
const MINERS_GUILD: &str = "core:building/miners-guild";
const DWARVES: &str = "core:race/dwarves";

/// Power a building adds to its owner.
pub fn building_power(_state: &GameState, _id: &str, bonus: &BuildingBonus, _c: &CityContent) -> i64 {
    bonus.power
}

/// Whether Evil Presence blocks religious buildings' magic power in `city_id`.
pub fn religious_power_blocked(
    state: &GameState,
    city_id: CityId,
    city: &mysteries_core::state::City,
) -> bool {
    crate::city_enchant::relief_blocked(state, city_id, city)
}

/// One mineral square's power to its city's owner (standard, T-146b): a dwarven
/// city doubles it, a Miners' Guild gives it three halves (integer, truncated), and a shared
/// square gives half, rounded down, last.
pub fn mineral_square_power(base: i64, dwarves: bool, guild: bool, shared: bool) -> i64 {
    let mut power = base;
    if dwarves {
        power *= 2;
    }
    if guild {
        power = power * 3 / 2;
    }
    if shared {
        power /= 2;
    }
    power
}

/// Races whose townsfolk give power: Dark Elves give all their population, these give half.
const DARK_ELVES: &str = "core:race/dark-elves";
const HALF_TOWNSFOLK_RACES: [&str; 3] = [
    "core:race/high-elves",
    "core:race/beastborn",
    "core:race/drakes",
];

/// Defines [`WIZARD_POWER`], [`CITY_POWER`], [`CITY_RESEARCH`] and the labels of their terms. Called from `CityContent::new`.
pub fn define_power_stats(rules: &mut Rules) -> Result<(), RulesError> {
    for id in [WIZARD_POWER, CITY_POWER, CITY_RESEARCH] {
        rules.define_stat(StatDef {
            id,
            ctx: CtxShape::Global,
            base: |_, _| Fx::ZERO,
            round: Rounding::Trunc,
            clamp: None,
        })?;
    }
    let labels = [
        (STOCK, "core:power.stock"),
        (FORTRESS_BOOKS, "core:power.fortress-books"),
        (LUNARIUS_FORTRESS, "core:power.lunarius-fortress"),
        (SACRED_BOON, "core:power.sacred-boon"),
        (TOWNSFOLK, "core:power.townsfolk"),
        (MINERALS, "core:power.minerals"),
        (NODES, "core:power.nodes"),
        (WARPED_NODES, "core:power.warped-nodes"),
        (VOLCANOES, "core:power.volcanoes"),
    ];
    for (content, key) in labels {
        rules.define_label(content, I18nKey(key.into()))?;
    }
    Ok(())
}

/// Registers the power phase on `rules`, reading the building table from `content`. Called from
/// `install_city_phases`, the only place the content exists.
pub fn register(rules: &mut PhaseRules, content: Arc<CityContent>) {
    rules.register_events(POWER, move |tx| power_phase(tx, &content));
}

fn owned_by(owner: Option<&Value>, wizard: WizardId) -> bool {
    matches!(owner, Some(Value::Int(n)) if u32::try_from(*n).ok() == Some(wizard.0))
}

/// Whether a wizard_trait option is set on the wizard.
fn wizard_trait(wizard: &Wizard, key: &str) -> bool {
    matches!(wizard.options.get(key), Some(OptionValue::Bool(true)))
}

/// Appends the magic power terms contributed by `city` for `w` onto `ctx`, returning its
/// religious building power total (before Sacred Boon/Dark Pact scaling).
#[allow(clippy::too_many_arguments)]
fn push_city_power_terms(
    state: &GameState,
    city_id: CityId,
    city: &mysteries_core::state::City,
    w: &Wizard,
    c: &CityContent,
    stat: StatId,
    fortress_seen: &mut bool,
    ctx: &mut StatCtx,
) -> i64 {
    if !*fortress_seen && mysteries_core::cities::is_fortress(city, FORTRESS) {
        *fortress_seen = true;
        let books = w.books.max(0) * c.power.fortress_per_book;
        if books > 0 {
            ctx.modifiers.push(flat(stat, FORTRESS_BOOKS, books));
        }
        if plane_of(&city.c) == c.lunarius_plane {
            ctx.modifiers
                .push(flat(stat, LUNARIUS_FORTRESS, c.power.fortress_lunarius));
        }
    }
    let block_religious = religious_power_blocked(state, city_id, city);
    let mut city_religious = 0i64;
    if let Some(Value::List(list)) = city.c.get(BUILDINGS) {
        for item in list {
            let Value::Text(id) = item else { continue };
            let Some(bonus) = c.buildings.get(id) else {
                continue;
            };
            if block_religious && is_religious(id) {
                continue;
            }
            let power = building_power(state, id, bonus, c);
            if power == 0 {
                continue;
            }
            ctx.modifiers.push(flat(stat, bonus.content, power));
            if is_religious(id) {
                city_religious = city_religious.saturating_add(power);
            }
        }
    }
    // Dark Rituals (city:religionPowerPct) and the moons (realm power of the wizard's books,
    // standard) scale this city's religious power.
    let dark = mysteries_core::enchant::sum_on(
        state,
        mysteries_core::state::TargetRef::City(city_id),
        "city:religionPowerPct",
    );
    let moon: i64 = w
        .realm_books
        .iter()
        .filter(|(_, n)| **n > 0)
        .map(|(realm, _)| crate::event_effects::realm_power_pct(state, realm, state.meta().turn))
        .sum();
    let extra = city_religious * (dark + moon) / 100;
    if extra != 0 {
        ctx.modifiers
            .push(flat(stat, crate::city_enchant::ENCHANTMENT, extra));
    }
    if let Some(bonus) = townsfolk(&city.c) {
        ctx.modifiers.push(flat(stat, TOWNSFOLK, bonus));
    }
    if let Some(reading) = catchment::read(state, city_id, &c.catchment, &c.land) {
        let dwarves = matches!(city.c.get(RACE_KEY), Some(Value::Text(r)) if r == DWARVES);
        let guild = matches!(city.c.get(BUILDINGS), Some(Value::List(list))
            if list.iter().any(|b| matches!(b, Value::Text(id) if id == MINERS_GUILD)));
        let minerals: i64 = reading
            .mineral_power_squares
            .iter()
            .map(|(power, shared)| mineral_square_power(*power, dwarves, guild, *shared))
            .sum();
        if minerals > 0 {
            ctx.modifiers.push(flat(stat, MINERALS, minerals));
        }
    }
    if let Some(host) = state.mod_rules().host() {
        let plane = i64::from(plane_of(&city.c));
        let race = match city.c.get(RACE_KEY) {
            Some(Value::Text(r)) => day_night_race_code(r),
            _ => 0,
        };
        let bonus = host.eval_rule(state, "day_night.cityPower", 0, &[plane, race]);
        if bonus != 0 {
            ctx.modifiers
                .push(flat(stat, crate::city_enchant::ENCHANTMENT, bonus));
        }
    }
    city_religious
}

/// The power terms of one city for its owning wizard (`CITY_POWER`, T-908).
pub fn city_power_ctx(
    state: &GameState,
    city_id: CityId,
    city: &mysteries_core::state::City,
    c: &CityContent,
) -> StatCtx {
    let mut ctx = StatCtx::default();
    let Some(Value::Int(owner_id)) = city.c.get(OWNER) else {
        return ctx;
    };
    let Ok(uid) = u32::try_from(*owner_id) else {
        return ctx;
    };
    let Some(w) = state.wizards.get(&WizardId(uid)) else {
        return ctx;
    };
    let mut fortress_seen = false;
    let religious = push_city_power_terms(
        state,
        city_id,
        city,
        w,
        c,
        CITY_POWER,
        &mut fortress_seen,
        &mut ctx,
    );
    let boon_or_pact = wizard_trait(w, SACRED_BOON_WIZARD_TRAIT) || wizard_trait(w, DARK_PACT_WIZARD_TRAIT);
    if boon_or_pact && religious > 0 {
        ctx.modifiers
            .push(flat(CITY_POWER, SACRED_BOON, religious / 2));
    }
    ctx
}

/// The research terms of one city's buildings (`CITY_RESEARCH`, T-908).
pub fn city_research_ctx(
    _state: &GameState,
    _city_id: CityId,
    city: &mysteries_core::state::City,
    c: &CityContent,
) -> StatCtx {
    let mut ctx = StatCtx::default();
    if let Some(Value::List(list)) = city.c.get(BUILDINGS) {
        for item in list {
            let Value::Text(id) = item else { continue };
            let Some(bonus) = c.buildings.get(id) else {
                continue;
            };
            if bonus.research != 0 {
                ctx.modifiers
                    .push(flat(CITY_RESEARCH, bonus.content, bonus.research));
            }
        }
    }
    ctx
}

/// The power terms of one wizard for this turn, as the stat's modifiers (T-146). The stock comes
/// first, then the fortress, the buildings in city order, the Sacred Boon or Dark Pact share and the
/// townsfolk of each city. Each term names its source, so `explain` lists them all.
pub fn power_ctx(state: &GameState, wizard: WizardId, w: &Wizard, c: &CityContent) -> StatCtx {
    let mut ctx = StatCtx::default();
    ctx.modifiers.push(flat(WIZARD_POWER, STOCK, w.power));
    let mut fortress_seen = false;
    let mut religious = 0i64;
    for (city_id, city) in state.cities.iter() {
        if !owned_by(city.c.get(OWNER), wizard) {
            continue;
        }
        let city_religious = push_city_power_terms(
            state,
            *city_id,
            city,
            w,
            c,
            WIZARD_POWER,
            &mut fortress_seen,
            &mut ctx,
        );
        religious = religious.saturating_add(city_religious);
    }
    // Nodes: the stored power already carries the magic setting. Conjunctions,
    // Mana Short (T-103) and the AI difficulty factor (T-097) are hooks that come later.
    let nodes = &state.ruleset().nodes;
    if !nodes.kind.is_empty() {
        let (mut power, mut warped) = (0i64, 0i64);
        for (site_id, site) in state.sites.iter() {
            let is_node =
                matches!(site.c.get(&nodes.kind_key), Some(Value::Text(k)) if *k == nodes.kind);
            if !is_node || !owned_by(site.c.get(OWNER), wizard) {
                continue;
            }
            if mysteries_core::node::is_warped(state, *site_id, site) {
                warped = warped.saturating_sub(nodes.warp_drain);
                continue;
            }
            let Some(Value::Int(stored)) = site.c.get(&nodes.power_key) else {
                continue;
            };
            let mut node_power = *stored;
            if let Some(Value::Text(realm)) = site.c.get(NODE_TYPE_KEY) {
                // Conjunctions (EVT-04): the realm's power percentage on its nodes.
                let key = crate::event_effects::power_key(realm, true);
                let pct = crate::event_effects::realm_power_pct(state, &key, state.meta().turn);
                node_power = node_power * (100 + pct) / 100;
                let mastery = REALM_MASTERIES.iter().find(|(r, _)| *r == realm.as_str());
                if mastery.is_some_and(|(_, wizard_trait_key)| wizard_trait(w, wizard_trait_key)) {
                    node_power = node_power.saturating_mul(2);
                }
            }
            if wizard_trait(w, NEXUS_MASTERY) {
                node_power = node_power.saturating_mul(2);
            }
            power = power.saturating_add(node_power);
        }
        if power != 0 {
            ctx.modifiers.push(flat(WIZARD_POWER, NODES, power));
        }
        if warped != 0 {
            ctx.modifiers.push(flat(WIZARD_POWER, WARPED_NODES, warped));
        }
    }
    let mut volcano_power = 0i64;
    // Volcanoes: each volcano square whose owner field is this wizard gives 1 power.
    // A map with no volcano code gives nothing.
    if let Some(code) = c.land.volcano {
        let mine = (wizard.0 + 1) << u32::from(mysteries_map::flag::OWNER_SHIFT);
        let volcanoes = (0..state.map.total_tiles())
            .filter(|&i| {
                state.map.get(LayerKey::Terrain, i) == Some(u32::from(code))
                    && state
                        .map
                        .get(LayerKey::Flags, i)
                        .is_some_and(|f| f & u32::from(mysteries_map::flag::OWNER_MASK) == mine)
            })
            .count() as i64;
        if volcanoes > 0 {
            ctx.modifiers.push(flat(WIZARD_POWER, VOLCANOES, volcanoes));
            volcano_power = volcanoes;
        }
    }
    // standard multiplies the summed religious power by 1.5 and truncates once: r + floor(1.5 r) - r
    // is r / 2 in whole points, so the share is the half of the religious power, truncated.
    let boon_or_pact = wizard_trait(w, SACRED_BOON_WIZARD_TRAIT) || wizard_trait(w, DARK_PACT_WIZARD_TRAIT);
    if boon_or_pact && religious > 0 {
        ctx.modifiers
            .push(flat(WIZARD_POWER, SACRED_BOON, religious / 2));
    }
    // An AI wizard's mana percentage (AI-09, T-097b, T-146a's hook; standard
    // scales the node power and each city's mana, then adds the volcanoes): one term scaling every
    // flat source except the volcanoes. Whole points: the sources are whole numbers.
    let pct = crate::ai_difficulty::pcts_for(state, &c.ai_city, Some(wizard)).mana;
    if pct != 100 {
        let flat_sum: i64 = ctx.modifiers.iter().map(|m| m.operand.0 / Fx::SCALE).sum();
        let scalable = flat_sum - volcano_power;
        let extra = crate::ai_difficulty::scale(scalable, pct) - scalable;
        if extra != 0 {
            ctx.modifiers.push(flat(
                WIZARD_POWER,
                crate::ai_difficulty::AI_DIFFICULTY,
                extra,
            ));
        }
    }
    // Mana Short (T-821a): no power from any source; the upkeep is still due.
    if crate::event_effects::zero_power(state) {
        let all: i64 = ctx.modifiers.iter().map(|m| m.operand.0 / Fx::SCALE).sum();
        if all != 0 {
            ctx.modifiers
                .push(flat(WIZARD_POWER, crate::city_enchant::ENCHANTMENT, -all));
        }
    }
    ctx
}

/// The townsfolk power of a city by its race (T-146, standard), or `None` when
/// the race gives none.
fn townsfolk(city: &mysteries_core::state::Components) -> Option<i64> {
    let Some(Value::Text(race)) = city.get(RACE_KEY) else {
        return None;
    };
    let Some(Value::Int(population)) = city.get(POPULATION) else {
        return None;
    };
    let population = (*population).max(0);
    let power = if race == DARK_ELVES {
        population
    } else if HALF_TOWNSFOLK_RACES.contains(&race.as_str()) {
        population / 2
    } else {
        0
    };
    (power > 0).then_some(power)
}

/// The power a wizard has this turn (ECO-07): the stat of [`power_ctx`], in whole points.
pub fn wizard_power(state: &GameState, wizard: WizardId, w: &Wizard, c: &CityContent) -> i64 {
    c.rules
        .stat(WIZARD_POWER, &power_ctx(state, wizard, w, c))
        .to_int(Rounding::Trunc)
}

/// Why the wizard has its power this turn: each term in application order (T-146).
pub fn wizard_power_explain(
    state: &GameState,
    wizard: WizardId,
    w: &Wizard,
    c: &CityContent,
) -> Explanation {
    c.rules
        .explain(WIZARD_POWER, &power_ctx(state, wizard, w, c))
}

/// The net mana a wizard gains per turn (): the power phase's mana share (MAG-09, incl.
/// the Mana Well wizard_trait) minus the mana upkeep due in the upkeep phase (ECO-09, MAG-14).
/// `unit_upkeep` is the caller's sum of the wizard's units' mana upkeep, read from the unit table
/// (this module has no unit records); the enchantment upkeep (MAG-14) is read from the state.
/// A banished wizard gains nothing (DIP-08).
pub fn mana_income(
    state: &GameState,
    wizard: WizardId,
    w: &Wizard,
    c: &CityContent,
    unit_upkeep: i64,
) -> i64 {
    let gain = if mysteries_core::conquest::is_banished(state, wizard) {
        0
    } else {
        let power = wizard_power(state, wizard, w, c);
        let shares = magic::split_power(power, &w.split);
        if wizard_trait(w, MANA_WELL_WIZARD_TRAIT) {
            magic::scale_pct(shares.mana, c.power.mana_well_pct).unwrap_or(shares.mana)
        } else {
            shares.mana
        }
    };
    let due = unit_upkeep.saturating_add(mysteries_core::enchant::mana_upkeep(state, wizard));
    gain.saturating_sub(due)
}

/// The research a wizard's buildings add this turn (ECO-11): the building research of its cities.
pub fn building_research(state: &GameState, wizard: WizardId, c: &CityContent) -> i64 {
    // An AI wizard's research percentage (AI-09, T-097b) scales each city's buildings' research.
    let pct = crate::ai_difficulty::pcts_for(state, &c.ai_city, Some(wizard)).research;
    let mut total = 0i64;
    for (_, city) in state.cities.iter() {
        if !owned_by(city.c.get(OWNER), wizard) {
            continue;
        }
        let Some(Value::List(list)) = city.c.get(BUILDINGS) else {
            continue;
        };
        let mut city_total = 0i64;
        for item in list {
            if let Value::Text(id) = item {
                if let Some(bonus) = c.buildings.get(id) {
                    city_total = city_total.saturating_add(bonus.research);
                }
            }
        }
        total = total.saturating_add(crate::ai_difficulty::scale_city(state, city_total, pct));
    }
    total
}

/// The largest stock the stat can hold: `Fx` keeps milli-points, so the value must fit once scaled.
const POWER_LIMIT: i64 = i64::MAX / (Fx::SCALE * 4);

fn power_phase(tx: &mut Tx, c: &CityContent) -> Result<PhaseEvents, Reject> {
    let rows: Vec<(WizardId, Wizard)> = tx
        .state()
        .wizards
        .iter()
        .map(|(id, w)| (*id, w.clone()))
        .collect();
    for (id, w) in rows {
        if w.power > POWER_LIMIT || w.power < 0 {
            return Err(Reject::Overflow);
        }
        // A banished wizard makes no power (DIP-08, T-087).
        let power = if mysteries_core::conquest::is_banished(tx.state(), id) {
            0
        } else {
            wizard_power(tx.state(), id, &w, c)
        };
        let research_buildings = building_research(tx.state(), id, c);
        let shares = magic::split_power(power, &w.split);
        let mana_gain = if wizard_trait(&w, MANA_WELL_WIZARD_TRAIT) {
            magic::scale_pct(shares.mana, c.power.mana_well_pct).ok_or(Reject::Overflow)?
        } else {
            shares.mana
        };
        let skill_gain = if wizard_trait(&w, GRAND_MAGUS_WIZARD_TRAIT) {
            magic::scale_pct(shares.skill, c.power.grand_magus_skill_pct).ok_or(Reject::Overflow)?
        } else {
            shares.skill
        };
        let research_gain = research_total(
            shares.research,
            research_buildings,
            crate::abilities::hero_research(tx.state(), id),
        )
        .ok_or(Reject::Overflow)?;
        let mut writer = WizardWriter::new(tx, id);
        writer.set_mana(w.mana.checked_add(mana_gain).ok_or(Reject::Overflow)?);
        writer.set_research(
            w.research
                .checked_add(research_gain)
                .ok_or(Reject::Overflow)?,
        );
        writer.set_skill_points(
            w.skill_points
                .checked_add(skill_gain)
                .ok_or(Reject::Overflow)?,
        );
        writer.set_power(0);
    }
    Ok(Vec::new())
}

/// Research points for one turn (ECO-11, AT-ECO-11): the power share, plus the research of
/// buildings and of heroes.
pub fn research_total(share: i64, buildings: i64, heroes: i64) -> Option<i64> {
    share.checked_add(buildings)?.checked_add(heroes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn library_and_sage_hero_research_add_their_values() {
        // AT-ECO-11: a Library (+2) and a Sage at level 2 (+3 per level, +6) add to the share.
        assert_eq!(research_total(10, 2, 6), Some(18));
        assert_eq!(research_total(i64::MAX, 1, 0), None);
    }
}
