//! T-101, T-101a acceptance (AI-02, DIP-04, DIP-06): an AI picks research and casts by its priority
//! lists and curses a hostile wizard; it hires offered heroes and proposes treaties to humans as
//! decisions.

use std::cell::RefCell;
use std::collections::BTreeMap;
use std::rc::Rc;

use mysteries_ai::core::CoreAi;
use mysteries_ai::runner::{AiGame, AiLimits};
use mysteries_ai::{AiError, AiPlayer, AiSetup, Budget, Passive};
use mysteries_core::debug::DebugOp;
use mysteries_core::state::Decision;
use mysteries_core::{Command, Event};
use mysteries_persist::setup::{ai_build_profile, ai_magic_profile};
use mysteries_scenarios::Scenario;
use mysteries_session::battle_view::BattleView;
use mysteries_session::filter::ViewPatch;
use mysteries_std::ids::{SeatId, WizardId};

const PROFILE: &str = "test:aiProfile/economy";
const SUMMON: &str = "test:spell/alpha-common-2";
const CURSE: &str = "test:spell/alpha-common-3";
const GLOBAL: &str = "test:spell/alpha-common-4";
const UNIT_ENCH: &str = "test:spell/alpha-common-1";

/// Spell categories for the priority lists (the test spells are all `test` otherwise).
const PATCH: &str = r#"[
 {"target":"test:spell/alpha-common-1","merge":{"category":"unit enchantment"}},
 {"target":"test:spell/alpha-common-2","merge":{"category":"summoning","targets":null}},
 {"target":"test:spell/alpha-common-3","merge":{"category":"city curse","targets":"enemy-city"}},
 {"target":"test:spell/alpha-common-4","merge":{"category":"global enchantment","targets":null}}
]"#;

type Log = Rc<RefCell<Vec<Command>>>;

/// A `CoreAi` that records what it sends and reports a fixed hostility.
struct Spy {
    inner: CoreAi,
    sent: Log,
    hostility: BTreeMap<WizardId, u8>,
    /// Debug commands sent first: the host admits no debug command before its first turn runs.
    script: Vec<Command>,
    /// Commands sent from turn 2 on, once units have movement points.
    late: Vec<Command>,
}

impl AiPlayer for Spy {
    fn id(&self) -> &'static str {
        "spy"
    }
    fn init(&mut self, setup: &AiSetup) -> Result<(), AiError> {
        self.inner.init(setup)
    }
    fn observe(&mut self, events: &[Event], patch: &ViewPatch) -> Result<(), AiError> {
        self.inner.observe(events, patch)
    }
    fn begin_turn(&mut self, turn_seed: u128) {
        self.inner.begin_turn(turn_seed);
    }
    fn next_command(&mut self, budget: &mut Budget) -> Option<Command> {
        if !self.script.is_empty() {
            return Some(self.script.remove(0));
        }
        if self.inner.view().is_some_and(|v| v.turn() >= 2) && !self.late.is_empty() {
            return Some(self.late.remove(0));
        }
        let cmd = self.inner.next_command(budget);
        if let Some(c) = &cmd {
            self.sent.borrow_mut().push(c.clone());
        }
        cmd
    }
    fn decide(&mut self, d: &Decision, budget: &mut Budget) -> String {
        self.inner.decide(d, budget)
    }
    fn next_battle_action(&mut self, v: &BattleView, budget: &mut Budget) -> Option<Command> {
        self.inner.next_battle_action(v, budget)
    }
    fn sync_attitudes(&mut self, _h: &BTreeMap<WizardId, u8>, hidden: &BTreeMap<WizardId, i64>) {
        self.inner.sync_attitudes(&self.hostility, hidden);
    }
}

fn debug(op: DebugOp) -> Command {
    Command::Debug { op }
}

/// A two-seat AI game: seat 0 plays `CoreAi` with the test profile and `hostility` toward
/// seat 1's wizard, seat 1 is passive. `setup` runs on the host before the first turn.
fn game(
    hostility: u8,
    scout: bool,
    setup: impl FnOnce(u32, u32) -> Vec<Command>,
    turns: u32,
) -> (AiGame, Log) {
    let mut s = Scenario::new("T-101");
    if scout {
        s.without_pre_explore();
    }
    s.with_test_content_patch(PATCH)
        .new_ai_game(3, 2, PROFILE, "test:race/plainsfolk");
    let content = s.content().clone();
    let host = s.take_host();
    let wizard = |seat: u32| {
        host.state()
            .wizards
            .iter()
            .find(|(_, w)| w.seat == SeatId(seat))
            .map(|(id, _)| id.0)
            .expect("a wizard")
    };
    let (w0, w1) = (wizard(0), wizard(1));
    let mut script = setup(w0, w1);
    let mut late = Vec::new();
    if scout {
        // A new seat-0 unit steps off seat 1's capital's neighbour tile, so seat 0 sees the city.
        let (x, y) = host
            .state()
            .cities
            .iter()
            .find(|(id, _)| {
                mysteries_core::cities::owner_of(host.state(), id.0) == Some(WizardId(w1))
            })
            .map(|(_, c)| (c.x, c.y))
            .expect("seat 1 owns a city");
        let add = debug(DebugOp::AddUnit { x: x + 2, y });
        // The ID the new unit takes, found on a copy of the state.
        let mut copy = host.state().clone();
        copy.apply(&add).expect("the copy takes the unit");
        let before: Vec<u32> = host.state().units.iter().map(|(id, _)| id.0).collect();
        let unit = copy
            .units
            .iter()
            .map(|(id, _)| id.0)
            .find(|id| !before.contains(id))
            .expect("the new unit");
        let at = |x: u16| mysteries_map::TileRef { plane: 0, x, y };
        script.push(add);
        script.push(debug(DebugOp::SetUnitOwner { unit, wizard: w0 }));
        late.push(Command::UnitMove {
            units: vec![unit],
            path: vec![at(x + 2), at(x + 1)],
        });
    }
    let magic = ai_magic_profile(&content, PROFILE).expect("the test profile has magic");
    let build = ai_build_profile(&content, PROFILE).expect("build block");
    let sent = Log::default();
    let spy = Spy {
        inner: CoreAi::new(build).with_magic(magic),
        sent: sent.clone(),
        hostility: BTreeMap::from([(WizardId(w1), hostility)]),
        script,
        late,
    };
    let players: Vec<(SeatId, Box<dyn AiPlayer>)> = vec![
        (SeatId(0), Box::new(spy)),
        (SeatId(1), Box::new(Passive::default())),
    ];
    let mut game = AiGame::new(host, players, 2, AiLimits::work(10_000)).expect("runner builds");
    game.run(turns, &mut || 0).expect("game runs");
    (game, sent)
}

