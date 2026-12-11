import type { AppState, AppView, BrowseFileMode, FolderAnalysisState, FolderGraphLink, FolderGraphState, LinkIdMismatch, AppMessage, PendingEditOptions } from '../shared/types';
import { getState, useAS } from './core';
import type { StoreSet, StoreGet } from './core';
import { withItemExpanded, withSelectionsCleared } from './items';
import { joinPath } from '../renderer/pathUtil';
import { enterExpandedEditPatch, isExpandedEditing } from './expandedEdit';
import { type TagCategory, isAllTagCategory, expandTagSegments } from '../shared/tagUtil';

// ============================================================================
// View / navigation - current view & path, pending scroll/edit signals,
// tabs, root path, folder analysis/graph, and other top-level UI flags.
// See: (application_tabs.md#switching-views-from-code)
// See: (scroll_management.md#pending-scroll-requests)
// ============================================================================

/**
 * Actions owned by this slice. Composed into the single store's state type in
 * `core.ts`.
 */
export interface ViewSlice {
  // Switching tabs; showTab/hideTab below show and close them. See: (USER_GUIDE.md#tab-bar)
  setCurrentView: (view: AppView) => void;
  setCurrentPath: (path: string) => void;
  navigateToBrowserPath: (path: string, scrollToFile?: string, view?: AppView) => void;
  setBrowseFile: (folderPath: string, fileName: string, mode?: BrowseFileMode) => void;
  clearBrowseFile: () => void;
  // "Expanded Editor" item in the edit menu. See: (USER_GUIDE.md#expand-editor)
  toggleExpandedEditor: (path: string) => void;
  // "Scroll to X once it renders" requests, consumed by the view that renders X. See: (scroll_management.md#pending-scroll-requests)
  clearPendingScrollToFile: () => void;
  setPendingScrollToFile: (fileName: string) => void;
  setPendingScrollToHeadingSlug: (slug: string) => void;
  clearPendingScrollToHeadingSlug: () => void;
  setPendingEditFile: (filePath: string, view?: AppView, options?: PendingEditOptions) => void;
  clearPendingEditFile: () => void;
  setPendingExpandFile: (filePath: string) => void;
  clearPendingExpandFile: () => void;
  requestDirectoryRefresh: () => void;
  bumpTagsRevision: () => void;
  setTagCategories: (categories: TagCategory[]) => void;
  setAppError: (message: string | null) => void;
  setAppMessage: (message: AppMessage | null) => void;
  // The "different file than the one linked" warning. See: (USER_GUIDE.md#inserting-links-to-other-files)
  setLinkIdMismatch: (mismatch: LinkIdMismatch | null) => void;
  // ThreadView's scroll-to-bottom request. See: (scroll_management.md#pendingthreadscrolltobottom)
  setPendingThreadScrollToBottom: () => void;
  clearPendingThreadScrollToBottom: () => void;
  // The Analysis and Graph tabs' data (null closes the tab). See: (USER_GUIDE.md#the-analysis-tab)
  // See: (USER_GUIDE.md#tab-persistence)
  setFolderAnalysis: (data: FolderAnalysisState | null) => void;
  setFolderGraph: (data: FolderGraphState | null) => void;
  setFolderGraphFileLinks: (links: FolderGraphLink[] | null) => void;
  // The graph header's Links checkbox. See: (USER_GUIDE.md#reading-the-graph)
  setShowGraphFileLinks: (show: boolean) => void;
  setRootPath: (path: string) => void;
  openRootFolder: (folder: string) => void;
  // Shows a tab, or closes it (×), discarding its state. See: (USER_GUIDE.md#tab-bar)
  showTab: (tab: AppView) => void;
  hideTab: (tab: AppView) => void;
}

/**
 * Slice creator called by `core.ts` inside `create()`. A function declaration
 * (not a `const`) so it is hoisted and safe under the core ↔ slice import
 * cycle regardless of module load order.
 */
