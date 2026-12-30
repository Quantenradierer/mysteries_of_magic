//! Finds and runs the data scenarios of a mod (`tests/*.json`, T-119a). The runner is
//! `mysteries_scenarios::data`; this module only finds the files and names them in errors.

use mysteries_modhost::Content;
use mysteries_modhost::ModSource;
use mysteries_scenarios::data::{self, Summary};

/// The folder inside a mod that holds its data scenarios.
const TESTS_DIR: &str = "tests/";

/// The scenario files of a source, as (path in the mod, text), in path order.
pub fn scenario_files(source: &ModSource) -> Vec<(String, String)> {
    source
        .files
        .iter()
        .filter(|(path, _)| path.starts_with(TESTS_DIR) && path.ends_with(".json"))
        .map(|(path, bytes)| {
            let text = String::from_utf8_lossy(bytes).into_owned();
            (path.clone(), text)
        })
        .collect()
}

/// Runs one scenario file. `name` is `<mod label>: <file>`; errors start with it.
pub fn run_file(name: &str, text: &str, content: Content) -> Result<Summary, String> {
    data::run(text, content).map_err(|e| format!("{name}: {e}"))
}
