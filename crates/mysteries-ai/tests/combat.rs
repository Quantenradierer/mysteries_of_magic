//! T-094, T-094a, T-094a1 acceptance (CMB-02, CMB-29; AT-CMB-02): the combat AI fights tactical
//! battles to the end, the stronger side wins most of them, Auto hands a human side to it, and a
//! side casts at most one scored spell a combat turn.

use mysteries_ai::battle::next_command;
use mysteries_combat::Act;
use mysteries_core::battle::{AMMO_KEY, COMBAT_END, MELEE_KEY, RANGED_KEY};
use mysteries_core::debug::DebugOp;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{City, Components, SeatController, UnitWriter, WizardWriter, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, TileRef};
use mysteries_rules_core::ai_combat::CombatProfile;
use mysteries_rules_core::setup::FORTRESS;
use mysteries_std::ids::{BattleId, SeatId, WizardId};
use mysteries_std::value::Value;

const PLAIN: u8 = 0;

fn run(s: &mut GameState, seat: u32, cmd: Command) -> Result<mysteries_core::Outcome, Reject> {
    s.apply_envelope(&CommandEnvelope {
        seq: 0,
        seat: SeatId(seat),
        turn: s.meta().turn,
        client_ref: None,
        cmd,
    })
}

fn tile(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, PLAIN, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 6,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        combat_turn_limit: 50,
        xp_per_kill: 2,
        xp_normal_cap: Some(120),
        ..Default::default()
    }
}

/// Two seats, each with a wizard; `human` seats keep the human profile. Core rules installed, and
/// no strategic constants, so every battle is tactical.
fn game(seed: u64, human: [bool; 2]) -> GameState {
    let mut s = GameState::new_debug(seed, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    *s.ruleset_mut() = ruleset();
    mysteries_rules_core::install(&mut s);
    for seat in 0..2u32 {
        let controller = if human[seat as usize] {
            SeatController::LocalHuman
        } else {
            SeatController::AiProfile {
                profile: "test:ai".into(),
            }
        };
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    s
}

fn set(s: &mut GameState, unit: u32, key: &str, value: i64) {
    run(
        s,
        0,
        Command::Debug {
            op: DebugOp::SetUnitComponent {
                unit,
                key: key.into(),
                value,
            },
        },
    )
    .unwrap();
}

/// A stack: figures, hit points, melee, defence, ranged strength.
type Stack = (i64, i64, i64, i64, i64);

fn spawn(s: &mut GameState, seat: u32, x: u16, y: u16, p: Stack) -> u32 {
    let out = run(s, seat, Command::Spawn { x, y }).unwrap();
    let unit = match out.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    };
    for (key, value) in [
        (mysteries_core::battle::FIGURES_KEY, p.0),
        (mysteries_core::battle::HITS_KEY, p.1),
        (MELEE_KEY, p.2),
        (mysteries_core::battle::DEFENCE_KEY, p.3),
        (RANGED_KEY, p.4),
        (AMMO_KEY, if p.4 > 0 { 6 } else { 0 }),
    ] {
        set(s, unit, key, value);
    }
    unit
}

fn battle_of(out: &mysteries_core::Outcome) -> BattleId {
    out.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(BattleId(battle)),
            _ => None,
        })
        .expect("an attack starts a battle")
}

/// Seat 0 attacks seat 1 from (3, 5) onto (5, 5): the attacker's stack and the defender's stack,
/// each a list of stacks (the first of each walks the attack, the others stand with it).
fn open(s: &mut GameState, attackers: &[Stack], defenders: &[Stack]) -> BattleId {
    let mut ids = Vec::new();
    for p in attackers {
        ids.push(spawn(s, 0, 3, 5, *p));
    }
    for p in defenders {
        spawn(s, 1, 5, 5, *p);
    }
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: ids,
            path: vec![tile(3, 5), tile(4, 5), tile(5, 5)],
        },
    )
    .unwrap();
    battle_of(&out)
}

fn wizard(s: &GameState, seat: u32) -> WizardId {
    s.wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(seat))
        .map(|(id, _)| *id)
        .unwrap()
}

/// The seat that acts in the battle now.
fn acting(s: &GameState, id: BattleId) -> Option<SeatId> {
    let b = s.battles.get(&id)?;
    let w = b.sides[usize::from(b.active)].wizard?;
    s.wizards.get(&w).map(|w| w.seat)
}

/// Lets the combat AI play every act until the battle is over. Returns the steps, the casts per
/// combat turn seen, and the winning wizard.
struct Played {
    steps: u32,
    winner: Option<u32>,
    casts: Vec<(u16, u8)>,
}

