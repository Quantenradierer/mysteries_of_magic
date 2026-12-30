//! Tactical battle rules (architecture §10; T-036). The field, deployment, battle moves and the
//! combat turn order, as pure functions over the battle's own data.
#![cfg_attr(all(not(test), not(feature = "ts")), no_std)]

extern crate alloc;

use alloc::vec::Vec;

use mysteries_map::path::CostTable;
use serde::{Deserialize, Serialize};

/// Rows each side deploys into.
pub const SLOT_ROWS: u8 = 3;
/// Slots in each deployment row, centred on the field.
pub const SLOTS_PER_ROW: u8 = 4;

/// One battlefield cell.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Cell {
    pub x: u8,
    pub y: u8,
}

/// The battlefield: `width × height` cells, row-major, one terrain code per cell (CMB-20), and a
/// wall flag per cell (CMB-12, T-088). A wall cell is part of a city's walls: a defender on it
/// gets the wall bonus until a breach clears the flag.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Field {
    pub width: u8,
    pub height: u8,
    pub terrain: Vec<u8>,
    /// One flag per cell, `1` where a wall stands (`0` elsewhere). Same length as `terrain`.
    #[serde(default)]
    pub walls: Vec<u8>,
    /// One flag per cell, `1` where a city gate stands (CMB-12, T-816a). A gate is a wall section
    /// the defenders may pass through while it stands; attackers stay blocked until a breach clears
    /// the wall. Same length as `terrain`.
    #[serde(default)]
    pub gates: Vec<u8>,
}

impl Field {
    /// A field where every cell has the same terrain code.
    pub fn uniform(width: u8, height: u8, terrain: u8) -> Self {
        let cells = usize::from(width) * usize::from(height);
        Self {
            width,
            height,
            terrain: alloc::vec![terrain; cells],
            walls: alloc::vec![0; cells],
            gates: alloc::vec![0; cells],
        }
    }

    /// The index of `cell` in the row-major layers, or `None` off the field.
    fn index(&self, cell: Cell) -> Option<usize> {
        self.contains(cell)
            .then(|| usize::from(cell.y) * usize::from(self.width) + usize::from(cell.x))
    }

    /// Whether a wall stands on `cell`. Off the field there is none.
    pub fn wall_at(&self, cell: Cell) -> bool {
        self.index(cell)
            .and_then(|i| self.walls.get(i))
            .is_some_and(|w| *w != 0)
    }

    /// Raises or clears the wall on `cell`. Returns `false`, and changes nothing, off the field.
    pub fn set_wall(&mut self, cell: Cell, wall: bool) -> bool {
        let Some(i) = self.index(cell) else {
            return false;
        };
        if let Some(w) = self.walls.get_mut(i) {
            *w = u8::from(wall);
        }
        true
    }

    /// Whether a city gate stands on `cell` (CMB-12, T-816a). Off the field there is none.
    pub fn gate_at(&self, cell: Cell) -> bool {
        self.index(cell)
            .and_then(|i| self.gates.get(i))
            .is_some_and(|g| *g != 0)
    }

    /// Raises or clears the gate on `cell`. Returns `false`, and changes nothing, off the field.
    pub fn set_gate(&mut self, cell: Cell, gate: bool) -> bool {
        let Some(i) = self.index(cell) else {
            return false;
        };
        if let Some(g) = self.gates.get_mut(i) {
            *g = u8::from(gate);
        }
        true
    }

    pub fn contains(&self, cell: Cell) -> bool {
        cell.x < self.width && cell.y < self.height
    }

    /// The terrain code of `cell`, or `None` off the field.
    pub fn terrain_at(&self, cell: Cell) -> Option<u8> {
        if !self.contains(cell) {
            return None;
        }
        let index = usize::from(cell.y) * usize::from(self.width) + usize::from(cell.x);
        self.terrain.get(index).copied()
    }
}

