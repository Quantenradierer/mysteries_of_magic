//! Effects, the entities that hold them, and the scopes that decide who they reach (architecture
//! §5, "Stats: every number is a query" and "Collecting and ordering modifiers").
//!
//! An effect is data. Content (T-019) builds these values; the index (`index.rs`) decides which
//! are live for a subject and turns them into `Modifier`s for `Rules::stat` or tags for `has_tag`.

use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{CityId, SiteId, UnitId, WizardId};

use alloc::string::String;
use alloc::vec::Vec;

use crate::expr::Expr;
use crate::{ContentId, GroupId, HookId, I18nKey, Op, Phase, StatId};

/// An ability or immunity tag, such as first strike. Numbers come from content, as stat IDs do.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct TagId(pub u32);

/// The entity an effect is attached to, or the subject a stat is queried for.
///
/// A unit's effects reach its owner through `Owner` and `OwnerUnits`, so a unit carries its owner.
/// Cities, battles and sites have no holder yet; their scopes arrive with their tickets.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Holder {
    World,
    Wizard(WizardId),
    Unit {
        id: UnitId,
        owner: WizardId,
    },
    /// A city and its owner. Added with T-084a for city enchantments; `Scope::Self_` reaches it.
    City {
        id: CityId,
        owner: WizardId,
    },
    /// A site (a node, tower or lair) with no owner of its own. Added with T-084d for node drain;
    /// `Scope::Self_` reaches it.
    Site(SiteId),
}

/// Which subjects an effect reaches (architecture §5). The index refuses variants that need data
/// the rules crate does not have yet (see `ProviderError::UnsupportedScope`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Scope {
    /// The holder itself.
    Self_,
    /// The target of a battle or spell. Needs battle data.
    Target,
    /// The wizard who owns the subject (a unit or city subject).
    Owner,
    /// Units of the holder's owner, including the holder when it is a unit.
    OwnerUnits,
    /// Cities of the owner, including the holder when it is a city.
    OwnerCities,
    /// Every wizard.
    AllWizards,
    /// Every wizard except the holder's wizard.
    OtherWizards,
    /// Every unit.
    AllUnits,
    /// Units in the same battle side. Needs battle data.
    Side,
    /// Units on the opposing battle side. Needs battle data.
    EnemySide,
    /// Units or cities near the holder. Needs map and battle data.
    Aura,
    /// Whatever the subject is: a world effect does not depend on its subject.
    World,
}

/// One effect as content describes it. `key` is the content ID the effect came from; its label
/// and source rank are registered with the index and rules.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Effect {
    Modifier {
        key: ContentId,
        stat: StatId,
        scope: Scope,
        /// A boolean condition over the caller's context. `None` is always true.
        when: Option<Expr>,
        phase: Phase,
        priority: i16,
        op: Op,
        operand: Fx,
        group: Option<GroupId>,
        round: Option<Rounding>,
    },
    Grant {
        key: ContentId,
        tag: TagId,
        scope: Scope,
        when: Option<Expr>,
    },
    /// Runs `actions` when hook `on` is raised for a subject that `scope` reaches and `when`
    /// holds (architecture §5, "Hooks"). Triggers on one hook run in the total order of
    /// `EffectIndex::raise`. Actions act on the holder the trigger is attached to.
    Trigger {
        key: ContentId,
        on: HookId,
        scope: Scope,
        priority: i16,
        when: Option<Expr>,
        actions: Vec<Action>,
    },
    /// Forbids the command named `command` with `reason` while `when` holds, whoever holds the
    /// effect (architecture §5, "Restrict"). `EffectIndex::restriction` only reads; the caller
    /// rejects the command before it writes. Restrictions are not scoped to a subject.
    Restrict {
        key: ContentId,
        command: String,
        when: Option<Expr>,
        reason: I18nKey,
    },
}

/// A declarative action (architecture §5, "Hooks"). Amounts are expressions that must evaluate
/// to integers; a rational is refused, never rounded. Content references are content IDs.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Action {
    Adjust {
        resource: ContentId,
        amount: Expr,
    },
    Damage {
        amount: Expr,
    },
    Heal {
        amount: Expr,
    },
    AddEnchantment(ContentId),
    RemoveEnchantment(ContentId),
    SpawnUnit(ContentId),
    ChangeTerrain(ContentId),
    EndCondition(ContentId),
    Emit(String),
    /// Opens a decision for the seat of the holder's wizard (architecture §3, "Decisions inside a
    /// command"). The rule pauses: later actions of the same trigger do not run until `Decide`.
    OpenDecision {
        kind: String,
        options: Vec<String>,
        default: String,
    },
    /// Draws one roll from the named stream with `percent` (an integer, clamped to 0..=100 by the
    /// sink) and runs `then` or `otherwise`.
    Chance {
        stream: String,
        percent: Expr,
        then: Vec<Action>,
        otherwise: Vec<Action>,
    },
}
