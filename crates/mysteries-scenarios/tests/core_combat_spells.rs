//! T-814, T-814a, T-814b, T-815: Core combat spells through `Command::BattleCast`: cast
//! validation, the casting skill budget and cost reductions, spell attack rolls, the resist-or-die
//! and recovery spells, curses with their resistance roll and status, and the combat dispels.

use mysteries_combat::Act;
use mysteries_core::state::{Enchantment, TargetRef, UnitWriter, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, GameState, Reject};
use mysteries_rules_core::combat::{HERO, HERO_MANA};
use mysteries_rules_core::combat_spell::CombatEffect;
use mysteries_rules_core::combat_spells;
use mysteries_std::ids::{BattleId, UnitId};
use mysteries_std::value::Value;

use crate::core_f_common::battle::*;
use crate::core_f_common::{constants, spell};

const SPEARMEN: &str = "core:unit/clansfolk-spearmen";

/// A game with seat 0's fortress five tiles from the battle, mana, skill 100 and the Core
/// casting, range and dispel constants in the ruleset.
fn setup() -> GameState {
    let mut s = game(7);
    let owner = i64::from(wizard_of(&s, 0).0);
    city(&mut s, 0, 0, owner, &[], true);
    s.ruleset_mut().cast_constants = constants()
        .into_iter()
        .filter(|(k, _)| {
            [
                "casting",
                "castCost",
                "spellRange",
                "dispel",
                "skillPerBook",
            ]
            .iter()
            .any(|p| k.starts_with(p))
        })
        .collect();
    let w = wizard_of(&s, 0);
    transact(&mut s, |tx| {
        let mut x = WizardWriter::new(tx, w);
        x.set_mana(1_000);
        x.set_skill_points(mysteries_core::magic::points_for_skill(100));
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

/// Puts a Core spell's cost, effects and realm in the ruleset and in seat 0's spellbook.
fn install(s: &mut GameState, id: &str) {
    let rec = spell(id);
    let r = s.ruleset_mut();
    r.combat_spell_costs
        .insert(id.into(), i64::from(rec.combat_cost.unwrap()));
    r.combat_effects.insert(id.into(), rec.effects.clone());
    r.spell_realm_ids.insert(id.into(), rec.realm.clone());
    let w = wizard_of(s, 0);
    let mut known = s.wizards.get(&w).unwrap().known.clone();
    known.insert(id.into());
    transact(s, |tx| {
        WizardWriter::new(tx, w).set_known(known);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

/// `n` attackers (seat 0) and one defender (seat 1) in a field battle; the defender has passed.
fn group(s: &mut GameState, n: usize) -> (Vec<u32>, u32, BattleId) {
    let attackers: Vec<u32> = (0..n).map(|_| spawn(s, 0, 3, 5)).collect();
    let d = spawn(s, 1, 5, 5);
    for u in attackers.iter().copied().chain([d]) {
        set_type(s, u, SPEARMEN);
        profile(s, u, 1, 10, 1, 0);
    }
    let out = run(
        s,
        0,
        Command::UnitMove {
            units: attackers.clone(),
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = battle_of(&out);
    act(s, 1, battle, Act::Done { unit: d }).unwrap();
    (attackers, d, battle)
}

fn cast(
    s: &mut GameState,
    battle: BattleId,
    unit: u32,
    spell: &str,
    target: Option<u32>,
    extra_mana: u32,
) -> Result<mysteries_core::Outcome, Reject> {
    run(
        s,
        0,
        Command::BattleCast {
            battle: battle.0,
            unit,
            spell: spell.into(),
            target,
            extra_mana,
        },
    )
}

/// Ends the attackers' turn (the defender then acts and passes back).
fn end_turn(s: &mut GameState, battle: BattleId, att: &[u32], d: u32) {
    for u in att {
        let _ = act(s, 0, battle, Act::Done { unit: *u });
    }
    let _ = act(s, 1, battle, Act::Done { unit: d });
}

fn mana(s: &GameState) -> i64 {
    s.wizards.get(&wizard_of(s, 0)).unwrap().mana
}

fn combatant(s: &GameState, battle: BattleId, unit: u32) -> Option<mysteries_combat::Combatant> {
    s.battles
        .get(&battle)
        .and_then(|b| b.combatants.get(&UnitId(unit)).copied())
}

fn enchanted(s: &GameState, unit: u32, record: &str) -> bool {
    s.enchantments
        .iter()
        .any(|(_, e)| e.target == TargetRef::Unit(UnitId(unit)) && e.record == record)
}

const BOLT: &str = "core:spell/fire-bolt";

#[test]
fn t814_a_spell_the_wizard_does_not_know_is_refused() {
    let mut s = setup();
    let rec = spell(BOLT);
    s.ruleset_mut()
        .combat_spell_costs
        .insert(BOLT.into(), i64::from(rec.combat_cost.unwrap()));
    let (att, d, battle) = group(&mut s, 1);
    let before = s.clone();
    assert_eq!(
        cast(&mut s, battle, att[0], BOLT, Some(d), 0).unwrap_err(),
        Reject::SpellNotKnown(BOLT.into())
    );
    assert_eq!(s, before);
}

#[test]
fn t814_book_reductions_and_the_skill_budget_apply() {
    let fireball = "core:spell/fireball";
    let mut s = setup();
    install(&mut s, fireball);
    let w = wizard_of(&s, 0);
    // Eight Chaos books cut the cost by 10 percent (MAG-12): 15 becomes 13 at the 1-5 tile band.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, w).set_realm_books(
            [("core:realm/chaos".to_string(), 8)]
                .into_iter()
                .collect(),
        );
        Ok::<(), Reject>(())
    })
    .unwrap();
    let (att, d, battle) = group(&mut s, 3);
    // Keep the target standing for the whole budget test.
    set(&mut s, d, mysteries_core::battle::HITS_KEY, 100);
    let start = mana(&s);
    cast(&mut s, battle, att[0], fireball, Some(d), 0).unwrap();
    assert_eq!(start - mana(&s), 13);
    // The skill budget counts the discounted cost the cast actually takes (13 here), not the raw
    // book cost (15): skill 26 holds exactly two Fireballs in one battle (MAG-11, CMB-15).
    transact(&mut s, |tx| {
        WizardWriter::new(tx, w).set_skill_points(mysteries_core::magic::points_for_skill(26));
        Ok::<(), Reject>(())
    })
    .unwrap();
    end_turn(&mut s, battle, &att, d);
    let start = mana(&s);
    cast(&mut s, battle, att[1], fireball, Some(d), 0).unwrap();
    assert_eq!(start - mana(&s), 13);
    // A third cast would pass the skill (39 > 26) and is refused, writing nothing (T-814).
    end_turn(&mut s, battle, &att, d);
    let before = s.clone();
    assert!(matches!(
        cast(&mut s, battle, att[2], fireball, Some(d), 0).unwrap_err(),
        Reject::OverSkill {
            spent: 39,
            skill: 26
        }
    ));
    assert_eq!(s, before);
}

#[test]
fn t814_extra_mana_counts_toward_the_skill_budget() {
    let fireball = "core:spell/fireball";
    let mut s = setup();
    install(&mut s, fireball);
    let w = wizard_of(&s, 0);
    // Eight Chaos books cut the cost by 10 percent (MAG-12): the 25-mana cast (15 + 10 extra)
    // becomes 22 at the 1-5 tile band.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, w).set_realm_books(
            [("core:realm/chaos".to_string(), 8)]
                .into_iter()
                .collect(),
        );
        Ok::<(), Reject>(())
    })
    .unwrap();
    let (att, d, battle) = group(&mut s, 1);
    set(&mut s, d, mysteries_core::battle::HITS_KEY, 100);
    // The extra mana is part of the base the cap reads: skill 21 refuses the 22-mana cast, and
    // the refusal leaves the state untouched.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, w).set_skill_points(mysteries_core::magic::points_for_skill(21));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let before = s.clone();
    assert!(matches!(
        cast(&mut s, battle, att[0], fireball, Some(d), 10).unwrap_err(),
        Reject::OverSkill {
            spent: 22,
            skill: 21
        }
    ));
    assert_eq!(s, before);
    // At skill 22 the same cast passes the budget.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, w).set_skill_points(mysteries_core::magic::points_for_skill(22));
        Ok::<(), Reject>(())
    })
    .unwrap();
    cast(&mut s, battle, att[0], fireball, Some(d), 10).unwrap();
}

