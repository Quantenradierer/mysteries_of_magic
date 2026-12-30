//! T-024a acceptance: the filtered patch keeps each seat's view current after every command
//! (property test), and no field of an entity outside vision reaches a seat's messages
//!.

use crate::common::{two_humans, wizard_of, SEAT0, SEAT1};

use mysteries_core::debug::DebugOp;
use mysteries_core::patch::PatchOp;
use mysteries_core::state::{TableKey, Unit};
use mysteries_core::{Command, GameState, Patch};
use mysteries_map::{FogLayer, LayerKey, TileRef};
use mysteries_session::filter::{apply, filter};
use mysteries_session::view::{project, SeatView, ViewScope};
use mysteries_std::ids::WizardId;

const SCOPES: [ViewScope; 3] = [SEAT0, SEAT1, ViewScope::All];

fn index(s: &GameState, x: u16, y: u16) -> u32 {
    s.map.index(TileRef { plane: 0, x, y }).expect("on the map")
}

/// Applies a command and returns the patch it made, as the core records it.
fn run(s: &mut GameState, cmd: Command) -> Patch {
    s.apply(&cmd).expect("command accepted").patch
}

fn debug(s: &mut GameState, op: DebugOp) -> Patch {
    run(s, Command::Debug { op })
}

/// Applies core patch ops to the state and returns them as a patch, as undo and replay do.
fn write(s: &mut GameState, ops: Vec<PatchOp>) -> Patch {
    let patch = Patch { ops };
    patch.apply(s);
    patch
}

fn fog(s: &GameState, layer: FogLayer, seat: u8, index: u32, value: u32) -> PatchOp {
    let prev = s.map.fog(layer, seat, index).expect("seat and tile exist");
    PatchOp::Fog {
        layer,
        seat,
        index,
        value,
        prev,
    }
}

/// Seat `seat` sees a tile now, as a stamp leaves it: explored, visible, terrain remembered.
fn see(s: &mut GameState, seat: u8, x: u16, y: u16) -> Patch {
    let i = index(s, x, y);
    let terrain = s.map.get(LayerKey::Terrain, i).unwrap_or(0);
    let ops = vec![
        fog(s, FogLayer::Explored, seat, i, 1),
        fog(s, FogLayer::Remembered, seat, i, terrain),
        fog(s, FogLayer::Visible, seat, i, 1),
    ];
    write(s, ops)
}

fn unsee(s: &mut GameState, seat: u8, x: u16, y: u16) -> Patch {
    let i = index(s, x, y);
    let op = fog(s, FogLayer::Visible, seat, i, 0);
    write(s, vec![op])
}

fn set_terrain(s: &mut GameState, x: u16, y: u16, value: u32) -> Patch {
    let i = index(s, x, y);
    let prev = s.map.get(LayerKey::Terrain, i).unwrap_or(0);
    let op = PatchOp::Tile {
        layer: LayerKey::Terrain,
        index: i,
        value,
        prev,
    };
    write(s, vec![op])
}

/// The postcard bytes of a unit row, as the view stores it.
fn unit_row(x: u16, y: u16) -> Vec<u8> {
    postcard::to_allocvec(&Unit {
        x,
        y,
        c: Default::default(),
        owner: None,
        moves_left: 0,
    })
    .unwrap()
}

/// Deterministic test-only generator for the property test.
struct Xorshift(u64);

impl Xorshift {
    fn below(&mut self, n: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % n
    }

    fn tile(&mut self) -> (u16, u16) {
        (self.below(60) as u16, self.below(40) as u16)
    }
}

/// Filters `patch` into `view` and checks the result is the fresh projection.
fn step(view: &mut SeatView, s: &GameState, scope: ViewScope, patch: &Patch) {
    let filtered = filter(view, s, scope, patch);
    apply(view, &filtered);
    assert_eq!(*view, project(s, scope), "view drifted under {scope:?}");
}

#[test]
fn applying_filtered_patches_gives_the_fresh_projection_after_every_command() {
    for seed in [1_u64, 99, 4242] {
        let mut s = two_humans();
        let mut views: Vec<SeatView> = SCOPES.iter().map(|sc| project(&s, *sc)).collect();
        let mut rng = Xorshift(seed);
        let mut units: Vec<u32> = Vec::new();
        for _ in 0..300 {
            let patch = match rng.below(8) {
                0 => {
                    let (x, y) = rng.tile();
                    let patch = debug(&mut s, DebugOp::AddUnit { x, y });
                    units.extend(s.units.iter().last().map(|(id, _)| id.0));
                    patch
                }
                1 if !units.is_empty() => {
                    let unit = units[rng.below(units.len() as u64) as usize];
                    let dx = rng.below(3) as i8 - 1;
                    let dy = rng.below(3) as i8 - 1;
                    run(&mut s, Command::Move { unit, dx, dy })
                }
                2 => {
                    let wizard = wizard_of(&s, rng.below(2) as u32);
                    let gold = rng.below(1000) as i64;
                    debug(&mut s, DebugOp::SetWizardGold { wizard, gold })
                }
                3 => {
                    let seat = rng.below(2) as u32;
                    debug(&mut s, DebugOp::OpenTestDecision { seat })
                }
                4 => {
                    let (x, y) = rng.tile();
                    see(&mut s, rng.below(2) as u8, x, y)
                }
                5 => {
                    let (x, y) = rng.tile();
                    unsee(&mut s, rng.below(2) as u8, x, y)
                }
                6 => {
                    let (x, y) = rng.tile();
                    let value = rng.below(4) as u32;
                    set_terrain(&mut s, x, y, value)
                }
                _ => run(&mut s, Command::Roll { sides: 6 }),
            };
            for (view, scope) in views.iter_mut().zip(SCOPES) {
                step(view, &s, scope, &patch);
            }
        }
    }
}

