//! T-066: unit gold upkeep is cost / divisor rounded up, unless the record sets it (ECO-15).

use std::collections::BTreeMap;

use mysteries_rules::ContentId;
use mysteries_rules_core::{UnitUpkeep, UpkeepContent};

fn values() -> BTreeMap<String, i64> {
    [("upkeepGoldDivisor", 50), ("goldCap", 30_000)]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect()
}

fn unit(id: &str, cost: i64, gold: Option<i64>) -> UnitUpkeep {
    // Each record names its own content source, so its label is defined once.
    let content = 900 + id.bytes().map(u32::from).sum::<u32>();
    UnitUpkeep {
        id: id.into(),
        content: ContentId(content),
        cost,
        gold,
        mana: 0,
        normal: true,
        hero: false,
        type_index: None,
    }
}

#[test]
fn unit_gold_is_cost_over_fifty_rounded_up_unless_the_record_sets_it() {
    let content = UpkeepContent::new(
        &values(),
        vec![
            unit("u/cost-20", 20, None),
            unit("u/cost-50", 50, None),
            unit("u/cost-51", 51, None),
            unit("u/cost-150", 150, None),
            unit("u/free", 150, Some(0)),
            unit("u/set", 20, Some(7)),
        ],
        Vec::new(),
    )
    .expect("the content is whole");
    assert_eq!(content.unit_gold("u/cost-20"), Some(1));
    assert_eq!(content.unit_gold("u/cost-50"), Some(1));
    assert_eq!(content.unit_gold("u/cost-51"), Some(2));
    assert_eq!(content.unit_gold("u/cost-150"), Some(3));
    assert_eq!(
        content.unit_gold("u/free"),
        Some(0),
        "the record may set zero"
    );
    assert_eq!(content.unit_gold("u/set"), Some(7), "and any other value");
    assert_eq!(content.unit_gold("u/missing"), None);
}

#[test]
fn a_missing_or_non_positive_divisor_is_refused_by_name() {
    let mut values = values();
    values.remove("goldCap");
    let err = UpkeepContent::new(&values, Vec::new(), Vec::new()).unwrap_err();
    assert!(format!("{err:?}").contains("goldCap"));
    values.insert("goldCap".into(), 30_000);
    values.insert("upkeepGoldDivisor".into(), 0);
    assert!(UpkeepContent::new(&values, Vec::new(), Vec::new()).is_err());
}

/// AT-UNT-11 mechanic: a summoned unit costs its mana upkeep only. It pays no gold, even though
/// its record would charge 2 a turn, and a normal unit of the same record pays that gold.
#[test]
fn at_unt_11_a_summon_costs_its_mana_upkeep_and_no_gold() {
    use mysteries_core::state::{GameState, SeatController, Unit, WizardWriter};
    use mysteries_core::tx::transact;
    use mysteries_core::{Command, CommandEnvelope};
    use mysteries_rules_core::combat::SUMMONED;
    use mysteries_rules_core::setup::UNIT_TYPE;
    use mysteries_std::ids::{SeatId, WizardId};
    use mysteries_std::value::Value;

    const HOUNDS: &str = "test:unit/hell-hounds";
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let hounds = UnitUpkeep {
        id: HOUNDS.into(),
        content: ContentId(950),
        cost: 100,
        gold: None,
        mana: 1,
        normal: true,
        hero: false,
        type_index: None,
    };
    let upkeep = UpkeepContent::new(&values(), vec![hounds], Vec::new()).unwrap();
    mysteries_rules_core::install_upkeep_phases(&mut s, upkeep);
    let wizard = WizardId(1);
    let spawn = |summoned: bool| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(String::from(UNIT_TYPE), Value::Text(HOUNDS.into()));
        if summoned {
            c.insert(String::from(SUMMONED), Value::Bool(true));
        }
        Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(wizard),
            moves_left: 0,
        }
    };
    transact(&mut s, |tx| {
        tx.create_unit(spawn(true));
        WizardWriter::new(tx, wizard).set_gold(1000);
        WizardWriter::new(tx, wizard).set_mana(500);
        Ok(())
    })
    .unwrap();
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: mysteries_rules_core::upkeep::UPKEEP.into(),
            rule: mysteries_rules_core::upkeep::UPKEEP.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
    let w = s.wizards.get(&wizard).unwrap();
    assert_eq!(w.mana, 499, "the summon's mana upkeep is paid");
    assert_eq!(
        w.gold, 1000,
        "and no gold: the summon's record would cost 2"
    );

    // The same record without the marker pays its gold as well as its mana.
    transact(&mut s, |tx| {
        tx.create_unit(spawn(false));
        Ok(())
    })
    .unwrap();
    s.apply_envelope(&CommandEnvelope { seq: 1, ..env })
        .unwrap();
    let w = s.wizards.get(&wizard).unwrap();
    assert_eq!(w.gold, 1000 - 2, "a normal unit of the record pays 2 gold");
    assert_eq!(w.mana, 499 - 2, "and the summon pays its mana again");
}

/// A gold shortfall dismisses only units that cost gold, and never a transport.
#[test]
fn a_gold_shortfall_spares_free_units_and_transports() {
    use mysteries_core::state::{GameState, SeatController, Unit, WizardWriter};
    use mysteries_core::tx::transact;
    use mysteries_core::{Command, CommandEnvelope};
    use mysteries_rules_core::setup::UNIT_TYPE;
    use mysteries_std::ids::{SeatId, WizardId};
    use mysteries_std::value::Value;

    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s.ruleset_mut().unit_type_key = String::from(UNIT_TYPE);
    s.ruleset_mut().unit_movement.insert(
        "test:unit/ship".into(),
        mysteries_core::ruleset::UnitMovement {
            profile: "sailing".into(),
            capacity: 2,
            moves: None,
        },
    );
    let records = vec![
        unit("test:unit/paid", 100, Some(2)),
        unit("test:unit/ship", 100, Some(3)),
        unit("test:unit/free", 100, Some(0)),
    ];
    let upkeep = UpkeepContent::new(&values(), records, Vec::new()).unwrap();
    mysteries_rules_core::install_upkeep_phases(&mut s, upkeep);
    let wizard = WizardId(1);
    let mut ids = Vec::new();
    transact(&mut s, |tx| {
        // Creation order: the free unit is the newest, then the ship.
        for record in ["test:unit/paid", "test:unit/ship", "test:unit/free"] {
            let mut c = mysteries_core::state::Components::new();
            c.insert(String::from(UNIT_TYPE), Value::Text(record.into()));
            ids.push(tx.create_unit(Unit {
                x: 1,
                y: 1,
                c,
                owner: Some(wizard),
                moves_left: 0,
            }));
        }
        WizardWriter::new(tx, wizard).set_gold(0);
        Ok(())
    })
    .unwrap();
    s.apply_envelope(&CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: mysteries_rules_core::upkeep::UPKEEP.into(),
            rule: mysteries_rules_core::upkeep::UPKEEP.into(),
        },
    })
    .unwrap();
    assert!(s.units.get(&ids[2]).is_some(), "the free unit stays");
    assert!(s.units.get(&ids[1]).is_some(), "the transport stays");
    assert!(s.units.get(&ids[0]).is_none(), "the paid unit goes");
}
