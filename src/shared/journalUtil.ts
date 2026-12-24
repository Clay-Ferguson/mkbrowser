// Pure helpers for the daily journal. See: (USER_GUIDE.md#journal)
import { formatDateYmd } from './timeUtil';
import { splitFrontMatter } from './frontMatterUtil';

/** Journal file name for the local day containing `ms`: `YYYY-MM-DD--Journal.md`. */
export function journalFileName(ms: number): string {
  return `${formatDateYmd(ms)}--Journal.md`;
}

/**
 * Returns `content` with a new journal entry line, `<time>: `, appended at the very end
 * (where the editor's cursor is placed). If the file already has entries, one blank line
 * separates the new entry from the last one.
 *
 * Front matter (if the user added any) doesn't count as an entry: a file holding only
 * front matter gets the first entry right below it, with no blank line.
 *
 * See: (USER_GUIDE.md#journal)
 */
export function appendJournalEntry(content: string, time: string): string {
  const entry = `${time}: `;
  const split = splitFrontMatter(content);
  let head = split ? content.slice(0, content.length - split.body.length) : '';
  if (head && !head.endsWith('\n')) head += '\n';
  const body = (split ? split.body : content).trimEnd();
  return body ? `${head}${body}\n\n${entry}` : `${head}${entry}`;
}
