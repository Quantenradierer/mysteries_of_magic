//! The `mysteries-mod` mod author tool (architecture §6 Validator, §15). The rules live in `mysteries-modhost`;
//! this crate reads folders and zips, runs the loader, prints results and writes zips.

pub mod cli;
pub mod input;
pub mod lints;
pub mod pack;
pub mod scenarios;
