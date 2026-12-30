//! Healing by location (T-074a; UNT-05, AT-UNT-05; design, design).
//!
//! A unit at half its hits heals 5% in the field, 10% in a city, 1/6 in a city with an Animists'
//! Guild, and 20% more when its stack holds a healer. The test unit has 15 figures of 4 hits, so
//! its maximum is 60 hits and each share is a whole number of hits.

use std::collections::BTreeMap;

use mysteries_core::battle::{FIGURES_KEY, WOUNDS_KEY};
use mysteries_core::ruleset::UnitProfile;
use mysteries_core::state::{City, Components, Unit, UnitWriter, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject};
use mysteries_rules_core::healing::{self, HealContent, HEALER_ID, HEAL_PHASE, NO_HEAL};
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

const WIZARD: WizardId = WizardId(1);
const GUILD: &str = "test:building/animists-guild";
const PIKEMEN: &str = "test:unit/pikemen";
const MAX_HITS: i64 = 60;

fn values() -> BTreeMap<String, i64> {
    [
        ("healFieldParts", 3),
        ("healCityParts", 6),
        ("healGuildParts", 10),
        ("healHealerParts", 12),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn content(guild: bool) -> HealContent {
    HealContent::new(&values(), guild.then(|| GUILD.to_string())).expect("the heal content builds")
}

/// A state with the healing phase installed and the test unit type (15 figures of 4 hits).
fn state(guild: bool) -> GameState {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_heal_phase(&mut s, content(guild));
    let ruleset = s.ruleset_mut();
    ruleset.unit_type_key = "test:component/type".to_string();
    ruleset.unit_profiles.insert(
        PIKEMEN.to_string(),
        UnitProfile {
            figures: 15,
            hits: 4,
            melee: 0,
            defence: 0,
            ..Default::default()
        },
    );
    ruleset
        .unit_abilities
        .insert(PIKEMEN.to_string(), Vec::new());
    s
}

/// A unit at `total` hits out of 60, on the square (1, 1) for `owner`.
fn damaged(owner: Option<WizardId>, total: i64) -> Unit {
    // Figures and wounds that give `total` hits: figures × 4 − wounds.
    let figures = (total + 3) / 4;
    let wounds = figures * 4 - total;
    let mut c = BTreeMap::new();
    c.insert(
        "test:component/type".to_string(),
        Value::Text(PIKEMEN.to_string()),
    );
    c.insert(FIGURES_KEY.to_string(), Value::Int(figures));
    c.insert(WOUNDS_KEY.to_string(), Value::Int(wounds));
    Unit {
        x: 1,
        y: 1,
        c,
        owner,
        moves_left: 2,
    }
}

fn add_unit(s: &mut GameState, unit: Unit) -> UnitId {
    transact(s, |tx| Ok::<_, Reject>(tx.create_unit(unit)))
        .expect("the unit is created")
        .0
}

fn add_city(s: &mut GameState, owner: WizardId, buildings: &[&str]) {
    let mut c = BTreeMap::new();
    c.insert(OWNER.to_string(), Value::Int(i64::from(owner.0)));
    c.insert(
        mysteries_rules_core::setup::BUILDINGS.to_string(),
        Value::List(
            buildings
                .iter()
                .map(|b| Value::Text((*b).to_string()))
                .collect(),
        ),
    );
    transact(s, |tx| {
        tx.create_city(City { x: 1, y: 1, c });
        Ok::<_, Reject>(())
    })
    .expect("the city is created");
}

/// The total hits a unit has now: figures × 4 − wounds.
fn hits(s: &GameState, id: UnitId) -> i64 {
    let unit = s.units.get(&id).expect("the unit exists");
    let get = |key: &str| match unit.c.get(key) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    };
    get(FIGURES_KEY) * 4 - get(WOUNDS_KEY)
}

/// Runs the heal phase's rule on the state, with the guild share set as the state was installed.
fn run_turn(s: &mut GameState, guild: bool) {
    assert!(
        s.phase_rules().get(HEAL_PHASE).is_some(),
        "the heal phase is installed"
    );
    transact(s, |tx| healing::heal_phase(tx, &content(guild))).expect("the heal phase runs");
}

#[test]
fn thresholds_come_from_data() {
    let c = healing::HealConstants::from_values(&values()).unwrap();
    assert_eq!((c.field, c.city, c.guild, c.healer), (3, 6, 10, 12));
    assert!(healing::HealConstants::from_values(&BTreeMap::new()).is_err());
}

#[test]
fn a_unit_in_the_field_heals_five_percent() {
    let mut s = state(false);
    let id = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, false);
    assert_eq!(hits(&s, id), 33, "5% of 60 hits");
}

