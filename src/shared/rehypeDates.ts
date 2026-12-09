import type { Nodes, Element } from 'hast';
import { DATE_REGEX } from './regexPatterns';
import { extractTimestamp, getDaysFromToday, formatDaysDisplay } from './timeUtil';
import { wrapTextMatches, textSpan } from './rehypeTextMatches';

/**
 * Local rehype plugin: date highlighting.
 *
 * Wraps every date token (`MM/DD/YY` or `MM/DD/YYYY`, optionally with a time — the same
 * `DATE_REGEX` the CodeMirror editor highlights with) in `<span class="md-date">` so the
 * rendered view styles dates like the editor does. Styling lives in `src/index.css`.
 * Each span also gets a `title` holding the time delta from today ("10m 4d ago"), the same
 * text the editor's date hover tooltip shows. The delta is computed when the markdown is
 * rendered, so a view left open across midnight shows it a day stale until it re-renders.
 *
 * Text inside `code`, `pre`, and `a` is left alone (see rehypeTextMatches.ts). Run this before
 * rehype-katex so math is skipped too.
 */
export function rehypeDates() {
  return (tree: Nodes) => {
    // Nearly every text node lacks a slash, so the regex never runs on them.
    wrapTextMatches(tree, { regex: DATE_REGEX, mustContain: '/', wrap: dateSpan });
  };
}

function dateSpan(value: string): Element {
  // DATE_REGEX isn't month-aware, so an impossible date (02/31/26) still gets the highlight
  // but no delta title.
  const timestamp = extractTimestamp(value);
  return Number.isNaN(timestamp)
    ? textSpan('md-date', value)
    : textSpan('md-date', value, { title: formatDaysDisplay(getDaysFromToday(timestamp)) });
}
