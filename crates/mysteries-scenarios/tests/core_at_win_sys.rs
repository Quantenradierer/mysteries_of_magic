//! T-126f2 and T-126f3: the win, defeat and system acceptance tests (AT-WIN-01, 02, 04, AT-SYS-01,
//! 02, 04, 05) run on `data/core-content`: the score terms, the gold cap, the autosave interval
//! and Time Stop's upkeep are the Core records, and the expected values are the ATs' own. The
//! UI ATs (AT-WIN-03, 05, AT-SYS-03, AT-NFR-01 and the screens) stay in `excluded.toml`.

use std::collections::BTreeMap;

use mysteries_core::state::{Enchantment, SeatController, TargetRef, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Reject};
use mysteries_modhost::RulesetLock;
use mysteries_persist::setup::{autosave_every, save_slots, setup_catalogue};
use mysteries_persist::{autosave_online_pipeline, initial_state, GameSetup, SaveMeta};
use mysteries_rules_core::score::{score, score_constants_from_values, ScoreInputs};
use mysteries_rules_core::turn_skip::TIME_STOP;
use mysteries_rules_core::UpkeepContent;
use mysteries_scenarios::core_wizards::core_frozen;
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::{EnchId, SeatId, WizardId};

use crate::core_at_dip_ai_evt::{core_new_game, conquest_game, take_fortress};
use crate::core_f_common::constants;

fn ended(events: &[EventKind]) -> Vec<(u32, bool)> {
    events
        .iter()
        .filter_map(|e| match e {
            EventKind::GameEnded {
                wizard, victory, ..
            } => Some((*wizard, *victory)),
            _ => None,
        })
        .collect()
}

#[test]
fn at_win_01_taking_the_last_rival_city_ends_the_game_with_a_victory() {
    let (mut s, _target, w0, w1) = conquest_game(false);
    let out = take_fortress(&mut s);
    let kinds: Vec<EventKind> = out.events.iter().map(|e| e.kind.clone()).collect();
    assert_eq!(ended(&kinds), vec![(w1.0, false), (w0.0, true)]);
    assert!(mysteries_core::outcome::is_ended(&s));
    assert!(mysteries_core::outcome::is_defeated(&s, w1));
}

#[test]
fn at_win_02_losing_the_last_city_is_defeat() {
    let (mut s, target, w0, w1) = conquest_game(false);
    // The rival's attacker takes the human's only city; the human's wizard owns the city instead.
    transact(&mut s, |tx| {
        mysteries_core::state::CityWriter::new(tx, mysteries_std::ids::CityId(target))
            .set_component(
                mysteries_core::state::OWNER.into(),
                mysteries_std::value::Value::Int(i64::from(w0.0)),
            );
        WizardWriter::new(tx, w1).set_option(
            mysteries_core::options::RAZE_CITY.into(),
            mysteries_core::options::OptionValue::Bool(false),
        );
        Ok::<(), Reject>(())
    })
    .unwrap();
    let unit = crate::core_f_common::battle::spawn(&mut s, 1, 1, 1);
    let out = crate::core_f_common::battle::run(
        &mut s,
        1,
        Command::UnitMove {
            units: vec![unit],
            path: (1..=3)
                .map(|x| crate::core_f_common::battle::t(x, 1))
                .collect(),
        },
    )
    .unwrap();
    let kinds: Vec<EventKind> = out.events.iter().map(|e| e.kind.clone()).collect();
    assert_eq!(ended(&kinds), vec![(w0.0, false), (w1.0, true)]);
    assert!(mysteries_core::outcome::is_defeated(&s, w0));
}

#[test]
fn at_win_04_normal_turn_300_fame_20_60_spells_pop_40_two_defeated_scores_1620_or_20_percent() {
    let k = score_constants_from_values(&constants()).expect("the Core score constants");
    let input = ScoreInputs {
        fame: 20,
        spells_known: 60,
        population: 40,
        defeated_wizards: 2,
        fortress_kept: true,
        cast_mastery: false,
        rival_cast_mastery: false,
        turn: 300,
        difficulty: 2,
    };
    let s = score(&k, &input).unwrap();
    // 40 + 60 + 20 + 100 + 1,400.
    assert_eq!((s.raw, s.score, s.percent), (1620, 1620, 20));
}

#[test]
fn at_sys_01_a_saved_game_loads_identical_and_the_slot_count_is_8() {
    let (_profile, setup, mut host) = core_new_game();
    assert_eq!(save_slots(&setup_catalogue(core_frozen().content())), 8);
    for seat in 0..5 {
        let _ = host.turn_ready(SeatId(seat));
    }
    let meta = SaveMeta {
        title: "slot 3".into(),
        saved_at: "2026-12-07T10:00:00Z".into(),
        lock: RulesetLock {
            engine: "0.0.1".into(),
            mods: Vec::new(),
            options: BTreeMap::new(),
        },
    };
    let bytes = mysteries_persist::save(&host, &setup, meta).expect("saves");
    let loaded = mysteries_persist::load(&bytes).expect("loads");
    assert_eq!(loaded.state().hash(), host.state().hash());
    assert_eq!(loaded.log(), host.log());
}

