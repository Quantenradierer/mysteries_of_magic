//! xoshiro128** with our own distribution code (architecture §4).
//!
//! Distributions are written here, not taken from `rand`, so an upstream
//! algorithm change can never shift results.

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Rng {
    s: [u32; 4],
}

impl Rng {
    /// Seed from 128 bits, e.g. [`crate::hash::stream_seed`]. An all-zero state is invalid for
    /// xoshiro, so it is replaced by a fixed non-zero constant.
    pub fn from_seed(seed: u128) -> Self {
        let mut s = [
            seed as u32,
            (seed >> 32) as u32,
            (seed >> 64) as u32,
            (seed >> 96) as u32,
        ];
        if s == [0; 4] {
            s = [0x9E37_79B9, 0x7F4A_7C15, 0xF39C_C060, 0x5CED_C834];
        }
        Self { s }
    }

    pub fn next_u32(&mut self) -> u32 {
        let result = self.s[1].wrapping_mul(5).rotate_left(7).wrapping_mul(9);
        let t = self.s[1] << 9;
        self.s[2] ^= self.s[0];
        self.s[3] ^= self.s[1];
        self.s[1] ^= self.s[2];
        self.s[0] ^= self.s[3];
        self.s[2] ^= t;
        self.s[3] = self.s[3].rotate_left(11);
        result
    }

    /// Uniform in `0..n` by rejection sampling. Panics if `n == 0`.
    pub fn below(&mut self, n: u32) -> u32 {
        assert!(n > 0, "Rng::below(0)");
        // Largest multiple of n that fits in u32; reject draws above it.
        let zone = u32::MAX - (u32::MAX % n + 1) % n;
        loop {
            let x = self.next_u32();
            if x <= zone {
                return x % n;
            }
        }
    }

    /// A die roll in `1..=sides`, as the spec writes 1d10 or 1d512.
    pub fn die(&mut self, sides: u32) -> u32 {
        self.below(sides) + 1
    }

    /// True with probability `p` percent (whole percent, classic style).
    pub fn percent(&mut self, p: u32) -> bool {
        self.below(100) < p
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_seed_same_sequence() {
        let mut a = Rng::from_seed(42);
        let mut b = Rng::from_seed(42);
        for _ in 0..1000 {
            assert_eq!(a.next_u32(), b.next_u32());
        }
    }

    #[test]
    fn die_stays_in_range_and_hits_every_face() {
        let mut r = Rng::from_seed(7);
        let mut seen = [false; 10];
        for _ in 0..10_000 {
            let d = r.die(10);
            assert!((1..=10).contains(&d));
            seen[(d - 1) as usize] = true;
        }
        assert!(seen.iter().all(|&s| s));
    }

    /// Golden values (computed independently from the reference algorithm).
    /// If this changes, every replay and save breaks.
    #[test]
    fn golden_sequence() {
        let mut r = Rng::from_seed(0x0123_4567_89AB_CDEF_FEDC_BA98_7654_3210);
        let got: [u32; 4] = core::array::from_fn(|_| r.next_u32());
        assert_eq!(got, [0x6666_6065, 0x9999_8D92, 0x3347_F59B, 0x9927_6C4A]);
    }
}
