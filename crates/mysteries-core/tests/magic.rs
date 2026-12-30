//! T-071: power shares, their locks and Alchemy as commands (ECO-08, ECO-12; design, design).
//! The power phase and its AT-ECO-07 to AT-ECO-11 rules are in mysteries-rules-core's tests.

use crate::common::run;
use mysteries_core::magic::{AlchemyRules, MagicSplit, ALCHEMY_WIZARD_TRAIT};
use mysteries_core::options::OptionValue;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{SeatController, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, GameState, Reject};
use mysteries_std::ids::{SeatId, WizardId};

/// Seat 0 with wizard 1, 100 gold and an alchemy ratio of 2:1 (1:1 with the wizard_trait).
fn game() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = Ruleset {
        alchemy: Some(AlchemyRules {
            gold_per_mana: 2,
            wizard_trait_gold_per_mana: 1,
        }),
        ..Ruleset::default()
    };
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s.apply(&Command::SetStartingGold {
        wizard: 1,
        gold: 100,
    })
    .unwrap();
    s
}

fn wizard(s: &GameState) -> mysteries_core::state::Wizard {
    s.wizards.get(&WizardId(1)).cloned().expect("wizard 1")
}

#[test]
fn a_new_wizard_starts_at_33_34_33_with_no_locks() {
    let s = game();
    assert_eq!(wizard(&s).split, MagicSplit::default());
    assert_eq!(wizard(&s).mana, 0);
    assert_eq!(wizard(&s).skill_points, 0);
}

#[test]
fn moving_a_slider_is_linked_and_locks_hold() {
    let mut s = game();
    run(
        &mut s,
        0,
        Command::MagicSetLock {
            wizard: 1,
            slider: "research".into(),
            locked: true,
        },
    )
    .expect("lock research");
    run(
        &mut s,
        0,
        Command::MagicSetSplit {
            wizard: 1,
            slider: "mana".into(),
            share: 500,
        },
    )
    .expect("move mana");
    let split = wizard(&s).split;
    assert_eq!((split.mana, split.research, split.skill), (500, 340, 160));
    assert!(split.lock_research);
}

