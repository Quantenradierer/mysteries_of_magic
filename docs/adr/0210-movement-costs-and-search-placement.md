# ADR-0210: movement cost encoding, impassable sentinel and where the search lives

Status: proposed (provisional, written by T-012)

## Context

Architecture §9 says movement costs are half points in a `Vec<u8>` per profile, read from `tile.moveCost` (T-016) and, until then, from a table passed in. It does not say how a closed tile is written in a `u8`, whether the search belongs in `mom-map` (which may not depend on `mom-core`, ADR-0080) or above it, or which steps are allowed.

## Decision

1. **`IMPASSABLE = 255` is the only sentinel.** A content cost of 255 is not a legal cost. Unset terrain in a profile is impassable.
2. **Search and path cost are pure functions in `mom-map`** (`path.rs`) over `MapState` and a `CostLayer`. They read state and write nothing. They need no `Tx` and no portal data yet (portal edges are T-012a).
3. **Steps are the eight neighbours** from `MapState::neighbours`, each costing the layer's value on the tile entered. The start tile is not charged.
4. **Ties** in A* are broken by the lower flat tile index. A* uses a lazy heap and may reopen a node, so it stays optimal with the admissible wrap-aware heuristic (chebyshev steps × cheapest layer step).
5. **Profile keys** are strings in the table. Interning to IDs waits for the content loader (T-019).

## Consequences

- Content cannot use cost 255 for a real cost. If a ruleset needs one, this is revisited.
- Keeping search in `mom-map` means `mom-map` gains no dependency and `mom-core` gains no search code. Callers that need portal links pass them in (T-012a).
- The owner should confirm the sentinel and the placement.