const ONLINE: GameSetup = GameSetup {
    seed: 3,
    width: 30,
    height: 20,
    debug: false,
    new_game: None,
    online: true,
    turn: mysteries_persist::TurnMode::Sequential,
    map_demo: false,
    script_mods: Vec::new(),
};

fn autosave_host(every: u32) -> SessionHost {
    let mut state = initial_state(&ONLINE).expect("starts");
    state.ruleset_mut().autosave_every = every;
    let controllers: BTreeMap<SeatId, ControllerKind> = [
        (SeatId(0), ControllerKind::Remote),
        (SeatId(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut host =
        SessionHost::sequential(state, controllers).with_pipeline(autosave_online_pipeline());
    for n in 0..2 {
        host.submit(
            SeatId(n),
            Command::SetSeat {
                seat: SeatId(n),
                controller: SeatController::RemoteHuman,
            },
        )
        .unwrap();
        host.submit(SeatId(n), Command::CreateWizard { seat: SeatId(n) })
            .unwrap();
    }
    host
}

#[test]
fn at_sys_02_starting_on_turn_3_the_continue_save_is_written_on_turns_4_and_8() {
    let every = autosave_every(&setup_catalogue(core_frozen().content()));
    assert_eq!(every, 4);
    let mut host = autosave_host(every);
    let end = |h: &mut SessionHost| {
        h.turn_ready(SeatId(0)).unwrap();
        h.turn_ready(SeatId(1)).unwrap();
        h.run_end_of_turn().unwrap();
    };
    end(&mut host);
    end(&mut host);
    assert_eq!(host.state().meta().turn, 3);
    assert!(host.continue_saves().is_empty());
    end(&mut host);
    for _ in 4..8 {
        end(&mut host);
    }
    let turns: Vec<u32> = host.continue_saves().iter().map(|c| c.turn).collect();
    assert_eq!(turns, vec![4, 8]);
}

fn upkeep_game() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    for seat in [SeatId(0), SeatId(1)] {
        s.apply(&Command::SetSeat {
            seat,
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat }).unwrap();
    }
    let upkeep = UpkeepContent::new(&constants(), Vec::new(), Vec::new()).unwrap();
    mysteries_rules_core::install_upkeep_phases(&mut s, upkeep);
    s
}

fn phase(s: &mut GameState, name: &str) {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: name.into(),
            rule: name.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
}

#[test]
fn at_sys_04_gold_29990_with_50_income_is_capped_at_30000() {
    let mut s = upkeep_game();
    let w = WizardId(1);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, w).set_gold(29_990 + 50);
        Ok::<(), Reject>(())
    })
    .unwrap();
    phase(&mut s, mysteries_rules_core::upkeep::CAPS);
    assert_eq!(s.wizards.get(&w).unwrap().gold, 30_000);
}

fn cast(s: &mut GameState, caster: WizardId, record: &str, upkeep: i64) -> EnchId {
    transact(s, |tx| {
        Ok::<_, Reject>(tx.create_enchantment(Enchantment {
            target: TargetRef::Wizard(caster),
            caster,
            record: record.into(),
            upkeep,
            cost: 0,
        }))
    })
    .unwrap()
    .0
}

fn mana(s: &GameState, w: WizardId) -> i64 {
    s.wizards.get(&w).unwrap().mana
}

fn set_mana(s: &mut GameState, w: WizardId, m: i64) {
    transact(s, |tx| {
        WizardWriter::new(tx, w).set_mana(m);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn turn(s: &mut GameState) {
    phase(s, mysteries_rules_core::upkeep::UPKEEP);
    phase(s, mysteries_rules_core::phase::TURN_START);
}

#[test]
fn at_sys_05_time_stop_costs_200_a_turn_then_ends_while_rivals_are_skipped() {
    let mut s = upkeep_game();
    let (caster, rival) = (WizardId(1), WizardId(2));
    let upkeep = s.ruleset().time_stop_upkeep;
    assert_eq!(upkeep, 200);
    let ts = cast(&mut s, caster, TIME_STOP, upkeep);
    cast(&mut s, rival, "core:spell/detect-magic", 10);
    set_mana(&mut s, caster, 500);
    set_mana(&mut s, rival, 100);
    turn(&mut s);
    assert_eq!((mana(&s, caster), mana(&s, rival)), (300, 100));
    turn(&mut s);
    assert_eq!((mana(&s, caster), mana(&s, rival)), (100, 100));
    turn(&mut s);
    assert!(s.enchantments.get(&ts).is_none(), "Time Stop ends");
    assert_eq!(mana(&s, caster), 100);
    turn(&mut s);
    assert_eq!(mana(&s, rival), 90, "the rival pays again");
}