#[test]
fn a_rival_gold_change_sends_nothing_to_a_seat() {
    let mut s = two_humans();
    let view = project(&s, SEAT0);
    let rival = wizard_of(&s, 1);
    let patch = debug(
        &mut s,
        DebugOp::SetWizardGold {
            wizard: rival,
            gold: 55,
        },
    );
    assert!(filter(&view, &s, SEAT0, &patch).ops.is_empty());
    assert!(!filter(&view, &s, ViewScope::All, &patch).ops.is_empty());
}

#[test]
fn a_unit_entering_sight_is_sent_and_leaving_sight_is_removed() {
    let mut s = two_humans();
    let mut view = project(&s, SEAT0);
    // Outside seat 0's sight: a unit with no owner sends nothing. (A spawn would stamp its owner's
    // sight, so its tile would be in sight; T-031.)
    let spawn = debug(&mut s, DebugOp::AddUnit { x: 10, y: 10 });
    step(&mut view, &s, SEAT0, &spawn);
    assert!(!view.entities.keys().any(|(t, _)| *t == TableKey::Units));

    // The fog change alone sends the unit row.
    let patch = see(&mut s, 0, 10, 10);
    step(&mut view, &s, SEAT0, &patch);
    assert!(view.entities.values().any(|row| *row == unit_row(10, 10)));

    // Sight lost again: the row is removed.
    let patch = unsee(&mut s, 0, 10, 10);
    step(&mut view, &s, SEAT0, &patch);
    assert!(!view.entities.keys().any(|(t, _)| *t == TableKey::Units));
}

#[test]
fn no_field_of_an_entity_outside_vision_appears_in_a_filtered_message() {
    let mut s = two_humans();
    let own_gold = 987_654_321_i64;
    let own = WizardId(wizard_of(&s, 0));
    let patches = [
        debug(
            &mut s,
            DebugOp::SetWizardGold {
                wizard: own.0,
                gold: own_gold,
            },
        ),
        run(&mut s, Command::Spawn { x: 10, y: 10 }),
        run(&mut s, Command::Spawn { x: 50, y: 30 }),
        see(&mut s, 0, 10, 10),
    ];

    let mut view = project(&s, SEAT1);
    let mut sent = Vec::new();
    for patch in &patches {
        let filtered = filter(&view, &s, SEAT1, patch);
        sent.extend(postcard::to_allocvec(&filtered).unwrap());
        apply(&mut view, &filtered);
    }
    let contains = |needle: &[u8]| sent.windows(needle.len()).any(|w| w == needle);
    assert!(!contains(&unit_row(50, 30)), "the far unit's row was sent");
    let gold = postcard::to_allocvec(&own_gold).unwrap();
    assert!(!contains(&gold), "seat 0's gold was sent to seat 1");
}

