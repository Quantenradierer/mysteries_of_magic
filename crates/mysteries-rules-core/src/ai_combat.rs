//! The weights of the combat AI's spell scoring (CMB-29, T-094a1; standard `combat spell AI`): the
//! `combat` block of the `aiProfile` record, read by `mysteries_persist::setup::ai_combat_profile`. The
//! scoring itself runs in `mysteries-ai`; this crate holds the data so the content loader can build it.
//! Every number is content: a default profile has all weights 0, so an AI with none casts nothing.

/// The spell scoring weights of one AI profile. See `AiCombat` in `mysteries-modhost` for the meaning of
/// each field.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct CombatProfile {
    pub damage: i64,
    pub kill: i64,
    pub buff: i64,
    pub debuff: i64,
    pub ability: i64,
    pub battlefield: i64,
    pub summon: i64,
    pub mana: i64,
    pub defending_pct: i64,
    pub damaged_pct: i64,
    pub min_score: i64,
}
