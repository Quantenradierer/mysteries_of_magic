//! File globs for the `content` and `patches` manifest fields. `/` separates segments; `**` matches
//! any number of whole segments, `*` any run of characters and `?` one character, both inside a segment.

use alloc::vec::Vec;

/// Does `path` (relative to the mod root, `/`-separated) match `pattern`?
pub fn glob_match(pattern: &str, path: &str) -> bool {
    let pat: Vec<&str> = pattern.split('/').collect();
    let segs: Vec<&str> = path.split('/').collect();
    match_segments(&pat, &segs)
}

fn match_segments(pat: &[&str], segs: &[&str]) -> bool {
    match pat.split_first() {
        None => segs.is_empty(),
        Some((p, rest)) if *p == "**" => {
            if rest.is_empty() {
                // A trailing `**` takes whatever is left, as long as something is left.
                !segs.is_empty()
            } else {
                (0..=segs.len()).any(|i| match_segments(rest, &segs[i..]))
            }
        }
        Some((p, rest)) => match segs.split_first() {
            Some((s, srest)) => {
                match_segment(p.as_bytes(), s.as_bytes()) && match_segments(rest, srest)
            }
            None => false,
        },
    }
}

fn match_segment(p: &[u8], s: &[u8]) -> bool {
    match p.split_first() {
        None => s.is_empty(),
        Some((b'*', rest)) => (0..=s.len()).any(|i| match_segment(rest, &s[i..])),
        Some((b'?', rest)) => !s.is_empty() && match_segment(rest, &s[1..]),
        Some((c, rest)) => s.first() == Some(c) && match_segment(rest, &s[1..]),
    }
}
