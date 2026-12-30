//! Power, mana, casting skill, research points and alchemy (T-071; ECO-08, ECO-10, ECO-12;
//! design to design).
//!
//! Everything here is integer maths. A wizard's power stock is split by three linked shares per
//! mille (the "wands" of ECO-08). The power phase (`mysteries-rules-core::magic`) spends the stock
//! through [`split_power`]; the casting skill is a pure function of the improvement points
//! ([`skill_of`]); alchemy is a command at the ratio from the ruleset (ECO-12).

use alloc::string::String;
use alloc::vec::Vec;
use serde::{Deserialize, Serialize};

use crate::handler::CommandHandler;
use crate::options::OptionValue;
use crate::state::{GameState, WizardWriter};
use crate::tx::Tx;
use crate::{Command, EventKind, Reject, Visibility};
use mysteries_std::ids::{SeatId, WizardId};

/// The three shares add up to this (ECO-08, per mille).
pub const SPLIT_TOTAL: i64 = 1000;

/// The option that marks the Alchemy wizard_trait (ECO-12, 1:1 instead of 2:1). Set at setup from the
/// wizard's wizard_traits; absent means no wizard_trait.
pub const ALCHEMY_WIZARD_TRAIT: &str = "core:wizardTrait/alchemy";

/// The name of the mana slider in commands and refusals.
pub const MANA: &str = "mana";
/// The name of the research slider in commands and refusals.
pub const RESEARCH: &str = "research";
/// The name of the casting skill slider in commands and refusals.
pub const SKILL: &str = "skill";

/// One of the three linked sliders (ECO-08).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Slider {
    Mana,
    Research,
    Skill,
}

impl Slider {
    /// The slider named `name` (`mana`, `research` or `skill`), if any.
    pub fn parse(name: &str) -> Option<Slider> {
        match name {
            MANA => Some(Slider::Mana),
            RESEARCH => Some(Slider::Research),
            SKILL => Some(Slider::Skill),
            _ => None,
        }
    }

    /// The slider's name, as commands and refusals spell it.
    pub fn name(self) -> &'static str {
        match self {
            Slider::Mana => MANA,
            Slider::Research => RESEARCH,
            Slider::Skill => SKILL,
        }
    }
}

/// The power split of a wizard: three shares in per mille and a lock per slider (ECO-08). A new
/// game starts at 33% mana, 34% research and 33% skill (core setup rules).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct MagicSplit {
    pub mana: i64,
    pub research: i64,
    pub skill: i64,
    pub lock_mana: bool,
    pub lock_research: bool,
    pub lock_skill: bool,
}

impl Default for MagicSplit {
    fn default() -> Self {
        MagicSplit {
            mana: 330,
            research: 340,
            skill: 330,
            lock_mana: false,
            lock_research: false,
            lock_skill: false,
        }
    }
}

/// Why a split change is refused.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SplitError {
    /// The share is outside 0 to 1000.
    OutOfRange,
    /// The slider is locked and cannot move.
    Locked(Slider),
    /// The other shares are all locked, so the total cannot stay at 1000.
    NoFreeSlider,
}

impl MagicSplit {
    /// The share of one slider.
    pub fn share(&self, slider: Slider) -> i64 {
        match slider {
            Slider::Mana => self.mana,
            Slider::Research => self.research,
            Slider::Skill => self.skill,
        }
    }

    /// Whether one slider is locked.
    pub fn locked(&self, slider: Slider) -> bool {
        match slider {
            Slider::Mana => self.lock_mana,
            Slider::Research => self.lock_research,
            Slider::Skill => self.lock_skill,
        }
    }

    /// Locks or unlocks one slider. Locks change nothing else.
    pub fn with_lock(mut self, slider: Slider, locked: bool) -> MagicSplit {
        match slider {
            Slider::Mana => self.lock_mana = locked,
            Slider::Research => self.lock_research = locked,
            Slider::Skill => self.lock_skill = locked,
        }
        self
    }

