//! Deterministic zip writer: sorted entries, a fixed timestamp and fixed options, so the same
//! mod folder always packs to the same bytes.

use std::io::{Cursor, Write};

use mysteries_modhost::ModFiles;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, DateTime, ZipWriter};

pub fn zip_bytes(files: &ModFiles) -> Result<Vec<u8>, String> {
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .last_modified_time(DateTime::default());
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    for (name, bytes) in files {
        writer
            .start_file(name.as_str(), options)
            .map_err(|e| format!("cannot add {name}: {e}"))?;
        writer
            .write_all(bytes)
            .map_err(|e| format!("cannot add {name}: {e}"))?;
    }
    let cursor = writer
        .finish()
        .map_err(|e| format!("cannot finish zip: {e}"))?;
    Ok(cursor.into_inner())
}
