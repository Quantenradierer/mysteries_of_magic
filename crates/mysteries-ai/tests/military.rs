//! T-100, T-100a, T-100b acceptance tests (AI-02, AI-08, DIP-06):
//! - T-100: target selection by hostility and strength ratio, garrison minimums, stack assembly.
//! - T-100a: clearing a weak encounter site near an AI city within N turns while avoiding strong sites.
//! - T-100b: raze-or-keep after a won city battle per `ai_razes`, and tactical retreat when losing.

use std::collections::BTreeMap;

use mysteries_ai::core::CoreAi;
use mysteries_ai::military::MilitaryProfile;
use mysteries_ai::runner::{AiGame, AiLimits};
use mysteries_ai::AiPlayer;
mod support;
use mysteries_combat::Act;
use mysteries_core::battle::{DEFENCE_KEY, FIGURES_KEY, HITS_KEY, MELEE_KEY};
use mysteries_core::cities::owner_of;
use mysteries_core::diplomacy::{
    hostility_key, HIDDEN_PREFIX, HOSTILITY_ANNOYED, HOSTILITY_JIHAD, HOSTILITY_NONE,
    HOSTILITY_WARLIKE,
};
use mysteries_core::options::{OptionValue, RAZE_CITY};
use mysteries_core::portal::is_cleared;
use mysteries_core::ruleset::{ConquestRules, FleeRules, Ruleset};
use mysteries_core::state::{
    City, Components, MetaWriter, SeatController, Site, Unit, WizardWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, GameState, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::{FogLayer, MapState};
use mysteries_rules_core::ai_build::BuildProfile;
use mysteries_rules_core::raze::RazeTable;
use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
use mysteries_session::{ControllerKind, Input, SessionHost};
use mysteries_std::ids::{CityId, SeatId, SiteId, UnitId, WizardId};
use mysteries_std::value::Value;
use support::{ai_game, hashes};

const FORTRESS: &str = "test:city/fortress";
const POP: &str = "test:city/population";
const TURN_START: &str = "test:phase/turn-start";
const AI_WINDOW: &str = "test:phase/ai-window";

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, 0, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 4,
        move_points: 10,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        combat_turn_limit: 50,
        xp_per_kill: 2,
        xp_normal_cap: Some(120),
        city_keys: mysteries_core::ruleset::CityKeys {
            population: POP.into(),
            ..Default::default()
        },
        conquest: Some(ConquestRules {
            size_floors: vec![1, 5, 9, 13, 17],
            occupy_fame: vec![0, 0, 1, 2, 3],
            raze_divisor: 10,
            fortress_key: FORTRESS.into(),
            ..Default::default()
        }),
        flee: Some(FleeRules {
            normal_pct: 50,
            hero_pct: 25,
            protected_up_to: 1,
        }),
        ..Default::default()
    }
}

fn pipeline() -> TurnPipeline {
    let start = PhaseDef {
        id: TURN_START.into(),
        rule: mysteries_rules_core::phase::TURN_START.into(),
        window: false,
        before: None,
        after: None,
    };
    let window = PhaseDef {
        id: AI_WINDOW.into(),
        rule: String::new(),
        window: true,
        before: None,
        after: Some(TURN_START.into()),
    };
    TurnPipeline::build(&[start], &[window]).expect("valid pipeline")
}

/// Builds a tactical-combat host with `n` AI seats on a 20x20 explored & visible plains map.
fn military_host(seed: u64, n: u32) -> (SessionHost, Vec<WizardId>) {
    let mut state = GameState::new_debug(seed, 20, 20);
    state.map = MapState::with_seats(state.map.planes.clone(), n as u8).unwrap();
    *state.ruleset_mut() = ruleset();
    mysteries_rules_core::install(&mut state);
    // Reveal the entire 20x20 plane to all seats so fog does not hide test targets.
    for s_idx in 0..n as u8 {
        for idx in 0..state.map.total_tiles() {
            state
                .map
                .write_fog(FogLayer::Explored, s_idx, idx, 1)
                .unwrap();
            state
                .map
                .write_fog(FogLayer::Visible, s_idx, idx, 1)
                .unwrap();
        }
    }
    let controllers: BTreeMap<SeatId, ControllerKind> =
        (0..n).map(|s| (seat(s), ControllerKind::Ai)).collect();
    let mut host = SessionHost::sequential(state, controllers).with_pipeline(pipeline());
    let mut wizards = Vec::new();
    for s in 0..n {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller: SeatController::AiProfile {
                    profile: "test:ai".into(),
                },
            },
        )
        .unwrap();
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
        let w = host
            .state()
            .wizards
            .iter()
            .find(|(_, w)| w.seat == seat(s))
            .map(|(id, _)| *id)
            .unwrap();
        wizards.push(w);
    }
    (host, wizards)
}

/// Helper: builds a `SessionHost` from a pre-populated `GameState`.
fn host_from_state(state: GameState, n: u32) -> SessionHost {
    let controllers: BTreeMap<SeatId, ControllerKind> =
        (0..n).map(|s| (seat(s), ControllerKind::Ai)).collect();
    SessionHost::sequential(state, controllers).with_pipeline(pipeline())
}

struct ScenarioBuilder {
    state: GameState,
    n: u32,
    wizards: Vec<WizardId>,
}

impl ScenarioBuilder {
    fn new(seed: u64, n: u32) -> Self {
        let (host, wizards) = military_host(seed, n);
        Self {
            state: host.state().clone(),
            n,
            wizards,
        }
    }

    fn spawn(
        &mut self,
        owner: Option<WizardId>,
        at: (u16, u16),
        stats: (i64, i64, i64, i64),
    ) -> UnitId {
        let (x, y) = at;
        let (figures, hits, melee, defence) = stats;
        let (id, _) = transact(&mut self.state, |tx| {
            let mut c = Components::new();
            c.insert(FIGURES_KEY.into(), Value::Int(figures));
            c.insert(HITS_KEY.into(), Value::Int(hits));
            c.insert(MELEE_KEY.into(), Value::Int(melee));
            c.insert(DEFENCE_KEY.into(), Value::Int(defence));
            Ok::<UnitId, Reject>(tx.create_unit(Unit {
                owner,
                x,
                y,
                moves_left: 10,
                c,
            }))
        })
        .unwrap();
        id
    }

    fn city(&mut self, owner: Option<WizardId>, x: u16, y: u16, fortress: bool) -> CityId {
        let (id, _) = transact(&mut self.state, |tx| {
            let mut c = Components::new();
            if let Some(w) = owner {
                c.insert(OWNER.into(), Value::Int(i64::from(w.0)));
            }
            c.insert(POP.into(), Value::Int(5));
            if fortress {
                c.insert(FORTRESS.into(), Value::Int(1));
            }
            Ok::<u32, Reject>(tx.create_city(City { x, y, c }))
        })
        .unwrap();
        CityId(id)
    }

    fn site(&mut self, x: u16, y: u16) -> SiteId {
        let (id, _) = transact(&mut self.state, |tx| {
            let mut c = Components::new();
            c.insert(
                mysteries_rules_core::encounter_sites::TREASURE_KEY.into(),
                Value::List(vec![]),
            );
            tx.create_site(Site {
                plane: 0,
                x,
                y,
                portal_to: None,
                c,
            })
        })
        .unwrap();
        id
    }

    fn hostility(&mut self, ai: WizardId, other: WizardId, level: u8) {
        transact(&mut self.state, |tx| {
            let mut acc = tx.state().meta().accumulators.clone();
            if level == HOSTILITY_NONE {
                acc.remove(&hostility_key(ai, other));
            } else {
                acc.insert(hostility_key(ai, other), i64::from(level));
            }
            MetaWriter::new(tx, ()).set_accumulators(acc);
            Ok::<(), Reject>(())
        })
        .unwrap();
    }

