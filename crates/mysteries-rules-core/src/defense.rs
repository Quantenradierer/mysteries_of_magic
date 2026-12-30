//! Global cast announcements and duplicate refusal (MAG-17, T-086a).
//!
//! A global enchantment is a row with `TargetRef::World`. Casting one emits `global.cast`, which
//! every seat sees, and a second copy of a global already in effect is refused, so nothing
//! changes. The spec allows refusal or replacement; no content says which, so refusal is the
//! default here (T-086a notes).
//!
//! Spell Ward (MAG-16, T-199, design): a city's ward realm lives in `Meta::accumulators`, and
//! `ward_refuses` is the `spell.beforeCast` check for a city target. A completed global spell is cast
//! here by the overland phase (T-240c). `before_cast` is the counter-magic and Suppress Magic
//! check (T-240a); Detect Magic and Awareness are in `information` (T-240b).

use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::state::{Enchantment, GameState, MetaWriter, TargetRef};
use mysteries_core::tx::Tx;
use mysteries_core::{EventKind, Reject, Visibility};
use mysteries_std::ids::{EnchId, WizardId};

/// Casts the global enchantment `record` for `caster`. Refused with `AlreadyInEffect` when a
/// global with the same record is in effect; a refused cast writes nothing. On success it creates
/// the row and returns the `GlobalCast` announcement.
pub fn cast_global(
    tx: &mut Tx,
    caster: WizardId,
    record: &str,
    cost: i64,
    upkeep: i64,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let in_effect = tx
        .state()
        .enchantments
        .iter()
        .any(|(_, e)| e.target == TargetRef::World && e.record == record);
    if in_effect {
        return Err(Reject::AlreadyInEffect(String::from(record)));
    }
    tx.create_enchantment(Enchantment {
        target: TargetRef::World,
        caster,
        record: String::from(record),
        upkeep,
        cost,
    });
    // Nature's Sight shows the whole map at once (T-812c).
    if mysteries_core::enchant::has_rule(tx.state(), record, "global:revealMap") {
        mysteries_core::units::stamp_wizard(tx, caster)?;
    }
    // Awareness establishes contact with every wizard (MAG-16).
    let awareness_record = &tx.state().ruleset().awareness_record;
    if !awareness_record.is_empty() && record == awareness_record {
        mysteries_core::diplomacy::establish_all_contacts(tx, caster);
    }
    Ok(alloc::vec![(
        EventKind::GlobalCast {
            wizard: caster.0,
            spell: String::from(record),
        },
        Visibility::All,
    )])
}

/// The dispel contest of a duplicate global cast (MAG-17). The global `record` is already in
/// effect. When its caster is another wizard, `caster` rolls a dispel of strength `strength`
/// against it (`mysteries_core::dispel::chance_percent`, cost factor 1, the core base). A win removes the
/// old row and returns `(true, events)`; the caller then casts the new copy as usual. A loss, or a
/// copy the caster already owns, returns `(false, events)` and changes nothing but the roll.
pub fn contest_duplicate(
    tx: &mut Tx,
    caster: WizardId,
    record: &str,
    strength: i64,
) -> Result<(bool, Vec<(EventKind, Visibility)>), Reject> {
    let existing = tx
        .state()
        .enchantments
        .iter()
        .find(|(_, e)| e.target == TargetRef::World && e.record == record)
        .map(|(id, e)| (*id, e.caster, e.cost));
    let Some((id, owner, cost)) = existing else {
        return Ok((true, Vec::new()));
    };
    if owner == caster {
        return Ok((false, Vec::new()));
    }
    let Some(pct) = mysteries_core::dispel::chance_percent(strength, cost, 1) else {
        return Ok((false, Vec::new()));
    };
    let roll = tx.draw_die(mysteries_core::dispel::DISPEL_STREAM, u64::from(id.0), 100);
    if roll > pct {
        return Ok((
            false,
            alloc::vec![(
                EventKind::DispelFailed {
                    enchantment: id.0,
                    wizard: owner.0,
                },
                Visibility::All,
            )],
        ));
    }
    let removed = mysteries_core::enchant::remove_with_events(tx, id, false);
    Ok((true, removed))
}

