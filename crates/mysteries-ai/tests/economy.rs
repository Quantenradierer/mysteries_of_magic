//! T-099: the core AI's economy planner on test content: production picks, settlers, tax and
//! split, and AT-AI-04 (an objective that weights settlers builds about twice as many by turn 50).

use std::cell::Cell;
use std::rc::Rc;
use std::sync::atomic::{AtomicU32, Ordering};

use mysteries_ai::core::CoreAi;
use mysteries_ai::runner::{AiGame, AiLimits};
use mysteries_ai::{AiError, AiPlayer, AiSetup, Budget};
use mysteries_core::state::Decision;
use mysteries_core::{Command, Event, EventKind};
use mysteries_persist::setup::ai_build_profile;
use mysteries_rules_core::ai_build::{BuildProfile, TaxPlan};
use mysteries_scenarios::Scenario;
use mysteries_session::battle_view::BattleView;
use mysteries_session::filter::ViewPatch;
use mysteries_std::ids::SeatId;

const PROFILE: &str = "test:aiProfile/economy";
const SETTLERS: &str = "test:unit/settlers";
const SETTLER_LEAN: u32 = 0;
const BUILDING_LEAN: u32 = 1;

/// A `CoreAi` that counts what the host completed for it.
struct Counting {
    inner: CoreAi,
    settlers: Rc<Cell<u32>>,
    picks: Rc<Cell<u32>>,
}

impl AiPlayer for Counting {
    fn id(&self) -> &'static str {
        "counting"
    }
    fn init(&mut self, setup: &AiSetup) -> Result<(), AiError> {
        self.inner.init(setup)
    }
    fn observe(&mut self, events: &[Event], patch: &ViewPatch) -> Result<(), AiError> {
        for e in events {
            if matches!(&e.kind, EventKind::BuildCompleted { item, .. } if item == SETTLERS) {
                self.settlers.set(self.settlers.get() + 1);
            }
        }
        self.inner.observe(events, patch)
    }
    fn begin_turn(&mut self, turn_seed: u128) {
        self.inner.begin_turn(turn_seed);
    }
    fn next_command(&mut self, budget: &mut Budget) -> Option<Command> {
        let cmd = self.inner.next_command(budget);
        if matches!(cmd, Some(Command::CitySetBuild { .. })) {
            self.picks.set(self.picks.get() + 1);
        }
        cmd
    }
    fn decide(&mut self, d: &Decision, budget: &mut Budget) -> String {
        self.inner.decide(d, budget)
    }
    fn next_battle_action(&mut self, v: &BattleView, budget: &mut Budget) -> Option<Command> {
        self.inner.next_battle_action(v, budget)
    }
}

/// A one-seat AI game with `objective`, built from `profile`, run for `turns`.
fn game(seed: u64, objective: u32, profile: BuildProfile, turns: u32) -> (AiGame, Rc<Cell<u32>>) {
    let mut s = Scenario::new("T-099");
    s.with_test_content()
        .new_ai_game(seed, 1, PROFILE, "test:race/plainsfolk");
    let mut host = s.take_host();
    let seat = SeatId(0);
    let wizard = host
        .state()
        .wizards
        .iter()
        .find(|(_, w)| w.seat == seat)
        .map(|(id, _)| id.0)
        .expect("the seat has a wizard");
    host.submit(
        seat,
        Command::SetAiProfile {
            wizard,
            personality: None,
            objective: Some(objective),
        },
    )
    .expect("objective set");
    let settlers = Rc::new(Cell::new(0));
    let player = Counting {
        inner: CoreAi::new(profile),
        settlers: settlers.clone(),
        picks: Rc::new(Cell::new(0)),
    };
    let mut game = AiGame::new(
        host,
        vec![(seat, Box::new(player) as Box<dyn AiPlayer>)],
        1,
        AiLimits::work(10_000),
    )
    .expect("runner builds");
    game.run(turns, &mut || 0).expect("game runs");
    (game, settlers)
}

fn test_profile() -> BuildProfile {
    let s = Scenario::new("T-099");
    let mut s = s;
    s.with_test_content();
    ai_build_profile(s.content(), PROFILE).expect("the test profile has a build block")
}

/// The settlers the seat's city completed and the cities it owns.
fn play(seed: u64, objective: u32, turns: u32) -> (u32, usize) {
    let (game, settlers) = game(seed, objective, test_profile(), turns);
    (settlers.get(), game.host().state().cities.len())
}

#[test]
fn a_city_with_no_build_gets_one_in_the_first_window() {
    let (game, _) = game(5, BUILDING_LEAN, test_profile(), 1);
    let state = game.host().state();
    let city = state.cities.iter().next().expect("the capital").1;
    assert!(
        city.c.contains_key(mysteries_core::state::BUILD),
        "the planner set a build: {:?}",
        city.c
    );
}

#[test]
fn a_settler_walks_to_a_site_and_founds_a_city() {
    // Seed 3 avoids the capital starving to pop 0 before turn 50 (T-931 destroys pop-0 cities).
    let (_, cities) = play(3, SETTLER_LEAN, 50);
    assert!(cities >= 2, "the AI founded a city: {cities}");
}

#[test]
fn the_same_seed_plays_the_same_game() {
    let hash = |seed| {
        let (game, _) = game(seed, SETTLER_LEAN, test_profile(), 30);
        (game.host().state().hash(), game.host().log().len())
    };
    assert_eq!(hash(4), hash(4));
    assert_ne!(hash(4), hash(5));
}

#[test]
fn the_tax_and_the_power_split_follow_the_profile() {
    let mut profile = test_profile();
    profile.tax = Some(TaxPlan {
        low_gold: 100_000,
        high_gold: 200_000,
        low_step: 0,
        normal_step: 1,
        high_step: 3,
    });
    profile.splits = vec![Some([500, 300, 200]), None];
    let (game, _) = game(7, SETTLER_LEAN, profile, 2);
    let wizard = game
        .host()
        .state()
        .wizards
        .iter()
        .next()
        .expect("a wizard")
        .1
        .clone();
    // Gold is far below `low_gold`, so the wizard taxes at the high step.
    assert_eq!(
        wizard.options.get(mysteries_core::options::TAX_RATE),
        Some(&mysteries_core::options::OptionValue::Int(3))
    );
    assert_eq!(
        (wizard.split.mana, wizard.split.research, wizard.split.skill),
        (500, 300, 200)
    );
}