#[test]
fn a_locked_slider_is_refused_and_changes_nothing() {
    let mut s = game();
    run(
        &mut s,
        0,
        Command::MagicSetLock {
            wizard: 1,
            slider: "mana".into(),
            locked: true,
        },
    )
    .unwrap();
    let before = s.hash();
    assert_eq!(
        run(
            &mut s,
            0,
            Command::MagicSetSplit {
                wizard: 1,
                slider: "mana".into(),
                share: 100,
            },
        )
        .unwrap_err(),
        Reject::SliderLocked("mana".into())
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn an_unknown_slider_or_share_is_refused() {
    let mut s = game();
    assert_eq!(
        run(
            &mut s,
            0,
            Command::MagicSetSplit {
                wizard: 1,
                slider: "fame".into(),
                share: 100,
            },
        )
        .unwrap_err(),
        Reject::UnknownMagicSlider("fame".into())
    );
    assert_eq!(
        run(
            &mut s,
            0,
            Command::MagicSetSplit {
                wizard: 1,
                slider: "skill".into(),
                share: 1001,
            },
        )
        .unwrap_err(),
        Reject::ShareOutOfRange
    );
}

#[test]
fn another_seat_cannot_move_the_split() {
    let mut s = game();
    assert_eq!(
        run(
            &mut s,
            1,
            Command::MagicSetSplit {
                wizard: 1,
                slider: "mana".into(),
                share: 100,
            },
        )
        .unwrap_err(),
        Reject::NotYourWizard(1)
    );
}

#[test]
fn a_hundred_gold_makes_fifty_mana_without_the_wizard_trait() {
    // AT-ECO-12: no Alchemy wizard_trait, so 2 gold to 1 mana.
    let mut s = game();
    run(
        &mut s,
        0,
        Command::AlchemyConvert {
            wizard: 1,
            from: "gold".into(),
            amount: 100,
        },
    )
    .expect("convert 100 gold");
    assert_eq!(wizard(&s).mana, 50);
    assert_eq!(wizard(&s).gold, 0);
}

#[test]
fn a_hundred_gold_makes_a_hundred_mana_with_the_wizard_trait() {
    let mut s = game();
    // Setup sets the wizard_trait option from the wizard's wizard_traits.
    transact(&mut s, |tx| {
        let mut options = tx
            .state()
            .wizards
            .get(&WizardId(1))
            .unwrap()
            .options
            .clone();
        options.insert(ALCHEMY_WIZARD_TRAIT.into(), OptionValue::Bool(true));
        WizardWriter::new(tx, WizardId(1)).set_options(options);
        Ok(())
    })
    .unwrap();
    run(
        &mut s,
        0,
        Command::AlchemyConvert {
            wizard: 1,
            from: "gold".into(),
            amount: 100,
        },
    )
    .expect("convert 100 gold");
    assert_eq!(wizard(&s).mana, 100);
}

#[test]
fn odd_gold_is_not_charged_and_too_little_is_refused() {
    let mut s = game();
    run(
        &mut s,
        0,
        Command::AlchemyConvert {
            wizard: 1,
            from: "gold".into(),
            amount: 101,
        },
    )
    .unwrap();
    // 101 gold makes 50 mana and charges the 100 that were used; no whole mana is left over.
    assert_eq!((wizard(&s).mana, wizard(&s).gold), (50, 0));
    let before = s.hash();
    assert_eq!(
        run(
            &mut s,
            0,
            Command::AlchemyConvert {
                wizard: 1,
                from: "gold".into(),
                amount: 1,
            },
        )
        .unwrap_err(),
        Reject::NothingToConvert
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn mana_converts_back_to_gold_and_refuses_when_short() {
    let mut s = game();
    run(
        &mut s,
        0,
        Command::AlchemyConvert {
            wizard: 1,
            from: "gold".into(),
            amount: 100,
        },
    )
    .unwrap();
    run(
        &mut s,
        0,
        Command::AlchemyConvert {
            wizard: 1,
            from: "mana".into(),
            amount: 20,
        },
    )
    .unwrap();
    assert_eq!((wizard(&s).mana, wizard(&s).gold), (30, 10));
    let before = s.hash();
    assert_eq!(
        run(
            &mut s,
            0,
            Command::AlchemyConvert {
                wizard: 1,
                from: "mana".into(),
                amount: 31,
            },
        )
        .unwrap_err(),
        Reject::InsufficientMana {
            price: 31,
            mana: 30
        }
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn alchemy_without_rules_is_refused() {
    let mut s = game();
    *s.ruleset_mut() = Ruleset::default();
    assert_eq!(
        run(
            &mut s,
            0,
            Command::AlchemyConvert {
                wizard: 1,
                from: "gold".into(),
                amount: 10,
            },
        )
        .unwrap_err(),
        Reject::NoRules
    );
}

#[test]
fn t_829c_a_legacy_spell_cast_payload_reads_zero_extra_mana() {
    let legacy = r#"{"t":"SpellCast","wizard":1,"spell":"x"}"#;
    let cmd: mysteries_core::Command = serde_json::from_str(legacy).expect("legacy payload reads");
    match cmd {
        mysteries_core::Command::SpellCast { extra_mana, .. } => assert_eq!(extra_mana, 0),
        other => panic!("{other:?}"),
    }
}

#[test]
fn odd_mana_is_not_charged_and_alchemy_wizard_trait_converts_mana_at_one_to_one() {
    let mut s = game();
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_mana(25);
        Ok(())
    })
    .unwrap();
    run(
        &mut s,
        0,
        Command::AlchemyConvert {
            wizard: 1,
            from: "mana".into(),
            amount: 5,
        },
    )
    .unwrap();
    // 5 mana makes 2 gold at 2:1 and charges only the 4 mana used.
    assert_eq!((wizard(&s).mana, wizard(&s).gold), (21, 102));

    transact(&mut s, |tx| {
        let mut options = tx
            .state()
            .wizards
            .get(&WizardId(1))
            .unwrap()
            .options
            .clone();
        options.insert(ALCHEMY_WIZARD_TRAIT.into(), OptionValue::Bool(true));
        WizardWriter::new(tx, WizardId(1)).set_options(options);
        Ok(())
    })
    .unwrap();
    run(
        &mut s,
        0,
        Command::AlchemyConvert {
            wizard: 1,
            from: "mana".into(),
            amount: 10,
        },
    )
    .unwrap();
    assert_eq!((wizard(&s).mana, wizard(&s).gold), (11, 112));
}

#[test]
fn rite_of_recall_is_refused_when_not_banished_and_forge_grant_is_refused() {
    let mut s = game();
    s.ruleset_mut().conquest = Some(mysteries_core::ruleset::ConquestRules {
        return_spells: ["test:spell/return".into()].into_iter().collect(),
        ..Default::default()
    });
    s.ruleset_mut().forge = Some(mysteries_core::forge::ForgeRules {
        grants: ["test:spell/enchant-item".into()].into_iter().collect(),
        ..Default::default()
    });
    transact(&mut s, |tx| {
        let mut known = tx.state().wizards.get(&WizardId(1)).unwrap().known.clone();
        known.insert("test:spell/return".into());
        known.insert("test:spell/enchant-item".into());
        WizardWriter::new(tx, WizardId(1)).set_known(known);
        Ok(())
    })
    .unwrap();

    assert_eq!(
        run(
            &mut s,
            0,
            Command::SpellCast {
                wizard: 1,
                spell: "test:spell/return".into(),
                extra_mana: 0,
            },
        ),
        Err(Reject::InvalidOption("not-banished".into()))
    );
    assert_eq!(
        run(
            &mut s,
            0,
            Command::SpellCast {
                wizard: 1,
                spell: "test:spell/enchant-item".into(),
                extra_mana: 0,
            },
        ),
        Err(Reject::InvalidOption("use-item-crafting".into()))
    );
}

#[test]
fn duplicate_unit_or_city_enchantment_is_refused() {
    use mysteries_core::state::{City, Components, Enchantment, TargetRef, Unit, OWNER};
    use mysteries_core::targeting::{open_for_cast, TargetRule};
    use mysteries_std::ids::CityId;
    use mysteries_std::value::Value;

    let mut s = game();
    let (unit_id, city_id) = transact(&mut s, |tx| {
        let u = tx.create_unit(Unit {
            x: 1,
            y: 1,
            c: Components::new(),
            owner: Some(WizardId(1)),
            moves_left: 2,
        });
        let mut cc = Components::new();
        cc.insert(OWNER.into(), Value::Int(1));
        let c = CityId(tx.create_city(City { x: 2, y: 2, c: cc }));
        Ok::<_, Reject>((u, c))
    })
    .unwrap()
    .0;

    // Seed an active unit enchantment and city enchantment.
    transact(&mut s, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(unit_id),
            caster: WizardId(1),
            record: "test:spell/giant-strength".into(),
            upkeep: 1,
            cost: 30,
        });
        tx.create_enchantment(Enchantment {
            target: TargetRef::City(city_id),
            caster: WizardId(1),
            record: "test:spell/dark-rituals".into(),
            upkeep: 2,
            cost: 40,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();

    // Open a spell.target decision for unit enchantment and try to target the already-enchanted unit.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_casting(Some("test:spell/giant-strength".into()));
        open_for_cast(
            tx,
            SeatId(0),
            WizardId(1),
            "test:spell/giant-strength",
            TargetRule::parse("own-unit").unwrap(),
            Some((1, 30)),
        )?;
        Ok::<_, Reject>(())
    })
    .unwrap();
    let dec_unit = *s.decisions.iter().next().unwrap().0;
    assert_eq!(
        run(
            &mut s,
            0,
            Command::Decide {
                decision: dec_unit.0,
                option: format!("unit:{}", unit_id.0),
            },
        ),
        Err(Reject::AlreadyInEffect("test:spell/giant-strength".into()))
    );
    // Cancel the decision so we can test the city enchantment.
    run(
        &mut s,
        0,
        Command::Decide {
            decision: dec_unit.0,
            option: String::new(),
        },
    )
    .unwrap();

    // Open a spell.target decision for city enchantment and try to target the already-enchanted city.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_casting(Some("test:spell/dark-rituals".into()));
        open_for_cast(
            tx,
            SeatId(0),
            WizardId(1),
            "test:spell/dark-rituals",
            TargetRule::parse("own-city").unwrap(),
            Some((2, 40)),
        )?;
        Ok::<_, Reject>(())
    })
    .unwrap();
    let dec_city = *s.decisions.iter().next().unwrap().0;
    assert_eq!(
        run(
            &mut s,
            0,
            Command::Decide {
                decision: dec_city.0,
                option: format!("city:{}", city_id.0),
            },
        ),
        Err(Reject::AlreadyInEffect("test:spell/dark-rituals".into()))
    );
}

#[test]
fn magic_commands_emit_confirmation_events() {
    use mysteries_core::EventKind;

    let mut s = game();
    transact(&mut s, |tx| {
        let mut known = tx.state().wizards.get(&WizardId(1)).unwrap().known.clone();
        known.insert("test:spell/fireball".into());
        WizardWriter::new(tx, WizardId(1)).set_known(known);
        Ok(())
    })
    .unwrap();

    let split_outcome = run(
        &mut s,
        0,
        Command::MagicSetSplit {
            wizard: 1,
            slider: "mana".into(),
            share: 500,
        },
    )
    .expect("set split");
    let split_events: Vec<_> = split_outcome
        .events
        .iter()
        .map(|e| e.kind.clone())
        .collect();
    assert_eq!(
        split_events,
        vec![EventKind::MagicSplitSet {
            wizard: 1,
            mana: 500,
            research: 253,
            skill: 247,
        }]
    );

    let alchemy_outcome = run(
        &mut s,
        0,
        Command::AlchemyConvert {
            wizard: 1,
            from: "gold".into(),
            amount: 20,
        },
    )
    .expect("alchemy");
    let alchemy_events: Vec<_> = alchemy_outcome
        .events
        .iter()
        .map(|e| e.kind.clone())
        .collect();
    assert_eq!(
        alchemy_events,
        vec![EventKind::AlchemyConverted {
            wizard: 1,
            from: "gold".into(),
            spent: 20,
            made: 10,
        }]
    );

    let cast_outcome = run(
        &mut s,
        0,
        Command::SpellCast {
            wizard: 1,
            spell: "test:spell/fireball".into(),
            extra_mana: 0,
        },
    )
    .expect("cast");
    let cast_events: Vec<_> = cast_outcome.events.iter().map(|e| e.kind.clone()).collect();
    assert_eq!(
        cast_events,
        vec![EventKind::SpellCastStarted {
            wizard: 1,
            spell: "test:spell/fireball".into(),
        }]
    );
}

#[test]
fn research_pick_emits_owner_confirmation_event() {
    let mut s = game();
    let offer = "test:spell/fireball";
    transact(&mut s, |tx| {
        mysteries_core::state::WizardWriter::new(tx, WizardId(1))
            .set_offered(std::collections::BTreeSet::from([offer.into()]));
        Ok::<_, Reject>(())
    })
    .unwrap();
    let out = run(
        &mut s,
        0,
        Command::ResearchPick {
            wizard: 1,
            spell: offer.into(),
        },
    )
    .expect("research pick");
    assert_eq!(out.events.len(), 1);
    assert_eq!(
        out.events[0].kind,
        mysteries_core::EventKind::ResearchSet {
            wizard: 1,
            spell: offer.into(),
        }
    );
    assert_eq!(
        out.events[0].vis,
        mysteries_core::Visibility::Owner(WizardId(1))
    );
}

#[test]
fn consecration_cleanses_rival_curses_immediately_on_cast() {
    use mysteries_core::state::{City, Components, Enchantment, TargetRef, OWNER};
    use mysteries_core::targeting::{open_for_cast, TargetRule};
    use mysteries_core::EventKind;
    use mysteries_std::ids::CityId;
    use mysteries_std::value::Value;

    let mut s = game();
    s.ruleset_mut().enchant_rules = [
        (
            "core:spell/consecration".into(),
            vec![("city:cleanse".into(), 1), ("city:immuneMask".into(), 6)],
        ),
        (
            "core:spell/cursed-lands".into(),
            vec![
                ("city:productionHalve".into(), 1),
                ("city:rebels".into(), 1),
            ],
        ),
    ]
    .into_iter()
    .collect();

    let city_id = transact(&mut s, |tx| {
        let mut cc = Components::new();
        cc.insert(OWNER.into(), Value::Int(1));
        let c = CityId(tx.create_city(City { x: 2, y: 2, c: cc }));
        tx.create_enchantment(Enchantment {
            target: TargetRef::City(c),
            caster: WizardId(2),
            record: "core:spell/cursed-lands".into(),
            upkeep: 2,
            cost: 120,
        });
        tx.create_enchantment(Enchantment {
            target: TargetRef::City(c),
            caster: WizardId(1),
            record: "core:spell/prosperity".into(),
            upkeep: 2,
            cost: 100,
        });
        WizardWriter::new(tx, WizardId(1)).set_casting(Some("core:spell/consecration".into()));
        open_for_cast(
            tx,
            SeatId(0),
            WizardId(1),
            "core:spell/consecration",
            TargetRule::parse("own-city").unwrap(),
            Some((8, 400)),
        )?;
        Ok::<_, Reject>(c)
    })
    .unwrap()
    .0;

    let dec = *s.decisions.iter().next().unwrap().0;
    let out = run(
        &mut s,
        0,
        Command::Decide {
            decision: dec.0,
            option: format!("city:{}", city_id.0),
        },
    )
    .expect("consecration target decision");

    let records: Vec<&str> = s
        .enchantments
        .iter()
        .map(|(_, e)| e.record.as_str())
        .collect();
    assert!(
        !records.contains(&"core:spell/cursed-lands"),
        "rival curse must be removed immediately on cast, got {records:?}"
    );
    assert!(records.contains(&"core:spell/consecration"));
    assert!(records.contains(&"core:spell/prosperity"));
    assert!(
        out.events
            .iter()
            .any(|e| matches!(e.kind, EventKind::EnchantmentRemoved { wizard: 2, .. })),
        "should emit EnchantmentRemoved for the cleansed curse"
    );
}

#[test]
fn combat_only_spell_is_refused_overland() {
    let mut s = game();
    s.ruleset_mut()
        .overland_spell_costs
        .insert("test:spell/fireball".into(), 20);
    transact(&mut s, |tx| {
        let mut known = tx.state().wizards.get(&WizardId(1)).unwrap().known.clone();
        known.insert("test:spell/phantom-warriors".into());
        WizardWriter::new(tx, WizardId(1)).set_known(known);
        Ok(())
    })
    .unwrap();

    assert_eq!(
        run(
            &mut s,
            0,
            Command::SpellCast {
                wizard: 1,
                spell: "test:spell/phantom-warriors".into(),
                extra_mana: 0,
            },
        ),
        Err(Reject::NoOverlandSpell(
            "test:spell/phantom-warriors".into()
        ))
    );
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().casting, None);
}

