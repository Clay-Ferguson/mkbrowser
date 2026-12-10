// Pure helpers for the daily journal. See: (USER_GUIDE.md#journal)
import { formatDateYmd } from './timeUtil';

/** Journal file name for the local day containing `ms`: `YYYY-MM-DD--Journal.md`. */
export function journalFileName(ms: number): string {
  return `${formatDateYmd(ms)}--Journal.md`;
}

/**
 * Returns `content` with a new journal entry line, `<time>: `, appended at the very end
 * (where the editor's cursor is placed). A non-empty file gets a `---` horizontal rule
 * above the new line so entries are visibly separated. The blank line before `---` is
 * required: directly under a text line, `---` would turn that line into a setext H2
 * heading instead of a rule.
 *
 * See: (USER_GUIDE.md#journal)
 */
export function appendJournalEntry(content: string, time: string): string {
  const trimmed = content.trimEnd();
  const entry = `${time}: `;
  return trimmed ? `${trimmed}\n\n---\n\n${entry}` : entry;
}
