//! Seeded statistical loops (T-027a, architecture §13 "Statistical scenarios"): one round per
//! seed, the measured rate must fall inside a band written in the scenario.

use std::ops::Range;

use crate::Scenario;

/// A rate and its tolerance, both in permyriad (1/10,000): 30% is 3000.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rate {
    expected: u32,
    tolerance: u32,
}

impl Rate {
    /// `expected` ± `tolerance` percent.
    pub fn percent(expected: u32, tolerance: u32) -> Self {
        Self::permyriad(expected * 100, tolerance * 100)
    }

    /// `expected` ± `tolerance`, in permyriad.
    pub fn permyriad(expected: u32, tolerance: u32) -> Self {
        Self {
            expected,
            tolerance,
        }
    }

    fn band(self) -> (u32, u32) {
        (
            self.expected.saturating_sub(self.tolerance),
            self.expected.saturating_add(self.tolerance),
        )
    }
}

impl Scenario {
    /// Runs `round` once per seed and checks the share of `true` results against `rate`. Both
    /// ends of the band are inclusive. Panics with the AT ID when the rate is outside it.
    pub fn seeded(&self, seeds: Range<u64>, rate: Rate, mut round: impl FnMut(u64) -> bool) {
        let rounds = seeds.end.saturating_sub(seeds.start);
        assert!(rounds > 0, "{}: seeded loop has no rounds", self.at());
        let hits = seeds.filter(|&seed| round(seed)).count() as u64;
        let measured = (hits * 10_000 / rounds) as u32;
        let (lo, hi) = rate.band();
        assert!(
            (lo..=hi).contains(&measured),
            "{}: seeded rate {} outside {}..={} over {rounds} rounds",
            self.at(),
            show(measured),
            show(lo),
            show(hi),
        );
    }
}

fn show(permyriad: u32) -> String {
    format!("{}.{:02}%", permyriad / 100, permyriad % 100)
}
