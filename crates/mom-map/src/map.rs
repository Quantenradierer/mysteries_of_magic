//! `MapState`: the plane list and the flat layers, plus indexing and writes (architecture §9).

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;
use serde::{Deserialize, Serialize};

use crate::path::CostLayer;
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

/// Per-seat layers (architecture §9, WLD-04). Explored and visible hold one bit per seat in a
/// `u32` per tile; remembered terrain is one `u8` per tile for each seat slot.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum FogLayer {
    Explored,
    Visible,
    Remembered,
}

/// A mod layer (architecture §9): one fixed-width element per tile of every plane. The width is
/// part of the layer, so the stored bytes are the same on every build.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Layer {
    U8(Vec<u8>),
    U16(Vec<u16>),
    U32(Vec<u32>),
}

impl Layer {
    /// Number of elements (one per tile).
    pub fn len(&self) -> usize {
        match self {
            Layer::U8(v) => v.len(),
            Layer::U16(v) => v.len(),
            Layer::U32(v) => v.len(),
        }
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }

    /// Read one element as `u32`; `None` if the index is off the layer.
    pub fn get(&self, index: u32) -> Option<u32> {
        let i = usize::try_from(index).ok()?;
        match self {
            Layer::U8(v) => v.get(i).map(|&x| u32::from(x)),
            Layer::U16(v) => v.get(i).map(|&x| u32::from(x)),
            Layer::U32(v) => v.get(i).copied(),
        }
    }
}

