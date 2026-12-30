//! T-103: minimum-turn and gold event effects (EVT-05; AT-EVT-04, AT-EVT-05 mechanic forms).

use std::collections::BTreeMap;

use mysteries_core::state::{GameState, RuleProfile, Wizard, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::Reject;
use mysteries_rules_core::event_effects::{apply, parse, EventEffect};
use mysteries_rules_core::event_pick::{pick_type, EventType};
use mysteries_std::ids::{SeatId, WizardId};
use serde_json::json;

fn wizard(seat: u32, rule_profile: RuleProfile) -> Wizard {
    Wizard {
        gold: 0,
        power: 0,
        mana: 0,
        research: 0,
        skill_points: 0,
        split: Default::default(),
        seat: SeatId(seat),
        rule_profile,
        options: BTreeMap::new(),
        fame: 0,
        books: 0,
        realm_books: BTreeMap::new(),
        learnable: Default::default(),
        known: Default::default(),
        researching: None,
        research_spent: 0,
        offered: Default::default(),
        personality: None,
        relations: Default::default(),
        casting: None,
        cast_spent: 0,
    }
}

/// A game with one wizard holding `gold`.
fn game_with_gold(gold: i64) -> GameState {
    let mut s = GameState::new(11, 20, 20);
    transact(&mut s, |tx| {
        let id = tx.create_wizard(wizard(0, RuleProfile::Human));
        WizardWriter::new(tx, id).set_gold(gold);
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

/// The one wizard of a test game (its ID comes from the allocator, so it is read back).
fn only_wizard(s: &GameState) -> WizardId {
    *s.wizards.iter().next().expect("a wizard").0
}

fn gold_of(s: &GameState) -> i64 {
    s.wizards.get(&only_wizard(s)).expect("wizard").gold
}

fn meteor(minimum_turn: u32) -> EventType {
    EventType {
        id: "test:event/great-meteor".into(),
        weight: 1,
        good: false,
        picks_victim: false,
        exclusivity_group: None,
        minimum_turn,
        effects: Vec::new(),
        end: None,
    }
}

#[test]
fn at_evt_04_a_minimum_turn_150_event_is_rejected_on_149_and_allowed_on_150() {
    // The only type in the lottery, so every draw lands on it: a forced fire.
    let types = [meteor(150)];
    let mut s = GameState::new(11, 20, 20);
    transact(&mut s, |tx| {
        for _ in 0..20 {
            assert!(pick_type(tx, &types, 149, &[]).is_none(), "turn 149");
        }
        for _ in 0..20 {
            let picked = pick_type(tx, &types, 150, &[]).map(|e| e.id.as_str());
            assert_eq!(picked, Some("test:event/great-meteor"), "turn 150");
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn at_evt_05_piracy_on_1000_gold_loses_300_to_500_in_tens() {
    let piracy =
        parse(&json!({"op":"goldLossPct","minPct":30,"maxPct":50,"roundTo":10,"minGold":100}))
            .unwrap();
    let mut s = game_with_gold(1000);
    let w = only_wizard(&s);
    let mut seen = (i64::MAX, i64::MIN);
    transact(&mut s, |tx| {
        for _ in 0..500 {
            WizardWriter::new(tx, w).set_gold(1000);
            apply(tx, w, std::slice::from_ref(&piracy));
            let left = tx.state().wizards.get(&w).expect("wizard").gold;
            let lost = 1000 - left;
            assert!((300..=500).contains(&lost), "lost {lost}");
            assert_eq!(lost % 10, 0, "lost {lost}");
            seen = (seen.0.min(lost), seen.1.max(lost));
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(seen.0 < seen.1, "the loss varies over draws: {seen:?}");
}

#[test]
fn piracy_needs_one_hundred_gold() {
    let piracy = EventEffect::GoldLossPct {
        min_pct: 30,
        max_pct: 50,
        round_to: 10,
        min_gold: 100,
    };
    let mut s = game_with_gold(99);
    let w = only_wizard(&s);
    transact(&mut s, |tx| {
        apply(tx, w, std::slice::from_ref(&piracy));
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(gold_of(&s), 99);
}

#[test]
fn donation_gives_105_to_600_gold() {
    let donation = EventEffect::GoldGift { min: 105, max: 600 };
    let mut s = game_with_gold(0);
    let w = only_wizard(&s);
    transact(&mut s, |tx| {
        for _ in 0..300 {
            WizardWriter::new(tx, w).set_gold(0);
            apply(tx, w, std::slice::from_ref(&donation));
            let got = tx.state().wizards.get(&w).expect("wizard").gold;
            assert!((105..=600).contains(&got), "got {got}");
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn a_fixed_gold_effect_never_takes_gold_below_zero() {
    let fixed = EventEffect::Gold { amount: -50 };
    let mut s = game_with_gold(30);
    let w = only_wizard(&s);
    transact(&mut s, |tx| {
        apply(tx, w, std::slice::from_ref(&fixed));
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(gold_of(&s), 0);
}

// ---- T-103a, T-103a1, T-103a2 ----

use mysteries_core::state::{City, CityWriter, Enchantment, TargetRef, Unit, OWNER};
use mysteries_rules_core::combat::SUMMONED;
use mysteries_rules_core::event_effects::{
    apply_world, check, ends, expire, loss_chance_pct, parse_end, realm_power_pct,
};
use mysteries_rules_core::setup::POPULATION;
use mysteries_std::value::Value;

fn city_of(
    tx: &mut mysteries_core::Tx,
    owner: Option<WizardId>,
    pop: i64,
) -> mysteries_std::ids::CityId {
    let mut c = std::collections::BTreeMap::new();
    if let Some(w) = owner {
        c.insert(OWNER.to_string(), Value::Int(i64::from(w.0)));
    }
    c.insert(POPULATION.to_string(), Value::Int(pop));
    mysteries_std::ids::CityId(tx.create_city(City { x: 3, y: 4, c }))
}

#[test]
fn at_evt_06_plague_in_a_pop_10_city_has_a_90_percent_chance_never_below_2_and_ends_only_after_turn_4(
) {
    assert_eq!(loss_chance_pct(10, 1, 10), 90);
    assert_eq!(loss_chance_pct(1, 1, 10), 0);
    let plague = parse(
        &json!({"op":"populationLoss","amount":1,"chanceBase":1,"chancePerPopPct":10,"floor":2}),
    )
    .unwrap();
    let end = parse_end(&json!({"op":"chance","per":"turn","afterTurns":4,"pct":5})).unwrap();
    let mut s = game_with_gold(0);
    let w = only_wizard(&s);
    let (city, _) = transact(&mut s, |tx| Ok::<_, Reject>(city_of(tx, Some(w), 10))).unwrap();
    // 20 turns: population never falls below 2, and it does fall (90% a turn at 10).
    let mut dropped = false;
    transact(&mut s, |tx| {
        for _ in 0..20 {
            apply(tx, w, std::slice::from_ref(&plague));
            let pop = match tx.state().cities.get(&city).unwrap().c.get(POPULATION) {
                Some(Value::Int(p)) => *p,
                _ => unreachable!(),
            };
            assert!(pop >= 2, "pop {pop}");
            dropped |= pop < 10;
        }
        // It never ends in its first four turns; after that a roll decides.
        for turns_active in 0..=4 {
            for _ in 0..200 {
                assert!(!ends(tx, end, turns_active), "turn {turns_active}");
            }
        }
        let ended = (0..2000).filter(|_| ends(tx, end, 5)).count();
        assert!(
            (40..=170).contains(&ended),
            "5% of 2000 is about 100: {ended}"
        );
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(dropped);
}

#[test]
fn a_timed_realm_power_condition_applies_for_its_duration_and_then_ends() {
    let conj = parse(&json!({"op":"realmPower","realm":"r","pct":100,"turns":3})).unwrap();
    let mut s = game_with_gold(0);
    let w = only_wizard(&s);
    assert_eq!(realm_power_pct(&s, "r", 1), 0);
    transact(&mut s, |tx| {
        apply(tx, w, std::slice::from_ref(&conj));
        Ok::<(), Reject>(())
    })
    .unwrap();
    // In force for three turns from the start turn; over on the fourth.
    let t0 = s.meta().turn;
    for t in t0..t0 + 3 {
        assert_eq!(realm_power_pct(&s, "r", t), 100, "turn {t}");
    }
    assert_eq!(realm_power_pct(&s, "r", t0 + 3), 0);
    transact(&mut s, |tx| {
        expire(tx, t0 + 3);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(s.meta().accumulators.is_empty(), "the condition is cleared");
}

#[test]
fn a_rebellion_turns_the_city_neutral_and_its_summoned_units_leave() {
    let rebel = parse(&json!({"op":"rebellion"})).unwrap();
    let mut s = game_with_gold(0);
    let w = only_wizard(&s);
    let ((city, summoned, normal), _) = transact(&mut s, |tx| {
        let city = city_of(tx, Some(w), 5);
        let mk = |summoned: bool, x: u16| {
            let mut c = std::collections::BTreeMap::new();
            if summoned {
                c.insert(SUMMONED.to_string(), Value::Bool(true));
            }
            Unit {
                x,
                y: 4,
                c,
                owner: Some(w),
                moves_left: 0,
            }
        };
        let a = tx.create_unit(mk(true, 3));
        let b = tx.create_unit(mk(false, 3));
        let far = tx.create_unit(mk(true, 9));
        let _ = far;
        Ok::<_, Reject>((city, a, b))
    })
    .unwrap();
    transact(&mut s, |tx| {
        apply(tx, w, std::slice::from_ref(&rebel));
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(
        !s.cities.get(&city).unwrap().c.contains_key(OWNER),
        "neutral"
    );
    assert!(s.units.get(&summoned).is_none(), "summoned unit left");
    assert!(s.units.get(&normal).is_some(), "normal unit stays");
    assert_eq!(s.units.iter().count(), 2, "a summoned unit elsewhere stays");
    let _ = CityWriter::new;
}

#[test]
fn at_evt_07_remove_all_globals_is_rejected_when_none_exist() {
    let effects = [parse(&json!({"op":"removeGlobals"})).unwrap()];
    let mut s = game_with_gold(0);
    let w = only_wizard(&s);
    assert_eq!(check(&s, &effects), Err(Reject::Unsupported));
    transact(&mut s, |tx| {
        for target in [TargetRef::World, TargetRef::Wizard(w)] {
            tx.create_enchantment(Enchantment {
                target,
                caster: w,
                record: "test:spell/x".into(),
                upkeep: 0,
                cost: 10,
            });
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(check(&s, &effects), Ok(()));
    transact(&mut s, |tx| {
        apply_world(tx, &effects);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(
        s.enchantments.iter().count(),
        1,
        "only the wizard's remains"
    );
    assert_eq!(check(&s, &effects), Err(Reject::Unsupported));
}

mod events_core {
    use super::*;
    use mysteries_core::items::{ItemRules, PrefabItem};
    use mysteries_core::state::{City, Components, OWNER};
    use mysteries_map::{LayerKey, TileRef};
    use mysteries_rules_core::event_effects::check_victim;
    use mysteries_std::value::Value;

    const GOLD: u32 = 3;
    const HILLS: u32 = 0;

    /// A game with one human wizard owning a city at (5, 5), a gold special at (6, 5) and a plain
    /// hills square elsewhere in the catchment.
    fn game() -> (GameState, WizardId) {
        let mut s = game_with_gold(0);
        let w = only_wizard(&s);
        transact(&mut s, |tx| {
            let mut c = Components::new();
            c.insert(OWNER.into(), Value::Int(i64::from(w.0)));
            tx.create_city(City { x: 5, y: 5, c });
            tx.set_tile(
                TileRef {
                    plane: 0,
                    x: 6,
                    y: 5,
                },
                LayerKey::Special,
                GOLD,
            )
        })
        .unwrap();
        (s, w)
    }

    fn special_at(s: &GameState, x: u16, y: u16) -> u32 {
        let i = s.map.index(TileRef { plane: 0, x, y }).unwrap();
        s.map.get(LayerKey::Special, i).unwrap()
    }

    fn depletion() -> EventEffect {
        EventEffect::DepleteMineral {
            specials: vec!["gold".into()],
            codes: vec![GOLD],
        }
    }

    fn new_minerals() -> EventEffect {
        EventEffect::NewMinerals {
            specials: vec!["gold".into()],
            terrains: vec!["hills".into()],
            special_codes: vec![GOLD],
            terrain_codes: vec![HILLS],
        }
    }

    /// EVT-07: Depletion fires and removes the special.
    #[test]
    fn depletion_removes_a_mineral() {
        let (mut s, w) = game();
        let effects = [depletion()];
        assert!(check_victim(&s, Some(w), &effects).is_ok());
        transact(&mut s, |tx| {
            apply(tx, w, &effects);
            Ok::<(), Reject>(())
        })
        .unwrap();
        assert_eq!(special_at(&s, 6, 5), 0);
    }

    /// EVT-07: New Minerals fires and adds a special.
    #[test]
    fn new_minerals_adds_a_mineral() {
        let (mut s, w) = game();
        let effects = [new_minerals()];
        assert!(check_victim(&s, Some(w), &effects).is_ok());
        transact(&mut s, |tx| {
            apply(tx, w, &effects);
            Ok::<(), Reject>(())
        })
        .unwrap();
        let count = (3..=7u16)
            .flat_map(|x| (3..=7u16).map(move |y| (x, y)))
            .filter(|(x, y)| special_at(&s, *x, *y) == GOLD)
            .count();
        assert_eq!(count, 2);
    }

    /// EVT-07: Depletion is cancelled when no mineral lies near the victim's cities.
    #[test]
    fn depletion_with_no_mineral_near_a_city_is_cancelled() {
        let (mut s, w) = game();
        transact(&mut s, |tx| {
            tx.set_tile(
                TileRef {
                    plane: 0,
                    x: 6,
                    y: 5,
                },
                LayerKey::Special,
                0,
            )
        })
        .unwrap();
        assert_eq!(
            check_victim(&s, Some(w), &[depletion()]),
            Err(Reject::Unsupported)
        );
    }

    /// EVT-07: The Gift's item reaches both human and AI victims.
    #[test]
    fn the_gift_reaches_both_human_and_ai_victims() {
        for profile in [RuleProfile::Human, RuleProfile::Ai] {
            let (mut s, w) = game();
            transact(&mut s, |tx| {
                WizardWriter::new(tx, w).set_rule_profile(profile);
                Ok::<(), Reject>(())
            })
            .unwrap();
            s.ruleset_mut().items = Some(ItemRules {
                vault_cap: 4,
                prefabs: vec![PrefabItem {
                    record: "test:itemType/sword".into(),
                    powers: vec![],
                    value: 100,
                    books: Default::default(),
                    ..Default::default()
                }],
                ..Default::default()
            });
            transact(&mut s, |tx| {
                apply(tx, w, &[EventEffect::Gift]);
                Ok::<(), Reject>(())
            })
            .unwrap();
            assert_eq!(s.items.iter().count(), 1, "{profile:?}");
        }
    }

    #[test]
    fn the_mineral_and_gift_ops_parse_and_bad_ones_are_refused() {
        assert_eq!(parse(&json!({"op":"gift"})), Ok(EventEffect::Gift));
        assert_eq!(
            parse(&json!({"op":"depleteMineral","specials":["a"]})),
            Ok(EventEffect::DepleteMineral {
                specials: vec!["a".into()],
                codes: vec![]
            })
        );
        assert!(parse(&json!({"op":"depleteMineral"})).is_err());
        assert!(parse(&json!({"op":"newMinerals","specials":["a"]})).is_err());
        let mut e = parse(&json!({"op":"newMinerals","specials":["a"],"terrains":["t"]})).unwrap();
        assert!(e.resolve(&|_| Some(1), &|_| None).is_err());
        e.resolve(&|_| Some(1), &|_| Some(2)).unwrap();
    }
}

// ---- T-821a: the remaining ten Core events, read from the content file ----

fn core_records() -> Vec<serde_json::Value> {
    serde_json::from_str(include_str!(
        "../../../data/core-content/content/events.json"
    ))
    .unwrap()
}

fn core_effects(name: &str) -> Vec<EventEffect> {
    let id = format!("core:event/{name}");
    core_records()
        .iter()
        .find(|r| r["id"] == id)
        .expect("the event exists")["effects"]
        .as_array()
        .unwrap()
        .iter()
        .map(|e| parse(e).unwrap())
        .collect()
}

#[test]
fn all_eighteen_core_events_have_effects_that_parse() {
    let records = core_records();
    assert_eq!(records.len(), 18);
    for r in &records {
        let effects = r["effects"].as_array().unwrap();
        assert!(!effects.is_empty(), "{}", r["id"]);
        for e in effects {
            parse(e).unwrap_or_else(|err| panic!("{}: {err}", r["id"]));
        }
    }
}

#[test]
fn conjunctions_set_node_terms_that_the_moons_do_not_share() {
    let mut s = game_with_gold(0);
    let w = only_wizard(&s);
    let effects = core_effects("chaos-tide");
    transact(&mut s, |tx| {
        apply_world(tx, &effects);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let turn = s.meta().turn;
    let node = |realm: &str| {
        realm_power_pct(
            &s,
            &mysteries_rules_core::event_effects::power_key(realm, true),
            turn,
        )
    };
    assert_eq!(node("core:realm/chaos"), 100, "doubled");
    assert_eq!(node("core:realm/nature"), -50, "halved");
    assert_eq!(node("core:realm/sorcery"), -50, "halved");
    assert_eq!(
        realm_power_pct(&s, "core:realm/chaos", turn),
        0,
        "the religious buildings are not touched"
    );
    let _ = w;
}

/// An owned city of `pop` at (x, y) with the neutral/owned units given.
fn city_at(
    tx: &mut mysteries_core::Tx,
    owner: Option<WizardId>,
    pop: i64,
    at: (u16, u16),
) -> mysteries_std::ids::CityId {
    let mut c = std::collections::BTreeMap::new();
    if let Some(w) = owner {
        c.insert(OWNER.to_string(), Value::Int(i64::from(w.0)));
    }
    c.insert(POPULATION.to_string(), Value::Int(pop));
    mysteries_std::ids::CityId(tx.create_city(City {
        x: at.0,
        y: at.1,
        c,
    }))
}

#[test]
fn earthquake_and_great_meteor_strike_a_victim_city_and_the_meteor_takes_its_people() {
    // standard keeps the people; core rule loses each citizen but the
    // first at 50 percent and deals 10 hits to every unit.
    for name in ["earthquake", "starfall"] {
        let mut s = game_with_gold(0);
        let w = only_wizard(&s);
        let ((city, unit), _) = transact(&mut s, |tx| {
            let city = city_at(tx, Some(w), 9, (3, 4));
            let unit = tx.create_unit(Unit {
                x: 3,
                y: 4,
                c: std::collections::BTreeMap::new(),
                owner: Some(w),
                moves_left: 0,
            });
            Ok::<_, Reject>((city, unit))
        })
        .unwrap();
        let effects = core_effects(name);
        transact(&mut s, |tx| {
            apply(tx, w, &effects);
            Ok::<(), Reject>(())
        })
        .unwrap();
        let pop = match s.cities.get(&city).unwrap().c.get(POPULATION) {
            Some(Value::Int(p)) => *p,
            _ => unreachable!(),
        };
        if name == "earthquake" {
            assert_eq!(pop, 9, "{name}: population");
        } else {
            assert!((1..9).contains(&pop), "{name}: population {pop}");
            // One figure of one hit does not survive 10 hits.
            assert!(
                s.units.get(&mysteries_std::ids::UnitId(unit.0)).is_none(),
                "{name}: unit"
            );
        }
    }
}

#[test]
fn diplomatic_marriage_gives_a_neutral_city_and_its_garrison_to_the_victim() {
    let mut s = game_with_gold(0);
    let w = only_wizard(&s);
    let ((neutral, owned, guard), _) = transact(&mut s, |tx| {
        let neutral = city_at(tx, None, 4, (10, 10));
        let owned = city_at(tx, Some(w), 4, (3, 4));
        let guard = tx.create_unit(Unit {
            x: 10,
            y: 10,
            c: std::collections::BTreeMap::new(),
            owner: None,
            moves_left: 0,
        });
        Ok::<_, Reject>((neutral, owned, guard))
    })
    .unwrap();
    let _ = owned;
    let effects = core_effects("diplomatic-marriage");
    transact(&mut s, |tx| {
        apply(tx, w, &effects);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(matches!(
        s.cities.get(&neutral).unwrap().c.get(OWNER),
        Some(Value::Int(n)) if *n == i64::from(w.0)
    ));
    assert_eq!(s.units.get(&guard).unwrap().owner, Some(w));
    // With no neutral city left it does nothing.
    let hash = s.hash();
    transact(&mut s, |tx| {
        apply(tx, w, &effects);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(s.hash(), hash);
}

#[test]
fn population_boom_marks_one_victim_city_and_ending_clears_it() {
    use mysteries_rules_core::event_effects::{boom_pct, condition_keys};
    let mut s = game_with_gold(0);
    let w = only_wizard(&s);
    let (city, _) = transact(&mut s, |tx| {
        Ok::<_, Reject>(city_at(tx, Some(w), 4, (3, 4)))
    })
    .unwrap();
    assert_eq!(boom_pct(&s, city), 100);
    let effects = core_effects("population-boom");
    transact(&mut s, |tx| {
        apply(tx, w, &effects);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(boom_pct(&s, city), 200, "doubled growth");
    let keys = condition_keys(&s, &effects);
    transact(&mut s, |tx| {
        let mut acc = tx.state().meta().accumulators.clone();
        for k in &keys {
            acc.remove(k);
        }
        mysteries_core::state::MetaWriter::new(tx, ()).set_accumulators(acc);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(boom_pct(&s, city), 100, "ended");
}

/// EVT-06: a moon, conjunction or Mana Short ends
/// with a chance that grows by `pctPerTurn` for each turn active beyond `perTurnFrom`.
#[test]
fn a_power_condition_end_chance_grows_each_turn() {
    let end = parse_end(&json!({
        "op":"chance","per":"turn","afterTurns":4,"pct":0,"pctPerTurn":50,"perTurnFrom":3
    }))
    .unwrap();
    assert_eq!((end.pct_per_turn, end.per_turn_from), (50, 3));
    let mut s = game_with_gold(0);
    // At 5 turns active the chance is 50 * (5 - 3) = 100: it always ends.
    let (ended, _) = transact(&mut s, |tx| {
        Ok::<_, Reject>((0..10).all(|_| ends(tx, end, 5)) && !ends(tx, end, 4))
    })
    .unwrap();
    assert!(ended);
}
