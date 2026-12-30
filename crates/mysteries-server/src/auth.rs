//! Credentials at rest (T-834a, LP-15): seat tokens and bearer tokens are kept as SHA-256 hashes,
//! passwords as salted PBKDF2-HMAC-SHA256. The raw tokens go only to the client that was issued
//! them. Hashes are compared in constant time.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;

/// PBKDF2 rounds for a password (OWASP's 2023 figure for HMAC-SHA256).
const PASSWORD_ROUNDS: u32 = 600_000;

/// The shortest password an account may have.
pub const MIN_PASSWORD_LEN: usize = 8;

/// The hex SHA-256 of a token. Tokens are 128 random bits, so a fast hash is enough: there is
/// nothing to guess.
pub fn hash_token(token: &str) -> String {
    hex(&Sha256::digest(token.as_bytes()))
}

/// True when the two hex digests are equal. Takes the same time wherever they differ.
pub fn digests_match(a: &str, b: &str) -> bool {
    a.as_bytes().ct_eq(b.as_bytes()).into()
}

/// A seat's token hash, as the registry and the game file hold it.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SeatHash {
    pub seat: mysteries_std::ids::SeatId,
    pub hash: String,
}

/// A salted password hash.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PasswordHash {
    pub salt: String,
    pub hash: String,
}

impl PasswordHash {
    /// Hashes a password under a fresh random salt.
    pub fn new(password: &str) -> Self {
        let mut salt = [0u8; 16];
        getrandom::fill(&mut salt).expect("the OS random source is available");
        Self::with_salt(password, &salt)
    }

    fn with_salt(password: &str, salt: &[u8]) -> Self {
        let mut out = [0u8; 32];
        pbkdf2::pbkdf2_hmac::<Sha256>(password.as_bytes(), salt, PASSWORD_ROUNDS, &mut out);
        Self {
            salt: hex(salt),
            hash: hex(&out),
        }
    }

    /// True when `password` is the one hashed. Constant time in the hash.
    pub fn verify(&self, password: &str) -> bool {
        let Some(salt) = unhex(&self.salt) else {
            return false;
        };
        digests_match(&Self::with_salt(password, &salt).hash, &self.hash)
    }
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn unhex(text: &str) -> Option<Vec<u8>> {
    if !text.len().is_multiple_of(2) || !text.is_ascii() {
        return None;
    }
    (0..text.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&text[i..i + 2], 16).ok())
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_hash_is_sha256() {
        assert_eq!(
            hash_token("abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn digests_compare_by_value() {
        assert!(digests_match("ab", "ab"));
        assert!(!digests_match("ab", "ac"));
        assert!(!digests_match("ab", "abc"));
    }

    #[test]
    fn password_verifies_only_the_right_one() {
        let hash = PasswordHash::new("correct horse");
        assert!(hash.verify("correct horse"));
        assert!(!hash.verify("correct horsf"));
        assert_ne!(PasswordHash::new("correct horse").salt, hash.salt);
    }
}