fn play(s: &mut GameState, id: BattleId, profile: &CombatProfile, only_auto: bool) -> Played {
    let mut steps = 0;
    let mut casts = Vec::new();
    let mut winner = None;
    while s.battles.contains(&id) {
        assert!(steps < 4000, "the battle does not end");
        let b = s.battles.get(&id).unwrap();
        let (turn, side) = (b.turn, b.active);
        if only_auto && !mysteries_core::battle::is_auto(s, id, side) {
            break;
        }
        let seat = acting(s, id).expect("a seat acts");
        let cmd = next_command(s, seat, id, profile).expect("the AI always has a command");
        let cast = matches!(cmd, Command::BattleCast { .. });
        let out = s
            .apply_envelope(&CommandEnvelope {
                seq: 0,
                seat,
                turn: s.meta().turn,
                client_ref: None,
                cmd: cmd.clone(),
            })
            .unwrap_or_else(|e| panic!("the AI sent a refused command {cmd:?}: {e:?}"));
        if cast {
            casts.push((turn, side));
        }
        for e in out.events {
            if let EventKind::BattleEnded { winner: w, .. } = e.kind {
                winner = w;
            }
        }
        steps += 1;
    }
    Played {
        steps,
        winner,
        casts,
    }
}

#[test]
fn at_cmb_29_a_hundred_ai_battles_finish_and_the_stronger_side_wins_most() {
    let mut strong_wins = 0;
    for seed in 0..100u64 {
        let mut s = game(seed, [false, false]);
        // The strong side has two stacks, one an archer; the weak side one. It attacks on even
        // seeds and defends on odd ones.
        let strong: [Stack; 2] = [(3, 3, 3, 1, 0), (2, 2, 2, 1, 3)];
        let weak: [Stack; 1] = [(3, 3, 3, 1, 0)];
        let (attackers, defenders): (&[Stack], &[Stack]) = if seed % 2 == 0 {
            (&strong, &weak)
        } else {
            (&weak, &strong)
        };
        let id = open(&mut s, attackers, defenders);
        let played = play(&mut s, id, &CombatProfile::default(), false);
        assert!(played.steps > 0);
        let winner = played.winner.expect("a wizard side wins");
        let strong_seat = u32::from(seed % 2 != 0);
        // Seat 0 attacks: the strong side is seat 0 on even seeds, seat 1 on odd ones.
        let strong_wizard = wizard(&s, strong_seat).0;
        if winner == strong_wizard {
            strong_wins += 1;
        }
    }
    assert!(
        strong_wins >= 75,
        "the stronger side won {strong_wins} of 100"
    );
}

#[test]
fn the_same_battle_is_played_the_same_way() {
    let play_once = || {
        let mut s = game(5, [false, false]);
        let id = open(&mut s, &[(3, 3, 3, 1, 0)], &[(3, 3, 3, 1, 2)]);
        let played = play(&mut s, id, &CombatProfile::default(), false);
        (played.steps, played.winner, s.hash())
    };
    assert_eq!(play_once(), play_once());
}

#[test]
fn at_cmb_02_with_the_option_off_auto_lets_the_ai_finish_the_battle_for_the_human() {
    // Two humans, the tactical screen open (no pre-battle choice exists).
    let mut s = game(11, [true, true]);
    let id = open(&mut s, &[(3, 3, 4, 1, 0)], &[(2, 2, 2, 1, 0)]);
    assert!(s.battles.contains(&id), "the battle opens for the humans");
    // The AI does nothing for a side the human still leads.
    let first = acting(&s, id).unwrap();
    assert!(!mysteries_core::battle::is_auto(&s, id, 0));
    // Each human presses Auto for their side; the AI then plays both to the end.
    for (seat, side) in [(1u32, 0u8), (0, 1)] {
        run(
            &mut s,
            seat,
            Command::BattleAct {
                battle: id.0,
                act: Act::Auto { side },
            },
        )
        .unwrap();
    }
    assert_eq!(first, SeatId(1));
    let played = play(&mut s, id, &CombatProfile::default(), true);
    assert!(!s.battles.contains(&id), "the battle ended");
    assert!(played.steps > 0 && played.winner.is_some());
}

#[test]
fn auto_for_one_side_stops_when_the_other_human_must_act() {
    let mut s = game(11, [true, true]);
    let id = open(&mut s, &[(3, 3, 4, 1, 0)], &[(2, 2, 2, 1, 0)]);
    run(
        &mut s,
        1,
        Command::BattleAct {
            battle: id.0,
            act: Act::Auto { side: 0 },
        },
    )
    .unwrap();
    // The defender is auto: the AI plays it until it is the attacker's turn, a human's.
    let played = play(&mut s, id, &CombatProfile::default(), true);
    assert!(played.steps > 0);
    let b = s.battles.get(&id).unwrap();
    assert_eq!(b.active, 1);
    assert!(!mysteries_core::battle::is_auto(&s, id, 1));
}

const BOLT: &str = "test:spell/bolt";
const INFERNO: &str = "test:spell/inferno";
const WARD: &str = "test:spell/ward";

/// The AI's wizard (seat 0) knows three spells and has the mana and a fortress to pay for them.
fn caster_game() -> (GameState, BattleId) {
    caster_game_against(&[(2, 12, 1, 0, 0)])
}