/// One combatant: a unit on the field, with its points and turn flags for the current phase.
/// `moves` is in half points; `waiting` holds the unit until it sends `Done`.
///
/// A unit is a stack of figures (CMB-07, design). `figures` are the living ones, each with `hits`
/// hit points; `wounds` is the damage on the front figure. Each figure makes `melee` attack points
/// and `defence` defence points per strike. `struck` is set once the unit has fought this phase.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Combatant {
    pub at: Cell,
    pub moves: u16,
    pub waiting: bool,
    pub done: bool,
    pub figures: u8,
    pub wounds: u8,
    pub hits: u8,
    pub melee: u8,
    pub defence: u8,
    pub struck: bool,
    /// Shots left for a ranged attack (CMB-09, T-089); 0 for a unit with none or none left.
    pub ammo: u8,
    /// The unit record's to-hit bonus in percent per attack point (T-089d). Zero: none.
    #[serde(default)]
    pub to_hit: u8,
    /// The unit record's to-block bonus in percent per defence point (T-089d). Zero: none.
    #[serde(default)]
    pub to_block: u8,
}

/// A command a side sends for one of its units.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[serde(tag = "k")]
pub enum Act {
    /// Walks the unit along `path`, which starts on its cell. The whole path must fit its points.
    Move { unit: u32, path: Vec<Cell> },
    /// Holds the unit; it still has to send `Done` before its side's phase ends.
    Wait { unit: u32 },
    /// The unit takes no more actions this phase.
    Done { unit: u32 },
    /// The unit fights the adjacent enemy `target` once this phase (CMB-07, CMB-08, design).
    Melee { unit: u32, target: u32 },
    /// The unit attacks the wall on the adjacent cell `target` (CMB-12, T-088). Once it has
    /// struck, the unit may not strike again this phase. The breach roll is the rule's.
    Breach { unit: u32, target: Cell },
    /// The unit shoots the enemy `target` at any range on the field (CMB-09, T-089). It spends one
    /// shot of its ammunition and may not strike again this phase. The hit roll is the rule's.
    Ranged { unit: u32, target: u32 },
    /// The unit's whole side flees the battle (CMB-04, T-092b). Every unit of the side rolls its
    /// own survival; the other side wins. `unit` names an unfinished unit of the acting side.
    Flee { unit: u32 },
    /// Toggles the combat AI's control of `side` (0 defender, 1 attacker; CMB-02, CMB-29, T-094a).
    /// The seat that leads the side sends it, whoever acts now. It names no unit.
    Auto { side: u8 },
    /// The defender gives up the tactical fight for quick combat: the battle resolves at once by
    /// the strategic formula (CMB-30; defender-choice policy, T-093a). It names the defending side
    /// and is accepted only before any unit has acted.
    Quick { side: u8 },
    /// The unit uses Creature Summoning to summon a creature into battle instead of attacking
    /// (UNT-01, CMB-06).
    Summon { unit: u32 },
}

impl Act {
    /// The unit the act is for; `None` for a side-wide toggle (`Auto`, `Quick`).
    pub fn unit(&self) -> Option<u32> {
        match self {
            Act::Move { unit, .. }
            | Act::Wait { unit }
            | Act::Done { unit }
            | Act::Melee { unit, .. }
            | Act::Breach { unit, .. }
            | Act::Ranged { unit, .. }
            | Act::Summon { unit }
            | Act::Flee { unit } => Some(*unit),
            Act::Auto { .. } | Act::Quick { .. } => None,
        }
    }
}

/// The distance between two cells in cells: the larger of the x and y differences (CMB-23).
pub fn distance(a: Cell, b: Cell) -> u8 {
    a.x.abs_diff(b.x).max(a.y.abs_diff(b.y))
}

/// Why a battle move is refused. The index is the step's destination.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ActError {
    OutOfBounds,
    PathTooShort,
    /// The step is not to a neighbour, or stays on its cell.
    Broken(u32),
    /// The step enters terrain the walking profile cannot enter.
    Closed(u32),
    /// The step enters a cell another combatant holds.
    Occupied(u32),
    /// The path costs more than the combatant's points.
    NoPoints,
}

