//! T-101b acceptance, AT-AI-02 (AI-02): an AI-only game with an observer for 100 turns. Two core
//! AIs found cities, research, hire heroes, clear a guarded site and attack each other; each
//! behaviour is counted from the events the seats saw and from the host's log.

use std::cell::RefCell;
use std::collections::{BTreeMap, BTreeSet};
use std::rc::Rc;

use mysteries_ai::core::CoreAi;
use mysteries_ai::runner::{AiGame, AiLimits};
use mysteries_ai::{AiError, AiPlayer, AiSetup, Budget};
use mysteries_core::battle::{DEFENCE_KEY, FIGURES_KEY, HITS_KEY, MELEE_KEY};
use mysteries_core::debug::DebugOp;
use mysteries_core::portal::is_cleared;
use mysteries_core::state::{Components, Decision, Site, Unit};
use mysteries_core::tx::transact;
use mysteries_core::{Command, Event, EventKind, GameState, Reject};
use mysteries_persist::setup::{
    ai_build_profile, ai_combat_profile, ai_magic_profile, ai_military_profile,
};
use mysteries_scenarios::Scenario;
use mysteries_session::battle_view::BattleView;
use mysteries_session::filter::ViewPatch;
use mysteries_session::Input;
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

const PROFILE: &str = "test:aiProfile/economy";
const REALM: &str = "test:realm/alpha";
const TURNS: u32 = 100;

/// Offers every turn for AI wizards, a hero the AIs can pay, and the offers phase in the pipeline.
const PATCH: &str = r#"[
 {"target":"test:ruleConstants/core","merge":{"values":{
  "merchantBasePct":2,"merchantFameStep":25,"merchantFameBonusPct":1,"merchantMaxPct":10,
  "renownedOfferMultiplier":2,"merchantPriceMult":3,"merchantCharismaticPct":50,
  "mercenaryFirstTurn":30,"mercenaryBasePct":1,"mercenaryFameStep":20,"mercenaryFameBonusPct":1,
  "mercenaryMaxPct":10,"aiOfferBonusPoints":10,"offerUnitLimit":947,"mercenaryRollSides":100,
  "mercenaryLowMax":60,"mercenaryMidMax":90,"mercenaryLowUnits":1,"mercenaryMidUnits":2,
  "mercenaryHighUnits":3,"mercenaryLowXp":20,"mercenaryMidXp":60,"mercenaryHighXp":120,
  "mercenaryPriceLevelOffset":3,"mercenaryPriceDivisor":2,"mercenaryCharismaticPct":50,
  "offerUnitTableLimit":1000,"aiMercenaryMinTurn":50,"aiMercenaryGoldDivisor":2,
  "heroOfferBasePct":40,"heroOfferFameStep":25,"heroOfferFameBonusPct":1,"heroOfferMaxPct":40,
  "heroOfferOwnedOffset":1,"heroOfferOwnedDivisor":2,"heroOfferOwnedAdd":1,"heroFameCostBase":100,
  "heroFameCostStep":10,"aiHeroGoldPct":90,"heroHireLevelDivisor":4,"heroHireCharismaticPct":50,
  "heroOfferMaxLevel":4}}},
 {"add":{"kind":"unit","id":"test:unit/hero","nameKey":"test/unit/spearman","descKey":"test/unit/spearman/desc",
  "class":"hero","cost":100,"moves":1,"race":"test:race/plainsfolk",
  "combat":{"figures":1,"hits":8,"melee":4,"defence":3}}}
]"#;

/// What the seats saw, shared by both AIs.
#[derive(Default)]
struct Seen {
    events: Vec<EventKind>,
    /// The seats of both sides of every battle an AI was asked to act in, by battle.
    battles: BTreeMap<u32, [u32; 2]>,
    /// Accepted-looking moves onto a square held by the rival wizard (a city or a unit of it).
    attacks: usize,
    /// Commands the AIs sent that the host took, by kind of interest.
    picks: usize,
}

type Shared = Rc<RefCell<Seen>>;

