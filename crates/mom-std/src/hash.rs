//! State hashing: 64-bit xxh3 over canonical bytes (architecture §2).

/// Hash canonical state bytes. Same bytes give the same hash natively and in WASM.
pub fn state_hash(bytes: &[u8]) -> u64 {
    xxhash_rust::xxh3::xxh3_64(bytes)
}

/// Derive a 128-bit seed for a named RNG stream (architecture §4, "Random streams").
pub fn stream_seed(game_seed: u64, stream: &str, key: u64) -> u128 {
    let mut buf = alloc::vec::Vec::with_capacity(16 + stream.len());
    buf.extend_from_slice(&game_seed.to_le_bytes());
    buf.extend_from_slice(stream.as_bytes());
    buf.extend_from_slice(&key.to_le_bytes());
    xxhash_rust::xxh3::xxh3_128(&buf)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stream_seeds_differ_by_name_and_key() {
        let a = stream_seed(1, "combat", 7);
        assert_ne!(a, stream_seed(1, "mapgen", 7));
        assert_ne!(a, stream_seed(1, "combat", 8));
        assert_eq!(a, stream_seed(1, "combat", 7));
    }
}