/// Settlers completed by a settler-weighted and a building-weighted AI over `games` seeded games.
fn settler_totals(games: u64) -> (u32, u32) {
    let lean = AtomicU32::new(0);
    let other = AtomicU32::new(0);
    let next = AtomicU32::new(0);
    let workers = std::thread::available_parallelism().map_or(2, |n| n.get().min(8));
    std::thread::scope(|scope| {
        for _ in 0..workers {
            scope.spawn(|| loop {
                let seed = u64::from(next.fetch_add(1, Ordering::Relaxed));
                if seed >= games {
                    return;
                }
                lean.fetch_add(play(seed + 1, SETTLER_LEAN, 50).0, Ordering::Relaxed);
                other.fetch_add(play(seed + 1, BUILDING_LEAN, 50).0, Ordering::Relaxed);
            });
        }
    });
    (lean.load(Ordering::Relaxed), other.load(Ordering::Relaxed))
}

/// AT-AI-04: 100 seeded games, a settler-weighted profile against a building-weighted one. The
/// first builds about twice as many settlers by turn 50 (the profile's `builder` bumps are +10 and
/// -5, a factor 2 against 0.5 on the settler weight; the picks, the one-settler-at-a-time rule and
/// the garrison die flatten that to about 1.8). 200 games of 50 turns take minutes of CPU, so this
/// runs nightly (`cargo test -p mysteries-ai --test economy -- --ignored`); the 24-game cut below runs
/// with every build.
#[test]
#[ignore = "200 games of 50 turns: nightly"]
fn at_ai_04_a_settler_weighted_profile_builds_about_twice_as_many_settlers_by_turn_50() {
    let (lean, other) = settler_totals(100);
    assert!(other > 0, "the building-weighted AI builds some settlers");
    let ratio_pct = lean * 100 / other;
    assert!(
        (150..=260).contains(&ratio_pct),
        "settler-weighted {lean} against building-weighted {other}: {ratio_pct}%"
    );
}

#[test]
fn the_settler_weighted_profile_builds_clearly_more_settlers_in_24_games() {
    let (lean, other) = settler_totals(24);
    assert!(other > 0, "the building-weighted AI builds some settlers");
    let ratio_pct = lean * 100 / other;
    assert!(
        (130..=320).contains(&ratio_pct),
        "settler-weighted {lean} against building-weighted {other}: {ratio_pct}%"
    );
}

#[test]
fn settler_expands_search_beyond_settle_radius() {
    let mut profile = test_profile();
    if let Some(ref mut settle) = profile.settle {
        // Radius 1 cannot reach a valid site outside city_spacing (3), forcing radius expansion.
        settle.radius = 1;
    }
    let (mut g, _) = game(3, SETTLER_LEAN, profile, 50);
    let s = g.host().state();
    let w0 = s.wizards.iter().next().map(|(id, _)| *id).unwrap();
    let cities = s
        .cities
        .iter()
        .filter(|(id, _)| mysteries_core::cities::owner_of(s, id.0) == Some(w0))
        .count();
    let _ = &mut g;
    assert!(
        cities >= 2,
        "settler should expand search beyond settle.radius and found a second city, got {cities}"
    );
}

#[test]
fn pop1_city_avoids_redundant_trade_goods_loop() {
    use mysteries_core::Command;
    use mysteries_persist::setup::ai_build_profile;
    use mysteries_rules_core::ai_build::{choose_build, BuildQuery, Chooser};
    use mysteries_scenarios::core_wizards::core_frozen;

    let frozen = core_frozen();
    let content = frozen.content();
    let profile = ai_build_profile(content, "core:aiProfile/balanced").expect("balanced");
    let (g, _) = game(7, 0, test_profile(), 3);
    let s = g.host().state();
    // Verify no city in the logged commands emitted consecutive identical CitySetBuild(trade-goods).
    let mut last_build: std::collections::BTreeMap<u32, String> = std::collections::BTreeMap::new();
    for entry in g.host().log() {
        if let mysteries_session::Input::Command {
            cmd: Command::CitySetBuild { city, item },
        } = &entry.input
        {
            if item.contains("trade-goods") {
                assert_ne!(
                    last_build.get(city),
                    Some(item),
                    "AI must not emit redundant CitySetBuild(trade-goods) for city {city}"
                );
            }
            last_build.insert(*city, item.clone());
        }
    }
    // Also verify choose_build with balanced profile never picks trade-goods for a pop-1 city.
    if let Some((cid, _)) = s.cities.iter().next() {
        let q = BuildQuery {
            profile: &profile,
            objective: Some(0),
            turn: 10,
            chooser: Chooser::Computer,
            allow_settler: true,
        };
        for roll in 1..=100u32 {
            let pick = choose_build(s, *cid, &q, &mut |_| roll);
            if let Some(p) = pick {
                let pop = match s
                    .cities
                    .get(cid)
                    .and_then(|c| c.c.get(s.ruleset().city_keys.population.as_str()))
                {
                    Some(mysteries_std::value::Value::Int(n)) => *n,
                    _ => 0,
                };
                if pop <= 1 {
                    assert_ne!(p, "core:building/trade-goods");
                }
            }
        }
    };
}

