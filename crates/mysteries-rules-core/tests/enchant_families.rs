//! One scenario per enchantment effect family (MAG-14, WLD-08, CMB-17, T-084a). Each test casts a
//! neutral test enchantment on a target, reads a stat through the rules engine, and checks that
//! only the subjects the family reaches see the change.

use mysteries_core::enchant;
use mysteries_core::move_costs::layer_for;
use mysteries_core::state::{City, Enchantment, GameState, SeatController, Site, TargetRef, Unit};
use mysteries_core::tx::transact;
use mysteries_core::Command;
use mysteries_map::path::{CostTable, IMPASSABLE};
use mysteries_map::TileRef;
use mysteries_rules::{ContentId, CtxShape, EffectIndex, Holder, Rules, StatCtx, StatDef, StatId};
use mysteries_rules_core::enchant_effects::{
    change_terrain, city_buff, city_curse, global_modifier, holder_of, index, node_drain,
    unit_buff, Catalogue,
};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{CityId, EnchId, SeatId, SiteId, UnitId, WizardId};

const STAT: StatId = StatId(1);
const BASE: i64 = 10;

fn rules() -> Rules {
    let mut rules = Rules::new();
    rules
        .define_stat(StatDef {
            id: STAT,
            ctx: CtxShape::Global,
            base: |_, _| Fx::from_int(BASE),
            round: Rounding::Trunc,
            clamp: None,
        })
        .expect("the test stat defines");
    rules
}

/// The value of `STAT` for `subject` under `index`.
fn value(rules: &Rules, index: &EffectIndex, subject: Holder) -> i64 {
    let modifiers = index
        .modifiers(STAT, subject, &[])
        .expect("no conditions to evaluate");
    rules
        .stat(
            STAT,
            &StatCtx {
                unit: None,
                wizard: None,
                modifiers,
            },
        )
        .to_int(Rounding::Trunc)
}

fn game() -> GameState {
    let mut s = GameState::new(7, 10, 10);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .expect("a seat");
    s.apply(&Command::CreateWizard { seat: SeatId(0) })
        .expect("a wizard");
    s
}

fn add_city(s: &mut GameState, x: u16) -> CityId {
    transact(s, |tx| {
        Ok(CityId(tx.create_city(City {
            x,
            y: 0,
            c: Default::default(),
        })))
    })
    .unwrap()
    .0
}

fn add_site(s: &mut GameState, x: u16, y: u16) -> SiteId {
    transact(s, |tx| {
        tx.create_site(Site {
            x,
            y,
            plane: 0,
            portal_to: None,
            c: Default::default(),
        })
    })
    .unwrap()
    .0
}

fn add_unit(s: &mut GameState, owner: WizardId) -> UnitId {
    transact(s, |tx| {
        Ok(tx.create_unit(Unit {
            x: 0,
            y: 0,
            c: Default::default(),
            owner: Some(owner),
            moves_left: 0,
        }))
    })
    .unwrap()
    .0
}

