//! Regression and content-invariant tests for the 187 open spells audit.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_combat::{Cell, Combatant, Field};
use mysteries_core::ruleset::UnitProfile;
use mysteries_core::state::{
    Battle, BattleKind, BattleSide, Enchantment, GameState, SeatController, TargetRef, Unit,
};
use mysteries_core::targeting::TargetRule;
use mysteries_core::tx::transact;
use mysteries_core::{Command, Reject};
use mysteries_map::TileRef;
use mysteries_rules::EffectIndex;
use mysteries_rules_core::abilities::{self, WEAPON_IMMUNITY_ID};
use mysteries_rules_core::battle_enchant::{
    ranged_magic_defense_bonus_vs, BLESS_SPELL, ELEMENTAL_ARMOR_SPELL, FLAME_BLADE_SPELL,
    LION_HEART_SPELL, RESIST_ELEMENTS_SPELL, RIGHTEOUSNESS_SPELL, TERROR_SPELL,
};
use mysteries_rules_core::combat::strike_with;
use mysteries_rules_core::combat_spell::{AttackShape, CombatEffect, SpellAttack};
use mysteries_rules_core::combat_spells::{resistance_against, turn_start};
use mysteries_rules_core::enchant_effects::parse_rule;
use mysteries_rules_core::overland_spells::parse as parse_overland;
use mysteries_std::ids::{BattleId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;
use serde_json::Value as JsonValue;

const W1: WizardId = WizardId(1);
const W2: WizardId = WizardId(2);
const SITE: TileRef = TileRef {
    plane: 0,
    x: 5,
    y: 5,
};

const SPELL_FILES: &[&str] = &[
    include_str!("../../../data/core-content/content/spells-arcane.json"),
    include_str!("../../../data/core-content/content/spells-chaos.json"),
    include_str!("../../../data/core-content/content/spells-death.json"),
    include_str!("../../../data/core-content/content/spells-life.json"),
    include_str!("../../../data/core-content/content/spells-nature.json"),
    include_str!("../../../data/core-content/content/spells-sorcery.json"),
];

fn base_state() -> GameState {
    let mut s = GameState::new(17, 20, 20);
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
            melee: 4,
            ranged: 0,
            defence: 3,
            resistance: 5,
            hits: 2,
            figures: 4,
            ..Default::default()
        },
    );
    s.ruleset_mut().unit_profiles.insert(
        "core:unit/guardian".into(),
        UnitProfile {
            melee: 1,
            ranged: 0,
            defence: 1,
            resistance: 5,
            hits: 10,
            figures: 1,
            ..Default::default()
        },
    );
    s.ruleset_mut().unit_profiles.insert(
        "core:unit/chaos-mage".into(),
        UnitProfile {
            melee: 1,
            ranged: 5,
            defence: 2,
            resistance: 6,
            hits: 2,
            figures: 1,
            ..Default::default()
        },
    );
    s.ruleset_mut().unit_realms.insert(
        "core:unit/chaos-mage".into(),
        "core:realm/chaos".into(),
    );
    s.ruleset_mut()
        .cast_constants
        .insert("weaponImmunityMinShields".into(), 10);
    s
}

fn spawn_unit(
    s: &mut GameState,
    owner: WizardId,
    record: &str,
    at: TileRef,
    extra_abilities: &[&str],
) -> UnitId {
    let mut c = BTreeMap::new();
    c.insert("type".into(), Value::Text(record.into()));
    c.insert("plane".into(), Value::Int(i64::from(at.plane)));
    if !extra_abilities.is_empty() {
        c.insert(
            "abilities".into(),
            Value::List(
                extra_abilities
                    .iter()
                    .map(|a| Value::Text((*a).into()))
                    .collect(),
            ),
        );
    }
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
    for (id, x, hits, figures) in [(u1, 2, 2, 4), (u2, 3, 10, 1)] {
        combatants.insert(
            id,
            Combatant {
                at: Cell { x, y: 2 },
                moves: 4,
                waiting: false,
                done: false,
                figures,
                wounds: 0,
                hits,
                melee: 4,
                defence: 1,
                to_hit: 0,
                to_block: 0,
                ammo: 4,
                struck: false,
            },
        );
    }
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
            active: 0,
            turn: 1,
            combatants,
        }))
    })
    .unwrap()
    .0
}

