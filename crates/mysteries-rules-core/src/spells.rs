//! Spell ranks and learnable pools (T-080; MAG-01, MAG-02, SET-10, SET-11; design to design).
//! The book count in a realm picks a row of the spell ranks table: how many spells of each rarity
//! the wizard can ever learn there, and how many starting spells the player picks from them.
//! `learnable_pool` draws the pool from a seed; `check_starting` refuses a starting pick that
//! does not match the row.
//!
//! Nothing is stored in state. The caller keeps the pool once state can hold it (T-081 reads it),
//! so golden hashes do not move. Every number comes from the `spell` and `spellRanks` records.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::targeting::TargetRule;
use mysteries_std::hash::stream_seed;
use mysteries_std::rng::Rng;

/// A spell's rarity, in the order of the rank counts (MAG-01).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Rarity {
    Common,
    Uncommon,
    Rare,
    VeryRare,
}

impl Rarity {
    /// Every rarity, most common first.
    pub const ALL: [Rarity; 4] = [
        Rarity::Common,
        Rarity::Uncommon,
        Rarity::Rare,
        Rarity::VeryRare,
    ];

    fn index(self) -> usize {
        self as usize
    }
}

/// A spell as the rules read it: its ID, realm and rarity.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SpellSpec {
    pub id: String,
    pub realm: String,
    pub rarity: Rarity,
    /// The research points the spell costs (the record's `research`, design). `None` when the
    /// spec tabs do not give it; such a spell is never offered for research.
    pub research_cost: Option<i64>,
    /// The mana the spell costs to cast overland (MAG-09, T-083). `None`: no overland cast.
    pub overland_cost: Option<i64>,
    /// The target an overland cast asks for once it completes (T-083a, MAG-10). `None`: the spell
    /// resolves at once.
    pub target: Option<TargetRule>,
    /// A global enchantment (MAG-16, MAG-17): a completed overland cast is created through
    /// `defense::cast_global` rather than as a plain spell.
    pub global: bool,
    /// An enchantment spell (MAG-14): a completed cast creates an `Enchantment` row for its record.
    /// Untargeted, it sits on the world; targeted, on the answered unit, city or wizard. `upkeep`
    /// is its mana per turn. Ignored for a global, which `defense::cast_global` creates.
    pub enchantment: bool,
    /// The mana per turn the global keeps up (MAG-14). `None`: none.
    pub upkeep: Option<i64>,
    /// The spell's category as its record names it, such as `summoning` (T-580). The Summoner's
    /// summon scope reads it through `casting::is_summon_category`. Empty: no category.
    pub category: String,
}

/// One row of the ranks table: the book count it starts at, the learnable count per rarity
/// (indexed as `Rarity::ALL`) and the starting picks per rarity. Very rare has no starting pick
/// (SET-11), so its entry is zero.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RankRow {
    pub books: u32,
    pub counts: [u32; 4],
    pub starts: [u32; 4],
}

/// The spell content of a load. Rows may come in any order.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct SpellContent {
    pub spells: Vec<SpellSpec>,
    pub rows: Vec<RankRow>,
}

/// Why the spell content cannot be used: a duplicate spell or row, or a row for zero books.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SpellCatalogueError {
    DuplicateSpell(String),
    DuplicateRow(u32),
    ZeroBooks,
    /// A spell's `targets` is not a target rule (`mysteries_core::targeting::TargetRule::parse`).
    UnknownTarget(String),
}

/// Why a starting pick is refused. A refused pick changes nothing.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum StartRefusal {
    UnknownSpell(String),
    /// The spell's realm has no book, or the spell was picked twice.
    NotInBooks(String),
    Duplicate(String),
    /// The picks of one realm and rarity are not exactly the row's starting count.
    Count {
        realm: String,
        rarity: Rarity,
        used: u32,
        want: u32,
    },
}

/// Why a learnable pool cannot be drawn.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum PoolError {
    Start(StartRefusal),
    /// The realm has books but the ranks table has no row for them.
    NoRow(String),
    /// The realm has fewer spells of this rarity than its row asks for.
    Short {
        realm: String,
        rarity: Rarity,
        need: u32,
        have: u32,
    },
}

/// The spell rules, checked once. Spells are sorted by ID and rows by book count.
pub struct SpellCatalogue {
    spells: Vec<SpellSpec>,
    rows: Vec<RankRow>,
    wizard_trait_start_spells: BTreeMap<String, Vec<String>>,
}

