import type { ItemData } from '../shared/types';
import { api } from './api';
import type { FileEntry } from '../global';
import { isTextFile, isMarkdownFile } from '../shared/fileTypes';
import {
  deleteItems,
  clearAllSelections,
  clearAllCutItems,
  setHighlightItem,
  setPendingScrollToFile,
  setPendingEditFile,
  setPendingExpandFile,
  setAppError,
  setCurrentPath,
  navigateToBrowserPath,
  getCurrentPath,
  getHasIndexFile,
  renameItem,
  getItem,
} from '../store';
import { saveSettings } from './config';
import { pasteCutItems, runCutPasteExclusive, deleteSelectedItems, performSplitFile, performJoinFiles, orderPastedNames, findCutItemsFromDifferentFolders } from './edit';
import { arrayBufferToBase64, pasteFromClipboard } from './clipboard';
import { refreshDirectory } from './directoryLoader';
import { reloadExpandedTreeFolder } from './treeNodes';
import { getFileName, getParentPath, joinPath, isSamePath } from './pathUtil';
import { logger, toErrorMessage } from '../shared/logUtil';
import { generateTimestampFileName } from '../shared/timeUtil';
import { newFileContent, newFileEditOptions } from './newFileContent';
import { ATTACH_SUFFIX } from '../shared/specialFiles';
import { removeFrontMatterExceptId } from '../shared/frontMatterUtil';
import { generateFileId, stripFileIdSuffix, withFileIdSuffix } from '../shared/fileIdSuffix';
import type { ClipboardFile } from './clipboardFile';
import { addLinkTargetId } from './linkRepair';
import { DEFAULT_JOIN_OPTIONS, type JoinOptions } from './joinUtil';
import { DEFAULT_SPLIT_DELIMITER, parseSplitDelimiter } from './splitUtil';

/**
 * Returns the attachment folder path for `filePath` (`<filePath>.attach`), creating
 * it on disk if it does not yet exist. When the file lives in the folder currently
 * being browsed and that folder uses index ordering, the new attach folder is also
 * inserted into .INDEX.yaml immediately after its parent file, so it does not get
 * appended to the end of the document by the next reconcile.
 *
 * The index insert is skipped for a file that is *not* in the browsed folder (a file
 * nested inside another .attach folder), where `hasIndexFile` says nothing about the
 * file's own folder.
 *
 * @param filePath - Absolute path of the file that owns the attachments.
 * @returns The attachment folder path, or null if creation failed (error already reported).
 *
 * See: (document_mode.md#insertintoindexyaml)
 * See: (file_attachments.md#creating-the-folder-ensureattachfolder-srcrendererfileopsutilts)
 * See: (USER_GUIDE.md#how-attachments-work)
 */
export async function ensureAttachFolder(filePath: string): Promise<string | null> {
  const attachFolderPath = `${filePath}${ATTACH_SUFFIX}`;
  const exists = await api.pathExists(attachFolderPath);
  if (exists) return attachFolderPath;

  const result = await api.createFolder(attachFolderPath);
  if (!result.success) {
    setAppError(result.error || 'Failed to create attachment folder');
    return null;
  }

  const parentFolder = getParentPath(filePath);
  if (getHasIndexFile() && isSamePath(parentFolder, getCurrentPath())) {
    const fileName = getFileName(filePath);
    await api.insertIntoIndexYaml(parentFolder, `${fileName}${ATTACH_SUFFIX}`, fileName);
  }
  return attachFolderPath;
}

/**
 * Creates a brand-new, empty Markdown file inside `filePath`'s attach folder (creating
 * that folder on demand) and queues the edit that drops the user straight into the
 * editor for it. This is the one-click "start writing an attachment" path, as opposed
 * to {@link ensureAttachFolder}'s other callers, which attach something that already
 * exists.
 *
 * The name is the same timestamp the new-file dialog falls back to, so no naming
 * dialog is needed and two clicks in a row can't collide.
 *
 * @param filePath - Absolute path of the file that will own the attachment.
 *
 * See: (file_attachments.md#entry-menu-the-three-attach-items-srccomponentsmenusentrypopupmenutsx)
 * See: (USER_GUIDE.md#adding-attachments)
 */
export async function createAttachmentFileOp(
  filePath: string
): Promise<void> {
  const attachFolderPath = await ensureAttachFolder(filePath);
  if (!attachFolderPath) return; // ensureAttachFolder already reported the failure

  const newFilePath = joinPath(attachFolderPath, generateTimestampFileName());
  const result = await api.createFile(newFilePath, '');
  if (!result.success) {
    setAppError(result.error || 'Failed to create attachment file');
    return;
  }

  try {
    await api.reconcileIndexedFiles(attachFolderPath, false);
  } catch (err: unknown) {
    setAppError('Failed to update index after creating attachment: ' + toErrorMessage(err));
    return;
  }

  setPendingScrollToFile(newFilePath);
  // Drive expand+edit off the refresh-completion effect in BrowseView (which acts once
  // the new attachment is actually rendered) rather than a fixed timing assumption.
  setPendingEditFile(newFilePath);
  refreshDirectory();
}