    /// The linked adjustment (ECO-08, design). Sets `slider` to `share` and moves the other
    /// unlocked sliders so the total stays at 1000. The freed or needed amount goes to the free
    /// others in proportion to their current shares; with two free others and no share between
    /// them, it is split evenly, the first (in mana, research, skill order) taking the odd unit.
    /// The last free slider takes the remainder, so the result is always exact.
    pub fn moved(&self, slider: Slider, share: i64) -> Result<MagicSplit, SplitError> {
        if !(0..=SPLIT_TOTAL).contains(&share) {
            return Err(SplitError::OutOfRange);
        }
        if self.locked(slider) {
            return Err(SplitError::Locked(slider));
        }
        let others: Vec<Slider> = [Slider::Mana, Slider::Research, Slider::Skill]
            .into_iter()
            .filter(|s| *s != slider)
            .collect();
        let locked_sum: i64 = others
            .iter()
            .filter(|s| self.locked(**s))
            .map(|s| self.share(*s))
            .sum();
        let remaining = SPLIT_TOTAL - share - locked_sum;
        if remaining < 0 {
            return Err(SplitError::OutOfRange);
        }
        let free: Vec<Slider> = others.into_iter().filter(|s| !self.locked(*s)).collect();
        let mut next = *self;
        set_share(&mut next, slider, share);
        match free.as_slice() {
            [] if remaining == 0 => {}
            [] => return Err(SplitError::NoFreeSlider),
            [only] => set_share(&mut next, *only, remaining),
            [first, second] => {
                let (wa, wb) = (self.share(*first), self.share(*second));
                let total = wa + wb;
                let a = if total == 0 {
                    remaining / 2 + remaining % 2
                } else {
                    remaining * wa / total
                };
                set_share(&mut next, *first, a);
                set_share(&mut next, *second, remaining - a);
            }
            _ => unreachable!("at most two sliders besides the one moved"),
        }
        Ok(next)
    }
}

fn set_share(split: &mut MagicSplit, slider: Slider, value: i64) {
    match slider {
        Slider::Mana => split.mana = value,
        Slider::Research => split.research = value,
        Slider::Skill => split.skill = value,
    }
}

/// Power after the split (ECO-08): mana and research are rounded down, and skill takes what is
/// left, so the three always add up to the power.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct PowerShares {
    pub mana: i64,
    pub research: i64,
    pub skill: i64,
}

/// Splits `power` by `split` (ECO-08, standard). Mana and skill
/// round half up; research takes the rest, so the three always add up to `power`. A research
/// share of zero hands its remainder to mana when skill is also zero, otherwise to skill. Non-
/// positive power gives nothing. Supersedes the round-down of design.
pub fn split_power(power: i64, split: &MagicSplit) -> PowerShares {
    if power <= 0 {
        return PowerShares {
            mana: 0,
            research: 0,
            skill: 0,
        };
    }
    let half_up = |pct: i64| -> i64 {
        ((i128::from(power) * i128::from(pct) + i128::from(SPLIT_TOTAL / 2))
            / i128::from(SPLIT_TOTAL)) as i64
    };
    let mut mana = half_up(split.mana);
    let mut skill = half_up(split.skill);
    let mut research = power - mana - skill;
    if research < 0 {
        // Both halves rounded up past the power (1 point, 50% and 50%): skill gives back the unit.
        skill += research;
        research = 0;
    }
    if split.research == 0 && research > 0 {
        if split.skill == 0 {
            mana += research;
        } else {
            skill += research;
        }
        research = 0;
    }
    PowerShares {
        mana,
        research,
        skill,
    }
}

/// The improvement points a casting skill of `n` needs in total (ECO-10): `N × (N − 1) + 1`, so
/// skill 11 at 111 and skill 12 at 133. Skill 0 needs nothing.
pub fn points_for_skill(n: i64) -> i64 {
    if n <= 0 {
        return 0;
    }
    n * (n - 1) + 1
}

/// A share scaled by a whole percentage, rounded down (ECO-09 Mana Well ×125%, ECO-10
/// Grand Magus ×150% of the points invested). `None` if the product overflows.
pub fn scale_pct(value: i64, pct: i64) -> Option<i64> {
    let scaled = i128::from(value) * i128::from(pct) / 100;
    i64::try_from(scaled).ok()
}