export function createViewSlice(set: StoreSet, get: StoreGet): ViewSlice {
  return {
    /**
     * Set the current view (the active tab).
     *
     * See: (application_tabs.md#switching-views-from-code)
     */
    setCurrentView: (view) => {
      if (get().currentView === view) return;
      set({ currentView: view });
    },

    /** Set the current path being browsed. Navigating to a different folder
     * also clears item selections and exits single-file browsing, atomically
     * with the path change.
     *
     * See: (single_file_browsing.md#the-deciding-state-browsefilename)
     */
    setCurrentPath: (path) => {
      if (get().currentPath === path) {
        // Same folder, so nothing to navigate — but while browsing a single
        // file this still means "show me this folder's listing", which is the
        // browsed file's own folder in the common case. Without this, such a
        // request would silently do nothing.
        get().clearBrowseFile();
        return;
      }
      // browseFileName names a file inside currentPath, so it cannot survive a
      // path change — clearing it here is also what makes any navigation drop
      // back to the folder listing without any extra wiring.
      const newState: Partial<AppState> = { currentPath: path, browseFileName: null };
      const clearedItems = withSelectionsCleared(get().items);
      if (clearedItems) {
        newState.items = clearedItems;
      }
      set(newState);
    },

    /**
     * Navigate to a path and switch to browser view in a single state update.
     * Optionally set a file to scroll to after render completes.
     *
     * Optionally accepts a 'view' parameter to specify which view to navigate
     * to (default is 'browser').
     *
     * See: (single_file_browsing.md#leaving-single-file-mode-the-index-tree)
     * See: (application_tabs.md#switching-views-from-code)
     * See: (scroll_management.md#pendingscrolltofile)
     */
    navigateToBrowserPath: (path, scrollToFile, view = 'browser') => {
      const newState: Partial<AppState> = {
        currentPath: path,
        currentView: view,
        // Every caller of this means "show me the folder listing" (optionally
        // scrolled to a file), so it always exits single-file browsing —
        // unconditionally, since re-navigating to the folder you are already
        // in is exactly what the tree's "Browse" item does to get back.
        browseFileName: null,
      };
      if (scrollToFile !== undefined) {
        newState.pendingScrollToFile = scrollToFile;
      }
      // Navigating to a different folder also clears item selections,
      // atomically with the path change.
      if (path !== get().currentPath) {
        const clearedItems = withSelectionsCleared(get().items);
        if (clearedItems) {
          newState.items = clearedItems;
        }
      }
      set(newState);
    },

    /**
     * Display a single file on its own, in place of the folder listing, in one
     * state update: the file's folder becomes `currentPath` and
     * `browseFileName` records which file.
     *
     * Note this sets `currentPath` directly rather than delegating to
     * `setCurrentPath`, which would clear `browseFileName` right back out.
     *
     * `mode` records *why* we are here and defaults to plain browsing — the
     * expanded-edit case is entered by the routing in `setItemEditing`, not by
     * calling this. Writing it unconditionally is what keeps a leftover mode
     * from a previous single-file session from ever being read stale.
     *
     * The file is expanded in the same update when its item is already loaded
     * (same folder, or one visited before); otherwise applyDirectoryListing
     * expands it as the new folder's listing lands.
     *
     * See: (single_file_browsing.md#the-deciding-state-browsefilename)
     * See: (single_file_browsing.md#why-browsefilemode)
     */
    setBrowseFile: (folderPath, fileName, mode = 'browse') => {
      const newState: Partial<AppState> = {
        currentPath: folderPath,
        currentView: 'browser',
        browseFileName: fileName,
        browseFileMode: mode,
      };
      if (folderPath !== get().currentPath) {
        const clearedItems = withSelectionsCleared(get().items);
        if (clearedItems) {
          newState.items = clearedItems;
        }
      }
      const expandedItems = withItemExpanded(newState.items ?? get().items, joinPath(folderPath, fileName));
      if (expandedItems) {
        newState.items = expandedItems;
      }
      set(newState);
    },

    /**
     * Exit single-file browsing and return to the folder listing.
     *
     * See: (single_file_browsing.md#the-deciding-state-browsefilename)
     */
    clearBrowseFile: () => {
      if (get().browseFileName === null) return;
      set({ browseFileName: null });
    },

    /**
     * Flip the persisted `expandedEditor` preference from the edit toolbar's
     * "Editing actions" menu's "Expanded Editor" item, and move the editor to match — in one update.
     *
     * Turning it ON mid-edit hands `path` the whole pane (the same routing an
     * edit started from the listing gets); turning it OFF while that maximized
     * editor is up drops back to the folder listing with the editor still open
     * inline. `path` is the file whose toolbar was clicked, so it is always the
     * one being edited.
     *
     * Callers still invoke `saveSettings()` (renderer/config) afterwards to persist the flag.
     *
     * See: (single_file_browsing.md#entering-single-file-mode-expanded-editing)
     */
    toggleExpandedEditor: (path) => {
      const state = get();
      const expandedEditor = !state.settings.expandedEditor;
      const settings = { ...state.settings, expandedEditor };
      const routing = expandedEditor
        ? enterExpandedEditPatch({ ...state, settings }, path)
        : (isExpandedEditing(state) ? { browseFileName: null } : null);
      set({ settings, ...routing });
    },

    /**
     * Clear the pending scroll to file (call after scrolling completes).
     *
     * See: (scroll_management.md#pendingscrolltofile)
     */
    clearPendingScrollToFile: () => {
      if (get().pendingScrollToFile === null) return;
      set({ pendingScrollToFile: null });
    },

    /**
     * Set a file to scroll into view after render completes.
     *
     * See: (scroll_management.md#pendingscrolltofile)
     */
    setPendingScrollToFile: (fileName) => set({ pendingScrollToFile: fileName }),

    // Queues a heading scroll for the view that renders the heading's file. See: (scroll_management.md#pendingscrolltoheadingslug)
    setPendingScrollToHeadingSlug: (slug) => set({ pendingScrollToHeadingSlug: slug }),

    clearPendingScrollToHeadingSlug: () => {
      if (get().pendingScrollToHeadingSlug === null) return;
      set({ pendingScrollToHeadingSlug: null });
    },

    /**
     * Set a file to start editing after navigation completes.
     * @param filePath - The full path of the file to edit
     * @param view - Which view should consume the pending edit (defaults to 'browser')
     * @param options - Optional seeded buffer / cursor line (see PendingEditOptions)
     */
    setPendingEditFile: (filePath, view, options) =>
      set({ pendingEditFile: filePath, pendingEditView: view ?? 'browser', pendingEditOptions: options ?? null }),

    /** Clear the pending edit file (call after editing starts). */
    clearPendingEditFile: () => {
      const state = get();
      if (state.pendingEditFile === null && state.pendingEditView === null && state.pendingEditOptions === null) return;
      set({ pendingEditFile: null, pendingEditView: null, pendingEditOptions: null });
    },

    /**
     * Set a file to expand once the directory refresh that creates it has rendered it.
     * @param filePath - The full path of the file to expand
     */
    setPendingExpandFile: (filePath) => set({ pendingExpandFile: filePath }),

    /** Clear the pending expand file (call after the item has been expanded). */
    clearPendingExpandFile: () => {
      if (get().pendingExpandFile === null) return;
      set({ pendingExpandFile: null });
    },

    /** Ask BrowseView to reload the current directory even if currentPath hasn't changed. */
    requestDirectoryRefresh: () =>
      set({ directoryRefreshNonce: get().directoryRefreshNonce + 1 }),

    /** Signal that the hashtag definitions changed on disk (see `tagsRevision`). */
    bumpTagsRevision: () =>
      set({ tagsRevision: get().tagsRevision + 1 }),

    /**
     * Rebuild `tagCategoryByTag`, `tagCategoryNames` and `tagCategories` from freshly loaded tag
     * definitions. A tag listed in more than one category maps to its first non-"all"
     * category, since that is the more specific label. A hierarchical "all" definition
     * (`medical.vaccine`) maps each of its segments, since those are the real tags.
     * See: (USER_GUIDE.md#hierarchical-tags)
     */
    setTagCategories: (categories) => {
      const map: Record<string, string> = {};
      for (const cat of categories) {
        for (const def of cat.tags) {
          for (const tag of expandTagSegments(cat.name, def.tag)) {
            const existing = map[tag];
            if (existing === undefined || (isAllTagCategory(existing) && !isAllTagCategory(cat.name))) {
              map[tag] = cat.name;
            }
          }
        }
      }
      set({ tagCategoryByTag: map, tagCategoryNames: categories.map(c => c.name), tagCategories: categories });
    },

    /**
     * Show (or with null, dismiss) the application-level error dialog.
     *
     * Note the ordering hazard for callers: starting a directory load clears
     * this, so an error must be set *after* any refresh it accompanies, never
     * before.
     */
    setAppError: (message) => {
      if (get().appError === message) return;
      set({ appError: message });
    },

    /** Show (or, with null, dismiss) the application-level informational message dialog. */
    setAppMessage: (message) => set({ appMessage: message }),

    /** Show (or, with null, dismiss) the id-link mismatch warning. */
    setLinkIdMismatch: (mismatch) => set({ linkIdMismatch: mismatch }),

    /**
     * Request ThreadView to scroll to bottom once its thread has loaded.
     *
     * See: (ai_chat.md#where-the-response-goes)
     * See: (scroll_management.md#pendingthreadscrolltobottom)
     */
    setPendingThreadScrollToBottom: () => set({ pendingThreadScrollToBottom: true }),

    /**
     * Clear the pending thread scroll-to-bottom flag (call once the scroll has run).
     *
     * See: (scroll_management.md#pendingthreadscrolltobottom)
     */
    clearPendingThreadScrollToBottom: () => {
      if (!get().pendingThreadScrollToBottom) return;
      set({ pendingThreadScrollToBottom: false });
    },

    /**
     * Set folder analysis results. Non-null shows the Analysis tab; null closes it.
     *
     * See: (application_tabs.md#which-tabs-are-shown)
     */
    setFolderAnalysis: (data) => set({ folderAnalysis: data }),

    /**
     * Set the folder graph data. Pass null to clear it.
     * Used both for the initial scan result and to overwrite when the user
     * re-launches the graph from the menu. Also drops the old graph's
     * file-link edges in the same update, since they belong to that graph.
     * Non-null shows (and mounts) the Graph tab; null closes and unmounts it.
     *
     * See: (application_tabs.md#which-tabs-are-shown)
     * See: (folder_graph.md#store-and-types)
     * See: (folder_graph.md#re-launching)
     */
    setFolderGraph: (data) => set({ folderGraph: data, folderGraphFileLinks: null }),

    /**
     * Set the file-to-file link edges for the current folder graph (null = not scanned).
     *
     * See: (folder_graph.md#file-to-file-links-overlay)
     */
    setFolderGraphFileLinks: (links) => set({ folderGraphFileLinks: links }),

    /**
     * Show or hide the folder graph's file-to-file links.
     *
     * See: (folder_graph.md#file-to-file-links-overlay)
     */
    setShowGraphFileLinks: (show) => set({ showGraphFileLinks: show }),

    /** Set the root folder path. */
    setRootPath: (path) => {
      if (get().rootPath === path) return;
      set({ rootPath: path });
    },

    /**
     * Open `folder` as the new root and browse it, in a single state update:
     * `rootPath` and `currentPath` change together (so nothing ever sees the new
     * root paired with a path inside the old one), the view switches to the
     * browser, single-file browsing is exited, and selections are cleared.
     *
     * See: (single_file_browsing.md#invariants)
     */
    openRootFolder: (folder) => {
      const state = get();
      const newState: Partial<AppState> = {
        rootPath: folder,
        currentPath: folder,
        currentView: 'browser',
        browseFileName: null,
      };
      if (folder !== state.currentPath) {
        const clearedItems = withSelectionsCleared(state.items);
        if (clearedItems) {
          newState.items = clearedItems;
        }
      }
      set(newState);
    },

    /**
     * Show a tab in the tab bar (adds it to visibleTabs).
     * Does not persist — resets on restart.
     *
     * See: (application_tabs.md#which-tabs-are-shown)
     */
    showTab: (tab) => {
      const visibleTabs = get().visibleTabs;
      if (visibleTabs.has(tab)) return;
      const next = new Set(visibleTabs);
      next.add(tab);
      set({ visibleTabs: next });
    },

    /**
     * Hide a tab from the tab bar (removes it from visibleTabs).
     *
     * See: (application_tabs.md#closing-tabs)
     */
    hideTab: (tab) => {
      const visibleTabs = get().visibleTabs;
      if (!visibleTabs.has(tab)) return;
      const next = new Set(visibleTabs);
      next.delete(tab);
      set({ visibleTabs: next });
    },
  };
}