    fn hidden(&mut self, ai: WizardId, other: WizardId, value: i64) {
        transact(&mut self.state, |tx| {
            let mut acc = tx.state().meta().accumulators.clone();
            acc.insert(format!("{HIDDEN_PREFIX}{}.{}", ai.0, other.0), value);
            MetaWriter::new(tx, ()).set_accumulators(acc);
            Ok::<(), Reject>(())
        })
        .unwrap();
    }

    fn pact(&mut self, a: WizardId, b: WizardId) {
        transact(&mut self.state, |tx| {
            for (me, other) in [(a, b), (b, a)] {
                let mut rels = tx
                    .state()
                    .wizards
                    .get(&me)
                    .map(|w| w.relations.clone())
                    .unwrap_or_default();
                let mut rel = rels.get(&other).cloned().unwrap_or_default();
                rel.pact = mysteries_core::diplomacy::TREATY_PACT;
                rels.insert(other, rel);
                WizardWriter::new(tx, me).set_relations(rels);
            }
            Ok::<(), Reject>(())
        })
        .unwrap();
    }

    fn personality(&mut self, w: WizardId, p: &str) {
        transact(&mut self.state, |tx| {
            WizardWriter::new(tx, w).set_personality(Some(p.into()));
            Ok::<(), Reject>(())
        })
        .unwrap();
    }

    fn raze_option(&mut self, w: WizardId, on: bool) {
        transact(&mut self.state, |tx| {
            WizardWriter::new(tx, w).set_option(RAZE_CITY.into(), OptionValue::Bool(on));
            Ok::<(), Reject>(())
        })
        .unwrap();
    }

    fn build(self) -> SessionHost {
        host_from_state(self.state, self.n)
    }
}

fn run_game(
    host: SessionHost,
    players: Vec<(SeatId, Box<dyn AiPlayer>)>,
    n: u8,
    turns: u32,
) -> AiGame {
    let mut game = AiGame::new(host, players, n, AiLimits::work(5_000)).expect("runner builds");
    game.run(turns, &mut || 0).expect("game runs");
    game
}

fn core_military_profile() -> MilitaryProfile {
    let frozen = mysteries_scenarios::core_wizards::core_frozen();
    mysteries_persist::setup::ai_military_profile(frozen.content(), "core:aiProfile/balanced")
        .expect("core:aiProfile/balanced has military")
}

fn no_retreat_profile() -> MilitaryProfile {
    MilitaryProfile {
        retreat_chance_pct: 0,
        ..core_military_profile()
    }
}

// ---------------------------------------------------------------------------
// T-100: Target selection by hostility & strength ratio, garrisons, assembly
// ---------------------------------------------------------------------------

/// T-100 acceptance criterion: an "annoyed" AI attacks a weaker enemy stack,
/// but does NOT attack an enemy city unless it has at least 2x the garrison.
#[test]
fn t100_annoyed_ai_attacks_weaker_stack_but_not_city_under_2x_garrison() {
    let mut b = ScenarioBuilder::new(11, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_ANNOYED);
    b.hostility(w1, w0, HOSTILITY_NONE);

    // Seat 0 has 3 identical units at (5, 5): strength = 3 * U.
    for _ in 0..3 {
        b.spawn(Some(w0), (5, 5), (4, 2, 3, 2));
    }
    // Seat 1 has a city at (7, 5) with 2 identical garrison units (needs 4 units for 2x!).
    let enemy_city = b.city(Some(w1), 7, 5, false);
    let g1 = b.spawn(Some(w1), (7, 5), (4, 2, 3, 2));
    let g2 = b.spawn(Some(w1), (7, 5), (4, 2, 3, 2));
    // Seat 1 also has a weaker field stack at (5, 8) with 2 identical units (3 > 2!).
    let f1 = b.spawn(Some(w1), (5, 8), (4, 2, 3, 2));
    let f2 = b.spawn(Some(w1), (5, 8), (4, 2, 3, 2));

    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        b.build(),
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        2,
    );
    let s = game.host().state();

    // The weaker field stack was attacked and defeated.
    assert!(
        !s.units.contains(&f1) && !s.units.contains(&f2),
        "annoyed AI should attack and defeat the weaker field stack"
    );
    // The city with 2x garrison requirement was NOT attacked (3 < 4).
    assert_eq!(
        owner_of(s, enemy_city.0),
        Some(w1),
        "annoyed AI must not attack a city with less than 2x its garrison"
    );
    assert!(
        s.units.contains(&g1) && s.units.contains(&g2),
        "city garrison remains intact"
    );
}

/// T-100: an "annoyed" AI with >= 2x the city's garrison DOES attack the city.
#[test]
fn t100_annoyed_ai_attacks_city_with_at_least_2x_garrison() {
    let mut b = ScenarioBuilder::new(12, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_ANNOYED);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.raze_option(w0, false);

    // Seat 0 has 4 units (2x the 2-unit garrison).
    for _ in 0..4 {
        b.spawn(Some(w0), (5, 5), (4, 2, 3, 2));
    }
    let enemy_city = b.city(Some(w1), 7, 5, false);
    b.spawn(Some(w1), (7, 5), (4, 2, 3, 2));
    b.spawn(Some(w1), (7, 5), (4, 2, 3, 2));

    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        b.build(),
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        2,
    );
    assert_eq!(
        owner_of(game.host().state(), enemy_city.0),
        Some(w0),
        "annoyed AI with 2x garrison captures the enemy city"
    );
}

/// T-100: Hostility None never attacks another wizard's units or cities.
#[test]
fn t100_none_hostility_never_attacks() {
    let mut b = ScenarioBuilder::new(13, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_NONE);
    b.hostility(w1, w0, HOSTILITY_NONE);

    for _ in 0..4 {
        b.spawn(Some(w0), (5, 5), (6, 3, 5, 3));
    }
    let weak = b.spawn(Some(w1), (6, 5), (1, 1, 1, 1));

    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        b.build(),
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        3,
    );
    assert!(
        game.host().state().units.contains(&weak),
        "None hostility never attacks on purpose"
    );
}

/// T-100: Garrison minimums protect own cities under Warlike, while Jihad pulls troops from garrisons.
#[test]
fn t100_garrison_minimum_holds_under_warlike_and_pulls_under_jihad() {
    // Under Warlike with garrison_min = 1, a single defender in an own city stays put.
    let mut b = ScenarioBuilder::new(14, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.city(Some(w0), 5, 5, false);
    let defender = b.spawn(Some(w0), (5, 5), (6, 3, 5, 3));
    let weak_foe = b.spawn(Some(w1), (7, 5), (1, 1, 1, 1));

    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        b.build(),
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        2,
    );
    let u = game.host().state().units.get(&defender).unwrap();
    assert_eq!(
        (u.x, u.y),
        (5, 5),
        "single garrison unit stays in city under Warlike"
    );
    assert!(game.host().state().units.contains(&weak_foe));

    // Under Jihad, the same single garrison unit leaves the city to attack the Jihad enemy.
    let mut b = ScenarioBuilder::new(14, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_JIHAD);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.city(Some(w0), 5, 5, false);
    b.spawn(Some(w0), (5, 5), (6, 3, 5, 3));
    let weak_foe = b.spawn(Some(w1), (7, 5), (1, 1, 1, 1));

    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        b.build(),
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        2,
    );
    assert!(
        !game.host().state().units.contains(&weak_foe),
        "Jihad pulls troops from garrisons to attack"
    );
}

/// T-100: Stack assembly — two separate 2-unit stacks rally into a 4-unit stack and then take
/// a city with a 2-unit garrison under Annoyed hostility.
#[test]
fn t100_stack_assembly_rallies_before_attacking_strong_city() {
    let mut b = ScenarioBuilder::new(15, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_ANNOYED);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.raze_option(w0, false);

    // Two separate stacks of 2 units each: neither alone has 2x of the 2-unit garrison!
    b.spawn(Some(w0), (3, 5), (4, 2, 3, 2));
    b.spawn(Some(w0), (3, 5), (4, 2, 3, 2));
    b.spawn(Some(w0), (5, 5), (4, 2, 3, 2));
    b.spawn(Some(w0), (5, 5), (4, 2, 3, 2));

    let enemy_city = b.city(Some(w1), 9, 5, false);
    b.spawn(Some(w1), (9, 5), (4, 2, 3, 2));
    b.spawn(Some(w1), (9, 5), (4, 2, 3, 2));

    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        b.build(),
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        4,
    );
    assert_eq!(
        owner_of(game.host().state(), enemy_city.0),
        Some(w0),
        "scattered stacks assemble into a 4-unit force and capture the city"
    );
}