/// The Spell Ward spell's record ID (T-240).
pub const SPELL_WARD: &str = "core:spell/spell-ward";

/// The Suppress Magic global's record ID (MAG-16, T-531).
pub const SUPPRESS_MAGIC: &str = "core:spell/suppress-magic";

/// The dispel strength of Suppress Magic (`ruleConstants/suppress-magic`): standard's strength 500
/// force against every rival overland spell (`core overland spell rules`).
pub const SUPPRESS_MAGIC_STRENGTH: i64 = 500;

pub use mysteries_core::targeting::{set_ward, ward_realm, ward_refuses, WARD_PREFIX};

/// Accumulator key prefix of a Counter Magic pool: `core:counter.<enchantment>` holds the
/// dispel strength left in the combat enchantment. A missing key is an empty pool.
pub const COUNTER_PREFIX: &str = "core:counter.";

fn counter_key(ench: EnchId) -> String {
    alloc::format!("{COUNTER_PREFIX}{}", ench.0)
}

/// The strength left in a Counter Magic enchantment's pool (0 when none is stored).
pub fn counter_pool(s: &GameState, ench: EnchId) -> i64 {
    s.meta()
        .accumulators
        .get(&counter_key(ench))
        .copied()
        .unwrap_or(0)
}

/// Sets a Counter Magic pool (the mana invested in the combat enchantment); 0 or less removes it.
pub fn set_counter_pool(tx: &mut Tx, ench: EnchId, strength: i64) {
    let mut all = tx.state().meta().accumulators.clone();
    if strength > 0 {
        all.insert(counter_key(ench), strength);
    } else {
        all.remove(&counter_key(ench));
    }
    MetaWriter::new(tx, ()).set_accumulators(all);
}

/// What `before_cast` decided about one spell.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CastCheck {
    /// No counter-magic stopped the spell.
    Proceed,
    /// The spell fizzles; the enchantment is the Counter Magic or Suppress Magic that stopped it.
    Countered(EnchId),
}

/// The `spell.beforeCast` check for counter-magic and Suppress Magic (MAG-16, T-240a). `cost` is
/// the spell's casting cost, the `C` of the dispel chance (`mysteries_core::dispel::chance_percent`,
/// factor 1).
///
/// - Every Suppress Magic enchantment (record `suppress_record`) owned by a wizard other than
///   `caster` rolls a dispel of `suppress_strength` against the spell, in enchantment ID order.
/// - `counter`, when given, is a Counter Magic enchantment: if another wizard owns it, it rolls a
///   dispel of its pool against the spell. The pool shrinks by `cost` whether or not it wins,
///   and the enchantment's pool entry goes when it is used up.
///
/// The first success returns `Countered`; rolls after it are not drawn. A spell the caster's own
/// enchantments cover is never rolled against.
pub fn before_cast(
    tx: &mut Tx,
    caster: WizardId,
    cost: i64,
    suppress_record: &str,
    suppress_strength: i64,
    counter: Option<EnchId>,
) -> CastCheck {
    let suppressors: Vec<EnchId> = tx
        .state()
        .enchantments
        .iter()
        .filter(|(_, e)| {
            e.target == TargetRef::World && e.record == suppress_record && e.caster != caster
        })
        .map(|(id, _)| *id)
        .collect();
    for id in suppressors {
        if let Some(pct) = mysteries_core::dispel::chance_percent(suppress_strength, cost, 1) {
            let roll = tx.draw_die(mysteries_core::dispel::DISPEL_STREAM, u64::from(id.0), 100);
            if roll <= pct {
                return CastCheck::Countered(id);
            }
        }
    }
    let Some(id) = counter else {
        return CastCheck::Proceed;
    };
    let owned_by_rival = tx
        .state()
        .enchantments
        .get(&id)
        .is_some_and(|e| e.caster != caster);
    let pool = counter_pool(tx.state(), id);
    if !owned_by_rival || pool <= 0 {
        return CastCheck::Proceed;
    }
    let countered = match mysteries_core::dispel::chance_percent(pool, cost, 1) {
        Some(pct) => {
            tx.draw_die(mysteries_core::dispel::DISPEL_STREAM, u64::from(id.0), 100) <= pct
        }
        None => false,
    };
    set_counter_pool(tx, id, pool.saturating_sub(cost.max(0)));
    if countered {
        CastCheck::Countered(id)
    } else {
        CastCheck::Proceed
    }
}