/**
 * Resolves an insert position in the displayed listing to the name of the entry it
 * follows in .INDEX.yaml — null for position 0 (the topmost insert bar).
 */
function insertAfterNameAt(insertAtIndex: number, sortedEntries: FileEntry[]): string | null {
  return insertAtIndex > 0 ? sortedEntries[insertAtIndex - 1]?.name ?? null : null;
}

/**
 * Moves all cut items in the store into the given folder, then reconciles the index
 * for both the source and destination folders. A no-op while another paste of the
 * cut items is still running (see {@link runCutPasteExclusive}).
 *
 * @param folderPath - Absolute path of the destination folder.
 * @param items - The current item map from the store (used to find cut items).
 * @param insertAtIndex - Zero-based position in the destination document's listing
 *   (an IndexInsertBar's paste button) at which the pasted items are spliced into its
 *   .INDEX.yaml as one block. If null, the reconcile appends them at the end instead.
 *   A positional paste is also the one paste allowed back into the items' own folder:
 *   nothing moves on disk, and the items are just moved to that position in the
 *   document (see {@link reorderCutItemsInIndex}).
 * @param sortedEntries - The destination's current sorted listing, used to resolve
 *   the "insert after" sibling name when insertAtIndex is set.
 *
 * See: (document_mode.md#insert-bars)
 * See: (USER_GUIDE.md#cut-and-paste)
 */
export async function pasteIntoFolder(
  folderPath: string,
  items: ReadonlyMap<string, ItemData>,
  insertAtIndex: number | null = null,
  sortedEntries: FileEntry[] = []
): Promise<void> {
  await runCutPasteExclusive(() => pasteIntoFolderNow(folderPath, items, insertAtIndex, sortedEntries));
}

async function pasteIntoFolderNow(
  folderPath: string,
  items: ReadonlyMap<string, ItemData>,
  insertAtIndex: number | null,
  sortedEntries: FileEntry[]
): Promise<void> {
  const cutItems = Array.from(items.values()).filter((item) => item.isCut);
  if (cutItems.length === 0) return;

  setAppError(null);

  if (
    insertAtIndex !== null &&
    findCutItemsFromDifferentFolders(cutItems).length === 0 &&
    isSamePath(getParentPath(cutItems[0]!.path), folderPath)
  ) {
    await reorderCutItemsInIndex(folderPath, cutItems, insertAtIndex, sortedEntries);
    return;
  }

  // A positional paste keeps the items in their source document's order, which
  // must be read before the move: the source reconcile below drops their entries.
  const sourceIndex = insertAtIndex !== null
    ? await api.readIndexYaml(getParentPath(cutItems[0]!.path))
    : null;

  // pasteCutItems is the single authority for the "all cut items share one
  // source folder" rule (and reports which items violate it), so we don't
  // re-validate that here. We only need the shared source folder for the
  // post-move index reconcile below, and it's derived there — where the move
  // having happened already guarantees the folder was unique.
  const result = await pasteCutItems(
    cutItems,
    folderPath,
    api.pathExists,
    api.renameFile
  );

  // The move is not atomic: some items may have moved even when the overall
  // result is a failure. Reconcile the store and indexes with whatever actually
  // moved on disk so the UI never desyncs, regardless of success.
  const moved = result.movedPaths.length > 0;
  if (moved) {
    const sourceFolder = getParentPath(cutItems[0]!.path); 
    deleteItems(result.movedPaths);
    // Splice first, then reconcile: the reconcile alone would append the moved
    // items at the end of the destination document.
    const updateDestinationIndex = async () => {
      if (insertAtIndex !== null) {
        const names = orderPastedNames(
          result.movedPaths.map((p) => getFileName(p)),
          (sourceIndex?.files ?? []).map((f) => f.name)
        );
        const insertResult = await api.insertIntoIndexYaml(folderPath, names, insertAfterNameAt(insertAtIndex, sortedEntries));
        if (!insertResult.success) {
          throw new Error(insertResult.error || 'Failed to insert pasted items into the index');
        }
      }
      await api.reconcileIndexedFiles(folderPath, false);
    };
    try {
      await Promise.all([
        api.reconcileIndexedFiles(sourceFolder, false),
        updateDestinationIndex(),
      ]);
    } catch (err: unknown) {
      setAppError('Failed to update index after paste: ' + toErrorMessage(err));
      refreshDirectory();
      return;
    }
  }

  if (!result.success) {
    setAppError(result.error || 'Failed to paste items');
    // Items that failed to move remain cut at their source; leave their cut
    // state intact and only refresh if something actually changed on disk.
    if (moved) refreshDirectory();
    return;
  }

  clearAllCutItems();
  refreshDirectory();
}

