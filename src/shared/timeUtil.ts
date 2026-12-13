import { DATE_REGEX } from '../shared/regexPatterns';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Whole-string variant of the shared date pattern, for parsing a string that is
// entirely a date/date-time value. Built once from the single source of truth.
const DATE_REGEX_ANCHORED = new RegExp(`^\\s*${DATE_REGEX.source}\\s*$`);

// Whole-string ISO 8601 date form: YYYY-MM-DD, optionally followed by a
// 24-hour HH:MM[:SS] time separated by 'T' or a space. Accepted only by
// parseDateString (front-matter values), NOT by the free-text DATE_REGEX
// convention: YAML front matter like `date: 2026-07-15` is the idiomatic
// place ISO dates appear, and js-yaml delivers them to us as plain strings.
// Timezone suffixes (Z / ±HH:MM) are not accepted — like every other date in
// the app, the value is interpreted as local time.
// Capture groups: 1=year, 2=month, 3=day, 4=hour, 5=minute, 6=seconds.
const ISO_DATE_REGEX_ANCHORED =
  /^\s*(\d{4})-(\d{2})-(\d{2})(?:[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?)?\s*$/;

/**
 * Sentinel returned by the date parsers when no valid date is found. NaN cannot
 * collide with any real `Date.getTime()` result (including 0 = 1970-01-01 UTC
 * and the negative values of pre-1970 dates), so callers must test for "found"
 * with `Number.isNaN(...)` rather than a `> 0` / `=== 0` comparison.
 */
export const NO_TIMESTAMP = Number.NaN;

/**
 * Builds a timestamp from calendar components (month is 1-based), validating
 * that the calendar date actually exists.
 *
 * The regexes cap day at 31 but are not month-aware, so impossible dates like
 * `02/31/2025` match. `new Date(...)` silently rolls those over (Feb 31 → Mar 3),
 * which would produce a confident but wrong result. After constructing the Date
 * we verify the month and day survived round-trip; if not, the date is impossible
 * and we return NO_TIMESTAMP.
 *
 * ⚠️ Legacy Date-constructor pitfall: `new Date(y, ...)` maps a year in 0–99 to
 * 1900+y instead of the literal year. Years that small can reach us from ISO
 * strings like `0099-12-31` (the ISO regex accepts any \d{4} year), so after
 * construction we restore the real year with setFullYear — otherwise we'd
 * silently return a 19xx timestamp while the month/day round-trip check passes
 * (only the year is wrong, and the check doesn't look at the year).
 * setFullYear is applied *after* the constructor may have rolled an impossible
 * month/day forward, which is safe: rolling changes month/day, so the round-trip
 * check below still rejects those inputs.
 */
export function validatedTimestamp(
  year: number, month: number, day: number,
  hours: number, minutes: number, seconds: number,
): number {
  const date = new Date(year, month - 1, day, hours, minutes, seconds);
  if (year >= 0 && year < 100) {
    date.setFullYear(year);
  }
  if (date.getMonth() !== month - 1 || date.getDate() !== day) {
    return NO_TIMESTAMP;
  }
  return date.getTime();
}

/**
 * Converts a DATE_REGEX match into a timestamp via validatedTimestamp.
 *
 * Capture groups (see dateRegex.ts): 1=month, 2=day, 3=year, 4=hour, 5=minute,
 * 6=seconds, 7=AM/PM. Two-digit years are interpreted as 2000+YY.
 */
function timestampFromMatch(match: RegExpMatchArray): number {
  const month = parseInt(match[1] ?? '', 10);
  const day = parseInt(match[2] ?? '', 10);
  let year = parseInt(match[3] ?? '', 10);

  // Convert 2-digit year to 4-digit (assumes 2000s). This must key off the
  // *digit count*, not the numeric value: DATE_REGEX's year group is
  // (\d{4}|\d{2}), so a 4-digit year like "0026" also parses to a value < 100,
  // but it names the literal year 26 and must not be bumped to 2026 (a value
  // check would turn "07/18/0026" into 2026). Years below 100 that survive
  // un-bumped are handled by validatedTimestamp's setFullYear correction for
  // the Date constructor's 1900+y mapping.
  if ((match[3] ?? '').length === 2) {
    year += 2000;
  }

  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  if (match[4]) {
    // Time part exists
    hours = parseInt(match[4], 10);
    minutes = parseInt(match[5] ?? '', 10);
    seconds = match[6] ? parseInt(match[6], 10) : 0; // Default to 0 if seconds not provided
    const ampm = match[7]?.toUpperCase();

    // Convert to 24-hour format
    if (ampm === 'PM' && hours !== 12) {
      hours += 12;
    } else if (ampm === 'AM' && hours === 12) {
      hours = 0;
    }
  }

  return validatedTimestamp(year, month, day, hours, minutes, seconds);
}

/**
 * Detects timestamps in MM/DD/YYYY, MM/DD/YY, or with HH:MM:SS AM/PM or HH:MM AM/PM format
 * Two-digit years are interpreted as 2000+YY (e.g., "26" becomes "2026")
 * Returns the timestamp in milliseconds, or NO_TIMESTAMP (NaN) if not found
 *
 * @param content - The text content to search for timestamps
 * @returns Timestamp in milliseconds since epoch, or NO_TIMESTAMP if not found
 *
 * See: (USER_GUIDE.md#advanced-search-predicates)
 */
export function extractTimestamp(content: string): number {
  // Find the first date in the content using the shared pattern (see dateRegex.ts).
  // DATE_REGEX is non-global, so .match() returns the first match with groups.
  const match = content.match(DATE_REGEX);
  if (!match) return NO_TIMESTAMP;
  return timestampFromMatch(match);
}

/**
 * Checks if a timestamp (in milliseconds) represents a time in the past
 * 
 * @param timestamp - The timestamp in milliseconds since epoch (NO_TIMESTAMP/NaN is treated as invalid)
 * @param lookbackDays - Optional number of days to look back from now
 * @returns True if the timestamp is in the past (and within lookbackDays, if provided), false otherwise
 *
 * See: (USER_GUIDE.md#advanced-search-predicates)
 */
export function past(timestamp: number, lookbackDays?: number): boolean {
  // NaN means "no date found" (see NO_TIMESTAMP)
  if (Number.isNaN(timestamp)) {
    return false;
  }
  
  const now = Date.now();
  if (lookbackDays === undefined) {
    return timestamp < now;
  }

  const maxLookbackMs = lookbackDays * MS_PER_DAY;
  const cutoff = now - maxLookbackMs;
  return timestamp < now && timestamp >= cutoff;
}

/**
 * Checks if a timestamp (in milliseconds) represents a time in the future
 * 
 * @param timestamp - The timestamp in milliseconds since epoch (NO_TIMESTAMP/NaN is treated as invalid)
 * @param lookaheadDays - Optional number of days to look ahead from now
 * @returns True if the timestamp is in the future (and within lookaheadDays, if provided), false otherwise
 *
 * See: (USER_GUIDE.md#advanced-search-predicates)
 */
export function future(timestamp: number, lookaheadDays?: number): boolean {
  // NaN means "no date found" (see NO_TIMESTAMP)
  if (Number.isNaN(timestamp)) {
    return false;
  }
  
  const now = Date.now();
  if (lookaheadDays === undefined) {
    return timestamp > now;
  }

  const maxLookaheadMs = lookaheadDays * MS_PER_DAY;
  const cutoff = now + maxLookaheadMs;
  return timestamp > now && timestamp <= cutoff;
}

/**
 * Checks if a timestamp (in milliseconds) represents today's date
 * 
 * @param timestamp - The timestamp in milliseconds since epoch (NO_TIMESTAMP/NaN is treated as invalid)
 * @returns True if the timestamp's date matches today's date, false otherwise
 *
 * See: (USER_GUIDE.md#advanced-search-predicates)
 */
export function today(timestamp: number): boolean {
  // NaN means "no date found" (see NO_TIMESTAMP)
  if (Number.isNaN(timestamp)) {
    return false;
  }
  
  const now = new Date();
  const checkDate = new Date(timestamp);
  
  return (
    now.getFullYear() === checkDate.getFullYear() &&
    now.getMonth() === checkDate.getMonth() &&
    now.getDate() === checkDate.getDate()
  );
}

/**
 * Parses a string that is entirely a date or date-time value.
 * Accepts the app's MM/DD/YYYY or MM/DD/YY convention (optional HH:MM[:SS]
 * AM/PM), and additionally the ISO 8601 form YYYY-MM-DD (optional 24-hour
 * HH:MM[:SS], separated by 'T' or a space) since that is the idiomatic way to
 * write dates in YAML front matter — the main consumer of this function via
 * the advanced-search `ts()` helper. All values are interpreted
 * as local time. Returns milliseconds since epoch, or NO_TIMESTAMP (NaN) if
 * the string cannot be parsed or names an impossible calendar date.
 *
 * See: (USER_GUIDE.md#advanced-search-predicates)
 */
export function parseDateString(value: string): number {
  const match = value.match(DATE_REGEX_ANCHORED);
  if (match) return timestampFromMatch(match);

  const iso = value.match(ISO_DATE_REGEX_ANCHORED);
  if (!iso) return NO_TIMESTAMP;
  return validatedTimestamp(
    parseInt(iso[1] ?? '', 10), parseInt(iso[2] ?? '', 10), parseInt(iso[3] ?? '', 10),
    iso[4] ? parseInt(iso[4], 10) : 0,
    iso[5] ? parseInt(iso[5], 10) : 0,
    iso[6] ? parseInt(iso[6], 10) : 0,
  );
}

/**
 * The advanced-search `ts()` helper: a date string parsed by parseDateString, or
 * a number taken as an existing ms timestamp (so `ts(f.modified)` is the same as
 * `f.modified`). Returns NO_TIMESTAMP (NaN) for an unparseable string or a
 * non-finite number.
 *
 * See: (USER_GUIDE.md#advanced-search-predicates)
 */
export function toTimestamp(value: string | number): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NO_TIMESTAMP;
  return parseDateString(value);
}