fn picks(sent: &Log) -> Vec<String> {
    sent.borrow()
        .iter()
        .filter_map(|c| match c {
            Command::ResearchPick { spell, .. } => Some(spell.clone()),
            _ => None,
        })
        .collect()
}

fn casts(sent: &Log) -> Vec<String> {
    sent.borrow()
        .iter()
        .filter_map(|c| match c {
            Command::SpellCast { spell, .. } => Some(spell.clone()),
            _ => None,
        })
        .collect()
}

fn setup_magic(w0: u32, _w1: u32) -> Vec<Command> {
    let mut script = Vec::new();
    for spell in [UNIT_ENCH, SUMMON, GLOBAL] {
        script.push(debug(DebugOp::OfferSpell {
            wizard: w0,
            spell: spell.into(),
        }));
        script.push(debug(DebugOp::LearnSpell {
            wizard: w0,
            spell: spell.into(),
        }));
    }
    script.push(debug(DebugOp::LearnSpell {
        wizard: w0,
        spell: CURSE.into(),
    }));
    script.push(debug(DebugOp::SetWizardStat {
        wizard: w0,
        stat: "mana".into(),
        value: 500,
    }));
    script.push(debug(DebugOp::SetWizardSkill {
        wizard: w0,
        points: 100,
    }));
    script
}

#[test]
fn the_ai_researches_by_its_priority_list() {
    let (_, sent) = game(0, false, setup_magic, 1);
    // `global enchantment` stands first in the research list, then `summoning`, then `unit enchantment`.
    assert_eq!(picks(&sent), vec![GLOBAL.to_string()]);
}

#[test]
fn the_ai_casts_by_its_priority_list_and_not_a_curse_without_a_foe() {
    let (_, sent) = game(0, false, setup_magic, 1);
    assert_eq!(
        casts(&sent),
        vec![GLOBAL.to_string()],
        "the best category first, no curse at hostility none"
    );
}

/// The answers of the seat's `Decide` commands in the host's log.
fn answers(game: &AiGame) -> Vec<String> {
    game.host()
        .log()
        .iter()
        .filter_map(|e| match &e.input {
            mysteries_session::Input::Command {
                cmd: Command::Decide { option, .. },
            } => Some(option.clone()),
            _ => None,
        })
        .collect()
}

#[test]
fn the_ai_curses_a_hostile_wizard_it_sees_and_aims_at_its_city() {
    let (game, sent) = game(2, true, setup_magic, 5);
    // Turn 1: the foe's city is out of sight, so the cast list's first spell goes. Once a scout has
    // seen the city, the curse is cast ahead of the list.
    let casts = casts(&sent);
    assert_eq!(
        casts[..2],
        [GLOBAL.to_string(), CURSE.to_string()],
        "a curse once the hostile city is in sight, none before: {casts:?}"
    );
    assert_eq!(
        casts.iter().filter(|c| *c == CURSE).count(),
        1,
        "the same city is not cursed twice: {casts:?}"
    );
    let foe_city = game
        .host()
        .state()
        .cities
        .iter()
        .find(|(id, _)| {
            mysteries_core::cities::owner_of(game.host().state(), id.0)
                .and_then(|w| game.host().state().wizards.get(&w))
                .is_some_and(|w| w.seat == SeatId(1))
        })
        .map(|(id, _)| id.0)
        .expect("seat 1 owns a city");
    assert!(
        answers(&game).contains(&format!("city:{foe_city}")),
        "the target prompt was answered with the hostile city: {:?}",
        answers(&game)
    );
}

#[test]
fn a_wizard_at_peace_is_not_cursed() {
    let (game, sent) = game(0, true, setup_magic, 5);
    assert!(!casts(&sent).contains(&CURSE.to_string()));
    assert!(answers(&game).iter().all(|a| !a.starts_with("city:")));
}

#[test]
fn t822a_multi_turn_overland_cast_starts_before_full_mana() {
    let (game, sent) = game(
        0,
        false,
        |w0, w1| {
            let mut cmds = setup_magic(w0, w1);
            // Set mana below the overland spell cost (while keeping enough above the casting reserve
            // and casting skill high enough for multi-turn).
            cmds.push(debug(DebugOp::SetWizardStat {
                wizard: w0,
                stat: "mana".into(),
                value: 25,
            }));
            cmds
        },
        1,
    );
    assert_eq!(
        casts(&sent),
        vec![GLOBAL.to_string()],
        "AI initiates a multi-turn overland cast before holding full mana up front: {:?}",
        game.host().log()
    );
}