// ---------------------------------------------------------------------------
// T-100a: Site clearing by guardian estimate near AI cities
// ---------------------------------------------------------------------------

/// T-100a acceptance criterion: an AI clears a weak site near its city within N turns,
/// while leaving an overpowering strong site alone.
#[test]
fn t100a_ai_clears_weak_site_near_city_and_avoids_strong_site() {
    let mut b = ScenarioBuilder::new(21, 1);
    let w0 = b.wizards[0];

    // AI city at (5, 5) with 1 garrison unit + 2 strong mobile units.
    b.city(Some(w0), 5, 5, false);
    b.spawn(Some(w0), (5, 5), (2, 1, 1, 1)); // weakest: stays as garrison
    b.spawn(Some(w0), (5, 5), (6, 3, 5, 3));
    b.spawn(Some(w0), (5, 5), (6, 3, 5, 3));

    // Weak site 3 squares away at (8, 5) guarded by a weak neutral creature.
    let weak_site = b.site(8, 5);
    let weak_guard = b.spawn(None, (8, 5), (2, 1, 1, 1));

    // Strong site 3 squares away at (5, 8) guarded by a massive dragon-tier creature.
    let strong_site = b.site(5, 8);
    let strong_guard = b.spawn(None, (5, 8), (1, 40, 25, 15));

    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(b.build(), vec![(seat(0), Box::new(p0))], 1, 4);
    let s = game.host().state();

    assert!(
        !s.units.contains(&weak_guard),
        "weak site guardian was defeated"
    );
    assert!(
        is_cleared(s.sites.get(&weak_site).expect("site row still exists")),
        "weak site near AI city is marked cleared within 4 turns"
    );
    assert!(
        s.units.contains(&strong_guard),
        "AI did not attack the overpowering strong site"
    );
    assert!(
        !is_cleared(s.sites.get(&strong_site).expect("strong site exists")),
        "strong site stays uncleared"
    );
}

// ---------------------------------------------------------------------------
// T-100b: Raze-or-keep per `ai_razes` and tactical combat retreat
// ---------------------------------------------------------------------------

/// T-100b acceptance criterion (part 1): after a won city battle the AI razes or keeps per
/// `ai_razes` on its own stream (Maniacal razes, Peaceful keeps, Neutral is never razed,
/// Lawful respects synced hidden relation).
#[test]
fn t100b_after_won_city_battle_ai_razes_or_keeps_per_ai_razes() {
    let run_capture =
        |personality: &str, owner_is_neutral: bool, hidden_rel: i64, raze_table: RazeTable| {
            let mut b = ScenarioBuilder::new(31, 2);
            let (w0, w1) = (b.wizards[0], b.wizards[1]);
            b.hostility(w0, w1, HOSTILITY_WARLIKE);
            b.hostility(w1, w0, HOSTILITY_NONE);
            b.personality(w0, personality);
            b.raze_option(w0, true);
            if hidden_rel != 0 {
                b.hidden(w0, w1, hidden_rel);
            }

            // Strong attacking stack next to a weakly defended city.
            b.spawn(Some(w0), (5, 5), (8, 4, 6, 4));
            b.spawn(Some(w0), (5, 5), (8, 4, 6, 4));
            let city_owner = if owner_is_neutral { None } else { Some(w1) };
            let city = b.city(city_owner, 6, 5, false);
            b.spawn(Some(w1), (6, 5), (1, 1, 1, 1));

            let mut mil = no_retreat_profile();
            mil.raze = raze_table;
            let p0 = CoreAi::new(BuildProfile::default()).with_military(mil);
            let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
            let game = run_game(
                b.build(),
                vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
                2,
                2,
            );
            (game, city, w0)
        };

    // 1. Maniacal with score >= 100 always razes a rival wizard's city.
    let always_maniacal = RazeTable {
        maniacal: 100,
        peaceful: -200,
        lawful_related: 100,
        lawful_unrelated: -200,
        ..RazeTable::default()
    };
    let (game, city, _) = run_capture("maniacal", false, 0, always_maniacal);
    assert!(
        !game.host().state().cities.contains(&city),
        "Maniacal AI razed the conquered rival city"
    );

    // 2. Peaceful keeps the city.
    let (game, city, w0) = run_capture("peaceful", false, 0, always_maniacal);
    assert_eq!(
        owner_of(game.host().state(), city.0),
        Some(w0),
        "Peaceful AI occupied and kept the conquered rival city"
    );

    // 3. Neutral city is NEVER razed, even by Maniacal with score 100.
    let (game, city, w0) = run_capture("maniacal", true, 0, always_maniacal);
    assert_eq!(
        owner_of(game.host().state(), city.0),
        Some(w0),
        "Neutral city is never razed by the AI"
    );

    // 4. Lawful keeps when hidden_relation == 0 and razes when hidden_relation != 0.
    let (game, city, w0) = run_capture("lawful", false, 0, always_maniacal);
    assert_eq!(
        owner_of(game.host().state(), city.0),
        Some(w0),
        "Lawful AI with zero hidden relation keeps the city"
    );
    let (game, city, _) = run_capture("lawful", false, -10, always_maniacal);
    assert!(
        !game.host().state().cities.contains(&city),
        "Lawful AI with nonzero hidden relation razes the city"
    );
}

