# T-093: Strategic combat and resolution paths
Status: ready
Epic: Tactical and strategic combat
Depends on: T-092, T-051
Architecture: §10 Tactical combat ("Resolution paths"), §7 Turns and multiplayer (`defender-choice`)
Requirements: CMB-02, CMB-30, LP-11 (quick combat)
Tests: new scenarios tagged CMB-30; AT-CMB-02 (engine part)

## Goal
Battles without a tactical screen resolve by a formula in one step, through the same `combat.end`.

## Scope
- Path selection from state: tactical when a human side has the strategic-only option off; otherwise `combat.strategic` (no battlefield built).
- Formula with data constants (effective hits by defence bands, ranged and special terms, spell term, rule-profile bonus when no human side); loser's units die; winner's damage spread by weighted picks.
- `defender-choice` battle policy for simultaneous turns: decision with a 20 s deadline, default strategic.

## Acceptance criteria
- [ ] AT-CMB-02 engine part: no pre-battle choice exists; with the option on, the battle resolves strategically.
- [ ] Scenarios pin the formula for three fixed armies (tagged CMB-30).
- [ ] Defender-choice scenario: unanswered ⇒ strategic.
- [ ] Golden hashes unchanged, or re-recorded on purpose in this PR with the reason
- [ ] CI green: `pnpm check` and `cargo deny check` pass
