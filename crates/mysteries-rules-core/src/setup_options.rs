//! New-game options (T-056; SET-02 to SET-05, SET-14, SET-15, NFR-01; design, design). `plan` checks the
//! options against the setup content and turns them into the seats, their banners and gold, and
//! the land and magic numbers. Nothing is stored here: the caller applies the plan as setup
//! commands (mysteries-persist `setup::apply_plan`). Every number comes from the catalogue, never from Rust.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use crate::ai_profile::AiProfileSpec;
use crate::ai_start::AiStartRules;
use crate::wizard::WizardStart;

/// Land size (SET-04). The ratio is the `ruleConstants` value named by `key`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Land {
    Small,
    Medium,
    Large,
}

impl Land {
    fn key(self) -> &'static str {
        match self {
            Land::Small => "landSmallPct",
            Land::Medium => "landMediumPct",
            Land::Large => "landLargePct",
        }
    }
}

/// Magic strength (SET-05): the node power percentage is the `ruleConstants` value named by `key`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Magic {
    Weak,
    Normal,
    Powerful,
}

impl Magic {
    fn key(self) -> &'static str {
        match self {
            Magic::Weak => "magicWeakPct",
            Magic::Normal => "magicNormalPct",
            Magic::Powerful => "magicPowerfulPct",
        }
    }
}

/// The options a player picks on the new-game screen. Banners and difficulty name content IDs.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SetupOptions {
    pub difficulty: String,
    /// AI wizards. The human is one more wizard.
    pub opponents: u8,
    pub land: Land,
    pub magic: Magic,
    pub width: u16,
    pub height: u16,
    /// The human's banner colour.
    pub banner: String,
}

/// The setup content the plan reads: difficulties with their starting gold (easiest first), banner
/// IDs in palette order, and the named integers of the `ruleConstants` records.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Catalogue {
    pub difficulties: Vec<(String, i64)>,
    pub banners: Vec<String>,
    pub constants: BTreeMap<String, i64>,
    /// What AI wizards start with, by difficulty ID (T-097b1). A difficulty with no entry has the
    /// default rules: the custom wizard's picks, no extra spells, any race.
    pub ai_start: BTreeMap<String, AiStartRules>,
}

/// One seat of a planned game. Seat 0 is the human.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SeatPlan {
    pub seat: u8,
    pub human: bool,
    pub banner: String,
    /// Position of `banner` in the setup palette (`None` only in hand-built test plans).
    pub banner_index: Option<u32>,
    /// Starting gold: the difficulty's for the human, the AI constant for each AI wizard.
    pub gold: i64,
    /// The wizard's picks, checked and turned into its starting state (T-147). `None` writes no
    /// books, wizard_traits or skill.
    pub start: Option<WizardStart>,
    /// The picks an AI wizard spends (AI-10): the difficulty's, else `wizardPicks`. `None` for the
    /// human and when the catalogue names neither.
    pub ai_picks: Option<i64>,
    /// The AI start rules of the difficulty (extra spells, races, target bonus). `None` for the human.
    pub ai_start: Option<AiStartRules>,
    /// Spells known beyond the starting picks: the difficulty's extra spells of an AI (AI-10).
    pub extra_spells: Vec<String>,
}

/// A checked new game: one seat per wizard, the map size and the two numbers the rules read.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SetupPlan {
    pub seats: Vec<SeatPlan>,
    pub width: u16,
    pub height: u16,
    /// Landmass percentage of the map (SET-04; WLD-22 values from `ruleConstants`, T-058).
    pub land_pct: i64,
    /// Node power percentage (SET-05).
    pub node_power_pct: i64,
    /// The AI profile the AI seats roll their personality and objective from (T-097, AI-01).
    /// `None`: the AI wizards get none. Set by the caller with [`SetupPlan::set_ai_profile`].
    pub ai_profile: Option<AiProfileSpec>,
}

impl SetupPlan {
    /// Sets the AI profile whose personalities and objectives the AI seats roll at setup.
    pub fn set_ai_profile(&mut self, profile: AiProfileSpec) {
        self.ai_profile = Some(profile);
    }

    /// Gives seat `seat` its checked wizard start (T-147). `false` when the plan has no such seat.
    pub fn set_start(&mut self, seat: u8, start: WizardStart) -> bool {
        match self.seats.iter_mut().find(|s| s.seat == seat) {
            Some(s) => {
                s.start = Some(start);
                true
            }
            None => false,
        }
    }
}

