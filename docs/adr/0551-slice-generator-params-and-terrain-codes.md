# ADR-0551: Slice generator: defaults in code, terrain codes from the caller

Status: proposed (provisional, written by T-029; owner to accept)

## Context
T-029 asks for a one-plane slice map, "configurable small size (default 30 × 20)", with land
shares in a configured band. Architecture §5 says numbers live in content (`ruleConstants`). But no
rule reads `ruleConstants` yet, and the map stores terrain as a `u8` code, not as a content ID.

## Decision
- The defaults (30 × 20, land 30–50 %) are serde defaults on `SliceParams`. They are setup parameters
  for a test generator, not game rules. The full generator (T-058) reads its numbers from content.
- Terrain codes are chosen by the caller: the ocean code and the land codes are passed to
  `SliceGenerator::new`. Test code assigns them from the sorted terrain IDs in `data/test-content`.
  The mapping of content IDs to `u8` codes is not decided here (T-058 or T-030 decides it).
- Land is placed by diamond blobs of radius 1 to 4 on the `mapgen` stream, one land terrain per
  tile drawn from the land list in the given order. The land target is `total × pct / 100` with
  the percent drawn from the band, so the land share is always inside the band.

## Consequences
- The slice generator is test-only machinery until T-058 replaces it; its defaults may move to content then.
- A terrain code table is a caller concern; a wrong code shows up as the wrong terrain, not a refusal.
