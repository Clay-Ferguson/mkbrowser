/**
 * The tab bar's journal button: opens today's journal file in the Journal Folder
 * in the Markdown editor with a fresh `hh:mm AM/PM: ` line appended (unsaved) and
 * the cursor at the very end, so the user can just type and save.
 *
 * See: (USER_GUIDE.md#journal)
 */

import { api, ipcErrorMessage } from './api';
import { isPathInside, joinPath } from './pathUtil';
import { appendJournalEntry, journalFileName, journalFrontMatter } from '../shared/journalUtil';
import { formatTime12 } from '../shared/timeUtil';
import { removeTOC } from '../shared/tocUtil';
import { GO_TO_DOC_END, type PendingEditOptions } from '../shared/types';
import {
  getItem,
  getSettings,
  navigateToBrowserPath,
  openRootFolder,
  requestDirectoryRefresh,
  setAppError,
  setHighlightItem,
  setPendingEditFile,
  setPendingScrollToFile,
  useAS,
} from '../store';

/**
 * Creates the journal file, starting with `initialContent` (its front matter), if
 * it doesn't exist yet. An existing file is never touched. A concurrent create
 * (EEXIST) is fine: the file is there either way, which the re-check confirms.
 */
async function ensureJournalFile(filePath: string, initialContent: string): Promise<void> {
  if (await api.pathExists(filePath)) return;
  const result = await api.createFile(filePath, initialContent);
  if (!result.success && !(await api.pathExists(filePath))) {
    throw new Error(result.error ?? 'Failed to create file');
  }
}

/**
 * Shows `folder` in the Browse view scrolled to `filePath`. A folder outside the
 * current root becomes the new root (as opening a Recent Folder outside it does),
 * so Up Level, the index tree and history stay consistent.
 */
async function showJournalFolder(folder: string, filePath: string): Promise<void> {
  const rootPath = useAS.getState().rootPath;
  if (rootPath && isPathInside(rootPath, folder)) {
    navigateToBrowserPath(folder, filePath);
    return;
  }
  await api.updateConfig({ browseFolder: folder, curSubFolder: undefined });
  openRootFolder(folder);
  setPendingScrollToFile(filePath);
}

async function openJournalInner(): Promise<void> {
  // Trailing separators dropped so the path matches the listing's own paths.
  const folder = getSettings().journalFolder.trim().replace(/(.)[/\\]+$/, '$1');
  if (!folder) {
    setAppError('No Journal Folder is set. Set one in Settings to use the journal button.');
    return;
  }
  if (!(await api.pathExists(folder))) {
    setAppError(`The Journal Folder "${folder}" does not exist. Create it, or change the Journal Folder in Settings.`);
    return;
  }

  const now = Date.now();
  const filePath = joinPath(folder, journalFileName(now));
  await ensureJournalFile(filePath, journalFrontMatter(now));

  // Already open in the editor (perhaps with unsaved text): leave the buffer alone
  // and just put the cursor at the end. Otherwise seed the buffer with the file's
  // current content plus a new time-stamped line.
  const options: PendingEditOptions = { goToLine: GO_TO_DOC_END };
  if (!getItem(filePath)?.editing) {
    const { content } = await api.readFileWithMtime(filePath);
    // The editor never shows the generated TOC (see useEditMode), so neither does the seed.
    options.editContent = appendJournalEntry(removeTOC(content), formatTime12(now));
  }

  await showJournalFolder(folder, filePath);
  setHighlightItem(filePath);
  setPendingEditFile(filePath, 'browser', options);
  // Re-read the directory so a just-created file is in the listing before the
  // pending edit is consumed — if the journal folder was already the current
  // folder, no navigation-triggered reload would happen.
  requestDirectoryRefresh();
}

/**
 * Opens today's journal (`YYYY-MM-DD--Journal.md` in the Journal Folder setting),
 * creating it if needed. Never rejects: failures go to the app error dialog.
 *
 * See: (USER_GUIDE.md#journal)
 */
export function openJournal(): Promise<void> {
  return openJournalInner().catch((err: unknown) => {
    setAppError(`Could not open the journal: ${ipcErrorMessage(err)}`);
  });
}