/**
 * The same-folder case of a positional paste: the cut items already live in the
 * document, so instead of a move on disk (which pasteCutItems refuses) their
 * .INDEX.yaml entries are moved, as one block in their current document order, to
 * the insert position — insertIntoIndexYaml takes out an already-listed name's old
 * entry before splicing. `sortedEntries` hides the cut items, so the resolved
 * "insert after" name is never one of them. Pasting them right back where they were
 * is allowed and simply rewrites the same order.
 *
 * See: (document_mode.md#insert-bars)
 */
async function reorderCutItemsInIndex(
  folderPath: string,
  cutItems: ItemData[],
  insertAtIndex: number,
  sortedEntries: FileEntry[]
): Promise<void> {
  const indexYaml = await api.readIndexYaml(folderPath);
  const names = orderPastedNames(
    cutItems.map((item) => item.name),
    (indexYaml?.files ?? []).map((f) => f.name)
  );
  const result = await api.insertIntoIndexYaml(folderPath, names, insertAfterNameAt(insertAtIndex, sortedEntries));
  if (!result.success) {
    // Nothing changed; the items stay cut so the user can retry.
    setAppError('Failed to move items in the index: ' + (result.error || 'Unknown error'));
    return;
  }
  clearAllCutItems();
  refreshDirectory();
}

/**
 * Deletes all currently selected items, updates the store, and reconciles the index
 * if an index file is present in the current folder.
 *
 * @param selectedItems - The list of items to delete.
 * @param currentPath - Absolute path of the folder being viewed, used for index reconciliation.
 * @param hasIndexFile - Whether the current folder has an .INDEX.yaml file to reconcile.
 * @param onDismissConfirm - Callback invoked to close any active confirmation dialog.
 *
 * See: (document_mode.md#when-reconciliation-runs)
 * See: (USER_GUIDE.md#delete)
 */
export async function deleteSelected(
  selectedItems: ItemData[],
  currentPath: string | null,
  hasIndexFile: boolean,
  onDismissConfirm: () => void
): Promise<void> {
  if (selectedItems.length === 0) return;

  onDismissConfirm();

  const result = await deleteSelectedItems(selectedItems, api.deleteFile);

  if (!result.success) {
    const failed = result.failedItems;
    setAppError(
      failed.length === 0
        ? 'Failed to delete items'
        : failed.length === 1
          ? `Failed to delete ${failed[0]}`
          : `Failed to delete ${failed.length} items: ${failed.join(', ')}`
    );
  }

  if (result.deletedPaths.length > 0) {
    deleteItems(result.deletedPaths);
    if (currentPath && hasIndexFile) {
      try {
        await api.reconcileIndexedFiles(currentPath, false);
      } catch (err: unknown) {
        setAppError('Failed to update index after delete: ' + toErrorMessage(err));
      }
    }
    refreshDirectory();
  }
}


/**
 * Deletes the (empty) folder being browsed and navigates to its parent. The
 * main process refuses any folder that has content on disk, hidden files
 * included — a lone .INDEX.yaml is the one exception, removed along with the
 * folder — so this can never remove user files the listing doesn't show.
 */
export async function deleteEmptyFolderOp(folderPath: string): Promise<void> {
  const result = await api.deleteEmptyFolder(folderPath);
  if (!result.success) {
    setAppError(`Failed to delete folder: ${result.error ?? 'unknown error'}`);
    return;
  }
  deleteItems([folderPath]);
  // Only leave if the user is still in the folder that was deleted.
  if (isSamePath(getCurrentPath(), folderPath)) {
    setCurrentPath(getParentPath(folderPath));
  }
  refreshDirectory();
}

/**
 * Splices the files created by a split into the folder's .INDEX.yaml so they sit
 * directly after the original file's entry, preserving the split file's position
 * in the document. Without this step the new parts would only be appended to the
 * *end* of the index by the next reconcile, scattering the split content to the
 * bottom of the document.
 *
 * splitFile creates every part (including `-00`) as a new file and deletes the
 * original, so the index still lists the original name when this runs. The parts
 * `-01` … `-NN` are inserted after that entry (or after its attach folder, which
 * must stay immediately behind its file), and the closing reconcile re-points the
 * original's entry to the new `-00` file in place via its front-matter id — the
 * id travels with part 0's content. Front-matter ids are optional, so when the
 * original's entry has none, `-00` is inserted too and the reconcile simply drops
 * the deleted original's entry. If the original has no entry at all, the inserts
 * are skipped and the reconcile appends every part at the end.
 *
 * @param currentPath - Absolute path of the folder that was split into.
 * @param originalName - Filename of the file that was split (now deleted).
 * @param filePaths - All files produced by the split, `-00` first (document order).
 *
 * See: (document_mode.md#when-reconciliation-runs)
 */