/// A core AI that runs a setup script first, reports a fixed hostility, and records the events it
/// is shown.
struct Seat {
    inner: CoreAi,
    script: Vec<Command>,
    hostility: BTreeMap<WizardId, u8>,
    seen: Shared,
    /// The wizard the seat plays, given research points each turn (the power phase is not in the
    /// test pipeline).
    wizard: u32,
    refuel: bool,
    /// Scouts that step between two tiles each turn, so the seat's sight covers the site and the
    /// rival's city (nothing stamps the sight of a city yet).
    patrol: Vec<(u32, [mysteries_map::TileRef; 2])>,
    flip: usize,
    queued: Vec<Command>,
}

impl AiPlayer for Seat {
    fn id(&self) -> &'static str {
        "observer-seat"
    }
    fn init(&mut self, setup: &AiSetup) -> Result<(), AiError> {
        self.inner.init(setup)
    }
    fn observe(&mut self, events: &[Event], patch: &ViewPatch) -> Result<(), AiError> {
        self.seen
            .borrow_mut()
            .events
            .extend(events.iter().map(|e| e.kind.clone()));
        self.inner.observe(events, patch)
    }
    fn begin_turn(&mut self, turn_seed: u128) {
        self.refuel = true;
        self.inner.begin_turn(turn_seed);
        // A scout added by debug has no movement points on turn 1.
        let Some(view) = self.inner.view().filter(|v| v.turn() >= 2) else {
            return;
        };
        self.flip += 1;
        for (unit, tiles) in &self.patrol {
            if view
                .state()
                .units
                .contains(&mysteries_std::ids::UnitId(*unit))
            {
                self.queued.push(Command::UnitMove {
                    units: vec![*unit],
                    path: vec![tiles[self.flip % 2], tiles[(self.flip + 1) % 2]],
                });
            }
        }
    }
    fn next_command(&mut self, budget: &mut Budget) -> Option<Command> {
        if !self.script.is_empty() {
            return Some(self.script.remove(0));
        }
        if !self.queued.is_empty() {
            return Some(self.queued.remove(0));
        }
        if std::mem::take(&mut self.refuel) {
            return Some(Command::Debug {
                op: DebugOp::SetWizardStat {
                    wizard: self.wizard,
                    stat: "research".into(),
                    value: 1_000,
                },
            });
        }
        let cmd = self.inner.next_command(budget);
        if let (Some(Command::UnitMove { path, .. }), Some(view)) = (&cmd, self.inner.view()) {
            let state = view.state();
            let rival = |w: Option<WizardId>| w.is_some_and(|w| w.0 != self.wizard);
            if let Some(end) = path.last() {
                let held = state
                    .units
                    .iter()
                    .any(|(_, u)| rival(u.owner) && (u.x, u.y) == (end.x, end.y))
                    || state.cities.iter().any(|(id, c)| {
                        rival(mysteries_core::cities::owner_of(state, id.0))
                            && (c.x, c.y) == (end.x, end.y)
                    });
                if held {
                    self.seen.borrow_mut().attacks += 1;
                }
            }
        }
        if matches!(cmd, Some(Command::ResearchPick { .. })) {
            self.seen.borrow_mut().picks += 1;
        }
        cmd
    }
    fn decide(&mut self, d: &Decision, budget: &mut Budget) -> String {
        self.inner.decide(d, budget)
    }
    fn next_battle_action(&mut self, v: &BattleView, budget: &mut Budget) -> Option<Command> {
        self.seen
            .borrow_mut()
            .battles
            .insert(v.battle, [v.sides[0].seat, v.sides[1].seat]);
        self.inner.next_battle_action(v, budget)
    }
    fn sync_attitudes(&mut self, _h: &BTreeMap<WizardId, u8>, hidden: &BTreeMap<WizardId, i64>) {
        self.inner.sync_attitudes(&self.hostility, hidden);
    }
}

