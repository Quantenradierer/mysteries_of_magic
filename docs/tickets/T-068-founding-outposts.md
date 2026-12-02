# T-068: Founding cities and outposts
Status: ready
Epic: Economy and cities
Depends on: T-067
Architecture: §5 Rules engine, §7 Turns and multiplayer (outposts phase)
Requirements: CTY-01, CTY-02, CTY-05, UNT-07 (Build)
Tests: AT-CTY-01, AT-CTY-02, AT-CTY-05

## Goal
Settler-type units found outposts that grow into cities by chance; building settlers costs population.

## Scope
- `Build` order for units with a `founds-city` grant; minimum distance to other cities from data; city race = unit race.
- Outposts: houses counter, growth and shrink roll per turn (`outposts` phase), becomes a city at the threshold.
- Units with a `costs-population` field reduce population on completion.

## Acceptance criteria
- [ ] AT-CTY-01: 3 squares from a city refused; at 4 an outpost of the settlers' race is founded.
- [ ] AT-CTY-02: houses change by rolls; at 10 it becomes population 1.
- [ ] AT-CTY-05: population 3 city completes settlers ⇒ population 2.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