#[test]
fn t822a_vault_items_are_equipped_onto_owned_heroes() {
    use mysteries_core::state::{Item, Unit};
    use mysteries_core::tx::transact;
    use mysteries_rules_core::combat::HERO;
    use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
    use mysteries_session::{ControllerKind, SessionHost};
    use mysteries_std::value::Value;

    let mut s = Scenario::new("T-822a-equip");
    s.with_test_content();
    s.new_ai_game(7, 2, PROFILE, "test:race/plainsfolk");
    let content = s.content().clone();
    let mut state = s.take_host().state().clone();
    let w0 = state
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .map(|(id, _)| *id)
        .unwrap();
    let (cap_x, cap_y) = state
        .cities
        .iter()
        .find(|(id, _)| mysteries_core::cities::owner_of(&state, id.0) == Some(w0))
        .map(|(_, c)| (c.x, c.y))
        .unwrap();
    let mut item_id = None;
    let mut hero_id = None;
    transact(&mut state, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(HERO.into(), Value::Bool(true));
        c.insert(
            "test:unit/type".into(),
            Value::Text("test:unit/hero".into()),
        );
        let h = tx.create_unit(Unit {
            x: cap_x,
            y: cap_y,
            c,
            owner: Some(w0),
            moves_left: 2,
        });
        let it = tx.create_item(Item {
            value: 100,
            record: "test:item/sword".into(),
            holder: None,
            owner: Some(w0),
            ..Default::default()
        });
        hero_id = Some(h);
        item_id = Some(it);
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
    let item_id = item_id.unwrap();
    let hero_id = hero_id.unwrap();
    state.ruleset_mut().unit_type_key = "test:unit/type".into();
    state.ruleset_mut().items = Some(mysteries_core::items::ItemRules {
        vault_cap: 4,
        anvil_pct: 50,
        slot_of: [("test:item/sword".into(), "test:slot/weapon".into())]
            .into_iter()
            .collect(),
        hero_slots: [("test:unit/hero".into(), vec!["test:slot/weapon".into()])]
            .into_iter()
            .collect(),
        ..Default::default()
    });
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (SeatId(0), ControllerKind::Ai),
        (SeatId(1), ControllerKind::Ai),
    ]
    .into_iter()
    .collect();
    let pipeline = TurnPipeline::build(
        &[PhaseDef {
            id: "test:phase/turn-start".into(),
            rule: mysteries_rules_core::phase::TURN_START.into(),
            window: false,
            before: None,
            after: None,
        }],
        &[PhaseDef {
            id: "test:phase/ai-window".into(),
            rule: String::new(),
            window: true,
            before: None,
            after: Some("test:phase/turn-start".into()),
        }],
    )
    .expect("valid pipeline");
    let host = SessionHost::sequential(state, kinds).with_pipeline(pipeline);

    let ai = CoreAi::new(ai_build_profile(&content, PROFILE).expect("build"))
        .with_magic(ai_magic_profile(&content, PROFILE).expect("magic"));
    let p1 = Passive::default();
    let mut game = AiGame::new(
        host,
        vec![
            (SeatId(0), Box::new(ai) as Box<dyn AiPlayer>),
            (SeatId(1), Box::new(p1)),
        ],
        2,
        AiLimits::work(10_000),
    )
    .expect("runner builds");
    game.run(1, &mut || 0).expect("turn runs");
    let equipped = game.host().state().items.get(&item_id).unwrap().holder;
    assert_eq!(equipped, Some(hero_id), "vault item equipped onto hero");
}

// ---- decide_offer never leaves an offer dangling on an empty answer ----

fn offer_decision(kind: &str, price: Option<i64>, default: &str) -> Decision {
    let mut c = std::collections::BTreeMap::new();
    if let Some(p) = price {
        c.insert(
            mysteries_rules_core::offers::OFFER_PRICE.to_string(),
            mysteries_std::value::Value::Int(p),
        );
    }
    Decision {
        seat: SeatId(0),
        kind: kind.to_string(),
        options: Vec::new(),
        default: default.to_string(),
        deadline: 0,
        c,
    }
}

fn gold_state(gold: i64) -> mysteries_core::state::GameState {
    let mut s = mysteries_core::state::GameState::new_debug(7, 8, 8);
    s.wizards.insert(
        WizardId(0),
        mysteries_core::state::Wizard {
            gold,
            power: 0,
            mana: 0,
            research: 0,
            skill_points: 0,
            split: Default::default(),
            seat: SeatId(0),
            rule_profile: mysteries_core::state::RuleProfile::Human,
            options: std::collections::BTreeMap::new(),
            fame: 0,
            books: 0,
            realm_books: std::collections::BTreeMap::new(),
            learnable: Default::default(),
            known: Default::default(),
            researching: None,
            research_spent: 0,
            offered: Default::default(),
            personality: None,
            relations: Default::default(),
            casting: None,
            cast_spent: 0,
        },
    );
    s
}

#[test]
fn decide_offer_accepts_an_affordable_hero_and_declines_a_costly_one() {
    use mysteries_ai::magic::decide_offer;
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_rules_core::offers;
    let p = MagicProfile {
        hero_gold_pct: 50,
        ..Default::default()
    };
    let d = offer_decision(offers::HERO_KIND, Some(50), offers::DECLINE);
    assert_eq!(
        decide_offer(&gold_state(100), WizardId(0), &d, &p),
        offers::ACCEPT,
        "price 50 is 50% of 100 gold"
    );
    assert_eq!(
        decide_offer(&gold_state(10), WizardId(0), &d, &p),
        offers::DECLINE,
        "price 50 far exceeds 10 gold"
    );
}

#[test]
fn decide_offer_declines_unknown_kinds_instead_of_answering_empty() {
    use mysteries_ai::magic::decide_offer;
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_rules_core::offers;
    let p = MagicProfile::default();
    // Regression an unknown kind (or a missing price) with an empty default used to
    // return "", which the host rejects — the offer then stayed open and was re-emitted forever.
    let d = offer_decision("core:decision/unknown", None, "");
    let answer = decide_offer(&gold_state(100), WizardId(0), &d, &p);
    assert_eq!(answer, offers::DECLINE, "never answer with an empty string");
    assert!(!answer.is_empty());
    // A non-empty default is still honoured for future kinds.
    let d = offer_decision("core:decision/unknown", None, offers::DECLINE);
    assert_eq!(
        decide_offer(&gold_state(100), WizardId(0), &d, &p),
        offers::DECLINE
    );
}

#[test]
fn next_cast_skips_active_global_enchantment() {
    use mysteries_ai::magic::{next_cast, MagicMemory};
    use mysteries_ai::{AiSetup, AiView, Budget};
    use mysteries_core::state::{Enchantment, TargetRef};
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_session::view::{project_with_insight, ViewScope};
    use mysteries_std::ids::EnchId;

    let mut s = gold_state(100);
    s.wizards.get_mut(&WizardId(0)).unwrap().mana = 200;
    s.wizards.get_mut(&WizardId(0)).unwrap().skill_points = 100;
    s.wizards
        .get_mut(&WizardId(0))
        .unwrap()
        .known
        .insert(GLOBAL.to_string());
    s.wizards
        .get_mut(&WizardId(0))
        .unwrap()
        .known
        .insert(SUMMON.to_string());
    s.enchantments.insert(
        EnchId(1),
        Enchantment {
            record: GLOBAL.to_string(),
            caster: WizardId(0),
            target: TargetRef::World,
            upkeep: 0,
            cost: 50,
        },
    );
    s.enchantments.insert(
        EnchId(2),
        Enchantment {
            record: "test:spell/detect-magic".to_string(),
            caster: WizardId(0),
            target: TargetRef::World,
            upkeep: 0,
            cost: 50,
        },
    );

    let mut p = MagicProfile::default();
    p.cast_rank.insert(GLOBAL.to_string(), 0);
    p.cast_cost.insert(GLOBAL.to_string(), 50);
    p.cast_rank.insert(SUMMON.to_string(), 1);
    p.cast_cost.insert(SUMMON.to_string(), 50);
    p.once.insert(GLOBAL.to_string());

    let view = AiView::from_setup(&AiSetup {
        seat: SeatId(0),
        planes: s.map.planes.clone(),
        fog_slots: 1,
        seed: 1,
        snapshot: project_with_insight(
            &s,
            ViewScope::Seat(SeatId(0)),
            "test:spell/detect-magic",
            "test:spell/awareness",
        ),
        ruleset: s.ruleset().clone(),
        city: None,
        city_rules: s.city_rules().clone(),
    })
    .unwrap();
    let mut mem = MagicMemory::default();
    mem.done.insert(GLOBAL.to_string());
    let mut budget = Budget {
        deadline_ms: None,
        work_left: 10,
    };
    let cmd = next_cast(&view, WizardId(0), &p, &mut mem, &|_| 0, &mut budget);
    assert_eq!(
        cmd,
        Some(Command::SpellCast {
            wizard: 0,
            spell: SUMMON.to_string(),
            extra_mana: 0,
        })
    );
}