/// The most seat slots a map holds: one bit each in the `u32` fog masks.
pub const MAX_SEATS: u8 = 32;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MapError {
    /// More seat slots than the fog masks have bits.
    TooManySeats { seats: u8 },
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
    /// A mod layer does not have one element per tile of the map.
    LayerLength { expected: u32, found: usize },
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct MapState {
    pub planes: Vec<PlaneDef>,
    /// One entry per tile of every plane; index = offset[plane] + y × width + x.
    pub terrain: Vec<u8>,
    pub flags: Vec<u16>,
    pub special: Vec<u8>,
    pub site: Vec<u32>,
    /// Seat slots, 0 to `MAX_SEATS`. Fixed when the map is made.
    pub seats: u8,
    /// Bit `seat` set: that seat has explored the tile (WLD-04).
    pub explored: Vec<u32>,
    /// Bit `seat` set: that seat sees the tile now.
    pub visible: Vec<u32>,
    /// One layer per seat slot: the terrain each seat last saw on a tile.
    pub remembered: Vec<Vec<u8>>,
    /// Mod layers by key (`seasons:snow`). Each has one element per tile; ordered by key, so the
    /// canonical bytes are fixed.
    pub ext: BTreeMap<String, Layer>,
    /// Movement-cost layers kept as state (WLD-08, T-012b), one per profile key. Empty unless the
    /// map keeps its costs; written only through `Tx::set_move_costs`.
    pub move_costs: BTreeMap<String, CostLayer>,
}

impl MapState {
    /// Check the planes and allocate zeroed layers, with no seat slots.
    pub fn new(planes: Vec<PlaneDef>) -> Result<Self, MapError> {
        Self::with_seats(planes, 0)
    }

    /// As `new`, with `seats` fog slots for vision and exploration.
    pub fn with_seats(planes: Vec<PlaneDef>, seats: u8) -> Result<Self, MapError> {
        if seats > MAX_SEATS {
            return Err(MapError::TooManySeats { seats });
        }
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
            seats,
            explored: alloc::vec![0; tiles],
            visible: alloc::vec![0; tiles],
            remembered: alloc::vec![alloc::vec![0; tiles]; usize::from(seats)],
            ext: BTreeMap::new(),
            move_costs: BTreeMap::new(),
        })
    }

    /// Store a mod layer under `key`, replacing any layer already there. Its length must equal
    /// `total_tiles()`; otherwise nothing is stored.
    pub fn add_ext_layer(&mut self, key: &str, layer: Layer) -> Result<(), MapError> {
        let expected = self.total_tiles();
        if layer.len() != expected as usize {
            return Err(MapError::LayerLength {
                expected,
                found: layer.len(),
            });
        }
        self.ext.insert(String::from(key), layer);
        Ok(())
    }

    /// The stored cost layer of a movement profile, if the map keeps one.
    pub fn move_cost(&self, profile: &str) -> Option<&CostLayer> {
        self.move_costs.get(profile)
    }

    /// Store a profile's cost layer, or remove it with `None`, and return the layer it replaces.
    /// A layer must have one cost per tile; otherwise nothing is written.
    pub fn write_move_cost(
        &mut self,
        profile: &str,
        layer: Option<CostLayer>,
    ) -> Result<Option<CostLayer>, MapError> {
        if let Some(layer) = &layer {
            let expected = self.total_tiles();
            if layer.tiles() != expected as usize {
                return Err(MapError::LayerLength {
                    expected,
                    found: layer.tiles(),
                });
            }
        }
        Ok(match layer {
            Some(layer) => self.move_costs.insert(String::from(profile), layer),
            None => self.move_costs.remove(profile),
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

    /// Every tile within `radius` of `centre` (a disc in tile steps, wrapping where the plane
    /// wraps), each once, in ascending order.
    pub fn disc(&self, centre: TileRef, radius: u8) -> Vec<TileRef> {
        let r = i32::from(radius);
        let mut out = BTreeSet::new();
        for dy in -r..=r {
            for dx in -r..=r {
                if dx * dx + dy * dy <= r * r {
                    if let Some(t) = self.step(centre, dx, dy) {
                        out.insert(t);
                    }
                }
            }
        }
        out.into_iter().collect()
    }

    /// Read one fog cell: a bit for explored and visible, the terrain byte for remembered.
    /// `None` if the seat or index is out of range.
    pub fn fog(&self, layer: FogLayer, seat: u8, index: u32) -> Option<u32> {
        if seat >= self.seats {
            return None;
        }
        let i = index as usize;
        match layer {
            FogLayer::Explored => self.explored.get(i).map(|m| (*m >> seat) & 1),
            FogLayer::Visible => self.visible.get(i).map(|m| (*m >> seat) & 1),
            FogLayer::Remembered => self
                .remembered
                .get(usize::from(seat))?
                .get(i)
                .map(|&v| u32::from(v)),
        }
    }

    /// What a seat knows of a tile: `None` if unexplored, the current terrain if visible,
    /// otherwise the terrain it had when the seat last saw it (WLD-04).
    pub fn seen_terrain(&self, seat: u8, index: u32) -> Option<u8> {
        if self.fog(FogLayer::Explored, seat, index)? == 0 {
            return None;
        }
        if self.fog(FogLayer::Visible, seat, index)? == 1 {
            return self.terrain.get(index as usize).copied();
        }
        u8::try_from(self.fog(FogLayer::Remembered, seat, index)?).ok()
    }

    /// Write one fog cell and return the previous value. Explored and visible take 0 or 1.
    /// Used by `Tx::set_fog` and by patch apply/undo; nothing else should call it.
    pub fn write_fog(
        &mut self,
        layer: FogLayer,
        seat: u8,
        index: u32,
        value: u32,
    ) -> Result<u32, MapError> {
        if seat >= self.seats {
            return Err(MapError::OutOfBounds);
        }
        let i = index as usize;
        match layer {
            FogLayer::Explored | FogLayer::Visible => {
                if value > 1 {
                    return Err(MapError::ValueWidth);
                }
                let masks = match layer {
                    FogLayer::Explored => &mut self.explored,
                    _ => &mut self.visible,
                };
                let slot = masks.get_mut(i).ok_or(MapError::OutOfBounds)?;
                let prev = (*slot >> seat) & 1;
                let bit = 1u32 << seat;
                if value == 1 {
                    *slot |= bit;
                } else {
                    *slot &= !bit;
                }
                Ok(prev)
            }
            FogLayer::Remembered => {
                let cells = self
                    .remembered
                    .get_mut(usize::from(seat))
                    .ok_or(MapError::OutOfBounds)?;
                cell(cells, i, value)
            }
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
