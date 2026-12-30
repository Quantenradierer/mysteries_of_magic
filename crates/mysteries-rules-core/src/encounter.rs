//! Encounter sites: guardian budgets, realm draw, guardian groups and treasure (T-063; WLD-16 to
//! WLD-18, WLD-33 to WLD-37, design, design). Pure: every die is passed in as a closure
//! `die(sides) -> 1..=sides`, so the caller draws from the `mapgen` stream and nothing here
//! reads state. Every number is a parameter the caller reads from content.

use alloc::string::String;
use alloc::vec::Vec;

/// Minimum treasure value; below it a site gives nothing (WLD-36).
pub const MIN_TREASURE: u64 = 50;

/// Most units in one guardian stack pair (WLD-35).
pub const MAX_GUARDIANS: u32 = 9;
/// Most units in the first (main) group (WLD-35).
pub const MAX_MAIN: u32 = 8;

/// Most draws `draw_rewards` makes before it stops. A draw that cannot be paid is wasted, so the
/// loop needs a bound; gold and mana always pay, so the bound is never reached in practice.
pub const MAX_DRAWS: u32 = 64;

/// A die roll source: `die(sides)` returns a value in `1..=sides`.
pub type Die<'a> = &'a mut dyn FnMut(u32) -> u32;

/// A budget formula `base + step × 1dSides` (WLD-33; spec tables for each site kind).
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Formula {
    pub base: u32,
    pub step: u32,
    pub sides: u32,
}

impl Formula {
    /// The formula's value for one roll.
    pub fn roll(&self, die: Die) -> u32 {
        self.base + self.step * die(self.sides)
    }
}

/// A creature a guardian group can buy: a unit record with its realm and cost.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct Creature {
    pub id: String,
    pub realm: String,
    pub cost: u32,
}

/// One guardian group: a creature, how many, and its cost each.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Guard {
    pub creature: String,
    pub count: u32,
    pub cost: u32,
}

/// The difficulty factor in percent: 25 / 50 / 75 / 100 / 125 from Intro to Impossible (WLD-33).
/// `index` is the difficulty's index, 0 (Intro) to 4 (Impossible).
pub fn difficulty_pct(index: u32) -> u64 {
    u64::from(index.min(4) + 1) * 25
}

/// A kind's budget: the roll times the difficulty factor, rounded down.
pub fn budget(raw: u32, index: u32) -> u64 {
    u64::from(raw) * difficulty_pct(index) / 100
}

/// Picks an entry of a weighted table with a roll in `1..=total`. The table's weights are summed
/// in order; `None` when the table is empty or its weights sum to nothing.
pub fn pick_weighted<T: Clone>(table: &[(T, u32)], die: Die) -> Option<T> {
    let total: u32 = table.iter().map(|(_, w)| *w).sum();
    if total == 0 {
        return None;
    }
    let roll = die(total);
    let mut acc = 0;
    for (item, weight) in table {
        acc += weight;
        if roll <= acc {
            return Some(item.clone());
        }
    }
    None
}

/// The most expensive creature costing less than `limit`, not `exclude`, ties by ID (WLD-35).
fn most_expensive<'a>(
    creatures: &'a [Creature],
    limit: u32,
    exclude: Option<&str>,
) -> Option<&'a Creature> {
    creatures
        .iter()
        .filter(|c| c.cost > 0 && c.cost < limit && Some(c.id.as_str()) != exclude)
        .fold(None, |best: Option<&Creature>, c| match best {
            Some(b) if b.cost > c.cost || (b.cost == c.cost && b.id <= c.id) => Some(b),
            _ => Some(c),
        })
}