async function insertSplitPartsIntoIndex(
  currentPath: string,
  originalName: string,
  filePaths: string[]
): Promise<void> {
  const names = filePaths.map((p) => getFileName(p));

  const indexYaml = await api.readIndexYaml(currentPath);
  const entries = indexYaml?.files ?? [];
  const entryNames = entries.map((f) => f.name);
  const anchorIdx = entryNames.indexOf(originalName);
  if (anchorIdx !== -1) {
    const attachName = `${originalName}${ATTACH_SUFFIX}`;
    let insertAfter = entryNames[anchorIdx + 1] === attachName ? attachName : originalName;
    // With an id, the original's entry becomes `-00`'s (see above); without one it can't.
    const toInsert = entries[anchorIdx]!.id ? names.slice(1) : names;
    for (const name of toInsert) {
      const result = await api.insertIntoIndexYaml(currentPath, name, insertAfter);
      if (!result.success) {
        throw new Error(result.error || `Failed to insert "${name}" into the index`);
      }
      insertAfter = name;
    }
  }

  const result = await api.reconcileIndexedFiles(currentPath, false);
  if (!result.success) {
    throw new Error(result.error || 'Failed to reconcile the index');
  }
}

/**
 * Splits the single selected text/Markdown file into numbered parts wherever `delimiter`
 * occurs (by default, at every blank line). Every part is written to a new numbered file (`-00`, `-01`,
 * `-02`, …) and the original file is deleted once they all exist. See `splitUtil.ts` for the
 * transactional details. In a Document Mode folder, the parts are spliced into .INDEX.yaml at
 * the original file's position so the document order is preserved. Clears all selections and
 * refreshes the directory view on success.
 *
 * @param currentPath - Absolute path of the folder containing the file.
 * @param selectedItems - The selected items; exactly one text or Markdown file is expected.
 * @param hasIndexFile - Whether the current folder has an .INDEX.yaml file to update.
 * @param delimiter - Literal text to split on, with real newline characters — the
 *   Split Options dialog's input after `parseSplitDelimiter`.
 *
 * See: (USER_GUIDE.md#split-1)
 */
export async function splitSelectedFile(
  currentPath: string,
  selectedItems: ItemData[],
  hasIndexFile: boolean,
  delimiter: string = parseSplitDelimiter(DEFAULT_SPLIT_DELIMITER)
): Promise<void> {
  const result = await performSplitFile(selectedItems, api, delimiter);

  if (!result.success) {
    setAppError(result.error || 'Failed to split file.');
    return;
  }

  // The files changed on disk; keep .INDEX.yaml in sync before the refresh. An
  // index failure is surfaced but doesn't suppress the refresh — the split
  // itself succeeded, and the next reconcile heals the index. performSplitFile
  // guarantees exactly one selected item on success, so its name is the name of
  // the (now deleted) file that was split.
  if (hasIndexFile && result.filePaths) {
    try {
      await insertSplitPartsIntoIndex(currentPath, selectedItems[0]!.name, result.filePaths);
    } catch (err: unknown) {
      setAppError('Failed to update index after split: ' + toErrorMessage(err));
    }
  }

  clearAllSelections();
  refreshDirectory();
}

/**
 * Concatenates two or more selected text/Markdown files, in filename order, into the
 * alphabetically first of them, separated by a blank-line delimiter (`\n\n\n`) — the inverse of
 * `splitSelectedFile`. Front matter on the appended files is converted to a fenced YAML block,
 * and those source files are deleted only after the write is verified. See `joinUtil.ts` for the
 * details. In a Document Mode folder, .INDEX.yaml is reconciled afterwards so the deleted
 * sources' entries are dropped (the surviving target keeps its entry and position). Clears all
 * selections and refreshes the directory view on success.
 *
 * @param currentPath - Absolute path of the folder containing the files.
 * @param selectedItems - The selected items; two or more text or Markdown files are expected.
 * @param hasIndexFile - Whether the current folder has an .INDEX.yaml file to reconcile.
 * @param options - Join options chosen in the Join Options dialog (e.g. filename headings).
 *
 * See: (document_mode.md#when-reconciliation-runs)
 * See: (USER_GUIDE.md#join-1)
 */
export async function joinSelectedFiles(
  currentPath: string,
  selectedItems: ItemData[],
  hasIndexFile: boolean,
  options: JoinOptions = DEFAULT_JOIN_OPTIONS
): Promise<void> {
  const result = await performJoinFiles(selectedItems, api, options);

  if (!result.success) {
    setAppError(result.error || 'Failed to join files.');
    return;
  }

  // The joined-away source files are gone from disk; reconcile drops their
  // stale index entries while the surviving target keeps its entry and
  // position. An index failure is surfaced but doesn't suppress the refresh —
  // the join itself succeeded, and the next reconcile heals the index.
  if (hasIndexFile) {
    try {
      await api.reconcileIndexedFiles(currentPath, false);
    } catch (err: unknown) {
      setAppError('Failed to update index after join: ' + toErrorMessage(err));
    }
  }

  clearAllSelections();
  refreshDirectory();
}