// Thin non-hook wrappers so the barrel API (and every caller) is unchanged;
// they delegate to the actions living inside the store.

/**
 * True while `view` is the tab on screen. App.tsx keeps every visited view
 * mounted and hides inactive ones with `display: none`, so views never
 * unmount and their effects keep running while hidden (see DEVELOPER_GUIDE
 * "Views never unmount"). Effects that should only do work for the visible tab
 * — fetches, DOM measuring/scrolling — gate on this and list it as a dep, so
 * they also re-run when the tab is activated. Returns a boolean, so a
 * component only re-renders when its own view is shown or hidden.
 *
 * See: (application_tabs.md#hidden-views-are-live)
 */
export function useIsActiveView(view: AppView): boolean {
  return useAS(s => s.currentView === view);
}

// Switches the active tab from anywhere. See: (application_tabs.md#switching-views-from-code)
export function setCurrentView(view: AppView): void {
  getState().setCurrentView(view);
}

export function setCurrentPath(path: string): void {
  getState().setCurrentPath(path);
}

export function navigateToBrowserPath(path: string, scrollToFile?: string, view: AppView = 'browser'): void {
  getState().navigateToBrowserPath(path, scrollToFile, view);
}

export function setBrowseFile(folderPath: string, fileName: string, mode?: BrowseFileMode): void {
  getState().setBrowseFile(folderPath, fileName, mode);
}

