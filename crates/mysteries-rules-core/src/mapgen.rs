//! Map generators (architecture §9, "Map generators"; design). The slice generator makes one
//! east–west wrapping plane of land blobs on ocean, from the `mapgen` RNG stream only.

use alloc::collections::BTreeMap;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_core::{GameState, Reject, Tx};
use mysteries_map::{LayerKey, TileRef, MAX_HEIGHT, MAX_WIDTH};
use mysteries_rules::Rules;
use mysteries_std::hash::state_hash;
use schemars::JsonSchema;
use serde::Deserialize;
use serde_json::Value;

use crate::world_mapgen::CapitalRules;

/// The RNG stream every generator draws from (architecture §9: "on the `mapgen` stream only").
pub const MAPGEN_STREAM: &str = "mapgen";
/// Key of the one `mapgen` stream. A seed shared by two games gives the same stream.
const MAPGEN_KEY: u64 = 0;

/// Why a generator refused. A refusal leaves the state unchanged when run through
/// `mysteries_core::tx::transact`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum GenError {
    /// The params do not parse, or a value is out of range. The text says which.
    Params(String),
    /// The map does not have one plane of the size the params ask for.
    PlaneMismatch { width: u16, height: u16 },
    /// The plane must wrap east–west and not north–south (WLD-02).
    NotEastWestWrap,
    /// The ocean and land terrains are not a valid set (land is empty, or contains the ocean).
    Terrains,
    /// The land share could not be reached on this plane.
    Unreachable,
    /// The site kinds do not fit the map: no node or tower kind, a tower on ocean, or a node kind
    /// whose planes do not match the map (T-059, design).
    Sites,
    /// A `Tx` write was refused.
    Write(Reject),
}

impl From<Reject> for GenError {
    fn from(reject: Reject) -> Self {
        GenError::Write(reject)
    }
}

/// A map generator (architecture §9). Params are JSON from setup and are checked against
/// `params_schema`. Rules are read-only; every change goes through `tx`, so the caller runs the
/// generator inside `mysteries_core::tx::transact`.
pub trait MapGenerator {
    fn id(&self) -> &'static str;
    fn params_schema(&self) -> schemars::Schema;
    /// Report percent progress to `progress`, ending at 100.
    fn generate(
        &self,
        params: &Value,
        rules: &Rules,
        tx: &mut Tx,
        progress: &mut dyn FnMut(u8),
    ) -> Result<(), GenError>;

    /// Runs `generate` and returns the names of the steps that ran, in order (T-058a, design).
    /// A generator without named steps returns none.
    fn generate_steps(
        &self,
        params: &Value,
        rules: &Rules,
        tx: &mut Tx,
        progress: &mut dyn FnMut(u8),
    ) -> Result<Vec<&'static str>, GenError> {
        self.generate(params, rules, tx, progress)
            .map(|()| Vec::new())
    }

    /// The capital site rules the setup applies (WLD-27, T-060). Default: none beyond the minimum
    /// distance the setup asks for.
    fn capital_rules(&self) -> CapitalRules {
        CapitalRules::default()
    }

    /// Terrain food in tenths by terrain layer code, used to enforce `capital_rules().site_min`
    /// as actual city max size (`sum(food_tenths) / 20 >= site_min`). Empty falls back to
    /// counting non-ocean squares.
    fn terrain_food(&self) -> BTreeMap<u8, i64> {
        BTreeMap::new()
    }

    /// The steps that run after the wizard capitals (WLD-23: neutral cities, specials, rivers).
    /// Returns their names in order. Default: none.
    fn generate_after_capitals(
        &self,
        _rules: &Rules,
        _tx: &mut Tx,
    ) -> Result<Vec<&'static str>, GenError> {
        Ok(Vec::new())
    }
}

/// Parameters of the slice generator. Each field has a default, so `{}` is a valid input.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct SliceParams {
    /// Plane width in tiles, 1 to 240.
    #[serde(default = "default_width")]
    pub width: u16,
    /// Plane height in tiles, 1 to 160.
    #[serde(default = "default_height")]
    pub height: u16,
    /// Lowest land share, in percent of the plane.
    #[serde(default = "default_land_min")]
    pub land_min_pct: u8,
    /// Highest land share, in percent of the plane. Not below `landMinPct`.
    #[serde(default = "default_land_max")]
    pub land_max_pct: u8,
}

fn default_width() -> u16 {
    30
}
fn default_height() -> u16 {
    20
}
fn default_land_min() -> u8 {
    30
}
fn default_land_max() -> u8 {
    50
}