/// Deployment slots for `side` (0 is the defender at the top, 1 the attacker at the bottom),
/// front row first, each row centred on the field.
pub fn slots(field: &Field, side: u8) -> Vec<Cell> {
    let left = (field.width / 2).saturating_sub(SLOTS_PER_ROW / 2);
    let mut out = Vec::new();
    for row in 0..SLOT_ROWS {
        let y = if side == 0 {
            Some(row)
        } else {
            field.height.checked_sub(1 + row)
        };
        let Some(y) = y else { continue };
        for col in 0..SLOTS_PER_ROW {
            let x = left.saturating_add(col);
            let cell = Cell { x, y };
            if field.contains(cell) {
                out.push(cell);
            }
        }
    }
    out
}

/// The first `count` slots for `side`, or `None` if the field has fewer.
pub fn deploy(field: &Field, side: u8, count: usize) -> Option<Vec<Cell>> {
    let all = slots(field, side);
    (count <= all.len()).then(|| all[..count].to_vec())
}

/// One unit to place: whether it has a ranged attack and its melee points (CMB-21).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Deployee {
    pub ranged: bool,
    pub melee: u8,
}

/// Column offsets from the field's centre column, in the order standard fills a row.
const COLUMN_OFFSETS: [i16; 4] = [1, 0, 2, -1];

/// The twelve grid slots of `side` in fill order: the row nearest the enemy first, then
/// the two rows behind. The defender's rows sit above the centre line and the attacker's below
/// it, three cells out, as standard's deployment grid (CMB-21, "defenders in the centre").
/// Slots off the field are left out.
pub fn grid(field: &Field, side: u8) -> Vec<Cell> {
    let cx = i16::from(field.width / 2);
    let cy = i16::from(field.height / 2);
    let mut out = Vec::new();
    for row in 0..i16::from(SLOT_ROWS) {
        let y = if side == 0 {
            cy - 3 - row
        } else {
            cy + 3 + row
        };
        for dx in COLUMN_OFFSETS {
            let (Ok(x), Ok(y)) = (u8::try_from(cx + dx), u8::try_from(y)) else {
                continue;
            };
            let cell = Cell { x, y };
            if field.contains(cell) {
                out.push(cell);
            }
        }
    }
    out
}

/// Places `units` (listed in unit ID order) on `side`'s grid (CMB-21, design). Melee units
/// fill the front first. With more than five ranged units, the ranged units with the best melee
/// move forward, one at a time, until the front holds four units or only four ranged units stay
/// behind; the first unit wins a tie. The rest fill the grid in order. A defender skips wall
/// cells. Returns the cell of each unit, in input order, or `None` if the slots run out.
pub fn arrange(field: &Field, side: u8, units: &[Deployee]) -> Option<Vec<Cell>> {
    let mut front: Vec<usize> = (0..units.len()).filter(|&i| !units[i].ranged).collect();
    let mut ranged: Vec<usize> = (0..units.len()).filter(|&i| units[i].ranged).collect();
    if ranged.len() > 5 {
        let moves = (ranged.len() - 4).min(4usize.saturating_sub(front.len()));
        for _ in 0..moves {
            let mut best = 0;
            for (k, &i) in ranged.iter().enumerate() {
                if units[i].melee > units[ranged[best]].melee {
                    best = k;
                }
            }
            front.push(ranged.remove(best));
        }
    }
    // All grid cells are available for placement. The `walk` function handles movement
    // blocking (walls block attackers, gates allow defenders). Defenders placed on wall
    // cells receive the wall defence bonus (CMB-12, T-816a).
    let mut free = grid(field, side).into_iter();
    let mut out = alloc::vec![Cell { x: 0, y: 0 }; units.len()];
    for i in front.into_iter().chain(ranged) {
        out[i] = free.next()?;
    }
    Some(out)
}