/// The casting skill a wizard starts with (ECO-10, SET-16): 2 per spellbook, plus the wizard_traits'
/// skill bonus (Grand Magus +10). Never below 0.
pub fn starting_skill(books: i64, skill_bonus: i64) -> i64 {
    (books.saturating_mul(2).saturating_add(skill_bonus)).max(0)
}

/// The casting skill that `points` improvement points reach (ECO-10): the largest N whose
/// threshold is at or below `points`. Found by binary search, so large totals stay cheap.
pub fn skill_of(points: i64) -> i64 {
    if points <= 0 {
        return 0;
    }
    // The threshold grows as N², so no N above sqrt(i64::MAX) can be reached by an i64 total.
    let (mut lo, mut hi) = (0i64, 3_037_000_000i64);
    while lo < hi {
        let mid = lo + (hi - lo + 1) / 2;
        let need = i128::from(mid) * i128::from(mid - 1) + 1;
        if need <= i128::from(points) {
            lo = mid;
        } else {
            hi = mid - 1;
        }
    }
    lo
}

/// The gold-to-mana ratio of Alchemy from the ruleset (ECO-12): gold per mana, 2 without the
/// wizard_trait and 1 with it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AlchemyRules {
    pub gold_per_mana: i64,
    pub wizard_trait_gold_per_mana: i64,
}

/// The gold per mana a wizard pays under `rules`, given whether it has the Alchemy wizard_trait.
pub fn gold_per_mana(rules: AlchemyRules, wizard_trait: bool) -> i64 {
    if wizard_trait {
        rules.wizard_trait_gold_per_mana
    } else {
        rules.gold_per_mana
    }
}

/// Whether a wizard has the Alchemy wizard_trait (its option is set to true).
pub fn has_alchemy_wizard_trait(options: &alloc::collections::BTreeMap<String, OptionValue>) -> bool {
    matches!(options.get(ALCHEMY_WIZARD_TRAIT), Some(OptionValue::Bool(true)))
}

pub(crate) struct SetSplitCmd;
pub(crate) struct SetLockCmd;
pub(crate) struct AlchemyCmd;
pub(crate) struct ResearchPickCmd;

fn own_wizard(s: &GameState, seat: SeatId, wizard: u32) -> Result<(), Reject> {
    let row = s
        .wizards
        .get(&WizardId(wizard))
        .ok_or(Reject::UnknownWizard(wizard))?;
    if row.seat != seat {
        return Err(Reject::NotYourWizard(wizard));
    }
    Ok(())
}

fn slider_of(name: &str) -> Result<Slider, Reject> {
    Slider::parse(name).ok_or_else(|| Reject::UnknownMagicSlider(name.into()))
}

fn split_refusal(e: SplitError, slider: Slider) -> Reject {
    match e {
        SplitError::OutOfRange => Reject::ShareOutOfRange,
        SplitError::Locked(_) => Reject::SliderLocked(slider.name().into()),
        SplitError::NoFreeSlider => Reject::NoFreeSlider,
    }
}

impl CommandHandler for SetSplitCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::MagicSetSplit {
            wizard,
            slider,
            share,
        } = cmd
        else {
            unreachable!("dispatched by `handler`")
        };
        own_wizard(s, seat, *wizard)?;
        let slider = slider_of(slider)?;
        let row = s
            .wizards
            .get(&WizardId(*wizard))
            .ok_or(Reject::UnknownWizard(*wizard))?;
        row.split
            .moved(slider, *share)
            .map_err(|e| split_refusal(e, slider))?;
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::MagicSetSplit {
            wizard,
            slider,
            share,
        } = cmd
        else {
            unreachable!("dispatched by `handler`")
        };
        let slider = slider_of(slider)?;
        let current = tx
            .state()
            .wizards
            .get(&WizardId(*wizard))
            .ok_or(Reject::UnknownWizard(*wizard))?
            .split;
        let next = current
            .moved(slider, *share)
            .map_err(|e| split_refusal(e, slider))?;
        WizardWriter::new(tx, WizardId(*wizard)).set_split(next);
        Ok(alloc::vec![(
            EventKind::MagicSplitSet {
                wizard: *wizard,
                mana: next.mana,
                research: next.research,
                skill: next.skill,
            },
            Visibility::Owner(WizardId(*wizard)),
        )])
    }
}

