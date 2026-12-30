//! Heroes: hiring and the hero component (T-076; HER-02 to HER-05, AT-HER-05).
//!
//! A hero is a unit with the `HERO` marker (`combat::HERO`). Its abilities are its fixed ones plus
//! the random picks made when it is hired, held in `experience::ABILITIES` so the existing
//! ability registry reads them. Its experience is the unit's `EXPERIENCE` component; the
//! `core:xp` phase raises hero levels from `xpHero1`…`xpHero8` (see `experience`).
//!
//! Hero definitions are passed in by the caller, read from `hero` records. Nothing about a hero's
//! numbers is hard-coded here. Random picks draw only from the `heroAbility` stream through
//! `Tx::draw_die`, keyed by the hiring wizard.

use alloc::collections::BTreeSet;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_core::state::{Components, Unit};
use mysteries_core::GameState;
use mysteries_core::{Reject, Tx};
use mysteries_map::TileRef;
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

use crate::combat::{EXPERIENCE, HERO};
use crate::experience::ABILITIES;
use crate::setup::UNIT_TYPE;
use crate::world_mapgen::{plane_of, PLANE_KEY};

/// The RNG stream random hero abilities are drawn from.
pub const ABILITY_STREAM: &str = "heroAbility";

/// One hero's record, as the hiring rule needs it (HER-03, HER-04).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HeroDef {
    /// The hero's unit type ID.
    pub id: String,
    /// The fame a wizard needs before the hero can be hired (0 for most heroes).
    pub fame: u32,
    /// Abilities every copy of the hero has.
    pub fixed: Vec<String>,
    /// Abilities the random picks are drawn from, without the fixed ones.
    pub random_table: Vec<String>,
    /// How many random abilities a hire adds.
    pub random_picks: u8,
}

/// The heroes a wizard holds: units it owns with the `HERO` marker.
pub fn held_heroes(s: &GameState, wizard: WizardId) -> usize {
    s.units
        .iter()
        .filter(|(_, u)| u.owner == Some(wizard) && u.c.contains_key(HERO))
        .count()
}

/// The units a wizard has on `at` (its stack there, heroes included).
pub fn stack_size(s: &GameState, wizard: WizardId, at: TileRef) -> usize {
    s.units
        .iter()
        .filter(|(_, u)| {
            u.owner == Some(wizard) && (u.x, u.y) == (at.x, at.y) && plane_of(&u.c) == at.plane
        })
        .count()
}

/// Checks whether `wizard` can receive another hero on `at` under the ruleset's `max_heroes`
/// and `max_stack` limits.
pub(crate) fn check_hero_capacity(
    s: &GameState,
    wizard: WizardId,
    at: TileRef,
) -> Result<(), Reject> {
    let rules = s.ruleset();
    if held_heroes(s, wizard) >= usize::from(rules.max_heroes) {
        return Err(Reject::HeroLimit(wizard.0));
    }
    if stack_size(s, wizard, at) >= usize::from(rules.max_stack) {
        return Err(Reject::StackTooLarge(rules.max_stack));
    }
    Ok(())
}

/// Hires `def` for `wizard` on `at`: creates the unit with the `HERO` marker, zero experience and
/// its fixed abilities plus `random_picks` abilities drawn without repeats from `random_table`.
/// Refused when the wizard's fame is below `def.fame` or it already holds `limit` heroes.
/// Returns the new unit's ID. A refused hire changes nothing.
pub fn hire_hero(
    tx: &mut Tx,
    def: &HeroDef,
    wizard: WizardId,
    at: TileRef,
    fame: u32,
    limit: usize,
) -> Result<UnitId, Reject> {
    if fame < def.fame {
        return Err(Reject::Unsupported);
    }
    let held = held_heroes(tx.state(), wizard);
    if held >= limit {
        return Err(Reject::HeroLimit(wizard.0));
    }
    Ok(create_hero(tx, def, wizard, at))
}