fn stats(c: &mut Components, figures: i64, hits: i64, melee: i64, defence: i64) {
    c.insert(FIGURES_KEY.into(), Value::Int(figures));
    c.insert(HITS_KEY.into(), Value::Int(hits));
    c.insert(MELEE_KEY.into(), Value::Int(melee));
    c.insert(DEFENCE_KEY.into(), Value::Int(defence));
}

/// The sites: one guarded by a weak neutral creature three squares east (or west, at the map's edge) of each capital.
fn sites(state: &mut GameState) {
    let capitals: Vec<(u16, u16)> = state.cities.iter().map(|(_, c)| (c.x, c.y)).collect();
    transact(state, |tx| {
        for (x, y) in capitals {
            let x = if x + 3 < 60 { x + 3 } else { x - 3 };
            let mut c = Components::new();
            c.insert(
                mysteries_rules_core::encounter_sites::TREASURE_KEY.into(),
                Value::List(vec![]),
            );
            tx.create_site(Site {
                plane: 0,
                x,
                y,
                portal_to: None,
                c,
            })?;
            let mut u = Components::new();
            stats(&mut u, 1, 1, 1, 0);
            tx.create_unit(Unit {
                owner: None,
                x,
                y,
                moves_left: 0,
                c: u,
            });
        }
        Ok::<(), Reject>(())
    })
    .expect("sites are created");
}

/// The script one wizard runs in the first window: gold, a fortress, spell books and pool, research
/// points, and a few strong units at its capital.
/// The commands, and the scouts it adds as (unit, the two tiles it steps between).
fn script(
    copy: &mut GameState,
    wizard: u32,
    rival: (u16, u16),
) -> (Vec<Command>, Vec<(u32, [mysteries_map::TileRef; 2])>) {
    let debug = |op| Command::Debug { op };
    let mut out = vec![
        Command::SetAiProfile {
            wizard,
            personality: None,
            objective: Some(0),
        },
        debug(DebugOp::GiveGold {
            wizard,
            amount: 3000,
        }),
    ];
    let owner = |id: u32| mysteries_core::cities::owner_of(copy, id);
    let (city, x, y) = copy
        .cities
        .iter()
        .find(|(id, _)| owner(id.0) == Some(WizardId(wizard)))
        .map(|(id, c)| (id.0, c.x, c.y))
        .expect("the wizard owns a city");
    out.push(debug(DebugOp::SetCityInt {
        city,
        key: mysteries_rules_core::setup::FORTRESS.into(),
        value: 1,
    }));
    // The ID each new unit takes is found on the copy of the state, as units are added in order.
    let step = |x: u16| if x + 3 < 60 { 1i32 } else { -1 };
    let tile = |x: i32, y: u16| mysteries_map::TileRef {
        plane: 0,
        x: u16::try_from(x).expect("on the map"),
        y,
    };
    // The capital's starting units have no owner yet: they garrison it for its wizard.
    for (id, u) in copy.units.iter() {
        if u.owner.is_none() && (u.x, u.y) == (x, y) {
            out.push(debug(DebugOp::SetUnitOwner { unit: id.0, wizard }));
        }
    }
    let mut scouts = Vec::new();
    // Two fighters... and two scouts, one by the site and one by the rival's capital.
    for n in 0..5 {
        let before: BTreeSet<u32> = copy.units.iter().map(|(id, _)| id.0).collect();
        let (at, tiles) = match n {
            3 => {
                let d = step(x);
                (
                    (i32::from(x) + d, y),
                    Some([tile(i32::from(x) + d, y), tile(i32::from(x) + 2 * d, y)]),
                )
            }
            4 => {
                let d = step(rival.0);
                // Two squares from the rival's capital, on two neighbouring rows: the city is in
                // sight (the radius of a unit is 2) from both.
                (
                    (i32::from(rival.0) + 2 * d, rival.1),
                    Some([
                        tile(i32::from(rival.0) + 2 * d, rival.1),
                        tile(i32::from(rival.0) + 2 * d, rival.1 + 1),
                    ]),
                )
            }
            _ => ((i32::from(x), y), None),
        };
        let add = debug(DebugOp::AddUnit {
            x: u16::try_from(at.0).expect("on the map"),
            y: at.1,
        });
        copy.apply(&add).expect("the copy takes the unit");
        let unit = copy
            .units
            .iter()
            .map(|(id, _)| id.0)
            .find(|id| !before.contains(id))
            .expect("the new unit");
        out.push(add);
        out.push(debug(DebugOp::SetUnitOwner { unit, wizard }));
        if let Some(tiles) = tiles {
            scouts.push((unit, tiles));
        }
        let strength = if tiles.is_some() { 1 } else { 4 };
        for (key, value) in [
            (FIGURES_KEY, strength),
            (HITS_KEY, 2),
            (MELEE_KEY, 3),
            (DEFENCE_KEY, 2),
        ] {
            out.push(debug(DebugOp::SetUnitComponent {
                unit,
                key: key.into(),
                value,
            }));
        }
    }
    (out, scouts)
}

