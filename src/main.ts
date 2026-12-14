import { app, BrowserWindow, ipcMain, dialog, Menu, protocol, net, shell, nativeImage } from 'electron';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import started from 'electron-squirrel-startup';
import { initConfig, getConfig, updateConfig, flushConfig } from './main/configMgr';
import type { AppConfig, ReadFileResult, FileReadResult, FileWriteResult, FrontMatterIdResult, ExifWriteResult, ThesaurusLookup, SearchOutcome, SearchDefinition, ChatTurnMode, HtmlExportOptions, HtmlExportResult, HtmlExportTargetCheck, FolderAnalysisResult } from './shared/shared';
import { TEST_HOOKS_ARG } from './shared/shared';

import { readDirectory, isFolderEmpty, deleteEmptyFolder, renameEntry, findSymlinks, createSymlink, isBrokenSymlink } from './main/fileUtil';
import { parseFrontMatter } from './shared/frontMatterUtil';
import { reconcileIndexedFiles, insertIntoIndexYaml, moveInIndexYaml, moveToEdgeInIndexYaml, ensureFrontMatterId, withIndexLock, type IndexMutationResult } from './main/indexUtil';
import { readIndexYaml } from './main/indexFile';
import { frontMatterFileSaved } from './main/frontMatterHandler';
import { writeFileAtomic } from './main/atomicWrite';
import { processTOC } from './shared/tocUtil';
import { orderObjectFrontMatter } from './shared/objects/userTypes';
import { searchAndReplace, type ReplaceResult } from './main/searchAndReplace';
import { findFileByIdSuffix, findMarkdownById } from './main/findById';
import { parseIgnoredPaths } from './shared/searchHelpers';
import { searchFolderWithTotal } from './main/search';
import { getAdvancedQuerySyntaxError } from './main/advancedQuery';
import { createExclusiveSearchRunner, SearchCancelledError } from './main/searchRunner';
import { analyzeFolderHashtags } from './main/folderAnalysis';
import { loadCalendarEvents, loadCalendarEventsForFiles, type CalendarEventResult } from './main/calendarLoader';
import { readContentPreviews } from './main/contentPreview';
import { startCalendarWatcher, stopCalendarWatcher } from './main/calendarWatcher';
import { scanFolderTree, type FolderGraphLinkData, type FolderGraphResult } from './main/folderGraph';
import { scanFolderGraphLinks } from './main/folderGraphLinks';
import { loadTags } from './main/tagLoader';
import { lookupThesaurus } from './main/thesaurusUtil';
import { fetchUrlTitle } from './main/urlTitle';
import { readClipboardFilePaths } from './main/clipboardFiles';
import type { TagCategory } from './shared/tagUtil';
import { handleAskAI, handleRewriteContent, handleRewriteContentSection, saveThinking, startChatTurn, friendlyAIError } from './main/ai/aiUtil';
import { hasScriptedAnswer, queueScriptedAnswer } from './main/ai/langGraph';
import type { StreamCallbacks } from './main/ai/langGraph';
import { getUsageWithCosts, resetUsage } from './main/ai/usageTracker';
import { ensureAiLogDir } from './main/ai/aiFileLog';
import { readExifMetadata, readImageDimensions, writeExifMetadata } from './main/exifUtil';
import { logger, toErrorMessage } from './shared/logUtil';
import { exportFolderContents, exportToPdf } from './main/exportUtil';
import { checkExportTarget, exportFolderToHtml } from './main/htmlExport/folderHtmlExport';
import { runShellScript } from './main/launcherUtil';
import { resolveStartupArg } from './main/startupArg';
import { findHelpDocsFolder } from './main/helpDocs';

// Feature flag: set to false to revert to non-streaming AI responses (no popup).
const ENABLE_STREAM_RESPONSE: boolean = true;

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

// Register custom protocol for serving local files (must be done before app ready)
protocol.registerSchemesAsPrivileged([
  { scheme: 'local-file', privileges: { bypassCSP: true, stream: true, supportFetchAPI: true } }
]);

import type { FileEntry } from './global';
import { INDEX_FILENAME } from './shared/specialFiles';

let mainWindow: BrowserWindow | null = null;

// File named on the command line, resolved at startup; the renderer opens it in single-file mode
let startupFile: string | null = null;

// Setup the local-file protocol handler
function setupLocalFileProtocol(): void {
  protocol.handle('local-file', (request) => {
    // URL format: local-file:///absolute/path/to/file
    const filePath = decodeURIComponent(request.url.slice('local-file://'.length));
    return net.fetch(`file://${filePath}`);
  });
}

const createWindow = () => {
  // Load app icon - handle both development and production paths
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'icon-256.png')
    : path.join(app.getAppPath(), 'icon-256.png');
  
  logger.log('Icon path:', iconPath, 'Exists:', fs.existsSync(iconPath));
  const icon = nativeImage.createFromPath(iconPath);
  logger.log('Icon isEmpty:', icon.isEmpty());

  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: icon,

    // need transparent backgrount to fix the classic Linux "ghost border" syndrome
    transparent: true, // This often snaps the border out of existence
    backgroundColor: '#00000000', // Ensure the background starts fully clear
    
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // Already the Electron default, but stated explicitly so a future
      // Electron default change (or another flag interaction) can't silently
      // un-sandbox the renderer. The preload is contextBridge-only, so it
      // runs fine sandboxed.
      sandbox: true,
      // Enable Chromium's built-in PDFium viewer so PDFs render inside an
      // <embed type="application/pdf"> (see PdfViewer.tsx) instead of being
      // downloaded. Modern Chromium exposes only the PDF viewer here — legacy
      // NPAPI/Flash plugins are gone — so this is limited to PDF display and is
      // compatible with the sandbox/contextIsolation settings above.
      plugins: true,
      // Tells the preload to enable test-only renderer hooks (see ElectronAPI.testHooksEnabled).
      // Never set in the packaged app.
      additionalArguments: app.isPackaged ? [] : [TEST_HOOKS_ARG],
    },
  });

  // Electron shows no native right-click menu by default, so provide one for
  // copying selected text and for cut/paste in editable fields. Without this,
  // right-clicking a text selection does nothing at all.
  mainWindow.webContents.on('context-menu', (_event, params) => {
    const items: Electron.MenuItemConstructorOptions[] = [];
    if (params.isEditable) {
      items.push(
        { role: 'cut', enabled: params.editFlags.canCut },
        { role: 'copy', enabled: params.editFlags.canCopy },
        { role: 'paste', enabled: params.editFlags.canPaste },
        { type: 'separator' },
        { role: 'selectAll' },
      );
    } else if (params.selectionText.trim()) {
      items.push({ role: 'copy' });
    }
    if (items.length > 0) {
      Menu.buildFromTemplate(items).popup();
    }
  });

  // and load the index.html of the app.
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL)
      .catch((err: unknown) => logger.error('Failed to load dev server URL:', err));
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    ).catch((err: unknown) => logger.error('Failed to load index.html:', err));
  }

  // Open the DevTools in development
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.webContents.openDevTools();
  }
};

