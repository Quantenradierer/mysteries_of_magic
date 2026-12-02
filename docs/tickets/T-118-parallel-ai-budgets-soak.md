# T-118: Parallel AI Workers, 14-wizard budgets and nightly soak
Status: ready
Epic: Performance
Depends on: T-101, T-117
Architecture: §8 AI architecture ("Time budgets"), §14 Performance targets
Requirements: NFR-04, LP-15
Tests: AT-MP-08, nightly AI soak

## Goal
Each AI turn stays under budget in the largest v1 setup, with AIs in parallel Workers or threads.

## Scope
- `AiHandle` in `mom-wasm`; one Worker per AI seat (up to `hardwareConcurrency − 1`), server thread pool; pre-planning on the view under the sequential scheduler with re-checks.
- Wall-clock budget with hard limit; work-unit budgets in tests.
- Nightly: 50 AI-only games × 300 turns natively: no panic, no stuck turn, budgets kept.

## Acceptance criteria
- [ ] AT-MP-08: 14 wizards on 2 × 240 × 160 for 10 turns: distinct banners and starts, every AI turn under 5 s on the reference machine (benchmark job; documented hardware).
- [ ] Classic-size game (2 × 60 × 40, 5 wizards): AI turn under 1 s.
- [ ] Nightly soak workflow added.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
