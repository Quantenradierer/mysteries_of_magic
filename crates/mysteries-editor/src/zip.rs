//! The zip writer: stored entries in path order with a fixed timestamp, so the same files always
//! give the same bytes. Entries are not compressed (a mod is small JSON and the page gzips what
//! it sends), which keeps the WASM module free of a zip crate.

use std::collections::BTreeMap;

use crate::Bytes;

/// The DOS date 1980-01-01 and time 00:00.
const DOS_DATE: u16 = 0x0021;
const DOS_TIME: u16 = 0;
/// Version needed to extract: 1.0, plain stored entries.
const VERSION: u16 = 10;
/// General purpose flag bit 11: names are UTF-8.
const UTF8: u16 = 1 << 11;

/// CRC-32 (IEEE, as zip uses), bitwise: mod files are small.
fn crc32(data: &[u8]) -> u32 {
    let mut crc = !0u32;
    for byte in data {
        crc ^= u32::from(*byte);
        for _ in 0..8 {
            crc = if crc & 1 == 1 {
                (crc >> 1) ^ 0xEDB8_8320
            } else {
                crc >> 1
            };
        }
    }
    !crc
}

fn le16(out: &mut Vec<u8>, v: u16) {
    out.extend_from_slice(&v.to_le_bytes());
}

fn le32(out: &mut Vec<u8>, v: u32) {
    out.extend_from_slice(&v.to_le_bytes());
}

/// Packs the files, keyed by path relative to the mod root, into a zip. Fails on a file over 4 GiB
/// or more than 65,535 entries (no zip64).
pub fn export_zip(files: &BTreeMap<String, Bytes>) -> Result<Vec<u8>, String> {
    let too_big = |what: &str| format!("the zip cannot hold {what}");
    let count = u16::try_from(files.len()).map_err(|_| too_big("that many files"))?;
    let mut out = Vec::new();
    let mut directory = Vec::new();
    for (name, bytes) in files {
        let size = u32::try_from(bytes.0.len()).map_err(|_| too_big(name))?;
        let name_len = u16::try_from(name.len()).map_err(|_| too_big(name))?;
        let offset = u32::try_from(out.len()).map_err(|_| too_big("that much data"))?;
        let crc = crc32(&bytes.0);
        // Local file header.
        le32(&mut out, 0x0403_4b50);
        le16(&mut out, VERSION);
        le16(&mut out, UTF8);
        le16(&mut out, 0); // stored
        le16(&mut out, DOS_TIME);
        le16(&mut out, DOS_DATE);
        le32(&mut out, crc);
        le32(&mut out, size);
        le32(&mut out, size);
        le16(&mut out, name_len);
        le16(&mut out, 0);
        out.extend_from_slice(name.as_bytes());
        out.extend_from_slice(&bytes.0);
        // Central directory header.
        le32(&mut directory, 0x0201_4b50);
        le16(&mut directory, VERSION);
        le16(&mut directory, VERSION);
        le16(&mut directory, UTF8);
        le16(&mut directory, 0);
        le16(&mut directory, DOS_TIME);
        le16(&mut directory, DOS_DATE);
        le32(&mut directory, crc);
        le32(&mut directory, size);
        le32(&mut directory, size);
        le16(&mut directory, name_len);
        le16(&mut directory, 0); // extra
        le16(&mut directory, 0); // comment
        le16(&mut directory, 0); // disk
        le16(&mut directory, 0); // internal attributes
        le32(&mut directory, 0); // external attributes
        le32(&mut directory, offset);
        directory.extend_from_slice(name.as_bytes());
    }
    let start = u32::try_from(out.len()).map_err(|_| too_big("that much data"))?;
    let dir_len = u32::try_from(directory.len()).map_err(|_| too_big("that much data"))?;
    out.extend_from_slice(&directory);
    // End of central directory.
    le32(&mut out, 0x0605_4b50);
    le16(&mut out, 0);
    le16(&mut out, 0);
    le16(&mut out, count);
    le16(&mut out, count);
    le32(&mut out, dir_len);
    le32(&mut out, start);
    le16(&mut out, 0);
    Ok(out)
}
