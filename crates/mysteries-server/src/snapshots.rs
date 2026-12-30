//! The snapshot store (T-053b, design): one file per server game, rewritten after every accepted
//! input. A file is a `u32` little-endian length, the JSON `Header` (the game's ID and seat
//! token hashes, which a save cannot hold), then the game's save bytes (`mysteries_persist`, compact at the
//! last snapshot point). Writes go to a `.tmp` file that is renamed over the old one, so a crash
//! leaves the previous copy whole.

use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::auth::SeatHash;
use crate::SeatToken;

/// The JSON part of a game file.
#[derive(Serialize, Deserialize)]
struct Header {
    game: u64,
    /// Seat token hashes (T-834a). Raw tokens are never written.
    #[serde(default)]
    hashes: Vec<SeatHash>,
    /// Plain-text seat tokens, as files written before T-834a hold them. Read once and hashed;
    /// the next write drops them.
    #[serde(default, skip_serializing)]
    tokens: Vec<SeatToken>,
}

/// A game read back from the store.
pub struct Stored {
    pub game: u64,
    pub tokens: Vec<SeatHash>,
    pub save: Vec<u8>,
}

/// A directory of game files. Cheap to clone.
#[derive(Clone, Debug)]
pub struct Store {
    dir: PathBuf,
}

impl Store {
    /// Opens the store, creating its directory if needed.
    pub fn open(dir: impl Into<PathBuf>) -> io::Result<Self> {
        let dir = dir.into();
        std::fs::create_dir_all(&dir)?;
        Ok(Self { dir })
    }

    fn path(&self, game: u64) -> PathBuf {
        self.dir.join(format!("game-{game}.mystg"))
    }

    /// Writes a game's file, replacing the last one.
    pub fn write(&self, game: u64, tokens: &[SeatHash], save: &[u8]) -> io::Result<()> {
        let head = serde_json::to_vec(&Header {
            game,
            hashes: tokens.to_vec(),
            tokens: Vec::new(),
        })
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))?;
        let len = u32::try_from(head.len())
            .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "the header is too long"))?;
        let mut bytes = Vec::with_capacity(4 + head.len() + save.len());
        bytes.extend_from_slice(&len.to_le_bytes());
        bytes.extend_from_slice(&head);
        bytes.extend_from_slice(save);
        let path = self.path(game);
        let tmp = path.with_extension("mystg.tmp");
        std::fs::write(&tmp, &bytes)?;
        std::fs::rename(tmp, path)
    }

    fn bundles_dir(&self) -> PathBuf {
        self.dir.join("bundles")
    }

    /// Writes a mod bundle's zip under its content hash (T-122), so a restarted server still serves it.
    /// Writes the lobby file (accounts and open games), replacing the last one.
    pub fn write_lobby(&self, bytes: &[u8]) -> io::Result<()> {
        let path = self.dir.join("lobby.json");
        let tmp = self.dir.join("lobby.json.tmp");
        std::fs::write(&tmp, bytes)?;
        std::fs::rename(&tmp, &path)
    }

    /// The lobby file, if one was written.
    pub fn read_lobby(&self) -> io::Result<Option<Vec<u8>>> {
        match std::fs::read(self.dir.join("lobby.json")) {
            Ok(bytes) => Ok(Some(bytes)),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e),
        }
    }

    pub fn write_bundle(&self, hash: u64, zip: &[u8]) -> io::Result<()> {
        let dir = self.bundles_dir();
        std::fs::create_dir_all(&dir)?;
        let path = dir.join(format!("{hash}.zip"));
        let tmp = path.with_extension("zip.tmp");
        std::fs::write(&tmp, zip)?;
        std::fs::rename(tmp, path)
    }

    /// Every bundle zip in the store, by file name.
    pub fn read_bundles(&self) -> io::Result<Vec<Vec<u8>>> {
        let dir = self.bundles_dir();
        if !dir.is_dir() {
            return Ok(Vec::new());
        }
        let mut paths = Vec::new();
        for entry in std::fs::read_dir(dir)? {
            let path = entry?.path();
            if path.extension().and_then(|e| e.to_str()) == Some("zip") {
                paths.push(path);
            }
        }
        paths.sort();
        paths.iter().map(std::fs::read).collect()
    }

    /// Every game in the store, by ID. A file that does not read is an error: a game the server
    /// cannot resume is not silently dropped.
    pub fn read_all(&self) -> io::Result<Vec<Stored>> {
        let mut games = Vec::new();
        for entry in std::fs::read_dir(&self.dir)? {
            let path = entry?.path();
            if path.extension().and_then(|e| e.to_str()) != Some("mystg") {
                continue;
            }
            games.push(read_file(&path)?);
        }
        games.sort_by_key(|g| g.game);
        Ok(games)
    }

    /// Writes a bug report's JSON metadata and optional `.myst` play state into `<dir>/bug-reports/`.
    pub fn write_bug_report(
        &self,
        id: &str,
        meta_json: &[u8],
        state: Option<&[u8]>,
    ) -> io::Result<()> {
        write_bug_report_to_dir(&self.dir.join("bug-reports"), id, meta_json, state)
    }
}