struct Run {
    game: AiGame,
    seen: Shared,
    wizards: [WizardId; 2],
    sites: Vec<(u16, u16)>,
}

fn run(seed: u64, turns: u32) -> Run {
    let mut s = Scenario::new("T-101b");
    s.with_test_content_patch(PATCH)
        .with_phase("test:phase/offers", "core:offers", "test:phase/xp")
        .with_state_edit(sites)
        .new_ai_game(seed, 2, PROFILE, "test:race/plainsfolk");
    let content = s.content().clone();
    let mut host = s.take_host();
    let wizard = |seat: u32| {
        host.state()
            .wizards
            .iter()
            .find(|(_, w)| w.seat == SeatId(seat))
            .map(|(id, _)| *id)
            .expect("a wizard")
    };
    let wizards = [wizard(0), wizard(1)];
    // Spell books and the learnable pool, before the first turn (the setup window).
    for (i, me) in wizards.iter().enumerate() {
        let seat = SeatId(i as u32);
        host.submit(
            seat,
            Command::SetStartingWizard {
                wizard: me.0,
                realm_books: BTreeMap::from([(REALM.to_string(), 4)]),
                skill_points: 10,
                alchemy: false,
            },
        )
        .expect("books set");
        host.submit(
            seat,
            Command::SetStartingSpells {
                wizard: me.0,
                picks: [
                    "test:spell/alpha-common-1",
                    "test:spell/alpha-common-2",
                    "test:spell/alpha-common-3",
                ]
                .map(String::from)
                .to_vec(),
            },
        )
        .expect("pool drawn");
    }
    let site_tiles: Vec<(u16, u16)> = host.state().sites.iter().map(|(_, s)| (s.x, s.y)).collect();
    let seen = Shared::default();
    let mut copy = host.state().clone();
    let rival_capital: Vec<(u16, u16)> = wizards
        .iter()
        .map(|w| {
            let state = host.state();
            state
                .cities
                .iter()
                .find(|(id, _)| mysteries_core::cities::owner_of(state, id.0) == Some(*w))
                .map(|(_, c)| (c.x, c.y))
                .expect("a capital")
        })
        .collect();
    let mut players: Vec<(SeatId, Box<dyn AiPlayer>)> = Vec::new();
    for (i, me) in wizards.iter().enumerate() {
        let other = wizards[1 - i];
        let mut ai = CoreAi::new(ai_build_profile(&content, PROFILE).expect("build block"))
            .with_magic(ai_magic_profile(&content, PROFILE).expect("magic block"))
            .with_military(ai_military_profile(&content, PROFILE).expect("military block"));
        if let Some(combat) = ai_combat_profile(&content, PROFILE) {
            ai = ai.with_combat(combat);
        }
        let (script, patrol) = script(&mut copy, me.0, rival_capital[1 - i]);
        players.push((
            SeatId(i as u32),
            Box::new(Seat {
                inner: ai,
                script,
                patrol,
                flip: 0,
                queued: Vec::new(),
                hostility: BTreeMap::from([(other, mysteries_core::diplomacy::HOSTILITY_WARLIKE)]),
                seen: seen.clone(),
                wizard: me.0,
                refuel: false,
            }),
        ));
    }
    // The setup window lets each AI take an objective like the economy tests do.
    let mut game = AiGame::new(host, players, 2, AiLimits::work(50_000)).expect("runner builds");
    game.run(turns, &mut || 0).expect("the game runs");
    Run {
        game,
        seen,
        wizards,
        sites: site_tiles,
    }
}

