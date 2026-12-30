//! Argument handling and the three subcommands. Exit codes: 0 valid, 1 invalid mod or unreadable
//! input, 2 usage. Output goes to the writers the caller gives, so tests can read it.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use mysteries_modhost::{
    build_content, freeze, load_mods, schema_files, Content, LoadedMod, ModSource,
};
use semver::Version;

use crate::input::read_source;
use crate::lints::lint;
use crate::pack::zip_bytes;
use crate::scenarios;

/// The engine version mods are checked against. Mirrors `mysteries-wasm` (`ENGINE`), so the CLI and the
/// browser agree on what loads.
const ENGINE: Version = Version::new(1, 2, 0);

const USAGE: &str = "usage:\n  mysteries-mod validate <dir|zip>...\n  mysteries-mod test <dir|zip>...\n  mysteries-mod pack <dir> [-o <file.zip>]\n  mysteries-mod schema [--out <dir>]";

pub fn run(args: &[String], out: &mut dyn Write, err: &mut dyn Write) -> i32 {
    let result = match args.split_first() {
        Some((cmd, rest)) if cmd == "validate" => validate_cmd(rest, out, err),
        Some((cmd, rest)) if cmd == "test" => test_cmd(rest, out, err),
        Some((cmd, rest)) if cmd == "pack" => pack_cmd(rest, out, err),
        Some((cmd, rest)) if cmd == "schema" => schema_cmd(rest, out),
        _ => Err(Failure::Usage),
    };
    match result {
        Ok(()) => 0,
        Err(Failure::Usage) => {
            let _ = writeln!(err, "{USAGE}");
            2
        }
        Err(Failure::Invalid(message)) => {
            let _ = writeln!(err, "error: {message}");
            1
        }
    }
}

enum Failure {
    Usage,
    Invalid(String),
}

impl From<String> for Failure {
    fn from(message: String) -> Self {
        Failure::Invalid(message)
    }
}

/// A checked set of mods: the loaded mods, the record count and the lint warnings.
struct Checked {
    mods: Vec<LoadedMod>,
    records: usize,
    warnings: Vec<String>,
    content: Content,
}

/// Run the whole loader on the sources: load order, records, references, cycles and expressions.
fn check(sources: Vec<ModSource>) -> Result<Checked, String> {
    let mods = load_mods(sources, &ENGINE).map_err(|e| e.to_string())?;
    let content = build_content(&mods).map_err(|e| e.to_string())?;
    let records = content.entries().len();
    let frozen = freeze(content).map_err(|e| e.to_string())?;
    let warnings = lint(frozen.content());
    Ok(Checked {
        mods,
        records,
        warnings,
        content: frozen.content().clone(),
    })
}

fn validate_cmd(args: &[String], out: &mut dyn Write, err: &mut dyn Write) -> Result<(), Failure> {
    if args.is_empty() {
        return Err(Failure::Usage);
    }
    let sources = args
        .iter()
        .map(|a| read_source(Path::new(a)))
        .collect::<Result<Vec<_>, _>>()?;
    let checked = check(sources)?;
    report(&checked, out, err);
    Ok(())
}

/// Warnings to `err`, one per line; the summary to `out`.
fn report(checked: &Checked, out: &mut dyn Write, err: &mut dyn Write) {
    for warning in &checked.warnings {
        let _ = writeln!(err, "warning: {warning}");
    }
    let mods: Vec<String> = checked
        .mods
        .iter()
        .map(|m| format!("{} {}", m.manifest.id, m.manifest.version))
        .collect();
    let warnings = checked.warnings.len();
    let _ = writeln!(
        out,
        "ok: {} ({} records, {} {})",
        mods.join(", "),
        checked.records,
        warnings,
        if warnings == 1 { "warning" } else { "warnings" }
    );
}

/// `mysteries-mod test`: validates the mods, then runs the data scenarios in each mod's `tests/` folder
/// against the content they load (T-119a). A failing scenario exits 1 and names mod, file and path.
fn test_cmd(args: &[String], out: &mut dyn Write, err: &mut dyn Write) -> Result<(), Failure> {
    if args.is_empty() {
        return Err(Failure::Usage);
    }
    let sources = args
        .iter()
        .map(|a| read_source(Path::new(a)))
        .collect::<Result<Vec<_>, _>>()?;
    let scenario_files: Vec<(String, String)> = sources
        .iter()
        .flat_map(|source| {
            scenarios::scenario_files(source)
                .into_iter()
                .map(|(file, text)| (format!("{}: {file}", source.label), text))
        })
        .collect();
    let checked = check(sources)?;
    report(&checked, out, err);
    let mut steps = 0;
    for (name, text) in &scenario_files {
        let summary = scenarios::run_file(name, text, checked.content.clone())?;
        steps += summary.steps;
    }
    let scenarios = scenario_files.len();
    let noun = if scenarios == 1 {
        "scenario"
    } else {
        "scenarios"
    };
    let _ = writeln!(out, "ok: {scenarios} data {noun} ({steps} steps)");
    Ok(())
}

fn pack_cmd(args: &[String], out: &mut dyn Write, err: &mut dyn Write) -> Result<(), Failure> {
    let mut dir: Option<&str> = None;
    let mut target: Option<PathBuf> = None;
    let mut rest = args.iter();
    while let Some(arg) = rest.next() {
        if arg == "-o" {
            let file = rest.next().ok_or(Failure::Usage)?;
            target = Some(PathBuf::from(file));
        } else if dir.is_none() {
            dir = Some(arg);
        } else {
            return Err(Failure::Usage);
        }
    }
    let dir = dir.ok_or(Failure::Usage)?;
    if !Path::new(dir).is_dir() {
        return Err(Failure::Usage);
    }
    let source = read_source(Path::new(dir))?;
    let files = source.files.clone();
    let checked = check(vec![source])?;
    let (id, version) = {
        let m = &checked.mods[0];
        (m.manifest.id.clone(), m.manifest.version.to_string())
    };
    let target = target.unwrap_or_else(|| PathBuf::from(format!("{id}-{version}.zip")));
    let bytes = zip_bytes(&files)?;
    fs::write(&target, bytes).map_err(|e| format!("cannot write {}: {e}", target.display()))?;
    report(&checked, out, err);
    let _ = writeln!(out, "wrote {}", target.display());
    Ok(())
}

fn schema_cmd(args: &[String], out: &mut dyn Write) -> Result<(), Failure> {
    match args {
        [] => {
            let mut object = serde_json::Map::new();
            for (name, text) in schema_files() {
                let value: serde_json::Value = serde_json::from_str(&text)
                    .map_err(|e| format!("schema {name} is not JSON: {e}"))?;
                object.insert(name.to_string(), value);
            }
            let text = serde_json::to_string_pretty(&serde_json::Value::Object(object))
                .map_err(|e| e.to_string())?;
            let _ = writeln!(out, "{text}");
            Ok(())
        }
        [flag, dir] if flag == "--out" => {
            let dir = Path::new(dir);
            fs::create_dir_all(dir).map_err(|e| format!("cannot create {}: {e}", dir.display()))?;
            let files = schema_files();
            for (name, text) in &files {
                let path = dir.join(name);
                fs::write(&path, text)
                    .map_err(|e| format!("cannot write {}: {e}", path.display()))?;
            }
            let _ = writeln!(out, "wrote {} schemas to {}", files.len(), dir.display());
            Ok(())
        }
        _ => Err(Failure::Usage),
    }
}