/// Creates the hero unit for `def` (fixed abilities not already in the ruleset's unit record,
/// plus the random picks; see `hire_hero`).
pub fn create_hero(tx: &mut Tx, def: &HeroDef, wizard: WizardId, at: TileRef) -> UnitId {
    let record_fixed = tx
        .state()
        .ruleset()
        .unit_abilities
        .get(&def.id)
        .cloned()
        .unwrap_or_default();
    let mut taken: Vec<String> = record_fixed.clone();
    for a in &def.fixed {
        if !taken.contains(a) {
            taken.push(a.clone());
        }
    }
    let mut abilities: Vec<String> = def
        .fixed
        .iter()
        .filter(|a| !record_fixed.contains(a))
        .cloned()
        .collect();
    let mut candidates: Vec<String> = def
        .random_table
        .iter()
        .filter(|a| !taken.contains(a))
        .cloned()
        .collect();
    for _ in 0..def.random_picks {
        if candidates.is_empty() {
            break;
        }
        let sides = u32::try_from(candidates.len()).unwrap_or(u32::MAX);
        let index = tx.draw_die(ABILITY_STREAM, u64::from(wizard.0), sides) - 1;
        abilities.push(candidates.remove(index as usize));
    }
    let mut c = Components::new();
    c.insert(String::from(UNIT_TYPE), Value::Text(def.id.clone()));
    c.insert(String::from(PLANE_KEY), Value::Int(i64::from(at.plane)));
    c.insert(String::from(HERO), Value::Bool(true));
    c.insert(String::from(EXPERIENCE), Value::Int(0));
    c.insert(
        String::from(ABILITIES),
        Value::List(
            abilities
                .iter()
                .map(|a| Value::Text(a.to_string()))
                .collect(),
        ),
    );
    let moves_left = mysteries_core::units::record_move_points(tx.state(), &c);
    tx.create_unit(Unit {
        x: at.x,
        y: at.y,
        c,
        owner: Some(wizard),
        moves_left,
    })
}

/// Raises up to `count` undead units of record `unit_type` for `wizard` on `at` after a battle
/// (CMB-18, T-092a), while the stack there holds fewer than the ruleset's `max_stack` units. A
/// raised unit gains no experience and does not heal. Returns the units made.
pub fn raise_undead(
    tx: &mut Tx,
    wizard: WizardId,
    unit_type: &str,
    at: TileRef,
    count: u32,
) -> Vec<UnitId> {
    let limit = usize::from(tx.state().ruleset().max_stack);
    let mut made = Vec::new();
    for _ in 0..count {
        if stack_size(tx.state(), wizard, at) >= limit {
            break;
        }
        let mut c = Components::new();
        c.insert(String::from(UNIT_TYPE), Value::Text(unit_type.to_string()));
        c.insert(String::from(PLANE_KEY), Value::Int(i64::from(at.plane)));
        c.insert(String::from(crate::experience::NO_XP), Value::Bool(true));
        c.insert(String::from(crate::healing::NO_HEAL), Value::Bool(true));
        let moves_left = mysteries_core::units::record_move_points(tx.state(), &c);
        made.push(tx.create_unit(Unit {
            x: at.x,
            y: at.y,
            c,
            owner: Some(wizard),
            moves_left,
        }));
    }
    made
}

/// A prisoner reward from a site (HER-06 and WLD-38): the prisoner hero `def` joins `wizard`'s
/// victorious stack on `at` only if that stack has fewer than `stack_limit` units and the wizard
/// holds fewer than `hero_limit` heroes. Otherwise the reward is lost and nothing changes, which
/// is `Ok(None)`. Refusal is not an error here: the battle has already been won.
pub fn prisoner_joins(
    tx: &mut Tx,
    def: &HeroDef,
    wizard: WizardId,
    at: TileRef,
    stack_limit: usize,
    hero_limit: usize,
) -> Option<UnitId> {
    let stack_full = stack_size(tx.state(), wizard, at) >= stack_limit;
    let heroes_full = held_heroes(tx.state(), wizard) >= hero_limit;
    if stack_full || heroes_full {
        return None;
    }
    Some(create_hero(tx, def, wizard, at))
}

/// One entry of a hero pool: a hero's unit type and the data tags that place it in subsets.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PoolEntry {
    pub id: String,
    pub tags: Vec<String>,
}

/// The hero types a summon or a prisoner can draw from (HER-11). Entries are kept in ID order so a
/// draw is the same for the same state.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct HeroPool {
    entries: Vec<PoolEntry>,
}

impl HeroPool {
    /// Builds a pool from its entries, sorted by ID.
    pub fn new(mut entries: Vec<PoolEntry>) -> Self {
        entries.sort_by(|a, b| a.id.cmp(&b.id));
        Self { entries }
    }

    /// The pool's hero IDs, in order.
    pub fn ids(&self) -> Vec<&str> {
        self.entries.iter().map(|e| e.id.as_str()).collect()
    }