/// Accepted commands of the host's log that satisfy `pred`.
fn logged(game: &AiGame, pred: impl Fn(&Command) -> bool) -> usize {
    game.host()
        .log()
        .iter()
        .filter(|e| matches!(&e.input, Input::Command { cmd } if pred(cmd)))
        .count()
}

#[test]
fn at_ai_02_the_ais_found_cities_research_hire_heroes_clear_sites_and_attack() {
    let r = run(11, TURNS);
    let state = r.game.host().state();
    let seen = r.seen.borrow();
    let count = |pred: &dyn Fn(&EventKind) -> bool| seen.events.iter().filter(|e| pred(e)).count();

    // Found cities: outposts founded by settlers, beyond the two capitals.
    let founded = count(&|e| matches!(e, EventKind::OutpostFounded { .. }));
    assert!(founded >= 1, "the AIs founded cities: {founded}");
    assert!(state.cities.len() > 2, "cities: {}", state.cities.len());

    // Research: picks the host took, and spells learned from them (the scenario starts each wizard
    // with three).
    let picked = logged(&r.game, |c| matches!(c, Command::ResearchPick { .. }));
    assert!(picked >= 2, "the AIs picked research: {picked}");
    for w in r.wizards {
        let known = state.wizards.get(&w).map_or(0, |w| w.known.len());
        assert!(known > 3, "wizard {} learned spells: {known}", w.0);
    }

    // Hire heroes: the offers phase offers, the AI wizards take (HER-10).
    let heroes = state
        .units
        .iter()
        .filter(|(_, u)| {
            matches!(
                u.c.get(mysteries_rules_core::combat::HERO),
                Some(Value::Bool(true))
            )
        })
        .count();
    assert!(heroes >= 1, "the AIs hired heroes: {heroes}");

    // Clear sites: a guarded site is cleared after a battle won against its guardians.
    let cleared = state.sites.iter().filter(|(_, s)| is_cleared(s)).count();
    assert!(
        cleared >= 1,
        "the AIs cleared a guarded site: {cleared} of {:?}",
        r.sites
    );
    assert!(count(&|e| matches!(e, EventKind::BattleEnded { .. })) >= 1);

    // Attack: a stack moved onto a square the rival held.
    assert!(
        seen.attacks >= 1,
        "the AIs attacked each other: {}",
        seen.attacks
    );
}

#[test]
fn the_observer_game_replays_to_the_same_hash() {
    let a = run(8, 30);
    let b = run(8, 30);
    assert_eq!(a.game.host().state().hash(), b.game.host().state().hash());
    assert_eq!(a.game.host().log().len(), b.game.host().log().len());
}

