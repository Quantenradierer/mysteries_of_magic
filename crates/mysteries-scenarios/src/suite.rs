//! The scenario registry. The coverage check reads `SCENARIOS`: a scenario that is not listed
//! here does not count.

use std::collections::BTreeMap;

use mysteries_combat::{Act, Cell};
use mysteries_core::battle::{COMBAT_STREAM, DEFENCE_KEY, FIGURES_KEY, HITS_KEY, MELEE_KEY};
use mysteries_core::debug::DebugOp;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{TableKey, OWNER};
use mysteries_core::units::{self, Order, WALKING};
use mysteries_core::{Command, EventKind, GameState};
use mysteries_map::path::CostTable;
use mysteries_map::{FogLayer, TileRef};
use mysteries_modhost::Record;
use mysteries_persist::GameSetup;
use mysteries_rules::{I18nKey, Rules};
use mysteries_rules_core::calendar::{date, Date};
use mysteries_rules_core::city::{
    content_source, define_city_stats, Bonus, CityConstants, CityFacts, FOOD_NET, GROWTH, MAX_SIZE,
};
use mysteries_rules_core::city_view::city_ctx;
use mysteries_rules_core::combat::{EXPERIENCE, SUMMONED};
use mysteries_rules_core::economy::{
    define_economy_stats, gold_ctx, gold_ctx_with_minerals, gold_total_ctx, mineral_gold,
    production_ctx, EconomyConstants, Mineral, TaxRate, DEFAULT_CITY_GOLD_CAP, GOLD_TAX,
    GOLD_TOTAL, PRODUCTION, WORKERS,
};
use mysteries_rules_core::rebels::{
    define_rebel_stat, rebels_count, rebels_ctx, RebelInputs, REBELS,
};
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, FORTRESS, POPULATION};
use mysteries_rules_core::spells::SpellCatalogue;
use mysteries_rules_core::wizard::{WizardCatalogue, WizardRefusal, WizardSpec};
use mysteries_session::view::{project, ViewScope};
use mysteries_session::HostMsg;
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{CityId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::{scenario, Scenario, ScenarioDef};

const SEED: u64 = 7;

/// The same inputs, in the same order, from the same seed, give the same hashes (NFR-03).
fn play(s: &mut Scenario) {
    for _turn in 0..2 {
        for seat in 0..2u8 {
            s.submit(
                seat,
                Command::Spawn {
                    x: 3 + u16::from(seat),
                    y: 4,
                },
            );
            s.submit(seat, Command::Spawn { x: 10, y: 12 });
            s.submit(seat, Command::Roll { sides: 6 });
            s.submit(seat, Command::Roll { sides: 20 });
            s.ready(seat);
        }
        s.end_of_turn();
    }
}

scenario!(
    NFR_03_TWO_PLAYS_ONE_SEED,
    "AT-NFR-03",
    covers = ["NFR-03"],
    |s| {
        s.with_test_content().hotseat(SEED, 2);
        let mut twin = Scenario::new("AT-NFR-03");
        twin.with_test_content().hotseat(SEED, 2);
        play(s);
        play(&mut twin);
        // 4 setup commands, 20 inputs, and each of the 2 turns' end of turn: its TurnEnd and its
        // 12 pipeline phases (noop, counter, gold, research, upkeep, outposts, cities, spellCasting,
        // xp, heal, caps, then turn start; design, T-030, T-034, T-066, T-068, T-074, T-074a,
        // T-154, T-186).
        assert_eq!(s.hashes().len(), 4 + 20 + 2 * (1 + 12));
        assert_eq!(s.hashes(), twin.hashes());
        s.expect_identical_replay();
    }
);

// Turn 1 is January 1400; 13 ended turns later it is February 1401 (AT-TRN-01).
scenario!(TRN_01_CALENDAR, "AT-TRN-01", covers = ["TRN-01"], |s| {
    s.with_test_content().hotseat(SEED, 1);
    let start_year = match &s
        .content()
        .get("test:ruleConstants/core")
        .expect("present")
        .record
    {
        Record::RuleConstants(r) => r.values["calendarStartYear"],
        other => panic!("not ruleConstants: {other:?}"),
    };
    assert_eq!(start_year, 1400);
    let turn = |s: &crate::Scenario| s.state().meta().turn;
    assert_eq!(
        date(turn(s), start_year),
        Some(Date {
            year: 1400,
            month: 0
        })
    );
    for _ in 0..13 {
        s.ready(0);
        s.end_of_turn();
    }
    assert_eq!(turn(s), 14);
    assert_eq!(
        date(turn(s), start_year),
        Some(Date {
            year: 1401,
            month: 1
        })
    );
});

// T-030c: a new game has one wizard and one capital per seat. Each capital is owned by a wizard
// and has the starting city spec and two starting units on its tile; the game replays from setup.
scenario!(
    SET_17_NEW_GAME_CAPITALS,
    "AT-SET-17",
    covers = ["SET-15", "WLD-27"],
    |s| {
        s.with_test_content().new_game(SEED, 2);
        let spec = s.capital_spec();
        s.expect_state("one wizard and one capital per seat", |g| {
            g.wizards.iter().count() == 2 && g.cities.iter().count() == 2
        });
        s.expect_state("each capital is owned by a different wizard", |g| {
            let owners: std::collections::BTreeSet<u32> = g
                .cities
                .iter()
                .filter_map(|(_, city)| match city.c.get(OWNER) {
                    Some(Value::Int(w)) => u32::try_from(*w).ok(),
                    _ => None,
                })
                .collect();
            owners.len() == 2 && owners.iter().all(|w| g.wizards.contains(&WizardId(*w)))
        });
        s.expect_state(
            "each capital has the fortress, population, buildings and two units",
            |g| {
                let buildings =
                    Value::List(spec.buildings.iter().cloned().map(Value::Text).collect());
                g.cities.iter().all(|(_, city)| {
                    let here = g
                        .units
                        .iter()
                        .filter(|(_, u)| u.x == city.x && u.y == city.y)
                        .count();
                    mysteries_core::cities::is_fortress(city, FORTRESS) == spec.fortress
                        && city.c.get(POPULATION) == Some(&Value::Int(i64::from(spec.population)))
                        && city.c.get(FARMERS) == Some(&Value::Int(i64::from(spec.farmers)))
                        && city.c.get(BUILDINGS) == Some(&buildings)
                        && here == spec.units.len()
                })
            },
        );
        s.expect_identical_replay();
    }
);

fn t(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

/// The unit a message's `Spawned` event names.
fn spawned(msg: &HostMsg) -> u32 {
    msg.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::Spawned { unit, .. } => Some(unit),
            _ => None,
        })
        .expect("a spawn event")
}

/// The interned terrain code of a test terrain.
fn code(s: &crate::Scenario, id: &str) -> u32 {
    s.content()
        .index_of(id)
        .expect("test terrain exists")
        .into()
}

fn tile_index(st: &GameState, x: u16, y: u16) -> u32 {
    st.map.index(t(x, y)).expect("on the test plane")
}

fn tile_of(st: &GameState, unit: u32) -> (u16, u16) {
    let u = st
        .units
        .get(&mysteries_std::ids::UnitId(unit))
        .expect("unit exists");
    (u.x, u.y)
}

// The map wraps east–west, so a unit at x = 59 steps east onto x = 0 (WLD-02).
scenario!(
    WLD_02_WRAP_EAST_WEST,
    "AT-WLD-02",
    covers = ["WLD-02"],
    |s| {
        s.with_test_content().hotseat(SEED, 1);
        let plain = code(s, "test:terrain/plain");
        s.set_terrain(0, 59, 0, plain);
        s.set_terrain(0, 0, 0, plain);
        let unit = spawned(&s.submit(0, Command::Spawn { x: 59, y: 0 }));
        s.submit(
            0,
            Command::UnitMove {
                units: vec![unit],
                path: vec![t(59, 0), t(0, 0)],
            },
        );
        s.expect_state("the unit wrapped to x = 0", |st| {
            tile_of(st, unit) == (0, 0)
        });
        // North of row 0 is off the map. The wire form has no negative rows, so the step goes to
        // row u16::MAX, which is off the map and refused before any points are checked.
        s.expect_refused(
            0,
            Command::UnitMove {
                units: vec![unit],
                path: vec![t(0, 0), t(0, u16::MAX)],
            },
        );
    }
);

