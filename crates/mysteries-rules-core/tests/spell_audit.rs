//! Integration tests for all spells wired/fixed during the 214-spell audit.

use std::collections::BTreeMap;

use mysteries_combat::{Cell, Combatant, Field};
use mysteries_core::battle::{battle_move_points, CombatLevels, MANA_KEY};
use mysteries_core::ruleset::{EnchantBonus, UnitProfile};
use mysteries_core::state::{
    Battle, BattleKind, BattleSide, Enchantment, GameState, SeatController, TargetRef, Unit,
    UnitWriter, WizardWriter,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, Reject};
use mysteries_map::TileRef;
use mysteries_rules::StatId;
use mysteries_rules_core::battle_enchant::{
    blur_active, defense_bonus_vs, mass_invisibility, metal_fires_weapon, modifiers,
    resistance_bonus, BLACK_PRAYER_SPELL, BLESS_SPELL, BLUR_SPELL, ELDRITCH_WEAPON_SPELL,
    ELEMENTAL_ARMOR_SPELL, ENTANGLE_SPELL, HIGH_PRAYER_SPELL, MANA_LEAK_SPELL,
    MASS_INVISIBILITY_SPELL, METAL_FIRES_SPELL, PRAYER_SPELL, RESIST_ELEMENTS_SPELL, TERROR_SPELL,
};
use mysteries_rules_core::combat::{
    install_combat_levels, TO_BLOCK, TO_HIT, UNIT_DEFENCE, UNIT_MELEE, UNIT_RANGED,
};
use mysteries_rules_core::combat_spell::CombatEffect;
use mysteries_rules_core::combat_spells::{mud, resistance_against, turn_start, Cast};
use mysteries_rules_core::experience::combat_level;
use mysteries_rules_core::overland_spells::{install, parse, Wiring};
use mysteries_std::ids::{BattleId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

const W1: WizardId = WizardId(1);
const W2: WizardId = WizardId(2);
const SITE: TileRef = TileRef {
    plane: 0,
    x: 5,
    y: 5,
};

fn base_state() -> GameState {
    let mut s = GameState::new(11, 20, 20);
    for seat in [SeatId(0), SeatId(1)] {
        s.apply(&Command::SetSeat {
            seat,
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat }).unwrap();
    }
    s.ruleset_mut().unit_type_key = "type".into();
    s.ruleset_mut().unit_profiles.insert(
        "core:unit/swordsmen".into(),
        UnitProfile {
            melee: 3,
            ranged: 0,
            defence: 3,
            resistance: 5,
            hits: 2,
            figures: 4,
            ..Default::default()
        },
    );
    s.ruleset_mut().unit_profiles.insert(
        "core:unit/hell-hounds".into(),
        UnitProfile {
            melee: 3,
            ranged: 0,
            defence: 2,
            resistance: 4,
            hits: 2,
            figures: 4,
            ..Default::default()
        },
    );
    s.ruleset_mut().unit_realms.insert(
        "core:unit/hell-hounds".into(),
        "core:realm/chaos".into(),
    );
    s
}

fn spawn_unit(s: &mut GameState, owner: WizardId, record: &str, at: TileRef) -> UnitId {
    let mut c = BTreeMap::new();
    c.insert("type".into(), Value::Text(record.into()));
    c.insert("plane".into(), Value::Int(i64::from(at.plane)));
    transact(s, |tx| {
        Ok::<_, Reject>(tx.create_unit(Unit {
            owner: Some(owner),
            x: at.x,
            y: at.y,
            moves_left: 2,
            c,
        }))
    })
    .unwrap()
    .0
}

fn add_enchant(s: &mut GameState, caster: WizardId, target: TargetRef, record: &str) {
    transact(s, |tx| {
        tx.create_enchantment(Enchantment {
            target,
            caster,
            record: record.into(),
            upkeep: 0,
            cost: 10,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
}

fn open_battle(s: &mut GameState, u1: UnitId, u2: UnitId) -> BattleId {
    let mut combatants = BTreeMap::new();
    combatants.insert(
        u1,
        Combatant {
            at: Cell { x: 2, y: 2 },
            moves: 4,
            waiting: false,
            done: false,
            figures: 4,
            wounds: 0,
            hits: 2,
            melee: 3,
            defence: 3,
            to_hit: 0,
            to_block: 0,
            ammo: 4,
            struck: false,
        },
    );
    combatants.insert(
        u2,
        Combatant {
            at: Cell { x: 3, y: 2 },
            moves: 8,
            waiting: false,
            done: false,
            figures: 4,
            wounds: 0,
            hits: 2,
            melee: 3,
            defence: 3,
            to_hit: 0,
            to_block: 0,
            ammo: 4,
            struck: false,
        },
    );
    transact(s, |tx| {
        Ok::<_, Reject>(tx.create_battle(Battle {
            site: SITE,
            kind: BattleKind::Field,
            field: Field::uniform(16, 12, 0),
            sides: [
                BattleSide {
                    wizard: Some(W1),
                    units: vec![u1],
                    cast_turn: 0,
                },
                BattleSide {
                    wizard: Some(W2),
                    units: vec![u2],
                    cast_turn: 0,
                },
            ],
            turn: 1,
            active: 0,
            combatants,
        }))
    })
    .unwrap()
    .0
}

fn sum_stat(mods: &[mysteries_rules::Modifier], stat: StatId) -> i64 {
    mods.iter()
        .filter(|m| m.stat == stat)
        .map(|m| m.operand.to_int(mysteries_std::fixed::Rounding::Trunc))
        .sum()
}

#[test]
fn haste_doubles_overland_and_combat_moves() {
    let mut s = base_state();
    let u = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let base_battle = battle_move_points(&s, u);
    let base_overland = mysteries_core::units::full_move_points(&s, u);
    add_enchant(&mut s, W1, TargetRef::Unit(u), "core:spell/haste");
    assert_eq!(battle_move_points(&s, u), base_battle * 2);
    assert_eq!(
        mysteries_core::units::full_move_points(&s, u),
        base_overland * 2
    );
}

#[test]
fn haste_allows_two_melee_attacks_per_turn() {
    let mut s = base_state();
    s.ruleset_mut().move_points = 4;
    s.battle_rules_mut().register_melee(
        mysteries_core::battle::MELEE_RULE,
        mysteries_rules_core::combat::roll_strike,
    );
    s.battle_rules_mut().register_action_cost(
        mysteries_core::battle::ACTION_COST_RULE,
        mysteries_rules_core::combat::action_cost,
    );
    s.battle_rules_mut().register_end(
        mysteries_core::battle::COMBAT_END,
        mysteries_rules_core::combat::end_battle,
    );
    let u1 = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let u2 = spawn_unit(&mut s, W2, "core:unit/swordsmen", SITE);
    add_enchant(&mut s, W1, TargetRef::Unit(u1), "core:spell/haste");
    let b = open_battle(&mut s, u1, u2);
    // Give both units plenty of hits so neither dies in two strikes, and place them adjacent.
    let mut combatants = s.battles.get(&b).unwrap().combatants.clone();
    combatants.get_mut(&u1).unwrap().hits = 200;
    combatants.get_mut(&u1).unwrap().moves = battle_move_points(&s, u1);
    combatants.get_mut(&u1).unwrap().at = Cell { x: 4, y: 4 };
    combatants.get_mut(&u2).unwrap().hits = 200;
    combatants.get_mut(&u2).unwrap().at = Cell { x: 4, y: 5 };
    transact(&mut s, |tx| {
        mysteries_core::state::BattleWriter::new(tx, b).set_combatants(combatants);
        Ok::<_, Reject>(())
    })
    .unwrap();

    let strike = Command::BattleAct {
        battle: b.0,
        act: mysteries_combat::Act::Melee {
            unit: u1.0,
            target: u2.0,
        },
    };
    let full = battle_move_points(&s, u1);
    s.apply(&strike).expect("first melee succeeds");
    assert_eq!(s.battles.get(&b).unwrap().combatants[&u1].moves, full / 2);

    s.apply(&strike)
        .expect("second melee succeeds while hasted");
    assert_eq!(s.battles.get(&b).unwrap().combatants[&u1].moves, 0);

    assert!(
        s.apply(&strike).is_err(),
        "third melee must be rejected once moves reach 0"
    );
}

#[test]
fn mind_storm_reduces_melee_ranged_defence_and_resistance() {
    let mut s = base_state();
    s.ruleset_mut().enchant_modifiers.insert(
        "core:spell/mind-storm".into(),
        vec![
            EnchantBonus {
                stat: "unitMelee".into(),
                amount: -5,
            },
            EnchantBonus {
                stat: "unitRanged".into(),
                amount: -5,
            },
            EnchantBonus {
                stat: "unitDefence".into(),
                amount: -5,
            },
            EnchantBonus {
                stat: "resistance".into(),
                amount: -5,
            },
        ],
    );
    let u1 = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let base_res = resistance_against(&s, u1, "core:realm/sorcery", 0);
    add_enchant(&mut s, W2, TargetRef::Unit(u1), "core:spell/mind-storm");

    let m1 = mysteries_rules_core::combat::unit_enchant_modifiers(&s, u1);
    assert_eq!(sum_stat(&m1, UNIT_MELEE), -5);
    assert_eq!(sum_stat(&m1, UNIT_RANGED), -5);
    assert_eq!(sum_stat(&m1, UNIT_DEFENCE), -5);
    assert_eq!(
        resistance_against(&s, u1, "core:realm/sorcery", 0),
        base_res - 5
    );
}

#[test]
fn flight_raises_overland_and_combat_moves_to_at_least_three() {
    let mut s = base_state();
    s.ruleset_mut().enchant_rules.insert(
        "core:spell/flight".into(),
        [("unit:flying".into(), 1)].into_iter().collect(),
    );
    s.ruleset_mut().unit_movement.insert(
        "core:unit/swordsmen".into(),
        mysteries_core::ruleset::UnitMovement {
            profile: "walking".into(),
            capacity: 0,
            moves: Some(2),
        },
    );
    // 1 MP (2 half-points) -> raised to 3 MP (6 half-points).
    let slow = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    assert_eq!(mysteries_core::units::full_move_points(&s, slow), 2);
    assert_eq!(battle_move_points(&s, slow), 2);
    add_enchant(&mut s, W1, TargetRef::Unit(slow), "core:spell/flight");
    assert_eq!(mysteries_core::units::full_move_points(&s, slow), 6);
    assert_eq!(battle_move_points(&s, slow), 6);

    // 4 MP (8 half-points) -> stays at 4 MP (8 half-points).
    s.ruleset_mut().unit_movement.insert(
        "core:unit/fast".into(),
        mysteries_core::ruleset::UnitMovement {
            profile: "walking".into(),
            capacity: 0,
            moves: Some(8),
        },
    );
    let fast = spawn_unit(&mut s, W1, "core:unit/fast", SITE);
    add_enchant(&mut s, W1, TargetRef::Unit(fast), "core:spell/flight");
    assert_eq!(mysteries_core::units::full_move_points(&s, fast), 8);
    assert_eq!(battle_move_points(&s, fast), 8);
}

#[test]
fn heroism_lifts_normal_unit_to_elite_level() {
    let mut s = base_state();
    install_combat_levels(
        &mut s,
        CombatLevels {
            thresholds: [20, 60, 120],
            hero_thresholds: [i64::MAX; 8],
            bonus: vec![Default::default(); 6],
            hero_bonus: vec![Default::default(); 9],
        },
    );
    let u = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let levels = s.battle_rules().levels().unwrap().clone();
    assert_eq!(combat_level(&levels, &s, u), 0);
    add_enchant(&mut s, W1, TargetRef::Unit(u), "core:spell/heroism");
    assert_eq!(combat_level(&levels, &s, u), 3);
}

#[test]
fn chaos_channels_grants_permanent_mutation() {
    let mut s = base_state();
    let u = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let eff = parse("overland:chaosChannels", &|_| None, &|_| None)
        .unwrap()
        .unwrap();
    install(
        &mut s,
        &Wiring::default(),
        &[("core:spell/chaos-channels".into(), eff)],
    );
    let opt = format!("unit:{}", u.0);
    for _ in 0..3 {
        let handler = s
            .phase_rules()
            .spell_effect("core:spell/chaos-channels")
            .unwrap();
        transact(&mut s, |tx| handler(tx, W1, Some(&opt))).unwrap();
    }
    let unit = s.units.get(&u).unwrap();
    let abilities = mysteries_rules_core::experience::held_abilities(&s, unit);
    assert!(abilities
        .iter()
        .any(|a| a == mysteries_rules_core::abilities::FLYING_ID));
    assert!(abilities
        .iter()
        .any(|a| a == mysteries_rules_core::abilities::BREATH_ID));
    assert_eq!(
        unit.c
            .get(mysteries_rules_core::combat_effects::DEMON_SKIN_KEY),
        Some(&Value::Bool(true))
    );
    let handler = s
        .phase_rules()
        .spell_effect("core:spell/chaos-channels")
        .unwrap();
    assert!(matches!(
        transact(&mut s, |tx| handler(tx, W1, Some(&opt))),
        Err(Reject::AlreadyInEffect(_))
    ));
}

#[test]
fn bless_resist_elements_and_elemental_armor_conditional_bonuses() {
    let mut s = base_state();
    let u = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    add_enchant(&mut s, W1, TargetRef::Unit(u), BLESS_SPELL);
    add_enchant(&mut s, W1, TargetRef::Unit(u), RESIST_ELEMENTS_SPELL);
    add_enchant(&mut s, W1, TargetRef::Unit(u), ELEMENTAL_ARMOR_SPELL);

    assert_eq!(resistance_against(&s, u, "core:realm/death", 0), 8);
    assert_eq!(resistance_against(&s, u, "core:realm/chaos", 0), 21);
    assert_eq!(resistance_against(&s, u, "core:realm/nature", 0), 18);
    assert_eq!(resistance_against(&s, u, "core:realm/life", 0), 5);

    assert_eq!(
        defense_bonus_vs(&s, u, Some("core:realm/death"), None),
        3
    );
    assert_eq!(
        defense_bonus_vs(&s, u, Some("core:realm/chaos"), None),
        16
    );
    assert_eq!(
        defense_bonus_vs(&s, u, Some("core:realm/nature"), None),
        13
    );
    assert_eq!(defense_bonus_vs(&s, u, Some("core:realm/life"), None), 0);
}

#[test]
fn resist_magic_and_eldritch_weapon() {
    let mut s = base_state();
    s.ruleset_mut().enchant_modifiers.insert(
        "core:spell/resist-magic".into(),
        vec![EnchantBonus {
            stat: "resistance".into(),
            amount: 5,
        }],
    );
    let u = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    add_enchant(&mut s, W1, TargetRef::Unit(u), "core:spell/resist-magic");
    add_enchant(&mut s, W1, TargetRef::Unit(u), ELDRITCH_WEAPON_SPELL);
    assert_eq!(resistance_against(&s, u, "core:realm/sorcery", 0), 10);
    assert!(mysteries_rules_core::battle_enchant::has_unit_enchant(
        &s,
        u,
        ELDRITCH_WEAPON_SPELL
    ));
}

#[test]
fn battlefield_enchantments_prayer_high_prayer_black_prayer_metal_fires_blur_mass_invis() {
    let mut s = base_state();
    let u1 = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let u2 = spawn_unit(&mut s, W2, "core:unit/hell-hounds", SITE);
    let b = open_battle(&mut s, u1, u2);

    add_enchant(&mut s, W1, TargetRef::Tile(SITE), PRAYER_SPELL);
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), HIGH_PRAYER_SPELL);
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), BLACK_PRAYER_SPELL);
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), METAL_FIRES_SPELL);
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), MASS_INVISIBILITY_SPELL);
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), BLUR_SPELL);

    let m1 = modifiers(&s, b, u1);
    assert_eq!(sum_stat(&m1, TO_HIT), 30);
    assert_eq!(sum_stat(&m1, TO_BLOCK), 30);
    assert_eq!(sum_stat(&m1, UNIT_DEFENCE), 2);
    assert_eq!(sum_stat(&m1, UNIT_MELEE), 1);
    assert_eq!(sum_stat(&m1, UNIT_RANGED), 1);
    assert_eq!(resistance_bonus(&s, u1, "core:realm/death"), 3);
    assert!(metal_fires_weapon(&s, u1));
    assert!(mass_invisibility(&s, u1));
    assert!(blur_active(&s, b, u1));

    let m2 = modifiers(&s, b, u2);
    assert_eq!(sum_stat(&m2, UNIT_MELEE), -2);
    assert_eq!(sum_stat(&m2, UNIT_RANGED), -2);
    assert_eq!(sum_stat(&m2, UNIT_DEFENCE), -2);
    assert_eq!(resistance_bonus(&s, u2, "core:realm/death"), -2);
    assert!(!metal_fires_weapon(&s, u2));
    assert!(!mass_invisibility(&s, u2));
    assert!(!blur_active(&s, b, u2));
}

