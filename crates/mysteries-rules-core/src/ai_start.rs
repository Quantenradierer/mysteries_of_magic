//! What AI wizards start with by difficulty (T-097b1; AI-10, WLD-31; see design and design for
//! the AI rules this ticket sits beside): the picks they spend (11 up to Normal, 13 on Hard, 15 on
//! Impossible), the spells added to their known ones, the races a non-Lunarias AI may take, and the
//! bonus to the target value of the human's cities. The
//! numbers come from the difficulty record's `aiStart` block; none is in Rust. Nothing is stored
//! here: `setup_options::plan` hands each AI seat its rules and the caller applies them.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

/// One difficulty's AI start rules, as the setup reads them.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct AiStartRules {
    /// The picks an AI wizard spends. `None`: the custom wizard's `wizardPicks`.
    pub picks: Option<i64>,
    /// Spells added to the known spells of an AI wizard whose primary realm is the key.
    pub extra_spells: BTreeMap<String, Vec<String>>,
    /// The races a non-Lunarias AI may start as; empty: any.
    pub races: Vec<String>,
    /// Added to the target value of human cities in the AI's attack choice (AI-10).
    pub target_bonus: i64,
    /// The realms extra picks may add books to.
    pub fill_realms: Vec<String>,
}

impl AiStartRules {
    /// Whether an AI wizard may start as `race`: any race when the list is empty. A Lunarias AI picks
    /// a Lunarias race (WLD-31), which the caller checks, so `lunarias` skips the list.
    pub fn allows_race(&self, race: &str, lunarias: bool) -> bool {
        lunarias || self.races.is_empty() || self.races.iter().any(|r| r == race)
    }

    /// Checks the race of an AI wizard (SET-07, SET-13, WLD-31): the race must be available to its
    /// wizard_traits (a Lunarias race needs the Lunarias wizard_trait) and, for a non-Lunarias wizard, on the
    /// difficulty's list. The Lunarias flag is computed from the wizard's wizard_traits.
    pub fn check_race(
        &self,
        catalogue: &WizardCatalogue,
        spec: &WizardSpec,
    ) -> Result<(), WizardRefusal> {
        catalogue.check_race(spec)?;
        if self.allows_race(&spec.race, is_lunarias(&spec.wizard_traits)) {
            Ok(())
        } else {
            Err(WizardRefusal::RaceUnavailable(spec.race.clone()))
        }
    }

    /// The extra spells for an AI wizard with primary realm `realm`.
    pub fn spells_for(&self, realm: &str) -> &[String] {
        self.extra_spells.get(realm).map_or(&[], Vec::as_slice)
    }
}

use crate::ai_profile::primary_realm;
use crate::setup_options::SeatPlan;
use crate::wizard::{is_lunarias, WizardCatalogue, WizardRefusal, WizardSpec, WizardStart};

/// The starting wizard of an AI seat (AI-10, T-097b1): `base` (a preset's picks) filled with random
/// books and wizard_traits up to the seat's picks, then checked, with the difficulty's extra spells of its
/// primary realm added to its starting spells. `draw(sides)` is a die from 1 to `sides`.
pub fn ai_wizard(
    catalogue: &WizardCatalogue,
    seat: &SeatPlan,
    base: &WizardSpec,
    draw: &mut dyn FnMut(u32) -> u32,
) -> Result<WizardStart, WizardRefusal> {
    let rules = seat.ai_start.clone().unwrap_or_default();
    let budget = seat.ai_picks.unwrap_or_else(|| catalogue.picks_used(base));
    let spec = catalogue.fill_ai(base, budget, &rules.fill_realms, draw);
    // Only adds while picks are left: a premade wizard may already hold more than the
    // budget (Shen Wei has 12), so the wizard is checked against what it spends.
    let mut start = catalogue.start_ai(&spec, catalogue.picks_used(&spec))?;
    if let Some(realm) = primary_realm(&start.realm_books) {
        for spell in rules.spells_for(realm) {
            if !start.picks.contains(spell) {
                start.picks.push(spell.clone());
            }
        }
    }
    Ok(start)
}
