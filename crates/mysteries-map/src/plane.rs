//! Planes, tile references and wrap-aware steps (architecture §9, "Map").

use alloc::string::String;
use serde::{Deserialize, Serialize};

/// Largest plane the engine accepts (NFR-01: up to 240 × 160 per plane).
pub const MAX_WIDTH: u16 = 240;
pub const MAX_HEIGHT: u16 = 160;

/// One plane of the map. `id` is its position in `MapState::planes`.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlaneDef {
    pub id: u8,
    /// Content key, e.g. `test:plane/main`. Interned to an index later (architecture §2).
    pub key: String,
    pub width: u16,
    pub height: u16,
    pub wrap_x: bool,
    pub wrap_y: bool,
    /// A temporary plane (LP-21). The flag is stored; nothing acts on it yet.
    pub temporary: bool,
}

impl PlaneDef {
    pub fn tiles(&self) -> u32 {
        u32::from(self.width) * u32::from(self.height)
    }
}

/// A tile on some plane.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct TileRef {
    pub plane: u8,
    pub x: u16,
    pub y: u16,
}

/// Step `(x, y)` by `(dx, dy)` on a plane. `None` if an axis that does not wrap leaves the plane.
pub(crate) fn step_xy(plane: &PlaneDef, x: u16, y: u16, dx: i32, dy: i32) -> Option<(u16, u16)> {
    let nx = axis(i64::from(x) + i64::from(dx), plane.width, plane.wrap_x)?;
    let ny = axis(i64::from(y) + i64::from(dy), plane.height, plane.wrap_y)?;
    Some((nx, ny))
}

fn axis(v: i64, size: u16, wrap: bool) -> Option<u16> {
    let size = i64::from(size);
    let v = if wrap {
        v.rem_euclid(size)
    } else if (0..size).contains(&v) {
        v
    } else {
        return None;
    };
    u16::try_from(v).ok()
}