impl CommandHandler for SetLockCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::MagicSetLock { wizard, slider, .. } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        own_wizard(s, seat, *wizard)?;
        slider_of(slider)?;
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::MagicSetLock {
            wizard,
            slider,
            locked,
        } = cmd
        else {
            unreachable!("dispatched by `handler`")
        };
        let slider = slider_of(slider)?;
        let current = tx
            .state()
            .wizards
            .get(&WizardId(*wizard))
            .ok_or(Reject::UnknownWizard(*wizard))?
            .split;
        let next = current.with_lock(slider, *locked);
        WizardWriter::new(tx, WizardId(*wizard)).set_split(next);
        Ok(alloc::vec![(
            EventKind::MagicSplitSet {
                wizard: *wizard,
                mana: next.mana,
                research: next.research,
                skill: next.skill,
            },
            Visibility::Owner(WizardId(*wizard)),
        )])
    }
}

impl CommandHandler for AlchemyCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::AlchemyConvert {
            wizard,
            from,
            amount,
        } = cmd
        else {
            unreachable!("dispatched by `handler`")
        };
        own_wizard(s, seat, *wizard)?;
        alchemy_plan(s, *wizard, from, *amount)?;
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::AlchemyConvert {
            wizard,
            from,
            amount,
        } = cmd
        else {
            unreachable!("dispatched by `handler`")
        };
        let (spent, made) = alchemy_plan(tx.state(), *wizard, from, *amount)?;
        let row = tx
            .state()
            .wizards
            .get(&WizardId(*wizard))
            .ok_or(Reject::UnknownWizard(*wizard))?;
        let (gold, mana) = (row.gold, row.mana);
        let mut w = WizardWriter::new(tx, WizardId(*wizard));
        if from == "gold" {
            w.set_gold(gold - spent);
            w.set_mana(mana.checked_add(made).ok_or(Reject::Overflow)?);
        } else {
            w.set_mana(mana - spent);
            w.set_gold(gold.checked_add(made).ok_or(Reject::Overflow)?);
        }
        Ok(alloc::vec![(
            EventKind::AlchemyConverted {
                wizard: *wizard,
                from: from.clone(),
                spent,
                made,
            },
            Visibility::Owner(WizardId(*wizard)),
        )])
    }
}

/// What an Alchemy conversion costs and makes: `(spent, made)`, the amount taken from the source
/// currency and the amount added to the other. Gold converts at the ruleset ratio, rounding the mana down; the gold that
/// makes no whole mana is not charged. Mana converts to gold at the same ratio (ECO-12).
fn alchemy_plan(s: &GameState, wizard: u32, from: &str, amount: i64) -> Result<(i64, i64), Reject> {
    let rules = s.ruleset().alchemy.ok_or(Reject::NoRules)?;
    let row = s
        .wizards
        .get(&WizardId(wizard))
        .ok_or(Reject::UnknownWizard(wizard))?;
    if amount <= 0 {
        return Err(Reject::NothingToConvert);
    }
    let ratio = gold_per_mana(rules, has_alchemy_wizard_trait(&row.options));
    match from {
        "gold" => {
            let made = amount / ratio;
            if made == 0 {
                return Err(Reject::NothingToConvert);
            }
            let spent = made * ratio;
            if row.gold < spent {
                return Err(Reject::InsufficientGold {
                    price: spent,
                    gold: row.gold,
                });
            }
            Ok((spent, made))
        }
        "mana" => {
            if row.mana < amount {
                return Err(Reject::InsufficientMana {
                    price: amount,
                    mana: row.mana,
                });
            }
            let made = amount / ratio;
            if made == 0 {
                return Err(Reject::NothingToConvert);
            }
            let spent = made * ratio;
            Ok((spent, made))
        }
        other => Err(Reject::UnknownResource(other.into())),
    }
}

