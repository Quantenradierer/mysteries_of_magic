//! The Summoning Circle and summoned units (T-085; UNT-10, DIP-11, AT-UNT-10).
//!
//! A wizard's circle is a city component: the owned city that carries `CIRCLE`. With no city
//! marked, the wizard's fortress city is the circle (DIP-11: the fortress is the default). Moving
//! the circle is `relocate`, which only moves the marker between cities the wizard owns. A
//! summon is a unit typed by its record, placed on the circle's tile and marked `SUMMONED`, so
//! its upkeep and experience rules can see it (T-085a). `SummonSink` performs a hook's
//! `spawnUnit` action at the holder's wizard's circle; `ContentId`s map to unit records through
//! the caller's table, as terrain does in `enchant_effects`.
//!
//! Nothing here adds a state field: the marker is a city component, so the save format is
//! unchanged. Numbers and unit records come from content.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::cities::owner_of;
use mysteries_core::state::{CityWriter, Components, GameState, Unit};
use mysteries_core::tx::Tx;
use mysteries_core::Reject;
use mysteries_map::TileRef;
use mysteries_rules::{ActionSink, Applied, ContentId, Holder};
use mysteries_std::ids::{CityId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::combat::SUMMONED;
use crate::heroes::{create_hero, HeroDef, HeroPool};
use crate::setup::{FORTRESS, UNIT_TYPE};
use crate::world_mapgen::PLANE_KEY;

/// The city component that marks the Summoning Circle. Only owned cities carry it, and at most
/// one of a wizard's cities does once `relocate` has run.
pub const CIRCLE: &str = "core:component/summoning-circle";

/// The city that is the wizard's Summoning Circle: the owned city marked `CIRCLE` (lowest ID
/// first), or else the owned fortress city. `None` when the wizard owns no such city.
pub fn circle_city(s: &GameState, wizard: WizardId) -> Option<CityId> {
    let owned = || {
        s.cities
            .iter()
            .filter(move |(id, _)| owner_of(s, id.0) == Some(wizard))
    };
    owned()
        .find(|(_, row)| row.c.contains_key(CIRCLE))
        .or_else(|| owned().find(|(_, row)| mysteries_core::cities::is_fortress(row, FORTRESS)))
        .map(|(id, _)| *id)
}

/// Moves the wizard's Summoning Circle to `city`, which it must own. The marker is taken off
/// every other city the wizard owns, so the circle is in one place. Refused (`NotYourCity`)
/// for a city that does not exist or belongs to someone else; nothing is written then.
pub fn relocate(tx: &mut Tx, wizard: WizardId, city: CityId) -> Result<(), Reject> {
    if !tx.state().cities.contains(&city) || owner_of(tx.state(), city.0) != Some(wizard) {
        return Err(Reject::NotYourCity(city.0));
    }
    if mysteries_core::enchant::world_sum(tx.state(), "global:planarSeal") != 0 {
        let target_plane = match tx
            .state()
            .cities
            .get(&city)
            .and_then(|c| c.c.get(PLANE_KEY))
        {
            Some(Value::Int(p)) => u8::try_from(*p).unwrap_or(0),
            _ => 0,
        };
        if let Some(current) = circle_tile(tx.state(), wizard) {
            if current.plane != target_plane {
                return Err(Reject::InvalidOption(alloc::format!(
                    "planar seal: city {}",
                    city.0
                )));
            }
        }
    }
    let others: Vec<CityId> = tx
        .state()
        .cities
        .iter()
        .filter(|(id, row)| {
            **id != city && row.c.contains_key(CIRCLE) && owner_of(tx.state(), id.0) == Some(wizard)
        })
        .map(|(id, _)| *id)
        .collect();
    for other in others {
        CityWriter::new(tx, other).remove_component(CIRCLE);
    }
    CityWriter::new(tx, city).set_component(String::from(CIRCLE), Value::Bool(true));
    Ok(())
}

/// The tile of the wizard's circle, read from the city's row.
pub fn circle_tile(s: &GameState, wizard: WizardId) -> Option<TileRef> {
    let id = circle_city(s, wizard)?;
    let row = s.cities.get(&id)?;
    let plane = match row.c.get(PLANE_KEY) {
        Some(Value::Int(p)) => u8::try_from(*p).unwrap_or(0),
        _ => 0,
    };
    Some(TileRef {
        plane,
        x: row.x,
        y: row.y,
    })
}

/// Creates a summoned unit of record `unit_type` for `wizard` on `at`. The unit carries the
/// `SUMMONED` marker.
pub fn summon_at(
    tx: &mut Tx,
    wizard: WizardId,
    unit_type: &str,
    at: TileRef,
) -> Result<UnitId, Reject> {
    let mut c = Components::new();
    c.insert(
        String::from(UNIT_TYPE),
        Value::Text(String::from(unit_type)),
    );
    c.insert(String::from(PLANE_KEY), Value::Int(i64::from(at.plane)));
    c.insert(String::from(SUMMONED), Value::Bool(true));
    let moves_left = mysteries_core::units::record_move_points(tx.state(), &c);
    Ok(tx.create_unit(Unit {
        x: at.x,
        y: at.y,
        c,
        owner: Some(wizard),
        moves_left,
    }))
}

/// Creates a summoned unit of record `unit_type` for `wizard` on its Summoning Circle. The unit
/// carries the `SUMMONED` marker. Refused (`MissingRequirement`) when the wizard has no circle.
pub fn summon(tx: &mut Tx, wizard: WizardId, unit_type: &str) -> Result<UnitId, Reject> {
    let at = circle_tile(tx.state(), wizard)
        .ok_or_else(|| Reject::MissingRequirement(String::from("summoning circle")))?;
    summon_at(tx, wizard, unit_type, at)
}

/// The RNG stream a summon-hero draw uses (HER-02), keyed by the casting wizard.
pub const HERO_SUMMON_STREAM: &str = "heroSummon";
/// The pool subset a summon-hero draws from. With no entry tagged with it the draw falls back to
/// the whole pool (HER-11).
pub const HERO_SUMMON_SUBSET: &str = "summon";

/// Summons a random hero from `pool` for `wizard` on its Summoning Circle, at no cost (HER-02,
/// AT-HER-03). The hero is created as a hiring creates one (`heroes::create_hero`), so it has the
/// hero marker, zero experience and its abilities. `defs` maps each pool entry to its record.
/// Refused (`MissingRequirement`) when the wizard has no circle, or the pool is empty or names a
/// hero with no record; nothing changes then. Mana and gold are not touched.
pub fn call_champion(
    tx: &mut Tx,
    wizard: WizardId,
    pool: &HeroPool,
    defs: &BTreeMap<String, HeroDef>,
) -> Result<UnitId, Reject> {
    let at = circle_tile(tx.state(), wizard)
        .ok_or_else(|| Reject::MissingRequirement(String::from("summoning circle")))?;
    crate::heroes::check_hero_capacity(tx.state(), wizard, at)?;
    // The heroes the wizard already holds are not eligible (HER-11).
    let mut taken: alloc::collections::BTreeSet<String> = tx
        .state()
        .units
        .iter()
        .map(|(_, u)| u)
        .filter(|u| u.owner == Some(wizard))
        .filter_map(|u| match u.c.get(UNIT_TYPE) {
            Some(Value::Text(record)) => Some(record.clone()),
            _ => None,
        })
        .collect();
    // A fallen hero is gone for good (HER-06): only Resurrection brings it back.
    taken.extend(
        pool.ids()
            .into_iter()
            .filter(|id| {
                tx.state()
                    .meta()
                    .accumulators
                    .contains_key(&crate::offers::hero_dead_key(wizard, id))
            })
            .map(String::from),
    );
    // Heroes whose book requirements the wizard does not meet are not eligible (HER-09, HER-11).
    if let Some(row) = tx.state().wizards.get(&wizard) {
        let reqs = &tx.state().ruleset().hero_requirements;
        taken.extend(
            pool.ids()
                .into_iter()
                .filter(|id| {
                    reqs.get(*id).is_some_and(|need| {
                        !need.books.iter().all(|(realm, n)| {
                            row.realm_books.get(realm).copied().unwrap_or(0) >= *n
                        })
                    })
                })
                .map(String::from),
        );
    }
    let id = pool
        .pick_available(
            tx,
            HERO_SUMMON_STREAM,
            u64::from(wizard.0),
            HERO_SUMMON_SUBSET,
            &taken,
            false,
        )
        .ok_or_else(|| Reject::MissingRequirement(String::from("hero pool")))?;
    let def = defs
        .get(&id)
        .ok_or_else(|| Reject::MissingRequirement(id.clone()))?;
    Ok(create_hero(tx, def, wizard, at))
}

/// Fizzle outcomes for hero/summon-unit casts: missing circle/pool, hero limit, or 9/9 stack
/// capacity are swallowed cleanly so the spell completes without soft-locking turn advancement.
pub(crate) fn fizzle_hero_summon(res: Result<UnitId, Reject>) -> Result<(), Reject> {
    match res {
        Ok(_)
        | Err(Reject::MissingRequirement(_))
        | Err(Reject::HeroLimit(_))
        | Err(Reject::StackTooLarge(_)) => Ok(()),
        Err(r) => Err(r),
    }
}

/// Registers a summon-hero spell's effect (T-085b): `spell` runs `call_champion` for its caster.
/// Like a summon, a caster with no circle, at hero limit, or on a full stack gets no hero and the
/// cast completes.
pub fn install_hero_cast(
    state: &mut GameState,
    spell: &str,
    pool: HeroPool,
    defs: BTreeMap<String, HeroDef>,
) {
    state
        .phase_rules_mut()
        .register_spell_effect(spell, move |tx, wizard, _| {
            fizzle_hero_summon(call_champion(tx, wizard, &pool, &defs))
        });
}

/// Registers the Summoning Circle's relocation and each summon spell's effect on `state` (T-660).
/// `circle` is the circle spell's record ID: its answered `city:<id>` moves the circle through
/// `relocate`. Each `(spell, unit)` pair is a summon spell and the unit record it creates, run
/// through `SummonSink` as a `spawnUnit` action on the caster's circle. A caster with no circle
/// gets no unit (the cast completes and its mana stays spent). Content supplies the IDs.
pub fn install_casts(state: &mut GameState, circle: &str, summons: &[(&str, &str)]) {
    install_casts_with_water(state, circle, summons, &[]);
}

/// As [`install_casts`], and a summon spell with a `tile` target (`option == Some(...)`) places
/// the unit on that answered `tile:<plane>,<x>,<y>` instead of the Summoning Circle, requiring
/// the tile to be explored by the caster, on a terrain code in `water` (when non-empty), and free
/// of rival units.
pub fn install_casts_with_water(
    state: &mut GameState,
    circle: &str,
    summons: &[(&str, &str)],
    water: &[u8],
) {
    state
        .phase_rules_mut()
        .register_spell_effect(circle, |tx, wizard, option| {
            let Some(option) = option else {
                return Ok(());
            };
            let city = option
                .strip_prefix("city:")
                .and_then(|n| n.parse::<u32>().ok())
                .ok_or_else(|| Reject::InvalidOption(String::from(option)))?;
            relocate(tx, wizard, CityId(city))
        });
    let units: BTreeMap<ContentId, String> = summons
        .iter()
        .zip(1u32..)
        .map(|((_, unit), n)| (ContentId(n), String::from(*unit)))
        .collect();
    let water: Vec<u8> = water.to_vec();
    let can_summon_at = |s: &GameState, wizard: WizardId, opt: &str, water: &[u8]| -> bool {
        let Ok(tile) = crate::volcano::parse_tile(opt) else {
            return false;
        };
        let Ok(index) = s.map.index(tile) else {
            return false;
        };
        let Some(seat) = s
            .wizards
            .get(&wizard)
            .and_then(|w| u8::try_from(w.seat.0).ok())
        else {
            return false;
        };
        if s.map.fog(mysteries_map::FogLayer::Explored, seat, index) != Some(1) {
            return false;
        }
        if !water.is_empty() {
            let Some(terrain) = s.map.get(mysteries_map::LayerKey::Terrain, index) else {
                return false;
            };
            if !water.iter().any(|w| u32::from(*w) == terrain) {
                return false;
            }
        }
        !s.units
            .iter()
            .any(|(_, u)| u.owner != Some(wizard) && mysteries_core::units::tile_of(u) == tile)
    };
    for ((spell, unit), n) in summons.iter().zip(1u32..) {
        let units = units.clone();
        let unit_record = String::from(*unit);
        let water = water.clone();
        let water_check = water.clone();
        state
            .phase_rules_mut()
            .register_spell_target_check(spell, move |s, wizard, opt| {
                can_summon_at(s, wizard, opt, &water_check)
            });
        state
            .phase_rules_mut()
            .register_spell_effect(spell, move |tx, wizard, option| {
                if let Some(opt) = option {
                    let tile = crate::volcano::parse_tile(opt)?;
                    let bad = || Reject::InvalidOption(String::from(opt));
                    if !can_summon_at(tx.state(), wizard, opt, &water) {
                        return Err(bad());
                    }
                    summon_at(tx, wizard, &unit_record, tile)?;
                    return Ok(());
                }
                let mut sink = SummonSink { tx, units: &units };
                match sink.apply(Holder::Wizard(wizard), Applied::SpawnUnit(ContentId(n))) {
                    Ok(()) => Ok(()),
                    Err(SummonError::Reject(Reject::MissingRequirement(_))) => Ok(()),
                    Err(SummonError::Reject(r)) => Err(r),
                    // Every summon's record is in `units` and the holder is a wizard, so the
                    // remaining refusals cannot happen.
                    Err(other) => Err(Reject::MissingRequirement(alloc::format!("{other:?}"))),
                }
            });
    }
}

/// Why `SummonSink` refused a hook's action. A refusal rolls the command back.
#[derive(Debug, PartialEq, Eq)]
pub enum SummonError {
    /// The `spawnUnit` content ID has no unit record in the caller's table.
    UnknownUnit(ContentId),
    /// The holder names no wizard (a tile, site or the world).
    NoWizard,
    /// The hook asked for an action this sink does not perform.
    Unsupported,
    /// The summon itself was refused (no circle).
    Reject(Reject),
}

/// Performs `spawnUnit` actions for hooks: the holder's wizard gets a summon of the record the
/// caller maps the action's content ID to, on its circle. Other actions, decisions and rolls
/// are refused.
pub struct SummonSink<'t, 'a, 'm> {
    pub tx: &'t mut Tx<'a>,
    pub units: &'m BTreeMap<ContentId, String>,
}

impl ActionSink for SummonSink<'_, '_, '_> {
    type Error = SummonError;

    fn apply(&mut self, holder: Holder, act: Applied<'_>) -> Result<(), SummonError> {
        let Applied::SpawnUnit(id) = act else {
            return Err(SummonError::Unsupported);
        };
        let record = self
            .units
            .get(&id)
            .ok_or(SummonError::UnknownUnit(id))?
            .clone();
        let wizard = match holder {
            Holder::Wizard(w) | Holder::Unit { owner: w, .. } | Holder::City { owner: w, .. } => w,
            Holder::World | Holder::Site(_) => return Err(SummonError::NoWizard),
        };
        summon(self.tx, wizard, &record)
            .map(|_| ())
            .map_err(SummonError::Reject)
    }

    fn roll(&mut self, _stream: &str, _percent: i64) -> Result<bool, SummonError> {
        Err(SummonError::Unsupported)
    }

    fn open_decision(
        &mut self,
        _holder: Holder,
        _kind: &str,
        _options: &[String],
        _default: &str,
    ) -> Result<(), SummonError> {
        Err(SummonError::Unsupported)
    }
}
