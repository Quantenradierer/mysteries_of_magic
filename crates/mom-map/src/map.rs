//! `MapState`: the plane list and the flat layers, plus indexing and writes (architecture §9).

use alloc::vec::Vec;
use serde::{Deserialize, Serialize};

use crate::plane::{step_xy, PlaneDef, TileRef, MAX_HEIGHT, MAX_WIDTH};

/// The core layers. Element widths are fixed: terrain and special `u8`, flags `u16`, site `u32`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum LayerKey {
    Terrain,
    Flags,
    Special,
    Site,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MapError {
    /// A map needs at least one plane.
    NoPlanes,
    /// Plane `id` must equal its position in the list.
    PlaneIdMismatch { position: usize, id: u8 },
    /// A plane has a zero width or height.
    EmptyPlane { id: u8 },
    /// A plane is larger than 240 × 160.
    PlaneTooLarge { id: u8, width: u16, height: u16 },
    /// The tile or index is not on the map.
    OutOfBounds,
    /// The value does not fit the layer's element type.
    ValueWidth,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct MapState {
    pub planes: Vec<PlaneDef>,
    /// One entry per tile of every plane; index = offset[plane] + y × width + x.
    pub terrain: Vec<u8>,
    pub flags: Vec<u16>,
    pub special: Vec<u8>,
    pub site: Vec<u32>,
}

impl MapState {
    /// Check the planes and allocate zeroed core layers.
    pub fn new(planes: Vec<PlaneDef>) -> Result<Self, MapError> {
        if planes.is_empty() {
            return Err(MapError::NoPlanes);
        }
        for (position, plane) in planes.iter().enumerate() {
            if usize::from(plane.id) != position {
                return Err(MapError::PlaneIdMismatch {
                    position,
                    id: plane.id,
                });
            }
            if plane.width == 0 || plane.height == 0 {
                return Err(MapError::EmptyPlane { id: plane.id });
            }
            if plane.width > MAX_WIDTH || plane.height > MAX_HEIGHT {
                return Err(MapError::PlaneTooLarge {
                    id: plane.id,
                    width: plane.width,
                    height: plane.height,
                });
            }
        }
        let tiles = planes.iter().map(PlaneDef::tiles).sum::<u32>() as usize;
        Ok(MapState {
            planes,
            terrain: alloc::vec![0; tiles],
            flags: alloc::vec![0; tiles],
            special: alloc::vec![0; tiles],
            site: alloc::vec![0; tiles],
        })
    }

    pub fn plane(&self, id: u8) -> Option<&PlaneDef> {
        self.planes.get(usize::from(id))
    }

    pub fn total_tiles(&self) -> u32 {
        self.planes.iter().map(PlaneDef::tiles).sum()
    }

    /// First index of a plane's tiles: the sum of the tile counts of the planes before it.
    pub fn offset(&self, plane: u8) -> Option<u32> {
        let before = self.planes.get(..usize::from(plane))?;
        Some(before.iter().map(PlaneDef::tiles).sum())
    }

    /// Flat index of a tile. Fails if the plane is missing or the tile is off its plane.
    pub fn index(&self, t: TileRef) -> Result<u32, MapError> {
        let plane = self.plane(t.plane).ok_or(MapError::OutOfBounds)?;
        if t.x >= plane.width || t.y >= plane.height {
            return Err(MapError::OutOfBounds);
        }
        let offset = self.offset(t.plane).ok_or(MapError::OutOfBounds)?;
        Ok(offset + u32::from(t.y) * u32::from(plane.width) + u32::from(t.x))
    }

    /// The tile at a flat index; the inverse of `index`.
    pub fn tile_at(&self, index: u32) -> Option<TileRef> {
        let mut offset = 0u32;
        for plane in &self.planes {
            let tiles = plane.tiles();
            if index < offset + tiles {
                let local = index - offset;
                let w = u32::from(plane.width);
                return Some(TileRef {
                    plane: plane.id,
                    x: u16::try_from(local % w).ok()?,
                    y: u16::try_from(local / w).ok()?,
                });
            }
            offset += tiles;
        }
        None
    }

    /// Move `dx, dy` on the tile's plane, wrapping where the plane wraps. `None` if an edge
    /// that does not wrap is crossed, or the tile is not on the map.
    pub fn step(&self, t: TileRef, dx: i32, dy: i32) -> Option<TileRef> {
        self.index(t).ok()?;
        let plane = self.plane(t.plane)?;
        let (x, y) = step_xy(plane, t.x, t.y, dx, dy)?;
        Some(TileRef {
            plane: t.plane,
            x,
            y,
        })
    }

    /// The eight neighbours in a fixed order (N, NE, E, SE, S, SW, W, NW) that exist on the map.
    /// On a plane only one or two tiles wide, two directions can name the same tile.
    pub fn neighbours(&self, t: TileRef) -> Vec<TileRef> {
        const DIRS: [(i32, i32); 8] = [
            (0, -1),
            (1, -1),
            (1, 0),
            (1, 1),
            (0, 1),
            (-1, 1),
            (-1, 0),
            (-1, -1),
        ];
        DIRS.iter()
            .filter_map(|&(dx, dy)| self.step(t, dx, dy))
            .collect()
    }

    /// Read one core-layer cell.
    pub fn get(&self, layer: LayerKey, index: u32) -> Option<u32> {
        let i = index as usize;
        match layer {
            LayerKey::Terrain => self.terrain.get(i).map(|&v| u32::from(v)),
            LayerKey::Flags => self.flags.get(i).map(|&v| u32::from(v)),
            LayerKey::Special => self.special.get(i).map(|&v| u32::from(v)),
            LayerKey::Site => self.site.get(i).copied(),
        }
    }

    /// Write one core-layer cell and return the previous value. Used by `Tx::set_tile` and by
    /// patch apply/undo; nothing else should call it.
    pub fn write(&mut self, layer: LayerKey, index: u32, value: u32) -> Result<u32, MapError> {
        let i = index as usize;
        match layer {
            LayerKey::Terrain => cell(&mut self.terrain, i, value),
            LayerKey::Flags => cell(&mut self.flags, i, value),
            LayerKey::Special => cell(&mut self.special, i, value),
            LayerKey::Site => cell(&mut self.site, i, value),
        }
    }
}

fn cell<T>(cells: &mut [T], i: usize, value: u32) -> Result<u32, MapError>
where
    T: Copy + TryFrom<u32> + Into<u32>,
{
    let v = T::try_from(value).map_err(|_| MapError::ValueWidth)?;
    let slot = cells.get_mut(i).ok_or(MapError::OutOfBounds)?;
    Ok(core::mem::replace(slot, v).into())
}