impl CommandHandler for ResearchPickCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::ResearchPick { wizard, spell } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        own_wizard(s, seat, *wizard)?;
        let row = s
            .wizards
            .get(&WizardId(*wizard))
            .ok_or(Reject::UnknownWizard(*wizard))?;
        if row.researching.is_some() {
            return Err(Reject::AlreadyResearching);
        }
        if !row.offered.contains(spell) {
            return Err(Reject::NotOffered(spell.clone()));
        }
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::ResearchPick { wizard, spell } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        WizardWriter::new(tx, WizardId(*wizard)).set_researching(Some(spell.clone()));
        Ok(alloc::vec![(
            EventKind::ResearchSet {
                wizard: *wizard,
                spell: spell.clone(),
            },
            Visibility::Owner(WizardId(*wizard)),
        )])
    }
}

/// The `Meta::accumulators` key prefix of the extra mana a wizard put into the overland cast it
/// started (MAG-08, T-829c): `cast.extra.{wizard}`. Missing while zero.
pub const EXTRA_MANA_PREFIX: &str = "cast.extra.";

/// The accumulator key of a wizard's extra casting mana.
pub fn extra_mana_key(wizard: u32) -> alloc::string::String {
    alloc::format!("{EXTRA_MANA_PREFIX}{wizard}")
}

/// The extra mana a wizard added to the overland cast in progress (zero when none).
pub fn extra_mana(s: &GameState, wizard: u32) -> i64 {
    s.meta()
        .accumulators
        .get(&extra_mana_key(wizard))
        .copied()
        .unwrap_or(0)
}

/// Sets (or clears, when `extra <= 0`) the extra mana a wizard added to an overland cast.
pub fn set_extra_mana(tx: &mut Tx, wizard: u32, extra: i64) {
    let key = extra_mana_key(wizard);
    let mut all = tx.state().meta().accumulators.clone();
    let had = all.contains_key(&key);
    if extra > 0 {
        all.insert(key, extra);
    } else {
        all.remove(&key);
    }
    if extra > 0 || had {
        crate::state::MetaWriter::new(tx, ()).set_accumulators(all);
    }
}

/// Starts an overland cast (MAG-09, T-083). The core only knows the spell is the wizard's; the
/// cost is content, read by the `core:spellCasting` phase.
pub struct SpellCastCmd;

impl CommandHandler for SpellCastCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::SpellCast {
            wizard,
            spell,
            extra_mana,
        } = cmd
        else {
            unreachable!("dispatched by `handler`")
        };
        own_wizard(s, seat, *wizard)?;
        let row = s
            .wizards
            .get(&WizardId(*wizard))
            .ok_or(Reject::UnknownWizard(*wizard))?;
        if row.casting.is_some() {
            return Err(Reject::AlreadyCasting);
        }
        if !row.known.contains(spell) {
            return Err(Reject::NotKnown(spell.clone()));
        }
        if crate::conquest::is_banished(s, WizardId(*wizard))
            && !crate::conquest::may_cast_banished(s, spell)
        {
            return Err(Reject::Banished(spell.clone()));
        }
        if !crate::conquest::is_banished(s, WizardId(*wizard))
            && crate::conquest::may_cast_banished(s, spell)
        {
            return Err(Reject::InvalidOption("not-banished".into()));
        }
        if s.ruleset()
            .forge
            .as_ref()
            .is_some_and(|f| f.grants.contains(spell))
        {
            return Err(Reject::InvalidOption("use-item-crafting".into()));
        }
        if !s.ruleset().overland_spell_costs.is_empty()
            && !s.ruleset().overland_spell_costs.contains_key(spell)
        {
            return Err(Reject::NoOverlandSpell(spell.clone()));
        }
        if *extra_mana > 0
            && !s.ruleset().overland_spell_costs.is_empty()
            && !s.ruleset().overland_variable_spells.contains(spell)
        {
            return Err(Reject::Unsupported);
        }
        if s.enchantments.iter().any(|(_, e)| {
            e.target == crate::state::TargetRef::World
                && e.caster == WizardId(*wizard)
                && e.record == *spell
        }) {
            return Err(Reject::AlreadyInEffect(spell.clone()));
        }
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::SpellCast {
            wizard,
            spell,
            extra_mana,
        } = cmd
        else {
            unreachable!("dispatched by `handler`")
        };
        let mut events = Vec::new();
        // The ultimate spell's start is announced to every wizard here, at the start command
        // (MAG-18, T-087c), not on the first casting turn.
        let ultimate = &tx.state().ruleset().ultimate_record;
        if !ultimate.is_empty()
            && spell == ultimate
            && crate::conquest::magic_victor(tx.state()).is_none()
        {
            events.push((
                EventKind::UltimateCastStarted {
                    wizard: *wizard,
                    spell: spell.clone(),
                },
                Visibility::All,
            ));
        }
        // Extra mana for a variable spell (MAG-08, T-829c). Written (or cleared) at every start, so
        // a stale value from an earlier cast is never read.
        set_extra_mana(tx, *wizard, i64::from(*extra_mana));
        let mut writer = WizardWriter::new(tx, WizardId(*wizard));
        writer.set_casting(Some(spell.clone()));
        writer.set_cast_spent(0);
        events.push((
            EventKind::SpellCastStarted {
                wizard: *wizard,
                spell: spell.clone(),
            },
            Visibility::Owner(WizardId(*wizard)),
        ));
        Ok(events)
    }
}

