import fs from 'node:fs';
import { logger, toErrorMessage } from '../shared/logUtil';
import { mapWithConcurrency } from '../shared/asyncUtil';
import { contentPreviewLine, isContentPreviewFile } from '../shared/searchHelpers';

/**
 * How much of each file is read for its Content column text. Enough for any
 * real front matter block plus the first lines after it, while a huge `.txt`
 * log costs no more than a small file.
 */
const PREVIEW_READ_BYTES = 64 * 1024;
/** Files read at once, so a full 500-result list never fans out into 500 open handles. */
const PREVIEW_READ_CONCURRENCY = 16;

/** The first PREVIEW_READ_BYTES of a file, decoded as UTF-8. */
async function readFileHead(filePath: string): Promise<string> {
  const handle = await fs.promises.open(filePath, 'r');
  const buffer = Buffer.alloc(PREVIEW_READ_BYTES);
  return handle.read(buffer, 0, PREVIEW_READ_BYTES, 0)
    .then(({ bytesRead }) => buffer.toString('utf8', 0, bytesRead))
    .finally(() => handle.close());
}

/**
 * The Search Results Content column's text for each `.md`/`.txt` file among
 * `filePaths` (see contentPreviewLine), keyed by path. Only the start of each
 * file is read (PREVIEW_READ_BYTES). Files of other types, files with no text
 * line, and files that can't be read get no entry; a read failure is logged,
 * never thrown, so one bad file can't blank the whole column.
 *
 * See: (USER_GUIDE.md#search-results)
 */
export async function readContentPreviews(filePaths: readonly string[]): Promise<Record<string, string>> {
  const eligible = filePaths.filter(isContentPreviewFile);
  const lines = await mapWithConcurrency(eligible, PREVIEW_READ_CONCURRENCY, async (filePath) => {
    try {
      return contentPreviewLine(await readFileHead(filePath));
    } catch (err) {
      logger.warn(`Could not read content preview for ${filePath}: ${toErrorMessage(err)}`);
      return '';
    }
  });
  const previews: Record<string, string> = {};
  eligible.forEach((filePath, i) => {
    const line = lines[i];
    if (line) previews[filePath] = line;
  });
  return previews;
}