fn cast(s: &mut GameState, target: TargetRef, record: &str, caster: WizardId) -> EnchId {
    transact(s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target,
            caster,
            record: record.into(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap()
    .0
}

const CITY_BUFF: ContentId = ContentId(101);
const CITY_CURSE: ContentId = ContentId(102);
const UNIT_BUFF: ContentId = ContentId(103);
const GLOBAL: ContentId = ContentId(104);
const NODE_DRAIN: ContentId = ContentId(105);
const NODE_DRAIN_AMOUNT: i64 = 4;

fn catalogue() -> Catalogue {
    let mut c = Catalogue::new();
    c.insert(
        "test:spell/node-drain",
        vec![node_drain(NODE_DRAIN, STAT, NODE_DRAIN_AMOUNT)],
    );
    c.insert("test:spell/city-buff", vec![city_buff(CITY_BUFF, STAT, 50)]);
    c.insert(
        "test:spell/city-curse",
        vec![city_curse(CITY_CURSE, STAT, 3)],
    );
    c.insert("test:spell/unit-buff", vec![unit_buff(UNIT_BUFF, STAT, 2)]);
    c.insert("test:spell/global", vec![global_modifier(GLOBAL, STAT, 5)]);
    c
}

#[test]
fn a_city_buff_adds_its_percentage_to_the_enchanted_city_only() {
    let mut s = game();
    let rules = rules();
    let city = add_city(&mut s, 1);
    let other = add_city(&mut s, 2);
    cast(
        &mut s,
        TargetRef::City(city),
        "test:spell/city-buff",
        WizardId(1),
    );
    let idx = index(&s, &catalogue());
    let on = holder_of(&s, TargetRef::City(city)).unwrap();
    let off = holder_of(&s, TargetRef::City(other)).unwrap();
    assert_eq!(value(&rules, &idx, on), 15, "+50 percent of 10");
    assert_eq!(value(&rules, &idx, off), BASE);
}

#[test]
fn a_city_curse_takes_its_flat_penalty_from_the_enchanted_city_only() {
    let mut s = game();
    let rules = rules();
    let city = add_city(&mut s, 1);
    let other = add_city(&mut s, 2);
    cast(
        &mut s,
        TargetRef::City(city),
        "test:spell/city-curse",
        WizardId(1),
    );
    let idx = index(&s, &catalogue());
    assert_eq!(
        value(&rules, &idx, holder_of(&s, TargetRef::City(city)).unwrap()),
        BASE - 3
    );
    assert_eq!(
        value(&rules, &idx, holder_of(&s, TargetRef::City(other)).unwrap()),
        BASE
    );
}

#[test]
fn a_unit_buff_adds_to_the_enchanted_unit_only() {
    let mut s = game();
    let rules = rules();
    let unit = add_unit(&mut s, WizardId(1));
    let other = add_unit(&mut s, WizardId(1));
    cast(
        &mut s,
        TargetRef::Unit(unit),
        "test:spell/unit-buff",
        WizardId(1),
    );
    let idx = index(&s, &catalogue());
    assert_eq!(
        value(&rules, &idx, holder_of(&s, TargetRef::Unit(unit)).unwrap()),
        BASE + 2
    );
    assert_eq!(
        value(&rules, &idx, holder_of(&s, TargetRef::Unit(other)).unwrap()),
        BASE
    );
}

#[test]
fn a_global_modifier_reaches_every_subject_and_stops_when_the_row_is_removed() {
    let mut s = game();
    let rules = rules();
    let city = add_city(&mut s, 1);
    let unit = add_unit(&mut s, WizardId(1));
    let id = cast(&mut s, TargetRef::World, "test:spell/global", WizardId(1));
    let idx = index(&s, &catalogue());
    assert_eq!(
        value(&rules, &idx, holder_of(&s, TargetRef::City(city)).unwrap()),
        BASE + 5
    );
    assert_eq!(
        value(&rules, &idx, holder_of(&s, TargetRef::Unit(unit)).unwrap()),
        BASE + 5
    );
    assert_eq!(value(&rules, &idx, Holder::Wizard(WizardId(1))), BASE + 5);

    transact(&mut s, |tx| {
        enchant::remove(tx, id, false);
        Ok(())
    })
    .unwrap();
    let idx = index(&s, &catalogue());
    assert_eq!(value(&rules, &idx, Holder::Wizard(WizardId(1))), BASE);
}

#[test]
fn a_node_drain_takes_its_penalty_from_the_drained_site_only() {
    let mut s = game();
    let rules = rules();
    let city = add_city(&mut s, 1);
    let site = add_site(&mut s, 2, 2);
    cast(
        &mut s,
        TargetRef::Site(site),
        "test:spell/node-drain",
        WizardId(1),
    );
    let idx = index(&s, &catalogue());
    assert_eq!(
        value(&rules, &idx, holder_of(&s, TargetRef::Site(site)).unwrap()),
        BASE - NODE_DRAIN_AMOUNT
    );
    assert_eq!(
        value(&rules, &idx, holder_of(&s, TargetRef::City(city)).unwrap()),
        BASE
    );
    assert_eq!(value(&rules, &idx, Holder::World), BASE);
    assert_eq!(value(&rules, &idx, Holder::Wizard(WizardId(1))), BASE);
}

#[test]
fn a_record_the_catalogue_lacks_or_a_target_without_a_holder_grants_nothing() {
    let mut s = game();
    let rules = rules();
    let city = add_city(&mut s, 1);
    cast(
        &mut s,
        TargetRef::City(city),
        "test:spell/unknown",
        WizardId(1),
    );
    cast(
        &mut s,
        TargetRef::Site(mysteries_std::ids::SiteId(1)),
        "test:spell/global",
        WizardId(1),
    );
    let idx = index(&s, &catalogue());
    assert_eq!(
        value(&rules, &idx, holder_of(&s, TargetRef::City(city)).unwrap()),
        BASE
    );
    assert_eq!(value(&rules, &idx, Holder::World), BASE);
}

#[test]
fn a_terrain_change_updates_the_movement_cost() {
    let mut s = GameState::new(7, 10, 10);
    let mut table = CostTable::default();
    table.set("walk", 0, 2);
    let at = TileRef {
        plane: 0,
        x: 3,
        y: 3,
    };
    let before = layer_for(&s, &table, "walk").cost_at(index_of(&s, at));
    assert_eq!(before, 2, "grass costs 2 half points");

    // Change to a closed terrain code (1 has no walking cost in the table).
    transact(&mut s, |tx| change_terrain(tx, at, 1)).unwrap();
    let after = layer_for(&s, &table, "walk");
    assert_eq!(
        after.cost_at(index_of(&s, at)),
        IMPASSABLE,
        "the new terrain is closed"
    );
}

fn index_of(s: &GameState, tile: TileRef) -> u32 {
    s.map.index(tile).expect("the tile is on the map")
}