/// The realms a global counter enchantment guards its owner against, by its rule tag (T-812c): Life
/// Force the Death realm, Tranquility the Chaos realm. Nature's Wrath punishes instead
/// (`overland_spells::natures_wrath`).
const REALM_COUNTERS: [(&str, &[&str]); 2] = [
    ("global:lifeForce", &["core:realm/death"]),
    ("global:tranquility", &["core:realm/chaos"]),
];

/// The overland cast check of the realm counters (T-812c, MAG-16): every rival's Life Force or
/// Tranquility whose realm is the realm of `spell` rolls a dispel of `strength` against it, as
/// Suppress Magic does, in enchantment ID order. standard rolls them for overland casts only. The first success returns the enchantment
/// that stopped the spell; rolls after it are not drawn. A caster's own enchantments never roll.
pub fn realm_counter(
    tx: &mut Tx,
    caster: WizardId,
    cost: i64,
    spell: &str,
    strength: i64,
) -> Option<EnchId> {
    let realm = tx.state().ruleset().spell_realm_ids.get(spell)?.clone();
    let guards: Vec<EnchId> = tx
        .state()
        .enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::World && e.caster != caster)
        .filter(|(_, e)| {
            let rules = tx.state().ruleset().enchant_rules.get(&e.record);
            REALM_COUNTERS.iter().any(|(key, realms)| {
                realms.contains(&realm.as_str())
                    && rules.is_some_and(|list| list.iter().any(|(k, _)| k == key))
            })
        })
        .map(|(id, _)| *id)
        .collect();
    for id in guards {
        if let Some(pct) = mysteries_core::dispel::chance_percent(strength, cost, 1) {
            let roll = tx.draw_die(mysteries_core::dispel::DISPEL_STREAM, u64::from(id.0), 100);
            if roll <= pct {
                return Some(id);
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use mysteries_core::state::GameState;
    use mysteries_core::tx::transact;
    use mysteries_std::ids::CityId;

    const EARTH: i64 = 2;
    const FIRE: i64 = 1;

    #[test]
    fn ward_refuses_only_its_realm_and_only_its_city() {
        let mut s = GameState::new(1, 60, 40);
        assert!(!ward_refuses(&s, CityId(7), EARTH));
        transact(&mut s, |tx| set_ward(tx, CityId(7), Some(EARTH))).unwrap();
        assert_eq!(ward_realm(&s, CityId(7)), Some(EARTH));
        assert!(ward_refuses(&s, CityId(7), EARTH));
        assert!(!ward_refuses(&s, CityId(7), FIRE));
        assert!(!ward_refuses(&s, CityId(8), EARTH));
    }

    #[test]
    fn realm_ordinal_zero_is_a_real_ward_and_removal_clears_it() {
        let mut s = GameState::new(1, 60, 40);
        transact(&mut s, |tx| set_ward(tx, CityId(7), Some(0))).unwrap();
        assert!(ward_refuses(&s, CityId(7), 0));
        transact(&mut s, |tx| set_ward(tx, CityId(7), None)).unwrap();
        assert_eq!(ward_realm(&s, CityId(7)), None);
        assert!(!ward_refuses(&s, CityId(7), 0));
    }

    #[test]
    fn an_unwarded_city_writes_no_accumulator_key() {
        let mut s = GameState::new(1, 60, 40);
        let hash = s.hash();
        transact(&mut s, |tx| set_ward(tx, CityId(7), None)).unwrap();
        assert!(s.meta().accumulators.is_empty());
        assert_eq!(s.hash(), hash);
    }

    const GLOBAL: &str = "test:spell/global";

    #[test]
    fn first_global_is_announced_and_a_second_copy_is_refused_unchanged() {
        let mut s = GameState::new(1, 60, 40);
        let (events, _) =
            transact(&mut s, |tx| cast_global(tx, WizardId(1), GLOBAL, 100, 0)).unwrap();
        assert!(matches!(
            events.as_slice(),
            [(EventKind::GlobalCast { wizard: 1, spell }, Visibility::All)] if spell == GLOBAL
        ));
        assert_eq!(s.enchantments.len(), 1);

        let hash = s.hash();
        let refused = transact(&mut s, |tx| cast_global(tx, WizardId(2), GLOBAL, 100, 0));
        assert_eq!(refused.err(), Some(Reject::AlreadyInEffect(GLOBAL.into())));
        assert_eq!(s.enchantments.len(), 1);
        assert_eq!(s.hash(), hash);
    }

    #[test]
    fn a_different_global_is_allowed() {
        let mut s = GameState::new(1, 60, 40);
        transact(&mut s, |tx| cast_global(tx, WizardId(1), GLOBAL, 100, 0)).unwrap();
        transact(&mut s, |tx| {
            cast_global(tx, WizardId(1), "test:spell/other", 50, 0)
        })
        .unwrap();
        assert_eq!(s.enchantments.len(), 2);
    }

    #[test]
    fn a_duplicate_owned_by_another_wizard_is_contested_and_a_win_replaces_it() {
        let mut s = GameState::new(1, 60, 40);
        transact(&mut s, |tx| cast_global(tx, WizardId(1), GLOBAL, 100, 0)).unwrap();
        // Strength far above the cost gives a 100% chance: the old copy goes, the new one stands.
        let (events, _) = transact(&mut s, |tx| {
            let (won, contest) = contest_duplicate(tx, WizardId(2), GLOBAL, 1_000_000)?;
            assert!(won);
            let mut out = contest;
            out.extend(cast_global(tx, WizardId(2), GLOBAL, 50, 0)?);
            Ok(out)
        })
        .unwrap();
        assert!(events
            .iter()
            .any(|(k, _)| matches!(k, EventKind::EnchantmentRemoved { .. })));
        assert!(matches!(
            events.last(),
            Some((EventKind::GlobalCast { wizard: 2, .. }, Visibility::All))
        ));
        assert_eq!(s.enchantments.len(), 1);
        let owner = s.enchantments.iter().next().map(|(_, e)| e.caster);
        assert_eq!(owner, Some(WizardId(2)));
    }

    #[test]
    fn a_lost_contest_and_an_own_copy_change_nothing_but_the_roll() {
        let mut s = GameState::new(1, 60, 40);
        transact(&mut s, |tx| cast_global(tx, WizardId(1), GLOBAL, 100, 0)).unwrap();
        // Zero strength gives a 0% chance: every roll loses, and the old copy stays.
        let ((_, events), _) =
            transact(&mut s, |tx| contest_duplicate(tx, WizardId(2), GLOBAL, 0)).unwrap();
        assert!(matches!(
            events.as_slice(),
            [(EventKind::DispelFailed { wizard: 1, .. }, Visibility::All)]
        ));
        assert_eq!(s.enchantments.len(), 1);
        // The owner's own copy is refused without a roll.
        let hash = s.hash();
        let (won, events) = transact(&mut s, |tx| {
            contest_duplicate(tx, WizardId(1), GLOBAL, 1_000_000)
        })
        .unwrap()
        .0;
        assert!(!won);
        assert!(events.is_empty());
        assert_eq!(s.hash(), hash);
    }

    const SUPPRESS: &str = "test:spell/suppress-magic";
    const COUNTER: &str = "test:spell/counter-magic";

    fn cast(s: &mut GameState, who: u32, record: &str, target: TargetRef) -> EnchId {
        transact(s, |tx| {
            Ok(tx.create_enchantment(Enchantment {
                target,
                caster: WizardId(who),
                record: record.into(),
                upkeep: 0,
                cost: 100,
            }))
        })
        .unwrap()
        .0
    }

    #[test]
    fn suppress_magic_stops_a_rival_spell_but_not_its_owners() {
        let mut s = GameState::new(1, 60, 40);
        let id = cast(&mut s, 1, SUPPRESS, TargetRef::World);
        let rival = transact(&mut s, |tx| {
            Ok(before_cast(tx, WizardId(2), 50, SUPPRESS, 1_000_000, None))
        })
        .unwrap()
        .0;
        assert_eq!(rival, CastCheck::Countered(id));
        let hash = s.hash();
        let own = transact(&mut s, |tx| {
            Ok(before_cast(tx, WizardId(1), 50, SUPPRESS, 1_000_000, None))
        })
        .unwrap()
        .0;
        assert_eq!(own, CastCheck::Proceed);
        assert_eq!(s.hash(), hash);
    }

    #[test]
    fn a_weak_suppress_magic_lets_the_spell_through() {
        let mut s = GameState::new(1, 60, 40);
        cast(&mut s, 1, SUPPRESS, TargetRef::World);
        let r = transact(&mut s, |tx| {
            Ok(before_cast(tx, WizardId(2), 50, SUPPRESS, 0, None))
        })
        .unwrap()
        .0;
        assert_eq!(r, CastCheck::Proceed);
    }

    #[test]
    fn counter_magic_counters_a_rival_and_its_pool_shrinks() {
        let mut s = GameState::new(1, 60, 40);
        let id = cast(&mut s, 1, COUNTER, TargetRef::Wizard(WizardId(1)));
        transact(&mut s, |tx| {
            set_counter_pool(tx, id, 1_000_000);
            Ok(())
        })
        .unwrap();
        let r = transact(&mut s, |tx| {
            Ok(before_cast(tx, WizardId(2), 40, SUPPRESS, 0, Some(id)))
        })
        .unwrap()
        .0;
        assert_eq!(r, CastCheck::Countered(id));
        assert_eq!(counter_pool(&s, id), 1_000_000 - 40);
    }

    #[test]
    fn counter_magic_ignores_its_owner_and_an_empty_pool() {
        let mut s = GameState::new(1, 60, 40);
        let id = cast(&mut s, 1, COUNTER, TargetRef::Wizard(WizardId(1)));
        transact(&mut s, |tx| {
            set_counter_pool(tx, id, 1_000_000);
            Ok(())
        })
        .unwrap();
        let own = transact(&mut s, |tx| {
            Ok(before_cast(tx, WizardId(1), 40, SUPPRESS, 0, Some(id)))
        })
        .unwrap()
        .0;
        assert_eq!(own, CastCheck::Proceed);
        assert_eq!(counter_pool(&s, id), 1_000_000);
        transact(&mut s, |tx| {
            set_counter_pool(tx, id, 0);
            Ok(())
        })
        .unwrap();
        let empty = transact(&mut s, |tx| {
            Ok(before_cast(tx, WizardId(2), 40, SUPPRESS, 0, Some(id)))
        })
        .unwrap()
        .0;
        assert_eq!(empty, CastCheck::Proceed);
        assert!(s.meta().accumulators.is_empty());
    }

    #[test]
    fn awareness_establishes_contact_with_all_wizards() {
        let mut s = GameState::new(1, 60, 40);
        for seat in [0, 1] {
            s.apply(&mysteries_core::Command::SetSeat {
                seat: mysteries_std::ids::SeatId(seat),
                controller: mysteries_core::state::SeatController::LocalHuman,
            })
            .unwrap();
            s.apply(&mysteries_core::Command::CreateWizard {
                seat: mysteries_std::ids::SeatId(seat),
            })
            .unwrap();
        }
        s.ruleset_mut().awareness_record = "core:spell/all-seeing".into();
        assert!(!mysteries_core::diplomacy::in_contact(
            &s,
            WizardId(1),
            WizardId(2)
        ));
        transact(&mut s, |tx| {
            cast_global(tx, WizardId(1), "core:spell/all-seeing", 500, 3)
        })
        .unwrap();
        assert!(mysteries_core::diplomacy::in_contact(
            &s,
            WizardId(1),
            WizardId(2)
        ));
    }
}