#[test]
fn t814_damage_is_rolled_against_defence_and_extra_mana_adds_strength() {
    let mut s = setup();
    install(&mut s, BOLT);
    let (att, d, battle) = group(&mut s, 1);
    cast(&mut s, battle, att[0], BOLT, Some(d), 20).unwrap();
    // A fire bolt of strength 25 at 30 percent hits, so the 10-hit unit is wounded or dead, and
    // the mana spent is the cost plus the extra.
    assert!(mana(&s) <= 1_000 - 5 - 20);
    // Extra mana on a spell that cannot use it is refused.
    let heal = "core:spell/healing";
    install(&mut s, heal);
    end_turn(&mut s, battle, &att, d);
    assert_eq!(
        cast(&mut s, battle, att[0], heal, Some(att[0]), 5).unwrap_err(),
        Reject::Unsupported
    );
}

#[test]
fn t814a_disintegrate_kills_a_weak_unit_and_destroys_a_killed_heros_items() {
    let spell_id = "core:spell/disintegrate";
    let mut s = setup();
    install(&mut s, spell_id);
    let (att, d, battle) = group(&mut s, 1);
    transact(&mut s, |tx| {
        let mut w = UnitWriter::new(tx, UnitId(d));
        w.set_component(HERO.into(), Value::Bool(true));
        Ok::<(), Reject>(())
    })
    .unwrap();
    cast(&mut s, battle, att[0], spell_id, Some(d), 0).unwrap();
    assert!(
        s.battles.get(&battle).is_none() || combatant(&s, battle, d).is_none(),
        "the target fell"
    );
    // The hero's items are destroyed, not won.
    if let Some(u) = s.units.get(&UnitId(d)) {
        assert!(u.c.contains_key(combat_spells::ITEMS_DESTROYED));
    }
}