/// The guardian groups of one site (WLD-35). `creatures` are the realm's creatures. The main
/// group is the most expensive creature under `budget / d4`, in `budget / cost` copies (one fewer
/// half the time, at most 8). A second, different creature fills the rest, at most 9 units in all.
/// Returns no group when no creature is affordable.
pub fn guardian_groups(budget: u64, creatures: &[Creature], die: Die) -> Vec<Guard> {
    let mut out = Vec::new();
    let Ok(budget) = u32::try_from(budget) else {
        return out;
    };
    let limit = budget / die(4);
    let Some(main) = most_expensive(creatures, limit, None) else {
        return out;
    };
    let mut count = budget / main.cost;
    if count > 1 && die(2) == 1 {
        count -= 1;
    }
    count = count.min(MAX_MAIN);
    out.push(Guard {
        creature: main.id.clone(),
        count,
        cost: main.cost,
    });
    let remaining = budget - count * main.cost;
    // count is at most 8 here, so the die has at least 2 sides.
    let second_limit = remaining / die(10 - count);
    if let Some(second) = most_expensive(creatures, second_limit, Some(&main.id)) {
        let n = (remaining / second.cost).min(MAX_GUARDIANS - count);
        if n > 0 {
            out.push(Guard {
                creature: second.id.clone(),
                count: n,
                cost: second.cost,
            });
        }
    }
    out
}

/// Total cost of a list of groups.
pub fn group_cost(groups: &[Guard]) -> u64 {
    groups
        .iter()
        .map(|g| u64::from(g.count) * u64::from(g.cost))
        .sum()
}

/// The treasure value (WLD-36): the main guardians' cost plus half the second group's, × 4 / (d + 1)
/// below Impossible (d = difficulty index), × `plane_pct` percent. Below `MIN_TREASURE` it is 0.
pub fn treasure_value(main_cost: u64, second_cost: u64, index: u32, plane_pct: u64) -> u64 {
    let mut value = main_cost + second_cost / 2;
    if index < 4 {
        value = value * 4 / u64::from(index + 1);
    }
    value = value * plane_pct / 100;
    if value < MIN_TREASURE {
        0
    } else {
        value
    }
}

/// The percentage a plane's treasure is scaled by: Solarius (49 + 1d76), Lunarius (74 + 1d100), as
/// the spec's treasure table gives them (WLD-36).
pub fn plane_treasure_pct(lunarius: bool, die: Die) -> u64 {
    if lunarius {
        74 + u64::from(die(100))
    } else {
        49 + u64::from(die(76))
    }
}

/// One reward of a site's treasure record (WLD-18, WLD-37). `Gold` and `Mana` are paid when the
/// site is cleared; the others are kept on the record for the rules that fill them (items T-078,
/// spells and books T-081, prisoners T-076).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Reward {
    Gold(u64),
    Mana(u64),
    Item(u64),
    Prisoner,
    Spell(u32),
    Book(u32),
    /// A wizard_trait, worth this many picks (1 or 2; design). The pick count is set by the reward's
    /// size, as for a book.
    WizardTrait(u32),
}

/// The kinds of the d15 treasure table (WLD-36). Weights come from content and sum to 15.
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum Draw {
    Gold,
    Mana,
    Item,
    Prisoner,
    Spell,
    Book,
}

