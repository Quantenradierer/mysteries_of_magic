//! The calendar (TRN-01): the date of a turn, from the turn number and the start year in content.
//! Turn 1 is month 0 (January) of the start year, and each turn is one month. Month names are
//! i18n keys, so a date holds the month index only.

/// Months in one calendar year.
pub const MONTHS: u32 = 12;

/// A calendar date: the year and the month index (0 = January).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Date {
    pub year: i64,
    pub month: u8,
}

/// The date of `turn` (1-based; turn 0 reads as turn 1). `None` if the year overflows `i64`.
pub fn date(turn: u32, start_year: i64) -> Option<Date> {
    let elapsed = turn.saturating_sub(1);
    let year = start_year.checked_add(i64::from(elapsed / MONTHS))?;
    let month = u8::try_from(elapsed % MONTHS).ok()?;
    Some(Date { year, month })
}