#[test]
fn choose_target_and_decide_target_skip_already_enchanted_units_and_cities() {
    use mysteries_ai::magic::{choose_target, decide_target, next_cast, MagicMemory};
    use mysteries_ai::{AiSetup, AiView, Budget};
    use mysteries_core::state::{City, Decision, Enchantment, TargetRef, Unit};
    use mysteries_core::targeting::{self, TargetRule};
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_session::view::{project, ViewScope};
    use mysteries_std::ids::{CityId, EnchId, UnitId};
    use mysteries_std::value::Value;

    let mut s = gold_state(100);
    s.wizards.get_mut(&WizardId(0)).unwrap().mana = 200;
    s.wizards.get_mut(&WizardId(0)).unwrap().skill_points = 100;
    s.wizards
        .get_mut(&WizardId(0))
        .unwrap()
        .known
        .insert(UNIT_ENCH.to_string());

    s.units.insert(
        UnitId(10),
        Unit {
            x: 0,
            y: 0,
            c: Default::default(),
            owner: Some(WizardId(0)),
            moves_left: 0,
        },
    );
    s.units.insert(
        UnitId(11),
        Unit {
            x: 0,
            y: 0,
            c: Default::default(),
            owner: Some(WizardId(0)),
            moves_left: 0,
        },
    );

    // Unit 10 already has UNIT_ENCH: choose_target must pick Unit 11.
    s.enchantments.insert(
        EnchId(1),
        Enchantment {
            record: UNIT_ENCH.to_string(),
            caster: WizardId(0),
            target: TargetRef::Unit(UnitId(10)),
            upkeep: 0,
            cost: 50,
        },
    );

    let unit_rule = TargetRule::parse("own-unit").unwrap();
    let pick = choose_target(
        &s,
        WizardId(0),
        UNIT_ENCH,
        unit_rule,
        false,
        &|_| 0,
        0,
        &|_| false,
    );
    assert_eq!(pick.as_deref(), Some("unit:11"));

    // Enchant Unit 11 too: now no valid target remains, so choose_target returns None,
    // decide_target returns "" (cancel), and next_cast skips UNIT_ENCH.
    s.enchantments.insert(
        EnchId(2),
        Enchantment {
            record: UNIT_ENCH.to_string(),
            caster: WizardId(0),
            target: TargetRef::Unit(UnitId(11)),
            upkeep: 0,
            cost: 50,
        },
    );
    assert_eq!(
        choose_target(
            &s,
            WizardId(0),
            UNIT_ENCH,
            unit_rule,
            false,
            &|_| 0,
            0,
            &|_| false,
        ),
        None
    );

    let mut d = Decision {
        seat: SeatId(0),
        kind: targeting::SPELL_TARGET_KIND.to_string(),
        options: Vec::new(),
        default: String::new(),
        deadline: 99,
        c: Default::default(),
    };
    d.c.insert(
        targeting::SPELL_KEY.to_string(),
        Value::Text(UNIT_ENCH.to_string()),
    );
    d.c.insert(
        targeting::RULE_KEY.to_string(),
        Value::Text("own-unit".to_string()),
    );
    let mut mem = MagicMemory::default();
    let mut p = MagicProfile::default();
    p.cast_rank.insert(UNIT_ENCH.to_string(), 0);
    p.cast_cost.insert(UNIT_ENCH.to_string(), 50);
    p.targets
        .insert(UNIT_ENCH.to_string(), "own-unit".to_string());
    assert_eq!(decide_target(&s, WizardId(0), &d, &p, &mut mem, &|_| 0), "");

    // Even when SeatView omits own enchantments, MagicMemory prevents re-casting on enchanted units.
    mem.enchanted
        .insert((UNIT_ENCH.to_string(), "unit:10".to_string()));
    mem.enchanted
        .insert((UNIT_ENCH.to_string(), "unit:11".to_string()));
    let view = AiView::from_setup(&AiSetup {
        seat: SeatId(0),
        planes: s.map.planes.clone(),
        fog_slots: 1,
        seed: 1,
        snapshot: project(&s, ViewScope::All),
        ruleset: s.ruleset().clone(),
        city: None,
        city_rules: s.city_rules().clone(),
    })
    .unwrap();
    let mut budget = Budget {
        deadline_ms: None,
        work_left: 10,
    };
    assert_eq!(
        next_cast(&view, WizardId(0), &p, &mut mem, &|_| 0, &mut budget),
        None
    );

    // City enchantment: skips city 20 when already enchanted and picks city 21.
    let mut c1 = City {
        x: 0,
        y: 0,
        c: Default::default(),
    };
    c1.c.insert(mysteries_core::state::OWNER.to_string(), Value::Int(0));
    s.cities.insert(CityId(20), c1);
    let mut c2 = City {
        x: 1,
        y: 0,
        c: Default::default(),
    };
    c2.c.insert(mysteries_core::state::OWNER.to_string(), Value::Int(0));
    s.cities.insert(CityId(21), c2);
    s.enchantments.insert(
        EnchId(3),
        Enchantment {
            record: CURSE.to_string(),
            caster: WizardId(0),
            target: TargetRef::City(CityId(20)),
            upkeep: 0,
            cost: 50,
        },
    );
    let city_rule = TargetRule::parse("own-city").unwrap();
    assert_eq!(
        choose_target(&s, WizardId(0), CURSE, city_rule, false, &|_| 0, 0, &|_| {
            false
        },)
        .as_deref(),
        Some("city:21")
    );
}