fn caster_game_against(foes: &[Stack]) -> (GameState, BattleId) {
    let mut s = game(3, [false, false]);
    let rules = s.ruleset_mut();
    for (spell, cost, effect) in [
        (BOLT, 5, "combat:damage=3"),
        (INFERNO, 10, "combat:damage=8"),
        (WARD, 5, "combat:modifier=unitDefence,1"),
    ] {
        rules.combat_spell_costs.insert(spell.into(), cost);
        rules
            .combat_effects
            .insert(spell.into(), vec![effect.to_string()]);
    }
    let w = wizard(&s, 0);
    let owner = i64::from(w.0);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, w).set_mana(500);
        WizardWriter::new(tx, w).set_known([BOLT, INFERNO, WARD].map(String::from).into());
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(owner));
        c.insert(FORTRESS.into(), Value::Int(1));
        tx.create_city(City { x: 0, y: 0, c });
        Ok::<(), Reject>(())
    })
    .unwrap();
    let id = open(&mut s, &[(2, 6, 1, 0, 0), (2, 6, 1, 0, 0)], foes);
    (s, id)
}

fn weights() -> CombatProfile {
    CombatProfile {
        damage: 10,
        kill: 20,
        buff: 6,
        debuff: 6,
        ability: 4,
        battlefield: 30,
        summon: 3,
        mana: 2,
        defending_pct: 25,
        damaged_pct: 50,
        min_score: 5,
    }
}

#[test]
fn at_cmb_29_the_ai_casts_the_highest_scored_spell_and_one_a_turn() {
    let (mut s, id) = caster_game();
    // The defender (seat 1, no spells) passes; then it is the attacker's turn.
    let d = s.battles.get(&id).unwrap().sides[0].units.clone();
    for unit in d {
        run(
            &mut s,
            1,
            Command::BattleAct {
                battle: id.0,
                act: Act::Done { unit: unit.0 },
            },
        )
        .unwrap();
    }
    assert_eq!(acting(&s, id), Some(SeatId(0)));
    // Inferno: 8 hits at 10 each = 80, less 10 mana at 2 = 60; Bolt 30 - 10 = 20; Ward 6 - 10 < 0.
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    let Command::BattleCast { spell, target, .. } = &cmd else {
        panic!("a cast was expected, got {cmd:?}");
    };
    assert_eq!(spell, INFERNO);
    assert!(target.is_some());
    run(&mut s, 0, cmd).unwrap();
    // The wizard has cast this combat turn: the next command is a unit's act, not a second spell.
    let next = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(matches!(next, Command::BattleAct { .. }), "got {next:?}");
    // With no weights the AI casts nothing.
    let (s2, id2) = caster_game();
    let mut s2 = s2;
    let d = s2.battles.get(&id2).unwrap().sides[0].units.clone();
    for unit in d {
        run(
            &mut s2,
            1,
            Command::BattleAct {
                battle: id2.0,
                act: Act::Done { unit: unit.0 },
            },
        )
        .unwrap();
    }
    let none = next_command(&s2, SeatId(0), id2, &CombatProfile::default()).unwrap();
    assert!(matches!(none, Command::BattleAct { .. }));
}

/// The AI aims Star Fires, its strongest spell here, at the creature it burns and not at the
/// stronger foe it cannot touch.
#[test]
fn the_ai_aims_a_spell_only_at_a_foe_it_can_touch() {
    let (mut s, id) = caster_game_against(&[(6, 2, 1, 0, 0), (1, 10, 1, 0, 0)]);
    let foes = s.battles.get(&id).unwrap().sides[0].units.clone();
    let rules = s.ruleset_mut();
    rules.combat_effects.insert(
        INFERNO.into(),
        vec!["combat:attack=15,single,fantastic,only=core:realm/death".into()],
    );
    rules.unit_type_key = "test:unit/type".into();
    rules
        .unit_realms
        .insert("test:unit/ghoul".into(), "core:realm/death".into());
    transact(&mut s, |tx| {
        UnitWriter::new(tx, foes[1]).set_component(
            "test:unit/type".into(),
            Value::Text("test:unit/ghoul".into()),
        );
        Ok::<(), Reject>(())
    })
    .unwrap();
    for unit in &foes {
        let done = Act::Done { unit: unit.0 };
        run(
            &mut s,
            1,
            Command::BattleAct {
                battle: id.0,
                act: done,
            },
        )
        .unwrap();
    }
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        matches!(&cmd, Command::BattleCast { spell, target, .. }
            if spell == INFERNO && *target == Some(foes[1].0)),
        "got {cmd:?}"
    );
    run(&mut s, 0, cmd).unwrap();
}

#[test]
fn a_whole_battle_casts_at_most_once_per_combat_turn() {
    let (mut s, id) = caster_game();
    let played = play(&mut s, id, &weights(), false);
    assert!(!played.casts.is_empty(), "the AI cast something");
    let mut seen = std::collections::BTreeSet::new();
    for cast in &played.casts {
        assert!(seen.insert(*cast), "two casts by one side in turn {cast:?}");
    }
    let _ = COMBAT_END;
}