#[test]
fn a_unit_in_a_city_heals_ten_percent() {
    let mut s = state(false);
    add_city(&mut s, WIZARD, &[]);
    let id = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, false);
    assert_eq!(hits(&s, id), 36, "10% of 60 hits");
}

#[test]
fn a_unit_in_a_city_with_an_animists_guild_heals_a_sixth() {
    let mut s = state(true);
    add_city(&mut s, WIZARD, &[GUILD]);
    let id = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, true);
    assert_eq!(hits(&s, id), 40, "1/6 of 60 hits");
}

#[test]
fn a_healer_in_the_stack_adds_twenty_percent() {
    let mut s = state(false);
    s.ruleset_mut()
        .unit_abilities
        .insert(PIKEMEN.to_string(), vec![HEALER_ID.to_string()]);
    let healed = add_unit(&mut s, damaged(Some(WIZARD), 30));
    let other = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, false);
    assert_eq!(hits(&s, healed), 45, "5% plus 20% of 60 hits, 25% in all");
    assert_eq!(
        hits(&s, other),
        45,
        "the whole stack gets the healer's share"
    );
}

#[test]
fn a_city_of_another_owner_gives_the_field_rate() {
    let mut s = state(false);
    add_city(&mut s, WizardId(2), &[]);
    let id = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, false);
    assert_eq!(hits(&s, id), 33);
}

#[test]
fn healing_stops_at_full_hits() {
    let mut s = state(false);
    let id = add_unit(&mut s, damaged(Some(WIZARD), 58));
    run_turn(&mut s, false);
    assert_eq!(hits(&s, id), MAX_HITS, "no more than the full hits");
    let unit = s.units.get(&id).unwrap();
    assert_eq!(unit.c.get(WOUNDS_KEY), Some(&Value::Int(0)));
    assert_eq!(unit.c.get(FIGURES_KEY), Some(&Value::Int(15)));
}

#[test]
fn an_undamaged_unit_is_not_written() {
    let mut s = state(false);
    let id = add_unit(&mut s, damaged(Some(WIZARD), 60));
    let before = s.units.get(&id).cloned();
    run_turn(&mut s, false);
    assert_eq!(s.units.get(&id).cloned(), before);
}

#[test]
fn a_unit_with_the_no_heal_tag_does_not_heal() {
    let mut s = state(false);
    let mut unit = damaged(Some(WIZARD), 30);
    unit.c.insert(NO_HEAL.to_string(), Value::Bool(true));
    let id = add_unit(&mut s, unit);
    run_turn(&mut s, false);
    assert_eq!(
        hits(&s, id),
        30,
        "undead and Death units heal only by other means"
    );
}

/// Endurance (T-820): `unit:healHits` heals that many more hits each turn, until cancelled.
#[test]
fn endurance_heals_extra_hits_each_turn() {
    use mysteries_core::state::{Enchantment, TargetRef};
    let mut s = state(false);
    s.ruleset_mut().enchant_rules = [(
        "test:enchant/endurance".to_string(),
        vec![("unit:healHits".to_string(), 5)],
    )]
    .into_iter()
    .collect();
    let id = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, false);
    let plain = hits(&s, id);
    let mut s2 = state(false);
    s2.ruleset_mut().enchant_rules = s.ruleset().enchant_rules.clone();
    let id = add_unit(&mut s2, damaged(Some(WIZARD), 30));
    transact(&mut s2, |tx| {
        Ok::<_, Reject>(tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(id),
            caster: WIZARD,
            record: "test:enchant/endurance".to_string(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap();
    run_turn(&mut s2, false);
    assert_eq!(hits(&s2, id), plain + 5, "five more hits");
}

/// Regeneration: there is no overland rule, so a
/// regenerating unit heals at the field rate like any other, and an undead one does not heal.
#[test]
fn a_regenerating_unit_heals_overland_like_any_other() {
    let mut s = state(false);
    s.ruleset_mut().unit_abilities.insert(
        PIKEMEN.to_string(),
        vec![mysteries_rules_core::abilities::REGENERATION_ID.to_string()],
    );
    let id = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, false);
    assert_eq!(hits(&s, id), 33, "field: 5% of 60");
    let mut unit = damaged(Some(WIZARD), 30);
    unit.c.insert(NO_HEAL.to_string(), Value::Bool(true));
    let undead = add_unit(&mut s, unit);
    run_turn(&mut s, false);
    assert_eq!(hits(&s, undead), 30, "an undead unit does not heal");
}

/// AT-UNT-05 (UNT-05): a unit at half hits heals 5% in the field, 10% in a city, 1/6 in a city with
/// an Beastkeepers' Guild and 20% more with a Healer in the stack. Each row comes from its own state.
#[test]
fn at_unt_05_half_hits_heal_five_ten_a_sixth_and_plus_twenty_percent() {
    let mut s = state(false);
    let field = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, false);
    assert_eq!(hits(&s, field), 33, "field: 5% of 60");

    let mut s = state(false);
    add_city(&mut s, WIZARD, &[]);
    let city = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, false);
    assert_eq!(hits(&s, city), 36, "city: 10% of 60");

    let mut s = state(true);
    add_city(&mut s, WIZARD, &[GUILD]);
    let guild = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, true);
    assert_eq!(hits(&s, guild), 40, "Beastkeepers' Guild city: 1/6 of 60");

    let mut s = state(false);
    s.ruleset_mut()
        .unit_abilities
        .insert(PIKEMEN.to_string(), vec![HEALER_ID.to_string()]);
    let healed = add_unit(&mut s, damaged(Some(WIZARD), 30));
    run_turn(&mut s, false);
    assert_eq!(hits(&s, healed), 45, "Healer: +20% on the field's 5%");
}