#[test]
fn seat_view_includes_own_global_enchantment_so_ai_does_not_recast_it() {
    use mysteries_ai::magic::{next_cast, MagicMemory};
    use mysteries_ai::{AiSetup, AiView, Budget};
    use mysteries_core::state::{Enchantment, TargetRef};
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_session::view::{project, ViewScope};
    use mysteries_std::ids::EnchId;

    const NOBLE_CAUSE: &str = "core:spell/noble-cause";
    let mut s = gold_state(100);
    {
        let w = s.wizards.get_mut(&WizardId(0)).unwrap();
        w.mana = 100;
        w.skill_points = 20;
        w.known.insert(NOBLE_CAUSE.to_string());
    }
    s.enchantments.insert(
        EnchId(1),
        Enchantment {
            record: NOBLE_CAUSE.to_string(),
            caster: WizardId(0),
            target: TargetRef::World,
            upkeep: 3,
            cost: 250,
        },
    );

    let view = AiView::from_setup(&AiSetup {
        seat: SeatId(0),
        planes: s.map.planes.clone(),
        fog_slots: 1,
        seed: 1,
        snapshot: project(&s, ViewScope::All),
        ruleset: s.ruleset().clone(),
        city: None,
        city_rules: s.city_rules().clone(),
    })
    .unwrap();

    assert!(
        view.state()
            .enchantments
            .iter()
            .any(|(_, e)| e.record == NOBLE_CAUSE && e.caster == WizardId(0)),
        "seat view must include the wizard's own global enchantment"
    );

    let mut p = MagicProfile::default();
    p.cast_rank.insert(NOBLE_CAUSE.to_string(), 0);
    p.cast_cost.insert(NOBLE_CAUSE.to_string(), 250);
    let mut mem = MagicMemory::default();
    let mut budget = Budget {
        deadline_ms: None,
        work_left: 10,
    };
    assert_eq!(
        next_cast(&view, WizardId(0), &p, &mut mem, &|_| 0, &mut budget),
        None
    );
}

#[test]
fn next_cast_preserves_mana_reserve_for_once_and_summon_spells() {
    let (_game, sent) = game(
        0,
        false,
        |w0, w1| {
            let mut cmds = setup_magic(w0, w1);
            cmds.push(debug(DebugOp::SetWizardStat {
                wizard: w0,
                stat: "mana".into(),
                value: 8,
            }));
            cmds
        },
        1,
    );
    assert!(
        casts(&sent).is_empty(),
        "AI should preserve mana reserve instead of draining low mana on once/summon overland casts: {:?}",
        casts(&sent)
    );
}

#[test]
fn next_cast_caps_guardian_spirit_at_melder_cap() {
    use mysteries_ai::magic::{next_cast, MagicMemory};
    use mysteries_ai::{AiSetup, AiView, Budget};
    use mysteries_core::state::{Site, Unit};
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_session::view::{project, ViewScope};
    use mysteries_std::ids::{SiteId, UnitId};
    use mysteries_std::value::Value;

    let mut s = gold_state(200);
    let w0 = WizardId(0);
    s.ruleset_mut().unit_type_key = "test:unit/type".into();
    s.ruleset_mut().nodes.kind_key = "core:site/kind".into();
    s.ruleset_mut().nodes.kind = "node".into();
    s.ruleset_mut()
        .nodes
        .melders
        .insert("core:unit/guardian-spirit".into());
    {
        let w = s.wizards.get_mut(&w0).unwrap();
        w.mana = 200;
        w.skill_points = 20;
        w.known.insert("core:spell/guardian-spirit".into());
    }
    s.units.insert(
        UnitId(10),
        Unit {
            owner: Some(w0),
            x: 1,
            y: 1,
            moves_left: 2,
            c: [(
                "test:unit/type".into(),
                Value::Text("core:unit/guardian-spirit".into()),
            )]
            .into_iter()
            .collect(),
        },
    );
    s.sites.insert(
        SiteId(20),
        Site {
            plane: 0,
            x: 3,
            y: 3,
            portal_to: None,
            c: [
                ("core:site/kind".into(), Value::Text("node".into())),
                (mysteries_core::portal::CLEARED.into(), Value::Bool(true)),
            ]
            .into_iter()
            .collect(),
        },
    );

    let view = AiView::from_setup(&AiSetup {
        seat: SeatId(0),
        planes: s.map.planes.clone(),
        fog_slots: 1,
        seed: 1,
        snapshot: project(&s, ViewScope::All),
        ruleset: s.ruleset().clone(),
        city: None,
        city_rules: s.city_rules().clone(),
    })
    .unwrap();

    let mut p = MagicProfile::default();
    p.cast_rank
        .insert("core:spell/guardian-spirit".to_string(), 1);
    p.cast_cost
        .insert("core:spell/guardian-spirit".to_string(), 50);
    let mut mem = MagicMemory::default();
    let mut budget = Budget {
        deadline_ms: None,
        work_left: 10,
    };
    assert_eq!(
        next_cast(&view, w0, &p, &mut mem, &|_| 0, &mut budget),
        None,
        "AI with 1 melder and 1 unmelded node should not summon another guardian-spirit"
    );
}