#[test]
fn t_809b_a_wall_crusher_walled_in_by_intact_walls_breaches_instead_of_walking() {
    use mysteries_combat::Cell;
    use mysteries_core::battle::CityBattle;
    use mysteries_core::state::BattleWriter;
    use mysteries_rules_core::abilities::WALL_CRUSHER_ID;
    const KNIGHT: &str = "test:unit/knight";
    let mut s = game(5, [false, false]);
    s.ruleset_mut().unit_type_key = mysteries_rules_core::setup::UNIT_TYPE.into();
    s.ruleset_mut().unit_profiles.insert(
        KNIGHT.into(),
        mysteries_core::ruleset::UnitProfile {
            figures: 1,
            hits: 6,
            melee: 3,
            ..Default::default()
        },
    );
    s.ruleset_mut()
        .unit_abilities
        .insert(KNIGHT.into(), vec![WALL_CRUSHER_ID.into()]);
    mysteries_rules_core::combat::install_city_battles(
        &mut s,
        CityBattle {
            block_x: 5,
            block_y: 10,
            block_size: 4,
            walls: "test:building/walls".into(),
            wall_defence: 3,
            city_defence: 3,
            breach_pct: 50,
            breach_ranged_pct: 25,
        },
    );
    let a = spawn(&mut s, 0, 3, 5, (1, 6, 3, 0, 0));
    run(
        &mut s,
        0,
        Command::Debug {
            op: DebugOp::SetUnitType {
                unit: a,
                record: KNIGHT.into(),
            },
        },
    )
    .unwrap();
    let d = spawn(&mut s, 1, 5, 5, (1, 6, 1, 0, 0));
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(3, 5), tile(4, 5), tile(5, 5)],
        },
    )
    .unwrap();
    let id = battle_of(&out);
    run(
        &mut s,
        1,
        Command::BattleAct {
            battle: id.0,
            act: Act::Done { unit: d },
        },
    )
    .unwrap();
    // Wall in every free neighbour of the attacker.
    let b = s.battles.get(&id).unwrap();
    assert_eq!(b.active, 1, "the attacker acts");
    let at = b.combatants[&mysteries_std::ids::UnitId(a)].at;
    let mut field = b.field.clone();
    let others: Vec<Cell> = b.combatants.values().map(|c| c.at).collect();
    for dy in -1i16..=1 {
        for dx in -1i16..=1 {
            let cell = Cell {
                x: u8::try_from(i16::from(at.x) + dx).unwrap_or(0),
                y: u8::try_from(i16::from(at.y) + dy).unwrap_or(0),
            };
            if (dx, dy) != (0, 0) && field.contains(cell) && !others.contains(&cell) {
                field.set_wall(cell, true);
            }
        }
    }
    transact(&mut s, |tx| {
        BattleWriter::new(tx, id).set_field(field);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        matches!(
            cmd,
            Command::BattleAct {
                act: Act::Breach { .. },
                ..
            }
        ),
        "walled in, the Wall Crusher breaches: {cmd:?}"
    );
}

#[test]
fn t822a_hero_casts_combat_spell_from_caster_pool_and_item_charge() {
    use mysteries_core::battle::HERO_MARK;
    use mysteries_core::state::Item;
    use mysteries_rules_core::combat::HERO_MANA;

    const BOLT: &str = "test:spell/fire-bolt";

    let setup_duel = |hero_mana: Option<i64>, item_charges: u32| -> (GameState, BattleId, u32) {
        let mut s = game(7, [false, false]);
        s.ruleset_mut().combat_spell_costs.insert(BOLT.into(), 5);
        s.ruleset_mut()
            .combat_effects
            .insert(BOLT.into(), vec!["combat:attack=6,single".into()]);
        let a = spawn(&mut s, 0, 5, 5, (1, 1, 1, 1, 0));
        let _d = spawn(&mut s, 1, 6, 5, (1, 10, 1, 1, 0));
        let wiz = s
            .wizards
            .iter()
            .find(|(_, w)| w.seat == SeatId(0))
            .map(|(id, _)| *id)
            .unwrap();
        transact(&mut s, |tx| {
            let mut w = mysteries_core::state::UnitWriter::new(tx, mysteries_std::ids::UnitId(a));
            w.set_component(HERO_MARK.into(), Value::Bool(true));
            if let Some(m) = hero_mana {
                w.set_component(HERO_MANA.into(), Value::Int(m));
            }
            if item_charges > 0 {
                tx.create_item(Item {
                    holder: Some(mysteries_std::ids::UnitId(a)),
                    spell: Some(BOLT.into()),
                    charges: item_charges,
                    owner: Some(wiz),
                    ..Default::default()
                });
            } else {
                let mut known = tx.state().wizards.get(&wiz).unwrap().known.clone();
                known.insert(BOLT.into());
                WizardWriter::new(tx, wiz).set_known(known);
            }
            Ok::<(), Reject>(())
        })
        .unwrap();
        let out = run(
            &mut s,
            0,
            Command::UnitMove {
                units: vec![a],
                path: vec![tile(5, 5), tile(6, 5)],
            },
        )
        .unwrap();
        let id = battle_of(&out);
        // Skip defender turn so side 0 (the hero) is active.
        let b = s.battles.get(&id).unwrap().clone();
        if b.active == 0 {
            let def_unit = b.sides[0].units[0].0;
            run(
                &mut s,
                1,
                Command::BattleAct {
                    battle: id.0,
                    act: Act::Done { unit: def_unit },
                },
            )
            .unwrap();
        }
        (s, id, a)
    };

    // 1. Hero with own HERO_MANA pool casts even when wizard has 0 mana.
    let (s, id, hero) = setup_duel(Some(10), 0);
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        matches!(cmd, Command::BattleCast { unit, ref spell, .. } if unit == hero && spell == BOLT),
        "hero cast from HERO_MANA pool: {cmd:?}"
    );

    // 2. Non-caster hero with a charged item casts from item charge without wizard mana.
    let (s, id, hero) = setup_duel(Some(0), 2);
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        matches!(cmd, Command::BattleCast { unit, ref spell, .. } if unit == hero && spell == BOLT),
        "hero cast from held item charge: {cmd:?}"
    );
}