impl SpellCatalogue {
    pub fn new(mut content: SpellContent) -> Result<Self, SpellCatalogueError> {
        content.spells.sort_by(|a, b| a.id.cmp(&b.id));
        let mut ids = BTreeSet::new();
        for spell in &content.spells {
            if !ids.insert(spell.id.as_str()) {
                return Err(SpellCatalogueError::DuplicateSpell(spell.id.clone()));
            }
        }
        content.rows.sort_by_key(|r| r.books);
        let mut seen = BTreeSet::new();
        for row in &content.rows {
            if row.books == 0 {
                return Err(SpellCatalogueError::ZeroBooks);
            }
            if !seen.insert(row.books) {
                return Err(SpellCatalogueError::DuplicateRow(row.books));
            }
        }
        Ok(SpellCatalogue {
            spells: content.spells,
            rows: content.rows,
            wizard_trait_start_spells: BTreeMap::new(),
        })
    }

    /// Attaches the starting spells granted by each wizard_trait ID (e.g. Artificer's item spells).
    pub fn with_wizard_trait_start_spells(mut self, map: BTreeMap<String, Vec<String>>) -> Self {
        self.wizard_trait_start_spells = map;
        self
    }

    /// Starting spells granted by `wizard_trait_id` regardless of book counts.
    pub fn wizard_trait_start_spells(&self, wizard_trait_id: &str) -> &[String] {
        self.wizard_trait_start_spells
            .get(wizard_trait_id)
            .map_or(&[], Vec::as_slice)
    }

    /// The row that applies to `books` books in a realm: the last row starting at or below that
    /// count, so the top row covers every count above it (SET-10). `None` for no books.
    pub fn row(&self, books: u32) -> Option<&RankRow> {
        if books == 0 {
            return None;
        }
        self.rows.iter().rev().find(|r| r.books <= books)
    }

    /// Checks the starting picks of a wizard with these books (SET-11). Each spell must be in a
    /// realm the wizard holds, picked once, and the picks of each realm and rarity must be
    /// exactly the row's starting count. No picks are valid for a wizard with no row.
    pub fn check_starting(
        &self,
        books: &BTreeMap<String, u32>,
        picks: &[String],
    ) -> Result<(), StartRefusal> {
        let mut seen = BTreeSet::new();
        let mut used: BTreeMap<(&str, Rarity), u32> = BTreeMap::new();
        for id in picks {
            let spell = self
                .spell(id)
                .ok_or_else(|| StartRefusal::UnknownSpell(id.clone()))?;
            if books.get(&spell.realm).copied().unwrap_or(0) == 0 {
                return Err(StartRefusal::NotInBooks(id.clone()));
            }
            if !seen.insert(id.as_str()) {
                return Err(StartRefusal::Duplicate(id.clone()));
            }
            *used
                .entry((spell.realm.as_str(), spell.rarity))
                .or_default() += 1;
        }
        for (realm, &n) in books {
            let want = self.row(n).map_or([0; 4], |r| r.starts);
            for rarity in Rarity::ALL {
                let have = used.get(&(realm.as_str(), rarity)).copied().unwrap_or(0);
                let need = want[rarity.index()];
                if have != need {
                    return Err(StartRefusal::Count {
                        realm: realm.clone(),
                        rarity,
                        used: have,
                        want: need,
                    });
                }
            }
        }
        Ok(())
    }

    /// Draws a wizard's learnable pool (SET-10, MAG-02) from `game_seed`: the starting picks,
    /// then for each realm (in ID order) and rarity the rest of the row's count, drawn at random
    /// without repeats from the realm's spells of that rarity (in ID order). The result is sorted
    /// by ID. The same seed and books always give the same pool.
    pub fn learnable_pool(
        &self,
        books: &BTreeMap<String, u32>,
        picks: &[String],
        game_seed: u64,
    ) -> Result<Vec<String>, PoolError> {
        let mut rng = Rng::from_seed(stream_seed(game_seed, "spellPool", 0));
        self.learnable_pool_with(books, picks, &mut |sides| rng.die(sides))
    }

    /// `learnable_pool` with the dice supplied by the caller. `die(n)` returns a roll
    /// in `1..=n`, as `Tx::draw_die` does, so setup can draw from a stored stream. The draws are
    /// made in the same order as `learnable_pool`, so the same rolls give the same pool.
    pub fn learnable_pool_with(
        &self,
        books: &BTreeMap<String, u32>,
        picks: &[String],
        die: &mut dyn FnMut(u32) -> u32,
    ) -> Result<Vec<String>, PoolError> {
        self.check_starting(books, picks)
            .map_err(PoolError::Start)?;
        let mut pool: BTreeSet<String> = picks.iter().cloned().collect();
        for (realm, &n) in books {
            if n == 0 {
                continue;
            }
            let row = self.row(n).ok_or_else(|| PoolError::NoRow(realm.clone()))?;
            for rarity in Rarity::ALL {
                let need = row.counts[rarity.index()];
                let mut free: Vec<&str> = self
                    .spells
                    .iter()
                    .filter(|s| s.realm == *realm && s.rarity == rarity)
                    .map(|s| s.id.as_str())
                    .filter(|id| !pool.contains(*id))
                    .collect();
                let fixed = row.starts[rarity.index()];
                let draw = need.saturating_sub(fixed);
                if (free.len() as u64) < u64::from(draw) {
                    return Err(PoolError::Short {
                        realm: realm.clone(),
                        rarity,
                        need,
                        have: (free.len() as u32).saturating_add(fixed),
                    });
                }
                // Partial Fisher-Yates: the first `draw` slots are a uniform sample.
                for i in 0..draw as usize {
                    let j = i + (die((free.len() - i) as u32) - 1) as usize;
                    free.swap(i, j);
                    pool.insert(String::from(free[i]));
                }
            }
        }
        Ok(pool.into_iter().collect())
    }