#[test]
fn earth_to_mud_entangle_mana_leak_and_terror() {
    let mut s = base_state();
    let u1 = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let u2 = spawn_unit(&mut s, W2, "core:unit/swordsmen", SITE);
    transact(&mut s, |tx| {
        UnitWriter::new(tx, u2).set_component(MANA_KEY.into(), Value::Int(12));
        WizardWriter::new(tx, W1).set_mana(100);
        WizardWriter::new(tx, W2).set_mana(20);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let b = open_battle(&mut s, u1, u2);

    assert_eq!(CombatEffect::parse("combat:mud"), Some(CombatEffect::Mud));

    // Switch active side to 1 (W2) and test Entangle + Mana Leak + Terror in turn_start.
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), ENTANGLE_SPELL);
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), MANA_LEAK_SPELL);
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), TERROR_SPELL);
    transact(&mut s, |tx| {
        mysteries_core::state::BattleWriter::new(tx, b).set_active(1);
        turn_start(tx, b)
    })
    .unwrap();
    let c2 = s.battles.get(&b).unwrap().combatants.get(&u2).unwrap();
    assert!(c2.moves <= 2, "entangle should reduce moves from 8 to <=2");
    assert_eq!(c2.ammo, 3, "mana leak should drain 1 ammo");
    assert_eq!(
        s.units.get(&u2).unwrap().c.get(MANA_KEY),
        Some(&Value::Int(7)),
        "mana leak should drain 5 mana"
    );
    assert_eq!(
        s.wizards.get(&W2).unwrap().mana,
        15,
        "mana leak should drain 5 mana from enemy wizard"
    );
    assert_eq!(
        s.wizards.get(&W1).unwrap().mana,
        100,
        "mana leak should not drain the caster's own wizard mana"
    );

    // Now switch back to side 0 (W1) and cast Earth to Mud on u2.
    transact(&mut s, |tx| {
        let mut combatants = tx.state().battles.get(&b).unwrap().combatants.clone();
        combatants.get_mut(&u2).unwrap().moves = 4;
        let mut bw = mysteries_core::state::BattleWriter::new(tx, b);
        bw.set_combatants(combatants);
        bw.set_active(0);
        let cast = Cast {
            battle: b,
            caster: W1,
            unit: u1,
            spell: "core:spell/earth-to-mud",
            base: 15,
            extra: 0,
            target: Some(u2),
        };
        mud(tx, &cast)
    })
    .unwrap();
    assert_eq!(
        s.battles
            .get(&b)
            .unwrap()
            .combatants
            .get(&u2)
            .unwrap()
            .moves,
        0
    );
    // When u2's next turn starts (even with moves refreshed), Earth to Mud drains moves to 0 once.
    transact(&mut s, |tx| {
        let mut combatants = tx.state().battles.get(&b).unwrap().combatants.clone();
        combatants.get_mut(&u2).unwrap().moves = 8;
        let mut bw = mysteries_core::state::BattleWriter::new(tx, b);
        bw.set_combatants(combatants);
        bw.set_active(1);
        turn_start(tx, b)
    })
    .unwrap();
    assert_eq!(
        s.battles
            .get(&b)
            .unwrap()
            .combatants
            .get(&u2)
            .unwrap()
            .moves,
        0,
        "earth-to-mud should drain moves on the affected unit's immediately following turn_start"
    );
}