/// Atomically writes `<id>.json` and optional `<id>.myst` into `dir`.
pub(crate) fn write_bug_report_to_dir(
    dir: &Path,
    id: &str,
    meta_json: &[u8],
    state: Option<&[u8]>,
) -> io::Result<()> {
    std::fs::create_dir_all(dir)?;
    if let Some(bytes) = state {
        let state_path = dir.join(format!("{id}.myst"));
        let state_tmp = state_path.with_extension("mystr.tmp");
        std::fs::write(&state_tmp, bytes)?;
        std::fs::rename(state_tmp, state_path)?;
    }
    let meta_path = dir.join(format!("{id}.json"));
    let meta_tmp = meta_path.with_extension("json.tmp");
    std::fs::write(&meta_tmp, meta_json)?;
    std::fs::rename(meta_tmp, meta_path)
}

fn read_file(path: &Path) -> io::Result<Stored> {
    let bytes = std::fs::read(path)?;
    let invalid = |what: &str| {
        io::Error::new(
            io::ErrorKind::InvalidData,
            format!("{}: {what}", path.display()),
        )
    };
    let (len, rest) = bytes
        .split_first_chunk::<4>()
        .ok_or_else(|| invalid("truncated"))?;
    let len = u32::from_le_bytes(*len) as usize;
    let head = rest.get(..len).ok_or_else(|| invalid("truncated"))?;
    let header: Header = serde_json::from_slice(head).map_err(|_| invalid("bad header"))?;
    let mut tokens = header.hashes;
    tokens.extend(header.tokens.iter().map(SeatToken::hashed));
    Ok(Stored {
        game: header.game,
        tokens,
        save: rest[len..].to_vec(),
    })
}

#[cfg(test)]
mod legacy_tests {
    use super::*;

    /// A file written before T-834a holds plain-text tokens; they are read as hashes and a
    /// rewrite keeps no plain text.
    #[test]
    fn a_legacy_plain_text_header_is_read_as_hashes_and_not_written_back() {
        let dir = std::env::temp_dir().join(format!("mysteries-legacy-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let head = br#"{"game":4,"tokens":[{"seat":0,"token":"secret-old-token"}]}"#;
        let mut bytes = (head.len() as u32).to_le_bytes().to_vec();
        bytes.extend_from_slice(head);
        bytes.extend_from_slice(b"SAVE");
        let path = dir.join("game-4.mystg");
        std::fs::write(&path, &bytes).unwrap();
        let stored = read_file(&path).unwrap();
        assert_eq!(stored.tokens.len(), 1);
        assert_eq!(
            stored.tokens[0].hash,
            crate::auth::hash_token("secret-old-token")
        );
        let store = Store::open(&dir).unwrap();
        store.write(4, &stored.tokens, b"SAVE").unwrap();
        let rewritten = std::fs::read(&path).unwrap();
        assert!(!String::from_utf8_lossy(&rewritten).contains("secret-old-token"));
        assert_eq!(
            read_file(&path).unwrap().tokens[0].hash,
            stored.tokens[0].hash
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