#[test]
fn enemy_wizard_spell_target_populates_wizard_options_and_cancel() {
    use mysteries_core::targeting::{open_for_cast, TargetRule};

    let mut s = game();
    // Create a second wizard (WizardId(2)) on seat 1.
    s.apply(&Command::SetSeat {
        seat: SeatId(1),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(1) }).unwrap();

    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_casting(Some("core:spell/spell-blast".into()));
        open_for_cast(
            tx,
            SeatId(0),
            WizardId(1),
            "core:spell/spell-blast",
            TargetRule::parse("enemy-wizard").unwrap(),
            None,
        )?;
        Ok::<_, Reject>(())
    })
    .unwrap();

    let (&dec_id, dec) = s.decisions.iter().next().expect("decision opened");
    assert_eq!(dec.default, "");
    assert_eq!(dec.options, vec![String::from("wizard:2"), String::new()]);

    // Bare wizard ID is rejected; canonical wizard:<id> is accepted.
    assert_eq!(
        run(
            &mut s,
            0,
            Command::Decide {
                decision: dec_id.0,
                option: "2".into(),
            },
        ),
        Err(Reject::InvalidOption("2".into()))
    );
    run(
        &mut s,
        0,
        Command::Decide {
            decision: dec_id.0,
            option: "wizard:2".into(),
        },
    )
    .expect("canonical wizard:2 option is accepted");
}