    /// The spells a realm adds to a wizard's pool when its books rise to `books` (design, WLD-37):
    /// per rarity, the row's count less the realm's spells already in `pool`, drawn with `die` as
    /// `learnable_pool_with` does (no repeats, ID order). The pool never shrinks, so a realm that
    /// already holds enough adds nothing.
    pub fn extend_pool(
        &self,
        realm: &str,
        books: u32,
        pool: &BTreeSet<String>,
        die: &mut dyn FnMut(u32) -> u32,
    ) -> Result<Vec<String>, PoolError> {
        let row = self
            .row(books)
            .ok_or_else(|| PoolError::NoRow(String::from(realm)))?;
        let mut added: Vec<String> = Vec::new();
        for rarity in Rarity::ALL {
            let in_realm = |s: &&SpellSpec| s.realm == realm && s.rarity == rarity;
            let have = self
                .spells
                .iter()
                .filter(in_realm)
                .filter(|s| pool.contains(&s.id))
                .count() as u32;
            let need = row.counts[rarity.index()];
            let draw = need.saturating_sub(have);
            let mut free: Vec<&str> = self
                .spells
                .iter()
                .filter(in_realm)
                .map(|s| s.id.as_str())
                .filter(|id| !pool.contains(*id))
                .collect();
            if (free.len() as u64) < u64::from(draw) {
                return Err(PoolError::Short {
                    realm: String::from(realm),
                    rarity,
                    need,
                    have: (free.len() as u32).saturating_add(have),
                });
            }
            for i in 0..draw as usize {
                let j = i + (die((free.len() - i) as u32) - 1) as usize;
                free.swap(i, j);
                added.push(String::from(free[i]));
            }
        }
        Ok(added)
    }

    /// The spells of `realm` with `rarity`, in ID order.
    pub(crate) fn tier(&self, realm: &str, rarity: Rarity) -> Vec<&SpellSpec> {
        self.spells
            .iter()
            .filter(|s| s.realm == realm && s.rarity == rarity)
            .collect()
    }

    /// The spells of `realm`, in ID order.
    pub(crate) fn realm_spells(&self, realm: &str) -> Vec<&SpellSpec> {
        self.spells.iter().filter(|s| s.realm == realm).collect()
    }