// IPC Handlers
/**
 * Directories whose corrupt-index error dialog has already been shown, so one
 * broken .INDEX.yaml doesn't stack a dialog on every browse/reconcile. An entry
 * is cleared as soon as an index operation on that directory succeeds again
 * (i.e. the user fixed or removed the file), so a later re-corruption alerts anew.
 */
const corruptIndexAlerted = new Set<string>();

/**
 * Surfaces the mutators' `corruptIndex` failure (an .INDEX.yaml that exists but
 * cannot be loaded — see IndexMutationResult in indexUtil.ts) as a native,
 * impossible-to-miss error dialog. The renderer largely fires these operations
 * without checking results, so main is the one place this can be made loud.
 * Passes the result through unchanged for the IPC reply.
 *
 * See: (document_mode.md#atomic-serialized-index-updates)
 */
function alertIfCorruptIndex(dirPath: string, result: IndexMutationResult): IndexMutationResult {
  if (result.corruptIndex) {
    if (!corruptIndexAlerted.has(dirPath)) {
      corruptIndexAlerted.add(dirPath);
      dialog.showErrorBox(
        `Problem with ${INDEX_FILENAME}`,
        `MkBrowser cannot read this index file:\n\n${path.join(dirPath, INDEX_FILENAME)}\n\n${result.error ?? 'Unknown error'}\n\n` +
          `To protect your custom file ordering, MkBrowser will NOT modify this file, and ordering operations in this folder will fail until it is fixed. ` +
          `Please inspect the file — it may have been hand-edited or corrupted (e.g. by a sync conflict). Repair it, or delete it to start over.`,
      );
    }
  } else if (result.success) {
    corruptIndexAlerted.delete(dirPath);
  }
  return result;
}

/**
 * Where a folder picker should open.
 *
 * Electron 43 changed `showOpenDialog` to default `defaultPath` to the user's
 * Downloads folder when it is omitted, which also stops the OS from restoring
 * the directory the user last picked. For a folder browser, Downloads is almost
 * never the right place to land, so we open on the folder currently being
 * browsed. Returns undefined — deferring to the OS default — when there is no
 * such folder yet (first run) or it has since been deleted or unmounted, since
 * pointing a dialog at a missing path is worse than not pointing it anywhere.
 */
function folderPickerDefaultPath(): string | undefined {
  const { browseFolder } = getConfig();
  return browseFolder && fs.existsSync(browseFolder) ? browseFolder : undefined;
}

