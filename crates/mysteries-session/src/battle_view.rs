//! A seat's view of the battle it is in (T-045, design): the field, both sides' stacks and each
//! combatant's position, points and flags. A battle is visible to the seats of its two sides, and
//! to no one else, so the view is taken per seat. Read-only: it changes no state.

use alloc::string::String;
use alloc::vec::Vec;

use mysteries_combat::{Act, Cell, Field};
use mysteries_core::state::{Battle, GameState, TargetRef};
use mysteries_std::ids::{BattleId, SeatId};
use serde::Serialize;

/// One side of a battle: the seat whose wizard leads it, and its stacks in ID order. A side no
/// wizard leads (neutral or guardian) carries [`NEUTRAL_SEAT`] (`u32::MAX`), never a real seat.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "BattleView.d.ts")
)]
pub struct BattleSideView {
    pub seat: u32,
    pub units: Vec<u32>,
}

/// One combatant on the field (a stack that has not fallen).
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "BattleView.d.ts")
)]
pub struct CombatantView {
    pub unit: u32,
    /// The index of the side the stack fights for.
    pub side: u8,
    pub at: Cell,
    /// Half points left this phase.
    pub moves: u16,
    pub waiting: bool,
    pub done: bool,
    pub figures: u8,
    pub wounds: u8,
    pub hits: u8,
    pub melee: u8,
    pub defence: u8,
    pub struck: bool,
    /// Shots left for a ranged attack; 0 when the unit has none or none left.
    pub ammo: u8,
    /// Active enchantment record IDs on this combatant.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub enchantments: Option<Vec<String>>,
}

/// A battle as one seat sees it. `active` is the side whose turn it is; `turn` counts combat turns.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "BattleView.d.ts")
)]
pub struct BattleView {
    pub battle: u32,
    /// The overland tile the battle is fought on.
    pub plane: u8,
    pub x: u16,
    pub y: u16,
    pub field: Field,
    pub sides: [BattleSideView; 2],
    pub active: u8,
    pub turn: u16,
    pub combatants: Vec<CombatantView>,
}

/// What a seat may send now: the battle it leads a side of, the battle acts the core
/// accepts from it there, and the units it may move overland.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "LegalActs.d.ts")
)]
pub struct LegalActs {
    pub seat: u32,
    /// The battle the seat leads a side of, if any.
    pub battle: Option<u32>,
    /// The battle acts accepted from the seat now; empty when it is not the side to act.
    pub acts: Vec<Act>,
    /// The seat's units that may move overland now, in ID order.
    pub movable: Vec<u32>,
}

/// The battle `seat` is in, if it is in one: the first by ID whose side it leads.
pub fn battle_view(s: &GameState, seat: SeatId) -> Option<BattleView> {
    seat_battle(s, seat).and_then(|id| s.battles.get(&id).map(|b| view_of(s, id.0, b)))
}

/// The view of battle `id` as `seat` sees it, when `seat` leads a side of that battle. Unlike
/// [`battle_view`] it never answers with another battle the seat is also in (): a seat
/// waiting in one battle must still be able to act in the next.
pub fn battle_view_of(s: &GameState, seat: SeatId, id: BattleId) -> Option<BattleView> {
    let b = s.battles.get(&id)?;
    b.sides
        .iter()
        .any(|side| side.wizard.and_then(|w| side_seat(s, w)) == Some(seat))
        .then(|| view_of(s, id.0, b))
}

/// The first battle by ID whose side `seat` leads, if any.
pub fn seat_battle(s: &GameState, seat: SeatId) -> Option<BattleId> {
    s.battles
        .iter()
        .find(|(_, b)| {
            b.sides
                .iter()
                .any(|side| side.wizard.and_then(|w| side_seat(s, w)) == Some(seat))
        })
        .map(|(id, _)| *id)
}

