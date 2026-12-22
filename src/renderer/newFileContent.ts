/**
 * What a brand-new file starts out with when it is created and opened straight in the
 * editor: a Markdown file the user named gets its name as a top-level heading.
 *
 * See: (USER_GUIDE.md#automatic-heading-in-new-files)
 */

import { isMarkdownFile } from '../shared/fileTypes';
import { TIMESTAMP_FILENAME_RE } from '../shared/timeUtil';
import { GO_TO_DOC_END, type PendingEditOptions } from '../shared/types';

/**
 * The initial content for a new file: `# AI Notes` plus a blank line for `AI Notes.md`.
 * Empty for non-Markdown files, and for files left with the default timestamp name,
 * since nobody wants a date like that as a heading.
 */
export function newFileContent(fileName: string): string {
  if (!isMarkdownFile(fileName) || TIMESTAMP_FILENAME_RE.test(fileName)) return '';
  const heading = fileName.slice(0, -'.md'.length).trim();
  return heading ? `# ${heading}\n\n` : '';
}

/**
 * Edit options that open a new file with the cursor below its generated heading, ready to
 * type the body. Undefined when there is no heading, as a blank file needs no options.
 *
 * The buffer is seeded with the same text that is on disk because a `goToLine` alone can
 * be consumed by a short-lived first editor mount, before the content has loaded (see
 * useContentLoader).
 */
export function newFileEditOptions(content: string): PendingEditOptions | undefined {
  return content ? { editContent: content, goToLine: GO_TO_DOC_END } : undefined;
}