    /// Draws one hero ID. The candidates are the entries tagged `subset`; when none is tagged,
    /// the fallback draws from the whole pool (HER-11: a summon falls back to any hero). Returns
    /// `None` only when the pool is empty. The draw uses `stream` through `Tx::draw_die`.
    pub fn pick(&self, tx: &mut Tx, stream: &str, key: u64, subset: &str) -> Option<String> {
        self.pick_available(tx, stream, key, subset, &BTreeSet::new(), false)
    }

    /// As [`HeroPool::pick`], skipping the heroes in `taken` (heroes the wizard already holds).
    /// When no available hero carries `subset`, the fallback draws from every available hero. With
    /// `one_roll` (the core bug, `core.call-champion-one-roll-fallback`) the fallback instead
    /// draws one hero from the whole pool and gives up if that hero is taken (HER-11).
    pub fn pick_available(
        &self,
        tx: &mut Tx,
        stream: &str,
        key: u64,
        subset: &str,
        taken: &BTreeSet<String>,
        one_roll: bool,
    ) -> Option<String> {
        let free = |e: &&PoolEntry| !taken.contains(&e.id);
        let tagged: Vec<&PoolEntry> = self
            .entries
            .iter()
            .filter(|e| e.tags.iter().any(|t| t == subset))
            .filter(free)
            .collect();
        let one_roll = one_roll && tagged.is_empty();
        let candidates: Vec<&PoolEntry> = if !tagged.is_empty() {
            tagged
        } else if one_roll {
            self.entries.iter().collect()
        } else {
            self.entries.iter().filter(free).collect()
        };
        if candidates.is_empty() {
            return None;
        }
        let sides = u32::try_from(candidates.len()).unwrap_or(u32::MAX);
        let index = tx.draw_die(stream, key, sides) - 1;
        let pick = candidates[index as usize];
        // The one-roll fallback has no second try: a hero already held ends the summon.
        (!(one_roll && taken.contains(&pick.id))).then(|| pick.id.clone())
    }
}

/// Where a dead hero's items go (HER-06): to the battle's winner, unless the killing effect is
/// tagged `destroys-items`, in which case they are destroyed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ItemFate {
    ToWinner,
    Destroyed,
}

/// The effect tag that destroys a dead hero's items (Banish, Cracks Call, Disintegrate, Dispel
/// Evil, Holy Word and Unsummon in the content).
pub const DESTROYS_ITEMS: &str = "destroys-items";

/// The unit component a killing effect writes, as a list of text tags, before the unit falls.
/// A hero carrying `destroys-items` among them loses its items for good (HER-06, T-078a1).
pub const DEATH_TAGS: &str = "core:component/death-tags";

/// The fate of a dead hero's items given the tags of the effect that killed it.
pub fn item_fate(effect_tags: &[&str]) -> ItemFate {
    if effect_tags.contains(&DESTROYS_ITEMS) {
        ItemFate::Destroyed
    } else {
        ItemFate::ToWinner
    }
}

/// Settles the items of a unit that has just fallen in battle (HER-06, T-078a1; AT-HER-07). A
/// hero whose `DEATH_TAGS` hold `destroys-items`, or whose battle has no winning wizard, loses
/// its items; otherwise they go to `winner` through `items::grant` (a full vault asks the winner).
/// Returns the events the transfer raises. A unit that is not a hero holds nothing.
pub fn drop_items(
    tx: &mut mysteries_core::Tx,
    unit: mysteries_std::ids::UnitId,
    winner: Option<mysteries_std::ids::WizardId>,
) -> Result<Vec<(mysteries_core::EventKind, mysteries_core::Visibility)>, mysteries_core::Reject> {
    let tags: Vec<String> = match tx
        .state()
        .units
        .get(&unit)
        .and_then(|u| u.c.get(DEATH_TAGS))
    {
        Some(mysteries_std::value::Value::List(l)) => l
            .iter()
            .filter_map(|v| match v {
                mysteries_std::value::Value::Text(t) => Some(t.clone()),
                _ => None,
            })
            .collect(),
        _ => Vec::new(),
    };
    let tag_refs: Vec<&str> = tags.iter().map(String::as_str).collect();
    match (item_fate(&tag_refs), winner) {
        (ItemFate::ToWinner, Some(w)) => mysteries_core::items::transfer_held(tx, unit, w),
        _ => {
            mysteries_core::items::destroy_held(tx, unit);
            Ok(Vec::new())
        }
    }
}