function setupIpcHandlers(): void {
  // Quit the application
  ipcMain.handle('quit', () => {
    app.quit();
  });

  // Load dictionary files for spell checking
  ipcMain.handle('load-dictionary', async (): Promise<{ affData: string; dicData: string }> => {
    const dictionaryPath = app.isPackaged
      ? path.join(process.resourcesPath, 'dictionaries')
      : path.join(app.getAppPath(), 'resources', 'dictionaries');

    const affPath = path.join(dictionaryPath, 'en_US.aff');
    const dicPath = path.join(dictionaryPath, 'en_US.dic');

    const [affData, dicData] = await Promise.all([
      fs.promises.readFile(affPath, 'utf-8'),
      fs.promises.readFile(dicPath, 'utf-8'),
    ]);

    return { affData, dicData };
  });

  // Thesaurus lookup for the editor's synonym pane. The data file is read and indexed
  // lazily on the first call (see thesaurusUtil), so users who never open the editor
  // never pay for it. A missing or corrupt file resolves to no synonyms rather than
  // rejecting — the pane simply stays empty instead of surfacing an error mid-edit.
  // See: (thesaurus_view.md#the-ipc-surface)
  // See: (USER_GUIDE.md#thesaurus)
  ipcMain.handle('lookup-thesaurus', async (_event, word: string): Promise<ThesaurusLookup> => {
    return lookupThesaurus(word, {
      resourcesPath: process.resourcesPath,
      appPath: app.getAppPath(),
      isPackaged: app.isPackaged,
    }).catch((err: unknown) => {
      logger.error('Thesaurus lookup failed:', err);
      return { lemma: null, synonyms: [] };
    });
  });

  // Title of the web page at a pasted URL, used to prefill the editor's "Insert link" dialog.
  // Reads only HTML, and only the first few hundred KB of it (see urlTitle); resolves to ''
  // on any failure so the dialog simply opens without a suggestion.
  ipcMain.handle('fetch-url-title', (_event, url: string): Promise<string> => fetchUrlTitle(url, net.fetch));

  // The user's home folder, resolved per OS (/home/<user>, /Users/<user>, C:\\Users\\<user>)
  ipcMain.handle('get-home-dir', () => app.getPath('home'));

  // Get the in-memory config (no file I/O after startup)
  ipcMain.handle('get-config', () => {
    return getConfig();
  });

  // Merge partial config updates into in-memory state and flush to disk.
  // Renderer callers send only the keys they own; the merge happens here on
  // the single main-process thread, so concurrent updates can't clobber.
  ipcMain.handle('update-config', (_event, updates: Partial<AppConfig>): Promise<void> => {
    // updateConfig mutates in-memory state synchronously and returns a promise
    // that resolves once the change is flushed to disk. Returning it lets the
    // renderer's `await api.updateConfig(...)` resolve after persist (and surface
    // write errors) without blocking the main-process event loop.
    return updateConfig(updates);
  });

  // Set window title
  ipcMain.handle('set-window-title', (_event, title: string): void => {
    if (mainWindow) {
      mainWindow.setTitle(title);
    }
  });

  // Open folder selection dialog
  ipcMain.handle('select-folder', async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select a folder to browse',
      defaultPath: folderPickerDefaultPath(),
    });
    if (!result.canceled && result.filePaths.length > 0) {
      return result.filePaths[0]!; 
    }
    return null;
  });

  // Location of the bundled Help documents folder (null if missing)
  ipcMain.handle('get-help-docs-path', (): Promise<string | null> => findHelpDocsFolder());

  // Absolute path of the command-line startup file (null if none)
  ipcMain.handle('get-startup-file', (): string | null => startupFile);


  // Open file selection dialog (single file)
  ipcMain.handle('select-file', async (_event, title: string): Promise<string | null> => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      title,
      defaultPath: folderPickerDefaultPath(),
    });
    if (!result.canceled && result.filePaths.length > 0) {
      return result.filePaths[0]!;
    }
    return null;
  });

  // Read directory contents
  ipcMain.handle('read-directory', async (_event, dirPath: string): Promise<FileEntry[]> => {
    return readDirectory(dirPath);
  });

  // Read a single file's content. Returns a discriminated result so callers can
  // tell an unreadable file (ok: false) apart from a successfully-read empty
  // file (ok: true, content: '') — a distinction destructive callers such as
  // joinFiles rely on to avoid dropping/overwriting content on a failed read.
  ipcMain.handle('read-file', async (_event, filePath: string): Promise<ReadFileResult> => {
    try {
      const content = await fs.promises.readFile(filePath, 'utf-8');
      return { ok: true, content };
    } catch (error) {
      logger.error('Error reading file:', error);
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });

  // Read a file's content together with the mtime/size captured from the same
  // open file handle, so the renderer can stamp its content cache with the
  // mtime the bytes actually correspond to. The fstat happens BEFORE the read:
  // if a write lands between the two, the content is newer than the recorded
  // mtime, which at worst causes one redundant re-read later — it can never
  // validate stale content. Unlike read-file this rejects on failure, so the
  // caller can distinguish an unreadable file from an empty one.
  ipcMain.handle('read-file-with-mtime', async (_event, filePath: string): Promise<FileReadResult> => {
    const handle = await fs.promises.open(filePath, 'r');
    try {
      const stats = await handle.stat();
      const content = await handle.readFile({ encoding: 'utf-8' });
      return { content, mtime: stats.mtimeMs, size: stats.size };
    } finally {
      await handle.close();
    }
  });

  // Read EXIF metadata from an image file
  // See: (USER_GUIDE.md#image-viewer-and-exif-metadata)
  ipcMain.handle('read-exif', async (_event, filePath: string): Promise<Record<string, Record<string, string>>> => {
    try {
      return await readExifMetadata(filePath);
    } catch (error) {
      logger.error('Error reading EXIF data:', error);
      return {};
    }
  });

  // Read an image's intrinsic dimensions from its file header (used by the
  // renderer to reserve layout space before lazy-loaded images arrive)
  ipcMain.handle('get-image-dimensions', async (_event, filePath: string): Promise<{ width: number; height: number } | null> => {
    try {
      return await readImageDimensions(filePath);
    } catch (error) {
      logger.error('Error reading image dimensions:', error);
      return null;
    }
  });

  // Write EXIF metadata to an image file
  // See: (USER_GUIDE.md#editing-exif-data)
  ipcMain.handle('write-exif', async (_event, filePath: string, data: Record<string, Record<string, string>>): Promise<ExifWriteResult> => {
    try {
      return await writeExifMetadata(filePath, data);
    } catch (error) {
      logger.error('Error writing EXIF data:', error);
      return { ok: false, warnings: [String(error)] };
    }
  });

  // Check if path exists
  ipcMain.handle('path-exists', async (_event, checkPath: string): Promise<boolean> => {
    try {
      await fs.promises.stat(checkPath);
      return true;
    } catch {
      return false;
    }
  });

  // Check whether a path is a directory (false when missing or not a directory)
  ipcMain.handle('is-directory', async (_event, checkPath: string): Promise<boolean> => {
    try {
      return (await fs.promises.stat(checkPath)).isDirectory();
    } catch {
      return false;
    }
  });

  // Which of the given paths are symbolic links (the breadcrumb's link badges).
  // See: (USER_GUIDE.md#symbolic-links)
  ipcMain.handle('find-symlinks', async (_event, paths: string[]): Promise<string[]> => {
    return findSymlinks(paths);
  });

  // "Paste Symlink": link to targetPath from inside destFolder, under the target's name.
  // See: (USER_GUIDE.md#creating-symbolic-links)
  ipcMain.handle('create-symlink', async (_event, targetPath: string, destFolder: string): Promise<{ success: boolean; error?: string }> => {
    try {
      return await createSymlink(targetPath, destFolder);
    } catch (error) {
      logger.error('Error creating symbolic link:', error);
      return { success: false, error: (error as Error).message };
    }
  });

  // Write content to a file. Returns the file's post-write mtime so the
  // renderer can stamp its content cache with the real on-disk timestamp —
  // a renderer-side Date.now() is generally at or ahead of the disk mtime,
  // which would blind the external-modification checks to any later edit
  // landing in the same mtime window.
  ipcMain.handle('write-file', async (_event, filePath: string, content: string): Promise<FileWriteResult> => {
    try {
      let finalContent = content;
      let savedStats: fs.Stats | null;

      // The content is written as the user saved it (plus TOC regeneration, and an
      // object's front matter put in canonical order) — the save path never adds a
      // front-matter `id`. Ids are only ever added with the user's consent, by the
      // editor's "Paste Link".
      if (filePath.toLowerCase().endsWith('.md')) {
        // Regenerates any <!-- TOC --> block and puts an object's front matter in canonical order (Property order). See: (USER_GUIDE.md#automatic-table-of-contents-generation)
        finalContent = orderObjectFrontMatter(await processTOC(content), getConfig().types ?? {});
        // Take the per-directory index lock for the write itself: reconcile's
        // read → write-ids cycle for .md files (re-keying duplicate ids) runs
        // entirely inside this lock, so serializing the save's write against it
        // means reconcile can never overwrite this save with stale content read
        // before it landed (MAIN_ISSUES.md issue 1). Only the writeFile (and the
        // stat capturing its resulting mtime, which must not observe a later
        // write) is inside the lock.
        // See: (document_mode.md#saving-never-adds-an-id)
        const contentToWrite = finalContent;
        savedStats = await withIndexLock(path.dirname(filePath), async () => {
          await writeFileAtomic(filePath, contentToWrite);
          return fs.promises.stat(filePath).catch(() => null);
        });
      } else {
        await writeFileAtomic(filePath, finalContent);
        savedStats = await fs.promises.stat(filePath).catch(() => null);
      }

      // Post-save: run front-matter autogen for Markdown files
      // See: (USER_GUIDE.md#automatic-markdown-to-html-export-front-matter-autogen)
      if (filePath.toLowerCase().endsWith('.md')) {
        const { yaml: frontMatter, content: body } = parseFrontMatter(finalContent);
        if (frontMatter) {
          frontMatterFileSaved(filePath, frontMatter, body).catch((err: unknown) => {
            logger.error(`Front-matter post-save processing failed for ${filePath}:`, err);
          });
        }
      }

      // If the post-write stat somehow failed (file deleted in between), fall
      // back to Date.now() rather than failing a save that actually landed.
      // createdTime (birthtime) is included because the atomic rename gives the
      // file a new inode — the renderer must adopt the new birthtime or the
      // next directory refresh misreads the save as a file replacement.
      return { ok: true, content: finalContent, mtime: savedStats?.mtimeMs ?? Date.now(), size: savedStats?.size, createdTime: savedStats?.birthtimeMs };
    } catch (error) {
      logger.error('Error writing file:', error);
      return { ok: false, content, mtime: 0, error: toErrorMessage(error) };
    }
  });

  // Get file size in bytes
  ipcMain.handle('get-file-size', async (_event, filePath: string): Promise<number> => {
    try {
      const stats = await fs.promises.stat(filePath);
      return stats.size;
    } catch (error) {
      logger.error('Error getting file size:', error);
      return -1;
    }
  });

  // Get file last-modified time (mtimeMs) so the renderer can detect external changes
  ipcMain.handle('get-file-mtime', async (_event, filePath: string): Promise<number> => {
    try {
      const stats = await fs.promises.stat(filePath);
      return stats.mtimeMs;
    } catch (error) {
      logger.error('Error getting file mtime:', error);
      return -1;
    }
  });

  // Write binary content to a NEW file (for pasted images). The 'wx' flag
  // (O_CREAT|O_EXCL) refuses an existing path, so a name collision fails the paste
  // instead of silently replacing whatever file already had that name.
  ipcMain.handle('write-file-binary', async (_event, filePath: string, base64Data: string): Promise<boolean> => {
    try {
      const buffer = Buffer.from(base64Data, 'base64');
      await fs.promises.writeFile(filePath, buffer, { flag: 'wx' });
      return true;
    } catch (error) {
      logger.error('Error writing binary file:', error);
      return false;
    }
  });

  // Create a new file, refusing to overwrite an existing entry. The 'wx' flag
  // (O_CREAT|O_EXCL) makes the existence check and the create one atomic step, so
  // two concurrent creates of the same path can't both succeed and truncate each other.
  ipcMain.handle('create-file', async (_event, filePath: string, content: string): Promise<{ success: boolean; error?: string }> => {
    try {
      await fs.promises.writeFile(filePath, content, { encoding: 'utf-8', flag: 'wx' });
      return { success: true };
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code === 'EEXIST') {
        return { success: false, error: 'A file/folder with this name already exists' };
      }
      logger.error('Error creating file:', error);
      let errorMessage = 'Failed to create file';
      if (err.code === 'EACCES' || err.code === 'EPERM') {
        errorMessage = 'Permission denied';
      } else if (err.message) {
        errorMessage = err.message;
      }
      return { success: false, error: errorMessage };
    }
  });

  // Copy a file, refusing to overwrite an existing entry (COPYFILE_EXCL). Used by the
  // editor's "Create & Paste File" for a file copied in the OS file manager.
  // See: (USER_GUIDE.md#inserting-links-to-other-files)
  ipcMain.handle('copy-file-exclusive', async (_event, srcPath: string, destPath: string): Promise<{ success: boolean; error?: string }> => {
    try {
      await fs.promises.copyFile(srcPath, destPath, fs.constants.COPYFILE_EXCL);
      return { success: true };
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code === 'EEXIST') {
        return { success: false, error: 'A file/folder with this name already exists' };
      }
      logger.error('Error copying file:', error);
      return { success: false, error: err.code === 'EACCES' || err.code === 'EPERM' ? 'Permission denied' : (err.message || 'Failed to copy file') };
    }
  });

  // The files copied in the OS file manager, for "Create & Paste File" (see clipboardFiles.ts).
  ipcMain.handle('read-clipboard-file-paths', (): Promise<string[]> => readClipboardFilePaths());

  // Rename a file or folder, never replacing an existing entry at the destination
  // (see renameEntry, which also carries the .INDEX.yaml entry and .attach folder along)
  // See: (file_attachments.md#rename-synchronization-srcmainfileutilts)
  // See: (USER_GUIDE.md#renaming-1)
  ipcMain.handle('rename-file', async (_event, oldPath: string, newPath: string): Promise<boolean> => {
    try {
      return await renameEntry(oldPath, newPath);
    } catch (error) {
      logger.error('Error renaming file:', error);
      return false;
    }
  });

  // Delete a file or folder (moves to OS trash)
  // See: (USER_GUIDE.md#delete)
  ipcMain.handle('delete-file', async (_event, filePath: string): Promise<boolean> => {
    try {
      await shell.trashItem(filePath);
      return true;
    } catch (error) {
      // A trash implementation may refuse a link whose target is gone. Such a link
      // holds no data, so removing it outright loses nothing. See: (USER_GUIDE.md#broken-links)
      if (await isBrokenSymlink(filePath)) {
        try {
          await fs.promises.unlink(filePath);
          return true;
        } catch (unlinkError) {
          logger.error('Error removing broken symbolic link:', unlinkError);
          return false;
        }
      }
      logger.error('Error moving to trash:', error);
      return false;
    }
  });

  // Whether a folder has nothing on disk beyond its own .INDEX.yaml
  // (unfiltered — any other hidden file counts as content). False when the folder can't be read, so callers never treat an
  // unreadable folder as safe to delete.
  ipcMain.handle('is-folder-empty', async (_event, folderPath: string): Promise<boolean> => {
    try {
      return await isFolderEmpty(folderPath);
    } catch (error) {
      logger.error('Error checking whether folder is empty:', error);
      return false;
    }
  });

  // Permanently delete a folder that is empty on disk (a lone .INDEX.yaml is
  // removed with it); fails for any folder that has content (see deleteEmptyFolder).
  ipcMain.handle('delete-empty-folder', async (_event, folderPath: string): Promise<{ success: boolean; error?: string }> => {
    try {
      await deleteEmptyFolder(folderPath);
      return { success: true };
    } catch (error) {
      logger.error('Error deleting empty folder:', error);
      const err = error as NodeJS.ErrnoException;
      let errorMessage = err.message || 'Failed to delete folder';
      if (err.code === 'ENOTEMPTY' || err.code === 'EEXIST') {
        errorMessage = 'Folder is not empty';
      } else if (err.code === 'EACCES' || err.code === 'EPERM') {
        errorMessage = 'Permission denied';
      }
      return { success: false, error: errorMessage };
    }
  });

  // Create a new folder
  ipcMain.handle('create-folder', async (_event, folderPath: string): Promise<{ success: boolean; error?: string }> => {
    try {
      await fs.promises.mkdir(folderPath);
      return { success: true };
    } catch (error) {
      logger.error('Error creating folder:', error);
      const err = error as NodeJS.ErrnoException;
      let errorMessage = 'Failed to create folder';
      if (err.code === 'EEXIST') {
        errorMessage = 'A file/folder with this name already exists';
      } else if (err.code === 'EACCES' || err.code === 'EPERM') {
        errorMessage = 'Permission denied';
      } else if (err.message) {
        errorMessage = err.message;
      }
      return { success: false, error: errorMessage };
    }
  });


  // Insert one or more new entries into .INDEX.yaml at the specified position
  // See: (document_mode.md#insert-bars)
  // See: (USER_GUIDE.md#inserting-new-files-and-folders)
  ipcMain.handle('insert-into-index-yaml', async (_event, dirPath: string, newNames: string | string[], insertAfterName: string | null): Promise<{ success: boolean; error?: string }> => {
    return alertIfCorruptIndex(dirPath, await insertIntoIndexYaml(dirPath, newNames, insertAfterName));
  });

  // Move an entry up or down one position in .INDEX.yaml
  // See: (USER_GUIDE.md#editing-mode)
  ipcMain.handle('move-in-index-yaml', async (_event, dirPath: string, name: string, direction: 'up' | 'down'): Promise<{ success: boolean; error?: string }> => {
    return alertIfCorruptIndex(dirPath, await moveInIndexYaml(dirPath, name, direction));
  });

  // Move an entry to the top or bottom of .INDEX.yaml
  // See: (USER_GUIDE.md#editing-mode)
  ipcMain.handle('move-to-edge-in-index-yaml', async (_event, dirPath: string, name: string, edge: 'top' | 'bottom'): Promise<{ success: boolean; error?: string }> => {
    return alertIfCorruptIndex(dirPath, await moveToEdgeInIndexYaml(dirPath, name, edge));
  });

  // Reconcile .INDEX.yaml with the filesystem (renames, additions, deletions; never adds a front-matter id)
  // See: (document_mode.md#when-reconciliation-runs)
  ipcMain.handle('reconcile-indexed-files', async (_event, dirPath: string, createIfMissing = false): Promise<{ success: boolean; error?: string }> => {
    return alertIfCorruptIndex(dirPath, await reconcileIndexedFiles(dirPath, createIfMissing));
  });

  // Read .INDEX.yaml for a directory
  ipcMain.handle('read-index-yaml', async (_event, dirPath: string) => {
    return readIndexYaml(dirPath);
  });

  // Search and replace in files recursively
  // See: (USER_GUIDE.md#replace-in-files-1)
  ipcMain.handle('search-and-replace', async (_event, folderPath: string, searchText: string, replaceText: string): Promise<ReplaceResult[]> => {
    try {
      const ignoredPaths = parseIgnoredPaths(getConfig().settings?.ignoredPaths ?? '');
      return await searchAndReplace(folderPath, searchText, replaceText, ignoredPaths);
    } catch (error) {
      logger.error('Error in search and replace:', error);
      return [];
    }
  });

  // Get a .md file's front-matter id, adding one if missing ("Paste Link")
  // See: (document_mode.md#stable-identity-via-front-matter-ids)
  // See: (USER_GUIDE.md#inserting-links-to-other-files)
  ipcMain.handle('ensure-front-matter-id', async (_event, filePath: string): Promise<FrontMatterIdResult> => {
    try {
      return await ensureFrontMatterId(filePath);
    } catch (error) {
      logger.error('Error ensuring front-matter id:', error);
      return { id: null };
    }
  });

  // Find the .md file whose front-matter id matches (Markdown link auto-repair)
  // See: (USER_GUIDE.md#inserting-links-to-other-files)
  ipcMain.handle('find-markdown-by-id', async (_event, id: string, likelyDir: string, rootDir: string): Promise<string | null> => {
    try {
      const ignoredPaths = parseIgnoredPaths(getConfig().settings?.ignoredPaths ?? '');
      return await findMarkdownById(id, likelyDir, rootDir, ignoredPaths);
    } catch (error) {
      logger.error('Error finding markdown file by id:', error);
      return null;
    }
  });

  // Find the file whose name carries the id before the given extension (link auto-repair)
  // See: (USER_GUIDE.md#inserting-links-to-other-files)
  ipcMain.handle('find-file-by-id-suffix', async (_event, id: string, ext: string, likelyDir: string, rootDir: string): Promise<string | null> => {
    try {
      const ignoredPaths = parseIgnoredPaths(getConfig().settings?.ignoredPaths ?? '');
      return await findFileByIdSuffix(id, ext, likelyDir, rootDir, ignoredPaths);
    } catch (error) {
      logger.error('Error finding file by id suffix:', error);
      return null;
    }
  });

  // Open a file with the OS default application
  ipcMain.handle('open-external', async (_event, filePath: string): Promise<boolean> => {
    try {
      const result = await shell.openPath(filePath);
      // shell.openPath returns empty string on success, error message on failure
      return result === '';
    } catch {
      return false;
    }
  });

  // Open URL in external browser (for http/https links)
  ipcMain.handle('open-external-url', async (_event, url: string): Promise<boolean> => {
    try {
      // Allow http, https, and file URLs, plus mailto: and tel: (email and phone values on object cards)
      const allowed = ['http://', 'https://', 'file://', 'mailto:', 'tel:'];
      if (allowed.some((prefix) => url.startsWith(prefix))) {
        await shell.openExternal(url);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  });

  // Search folder recursively for text in .md and .txt files. Only one search
  // runs at a time: a new request cancels the one in progress and waits for it
  // to stop first. The cancelled request resolves with `cancelled: true` (not an
  // error: Electron logs every rejected handler) and the renderer drops it.
  // See: (USER_GUIDE.md#using-search)
  const runExclusiveSearch = createExclusiveSearchRunner();
  ipcMain.handle('search-folder', async (_event, folderPath: string, definition: SearchDefinition): Promise<SearchOutcome> => {
    try {
      const ignoredPaths = parseIgnoredPaths(getConfig().settings?.ignoredPaths ?? '');
      return await runExclusiveSearch((signal) =>
        searchFolderWithTotal(folderPath, definition.searchText, { ...definition, ignoredPaths, signal }));
    } catch (error) {
      if (error instanceof SearchCancelledError) return { results: [], totalMatches: 0, cancelled: true };
      logger.error('Error searching folder:', error);
      // Propagate so the renderer can report why the search failed (e.g. an
      // invalid or timed-out advanced query) instead of showing "No results".
      throw error;
    }
  });

  // Parse (never run) an advanced query for the Search dialog's validation —
  // the renderer can't, since its CSP forbids 'unsafe-eval'.
  // See: (USER_GUIDE.md#advanced-search-predicates)
  ipcMain.handle('check-advanced-query-syntax', (_event, query: string): string | null =>
    getAdvancedQuerySyntaxError(query));

  // Analyze folder for content hashtags and front matter tags in .md and .txt files
  // See: (USER_GUIDE.md#running-an-analysis)
  ipcMain.handle('analyze-folder-hashtags', async (_event, folderPath: string): Promise<FolderAnalysisResult> => {
    try {
      const ignoredPaths = parseIgnoredPaths(getConfig().settings?.ignoredPaths ?? '');
      return await analyzeFolderHashtags(folderPath, ignoredPaths);
    } catch (error) {
      logger.error('Error analyzing folder:', error);
      return { hashtags: [], propertyTags: [], totalFiles: 0 };
    }
  });

  // Scan folder for markdown files with a 'due' front matter property, then start watching it
  // See: (calendar_view.md#ipc-surface)
  // See: (calendar_view.md#file-system-monitoring--srcmaincalendarwatcherts)
  // See: (USER_GUIDE.md#opening-the-calendar)
  ipcMain.handle('load-calendar-events', async (_event, folderPath: string): Promise<CalendarEventResult[]> => {
    try {
      const ignoredPaths = parseIgnoredPaths(getConfig().settings?.ignoredPaths ?? '');
      const results = await loadCalendarEvents(folderPath, ignoredPaths);

      // Start (or keep) the file watcher for this folder. startCalendarWatcher is
      // the single authority on whether a restart is needed: it no-ops when the
      // folder AND ignore list are unchanged, and restarts when either differs —
      // so an edited ignoredPaths setting propagates to live updates here too.
      await startCalendarWatcher(folderPath, (results, filePath) => {
        logger.info(`[main] calendar-file-changed: sending to renderer filePath=${filePath} count=${results.length}`);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('calendar-file-changed', results, filePath);
        }
      }, (deletedPath, isFolder) => {
        logger.info(`[main] calendar-file-deleted: deletedPath=${deletedPath} isFolder=${isFolder}`);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('calendar-file-deleted', deletedPath, isFolder);
        }
      }, ignoredPaths, (message) => {
        logger.warn(`[main] calendar-watcher-error: ${message}`);
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('calendar-watcher-error', message);
        }
      });

      return results;
    } catch (error) {
      logger.error('Error loading calendar events:', error);
      return [];
    }
  });

  // Load calendar events for an explicit list of files (the search-results calendar).
  // See: (calendar_view.md#search-source--snapshot)
  // See: (USER_GUIDE.md#search-results)
  ipcMain.handle('load-calendar-events-for-files', async (_event, filePaths: string[]): Promise<CalendarEventResult[]> => {
    try {
      // Snapshot semantics: a search-sourced calendar spans arbitrarily many folders,
      // so there is no single folder to watch. Tear the watcher down instead of
      // leaving it armed on whatever folder was scanned last — otherwise it would
      // stream changes for files that are not in the search results into a list that
      // is supposed to *be* the search results.
      await stopCalendarWatcher();
      return await loadCalendarEventsForFiles(filePaths);
    } catch (error) {
      logger.error('Error loading calendar events for files:', error);
      return [];
    }
  });

  // First text line of each .md/.txt search result, for the Search Results Content column.
  // See: (USER_GUIDE.md#search-results)
  ipcMain.handle('read-content-previews', async (_event, filePaths: string[]): Promise<Record<string, string>> => {
    try {
      return await readContentPreviews(filePaths);
    } catch (error) {
      logger.error('Error reading content previews:', error);
      return {};
    }
  });

  // Recursively scan folder structure for the FolderGraphView (D3 graph).
  // See: (folder_graph.md#main-process)
  // See: (USER_GUIDE.md#launching-the-graph)
  ipcMain.handle('scan-folder-tree', async (_event, folderPath: string, markdownOnly = false): Promise<FolderGraphResult> => {
    try {
      const ignoredPaths = parseIgnoredPaths(getConfig().settings?.ignoredPaths ?? '');
      return await scanFolderTree(folderPath, ignoredPaths, markdownOnly);
    } catch (error) {
      logger.error('Error scanning folder tree:', error);
      // Propagate so the renderer can surface the reason (e.g. the graph
      // exceeds the node cap even with files excluded) rather than silently
      // showing an empty graph.
      throw error;
    }
  });

  // Read the folder graph's Markdown files for their file-to-file links (the
  // graph view's "Links" toggle). Runs separately from the tree scan.
  // See: (folder_graph.md#file-to-file-links-overlay)
  // See: (USER_GUIDE.md#reading-the-graph)
  ipcMain.handle('scan-folder-graph-links', async (_event, folderPath: string, nodeIds: string[]): Promise<FolderGraphLinkData[]> => {
    try {
      return await scanFolderGraphLinks(folderPath, nodeIds);
    } catch (error) {
      logger.error('Error scanning folder graph links:', error);
      throw error;
    }
  });

  // Load tags from the tags.yaml in the config folder
  // See: (USER_GUIDE.md#managing-your-hashtag-library-tags-editor)
  ipcMain.handle('load-tags', async (): Promise<TagCategory[]> => {
    try {
      const configDir = app.getPath('userData');
      return await loadTags(configDir);
    } catch (error) {
      logger.error('Error loading tags:', error);
      return [];
    }
  });

  // Save tags.yaml to the config folder
  // See: (USER_GUIDE.md#managing-your-hashtag-library-tags-editor)
  ipcMain.handle('save-tags', async (_event, yamlContent: string): Promise<void> => {
    const configDir = app.getPath('userData');
    const tagsFile = path.join(configDir, 'tags.yaml');
    // Atomic: a crash mid-save must never leave the user's tag list truncated.
    await writeFileAtomic(tagsFile, yamlContent);
  });

  // Select folder for export output
  // See: (USER_GUIDE.md#exporting)
  ipcMain.handle('select-export-folder', async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
      title: 'Select export output folder',
      defaultPath: folderPickerDefaultPath(),
    });
    if (!result.canceled && result.filePaths.length > 0) {
      return result.filePaths[0]!;
    }
    return null;
  });

  // Export folder contents to a single markdown file
  // See: (USER_GUIDE.md#exporting)
  ipcMain.handle('export-folder-contents', async (
    _event,
    sourceFolder: string,
    outputFolder: string,
    outputFileName: string,
    includeSubfolders: boolean,
    includeFilenames: boolean,
    includeDividers: boolean
  ): Promise<{ success: boolean; outputPath?: string; error?: string }> => {
    try {
      return await exportFolderContents(sourceFolder, outputFolder, outputFileName, includeSubfolders, includeFilenames, includeDividers);
    } catch (error) {
      logger.error('Error exporting folder contents:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      };
    }
  });

  // Export a folder tree as a browsable HTML folder ("Export to Folder (HTML)")
  // See: (USER_GUIDE.md#export-to-folder-html)
  ipcMain.handle('export-folder-html', async (
    _event,
    sourceFolder: string,
    outputFolder: string,
    options: HtmlExportOptions,
  ): Promise<HtmlExportResult> => {
    try {
      const config = getConfig();
      const ignoredPaths = parseIgnoredPaths(config.settings?.ignoredPaths ?? '');
      return await exportFolderToHtml(sourceFolder, outputFolder, options, config.types ?? {}, ignoredPaths);
    } catch (error) {
      logger.error('Error exporting folder to HTML:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
        pageCount: 0,
        fileCount: 0,
        warnings: [],
      };
    }
  });

  // Check an HTML export output folder before the dialog offers to overwrite it
  // See: (USER_GUIDE.md#export-to-folder-html)
  ipcMain.handle('check-html-export-target', async (
    _event,
    sourceFolder: string,
    outputFolder: string,
  ): Promise<HtmlExportTargetCheck> => {
    try {
      return await checkExportTarget(path.resolve(sourceFolder), path.resolve(outputFolder.trim()));
    } catch (error) {
      logger.error('Error checking HTML export folder:', error);
      return { error: error instanceof Error ? error.message : 'Unknown error occurred', exists: false };
    }
  });

  // Export markdown to PDF using external terminal
  // See: (USER_GUIDE.md#exporting)
  ipcMain.handle('export-to-pdf', async (
    _event,
    markdownPath: string,
    pdfPath: string,
    sourceFolder?: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const resourcePath = app.isPackaged
        ? path.join(process.resourcesPath, 'pdf-export')
        : path.join(app.getAppPath(), 'resources', 'pdf-export');
      return await exportToPdf(markdownPath, pdfPath, resourcePath, sourceFolder);
    } catch (error) {
      logger.error('Error launching PDF export:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      };
    }
  });

  // Runs a .sh file from the tree's Run menu item, in a terminal unless it says # Terminal=false. See: (USER_GUIDE.md#running-shell-scripts)
  ipcMain.handle('run-shell-script', async (_event, filePath: string): Promise<{ success: boolean; error?: string }> => {
    try {
      return await runShellScript(filePath);
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  });

  // Ask AI: submit a prompt and write the response as the conversation's next AI-XXX.md file
  // See: (ai_chat.md#asking-the-ai)
  // See: (USER_GUIDE.md#ai-chat)
  ipcMain.handle('ask-ai', async (
    _event,
    prompt: string,
    humanFilePath: string
  ) => {
    // Build streaming callbacks that forward to the main renderer window
    const abortController = new AbortController();
    let callbacks: StreamCallbacks | null = null;

    // notice that we don't do AI response streaming when we have a scripted answer because that means we're 
    // running inside the context of a playwright test, and we just capture screenshots for playwright, 
    // so we don't need any real time screen updates 
    if (ENABLE_STREAM_RESPONSE && !hasScriptedAnswer()) {
      // Signal the renderer immediately (before the model warms up) so the
      // streaming dialog can appear right away in its "pending" state. This is
      // skipped for scripted (test) answers so the dialog never shows there.
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('ai-stream-start');
      }
      callbacks = {
        onChunk: (token: string) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('ai-stream-chunk', token);
          }
        },
        onThinkingChunk: (token: string) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('ai-stream-thinking', token);
          }
        },
        onToolCall: (toolName: string, summary: string) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('ai-stream-tool', toolName, summary);
          }
        },
      };
    }

    // Listen for cancel request from the renderer
    const cancelHandler = () => { abortController.abort(); };
    ipcMain.once('ai-stream-cancel', cancelHandler);

    try {
      const result = await handleAskAI(
        prompt,
        humanFilePath,
        callbacks,
        abortController.signal,
        () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('ai-stream-done');
          }
        },
        (err) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('ai-stream-error', friendlyAIError(err));
          }
        },
      );
      if ('error' in result) return result;
      alertIfCorruptIndex(path.dirname(humanFilePath), result.index);
      return { outputPath: result.outputPath, thinking: result.thinking, usage: result.usage };
    } catch (error) {
      logger.error('Error in ask-ai handler:', error);
      return { error: friendlyAIError(error) };
    } finally {
      ipcMain.removeListener('ai-stream-cancel', cancelHandler);
    }
  });

  // Save the reasoning behind an answer as the conversation's next THINK-XXX.md file.
  // See: (ai_chat.md#saving-the-reasoning)
  ipcMain.handle('save-thinking', async (_event, aiFilePath: string, thinking: string): Promise<void> => {
    alertIfCorruptIndex(path.dirname(aiFilePath), await saveThinking(aiFilePath, thinking));
  });

  // Build the streaming plumbing shared by both rewrite handlers: an
  // AbortController wired to the renderer's cancel request, plus stream
  // callbacks that forward tokens to the StreamingDialog. Returns null
  // callbacks for scripted (test) answers so no stream events fire there.
  const setupRewriteStreaming = () => {
    const abortController = new AbortController();
    let callbacks: StreamCallbacks | null = null;

    if (ENABLE_STREAM_RESPONSE && !hasScriptedAnswer()) {
      // Signal the renderer immediately so the dialog appears in its "pending"
      // state during model warm-up, before the first token arrives.
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('ai-stream-start');
      }
      callbacks = {
        onChunk: (token: string) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('ai-stream-chunk', token);
          }
        },
        onThinkingChunk: (token: string) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('ai-stream-thinking', token);
          }
        },
        onToolCall: (toolName: string, summary: string) => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('ai-stream-tool', toolName, summary);
          }
        },
      };
    }

    const cancelHandler = () => { abortController.abort(); };
    ipcMain.once('ai-stream-cancel', cancelHandler);

    const onStreamDone = () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('ai-stream-done');
      }
    };
    const onStreamError = (err: unknown) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('ai-stream-error', friendlyAIError(err));
      }
    };
    const cleanup = () => { ipcMain.removeListener('ai-stream-cancel', cancelHandler); };

    return { abortController, callbacks, onStreamDone, onStreamError, cleanup };
  };

  // Rewrite content via AI: takes raw text, returns improved version
  // See: (USER_GUIDE.md#how-to-use-rewrite)
  ipcMain.handle('rewrite-content', async (_event, content: string, filePath: string, hasIndexFile: boolean) => {
    const { abortController, callbacks, onStreamDone, onStreamError, cleanup } = setupRewriteStreaming();
    try {
      return await handleRewriteContent(content, filePath, hasIndexFile, callbacks, abortController.signal, onStreamDone, onStreamError);
    } catch (error) {
      logger.error('Error in rewrite-content handler:', error);
      return { error: friendlyAIError(error) };
    } finally {
      cleanup();
    }
  });

  // Rewrite a selected region of content via AI
  // See: (USER_GUIDE.md#rewriting-a-selection)
  ipcMain.handle('rewrite-content-selection', async (_event, content: string, selectionFrom: number, selectionTo: number, filePath: string, hasIndexFile: boolean) => {
    const { abortController, callbacks, onStreamDone, onStreamError, cleanup } = setupRewriteStreaming();
    try {
      return await handleRewriteContentSection(content, selectionFrom, selectionTo, filePath, hasIndexFile, callbacks, abortController.signal, onStreamDone, onStreamError);
    } catch (error) {
      logger.error('Error in rewrite-content-selection handler:', error);
      return { error: friendlyAIError(error) };
    } finally {
      cleanup();
    }
  });

  // Queue a scripted AI answer for Playwright demo tests
  ipcMain.handle('queue-scripted-answer', (_event, answer: string) => {
    queueScriptedAnswer(answer);
  });

  // Get AI usage statistics
  // See: (USER_GUIDE.md#ai-usage-statistics)
  ipcMain.handle('get-ai-usage', async () => {
    return getUsageWithCosts();
  });

  // Reset AI usage statistics
  // See: (USER_GUIDE.md#ai-usage-statistics)
  ipcMain.handle('reset-ai-usage', async () => {
    await resetUsage();
  });

  // Open the AI log folder in the OS file manager. Uses openExternal with a file://
  // URL rather than openPath, which on Linux can wait on `xdg-open` for as long as a
  // newly started file manager stays open. Rejects on failure; the renderer reports it.
  // See: (USER_GUIDE.md#ai-logs)
  ipcMain.handle('open-ai-logs-folder', async () => {
    await shell.openExternal(pathToFileURL(await ensureAiLogDir()).href);
  });

  // Create the HUMAN-XXX.md file for a new conversation or for the next prompt of one
  // See: (ai_chat.md#starting-a-conversation)
  // See: (ai_chat.md#continuing-a-conversation)
  ipcMain.handle('start-chat-turn', async (_event, folderPath: string, mode: ChatTurnMode): Promise<{ filePath: string } | { error: string }> => {
    try {
      const result = await startChatTurn(folderPath, mode);
      if (!('error' in result)) return result;
      if (result.index) alertIfCorruptIndex(folderPath, result.index);
      return { error: result.error };
    } catch (error) {
      logger.error('Error in start-chat-turn handler:', error);
      return { error: error instanceof Error ? error.message : 'Unknown error occurred' };
    }
  });
}