#[test]
fn filtered_patches_keep_invisible_rivals_current_when_revealing_effect_changes() {
    use mysteries_core::state::{Components, Enchantment, Item, TargetRef};
    use mysteries_core::tx::transact;
    use mysteries_std::ids::{EnchId, ItemId, UnitId};
    use mysteries_std::value::Value;

    const TYPE: &str = "core:unit/type";
    const TRUE_SIGHT_UNIT: &str = "t:watcher";
    const GHOST_UNIT: &str = "t:ghost";

    let mut s = two_humans();
    let rs = s.ruleset_mut();
    rs.unit_type_key = TYPE.into();
    rs.vision_radius = 2;
    rs.unit_abilities.insert(
        GHOST_UNIT.into(),
        vec!["core:ability/invisibility".into()],
    );
    rs.unit_abilities.insert(
        TRUE_SIGHT_UNIT.into(),
        vec!["core:ability/true-sight".into()],
    );

    let seat0_wiz = WizardId(wizard_of(&s, 0));
    let seat1_wiz = WizardId(wizard_of(&s, 1));
    let create =
        |s: &mut GameState, owner: WizardId, x: u16, y: u16, record: &str| -> (UnitId, Patch) {
            let mut c = Components::new();
            c.insert(TYPE.into(), Value::Text(record.into()));
            transact(s, |tx| {
                Ok(tx.create_unit(Unit {
                    x,
                    y,
                    c,
                    owner: Some(owner),
                    moves_left: 2,
                }))
            })
            .unwrap()
        };

    let mut view = project(&s, SEAT0);
    let p_see = see(&mut s, 0, 5, 5);
    step(&mut view, &s, SEAT0, &p_see);

    let (ghost, p_ghost) = create(&mut s, seat1_wiz, 5, 5, GHOST_UNIT);
    step(&mut view, &s, SEAT0, &p_ghost);
    let ghost_key = (TableKey::Units, postcard::to_allocvec(&ghost).unwrap());
    assert!(!view.entities.contains_key(&ghost_key));

    let (scout, p_scout) = create(&mut s, seat0_wiz, 4, 5, "t:plain");
    step(&mut view, &s, SEAT0, &p_scout);
    assert!(!view.entities.contains_key(&ghost_key));

    // 1) True Sight enchantment appears -> reveals rival; disappears -> hides rival.
    let (ench_id, p_add_ench): (EnchId, Patch) = transact(&mut s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target: TargetRef::Unit(scout),
            caster: seat0_wiz,
            record: "core:spell/true-sight".into(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap();
    step(&mut view, &s, SEAT0, &p_add_ench);
    assert!(view.entities.contains_key(&ghost_key));

    let (_, p_del_ench) = transact(&mut s, |tx| {
        assert!(tx.remove::<Enchantment>(&ench_id));
        Ok(())
    })
    .unwrap();
    step(&mut view, &s, SEAT0, &p_del_ench);
    assert!(!view.entities.contains_key(&ghost_key));

    // 2) Held True Sight item appears -> reveals rival; removed -> hides rival.
    let (item_id, p_add_item): (ItemId, Patch) = transact(&mut s, |tx| {
        Ok(tx.create_item(Item {
            powers: vec!["core:itemPower/true-sight".into()],
            holder: Some(scout),
            ..Default::default()
        }))
    })
    .unwrap();
    step(&mut view, &s, SEAT0, &p_add_item);
    assert!(view.entities.contains_key(&ghost_key));

    let (_, p_del_item) = transact(&mut s, |tx| {
        assert!(tx.remove::<Item>(&item_id));
        Ok(())
    })
    .unwrap();
    step(&mut view, &s, SEAT0, &p_del_item);
    assert!(!view.entities.contains_key(&ghost_key));

    // 3) True Sight unit moves into range (without fog change on (5,5)) -> reveals; moves out -> hides.
    let (watcher, p_watcher) = create(&mut s, seat0_wiz, 1, 5, TRUE_SIGHT_UNIT);
    step(&mut view, &s, SEAT0, &p_watcher);
    assert!(!view.entities.contains_key(&ghost_key));

    let (_, p_move_in) = transact(&mut s, |tx| {
        tx.update::<Unit, _>(&watcher, |u| u.x = 3);
        Ok(())
    })
    .unwrap();
    step(&mut view, &s, SEAT0, &p_move_in);
    assert!(view.entities.contains_key(&ghost_key));

    let (_, p_move_out) = transact(&mut s, |tx| {
        tx.update::<Unit, _>(&watcher, |u| u.x = 2);
        Ok(())
    })
    .unwrap();
    step(&mut view, &s, SEAT0, &p_move_out);
    assert!(!view.entities.contains_key(&ghost_key));
}

#[test]
fn tile_flags_ops_replicate_roads_and_clear_on_removal() {
    use mysteries_core::tx::transact;
    use mysteries_map::flag;
    use mysteries_session::filter::ViewOp;

    let mut s = two_humans();
    let tile = TileRef {
        plane: 0,
        x: 5,
        y: 5,
    };
    let idx = index(&s, 5, 5);
    see(&mut s, 0, 5, 5);
    let mut view = project(&s, SEAT0);
    assert!(!view.flags.contains_key(&idx));

    let road = u32::from(flag::ROAD);
    let (_, p_road) = transact(&mut s, |tx| {
        tx.set_tile(tile, LayerKey::Flags, road | (2 << flag::OWNER_SHIFT))
    })
    .unwrap();
    let vp_road = filter(&view, &s, SEAT0, &p_road);
    assert_eq!(
        vp_road.ops,
        vec![ViewOp::TileFlags {
            index: idx,
            value: Some(road),
        }],
        "only public tile flags should be replicated"
    );
    apply(&mut view, &vp_road);
    assert_eq!(view.flags.get(&idx).copied(), Some(road));

    let (_, p_clear) = transact(&mut s, |tx| tx.set_tile(tile, LayerKey::Flags, 0)).unwrap();
    let vp_clear = filter(&view, &s, SEAT0, &p_clear);
    assert_eq!(
        vp_clear.ops,
        vec![ViewOp::TileFlags {
            index: idx,
            value: None
        }]
    );
    apply(&mut view, &vp_clear);
    assert!(!view.flags.contains_key(&idx));
}