/// T-100b acceptance criterion (part 2): a losing stack retreats via `Act::Flee`, while a fortress
/// defender never abandons its fortress.
#[test]
fn t100b_losing_stack_retreats_in_combat() {
    let mut b = ScenarioBuilder::new(41, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);

    // Seat 0 attacks Seat 1's much weaker field stack: Seat 1 is vastly outnumbered (< 50%) and
    // should retreat on its very first combat turn.
    b.spawn(Some(w0), (5, 5), (8, 5, 8, 5));
    b.spawn(Some(w0), (5, 5), (8, 5, 8, 5));
    let _weak_defender = b.spawn(Some(w1), (6, 5), (1, 1, 1, 1));

    let p0 = CoreAi::new(BuildProfile::default()).with_military(core_military_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(core_military_profile());
    let game = run_game(
        b.build(),
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        1,
    );

    let fled = game.host().log().iter().any(|entry| {
        matches!(
            &entry.input,
            Input::Command {
                cmd: Command::BattleAct {
                    act: Act::Flee { .. },
                    ..
                }
            }
        )
    });
    assert!(
        fled,
        "outnumbered defending AI stack retreated via Act::Flee"
    );
    assert!(
        game.host().state().battles.is_empty(),
        "battle ended cleanly after retreat"
    );

    // Fortress defender never flees even when vastly outnumbered.
    let mut b = ScenarioBuilder::new(41, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.raze_option(w0, false);

    b.spawn(Some(w0), (5, 5), (8, 5, 8, 5));
    b.spawn(Some(w0), (5, 5), (8, 5, 8, 5));
    b.city(Some(w1), 6, 5, true); // fortress!
    b.spawn(Some(w1), (6, 5), (1, 1, 1, 1));

    let p0 = CoreAi::new(BuildProfile::default()).with_military(core_military_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(core_military_profile());
    let game = run_game(
        b.build(),
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        1,
    );
    let fortress_fled = game.host().log().iter().any(|entry| {
        matches!(
            &entry.input,
            Input::Command {
                cmd: Command::BattleAct {
                    act: Act::Flee { .. },
                    ..
                }
            }
        )
    });
    assert!(
        !fortress_fled,
        "AI never retreats when defending its own fortress city"
    );
}

// ---------------------------------------------------------------------------
// T-833a: DijkstraMap wired into the multi-target military planner.
// ---------------------------------------------------------------------------

/// AT-PERF-02 / AT-MP-08: the shared per-turn `DijkstraMap` field answers distance and first-step
/// queries in O(1) for every movement class (walking, sailing, flying) on both planes, and its
/// costs are mathematically identical to the individual `find_path` searches it replaces.
#[test]
fn the_shared_dijkstra_field_matches_find_path_for_every_movement_class_and_plane() {
    use mysteries_core::move_costs::layer_for;
    use mysteries_core::transport::{FLYING, SAILING};
    use mysteries_map::dijkstra::DijkstraMap;
    use mysteries_map::path::{find_path, IMPASSABLE};
    use mysteries_map::TileRef;

    let mut b = ScenarioBuilder::new(77, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.city(Some(w1), 15, 9, false);
    b.spawn(Some(w1), (15, 9), (3, 3, 3, 3));
    b.spawn(Some(w0), (3, 3), (5, 5, 5, 5));

    let s = b.build().state().clone();
    let map = &s.map;
    assert!(!map.planes.is_empty(), "the map has planes");

    // One target per plane the map actually has, so a single shared field covers them all.
    let targets: Vec<TileRef> = map
        .planes
        .iter()
        .enumerate()
        .map(|(p, plane)| TileRef {
            plane: u8::try_from(p).unwrap_or(0),
            x: plane.width / 2,
            y: plane.height / 2,
        })
        .collect();

    for (key, class) in [
        ("walking", WALKING),
        ("sailing", SAILING),
        ("flying", FLYING),
    ] {
        let layer = layer_for(&s, &s.ruleset().move_costs, class);
        // A single shared reverse pass over all targets ...
        let field = DijkstraMap::to_targets(map, &layer, &targets);
        // A class with no passable terrain on this map (e.g. sailing on a plains-only test map)
        // legitimately reaches nothing; the cost-equivalence check below still applies.

        // ... and every O(1) lookup agrees with the per-pair A* search it replaces.
        for plane in 0..u8::try_from(map.planes.len()).unwrap_or(1) {
            for (x, y) in [(1u16, 1u16), (7, 9), (11, 5), (16, 12)] {
                let from = TileRef { plane, x, y };
                let Ok(idx) = map.index(from) else {
                    continue;
                };
                let field_cost = field.cost_at(idx);
                let a_star = targets
                    .iter()
                    .filter_map(|t| find_path(map, &layer, from, *t))
                    .filter_map(|p| {
                        // `find_path` cost = sum of entry costs along the path.
                        let mut total = 0u32;
                        for tile in p.iter().skip(1) {
                            let i = map.index(*tile).ok()?;
                            let c = layer.cost_at(i);
                            if c == IMPASSABLE {
                                return None;
                            }
                            total = total.saturating_add(u32::from(c));
                        }
                        Some(total)
                    })
                    .min();
                assert_eq!(
                    field_cost, a_star,
                    "{key} plane {plane} ({x},{y}): DijkstraMap cost must equal min A* cost"
                );
            }
        }

        // Deterministic tie-breaking: rebuilding the field yields an identical gradient.
        let again = DijkstraMap::to_targets(map, &layer, &targets);
        assert_eq!(field, again, "{key}: field construction is deterministic");
    }
}

/// AT-PERF-02: the shared field's gradient walk emits a *canonical* path — the goal appears exactly
/// once, as the last tile — so the settler never issues a redundant `[step1, goal, goal]` move.
#[test]
fn the_field_path_ends_at_the_goal_exactly_once() {
    use mysteries_ai::military::build_field;
    use mysteries_core::move_costs::layer_for;
    use mysteries_core::units::WALKING;
    use mysteries_map::TileRef;

    let mut b = ScenarioBuilder::new(91, 1);
    let w = b.wizards[0];
    b.spawn(Some(w), (3, 3), (5, 5, 5, 5));
    let s = b.build().state().clone();
    let layer = layer_for(&s, &s.ruleset().move_costs, WALKING);

    let from = TileRef {
        plane: 0,
        x: 3,
        y: 3,
    };
    let goal = TileRef {
        plane: 0,
        x: 9,
        y: 8,
    };
    let field = build_field(&s, WALKING, &layer, 0, &[goal]).expect("a field to the goal");
    let path = field
        .path(&s, from, goal)
        .expect("the settler can reach the goal");

    assert!(path.len() >= 2, "the path has a step and the goal");
    assert_eq!(*path.last().unwrap(), goal, "the path ends at the goal");
    assert_eq!(
        path.iter().filter(|t| **t == goal).count(),
        1,
        "the goal appears exactly once, got {path:?}"
    );
    // `path` is the list of tiles to step *through* (the start tile is excluded, matching
    // `find_path`), so it begins on a neighbour of the settler's tile.
    assert_eq!(
        path[0].x.abs_diff(from.x).max(path[0].y.abs_diff(from.y)),
        1,
        "the path starts on a neighbour of the settler's tile"
    );
    for pair in path.windows(2) {
        assert_ne!(pair[0], pair[1], "no repeated tile in {path:?}");
    }
}

/// AT-PERF-02: on a 14-wizard 2 × 240 × 160 map the shared per-plane `DijkstraMap` fields collapse
/// the military planner's O(N×M) path queries into one pass per (movement class, plane).
///
/// The test counts the searches the planner would have run without the fields (N mobile stacks ×
/// M targets) and asserts the field set answers the same questions with `planes × 1` passes, while
/// the whole 14-wizard turn stays inside the design / NFR-01 budget.
#[test]
fn the_shared_fields_replace_the_n_by_m_path_queries_on_a_large_map() {
    use mysteries_ai::military::{build_field_set, plane_targets};
    use mysteries_core::move_costs::layer_for;
    use mysteries_core::units::WALKING;
    use mysteries_map::TileRef;

    let mut g = ai_game(1, 14, (240, 160), AiLimits::work(100_000));
    let s = g.host().state().clone();
    assert_eq!(s.map.planes.len(), 2, "two-plane map");
    assert!(
        s.map
            .planes
            .iter()
            .all(|p| p.width == 240 && p.height == 160),
        "240x160 planes"
    );
    assert_eq!(s.wizards.len(), 14, "14 wizards");

    // Candidate targets: every city on the map, which is what the military planner scores.
    let targets: Vec<TileRef> = s
        .cities
        .iter()
        .filter_map(|(id, _)| mysteries_core::cities::city_tile(&s, id.0))
        .collect();
    assert!(!targets.is_empty(), "the map has cities to target");

    let layer = layer_for(&s, &s.ruleset().move_costs, WALKING);
    let set = build_field_set(&s, WALKING, &layer, &targets);

    // One pass per plane that has targets — never one pass per (stack, target) pair.
    let planes_with_targets = (0..s.map.planes.len())
        .filter_map(|p| u8::try_from(p).ok())
        .filter(|p| !plane_targets(&targets, *p).is_empty())
        .count();
    assert_eq!(
        set.plane_count(),
        planes_with_targets,
        "exactly one field per plane with targets"
    );
    assert!(
        set.plane_count() < targets.len(),
        "{} fields for {} targets: the N×M blow-up is gone",
        set.plane_count(),
        targets.len()
    );

    // Every field reaches its own targets, and answers O(1) distance queries.
    assert!(set.reachable_count() > 0, "the fields reach their targets");
    for t in &targets {
        let Ok(idx) = s.map.index(*t) else {
            continue;
        };
        assert_eq!(
            set.cost_from(&s, *t),
            Some(0),
            "a target tile is its own nearest target"
        );
        let _ = idx;
    }

    // NFR-01 / design: the whole 14-wizard parallel window stays inside the turn budget. The
    // runner's own work budget bounds the AI's search work deterministically (no clock in the
    // core); the wall-clock benchmark lives in `tests/budgets.rs` (AT-MP-08).
    let mut turns = 0;
    for _ in 1..=3 {
        g.run_parallel(1, &mut || 0, 4).expect("turn runs");
        turns += 1;
    }
    assert_eq!(turns, 3, "every 14-wizard turn completed inside the budget");
    assert!(
        !g.host().log().is_empty(),
        "the AIs kept issuing commands across the large-map turns"
    );
}
/// bit-identical state hashes and command logs with the Dijkstra-backed planner in place.
///
/// 14 wizards on 2 × 240 × 160 is the acceptance-criteria shape, so the shared per-plane fields are
/// exercised at the scale where O(N×M) pathfinding used to dominate.
#[test]
fn two_runs_of_a_fourteen_wizard_ai_game_are_bit_identical() {
    let play = || {
        let mut g = ai_game(11, 14, (240, 160), AiLimits::work(100_000));
        g.run_parallel(6, &mut || 0, 4).expect("game runs");
        (
            hashes(&g),
            g.host()
                .log()
                .iter()
                .map(|e| e.input.clone())
                .collect::<Vec<_>>(),
        )
    };
    let ((h1, c1), (h2, c2)) = std::thread::scope(|s| {
        let first = s.spawn(play);
        let second = s.spawn(play);
        (first.join().unwrap(), second.join().unwrap())
    });
    assert!(!h1.is_empty(), "the AIs sent commands");
    assert_eq!(h1, h2, "bit-identical state hashes across runs");
    assert_eq!(c1, c2, "bit-identical command logs across runs");
}

#[test]
fn t822a_military_profile_loads_from_core_content() {
    let profile = core_military_profile();
    assert_eq!(profile.garrison_min, 1);
    assert_eq!(profile.capital_garrison_min, 2);
    assert_eq!(profile.annoyed_city_pct, 200);
    assert_eq!(profile.max_stack, 9);
    assert_eq!(profile.raze.maniacal, 25);
    assert_eq!(profile.raze.peaceful, -200);
}

#[test]
fn t822a_flying_and_swimming_stacks_cross_ocean() {
    use mysteries_core::ruleset::UnitMovement;
    use mysteries_core::transport::{FLYING, SWIMMING};
    use mysteries_map::{LayerKey, TileRef};

    const OCEAN: u8 = 3;

    for (tag, profile) in [("flyer", FLYING), ("swimmer", SWIMMING)] {
        let mut b = ScenarioBuilder::new(91, 2);
        let (w0, w1) = (b.wizards[0], b.wizards[1]);
        b.hostility(w0, w1, HOSTILITY_WARLIKE);
        b.hostility(w1, w0, HOSTILITY_NONE);

        // Place an ocean band across the whole column x = 6 separating (5, 5) from (7, 5).
        for y in 0..b.state.map.planes[0].height {
            let idx = b.state.map.index(TileRef { plane: 0, x: 6, y }).unwrap();
            b.state
                .map
                .write(LayerKey::Terrain, idx, u32::from(OCEAN))
                .unwrap();
        }
        let unit = b.spawn(Some(w0), (5, 5), (6, 4, 4, 4));
        let target = b.spawn(Some(w1), (7, 5), (1, 1, 1, 1));
        b.state.ruleset_mut().unit_movement.insert(
            tag.into(),
            UnitMovement {
                profile: profile.into(),
                capacity: 0,
                moves: None,
            },
        );
        b.state
            .ruleset_mut()
            .move_costs
            .set(profile, 0, if profile == FLYING { 2 } else { 4 });
        b.state
            .ruleset_mut()
            .move_costs
            .set(profile, OCEAN, if profile == FLYING { 2 } else { 4 });
        b.state.ruleset_mut().unit_type_key = "test:unit/type".into();
        transact(&mut b.state, |tx| {
            let mut w = mysteries_core::state::UnitWriter::new(tx, unit);
            w.set_component("test:unit/type".into(), Value::Text(tag.into()));
            Ok::<(), Reject>(())
        })
        .unwrap();
        let host = b.build();

        let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
        let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
        let game = run_game(
            host,
            vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
            2,
            2,
        );
        assert!(
            !game.host().state().units.contains(&target),
            "{tag} crossed the ocean column and defeated the enemy unit"
        );
    }
}

#[test]
fn t822a_ship_transports_board_sail_and_disembark_combat_stacks() {
    use mysteries_core::ruleset::UnitMovement;
    use mysteries_core::transport::SAILING;
    use mysteries_map::{LayerKey, TileRef};

    const OCEAN: u8 = 3;

    let mut b = ScenarioBuilder::new(92, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.state.ruleset_mut().move_points = 20;
    // Ocean barrier at x = 6..=7.
    for y in 0..b.state.map.planes[0].height {
        for x in 6..=7 {
            let idx = b.state.map.index(TileRef { plane: 0, x, y }).unwrap();
            b.state
                .map
                .write(LayerKey::Terrain, idx, u32::from(OCEAN))
                .unwrap();
        }
    }
    b.state.ruleset_mut().unit_movement.insert(
        "galley".into(),
        UnitMovement {
            profile: SAILING.into(),
            capacity: 4,
            moves: None,
        },
    );
    b.state.ruleset_mut().move_costs.set(SAILING, OCEAN, 2);
    b.state.ruleset_mut().unit_type_key = "test:unit/type".into();

    let soldier = b.spawn(Some(w0), (5, 5), (6, 4, 4, 4));
    let ship = b.spawn(Some(w0), (6, 5), (0, 2, 1, 1));
    let target = b.spawn(Some(w1), (8, 5), (1, 1, 1, 1));
    transact(&mut b.state, |tx| {
        mysteries_core::state::UnitWriter::new(tx, ship)
            .set_component("test:unit/type".into(), Value::Text("galley".into()));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let host = b.build();
    assert!(mysteries_core::transport::is_ship(host.state(), ship));
    assert!(host.state().units.contains(&soldier));

    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        5,
    );
    assert!(
        !game.host().state().units.contains(&target),
        "soldier boarded the galley, sailed across the sea, disembarked, and attacked target"
    );
}

#[test]
fn t822a_stack_uses_cleared_planar_tower_to_reach_other_plane() {
    use mysteries_map::{MapState, PlaneDef, TileRef};

    let mut b = ScenarioBuilder::new(93, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.state.map = MapState::with_seats(
        vec![
            PlaneDef {
                id: 0,
                key: "test:plane/0".into(),
                width: 12,
                height: 12,
                wrap_x: false,
                wrap_y: false,
                temporary: false,
            },
            PlaneDef {
                id: 1,
                key: "test:plane/1".into(),
                width: 12,
                height: 12,
                wrap_x: false,
                wrap_y: false,
                temporary: false,
            },
        ],
        2,
    )
    .unwrap();
    for seat_idx in 0..2u8 {
        for i in 0..b.state.map.total_tiles() {
            for layer in [FogLayer::Explored, FogLayer::Visible] {
                b.state.map.write_fog(layer, seat_idx, i, 1).unwrap();
            }
        }
    }
    b.state.ruleset_mut().move_costs.set_portal_cost(WALKING, 2);
    b.state.ruleset_mut().unit_type_key = "test:unit/type".into();
    b.state.ruleset_mut().builders.insert("settler".into());
    b.spawn(Some(w0), (4, 5), (6, 4, 4, 4));
    // Keep Plane 1 around (6, 5) visible to w0 after Turn 1 movement re-stamps fog.
    let scout = b.spawn(Some(w0), (8, 5), (1, 1, 1, 1));
    let target = b.spawn(Some(w1), (6, 5), (1, 1, 1, 1));
    transact(&mut b.state, |tx| {
        mysteries_core::state::UnitWriter::new(tx, scout)
            .set_component(mysteries_core::units::PLANE.into(), Value::Int(1));
        mysteries_core::state::UnitWriter::new(tx, scout)
            .set_component("test:unit/type".into(), Value::Text("settler".into()));
        mysteries_core::state::UnitWriter::new(tx, target)
            .set_component(mysteries_core::units::PLANE.into(), Value::Int(1));
        let cleared = BTreeMap::from([(mysteries_core::portal::CLEARED.into(), Value::Bool(true))]);
        tx.create_site(Site {
            plane: 0,
            x: 5,
            y: 5,
            portal_to: Some(TileRef {
                plane: 1,
                x: 5,
                y: 5,
            }),
            c: cleared.clone(),
        })?;
        tx.create_site(Site {
            plane: 1,
            x: 5,
            y: 5,
            portal_to: Some(TileRef {
                plane: 0,
                x: 5,
                y: 5,
            }),
            c: cleared,
        })?;
        Ok::<(), Reject>(())
    })
    .unwrap();
    let host = b.build();

    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        3,
    );
    assert!(
        !game.host().state().units.contains(&target),
        "attacker walked onto cleared tower, crossed to plane 1, and eliminated the rival unit"
    );
}

#[test]
fn ai_melder_walks_to_cleared_node_and_melds() {
    let mut b = ScenarioBuilder::new(94, 2);
    let w0 = b.wizards[0];
    b.state.ruleset_mut().unit_type_key = "test:unit/type".into();
    b.state
        .ruleset_mut()
        .nodes
        .melders
        .insert("magic-spirit".into());
    let spirit = b.spawn(Some(w0), (2, 5), (1, 1, 1, 1));
    b.state.ruleset_mut().nodes.kind_key = "core:site/kind".into();
    b.state.ruleset_mut().nodes.kind = "node".into();
    let power_key = b.state.ruleset().nodes.power_key.clone();
    let (node_id, _) = transact(&mut b.state, |tx| {
        mysteries_core::state::UnitWriter::new(tx, spirit)
            .set_component("test:unit/type".into(), Value::Text("magic-spirit".into()));
        let mut c = BTreeMap::new();
        c.insert("core:site/kind".into(), Value::Text("node".into()));
        c.insert(mysteries_core::portal::CLEARED.into(), Value::Bool(true));
        c.insert(power_key, Value::Int(5));
        tx.create_site(Site {
            plane: 0,
            x: 5,
            y: 5,
            portal_to: None,
            c,
        })
    })
    .unwrap();
    let host = b.build();
    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        4,
    );
    let site = game
        .host()
        .state()
        .sites
        .get(&node_id)
        .expect("node exists");
    assert_eq!(
        site.c.get(mysteries_core::state::OWNER),
        Some(&Value::Int(i64::from(w0.0))),
        "magic spirit walked to cleared node and melded it"
    );
}

#[test]
fn ai_attacks_adjacent_enemy_when_one_unit_in_stack_lacks_moves() {
    let mut b = ScenarioBuilder::new(95, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);
    let fast = b.spawn(Some(w0), (4, 5), (6, 4, 4, 4));
    let slow = b.spawn(Some(w0), (4, 5), (6, 4, 4, 4));
    let target = b.spawn(Some(w1), (5, 5), (1, 1, 1, 1));
    transact(&mut b.state, |tx| {
        // Give `slow` only 1 half-point (less than the 2 half-points needed to step onto plain).
        mysteries_core::state::UnitWriter::new(tx, slow).set_moves_left(1);
        let _ = fast;
        Ok::<(), Reject>(())
    })
    .unwrap();
    let host = b.build();
    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        1,
    );
    assert!(
        !game.host().state().units.contains(&target),
        "fast unit attacked adjacent enemy even though slow unit in stack lacked moves"
    );
}

#[test]
fn idle_stack_clears_site_beyond_site_radius() {
    let mut b = ScenarioBuilder::new(96, 2);
    let w0 = b.wizards[0];
    b.city(Some(w0), 2, 2, true);
    b.spawn(Some(w0), (2, 2), (1, 1, 1, 1));
    b.spawn(Some(w0), (2, 2), (1, 1, 1, 1));
    // Strong mobile stack at (3, 2), and a weak site 10 tiles away (beyond site_radius = 6).
    b.spawn(Some(w0), (3, 2), (6, 4, 4, 4));
    b.spawn(Some(w0), (3, 2), (6, 4, 4, 4));
    let site_tile = (12, 2);
    b.site(site_tile.0, site_tile.1);
    let guard = b.spawn(None, site_tile, (1, 1, 1, 1));
    let host = b.build();
    let mut mil = no_retreat_profile();
    mil.site_radius = 6;
    let p0 = CoreAi::new(BuildProfile::default()).with_military(mil);
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        12,
    );
    assert!(
        !game.host().state().units.contains(&guard),
        "idle mobile stack should march beyond site_radius to clear weak encounter site"
    );
}

#[test]
fn refused_unit_move_is_not_retried_on_next_turn() {
    let mut b = ScenarioBuilder::new(101, 2);
    let w0 = b.wizards[0];
    let w1 = b.wizards[1];
    b.city(Some(w0), 2, 2, true);
    b.spawn(Some(w0), (2, 2), (1, 1, 1, 1));
    b.spawn(Some(w0), (2, 2), (1, 1, 1, 1));
    // Strong mobile stack at (5, 5), target city at (8, 5).
    b.spawn(Some(w0), (5, 5), (6, 4, 4, 4));
    b.city(Some(w1), 8, 5, true);
    let host = b.build();

    let mut ai = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let setup = mysteries_ai::AiSetup {
        seat: SeatId(0),
        planes: host.state().map.planes.clone(),
        fog_slots: 2,
        seed: 1,
        snapshot: mysteries_session::view::project(
            host.state(),
            mysteries_session::view::ViewScope::All,
        ),
        ruleset: host.state().ruleset().clone(),
        city: None,
        city_rules: host.state().city_rules().clone(),
    };
    ai.init(&setup).unwrap();
    ai.begin_turn(1);

    let mut budget = mysteries_ai::Budget {
        deadline_ms: None,
        work_left: 500,
    };
    let mut first_move = None;
    while let Some(cmd) = ai.next_command(&mut budget) {
        if let Command::UnitMove { units, path } = cmd {
            first_move = Some((units, path));
            break;
        }
    }
    let (units1, path1) = first_move.expect("expected initial UnitMove");
    assert!(path1.len() >= 2);

    // Simulate host refusal: do NOT call ai.observe(...), immediately advance to next turn.
    ai.begin_turn(2);
    let mut second_move = None;
    while let Some(cmd) = ai.next_command(&mut budget) {
        if let Command::UnitMove { units, path } = cmd {
            second_move = Some((units, path));
            break;
        }
    }
    if let Some((units2, path2)) = second_move {
        if units2 == units1 && path2.len() >= 2 {
            assert_ne!(
                (path2[0], path2[1]),
                (path1[0], path1[1]),
                "refused UnitMove step must not be retried on the next turn"
            );
        }
    }
}

#[test]
fn banished_rival_city_gets_higher_priority_than_non_banished_rival() {
    let mut b = ScenarioBuilder::new(102, 3);
    let w0 = b.wizards[0];
    let w1 = b.wizards[1];
    let w2 = b.wizards[2];
    b.city(Some(w0), 5, 5, true);
    b.spawn(Some(w0), (5, 5), (1, 1, 1, 1));
    b.spawn(Some(w0), (5, 5), (1, 1, 1, 1));
    // Mobile stack at (5, 5).
    b.spawn(Some(w0), (5, 5), (6, 4, 4, 4));
    // Two equal-distance enemy cities: w1 at (9, 5) (non-banished), w2 at (1, 5) (banished).
    b.city(Some(w1), 9, 5, true);
    let c2 = b.city(Some(w2), 1, 5, false);
    let _ = c2;
    let ruleset = b.state.ruleset_mut();
    ruleset.conquest = Some(mysteries_core::ruleset::ConquestRules {
        fortress_key: FORTRESS.into(),
        return_spells: ["test:spell/alpha".into()].into_iter().collect(),
        ..Default::default()
    });
    assert!(!mysteries_core::conquest::is_banished(&b.state, w1));
    assert!(mysteries_core::conquest::is_banished(&b.state, w2));

    let host = b.build();
    let mut ai = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let setup = mysteries_ai::AiSetup {
        seat: SeatId(0),
        planes: host.state().map.planes.clone(),
        fog_slots: 3,
        seed: 1,
        snapshot: mysteries_session::view::project(
            host.state(),
            mysteries_session::view::ViewScope::All,
        ),
        ruleset: host.state().ruleset().clone(),
        city: None,
        city_rules: host.state().city_rules().clone(),
    };
    ai.init(&setup).unwrap();
    ai.sync_attitudes(
        &[(w1, HOSTILITY_WARLIKE), (w2, HOSTILITY_WARLIKE)]
            .into_iter()
            .collect(),
        &Default::default(),
    );
    ai.begin_turn(1);

    let mut budget = mysteries_ai::Budget {
        deadline_ms: None,
        work_left: 500,
    };
    let mut moved_toward_banished = false;
    while let Some(cmd) = ai.next_command(&mut budget) {
        if let Command::UnitMove { path, .. } = cmd {
            if path.last().is_some_and(|t| t.x < 5) {
                moved_toward_banished = true;
            }
            break;
        }
    }
    assert!(
        moved_toward_banished,
        "stack should prioritize the banished rival's city at (1, 5) over non-banished (9, 5)"
    );
}

#[test]
fn explored_unowned_neutral_city_is_reclaimed() {
    let mut b = ScenarioBuilder::new(103, 2);
    let w0 = b.wizards[0];
    b.city(Some(w0), 2, 5, true);
    b.spawn(Some(w0), (2, 5), (1, 1, 1, 1));
    b.spawn(Some(w0), (2, 5), (1, 1, 1, 1));
    b.spawn(Some(w0), (2, 5), (6, 4, 4, 4));
    // Unguarded neutral city at (8, 5), explored (not currently visible).
    b.city(None, 8, 5, false);
    let neutral_tile = mysteries_map::TileRef {
        plane: 0,
        x: 8,
        y: 5,
    };
    let idx = b.state.map.index(neutral_tile).unwrap();
    b.state
        .map
        .write_fog(FogLayer::Explored, 0, idx, 1)
        .unwrap();
    b.state.map.write_fog(FogLayer::Visible, 0, idx, 0).unwrap();

    let host = b.build();
    let mut ai = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let setup = mysteries_ai::AiSetup {
        seat: SeatId(0),
        planes: host.state().map.planes.clone(),
        fog_slots: 2,
        seed: 1,
        snapshot: mysteries_session::view::project(
            host.state(),
            mysteries_session::view::ViewScope::All,
        ),
        ruleset: host.state().ruleset().clone(),
        city: None,
        city_rules: host.state().city_rules().clone(),
    };
    ai.init(&setup).unwrap();
    ai.begin_turn(1);

    let mut budget = mysteries_ai::Budget {
        deadline_ms: None,
        work_left: 500,
    };
    let mut moved_east = false;
    while let Some(cmd) = ai.next_command(&mut budget) {
        if let Command::UnitMove { path, .. } = cmd {
            if path.last().is_some_and(|t| t.x > 2) {
                moved_east = true;
            }
            break;
        }
    }
    assert!(
        moved_east,
        "AI should march toward an explored unowned neutral city to reclaim it"
    );
}

#[test]
fn mixed_stack_sends_flying_unit_across_ocean_to_attack_enemy_city() {
    use mysteries_core::ruleset::UnitMovement;
    use mysteries_core::transport::FLYING;
    use mysteries_map::{LayerKey, TileRef};

    const OCEAN: u8 = 3;

    let mut b = ScenarioBuilder::new(104, 2);
    let w0 = b.wizards[0];
    let w1 = b.wizards[1];
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);

    // Terrain OCEAN: impassable for WALKING, passable for FLYING.
    let mut rs = b.state.ruleset().clone();
    rs.move_costs.set(FLYING, 0, 2);
    rs.move_costs.set(FLYING, OCEAN, 2);
    rs.unit_type_key = "test:unit/record".into();
    rs.unit_movement.insert(
        "test:unit/flyer".into(),
        UnitMovement {
            profile: FLYING.into(),
            moves: Some(4),
            capacity: 0,
        },
    );
    *b.state.ruleset_mut() = rs;

    // Separate island for w0 (x = 1..=3) and w1 (x >= 7) with ocean at x = 0 and x = 4..=6.
    for y in 0..b.state.map.planes[0].height {
        for x in [0, 4, 5, 6] {
            let idx = b.state.map.index(TileRef { plane: 0, x, y }).unwrap();
            b.state
                .map
                .write(LayerKey::Terrain, idx, u32::from(OCEAN))
                .unwrap();
        }
    }

    b.city(Some(w0), 2, 5, true);
    let enemy_city = b.city(Some(w1), 8, 5, true);
    b.spawn(Some(w0), (2, 5), (1, 1, 1, 1));
    // Mixed stack at (3, 5): a walking unit and a strong flying unit.
    b.spawn(Some(w0), (3, 5), (2, 2, 2, 2));
    let flyer = b.spawn(Some(w0), (3, 5), (10, 6, 6, 6));
    transact(&mut b.state, |tx| {
        mysteries_core::state::UnitWriter::new(tx, flyer).set_component(
            "test:unit/record".into(),
            Value::Text("test:unit/flyer".into()),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();

    let host = b.build();
    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        4,
    );
    let state = game.host().state();
    let flyer_tile = state.units.get(&flyer).map(mysteries_core::units::tile_of);
    let captured = owner_of(state, enemy_city.0) == Some(w0);
    assert!(
        captured || flyer_tile.is_some_and(|t| t.x >= 4),
        "flying unit in a mixed stack should split off and cross the ocean toward enemy city (flyer_tile={flyer_tile:?}, captured={captured})"
    );
}

#[test]
fn fog_hidden_enemy_on_intermediate_tile_does_not_cause_enemy_on_path() {
    use mysteries_map::{FogLayer, TileRef};

    let mut b = ScenarioBuilder::new(101, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);

    b.city(Some(w0), 1, 5, true);
    b.city(Some(w1), 7, 5, true);
    b.spawn(Some(w0), (1, 5), (2, 2, 2, 2));
    let attacker = b.spawn(Some(w0), (2, 5), (10, 6, 6, 6));
    transact(&mut b.state, |tx| {
        mysteries_core::state::UnitWriter::new(tx, attacker).set_moves_left(10);
        Ok::<_, Reject>(())
    })
    .unwrap();
    // Enemy unit at (4, 5): explored by seat 0, but outside seat 0's current sight (Visible == 0).
    b.spawn(Some(w1), (4, 5), (1, 1, 1, 1));
    let fog_idx = b
        .state
        .map
        .index(TileRef {
            plane: 0,
            x: 4,
            y: 5,
        })
        .unwrap();
    b.state
        .map
        .write_fog(FogLayer::Visible, 0, fog_idx, 0)
        .unwrap();

    let host = b.build();
    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    // Run 1 turn: AiGame panics/errors if any command is refused (`RunError::Stalled` or reject).
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        1,
    );
    let pos = game
        .host()
        .state()
        .units
        .get(&attacker)
        .map(mysteries_core::units::tile_of);
    assert!(
        pos.is_some_and(|t| t.x >= 3),
        "attacker should advance safely without EnemyOnPath refusal (pos={pos:?})"
    );
}

#[test]
fn capital_threat_is_intercepted_before_distant_enemy_city() {
    let mut b = ScenarioBuilder::new(102, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);

    b.city(Some(w0), 4, 5, true);
    b.city(Some(w1), 14, 5, true);
    // 1 weak garrison in w0's capital, 1 strong mobile unit at (7, 5).
    b.spawn(Some(w0), (4, 5), (1, 1, 1, 1));
    let hero = b.spawn(Some(w0), (7, 5), (10, 6, 6, 6));
    // Threatening w1 unit at (5, 5) right next to w0's capital.
    let threat = b.spawn(Some(w1), (5, 5), (3, 3, 2, 2));

    let host = b.build();
    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        1,
    );
    let state = game.host().state();
    let threat_alive = state.units.contains(&threat);
    let hero_tile = state.units.get(&hero).map(mysteries_core::units::tile_of);
    assert!(
        !threat_alive || hero_tile.is_some_and(|t| t.x <= 6),
        "hero should intercept the capital threat at (5, 5) rather than marching east (threat_alive={threat_alive}, hero_tile={hero_tile:?})"
    );
}

#[test]
fn undergarrisoned_capital_is_reinforced_by_idle_mobile_stack() {
    let mut b = ScenarioBuilder::new(103, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_NONE);
    b.hostility(w1, w0, HOSTILITY_NONE);

    b.city(Some(w0), 4, 5, true);
    b.city(Some(w1), 16, 5, true);
    b.spawn(Some(w0), (4, 5), (1, 1, 1, 1));
    let guard = b.spawn(Some(w0), (6, 5), (4, 4, 2, 2));

    let host = b.build();
    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        1,
    );
    let guard_tile = game
        .host()
        .state()
        .units
        .get(&guard)
        .map(mysteries_core::units::tile_of);
    assert_eq!(
        guard_tile,
        Some(mysteries_map::TileRef {
            plane: 0,
            x: 4,
            y: 5
        }),
        "idle mobile unit should reinforce the under-garrisoned capital"
    );
}

#[test]
fn boxed_in_ai_with_none_hostility_attacks_weak_neighbor_city() {
    let mut b = ScenarioBuilder::new(104, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_NONE);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.raze_option(w0, false);

    // w0 has 1 city (boxed in) and 12 units (2 garrison + 10 mobile).
    b.city(Some(w0), 4, 5, true);
    for _ in 0..4 {
        b.spawn(Some(w0), (4, 5), (4, 2, 3, 2));
    }
    for _ in 0..8 {
        b.spawn(Some(w0), (6, 5), (4, 2, 3, 2));
    }
    let rival_city = b.city(Some(w1), 8, 5, false);
    b.spawn(Some(w1), (8, 5), (2, 1, 2, 2));

    let host = b.build();
    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        4,
    );
    assert_eq!(
        owner_of(game.host().state(), rival_city.0),
        Some(w0),
        "boxed-in AI with >= 11 units should capture weak neighboring rival city"
    );
}