/// Why a setup is refused. A refused setup builds nothing.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SetupRefusal {
    UnknownDifficulty(String),
    /// Opponents outside the range that leaves 2 to `maxWizards` wizards.
    Opponents(u8),
    /// A width or height of zero, or above the map limit.
    MapSize {
        width: u16,
        height: u16,
    },
    /// The map cannot hold the wizards' capitals at the minimum spacing (WLD-27, `capitalSpacing`):
    /// `ceil(width / spacing) * ceil(height / spacing)` cells must be at least the wizard count.
    MapTooSmall {
        width: u16,
        height: u16,
        wizards: u8,
    },
    UnknownBanner(String),
    /// The palette has fewer colours than the game has wizards.
    NotEnoughBanners,
    /// A named integer the content does not give.
    MissingConstant(String),
}

fn constant(cat: &Catalogue, key: &str) -> Result<i64, SetupRefusal> {
    cat.constants
        .get(key)
        .copied()
        .ok_or_else(|| SetupRefusal::MissingConstant(key.into()))
}

/// Checks the options and plans the game. The human takes the banner picked; each AI wizard takes
/// the next colour in palette order that the human did not pick, so banners are unique.
pub fn plan(cat: &Catalogue, o: &SetupOptions) -> Result<SetupPlan, SetupRefusal> {
    let gold = cat
        .difficulties
        .iter()
        .find(|(id, _)| *id == o.difficulty)
        .map(|(_, gold)| *gold)
        .ok_or_else(|| SetupRefusal::UnknownDifficulty(o.difficulty.clone()))?;
    let max_wizards = constant(cat, "maxWizards")?;
    let opponents = i64::from(o.opponents);
    if opponents < 1 || opponents + 1 > max_wizards {
        return Err(SetupRefusal::Opponents(o.opponents));
    }
    let max_width = constant(cat, "maxMapWidth")?;
    let max_height = constant(cat, "maxMapHeight")?;
    let size_ok = o.width >= 1
        && o.height >= 1
        && i64::from(o.width) <= max_width
        && i64::from(o.height) <= max_height;
    if !size_ok {
        return Err(SetupRefusal::MapSize {
            width: o.width,
            height: o.height,
        });
    }
    let spacing = constant(cat, "capitalSpacing")?;
    let ceil = |n: i64| (n + spacing - 1) / spacing;
    let cells = ceil(i64::from(o.width)) * ceil(i64::from(o.height));
    if cells < opponents + 1 {
        return Err(SetupRefusal::MapTooSmall {
            width: o.width,
            height: o.height,
            wizards: o.opponents + 1,
        });
    }
    if !cat.banners.contains(&o.banner) {
        return Err(SetupRefusal::UnknownBanner(o.banner.clone()));
    }
    let wizards = usize::from(o.opponents) + 1;
    if cat.banners.len() < wizards {
        return Err(SetupRefusal::NotEnoughBanners);
    }
    let ai_gold = constant(cat, "aiStartingGold")?;
    let ai_rules = cat.ai_start.get(&o.difficulty).cloned().unwrap_or_default();
    let index_of = |banner: &str| {
        cat.banners
            .iter()
            .position(|b| b == banner)
            .map(|i| i as u32)
    };
    let mut free = cat.banners.iter().filter(|b| **b != o.banner);
    let mut seats = Vec::with_capacity(wizards);
    seats.push(SeatPlan {
        seat: 0,
        human: true,
        banner: o.banner.clone(),
        banner_index: index_of(&o.banner),
        gold,
        start: None,
        ai_picks: None,
        ai_start: None,
        extra_spells: Vec::new(),
    });
    for seat in 1..wizards {
        let Some(banner) = free.next() else {
            return Err(SetupRefusal::NotEnoughBanners);
        };
        seats.push(SeatPlan {
            seat: seat as u8,
            human: false,
            banner: banner.clone(),
            banner_index: index_of(banner),
            gold: ai_gold,
            start: None,
            ai_picks: ai_rules
                .picks
                .or_else(|| cat.constants.get("wizardPicks").copied()),
            ai_start: Some(ai_rules.clone()),
            extra_spells: Vec::new(),
        });
    }
    Ok(SetupPlan {
        seats,
        width: o.width,
        height: o.height,
        land_pct: constant(cat, o.land.key())?,
        node_power_pct: constant(cat, o.magic.key())?,
        ai_profile: None,
    })
}