// Explored squares keep the terrain last seen; squares never seen are black (WLD-04).
scenario!(WLD_04_FOG_OF_WAR, "AT-WLD-04", covers = ["WLD-04"], |s| {
    s.with_test_content().hotseat(SEED, 1);
    let forest = code(s, "test:terrain/forest");
    let plain = code(s, "test:terrain/plain");
    s.set_terrain(0, 8, 10, forest);
    s.set_terrain(0, 10, 10, plain);
    s.set_terrain(0, 11, 10, plain);
    let unit = spawned(&s.submit(0, Command::Spawn { x: 10, y: 10 }));
    s.expect_state("a square never seen is black", |st| {
        let i = tile_index(st, 40, 20);
        st.map.fog(FogLayer::Explored, 0, i) == Some(0) && st.map.seen_terrain(0, i).is_none()
    });
    // One plains step east takes (8, 10) out of sight.
    s.submit(
        0,
        Command::UnitMove {
            units: vec![unit],
            path: vec![t(10, 10), t(11, 10)],
        },
    );
    s.set_terrain(0, 8, 10, plain);
    s.expect_state(
        "an explored, unseen square shows the terrain last seen",
        |st| {
            let i = tile_index(st, 8, 10);
            st.map.fog(FogLayer::Visible, 0, i) == Some(0)
                && st.map.fog(FogLayer::Explored, 0, i) == Some(1)
                && st.map.seen_terrain(0, i) == Some(forest as u8)
        },
    );
});

// Plains cost 1 MP, forest 2 MP, mountains 3 MP; a forester pays 1 MP in forest (WLD-06). Costs
// are read in half points.
scenario!(
    WLD_06_MOVEMENT_COST,
    "AT-WLD-05",
    covers = ["WLD-06"],
    |s| {
        s.with_test_content().hotseat(SEED, 1);
        let plain = code(s, "test:terrain/plain");
        let forest = code(s, "test:terrain/forest");
        let mountain = code(s, "test:terrain/mountain");
        s.set_terrain(0, 20, 20, plain);
        s.set_terrain(0, 21, 20, forest);
        s.set_terrain(0, 22, 20, mountain);
        s.expect_state("walkers pay 1, 2 and 3 MP", |st| {
            units::move_cost(st, WALKING, t(20, 20)) == Some(2)
                && units::move_cost(st, WALKING, t(21, 20)) == Some(4)
                && units::move_cost(st, WALKING, t(22, 20)) == Some(6)
        });
        s.expect_state("a forester pays 1 MP in forest", |st| {
            units::move_cost(st, "forester", t(21, 20)) == Some(2)
        });
        // One unit has 1 MP (2 half points): it enters the forest (4 half points) in one step,
        // ending with 0 points, and then cannot step into the mountain on the same turn (T-946).
        let unit = spawned(&s.submit(0, Command::Spawn { x: 20, y: 20 }));
        s.submit(
            0,
            Command::UnitMove {
                units: vec![unit],
                path: vec![t(20, 20), t(21, 20)],
            },
        );
        s.expect_refused(
            0,
            Command::UnitMove {
                units: vec![unit],
                path: vec![t(21, 20), t(22, 20)],
            },
        );
    }
);

// Orders (AT-UNT-07 subset, TRN-02): a Go To walks one step a turn and ends at its goal; Done and
// Wait last one turn; Sentry stays and is skipped by the unit cycle. An illegal path is refused.
scenario!(
    UNT_07_UNIT_ORDERS,
    "AT-UNT-07",
    covers = ["UNT-07", "TRN-02"],
    |s| {
        s.with_test_content().hotseat(SEED, 1);
        let plain = code(s, "test:terrain/plain");
        for x in 20..=23 {
            s.set_terrain(0, x, 20, plain);
        }
        let walker = spawned(&s.submit(0, Command::Spawn { x: 20, y: 20 }));
        let sentry = spawned(&s.submit(0, Command::Spawn { x: 25, y: 20 }));
        let waiter = spawned(&s.submit(0, Command::Spawn { x: 26, y: 20 }));
        let idler = spawned(&s.submit(0, Command::Spawn { x: 27, y: 20 }));
        let order = |units: Vec<u32>, order: Order| Command::UnitOrder { units, order };
        s.expect_refused(
            0,
            order(
                vec![walker],
                Order::GoTo {
                    path: vec![t(20, 20), t(22, 20)],
                },
            ),
        );
        s.submit(
            0,
            order(
                vec![walker],
                Order::GoTo {
                    path: vec![t(20, 20), t(21, 20), t(22, 20), t(23, 20)],
                },
            ),
        );
        s.submit(0, order(vec![sentry], Order::Sentry));
        s.submit(0, order(vec![waiter], Order::Wait));
        s.submit(0, order(vec![idler], Order::Done));
        s.expect_state("a Go To moves nothing when it is given", |st| {
            tile_of(st, walker) == (20, 20)
        });
        s.ready(0).end_of_turn();
        s.expect_state("the Go To walked one step and goes on", |st| {
            tile_of(st, walker) == (21, 20) && units::standing_order(st, UnitId(walker)).is_some()
        });
        s.expect_state("Wait and Done last one turn; Sentry is kept", |st| {
            units::turn_order(st, UnitId(waiter)).is_none()
                && units::turn_order(st, UnitId(idler)).is_none()
                && units::standing_order(st, UnitId(sentry)) == Some(Order::Sentry)
        });
        s.ready(0).end_of_turn();
        s.ready(0).end_of_turn();
        s.expect_state("the Go To ends at its last tile and is gone", |st| {
            tile_of(st, walker) == (23, 20) && units::standing_order(st, UnitId(walker)).is_none()
        });
        s.expect_state("the unit cycle skips the sentry", |st| {
            let wizard = st
                .wizards
                .iter()
                .next()
                .map(|(id, _)| *id)
                .expect("a wizard");
            units::unit_cycle(st, wizard, Some(UnitId(walker))) == Some(UnitId(waiter))
        });
    }
);

/// The city stats on test content (T-032): the constants from `test:ruleConstants/core`, and one
/// growth bonus per record in `growth_ids` (a race or a building), labelled by its ID.
fn rule_constants(s: &Scenario) -> BTreeMap<String, i64> {
    match &s
        .content()
        .get("test:ruleConstants/core")
        .expect("test content has ruleConstants/core")
        .record
    {
        Record::RuleConstants(r) => r.values.clone(),
        other => panic!("not ruleConstants: {other:?}"),
    }
}

/// A content record's bonus value, labelled by its ID as a content source.
fn bind(s: &Scenario, rules: &mut Rules, id: &str, value: i64) -> Bonus {
    let content = s.content();
    let index = content.index_of(id).expect("bonus record is indexed");
    let content_id = content_source(u32::from(index));
    rules
        .define_label(content_id, I18nKey(id.into()))
        .expect("one label per content source");
    Bonus {
        content: content_id,
        value,
    }
}

/// The economy stats on test content (T-033): the constants from `test:ruleConstants/core`, the
/// race's production per worker (or the default rate), and the percentage bonuses of the buildings.
struct Economy {
    rules: Rules,
    c: EconomyConstants,
    worker: Bonus,
    production: Vec<Bonus>,
    gold: Vec<Bonus>,
}

fn economy_setup(s: &Scenario, race: &str, buildings: &[&str]) -> Economy {
    let values = rule_constants(s);
    let c = EconomyConstants::from_values(&values).expect("economy constants are in test content");
    let city = CityConstants::from_values(&values).expect("city constants are in test content");
    // The per-turn gold cap (ECO-01, T-825a): `cityGoldCap`, or the core limit when absent.
    let gold_cap = values
        .get("cityGoldCap")
        .copied()
        .unwrap_or(DEFAULT_CITY_GOLD_CAP);
    let mut rules = Rules::new();
    define_city_stats(&mut rules, &city).expect("city stats define once");
    define_economy_stats(&mut rules, gold_cap).expect("economy stats define once");
    define_rebel_stat(&mut rules, c.rebel_rounding).expect("rebel stat defines once");
    let content = s.content();
    let rate = match &content.get(race).expect("race is in test content").record {
        Record::Race(r) => r.production,
        other => panic!("{race} is not a race: {other:?}"),
    };
    let worker = match rate {
        Some(n) => bind(s, &mut rules, race, n),
        None => Bonus {
            content: WORKERS,
            value: c.worker_production,
        },
    };
    let (mut production, mut gold) = (Vec::new(), Vec::new());
    for id in buildings {
        let (pct, gold_pct) = match &content.get(id).expect("building is in test content").record {
            Record::Building(b) => (b.production_pct, b.gold_pct),
            other => panic!("{id} is not a building: {other:?}"),
        };
        if pct != 0 {
            production.push(bind(s, &mut rules, id, pct));
        }
        if gold_pct != 0 {
            gold.push(bind(s, &mut rules, id, gold_pct));
        }
    }
    Economy {
        rules,
        c,
        worker,
        production,
        gold,
    }
}

fn city_setup(s: &Scenario, growth_ids: &[&str]) -> (Rules, CityConstants, Vec<Bonus>) {
    let content = s.content();
    let values = rule_constants(s);
    let c = CityConstants::from_values(&values).expect("city constants are in test content");
    let mut rules = Rules::new();
    define_city_stats(&mut rules, &c).expect("city stats define once");
    let mut bonuses = Vec::new();
    for id in growth_ids {
        let entry = content.get(id).expect("growth record is in test content");
        let value = match &entry.record {
            Record::Race(r) => r.growth,
            Record::Building(b) => b.growth,
            other => panic!("{id} has no growth: {other:?}"),
        };
        let index = content.index_of(id).expect("growth record is indexed");
        let content_id = content_source(u32::from(index));
        rules
            .define_label(content_id, I18nKey((*id).into()))
            .expect("one label per content source");
        bonuses.push(Bonus {
            content: content_id,
            value,
        });
    }
    (rules, c, bonuses)
}

