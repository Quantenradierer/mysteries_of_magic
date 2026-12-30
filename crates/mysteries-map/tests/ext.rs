//! T-010a acceptance tests: mod layers are sized to the map, stored and hashed like core layers
//! (architecture §9, "Mods add layers").

use mysteries_map::{Layer, MapError, MapState, PlaneDef};

fn plane(id: u8, width: u16, height: u16) -> PlaneDef {
    PlaneDef {
        id,
        key: format!("test:plane/{id}"),
        width,
        height,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    }
}

fn map() -> MapState {
    MapState::new(vec![plane(0, 60, 40), plane(1, 17, 5)]).unwrap()
}

fn hash(m: &MapState) -> u64 {
    mysteries_std::hash::state_hash(&postcard::to_allocvec(m).unwrap())
}

#[test]
fn wrong_length_is_refused_and_nothing_is_stored() {
    let mut m = map();
    let n = m.total_tiles() as usize;
    let before = m.clone();
    assert!(matches!(
        m.add_ext_layer("seasons:snow", Layer::U8(vec![0; n - 1])),
        Err(MapError::LayerLength { .. })
    ));
    assert!(matches!(
        m.add_ext_layer("seasons:snow", Layer::U16(vec![0; n + 1])),
        Err(MapError::LayerLength { .. })
    ));
    assert_eq!(m, before);
}

#[test]
fn matching_layer_is_stored_and_read_back() {
    let mut m = map();
    let n = m.total_tiles();
    let values: Vec<u16> = (0..n).map(|i| (i % 7) as u16 * 1000).collect();
    m.add_ext_layer("tactics:height", Layer::U16(values.clone()))
        .unwrap();
    let layer = m.ext.get("tactics:height").unwrap();
    assert_eq!(layer.len(), n as usize);
    for i in [0, 1, 59, 2399, n - 1] {
        assert_eq!(layer.get(i), Some(u32::from(values[i as usize])));
    }
    assert_eq!(layer.get(n), None);
}

#[test]
fn each_element_width_is_stored_as_given() {
    let mut m = map();
    let n = m.total_tiles() as usize;
    m.add_ext_layer("a:bytes", Layer::U8(vec![255; n])).unwrap();
    m.add_ext_layer("a:words", Layer::U16(vec![65_535; n]))
        .unwrap();
    m.add_ext_layer("a:wide", Layer::U32(vec![70_000; n]))
        .unwrap();
    assert_eq!(m.ext["a:bytes"].get(0), Some(255));
    assert_eq!(m.ext["a:words"].get(0), Some(65_535));
    assert_eq!(m.ext["a:wide"].get(0), Some(70_000));
}

#[test]
fn adding_a_mod_layer_changes_the_hash_and_removing_it_restores_it() {
    let mut m = map();
    let n = m.total_tiles() as usize;
    let before = hash(&m);
    m.add_ext_layer("seasons:snow", Layer::U8(vec![0; n]))
        .unwrap();
    let with = hash(&m);
    assert_ne!(before, with);
    m.ext.remove("seasons:snow");
    assert_eq!(hash(&m), before);
}

#[test]
fn a_write_to_a_mod_layer_changes_the_hash() {
    let mut m = map();
    let n = m.total_tiles() as usize;
    m.add_ext_layer("seasons:snow", Layer::U8(vec![0; n]))
        .unwrap();
    let before = hash(&m);
    if let Layer::U8(cells) = m.ext.get_mut("seasons:snow").unwrap() {
        cells[n - 1] = 1;
    }
    assert_ne!(hash(&m), before);
}
