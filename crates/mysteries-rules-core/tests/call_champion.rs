//! The summon-hero effect (T-085b; HER-02, AT-HER-03 mechanic form). A random hero from the pool
//! joins the caster's Summoning Circle at no cost, through `call_champion` and through the spell.

use std::collections::BTreeMap;

use mysteries_core::state::{City, Components, GameState, SeatController, WizardWriter, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, Reject};
use mysteries_rules_core::combat::HERO;
use mysteries_rules_core::heroes::{HeroDef, HeroPool, PoolEntry};
use mysteries_rules_core::overland::{self, spell_casting_phase, CastCosts};
use mysteries_rules_core::setup::{FORTRESS, UNIT_TYPE};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_rules_core::summoning::{install_hero_cast, call_champion};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

const LIFE: &str = "core:realm/life";
const WIZARD: WizardId = WizardId(1);
const SUMMON_HERO_SPELL: &str = "life/summon-hero";
const HEROES: [&str; 3] = ["test:hero/aldo", "test:hero/brin", "test:hero/cora"];

fn defs() -> BTreeMap<String, HeroDef> {
    HEROES
        .iter()
        .map(|id| {
            (
                id.to_string(),
                HeroDef {
                    id: id.to_string(),
                    fame: 0,
                    fixed: Vec::new(),
                    random_table: Vec::new(),
                    random_picks: 0,
                },
            )
        })
        .collect()
}

fn pool() -> HeroPool {
    HeroPool::new(
        HEROES
            .iter()
            .map(|id| PoolEntry {
                id: id.to_string(),
                tags: vec!["summon".into()],
            })
            .collect(),
    )
}

/// One wizard with 50 mana, 500 gold and a fortress city at (2, 2).
fn game(with_city: bool) -> GameState {
    game_seeded(7, with_city)
}

fn game_seeded(seed: u64, with_city: bool) -> GameState {
    let mut s = GameState::new(seed, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.ruleset_mut().max_stack = 9;
    s.ruleset_mut().max_heroes = 6;
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    transact(&mut s, |tx| {
        if with_city {
            let mut c = Components::new();
            c.insert(String::from(OWNER), Value::Int(1));
            c.insert(String::from(FORTRESS), Value::Bool(true));
            tx.create_city(City { x: 2, y: 2, c });
        }
        let mut w = WizardWriter::new(tx, WIZARD);
        w.set_mana(50);
        w.set_gold(500);
        Ok::<_, Reject>(())
    })
    .unwrap();
    s
}

fn heroes(s: &GameState) -> Vec<(String, (u16, u16))> {
    s.units
        .iter()
        .filter(|(_, u)| u.c.contains_key(HERO))
        .map(|(_, u)| {
            let Some(Value::Text(id)) = u.c.get(UNIT_TYPE) else {
                panic!("a hero has a unit type");
            };
            (id.clone(), (u.x, u.y))
        })
        .collect()
}

#[test]
fn at_her_03_call_champion_adds_a_random_pool_hero_at_no_cost() {
    let mut s = game(true);
    let before = s.hash();
    let (id, _) = transact(&mut s, |tx| call_champion(tx, WIZARD, &pool(), &defs())).unwrap();
    let held = heroes(&s);
    assert_eq!(held.len(), 1);
    assert!(HEROES.contains(&held[0].0.as_str()));
    assert_eq!(held[0].1, (2, 2), "the hero stands on the circle");
    assert!(s.units.get(&id).is_some());
    let w = s.wizards.get(&WIZARD).unwrap();
    assert_eq!((w.mana, w.gold), (50, 500), "no mana or gold is spent");
    assert_ne!(s.hash(), before);
}

#[test]
fn the_same_state_draws_the_same_hero() {
    let mut a = game(true);
    let mut b = game(true);
    let (ua, _) = transact(&mut a, |tx| call_champion(tx, WIZARD, &pool(), &defs())).unwrap();
    let (ub, _) = transact(&mut b, |tx| call_champion(tx, WIZARD, &pool(), &defs())).unwrap();
    assert_eq!(a.units.get(&ua).unwrap().c, b.units.get(&ub).unwrap().c);
}

#[test]
fn a_wizard_with_no_circle_gets_no_hero_and_nothing_changes() {
    let mut s = game(false);
    let before = s.clone();
    let err = transact(&mut s, |tx| call_champion(tx, WIZARD, &pool(), &defs())).unwrap_err();
    assert!(matches!(err, Reject::MissingRequirement(_)));
    assert_eq!(s, before);
}

#[test]
fn an_empty_pool_summons_nothing() {
    let mut s = game(true);
    let before = s.clone();
    let empty = HeroPool::new(Vec::new());
    let err = transact(&mut s, |tx| call_champion(tx, WIZARD, &empty, &defs())).unwrap_err();
    assert!(matches!(err, Reject::MissingRequirement(_)));
    assert_eq!(s, before);
}

#[test]
fn the_call_champion_spell_adds_a_hero_when_cast() {
    let mut s = game(true);
    let spell = |id: &str| SpellSpec {
        category: String::new(),
        id: id.into(),
        realm: LIFE.into(),
        rarity: Rarity::Common,
        research_cost: Some(20),
        overland_cost: Some(10),
        target: None,
        global: false,
        enchantment: false,
        upkeep: None,
    };
    let catalogue = || {
        SpellCatalogue::new(SpellContent {
            spells: vec![spell(SUMMON_HERO_SPELL)],
            rows: vec![RankRow {
                books: 1,
                counts: [4, 0, 0, 0],
                starts: [0; 4],
            }],
        })
        .unwrap()
    };
    overland::install(&mut s, catalogue(), CastCosts::plain());
    install_hero_cast(&mut s, SUMMON_HERO_SPELL, pool(), defs());
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WIZARD);
        w.set_skill_points(mysteries_core::magic::points_for_skill(20));
        w.set_known([SUMMON_HERO_SPELL.to_string()].into_iter().collect());
        Ok::<_, Reject>(())
    })
    .unwrap();
    s.apply(&Command::SpellCast {
        wizard: 1,
        spell: SUMMON_HERO_SPELL.into(),
        extra_mana: 0,
    })
    .unwrap();
    let cat = catalogue();
    transact(&mut s, |tx| {
        spell_casting_phase(tx, &cat, &CastCosts::plain())
    })
    .unwrap();
    assert_eq!(heroes(&s).len(), 1, "the cast adds one pool hero");
}

