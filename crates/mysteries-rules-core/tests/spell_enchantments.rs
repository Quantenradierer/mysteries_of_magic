//! T-230a: spell completion creates an enchantment for each enchantment family (MAG-14). One cast
//! per family goes through the casting phase and the target answer; the row it creates must reach
//! the effect index on the holder its target names, and no other holder.

use mysteries_core::state::{
    City, Components, GameState, SeatController, TargetRef, WizardWriter, OWNER,
};
use mysteries_core::targeting::TargetRule;
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, EventKind, Reject};
use mysteries_rules::{ContentId, EffectIndex, StatId};
use mysteries_rules_core::enchant_effects::{
    city_buff, city_curse, global_modifier, holder_of, index, unit_buff, Catalogue,
};
use mysteries_rules_core::overland::{self, spell_casting_phase, CastCosts};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_std::ids::{CityId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

const LIFE: &str = "core:realm/life";
const ME: u32 = 1;
const RIVAL: u32 = 2;
const COST: i64 = 10;
const UPKEEP: i64 = 3;
const STAT: StatId = StatId(1);

const GLOBAL: &str = "life/global";
const CITY_BUFF: &str = "life/city-buff";
const CURSE: &str = "life/curse";
const UNIT_BUFF: &str = "life/unit-buff";

fn spell(id: &str, target: Option<&str>) -> SpellSpec {
    SpellSpec {
        category: String::new(),
        id: id.into(),
        realm: LIFE.into(),
        rarity: Rarity::Common,
        research_cost: Some(20),
        overland_cost: Some(COST),
        target: target.map(|t| TargetRule::parse(t).unwrap()),
        global: false,
        enchantment: true,
        upkeep: Some(UPKEEP),
    }
}

fn catalogue() -> SpellCatalogue {
    SpellCatalogue::new(SpellContent {
        spells: vec![
            spell(GLOBAL, None),
            spell(CITY_BUFF, Some("own-city")),
            spell(CURSE, Some("enemy-city")),
            spell(UNIT_BUFF, Some("own-unit")),
        ],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap()
}

struct Game {
    s: GameState,
    enemy_city: u32,
    own_city: u32,
}

fn game(cast: &str) -> Game {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    overland::install(&mut s, catalogue(), CastCosts::plain());
    for seat in [0, 1] {
        s.apply(&Command::SetSeat {
            seat: SeatId(seat),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(seat) })
            .unwrap();
    }
    let known = vec![cast.to_string()];
    let ((enemy_city, own_city), _) = transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(ME));
        w.set_skill_points(mysteries_core::magic::points_for_skill(20));
        w.set_mana(100);
        w.set_known(known.into_iter().collect());
        let mut city = |owner: u32, x: u16| {
            let mut c = Components::new();
            c.insert(OWNER.into(), Value::Int(i64::from(owner)));
            tx.create_city(City { x, y: 5, c })
        };
        Ok::<_, Reject>((city(RIVAL, 5), city(ME, 9)))
    })
    .unwrap();
    Game {
        s,
        enemy_city,
        own_city,
    }
}

fn cast(s: &mut GameState, spell: &str) {
    s.apply(&Command::SpellCast {
        wizard: ME,
        spell: spell.into(),
        extra_mana: 0,
    })
    .unwrap();
}

/// One turn of the casting phase. Returns the target prompt it opened, if any.
fn turn(s: &mut GameState) -> Option<u32> {
    let cat = catalogue();
    let (events, _) = transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain())).unwrap();
    events.iter().find_map(|(kind, _)| match kind {
        EventKind::DecisionRequired { decision, .. } => Some(*decision),
        _ => None,
    })
}

fn answer(s: &mut GameState, decision: u32, option: &str) {
    s.apply(&Command::Decide {
        decision,
        option: option.into(),
    })
    .unwrap();
}