/// The seat's legal acts and movable units. Read-only: every answer is the core's own.
pub fn legal_acts(s: &GameState, seat: SeatId) -> LegalActs {
    let battle = seat_battle(s, seat);
    LegalActs {
        seat: seat.0,
        battle: battle.map(|id| id.0),
        acts: battle.map_or_else(Vec::new, |id| {
            mysteries_core::battle::legal_acts(s, seat, id)
        }),
        movable: mysteries_core::units::movable(s, seat)
            .into_iter()
            .map(|u| u.0)
            .collect(),
    }
}

fn side_seat(s: &GameState, wizard: mysteries_std::ids::WizardId) -> Option<SeatId> {
    s.wizards.get(&wizard).map(|w| w.seat)
}

/// The reserved seat number of a side no wizard leads (): a neutral or guardian side. It
/// can never name a real seat (seats run 0..=13), so a player never sees a guardian side reported
/// as seat 0's.
pub const NEUTRAL_SEAT: u32 = u32::MAX;

fn view_of(s: &GameState, battle: u32, b: &Battle) -> BattleView {
    let side = |i: usize| BattleSideView {
        seat: b.sides[i]
            .wizard
            .and_then(|w| side_seat(s, w))
            .map_or(NEUTRAL_SEAT, |seat| seat.0),
        units: b.sides[i].units.iter().map(|u| u.0).collect(),
    };
    let combatants = b
        .combatants
        .iter()
        .map(|(unit, c)| {
            let side = b
                .sides
                .iter()
                .position(|side| side.units.contains(unit))
                .map_or(0, |i| i as u8);
            let numbers = mysteries_rules_core::unit_numbers::unit_numbers(s, *unit);
            let clamp_u8 =
                |val: i64| u8::try_from(val.clamp(0, i64::from(u8::MAX))).unwrap_or(u8::MAX);
            let enchantments: Vec<String> = s
                .enchantments
                .iter()
                .filter(|(_, e)| e.target == TargetRef::Unit(*unit))
                .map(|(_, e)| e.record.clone())
                .collect();
            let enchantments = (!enchantments.is_empty()).then_some(enchantments);
            CombatantView {
                unit: unit.0,
                side,
                at: c.at,
                moves: c.moves,
                waiting: c.waiting,
                done: c.done,
                figures: c.figures,
                wounds: c.wounds,
                hits: numbers
                    .as_ref()
                    .map_or(c.hits, |n| clamp_u8(i64::from(n.hits))),
                melee: numbers.as_ref().map_or(c.melee, |n| clamp_u8(n.melee)),
                defence: numbers.as_ref().map_or(c.defence, |n| clamp_u8(n.defence)),
                struck: c.struck,
                ammo: c.ammo,
                enchantments,
            }
        })
        .collect();
    BattleView {
        battle,
        plane: b.site.plane,
        x: b.site.x,
        y: b.site.y,
        field: b.field.clone(),
        sides: [side(0), side(1)],
        active: b.active,
        turn: b.turn,
        combatants,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_battle_no_view() {
        let s = GameState::new(1, 4, 4);
        assert_eq!(battle_view(&s, SeatId(0)), None);
    }

    #[test]
    fn no_battle_no_legal_acts() {
        let s = GameState::new(1, 4, 4);
        let answer = legal_acts(&s, SeatId(0));
        assert_eq!(answer.battle, None);
        assert!(answer.acts.is_empty());
        assert!(answer.movable.is_empty());
    }

    #[test]
    fn combatant_view_exposes_ammo() {
        use alloc::collections::BTreeMap;
        use mysteries_combat::{Combatant, Field};
        use mysteries_core::state::{Battle, BattleKind, BattleSide, SeatController};
        use mysteries_core::Command;
        use mysteries_map::TileRef;
        use mysteries_std::ids::UnitId;

        let mut s = GameState::new(1, 4, 4);
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wiz = *s.wizards.iter().next().unwrap().0;
        let mut combatants = BTreeMap::new();
        combatants.insert(
            UnitId(10),
            Combatant {
                at: Cell { x: 1, y: 1 },
                moves: 4,
                waiting: false,
                done: false,
                figures: 1,
                wounds: 0,
                hits: 8,
                melee: 5,
                defence: 4,
                struck: false,
                ammo: 3,
                to_hit: 0,
                to_block: 0,
            },
        );
        s.battles.insert(
            BattleId(7),
            Battle {
                site: TileRef {
                    x: 0,
                    y: 0,
                    plane: 1,
                },
                kind: BattleKind::Field,
                turn: 1,
                active: 0,
                sides: [
                    BattleSide {
                        wizard: Some(wiz),
                        units: alloc::vec![UnitId(10)],
                        cast_turn: 0,
                    },
                    BattleSide {
                        wizard: None,
                        units: alloc::vec![],
                        cast_turn: 0,
                    },
                ],
                field: Field::uniform(4, 4, 0),
                combatants,
            },
        );
        let view = battle_view(&s, SeatId(0)).expect("battle view");
        assert_eq!(view.plane, 1);
        assert_eq!(view.combatants.len(), 1);
        assert_eq!(view.combatants[0].ammo, 3);
    }

    #[test]
    fn combatant_view_includes_equipped_item_bonuses() {
        use alloc::collections::BTreeMap;
        use alloc::string::String;
        use mysteries_combat::{Combatant, Field};
        use mysteries_core::state::{Battle, BattleKind, BattleSide, Item, SeatController, Unit};
        use mysteries_core::Command;
        use mysteries_map::TileRef;
        use mysteries_std::ids::{ItemId, UnitId};

        let mut s = GameState::new(1, 4, 4);
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wiz = *s.wizards.iter().next().unwrap().0;

        s.units.insert(
            UnitId(10),
            Unit {
                owner: Some(wiz),
                x: 0,
                y: 0,
                moves_left: 4,
                c: BTreeMap::new(),
            },
        );
        s.ruleset_mut().item_stats.insert(
            String::from("core:itemPower/flaming"),
            alloc::vec![(String::from("unitMelee"), 3)],
        );
        s.items.insert(
            ItemId(1),
            Item {
                owner: Some(wiz),
                holder: Some(UnitId(10)),
                record: String::from("core:itemType/sword"),
                powers: alloc::vec![String::from("core:itemPower/flaming")],
                value: 100,
                paid: 100,
                icon: 0,
                name: Some(String::from("FlamingSword")),
                spell: None,
                charges: 0,
                pregenerated: false,
                bonuses: BTreeMap::new(),
            },
        );

        let mut combatants = BTreeMap::new();
        combatants.insert(
            UnitId(10),
            Combatant {
                at: Cell { x: 1, y: 1 },
                moves: 4,
                waiting: false,
                done: false,
                figures: 1,
                wounds: 0,
                hits: 8,
                melee: 6,
                defence: 4,
                struck: false,
                ammo: 0,
                to_hit: 0,
                to_block: 0,
            },
        );
        s.battles.insert(
            BattleId(7),
            Battle {
                site: TileRef {
                    x: 0,
                    y: 0,
                    plane: 0,
                },
                kind: BattleKind::Field,
                turn: 1,
                active: 0,
                sides: [
                    BattleSide {
                        wizard: Some(wiz),
                        units: alloc::vec![UnitId(10)],
                        cast_turn: 0,
                    },
                    BattleSide {
                        wizard: None,
                        units: alloc::vec![],
                        cast_turn: 0,
                    },
                ],
                field: Field::uniform(4, 4, 0),
                combatants,
            },
        );

        let view = battle_view(&s, SeatId(0)).expect("battle view");
        assert_eq!(view.combatants.len(), 1);
        assert_eq!(view.combatants[0].melee, 9);
        assert_eq!(view.combatants[0].defence, 4);
        assert!(view.combatants[0].enchantments.is_none());
    }

    #[test]
    fn battle_view_surfaces_combatant_enchantments() {
        use alloc::collections::BTreeMap;
        use mysteries_combat::{Combatant, Field};
        use mysteries_core::state::{Battle, BattleKind, BattleSide, Enchantment, SeatController};
        use mysteries_core::Command;
        use mysteries_map::TileRef;
        use mysteries_std::ids::{EnchId, UnitId};

        let mut s = GameState::new(1, 4, 4);
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wiz = *s.wizards.iter().next().unwrap().0;

        let mut combatants = BTreeMap::new();
        combatants.insert(
            UnitId(10),
            Combatant {
                at: Cell { x: 1, y: 1 },
                moves: 12,
                waiting: false,
                done: false,
                figures: 1,
                wounds: 0,
                hits: 5,
                melee: 3,
                defence: 2,
                struck: false,
                ammo: 0,
                to_hit: 0,
                to_block: 0,
            },
        );
        s.battles.insert(
            BattleId(7),
            Battle {
                site: TileRef {
                    x: 0,
                    y: 0,
                    plane: 0,
                },
                kind: BattleKind::Field,
                turn: 1,
                active: 0,
                sides: [
                    BattleSide {
                        wizard: Some(wiz),
                        units: alloc::vec![UnitId(10)],
                        cast_turn: 0,
                    },
                    BattleSide {
                        wizard: None,
                        units: alloc::vec![],
                        cast_turn: 0,
                    },
                ],
                field: Field::uniform(4, 4, 0),
                combatants,
            },
        );
        s.enchantments.insert(
            EnchId(1),
            Enchantment {
                record: String::from("core:spell/haste"),
                caster: wiz,
                target: TargetRef::Unit(UnitId(10)),
                upkeep: 0,
                cost: 50,
            },
        );
        let view = battle_view(&s, SeatId(0)).expect("battle view");
        assert_eq!(view.combatants.len(), 1);
        assert_eq!(
            view.combatants[0].enchantments,
            Some(alloc::vec![String::from("core:spell/haste")])
        );
    }

    #[test]
    fn battle_view_reports_switched_side_in_combatant_view() {
        use alloc::collections::BTreeMap;
        use mysteries_combat::{Combatant, Field};
        use mysteries_core::state::{Battle, BattleKind, BattleSide, SeatController};
        use mysteries_core::Command;
        use mysteries_map::TileRef;
        use mysteries_std::ids::UnitId;

        let mut s = GameState::new(1, 4, 4);
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wiz = *s.wizards.iter().next().unwrap().0;
        let mk = |x: u8, y: u8| Combatant {
            at: Cell { x, y },
            moves: 4,
            waiting: false,
            done: false,
            figures: 1,
            wounds: 0,
            hits: 5,
            melee: 3,
            defence: 2,
            struck: false,
            ammo: 0,
            to_hit: 0,
            to_block: 0,
        };
        let mut combatants = BTreeMap::new();
        combatants.insert(UnitId(10), mk(1, 1));
        combatants.insert(UnitId(20), mk(2, 2));
        s.battles.insert(
            BattleId(7),
            Battle {
                site: TileRef {
                    x: 0,
                    y: 0,
                    plane: 0,
                },
                kind: BattleKind::Field,
                turn: 1,
                active: 1,
                sides: [
                    BattleSide {
                        wizard: None,
                        units: alloc::vec![],
                        cast_turn: 0,
                    },
                    BattleSide {
                        wizard: Some(wiz),
                        units: alloc::vec![UnitId(10), UnitId(20)],
                        cast_turn: 0,
                    },
                ],
                field: Field::uniform(4, 4, 0),
                combatants,
            },
        );
        let view = battle_view(&s, SeatId(0)).expect("battle view");
        let unit20 = view
            .combatants
            .iter()
            .find(|c| c.unit == 20)
            .expect("unit 20");
        assert_eq!(unit20.side, 1);
    }
}