/// HER-11: when no eligible hero has the summon's subset tag, fallback draws from every free hero.
#[test]
fn call_champion_fallback_draws_from_free_heroes() {
    let pool = HeroPool::new(vec![
        PoolEntry {
            id: HEROES[0].into(),
            tags: vec!["summon".into()],
        },
        PoolEntry {
            id: HEROES[1].into(),
            tags: vec![],
        },
        PoolEntry {
            id: HEROES[2].into(),
            tags: vec![],
        },
    ]);
    let none_count = (0..60)
        .filter(|seed| {
            let mut s = game_seeded(*seed, true);
            transact(&mut s, |tx| {
                let mut c = Components::new();
                c.insert(String::from(UNIT_TYPE), Value::Text(HEROES[0].into()));
                tx.create_unit(mysteries_core::state::Unit {
                    x: 2,
                    y: 2,
                    c,
                    owner: Some(WIZARD),
                    moves_left: 0,
                });
                Ok::<_, Reject>(())
            })
            .unwrap();
            transact(&mut s, |tx| call_champion(tx, WIZARD, &pool, &defs())).is_err()
        })
        .count();
    assert_eq!(none_count, 0, "fixed: every free hero is eligible");
}

#[test]
fn call_champion_enforces_requires_books() {
    use mysteries_core::ruleset::HeroRequirement;

    const CHAOS: &str = "core:realm/chaos";

    let mut s = game(true);
    // HEROES[0] and HEROES[1] require a Chaos book; HEROES[2] has no book requirement.
    s.ruleset_mut().hero_requirements.insert(
        HEROES[0].into(),
        HeroRequirement {
            cost: 500,
            books: [(CHAOS.into(), 1)].into_iter().collect(),
        },
    );
    s.ruleset_mut().hero_requirements.insert(
        HEROES[1].into(),
        HeroRequirement {
            cost: 500,
            books: [(CHAOS.into(), 1)].into_iter().collect(),
        },
    );
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WIZARD);
        w.set_realm_books([(LIFE.into(), 11)].into_iter().collect());
        Ok::<_, Reject>(())
    })
    .unwrap();

    // Across many seeds, a Life-only wizard must only summon HEROES[2].
    for seed in 0..20 {
        let mut run = game_seeded(seed, true);
        run.ruleset_mut().hero_requirements = s.ruleset().hero_requirements.clone();
        transact(&mut run, |tx| {
            let mut w = WizardWriter::new(tx, WIZARD);
            w.set_realm_books([(LIFE.into(), 11)].into_iter().collect());
            Ok::<_, Reject>(())
        })
        .unwrap();
        let _ = transact(&mut run, |tx| call_champion(tx, WIZARD, &pool(), &defs())).unwrap();
        let held = heroes(&run);
        assert_eq!(held.len(), 1);
        assert_eq!(held[0].0, HEROES[2], "seed {seed} bypassed requiresBooks");
    }

    // When all heroes in the pool require unmet books, call_champion fails cleanly.
    s.ruleset_mut().hero_requirements.insert(
        HEROES[2].into(),
        HeroRequirement {
            cost: 500,
            books: [(CHAOS.into(), 1)].into_iter().collect(),
        },
    );
    let before = s.clone();
    let err = transact(&mut s, |tx| call_champion(tx, WIZARD, &pool(), &defs())).unwrap_err();
    assert!(matches!(err, Reject::MissingRequirement(_)));
    assert_eq!(s, before);
}