/// Checks a battle move and returns the half points it costs. `path[0]` is
/// the combatant's cell and is not checked; each later cell must be a neighbour on the field,
/// enterable for `profile`, and not held by one of `others`. Under Core
/// (`core rule`, `standard rules`, T-950), a combatant with any movement point
/// left (`points > spent` before the final cell) may always enter that final cell, dropping
/// remaining points to 0; only intermediate cells whose cumulative cost hits or exceeds `points`
/// leave no points to step further.
/// An intact wall cell is closed to an attacker (side 1) on foot until a breach clears it; a
/// defender (side 0) may stand on its own walls (CMB-12, T-809b). A gate is a wall section the
/// defenders may pass through while it stands; attackers stay blocked until a breach clears the
/// wall (CMB-12, T-816a).
pub fn walk(
    field: &Field,
    side: u8,
    costs: &CostTable,
    profile: &str,
    path: &[Cell],
    others: &[Cell],
    points: u16,
) -> Result<u16, ActError> {
    if path.len() < 2 {
        return Err(ActError::PathTooShort);
    }
    let steps = path.len() - 1;
    let mut spent: u16 = 0;
    for (index, pair) in path.windows(2).enumerate() {
        let (from, to) = (pair[0], pair[1]);
        let step = u32::try_from(index + 1).unwrap_or(u32::MAX);
        if !field.contains(to) {
            return Err(ActError::OutOfBounds);
        }
        let adjacent = from.x.abs_diff(to.x) <= 1 && from.y.abs_diff(to.y) <= 1;
        if !adjacent || from == to {
            return Err(ActError::Broken(step));
        }
        let terrain = field.terrain_at(to).ok_or(ActError::OutOfBounds)?;
        let cost = costs.cost(profile, terrain);
        let wall = field.wall_at(to);
        // Flying, teleporting and non-corporeal units cross intact walls and obstacles (CMB-12,
        // T-816a). Walking units are blocked by walls unless they are defenders or the wall is a
        // gate the defenders may pass through.
        let bypasses_walls = matches!(
            profile,
            "flying" | "teleporting" | "non-corporeal" | "merging"
        );
        let blocked = if wall && !bypasses_walls {
            // Defenders (side 0) may stand on and cross their own walls; attackers stay blocked
            // until a breach clears the wall (CMB-12, T-809b). A gate is a wall section.
            side != 0
        } else {
            false
        };
        if cost == mysteries_map::path::IMPASSABLE || blocked {
            return Err(ActError::Closed(step));
        }
        if others.contains(&to) {
            return Err(ActError::Occupied(step));
        }
        if spent >= points {
            return Err(ActError::NoPoints);
        }
        let step_cost = u16::from(cost);
        if index + 1 == steps {
            spent = spent.saturating_add(step_cost).min(points);
        } else {
            spent = spent.saturating_add(step_cost);
            if spent >= points {
                return Err(ActError::NoPoints);
            }
        }
    }
    Ok(spent)
}

/// Whether two cells touch, diagonals included. A cell does not touch itself.
pub fn adjacent(a: Cell, b: Cell) -> bool {
    a != b && a.x.abs_diff(b.x) <= 1 && a.y.abs_diff(b.y) <= 1
}

/// Whether a unit on `from` may attack the wall on `wall`: the wall is on the field, touches
/// `from`, and still stands (CMB-12, T-088).
pub fn can_breach(field: &Field, from: Cell, wall: Cell) -> bool {
    adjacent(from, wall) && field.wall_at(wall)
}

/// Whether a resistance roll fails (CMB-25): `roll` is `1d10` (1..=10) and `resistance` is the
/// target's resistance plus its modifiers. The roll fails when it exceeds the resistance, so a
/// resistance of 10 or more never fails.
pub fn resist_fails(roll: u32, resistance: i64) -> bool {
    i64::from(roll) > resistance
}

/// Whether a roll of `1d10` (`roll` in 1..=10) succeeds against `chance` percent (CMB-22). The
/// chance counts whole tenths: each tenth of it is one face that succeeds, the top faces first, so
/// 30 is 10, 9 and 8. A chance under 10 counts as 10 (the floor), and 10 always succeeds.
pub fn succeeds(roll: u32, chance: u32) -> bool {
    let faces = (chance / 10).clamp(1, 10);
    roll + faces >= 11
}

/// The outcome of one figure's strike: its attack points against the front figure's defence points.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Figure {
    /// Attack points rolled.
    pub attacks: u32,
    /// Attack points that hit.
    pub hits: u32,
    /// Defence points rolled.
    pub defences: u32,
    /// Defence points that blocked.
    pub blocks: u32,
}

impl Figure {
    /// The damage that gets through: hits not blocked.
    pub fn damage(&self) -> u32 {
        self.hits.saturating_sub(self.blocks)
    }
}