#[test]
fn at_ai_02_core_content_hundred_turn_observer_runs_cleanly() {
    use mysteries_persist::setup::{
        ai_build_profile, ai_combat_profile, ai_magic_profile, ai_military_profile, core_world,
        rule_constants, setup_catalogue, spell_catalogue, start_game, turn_pipeline,
        wizard_catalogue,
    };
    use mysteries_persist::{initial_state_with, GameSetup, NewGameSetup, TurnMode};
    use mysteries_rules_core::ai_start::ai_wizard;
    use mysteries_rules_core::setup::CapitalSpec;
    use mysteries_rules_core::setup_options::{plan, Land, Magic, SetupOptions};
    use mysteries_rules_core::spells::Rarity;
    use mysteries_rules_core::wizard::WizardSpec;
    use mysteries_scenarios::core_wizards::core_frozen;
    use mysteries_session::{ControllerKind, SessionHost};

    const BALANCED: &str = "core:aiProfile/balanced";

    let play = |turns: u32| {
        let frozen = core_frozen();
        let content = frozen.content();
        let cat = setup_catalogue(content);
        let wiz_cat = wizard_catalogue(content).expect("wizard catalogue");
        let spell_cat = spell_catalogue(content).expect("spell catalogue");
        let mut p = plan(
            &cat,
            &SetupOptions {
                difficulty: cat.difficulties[0].0.clone(),
                opponents: 1,
                land: Land::Medium,
                magic: Magic::Normal,
                width: 40,
                height: 28,
                banner: cat.banners[0].clone(),
            },
        )
        .expect("plans");
        for s in &mut p.seats {
            s.human = false;
        }
        let realms = ["core:realm/life", "core:realm/chaos"];
        let mut rng = mysteries_std::rng::Rng::from_seed(23);
        for idx in 0..p.seats.len() {
            let seat_plan = p.seats[idx].clone();
            let mut base = WizardSpec {
                name: format!("AI-{idx}"),
                portrait: idx as u32,
                difficulty: cat.difficulties[0].0.clone(),
                race: "core:race/human".into(),
                books: [(realms[idx % realms.len()].to_string(), 6)]
                    .into_iter()
                    .collect(),
                wizard_traits: Vec::new(),
            };
            if let Some(r) = wiz_cat.available_races(&base).into_iter().nth(idx) {
                base.race = r;
            }
            let mut ws = ai_wizard(&wiz_cat, &seat_plan, &base, &mut |sides| rng.die(sides))
                .expect("ai_wizard");
            for (r, &books) in &ws.realm_books {
                if let Some(row) = spell_cat.row(books as u32) {
                    for (ri, rarity) in [
                        Rarity::Common,
                        Rarity::Uncommon,
                        Rarity::Rare,
                        Rarity::VeryRare,
                    ]
                    .into_iter()
                    .enumerate()
                    {
                        let need = row.starts[ri] as usize;
                        let already = ws
                            .picks
                            .iter()
                            .filter(|id| {
                                spell_cat
                                    .spell(id)
                                    .is_some_and(|s| s.realm == *r && s.rarity == rarity)
                            })
                            .count();
                        if already < need {
                            let extra: Vec<String> = content
                                .entries()
                                .iter()
                                .filter_map(|e| match &e.record {
                                    mysteries_modhost::Record::Spell(s) if s.realm == *r => {
                                        let sp = spell_cat.spell(&s.id)?;
                                        if sp.rarity == rarity && !ws.picks.contains(&s.id) {
                                            Some(s.id.clone())
                                        } else {
                                            None
                                        }
                                    }
                                    _ => None,
                                })
                                .take(need - already)
                                .collect();
                            ws.picks.extend(extra);
                        }
                    }
                }
            }
            p.set_start(seat_plan.seat, ws);
        }
        let setup = GameSetup {
            seed: 23,
            width: 40,
            height: 28,
            debug: false,
            new_game: Some(NewGameSetup {
                fog_of_war_off: false,
                capital_races: Vec::new(),
                capital_planes: Vec::new(),
                seats: p.seats.len() as u8,
                ocean: 0,
                terrains: Vec::new(),
                min_distance: 8,
                map_params: serde_json::json!({ "landPct": p.land_pct }),
                capital: CapitalSpec {
                    units_by_race: Default::default(),
                    population: 4,
                    farmers: 3,
                    fortress: true,
                    buildings: vec!["core:building/barracks".into()],
                    units: vec!["core:unit/human-spearmen".into()],
                },
                unit_profiles: Default::default(),
                spawn_unit: String::new(),
                unit_movement: Default::default(),
                unit_abilities: Default::default(),
                unit_ability_values: Default::default(),
                enchant_effects: Default::default(),
                rule_constants: rule_constants(&cat),
                difficulty: 1,
                random_events_off: false,
                core_world: Some(core_world(content, 2, 100).expect("world tables")),
            }),
            online: false,
            turn: TurnMode::Sequential,
            map_demo: false,
            script_mods: Vec::new(),
        };
        let host = start_game(&setup, &p, BALANCED, Some(content)).expect("starts game");
        let players: Vec<(SeatId, Box<dyn AiPlayer>)> = (0..2u32)
            .map(|seat| {
                let ai = CoreAi::new(ai_build_profile(content, BALANCED).expect("build"))
                    .with_combat(ai_combat_profile(content, BALANCED).expect("combat"))
                    .with_magic(ai_magic_profile(content, BALANCED).expect("magic"))
                    .with_military(ai_military_profile(content, BALANCED).expect("military"));
                (SeatId(seat), Box::new(ai) as Box<dyn AiPlayer>)
            })
            .collect();
        let mut game =
            AiGame::new(host, players, 2, AiLimits::work(20_000)).expect("runner builds");
        game.run(turns, &mut || 0).expect("turns run cleanly");
        (setup, game)
    };

    let (_, game) = play(TURNS);
    assert_eq!(game.host().state().meta().turn, 101);
    assert!(!game.host().log().is_empty());

    // Determinism & replay equivalence across two independent runs on Core content.
    let (setup_a, a) = play(15);
    let (_, b) = play(15);
    assert_eq!(a.host().state().hash(), b.host().state().hash());

    let frozen = core_frozen();
    let content = frozen.content();
    let initial = initial_state_with(&setup_a, Some(content)).expect("initial state");
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (SeatId(0), ControllerKind::Ai),
        (SeatId(1), ControllerKind::Ai),
    ]
    .into_iter()
    .collect();
    let replayed = SessionHost::replay_with(
        initial,
        kinds,
        turn_pipeline(content).unwrap(),
        a.host().log(),
    )
    .expect("Core AI log replays cleanly");
    assert_eq!(replayed.state().hash(), a.host().state().hash());
}