fn spawn_for(s: &mut GameState, seat: SeatId, x: u16, y: u16) -> u32 {
    let env = CommandEnvelope {
        seq: 0,
        seat,
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::Spawn { x, y },
    };
    match s.apply_envelope(&env).unwrap().events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

/// The one enchantment row `record` created, with its target.
fn row(s: &GameState, record: &str) -> (TargetRef, i64, i64) {
    let found: Vec<_> = s
        .enchantments
        .iter()
        .filter(|(_, e)| e.record == record)
        .map(|(_, e)| (e.target, e.upkeep, e.cost))
        .collect();
    assert_eq!(found.len(), 1, "one row for {record}");
    found[0]
}

/// Whether the enchantment `record` (with one modifier effect) reaches `target`'s holder.
fn reaches(
    s: &GameState,
    record: &str,
    effect: mysteries_rules::Effect,
    target: TargetRef,
) -> bool {
    let mut effects = Catalogue::new();
    effects.insert(record, vec![effect]);
    let idx: EffectIndex = index(s, &effects);
    let Some(holder) = holder_of(s, target) else {
        return false;
    };
    !idx.modifiers(STAT, holder, &[]).unwrap().is_empty()
}

#[test]
fn an_untargeted_enchantment_spell_sits_on_the_world() {
    let mut g = game(GLOBAL);
    cast(&mut g.s, GLOBAL);
    assert_eq!(turn(&mut g.s), None, "no target is asked for");
    assert_eq!(row(&g.s, GLOBAL), (TargetRef::World, UPKEEP, COST));
    assert!(reaches(
        &g.s,
        GLOBAL,
        global_modifier(ContentId(1), STAT, 5),
        TargetRef::World
    ));
}

#[test]
fn a_city_buff_is_created_on_the_answered_own_city() {
    let mut g = game(CITY_BUFF);
    cast(&mut g.s, CITY_BUFF);
    let decision = turn(&mut g.s).expect("a targeted cast asks for a target");
    answer(&mut g.s, decision, &format!("city:{}", g.own_city));
    let target = TargetRef::City(CityId(g.own_city));
    assert_eq!(row(&g.s, CITY_BUFF), (target, UPKEEP, COST));
    assert!(reaches(
        &g.s,
        CITY_BUFF,
        city_buff(ContentId(2), STAT, 50),
        target
    ));
    assert!(!reaches(
        &g.s,
        CITY_BUFF,
        city_buff(ContentId(2), STAT, 50),
        TargetRef::City(CityId(g.enemy_city))
    ));
}

#[test]
fn a_city_curse_is_created_on_the_answered_enemy_city() {
    let mut g = game(CURSE);
    cast(&mut g.s, CURSE);
    let decision = turn(&mut g.s).expect("a targeted cast asks for a target");
    answer(&mut g.s, decision, &format!("city:{}", g.enemy_city));
    let target = TargetRef::City(CityId(g.enemy_city));
    assert_eq!(row(&g.s, CURSE), (target, UPKEEP, COST));
    assert!(reaches(
        &g.s,
        CURSE,
        city_curse(ContentId(3), STAT, 2),
        target
    ));
}

#[test]
fn a_unit_buff_is_created_on_the_answered_own_unit() {
    let mut g = game(UNIT_BUFF);
    let unit = spawn_for(&mut g.s, SeatId(0), 3, 3);
    cast(&mut g.s, UNIT_BUFF);
    let decision = turn(&mut g.s).expect("a targeted cast asks for a target");
    answer(&mut g.s, decision, &format!("unit:{unit}"));
    let target = TargetRef::Unit(UnitId(unit));
    assert_eq!(row(&g.s, UNIT_BUFF), (target, UPKEEP, COST));
    assert!(reaches(
        &g.s,
        UNIT_BUFF,
        unit_buff(ContentId(4), STAT, 1),
        target
    ));
}

#[test]
fn a_refused_answer_creates_no_enchantment() {
    let mut g = game(CITY_BUFF);
    cast(&mut g.s, CITY_BUFF);
    let decision = turn(&mut g.s).expect("a targeted cast asks for a target");
    let before = g.s.hash();
    let refused = g.s.apply(&Command::Decide {
        decision,
        option: format!("city:{}", g.enemy_city),
    });
    assert!(refused.is_err());
    assert_eq!(g.s.hash(), before);
    assert!(g.s.enchantments.iter().next().is_none());
}
