import { useState, useEffect, useRef } from 'react';
import { runOp } from '../../renderer/runOp';
import { api } from '../../renderer/api';
import CreateFileDialog from '../dialogs/CreateFileDialog';
import CreateFolderDialog from '../dialogs/CreateFolderDialog';
import ConfirmDialog from '../dialogs/ConfirmDialog';
import SearchDialog from '../dialogs/SearchDialog';
import ReplaceDialog from '../dialogs/ReplaceDialog';
import ExportDialog from '../dialogs/ExportDialog';
import type { ExportOptions } from '../dialogs/ExportDialog';
import HtmlExportDialog from '../dialogs/HtmlExportDialog';
import JoinOptionsDialog from '../dialogs/JoinOptionsDialog';
import SplitOptionsDialog from '../dialogs/SplitOptionsDialog';
import AlertDialog from '../dialogs/AlertDialog';
import BookmarkDialog from '../dialogs/BookmarkDialog';
import { saveSettings } from '../../renderer/config';
import BrowseToolbar from './BrowseToolbar';
import BrowseEntryList from './BrowseEntryList';
import ContinueChatButton from './ContinueChatButton';
import {
  addBookmark,
  cutSelectedItems,
  setCurrentPath,
  setIndexYaml,
  useAS,
  type SearchDefinition,
} from '../../store';
import { getContentWidthClasses } from '../../renderer/styles';
import type { HtmlExportOptions } from '../../shared/shared';
import { generateTimestampFileName } from '../../shared/timeUtil';
import { saveSearchDefinitionToConfig, renameSearchDefinitionInConfig, deleteSearchDefinitionFromConfig, runSearch } from '../../renderer/searchUtil';
import { pasteIntoFolder, deleteSelected, createFileOp, createFolderOp, removePropertiesFromSelected, joinSelectedFiles, splitSelectedFile } from '../../renderer/fileOpsUtil';
import type { JoinOptions } from '../../renderer/joinUtil';
import { getFileName, getParentPath, isSamePath, joinPath } from '../../renderer/pathUtil';
import { exportFolder, exportFolderHtml, replaceInFolder } from '../../renderer/folderToolsOp';
import { reconcileAndRefresh, moveInIndex, moveToEdgeInIndex } from '../../renderer/indexOrderOp';
// The per-file attach workflows, wired into every listing row. See: (file_attachments.md#entry-menu-the-three-attach-items-srccomponentsmenusentrypopupmenutsx)
import { pasteCutAsAttachment, pasteClipboardAsAttachment, attachFromFile, createAttachment } from '../../renderer/attachmentOp';
import { NO_OVERLAY, type BrowseOverlay } from './browseOverlay';
import { getSelectedItems, getSortedEntries } from './browseListing';
import { usePendingBrowseIntents } from './usePendingBrowseIntents';

/** Derives a default export file name from the current folder name. */
function generateExportFileName(currentPath: string): string {
  return `${getFileName(currentPath)}-export.md`;
}

/** Derives a default HTML export folder name: the current folder's own name. */
function generateHtmlExportFolderName(currentPath: string): string {
  return getFileName(currentPath);
}

interface BrowseViewProps {
  lastExportFolder: string;
  onSetLastExportFolder: (folder: string) => void;
}

/**
 * The primary file-browser view: BrowseToolbar above BrowseEntryList, the
 * current folder's entries rendered as typed entry components (markdown,
 * image, text, folder, etc.). This component owns what the two share — the
 * dialogs (one {@link BrowseOverlay} at a time), the row and dialog handlers,
 * the index-yaml bookkeeping for the current folder, and the scroll container
 * whose per-folder position and pending intents usePendingBrowseIntents
 * manages. In index-ordered (document) mode the sort menu is hidden and inline
 * IndexInsertBars replace the create buttons.
 *
 * See: (document_mode.md#overview)
 * See: (file_attachments.md#frontend-rendering-srccomponentsviewsbrowseviewtsx)
 * See: (USER_GUIDE.md#browsing-and-editing)
 * See: (scroll_management.md#per-folder-positions-in-the-browser-view)
 */
