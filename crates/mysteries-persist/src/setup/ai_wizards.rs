//! The starting wizards of the AI seats of a new game (AI-10, WLD-31; standard
//! `core rule`): each AI takes a premade wizard nobody else has, filled
//! up to the difficulty's picks, with the starting spells of its books.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_modhost::content::{Rarity, Record, WizardPreset};
use mysteries_modhost::Content;
use mysteries_rules_core::ai_profile::primary_realm;
use mysteries_rules_core::ai_start::ai_wizard;
use mysteries_rules_core::setup_options::SetupPlan;
use mysteries_rules_core::wizard::{is_lunarias, WizardSpec};
use mysteries_std::hash::stream_seed;
use mysteries_std::rng::Rng;

use super::{spell_catalogue, wizard_catalogue};

/// The random stream of an AI seat's wizard, apart from the streams a running game draws from.
const AI_BANNER_STREAM: &str = "ai-banner";
const AI_WIZARD_STREAM: &str = "aiWizard";

/// Starting spells for `books`: the count each book row starts with, the `preferred` spells first
/// and then the first of each realm and rarity by ID.
pub fn starting_spells(
    content: &Content,
    books: &BTreeMap<String, u32>,
    preferred: &[String],
) -> Vec<String> {
    let Ok(cat) = spell_catalogue(content) else {
        return preferred.to_vec();
    };
    let mut spell_meta: BTreeMap<&str, (&str, u8)> = BTreeMap::new();
    let mut by_key: BTreeMap<(&str, u8), Vec<&str>> = BTreeMap::new();
    let rarity_idx = |r: Rarity| match r {
        Rarity::Common => 0,
        Rarity::Uncommon => 1,
        Rarity::Rare => 2,
        Rarity::VeryRare => 3,
    };
    for entry in content.entries() {
        if let Record::Spell(s) = &entry.record {
            let r = rarity_idx(s.rarity);
            spell_meta.insert(&s.id, (&s.realm, r));
            by_key.entry((&s.realm, r)).or_default().push(&s.id);
        }
    }
    for ids in by_key.values_mut() {
        ids.sort_unstable();
    }
    let mut picks: Vec<String> = Vec::new();
    let mut used_counts: BTreeMap<(&str, u8), u32> = BTreeMap::new();
    for sp in preferred {
        if picks.contains(sp) {
            continue;
        }
        let Some(&key @ (realm, rarity)) = spell_meta.get(sp.as_str()) else {
            continue;
        };
        let count = books.get(realm).copied().unwrap_or(0);
        let Some(row) = cat.row(count) else {
            continue;
        };
        let need = row.starts.get(usize::from(rarity)).copied().unwrap_or(0);
        let have = used_counts.get(&key).copied().unwrap_or(0);
        if have < need {
            picks.push(sp.clone());
            *used_counts.entry(key).or_default() += 1;
        }
    }
    for (realm, &count) in books {
        let Some(row) = cat.row(count) else {
            continue;
        };
        for (idx, &need) in row.starts.iter().enumerate() {
            let have = used_counts
                .get(&(realm.as_str(), idx as u8))
                .copied()
                .unwrap_or(0);
            let rem = need.saturating_sub(have);
            if rem == 0 {
                continue;
            }
            if let Some(ids) = by_key.get(&(realm.as_str(), idx as u8)) {
                let added: Vec<String> = ids
                    .iter()
                    .filter(|id| !picks.iter().any(|p| p == **id))
                    .take(rem as usize)
                    .map(|id| (*id).to_string())
                    .collect();
                picks.extend(added);
            }
        }
    }
    picks
}

/// The spells the wizard_traits grant at the start.
fn wizard_trait_spells(content: &Content, wizard_traits: &[String]) -> Vec<String> {
    wizard_traits
        .iter()
        .flat_map(|id| {
            content.entries().iter().find_map(|e| match &e.record {
                Record::WizardTrait(r) if &r.id == id => Some(r.start_spells.clone()),
                _ => None,
            })
        })
        .flatten()
        .collect()
}

/// Gives every AI seat of `plan` without a wizard its own, drawn from a stream of `seed`.
///
/// `races` holds one race per seat (or nothing). A Lunarias AI takes one of the Lunarias races of
/// `playable` (WLD-31), and its entry in `races` is replaced. `taken` are the books and wizard_traits of the human wizards, whose premade
/// wizards no AI takes. `requested` names the premade wizard an AI seat was given, by seat; the
/// other seats draw one. A load without premade wizards changes nothing.
pub fn plan_ai_wizards(
    content: &Content,
    plan: &mut SetupPlan,
    seed: u64,
    races: &mut [String],
    playable: &[String],
    options: &AiWizardOptions<'_>,
) -> Result<(), String> {
    // Above Normal, a game of four or more wizards has one or two Lunarias AI wizards: the core
    // game draws all the AI wizards again until it does (core setup rules,
    // core rule).
    let needs_lunarias = options.above_normal && plan.seats.len() > 3;
    let mut attempt = 0u64;
    loop {
        let mut drawn = plan.clone();
        let mut drawn_races = races.to_vec();
        draw_ai_wizards(
            content,
            &mut drawn,
            seed,
            attempt,
            &mut drawn_races,
            playable,
            options,
        )?;
        let lunarias = drawn
            .seats
            .iter()
            .filter(|s| {
                !s.human
                    && s.start
                        .as_ref()
                        .is_some_and(|w| is_lunarias(&w.wizard_traits))
            })
            .count();
        attempt += 1;
        // Fixed wizards can make it impossible: the last draw stands then.
        if !needs_lunarias || (1..=2).contains(&lunarias) || attempt >= LUNARIAS_ATTEMPTS {
            *plan = drawn;
            races.clone_from_slice(&drawn_races);
            return Ok(());
        }
    }
}