/**
 * Shared implementation behind {@link createFileOp} and {@link createFolderOp}: creates the
 * item on disk, closes the dialog, optionally inserts it into the folder's .INDEX.yaml at a
 * specific position, highlights and scrolls to it, then refreshes the directory.
 *
 * @param itemName - Name of the file or folder to create.
 * @param currentPath - Absolute path of the parent folder.
 * @param insertAtIndex - Zero-based index at which to insert the item in the index, or null to append.
 * @param sortedEntries - Current sorted entries, used to resolve the "insert after" sibling name.
 * @param create - The create call to perform (e.g. api.createFile / api.createFolder).
 * @param failureMessage - Fallback error message if the create call reports failure.
 * @param onCloseDialog - Closes the originating dialog; always called exactly once.
 * @param refresh - Brings the view up to date once the item exists; see {@link createFileOp}.
 * @param onCreated - Optional post-create hook, invoked with the new item's absolute path.
 *
 * See: (document_mode.md#insert-bars)
 */
async function createItemOp(
  itemName: string,
  currentPath: string,
  insertAtIndex: number | null,
  sortedEntries: FileEntry[],
  create: (itemPath: string) => Promise<{ success: boolean; error?: string }>,
  failureMessage: string,
  onCloseDialog: () => void,
  refresh: () => void,
  onCreated?: (itemPath: string) => void
): Promise<void> {
  const itemPath = joinPath(currentPath, itemName);
  const result = await create(itemPath);

  onCloseDialog();

  if (!result.success) {
    setAppError(result.error || failureMessage);
    return;
  }

  try {
    if (insertAtIndex !== null) {
      const insertResult = await api.insertIntoIndexYaml(currentPath, itemName, insertAfterNameAt(insertAtIndex, sortedEntries));
      if (!insertResult.success) {
        throw new Error(insertResult.error || `Failed to insert "${itemName}" into the index`);
      }
    }
  } catch (err: unknown) {
    setAppError('Failed to insert item into index: ' + toErrorMessage(err));
    return;
  }

  setHighlightItem(itemPath);
  setPendingScrollToFile(itemPath);
  refresh();
  onCreated?.(itemPath);
}

/**
 * Creates a new file in the current folder, optionally inserting it at a specific position
 * in the folder's .INDEX.yaml. For Markdown and text files, immediately opens the item
 * in edit mode after creation. A Markdown file the user named starts with that name as its
 * heading (see newFileContent).
 *
 * @param fileName - The name of the new file (e.g. "notes.md").
 * @param currentPath - Absolute path of the folder where the file will be created.
 * @param insertAtIndex - Zero-based position at which to insert the new file in the index.
 *   If null, the file is appended by the next reconcile rather than inserted explicitly.
 * @param sortedEntries - The current sorted list of folder entries, used to resolve the
 *   "insert after" sibling name when insertAtIndex is set.
 * @param onCloseDialog - Callback invoked to close the "new file" dialog.
 * @param refresh - Brings the view up to date once the file exists. Defaults to
 *   `refreshDirectory`; the index tree passes a navigation to the file's folder instead,
 *   which loads the listing itself.
 *
 * See: (USER_GUIDE.md#inserting-new-files-and-folders)
 * See: (USER_GUIDE.md#automatic-heading-in-new-files)
 */
export async function createFileOp(
  fileName: string,
  currentPath: string | null,
  insertAtIndex: number | null,
  sortedEntries: FileEntry[],
  onCloseDialog: () => void,
  refresh: () => void = refreshDirectory
): Promise<void> {
  if (!currentPath) return;
  const content = newFileContent(fileName);
  await createItemOp(
    fileName,
    currentPath,
    insertAtIndex,
    sortedEntries,
    (filePath) => api.createFile(filePath, content),
    'Failed to create file',
    onCloseDialog,
    refresh,
    (filePath) => {
      if (isMarkdownFile(fileName) || isTextFile(fileName)) {
        // Drive expand+edit off the refresh-completion effect in BrowseView (which acts
        // once the new item is actually rendered) rather than a fixed timing assumption.
        setPendingEditFile(filePath, newFileEditOptions(content));
      }
    }
  );
}

/**
 * Creates a new subfolder in the current folder, optionally inserting it at a specific
 * position in the folder's .INDEX.yaml.
 *
 * @param folderName - The name of the new subfolder.
 * @param currentPath - Absolute path of the parent folder where the subfolder will be created.
 * @param insertAtIndex - Zero-based position at which to insert the new folder in the index.
 *   If null, the folder is appended by the next reconcile rather than inserted explicitly.
 * @param sortedEntries - The current sorted list of folder entries, used to resolve the
 *   "insert after" sibling name when insertAtIndex is set.
 * @param onCloseDialog - Callback invoked to close the "new folder" dialog.
 *
 * See: (USER_GUIDE.md#inserting-new-files-and-folders)
 */