/// Draws rewards from `value` while it is at least `MIN_TREASURE` (WLD-36). Gold and mana cost
/// 200 of value and pay up to 10 × 1d20 gold or mana, capped by the value left. An item costs its
/// own value (400 to 3,000, needs 300, at most 3). A prisoner costs 1,000 (needs 400, one at most).
/// A spell is of rarity 1d4 and costs rarity² × 50 (rarity sum at most 4). A book or wizard_trait costs
/// 3,000 (2 books at 2,000 or more, else 1 at 1,000 or more; a wizard_trait 1 time in 4) and replaces the
/// gold, mana, items and prisoners drawn so far; it ends the draws. A draw that cannot be paid is
/// wasted. `first_spell` is the rarity a tower always gives first (WLD-37), if any.
pub fn draw_rewards(
    mut value: u64,
    table: &[(Draw, u32)],
    first_spell: Option<u32>,
    die: Die,
) -> Vec<Reward> {
    let mut out = Vec::new();
    let (mut items, mut prisoners, mut rarity_sum) = (0u32, 0u32, 0u32);
    if let Some(rarity) = first_spell {
        out.push(Reward::Spell(rarity));
        rarity_sum += rarity;
        value = value.saturating_sub(u64::from(rarity * rarity * 50));
    }
    let mut draws = 0;
    while value >= MIN_TREASURE && draws < MAX_DRAWS {
        draws += 1;
        let Some(kind) = pick_weighted(table, die) else {
            break;
        };
        match kind {
            Draw::Gold | Draw::Mana => {
                let amount = (10 * u64::from(die(20))).min(value);
                value = value.saturating_sub(200);
                out.push(if kind == Draw::Gold {
                    Reward::Gold(amount)
                } else {
                    Reward::Mana(amount)
                });
            }
            Draw::Item => {
                if value < 300 || items >= 3 {
                    continue;
                }
                let worth = 400 + 100 * u64::from(die(26) - 1);
                items += 1;
                value = value.saturating_sub(worth);
                out.push(Reward::Item(worth));
            }
            Draw::Prisoner => {
                if value < 400 || prisoners >= 1 {
                    continue;
                }
                prisoners += 1;
                value = value.saturating_sub(1000);
                out.push(Reward::Prisoner);
            }
            Draw::Spell => {
                let rarity = die(4);
                let cost = u64::from(rarity * rarity * 50);
                if value < cost || rarity_sum + rarity > 4 {
                    continue;
                }
                rarity_sum += rarity;
                value -= cost;
                out.push(Reward::Spell(rarity));
            }
            Draw::Book => {
                if value < 1000 {
                    continue;
                }
                let count = if value >= 2000 { 2 } else { 1 };
                out.retain(|r| matches!(r, Reward::Spell(_)));
                out.push(if die(4) == 1 {
                    Reward::WizardTrait(count)
                } else {
                    Reward::Book(count)
                });
                break;
            }
        }
    }
    out
}