/// How often the AI wizards are drawn again for the Lunarias rule.
const LUNARIAS_ATTEMPTS: u64 = 200;

/// What [`plan_ai_wizards`] takes besides the game plan.
pub struct AiWizardOptions<'a> {
    /// The books and wizard_traits other seats hold: their premade wizards are not drawn.
    pub taken: &'a [(BTreeMap<String, u32>, Vec<String>)],
    /// Premade wizard IDs asked for, by seat.
    pub requested: &'a BTreeMap<u8, String>,
    /// The difficulty is above Normal (Hard or Impossible).
    pub above_normal: bool,
}

/// In one of five AI wizards above Normal, each pair of realms held becomes one of the two
/// (core setup rules, core rule), pair by pair in this order.
fn consolidate_books(books: &mut BTreeMap<String, u32>, rng: &mut Rng) {
    const PAIRS: [(&str, &str); 8] = [
        ("death", "chaos"),
        ("death", "nature"),
        ("death", "sorcery"),
        ("life", "chaos"),
        ("life", "nature"),
        ("life", "sorcery"),
        ("sorcery", "chaos"),
        ("sorcery", "nature"),
    ];
    for (a, b) in PAIRS {
        let (a, b) = (format!("{REALM}{a}"), format!("{REALM}{b}"));
        let held = |id: &String| books.get(id).copied().unwrap_or(0);
        let (x, y) = (held(&a), held(&b));
        if x == 0 || y == 0 {
            continue;
        }
        let (keep, drop) = if rng.die(2) == 1 { (a, b) } else { (b, a) };
        books.insert(keep, x + y);
        books.remove(&drop);
    }
}

const REALM: &str = "core:realm/";

/// Gives each AI wizard the banner of its strongest realm: green for
/// more than three Nature books, red for Chaos, blue for Sorcery, purple for Death, in this order
/// and seat by seat; a wizard with none of these takes a free banner at random. `fixed` seats and
/// human seats keep theirs.
pub fn banners_by_realm(plan: &mut SetupPlan, palette: &[String], fixed: &[u8], seed: u64) {
    let keeps =
        |s: &mysteries_rules_core::setup_options::SeatPlan| s.human || fixed.contains(&s.seat);
    let mut taken: Vec<String> = plan
        .seats
        .iter()
        .filter(|s| keeps(s))
        .map(|s| s.banner.clone())
        .collect();
    for seat in &mut plan.seats {
        if keeps(seat) {
            continue;
        }
        let strong = |realm: &str| {
            seat.start.as_ref().is_some_and(|w| {
                w.realm_books
                    .get(&format!("{REALM}{realm}"))
                    .is_some_and(|n| *n > 3)
            })
        };
        let by_realm = [
            ("nature", "green"),
            ("chaos", "red"),
            ("sorcery", "blue"),
            ("death", "purple"),
        ]
        .iter()
        .filter(|(realm, _)| strong(realm))
        .map(|(_, colour)| format!("core:banner/{colour}"))
        .find(|b| palette.contains(b) && !taken.contains(b));
        let banner = by_realm.or_else(|| {
            let free: Vec<&String> = palette.iter().filter(|b| !taken.contains(b)).collect();
            if free.is_empty() {
                return None;
            }
            let mut rng = Rng::from_seed(stream_seed(seed, AI_BANNER_STREAM, u64::from(seat.seat)));
            Some(free[rng.die(free.len() as u32) as usize - 1].clone())
        });
        if let Some(banner) = banner {
            seat.banner_index = palette.iter().position(|b| *b == banner).map(|i| i as u32);
            taken.push(banner.clone());
            seat.banner = banner;
        }
    }
}