/// a hero is not bound by the wizard's once-per-turn cast limit (CMB-15, HER-07): after
/// the side has already cast this combat turn, the hero still casts.
#[test]
fn a_hero_casts_after_the_side_has_cast_this_combat_turn() {
    use mysteries_core::battle::HERO_MARK;
    use mysteries_rules_core::combat::HERO_MANA;

    const BOLT: &str = "test:spell/t975-bolt";
    let mut s = game(7, [false, false]);
    s.ruleset_mut().combat_spell_costs.insert(BOLT.into(), 5);
    s.ruleset_mut()
        .combat_effects
        .insert(BOLT.into(), vec!["combat:attack=6,single".into()]);
    let a = spawn(&mut s, 0, 5, 5, (1, 1, 1, 1, 0));
    let _d = spawn(&mut s, 1, 6, 5, (1, 10, 1, 1, 0));
    let wiz = s
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .map(|(id, _)| *id)
        .unwrap();
    transact(&mut s, |tx| {
        let mut w = mysteries_core::state::UnitWriter::new(tx, mysteries_std::ids::UnitId(a));
        w.set_component(HERO_MARK.into(), Value::Bool(true));
        w.set_component(HERO_MANA.into(), Value::Int(10));
        let mut known = tx.state().wizards.get(&wiz).unwrap().known.clone();
        known.insert(BOLT.into());
        WizardWriter::new(tx, wiz).set_known(known);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(5, 5), tile(6, 5)],
        },
    )
    .unwrap();
    let id = battle_of(&out);
    // Skip the defender turn so side 0 (the hero) is active.
    let b = s.battles.get(&id).unwrap().clone();
    if b.active == 0 {
        let def_unit = b.sides[0].units[0].0;
        run(
            &mut s,
            1,
            Command::BattleAct {
                battle: id.0,
                act: Act::Done { unit: def_unit },
            },
        )
        .unwrap();
    }
    // The side has cast this combat turn: mark `cast_turn` at the battle's turn.
    let turn = s.battles.get(&id).unwrap().turn;
    transact(&mut s, |tx| {
        tx.update::<mysteries_core::state::Battle, _>(&id, |b| {
            if let Some(side) = b.sides.first_mut() {
                side.cast_turn = turn;
            }
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        matches!(cmd, Command::BattleCast { unit, ref spell, .. } if unit == a && spell == BOLT),
        "the hero casts even after the wizard's cast this turn: {cmd:?}"
    );
}

/// a ground unit does not close on a flyer it cannot fight (CMB-07): with a flyer alone
/// on the field and no walls to breach, it finishes instead of walking under it.
#[test]
fn a_ground_unit_does_not_close_on_a_flyer_it_cannot_strike() {
    use mysteries_rules_core::abilities::FLYING_ID;

    const FLYER: &str = "test:unit/t975-flyer";
    let mut s = game(5, [false, false]);
    s.ruleset_mut().unit_type_key = mysteries_rules_core::setup::UNIT_TYPE.into();
    s.ruleset_mut().unit_profiles.insert(
        FLYER.into(),
        mysteries_core::ruleset::UnitProfile {
            figures: 1,
            hits: 6,
            melee: 3,
            ..Default::default()
        },
    );
    s.ruleset_mut()
        .unit_abilities
        .insert(FLYER.into(), vec![FLYING_ID.into()]);
    let a = spawn(&mut s, 0, 3, 5, (1, 6, 3, 0, 0)); // ground, melee only
    let f = spawn(&mut s, 1, 6, 5, (1, 6, 3, 0, 0)); // flyer, melee only
    run(
        &mut s,
        0,
        Command::Debug {
            op: DebugOp::SetUnitType {
                unit: f,
                record: FLYER.into(),
            },
        },
    )
    .unwrap();
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(3, 5), tile(4, 5), tile(5, 5), tile(6, 5)],
        },
    )
    .unwrap();
    let id = battle_of(&out);
    // Move the flyer away so a naive approach would path toward it.
    transact(&mut s, |tx| {
        tx.update::<mysteries_core::state::Battle, _>(&id, |b| {
            if let Some(c) = b.combatants.get_mut(&mysteries_std::ids::UnitId(f)) {
                c.at = mysteries_combat::Cell { x: 15, y: 5 };
            }
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    // Let the defender pass until the ground unit's side acts.
    let mut steps = 0;
    while s.battles.get(&id).is_some_and(|b| b.active == 0) && steps < 4 {
        let b = s.battles.get(&id).unwrap().clone();
        let def_unit = b.sides[usize::from(b.active)].units[0].0;
        let seat = acting(&s, id).unwrap();
        run(
            &mut s,
            seat.0,
            Command::BattleAct {
                battle: id.0,
                act: Act::Done { unit: def_unit },
            },
        )
        .unwrap();
        steps += 1;
    }
    assert_eq!(acting(&s, id), Some(SeatId(0)), "the ground unit acts");
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        matches!(
            &cmd,
            Command::BattleAct {
                act: Act::Done { unit },
                ..
            } if *unit == a
        ),
        "nothing fightable and no walls: the ground unit finishes, not walks at the flyer: {cmd:?}"
    );
}

#[test]
fn does_not_recast_active_unit_buff_or_battlefield_enchantment() {
    use mysteries_core::state::{Enchantment, TargetRef};

    const BUFF: &str = "test:spell/holy-armor";
    const FIELD: &str = "test:spell/prayer";

    let mut s = game(11, [false, false]);
    s.ruleset_mut().combat_spell_costs.insert(BUFF.into(), 5);
    s.ruleset_mut()
        .combat_effects
        .insert(BUFF.into(), vec!["combat:modifier=armour,2".into()]);
    s.ruleset_mut().combat_spell_costs.insert(FIELD.into(), 5);
    s.ruleset_mut()
        .combat_effects
        .insert(FIELD.into(), vec!["combat:battlefield".into()]);

    let a = spawn(&mut s, 0, 5, 5, (1, 10, 2, 1, 0));
    let _d = spawn(&mut s, 1, 7, 5, (1, 10, 2, 1, 0));
    let wiz = wizard(&s, 0);
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(5, 5), tile(6, 5), tile(7, 5)],
        },
    )
    .unwrap();
    let id = battle_of(&out);
    // Let side 0 act.
    let b = s.battles.get(&id).unwrap().clone();
    if b.active == 0 {
        let def_unit = b.sides[0].units[0].0;
        run(
            &mut s,
            1,
            Command::BattleAct {
                battle: id.0,
                act: Act::Done { unit: def_unit },
            },
        )
        .unwrap();
    }
    let site = s.battles.get(&id).unwrap().site;
    transact(&mut s, |tx| {
        let mut known = tx.state().wizards.get(&wiz).unwrap().known.clone();
        known.insert(BUFF.into());
        known.insert(FIELD.into());
        WizardWriter::new(tx, wiz).set_known(known);
        WizardWriter::new(tx, wiz).set_mana(50);
        tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(mysteries_std::ids::UnitId(a)),
            caster: wiz,
            record: BUFF.into(),
            upkeep: 0,
            cost: 5,
        });
        tx.create_enchantment(Enchantment {
            target: TargetRef::Tile(site),
            caster: wiz,
            record: FIELD.into(),
            upkeep: 0,
            cost: 5,
        });
        Ok::<(), Reject>(())
    })
    .unwrap();

    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        !matches!(cmd, Command::BattleCast { .. }),
        "already-active buff and battlefield enchantment must not be re-cast: {cmd:?}"
    );
}