#[test]
fn next_cast_cancels_stalled_non_return_cast_even_when_mana_nonzero() {
    use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
    use mysteries_session::{ControllerKind, SessionHost};

    let mut sc = Scenario::new("stalled-cast");
    sc.with_test_content();
    sc.new_ai_game(7, 2, PROFILE, "test:race/plainsfolk");
    let content = sc.content().clone();
    let mut state = sc.take_host().state().clone();
    let w0 = state
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .map(|(id, _)| *id)
        .unwrap();
    mysteries_core::tx::transact(&mut state, |tx| {
        let mut w = mysteries_core::state::WizardWriter::new(tx, w0);
        w.set_casting(Some("core:spell/evil-presence".to_string()));
        w.set_cast_spent(26);
        w.set_mana(5);
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();

    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (SeatId(0), ControllerKind::Ai),
        (SeatId(1), ControllerKind::Ai),
    ]
    .into_iter()
    .collect();
    let pipeline = TurnPipeline::build(
        &[PhaseDef {
            id: "test:phase/turn-start".into(),
            rule: mysteries_rules_core::phase::TURN_START.into(),
            window: false,
            before: None,
            after: None,
        }],
        &[PhaseDef {
            id: "test:phase/ai-window".into(),
            rule: String::new(),
            window: true,
            before: None,
            after: Some("test:phase/turn-start".into()),
        }],
    )
    .expect("valid pipeline");
    let host = SessionHost::sequential(state, kinds).with_pipeline(pipeline);

    let mut magic = ai_magic_profile(&content, PROFILE).expect("magic");
    magic.max_cast_turns = 10;
    let ai = CoreAi::new(ai_build_profile(&content, PROFILE).expect("build")).with_magic(magic);
    let p1 = Passive::default();
    let mut game = AiGame::new(
        host,
        vec![
            (SeatId(0), Box::new(ai) as Box<dyn AiPlayer>),
            (SeatId(1), Box::new(p1)),
        ],
        2,
        AiLimits::work(10_000),
    )
    .expect("runner builds");
    game.run(12, &mut || 0).expect("turns run");
    let wizard = game.host().state().wizards.get(&w0).unwrap();
    assert_eq!(
        wizard.casting, None,
        "stalled non-return cast with no cast_spent progress for 10 turns must cancel even if mana > 0"
    );
}

#[test]
fn once_unit_buff_is_not_recast_without_observe() {
    use mysteries_ai::magic::{next_cast, MagicMemory};
    use mysteries_ai::{AiSetup, AiView, Budget};
    use mysteries_core::state::Unit;
    use mysteries_core::Command;
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_session::view::{project, ViewScope};
    use mysteries_std::value::Value;

    let mut sc = Scenario::new("once-unit-buff");
    sc.with_test_content()
        .with_test_content_patch(PATCH)
        .new_ai_game(1, 2, PROFILE, "test:race/plainsfolk");
    let mut s = sc.take_host().state().clone();
    let w0 = s
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .map(|(id, _)| *id)
        .unwrap();

    let spell = UNIT_ENCH.to_string();
    mysteries_core::tx::transact(&mut s, |tx| {
        let mut w = mysteries_core::state::WizardWriter::new(tx, w0);
        w.set_mana(200);
        w.set_skill_points(100);
        w.set_known([spell.clone()].into_iter().collect());
        Ok::<_, mysteries_core::Reject>(())
    })
    .unwrap();
    let unit_type_key = s.ruleset().unit_type_key.clone();
    let existing_type = s
        .units
        .iter()
        .find_map(|(_, u)| u.c.get(&unit_type_key).cloned())
        .unwrap_or_else(|| Value::Text("test:unit/spearmen".into()));
    for id in [900u32, 901u32] {
        s.units.insert(
            mysteries_std::ids::UnitId(id),
            Unit {
                x: 2,
                y: 2,
                owner: Some(w0),
                moves_left: 2,
                c: [(unit_type_key.clone(), existing_type.clone())]
                    .into_iter()
                    .collect(),
            },
        );
    }

    let view = AiView::from_setup(&AiSetup {
        seat: SeatId(0),
        planes: s.map.planes.clone(),
        fog_slots: 2,
        seed: 1,
        snapshot: project(&s, ViewScope::All),
        ruleset: s.ruleset().clone(),
        city: None,
        city_rules: s.city_rules().clone(),
    })
    .unwrap();

    let mut p = MagicProfile::default();
    p.cast_rank.insert(spell.clone(), 0);
    p.cast_cost.insert(spell.clone(), 25);
    p.once.insert(spell.clone());
    p.targets.insert(spell.clone(), "own-unit".into());

    let mut mem = MagicMemory::default();
    let mut budget = Budget {
        deadline_ms: None,
        work_left: 20,
    };
    assert_eq!(
        next_cast(&view, w0, &p, &mut mem, &|_| 0, &mut budget),
        Some(Command::SpellCast {
            wizard: w0.0,
            spell: spell.clone(),
            extra_mana: 0,
        })
    );
    // Even if SpellCastDone was never observed via observe(), a `once` spell must not be recast.
    assert_eq!(
        next_cast(&view, w0, &p, &mut mem, &|_| 0, &mut budget),
        None,
        "once unit-buff spell must not be recast repeatedly when memory.done was not updated"
    );
}

#[test]
fn lycanthropy_and_black_channels_skip_heroes_and_fantastic_units() {
    use mysteries_ai::magic::{choose_target, next_cast, MagicMemory};
    use mysteries_ai::{AiSetup, AiView, Budget};
    use mysteries_core::state::Unit;
    use mysteries_core::targeting::TargetRule;
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_rules_core::combat::HERO;
    use mysteries_session::view::{project, ViewScope};
    use mysteries_std::ids::UnitId;
    use mysteries_std::value::Value;

    for spell in ["core:spell/lycanthropy", "core:spell/black-channels"] {
        let mut s = gold_state(100);
        let w0 = WizardId(0);
        s.wizards.get_mut(&w0).unwrap().mana = 200;
        s.wizards.get_mut(&w0).unwrap().skill_points = 100;
        s.wizards.get_mut(&w0).unwrap().known.insert(spell.into());

        let unit_type_key = s.ruleset().unit_type_key.clone();
        s.ruleset_mut()
            .unit_realms
            .insert("test:unit/fantastic".into(), "test:realm/chaos".into());
        s.ruleset_mut()
            .unit_costs
            .insert("test:unit/hero-type".into(), 200);
        s.ruleset_mut()
            .unit_costs
            .insert("test:unit/fantastic".into(), 200);
        s.ruleset_mut()
            .unit_costs
            .insert("test:unit/normal".into(), 20);

        // Strong hero (Unit 10) and strong fantastic creature (Unit 11), plus weak normal unit (Unit 12).
        s.units.insert(
            UnitId(10),
            Unit {
                x: 0,
                y: 0,
                owner: Some(w0),
                moves_left: 2,
                c: [
                    (
                        unit_type_key.clone(),
                        Value::Text("test:unit/hero-type".into()),
                    ),
                    (HERO.into(), Value::Bool(true)),
                ]
                .into_iter()
                .collect(),
            },
        );
        s.units.insert(
            UnitId(11),
            Unit {
                x: 0,
                y: 0,
                owner: Some(w0),
                moves_left: 2,
                c: [(
                    unit_type_key.clone(),
                    Value::Text("test:unit/fantastic".into()),
                )]
                .into_iter()
                .collect(),
            },
        );
        s.units.insert(
            UnitId(12),
            Unit {
                x: 0,
                y: 0,
                owner: Some(w0),
                moves_left: 2,
                c: [(
                    unit_type_key.clone(),
                    Value::Text("test:unit/normal".into()),
                )]
                .into_iter()
                .collect(),
            },
        );

        let rule = TargetRule::parse("own-unit").unwrap();
        let pick = choose_target(&s, w0, spell, rule, false, &|_| 0, 0, &|_| false);
        assert_eq!(
            pick.as_deref(),
            Some("unit:12"),
            "{spell} must skip hero and fantastic units and pick normal unit"
        );

        // Remove the normal unit: choose_target and next_cast must both return None.
        s.units.remove(&UnitId(12));
        assert_eq!(
            choose_target(&s, w0, spell, rule, false, &|_| 0, 0, &|_| false),
            None,
            "{spell} must have no target when only hero and fantastic units exist"
        );

        let view = AiView::from_setup(&AiSetup {
            seat: SeatId(0),
            planes: s.map.planes.clone(),
            fog_slots: 2,
            seed: 1,
            snapshot: project(&s, ViewScope::All),
            ruleset: s.ruleset().clone(),
            city: None,
            city_rules: s.city_rules().clone(),
        })
        .unwrap();
        let mut p = MagicProfile::default();
        p.cast_rank.insert(spell.into(), 0);
        p.cast_cost.insert(spell.into(), 50);
        p.targets.insert(spell.into(), "own-unit".into());
        let mut mem = MagicMemory::default();
        let mut budget = Budget {
            deadline_ms: None,
            work_left: 20,
        };
        assert_eq!(
            next_cast(&view, w0, &p, &mut mem, &|_| 0, &mut budget),
            None,
            "{spell} must not be cast when no eligible normal unit exists"
        );
    }
}

#[test]
fn decide_target_in_view_validates_against_what_if_and_skips_refused_units() {
    use mysteries_ai::magic::{decide_target_in_view, MagicMemory};
    use mysteries_ai::{AiSetup, AiView};
    use mysteries_core::state::Unit;
    use mysteries_core::targeting;
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_rules_core::combat::HERO;
    use mysteries_session::view::{project, ViewScope};
    use mysteries_std::ids::{DecisionId, UnitId};
    use mysteries_std::value::Value;

    let mut s = gold_state(100);
    let w0 = WizardId(0);
    let spell = "core:spell/lycanthropy";
    s.wizards.get_mut(&w0).unwrap().casting = Some(spell.into());
    s.wizards.get_mut(&w0).unwrap().known.insert(spell.into());

    let unit_type_key = s.ruleset().unit_type_key.clone();
    s.ruleset_mut()
        .unit_costs
        .insert("test:unit/hero-type".into(), 200);
    s.ruleset_mut()
        .unit_costs
        .insert("test:unit/normal".into(), 20);

    // Unit 10 is a strong hero; Unit 11 is a weaker normal unit.
    s.units.insert(
        UnitId(10),
        Unit {
            x: 0,
            y: 0,
            owner: Some(w0),
            moves_left: 2,
            c: [
                (
                    unit_type_key.clone(),
                    Value::Text("test:unit/hero-type".into()),
                ),
                (HERO.into(), Value::Bool(true)),
            ]
            .into_iter()
            .collect(),
        },
    );
    s.units.insert(
        UnitId(11),
        Unit {
            x: 0,
            y: 0,
            owner: Some(w0),
            moves_left: 2,
            c: [(unit_type_key, Value::Text("test:unit/normal".into()))]
                .into_iter()
                .collect(),
        },
    );

    let mut d = Decision {
        seat: SeatId(0),
        kind: targeting::SPELL_TARGET_KIND.into(),
        options: Vec::new(),
        default: String::new(),
        deadline: 99,
        c: Default::default(),
    };
    d.c.insert(targeting::WIZARD_KEY.into(), Value::Int(0));
    d.c.insert(targeting::SPELL_KEY.into(), Value::Text(spell.into()));
    d.c.insert(targeting::RULE_KEY.into(), Value::Text("own-unit".into()));
    s.decisions.insert(DecisionId(1), d.clone());

    let view = AiView::from_setup(&AiSetup {
        seat: SeatId(0),
        planes: s.map.planes.clone(),
        fog_slots: 2,
        seed: 1,
        snapshot: project(&s, ViewScope::All),
        ruleset: s.ruleset().clone(),
        city: None,
        city_rules: s.city_rules().clone(),
    })
    .unwrap();

    let mut p = MagicProfile::default();
    p.cast_rank.insert(spell.into(), 0);
    p.targets.insert(spell.into(), "own-unit".into());
    let mut mem = MagicMemory::default();
    let ans = decide_target_in_view(&view, w0, &d, &p, &mut mem, &|_| 0);
    assert_eq!(ans, "unit:11");
    assert!(
        view.what_if(&Command::Decide {
            decision: 1,
            option: ans,
        })
        .is_ok(),
        "chosen answer must pass what_if"
    );

    // When only Unit 10 (hero) exists, decide_target_in_view cancels with "".
    s.units.remove(&UnitId(11));
    let view_no_normal = AiView::from_setup(&AiSetup {
        seat: SeatId(0),
        planes: s.map.planes.clone(),
        fog_slots: 2,
        seed: 1,
        snapshot: project(&s, ViewScope::All),
        ruleset: s.ruleset().clone(),
        city: None,
        city_rules: s.city_rules().clone(),
    })
    .unwrap();
    let mut mem2 = MagicMemory::default();
    assert_eq!(
        decide_target_in_view(&view_no_normal, w0, &d, &p, &mut mem2, &|_| 0),
        ""
    );
}

#[test]
fn next_proposal_never_repeats_ask_join_war_for_same_pair() {
    use mysteries_ai::magic::{next_proposal, MagicMemory};
    use mysteries_ai::{AiSetup, AiView};
    use mysteries_core::diplomacy::{TREATY_ALLIANCE, TREATY_WAR};
    use mysteries_core::ruleset::{DiploRules, OfferRules};
    use mysteries_core::state::{Relation, RuleProfile, Unit, Wizard};
    use mysteries_core::tx::transact;
    use mysteries_core::{Command, DiploOffer, DiploTerms, Reject};
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_session::view::{project, ViewScope};
    use mysteries_std::ids::UnitId;

    let mut s = mysteries_core::state::GameState::new_debug(1, 8, 8);
    s.ruleset_mut().diplomacy = Some(DiploRules {
        offers: Some(OfferRules {
            join_war_min_dp: 20,
            ..Default::default()
        }),
        ..Default::default()
    });
    let mk_wizard = |seat: u32| Wizard {
        gold: 50,
        power: 0,
        mana: 0,
        research: 0,
        skill_points: 0,
        split: Default::default(),
        seat: SeatId(seat),
        rule_profile: RuleProfile::Ai,
        options: std::collections::BTreeMap::new(),
        fame: 0,
        books: 0,
        realm_books: std::collections::BTreeMap::new(),
        learnable: Default::default(),
        known: Default::default(),
        researching: None,
        research_spent: 0,
        offered: Default::default(),
        personality: None,
        relations: Default::default(),
        casting: None,
        cast_spent: 0,
    };
    let w0 = WizardId(0);
    let ally = WizardId(1);
    let foe = WizardId(2);
    let mut wiz0 = mk_wizard(0);
    wiz0.relations.insert(
        ally,
        Relation {
            dp: 60,
            pact: TREATY_ALLIANCE,
            initialised: true,
            ..Default::default()
        },
    );
    wiz0.relations.insert(
        foe,
        Relation {
            dp: -50,
            pact: TREATY_WAR,
            initialised: true,
            ..Default::default()
        },
    );
    let mut wiz_ally = mk_wizard(1);
    wiz_ally.relations.insert(
        w0,
        Relation {
            dp: 60,
            pact: TREATY_ALLIANCE,
            initialised: true,
            ..Default::default()
        },
    );
    // wiz_ally's relation to `foe` is omitted (as in AiView), so `!at_war(s, ally, foe)`
    // appears true in the view even if they are already at war on the host.
    let wiz_foe = mk_wizard(2);
    s.wizards.insert(w0, wiz0);
    s.wizards.insert(ally, wiz_ally);
    s.wizards.insert(foe, wiz_foe);

    // Put a unit of `ally` in sight so `in_sight(s, ally)` is true.
    s.units.insert(
        UnitId(10),
        Unit {
            owner: Some(ally),
            x: 1,
            y: 1,
            moves_left: 2,
            c: Default::default(),
        },
    );

    let view = AiView::from_setup(&AiSetup {
        seat: SeatId(0),
        planes: s.map.planes.clone(),
        fog_slots: 1,
        seed: 1,
        snapshot: project(&s, ViewScope::All),
        ruleset: s.ruleset().clone(),
        city: None,
        city_rules: s.city_rules().clone(),
    })
    .unwrap();

    let p = MagicProfile {
        proposal_cooldown: 1,
        ..Default::default()
    };
    let mut mem = MagicMemory::default();
    let cmd1 = next_proposal(&view, w0, &p, &mut mem, &|_| 0);
    assert!(matches!(
        cmd1,
        Some(Command::DiploProposeTerms {
            to,
            offer: DiploOffer::AskJoinWar,
            terms: DiploTerms { third: Some(t), .. },
        }) if to == ally.0 && t == foe.0
    ));

    // Advance turn in state and build a fresh view with the same MagicMemory:
    // even after proposal_cooldown expires, AskJoinWar is not repeated for `(ally, foe)`.
    transact(&mut s, |tx| {
        mysteries_core::state::MetaWriter::new(tx, ()).set_turn(2);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let view2 = AiView::from_setup(&AiSetup {
        seat: SeatId(0),
        planes: s.map.planes.clone(),
        fog_slots: 1,
        seed: 2,
        snapshot: project(&s, ViewScope::All),
        ruleset: s.ruleset().clone(),
        city: None,
        city_rules: s.city_rules().clone(),
    })
    .unwrap();
    let cmd2 = next_proposal(&view2, w0, &p, &mut mem, &|_| 0);
    assert!(
        cmd2.is_none(),
        "must not repeat AskJoinWar for the same (ally, foe) pair, got {cmd2:?}"
    );
}

#[test]
fn decide_offer_caps_heroes_for_small_empires_and_keeps_gold_reserve() {
    use mysteries_ai::magic::decide_offer;
    use mysteries_core::state::{City, Unit};
    use mysteries_core::tx::transact;
    use mysteries_core::Reject;
    use mysteries_rules_core::ai_magic::MagicProfile;
    use mysteries_rules_core::offers;
    use mysteries_std::value::Value;

    let p = MagicProfile {
        hero_gold_pct: 90,
        mercenary_min_turn: 1,
        mercenary_gold_divisor: 2,
        ..Default::default()
    };

    // 1. Gold after fee < 50 is declined even when within hero_gold_pct.
    let d_low_reserve = offer_decision(offers::HERO_KIND, Some(60), offers::DECLINE);
    assert_eq!(
        decide_offer(&gold_state(90), WizardId(0), &d_low_reserve, &p),
        offers::DECLINE,
        "90g - 60g = 30g < 50g reserve"
    );

    // 2. A 2-city wizard with 3 heroes declines further hero & mercenary offers.
    let mut s = gold_state(500);
    transact(&mut s, |tx| {
        for i in 0..2 {
            let mut c = std::collections::BTreeMap::new();
            c.insert(mysteries_core::state::OWNER.to_string(), Value::Int(0));
            tx.create_city(City { x: i + 1, y: 1, c });
        }
        for _ in 0..3 {
            let mut c = std::collections::BTreeMap::new();
            c.insert(
                mysteries_rules_core::combat::HERO.to_string(),
                Value::Int(1),
            );
            tx.create_unit(Unit {
                owner: Some(WizardId(0)),
                x: 1,
                y: 1,
                moves_left: 2,
                c,
            });
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    let d_hero = offer_decision(offers::HERO_KIND, Some(100), offers::DECLINE);
    assert_eq!(
        decide_offer(&s, WizardId(0), &d_hero, &p),
        offers::DECLINE,
        "2 cities with 3 heroes must decline another hero"
    );
    let d_merc = offer_decision(offers::MERCENARY_KIND, Some(100), offers::DECLINE);
    assert_eq!(
        decide_offer(&s, WizardId(0), &d_merc, &p),
        offers::DECLINE,
        "2 cities with 3 heroes must decline mercenaries"
    );
}