#[test]
fn mana_leak_drains_enemy_wizard_mana_and_clamps_at_zero() {
    let mut s = base_state();
    let u1 = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let u2 = spawn_unit(&mut s, W2, "core:unit/swordsmen", SITE);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, W1).set_mana(40);
        WizardWriter::new(tx, W2).set_mana(8);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let b = open_battle(&mut s, u1, u2);
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), MANA_LEAK_SPELL);

    // Caster's own turn start does not drain W1's mana.
    transact(&mut s, |tx| {
        mysteries_core::state::BattleWriter::new(tx, b).set_active(0);
        turn_start(tx, b)
    })
    .unwrap();
    assert_eq!(s.wizards.get(&W1).unwrap().mana, 40);

    // Opposing wizard's turn start drains 5 mana (8 -> 3), then clamps at 0 (3 -> 0).
    transact(&mut s, |tx| {
        mysteries_core::state::BattleWriter::new(tx, b).set_active(1);
        turn_start(tx, b)
    })
    .unwrap();
    assert_eq!(s.wizards.get(&W2).unwrap().mana, 3);

    transact(&mut s, |tx| turn_start(tx, b)).unwrap();
    assert_eq!(s.wizards.get(&W2).unwrap().mana, 0);
}

#[test]
fn healing_restores_fallen_figures_on_damaged_multi_figure_units() {
    let mut s = base_state();
    // 8-figure, 1-HP unit damaged to 7/8 (7 figures, 0 wounds).
    s.ruleset_mut().unit_profiles.insert(
        "core:unit/spearmen".into(),
        UnitProfile {
            figures: 8,
            hits: 1,
            melee: 1,
            defence: 1,
            resistance: 3,
            ..Default::default()
        },
    );
    let u1 = spawn_unit(&mut s, W1, "core:unit/spearmen", SITE);
    // 8-figure, 2-HP unit damaged to 14/16 (7 figures, 0 wounds).
    s.ruleset_mut().unit_profiles.insert(
        "core:unit/elite-swordsmen".into(),
        UnitProfile {
            figures: 8,
            hits: 2,
            melee: 4,
            defence: 3,
            resistance: 5,
            ..Default::default()
        },
    );
    let u2 = spawn_unit(&mut s, W1, "core:unit/elite-swordsmen", SITE);
    let foe = spawn_unit(&mut s, W2, "core:unit/hell-hounds", SITE);
    let b = open_battle(&mut s, u1, foe);

    transact(&mut s, |tx| {
        let mut combatants = tx.state().battles.get(&b).unwrap().combatants.clone();
        combatants.get_mut(&u1).unwrap().figures = 7;
        combatants.get_mut(&u1).unwrap().wounds = 0;
        let mut c2 = *combatants.get(&u1).unwrap();
        c2.figures = 7;
        c2.hits = 2;
        c2.wounds = 0;
        combatants.insert(u2, c2);
        mysteries_core::state::BattleWriter::new(tx, b).set_combatants(combatants);

        mysteries_rules_core::combat_spells::heal(
            tx,
            &Cast {
                battle: b,
                caster: W1,
                unit: u1,
                spell: "core:spell/healing",
                base: 15,
                extra: 0,
                target: Some(u1),
            },
            5,
        )?;
        mysteries_rules_core::combat_spells::heal(
            tx,
            &Cast {
                battle: b,
                caster: W1,
                unit: u2,
                spell: "core:spell/healing",
                base: 15,
                extra: 0,
                target: Some(u2),
            },
            5,
        )
    })
    .unwrap();

    let combatants = &s.battles.get(&b).unwrap().combatants;
    let c1 = combatants.get(&u1).unwrap();
    assert_eq!((c1.figures, c1.wounds), (8, 0));
    let c2 = combatants.get(&u2).unwrap();
    assert_eq!((c2.figures, c2.wounds), (8, 0));

    // Partial healing on a multi-figure 2-HP unit: 4 figures, 1 wound (7/16) + 4 = 11/16 -> 6 figures, 1 wound.
    transact(&mut s, |tx| {
        let mut combatants = tx.state().battles.get(&b).unwrap().combatants.clone();
        let c2 = combatants.get_mut(&u2).unwrap();
        c2.figures = 4;
        c2.wounds = 1;
        mysteries_core::state::BattleWriter::new(tx, b).set_combatants(combatants);

        mysteries_rules_core::combat_spells::heal(
            tx,
            &Cast {
                battle: b,
                caster: W1,
                unit: u2,
                spell: "core:spell/healing",
                base: 15,
                extra: 0,
                target: Some(u2),
            },
            4,
        )
    })
    .unwrap();
    let c2 = s.battles.get(&b).unwrap().combatants.get(&u2).unwrap();
    assert_eq!((c2.figures, c2.wounds), (6, 1));
}

