// Pure helpers for the daily journal. See: (USER_GUIDE.md#journal)
import { formatDateYmd } from './timeUtil';
import { splitFrontMatter } from './frontMatterUtil';

/** Journal file name for the local day containing `ms`: `YYYY-MM-DD--Journal.md`. */
export function journalFileName(ms: number): string {
  return `${formatDateYmd(ms)}--Journal.md`;
}

/**
 * Returns `content` with a new journal entry line, `<time>: `, appended at the very end
 * (where the editor's cursor is placed). If the file already has entries, a `---`
 * horizontal rule goes directly above the new line (no blank line between them) so
 * entries are visibly separated. The blank line before `---` is required: directly
 * under a text line, `---` would turn that line into a setext H2 heading instead of a
 * rule.
 *
 * Front matter (if the user added any) doesn't count as an entry: a file holding only
 * front matter gets the first entry right below it, with no separator.
 *
 * See: (USER_GUIDE.md#journal)
 */
export function appendJournalEntry(content: string, time: string): string {
  const entry = `${time}: `;
  const split = splitFrontMatter(content);
  let head = split ? content.slice(0, content.length - split.body.length) : '';
  if (head && !head.endsWith('\n')) head += '\n';
  const body = (split ? split.body : content).trimEnd();
  return body ? `${head}${body}\n\n---\n${entry}` : `${head}${entry}`;
}