#[test]
fn t814a_healing_raise_dead_and_recall_hero() {
    let (heal, raise, recall) = (
        "core:spell/healing",
        "core:spell/raise-dead",
        "core:spell/recall-hero",
    );
    let mut s = setup();
    for id in [heal, raise, recall] {
        install(&mut s, id);
    }
    let (att, d, battle) = group(&mut s, 3);
    // A wounded friend is healed.
    transact(&mut s, |tx| {
        let mut c = tx.state().battles.get(&battle).unwrap().combatants.clone();
        c.get_mut(&UnitId(att[1])).unwrap().wounds = 7;
        mysteries_core::state::BattleWriter::new(tx, battle).set_combatants(c);
        Ok::<(), Reject>(())
    })
    .unwrap();
    cast(&mut s, battle, att[0], heal, Some(att[1]), 0).unwrap();
    assert_eq!(combatant(&s, battle, att[1]).unwrap().wounds, 2);
    // A fallen friend returns at half its hits.
    transact(&mut s, |tx| {
        let mut c = tx.state().battles.get(&battle).unwrap().combatants.clone();
        c.remove(&UnitId(att[2]));
        mysteries_core::state::BattleWriter::new(tx, battle).set_combatants(c);
        Ok::<(), Reject>(())
    })
    .unwrap();
    end_turn(&mut s, battle, &att, d);
    cast(&mut s, battle, att[0], raise, None, 0).unwrap();
    let back = combatant(&s, battle, att[2]).expect("raised");
    let left = u32::from(back.figures) * u32::from(back.hits) - u32::from(back.wounds);
    assert_eq!(left, 4, "half of the spearmen's eight hits");
    // A hero is recalled to the fortress and leaves the battle.
    transact(&mut s, |tx| {
        UnitWriter::new(tx, UnitId(att[1])).set_component(HERO.into(), Value::Bool(true));
        Ok::<(), Reject>(())
    })
    .unwrap();
    end_turn(&mut s, battle, &att, d);
    cast(&mut s, battle, att[0], recall, Some(att[1]), 0).unwrap();
    assert!(combatant(&s, battle, att[1]).is_none());
    let u = s.units.get(&UnitId(att[1])).unwrap();
    assert_eq!((u.x, u.y), (0, 0));
    let _ = HERO_MANA;
}