#[test]
fn true_sight_enchantment_exposes_granted_abilities_in_unit_numbers() {
    let mut s = base_state();
    s.ruleset_mut().enchant_abilities.insert(
        "core:spell/true-sight".into(),
        vec![
            mysteries_rules_core::abilities::TRUE_SIGHT_ID.into(),
            mysteries_rules_core::abilities::ILLUSION_IMMUNITY_ID.into(),
        ],
    );
    let u = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    add_enchant(&mut s, W1, TargetRef::Unit(u), "core:spell/true-sight");

    let abilities: Vec<String> =
        mysteries_rules_core::unit_numbers::abilities_with_values(&s, u)
            .into_iter()
            .map(|(id, _)| id)
            .collect();
    assert!(abilities.contains(&mysteries_rules_core::abilities::TRUE_SIGHT_ID.to_string()));
    assert!(
        abilities.contains(&mysteries_rules_core::abilities::ILLUSION_IMMUNITY_ID.to_string())
    );
}

#[test]
fn mass_invisibility_exposes_invisibility_in_unit_numbers() {
    let mut s = base_state();
    let u1 = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let u2 = spawn_unit(&mut s, W2, "core:unit/swordsmen", SITE);
    open_battle(&mut s, u1, u2);
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), MASS_INVISIBILITY_SPELL);

    let a1: Vec<String> = mysteries_rules_core::unit_numbers::abilities_with_values(&s, u1)
        .into_iter()
        .map(|(id, _)| id)
        .collect();
    let a2: Vec<String> = mysteries_rules_core::unit_numbers::abilities_with_values(&s, u2)
        .into_iter()
        .map(|(id, _)| id)
        .collect();
    assert!(a1.contains(&mysteries_rules_core::abilities::INVISIBILITY_ID.to_string()));
    assert!(!a2.contains(&mysteries_rules_core::abilities::INVISIBILITY_ID.to_string()));
}

