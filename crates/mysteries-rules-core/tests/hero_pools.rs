//! Hero pools, prisoner heroes and item fate (T-076a; HER-06, HER-11, WLD-38, AT-WLD-23).

use mysteries_core::state::{Components, Unit};
use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject, Tx};
use mysteries_map::TileRef;
use mysteries_rules_core::heroes::{
    held_heroes, hire_hero, item_fate, prisoner_joins, stack_size, HeroDef, HeroPool, ItemFate,
    PoolEntry, ABILITY_STREAM,
};
use mysteries_rules_core::world_mapgen::PLANE_KEY;
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

const WIZARD: WizardId = WizardId(1);
const OTHER: WizardId = WizardId(2);

fn at() -> TileRef {
    TileRef {
        plane: 0,
        x: 1,
        y: 1,
    }
}

fn hero_def(id: &str) -> HeroDef {
    HeroDef {
        id: id.to_string(),
        fame: 0,
        fixed: vec!["test:ability/leadership".to_string()],
        random_table: vec!["test:ability/might".to_string()],
        random_picks: 1,
    }
}

fn state() -> GameState {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    s
}

/// A plain (non-hero) unit of `owner` on `at`, the filler of a stack.
fn filler(tx: &mut Tx, owner: WizardId, at: TileRef) -> UnitId {
    let mut c = Components::new();
    c.insert(String::from(PLANE_KEY), Value::Int(i64::from(at.plane)));
    tx.create_unit(Unit {
        x: at.x,
        y: at.y,
        c,
        owner: Some(owner),
        moves_left: 0,
    })
}

fn pool() -> HeroPool {
    let entry = |id: &str, tags: &[&str]| PoolEntry {
        id: id.to_string(),
        tags: tags.iter().map(|t| t.to_string()).collect(),
    };
    HeroPool::new(vec![
        entry("test:unit/zeta", &["core:tag/champion"]),
        entry("test:unit/alpha", &["core:tag/hero"]),
        entry(
            "test:unit/mid",
            &["core:tag/hero", "core:tag/champion"],
        ),
    ])
}

fn draw(s: &mut GameState, pool: &HeroPool, subset: &str, key: u64) -> Option<String> {
    transact(s, |tx| {
        Ok::<_, Reject>(pool.pick(tx, ABILITY_STREAM, key, subset))
    })
    .unwrap()
    .0
}

#[test]
fn a_subset_draw_only_returns_tagged_heroes_and_is_ordered_by_id() {
    let p = pool();
    assert_eq!(
        p.ids(),
        ["test:unit/alpha", "test:unit/mid", "test:unit/zeta"]
    );
    let mut s = state();
    for key in 0..20 {
        let id = draw(&mut s, &p, "core:tag/champion", key).expect("the pool is not empty");
        assert!(
            id == "test:unit/zeta" || id == "test:unit/mid",
            "a champion draw picked {id}"
        );
    }
}

#[test]
fn a_subset_with_no_tagged_hero_falls_back_to_the_whole_pool() {
    let p = pool();
    let mut s = state();
    let mut seen = std::collections::BTreeSet::new();
    for key in 0..60 {
        seen.insert(draw(&mut s, &p, "core:tag/mystic", key).unwrap());
    }
    assert_eq!(
        seen.len(),
        3,
        "the fallback draws from every hero: {seen:?}"
    );
}

#[test]
fn a_draw_is_deterministic_for_the_same_state_and_key() {
    let p = pool();
    let mut a = state();
    let mut b = state();
    assert_eq!(
        draw(&mut a, &p, "core:tag/hero", 4),
        draw(&mut b, &p, "core:tag/hero", 4)
    );
}

#[test]
fn an_empty_pool_draws_nothing() {
    let mut s = state();
    assert_eq!(
        draw(&mut s, &HeroPool::default(), "core:tag/hero", 0),
        None
    );
}

#[test]
fn a_prisoner_joins_a_stack_below_the_limit() {
    let mut s = state();
    let def = hero_def("test:unit/prisoner");
    let (joined, _) = transact(&mut s, |tx| {
        for _ in 0..8 {
            filler(tx, WIZARD, at());
        }
        Ok::<_, Reject>(prisoner_joins(tx, &def, WIZARD, at(), 9, 6))
    })
    .unwrap();
    let hero = joined.expect("eight units leave room for the prisoner");
    assert!(s.units.get(&hero).is_some(), "the hero unit exists");
    assert_eq!(stack_size(&s, WIZARD, at()), 9);
    assert_eq!(held_heroes(&s, WIZARD), 1);
}

#[test]
fn a_stack_of_nine_takes_no_prisoner_and_changes_nothing() {
    // AT-WLD-23: stack of 9 ⇒ no prisoner joins.
    let mut s = state();
    let def = hero_def("test:unit/prisoner");
    transact(&mut s, |tx| {
        for _ in 0..9 {
            filler(tx, WIZARD, at());
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    let units_before = s.units.len();
    let (joined, _) = transact(&mut s, |tx| {
        Ok::<_, Reject>(prisoner_joins(tx, &def, WIZARD, at(), 9, 6))
    })
    .unwrap();
    assert_eq!(joined, None);
    assert_eq!(s.units.len(), units_before);
}

#[test]
fn a_wizard_at_the_hero_limit_takes_no_prisoner() {
    // AT-WLD-23: hero limit reached ⇒ no prisoner joins.
    let mut s = state();
    let def = hero_def("test:unit/prisoner");
    transact(&mut s, |tx| hire_hero(tx, &def, WIZARD, at(), 0, 6)).unwrap();
    let units_before = s.units.len();
    let (joined, _) = transact(&mut s, |tx| {
        Ok::<_, Reject>(prisoner_joins(tx, &def, WIZARD, at(), 9, 1))
    })
    .unwrap();
    assert_eq!(joined, None);
    assert_eq!(s.units.len(), units_before);
}

#[test]
fn the_stack_count_is_per_wizard_and_per_tile() {
    let mut s = state();
    transact(&mut s, |tx| {
        filler(tx, OTHER, at());
        filler(
            tx,
            WIZARD,
            TileRef {
                plane: 0,
                x: 2,
                y: 1,
            },
        );
        Ok::<_, Reject>(())
    })
    .unwrap();
    assert_eq!(stack_size(&s, WIZARD, at()), 0);
    assert_eq!(stack_size(&s, OTHER, at()), 1);
}

#[test]
fn a_destroys_items_effect_destroys_a_dead_heros_items_and_others_go_to_the_winner() {
    assert_eq!(
        item_fate(&["core:effect/disintegrate", "destroys-items"]),
        ItemFate::Destroyed
    );
    assert_eq!(item_fate(&["core:effect/fireball"]), ItemFate::ToWinner);
    assert_eq!(item_fate(&[]), ItemFate::ToWinner);
}