export async function createFolderOp(
  folderName: string,
  currentPath: string | null,
  insertAtIndex: number | null,
  sortedEntries: FileEntry[],
  onCloseDialog: () => void
): Promise<void> {
  if (!currentPath) return;
  await createItemOp(
    folderName,
    currentPath,
    insertAtIndex,
    sortedEntries,
    api.createFolder,
    'Failed to create folder',
    onCloseDialog,
    refreshDirectory
  );
}

/**
 * "Make Folder" on a file entry: creates a sibling folder named after the file's stem
 * (the name without its extension) and moves the file — plus its `.attach` folder, if
 * any — into it, so `dir/My Bike.md` becomes `dir/My Bike/My Bike.md`.
 *
 * In Document Mode the new folder takes over the file's slot in the parent's
 * .INDEX.yaml rather than being appended to the end by the next reconcile. Refuses
 * (with an app error) when something already exists at the folder's path.
 *
 * @param filePath - Absolute path of the file to wrap in a folder.
 *
 * See: (document_mode.md#insertintoindexyaml)
 * See: (USER_GUIDE.md#make-folder-wrap-a-file-in-a-folder)
 */
export async function makeFolderForFileOp(filePath: string): Promise<void> {
  const parentFolder = getParentPath(filePath);
  const fileName = getFileName(filePath);
  const dotIndex = fileName.lastIndexOf('.');
  const folderName = dotIndex > 0 ? fileName.substring(0, dotIndex).trim() : fileName;
  const folderPath = joinPath(parentFolder, folderName);
  const newFilePath = joinPath(folderPath, fileName);

  setAppError(null);
  try {
    if (await api.pathExists(folderPath)) {
      setAppError(`Cannot make folder: "${folderName}" already exists in this folder.`);
      return;
    }
    const createResult = await api.createFolder(folderPath);
    if (!createResult.success) {
      setAppError(createResult.error || `Failed to create folder "${folderName}"`);
      return;
    }

    // Only splice into an index that already exists — insertIntoIndexYaml would
    // otherwise create one, silently switching a plain folder into Document Mode.
    if (await api.readIndexYaml(parentFolder)) {
      const insertResult = await api.insertIntoIndexYaml(parentFolder, folderName, fileName);
      if (!insertResult.success) {
        setAppError(insertResult.error || `Failed to insert "${folderName}" into the index`);
      }
    }

    // renameFile only carries a .attach folder along within the same directory, so a
    // move into the new folder has to take it across explicitly.
    const attachName = `${fileName}${ATTACH_SUFFIX}`;
    const attachPath = joinPath(parentFolder, attachName);
    if (await api.pathExists(attachPath)) {
      const newAttachPath = joinPath(folderPath, attachName);
      if (!(await api.renameFile(attachPath, newAttachPath))) {
        setAppError(`Could not move "${attachName}" into "${folderName}".`);
        refreshDirectory();
        await reloadExpandedTreeFolder(parentFolder);
        return;
      }
      renameItem(attachPath, newAttachPath, attachName);
    }

    if (!(await api.renameFile(filePath, newFilePath))) {
      setAppError(`Could not move "${fileName}" into "${folderName}".`);
      refreshDirectory();
      await reloadExpandedTreeFolder(parentFolder);
      return;
    }
    // Remaps bookmarks, calendar events, etc. to the moved file; true means a bookmark
    // changed and settings must be persisted.
    if (renameItem(filePath, newFilePath, fileName)) {
      saveSettings();
    }

    // Drops the moved file's (now stale) entry from the parent's index.
    await api.reconcileIndexedFiles(parentFolder, false);

    // Show the new folder in the IndexTreeView (a no-op if the parent isn't expanded).
    await reloadExpandedTreeFolder(parentFolder);
  } catch (err: unknown) {
    setAppError(`Failed to make folder for "${fileName}": ${toErrorMessage(err)}`);
    refreshDirectory();
    await reloadExpandedTreeFolder(parentFolder);
    return;
  }

  // Browse into the new folder, with the moved file highlighted. Changing
  // currentPath is what triggers the directory load, so no refreshDirectory().
  navigateToBrowserPath(folderPath, newFilePath);
  setHighlightItem(newFilePath, { history: false });
}