export function clearBrowseFile(): void {
  getState().clearBrowseFile();
}

export function toggleExpandedEditor(path: string): void {
  getState().toggleExpandedEditor(path);
}

export function clearPendingScrollToFile(): void {
  getState().clearPendingScrollToFile();
}

export function setPendingScrollToFile(fileName: string): void {
  getState().setPendingScrollToFile(fileName);
}

export function setPendingScrollToHeadingSlug(slug: string): void {
  getState().setPendingScrollToHeadingSlug(slug);
}

export function clearPendingScrollToHeadingSlug(): void {
  getState().clearPendingScrollToHeadingSlug();
}

export function setPendingEditFile(filePath: string, view?: AppView, options?: PendingEditOptions): void {
  getState().setPendingEditFile(filePath, view, options);
}

/**
 * Starts editing `path` for the pending edit request, applying its options: a
 * seeded `editContent` becomes the edit buffer before the editor mounts (only
 * when the file isn't already being edited — live edits are never replaced), and
 * `goToLine` places the cursor. Does not clear the request. Returns
 * setItemEditing's result (true = Show Properties was turned on; persist it).
 *
 * See: (USER_GUIDE.md#journal)
 */
export function startPendingEdit(path: string): boolean {
  const state = getState();
  const options = state.pendingEditOptions;
  if (options?.editContent !== undefined && !state.items.get(path)?.editing) {
    state.setItemEditContent(path, options.editContent);
  }
  return getState().setItemEditing(path, true, options?.goToLine);
}