impl SliceParams {
    fn check(&self) -> Result<(), GenError> {
        if self.width == 0 || self.width > MAX_WIDTH || self.height == 0 || self.height > MAX_HEIGHT
        {
            return Err(GenError::Params(String::from(
                "width or height out of range",
            )));
        }
        if self.land_min_pct > self.land_max_pct || self.land_max_pct > 100 {
            return Err(GenError::Params(String::from(
                "landMinPct must not exceed landMaxPct, and landMaxPct must be at most 100",
            )));
        }
        Ok(())
    }
}

/// The slice generator: ocean everywhere, then blobs of land until the land share is reached.
/// Terrain values are the caller's content codes (`ocean`, and `land` in the order given).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SliceGenerator {
    ocean: u8,
    land: Vec<u8>,
}

impl SliceGenerator {
    /// `land` must not be empty and must not contain `ocean`.
    pub fn new(ocean: u8, land: Vec<u8>) -> Result<Self, GenError> {
        if land.is_empty() || land.contains(&ocean) {
            return Err(GenError::Terrains);
        }
        Ok(Self { ocean, land })
    }
}

impl MapGenerator for SliceGenerator {
    fn id(&self) -> &'static str {
        "slice"
    }

    fn params_schema(&self) -> schemars::Schema {
        schemars::schema_for!(SliceParams)
    }

    fn generate(
        &self,
        params: &Value,
        _rules: &Rules,
        tx: &mut Tx,
        progress: &mut dyn FnMut(u8),
    ) -> Result<(), GenError> {
        let p = SliceParams::deserialize(params).map_err(|e| GenError::Params(e.to_string()))?;
        p.check()?;
        let plane = {
            let map = &tx.state().map;
            match map.planes.as_slice() {
                [plane] if plane.width == p.width && plane.height == p.height => plane.clone(),
                _ => {
                    return Err(GenError::PlaneMismatch {
                        width: p.width,
                        height: p.height,
                    })
                }
            }
        };
        if !plane.wrap_x || plane.wrap_y {
            return Err(GenError::NotEastWestWrap);
        }
        progress(0);
        for y in 0..plane.height {
            for x in 0..plane.width {
                tx.set_tile(
                    TileRef {
                        plane: plane.id,
                        x,
                        y,
                    },
                    LayerKey::Terrain,
                    u32::from(self.ocean),
                )?;
            }
        }
        progress(10);

        let total = plane.tiles();
        let span = u32::from(p.land_max_pct - p.land_min_pct) + 1;
        let pct = u32::from(p.land_min_pct) + tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, span) - 1;
        let target = total * pct / 100;
        let max_blobs = total.saturating_mul(8);
        let mut land = 0u32;
        let mut blobs = 0u32;
        while land < target {
            if blobs == max_blobs {
                return Err(GenError::Unreachable);
            }
            blobs += 1;
            let cx = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.width)) - 1;
            let cy = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.height)) - 1;
            // The blob radius grows once the search struggles (past one blob per square, T-836): a small land mass still
            // reaches its share of squares, so the land shaping succeeds on every seed.
            let radius = i32::try_from(tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 4))
                .unwrap_or(1)
                .saturating_add(i32::try_from(blobs.saturating_sub(total) / 8).unwrap_or(i32::MAX));
            let centre = TileRef {
                plane: plane.id,
                x: u16::try_from(cx).unwrap_or(0),
                y: u16::try_from(cy).unwrap_or(0),
            };
            for dy in -radius..=radius {
                for dx in -radius..=radius {
                    if land >= target || dx.abs() + dy.abs() > radius {
                        continue;
                    }
                    let Some(tile) = tx.state().map.step(centre, dx, dy) else {
                        continue;
                    };
                    let Ok(index) = tx.state().map.index(tile) else {
                        continue;
                    };
                    if tx.state().map.get(LayerKey::Terrain, index) != Some(u32::from(self.ocean)) {
                        continue;
                    }
                    let pick = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, self.land.len() as u32) - 1;
                    tx.set_tile(tile, LayerKey::Terrain, u32::from(self.land[pick as usize]))?;
                    land += 1;
                }
            }
            let share = (land * 85).checked_div(target).unwrap_or(85);
            progress(u8::try_from(10 + share).unwrap_or(95));
        }
        progress(100);
        Ok(())
    }
}

/// The hash of a map's canonical bytes: the same map gives the same hash natively and in WASM.
pub fn map_hash(s: &GameState) -> u64 {
    state_hash(&postcard::to_allocvec(&s.map).expect("map serialises"))
}