#[test]
fn call_champion_respects_hero_limit_and_max_stack() {
    // 1. At hero_limit (6/6), call_champion returns Err(HeroLimit) and install_hero_cast fizzles cleanly.
    let mut s_heroes = game(true);
    transact(&mut s_heroes, |tx| {
        for i in 0..6u16 {
            let mut c = Components::new();
            c.insert(String::from(UNIT_TYPE), Value::Text(format!("hero:{i}")));
            c.insert(String::from(HERO), Value::Bool(true));
            tx.create_unit(mysteries_core::state::Unit {
                x: 4 + i,
                y: 4,
                c,
                owner: Some(WIZARD),
                moves_left: 2,
            });
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    let err = transact(&mut s_heroes, |tx| {
        call_champion(tx, WIZARD, &pool(), &defs())
    })
    .unwrap_err();
    assert_eq!(err, Reject::HeroLimit(WIZARD.0));
    assert_eq!(heroes(&s_heroes).len(), 6);

    install_hero_cast(&mut s_heroes, SUMMON_HERO_SPELL, pool(), defs());
    let effect = s_heroes
        .phase_rules()
        .spell_effect(SUMMON_HERO_SPELL)
        .unwrap();
    transact(&mut s_heroes, |tx| effect(tx, WIZARD, None)).unwrap();
    assert_eq!(heroes(&s_heroes).len(), 6);

    // 2. At max_stack (9/9) on the Summoning Circle, call_champion returns Err(StackTooLarge) and
    //    install_hero_cast fizzles cleanly without creating a 10/9 stack.
    let mut s_stack = game(true);
    transact(&mut s_stack, |tx| {
        for _ in 0..9 {
            let mut c = Components::new();
            c.insert(
                String::from(UNIT_TYPE),
                Value::Text("core:unit/spearmen".into()),
            );
            tx.create_unit(mysteries_core::state::Unit {
                x: 2,
                y: 2,
                c,
                owner: Some(WIZARD),
                moves_left: 2,
            });
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    let err = transact(&mut s_stack, |tx| call_champion(tx, WIZARD, &pool(), &defs())).unwrap_err();
    assert_eq!(err, Reject::StackTooLarge(9));
    assert_eq!(s_stack.units.len(), 9);

    install_hero_cast(&mut s_stack, SUMMON_HERO_SPELL, pool(), defs());
    let effect = s_stack
        .phase_rules()
        .spell_effect(SUMMON_HERO_SPELL)
        .unwrap();
    transact(&mut s_stack, |tx| effect(tx, WIZARD, None)).unwrap();
    assert_eq!(s_stack.units.len(), 9);
    assert!(heroes(&s_stack).is_empty());
}
