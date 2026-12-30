//! The data editor's operations in the browser (T-123, architecture §6 "Editor"): the same
//! functions `mysteries-editor` runs natively, over mods the page holds in memory. Built on its own into
//! `src/wasm-editor` (`pnpm wasm:editor`); it links no session host.
//!
//! Each call takes a MessagePack request: `validate` a `Project`, `previewUnit` a `PreviewRequest`,
//! `exportZip` an `ExportRequest`. Validation and the preview answer JSON text; the zip comes back as
//! bytes. File bytes cross as MessagePack `bin`, an array of numbers or a string.

use wasm_bindgen::prelude::*;

/// Checks a set of mods: the `Validation` as JSON text (`ok`, the problems with mod, file and
/// path, the patch conflicts, the load order).
#[wasm_bindgen(js_name = editorValidate)]
pub fn editor_validate(request: &[u8]) -> Result<String, JsError> {
    mysteries_editor::validate_bytes(request).map_err(|m| JsError::new(&m))
}

/// A unit's final melee and defence with the explain trace of each: the `UnitPreview` as JSON text.
/// Fails with the loader's message when the mods do not validate or the unit is unknown.
#[wasm_bindgen(js_name = editorPreviewUnit)]
pub fn editor_preview_unit(request: &[u8]) -> Result<String, JsError> {
    mysteries_editor::preview_bytes(request).map_err(|m| JsError::new(&m))
}

/// Packs a mod's files into a zip (stored entries, path order, fixed timestamp).
#[wasm_bindgen(js_name = editorExportZip)]
pub fn editor_export_zip(request: &[u8]) -> Result<Vec<u8>, JsError> {
    mysteries_editor::export_bytes(request).map_err(|m| JsError::new(&m))
}