/** Returns today's date formatted as `MM/DD/YY` (two-digit year). */
export function formatDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const year = String(now.getFullYear()).slice(-2);
  return `${month}/${day}/${year}`;
}

/**
 * Calculate the number of days between a timestamp and today.
 * Negative = past, positive = future, 0 = today.
 */
export function getDaysFromToday(timestamp: number): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const targetDate = new Date(timestamp);
  targetDate.setHours(0, 0, 0, 0);
  const diffMs = targetDate.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Format a days-from-today value as a human-readable time delta string.
 * Examples: "today", "yesterday", "tomorrow", "3 days ago", "1y 2m 5d away".
 */
export function formatDaysDisplay(days: number): string {
  if (days === 0) return 'today';
  if (days === -1) return 'yesterday';
  if (days === 1) return 'tomorrow';

  const absDays = Math.abs(days);
  const suffix = days < 0 ? 'ago' : 'away';

  // For small values (< 31 days), just show days
  if (absDays < 31) {
    return `${absDays} day${absDays !== 1 ? 's' : ''} ${suffix}`;
  }

  // Calculate years, months, and remaining days
  const years = Math.floor(absDays / 365);
  const remainingAfterYears = absDays % 365;
  const months = Math.floor(remainingAfterYears / 30);
  const remainingDays = remainingAfterYears % 30;

  // Build the display string, omitting zero values
  const parts: string[] = [];
  if (years > 0) parts.push(`${years}y`);
  if (months > 0) parts.push(`${months}m`);
  if (remainingDays > 0) parts.push(`${remainingDays}d`);

  return `${parts.join(' ')} ${suffix}`;
}

