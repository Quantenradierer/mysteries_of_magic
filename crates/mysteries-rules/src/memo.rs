//! Stat memo cache (architecture §2, "Change notification"; T-116b).
//!
//! A memo stores evaluated stats keyed by the stat and its whole [`StatCtx`]. Because the key is
//! every input the evaluation reads, a hit always equals a fresh [`Rules::stat`] call. What the
//! memo adds is invalidation: each entry records the state it was read from as [`Deps`] bits,
//! and [`StatMemo::invalidate`] drops the entries whose bits a patch touched. A memo is only valid
//! for the [`Rules`] it was filled from; build a new memo after the rules change.

use alloc::collections::BTreeMap;

use crate::{Rules, StatCtx, StatId};
use mysteries_std::fixed::Fx;

/// The state a memo entry was read from: one bit per table or map layer, chosen by the caller.
/// This crate never interprets the bits.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Deps(pub u32);

impl Deps {
    /// No state read: such an entry is never invalidated.
    pub const NONE: Deps = Deps(0);

    /// The union of two dependency sets.
    pub const fn union(self, other: Deps) -> Deps {
        Deps(self.0 | other.0)
    }

    /// Whether the two sets share a bit.
    pub const fn intersects(self, other: Deps) -> bool {
        self.0 & other.0 != 0
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct Entry {
    value: Fx,
    deps: Deps,
}

/// Evaluated stats, keyed by stat ID and then by context.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct StatMemo {
    entries: BTreeMap<StatId, BTreeMap<StatCtx, Entry>>,
}

impl StatMemo {
    /// An empty memo.
    pub fn new() -> StatMemo {
        StatMemo::default()
    }

    /// The number of cached evaluations.
    pub fn len(&self) -> usize {
        self.entries.values().map(BTreeMap::len).sum()
    }

    /// Whether nothing is cached.
    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    /// Drop every entry that read any state in `touched`. Returns how many were dropped.
    pub fn invalidate(&mut self, touched: Deps) -> usize {
        let before = self.len();
        for contexts in self.entries.values_mut() {
            contexts.retain(|_, entry| !entry.deps.intersects(touched));
        }
        self.entries.retain(|_, contexts| !contexts.is_empty());
        before - self.len()
    }

    /// Drop everything.
    pub fn clear(&mut self) {
        self.entries.clear();
    }
}

impl Rules {
    /// Evaluate `id` in `ctx` through `memo` (see the module notes). `deps` names the state the
    /// caller read to build `ctx`; it is stored with a new entry and used by
    /// [`StatMemo::invalidate`]. A hit returns the cached value without evaluating.
    pub fn stat_memo(&self, memo: &mut StatMemo, id: StatId, ctx: &StatCtx, deps: Deps) -> Fx {
        if let Some(entry) = memo.entries.get(&id).and_then(|contexts| contexts.get(ctx)) {
            return entry.value;
        }
        let value = self.stat(id, ctx);
        memo.entries
            .entry(id)
            .or_default()
            .insert(ctx.clone(), Entry { value, deps });
        value
    }
}