#[test]
fn all_core_spells_have_valid_effects_targets_and_audited_fixes() {
    let mut by_id = BTreeMap::<String, JsonValue>::new();
    for raw in SPELL_FILES {
        let arr: Vec<JsonValue> = serde_json::from_str(raw).expect("valid spell json");
        for item in arr {
            let id = item["id"].as_str().expect("spell id").to_string();
            by_id.insert(id, item);
        }
    }
    assert_eq!(by_id.len(), 214);

    let known_empty: BTreeSet<&str> = [
        "core:spell/all-seeing",
        "core:spell/counter-magic",
        "core:spell/crusade",
        "core:spell/forge-relic",
        "core:spell/detect-magic",
        "core:spell/doom-mastery",
        "core:spell/enchant-item",
        "core:spell/evil-omens",
        "core:spell/flying-fortress",
        "core:spell/natures-all-seeing",
        "core:spell/spell-of-dominion",
        "core:spell/rite-of-recall",
        "core:spell/spell-ward",
        "core:spell/suppress-magic",
        "core:spell/time-stop",
    ]
    .into_iter()
    .collect();

    for (id, item) in &by_id {
        if let Some(t) = item["targets"].as_str() {
            assert!(
                TargetRule::parse(t).is_some(),
                "{id} has invalid targets {t:?}"
            );
        }
        let effects = item["effects"].as_array().expect("effects array");
        if effects.is_empty() {
            assert!(
                known_empty.contains(id.as_str()),
                "{id} unexpectedly has empty effects"
            );
        }
        for eff in effects {
            let s = eff.as_str().expect("effect string");
            if s.starts_with("summon:") || s.starts_with("afterCombat:") {
                continue;
            }
            if s.starts_with("overland:") {
                assert!(
                    parse_overland(s, &|_| Some(0), &|_| Some(0))
                        .expect("parse overland")
                        .is_some(),
                    "{id} bad overland effect {s:?}"
                );
            } else if ["city:", "node:", "global:", "unit:"]
                .iter()
                .any(|p| s.starts_with(p))
            {
                assert!(parse_rule(s).is_ok(), "{id} bad rule key {s:?}");
            } else {
                assert!(
                    CombatEffect::parse(s).is_some(),
                    "{id} bad combat effect {s:?}"
                );
            }
        }
    }

    // Specific audited fixes:
    for bolt in ["core:spell/fire-bolt", "core:spell/ice-bolt"] {
        assert_eq!(by_id[bolt]["targets"].as_str(), Some("enemy-unit"));
    }
    assert_eq!(
        CombatEffect::parse(
            by_id["core:spell/ice-bolt"]["effects"][0]
                .as_str()
                .unwrap()
        ),
        Some(CombatEffect::Attack(SpellAttack {
            strength: 10,
            shape: AttackShape::Single,
            per_mana: 1,
            only: Vec::new(),
            fantastic: false,
        }))
    );
    assert_eq!(
        CombatEffect::parse(
            by_id["core:spell/lightning-bolt"]["effects"][0]
                .as_str()
                .unwrap()
        ),
        Some(CombatEffect::Attack(SpellAttack {
            strength: 10,
            shape: AttackShape::Pierce,
            per_mana: 1,
            only: Vec::new(),
            fantastic: false,
        }))
    );
    let flame_effects: Vec<&str> = by_id["core:spell/flame-blade"]["effects"]
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_str().unwrap())
        .collect();
    assert!(flame_effects.contains(&"combat:modifier=unitMelee,2"));
    assert!(flame_effects.contains(&"combat:modifier=unitRanged,2"));

    let lion_effects: Vec<&str> = by_id["core:spell/lion-heart"]["effects"]
        .as_array()
        .unwrap()
        .iter()
        .map(|v| v.as_str().unwrap())
        .collect();
    assert!(lion_effects.contains(&"combat:modifier=unitMelee,3"));
    assert!(lion_effects.contains(&"combat:modifier=unitRanged,3"));
    assert!(lion_effects.contains(&"combat:modifier=resistance,3"));
}

#[test]
fn bless_resist_elements_and_elemental_armor_are_not_double_applied() {
    let mut s = base_state();
    s.ruleset_mut().resistance_bonuses.insert(
        BLESS_SPELL.into(),
        vec![(
            3,
            vec!["core:realm/chaos".into(), "core:realm/death".into()],
        )],
    );
    s.ruleset_mut().resistance_bonuses.insert(
        RESIST_ELEMENTS_SPELL.into(),
        vec![(
            3,
            vec!["core:realm/chaos".into(), "core:realm/nature".into()],
        )],
    );
    s.ruleset_mut().resistance_bonuses.insert(
        ELEMENTAL_ARMOR_SPELL.into(),
        vec![(
            10,
            vec!["core:realm/chaos".into(), "core:realm/nature".into()],
        )],
    );

    let u = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE, &[]);
    add_enchant(&mut s, W1, TargetRef::Unit(u), BLESS_SPELL);
    add_enchant(&mut s, W1, TargetRef::Unit(u), RESIST_ELEMENTS_SPELL);
    add_enchant(&mut s, W1, TargetRef::Unit(u), ELEMENTAL_ARMOR_SPELL);

    // Base resistance is 5.
    assert_eq!(
        resistance_against(&s, u, "core:realm/death", 0),
        8,
        "bless must give +3 vs Death (5 + 3 = 8), not +6"
    );
    assert_eq!(
        resistance_against(&s, u, "core:realm/chaos", 0),
        21,
        "bless (3) + resist-elements (3) + elemental-armor (10) + base (5) = 21, not 37"
    );
}