#[test]
fn unit_heal_parts_ctx_explains_location_and_no_heal() {
    use mysteries_rules::Rules;
    use mysteries_rules_core::healing::{define_heal_stats, unit_heal_parts_ctx, HEAL_PARTS};
    use mysteries_std::fixed::Rounding;

    let mut s = state(true);
    let field_unit = add_unit(&mut s, damaged(Some(WIZARD), 30));
    add_city(&mut s, WIZARD, &[GUILD]);
    let mut undead_row = damaged(Some(WIZARD), 30);
    undead_row.c.insert(NO_HEAL.to_string(), Value::Bool(true));
    let undead = add_unit(&mut s, undead_row);

    let c = content(true);
    let mut rules = Rules::new();
    define_heal_stats(&mut rules).unwrap();

    let field_ctx = unit_heal_parts_ctx(&s, &c, field_unit).unwrap();
    assert_eq!(
        rules.stat(HEAL_PARTS, &field_ctx).to_int(Rounding::Trunc),
        10,
        "standing in the Beastkeepers' Guild city gives 10/60"
    );

    let undead_ctx = unit_heal_parts_ctx(&s, &c, undead).unwrap();
    assert_eq!(
        rules.stat(HEAL_PARTS, &undead_ctx).to_int(Rounding::Trunc),
        0,
        "no-heal unit has 0 heal parts"
    );
}

#[test]
fn t953_eight_hit_unit_in_field_heals_fractionally_at_two_fifths_hit_per_turn() {
    // 8 hits in field = 3/60 -> 24/60 = 0.4 hits/turn, 0 whole hits, 24/60 probability per turn.
    const SPEARMEN: &str = "test:unit/spearmen-8";
    let mut s = state(false);
    s.ruleset_mut().unit_profiles.insert(
        SPEARMEN.to_string(),
        UnitProfile {
            figures: 8,
            hits: 1,
            melee: 1,
            defence: 2,
            ..Default::default()
        },
    );
    let mut u = Unit {
        x: 1,
        y: 1,
        c: Components::new(),
        owner: Some(WIZARD),
        moves_left: 2,
    };
    u.c.insert("test:component/type".into(), Value::Text(SPEARMEN.into()));
    u.c.insert(FIGURES_KEY.into(), Value::Int(1));
    u.c.insert(WOUNDS_KEY.into(), Value::Int(0));
    let id = add_unit(&mut s, u);

    let hits_one = |state: &GameState| -> i64 {
        let unit = state.units.get(&id).expect("the unit exists");
        match unit.c.get(FIGURES_KEY) {
            Some(Value::Int(n)) => *n,
            _ => 0,
        }
    };
    let mut total_healed = 0i64;
    for _ in 0..500 {
        transact(&mut s, |tx| {
            let mut writer = UnitWriter::new(tx, id);
            writer.set_component(FIGURES_KEY.into(), Value::Int(4));
            writer.set_component(WOUNDS_KEY.into(), Value::Int(0));
            Ok::<_, Reject>(())
        })
        .unwrap();
        run_turn(&mut s, false);
        let gained = hits_one(&s) - 4;
        assert!(
            gained == 0 || gained == 1,
            "each turn heals 0 or 1 hit, got {gained}"
        );
        total_healed += gained;
    }
    // Expected: 500 * 0.4 = 200 hits (stderr ~ 11 hits).
    assert!(
        (160..=240).contains(&total_healed),
        "expected ~200 hits healed over 500 turns (0.4/turn), got {total_healed}"
    );
}