#[test]
fn core_ai_vs_ai_52_turns_adjusts_economy_explores_and_keeps_mana_reserve() {
    use mysteries_persist::setup::{
        core_world, rule_constants, setup_catalogue, spell_catalogue, start_game,
        wizard_catalogue,
    };
    use mysteries_persist::{GameSetup, NewGameSetup, TurnMode};
    use mysteries_rules_core::ai_start::ai_wizard;
    use mysteries_rules_core::setup::CapitalSpec;
    use mysteries_rules_core::setup_options::{plan, Land, Magic, SetupOptions};
    use mysteries_rules_core::spells::Rarity;
    use mysteries_rules_core::wizard::WizardSpec;
    use mysteries_scenarios::core_wizards::core_frozen;
    use mysteries_std::rng::Rng;

    const BALANCED: &str = "core:aiProfile/balanced";
    let frozen = core_frozen();
    let content = frozen.content();
    let cat = setup_catalogue(content);
    let wiz_cat = wizard_catalogue(content).expect("wizard catalogue");
    let spell_cat = spell_catalogue(content).expect("spell catalogue");
    let mut p = plan(
        &cat,
        &SetupOptions {
            difficulty: cat.difficulties[0].0.clone(),
            opponents: 1,
            land: Land::Medium,
            magic: Magic::Normal,
            width: 40,
            height: 28,
            banner: cat.banners[0].clone(),
        },
    )
    .expect("plans");
    for s in &mut p.seats {
        s.human = false;
    }
    let mut rng = Rng::from_seed(1);
    let realms = ["core:realm/life", "core:realm/death"];
    for idx in 0..p.seats.len() {
        let seat_plan = p.seats[idx].clone();
        let mut base = WizardSpec {
            name: format!("Wizard {idx}"),
            portrait: idx as u32,
            difficulty: cat.difficulties[0].0.clone(),
            race: "core:race/human".into(),
            books: [(realms[idx % realms.len()].to_string(), 6)]
                .into_iter()
                .collect(),
            wizard_traits: Vec::new(),
        };
        if let Some(r) = wiz_cat.available_races(&base).into_iter().nth(idx) {
            base.race = r;
        }
        let mut ws =
            ai_wizard(&wiz_cat, &seat_plan, &base, &mut |sides| rng.die(sides)).expect("ai_wizard");
        for (r, &books) in &ws.realm_books {
            if let Some(row) = spell_cat.row(books as u32) {
                for (ri, rarity) in [
                    Rarity::Common,
                    Rarity::Uncommon,
                    Rarity::Rare,
                    Rarity::VeryRare,
                ]
                .into_iter()
                .enumerate()
                {
                    let need = row.starts[ri] as usize;
                    let already = ws
                        .picks
                        .iter()
                        .filter(|id| {
                            spell_cat
                                .spell(id)
                                .is_some_and(|s| s.realm == *r && s.rarity == rarity)
                        })
                        .count();
                    if already < need {
                        let extra: Vec<String> = content
                            .entries()
                            .iter()
                            .filter_map(|e| match &e.record {
                                mysteries_modhost::Record::Spell(s) if s.realm == *r => {
                                    let sp = spell_cat.spell(&s.id)?;
                                    if sp.rarity == rarity && !ws.picks.contains(&s.id) {
                                        Some(s.id.clone())
                                    } else {
                                        None
                                    }
                                }
                                _ => None,
                            })
                            .take(need - already)
                            .collect();
                        ws.picks.extend(extra);
                    }
                }
            }
        }
        p.set_start(seat_plan.seat, ws);
    }
    let setup = GameSetup {
        seed: 23,
        width: 40,
        height: 28,
        debug: false,
        new_game: Some(NewGameSetup {
            fog_of_war_off: false,
            capital_races: Vec::new(),
            capital_planes: Vec::new(),
            seats: 2,
            ocean: 0,
            terrains: Vec::new(),
            min_distance: 8,
            map_params: serde_json::json!({ "landPct": 60 }),
            capital: CapitalSpec {
                units_by_race: Default::default(),
                population: 4,
                farmers: 3,
                fortress: true,
                buildings: vec!["core:building/barracks".into()],
                units: vec!["core:unit/human-spearmen".into()],
            },
            unit_profiles: Default::default(),
            spawn_unit: String::new(),
            unit_movement: Default::default(),
            unit_abilities: Default::default(),
            unit_ability_values: Default::default(),
            enchant_effects: Default::default(),
            rule_constants: rule_constants(&cat),
            difficulty: 2,
            random_events_off: false,
            core_world: Some(core_world(content, 2, 100).expect("world tables")),
        }),
        online: false,
        turn: TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    };
    let host = start_game(&setup, &p, BALANCED, Some(content)).expect("starts game");
    let players: Vec<(SeatId, Box<dyn AiPlayer>)> = (0..2u32)
        .map(|seat| {
            let ai = CoreAi::new(ai_build_profile(content, BALANCED).expect("build"))
                .with_combat(ai_combat_profile(content, BALANCED).expect("combat"))
                .with_magic(ai_magic_profile(content, BALANCED).expect("magic"))
                .with_military(ai_military_profile(content, BALANCED).expect("military"));
            (SeatId(seat), Box::new(ai) as Box<dyn AiPlayer>)
        })
        .collect();
    let mut game = AiGame::new(host, players, 2, AiLimits::work(20_000)).expect("runner builds");
    game.run(52, &mut || 0).expect("52 turns run");
    let s = game.host().state();
    for (_, w) in s.wizards.iter() {
        assert_ne!(
            (w.split.mana, w.split.research, w.split.skill),
            (330, 340, 330),
            "AI should adjust power split from the initial default"
        );
        assert!(
            w.options.contains_key(mysteries_core::options::TAX_RATE),
            "AI should actively manage tax rate"
        );
    }
    let seat1_explored = (0..s.map.planes[0].width)
        .flat_map(|x| {
            (0..s.map.planes[0].height).map(move |y| mysteries_map::TileRef { plane: 0, x, y })
        })
        .filter(|t| {
            s.map
                .index(*t)
                .ok()
                .and_then(|idx| s.map.fog(mysteries_map::FogLayer::Explored, 1, idx))
                == Some(1)
        })
        .count();
    assert!(
        seat1_explored >= 70,
        "Seat 1 should explore beyond its starting radius, got {seat1_explored}"
    );
}