/// Gold and mana a record pays on clearing; the rest of the record stays for the later rules.
pub fn paid(rewards: &[Reward]) -> (u64, u64) {
    rewards.iter().fold((0, 0), |(g, m), r| match r {
        Reward::Gold(n) => (g + n, m),
        Reward::Mana(n) => (g, m + n),
        _ => (g, m),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A deterministic die: a 64-bit LCG, returning 1..=sides.
    fn lcg(seed: &mut u64) -> impl FnMut(u32) -> u32 + '_ {
        move |sides| {
            *seed = seed
                .wrapping_mul(6364136223846793005)
                .wrapping_add(1442695040888963407);
            ((*seed >> 33) as u32 % sides) + 1
        }
    }

    fn creature(id: &str, realm: &str, cost: u32) -> Creature {
        Creature {
            id: id.into(),
            realm: realm.into(),
            cost,
        }
    }

    #[test]
    fn budgets_are_formula_times_difficulty() {
        // AT-WLD-19: at Normal (index 2) the factor is 75%; a tower's formula is 650 + 50 x 1d11.
        let tower = Formula {
            base: 650,
            step: 50,
            sides: 11,
        };
        for roll in 1..=11 {
            let raw = tower.roll(&mut |_| roll);
            assert_eq!(raw, 650 + 50 * roll);
            assert_eq!(budget(raw, 2), u64::from(raw) * 3 / 4);
        }
        assert_eq!(budget(1000, 0), 250);
        assert_eq!(budget(1000, 4), 1250);
        // Node: power² × (4 + 1d11) × magic factor (percent) is the raw budget.
        let node = Formula {
            base: 4,
            step: 1,
            sides: 11,
        };
        assert_eq!(node.roll(&mut |_| 1), 5);
        assert_eq!(node.roll(&mut |_| 11), 15);
    }

    #[test]
    fn three_to_one_realm_table_gives_about_three_to_one() {
        // AT-WLD-20: 50 temples draw Death 3, Life 1 (weights 3 and 1 of 4).
        let table = [("death", 3), ("life", 1)];
        let mut seed = 7u64;
        let mut die = lcg(&mut seed);
        let (mut death, mut life) = (0, 0);
        for _ in 0..50_000 {
            match pick_weighted(&table, &mut die).unwrap() {
                "death" => death += 1,
                _ => life += 1,
            }
        }
        let ratio = f64::from(death) / f64::from(life);
        assert!((2.7..=3.3).contains(&ratio), "ratio {ratio}");
        assert!(pick_weighted::<u8>(&[], &mut die).is_none());
    }

    #[test]
    fn budget_600_fits_the_guardian_limits() {
        // AT-WLD-21: budget 600 gives at most 9 units, a first group of at most 8, and costs that
        // fit the budget, over many dice.
        let creatures = [
            creature("a", "death", 20),
            creature("b", "death", 50),
            creature("c", "death", 110),
            creature("d", "death", 200),
            creature("e", "death", 300),
            creature("f", "chaos", 500),
        ];
        let death: Vec<Creature> = creatures
            .iter()
            .filter(|c| c.realm == "death")
            .cloned()
            .collect();
        for seed in 1..200u64 {
            let mut s = seed;
            let mut die = lcg(&mut s);
            let groups = guardian_groups(600, &death, &mut die);
            let total: u32 = groups.iter().map(|g| g.count).sum();
            assert!(total <= MAX_GUARDIANS, "{total} units");
            assert!(groups[0].count <= MAX_MAIN);
            assert!(group_cost(&groups) <= 600, "{groups:?}");
            if groups.len() == 2 {
                assert_ne!(groups[0].creature, groups[1].creature);
            }
        }
    }

    #[test]
    fn no_guardians_without_an_affordable_creature() {
        let c = [creature("big", "death", 500)];
        // limit = 600 / 1 = 600 but 500 < 600 is affordable; with d4 = 4 the limit is 150.
        let groups = guardian_groups(600, &c, &mut |s| if s == 4 { 4 } else { 1 });
        assert!(groups.is_empty());
    }

    #[test]
    fn treasure_value_scales_and_has_a_minimum() {
        // Normal (index 2): 4 / 3 of the value; Solarius 100%.
        assert_eq!(treasure_value(300, 0, 2, 100), 400);
        // Impossible has no difficulty factor.
        assert_eq!(treasure_value(300, 100, 4, 100), 350);
        // Under the minimum gives nothing.
        assert_eq!(treasure_value(40, 0, 4, 100), 0);
    }

    #[test]
    fn rewards_stay_within_value_and_nothing_below_minimum() {
        // AT-WLD-12: nothing is given below 50, and the paid rewards never exceed the value.
        let table = [
            (Draw::Gold, 2),
            (Draw::Mana, 2),
            (Draw::Item, 5),
            (Draw::Prisoner, 1),
            (Draw::Spell, 3),
            (Draw::Book, 2),
        ];
        let mut seed = 3u64;
        assert!(draw_rewards(49, &table, None, &mut lcg(&mut seed)).is_empty());
        for value in [50u64, 300, 1000, 3000, 9000] {
            let mut die = lcg(&mut seed);
            let rewards = draw_rewards(value, &table, None, &mut die);
            let (gold, _) = paid(&rewards);
            assert!(gold <= value, "{rewards:?}");
        }
    }

    #[test]
    fn towers_always_hold_their_spell_and_books_replace_gold() {
        let table = [(Draw::Gold, 1), (Draw::Book, 1)];
        let mut seed = 9u64;
        let mut die = lcg(&mut seed);
        let rewards = draw_rewards(5000, &table, Some(2), &mut die);
        assert_eq!(rewards[0], Reward::Spell(2));
        assert!(!rewards
            .iter()
            .any(|r| matches!(r, Reward::Gold(_) | Reward::Mana(_))));
    }
}
