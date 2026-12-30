//! Ranged distance penalty (CMB-09, CMB-23, T-089; AT-CMB-09 at the formula level).

use mysteries_combat::{distance, Cell};
use mysteries_rules::Rules;
use mysteries_rules_core::combat::{define_combat_stats, range_penalty};

fn rules() -> Rules {
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 5).expect("combat stats define once");
    rules
}

#[test]
fn penalty_is_ten_per_full_three_cells() {
    let rules = rules();
    // 2 cells: none; 5 cells: one full step; 6 cells: two. AT-CMB-09 gives 30%, 20%, 10% to-hit.
    assert_eq!(range_penalty(&rules, 2, false), 0);
    assert_eq!(range_penalty(&rules, 5, false), 10);
    assert_eq!(range_penalty(&rules, 6, false), 20);
}

#[test]
fn long_range_caps_the_penalty_at_ten() {
    let rules = rules();
    assert_eq!(range_penalty(&rules, 6, true), 10);
    assert_eq!(range_penalty(&rules, 2, true), 0);
    assert_eq!(range_penalty(&rules, 20, true), 10);
}

#[test]
fn distance_is_the_larger_axis_difference() {
    let a = Cell { x: 1, y: 1 };
    assert_eq!(distance(a, Cell { x: 4, y: 2 }), 3);
    assert_eq!(distance(a, Cell { x: 1, y: 7 }), 6);
    assert_eq!(distance(Cell { x: 7, y: 1 }, a), 6);
    assert_eq!(distance(a, a), 0);
}