/// One draw of all AI wizards; `attempt` 0 is the plain one.
fn draw_ai_wizards(
    content: &Content,
    plan: &mut SetupPlan,
    seed: u64,
    attempt: u64,
    races: &mut [String],
    playable: &[String],
    options: &AiWizardOptions<'_>,
) -> Result<(), String> {
    let AiWizardOptions {
        taken,
        requested,
        above_normal,
    } = *options;
    let mut presets: Vec<&WizardPreset> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::WizardPreset(p) => Some(p),
            _ => None,
        })
        .collect();
    presets.sort_by(|a, b| a.id.cmp(&b.id));
    if presets.is_empty() {
        return Ok(());
    }
    let catalogue = wizard_catalogue(content).map_err(|e| format!("{e:?}"))?;
    let mut used: BTreeSet<usize> = presets
        .iter()
        .enumerate()
        .filter(|(_, p)| {
            taken.iter().any(|(books, wizard_traits)| {
                *books == p.books && *wizard_traits == p.wizard_traits
            })
        })
        .map(|(i, _)| i)
        .collect();
    used.extend(
        presets
            .iter()
            .enumerate()
            .filter(|(_, p)| requested.values().any(|id| *id == p.id))
            .map(|(i, _)| i),
    );
    for (index, seat) in plan.seats.iter_mut().enumerate() {
        if seat.human || seat.start.is_some() {
            continue;
        }
        let mut rng = Rng::from_seed(stream_seed(
            seed,
            AI_WIZARD_STREAM,
            u64::from(seat.seat) | (attempt << 8),
        ));
        let mut free: Vec<usize> = (0..presets.len()).filter(|i| !used.contains(i)).collect();
        if free.is_empty() {
            free = (0..presets.len()).collect();
        }
        let chosen = match requested.get(&seat.seat) {
            Some(id) => presets
                .iter()
                .position(|p| p.id == *id)
                .ok_or_else(|| format!("unknown wizard preset {id}"))?,
            None => free[rng.die(free.len() as u32) as usize - 1],
        };
        used.insert(chosen);
        let preset = presets[chosen];
        let rules = seat.ai_start.clone().unwrap_or_default();
        let mut books = preset.books.clone();
        if above_normal && rng.die(5) == 1 {
            consolidate_books(&mut books, &mut rng);
        }
        let mut base = WizardSpec {
            name: String::new(),
            portrait: 0,
            difficulty: String::new(),
            race: String::new(),
            books,
            wizard_traits: preset.wizard_traits.clone(),
        };
        let wanted = races.get(index).cloned().unwrap_or_default();
        base.race = wanted.clone();
        if catalogue.check_race(&base).is_err() {
            base.race = catalogue
                .available_races(&base)
                .into_iter()
                .next()
                .ok_or_else(|| format!("no race for {}", preset.id))?;
        }
        // The difficulty's extra spells are granted apart: they need not fit the books.
        let mut unspelled = seat.clone();
        if let Some(r) = &mut unspelled.ai_start {
            r.extra_spells.clear();
        }
        let mut drawn = ai_wizard(&catalogue, &unspelled, &base, &mut |n| rng.die(n));
        if drawn.is_err() && base.books != preset.books {
            // A wizard_trait may need books of a realm the consolidation took: keep the preset's.
            base.books = preset.books.clone();
            drawn = ai_wizard(&catalogue, &unspelled, &base, &mut |n| rng.die(n));
        }
        let mut start = drawn.map_err(|e| format!("AI wizard {} refused: {e:?}", preset.id))?;
        let books: BTreeMap<String, u32> = start
            .realm_books
            .iter()
            .map(|(r, n)| (r.clone(), u32::try_from(*n).unwrap_or(0)))
            .collect();
        start.picks = starting_spells(content, &books, &[]);
        for spell in wizard_trait_spells(content, &start.wizard_traits) {
            if !start.picks.contains(&spell) {
                start.picks.push(spell);
            }
        }
        seat.extra_spells = primary_realm(&start.realm_books)
            .map(|realm| rules.spells_for(realm).to_vec())
            .unwrap_or_default();
        seat.extra_spells.retain(|s| !start.picks.contains(s));

        if let Some(race) = races.get_mut(index) {
            base.books = books;
            base.wizard_traits = start.wizard_traits.clone();
            let lunarias = is_lunarias(&start.wizard_traits);
            // A Lunarias race is one the wizard loses without the Lunarias wizard_trait.
            let is_lunarias_race = |id: &str| {
                let mut plain = base.clone();
                plain.wizard_traits.clear();
                plain.race = id.into();
                catalogue.check_race(&plain).is_err()
            };
            let fits = |id: &str| {
                let mut spec = base.clone();
                spec.race = id.into();
                catalogue.check_race(&spec).is_ok()
                    && rules.allows_race(id, lunarias)
                    && (!lunarias || is_lunarias_race(id))
            };
            // Any other race the wizard may not take stays, and the start refuses it.
            if lunarias && !fits(race) {
                let options: Vec<&String> = playable.iter().filter(|r| fits(r)).collect();
                if !options.is_empty() {
                    *race = options[rng.die(options.len() as u32) as usize - 1].clone();
                }
            }
        }
        seat.start = Some(start);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Each opposed or mixed pair keeps all its books in one of the two realms (#21).
    #[test]
    fn consolidation_merges_realm_pairs_and_keeps_the_book_count() {
        let mut books: BTreeMap<String, u32> = [("life", 3), ("chaos", 4), ("nature", 2)]
            .into_iter()
            .map(|(r, n)| (format!("{REALM}{r}"), n))
            .collect();
        consolidate_books(&mut books, &mut Rng::from_seed(1));
        assert_eq!(books.values().sum::<u32>(), 9);
        assert!(
            !(books.contains_key("core:realm/life")
                && (books.contains_key("core:realm/chaos")
                    || books.contains_key("core:realm/nature")))
        );
    }
}
