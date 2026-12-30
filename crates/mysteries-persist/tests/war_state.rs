//! T-096c: a declared war is stored on the AI's relation, survives a save and load, and a save
//! written before the war state existed loads without it. War shares `Relation::pact` with the
//! treaties (standard `core rule`), so the relation row keeps its fields and its bytes.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::diplomacy::{at_war, TREATY_PACT, TREATY_WAR};
use mysteries_core::state::{MetaWriter, Relation, RuleProfile, Wizard, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, DiploOffer, EventKind, GameState};
use mysteries_persist::migrate::Raw;
use mysteries_persist::snapshot_bytes;
use mysteries_std::ids::{SeatId, WizardId};

const HUMAN: WizardId = WizardId(1);
const AI: WizardId = WizardId(2);

fn wizard(seat: u32, rule_profile: RuleProfile) -> Wizard {
    Wizard {
        gold: 0,
        power: 0,
        mana: 0,
        research: 0,
        skill_points: 0,
        split: Default::default(),
        seat: SeatId(seat),
        rule_profile,
        options: BTreeMap::new(),
        fame: 0,
        books: 0,
        realm_books: BTreeMap::new(),
        learnable: Default::default(),
        known: Default::default(),
        researching: None,
        research_spent: 0,
        offered: Default::default(),
        personality: None,
        relations: Default::default(),
        casting: None,
        cast_spent: 0,
    }
}

/// A human and an AI in contact; the AI keeps a Wizard Pact toward the human, as a save written
/// by T-096 would.
fn game_with_pact() -> GameState {
    let mut s = GameState::new(7, 4, 4);
    transact(&mut s, |tx| {
        tx.create_wizard(wizard(0, RuleProfile::Human));
        tx.create_wizard(wizard(1, RuleProfile::Ai));
        MetaWriter::new(tx, ()).set_contacts(BTreeSet::from([(HUMAN, AI)]));
        let rel = Relation {
            dp: 30,
            base: 10,
            initialised: true,
            pact: TREATY_PACT,
            ..Relation::default()
        };
        WizardWriter::new(tx, AI).set_relations(BTreeMap::from([(HUMAN, rel)]));
        Ok(())
    })
    .unwrap();
    s
}

fn reload(s: &GameState) -> GameState {
    rmp_serde::from_slice(&snapshot_bytes(s)).expect("the snapshot decodes")
}

fn relation(s: &GameState) -> Relation {
    s.wizards.get(&AI).unwrap().relations[&HUMAN].clone()
}

#[test]
fn a_declared_war_is_stored_on_the_relation_and_survives_save_and_load() {
    let mut s = game_with_pact();
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::DiploPropose {
            to: AI.0,
            offer: DiploOffer::War,
        },
    };
    let out = s.apply_envelope(&env).expect("war is declared");
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        EventKind::WarDeclared { by, on } if by == HUMAN.0 && on == AI.0
    )));
    assert_eq!(relation(&s).pact, TREATY_WAR, "the war replaces the pact");
    assert!(at_war(&s, HUMAN, AI) && at_war(&s, AI, HUMAN));
    let back = reload(&s);
    assert_eq!(back.hash(), s.hash());
    assert!(at_war(&back, HUMAN, AI), "the war survives save and load");
}

#[test]
fn a_save_from_before_the_war_state_loads_without_a_war_and_with_its_hash() {
    let s = game_with_pact();
    // The stored relation has exactly the fields it had before T-096c: no field was appended.
    let raw: Raw = rmp_serde::from_slice(&snapshot_bytes(&s)).unwrap();
    let text = format!("{raw:?}");
    assert!(
        !text.contains("\"war\""),
        "no war field in the stored relation"
    );
    let back = reload(&s);
    assert_eq!(back.hash(), s.hash(), "an old relation keeps its hash");
    assert!(!at_war(&back, HUMAN, AI));
    assert_eq!(relation(&back).pact, TREATY_PACT);
}

#[test]
fn the_golden_corpus_save_loads_with_no_war() {
    let bytes = std::fs::read(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../fixtures/saves/engine-0.0.1-format-3.myst"
    ))
    .expect("the corpus save exists");
    let host = mysteries_persist::load(&bytes).expect("the old save loads");
    let s = host.state();
    let ids: Vec<WizardId> = s.wizards.iter().map(|(id, _)| *id).collect();
    for a in &ids {
        for b in &ids {
            assert!(!at_war(s, *a, *b), "no war in a save from before T-096c");
        }
    }
}