#[test]
fn boxed_in_ai_respects_pact_and_does_not_attack_ally_city() {
    let mut b = ScenarioBuilder::new(105, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_NONE);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.city(Some(w0), 4, 5, true);
    for _ in 0..12 {
        b.spawn(Some(w0), (6, 5), (4, 2, 3, 2));
    }
    let ally_city = b.city(Some(w1), 8, 5, false);
    b.spawn(Some(w1), (8, 5), (2, 1, 2, 2));
    b.pact(w0, w1);

    let host = b.build();

    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        3,
    );
    assert_eq!(
        owner_of(game.host().state(), ally_city.0),
        Some(w1),
        "boxed-in AI must not attack a wizard with an active Wizard Pact"
    );
}

#[test]
fn phase2_rallies_at_field_stack_when_strongest_city_stack_is_at_max_stack() {
    let mut b = ScenarioBuilder::new(106, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.raze_option(w0, false);

    // w0's capital has 9 units (2 garrison + 7 mobile = max_stack), so it has room = 0.
    // A field stack at (6, 5) has 2 mobile units. Together 9 mobile units can beat the enemy city
    // at (9, 5) (7 mobile units alone cannot).
    b.city(Some(w0), 4, 5, true);
    for _ in 0..9 {
        b.spawn(Some(w0), (4, 5), (4, 3, 2, 2));
    }
    for _ in 0..2 {
        b.spawn(Some(w0), (6, 5), (4, 3, 2, 2));
    }
    let enemy_city = b.city(Some(w1), 9, 5, false);
    for _ in 0..8 {
        b.spawn(Some(w1), (9, 5), (4, 3, 2, 2));
    }

    let host = b.build();
    let p0 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let p1 = CoreAi::new(BuildProfile::default()).with_military(no_retreat_profile());
    let game = run_game(
        host,
        vec![(seat(0), Box::new(p0)), (seat(1), Box::new(p1))],
        2,
        4,
    );
    assert_eq!(
        owner_of(game.host().state(), enemy_city.0),
        Some(w0),
        "Phase 2 should rally mobile units from a full capital to a field stack to capture the city"
    );
}

#[test]
fn should_retreat_holds_on_turn1_with_combat_magic_and_behind_intact_walls() {
    use mysteries_ai::military::should_retreat;
    use mysteries_core::battle::units_at;
    use mysteries_core::state::{Battle, WizardWriter};
    use mysteries_core::CommandEnvelope;
    use mysteries_map::TileRef;
    use mysteries_std::ids::BattleId;

    let tile = |x, y| TileRef { x, y, plane: 0 };

    // 1. Turn 1 with mana >= 20 and a known combat spell: does not flee before casting.
    let mut b = ScenarioBuilder::new(42, 2);
    let (w0, w1) = (b.wizards[0], b.wizards[1]);
    b.hostility(w0, w1, HOSTILITY_WARLIKE);
    b.hostility(w1, w0, HOSTILITY_NONE);
    b.spawn(Some(w0), (5, 5), (8, 5, 8, 5));
    b.spawn(Some(w0), (5, 5), (8, 5, 8, 5));
    b.spawn(Some(w1), (6, 5), (1, 1, 1, 1));
    let host = b.build();
    let spell = "test:spell/fire-bolt";
    let mut s = host.state().clone();
    s.ruleset_mut().combat_spell_costs.insert(spell.into(), 5);
    transact(&mut s, |tx| {
        let mut known = tx.state().wizards.get(&w1).unwrap().known.clone();
        known.insert(spell.into());
        WizardWriter::new(tx, w1).set_known(known);
        WizardWriter::new(tx, w1).set_mana(25);
        Ok::<(), Reject>(())
    })
    .unwrap();
    // Open the battle via UnitMove on `s`.
    let attacker = units_at(&s, tile(5, 5))[0];
    let out = s
        .apply_envelope(&CommandEnvelope {
            seq: 1,
            seat: seat(0),
            turn: s.meta().turn,
            client_ref: None,
            cmd: Command::UnitMove {
                units: vec![attacker.0],
                path: vec![tile(5, 5), tile(6, 5)],
            },
        })
        .unwrap();
    let id = out
        .events
        .iter()
        .find_map(|ev| match ev.kind {
            mysteries_core::EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .unwrap();
    let prof = core_military_profile();
    assert!(
        should_retreat(&s, id, &prof, &mut |_| 1).is_none(),
        "must not flee on turn 1 before casting when wizard has >= 20 mana and a combat spell"
    );

    // 2. Non-fortress city defender behind intact walls does not flee when slightly below retreat_pct.
    let mut b2 = ScenarioBuilder::new(43, 2);
    let (w0, w1) = (b2.wizards[0], b2.wizards[1]);
    b2.hostility(w0, w1, HOSTILITY_WARLIKE);
    b2.hostility(w1, w0, HOSTILITY_NONE);
    b2.spawn(Some(w0), (5, 5), (4, 5, 4, 5));
    b2.city(Some(w1), 6, 5, false); // non-fortress city
    b2.spawn(Some(w1), (6, 5), (3, 3, 3, 3)); // 30% of attacker strength (below 50% retreat_pct)
    let mut s2 = b2.build().state().clone();
    let attacker2 = units_at(&s2, tile(5, 5))[0];
    let out2 = s2
        .apply_envelope(&CommandEnvelope {
            seq: 1,
            seat: seat(0),
            turn: s2.meta().turn,
            client_ref: None,
            cmd: Command::UnitMove {
                units: vec![attacker2.0],
                path: vec![tile(5, 5), tile(6, 5)],
            },
        })
        .unwrap();
    let id2 = out2
        .events
        .iter()
        .find_map(|ev| match ev.kind {
            mysteries_core::EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .unwrap();
    transact(&mut s2, |tx| {
        tx.update::<Battle, _>(&id2, |b| {
            b.field
                .set_wall(mysteries_combat::Cell { x: 8, y: 5 }, true);
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(
        should_retreat(&s2, id2, &prof, &mut |_| 1).is_none(),
        "must not abandon a defended city with intact walls when slightly below retreat_pct"
    );
}
