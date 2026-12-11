/**
 * "Best date": the single timestamp a file is placed by on a timeline (the
 * `best-date` sort, used by Tools → Timeline). The first of these that yields a
 * date wins:
 *
 *  1. The file NAME, when it starts with `YYYY-MM-DD` or
 *     `YYYY-MM-DD--HH-MM-SS AM/PM` (see fileNameTimestamp).
 *  2. A Markdown file's front matter: `due`, else `date`, timed by `start`
 *     (see frontMatterTimestamp).
 *  3. The file's last-modified time.
 *
 * This module holds the pure, process-neutral parsers for steps 1 and 2; the
 * main process's search does the file I/O and applies the order (see
 * resolveBestTime in `src/main/search.ts`).
 *
 * See: (USER_GUIDE.md#best-date)
 */

import { coerceDueDate, parseStartTime } from './calendarUtil';
import { NO_TIMESTAMP, datePrefixTimestamp, validatedTimestamp } from './timeUtil';

/** The hour a date that has no time of its own is placed at: noon. */
const DATE_ONLY_HOUR = 12;

/**
 * A leading `YYYY-MM-DD`, optionally followed by `--HH-MM-SS` and AM/PM (the
 * AM/PM may follow a space, hyphen or underscore, or nothing; without it the
 * hour is read as 24-hour). The date must not run on into another digit.
 * Capture groups: 1=year, 2=month, 3=day, 4=hour, 5=minute, 6=second, 7=AM/PM.
 */
const FILE_NAME_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:--(\d{2})-(\d{2})-(\d{2})(?:[ _-]?([AaPp][Mm]))?)?(?!\d)/;

/** 24-hour hours from a 12-hour hour and AM/PM, or null when the hour is out of range for the form used. */
function toHours24(hours: number, ampm: string | undefined): number | null {
  if (!ampm) return hours <= 23 ? hours : null;
  if (hours < 1 || hours > 12) return null;
  const pm = ampm.toUpperCase() === 'PM';
  if (hours === 12) return pm ? 12 : 0;
  return pm ? hours + 12 : hours;
}

/**
 * The timestamp a file or folder name starts with: `YYYY-MM-DD--HH-MM-SS AM/PM`
 * (as generateTimestampFileName writes, `…-AM`, or with a space before AM/PM)
 * gives that exact moment; a bare `YYYY-MM-DD` (e.g. `2026-12-11--Journal.md`,
 * `2026-12-11.md`) gives noon that day. A time that is out of range is ignored,
 * leaving the date at noon. Returns NO_TIMESTAMP (NaN) when the name doesn't
 * start with a real calendar date.
 *
 * See: (USER_GUIDE.md#best-date)
 */
export function fileNameTimestamp(name: string): number {
  const m = FILE_NAME_DATE_RE.exec(name);
  if (!m) return NO_TIMESTAMP;
  const year = parseInt(m[1] ?? '', 10);
  const month = parseInt(m[2] ?? '', 10);
  const day = parseInt(m[3] ?? '', 10);
  if (m[4] !== undefined) {
    const hours = toHours24(parseInt(m[4], 10), m[7]);
    const minutes = parseInt(m[5] ?? '', 10);
    const seconds = parseInt(m[6] ?? '', 10);
    if (hours !== null && minutes <= 59 && seconds <= 59) {
      return validatedTimestamp(year, month, day, hours, minutes, seconds);
    }
  }
  return validatedTimestamp(year, month, day, DATE_ONLY_HOUR, 0, 0);
}

/** Whether a date string carries its own time of day (e.g. `12/11/26 03:45 PM`). */
const HAS_TIME_RE = /\d{1,2}:\d{2}/;

/**
 * The timestamp of one front matter date value, or NO_TIMESTAMP. A string may be
 * `MM/DD/YY`, `MM/DD/YYYY` (one-digit month/day fine) or `YYYY-MM-DD`, optionally
 * followed by a time; a Date (from a YAML parser that resolves timestamps) is
 * read by its calendar day. `hasTime` says whether the value gave a time of day.
 */
function frontMatterDate(value: unknown): { ms: number; hasTime: boolean } {
  if (typeof value === 'string') {
    const ms = datePrefixTimestamp(value.trim());
    return { ms, hasTime: !Number.isNaN(ms) && HAS_TIME_RE.test(value) };
  }
  const date = coerceDueDate(value);
  return { ms: date ? date.getTime() : NO_TIMESTAMP, hasTime: false };
}

/**
 * The timestamp from a Markdown file's parsed front matter: the date in `due`,
 * else in `date` (`MM/DD/YY` or `MM/DD/YYYY`, or `YYYY-MM-DD`; one that is
 * present but not a date is skipped, as if absent). Its time of day comes from
 * the `start` property (`HH:MM AM/PM`, or 24-hour `HH:MM`) with seconds zero;
 * without a usable `start`, from a time written in the date value itself; and
 * failing both, noon. Returns NO_TIMESTAMP (NaN) when there is no usable date,
 * including when `frontMatter` is not a mapping.
 *
 * See: (USER_GUIDE.md#best-date)
 */
export function frontMatterTimestamp(frontMatter: unknown): number {
  if (typeof frontMatter !== 'object' || frontMatter === null || Array.isArray(frontMatter)) return NO_TIMESTAMP;
  const props = frontMatter as Record<string, unknown>;
  let found = frontMatterDate(props.due);
  if (Number.isNaN(found.ms)) found = frontMatterDate(props.date);
  if (Number.isNaN(found.ms)) return NO_TIMESTAMP;

  const start = typeof props.start === 'string' ? parseStartTime(props.start) : null;
  if (!start && found.hasTime) return found.ms;
  const d = new Date(found.ms);
  d.setHours(start ? start.hours : DATE_ONLY_HOUR, start ? start.minutes : 0, 0, 0);
  return d.getTime();
}