/// Rolls one figure's strike (CMB-07): `attacks` to-hit rolls at `to_hit` percent, then `defence`
/// to-block rolls at `to_block` percent. `die` gives one `1d10` roll per call.
pub fn figure_strike(
    attacks: u8,
    defence: u8,
    to_hit: u32,
    to_block: u32,
    mut die: impl FnMut() -> u32,
) -> Figure {
    let mut out = Figure::default();
    for _ in 0..attacks {
        out.attacks += 1;
        if succeeds(die(), to_hit) {
            out.hits += 1;
        }
    }
    for _ in 0..defence {
        out.defences += 1;
        if succeeds(die(), to_block) {
            out.blocks += 1;
        }
    }
    out
}

/// Applies `damage` to a stack: wounds go to the front figure, and each figure whose hit points are
/// used up dies, the overflow going to the next (CMB-07). A stack with no figures left has no
/// wounds.
pub fn wound(figures: &mut u8, wounds: &mut u8, hits: u8, damage: u32) {
    let per_figure = u32::from(hits.max(1));
    let mut alive = u32::from(*figures);
    let mut total = u32::from(*wounds).saturating_add(damage);
    while alive > 0 && total >= per_figure {
        alive -= 1;
        total -= per_figure;
    }
    if alive == 0 {
        total = 0;
    }
    *figures = u8::try_from(alive).unwrap_or(u8::MAX);
    *wounds = u8::try_from(total).unwrap_or(u8::MAX);
}