#[test]
fn best_site_rejects_zero_food_catchment_and_picks_food_positive_site() {
    let mut s = Scenario::new("food-site");
    s.with_test_content()
        .map_size(24, 16)
        .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");

    let host = s.take_host();
    let content = s.content().clone();
    let mut profile = ai_build_profile(&content, PROFILE).unwrap();
    profile.tax = None;
    profile.splits.clear();
    profile.settle = Some(mysteries_rules_core::ai_build::SettleRules {
        radius: 10,
        min_land: 5,
        poor_min_land: 3,
    });

    let mut state = host.state().clone();
    // Left half (x < 10) is 0 food; right half (x >= 10) is 15 food_tenths.
    for y in 0..16u16 {
        for x in 0..24u16 {
            let tile = mysteries_map::TileRef { plane: 0, x, y };
            if let Ok(idx) = state.map.index(tile) {
                let code = if x < 10 { 2 } else { 1 };
                let _ = state.map.write(mysteries_map::LayerKey::Terrain, idx, code);
                let _ = state
                    .map
                    .write_fog(mysteries_map::FogLayer::Explored, 0, idx, 1);
            }
        }
    }
    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    let unit_type_key = state.ruleset().unit_type_key.clone();
    mysteries_core::tx::transact(&mut state, |tx| {
        tx.create_unit(mysteries_core::state::Unit {
            x: 6,
            y: 8,
            c: [(
                unit_type_key,
                mysteries_std::value::Value::Text(SETTLERS.into()),
            )]
            .into_iter()
            .collect(),
            owner: Some(w0),
            moves_left: 4,
        });
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let mut ruleset = state.ruleset().clone();
    ruleset.city_spacing = 1;
    ruleset.terrain_food_tenths.insert(2, 0);
    ruleset.terrain_food_tenths.insert(1, 15);
    ruleset.move_costs.set("walking", 2, 2);
    ruleset.move_costs.set("walking", 1, 2);

    let mut ai = CoreAi::new(profile);
    let setup = AiSetup {
        seat: SeatId(0),
        planes: state.map.planes.clone(),
        fog_slots: 1,
        seed: 1,
        snapshot: mysteries_session::view::project(&state, mysteries_session::view::ViewScope::All),
        ruleset,
        city: None,
        city_rules: Default::default(),
    };
    ai.init(&setup).unwrap();
    ai.begin_turn(1);

    let mut budget = Budget {
        deadline_ms: None,
        work_left: 500,
    };
    let mut moved_right = false;
    while let Some(cmd) = ai.next_command(&mut budget) {
        if let Command::UnitMove { path, .. } = &cmd {
            if path.last().is_some_and(|t| t.x > 6) {
                moved_right = true;
            }
        }
        assert!(
            !matches!(cmd, Command::UnitFoundCity { .. }),
            "settler must not found on 0-food terrain at x=6"
        );
    }
    assert!(
        moved_right,
        "settler on 0-food terrain should walk toward food-positive terrain (x >= 10)"
    );
}

#[test]
fn banished_wizard_converts_gold_to_mana_for_return_spell() {
    let mut s = Scenario::new("banished-alchemy");
    s.with_test_content()
        .map_size(24, 16)
        .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");

    let host = s.take_host();
    let content = s.content().clone();
    let mut profile = ai_build_profile(&content, PROFILE).unwrap();
    profile.tax = None;
    profile.splits.clear();

    let mut state = host.state().clone();
    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    mysteries_core::tx::transact(&mut state, |tx| {
        let city_ids: Vec<_> = tx
            .state()
            .cities
            .iter()
            .filter(|(cid, _)| mysteries_core::cities::owner_of(tx.state(), cid.0) == Some(w0))
            .map(|(cid, _)| *cid)
            .collect();
        if city_ids.is_empty() {
            let mut c = std::collections::BTreeMap::new();
            c.insert(
                mysteries_core::state::OWNER.into(),
                mysteries_std::value::Value::Int(i64::from(w0.0)),
            );
            tx.create_city(mysteries_core::state::City { x: 4, y: 4, c });
        } else {
            for cid in city_ids {
                mysteries_core::state::CityWriter::new(tx, cid).remove_component("fortress");
            }
        }
        let mut w = mysteries_core::state::WizardWriter::new(tx, w0);
        w.set_gold(100);
        w.set_mana(0);
        w.set_casting(Some("test:spell/alpha".into()));
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let mut ruleset = state.ruleset().clone();
    ruleset.alchemy = Some(mysteries_core::magic::AlchemyRules {
        gold_per_mana: 2,
        wizard_trait_gold_per_mana: 1,
    });
    let mut conquest = ruleset.conquest.clone().unwrap_or_default();
    conquest.fortress_key = "fortress".into();
    conquest.return_spells.insert("test:spell/alpha".into());
    ruleset.conquest = Some(conquest);

    let mut ai = CoreAi::new(profile);
    let setup = AiSetup {
        seat: SeatId(0),
        planes: state.map.planes.clone(),
        fog_slots: 1,
        seed: 1,
        snapshot: mysteries_session::view::project(&state, mysteries_session::view::ViewScope::All),
        ruleset,
        city: None,
        city_rules: Default::default(),
    };
    ai.init(&setup).unwrap();
    ai.begin_turn(1);

    let mut budget = Budget {
        deadline_ms: None,
        work_left: 500,
    };
    let mut converted = false;
    while let Some(cmd) = ai.next_command(&mut budget) {
        if let Command::AlchemyConvert { from, amount, .. } = cmd {
            assert_eq!(from, "gold");
            assert!(amount >= 2);
            converted = true;
            break;
        }
    }
    assert!(
        converted,
        "banished wizard with gold and 0 mana should convert gold to mana via Alchemy"
    );
}

#[test]
fn mana_starved_non_banished_wizard_converts_surplus_gold_and_boosts_mana_split() {
    let mut sc = Scenario::new("mana-starved-recovery");
    let s =
        sc.with_test_content()
            .map_size(12, 12)
            .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");

    let host = s.take_host();
    let content = s.content().clone();
    let mut profile = ai_build_profile(&content, PROFILE).unwrap();
    profile.tax = None;
    profile.splits = vec![Some([300, 400, 300])];

    let mut state = host.state().clone();
    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    mysteries_core::tx::transact(&mut state, |tx| {
        mysteries_core::state::MetaWriter::new(tx, ()).set_turn(25);
        let mut w = mysteries_core::state::WizardWriter::new(tx, w0);
        w.set_gold(400);
        w.set_mana(0);
        w.set_casting(Some("core:spell/evil-presence".into()));
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let mut ruleset = state.ruleset().clone();
    ruleset.alchemy = Some(mysteries_core::magic::AlchemyRules {
        gold_per_mana: 2,
        wizard_trait_gold_per_mana: 1,
    });

    let mut ai = CoreAi::new(profile);
    let setup = AiSetup {
        seat: SeatId(0),
        planes: state.map.planes.clone(),
        fog_slots: 1,
        seed: 1,
        snapshot: mysteries_session::view::project(&state, mysteries_session::view::ViewScope::All),
        ruleset,
        city: None,
        city_rules: Default::default(),
    };
    ai.init(&setup).unwrap();
    ai.begin_turn(1);

    let mut budget = Budget {
        deadline_ms: None,
        work_left: 500,
    };
    let mut boosted_split = false;
    let mut converted_gold = false;
    for _ in 0..20 {
        let Some(cmd) = ai.next_command(&mut budget) else {
            break;
        };
        if matches!(&cmd, Command::MagicSetSplit { slider, share, .. } if slider == "mana" && *share == 600)
        {
            boosted_split = true;
            break;
        }
    }
    assert!(
        boosted_split,
        "mana-starved wizard should boost mana split to 600"
    );

    // Without pending split steps, mana_alchemy runs and converts surplus gold above reserve.
    let mut no_split_profile = ai_build_profile(&content, PROFILE).unwrap();
    no_split_profile.tax = None;
    no_split_profile.splits.clear();
    let mut ai2 = CoreAi::new(no_split_profile);
    ai2.init(&setup).unwrap();
    ai2.begin_turn(1);
    while let Some(cmd) = ai2.next_command(&mut budget) {
        if let Command::AlchemyConvert { from, amount, .. } = cmd {
            assert_eq!(from, "gold");
            assert!(amount >= 2);
            converted_gold = true;
            break;
        }
    }
    assert!(
        converted_gold,
        "mana-starved wizard with surplus gold should convert gold to mana"
    );
}

#[test]
fn coastal_city_bypasses_unit_cap_for_transport_prereq_and_ship() {
    use mysteries_core::ruleset::{Build, UnitMovement};
    use mysteries_core::state::Unit;
    use mysteries_rules_core::ai_build::{build_weights, choose_build, BuildQuery, Chooser};
    use mysteries_std::rng::Rng;
    use mysteries_std::value::Value;

    let mut sc = Scenario::new("coastal-transport-cap");
    let s =
        sc.with_test_content()
            .map_size(8, 8)
            .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");
    let host = s.take_host();
    let content = s.content().clone();
    let mut profile = ai_build_profile(&content, PROFILE).unwrap();
    profile.forced.clear();
    let mut state = host.state().clone();
    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    let city_id = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(&state, cid.0) == Some(w0))
        .map(|(cid, _)| *cid)
        .expect("seat 0 has a city");
    let city_tile = mysteries_core::cities::city_tile(&state, city_id.0).unwrap();
    let adj_terrain = state
        .map
        .neighbours(city_tile)
        .into_iter()
        .filter_map(|t| {
            state
                .map
                .index(t)
                .ok()
                .and_then(|i| state.map.terrain.get(i as usize).copied())
        })
        .next()
        .unwrap();

    let mut ruleset = state.ruleset().clone();
    ruleset.builds.insert(
        "test:building/shipwrights".into(),
        Build {
            cost: 100,
            needs_adjacent: [adj_terrain].into_iter().collect(),
            ..Default::default()
        },
    );
    ruleset.builds.insert(
        "test:unit/trireme".into(),
        Build {
            unit: true,
            cost: 60,
            requires: vec!["test:building/shipwrights".into()],
            ..Default::default()
        },
    );
    ruleset.unit_movement.insert(
        "test:unit/trireme".into(),
        UnitMovement {
            profile: "sailing".into(),
            moves: Some(2),
            capacity: 2,
        },
    );
    *state.ruleset_mut() = ruleset;

    mysteries_core::tx::transact(&mut state, |tx| {
        mysteries_core::state::MetaWriter::new(tx, ()).set_turn(30);
        let pop_key = tx.state().ruleset().city_keys.population.clone();
        let bld_key = tx.state().ruleset().city_keys.buildings.clone();
        mysteries_core::state::CityWriter::new(tx, city_id).set_component(pop_key, Value::Int(4));
        mysteries_core::state::CityWriter::new(tx, city_id).set_component(
            bld_key,
            Value::List(vec![
                Value::Text("test:building/a".into()),
                Value::Text("test:building/b".into()),
            ]),
        );
        // Exceed unit_cap = 1*6+6 = 12.
        for _ in 0..14 {
            let mut uc = std::collections::BTreeMap::new();
            uc.insert(
                tx.state().ruleset().unit_type_key.clone(),
                Value::Text("test:unit/a".into()),
            );
            tx.create_unit(Unit {
                owner: Some(w0),
                x: city_tile.x,
                y: city_tile.y,
                moves_left: 2,
                c: uc,
            });
        }
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let q = BuildQuery {
        profile: &profile,
        objective: Some(0),
        turn: 30,
        chooser: Chooser::Computer,
        allow_settler: true,
    };
    let (items1, weights1) = build_weights(&state, city_id, &q, false).unwrap();
    let sw_idx = items1
        .iter()
        .position(|i| i == "test:building/shipwrights")
        .unwrap();
    assert!(
        weights1[sw_idx] >= 100,
        "coastal city with 0 transports should boost transport prereq weight (got {})",
        weights1[sw_idx]
    );

    mysteries_core::tx::transact(&mut state, |tx| {
        let bld_key = tx.state().ruleset().city_keys.buildings.clone();
        mysteries_core::state::CityWriter::new(tx, city_id).set_component(
            bld_key,
            Value::List(vec![
                Value::Text("test:building/a".into()),
                Value::Text("test:building/b".into()),
                Value::Text("test:building/shipwrights".into()),
            ]),
        );
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();
    let (items2, weights2) = build_weights(&state, city_id, &q, false).unwrap();
    let tr_idx = items2
        .iter()
        .position(|i| i == "test:unit/trireme")
        .unwrap();
    assert!(
        weights2[tr_idx] >= 120,
        "coastal city with 0 transports should boost trireme weight above unit_cap (got {})",
        weights2[tr_idx]
    );
    let mut rng = Rng::from_seed(1);
    let picks: Vec<_> = (0..10)
        .filter_map(|_| choose_build(&state, city_id, &q, &mut |sides| rng.die(sides)))
        .collect();
    assert!(
        picks.iter().any(|p| p == "test:unit/trireme"),
        "choose_build should pick trireme when coastal with 0 transports above unit_cap: {picks:?}"
    );
}

#[test]
fn gold_deficit_raises_tax_above_low_step() {
    use mysteries_core::options::{OptionValue, TAX_RATE};
    use mysteries_rules_core::ai_build::TaxPlan;

    let plan = TaxPlan {
        low_gold: 50,
        high_gold: 200,
        low_step: 1,
        normal_step: 3,
        high_step: 4,
    };
    assert_eq!(plan.step_for_net(250, 10), 1);
    assert_eq!(plan.step_for_net(250, -20), 3);
    assert_eq!(plan.step_for_net(250, -100), 4);

    let mut sc = Scenario::new("gold-deficit-tax");
    let s =
        sc.with_test_content()
            .map_size(8, 8)
            .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");
    let host = s.take_host();
    let mut state = host.state().clone();
    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    let mut ruleset = state.ruleset().clone();
    ruleset.tax_steps = [1, 3, 4].into_iter().collect();
    *state.ruleset_mut() = ruleset;

    mysteries_core::tx::transact(&mut state, |tx| {
        let mut writer = mysteries_core::state::WizardWriter::new(tx, w0);
        writer.set_gold(300);
        writer.set_option(TAX_RATE.to_string(), OptionValue::Int(1));
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let profile = BuildProfile {
        tax: Some(plan),
        ..Default::default()
    };
    let mut ai = CoreAi::new(profile);
    let setup = mysteries_ai::AiSetup {
        seat: SeatId(0),
        planes: state.map.planes.clone(),
        fog_slots: 2,
        seed: 1,
        snapshot: mysteries_session::view::project(&state, mysteries_session::view::ViewScope::All),
        ruleset: state.ruleset().clone(),
        city: None,
        city_rules: state.city_rules().clone(),
    };
    ai.init(&setup).unwrap();
    ai.begin_turn(1);

    let mut budget = mysteries_ai::Budget {
        deadline_ms: None,
        work_left: 200,
    };
    while ai.next_command(&mut budget).is_some() {}

    let mut next_state = state.clone();
    mysteries_core::tx::transact(&mut next_state, |tx| {
        let mut writer = mysteries_core::state::WizardWriter::new(tx, w0);
        writer.set_gold(200);
        writer.set_option(TAX_RATE.to_string(), OptionValue::Int(1));
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();
    let patch = mysteries_session::filter::ViewPatch {
        ops: vec![mysteries_session::filter::ViewOp::Put {
            table: mysteries_core::state::TableKey::Wizards,
            key: postcard::to_allocvec(&w0).unwrap(),
            row: postcard::to_allocvec(next_state.wizards.get(&w0).unwrap()).unwrap(),
        }],
    };
    ai.observe(&[], &patch).unwrap();
    ai.begin_turn(2);

    let mut budget2 = mysteries_ai::Budget {
        deadline_ms: None,
        work_left: 200,
    };
    let mut set_tax = None;
    while let Some(cmd) = ai.next_command(&mut budget2) {
        if let Command::WizardSetTax { half_gold, .. } = cmd {
            set_tax = Some(half_gold);
            break;
        }
    }
    assert_eq!(
        set_tax,
        Some(4),
        "gold deficit projecting below low_gold should raise tax to high_step"
    );
}

#[test]
fn adjust_farmers_raises_underfed_city_to_minimum() {
    use mysteries_std::value::Value;

    let mut sc = Scenario::new("adjust-farmers");
    let s =
        sc.with_test_content()
            .map_size(8, 8)
            .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");
    let host = s.take_host();
    let mut state = host.state().clone();
    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    let city_id = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(&state, cid.0) == Some(w0))
        .map(|(cid, _)| *cid)
        .expect("seat 0 has a city");

    state
        .city_rules_mut()
        .set_farmers_minimum(std::sync::Arc::new(|_, _| 3));
    state
        .city_rules_mut()
        .set_farmers_maximum(std::sync::Arc::new(|_, _| 4));

    mysteries_core::tx::transact(&mut state, |tx| {
        let pop_key = tx.state().ruleset().city_keys.population.clone();
        let farm_key = tx.state().ruleset().city_keys.farmers.clone();
        let mut writer = mysteries_core::state::CityWriter::new(tx, city_id);
        writer.set_component(pop_key, Value::Int(4));
        writer.set_component(farm_key, Value::Int(1));
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let mut ai = CoreAi::new(BuildProfile::default());
    let setup = mysteries_ai::AiSetup {
        seat: SeatId(0),
        planes: state.map.planes.clone(),
        fog_slots: 2,
        seed: 1,
        snapshot: mysteries_session::view::project(&state, mysteries_session::view::ViewScope::All),
        ruleset: state.ruleset().clone(),
        city: None,
        city_rules: state.city_rules().clone(),
    };
    ai.init(&setup).unwrap();
    ai.begin_turn(1);

    let mut budget = mysteries_ai::Budget {
        deadline_ms: None,
        work_left: 200,
    };
    let mut raised_to = None;
    while let Some(cmd) = ai.next_command(&mut budget) {
        if let Command::CitySetFarmers { city, farmers } = cmd {
            if city == city_id.0 {
                raised_to = Some(farmers);
                break;
            }
        }
    }
    assert_eq!(
        raised_to,
        Some(3),
        "AI should raise farmers to feed population when underfed"
    );
}

#[test]
fn adjust_farmers_respects_rebels_maximum() {
    use mysteries_std::value::Value;
    let mut sc = Scenario::new("adjust-farmers-rebels");
    sc.with_test_content();
    sc.new_ai_game(1, 2, PROFILE, "test:race/plainsfolk");
    let mut state = sc.take_host().state().clone();

    let w0 = state
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .map(|(id, _)| *id)
        .expect("seat 0 has a wizard");
    let city_id = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(&state, cid.0) == Some(w0))
        .map(|(cid, _)| *cid)
        .expect("seat 0 has a city");

    // Simulate rebels capping available farmers below farmers_minimum (pop=4, rebels=2 => max=2).
    state
        .city_rules_mut()
        .set_farmers_minimum(std::sync::Arc::new(|_, _| 3));
    state
        .city_rules_mut()
        .set_farmers_maximum(std::sync::Arc::new(|_, _| 2));

    mysteries_core::tx::transact(&mut state, |tx| {
        let pop_key = tx.state().ruleset().city_keys.population.clone();
        let farm_key = tx.state().ruleset().city_keys.farmers.clone();
        let mut writer = mysteries_core::state::CityWriter::new(tx, city_id);
        writer.set_component(pop_key, Value::Int(4));
        writer.set_component(farm_key, Value::Int(1));
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let mut ai = CoreAi::new(BuildProfile::default());
    let setup = mysteries_ai::AiSetup {
        seat: SeatId(0),
        planes: state.map.planes.clone(),
        fog_slots: 2,
        seed: 1,
        snapshot: mysteries_session::view::project(&state, mysteries_session::view::ViewScope::All),
        ruleset: state.ruleset().clone(),
        city: None,
        city_rules: state.city_rules().clone(),
    };
    ai.init(&setup).unwrap();
    ai.begin_turn(1);

    let mut budget = mysteries_ai::Budget {
        deadline_ms: None,
        work_left: 200,
    };
    let mut raised_to = None;
    while let Some(cmd) = ai.next_command(&mut budget) {
        if let Command::CitySetFarmers { city, farmers } = cmd {
            if city == city_id.0 {
                raised_to = Some(farmers);
                break;
            }
        }
    }
    assert_eq!(
        raised_to,
        Some(2),
        "AI must clamp farmers to farmers_maximum (pop - rebels) instead of issuing an illegal CitySetFarmers"
    );
}

#[test]
fn landlocked_city_without_site_or_coastal_city_suppresses_settler() {
    use mysteries_core::ruleset::Build;
    use mysteries_std::value::Value;

    // 4x4 map: any city puts every tile on the map within Chebyshev distance 3, so
    // `founding_blocker` blocks every tile on the plane.
    let mut sc = Scenario::new("landlocked-no-settler");
    let s =
        sc.with_test_content()
            .map_size(4, 4)
            .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");
    let host = s.take_host();
    let content = s.content().clone();
    let mut profile = ai_build_profile(&content, PROFILE).unwrap();
    profile.forced.clear();
    let mut state = host.state().clone();

    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    let city_id = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(&state, cid.0) == Some(w0))
        .map(|(cid, _)| *cid)
        .expect("seat 0 has a city");

    let mut ruleset = state.ruleset().clone();
    ruleset.builds.insert(
        "test:unit/settlers".into(),
        Build {
            unit: true,
            cost: 80,
            founds_city: true,
            ..Default::default()
        },
    );
    *state.ruleset_mut() = ruleset;

    mysteries_core::tx::transact(&mut state, |tx| {
        let pop_key = tx.state().ruleset().city_keys.population.clone();
        let build_key = tx.state().ruleset().city_keys.build.clone();
        let mut writer = mysteries_core::state::CityWriter::new(tx, city_id);
        writer.set_component(pop_key, Value::Int(4));
        writer.set_component(build_key, Value::Text("test:building/housing".into()));
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    for seed in 1..=20u128 {
        let mut ai = CoreAi::new(profile.clone());
        let setup = mysteries_ai::AiSetup {
            seat: SeatId(0),
            planes: state.map.planes.clone(),
            fog_slots: 2,
            seed,
            snapshot: mysteries_session::view::project(
                &state,
                mysteries_session::view::ViewScope::All,
            ),
            ruleset: state.ruleset().clone(),
            city: None,
            city_rules: state.city_rules().clone(),
        };
        ai.init(&setup).unwrap();
        ai.begin_turn(10);
        let mut budget = mysteries_ai::Budget {
            deadline_ms: None,
            work_left: 200,
        };
        while let Some(cmd) = ai.next_command(&mut budget) {
            if let Command::CitySetBuild { item, .. } = cmd {
                assert_ne!(
                    item, "test:unit/settlers",
                    "landlocked city with no valid site and no coastal city must not build settlers"
                );
            }
        }
    }
}

#[test]
fn ai_rushes_slow_high_value_build_when_gold_above_reserve() {
    use mysteries_core::ruleset::{Build, BuyRules, UnitMovement};
    use mysteries_std::value::Value;

    let mut sc = Scenario::new("ai-city-buy-rush");
    let s =
        sc.with_test_content()
            .map_size(8, 8)
            .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");
    let host = s.take_host();
    let content = s.content().clone();
    let profile = ai_build_profile(&content, PROFILE).unwrap();
    let mut state = host.state().clone();

    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    let city_id = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(&state, cid.0) == Some(w0))
        .map(|(cid, _)| *cid)
        .expect("seat 0 has a city");

    let mut ruleset = state.ruleset().clone();
    ruleset.buy = Some(BuyRules {
        empty: 4,
        low: 3,
        high: 2,
        high_num: 1,
        high_den: 2,
    });
    ruleset.builds.insert(
        "test:unit/trireme".into(),
        Build {
            unit: true,
            cost: 100,
            ..Default::default()
        },
    );
    ruleset.unit_movement.insert(
        "test:unit/trireme".into(),
        UnitMovement {
            profile: "sailing".into(),
            moves: Some(2),
            capacity: 2,
        },
    );
    *state.ruleset_mut() = ruleset;

    mysteries_core::tx::transact(&mut state, |tx| {
        let pop_key = tx.state().ruleset().city_keys.population.clone();
        let farm_key = tx.state().ruleset().city_keys.farmers.clone();
        let stock_key = tx.state().ruleset().city_keys.stock.clone();
        let build_key = tx.state().ruleset().city_keys.build.clone();
        let mut writer = mysteries_core::state::CityWriter::new(tx, city_id);
        writer.set_component(pop_key, Value::Int(1));
        writer.set_component(farm_key, Value::Int(1));
        writer.set_component(stock_key, Value::Int(0));
        writer.set_component(build_key, Value::Text("test:unit/trireme".into()));
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let price = mysteries_core::cities::buy_price(&state, city_id.0).expect("buy_price");
    assert_eq!(price, 400);

    let run_with_gold = |gold: i64| -> bool {
        let mut st = state.clone();
        mysteries_core::tx::transact(&mut st, |tx| {
            mysteries_core::state::WizardWriter::new(tx, w0).set_gold(gold);
            Ok::<_, mysteries_core::Reject>(())
        })
        .unwrap();
        let mut ai = CoreAi::new(profile.clone());
        let setup = mysteries_ai::AiSetup {
            seat: SeatId(0),
            planes: st.map.planes.clone(),
            fog_slots: 2,
            seed: 1,
            snapshot: mysteries_session::view::project(
                &st,
                mysteries_session::view::ViewScope::All,
            ),
            ruleset: st.ruleset().clone(),
            city: None,
            city_rules: st.city_rules().clone(),
        };
        ai.init(&setup).unwrap();
        ai.begin_turn(30);
        let mut budget = mysteries_ai::Budget {
            deadline_ms: None,
            work_left: 200,
        };
        while let Some(cmd) = ai.next_command(&mut budget) {
            if matches!(cmd, Command::CityBuy { city } if city == city_id.0) {
                return true;
            }
        }
        false
    };

    assert!(
        !run_with_gold(price + 149),
        "must not rush when gold < rush_cost + 150"
    );
    assert!(
        run_with_gold(price + 150),
        "must rush slow transport when gold >= rush_cost + 150"
    );
}

#[test]
fn low_prod_coastal_city_defers_transport_to_productive_coastal_city() {
    use mysteries_core::ruleset::{Build, UnitMovement};
    use mysteries_core::state::City;
    use mysteries_rules_core::ai_build::{choose_build, BuildQuery, Chooser};
    use mysteries_std::rng::Rng;
    use mysteries_std::value::Value;

    let mut sc = Scenario::new("defer-transport-to-productive");
    let s =
        sc.with_test_content()
            .map_size(10, 10)
            .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");
    let host = s.take_host();
    let content = s.content().clone();
    let mut profile = ai_build_profile(&content, PROFILE).unwrap();
    profile.forced.clear();
    let mut state = host.state().clone();

    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    let low_city = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(&state, cid.0) == Some(w0))
        .map(|(cid, _)| *cid)
        .expect("seat 0 has a city");
    let low_tile = mysteries_core::cities::city_tile(&state, low_city.0).unwrap();
    let adj_terrain = state
        .map
        .neighbours(low_tile)
        .into_iter()
        .filter_map(|t| {
            state
                .map
                .index(t)
                .ok()
                .and_then(|i| state.map.terrain.get(i as usize).copied())
        })
        .next()
        .unwrap();

    let mut ruleset = state.ruleset().clone();
    ruleset.builds.insert(
        "test:unit/trireme".into(),
        Build {
            unit: true,
            cost: 100,
            needs_adjacent: [adj_terrain].into_iter().collect(),
            ..Default::default()
        },
    );
    ruleset.unit_movement.insert(
        "test:unit/trireme".into(),
        UnitMovement {
            profile: "sailing".into(),
            moves: Some(2),
            capacity: 2,
        },
    );
    *state.ruleset_mut() = ruleset;

    let mut high_city = None;
    mysteries_core::tx::transact(&mut state, |tx| {
        mysteries_core::state::MetaWriter::new(tx, ()).set_turn(30);
        let pop_key = tx.state().ruleset().city_keys.population.clone();
        let farm_key = tx.state().ruleset().city_keys.farmers.clone();
        let race_key = tx.state().ruleset().city_keys.race.clone();
        let mut lw = mysteries_core::state::CityWriter::new(tx, low_city);
        lw.set_component(pop_key.clone(), Value::Int(1));
        lw.set_component(farm_key.clone(), Value::Int(1));

        let mut hc = std::collections::BTreeMap::new();
        hc.insert(
            mysteries_core::state::OWNER.into(),
            Value::Int(i64::from(w0.0)),
        );
        hc.insert(race_key, Value::Text("test:race/plainsfolk".into()));
        hc.insert(pop_key, Value::Int(4));
        hc.insert(farm_key, Value::Int(0));
        let hid = tx.create_city(City { x: 8, y: 8, c: hc });
        high_city = Some(mysteries_std::ids::CityId(hid));
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();
    let high_city = high_city.unwrap();

    let q = BuildQuery {
        profile: &profile,
        objective: Some(0),
        turn: 30,
        chooser: Chooser::Computer,
        allow_settler: true,
    };
    let mut rng = Rng::from_seed(7);
    let low_pick = choose_build(&state, low_city, &q, &mut |sides| rng.die(sides));
    assert_ne!(
        low_pick.as_deref(),
        Some("test:unit/trireme"),
        "low-prod coastal city must defer trireme when a productive coastal city exists"
    );
    let high_pick = choose_build(&state, high_city, &q, &mut |sides| rng.die(sides));
    assert_eq!(
        high_pick.as_deref(),
        Some("test:unit/trireme"),
        "productive coastal city should pick up the trireme build"
    );
}

#[test]
fn ai_rushes_early_settler_when_below_three_cities_and_gold_above_reserve() {
    use mysteries_core::ruleset::{Build, BuyRules};
    use mysteries_core::state::City;
    use mysteries_std::value::Value;

    let mut sc = Scenario::new("ai-early-settler-rush");
    let s =
        sc.with_test_content()
            .map_size(12, 12)
            .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");
    let host = s.take_host();
    let content = s.content().clone();
    let profile = ai_build_profile(&content, PROFILE).unwrap();
    let mut state = host.state().clone();

    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    let city_id = state
        .cities
        .iter()
        .find(|(cid, _)| mysteries_core::cities::owner_of(&state, cid.0) == Some(w0))
        .map(|(cid, _)| *cid)
        .expect("seat 0 has a city");

    let mut ruleset = state.ruleset().clone();
    ruleset.buy = Some(BuyRules {
        empty: 4,
        low: 3,
        high: 2,
        high_num: 1,
        high_den: 2,
    });
    ruleset.builds.insert(
        "test:unit/settler".into(),
        Build {
            unit: true,
            founds_city: true,
            cost: 80,
            ..Default::default()
        },
    );
    *state.ruleset_mut() = ruleset;

    mysteries_core::tx::transact(&mut state, |tx| {
        let stock_key = tx.state().ruleset().city_keys.stock.clone();
        let build_key = tx.state().ruleset().city_keys.build.clone();
        let mut writer = mysteries_core::state::CityWriter::new(tx, city_id);
        writer.set_component(stock_key, Value::Int(10));
        writer.set_component(build_key, Value::Text("test:unit/settler".into()));
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let price = mysteries_core::cities::buy_price(&state, city_id.0).expect("buy_price");
    assert!(price > 0);

    let run_with_gold = |st_in: &mysteries_core::GameState, gold: i64| -> bool {
        let mut st = st_in.clone();
        mysteries_core::tx::transact(&mut st, |tx| {
            mysteries_core::state::WizardWriter::new(tx, w0).set_gold(gold);
            Ok::<_, mysteries_core::Reject>(())
        })
        .unwrap();
        let mut ai = CoreAi::new(profile.clone());
        let setup = mysteries_ai::AiSetup {
            seat: SeatId(0),
            planes: st.map.planes.clone(),
            fog_slots: 2,
            seed: 1,
            snapshot: mysteries_session::view::project(
                &st,
                mysteries_session::view::ViewScope::All,
            ),
            ruleset: st.ruleset().clone(),
            city: None,
            city_rules: st.city_rules().clone(),
        };
        ai.init(&setup).unwrap();
        ai.begin_turn(50);
        let mut budget = mysteries_ai::Budget {
            deadline_ms: None,
            work_left: 200,
        };
        while let Some(cmd) = ai.next_command(&mut budget) {
            if matches!(cmd, Command::CityBuy { city } if city == city_id.0) {
                return true;
            }
        }
        false
    };

    assert!(
        !run_with_gold(&state, price + 149),
        "must not rush early settler when gold < buy_price + 150"
    );
    assert!(
        run_with_gold(&state, price + 150),
        "must rush early settler when cities_owned < 3 and gold >= buy_price + 150"
    );

    // Add 2 more cities (total 3 cities owned): early-settler rush no longer applies.
    mysteries_core::tx::transact(&mut state, |tx| {
        let race_key = tx.state().ruleset().city_keys.race.clone();
        let pop_key = tx.state().ruleset().city_keys.population.clone();
        let farm_key = tx.state().ruleset().city_keys.farmers.clone();
        for (x, y) in [(5, 5), (9, 9)] {
            let mut c = mysteries_core::state::Components::new();
            c.insert(
                mysteries_core::state::OWNER.to_string(),
                Value::Int(i64::from(w0.0)),
            );
            c.insert(race_key.clone(), Value::Text("test:race/plainsfolk".into()));
            c.insert(pop_key.clone(), Value::Int(1));
            c.insert(farm_key.clone(), Value::Int(1));
            tx.create_city(City { x, y, c });
        }
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();
    assert!(
        !run_with_gold(&state, price + 150),
        "must not rush settler when cities_owned >= 3"
    );
}

#[test]
fn settler_does_not_retry_adjacent_tile_after_failed_found_city() {
    let mut s = Scenario::new("failed-found-city");
    s.with_test_content()
        .map_size(16, 16)
        .new_ai_game(1, 1, PROFILE, "test:race/plainsfolk");

    let host = s.take_host();
    let content = s.content().clone();
    let mut profile = ai_build_profile(&content, PROFILE).unwrap();
    profile.tax = None;
    profile.splits.clear();
    profile.settle = Some(mysteries_rules_core::ai_build::SettleRules {
        radius: 6,
        min_land: 1,
        poor_min_land: 1,
    });

    let mut state = host.state().clone();
    for y in 0..16u16 {
        for x in 0..16u16 {
            let tile = mysteries_map::TileRef { plane: 0, x, y };
            if let Ok(idx) = state.map.index(tile) {
                let _ = state.map.write(mysteries_map::LayerKey::Terrain, idx, 1);
                let _ = state
                    .map
                    .write_fog(mysteries_map::FogLayer::Explored, 0, idx, 1);
            }
        }
    }
    let w0 = host.wizard_for(SeatId(0)).expect("seat 0 wizard");
    let unit_type_key = state.ruleset().unit_type_key.clone();
    let (unit_id, _) = mysteries_core::tx::transact(&mut state, |tx| {
        let id = tx.create_unit(mysteries_core::state::Unit {
            x: 6,
            y: 6,
            c: [(
                unit_type_key,
                mysteries_std::value::Value::Text(SETTLERS.into()),
            )]
            .into_iter()
            .collect(),
            owner: Some(w0),
            moves_left: 4,
        });
        Ok::<_, mysteries_core::Reject>(id)
    })
    .unwrap();

    let mut ruleset = state.ruleset().clone();
    ruleset.city_spacing = 3;
    ruleset.terrain_food_tenths.insert(1, 20);
    ruleset.move_costs.set("walking", 1, 2);

    let mut ai = CoreAi::new(profile);
    let setup = AiSetup {
        seat: SeatId(0),
        planes: state.map.planes.clone(),
        fog_slots: 1,
        seed: 1,
        snapshot: mysteries_session::view::project(&state, mysteries_session::view::ViewScope::All),
        ruleset,
        city: None,
        city_rules: Default::default(),
    };
    ai.init(&setup).unwrap();
    ai.begin_turn(1);

    let mut budget = Budget {
        deadline_ms: None,
        work_left: 500,
    };
    let mut found_cmd = None;
    while let Some(cmd) = ai.next_command(&mut budget) {
        if matches!(cmd, Command::UnitFoundCity { unit } if unit == unit_id.0) {
            found_cmd = Some(cmd);
            break;
        }
    }
    assert!(
        found_cmd.is_some(),
        "turn 1 should attempt to found at (6, 6)"
    );

    // Simulate SessionHost rejecting UnitFoundCity (e.g. TooCloseToCity from fog-hidden city):
    // no observe() patch arrives, and on turn 2 the settler is still at (6, 6).
    ai.begin_turn(2);
    let mut moved_away = false;
    while let Some(cmd) = ai.next_command(&mut budget) {
        if let Command::UnitMove { units, path } = cmd {
            if units.contains(&unit_id.0) {
                let dest = *path.last().unwrap();
                let dx = dest.x.abs_diff(6);
                let dy = dest.y.abs_diff(6);
                assert!(
                    dx.max(dy) >= 2,
                    "settler must move at least 2 tiles away from failed (6, 6), got {dest:?}"
                );
                moved_away = true;
                break;
            }
        }
    }
    assert!(
        moved_away,
        "expected settler to move away from failed site on turn 2"
    );
}