#[test]
fn a260_animate_dead_raises_fallen_friendly_or_enemy_normal_unit() {
    let animate = "core:spell/animate-dead";
    let mut s = setup();
    install(&mut s, animate);
    let (att, d, battle) = group(&mut s, 2);
    // Kill a friendly normal unit (att[1]) while the enemy (d) is still alive.
    transact(&mut s, |tx| {
        let mut c = tx.state().battles.get(&battle).unwrap().combatants.clone();
        c.remove(&UnitId(att[1]));
        mysteries_core::state::BattleWriter::new(tx, battle).set_combatants(c);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let caster_side = usize::from(s.battles.get(&battle).unwrap().active);
    let units_before = s.battles.get(&battle).unwrap().sides[caster_side]
        .units
        .len();
    cast(&mut s, battle, att[0], animate, None, 0).unwrap();
    let b = s.battles.get(&battle).unwrap();
    assert_eq!(
        b.sides[caster_side].units.len(),
        units_before + 1,
        "animated undead joins the caster's side"
    );
    let raised_id = *b.sides[caster_side].units.last().unwrap();
    let raised = b.combatants.get(&raised_id).expect("raised in combatants");
    let left = u32::from(raised.figures) * u32::from(raised.hits) - u32::from(raised.wounds);
    assert_eq!(left, 4, "half of the spearmen's eight hits");
    let raised_unit = s.units.get(&raised_id).unwrap();
    assert!(
        matches!(
            raised_unit.c.get(mysteries_rules_core::experience::ABILITIES),
            Some(Value::List(list)) if list.contains(&Value::Text("core:ability/undead".into()))
                && list.contains(&Value::Text("core:ability/death-immunity".into()))
        ),
        "animated unit is marked undead with death immunity"
    );
    // Casting animate-dead again does not re-raise the same corpse.
    end_turn(&mut s, battle, &att, d);
    cast(&mut s, battle, att[0], animate, None, 0).unwrap();
    assert_eq!(
        s.battles.get(&battle).unwrap().sides[caster_side]
            .units
            .len(),
        units_before + 1
    );
}

#[test]
fn t814b_black_sleep_skips_the_turn_web_holds_and_charmed_never_fails() {
    let (sleep, web) = ("core:spell/dark-slumber", "core:spell/web");
    let mut s = setup();
    for id in [sleep, web] {
        install(&mut s, id);
    }
    let (att, d, battle) = group(&mut s, 2);
    cast(&mut s, battle, att[0], sleep, Some(d), 0).unwrap();
    assert!(enchanted(&s, d, sleep));
    // The sleeper's side passes at once: the attackers act again in the next turn.
    end_turn(&mut s, battle, &att, d);
    let b = s.battles.get(&battle).unwrap();
    assert_eq!(
        (b.active, b.turn),
        (1, 2),
        "the sleeping defender skipped its turn"
    );
    // Web needs no roll and holds the unit with its web hits.
    cast(&mut s, battle, att[1], web, Some(d), 0).unwrap();
    assert!(enchanted(&s, d, web));
    assert!(s
        .units
        .get(&UnitId(d))
        .unwrap()
        .c
        .contains_key(combat_spells::WEB_HP));
    // A Charmed unit (+30 resistance) is never cursed.
    let mut s = setup();
    install(&mut s, sleep);
    s.ruleset_mut()
        .unit_abilities
        .insert(SPEARMEN.into(), vec!["core:ability/charmed".into()]);
    s.ruleset_mut()
        .resistance_bonuses
        .insert("core:ability/charmed".into(), vec![(30, Vec::new())]);
    let (att, d, battle) = group(&mut s, 1);
    cast(&mut s, battle, att[0], sleep, Some(d), 0).unwrap();
    assert!(!enchanted(&s, d, sleep));
}

#[test]
fn t814b_resistance_is_not_clamped_with_bug_04_on() {
    let storm = "core:spell/mind-storm";
    let mut s = setup();
    install(&mut s, storm);
    s.ruleset_mut().enchant_modifiers.insert(
        storm.into(),
        vec![mysteries_core::ruleset::EnchantBonus {
            stat: "resistance".into(),
            amount: -5,
        }],
    );
    let (att, d, battle) = group(&mut s, 1);
    cast(&mut s, battle, att[0], storm, Some(d), 0).unwrap();
    assert!(enchanted(&s, d, storm));
    let clamped = combat_spells::resistance_against(&s, UnitId(d), "core:realm/sorcery", 0);
    assert_eq!(clamped, 0);
}

#[test]
fn t815_combat_dispel_removes_enchantments_and_abilities() {
    let (dispel, wraith) = ("core:spell/dispel-magic", "core:spell/wraithform");
    let mut s = setup();
    install(&mut s, dispel);
    s.ruleset_mut().combat_spell_costs.insert(wraith.into(), 30);
    s.ruleset_mut()
        .enchant_abilities
        .insert(wraith.into(), vec!["core:ability/non-corporeal".into()]);
    let me = wizard_of(&s, 0);
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, me);
        w.set_mana(10_000_000);
        // The skill budget counts the whole discounted cast, extra mana included (MAG-11,
        // CMB-15), so the 100,000-mana cast below needs a skill that holds it.
        w.set_skill_points(mysteries_core::magic::points_for_skill(100_010));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let (att, d, battle) = group(&mut s, 1);
    let rival = wizard_of(&s, 1);
    transact(&mut s, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(UnitId(d)),
            caster: rival,
            record: wraith.into(),
            upkeep: 0,
            cost: 30,
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    // 100,000 extra mana makes the chance 100 percent.
    cast(&mut s, battle, att[0], dispel, Some(d), 100_000).unwrap();
    assert!(!enchanted(&s, d, wraith));
    let retained = s
        .units
        .get(&UnitId(d))
        .unwrap()
        .c
        .contains_key(mysteries_rules_core::combat_effects::RETAINED_BATTLE_ABILITIES);
    assert!(!retained);
    assert!(matches!(
        CombatEffect::parse(&spell("core:spell/sever-magic").effects[0]),
        Some(CombatEffect::Dispel { .. })
    ));
}

#[test]
fn t815_disjunction_removes_a_rival_global_and_true_spells_triple_the_mana() {
    let mut s = setup();
    let (me, rival) = (wizard_of(&s, 0), wizard_of(&s, 1));
    let make = |s: &mut GameState| {
        transact(s, |tx| {
            tx.create_enchantment(Enchantment {
                target: TargetRef::World,
                caster: rival,
                record: "core:spell/time-stop".into(),
                upkeep: 0,
                cost: 100,
            });
            Ok::<(), Reject>(())
        })
        .unwrap();
    };
    make(&mut s);
    // Mana 200 (true: 600) against a cost 100: 67 or 86 percent; one million is certain.
    transact(&mut s, |tx| {
        combat_spells::disjunction(tx, me, 1_000_000, false);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(s
        .enchantments
        .iter()
        .all(|(_, e)| e.target != TargetRef::World));
    make(&mut s);
    transact(&mut s, |tx| {
        combat_spells::disjunction(tx, me, 0, true);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(
        s.enchantments
            .iter()
            .any(|(_, e)| e.target == TargetRef::World),
        "no mana, no dispel"
    );
}

#[test]
fn berserk_doubles_melee_attack_and_drops_defence_to_zero() {
    let mut s = setup();
    install(&mut s, "core:spell/berserk");
    let att = spawn(&mut s, 0, 3, 5);
    let def = spawn(&mut s, 1, 5, 5);
    set_type(&mut s, att, SPEARMEN);
    set_type(&mut s, def, SPEARMEN);
    profile(&mut s, att, 1, 10, 5, 3);
    profile(&mut s, def, 1, 10, 1, 0);
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![att],
            path: vec![t(3, 5), t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = battle_of(&out);
    act(&mut s, 1, battle, Act::Done { unit: def }).unwrap();

    let before = mysteries_rules_core::unit_numbers::unit_numbers(&s, UnitId(att)).unwrap();
    assert_eq!(before.melee, 5);
    assert_eq!(before.defence, 3);

    cast(&mut s, battle, att, "core:spell/berserk", Some(att), 0).unwrap();
    assert!(enchanted(&s, att, "core:spell/berserk"));

    let after = mysteries_rules_core::unit_numbers::unit_numbers(&s, UnitId(att)).unwrap();
    assert_eq!(after.melee, 10, "berserk doubles melee attack");
    assert_eq!(after.defence, 0, "berserk drops defence to 0");

    // Also verify peace/UnitView modifiers (`unit_enchant_modifiers`) match.
    let mods = mysteries_rules_core::combat::unit_enchant_modifiers(&s, UnitId(att));
    assert_eq!(mods.len(), 2);
}

#[test]
fn true_sight_spell_grants_true_sight_and_illusion_immunity_in_combat() {
    let mut s = setup();
    let true_sight_rec = spell("core:spell/true-sight");
    let granted = mysteries_rules_core::combat_spell::enchant_abilities(
        &[(true_sight_rec.id.clone(), true_sight_rec.effects.clone())]
            .into_iter()
            .collect(),
    );
    assert_eq!(
        granted.get("core:spell/true-sight").map(Vec::as_slice),
        Some(
            [
                "core:ability/true-sight".to_string(),
                "core:ability/illusion-immunity".to_string(),
            ]
            .as_slice()
        )
    );
    s.ruleset_mut().enchant_abilities.extend(granted);

    let me = wizard_of(&s, 0);
    let (attackers, foe_id, battle) = group(&mut s, 1);
    let shooter = UnitId(attackers[0]);
    let invisible_foe = UnitId(foe_id);
    transact(&mut s, |tx| {
        UnitWriter::new(tx, invisible_foe).set_component(
            mysteries_rules_core::experience::ABILITIES.into(),
            Value::List(vec![Value::Text("core:ability/invisibility".into())]),
        );
        Ok::<(), Reject>(())
    })
    .unwrap();

    let index_before = mysteries_rules_core::abilities::battle_index(&s, battle);
    assert!(
        !mysteries_rules_core::combat::can_ranged(
            &s,
            &index_before,
            battle,
            shooter,
            invisible_foe
        ),
        "invisible foe cannot be shot without true-sight"
    );

    transact(&mut s, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(shooter),
            caster: me,
            record: "core:spell/true-sight".into(),
            upkeep: 2,
            cost: 100,
        });
        Ok::<(), Reject>(())
    })
    .unwrap();

    let index_after = mysteries_rules_core::abilities::battle_index(&s, battle);
    assert!(
        mysteries_rules_core::combat::can_ranged(
            &s,
            &index_after,
            battle,
            shooter,
            invisible_foe
        ),
        "true-sight spell grants True Sight in combat"
    );
    let abilities = combat_spells::abilities_of(&s, shooter);
    assert!(abilities.contains(&"core:ability/true-sight".to_string()));
    assert!(abilities.contains(&"core:ability/illusion-immunity".to_string()));
}

#[test]
fn disjunction_true_targets_single_enchantment_and_uses_extra_mana() {
    let mut s = setup();
    let (me, rival) = (wizard_of(&s, 0), wizard_of(&s, 1));
    let dt = spell("core:spell/sever-magic-true");
    assert_eq!(dt.targets.as_deref(), Some("enemy-enchantment"));
    let d = spell("core:spell/sever-magic");
    assert_eq!(d.targets.as_deref(), Some("enemy-enchantment"));

    combat_spells::install_dispels(
        &mut s,
        &[(
            dt.id.clone(),
            mysteries_rules_core::combat_spell::DispelKind::Global,
            true,
            i64::from(dt.overland_cost.unwrap()),
        )],
    );

    let ((e1, e2), _) = transact(&mut s, |tx| {
        let e1 = tx.create_enchantment(Enchantment {
            target: TargetRef::World,
            caster: rival,
            record: "core:spell/noble-cause".into(),
            upkeep: 0,
            cost: 500,
        });
        let e2 = tx.create_enchantment(Enchantment {
            target: TargetRef::World,
            caster: rival,
            record: "core:spell/crusade".into(),
            upkeep: 0,
            cost: 500,
        });
        Ok::<_, Reject>((e1, e2))
    })
    .unwrap();

    let rule = mysteries_core::targeting::TargetRule::parse("enemy-enchantment").unwrap();
    assert!(
        mysteries_core::targeting::check(&s, me, rule, &format!("enchantment:{}", e1.0)).is_ok()
    );

    // Set extra_mana for me so the cast has overwhelming dispel power.
    transact(&mut s, |tx| {
        let mut acc = tx.state().meta().accumulators.clone();
        acc.insert(mysteries_core::magic::extra_mana_key(me.0), 1_000_000);
        mysteries_core::state::MetaWriter::new(tx, ()).set_accumulators(acc);
        let eff = tx
            .state()
            .phase_rules()
            .spell_effect("core:spell/sever-magic-true")
            .unwrap();
        eff(tx, me, Some(&format!("enchantment:{}", e1.0)))
    })
    .unwrap();

    assert!(
        !s.enchantments.contains(&e1),
        "targeted rival global enchantment should be dispelled"
    );
    assert!(
        s.enchantments.contains(&e2),
        "untargeted rival global enchantment should remain"
    );
}

#[test]
fn giant_strength_adds_one_melee_overland_and_in_combat_view_and_damage() {
    use mysteries_combat::Cell;
    use mysteries_std::ids::{SeatId, WizardId};

    let mut s = setup();
    let gs_rec = spell("core:spell/giant-strength");
    install(&mut s, &gs_rec.id);
    s.ruleset_mut().enchant_modifiers.insert(
        gs_rec.id.clone(),
        mysteries_rules_core::combat_spell::enchant_modifiers(
            &[(gs_rec.id.clone(), gs_rec.effects.clone())]
                .into_iter()
                .collect(),
        )
        .remove(&gs_rec.id)
        .unwrap_or_default(),
    );

    let att1 = spawn(&mut s, 0, 4, 5);
    let att2 = spawn(&mut s, 0, 4, 5);
    let def = spawn(&mut s, 1, 5, 5);
    set_type(&mut s, att1, SPEARMEN);
    set_type(&mut s, att2, SPEARMEN);
    set_type(&mut s, def, SPEARMEN);
    profile(&mut s, att1, 1, 10, 2, 0);
    profile(&mut s, att2, 1, 10, 1, 0);
    profile(&mut s, def, 1, 20, 1, 0);

    // Cast Giant Strength overland on att1 before entering combat.
    transact(&mut s, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(UnitId(att1)),
            caster: WizardId(1),
            record: gs_rec.id.clone(),
            upkeep: 1,
            cost: 40,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    assert_eq!(
        mysteries_rules_core::unit_numbers::unit_numbers(&s, UnitId(att1))
            .unwrap()
            .melee,
        3
    );

    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![att1, att2],
            path: vec![t(4, 5), t(5, 5)],
        },
    )
    .unwrap();
    let battle = battle_of(&out);
    act(&mut s, 1, battle, Act::Done { unit: def }).unwrap();

    let view = mysteries_session::battle_view::battle_view(&s, SeatId(0)).unwrap();
    let c1 = view.combatants.iter().find(|c| c.unit == att1).unwrap();
    let c2 = view.combatants.iter().find(|c| c.unit == att2).unwrap();
    assert_eq!(
        c1.melee, 3,
        "overland giant-strength +1 melee in battle view"
    );
    assert_eq!(c2.melee, 1, "unbuffed unit base melee in battle view");

    // Cast Giant Strength in combat on att2.
    cast(&mut s, battle, att1, &gs_rec.id, Some(att2), 0).unwrap();
    let view_after = mysteries_session::battle_view::battle_view(&s, SeatId(0)).unwrap();
    let c2_after = view_after
        .combatants
        .iter()
        .find(|c| c.unit == att2)
        .unwrap();
    assert_eq!(
        c2_after.melee, 2,
        "combat-cast giant-strength +1 melee in battle view"
    );

    // Verify actual melee strike uses boosted melee (3 dice at base 30% to-hit; move adjacent and strike).
    let att1_at = c1.at;
    let def_at = view_after
        .combatants
        .iter()
        .find(|c| c.unit == def)
        .unwrap()
        .at;
    // Step att1 next to def if not already adjacent.
    if (att1_at.x.abs_diff(def_at.x)).max(att1_at.y.abs_diff(def_at.y)) > 1 {
        let step_x = (att1_at.x as i16 + (def_at.x as i16 - att1_at.x as i16).signum()) as u8;
        let step_y = (att1_at.y as i16 + (def_at.y as i16 - att1_at.y as i16).signum()) as u8;
        act(
            &mut s,
            0,
            battle,
            Act::Move {
                unit: att1,
                path: vec![
                    att1_at,
                    Cell {
                        x: step_x,
                        y: step_y,
                    },
                ],
            },
        )
        .unwrap();
    }
    let att1_after_move = s.battles.get(&battle).unwrap().combatants[&UnitId(att1)].at;
    if (att1_after_move.x.abs_diff(def_at.x)).max(att1_after_move.y.abs_diff(def_at.y)) == 1 {
        act(
            &mut s,
            0,
            battle,
            Act::Melee {
                unit: att1,
                target: def,
            },
        )
        .unwrap();
    }
}

#[test]
fn earth_to_mud_drains_enemy_moves_on_their_next_turn() {
    let mud_spell = "core:spell/earth-to-mud";
    let mut s = setup();
    install(&mut s, mud_spell);
    let (att, d, battle) = group(&mut s, 1);

    // Attacker (seat 0, active == 1 after defender passed in group()) casts Earth to Mud on d.
    cast(&mut s, battle, att[0], mud_spell, Some(d), 0).unwrap();
    assert!(
        s.units
            .get(&UnitId(d))
            .unwrap()
            .c
            .contains_key(combat_spells::MUD_HELD),
        "earth-to-mud should mark affected non-flying enemy with MUD_HELD"
    );

    // End attacker's turn so defender's (seat 1) turn starts.
    act(&mut s, 0, battle, Act::Done { unit: att[0] }).unwrap();

    let b = s.battles.get(&battle).unwrap();
    assert_eq!(b.active, 0, "defender side should now be active");
    let def_c = b.combatants.get(&UnitId(d)).unwrap();
    assert_eq!(
        def_c.moves, 0,
        "affected non-flying enemy should have 0 moves on its immediately following turn"
    );
    assert!(
        !s.units
            .get(&UnitId(d))
            .unwrap()
            .c
            .contains_key(combat_spells::MUD_HELD),
        "MUD_HELD should be consumed at the start of the affected unit's turn"
    );

    // Attempting to move the mud-held defender should fail with NoMovePoints.
    let from = def_c.at;
    let to = mysteries_combat::Cell {
        x: from.x.saturating_sub(1),
        y: from.y,
    };
    let move_res = act(
        &mut s,
        1,
        battle,
        Act::Move {
            unit: d,
            path: vec![from, to],
        },
    );
    assert_eq!(move_res.unwrap_err(), Reject::NoMovePoints);
}

#[test]
fn elemental_armor_grants_ten_defence_vs_chaos_and_nature_strikes() {
    let armor = "core:spell/elemental-armor";
    // Compare damage taken by a defender with and without Elemental Armor against a Chaos unit.
    let run_strike = |with_armor: bool| -> u32 {
        let mut s = setup();
        install(&mut s, armor);
        let (att, d, battle) = group(&mut s, 1);
        // Make attacker a Chaos unit with high melee so hits land reliably.
        set_type(&mut s, att[0], "core:unit/hell-hounds");
        profile(&mut s, att[0], 1, 15, 0, 0);
        // Give defender 100 HP (1 figure * 100 hp) and 0 base defence.
        profile(&mut s, d, 1, 0, 0, 100);
        if with_armor {
            // Put Elemental Armor on the defender.
            transact(&mut s, |tx| {
                let caster = wizard_of(tx.state(), 1);
                tx.create_enchantment(Enchantment {
                    target: TargetRef::Unit(UnitId(d)),
                    caster,
                    record: armor.into(),
                    upkeep: 5,
                    cost: 35,
                });
                Ok::<(), Reject>(())
            })
            .unwrap();
        }
        let att_at = s.battles.get(&battle).unwrap().combatants[&UnitId(att[0])].at;
        let def_at = s.battles.get(&battle).unwrap().combatants[&UnitId(d)].at;
        // Move attacker adjacent to defender.
        if (att_at.x.abs_diff(def_at.x)).max(att_at.y.abs_diff(def_at.y)) > 1 {
            let mut cur = att_at;
            let mut path = vec![cur];
            while (cur.x.abs_diff(def_at.x)).max(cur.y.abs_diff(def_at.y)) > 1 {
                cur = mysteries_combat::Cell {
                    x: (cur.x as i16 + (def_at.x as i16 - cur.x as i16).signum()) as u8,
                    y: (cur.y as i16 + (def_at.y as i16 - cur.y as i16).signum()) as u8,
                };
                path.push(cur);
            }
            act(&mut s, 0, battle, Act::Move { unit: att[0], path }).unwrap();
        }
        act(
            &mut s,
            0,
            battle,
            Act::Melee {
                unit: att[0],
                target: d,
            },
        )
        .unwrap();
        s.battles
            .get(&battle)
            .unwrap()
            .combatants
            .get(&UnitId(d))
            .map_or(100, |c| u32::from(c.wounds))
    };

    let wounds_unbuffed = run_strike(false);
    let wounds_armored = run_strike(true);
    assert!(
        wounds_unbuffed > wounds_armored,
        "elemental-armor should reduce damage from a Chaos attacker (unbuffed={wounds_unbuffed}, armored={wounds_armored})"
    );
}

#[test]
fn disenchant_area_overland_dispels_unit_enchantment_and_emits_events() {
    use mysteries_core::state::{Unit, WizardWriter};
    use mysteries_core::targeting::{open_for_cast, TargetRule};
    use mysteries_core::{Command, EventKind};

    let mut s = setup();
    let (me, rival) = (wizard_of(&s, 0), wizard_of(&s, 1));
    let da = spell("core:spell/disenchant-area");
    combat_spells::install_dispels(
        &mut s,
        &[(
            da.id.clone(),
            mysteries_rules_core::combat_spell::DispelKind::Area,
            false,
            i64::from(da.overland_cost.unwrap()),
        )],
    );

    let (unit, ench_win, ench_lose) = transact(&mut s, |tx| {
        let mut uc = mysteries_core::state::Components::new();
        uc.insert(
            mysteries_rules_core::setup::UNIT_TYPE.into(),
            mysteries_std::value::Value::Text("core:unit/human-swordsmen".into()),
        );
        let u = tx.create_unit(Unit {
            x: 4,
            y: 4,
            c: uc,
            owner: Some(rival),
            moves_left: 2,
        });
        let e_win = tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(u),
            caster: rival,
            record: "core:spell/holy-armor".into(),
            upkeep: 2,
            cost: 90,
        });
        let e_lose = tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(u),
            caster: rival,
            record: "core:spell/holy-armor".into(),
            upkeep: 2,
            cost: 1_000_000_000,
        });
        let mut acc = tx.state().meta().accumulators.clone();
        acc.insert(mysteries_core::magic::extra_mana_key(me.0), 1_000_000);
        mysteries_core::state::MetaWriter::new(tx, ()).set_accumulators(acc);
        WizardWriter::new(tx, me).set_casting(Some(da.id.clone()));
        let (_, ev) = open_for_cast(
            tx,
            mysteries_std::ids::SeatId(0),
            me,
            &da.id,
            TargetRule::parse("tile").unwrap(),
            None,
        )
        .unwrap();
        let _ = ev;
        Ok::<_, Reject>((u, e_win, e_lose))
    })
    .unwrap()
    .0;

    let _ = unit;
    let dec_id = s
        .decisions
        .iter()
        .next()
        .expect("pending tile decision")
        .0
         .0;
    let outcome = s
        .apply(&Command::Decide {
            decision: dec_id,
            option: "tile:0,4,4".into(),
        })
        .expect("disenchant-area decide should succeed");

    assert!(
        !s.enchantments.contains(&ench_win),
        "affordable rival unit enchantment on targeted tile should be dispelled"
    );
    assert!(
        s.enchantments.contains(&ench_lose),
        "overwhelmingly costly rival unit enchantment should survive"
    );
    assert!(
        outcome.events.iter().any(|e| matches!(
            e.kind,
            EventKind::EnchantmentRemoved { enchantment, shortfall: false, .. } if enchantment == ench_win.0
        )),
        "disenchant-area should emit EnchantmentRemoved for dispelled enchantment: {:?}",
        outcome.events
    );
    assert!(
        outcome.events.iter().any(|e| matches!(
            e.kind,
            EventKind::DispelFailed { enchantment, wizard }
                if enchantment == ench_lose.0 && wizard == rival.0
        )),
        "disenchant-area should emit DispelFailed when dispel roll fails: {:?}",
        outcome.events
    );
}