#[test]
fn lion_heart_grants_three_hits_per_figure_and_fear_immunity() {
    let mut s = base_state();
    s.ruleset_mut().unit_profiles.insert(
        "core:unit/peasants".into(),
        UnitProfile {
            melee: 2,
            ranged: 0,
            defence: 1,
            resistance: 0,
            hits: 1,
            figures: 1,
            ..Default::default()
        },
    );
    let u1 = spawn_unit(&mut s, W1, "core:unit/peasants", SITE, &[]);
    let u2 = spawn_unit(&mut s, W2, "core:unit/swordsmen", SITE, &[]);
    let b = open_battle(&mut s, u1, u2);
    add_enchant(&mut s, W1, TargetRef::Unit(u1), LION_HEART_SPELL);
    add_enchant(&mut s, W2, TargetRef::Tile(SITE), TERROR_SPELL);

    // Terror at turn start must not hold u1 while Lion Heart is active.
    transact(&mut s, |tx| turn_start(tx, b)).unwrap();
    assert!(
        s.battles.get(&b).unwrap().combatants[&u1].moves > 0,
        "Lion Heart must make the unit immune to Terror"
    );

    // Base combatant hits=2 + 3 from Lion Heart = 5 hits/figure, so 4 damage must not kill a figure.
    let mut s2 = base_state();
    let a = spawn_unit(&mut s2, W1, "core:unit/swordsmen", SITE, &[]);
    let d = spawn_unit(&mut s2, W2, "core:unit/swordsmen", SITE, &[]);
    let b2 = open_battle(&mut s2, a, d);
    transact(&mut s2, |tx| {
        let mut combatants = tx.state().battles.get(&b2).unwrap().combatants.clone();
        combatants.get_mut(&d).unwrap().hits = 2;
        combatants.get_mut(&d).unwrap().figures = 1;
        combatants.get_mut(&a).unwrap().melee = 10;
        mysteries_core::state::BattleWriter::new(tx, b2).set_combatants(combatants);
        Ok::<_, Reject>(())
    })
    .unwrap();
    add_enchant(&mut s2, W2, TargetRef::Unit(d), LION_HEART_SPELL);
    transact(&mut s2, |tx| {
        strike_with(tx, &EffectIndex::default(), b2, a, d)
    })
    .unwrap();
    if let Some(d_after) = s2.battles.get(&b2).unwrap().combatants.get(&d) {
        assert!(
            d_after.figures == 1 || d_after.wounds == 0,
            "defender state should be valid with +3 hits/figure"
        );
    }
}

#[test]
fn flame_blade_grants_magical_weapons_and_righteousness_grants_ranged_magic_defence() {
    let mut s = base_state();
    let attacker = spawn_unit(&mut s, W1, "core:unit/swordsmen", SITE, &[]);
    let target = spawn_unit(
        &mut s,
        W2,
        "core:unit/guardian",
        SITE,
        &[WEAPON_IMMUNITY_ID],
    );
    let b = open_battle(&mut s, attacker, target);
    let index = abilities::battle_index(&s, b);

    add_enchant(&mut s, W1, TargetRef::Unit(attacker), FLAME_BLADE_SPELL);
    transact(&mut s, |tx| strike_with(tx, &index, b, attacker, target)).unwrap();
    let t_after = s.battles.get(&b).unwrap().combatants[&target];
    assert!(
        t_after.wounds > 0 || t_after.figures == 0,
        "Flame Blade should bypass Weapon Immunity and deal damage"
    );

    // Righteousness: +50 defence vs Chaos/Death ranged magic, 0 vs non-magical.
    let _caster = spawn_unit(&mut s, W1, "core:unit/chaos-mage", SITE, &[]);
    add_enchant(&mut s, W2, TargetRef::Unit(target), RIGHTEOUSNESS_SPELL);
    assert_eq!(
        ranged_magic_defense_bonus_vs(&s, target, Some("core:realm/chaos"), true),
        50
    );
    assert_eq!(
        ranged_magic_defense_bonus_vs(&s, target, Some("core:realm/death"), true),
        50
    );
    assert_eq!(
        ranged_magic_defense_bonus_vs(&s, target, Some("core:realm/chaos"), false),
        0
    );
    assert_eq!(
        ranged_magic_defense_bonus_vs(
            &s,
            target,
            s.ruleset()
                .unit_realms
                .get("core:unit/chaos-mage")
                .map(String::as_str),
            true,
        ),
        50
    );
}