function BrowseView({ lastExportFolder, onSetLastExportFolder }: BrowseViewProps) {
  const [overlay, setOverlay] = useState<BrowseOverlay>(NO_OVERLAY);
  // Deliberately not part of `overlay`: it is set when an async op (replace,
  // remove properties) finishes, and by then the user may have opened another
  // dialog that this would otherwise clobber (losing whatever they had typed into it).
  const [resultAlert, setResultAlert] = useState<{ title: string; message: string } | null>(null);

  // Every close is conditional on the overlay still being the one that asked:
  // async ops close their dialog only once they finish, and must not close a
  // different one opened meanwhile (or, for the insert bars, one that was
  // never theirs).
  const closeOverlay = (kind: Exclude<BrowseOverlay['kind'], 'none'>) => {
    setOverlay((o) => (o.kind === kind ? NO_OVERLAY : o));
  };

  const hasIndexFile = useAS(s => s.hasIndexFile);
  const currentPath = useAS(s => s.currentPath);
  const entries = useAS(s => s.currentEntries);
  const contentWidth = useAS(s => s.settings.contentWidth);
  const searchDefinitions = useAS(s => s.settings.searchDefinitions);

  const mainContainerRef = useRef<HTMLElement | null>(null);
  // Per-folder scroll save/restore and pending scroll requests for <main>. See: (scroll_management.md#per-folder-positions-in-the-browser-view)
  const handleMainScroll = usePendingBrowseIntents(mainContainerRef);

  // Load the current folder's .INDEX.yaml into the store when it is index-ordered
  // See: (document_mode.md#the-indexyaml-file)
  useEffect(() => {
    // A slow readIndexYaml can resolve after navigation (or after a newer run
    // for the same folder), so its write is gated on this run still being the
    // latest — otherwise a stale folder's yaml overwrites the current one.
    // On navigation, currentPath changes a render before the new folder's
    // entries arrive, so this can run with the OLD folder's entries paired
    // with the NEW path — computing hasIndex from the wrong folder and
    // fetching/flushing indexYaml against it. Skip such desynced runs; the
    // effect re-runs once the matching entries land. An empty listing carries
    // no path evidence, but hasIndex is necessarily false then, same as before.
    const firstEntry = entries[0];
    if (firstEntry && !isSamePath(getParentPath(firstEntry.path), currentPath)) return;
    let ignore = false;
    // hasIndexFile itself is derived by the store alongside currentEntries.
    const hasIndex = entries.some((e) => e.indexOrder !== undefined);
    if (hasIndex && currentPath) {
      void api.readIndexYaml(currentPath).then((yaml) => {
        if (ignore) return;
        setIndexYaml(yaml);
      });
    } else {
      setIndexYaml(null);
    }
    // Returns the useEffect cleanup (an unsubscribe-style teardown): sets the ignore flag so the pending readIndexYaml() promise can't set state after unmount/re-run.
    return () => {
      ignore = true;
    };
  }, [entries, currentPath]);

  // Reconcile on folder navigation only (not on every file-operation refresh)
  // See: (document_mode.md#when-reconciliation-runs)
  useEffect(() => {
    if (!currentPath) return;
    void api.reconcileIndexedFiles(currentPath, false);
  }, [currentPath]);

  // Also the completion step of an entry's rename or delete.
  const handleRefresh = () => reconcileAndRefresh(currentPath, hasIndexFile);

  const handleMoveEntry = (name: string, direction: 'up' | 'down') => {
    if (currentPath) moveInIndex(currentPath, name, direction);
  };

  const handleMoveEntryToEdge = (name: string, edge: 'top' | 'bottom') => {
    if (currentPath) moveToEdgeInIndex(currentPath, name, edge);
  };

  const doPasteIntoFolder = (folderPath: string) => {
    runOp(async () => {
      await pasteIntoFolder(folderPath, useAS.getState().items);
    }, 'Failed to paste into folder: ');
  };

  // An insert bar's paste button: paste the cut items at that document position.
  // See: (document_mode.md#insert-bars)
  const handlePasteAt = (insertIndex: number) => {
    if (!currentPath) return;
    runOp(async () => {
      await pasteIntoFolder(currentPath, useAS.getState().items, insertIndex, getSortedEntries());
    }, 'Failed to paste into folder: ');
  };

  const performDelete = () => {
    runOp(async () => {
      await deleteSelected(getSelectedItems(useAS.getState().items), currentPath, hasIndexFile, () => closeOverlay('deleteConfirm'));
    }, 'Failed to delete: ');
  };

  const performRemoveProperties = () => {
    closeOverlay('removePropsConfirm');
    const showResult = (message: string) => setResultAlert({ title: 'Remove Properties', message });
    runOp(async () => {
      await removePropertiesFromSelected(getSelectedItems(useAS.getState().items), showResult);
    }, 'Failed to remove properties: ', showResult);
  };

  const handleJoin = (options: JoinOptions) => {
    closeOverlay('joinOptions');
    if (!currentPath) return;
    runOp(async () => {
      await joinSelectedFiles(currentPath, getSelectedItems(useAS.getState().items), hasIndexFile, options);
    }, 'Failed to join files: ');
  };

  const handleSplit = (delimiter: string) => {
    closeOverlay('splitOptions');
    if (!currentPath) return;
    runOp(async () => {
      await splitSelectedFile(currentPath, getSelectedItems(useAS.getState().items), hasIndexFile, delimiter);
    }, 'Failed to split file: ');
  };

  const handleExport = (options: ExportOptions) => {
    if (!currentPath) return;
    closeOverlay('export');
    exportFolder(currentPath, options, onSetLastExportFolder);
  };

  const handleExportHtml = (outputFolder: string, options: HtmlExportOptions) => {
    if (!currentPath) return;
    closeOverlay('exportHtml');
    exportFolderHtml(currentPath, outputFolder, options, onSetLastExportFolder, (message) => setResultAlert({ title: 'Export to Folder (HTML)', message }));
  };

  // Document Mode insert bars ("Create File here" / "Create Folder here"). See: (document_mode.md#insert-bars)
  const handleInsertFileAt = (insertIndex: number) => {
    const fileName = generateTimestampFileName();
    runOp(async () => {
      await createFileOp(fileName, currentPath, insertIndex, getSortedEntries(), () => closeOverlay('createFile'));
    }, 'Failed to create file: ');
  };

  const handleCreateFile = (insertAt: number | null, fileName: string) => {
    runOp(async () => {
      await createFileOp(fileName, currentPath, insertAt, getSortedEntries(), () => closeOverlay('createFile'));
    }, 'Failed to create file: ');
  };

  const handleInsertFolderAt = (insertIndex: number) => {
    setOverlay({ kind: 'createFolder', insertAt: insertIndex });
  };

  const handleCreateFolder = (insertAt: number | null, folderName: string) => {
    runOp(async () => {
      await createFolderOp(folderName, currentPath, insertAt, getSortedEntries(), () => closeOverlay('createFolder'));
    }, 'Failed to create folder: ');
  };

  const handleSearch = (definition: SearchDefinition) => {
    if (!currentPath) return;

    closeOverlay('search');

    // Running a search never saves it — even when it has a name, which just
    // labels the results. Saving (or updating) a definition is only ever done
    // by the dialog's Save button, so a one-off tweak to a saved search can't
    // silently overwrite it.
    runSearch(currentPath, definition);
  };

  const handleReplace = (searchText: string, replaceText: string) => {
    if (!currentPath) return;

    closeOverlay('replace');

    replaceInFolder(currentPath, searchText, replaceText, (message) => setResultAlert({ title: 'Replace Results', message }));
  };

  const handleSaveSearchDefinition = (definition: SearchDefinition) => {
    if (!definition.name) return;
    runOp(async () => {
      await saveSearchDefinitionToConfig(definition);
    }, 'Failed to save search: ');
  };

  const handleRenameSearchDefinition = (oldName: string, newName: string) => {
    runOp(async () => {
      await renameSearchDefinitionInConfig(oldName, newName);
    }, 'Failed to rename search: ');
  };

  const handleDeleteSearchDefinition = (name: string) => {
    runOp(async () => {
      await deleteSearchDefinitionFromConfig(name);
    }, 'Failed to delete search: ');
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Combined header: breadcrumbs left, actions right, wraps responsively */}
      <BrowseToolbar
        onOpenOverlay={setOverlay}
        onPasteIntoFolder={doPasteIntoFolder}
        onShowResult={(title, message) => setResultAlert({ title, message })}
      />

      {/* Main content */}
      <main
        data-testid="browser-main-content"
        ref={mainContainerRef}
        onScroll={handleMainScroll}
        className="flex-1 min-h-0 pb-4 pt-1 pr-3 pl-3 relative overflow-y-auto"
      >
        <div className={getContentWidthClasses(contentWidth)}>
          <BrowseEntryList
            onNavigate={setCurrentPath}
            onRename={handleRefresh}
            onDelete={handleRefresh}
            onPasteIntoFolder={doPasteIntoFolder}
            onPasteAsAttachment={pasteCutAsAttachment}
            onPasteClipboardAsAttachment={pasteClipboardAsAttachment}
            onAttachFromFile={attachFromFile}
            onCreateAttachment={createAttachment}
            onMoveEntry={handleMoveEntry}
            onMoveEntryToEdge={handleMoveEntryToEdge}
            onInsertFileAt={handleInsertFileAt}
            onInsertFolderAt={handleInsertFolderAt}
            onPasteAt={handlePasteAt}
          />
          <ContinueChatButton />
        </div>
      </main>

      {overlay.kind === 'createFile' && (
        <CreateFileDialog
          onCreate={(fileName) => handleCreateFile(overlay.insertAt, fileName)}
          onCancel={() => closeOverlay('createFile')}
        />
      )}

      {overlay.kind === 'createFolder' && (
        <CreateFolderDialog
          onCreate={(folderName) => handleCreateFolder(overlay.insertAt, folderName)}
          onCancel={() => closeOverlay('createFolder')}
        />
      )}

      {overlay.kind === 'search' && (
        <SearchDialog
          onSearch={handleSearch}
          onSave={handleSaveSearchDefinition}
          onCancel={() => closeOverlay('search')}
          onRenameSearchDefinition={handleRenameSearchDefinition}
          onDeleteSearchDefinition={handleDeleteSearchDefinition}
          initialDefinition={overlay.definition}
          searchDefinitions={searchDefinitions}
        />
      )}

      {overlay.kind === 'replace' && (
        <ReplaceDialog
          onReplace={handleReplace}
          onCancel={() => closeOverlay('replace')}
        />
      )}

      {overlay.kind === 'export' && currentPath && (
        <ExportDialog
          defaultFolder={lastExportFolder}
          defaultFileName={generateExportFileName(currentPath)}
          onExport={handleExport}
          onCancel={() => closeOverlay('export')}
        />
      )}

      {overlay.kind === 'exportHtml' && currentPath && (
        <HtmlExportDialog
          sourceFolder={currentPath}
          defaultOutputFolder={joinPath(lastExportFolder || getParentPath(currentPath), generateHtmlExportFolderName(currentPath))}
          defaultFolderName={generateHtmlExportFolderName(currentPath)}
          onExport={handleExportHtml}
          onCancel={() => closeOverlay('exportHtml')}
        />
      )}

      {overlay.kind === 'deleteConfirm' && (
        <ConfirmDialog
          message={`Move ${overlay.count} selected item(s) to trash?`}
          onConfirm={performDelete}
          onCancel={() => closeOverlay('deleteConfirm')}
        />
      )}

      {overlay.kind === 'removePropsConfirm' && (
        <ConfirmDialog
          message={`Remove all front matter properties (except id) from ${overlay.count} selected Markdown file(s)?`}
          onConfirm={performRemoveProperties}
          onCancel={() => closeOverlay('removePropsConfirm')}
        />
      )}

      {overlay.kind === 'joinOptions' && (
        <JoinOptionsDialog
          fileCount={overlay.count}
          onJoin={handleJoin}
          onCancel={() => closeOverlay('joinOptions')}
        />
      )}

      {overlay.kind === 'splitOptions' && (
        <SplitOptionsDialog
          onSplit={handleSplit}
          onCancel={() => closeOverlay('splitOptions')}
        />
      )}

      {/* Edit menu → "Bookmark": bookmarks the browsed folder. See: (USER_GUIDE.md#adding-a-bookmark) */}
      {overlay.kind === 'bookmarkFolder' && (
        <BookmarkDialog
          path={overlay.path}
          isFolder
          onSave={(name) => {
            closeOverlay('bookmarkFolder');
            addBookmark(overlay.path, name, true);
            saveSettings();
          }}
          onCancel={() => closeOverlay('bookmarkFolder')}
        />
      )}

      {overlay.kind === 'cutOrphanConfirm' && (
        <ConfirmDialog
          message="One or more selected files have an attachments folder that is not selected. Cut only the file(s) without their attachments?"
          onConfirm={() => { closeOverlay('cutOrphanConfirm'); cutSelectedItems(); }}
          onCancel={() => closeOverlay('cutOrphanConfirm')}
        />
      )}

      {resultAlert && (
        <AlertDialog
          preserveWhitespace
          title={resultAlert.title}
          message={resultAlert.message}
          onClose={() => setResultAlert(null)}
        />
      )}
    </div>
  );
}

export default BrowseView;