#[test]
fn overland_spell_cast_rejects_extra_mana_on_non_variable_spells() {
    let mut s = game();
    s.ruleset_mut()
        .overland_spell_costs
        .insert("test:spell/aura".into(), 100);
    s.ruleset_mut()
        .overland_spell_costs
        .insert("test:spell/disjunction".into(), 200);
    s.ruleset_mut()
        .overland_variable_spells
        .insert("test:spell/disjunction".into());
    transact(&mut s, |tx| {
        let mut known = tx.state().wizards.get(&WizardId(1)).unwrap().known.clone();
        known.insert("test:spell/aura".into());
        known.insert("test:spell/disjunction".into());
        WizardWriter::new(tx, WizardId(1)).set_known(known);
        Ok(())
    })
    .unwrap();

    assert_eq!(
        run(
            &mut s,
            0,
            Command::SpellCast {
                wizard: 1,
                spell: "test:spell/aura".into(),
                extra_mana: 50,
            },
        ),
        Err(Reject::Unsupported)
    );
    assert_eq!(s.wizards.get(&WizardId(1)).unwrap().casting, None);

    run(
        &mut s,
        0,
        Command::SpellCast {
            wizard: 1,
            spell: "test:spell/disjunction".into(),
            extra_mana: 50,
        },
    )
    .expect("variable overland spell accepts extra_mana > 0");
    assert_eq!(
        s.wizards.get(&WizardId(1)).unwrap().casting.as_deref(),
        Some("test:spell/disjunction")
    );
}