#[test]
fn caster_unit_skips_mana_pool_units_as_wizard_proxy() {
    use mysteries_core::battle::MANA_KEY;

    const BOLT: &str = "test:spell/fire-bolt";

    let mut s = game(12, [false, false]);
    s.ruleset_mut().combat_spell_costs.insert(BOLT.into(), 5);
    s.ruleset_mut()
        .combat_effects
        .insert(BOLT.into(), vec!["combat:attack=8,single".into()]);

    let magician = spawn(&mut s, 0, 5, 5, (1, 2, 1, 1, 0));
    set(&mut s, magician, MANA_KEY, 10);
    let grunt = spawn(&mut s, 0, 5, 5, (1, 10, 1, 1, 0));
    let _d = spawn(&mut s, 1, 6, 5, (1, 10, 1, 1, 0));
    let wiz = wizard(&s, 0);
    let owner = i64::from(wiz.0);
    transact(&mut s, |tx| {
        let mut known = tx.state().wizards.get(&wiz).unwrap().known.clone();
        known.insert(BOLT.into());
        WizardWriter::new(tx, wiz).set_known(known);
        WizardWriter::new(tx, wiz).set_mana(500);
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(owner));
        c.insert(FORTRESS.into(), Value::Int(1));
        tx.create_city(City { x: 0, y: 0, c });
        Ok::<(), Reject>(())
    })
    .unwrap();
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![magician, grunt],
            path: vec![tile(5, 5), tile(6, 5)],
        },
    )
    .unwrap();
    let id = battle_of(&out);
    let b = s.battles.get(&id).unwrap().clone();
    if b.active == 0 {
        let def_unit = b.sides[0].units[0].0;
        run(
            &mut s,
            1,
            Command::BattleAct {
                battle: id.0,
                act: Act::Done { unit: def_unit },
            },
        )
        .unwrap();
    }
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        matches!(cmd, Command::BattleCast { unit, .. } if unit == grunt),
        "wizard spell must proxy through non-mana-pool unit ({grunt}), not magician ({magician}): {cmd:?}"
    );
}