/// Cancels the overland cast in progress (MAG-09, T-083). The mana spent stays spent.
pub struct SpellCancelCmd;

impl CommandHandler for SpellCancelCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::SpellCancel { wizard } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        own_wizard(s, seat, *wizard)?;
        let row = s
            .wizards
            .get(&WizardId(*wizard))
            .ok_or(Reject::UnknownWizard(*wizard))?;
        let Some(ref casting) = row.casting else {
            return Err(Reject::NotCasting);
        };
        if crate::conquest::is_banished(s, WizardId(*wizard))
            && crate::conquest::may_cast_banished(s, casting)
        {
            return Err(Reject::InvalidOption("cannot-cancel-return".into()));
        }
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::SpellCancel { wizard } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let id = WizardId(*wizard);
        let row = tx
            .state()
            .wizards
            .get(&id)
            .cloned()
            .ok_or(Reject::UnknownWizard(*wizard))?;
        let Some(spell) = row.casting.clone() else {
            return Err(Reject::NotCasting);
        };
        crate::targeting::close_for(tx, id);
        set_extra_mana(tx, *wizard, 0);
        crate::forge::discard_pending(tx, id);
        let mut writer = WizardWriter::new(tx, id);
        writer.set_casting(None);
        writer.set_cast_spent(0);
        Ok(alloc::vec![(
            EventKind::SpellCastCancelled {
                wizard: *wizard,
                spell,
                spent: row.cast_spent,
            },
            Visibility::All,
        )])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn split(mana: i64, research: i64, skill: i64) -> MagicSplit {
        MagicSplit {
            mana,
            research,
            skill,
            ..MagicSplit::default()
        }
    }

    #[test]
    fn default_split_is_33_34_33_and_adds_up() {
        let d = MagicSplit::default();
        assert_eq!((d.mana, d.research, d.skill), (330, 340, 330));
        assert_eq!(d.mana + d.research + d.skill, SPLIT_TOTAL);
    }

    #[test]
    fn locked_research_and_moved_mana_change_skill_only() {
        // AT-ECO-08: lock Research, move Mana; Skill takes the difference, Research stays.
        let s = split(330, 340, 330).with_lock(Slider::Research, true);
        let moved = s.moved(Slider::Mana, 500).unwrap();
        assert_eq!(moved.mana, 500);
        assert_eq!(moved.research, 340);
        assert_eq!(moved.skill, 160);
    }

    #[test]
    fn moving_a_share_with_both_others_free_keeps_the_total() {
        let s = split(330, 340, 330);
        let moved = s.moved(Slider::Mana, 600).unwrap();
        assert_eq!(moved.mana + moved.research + moved.skill, SPLIT_TOTAL);
        assert_eq!(moved.mana, 600);
    }

    #[test]
    fn a_locked_slider_refuses_to_move() {
        let s = split(330, 340, 330).with_lock(Slider::Mana, true);
        assert_eq!(
            s.moved(Slider::Mana, 100),
            Err(SplitError::Locked(Slider::Mana))
        );
    }

    #[test]
    fn with_every_other_share_locked_only_a_full_total_is_accepted() {
        let s = split(500, 0, 500)
            .with_lock(Slider::Research, true)
            .with_lock(Slider::Skill, true);
        assert_eq!(s.moved(Slider::Mana, 400), Err(SplitError::NoFreeSlider));
        assert_eq!(s.moved(Slider::Mana, 1001), Err(SplitError::OutOfRange));
        // Moving to exactly what the locked shares leave is the only accepted value.
        let s = split(0, 0, 1000)
            .with_lock(Slider::Research, true)
            .with_lock(Slider::Skill, true);
        assert_eq!(s.moved(Slider::Mana, 0), Ok(s));
        assert_eq!(s.moved(Slider::Mana, 500), Err(SplitError::OutOfRange));
    }

    #[test]
    fn split_power_gives_the_whole_power_away() {
        let shares = split_power(50, &split(1000, 0, 0));
        assert_eq!(
            shares,
            PowerShares {
                mana: 50,
                research: 0,
                skill: 0
            }
        );
        let odd = split_power(7, &MagicSplit::default());
        assert_eq!(odd.mana + odd.research + odd.skill, 7);
        assert_eq!(
            split_power(-3, &MagicSplit::default()),
            PowerShares {
                mana: 0,
                research: 0,
                skill: 0
            }
        );
    }

    #[test]
    fn split_power_rounds_mana_and_skill_half_up_and_research_takes_the_rest() {
        // 7 at 33/34/33: mana 2.31 -> 2, skill 2.31 -> 2, research the rest (3).
        assert_eq!(
            split_power(7, &split(330, 340, 330)),
            PowerShares {
                mana: 2,
                research: 3,
                skill: 2
            }
        );
        // 5 at 50% mana: 2.5 rounds up to 3 (standard), research and skill take 2 and 0.
        assert_eq!(split_power(5, &split(500, 500, 0)).mana, 3);
        // One point at 50% mana and 50% skill: both halves round up, so skill gives the unit back.
        assert_eq!(
            split_power(1, &split(500, 0, 500)),
            PowerShares {
                mana: 1,
                research: 0,
                skill: 0
            }
        );
    }

    #[test]
    fn a_zero_research_share_hands_its_remainder_to_mana_or_skill() {
        // Research 0 and skill 0: the remainder is mana (standard research_ratio == 0 branch).
        let none = split_power(10, &split(700, 0, 0));
        assert_eq!((none.mana, none.research, none.skill), (10, 0, 0));
        // Research 0 with skill set: the remainder goes to skill (3 + 3 rounded, 4 left over).
        let shares = split_power(10, &split(300, 0, 300));
        assert_eq!((shares.mana, shares.research, shares.skill), (3, 0, 7));
    }

    #[test]
    fn skill_thresholds_match_at_eco_10() {
        // AT-ECO-10: skill 11 at 111 points, still 11 at 132, 12 at 133.
        assert_eq!(skill_of(110), 10);
        assert_eq!(skill_of(111), 11);
        assert_eq!(skill_of(132), 11);
        assert_eq!(skill_of(133), 12);
        assert_eq!(points_for_skill(11), 111);
        assert_eq!(points_for_skill(12), 133);
        assert_eq!(skill_of(0), 0);
        assert_eq!(skill_of(1), 1);
    }

    #[test]
    fn skill_of_stays_exact_for_large_totals() {
        let n = 3_000_000_000i64;
        assert_eq!(skill_of(points_for_skill(n)), n);
        assert_eq!(skill_of(points_for_skill(n) - 1), n - 1);
    }

    #[test]
    fn alchemy_ratio_is_two_to_one_and_one_to_one_with_the_wizard_trait() {
        let rules = AlchemyRules {
            gold_per_mana: 2,
            wizard_trait_gold_per_mana: 1,
        };
        assert_eq!(gold_per_mana(rules, false), 2);
        assert_eq!(gold_per_mana(rules, true), 1);
        assert_eq!(100 / gold_per_mana(rules, false), 50);
        assert_eq!(100 / gold_per_mana(rules, true), 100);
    }
}
