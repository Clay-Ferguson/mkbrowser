import { useState, useEffect } from 'react';
import type { CSSProperties } from 'react';
import { FolderIcon } from '@heroicons/react/24/outline';
import { api } from './renderer/api';
import AlertDialog from './components/dialogs/AlertDialog';
import LinkIdMismatchDialog from './components/dialogs/LinkIdMismatchDialog';
import SearchResultsView from './components/views/SearchResultsView';
import SettingsView from './components/views/SettingsView';
import FolderAnalysisView from './components/views/FolderAnalysisView';
import FolderGraphView from './components/views/FolderGraphView';
import CalendarView from './components/views/CalendarView';
import AISettingsView from './components/views/AISettingsView';
import TypesEditorView from './components/views/TypesEditorView';
import TagsEditorView from './components/views/TagsEditorView';
import AIModelsView from './components/views/AIModelsView';
import AIPersonasView from './components/views/AIPersonasView';
import HelpView from './components/views/HelpView';
import { ChatAvatarDefs } from './components/ChatAvatar';
import BrowseView from './components/views/BrowseView';
import ErrorBoundary from './components/ErrorBoundary';
import BrowseFile from './components/views/BrowseFile';
import IndexTreeView from './components/views/IndexTreeView';
import AppTabButtons from './components/AppTabButtons';
import {
  setCurrentView,
  navigateToBrowserPath,
  setRootPath,
  openRootFolder,
  setPendingIndexTreeReveal,
  useAS,
  setEntriesLoading,
  getEditingItem,
  isEditUnmodified,
  setItemEditing,
  updateCalendarEvent,
  deleteCalendarEventsUnderPath,
  setCalendarWatcherWarning,
  setLinkIdMismatch,
  setAppMessage,
  setTagCategories,
  // Aliased at the import (rather than bound inside App) so it stays a module-scope
  // reference: a local `const setError = setAppError` would read as component state
  // to react-hooks/exhaustive-deps and be demanded in every effect's dep array.
  setAppError as setError,
} from './store';
import type { AppView, SearchDefinition } from './shared/types';
import { newSearchDefinition, exactHashtagQuery } from './shared/searchHelpers';
import type { CalendarEventResult } from './shared/shared';
import { toCalendarEvents } from './shared/calendarUtil';
import { addRecentFolder, loadConfig } from './renderer/config';
import { fetchTags } from './renderer/tagApi';
import { logger } from './shared/logUtil';
import { openFileSingle } from './renderer/linkRepair';
import { executeSearch } from './renderer/searchUtil';
import { isPathInside } from './renderer/pathUtil';
import { loadDirectoryContents } from './renderer/directoryLoader';
import { buildEntryHeaderId, getVisibleElementById } from './renderer/entryDom';
import { isKeyForOverlay } from './renderer/overlayDom';
import { watchDoubleEscape } from './renderer/globalHighlight';
import { BUTTON_CLASS_LG_BLUE } from './renderer/styles';

/**
 * Formats an unknown thrown value for display. Also keeps ternaries out of
 * App's catch blocks — the React Compiler bails out on value blocks
 * (conditional/logical expressions) inside a try/catch statement.
 */
