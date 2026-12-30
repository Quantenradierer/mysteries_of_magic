# mysteries-mod

Mod author's command line: `validate <dir|zip>...`, `test <dir|zip>...`, `pack <dir> [-o file.zip]`, `schema [--out dir]`. Architecture §6 (Validator) and §15.

- The rules live in `mysteries-modhost`. This crate only reads files, calls the loader (`load_mods`, `build_content`, `freeze`), prints results and writes zips. Do not copy rule logic here.
- Std binary: it may read files and the clock-free zip writer. Nothing here is linked into WASM or the server's sim path.
- Exit codes: 0 valid (warnings allowed), 1 invalid mod or unreadable input, 2 usage.
- Errors name the mod, file and JSON path (from `ModError`). Balance lints are warnings only (`src/lints.rs`); a lint never changes the exit code.
- `pack` validates first and writes nothing for an invalid mod. Zips are deterministic: sorted entries, fixed timestamp, so the same folder packs to the same bytes.
- Zip input: the mod root is the zip root, or the single top-level folder that holds `mod.json`.
- No new arguments parser dependency: argument handling is in `src/cli.rs`.
- `test` runs the JSON data scenarios in each mod's `tests/` folder through `mysteries-scenarios::data` (T-119a). The runner lives in that test crate; `src/scenarios.rs` only finds the files. Exit 1 on the first failing file.