/**
 * Gives the non-Markdown file at `filePath` an id in its name — `report.pdf` →
 * `report--<id>.pdf` (see shared/fileIdSuffix.ts) — so a link to it can later be repaired
 * by id. Only called once the user has agreed to the rename (the editor's "Paste Link",
 * via AddLinkIdDialog). The rename carries the file's `.attach` folder and `.INDEX.yaml`
 * entry along, and the store and listings are updated as after any rename. A file open in
 * the editor is left alone (renaming it would fight the edit buffer).
 *
 * Resolves to the file's new path, or to `filePath` itself when it wasn't renamed
 * (failures are logged, and the caller then links to the file as it is); never rejects.
 *
 * See: (USER_GUIDE.md#inserting-links-to-other-files)
 */
export async function addFileIdSuffixOp(filePath: string, id: string): Promise<string> {
  if (getItem(filePath)?.editing) return filePath;
  const newName = withFileIdSuffix(getFileName(filePath), id);
  const newPath = joinPath(getParentPath(filePath), newName);
  try {
    if (!(await api.renameFile(filePath, newPath))) {
      logger.warn(`[fileOps] Could not rename ${filePath} to add its id: "${newName}" may already exist`);
      return filePath;
    }
  } catch (err: unknown) {
    logger.warn(`[fileOps] Failed to rename ${filePath} to add its id:`, err);
    return filePath;
  }
  // Remaps bookmarks, calendar events, etc. to the renamed file; true means a bookmark
  // changed and settings must be persisted.
  if (renameItem(filePath, newPath, newName)) {
    saveSettings();
  }
  refreshDirectory();
  return newPath;
}

/** Writes `file` (see ClipboardFile) to the new path `destPath`, never overwriting; resolves to an error message, or null on success. */
async function writeClipboardFile(file: ClipboardFile, destPath: string): Promise<string | null> {
  if (file.kind === 'path') {
    const result = await api.copyFileExclusive(file.sourcePath, destPath);
    return result.success ? null : (result.error ?? 'Failed to copy file');
  }
  const base64 = arrayBufferToBase64(await file.blob.arrayBuffer());
  return (await api.writeFileBinary(destPath, base64)) ? null : 'Failed to write image (the name may already exist)';
}

/**
 * The subfolder "Create & Paste File" saves into when "Save in Attachments Folder" is ticked:
 * one shared folder beside the edited file, unlike a file's own `.attach` folder.
 *
 * See: (USER_GUIDE.md#inserting-links-to-other-files)
 */
export const ATTACHMENTS_FOLDER = 'attachments';

/**
 * Resolves to `folder`'s `attachments` subfolder, creating it when missing, or to null after
 * reporting a failure through the app error dialog (including when the name is taken by a
 * file). A create that loses a race with another one still finds the folder. Never rejects.
 */
async function ensureAttachmentsFolder(folder: string): Promise<string | null> {
  const path = joinPath(folder, ATTACHMENTS_FOLDER);
  try {
    if (!(await api.pathExists(path))) {
      const result = await api.createFolder(path);
      if (!result.success && !(await api.pathExists(path))) {
        setAppError(`Failed to create the "${ATTACHMENTS_FOLDER}" folder: ${result.error ?? 'unknown error'}`);
        return null;
      }
    }
    if (!(await api.isDirectory(path))) {
      setAppError(`Cannot save into "${ATTACHMENTS_FOLDER}": a file with that name already exists`);
      return null;
    }
  } catch (err: unknown) {
    setAppError(`Failed to create the "${ATTACHMENTS_FOLDER}" folder: ${toErrorMessage(err)}`);
    return null;
  }
  return path;
}

/**
 * The editor's "Create & Paste File": saves the clipboard's file (see findClipboardFile) as
 * `name` in `folder` — or, with `toAttachments`, in `folder`'s `attachments` subfolder
 * (created on demand, see ATTACHMENTS_FOLDER) — ready to be linked by id. Any other than a Markdown file gets a fresh
 * id in its name — `diagram.png` → `diagram--<id>.png` — replacing any id `name` already
 * carries, so a copy never shares its original's id. A copied Markdown file keeps `name`
 * and gets its id in front matter instead (see addLinkTargetId), since a Markdown file's
 * name is never read for one. The .INDEX.yaml of the folder written to (and of `folder`,
 * which may have just gained the `attachments` subfolder) is reconciled and the listing
 * refreshed; nothing is scrolled to, as the user is still editing.
 *
 * Resolves to the new file's path and the id its link should carry in its title ('' for a
 * non-Markdown file, whose id is in its name), or null after reporting a failure through
 * the app error dialog. Never rejects.
 *
 * See: (USER_GUIDE.md#inserting-links-to-other-files)
 */