    pub fn spell(&self, id: &str) -> Option<&SpellSpec> {
        self.spells.iter().find(|s| s.id == id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use alloc::string::ToString;
    use alloc::vec;

    fn spell(id: &str, realm: &str, rarity: Rarity) -> SpellSpec {
        SpellSpec {
            category: String::new(),
            id: id.to_string(),
            realm: realm.to_string(),
            rarity,
            research_cost: Some(100),
            overland_cost: None,
            target: None,
            global: false,
            enchantment: false,
            upkeep: None,
        }
    }

    fn row(books: u32, counts: [u32; 4], starts: [u32; 4]) -> RankRow {
        RankRow {
            books,
            counts,
            starts,
        }
    }

    fn catalogue() -> SpellCatalogue {
        let mut spells = Vec::new();
        for (r, rarity) in Rarity::ALL.iter().enumerate() {
            for i in 0..3 {
                spells.push(spell(&format!("a{r}{i}"), "alpha", *rarity));
            }
        }
        spells.push(spell("b00", "beta", Rarity::Common));
        SpellCatalogue::new(SpellContent {
            spells,
            rows: vec![
                row(4, [3, 3, 3, 3], [3, 0, 0, 0]),
                row(1, [1, 1, 0, 0], [0, 0, 0, 0]),
                row(2, [2, 1, 1, 0], [1, 0, 0, 0]),
            ],
        })
        .expect("valid content")
    }

    fn commons_three() -> Vec<String> {
        ["a00", "a01", "a02"]
            .iter()
            .map(|s| s.to_string())
            .collect()
    }

    fn books(realm: &str, n: u32) -> BTreeMap<String, u32> {
        BTreeMap::from([(realm.to_string(), n)])
    }

    #[test]
    fn a_count_takes_the_last_row_at_or_below_it() {
        let c = catalogue();
        assert!(c.row(0).is_none());
        assert_eq!(c.row(1).map(|r| r.counts), Some([1, 1, 0, 0]));
        assert_eq!(c.row(3).map(|r| r.books), Some(2));
        assert_eq!(c.row(9).map(|r| r.counts), Some([3, 3, 3, 3]));
    }

    #[test]
    fn the_die_closure_drives_the_pool_in_range() {
        // design: setup supplies the dice from a stored stream. Every roll asked for is in
        // 1..=sides, and a pool that needs no draw asks for none.
        let c = catalogue();
        let mut asked: Vec<u32> = Vec::new();
        let pool = c
            .learnable_pool_with(&books("alpha", 1), &[], &mut |n| {
                asked.push(n);
                n
            })
            .expect("one book draws");
        assert_eq!(pool.len(), 2);
        assert!(asked.iter().all(|n| *n >= 1));
        assert!(asked.len() <= 2);
        let full = c
            .learnable_pool_with(&books("alpha", 12), &commons_three(), &mut |n| n)
            .expect("the top row with picks draws");
        assert!(full.len() > 3);
    }

    #[test]
    fn one_book_gives_its_row() {
        let c = catalogue();
        let pool = c
            .learnable_pool(&books("alpha", 1), &[], 7)
            .expect("one book draws");
        let commons = pool.iter().filter(|id| id.starts_with("a0")).count();
        let uncommons = pool.iter().filter(|id| id.starts_with("a1")).count();
        assert_eq!((commons, uncommons, pool.len()), (1, 1, 2));
    }

    #[test]
    fn the_top_row_gives_every_spell_of_the_realm() {
        let c = catalogue();
        let pool = c
            .learnable_pool(&books("alpha", 12), &commons_three(), 3)
            .expect("top row draws");
        assert_eq!(pool.len(), 12);
    }

    #[test]
    fn starting_picks_must_match_the_row() {
        let c = catalogue();
        let four = books("alpha", 4);
        let two = vec!["a00".to_string(), "a01".to_string()];
        assert!(matches!(
            c.check_starting(&four, &two),
            Err(StartRefusal::Count {
                used: 2,
                want: 3,
                ..
            })
        ));
        assert_eq!(c.check_starting(&four, &commons_three()), Ok(()));
        let uncommon = vec!["a10".to_string()];
        assert!(c.check_starting(&four, &uncommon).is_err());
        let rare = vec!["a20".to_string()];
        assert!(c.check_starting(&books("alpha", 2), &rare).is_err());
    }

    #[test]
    fn a_pick_outside_the_wizards_books_is_refused() {
        let c = catalogue();
        let picks = vec!["b00".to_string()];
        assert_eq!(
            c.check_starting(&books("alpha", 1), &picks),
            Err(StartRefusal::NotInBooks("b00".to_string()))
        );
    }

    #[test]
    fn the_pool_keeps_the_picks_and_is_seeded() {
        let c = catalogue();
        let picks = vec!["a00".to_string()];
        let first = c
            .learnable_pool(&books("alpha", 2), &picks, 11)
            .expect("pool");
        let again = c
            .learnable_pool(&books("alpha", 2), &picks, 11)
            .expect("pool");
        assert_eq!(first, again);
        assert!(first.contains(&"a00".to_string()));
        assert_eq!(first.len(), 4);
    }

    #[test]
    fn a_short_realm_is_refused() {
        let c = SpellCatalogue::new(SpellContent {
            spells: vec![spell("x0", "alpha", Rarity::Common)],
            rows: vec![row(1, [2, 0, 0, 0], [0; 4])],
        })
        .expect("valid");
        assert!(matches!(
            c.learnable_pool(&books("alpha", 1), &[], 1),
            Err(PoolError::Short {
                need: 2,
                have: 1,
                ..
            })
        ));
    }

    #[test]
    fn duplicate_rows_and_spells_are_refused() {
        let dup_row = SpellCatalogue::new(SpellContent {
            spells: Vec::new(),
            rows: vec![row(1, [0; 4], [0; 4]), row(1, [0; 4], [0; 4])],
        });
        assert!(matches!(dup_row, Err(SpellCatalogueError::DuplicateRow(1))));
        let dup_spell = SpellCatalogue::new(SpellContent {
            spells: vec![
                spell("x", "alpha", Rarity::Common),
                spell("x", "beta", Rarity::Rare),
            ],
            rows: Vec::new(),
        });
        assert!(matches!(
            dup_spell,
            Err(SpellCatalogueError::DuplicateSpell(_))
        ));
    }
}