/**
 * Appends the relative time delta to a date (or date-time) string, e.g. "10/8/2016 — 10y 2d ago".
 * A value that contains no recognizable date is returned unchanged.
 *
 * See: (USER_GUIDE.md#property-types)
 */
export function formatDateWithDelta(value: string): string {
  const timestamp = extractTimestamp(value);
  if (Number.isNaN(timestamp)) return value;
  return `${value} — ${formatDaysDisplay(getDaysFromToday(timestamp))}`;
}

/** A leading `YYYY-MM-DD`, alone or followed by whitespace or an ISO 'T' and anything (e.g. a time). */
const YMD_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?=[\sT]|$)/;

/**
 * A leading `MM/DD/YYYY` or `MM/DD/YY` (the app's DATE_REGEX convention, so a
 * one-digit month or day is fine too), alone or followed by whitespace and
 * anything (e.g. a time). Capture groups: 1=month, 2=day, 3=year.
 */
const MDY_PREFIX_RE = /^(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/(\d{4}|\d{2})(?=\s|$)/;

/**
 * An optional time right after a prefix date: a space or ISO 'T', then
 * `H:MM`, `HH:MM` or `HH:MM:SS`, optionally followed by AM/PM. Capture groups:
 * 1=hour, 2=minute, 3=seconds, 4=AM/PM.
 */
const TIME_AFTER_DATE_RE = /^[T\s]\s*(\d{1,2}):([0-5]\d)(?::([0-5]\d))?(?:\s*([AaPp][Mm])\b)?/;

const MIDNIGHT: [number, number, number] = [0, 0, 0];

/** The 24-hour [hours, minutes, seconds] at the start of `rest` (see TIME_AFTER_DATE_RE), or midnight when there is none or it is out of range. */
function timeAfterDate(rest: string): [number, number, number] {
  const match = rest.match(TIME_AFTER_DATE_RE);
  if (!match) return MIDNIGHT;
  let hours = parseInt(match[1] ?? '', 10);
  const minutes = parseInt(match[2] ?? '', 10);
  const seconds = match[3] ? parseInt(match[3], 10) : 0;
  const ampm = match[4]?.toUpperCase();
  if (ampm) {
    if (hours < 1 || hours > 12) return MIDNIGHT;
    if (ampm === 'PM' && hours !== 12) hours += 12;
    else if (ampm === 'AM' && hours === 12) hours = 0;
  } else if (hours > 23) {
    return MIDNIGHT;
  }
  return [hours, minutes, seconds];
}

/**
 * The timestamp of a value's leading `YYYY-MM-DD`, `MM/DD/YYYY` or `MM/DD/YY`
 * date (a two-digit year means 20YY), plus the time right after it when there
 * is one (`hh:mm AM/PM`, 24-hour `HH:MM[:SS]`, or after an ISO 'T'); without a
 * readable time it is midnight. The date may stand alone or be followed by a
 * space (or, for YYYY-MM-DD, an ISO 'T') and anything else. Returns
 * NO_TIMESTAMP when the value doesn't start with a real calendar date.
 *
 * See: (USER_GUIDE.md#sorting-by-a-column)
 */
export function datePrefixTimestamp(value: string): number {
  let year: number, month: number, day: number, rest: string;
  const ymd = value.match(YMD_PREFIX_RE);
  const mdy = ymd ? null : value.match(MDY_PREFIX_RE);
  if (ymd) {
    year = parseInt(ymd[1] ?? '', 10);
    month = parseInt(ymd[2] ?? '', 10);
    day = parseInt(ymd[3] ?? '', 10);
    rest = value.slice(ymd[0].length);
  } else if (mdy) {
    const yearText = mdy[3] ?? '';
    // Two-digit years mean 20YY, keyed off the digit count (see timestampFromMatch).
    year = parseInt(yearText, 10) + (yearText.length === 2 ? 2000 : 0);
    month = parseInt(mdy[1] ?? '', 10);
    day = parseInt(mdy[2] ?? '', 10);
    rest = value.slice(mdy[0].length);
  } else {
    return NO_TIMESTAMP;
  }
  // The time is in range (timeAfterDate checks it), so it can't roll the date
  // over and validatedTimestamp's month/day check still judges the date alone.
  return validatedTimestamp(year, month, day, ...timeAfterDate(rest));
}

/**
 * How many calendar days from today a value's leading date is (negative =
 * past, 0 = today, positive = future). The date is one datePrefixTimestamp
 * reads; any time after it is ignored: only the calendar date counts. Returns
 * undefined when the value doesn't start with a real calendar date.
 *
 * See: (USER_GUIDE.md#search-results)
 */
export function datePrefixDaysFromToday(value: string): number | undefined {
  const timestamp = datePrefixTimestamp(value);
  if (Number.isNaN(timestamp)) return undefined;
  return getDaysFromToday(timestamp);
}

/**
 * The time delta string ("today", "3 days ago", "1y 2m 5d away", …) for a value
 * that starts with a date (see datePrefixDaysFromToday). Returns undefined when
 * the value doesn't start with a real calendar date.
 *
 * See: (USER_GUIDE.md#search-results)
 */
export function datePrefixDeltaString(value: string): string | undefined {
  const days = datePrefixDaysFromToday(value);
  return days === undefined ? undefined : formatDaysDisplay(days);
}

/** Generates a folder name from the current date/time in `YYYY-MM-DD--HH-MM-SS-AM/PM` format. */
export function generateTimestampFolderName(): string {
  const now = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  const hours24 = now.getHours();
  const hours12 = hours24 % 12 || 12;
  const ampm = hours24 < 12 ? 'AM' : 'PM';
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}--${pad(hours12)}-${pad(now.getMinutes())}-${pad(now.getSeconds())}-${ampm}`;
}

/** Generates a markdown filename from the current date/time in `YYYY-MM-DD--HH-MM-SS-AM/PM.md` format. */
export function generateTimestampFileName(): string {
  return `${generateTimestampFolderName()}.md`;
}

// Matches filenames produced by generateTimestampFileName() (the
// YYYY-MM-DD--HH-MM-SS-AM/PM.md convention). Kept next to the generator so the
// two stay in sync.
export const TIMESTAMP_FILENAME_RE = /^\d{4}-\d{2}-\d{2}--\d{2}-\d{2}-\d{2}-(AM|PM)\.md$/;

/** Formats a timestamp as just its local date, `YYYY-MM-DD`. See: (USER_GUIDE.md#search-results) */
export function formatDateYmd(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Formats a timestamp as just its local time, `hh:mm AM/PM` (12-hour, hours
 * zero-padded, no seconds) — the app's standard time format.
 *
 * See: (USER_GUIDE.md#journal)
 */
export function formatTime12(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = d.getHours();
  return `${pad(hours % 12 || 12)}:${pad(d.getMinutes())} ${hours < 12 ? 'AM' : 'PM'}`;
}

/**
 * Formats a timestamp as a local `YYYY-MM-DD hh:mm AM/PM` (12-hour, zero-padded
 * so values line up in a monospace column). With `omitMidnightTime`, a time of
 * exactly 00:00 is left off and just the date is returned — for values that are
 * dates rather than moments (e.g. a custom sort's `ts(p.due)`).
 *
 * See: (USER_GUIDE.md#search-results)
 */
export function formatDateTime12(ms: number, omitMidnightTime = false): string {
  const d = new Date(ms);
  const date = formatDateYmd(ms);
  if (omitMidnightTime && d.getHours() === 0 && d.getMinutes() === 0) return date;
  return `${date} ${formatTime12(ms)}`;
}

/**
 * Formats a timestamp as a local `YYYY-MM-DD hh:mm:ss AM/PM` (12-hour,
 * zero-padded) — formatDateTime12 with seconds, for log entries.
 */
export function formatDateTimeSeconds12(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = d.getHours();
  return `${formatDateYmd(ms)} ${pad(hours % 12 || 12)}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${hours < 12 ? 'AM' : 'PM'}`;
}

/**
 * Formats an elapsed time in milliseconds as hours, minutes and seconds, e.g.
 * "3m 2s". Zero-valued units are omitted ("30s", "1h 5s"), and hours is the
 * largest unit, so multi-day durations just get a large hour count ("75h 4m 9s").
 * Partial seconds are dropped; anything under one second is "<1s".
 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  if (totalSeconds < 1) return '<1s';

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0) parts.push(`${seconds}s`);
  return parts.join(' ');
}

/** Returns the current date/time formatted as `MM/DD/YY HH:MM AM/PM`. */
export function formatTimestamp(): string {
  return `${formatDate()} ${formatTime12(Date.now())}`;
}