/// The side that acts after `active` ends its phase, and the combat turn it is in. The turn
/// counter rises when the defender (side 0) acts again (CMB-28).
pub fn next_side(active: u8, turn: u16) -> (u8, u16) {
    if active == 0 {
        (1, turn)
    } else {
        (0, turn.saturating_add(1))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use mysteries_map::path::IMPASSABLE;

    const PLAIN: u8 = 0;
    const CLOSED: u8 = 1;

    fn field() -> Field {
        Field::uniform(21, 22, PLAIN)
    }

    fn costs() -> CostTable {
        let mut costs = CostTable::default();
        costs.set("walking", PLAIN, 2);
        costs.set("flying", PLAIN, 2);
        costs.set("teleporting", PLAIN, 2);
        costs.set("non-corporeal", PLAIN, 2);
        costs
    }

    fn c(x: u8, y: u8) -> Cell {
        Cell { x, y }
    }

    #[test]
    fn walls_are_set_per_cell_and_start_down() {
        let mut f = field();
        assert!(!f.wall_at(c(3, 4)));
        assert!(f.set_wall(c(3, 4), true));
        assert!(f.wall_at(c(3, 4)));
        assert!(!f.wall_at(c(4, 4)));
        assert!(f.set_wall(c(3, 4), false));
        assert!(!f.wall_at(c(3, 4)));
        assert!(!f.set_wall(c(21, 0), true), "off the field is refused");
        assert!(!f.wall_at(c(21, 0)));
    }

    #[test]
    fn gates_are_set_per_cell_and_start_down() {
        let mut f = field();
        assert!(!f.gate_at(c(3, 4)));
        assert!(f.set_gate(c(3, 4), true));
        assert!(f.gate_at(c(3, 4)));
        assert!(!f.gate_at(c(4, 4)));
        assert!(f.set_gate(c(3, 4), false));
        assert!(!f.gate_at(c(3, 4)));
        assert!(!f.set_gate(c(21, 0), true), "off the field is refused");
        assert!(!f.gate_at(c(21, 0)));
    }

    #[test]
    fn a_gate_is_a_wall_section_defenders_may_pass_and_attackers_may_not() {
        let mut f = field();
        f.set_wall(c(6, 5), true);
        f.set_gate(c(6, 5), true);
        let path = [c(5, 5), c(6, 5)];
        assert_eq!(
            walk(&f, 0, &costs(), "walking", &path, &[], 4),
            Ok(2),
            "a defender may pass through an intact gate"
        );
        assert_eq!(
            walk(&f, 1, &costs(), "walking", &path, &[], 4),
            Err(ActError::Closed(1)),
            "an attacker stays blocked until the wall is breached"
        );
    }

    #[test]
    fn flying_teleporting_and_non_corporeal_units_cross_intact_walls() {
        let mut f = field();
        f.set_wall(c(6, 5), true);
        let path = [c(5, 5), c(6, 5)];
        for profile in ["flying", "teleporting", "non-corporeal"] {
            assert_eq!(
                walk(&f, 1, &costs(), profile, &path, &[], 4),
                Ok(2),
                "a {profile} attacker crosses an intact wall"
            );
            assert_eq!(
                walk(&f, 0, &costs(), profile, &path, &[], 4),
                Ok(2),
                "a {profile} defender crosses an intact wall"
            );
        }
        assert_eq!(
            walk(&f, 1, &costs(), "walking", &path, &[], 4),
            Err(ActError::Closed(1)),
            "a walking attacker is still blocked"
        );
    }

    #[test]
    fn a_breach_needs_an_adjacent_standing_wall() {
        let mut f = field();
        f.set_wall(c(5, 5), true);
        assert!(
            can_breach(&f, c(5, 6), c(5, 5)),
            "a diagonal or side neighbour"
        );
        assert!(can_breach(&f, c(4, 6), c(5, 5)));
        assert!(!can_breach(&f, c(5, 7), c(5, 5)), "two cells away");
        assert!(!can_breach(&f, c(5, 5), c(5, 5)), "not its own cell");
        assert!(!can_breach(&f, c(5, 6), c(5, 4)), "no wall there");
    }

    #[test]
    fn the_field_is_as_wide_and_high_as_it_was_made_with_one_terrain() {
        let f = Field::uniform(21, 22, PLAIN);
        assert_eq!(f.terrain.len(), 21 * 22);
        assert_eq!(f.terrain_at(c(20, 21)), Some(PLAIN));
        assert_eq!(f.terrain_at(c(21, 0)), None);
        assert_eq!(f.terrain_at(c(0, 22)), None);
    }

    #[test]
    fn defenders_deploy_at_the_top_and_attackers_at_the_bottom_front_row_first() {
        let f = field();
        let top = slots(&f, 0);
        assert_eq!(top.len(), 12);
        assert_eq!(top[0], c(8, 0));
        assert_eq!(top[3], c(11, 0));
        assert_eq!(top[4], c(8, 1), "the second row follows the first");
        let bottom = slots(&f, 1);
        assert_eq!(bottom[0], c(8, 21));
        assert_eq!(bottom[4], c(8, 20));
    }

    #[test]
    fn deploy_gives_the_first_slots_and_refuses_more_than_the_slots() {
        let f = field();
        assert_eq!(deploy(&f, 0, 2), Some(vec![c(8, 0), c(9, 0)]));
        assert_eq!(deploy(&f, 0, 13), None);
    }

    #[test]
    fn a_walk_costs_the_sum_of_its_steps() {
        let f = field();
        let path = [c(5, 5), c(6, 5), c(7, 6)];
        assert_eq!(walk(&f, 1, &costs(), "walking", &path, &[], 4), Ok(4));
    }

    #[test]
    fn a_diagonal_step_is_one_step() {
        let f = field();
        assert_eq!(
            walk(&f, 1, &costs(), "walking", &[c(5, 5), c(6, 6)], &[], 2),
            Ok(2)
        );
    }

    #[test]
    fn a_path_needs_two_cells() {
        let f = field();
        assert_eq!(
            walk(&f, 1, &costs(), "walking", &[c(5, 5)], &[], 4),
            Err(ActError::PathTooShort)
        );
    }

    #[test]
    fn a_jump_or_a_stay_is_not_a_step() {
        let f = field();
        assert_eq!(
            walk(&f, 1, &costs(), "walking", &[c(5, 5), c(7, 5)], &[], 4),
            Err(ActError::Broken(1))
        );
        assert_eq!(
            walk(&f, 1, &costs(), "walking", &[c(5, 5), c(5, 5)], &[], 4),
            Err(ActError::Broken(1))
        );
    }

    #[test]
    fn a_step_off_the_field_is_refused() {
        let f = field();
        assert_eq!(
            walk(&f, 1, &costs(), "walking", &[c(0, 0), c(21, 0)], &[], 4),
            Err(ActError::OutOfBounds)
        );
    }

    #[test]
    fn a_closed_terrain_or_a_held_cell_cannot_be_entered() {
        let mut f = field();
        f.terrain[5 * 21 + 6] = CLOSED;
        let mut table = costs();
        table.set("walking", CLOSED, IMPASSABLE);
        assert_eq!(
            walk(&f, 1, &table, "walking", &[c(5, 5), c(6, 5)], &[], 4),
            Err(ActError::Closed(1))
        );
        assert_eq!(
            walk(
                &field(),
                1,
                &costs(),
                "walking",
                &[c(5, 5), c(6, 5), c(7, 5)],
                &[c(7, 5)],
                4
            ),
            Err(ActError::Occupied(2))
        );
    }

    #[test]
    fn a_path_whose_prefix_uses_all_points_or_starts_with_zero_is_refused() {
        let f = field();
        assert_eq!(
            walk(
                &f,
                1,
                &costs(),
                "walking",
                &[c(5, 5), c(6, 5), c(7, 5)],
                &[],
                2
            ),
            Err(ActError::NoPoints)
        );
        assert_eq!(
            walk(&f, 1, &costs(), "walking", &[c(5, 5), c(6, 5)], &[], 0),
            Err(ActError::NoPoints)
        );
    }

    #[test]
    fn t950_a_unit_with_points_left_may_always_step_once_onto_rough_terrain() {
        let mut f = field();
        let mut table = costs();
        table.set("walking", 3, 4); // hills/forest/tundra
        table.set("walking", 4, 6); // mountain
        for (terrain, cell) in [(3, c(6, 5)), (4, c(5, 6))] {
            f = Field::uniform(f.width, f.height, terrain);
            assert_eq!(
                walk(&f, 1, &table, "walking", &[c(5, 5), cell], &[], 2),
                Ok(2),
                "1-MP unit spends its 2 half-points to step once on terrain {terrain}"
            );
        }
    }

    #[test]
    fn a_roll_succeeds_on_the_top_tenths_of_the_chance() {
        assert!(!succeeds(7, 30));
        assert!(succeeds(8, 30));
        assert!(succeeds(10, 30));
        assert!(succeeds(10, 100));
        assert!(succeeds(1, 100));
        assert!(!succeeds(9, 10), "10 percent is only the 10 face");
        assert!(succeeds(10, 10));
        assert!(
            succeeds(10, 0),
            "a chance under the floor counts as the floor"
        );
        assert!(!succeeds(9, 0));
    }

    #[test]
    fn adjacency_takes_the_eight_neighbours_and_not_the_cell_itself() {
        assert!(adjacent(c(5, 5), c(6, 6)));
        assert!(adjacent(c(5, 5), c(4, 5)));
        assert!(!adjacent(c(5, 5), c(5, 5)));
        assert!(!adjacent(c(5, 5), c(7, 5)));
    }

    #[test]
    fn a_figure_strike_counts_every_roll_and_damage_is_hits_not_blocked() {
        let rolls = [10, 1, 9, 2, 8];
        let mut i = 0;
        let fig = figure_strike(3, 2, 30, 30, || {
            i += 1;
            rolls[i - 1]
        });
        assert_eq!(fig.attacks, 3);
        assert_eq!(fig.hits, 2, "10 and 9 hit, 1 does not");
        assert_eq!(fig.defences, 2);
        assert_eq!(fig.blocks, 1, "8 blocks, 2 does not");
        assert_eq!(fig.damage(), 1);
    }

    #[test]
    fn a_blocked_strike_does_no_damage() {
        let fig = Figure {
            attacks: 3,
            hits: 2,
            defences: 3,
            blocks: 3,
        };
        assert_eq!(fig.damage(), 0);
    }

    #[test]
    fn wounds_go_to_the_front_figure_and_overflow_to_the_next() {
        let (mut figures, mut wounds) = (6u8, 0u8);
        wound(&mut figures, &mut wounds, 3, 2);
        assert_eq!((figures, wounds), (6, 2));
        wound(&mut figures, &mut wounds, 3, 2);
        assert_eq!(
            (figures, wounds),
            (5, 1),
            "the front figure died and 1 wound overflowed"
        );
        wound(&mut figures, &mut wounds, 3, 0);
        assert_eq!((figures, wounds), (5, 1));
    }

    #[test]
    fn a_stack_dies_with_its_last_figure_and_keeps_no_wounds() {
        let (mut figures, mut wounds) = (1u8, 0u8);
        wound(&mut figures, &mut wounds, 2, 5);
        assert_eq!((figures, wounds), (0, 0));
    }

    #[test]
    fn a_figure_survives_damage_below_its_hits() {
        let (mut figures, mut wounds) = (2u8, 0u8);
        wound(&mut figures, &mut wounds, 4, 3);
        assert_eq!((figures, wounds), (2, 3));
    }

    #[test]
    fn the_turn_passes_to_the_attacker_and_back_with_a_new_turn() {
        assert_eq!(next_side(0, 1), (1, 1));
        assert_eq!(next_side(1, 1), (0, 2));
    }

    fn melee(points: u8) -> Deployee {
        Deployee {
            ranged: false,
            melee: points,
        }
    }

    fn ranged(points: u8) -> Deployee {
        Deployee {
            ranged: true,
            melee: points,
        }
    }

    #[test]
    fn six_ranged_and_one_melee_fill_the_front_row_and_leave_three_behind() {
        // standard (core rule): two ranged units with the best melee (5, then the first 4)
        // join the melee unit, and the next ranged unit takes the fourth front slot. The AT-CMB-19
        // text says 3 in front and 4 behind; standard and CMB-21 say 4 in front.
        let units = [
            melee(3),
            ranged(1),
            ranged(4),
            ranged(2),
            ranged(5),
            ranged(0),
            ranged(4),
        ];
        let cells = arrange(&field(), 1, &units).expect("seven slots");
        assert_eq!(cells[0].y, 14);
        for unit in [0, 2, 4, 1] {
            assert_eq!(cells[unit].y, 14, "unit {unit} stands in front");
        }
        for unit in [3, 5, 6] {
            assert_eq!(cells[unit].y, 15, "unit {unit} stands behind");
        }
    }

    #[test]
    fn five_ranged_units_stay_where_they_are() {
        let units = [
            ranged(9),
            ranged(1),
            ranged(1),
            ranged(1),
            ranged(1),
            melee(0),
        ];
        let cells = arrange(&field(), 1, &units).expect("six slots");
        assert_eq!(
            cells[5],
            c(11, 14),
            "the melee unit fills the first front slot"
        );
        assert_eq!(
            cells[0],
            c(10, 14),
            "ranged units keep their order behind it"
        );
        assert_eq!(cells[4], c(10, 15));
    }

    #[test]
    fn defenders_sit_above_the_centre_and_may_stand_on_wall_cells() {
        let mut f = field();
        assert!(f.set_wall(c(11, 8), true));
        let cells = arrange(&f, 0, &[melee(1), melee(1)]).expect("slots");
        // Defenders may now stand on wall cells to receive the wall defence bonus (CMB-12, T-816a).
        // The first defender takes the front slot (which may be a wall cell), the second takes the next.
        assert_eq!(
            cells[0],
            c(11, 8),
            "defender takes the front slot (wall cell allowed)"
        );
        assert_eq!(cells[1], c(10, 8));
        assert!(cells.iter().all(|cell| cell.y <= 8 && cell.y >= 6));
    }

    #[test]
    fn arrange_refuses_more_units_than_slots() {
        let units = alloc::vec![melee(0); 13];
        assert_eq!(arrange(&field(), 1, &units), None);
    }

    #[test]
    fn an_intact_wall_blocks_an_attacker_until_it_is_breached() {
        let mut f = field();
        f.set_wall(c(6, 5), true);
        let path = [c(5, 5), c(6, 5)];
        assert_eq!(
            walk(&f, 1, &costs(), "walking", &path, &[], 4),
            Err(ActError::Closed(1))
        );
        // A defender may stand on and cross its own wall (CMB-12, T-809b).
        assert_eq!(walk(&f, 0, &costs(), "walking", &path, &[], 4), Ok(2));
        f.set_wall(c(6, 5), false);
        assert_eq!(walk(&f, 1, &costs(), "walking", &path, &[], 4), Ok(2));
    }
}