export function clearPendingEditFile(): void {
  getState().clearPendingEditFile();
}

export function setPendingExpandFile(filePath: string): void {
  getState().setPendingExpandFile(filePath);
}

export function clearPendingExpandFile(): void {
  getState().clearPendingExpandFile();
}

export function requestDirectoryRefresh(): void {
  getState().requestDirectoryRefresh();
}

export function bumpTagsRevision(): void {
  getState().bumpTagsRevision();
}

export function setTagCategories(categories: TagCategory[]): void {
  getState().setTagCategories(categories);
}

export function setAppError(message: string | null): void {
  getState().setAppError(message);
}

export function setAppMessage(message: AppMessage | null): void {
  getState().setAppMessage(message);
}

export function setLinkIdMismatch(mismatch: LinkIdMismatch | null): void {
  getState().setLinkIdMismatch(mismatch);
}

/**
 * Get the folder currently being browsed without subscribing (for use in async
 * callbacks that need to decide whether their change affects the visible list).
 */
export function getCurrentPath(): string {
  return getState().currentPath;
}

export function setPendingThreadScrollToBottom(): void {
  getState().setPendingThreadScrollToBottom();
}

export function clearPendingThreadScrollToBottom(): void {
  getState().clearPendingThreadScrollToBottom();
}

export function setFolderAnalysis(data: FolderAnalysisState | null): void {
  getState().setFolderAnalysis(data);
}

export function setFolderGraph(data: FolderGraphState | null): void {
  getState().setFolderGraph(data);
}

export function setFolderGraphFileLinks(links: FolderGraphLink[] | null): void {
  getState().setFolderGraphFileLinks(links);
}

export function setShowGraphFileLinks(show: boolean): void {
  getState().setShowGraphFileLinks(show);
}

export function setRootPath(path: string): void {
  getState().setRootPath(path);
}

export function openRootFolder(folder: string): void {
  getState().openRootFolder(folder);
}

/**
 * Check whether a tab is currently visible in the tab bar.
 *
 * See: (application_tabs.md#switching-views-from-code)
 */
export function isTabVisible(tab: AppView): boolean {
  return getState().visibleTabs.has(tab);
}

// Call showTab before setCurrentView for any tab that is not data-derived, or the
// view is active with no tab button. See: (application_tabs.md#switching-views-from-code)
export function showTab(tab: AppView): void {
  getState().showTab(tab);
}

export function hideTab(tab: AppView): void {
  getState().hideTab(tab);
}