#[test]
fn multi_turn_approach_paths_around_wall_beyond_single_turn_moves() {
    let mut s = game(13, [false, false]);
    let a = spawn(&mut s, 0, 3, 5, (1, 6, 3, 0, 0));
    let d = spawn(&mut s, 1, 6, 5, (1, 6, 3, 0, 0));
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(3, 5), tile(4, 5), tile(5, 5), tile(6, 5)],
        },
    )
    .unwrap();
    let id = battle_of(&out);
    // Build a vertical wall at x = 8 from y = 2 to y = 7, leaving an opening at y = 1 and y = 8.
    // Place attacker at (7, 5) with only 2 moves (4 half-points) and defender at (9, 5).
    // A single-turn-capped Dijkstra cannot reach around y=1/y=8 and stalls; multi-turn Dijkstra
    // walks toward the gap.
    transact(&mut s, |tx| {
        tx.update::<mysteries_core::state::Battle, _>(&id, |b| {
            for y in 2..=7 {
                b.field.set_wall(mysteries_combat::Cell { x: 8, y }, true);
            }
            if let Some(c) = b.combatants.get_mut(&mysteries_std::ids::UnitId(a)) {
                c.at = mysteries_combat::Cell { x: 7, y: 5 };
                c.moves = 4;
            }
            if let Some(c) = b.combatants.get_mut(&mysteries_std::ids::UnitId(d)) {
                c.at = mysteries_combat::Cell { x: 9, y: 5 };
            }
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    let b = s.battles.get(&id).unwrap().clone();
    if b.active == 0 {
        let def_unit = b.sides[0].units[0].0;
        run(
            &mut s,
            1,
            Command::BattleAct {
                battle: id.0,
                act: Act::Done { unit: def_unit },
            },
        )
        .unwrap();
    }
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        matches!(
            &cmd,
            Command::BattleAct {
                act: Act::Move { unit, path },
                ..
            } if *unit == a && path.len() >= 2 && path.last().unwrap().y != 5
        ),
        "ground unit must path around the wall toward the gap instead of stalling: {cmd:?}"
    );
}

#[test]
fn hero_prefers_free_adjacent_kill_over_mediocre_spell_and_prices_item_charge_free() {
    use mysteries_core::battle::HERO_MARK;
    use mysteries_core::state::Item;
    use mysteries_rules_core::combat::HERO_MANA;

    const BUFF: &str = "test:spell/tiny-buff";
    const BOLT: &str = "test:spell/expensive-bolt";

    // 1. Free adjacent kill beats a mediocre buff (score < 50).
    let mut s = game(14, [false, false]);
    s.ruleset_mut().combat_spell_costs.insert(BUFF.into(), 1);
    s.ruleset_mut()
        .combat_effects
        .insert(BUFF.into(), vec!["combat:modifier=armour,1".into()]);
    let hero = spawn(&mut s, 0, 5, 5, (1, 10, 8, 1, 0));
    let _weak_foe = spawn(&mut s, 1, 6, 5, (1, 1, 1, 1, 0));
    let wiz = wizard(&s, 0);
    transact(&mut s, |tx| {
        let mut w = mysteries_core::state::UnitWriter::new(tx, mysteries_std::ids::UnitId(hero));
        w.set_component(HERO_MARK.into(), Value::Bool(true));
        w.set_component(HERO_MANA.into(), Value::Int(10));
        let mut known = tx.state().wizards.get(&wiz).unwrap().known.clone();
        known.insert(BUFF.into());
        WizardWriter::new(tx, wiz).set_known(known);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![hero],
            path: vec![tile(5, 5), tile(6, 5)],
        },
    )
    .unwrap();
    let id = battle_of(&out);
    transact(&mut s, |tx| {
        tx.update::<mysteries_core::state::Battle, _>(&id, |b| {
            let hc = b
                .combatants
                .get(&mysteries_std::ids::UnitId(hero))
                .unwrap()
                .at;
            let dc = b.combatants.values_mut().find(|c| c.at != hc).unwrap();
            dc.at = mysteries_combat::Cell {
                x: hc.x.saturating_sub(1),
                y: hc.y,
            };
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    let b = s.battles.get(&id).unwrap().clone();
    if b.active == 0 {
        let def_unit = b.sides[0].units[0].0;
        run(
            &mut s,
            1,
            Command::BattleAct {
                battle: id.0,
                act: Act::Done { unit: def_unit },
            },
        )
        .unwrap();
    }
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        matches!(
            &cmd,
            Command::BattleAct {
                act: Act::Melee { unit, .. },
                ..
            } if *unit == hero
        ),
        "hero with free adjacent kill must melee instead of casting mediocre buff: {cmd:?}"
    );

    // 2. Item charge is priced at 0 mana so an expensive spell on an item still casts.
    let mut s2 = game(15, [false, false]);
    s2.ruleset_mut().combat_spell_costs.insert(BOLT.into(), 50);
    s2.ruleset_mut()
        .combat_effects
        .insert(BOLT.into(), vec!["combat:attack=6,single".into()]);
    let hero2 = spawn(&mut s2, 0, 5, 5, (1, 1, 1, 1, 0));
    let _tough_foe = spawn(&mut s2, 1, 6, 5, (1, 20, 1, 1, 0));
    let wiz2 = wizard(&s2, 0);
    transact(&mut s2, |tx| {
        let mut w = mysteries_core::state::UnitWriter::new(tx, mysteries_std::ids::UnitId(hero2));
        w.set_component(HERO_MARK.into(), Value::Bool(true));
        tx.create_item(Item {
            holder: Some(mysteries_std::ids::UnitId(hero2)),
            spell: Some(BOLT.into()),
            charges: 1,
            owner: Some(wiz2),
            ..Default::default()
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    let out2 = run(
        &mut s2,
        0,
        Command::UnitMove {
            units: vec![hero2],
            path: vec![tile(5, 5), tile(6, 5)],
        },
    )
    .unwrap();
    let id2 = battle_of(&out2);
    let b2 = s2.battles.get(&id2).unwrap().clone();
    if b2.active == 0 {
        let def_unit = b2.sides[0].units[0].0;
        run(
            &mut s2,
            1,
            Command::BattleAct {
                battle: id2.0,
                act: Act::Done { unit: def_unit },
            },
        )
        .unwrap();
    }
    let cmd2 = next_command(&s2, SeatId(0), id2, &weights()).unwrap();
    assert!(
        matches!(cmd2, Command::BattleCast { unit, ref spell, .. } if unit == hero2 && spell == BOLT),
        "item charge must not be penalized by mana cost: {cmd2:?}"
    );
}

#[test]
fn skips_heal_without_wounds_drain_without_ammo_and_immune_targets() {
    use mysteries_rules_core::abilities::MAGIC_IMMUNITY_ID;

    const HEAL: &str = "test:spell/heal";
    const DRAIN: &str = "test:spell/rotted-wood";
    const BOLT: &str = "test:spell/fire-bolt";
    const IMMUNE_REC: &str = "test:unit/golem";

    let mut s = game(16, [false, false]);
    s.ruleset_mut().unit_type_key = mysteries_rules_core::setup::UNIT_TYPE.into();
    s.ruleset_mut().unit_profiles.insert(
        IMMUNE_REC.into(),
        mysteries_core::ruleset::UnitProfile {
            figures: 1,
            hits: 10,
            melee: 3,
            ..Default::default()
        },
    );
    s.ruleset_mut()
        .unit_abilities
        .insert(IMMUNE_REC.into(), vec![MAGIC_IMMUNITY_ID.into()]);
    s.ruleset_mut().combat_spell_costs.insert(HEAL.into(), 2);
    s.ruleset_mut()
        .combat_effects
        .insert(HEAL.into(), vec!["combat:heal=5".into()]);
    s.ruleset_mut().combat_spell_costs.insert(DRAIN.into(), 2);
    s.ruleset_mut()
        .combat_effects
        .insert(DRAIN.into(), vec!["combat:drain-ammo".into()]);
    s.ruleset_mut().combat_spell_costs.insert(BOLT.into(), 2);
    s.ruleset_mut()
        .combat_effects
        .insert(BOLT.into(), vec!["combat:attack=8,single".into()]);

    let a = spawn(&mut s, 0, 5, 5, (1, 10, 2, 1, 0));
    let d = spawn(&mut s, 1, 6, 5, (1, 10, 3, 0, 0));
    run(
        &mut s,
        1,
        Command::Debug {
            op: DebugOp::SetUnitType {
                unit: d,
                record: IMMUNE_REC.into(),
            },
        },
    )
    .unwrap();
    let wiz = wizard(&s, 0);
    transact(&mut s, |tx| {
        let mut known = tx.state().wizards.get(&wiz).unwrap().known.clone();
        known.insert(HEAL.into());
        known.insert(DRAIN.into());
        known.insert(BOLT.into());
        WizardWriter::new(tx, wiz).set_known(known);
        WizardWriter::new(tx, wiz).set_mana(50);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path: vec![tile(5, 5), tile(6, 5)],
        },
    )
    .unwrap();
    let id = battle_of(&out);
    let b = s.battles.get(&id).unwrap().clone();
    if b.active == 0 {
        let def_unit = b.sides[0].units[0].0;
        run(
            &mut s,
            1,
            Command::BattleAct {
                battle: id.0,
                act: Act::Done { unit: def_unit },
            },
        )
        .unwrap();
    }
    let cmd = next_command(&s, SeatId(0), id, &weights()).unwrap();
    assert!(
        !matches!(cmd, Command::BattleCast { .. }),
        "must not cast heal (0 wounds), drain-ammo (0 ammo), or bolt on magic-immune target: {cmd:?}"
    );
}