#[test]
fn flying_fortress_grants_flight_and_blocks_non_flying_attackers() {
    use mysteries_core::state::{City, Enchantment, OWNER};
    use mysteries_map::TileRef;

    let mut s = base_state();
    s.ruleset_mut().enchant_rules.insert(
        "core:spell/flying-fortress".into(),
        vec![("city:flying".into(), 1)],
    );
    transact(&mut s, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(W1.0)));
        let city = tx.create_city(City {
            x: SITE.x,
            y: SITE.y,
            c,
        });
        tx.create_enchantment(Enchantment {
            target: TargetRef::City(mysteries_std::ids::CityId(city)),
            caster: W1,
            record: "core:spell/flying-fortress".into(),
            upkeep: 25,
            cost: 500,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();

    let defender = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let abilities: Vec<String> =
        mysteries_rules_core::unit_numbers::abilities_with_values(&s, defender)
            .into_iter()
            .map(|(id, _)| id)
            .collect();
    assert!(abilities.contains(&mysteries_rules_core::abilities::FLYING_ID.to_string()));
    assert!(mysteries_rules_core::battle_enchant::flies(&s, defender));

    let adj = TileRef {
        plane: SITE.plane,
        x: SITE.x + 1,
        y: SITE.y,
    };
    s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    s.ruleset_mut().max_stack = 9;
    s.ruleset_mut().vision_radius = 2;
    s.ruleset_mut().move_points = 60;
    s.ruleset_mut()
        .move_costs
        .set(mysteries_core::units::WALKING, 0, 2);
    let walker = spawn_unit(&mut s, W2, "core:unit/swordsmen", adj);
    transact(&mut s, |tx| mysteries_core::units::stamp_wizard(tx, W2)).unwrap();
    let res = s.apply_envelope(&mysteries_core::CommandEnvelope {
        seq: 0,
        seat: SeatId(1),
        turn: s.meta().turn,
        client_ref: None,
        cmd: mysteries_core::Command::UnitMove {
            units: vec![walker.0],
            path: vec![adj, SITE],
        },
    });
    assert!(matches!(res, Err(Reject::PathBlocked(1))), "got {res:?}");
}

#[test]
fn mana_leak_drains_hero_mana_and_clamps_at_zero() {
    let mut s = base_state();
    let u1 = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let u2 = spawn_unit(&mut s, W2, "core:unit/swordsmen", SITE);
    transact(&mut s, |tx| {
        UnitWriter::new(tx, u2).set_component(MANA_KEY.into(), Value::Int(4));
        UnitWriter::new(tx, u2).set_component(
            mysteries_rules_core::combat::HERO_MANA.into(),
            Value::Int(7),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();
    let b = open_battle(&mut s, u1, u2);
    add_enchant(&mut s, W1, TargetRef::Tile(SITE), MANA_LEAK_SPELL);

    transact(&mut s, |tx| {
        mysteries_core::state::BattleWriter::new(tx, b).set_active(1);
        turn_start(tx, b)
    })
    .unwrap();
    assert_eq!(
        s.units.get(&u2).unwrap().c.get(MANA_KEY),
        Some(&Value::Int(0))
    );
    assert_eq!(
        s.units
            .get(&u2)
            .unwrap()
            .c
            .get(mysteries_rules_core::combat::HERO_MANA),
        Some(&Value::Int(2))
    );

    transact(&mut s, |tx| turn_start(tx, b)).unwrap();
    assert_eq!(
        s.units
            .get(&u2)
            .unwrap()
            .c
            .get(mysteries_rules_core::combat::HERO_MANA),
        Some(&Value::Int(0))
    );
}

#[test]
fn psionic_blast_respects_illusion_immunity_and_true_sight() {
    use mysteries_rules_core::abilities::{ILLUSION_IMMUNITY_ID, TRUE_SIGHT_ID};
    use mysteries_rules_core::combat_spell::{AttackShape, SpellAttack};
    use mysteries_rules_core::combat_spells::apply;
    use mysteries_rules_core::experience::ABILITIES;

    let mut s = base_state();
    s.ruleset_mut().combat_base_chance = 3;
    s.ruleset_mut().unit_profiles.insert(
        "core:unit/tank".into(),
        UnitProfile {
            melee: 1,
            ranged: 0,
            defence: 200,
            resistance: 5,
            hits: 100,
            figures: 1,
            ..Default::default()
        },
    );
    let caster = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let normal = spawn_unit(&mut s, W2, "core:unit/tank", SITE);
    let immune = spawn_unit(&mut s, W2, "core:unit/tank", SITE);
    let truesight = spawn_unit(&mut s, W2, "core:unit/tank", SITE);
    transact(&mut s, |tx| {
        UnitWriter::new(tx, immune).set_component(
            ABILITIES.into(),
            Value::List(vec![Value::Text(ILLUSION_IMMUNITY_ID.into())]),
        );
        UnitWriter::new(tx, truesight).set_component(
            ABILITIES.into(),
            Value::List(vec![Value::Text(TRUE_SIGHT_ID.into())]),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();

    let b = open_battle(&mut s, caster, normal);
    transact(&mut s, |tx| {
        let mut combatants = tx.state().battles.get(&b).unwrap().combatants.clone();
        for (i, u) in [immune, truesight].into_iter().enumerate() {
            combatants.insert(
                u,
                Combatant {
                    at: Cell {
                        x: 8 + i as u8,
                        y: 5,
                    },
                    moves: 4,
                    waiting: false,
                    done: false,
                    figures: 1,
                    wounds: 0,
                    hits: 100,
                    melee: 1,
                    defence: 200,
                    to_hit: 0,
                    to_block: 0,
                    ammo: 0,
                    struck: false,
                },
            );
        }
        mysteries_core::state::BattleWriter::new(tx, b).set_combatants(combatants);
        Ok::<_, Reject>(())
    })
    .unwrap();

    let effect = CombatEffect::Attack(SpellAttack {
        strength: 20,
        shape: AttackShape::Illusion,
        per_mana: 0,
        only: Vec::new(),
        fantastic: false,
    });
    for target in [normal, immune, truesight] {
        transact(&mut s, |tx| {
            let cast = Cast {
                battle: b,
                caster: W1,
                unit: caster,
                spell: "core:spell/psionic-blast",
                base: 15,
                extra: 0,
                target: Some(target),
            };
            apply(tx, &cast, &effect)
        })
        .unwrap();
    }

    let combatants = &s.battles.get(&b).unwrap().combatants;
    assert!(
        combatants.get(&normal).unwrap().wounds > 0,
        "normal target should have defence bypassed by AttackShape::Illusion"
    );
    assert_eq!(
        combatants.get(&immune).unwrap().wounds,
        0,
        "illusion-immunity should retain defence against AttackShape::Illusion"
    );
    assert_eq!(
        combatants.get(&truesight).unwrap().wounds,
        0,
        "true-sight should retain defence against AttackShape::Illusion"
    );
}

#[test]
fn wrack_respects_magic_immunity_righteousness_and_resistance_buffs() {
    use mysteries_rules_core::abilities::MAGIC_IMMUNITY_ID;
    use mysteries_rules_core::combat_effects::apply_torment_to_unit;
    use mysteries_rules_core::experience::ABILITIES;

    let mut s = base_state();
    s.ruleset_mut().unit_profiles.insert(
        "core:unit/fragile".into(),
        UnitProfile {
            melee: 1,
            ranged: 0,
            defence: 1,
            resistance: 1,
            hits: 1,
            figures: 4,
            ..Default::default()
        },
    );
    s.ruleset_mut().enchant_modifiers.insert(
        HIGH_PRAYER_SPELL.into(),
        vec![EnchantBonus {
            stat: "resistance".into(),
            amount: 10,
        }],
    );

    let caster = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let magic_immune = spawn_unit(&mut s, W2, "core:unit/fragile", SITE);
    let righteous = spawn_unit(&mut s, W2, "core:unit/fragile", SITE);
    let buffed = spawn_unit(&mut s, W2, "core:unit/fragile", SITE);
    transact(&mut s, |tx| {
        UnitWriter::new(tx, magic_immune).set_component(
            ABILITIES.into(),
            Value::List(vec![Value::Text(MAGIC_IMMUNITY_ID.into())]),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();
    add_enchant(
        &mut s,
        W2,
        TargetRef::Unit(righteous),
        "core:spell/righteousness",
    );
    add_enchant(&mut s, W2, TargetRef::Unit(buffed), HIGH_PRAYER_SPELL);

    let b = open_battle(&mut s, caster, magic_immune);
    transact(&mut s, |tx| {
        let mut combatants = tx.state().battles.get(&b).unwrap().combatants.clone();
        for (i, u) in [righteous, buffed].into_iter().enumerate() {
            combatants.insert(
                u,
                Combatant {
                    at: Cell {
                        x: 8 + i as u8,
                        y: 5,
                    },
                    moves: 4,
                    waiting: false,
                    done: false,
                    figures: 4,
                    wounds: 0,
                    hits: 1,
                    melee: 1,
                    defence: 1,
                    to_hit: 0,
                    to_block: 0,
                    ammo: 0,
                    struck: false,
                },
            );
        }
        mysteries_core::state::BattleWriter::new(tx, b).set_combatants(combatants);
        Ok::<_, Reject>(())
    })
    .unwrap();

    for target in [magic_immune, righteous, buffed] {
        let ((failed, dmg), _) = transact(&mut s, |tx| apply_torment_to_unit(tx, b, target)).unwrap();
        assert_eq!(
            (failed, dmg),
            (0, 0),
            "target {target:?} should not be wracked"
        );
    }
}

#[test]
fn life_drain_respects_undead_death_immunity_magic_immunity_and_resistance_buffs() {
    use mysteries_rules_core::abilities::{DEATH_IMMUNITY_ID, MAGIC_IMMUNITY_ID};
    use mysteries_rules_core::combat_effects::apply_life_drain;
    use mysteries_rules_core::experience::ABILITIES;

    let mut s = base_state();
    s.ruleset_mut().unit_profiles.insert(
        "core:unit/fragile".into(),
        UnitProfile {
            melee: 1,
            ranged: 0,
            defence: 1,
            resistance: 1,
            hits: 1,
            figures: 4,
            ..Default::default()
        },
    );
    s.ruleset_mut().enchant_modifiers.insert(
        HIGH_PRAYER_SPELL.into(),
        vec![EnchantBonus {
            stat: "resistance".into(),
            amount: 10,
        }],
    );

    let caster = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE);
    let undead = spawn_unit(&mut s, W2, "core:unit/fragile", SITE);
    let death_immune = spawn_unit(&mut s, W2, "core:unit/fragile", SITE);
    let magic_immune = spawn_unit(&mut s, W2, "core:unit/fragile", SITE);
    let righteous = spawn_unit(&mut s, W2, "core:unit/fragile", SITE);
    let buffed = spawn_unit(&mut s, W2, "core:unit/fragile", SITE);
    transact(&mut s, |tx| {
        UnitWriter::new(tx, undead).set_component(
            ABILITIES.into(),
            Value::List(vec![Value::Text("core:ability/undead".into())]),
        );
        UnitWriter::new(tx, death_immune).set_component(
            ABILITIES.into(),
            Value::List(vec![Value::Text(DEATH_IMMUNITY_ID.into())]),
        );
        UnitWriter::new(tx, magic_immune).set_component(
            ABILITIES.into(),
            Value::List(vec![Value::Text(MAGIC_IMMUNITY_ID.into())]),
        );
        Ok::<_, Reject>(())
    })
    .unwrap();
    add_enchant(
        &mut s,
        W2,
        TargetRef::Unit(righteous),
        "core:spell/righteousness",
    );
    add_enchant(&mut s, W2, TargetRef::Unit(buffed), HIGH_PRAYER_SPELL);

    let b = open_battle(&mut s, caster, undead);
    transact(&mut s, |tx| {
        let mut combatants = tx.state().battles.get(&b).unwrap().combatants.clone();
        for (i, u) in [death_immune, magic_immune, righteous, buffed]
            .into_iter()
            .enumerate()
        {
            combatants.insert(
                u,
                Combatant {
                    at: Cell {
                        x: 8 + i as u8,
                        y: 5,
                    },
                    moves: 4,
                    waiting: false,
                    done: false,
                    figures: 4,
                    wounds: 0,
                    hits: 1,
                    melee: 1,
                    defence: 1,
                    to_hit: 0,
                    to_block: 0,
                    ammo: 0,
                    struck: false,
                },
            );
        }
        mysteries_core::state::BattleWriter::new(tx, b).set_combatants(combatants);
        Ok::<_, Reject>(())
    })
    .unwrap();

    for target in [undead, death_immune, magic_immune, righteous, buffed] {
        let (drained, _) =
            transact(&mut s, |tx| apply_life_drain(tx, b, W1, caster, target, 0)).unwrap();
        assert_eq!(drained, 0, "target {target:?} should not be life-drained");
    }
}