async function handleCommandLineArgs(): Promise<void> {
  // process.argv structure differs between dev and production:
  // Development: [electron, main.js, ...userArgs] - use slice(2)
  // Production:  [executable, ...userArgs] - use slice(1)
  //
  // In packaged apps, app.isPackaged is true and there's no separate main.js argument

  // Debug: log all arguments received
  logger.log('=== Command Line Arguments Debug ===');
  logger.log('Full process.argv:', process.argv);
  logger.log('app.isPackaged:', app.isPackaged);

  // In packaged apps, user args start at index 1; in dev mode, they start at index 2
  const args = app.isPackaged ? process.argv.slice(1) : process.argv.slice(2);
  logger.log('User args:', args);

  // The first path-like argument (flags and electron-specific arguments filtered
  // out): a folder opens as the browse root; a file opens in single-file mode.
  const startupArg = args.find(arg => !arg.startsWith('-') && arg !== '.');
  logger.log('Detected startup path:', startupArg ?? '(none)');
  if (!startupArg) return;

  const target = await resolveStartupArg(startupArg, getConfig().browseFolder);
  if (!target) {
    logger.warn(`Command-line path does not exist: ${startupArg}`);
    return;
  }

  // Update in-memory config and persist to disk
  await updateConfig({ browseFolder: target.browseFolder, curSubFolder: undefined });
  logger.log(`Opening folder from command line: ${target.browseFolder}`);
  if (target.file) {
    startupFile = target.file;
    logger.log(`Opening file from command line: ${startupFile}`);
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.on('ready', () => {
  void (async () => {
    try {
      setupLocalFileProtocol();
      await initConfig();    // Read config file once — all later access is in-memory
      setupIpcHandlers();
      await handleCommandLineArgs();
      createWindow();
      // Remove the default Electron menu bar entirely — all menus are now HTML popup menus
      Menu.setApplicationMenu(null);
    } catch (err) {
      logger.error('Failed to initialize app on ready:', err);
    }
  })();
});

// Flush any in-flight/queued config write before the process exits, so the
// last settings change can't be lost to an async write still in progress at
// quit time. We preventDefault once, await the flush, then re-quit; the guard
// makes the second pass a no-op so the quit proceeds.
let isQuitting = false;
app.on('before-quit', (event) => {
  if (isQuitting) return;
  event.preventDefault();
  isQuitting = true;
  void flushConfig().finally(() => app.quit());
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  void (async () => {
    try {
      await stopCalendarWatcher();
    } catch (err) {
      logger.error('Failed to stop calendar watcher:', err);
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  })();
});

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
