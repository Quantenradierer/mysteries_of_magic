//! The turn pipeline as data (architecture §7, "Core turn pipeline"): an ordered list of named
//! phases. Each phase names the rule function that runs it (registered in `mysteries-core`). Mods insert
//! phases with `before` or `after` anchors, as they insert patches.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::PhaseRules;
use serde::{Deserialize, Serialize};

/// The host's autosave checkpoint (SYS-04, T-054). A phase with this ID and no rule is not a
/// `SysPhase`: the host takes the Continue save there and logs it as `Input::Autosave`.
pub const AUTOSAVE: &str = "autosave";

/// One phase as written in content. The base list has no anchors; a mod phase names exactly one.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PhaseDef {
    /// The phase's ID. Its event is `phase.<id>`.
    pub id: String,
    /// The rule function that runs it, by its registered name. A window phase has none.
    #[serde(default)]
    pub rule: String,
    /// A window (T-023a): the host opens it and waits for the AI seats (`ControllerKind::Ai`) to
    /// act and finish, instead of running a `SysPhase`.
    #[serde(default, skip_serializing_if = "is_false")]
    pub window: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub before: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub after: Option<String>,
}

/// Why a pipeline does not build.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum PipelineError {
    /// Two phases share an ID.
    Duplicate(String),
    /// A base phase names an anchor; only mod phases are inserted.
    AnchoredBase(String),
    /// A mod phase names no anchor, or both.
    BadAnchor(String),
    /// A window phase names a rule; a window runs none.
    WindowRule(String),
    /// A mod phase's anchor is not in the pipeline when it is inserted.
    UnknownAnchor { phase: String, anchor: String },
    /// A neutral rule names a phase that is not a window.
    NotAWindow(String),
    /// A phase names a rule function the game's registry does not hold.
    UnknownRule { phase: String, rule: String },
}

/// The ordered phases of one end of turn.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct TurnPipeline {
    phases: Vec<PhaseDef>,
    /// The neutral rule each window runs after its AI seats, by window ID.
    neutral: BTreeMap<String, String>,
}

impl TurnPipeline {
    /// Builds the pipeline: `base` in order, then each mod phase inserted at its anchor, in the
    /// order the mods list them. A phase can anchor on one inserted before it, not after.
    pub fn build(base: &[PhaseDef], mods: &[PhaseDef]) -> Result<Self, PipelineError> {
        let mut phases: Vec<PhaseDef> = Vec::new();
        for def in base {
            if def.before.is_some() || def.after.is_some() {
                return Err(PipelineError::AnchoredBase(def.id.clone()));
            }
            check_window(def)?;
            push_unique(&mut phases, def)?;
        }
        for def in mods {
            check_window(def)?;
            // Before the anchor, or just after it.
            let (offset, anchor) = match (&def.before, &def.after) {
                (Some(anchor), None) => (0, anchor),
                (None, Some(anchor)) => (1, anchor),
                _ => return Err(PipelineError::BadAnchor(def.id.clone())),
            };
            let index = phases.iter().position(|p| p.id == *anchor).ok_or_else(|| {
                PipelineError::UnknownAnchor {
                    phase: def.id.clone(),
                    anchor: anchor.clone(),
                }
            })?;
            if phases.iter().any(|p| p.id == def.id) {
                return Err(PipelineError::Duplicate(def.id.clone()));
            }
            phases.insert(index + offset, def.clone());
        }
        Ok(Self {
            phases,
            neutral: BTreeMap::new(),
        })
    }

    /// Gives a window its neutral rule: once the AI seats have finished, the host runs
    /// this rule as one logged phase inside the window, and the window closes after it. The
    /// window must be in the pipeline.
    pub fn with_neutral(mut self, window: &str, rule: &str) -> Result<Self, PipelineError> {
        let phase = self.phases.iter().find(|p| p.id == window);
        match phase {
            Some(def) if def.window => {
                self.neutral.insert(window.into(), rule.into());
                Ok(self)
            }
            _ => Err(PipelineError::NotAWindow(window.into())),
        }
    }

    /// The neutral rule of a window, if it has one.
    pub fn neutral_rule(&self, window: &str) -> Option<&str> {
        self.neutral.get(window).map(String::as_str)
    }

    pub fn phases(&self) -> &[PhaseDef] {
        &self.phases
    }

    /// Every phase's rule must be registered in `rules`. Run it when the pipeline is loaded, so an
    /// unknown name is a load error rather than a refused phase mid-game. Window phases and host
    /// phases (no rule: the autosave checkpoint) name no rule and are skipped.
    pub fn check_rules(&self, rules: &PhaseRules) -> Result<(), PipelineError> {
        for def in self
            .phases
            .iter()
            .filter(|d| !d.window && !d.rule.is_empty())
        {
            if rules.get(&def.rule).is_none() {
                return Err(PipelineError::UnknownRule {
                    phase: def.id.clone(),
                    rule: def.rule.clone(),
                });
            }
        }
        for (window, rule) in &self.neutral {
            if rules.get(rule).is_none() {
                return Err(PipelineError::UnknownRule {
                    phase: window.clone(),
                    rule: rule.clone(),
                });
            }
        }
        Ok(())
    }
}

fn check_window(def: &PhaseDef) -> Result<(), PipelineError> {
    if def.window && !def.rule.is_empty() {
        return Err(PipelineError::WindowRule(def.id.clone()));
    }
    Ok(())
}

fn is_false(value: &bool) -> bool {
    !*value
}

fn push_unique(phases: &mut Vec<PhaseDef>, def: &PhaseDef) -> Result<(), PipelineError> {
    if phases.iter().any(|p| p.id == def.id) {
        return Err(PipelineError::Duplicate(def.id.clone()));
    }
    phases.push(def.clone());
    Ok(())
}