export async function createPastedFileOp(
  folder: string,
  name: string,
  file: ClipboardFile,
  toAttachments = false,
): Promise<{ path: string; id: string } | null> {
  const destFolder = toAttachments ? await ensureAttachmentsFolder(folder) : folder;
  if (!destFolder) return null;
  const markdown = isMarkdownFile(name);
  const finalName = markdown ? name : withFileIdSuffix(stripFileIdSuffix(name), generateFileId());
  const destPath = joinPath(destFolder, finalName);
  try {
    const error = await writeClipboardFile(file, destPath);
    if (error) {
      setAppError(`Failed to create "${finalName}": ${error}`);
      return null;
    }
  } catch (err: unknown) {
    setAppError(`Failed to create "${finalName}": ${toErrorMessage(err)}`);
    return null;
  }
  const id = markdown ? await addLinkTargetId(destPath) : '';
  // The file exists by now, so a failed index update is only logged: the link still goes in.
  for (const dir of destFolder === folder ? [folder] : [destFolder, folder]) {
    await api.reconcileIndexedFiles(dir, false).catch((err: unknown) => {
      logger.warn(`[fileOps] Failed to update the index of ${dir} after creating ${finalName}:`, err);
    });
  }
  refreshDirectory();
  return { path: destPath, id };
}

/**
 * Pastes image or text content from the system clipboard as a new file in the current folder.
 * On success: reconciles the folder's .INDEX.yaml, refreshes the directory view, scrolls to
 * the new file, and expands it in the file tree. No-ops if the clipboard is empty or unsupported.
 *
 * @param currentPath - Absolute path of the folder where the clipboard content will be saved.
 *   Pass null to no-op (e.g. when no folder is open).
 *
 * See: (document_mode.md#when-reconciliation-runs)
 */
export async function pasteFromClipboardOp(
  currentPath: string | null
): Promise<void> {
  if (!currentPath) return;

  const result = await pasteFromClipboard(
    currentPath,
    api.writeFileBinary,
    api.writeFile
  );

  if (result.success && result.fileName) {
    const filePath = joinPath(currentPath, result.fileName);
    try {
      await api.reconcileIndexedFiles(currentPath, false);
    } catch (err: unknown) {
      setAppError('Failed to update index after paste: ' + toErrorMessage(err));
      return;
    }
    setPendingScrollToFile(filePath);
    // Drive the expand off the refresh-completion effect in BrowseView (which acts
    // once the pasted item is actually rendered) rather than a fixed timing assumption.
    setPendingExpandFile(filePath);
    refreshDirectory();
  } else if (result.error) {
    setAppError(result.error);
  }
}

/**
 * Clears every front-matter property except `id` from each selected Markdown file (see
 * {@link removeFrontMatterExceptId}). Folders and non-Markdown files in the selection are
 * silently skipped. A file that can't be read or written, or whose front matter is
 * malformed, is left untouched and counted in the summary rather than aborting the rest.
 * Refreshes the directory view when anything changed.
 *
 * @param selectedItems - The selected items; only Markdown files are processed.
 * @param onResult - Receives a user-facing summary only when something went wrong (no
 *   Markdown files selected, or some files were skipped); a clean run reports nothing.
 */
export async function removePropertiesFromSelected(
  selectedItems: Pick<ItemData, 'path' | 'name' | 'isDirectory'>[],
  onResult: (message: string) => void
): Promise<void> {
  const files = selectedItems.filter((item) => !item.isDirectory && isMarkdownFile(item.name));
  if (files.length === 0) {
    onResult('No Markdown files are selected.');
    return;
  }

  let changed = 0;
  let unchanged = 0;
  const failed: string[] = [];
  for (const file of files) {
    const read = await api.readFile(file.path);
    if (!read.ok) {
      failed.push(`${file.name} (could not be read)`);
      continue;
    }
    const result = removeFrontMatterExceptId(read.content);
    if (result.status === 'unchanged') {
      unchanged++;
    } else if (result.status === 'malformed') {
      failed.push(`${file.name} (malformed front matter)`);
    } else if ((await api.writeFile(file.path, result.content)).ok) {
      changed++;
    } else {
      failed.push(`${file.name} (could not be written)`);
    }
  }

  if (changed > 0) refreshDirectory();

  // Success is silent — the refreshed view shows the result. Only report problems.
  if (failed.length === 0) return;
  const lines = [`Removed properties from ${changed} file(s).`];
  if (unchanged > 0) lines.push(`${unchanged} file(s) had no properties to remove.`);
  lines.push('', 'Skipped:', ...failed.map((f) => `  ${f}`));
  onResult(lines.join('\n'));
}

/**
 * Single-file form of {@link removePropertiesFromSelected}, for an entry's own
 * "Remove Properties" menu item: acts on the one Markdown file regardless of the
 * checkbox selection, reporting problems (only) through `onResult`.
 *
 * @param filePath - Absolute path of the Markdown file.
 * @param onResult - Receives the user-facing summary.
 */
export async function removePropertiesFromFile(
  filePath: string,
  onResult: (message: string) => void
): Promise<void> {
  await removePropertiesFromSelected([{ path: filePath, name: getFileName(filePath), isDirectory: false }], onResult);
}