// Population 4, 2 farmers at 2 food, 2 normal units: 4 produced, 4 citizens and 2 units eat, net -2.
scenario!(ECO_05_CITY_FOOD, "AT-ECO-05", covers = ["ECO-05"], |s| {
    s.with_test_content();
    let (rules, c, _) = city_setup(s, &[]);
    let facts = CityFacts {
        population: 4,
        farmers: 2,
        normal_units: 2,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    let ctx = facts.ctx(&rules, &c, &[]);
    let net = rules.stat(FOOD_NET, &ctx);
    assert_eq!(
        net,
        Fx::from_int(-2),
        "AT-ECO-05: food net {net:?}, expected -2"
    );
    let trace = rules.explain(FOOD_NET, &ctx);
    assert!(
        trace
            .steps
            .iter()
            .any(|st| st.label.0 == "core:city.unit-food"),
        "AT-ECO-05: the units' food is not in the explanation"
    );
});

// Population 5, max 15, race +2, granary +2: ((15 - 5 + 1) / 2 + 2 + 2) * 10 = 90 (mechanic form:
// the test race carries the modifier the source names on Clansfolk).
scenario!(CTY_04_GROWTH, "AT-CTY-04", covers = ["CTY-04"], |s| {
    s.with_test_content();
    let (rules, c, bonuses) = city_setup(s, &["test:race/plainsfolk", "test:building/granary"]);
    let facts = CityFacts {
        population: 5,
        farmers: 0,
        normal_units: 0,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    let ctx = facts.ctx(&rules, &c, &bonuses);
    let growth = rules.stat(GROWTH, &ctx).to_int(Rounding::Trunc);
    assert_eq!(growth, 90, "AT-CTY-04: growth {growth}, expected 90");
    let trace = rules.explain(GROWTH, &ctx);
    assert!(
        trace
            .steps
            .iter()
            .any(|st| st.label.0 == "test:building/granary"),
        "AT-CTY-04: the granary is not in the explanation"
    );
});

/// The capital of seat 0 (T-067): its ID and tile.
fn capital(s: &Scenario) -> (u32, u16, u16) {
    let (id, row) = s.state().cities.iter().next().expect("the capital");
    (id.0, row.x, row.y)
}

/// The maximum size of a city from the core stats (CTY-03, T-067).
fn max_size(s: &Scenario, city: u32) -> i64 {
    let c = s.city_content();
    let ctx = city_ctx(s.state(), CityId(city), &c).expect("the city is there");
    c.rules.stat(MAX_SIZE, &ctx).to_int(Rounding::Trunc)
}

// The capital's catchment is 21 plain squares: 31.5 food, half of it 15 (CTY-03, from the map).
// Two mountains, which give no food, take 3 food off: 28.5, half of it 14 (rounded down).
scenario!(CTY_03_MAX_SIZE, "AT-CTY-03", covers = ["CTY-03"], |s| {
    s.with_test_content().new_debug_game(SEED, 1);
    let (city, x, y) = capital(s);
    s.plain_catchment(0, city);
    let max = max_size(s, city);
    assert_eq!(
        max, 15,
        "AT-CTY-03: max size {max} on plain squares, expected 15"
    );
    let mountain = code(s, "test:terrain/mountain");
    s.set_terrain(0, x + 1, y, mountain);
    s.set_terrain(0, x - 1, y, mountain);
    let max = max_size(s, city);
    assert_eq!(
        max, 14,
        "AT-CTY-03: max size {max} with two mountains, expected 14"
    );
});

// The capital has 4 citizens and 2 units on its tile, which eat 6 food: 3 farmers are the minimum
// (CTY-06). Dragging the farmers to 2 or to 1 is refused; 3 is accepted.
scenario!(
    CTY_06_FARMER_MINIMUM,
    "AT-CTY-06",
    covers = ["CTY-06"],
    |s| {
        s.with_test_content().new_debug_game(SEED, 1);
        let (city, x, y) = capital(s);
        let wizard = match s
            .state()
            .cities
            .get(&CityId(city))
            .and_then(|c| c.c.get(OWNER))
        {
            Some(Value::Int(w)) => u32::try_from(*w).expect("wizard id"),
            other => panic!("capital has no owner: {other:?}"),
        };
        let starting_units: Vec<u32> = s
            .state()
            .units
            .iter()
            .filter(|(_, u)| u.x == x && u.y == y)
            .map(|(id, _)| id.0)
            .collect();
        for unit in starting_units {
            s.debug(0, DebugOp::SetUnitOwner { unit, wizard });
        }
        s.expect_refused(0, Command::CitySetFarmers { city, farmers: 2 });
        s.expect_refused(0, Command::CitySetFarmers { city, farmers: 1 });
        s.submit(0, Command::CitySetFarmers { city, farmers: 3 });
        assert_eq!(
            s.state()
                .cities
                .get(&CityId(city))
                .and_then(|c| match c.c.get(FARMERS) {
                    Some(Value::Int(n)) => Some(*n),
                    _ => None,
                }),
            Some(3),
            "AT-CTY-06: three farmers are the minimum and are kept"
        );
    }
);

// Population 5: 3 workers at 3 (the hillfolk rate) and 2 farmers at 0.5 make 10; a sawmill adds
// 25%, so 12.5, which the stat rounds down to 12 (mechanic form of AT-CTY-09, CTY-10).
scenario!(CTY_10_PRODUCTION, "AT-CTY-09", covers = ["CTY-10"], |s| {
    s.with_test_content();
    let e = economy_setup(s, "test:race/hillfolk", &["test:building/sawmill"]);
    let facts = CityFacts {
        population: 5,
        farmers: 2,
        normal_units: 0,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    let ctx = production_ctx(&facts, &e.c, e.worker, &e.production);
    let production = e.rules.stat(PRODUCTION, &ctx).to_int(Rounding::Trunc);
    assert_eq!(
        production, 12,
        "AT-CTY-09: production {production}, expected 12"
    );
    let trace = e.rules.explain(PRODUCTION, &ctx);
    assert!(
        trace
            .steps
            .iter()
            .any(|st| st.label.0 == "test:building/sawmill"),
        "AT-CTY-09: the sawmill is not in the explanation"
    );
});

// Population 6, no rebels, tax 1 gold (the default rate), Marketplace +50%: 6 × 1 × 1.5 = 9 gold
// (mechanic form of AT-ECO-01; trade and specials come later).
scenario!(ECO_01_GOLD, "AT-ECO-01", covers = ["ECO-01"], |s| {
    s.with_test_content();
    let e = economy_setup(s, "test:race/plainsfolk", &["test:building/market"]);
    let facts = CityFacts {
        population: 6,
        farmers: 0,
        normal_units: 0,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    let rate = TaxRate::new(e.c.default_tax_half_gold).expect("default is a tax step");
    let tax_ctx = gold_ctx(&facts, rate, &e.gold);
    let tax = e.rules.stat(GOLD_TAX, &tax_ctx).to_int(Rounding::Trunc);
    assert_eq!(tax, 9, "AT-ECO-01: tax gold {tax}, expected 9");
    let total_ctx = gold_total_ctx(&e.rules, &tax_ctx, 0);
    let total = e.rules.stat(GOLD_TOTAL, &total_ctx).to_int(Rounding::Trunc);
    assert_eq!(total, 9, "AT-ECO-01: gold total {total}, expected 9");
});

// Each tax step of 0.5 gold from 0 to 3 gives the table's unrest of 200 citizens (mechanic form of
// AT-ECO-02, ECO-02): 0, 10, 20, 30, 45, 60 and 75 percent.
scenario!(ECO_02_TAX_UNREST, "AT-ECO-02", covers = ["ECO-02"], |s| {
    s.with_test_content();
    let e = economy_setup(s, "test:race/plainsfolk", &[]);
    let facts = CityFacts {
        population: 200,
        farmers: 0,
        normal_units: 0,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    let table = [0, 10, 20, 30, 45, 60, 75];
    assert_eq!(
        e.c.tax_steps(),
        (0..=6).collect(),
        "AT-ECO-02: the steps are the table's"
    );
    for (step, pct) in table.into_iter().enumerate() {
        let input = RebelInputs {
            rate: TaxRate::new(step as i64),
            ..RebelInputs::default()
        };
        let rebels = rebels_count(&e.rules, &rebels_ctx(&facts, &e.c, &input));
        assert_eq!(
            i64::from(rebels),
            pct * 2,
            "AT-ECO-02: step {step} gives {rebels} rebels of 200, expected {pct}%"
        );
    }
});

// Tax 1.5 gold (30%) under 20% racial tension is 50% of 10 citizens (mechanic form of AT-CTY-07,
// CTY-07). The racial share is given directly; the race table arrives with the race records.
scenario!(CTY_07_REBELS, "AT-CTY-07", covers = ["CTY-07"], |s| {
    s.with_test_content();
    let e = economy_setup(s, "test:race/plainsfolk", &[]);
    let facts = CityFacts {
        population: 10,
        farmers: 0,
        normal_units: 0,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    let input = RebelInputs {
        rate: TaxRate::new(3),
        racial_pct: 20,
        ..RebelInputs::default()
    };
    let rebels = rebels_count(&e.rules, &rebels_ctx(&facts, &e.c, &input));
    assert_eq!(rebels, 5, "AT-CTY-07: {rebels} rebels of 10, expected 50%");
});

// A shrine and two garrisoned units each remove one of the five rebels (mechanic form of
// AT-CTY-08, CTY-08). The explain shows both.
scenario!(CTY_08_RELIEF, "AT-CTY-08", covers = ["CTY-08"], |s| {
    s.with_test_content();
    let mut e = economy_setup(s, "test:race/plainsfolk", &[]);
    let shrine = bind(s, &mut e.rules, "test:building/shrine", 1);
    let facts = CityFacts {
        population: 10,
        farmers: 0,
        normal_units: 2,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    let input = RebelInputs {
        rate: TaxRate::new(3),
        racial_pct: 20,
        relief: vec![shrine],
        ..RebelInputs::default()
    };
    let ctx = rebels_ctx(&facts, &e.c, &input);
    let rebels = rebels_count(&e.rules, &ctx);
    assert_eq!(rebels, 3, "AT-CTY-08: {rebels} rebels, expected 5 - 1 - 1");
    let trace = e.rules.explain(REBELS, &ctx);
    for want in ["test:building/shrine", "core:city.garrison"] {
        assert!(
            trace.steps.iter().any(|st| st.label.0 == want),
            "AT-CTY-08: no step for {want}"
        );
    }
});

// AT-CMB-07 (T-037): 10,000 seeded melee rounds. Each round, six figures of 3 attack points
// strike a front figure with 2 defence points; hit and block rates must both be 30% ± 1%.
scenario!(
    CMB_07_MELEE_RATES,
    "AT-CMB-07",
    covers = ["CMB-07", "CMB-22"],
    |s| {
        let (mut attacks, mut hits, mut defences, mut blocks) = (0u64, 0u64, 0u64, 0u64);
        for round in 0..10_000u64 {
            let seed = mysteries_std::hash::stream_seed(SEED, "combat", round);
            let mut rng = mysteries_std::rng::Rng::from_seed(seed);
            for _ in 0..6 {
                let fig = mysteries_combat::figure_strike(3, 2, 30, 30, || rng.die(10));
                attacks += u64::from(fig.attacks);
                hits += u64::from(fig.hits);
                defences += u64::from(fig.defences);
                blocks += u64::from(fig.blocks);
            }
        }
        for (name, count, total) in [("hit", hits, attacks), ("block", blocks, defences)] {
            let permyriad = count * 10_000 / total;
            assert!(
                (2_900..=3_100).contains(&permyriad),
                "{}: {name} rate {permyriad} permyriad outside 30% ± 1% over {total} rolls",
                s.at(),
            );
        }
    }
);

// Gems in the catchment give 5 gold; a Miners' Guild makes it 7 (50% more, rounded down). Mechanic
// form: the mineral input stands in for the catchment's specials (T-067 reads them from the map).
scenario!(
    WLD_07_MINERAL_GOLD,
    "AT-WLD-07",
    covers = ["WLD-09", "WLD-10"],
    |s| {
        s.with_test_content();
        let e = economy_setup(s, "test:race/plainsfolk", &[]);
        let facts = CityFacts {
            population: 0,
            farmers: 0,
            normal_units: 0,
            catchment_half_food: 15,
            special_size: 0,
            rebels: 0,
        };
        let rate = TaxRate::new(e.c.default_tax_half_gold).expect("default is a tax step");
        let gems = [Mineral {
            gold: 5,
            shared: false,
        }];
        let plain = gold_ctx_with_minerals(&facts, rate, mineral_gold(&gems, 0), false, &[]);
        let gold = e.rules.stat(GOLD_TAX, &plain).to_int(Rounding::Trunc);
        assert_eq!(gold, 5, "AT-WLD-07: gems give {gold} gold, expected 5");
        let guild = gold_ctx_with_minerals(&facts, rate, mineral_gold(&gems, 50), false, &[]);
        let gold = e.rules.stat(GOLD_TAX, &guild).to_int(Rounding::Trunc);
        assert_eq!(
            gold, 7,
            "AT-WLD-07: gems with the guild give {gold} gold, expected 7"
        );
    }
);

/// AT-MP-10 (T-041): the finished online game the server saved (`fixtures/online-replay.myst`)
/// loads natively to the hash recorded beside it. The replay checks the stored hash after every
/// logged command, so a load that finishes has matched each one.
const ONLINE_SAVE: &[u8] = include_bytes!("../../../fixtures/online-replay.myst");
const ONLINE_JSON: &str = include_str!("../../../fixtures/online-replay.json");

scenario!(
    AT_MP_10_ONLINE_REPLAY,
    "AT-MP-10",
    covers = ["NFR-03"],
    |_s| {
        let golden: serde_json::Value =
            serde_json::from_str(ONLINE_JSON).expect("the sidecar parses");
        let host = mysteries_persist::load(ONLINE_SAVE)
            .unwrap_or_else(|e| panic!("AT-MP-10: the online save does not replay: {e:?}"));
        assert_eq!(
            host.state().hash().to_string(),
            golden["hash"],
            "AT-MP-10: final hash"
        );
        assert_eq!(
            host.log().len() as u64,
            golden["entries"].as_u64().expect("entries"),
            "AT-MP-10: logged commands"
        );
        assert_eq!(
            u64::from(host.state().meta().turn),
            golden["turn"].as_u64().expect("turn"),
            "AT-MP-10: turn"
        );
    }
);

// --- T-057: wizard creation rules (mechanic form on test content, design) -------------------

fn wizard_rules(s: &mut Scenario) -> WizardCatalogue {
    s.with_test_content();
    mysteries_persist::setup::wizard_catalogue(s.content()).expect("the test wizard rules load")
}

fn wizard(difficulty: &str, books: &[(&str, u32)], wizard_traits: &[&str], race: &str) -> WizardSpec {
    WizardSpec {
        name: "Aldric".into(),
        portrait: 0,
        difficulty: format!("test:difficulty/{difficulty}"),
        race: race.into(),
        books: books
            .iter()
            .map(|(realm, n)| (format!("test:realm/{realm}"), *n))
            .collect(),
        wizard_traits: wizard_traits.iter().map(|r| format!("test:wizardTrait/{r}")).collect(),
    }
}

/// Eleven picks: four alpha and two gamma books, ascendant, voyager and mender. Skill 22.
fn grand_magus_wizard() -> WizardSpec {
    wizard(
        "normal",
        &[("alpha", 4), ("gamma", 2)],
        &["ascendant", "voyager", "mender"],
        "test:race/plainsfolk",
    )
}

scenario!(
    SET_07_CUSTOM_DIFFICULTY,
    "AT-SET-07",
    covers = ["SET-06"],
    |s| {
        let rules = wizard_rules(s);
        let intro = wizard(
            "intro",
            &[("gamma", 4), ("delta", 4)],
            &["ward", "mender"],
            "test:race/plainsfolk",
        );
        assert!(
            matches!(rules.check(&intro), Err(WizardRefusal::CustomDifficulty(_))),
            "AT-SET-07: custom is unavailable on Intro"
        );
        let easy = WizardSpec {
            difficulty: "test:difficulty/easy".into(),
            ..intro
        };
        assert!(
            rules.check(&easy).is_ok(),
            "AT-SET-07: custom is available on Easy"
        );
    }
);

scenario!(
    SET_08_NAME_AND_PORTRAIT,
    "AT-SET-08",
    covers = ["SET-07"],
    |s| {
        let rules = wizard_rules(s);
        let mut w = grand_magus_wizard();
        w.name = "Ten chars!".into();
        assert!(rules.check(&w).is_ok(), "AT-SET-08: a ten-character name");
        w.name = "Eleven char".into();
        assert_eq!(
            rules.check(&w),
            Err(WizardRefusal::Name { len: 11, max: 10 }),
            "AT-SET-08: a longer name is refused"
        );
        w.name = "Aldric".into();
        w.portrait = 13;
        assert!(rules.check(&w).is_ok(), "AT-SET-08: portrait 13 of 14");
        w.portrait = 14;
        assert_eq!(
            rules.check(&w),
            Err(WizardRefusal::Portrait(14)),
            "AT-SET-08: 14 portraits"
        );
        // The same rules on the Core content (T-125h).
        #[cfg(not(target_arch = "wasm32"))]
        crate::core_wizards::name_and_portrait_on_core();
    }
);

scenario!(SET_09_PICK_BUDGET, "AT-SET-09", covers = ["SET-08"], |s| {
    let rules = wizard_rules(s);
    let mut w = grand_magus_wizard();
    let plan = rules.check(&w).expect("AT-SET-09: eleven picks are exact");
    assert_eq!(plan.picks, 11, "AT-SET-09: picks spent");
    w.wizard_traits.pop();
    assert_eq!(
        rules.check(&w),
        Err(WizardRefusal::Picks {
            used: 10,
            budget: 11
        }),
        "AT-SET-09: one pick left over is refused"
    );
    w.wizard_traits.push("test:wizardTrait/ward".into());
    assert_eq!(
        rules.check(&w),
        Err(WizardRefusal::Picks {
            used: 12,
            budget: 11
        }),
        "AT-SET-09: too many picks are refused"
    );
});

scenario!(
    SET_10_EXCLUSIVE_REALMS,
    "AT-SET-10",
    covers = ["SET-09"],
    |s| {
        let rules = wizard_rules(s);
        let both = wizard(
            "normal",
            &[("alpha", 1), ("beta", 5)],
            &["ward", "voyager"],
            "test:race/plainsfolk",
        );
        assert_eq!(
            rules.check(&both),
            Err(WizardRefusal::Exclusive(
                "test:realm/alpha".into(),
                "test:realm/beta".into()
            )),
            "AT-SET-10: a second exclusive realm is refused"
        );
    }
);

scenario!(
    SET_13_WIZARD_TRAIT_PREREQUISITE,
    "AT-SET-13",
    covers = ["SET-12"],
    |s| {
        let rules = wizard_rules(s);
        let three = wizard(
            "normal",
            &[("beta", 3), ("gamma", 4)],
            &["ward"],
            "test:race/plainsfolk",
        );
        assert_eq!(
            rules.wizard_trait_open(&three, "test:wizardTrait/dominion"),
            Ok(false),
            "AT-SET-13: greyed at 3 books"
        );
        let four = wizard(
            "normal",
            &[("beta", 4), ("gamma", 3)],
            &["ward"],
            "test:race/plainsfolk",
        );
        assert_eq!(
            rules.wizard_trait_open(&four, "test:wizardTrait/dominion"),
            Ok(true),
            "AT-SET-13: open at 4"
        );
        let mut held = three;
        held.wizard_traits.push("test:wizardTrait/dominion".into());
        assert_eq!(
            rules.check(&held),
            Err(WizardRefusal::Prerequisite("test:wizardTrait/dominion".into())),
            "AT-SET-13: a greyed wizard_trait cannot be taken"
        );
    }
);

scenario!(
    SET_14_STARTING_SKILL,
    "AT-SET-14",
    covers = ["SET-16"],
    |s| {
        let rules = wizard_rules(s);
        let plain = wizard(
            "normal",
            &[("gamma", 3), ("delta", 3)],
            &["ward", "voyager"],
            "test:race/plainsfolk",
        );
        assert_eq!(
            rules.check(&plain).expect("six books, eleven picks").skill,
            12,
            "AT-SET-14: without Grand Magus"
        );
        assert_eq!(
            rules
                .check(&grand_magus_wizard())
                .expect("with Grand Magus")
                .skill,
            22,
            "AT-SET-14: with Grand Magus"
        );
    }
);

scenario!(
    SET_15_RACE_AVAILABILITY,
    "AT-SET-15",
    covers = ["SET-13"],
    |s| {
        let rules = wizard_rules(s);
        let without = wizard(
            "normal",
            &[("gamma", 4), ("delta", 4)],
            &["ward", "mender"],
            "test:race/plainsfolk",
        );
        assert_eq!(
            rules.available_races(&without),
            vec![
                "test:race/hillfolk".to_string(),
                "test:race/plainsfolk".to_string()
            ],
            "AT-SET-15: only the always-open races without the wizard_trait"
        );
        let mut deep = without;
        deep.race = "test:race/deepfolk".into();
        assert_eq!(
            rules.check(&deep),
            Err(WizardRefusal::RaceUnavailable("test:race/deepfolk".into())),
            "AT-SET-15: a gated race is refused without its wizard_trait"
        );
        let with = wizard(
            "normal",
            &[("gamma", 3), ("delta", 3)],
            &["ward", "voyager"],
            "test:race/deepfolk",
        );
        assert_eq!(
            rules.available_races(&with).len(),
            3,
            "AT-SET-15: with the wizard_trait"
        );
        assert!(
            rules.check(&with).is_ok(),
            "AT-SET-15: gated race taken with its wizard_trait"
        );
    }
);

/// Plains (terrain code 0) cost one full point; hills (code 1) two. A stack has 60 half points in
/// battle, enough to walk a side of the 21 × 22 field (the battle tests' numbers).
const PLAIN: u8 = 0;
const HILLS: u8 = 1;

fn battle_ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, PLAIN, 2);
    costs.set(WALKING, HILLS, 4);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        max_heroes: 6,
        vision_radius: 2,
        move_points: 60,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        xp_per_kill: 2,
        ..Default::default()
    }
}

/// Starts a 2-seat game on the battle ruleset, with no test content.
fn battle_game(s: &mut Scenario) {
    s.with_ruleset(battle_ruleset()).hotseat(SEED, 2);
}

/// The battle id of the first `BattleStarted` in a reply.
fn battle_of(msg: &HostMsg) -> u32 {
    msg.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(battle),
            _ => None,
        })
        .expect("the move starts a battle")
}

/// Sets one unit component by debug, as the active seat.
fn set_component(s: &mut Scenario, seat: u8, unit: u32, key: &str, value: i64) {
    s.debug(
        seat,
        DebugOp::SetUnitComponent {
            unit,
            key: key.into(),
            value,
        },
    );
}

/// Sets a combat profile (figures, hit points, melee, defence) by debug.
fn set_profile(s: &mut Scenario, seat: u8, unit: u32, p: (i64, i64, i64, i64)) {
    for (key, value) in [
        (FIGURES_KEY, p.0),
        (HITS_KEY, p.1),
        (MELEE_KEY, p.2),
        (DEFENCE_KEY, p.3),
    ] {
        set_component(s, seat, unit, key, value);
    }
}

/// Turn 1: seat 0 spawns `a` at (3, 5) and seat 1 spawns `d` at (5, 5), then the turn ends. Turn
/// 2 starts with seat 0 active, so seat 0 can walk `a` into `d` (ids are returned).
fn two_stacks(s: &mut Scenario) -> (u32, u32) {
    let a = spawned(&s.submit(0, Command::Spawn { x: 3, y: 5 }));
    s.ready(0);
    let d = spawned(&s.submit(1, Command::Spawn { x: 5, y: 5 }));
    s.ready(1);
    s.end_of_turn();
    (a, d)
}

// Stack vs stack: moving into an enemy stack starts a battle (UNT-08). The other targets (city,
// node, lair) are not in the slice.
scenario!(
    UNT_08_STACK_VS_STACK,
    "AT-UNT-08",
    covers = ["UNT-08"],
    |s| {
        battle_game(s);
        let g = s;
        let (a, _d) = two_stacks(g);
        let msg = g.submit(
            0,
            Command::UnitMove {
                units: vec![a],
                path: vec![t(3, 5), t(4, 5), t(5, 5)],
            },
        );
        g.expect_event(&msg, "moving into the enemy stack starts a battle", |k| {
            matches!(k, EventKind::BattleStarted { .. })
        });
    }
);

// The battle runs on a 21 × 22 field whose terrain is the contested tile's; the slice has no
// walls, so the field is the terrain alone (CMB-01 without walls).
scenario!(CMB_01_BATTLEFIELD, "AT-CMB-01", covers = ["CMB-01"], |s| {
    battle_game(s);
    let g = s;
    let (a, _d) = two_stacks(g);
    g.set_terrain(0, 5, 5, u32::from(HILLS));
    let msg = g.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    );
    let battle = battle_of(&msg);
    g.expect_state("a 21 x 22 field of hills, with no walls", |st| {
        st.battles
            .get(&mysteries_std::ids::BattleId(battle))
            .is_some_and(|b| {
                b.field.width == 21
                    && b.field.height == 22
                    && b.field.terrain.iter().all(|c| *c == HILLS)
            })
    });
});

/// The duel of CMB-05 and CMB-18: a melee of 90 on the attacker's side and no defence, so one
/// strike kills. Returns the attacker, the defender and the battle id.
fn duel(g: &mut Scenario) -> (u32, u32, u32) {
    let a = spawned(&g.submit(0, Command::Spawn { x: 3, y: 5 }));
    set_profile(g, 0, a, (1, 1, 90, 0));
    g.ready(0);
    let d = spawned(&g.submit(1, Command::Spawn { x: 5, y: 5 }));
    set_profile(g, 1, d, (1, 1, 0, 0));
    g.ready(1);
    g.end_of_turn();
    let msg = g.submit(
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    );
    (a, d, battle_of(&msg))
}

/// Ends the defender's phase and walks the attacker up column 8 to (8, 1), next to the defender.
/// The path that walks unit `a` up or down its column to the cell just below defender `d` (the
/// deployment is design's, so the cells come from the battle).
fn walk_below(g: &Scenario, battle: u32, a: u32, d: u32) -> Vec<Cell> {
    let combatants = &g
        .state()
        .battles
        .get(&mysteries_std::ids::BattleId(battle))
        .expect("a battle")
        .combatants;
    let from = combatants[&mysteries_std::ids::UnitId(a)].at;
    let target = combatants[&mysteries_std::ids::UnitId(d)].at;
    let to = Cell {
        x: target.x,
        y: target.y + 1,
    };
    let mut path = vec![from];
    let mut here = from;
    while here.y != to.y {
        here.y = if here.y < to.y {
            here.y + 1
        } else {
            here.y - 1
        };
        path.push(here);
    }
    while here.x != to.x {
        here.x = if here.x < to.x {
            here.x + 1
        } else {
            here.x - 1
        };
        path.push(here);
    }
    path
}

fn close_in(g: &mut Scenario, battle: u32, d: u32, a: u32) {
    g.submit(
        1,
        Command::BattleAct {
            battle,
            act: Act::Done { unit: d },
        },
    );
    let path = walk_below(g, battle, a, d);
    g.submit(
        0,
        Command::BattleAct {
            battle,
            act: Act::Move { unit: a, path },
        },
    );
}

// A won battle lists its losses and the winner's XP; fame and gold are zero until T-072 and
// T-092 (CMB-05, slice form).
scenario!(
    CMB_05_BATTLE_RESULTS,
    "AT-CMB-05",
    covers = ["CMB-05"],
    |s| {
        battle_game(s);
        let g = s;
        let (a, d, battle) = duel(g);
        close_in(g, battle, d, a);
        let msg = g.submit(
            0,
            Command::BattleAct {
                battle,
                act: Act::Melee { unit: a, target: d },
            },
        );
        g.expect_event(
            &msg,
            "the battle ends with one defender lost and 2 XP",
            |k| {
                matches!(k, EventKind::BattleEnded { losses, experience, fame, gold, .. }
            if *losses == [1, 0] && *experience == vec![(a, 2)] && *fame == 0 && *gold == 0)
            },
        );
    }
);

// Three kills give each surviving normal unit 3 x 2 = 6 XP; a summon gains none (CMB-18). The
// killer walks column 9 and fights the defenders one phase at a time.
scenario!(
    CMB_18_THREE_KILLS_XP,
    "AT-CMB-18",
    covers = ["CMB-18"],
    |s| {
        battle_game(s);
        let g = s;
        let summon = spawned(&g.submit(0, Command::Spawn { x: 3, y: 5 }));
        set_component(g, 0, summon, SUMMONED, 1);
        set_profile(g, 0, summon, (1, 1, 0, 0));
        let killer = spawned(&g.submit(0, Command::Spawn { x: 3, y: 5 }));
        set_profile(g, 0, killer, (1, 1, 90, 0));
        let normal = spawned(&g.submit(0, Command::Spawn { x: 3, y: 5 }));
        set_profile(g, 0, normal, (1, 1, 0, 0));
        g.ready(0);
        let ds: Vec<u32> = (0..3)
            .map(|_| spawned(&g.submit(1, Command::Spawn { x: 5, y: 5 })))
            .collect();
        for d in &ds {
            set_profile(g, 1, *d, (1, 1, 0, 0));
        }
        g.ready(1);
        g.end_of_turn();
        let [d1, d2, d3] = [ds[0], ds[1], ds[2]];
        let group = vec![summon, killer, normal];
        let msg = g.submit(
            0,
            Command::UnitMove {
                units: group.clone(),
                path: vec![t(3, 5), t(4, 5), t(5, 5)],
            },
        );
        let battle = battle_of(&msg);
        let act = |g: &mut Scenario, seat: u8, a: Act| {
            g.submit(seat, Command::BattleAct { battle, act: a });
        };
        // Phase one: the defenders hand over; the killer walks up column 9 and kills d1.
        for d in [d1, d2, d3] {
            act(g, 1, Act::Done { unit: d });
        }
        let up = walk_below(g, battle, killer, d1);
        act(
            g,
            0,
            Act::Move {
                unit: killer,
                path: up,
            },
        );
        act(
            g,
            0,
            Act::Melee {
                unit: killer,
                target: d1,
            },
        );
        for u in &group {
            act(g, 0, Act::Done { unit: *u });
        }
        // Phase two: d2.
        for d in [d2, d3] {
            act(g, 1, Act::Done { unit: d });
        }
        act(
            g,
            0,
            Act::Melee {
                unit: killer,
                target: d2,
            },
        );
        for u in &group {
            act(g, 0, Act::Done { unit: *u });
        }
        // Phase three: d3's death ends the battle.
        act(g, 1, Act::Done { unit: d3 });
        let end = g.submit(
            0,
            Command::BattleAct {
                battle,
                act: Act::Melee {
                    unit: killer,
                    target: d3,
                },
            },
        );
        g.expect_event(
            &end,
            "three kills end the battle with three losses",
            |k| matches!(k, EventKind::BattleEnded { losses, .. } if *losses == [3, 0]),
        );
        g.expect_state(
            "each surviving normal unit has 6 XP and the summon has none",
            |st| {
                let xp = |u: u32| {
                    st.units
                        .get(&mysteries_std::ids::UnitId(u))
                        .and_then(|r| r.c.get(EXPERIENCE))
                        .cloned()
                };
                xp(killer) == Some(mysteries_std::value::Value::Int(6))
                    && xp(normal) == Some(mysteries_std::value::Value::Int(6))
                    && xp(summon).is_none()
            },
        );
    }
);

/// Number of unit rows a seat's view holds.
fn units_seen(g: &Scenario, seat: u8) -> usize {
    let view = project(
        g.state(),
        ViewScope::Seat(mysteries_std::ids::SeatId(seat.into())),
    );
    view.entities
        .keys()
        .filter(|(table, _)| *table == TableKey::Units)
        .count()
}

// An out-of-turn command is refused, and a unit seat 0 moves far from seat 1 never reaches seat
// 1's view (AT-MP-02, in-process host; the server's socket test is in mysteries-server).
scenario!(
    MP_02_OUT_OF_TURN_AND_VISION,
    "AT-MP-02",
    covers = ["NFR-01"],
    |s| {
        s.with_test_content().hotseat(SEED, 2);
        spawned(&s.submit(0, Command::Spawn { x: 3, y: 4 }));
        // Seat 0 is still active, so seat 1's command is out of turn.
        s.expect_refused(1, Command::Spawn { x: 40, y: 20 });
        s.ready(0);
        // Seat 1's own unit, far from seat 0's.
        s.submit(1, Command::Spawn { x: 40, y: 20 });
        assert_eq!(
            units_seen(s, 1),
            1,
            "AT-MP-02: seat 1 sees only its own unit"
        );
    }
);

// Five turns, both seats spawning far apart: seat 1 never sees a unit of seat 0 (AT-MP-03,
// in-process host).
scenario!(
    MP_03_FIVE_TURNS_NO_LEAK,
    "AT-MP-03",
    covers = ["NFR-01"],
    |s| {
        s.with_test_content().hotseat(SEED, 2);
        for turn in 0..5 {
            s.submit(0, Command::Spawn { x: 3, y: 4 });
            s.ready(0);
            s.submit(1, Command::Spawn { x: 40, y: 20 });
            s.ready(1);
            s.end_of_turn();
            // Seat 1 has one more unit each turn, and none of seat 0's.
            assert_eq!(
                units_seen(s, 1),
                turn + 1,
                "AT-MP-03: seat 1 holds only its own units"
            );
        }
    }
);

// Save mid-turn, load, and continue: the loaded game has the same hash and log, and the rest
// of the game replays from the start (AT-SYS-01 slice form; slots come in T-054).
const SAVE_SETUP: GameSetup = GameSetup {
    seed: SEED,
    width: 60,
    height: 40,
    debug: true,
    new_game: None,
    online: false,
    turn: mysteries_persist::TurnMode::Sequential,
    map_demo: false,
    script_mods: Vec::new(),
};

scenario!(SYS_01_SAVE_LOAD, "AT-SYS-01", covers = ["SYS-01"], |s| {
    s.setup_game(&SAVE_SETUP, 2);
    s.submit(0, Command::Spawn { x: 3, y: 4 });
    s.ready(0);
    s.submit(1, Command::Spawn { x: 10, y: 12 });
    s.ready(1);
    s.end_of_turn();
    // Turn 2, mid-turn: seat 0 has spawned and rolled but not ended its turn.
    s.submit(0, Command::Spawn { x: 3, y: 4 });
    s.submit(0, Command::Roll { sides: 20 });
    let bytes = s.save_and_reload(&SAVE_SETUP);
    assert!(bytes > 0, "AT-SYS-01: the save has bytes");
    s.submit(0, Command::Roll { sides: 6 });
    s.ready(0);
    s.submit(1, Command::Roll { sides: 6 });
    s.ready(1);
    s.end_of_turn();
    s.expect_identical_replay();
});

/// AT-NFR-02 (T-047a): the spearman's melee is read from the data, so a patch that changes it to
/// 2 changes the battle with no Rust change. The patch is a data mod after the test content.
const SPEARMAN_MELEE_2: &str = r#"[{"target":"test:unit/spearman","patch":[{"op":"replace","path":"/combat/melee","value":2}]}]"#;

/// Expected hits of a strike with `melee` attacks on a battle stream seeded by `seed`: one to-hit
/// roll per attack at the base chance, drawn as `roll_strike` draws them (CMB-07).
fn strike_hits(melee: u8, seed: u64) -> u32 {
    let mut rng = mysteries_std::rng::Rng::from_seed(u128::from(seed));
    mysteries_combat::figure_strike(melee, 0, 30, 30, || rng.die(10)).hits
}

/// Walks the attacker one step at a time until it is next to the defender, and leaves the attacker's
/// side to act. A battle starts with the defender's side active. Each round the defender ends its
/// phase if it is active, and the attacker moves one step and ends its phase. The test content's
/// movement is short, so this takes several rounds.
fn walk_next_to(g: &mut Scenario, battle: u32, a: u32, d: u32) {
    let bid = mysteries_std::ids::BattleId(battle);
    let active = |g: &Scenario| {
        g.state()
            .battles
            .get(&bid)
            .expect("the battle is open")
            .active
    };
    let at = |g: &Scenario, unit: u32| {
        g.state()
            .battles
            .get(&bid)
            .and_then(|b| b.combatants.get(&mysteries_std::ids::UnitId(unit)))
            .map(|c| c.at)
            .expect("both stacks are in the battle")
    };
    for _ in 0..200 {
        if active(g) == 0 {
            g.submit(
                1,
                Command::BattleAct {
                    battle,
                    act: Act::Done { unit: d },
                },
            );
        }
        let (me, them) = (at(g, a), at(g, d));
        if mysteries_combat::adjacent(me, them) {
            return;
        }
        let step = Cell {
            x: match me.x.cmp(&them.x) {
                std::cmp::Ordering::Less => me.x + 1,
                std::cmp::Ordering::Greater => me.x - 1,
                std::cmp::Ordering::Equal => me.x,
            },
            y: if me.x == them.x {
                match me.y.cmp(&them.y) {
                    std::cmp::Ordering::Less => me.y + 1,
                    _ => me.y - 1,
                }
            } else {
                me.y
            },
        };
        g.submit(
            0,
            Command::BattleAct {
                battle,
                act: Act::Move {
                    unit: a,
                    path: vec![me, step],
                },
            },
        );
        g.submit(
            0,
            Command::BattleAct {
                battle,
                act: Act::Done { unit: a },
            },
        );
    }
    panic!("AT-NFR-02: the stacks never came next to each other");
}

// AT-NFR-02 (T-047a): a spearman whose melee the data sets to 2 (`SPEARMAN_MELEE_2`) strikes with
// two attacks on the battle stream. The seed is chosen so the first attack misses and the second
// hits: a melee of 1 would leave the defender standing, so the kill shows the data reached the
// battle. The unit's type is set by debug (the spawn path from records comes with T-073).
scenario!(
    NFR_02_DATA_REACHES_BATTLE,
    "AT-NFR-02",
    covers = ["NFR-02"],
    |s| {
        s.with_test_content_patch(SPEARMAN_MELEE_2);
        s.hotseat(SEED, 2);
        // Spearmen cost 1 gold a turn (T-066): with no gold the upkeep phase would disband the
        // newest one, so each seat's wizard starts with enough to pay for it.
        let wizards: Vec<u32> = s.state().wizards.iter().map(|(id, _)| id.0).collect();
        for wizard in wizards {
            s.give_gold(0, wizard, 100);
        }
        let plain = code(s, "test:terrain/plain");
        s.set_terrain(0, 4, 5, plain);
        s.set_terrain(0, 5, 5, plain);
        let a = spawned(&s.submit(0, Command::Spawn { x: 4, y: 5 }));
        s.debug(
            0,
            DebugOp::SetUnitType {
                unit: a,
                record: "test:unit/spearman".into(),
            },
        );
        s.ready(0);
        let d = spawned(&s.submit(1, Command::Spawn { x: 5, y: 5 }));
        set_profile(s, 1, d, (1, 1, 0, 0));
        s.ready(1);
        s.end_of_turn();
        // Test content gives two half points a turn, so the spearman takes one step onto the defender.
        let msg = s.submit(
            0,
            Command::UnitMove {
                units: vec![a],
                path: vec![t(4, 5), t(5, 5)],
            },
        );
        let battle = battle_of(&msg);
        walk_next_to(s, battle, a, d);
        let seed = (1u64..)
            .find(|&seed| strike_hits(1, seed) == 0 && strike_hits(2, seed) > 0)
            .expect("a seed where only the second attack hits");
        s.set_rng_stream(0, COMBAT_STREAM, u64::from(battle), seed);
        s.expect_state(
            "the battle gives the spearman melee 2, from the data",
            |st| {
                st.battles
                    .get(&mysteries_std::ids::BattleId(battle))
                    .and_then(|b| b.combatants.get(&mysteries_std::ids::UnitId(a)))
                    .is_some_and(|c| c.melee == 2)
            },
        );
        let msg = s.submit(
            0,
            Command::BattleAct {
                battle,
                act: Act::Melee { unit: a, target: d },
            },
        );
        s.expect_event(
            &msg,
            "the melee of 2 kills the defender",
            |k| matches!(k, EventKind::BattleEnded { losses, .. } if *losses == [1, 0]),
        );
    }
);

/// The vertical-slice gate ATs that have a scenario (architecture §16).
pub const GATE_ATS: &[&str] = &[
    "AT-NFR-02",
    "AT-WLD-02",
    "AT-WLD-04",
    "AT-WLD-05",
    "AT-SET-17",
    "AT-TRN-01",
    "AT-ECO-01",
    "AT-ECO-05",
    "AT-CTY-04",
    "AT-CTY-09",
    "AT-UNT-07",
    "AT-UNT-08",
    "AT-CMB-01",
    "AT-CMB-05",
    "AT-CMB-07",
    "AT-CMB-18",
    "AT-SYS-01",
    "AT-NFR-03",
    "AT-MP-02",
    "AT-MP-03",
    "AT-MP-10",
];

/// Runs the scenario for one AT ID. Panics when there is none or a check fails.
pub fn execute_at(at: &str) {
    let def = SCENARIOS
        .iter()
        .find(|d| d.at == at)
        .unwrap_or_else(|| panic!("no scenario for {at}"));
    def.execute();
}

// --- T-080: spell ranks, learnable pools and starting picks (mechanic form, design) ----------

fn spell_rules(s: &mut Scenario) -> SpellCatalogue {
    s.with_test_content();
    mysteries_persist::setup::spell_catalogue(s.content()).expect("the test spell rules load")
}

fn realm_books(realm: &str, n: u32) -> BTreeMap<String, u32> {
    BTreeMap::from([(format!("test:realm/{realm}"), n)])
}

/// The pool's spells of each rarity, read from the rarity segment of the test spell IDs
/// (`test:spell/alpha-uncommon-1` gives `uncommon`).
fn pool_counts(pool: &[String]) -> [usize; 4] {
    let mut counts = [0; 4];
    for id in pool {
        let rarity = id.rsplit('-').nth(1).unwrap_or_default();
        let slot = match rarity {
            "common" => 0,
            "uncommon" => 1,
            "rare" => 2,
            "veryrare" => 3,
            other => panic!("unknown test rarity in {id}: {other}"),
        };
        counts[slot] += 1;
    }
    counts
}

scenario!(
    MAG_02_BOOKS_SET_RANKS,
    "AT-MAG-02",
    covers = ["MAG-02", "SET-10"],
    |s| {
        let rules = spell_rules(s);
        let books = realm_books("alpha", 2);
        let picks = vec!["test:spell/alpha-common-1".to_string()];
        let pool = rules
            .learnable_pool(&books, &picks, SEED)
            .expect("two books draw a pool");
        assert_eq!(
            pool_counts(&pool),
            [2, 1, 1, 0],
            "AT-MAG-02: two books give 2 common, 1 uncommon, 1 rare (test row)"
        );
        let again = rules
            .learnable_pool(&books, &picks, SEED)
            .expect("the same seed draws again");
        assert_eq!(pool, again, "AT-MAG-02: the same seed gives the same pool");
    }
);

scenario!(
    MAG_11_COMBAT_DISTANCE_AND_LEY_WEAVER,
    "AT-MAG-11",
    covers = ["MAG-11"],
    |_s| {
        use mysteries_rules_core::casting::{
            cast_ctx, core_distance_table, define_cast_stats, distance_base, distance_cap,
            reductions, spell_cost, CastConstants, CAST_COST,
        };
        let mut rules = mysteries_rules::Rules::new();
        define_cast_stats(&mut rules).expect("casting stats define once");
        let constants = CastConstants {
            book_from: 8,
            book_percent: 10,
            reduction_cap: None,
        };
        let table = core_distance_table();
        // Fire Bolt, 10 mana, battle 8 tiles from the fortress: 15 (×3/2).
        let plain = cast_ctx(
            &rules,
            spell_cost(10),
            reductions(&constants, 0, &[]),
            Some(vec![distance_base(&table, 8, false)]),
        );
        let value = rules.stat(CAST_COST, &plain).to_int(Rounding::Trunc);
        assert_eq!(value, 15, "AT-MAG-11: 8 tiles out costs 15");
        // With Ley-Weaver's cap at ×1: 10. The explain trace shows the factor step.
        let ley_weaver = cast_ctx(
            &rules,
            spell_cost(10),
            reductions(&constants, 0, &[]),
            Some(vec![
                distance_base(&table, 8, false),
                distance_cap(mysteries_rules::ContentId(200), 100),
            ]),
        );
        let capped = rules.stat(CAST_COST, &ley_weaver).to_int(Rounding::Trunc);
        assert_eq!(capped, 10, "AT-MAG-11: with Ley-Weaver the cost is 10");
        let trace = rules.explain(CAST_COST, &plain);
        assert!(
            trace
                .steps
                .iter()
                .any(|step| step.label.0.contains("distance-factor")),
            "AT-MAG-11: the trace shows the distance factor"
        );
    }
);

scenario!(
    MAG_12_BOOK_REDUCTION,
    "AT-MAG-12",
    covers = ["MAG-12"],
    |_s| {
        use mysteries_rules_core::casting::{
            cast_ctx, define_cast_stats, reductions, spell_cost, CastConstants, CAST_COST,
        };
        let mut rules = mysteries_rules::Rules::new();
        define_cast_stats(&mut rules).expect("casting stats define once");
        let constants = CastConstants {
            book_from: 8,
            book_percent: 10,
            reduction_cap: None,
        };
        // Holy Armor-style cost of 30 with 8 books in the realm: 10% off, so 27.
        let ctx = cast_ctx(&rules, spell_cost(30), reductions(&constants, 8, &[]), None);
        let value = rules.stat(CAST_COST, &ctx).to_int(Rounding::Trunc);
        assert_eq!(value, 27, "AT-MAG-12: 8 books make the spell 10% cheaper");
    }
);

scenario!(
    MAG_07_RESEARCH_COST_AND_POINTS_EXPLAIN,
    "AT-MAG-07",
    covers = ["MAG-07"],
    |_s| {
        use mysteries_rules_core::research::{
            define_research_stats, research_cost_ctx, research_points_ctx, ResearchBonus,
            BOOKS_LABEL, RESEARCH_BOOKS, RESEARCH_COST, RESEARCH_LOREMASTER, RESEARCH_POINTS,
            LOREMASTER_WIZARD_TRAIT,
        };
        let mut rules = mysteries_rules::Rules::new();
        define_research_stats(&mut rules).expect("research stats define once");
        // A 20-point spell: the cost is the record's, whatever the bonuses.
        let cost_ctx = research_cost_ctx(20);
        let cost = rules.stat(RESEARCH_COST, &cost_ctx).to_int(Rounding::Trunc);
        assert_eq!(cost, 20, "AT-MAG-07: the research cost is not reduced");
        // 40 points with Loremaster (+25%) and 9 books in the realm (+20%): 58, research faster.
        let bonuses = [
            ResearchBonus {
                content: RESEARCH_LOREMASTER,
                label: LOREMASTER_WIZARD_TRAIT.into(),
                pct: 25,
            },
            ResearchBonus {
                content: RESEARCH_BOOKS,
                label: BOOKS_LABEL.into(),
                pct: 20,
            },
        ];
        let ctx = research_points_ctx(&bonuses, 40);
        let points = rules.stat(RESEARCH_POINTS, &ctx).to_int(Rounding::Trunc);
        assert_eq!(points, 58, "AT-MAG-07: the bonuses add to the points");
        // The explain trace lists each bonus of the group as its own step.
        let trace = rules.explain(RESEARCH_POINTS, &ctx);
        for pct in [25_000, 20_000] {
            assert!(
                trace
                    .steps
                    .iter()
                    .any(|st| st.op == mysteries_rules::Op::Pct && st.operand == pct),
                "AT-MAG-07: the explain shows the bonus total"
            );
        }
    }
);

scenario!(
    SET_11_ONE_BOOK_AND_TOP_ROW,
    "AT-SET-11",
    covers = ["SET-10", "MAG-02"],
    |s| {
        let rules = spell_rules(s);
        let one = rules
            .learnable_pool(&realm_books("alpha", 1), &[], SEED)
            .expect("one book draws");
        assert_eq!(
            pool_counts(&one),
            [1, 1, 0, 0],
            "AT-SET-11: one book gives its row"
        );
        let picks: Vec<String> = (1..=3)
            .map(|i| format!("test:spell/alpha-common-{i}"))
            .collect();
        let top = rules
            .learnable_pool(&realm_books("alpha", 4), &picks, SEED)
            .expect("the top row draws");
        assert_eq!(
            pool_counts(&top),
            [4, 2, 2, 2],
            "AT-SET-11: the top row gives every spell of the realm"
        );
    }
);

scenario!(
    SET_12_STARTING_COMMONS,
    "AT-SET-12",
    covers = ["SET-11"],
    |s| {
        let rules = spell_rules(s);
        let four = realm_books("alpha", 4);
        let commons: Vec<String> = (1..=3)
            .map(|i| format!("test:spell/alpha-common-{i}"))
            .collect();
        assert_eq!(
            rules.check_starting(&four, &commons),
            Ok(()),
            "AT-SET-12: four books take three common picks"
        );
        let mut extra = commons.clone();
        extra.push("test:spell/alpha-uncommon-1".to_string());
        assert!(
            rules.check_starting(&four, &extra).is_err(),
            "AT-SET-12: no uncommon pick with four books"
        );
        assert!(
            rules.check_starting(&four, &commons[..2]).is_err(),
            "AT-SET-12: two common picks is short"
        );
    }
);

pub const SCENARIOS: &[ScenarioDef] = &[
    CMB_07_MELEE_RATES,
    CTY_03_MAX_SIZE,
    CTY_06_FARMER_MINIMUM,
    NFR_03_TWO_PLAYS_ONE_SEED,
    TRN_01_CALENDAR,
    SET_17_NEW_GAME_CAPITALS,
    WLD_02_WRAP_EAST_WEST,
    WLD_04_FOG_OF_WAR,
    WLD_06_MOVEMENT_COST,
    UNT_07_UNIT_ORDERS,
    ECO_05_CITY_FOOD,
    CTY_04_GROWTH,
    CTY_10_PRODUCTION,
    ECO_01_GOLD,
    ECO_02_TAX_UNREST,
    CTY_07_REBELS,
    CTY_08_RELIEF,
    WLD_07_MINERAL_GOLD,
    AT_MP_10_ONLINE_REPLAY,
    SET_07_CUSTOM_DIFFICULTY,
    SET_08_NAME_AND_PORTRAIT,
    SET_09_PICK_BUDGET,
    SET_10_EXCLUSIVE_REALMS,
    SET_13_WIZARD_TRAIT_PREREQUISITE,
    SET_14_STARTING_SKILL,
    SET_15_RACE_AVAILABILITY,
    UNT_08_STACK_VS_STACK,
    CMB_01_BATTLEFIELD,
    CMB_05_BATTLE_RESULTS,
    CMB_18_THREE_KILLS_XP,
    MP_02_OUT_OF_TURN_AND_VISION,
    MP_03_FIVE_TURNS_NO_LEAK,
    SYS_01_SAVE_LOAD,
    NFR_02_DATA_REACHES_BATTLE,
    MAG_02_BOOKS_SET_RANKS,
    MAG_11_COMBAT_DISTANCE_AND_LEY_WEAVER,
    MAG_12_BOOK_REDUCTION,
    MAG_07_RESEARCH_COST_AND_POINTS_EXPLAIN,
    SET_11_ONE_BOOK_AND_TOP_ROW,
    SET_12_STARTING_COMMONS,
];