function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * True when the entry for `path` is on screen. Hidden views stay mounted, so an
 * entry in one is still in the DOM — only a visible header counts.
 *
 * See: (scroll_management.md#hidden-views-pitfalls)
 */
function isEntryRendered(path: string): boolean {
  return getVisibleElementById(buildEntryHeaderId(path)) !== null;
}

// Root component: the tab bar (AppTabButtons) above one wrapper per visited view. See: (application_tabs.md#overview)
function App() {
  const rootPath = useAS(s => s.rootPath);
  const loading = useAS(s => s.entriesLoading);
  // The error message lives in the store (not local state) so shared file-operation
  // and drag-and-drop code can report a failure without an error callback
  // threaded down to it; App remains the only place that renders it.
  const error = useAS(s => s.appError);
  const appMessage = useAS(s => s.appMessage);
  const linkIdMismatch = useAS(s => s.linkIdMismatch);
  const [lastExportFolder, setLastExportFolder] = useState<string>('');
  const [recentFolders, setRecentFolders] = useState<string[]>([]);
  // Views are mounted on first visit and then kept in the DOM (visibility
  // toggled via CSS), so each view's scroll position is preserved natively.
  // This set tracks which views have been activated at least once.
  // See: (application_tabs.md#mounting-and-scroll-position-important)
  // See: (scroll_management.md#tab-switches-handled-by-the-dom)
  const [visitedViews, setVisitedViews] = useState<Set<AppView>>(() => new Set<AppView>(['browser']));
  const currentView = useAS(s => s.currentView);
  const currentPath = useAS(s => s.currentPath);
  // Non-null swaps BrowseFile in for BrowseView (swap, not hide). See: (single_file_browsing.md#routing-in-apptsx--swap-not-hide)
  // See: (application_tabs.md#the-browse-tab)
  // The swap unmounts BrowseView, which restores its scroll on remount. See: (scroll_management.md#restoring)
  const browseFileName = useAS(s => s.browseFileName);
  const directoryRefreshNonce = useAS(s => s.directoryRefreshNonce);
  // FolderGraphView mounts on this instead of visitedViews, so closing the Graph tab
  // unmounts it. See: (application_tabs.md#mounting-and-scroll-position-important)
  // See: (folder_graph.md#persistence-model)
  const hasFolderGraph = useAS(s => s.folderGraph !== null);
  const fontSize = useAS(s => s.settings.fontSize);
  // 'hidden' leaves IndexTreeView out of the Browse tab. See: (application_tabs.md#the-browse-tab)
  // See: (index_tree.md)
  const indexTreeWidth = useAS(s => s.settings.indexTreeWidth);
  const tagsRevision = useAS(s => s.tagsRevision);

  // Mark the active view as visited so it stays mounted from now on. Adjusting
  // state during render (rather than in an effect) avoids a cascading re-render
  // and keeps the newly visited view mounted in the same render pass.
  // See: (application_tabs.md#mounting-and-scroll-position-important)
  if (!visitedViews.has(currentView)) {
    const next = new Set(visitedViews);
    next.add(currentView);
    setVisitedViews(next);
  }

  // Listen for calendar file changes from the main process (chokidar) — lives here so
  // it's always active regardless of which view is currently displayed.
  // See: (application_tabs.md#hidden-views-are-live)
  // See: (calendar_view.md#file-system-monitoring--srcmaincalendarwatcherts)
  useEffect(() => {
    // Returns the useEffect cleanup: the unsubscribe fn from onCalendarFileChanged, which removes the 'calendar-file-changed' IPC listener on unmount.
    return api.onCalendarFileChanged((results: CalendarEventResult[], filePath: string) => {
      updateCalendarEvent(filePath, toCalendarEvents(results));
    });
  }, []);

  // A deleted file clears its events; a deleted folder clears every event under it.
  // See: (calendar_view.md#file-system-monitoring--srcmaincalendarwatcherts)
  useEffect(() => {
    // Returns the useEffect cleanup: the unsubscribe fn from onCalendarFileDeleted, which removes the 'calendar-file-deleted' IPC listener on unmount.
    return api.onCalendarFileDeleted((deletedPath: string, isFolder: boolean) => {
      if (isFolder) {
        deleteCalendarEventsUnderPath(deletedPath);
      } else {
        updateCalendarEvent(deletedPath, []);
      }
    });
  }, []);

  // Surface a one-time file-watcher warning (e.g. inotify exhaustion) so the user
  // knows calendar live-updates degraded. Shown as a dismissible banner in CalendarView.
  // See: (calendar_view.md#file-system-monitoring--srcmaincalendarwatcherts)
  useEffect(() => {
    // Returns the useEffect cleanup: the unsubscribe fn that removes the 'calendar-watcher-error' IPC listener on unmount.
    return api.onCalendarWatcherError((message: string) => {
      setCalendarWatcherWarning(message);
    });
  }, []);

  // Load the hashtag definitions so tag pills can show each tag's category; re-loaded
  // whenever the Tags Editor saves (tagsRevision).
  useEffect(() => {
    let cancelled = false;
    fetchTags()
      .then((categories) => {
        if (!cancelled) setTagCategories(categories);
      })
      .catch((err) => {
        logger.error('Failed to load tag definitions:', err);
      });
    // Returns the useEffect cleanup: sets the cancelled flag so a stale fetchTags() can't overwrite a newer result.
    return () => { cancelled = true; };
  }, [tagsRevision]);

  // Apply font size globally via data attribute on html element
  useEffect(() => {
    document.documentElement.setAttribute('data-font-size', fontSize);
  }, [fontSize]);

  // Close an unmodified editor when ESC is pressed anywhere in the app
  // See: (single_file_browsing.md#entering-single-file-mode-expanded-editing)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // This Esc cancels an in-progress IME composition, not the editor.
      if (e.isComposing) return;
      // Already consumed (CodeMirror's own Escape keymap, autocomplete, search panel), or
      // meant for an open dialog/menu: that Esc dismisses the overlay, not the editor.
      // See: (popup_menus.md#rendering-layer-popover-api)
      if (e.defaultPrevented || isKeyForOverlay(e)) return;
      // Only an editor that is on screen: the items Map is global, and an editing item
      // can belong to a folder the user has navigated away from.
      const editing = getEditingItem(isEntryRendered);
      if (editing && isEditUnmodified(editing.item)) {
        setItemEditing(editing.path, false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    // Returns the useEffect cleanup (an unsubscribe): removes the document 'keydown' listener on unmount.
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Two quick Esc presses clear the search highlight, whatever else each press does.
  // Returns the useEffect cleanup: removes the window 'keydown' listener on unmount.
  // See: (USER_GUIDE.md#search-highlight)
  useEffect(() => watchDoubleEscape(), []);

  // Update window title when rootPath changes
  useEffect(() => {
    if (rootPath) {
      void api.setWindowTitle(`MkBrowser: ${rootPath}`);
    } else {
      void api.setWindowTitle('MkBrowser');
    }
  }, [rootPath]);

  // Load initial configuration
  useEffect(() => {
    // Guard against a superseded run's writes winning (StrictMode/dev double-invoke,
    // or an unmount before loadConfig resolves): the cleanup flips this and every
    // post-await state write bails.
    let cancelled = false;
    const initConfig = async () => {
      const result = await loadConfig();
      if (cancelled) return;
      setLastExportFolder(result.lastExportFolder);
      setRecentFolders(result.recentFolders);
      if (result.error) {
        setError(result.error);
        setEntriesLoading(false);
      } else if (result.rootPath) {
        setRootPath(result.rootPath);
        // A file named on the command line opens in single-file mode, exactly as
        // if it had been clicked in the index tree — including expanding its tree
        // node so its attachment folder (if any) is visible.
        // See: (index_tree.md#revealing-a-path)
        const startupFile = await api.getStartupFile();
        if (cancelled) return;
        if (startupFile) {
          openFileSingle(startupFile);
          setPendingIndexTreeReveal(startupFile, true);
        }
      } else {
        setEntriesLoading(false);
      }
    };
    initConfig().catch((err: unknown) => {
      if (cancelled) return;
      setError(err instanceof Error ? err.message : 'Failed to load configuration');
      setEntriesLoading(false);
    });
    // Returns the useEffect cleanup: marks this run stale so its async writes no-op.
    return () => {
      cancelled = true;
    };
  }, []);

  // Load directory when path changes, or when an out-of-band refresh is requested
  useEffect(() => {
    void loadDirectoryContents(currentPath, true);
  }, [currentPath, directoryRefreshNonce]);

  // Persist current subfolder whenever navigation changes. Sent via updateConfig
  // so the main process merges it in without touching anything else — no
  // whole-config rewrite, no clobbering of other settings written concurrently.
  useEffect(() => {
    // Only meaningful once we have a root to compare against
    if (!currentPath || !rootPath) return;
    api.updateConfig({ curSubFolder: currentPath === rootPath ? undefined : currentPath }).catch(() => {
      // Non-critical — config will be updated on next navigation
    });
  }, [currentPath, rootPath]);

  // The File menu's "Open Folder" item. This is the ONLY place a folder is added
  // to the recents list; browsing around never adds to it.
  // See: (USER_GUIDE.md#recent-folders)
  const handleOpenFolder = () => {
    void (async () => {
      try {
        const folder = await api.selectFolder();
        if (folder) {
          const updatedRecents = addRecentFolder(recentFolders, folder);
          await api.updateConfig({ browseFolder: folder, curSubFolder: undefined, recentFolders: updatedRecents });
          setRecentFolders(updatedRecents);
          openRootFolder(folder);
        }
      } catch (err) {
        setError('Failed to open folder: ' + errorMessage(err));
      }
    })();
  };

  // The welcome screen's "Select Folder" button (deliberately not added to recents).
  const handleSelectFolder = () => {
    void (async () => {
      try {
        const folder = await api.selectFolder();
        if (folder) {
          await api.updateConfig({ browseFolder: folder, curSubFolder: undefined });
          openRootFolder(folder);
        }
      } catch (err) {
        setError('Failed to open folder: ' + errorMessage(err));
      }
    })();
  };

  const handleOpenRecentFolder = (folder: string) => {
    // Evaluated before the try block: the React Compiler bails out on logical
    // expressions inside a try/catch statement.
    const insideCurrentRoot = !!rootPath && isPathInside(rootPath, folder);
    void (async () => {
      try {
        if (insideCurrentRoot) {
          navigateToBrowserPath(folder);
        } else {
          await api.updateConfig({ browseFolder: folder, curSubFolder: undefined });
          openRootFolder(folder);
        }
      } catch (err) {
        setError('Failed to open folder: ' + errorMessage(err));
      }
    })();
  };

  const handleQuit = () => {
    void api.quit();
  };

  const runAnalysisSearch = (definition: SearchDefinition) => {
    if (!currentPath) return;
    void (async () => {
      try {
        if (await executeSearch(currentPath, definition)) setCurrentView('search-results');
      } catch (err) {
        setError('Search failed: ' + errorMessage(err));
      }
    })();
  };

  // A Content Hashtag from the Analysis tab (`#foo`, with the `#`). A plain click
  // is a literal search: case-insensitive, substring (so #foo also finds
  // #foobar), and it matches file names too. Ctrl+click finds only the whole,
  // case-sensitive hashtag in the file text — the occurrences the Analysis counted.
  const handleSearchHashtag = (hashtag: string, ctrlKey: boolean) => {
    runAnalysisSearch(ctrlKey
      ? { ...newSearchDefinition(exactHashtagQuery(hashtag)), matchType: 'advanced' }
      : { ...newSearchDefinition(hashtag), matchType: 'literal' });
  };

  // A Properties Tag from the Analysis tab (a front matter `tags` name, no `#`):
  // runs tag('name'), which finds the files whose front matter lists it. The name
  // is JSON-encoded so any character in it is a valid JS string literal.
  const handleSearchPropertyTag = (name: string) => {
    runAnalysisSearch({ ...newSearchDefinition(`tag(${JSON.stringify(name)})`), matchType: 'advanced' });
  };

  // Folder selection prompt (first run or no folder configured)
  if (!currentPath && !loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-8">
        <div className="bg-slate-800 rounded-lg shadow-lg p-8 max-w-md w-full text-center border border-slate-700">
          <div className="mb-6">
            <FolderIcon className="w-16 h-16 mx-auto text-slate-500" />
          </div>
          <h1 className="text-2xl font-semibold text-slate-100 mb-2">Welcome to MkBrowser</h1>
          <p className="text-slate-400 mb-6">
            Select a folder to start browsing your Markdown files.
          </p>
          <button
            type="button"
            onClick={handleSelectFolder}
            className={BUTTON_CLASS_LG_BLUE}
            data-testid="select-folder-button"
          >
            Select Folder
          </button>
        </div>

        {error && (
          <AlertDialog
            scrollable
            title="Error"
            message={error}
            onClose={() => setError(null)}
          />
        )}
      </div>
    );
  }

  // Every view is mounted on first visit and then kept in the DOM, with its
  // visibility toggled via CSS (`display`). This preserves each view's own
  // scroll container (and other DOM state, like FolderGraphView's d3/zoom
  // state) across tab switches without any scroll-position save/restore logic.
  // The single shared header (AppTabButtons) and the app-level dialogs (error,
  // appMessage, LinkIdMismatchDialog) live outside the per-view wrappers.
  // See: (application_tabs.md#mounting-and-scroll-position-important)
  // See: (folder_graph.md#persistence-model)
  // See: (scroll_management.md#tab-switches-handled-by-the-dom)
  const viewStyle = (view: AppView): CSSProperties => ({
    display: currentView === view ? 'flex' : 'none',
  });

  // Because every visited view stays mounted in the DOM (only toggled via
  // `display`), a bare getByTestId() can match the same element in several
  // tabs at once. Each view wrapper carries a stable `view-<id>` test id plus a
  // `data-active-view` marker on whichever tab is currently shown, so tests can
  // scope lookups to a specific (or the active) tab instead of guessing with
  // .last()/visibility filters. See the `activeView` test helper.
  // See: (application_tabs.md#mounting-and-scroll-position-important)
  const viewProps = (view: AppView) => ({
    className: 'flex-1 flex flex-col min-h-0 bg-slate-900',
    style: viewStyle(view),
    'data-testid': `view-${view}`,
    ...(currentView === view ? { 'data-active-view': 'true' } : {}),
  });

  return (
    <>
      <ChatAvatarDefs />
      <AppTabButtons onSelectFolder={handleOpenFolder} onQuit={handleQuit} recentFolders={recentFolders} onOpenRecentFolder={handleOpenRecentFolder} />

      <div className="flex-1 flex flex-col min-h-0">
        {hasFolderGraph && (
          <div {...viewProps('folder-graph')}>
            <ErrorBoundary>
              <FolderGraphView />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('search-results') && (
          <div {...viewProps('search-results')}>
            <ErrorBoundary>
              <SearchResultsView />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('settings') && (
          <div {...viewProps('settings')}>
            <ErrorBoundary>
              <SettingsView />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('ai-settings') && (
          <div {...viewProps('ai-settings')}>
            <ErrorBoundary>
              <AISettingsView />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('ai-models') && (
          <div {...viewProps('ai-models')}>
            <ErrorBoundary>
              <AIModelsView />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('ai-personas') && (
          <div {...viewProps('ai-personas')}>
            <ErrorBoundary>
              <AIPersonasView />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('types-editor') && (
          <div {...viewProps('types-editor')}>
            <ErrorBoundary>
              <TypesEditorView />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('tags-editor') && (
          <div {...viewProps('tags-editor')}>
            <ErrorBoundary>
              <TagsEditorView />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('calendar') && (
          <div {...viewProps('calendar')}>
            <ErrorBoundary>
              <CalendarView />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('help') && (
          <div {...viewProps('help')}>
            <ErrorBoundary>
              <HelpView />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('folder-analysis') && (
          <div {...viewProps('folder-analysis')}>
            <ErrorBoundary>
              <FolderAnalysisView onSearchHashtag={handleSearchHashtag} onSearchPropertyTag={handleSearchPropertyTag} />
            </ErrorBoundary>
          </div>
        )}

        {visitedViews.has('browser') && (
          <div {...viewProps('browser')}>
            <ErrorBoundary>
              <div className="flex-1 flex flex-row min-h-0">
                {indexTreeWidth !== 'hidden' && <IndexTreeView />}
                {/* Single-file browsing swaps BrowseView out rather than hiding
                    it: mounting both would give the browsed file two live entry
                    instances — two CodeMirror editors racing to register as the
                    active one, and duplicate DOM ids. The folder listing's scroll
                    position survives the unmount because it is saved per folder
                    in scroll.ts (a module-level Map, outside the reactive store)
                    and restored when BrowseView remounts. */}
                <div className="flex-1 flex flex-col min-h-0 min-w-0">
                  {browseFileName ? (
                    <BrowseFile
                    />
                  ) : (
                    <BrowseView
                      lastExportFolder={lastExportFolder}
                      onSetLastExportFolder={setLastExportFolder}
                    />
                  )}
                </div>
              </div>
            </ErrorBoundary>
          </div>
        )}
      </div>

      {error && <AlertDialog scrollable title="Error" message={error} onClose={() => setError(null)} />}
      {appMessage && (
        <AlertDialog
          scrollable
          preserveWhitespace
          title={appMessage.title}
          message={appMessage.message}
          onClose={() => setAppMessage(null)}
        />
      )}
      {linkIdMismatch && (
        <LinkIdMismatchDialog
          mismatch={linkIdMismatch}
          onOpenOther={() => {
            if (linkIdMismatch.otherPath) openFileSingle(linkIdMismatch.otherPath);
            setLinkIdMismatch(null);
          }}
          onClose={() => setLinkIdMismatch(null)}
        />
      )}
    </>
  );
}

export default App;
