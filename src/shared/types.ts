import type {
  FontSize,
  SortOrder,
  ImageCols,
  ContentWidth,
  IndexTreeWidth,
  SearchMatchType,
  SearchSortBy,
  SearchSortDirection,
  SortKey,
  SearchDefinition,
  Bookmark,
  AppSettings,
  FileEntry,
  TypeDefinitions,
} from './shared';

/**
 * Represents a file or folder item that has been encountered during browsing.
 * Items are stored in a Map keyed by their full file path.
 */
export interface ItemData {
  /** Full path to the file or folder (serves as the unique key) */
  path: string;

  /** File name (without path) */
  name: string;

  /** Whether this is a directory */
  isDirectory: boolean;

  /** Last modified timestamp from the file system (milliseconds since epoch) */
  modifiedTime: number;

  /** Created timestamp from the file system (milliseconds since epoch) */
  createdTime: number;

  /** Whether this item is selected (for checkbox selection, defaults to false) */
  isSelected: boolean;

  /**
   * Whether this item has been cut (hidden from view)
   *
   * See: (USER_GUIDE.md#cut-and-paste)
   */
  isCut: boolean;

  /** Whether the file's content is currently expanded (visible) */
  isExpanded: boolean;

  /**
   * Cached content for markdown files.
   * Only populated for .md files when they are displayed.
   * Used to avoid re-reading files that haven't changed.
   */
  content?: string;

  /**
   * The file's on-disk mtime at the moment `content` was read (captured from
   * the same file handle as the read, or from the post-write stat on save).
   * The cache is valid only while this exactly equals `modifiedTime` — see
   * isCacheValid in store/items.ts.
   */
  contentCachedAt?: number;

  /**
   * The file's size in bytes at the moment `content` was read. Lets a listing
   * refresh detect an external overwrite that landed within the same mtime
   * (coarse-mtime filesystems, sub-granularity writes) — equal mtime but a
   * different size still invalidates the cache.
   */
  contentCachedSize?: number;

  /**
   * Whether the file is currently being edited.
   * Multiple files can be edited simultaneously.
   */
  editing?: boolean;

  /**
   * Current content being edited (only set while in edit mode).
   */
  editContent?: string;

  /**
   * Whether the file/folder is currently being renamed.
   */
  renaming?: boolean;

  /**
   * Line number to scroll to when editing starts (1-based).
   * Set when initiating edit from search results with a line match, or
   * {@link GO_TO_DOC_END} to put the cursor at the very end of the document.
   */
  goToLine?: number;

  /**
   * Whether the file is currently in diff review mode (showing rewrite diff).
   */
  reviewing?: boolean;

  /**
   * Rewritten content for diff comparison (only set while reviewing).
   */
  rewrittenContent?: string;

  /**
   * Preview text from HUMAN.md or AI.md for AI conversation folders.
   * Only populated when aiEnabled is true in AppConfig.
   *
   * See: (ai_chat.md#how-the-thread-is-gathered)
   * See: (USER_GUIDE.md#ai-conversation-hint-text)
   */
  aiHint?: string;

  /**
   * Tags parsed from the file's Front Matter YAML.
   * Populated alongside content when the file is first read or saved.
   */
  tags?: string[];

  /**
   * All non-tags Front Matter properties, keyed by property name.
   * Values retain their parsed YAML types (string, number, boolean, array, etc.).
   * Populated alongside content when the file is first read or saved.
   */
  props?: Record<string, unknown>;
}

/**
 * Represents which application page (aka view or panel) is currently displayed
 *
 * See: (application_tabs.md#overview)
 */
export type AppView = 'browser' | 'search-results' | 'settings' | 'folder-analysis' | 'ai-settings' | 'ai-models' | 'ai-personas' | 'thread' | 'folder-graph' | 'calendar' | 'types-editor' | 'tags-editor' | 'help';

/**
 * Why the browser view is showing a single file instead of the folder listing.
 * See `AppState.browseFileMode` for what each value changes.
 *
 * See: (single_file_browsing.md#why-browsefilemode)
 */
export type BrowseFileMode = 'browse' | 'expanded-edit';

/**
 * A single hashtag entry with its occurrence count
 */
export interface HashtagEntry {
  tag: string;
  count: number;
}

/**
 * State for the folder analysis feature
 *
 * See: (USER_GUIDE.md#the-analysis-tab)
 */
export interface FolderAnalysisState {
  /** Content hashtags (`#foo` in body text) -> occurrence count */
  hashtags: HashtagEntry[];
  /** Properties tags (front matter `tags` names, no `#`) -> number of files */
  propertyTags: HashtagEntry[];
  /** The folder path that was analyzed */
  folderPath: string;
  /** Total number of files scanned */
  totalFiles: number;
}

/**
 * A node in the folder graph (a file or folder).
 *
 * See: (folder_graph.md#store-and-types)
 */
export interface FolderGraphNode {
  /** Stable id (full path) */
  id: string;
  /** Display name (basename) */
  name: string;
  /** True if directory, false if file */
  isDirectory: boolean;
  /** Depth from the root folder (root = 0) */
  depth: number;
}

/**
 * A parent->child edge in the folder graph. The same shape also carries the
 * Links overlay's file-to-file edges (`folderGraphFileLinks`), where `source`
 * is the linking Markdown file and `target` the node it links to.
 *
 * See: (folder_graph.md#store-and-types)
 */
export interface FolderGraphLink {
  /** Parent node id */
  source: string;
  /** Child node id */
  target: string;
}

/**
 * State for the folder graph feature.
 *
 * Layout state (zoom transform, drag positions, simulation alpha) is NOT
 * stored here. The FolderGraphView is kept mounted across tab switches via
 * a CSS `display` toggle in App.tsx, so the SVG and d3-zoom's internal
 * state persist in the live DOM without needing to be serialized.
 *
 * See: (folder_graph.md#store-and-types)
 * See: (folder_graph.md#persistence-model)
 * See: (USER_GUIDE.md#tab-persistence)
 */
export interface FolderGraphState {
  /** The folder that was scanned to produce this graph */
  folderPath: string;
  /** All nodes in the graph (including the root folder) */
  nodes: FolderGraphNode[];
  /** Parent->child edges */
  links: FolderGraphLink[];
  /**
   * True if the scan hit the node-count cap and was truncated. In practice
   * always false: the scanner falls back to folders-only or throws instead.
   *
   * See: (folder_graph.md#scan-algorithm)
   * See: (USER_GUIDE.md#scan-limits)
   */
  truncated: boolean;
  /**
   * True if the full scan exceeded the node cap and we fell back to folders-only.
   *
   * See: (USER_GUIDE.md#scan-limits)
   */
  foldersOnly: boolean;
}

/**
 * Search result from the file search
 */
/**
 * A Search Results column the user clicked to sort by. `column` is `'path'`,
 * `'name'`, `'sort'` (the sort-value column) or `'tag:<category>'`.
 *
 * See: (USER_GUIDE.md#sorting-by-a-column)
 */
export interface SearchColumnSort {
  column: string;
  direction: SearchSortDirection;
}

export interface SearchResultItem {
  path: string;
  relativePath: string;
  matchCount: number;
  modifiedTime?: number; // File modification timestamp (milliseconds since epoch)
  createdTime?: number; // File creation timestamp (milliseconds since epoch)
  /** The file's best date (ms), set only by a `best-date` sort. See: (USER_GUIDE.md#best-date) */
  bestTime?: number;
  /** Set (in 'content' mode only) when the file matched on its NAME, so its
   * contents were never read — matchCount counts occurrences within the file name
   * rather than the body. */
  nameMatch?: boolean;
  /** Set when the result is a folder (only a names-only search returns folders). */
  isDirectory?: boolean;
  /** The file's value under a custom sort expression (custom sort only). */
  sortKey?: SortKey;
  /** `sortKey` formatted for display, in the results' sort-value column (see formatOrderValue). */
  sortLabel?: string;
  /** The file's front matter tags, for the tag category columns (set only when the search has some). */
  tags?: string[];
  /** The file's parsed front matter, for the property columns (set only when the search has some). */
  frontMatter?: Record<string, unknown>;
}

/**
 * Settings-related types live in `shared/shared.ts` — the module the main process,
 * the preload bridge and the renderer all share — because they describe the config
 * that crosses the IPC boundary. They are re-exported here (rather than redeclared)
 * so there is exactly one definition of each: a second, same-named declaration was
 * how `AppSettings` and `SearchDefinition` previously drifted apart, which silently
 * drops persisted fields whenever a settings object is rebuilt against the narrower
 * shape. Import them from either module — they are the same types.
 */
export type {
  FontSize,
  SortOrder,
  ImageCols,
  ContentWidth,
  IndexTreeWidth,
  SearchMatchType,
  SearchSortBy,
  SearchSortDirection,
  SortKey,
  SearchDefinition,
  Bookmark,
  AppSettings,
};

/**
 * A search result marked for persistent highlighting (path + optional line).
 */
export type HighlightedSearchResult = { path: string };

/**
 * The selectable calendar views (month/week/work-week/day/agenda).
 *
 * See: (calendar_view.md#global-state)
 */
export type CalendarViewType = 'month' | 'week' | 'work_week' | 'day' | 'agenda';

/** The pending "Copy Symlink" target (see `AppState.symlinkSource`). */
export interface SymlinkSource {
  /** Absolute path the new link will point at. */
  path: string;
  /** Its name, which the link also gets. */
  name: string;
  isDirectory: boolean;
}

/**
 * A file or directory node in the IndexTree file/folder hierarchy. Holds the path key
 * (used by the store's path-based updater), expansion/loading state, and children.
 * A directory's children are its listing; a file's only possible child is its
 * attachment folder (see makeFileChildren in treeNodes.ts).
 *
 * See: (file_attachments.md#the-index-tree-shows-attach-folders-under-their-file)
 * See: (index_tree.md#node-type)
 */
export interface FileNode {
  path: string;
  name: string;
  isDirectory: boolean;
  isExpanded: boolean;
  // Nothing currently sets this to true, and no row renders a spinner for it. See: (index_tree.md#node-type)
  isLoading: boolean;
  /**
   * null = never loaded; populated array = loaded (may be empty)
   *
   * See: (index_tree.md#node-type)
   */
  children: FileNode[] | null;
  // Document Mode (.INDEX.yaml) position; keeps siblings in index order. See: (index_tree.md#rendering)
  indexOrder?: number;
  /**
   * File nodes only: a sibling `<name>.attach` folder exists (from FileEntry.hasAttachFolder).
   *
   * See: (file_attachments.md#where-the-data-comes-from--no-extra-io)
   */
  hasAttachFolder?: boolean;
  /**
   * An attachment folder shown as its owning file's child (labelled `*.attach`). An
   * orphaned `.attach` folder is an ordinary folder node and shows its real name.
   *
   * See: (file_attachments.md#the-index-tree-shows-attach-folders-under-their-file)
   * See: (index_tree.md#rendering)
   */
  isOwnedAttach?: boolean;
  /**
   * The entry is a symbolic link (from FileEntry.isSymlink).
   *
   * See: (USER_GUIDE.md#symbolic-links)
   * See: (index_tree.md#rendering)
   */
  isSymlink?: boolean;
  /**
   * A symbolic link's absolute target (from FileEntry.linkTarget), shown in the
   * row's "Link to: …" flyover.
   *
   * See: (USER_GUIDE.md#symbolic-links)
   */
  linkTarget?: string;
  /**
   * A symbolic link whose target is missing (from FileEntry.isBrokenLink); shows a
   * BrokenLinkBadge instead of the SymlinkBadge.
   *
   * See: (USER_GUIDE.md#broken-links)
   */
  isBrokenLink?: boolean;
}

/**
 * Global application state
 */
/** An informational message shown by App in an AlertDialog (see `AppState.appMessage`). */
export interface AppMessage {
  title: string;
  message: string;
}

/**
 * A clicked Markdown link titled `"id:<linkId>"` opened a file whose front-matter id
 * is different (or missing), so it may not be the file the link was made for.
 * `otherPath` is the file that does carry `linkId`, when one was found.
 *
 * See: (USER_GUIDE.md#inserting-links-to-other-files)
 */
export interface LinkIdMismatch {
  linkId: string;
  openedPath: string;
  /** The opened file's front-matter id, or null when it has none. */
  openedId: string | null;
  otherPath: string | null;
}

export interface AppState {
  /**
   * Collection of all items (files/folders) encountered during browsing.
   * Keyed by full file path for fast lookup.
   */
  items: Map<string, ItemData>;

  /**
   * The listing of the folder last loaded by `loadDirectoryContents`, in
   * `readDirectory` order. Written in the same `set` as the items it
   * describes (`applyDirectoryListing`), and kept in step by `deleteItems`
   * and `renameItem`, so it never names a path the items Map has dropped.
   * On navigation it briefly still holds the previous folder's listing,
   * until the new read lands.
   */
  currentEntries: FileEntry[];

  /**
   * True while a directory load that asked to show a loading state is in
   * flight (and at startup, until the config is read).
   */
  entriesLoading: boolean;

  /**
   * The file or folder the user picked with "Copy Symlink", waiting for a
   * "Paste Symlink" to create a link to it in another folder; null when none
   * is pending. Global (not tree-local) so any view's menu can offer the paste.
   * `renameItem` remaps it and `deleteItems` clears it, so it never names a
   * path that has moved away.
   *
   * See: (USER_GUIDE.md#creating-symbolic-links)
   */
  symlinkSource: SymlinkSource | null;

  /**
   * Current path being browsed
   */
  currentPath: string;

  /**
   * Current view being displayed
   *
   * See: (application_tabs.md#tab-navigation)
   */
  currentView: AppView;

  /**
   * Name (not full path) of a single file to display on its own, in place of
   * the folder listing, when the browser view is active. Null means show the
   * normal listing. Always resolved against `currentPath`: the two are set
   * together by `setBrowseFile`, and any change to `currentPath` clears this,
   * so it can never name a file outside the folder being browsed.
   *
   * See: (single_file_browsing.md#the-deciding-state-browsefilename)
   */
  browseFileName: string | null;

  /**
   * Why single-file mode was entered, which decides how the one entry behaves:
   *
   * - `'browse'` — the user asked to read this file on its own (index tree
   *   click, the entry action bar's "View File"). The editor is forced expanded
   *   via the `alwaysExpandedEditor` prop, independently of the global
   *   `expandedEditor` setting (the "Expanded Editor" toggle stays enabled and
   *   flips that setting, but does not change this layout).
   * - `'expanded-edit'` — an edit started in the folder listing while
   *   `settings.expandedEditor` was on, so the maximized editor took over the
   *   pane. Turning the toggle off (or ending the edit) returns to the listing.
   *
   * Only meaningful while `browseFileName` is non-null. `setBrowseFile` always
   * writes it, so a value left behind by a previous single-file session can
   * never be read stale.
   *
   * See: (single_file_browsing.md#why-browsefilemode)
   */
  browseFileMode: BrowseFileMode;

  /**
   * Full file path to scroll into view after navigation completes.
   * Set by every route that lands on a specific file in the folder listing
   * (search results, index tree, calendar, the up button, leaving an
   * expanded edit, creating or pasting a file, ...); cleared only once the
   * scroll has actually happened.
   *
   * See: (scroll_management.md#pendingscrolltofile)
   */
  pendingScrollToFile: string | null;

  /**
   * Heading slug to scroll to after the file entry finishes rendering.
   * Set when following a `file.md#slug` link (see openFileSingle);
   * cleared after the heading scroll completes.
   *
   * See: (scroll_management.md#pendingscrolltoheadingslug)
   */
  pendingScrollToHeadingSlug: string | null;

  /**
   * The search query that produced the current search results
   */
  searchQuery: string;

  /**
   * The folder path where the search was performed
   */
  searchFolder: string;

  /**
   * Name of the saved search definition that produced the current results, if any
   */
  searchName: string;

  /**
   * Search results from the most recent search
   */
  searchResults: SearchResultItem[];

  /**
   * How many files matched the most recent search before the result cap. Larger
   * than `searchResults.length` when the results were truncated.
   *
   * See: (USER_GUIDE.md#search-results)
   */
  searchTotalMatches: number;

  /**
   * Sort order applied to the current search results
   */
  searchSortBy: SearchSortBy;

  /**
   * Sort direction applied to the current search results
   */
  searchSortDirection: SearchSortDirection;

  /**
   * The Search Results table's click-to-sort column, or null to show the results
   * in the order the search produced (`searchResults` is never reordered — the
   * view derives a sorted copy). In-memory display order only; reset by every
   * new search.
   *
   * See: (USER_GUIDE.md#sorting-by-a-column)
   */
  searchColumnSort: SearchColumnSort | null;

  /**
   * The complete parameter set that produced the current search results, kept
   * so the Search Results view can re-run the identical search on refresh
   * (`searchQuery`/`searchName` alone don't carry the target, type, or the
   * EXIF/most-recent/calendar flags). Null until a search has been executed.
   * For an ad-hoc search the `name` is empty, same as `searchName`.
   */
  lastSearchDefinition: SearchDefinition | null;

  /**
   * Application settings (persisted to config file)
   */
  settings: AppSettings;

  /**
   * Full path of the currently highlighted item in the browser view
   */
  highlightItem: string | null;

  /**
   * Full file path to start editing after navigation completes.
   * Set when clicking edit from search results, cleared after editing starts.
   */
  /**
   * Monotonic counter; incrementing it asks BrowseView to reload the current
   * directory even when currentPath hasn't changed (e.g., a file was created
   * out-of-band by CalendarView).
   */
  directoryRefreshNonce: number;

  /**
   * Monotonic counter; incremented after the Tags Editor saves the hashtag
   * definitions so the tag picker re-fetches them.
   */
  tagsRevision: number;

  /**
   * Hashtag → name of the tags.yaml category it is defined in, used to label tag pills
   * with their category. Loaded by App at startup and re-loaded on each `tagsRevision`.
   * Tags not defined in tags.yaml are absent.
   */
  tagCategoryByTag: Record<string, string>;
  /**
   * Every tag category name in tags.yaml, in file order (including empty
   * categories). Loaded alongside `tagCategoryByTag`.
   */
  tagCategoryNames: string[];
  /**
   * The tag categories exactly as loaded from tags.yaml. Loaded alongside
   * `tagCategoryByTag`; PropsDisplay uses it to order and style tag pills the way
   * TagsPicker does (see orderFileTags).
   */
  tagCategories: import('./tagUtil').TagCategory[];

  /**
   * Application-level error message shown in App's AlertDialog, or null when
   * there is nothing to report. Lives in the store rather than App's local
   * state so shared non-component code (file operations, drag-and-drop) can
   * surface a failure without an error callback threaded down to it.
   */
  appError: string | null;

  /**
   * Application-level informational message (e.g. "Link copied") shown in App's
   * AlertDialog, or null when there is nothing to show. The non-error sibling of
   * `appError`, for the same reason: renderers deep in the markdown tree can
   * surface it without a dialog of their own.
   */
  appMessage: AppMessage | null;

  /** Warning shown by App when a clicked id link opened a file with another id (see LinkIdMismatch). */
  linkIdMismatch: LinkIdMismatch | null;

  pendingEditFile: string | null;

  /**
   * Which view should consume the pending edit.
   * Set alongside pendingEditFile so only the correct view acts on it.
   */
  pendingEditView: AppView | null;

  /**
   * Extra instructions for the pending edit (null for a plain edit). Set and
   * cleared together with pendingEditFile.
   *
   * See: (USER_GUIDE.md#journal)
   */
  pendingEditOptions: PendingEditOptions | null;

  /**
   * Full file path to expand once the directory refresh that creates it has
   * finished rendering (e.g. a file pasted from the clipboard). Consumed and
   * cleared by BrowseView when the item actually exists.
   */
  pendingExpandFile: string | null;

  /**
   * Path of the highlighted search result.
   * Used to highlight the result when returning to search results view.
   */
  highlightedSearchResult: HighlightedSearchResult | null;

  /**
   * Folder analysis results (null until an analysis is run)
   *
   * See: (USER_GUIDE.md#the-analysis-tab)
   */
  folderAnalysis: FolderAnalysisState | null;

  /**
   * Folder graph data (null until a graph is launched, and again once the Graph
   * tab is closed). Holds no layout: node positions and the zoom live in the
   * still-mounted view's DOM and simulation, so leaving and returning to the
   * view keeps the same layout.
   *
   * See: (folder_graph.md#store-and-types)
   * See: (folder_graph.md#persistence-model)
   * See: (USER_GUIDE.md#tab-persistence)
   */
  folderGraph: FolderGraphState | null;

  /**
   * File-to-file link edges (a Markdown file -> each graph node it links to) for
   * the current `folderGraph`. Null until the link scan has run for this graph;
   * reset to null whenever `folderGraph` is replaced. Kept apart from
   * `folderGraph` so loading them never re-runs the graph layout.
   *
   * See: (folder_graph.md#file-to-file-links-overlay)
   */
  folderGraphFileLinks: FolderGraphLink[] | null;

  /**
   * Whether the Folder Graph view draws file-to-file links (session only, off by default).
   *
   * See: (folder_graph.md#file-to-file-links-overlay)
   * See: (USER_GUIDE.md#reading-the-graph)
   */
  showGraphFileLinks: boolean;

  /**
   * Root node of the IndexTree sidebar.
   * Null until the tree has been initialized for a root path.
   *
   * See: (index_tree.md#store-integration)
   */
  indexTreeRoot: FileNode | null;

  /**
   * When set, IndexTree should expand to reveal this path and scroll it into view.
   * Cleared immediately when the IndexTree picks it up.
   *
   * See: (index_tree.md#revealing-a-path)
   */
  pendingIndexTreeReveal: string | null;

  /**
   * When true, a pending reveal whose target is a file also expands that file's
   * tree node (showing its attachment folder), as clicking it would. Set
   * together with `pendingIndexTreeReveal`; cleared with it.
   *
   * See: (index_tree.md#revealing-a-path)
   */
  pendingIndexTreeRevealExpandsFile: boolean;

  /**
   * When true, ThreadView should scroll to the bottom once the thread has
   * loaded. Set by actions like "Ask AI" and "Reply" that append new content
   * to the thread.
   *
   * See: (ai_chat.md#where-the-response-goes)
   * See: (scroll_management.md#pendingthreadscrolltobottom)
   */
  pendingThreadScrollToBottom: boolean;

  /**
   * The root folder path for the current browsing session.
   * Set at startup from config or when user picks a new folder.
   */
  rootPath: string;

  /**
   * Set of tab IDs that should be visible in the tab bar.
   * Not persisted — resets to defaults on restart.
   *
   * See: (application_tabs.md#which-tabs-are-shown)
   * See: (USER_GUIDE.md#tab-bar)
   */
  visibleTabs: Set<AppView>;

  /**
   * True when the current directory contains a .INDEX.yaml file.
   * Controls sort behavior and related UI across the app. Derived from
   * `currentEntries` (set in the same update), never written on its own.
   *
   * See: (document_mode.md#overview)
   * See: (USER_GUIDE.md#document-mode)
   */
  hasIndexFile: boolean;

  /**
   * Parsed contents of .INDEX.yaml for the current directory.
   * Null when no index file exists or has not yet been loaded.
   *
   * See: (document_mode.md#the-indexyaml-file)
   */
  indexYaml: { version?: number; files?: { name: string; id?: string }[]; options?: Record<string, unknown> } | null;

  /**
   * Where the currently loaded calendarEvents came from (null = never loaded).
   * Tracked independently of the current browse path and the live search results
   * so the calendar stays stable while the user navigates elsewhere.
   *
   * See: (calendar_view.md#global-state)
   * See: (USER_GUIDE.md#opening-the-calendar)
   */
  calendarSource: CalendarSource | null;

  /**
   * Calendar events loaded from the file system (null = not yet loaded).
   *
   * See: (calendar_view.md#global-state)
   */
  calendarEvents: CalendarEvent[] | null;

  /**
   * True while calendar events are being loaded asynchronously.
   *
   * See: (calendar_view.md#global-state)
   */
  calendarLoading: boolean;

  /**
   * The currently selected calendar view (month/week/work_week/day/agenda).
   * Persisted to AppConfig so it survives app restarts.
   *
   * See: (calendar_view.md#global-state)
   * See: (USER_GUIDE.md#navigating-the-calendar)
   */
  calendarViewType: CalendarViewType;

  /**
   * The date currently displayed in the calendar (the navigated-to date).
   * Not persisted to config — resets to today on app restart, but survives
   * tab switches within a session.
   *
   * See: (calendar_view.md#global-state)
   * See: (USER_GUIDE.md#navigating-the-calendar)
   */
  calendarViewTime: Date;

  /**
   * The day the calendar was opened to show (a clicked date), drawn highlighted; null for none.
   *
   * See: (calendar_view.md#global-state)
   * See: (USER_GUIDE.md#jumping-to-a-date-from-a-file)
   */
  calendarTargetDate: Date | null;

  /**
   * A one-time, user-facing warning from the file watcher (e.g. inotify
   * exhaustion) — null when there is nothing to show. Displayed as a dismissible
   * banner in the calendar so the user knows live updates degraded. Not
   * persisted.
   *
   * See: (calendar_view.md#global-state)
   */
  calendarWatcherWarning: string | null;

  /**
   * Renderer-reactive mirror of the AI-related slice of AppConfig. The source of
   * truth is the main process config, but consumers (e.g. the editor's AI Rewrite
   * button) must react to changes made in AISettingsView / ThreadView WITHOUT
   * remounting. Seeded once at startup by `loadConfig` and kept in sync by
   * `saveAiConfig` whenever these fields are persisted.
   */
  aiConfig: AiConfigState;

  /**
   * The word under the editor cursor that the thesaurus pane should show synonyms for,
   * or null for none. Written by the editor's idle-cursor plugin (see
   * `editorThesaurusUtil`) and read by `ThesaurusView`, which is the only reason it lives
   * in the store: the pane is rendered by `BrowseFile` while CodeMirror sits two levels
   * down inside the entry component, so there is no prop path between them.
   *
   * Holds only the word — the synonym lookup is the pane's own concern. Not persisted.
   *
   * See: (thesaurus_view.md#the-store-slice-and-why-it-exists)
   * See: (USER_GUIDE.md#thesaurus)
   */
  thesaurusWord: string | null;

  /**
   * Renderer mirror of the user-defined object types (`AppConfig.types`), keyed by type
   * name. Seeded by `loadConfig` and replaced after each Types Editor save; read by the
   * editor's "Insert Object" menu. See `store/objectTypes.ts`.
   *
   * See: (USER_GUIDE.md#objects-and-custom-types)
   */
  typeDefs: TypeDefinitions;

  /**
   * Back/Forward navigation history: absolute paths of the files the user has
   * viewed this session (each time one became `highlightItem`), oldest first.
   * In memory only — never persisted, so it starts empty on every launch.
   * See `src/store/history.ts`.
   */
  navHistory: string[];

  /** Index into `navHistory` of the current entry, or -1 when it is empty. */
  navHistoryIndex: number;

  /**
   * True when the current entry was deleted: the position then sits just
   * after `navHistory[navHistoryIndex]` rather than on it (-1 = before the
   * first entry), so Back returns to that entry and Forward to the next one.
   */
  navHistoryDetached: boolean;

}

/**
 * The renderer-reactive mirror of every AI field on AppConfig (see
 * `AppState.aiConfig`). `aiRewritePrompt` is the active persona name, or '' when
 * none is selected. To add a new AI field, add it here AND a line to
 * `pickAiConfig` in `src/config.ts` (the one place the mirror is projected).
 */
export interface AiConfigState {
  aiEnabled: boolean;
  aiRewriteMode: boolean;
  aiRewritePrompt: string;
  aiRewritePrompts: import('./shared').AIRewritePromptDef[];
  tagsPanelVisible: boolean;
  fullDocContext: boolean;
  aiModels: import('./shared').AIModelConfig[];
  aiModel: string;
  agenticMode: boolean;
  agenticAllowedFolders: string;
}

/**
 * Where the calendar's events came from. The two sources differ in more than
 * labeling: a `folder` calendar is the recursive crawl of one folder and stays
 * live via the chokidar watcher, while a `search` calendar is a one-shot snapshot
 * of the calendar files among a set of search results — it spans arbitrarily many
 * folders, so there is nothing coherent to watch and no live updates are applied.
 *
 * See: (calendar_view.md#event-sources)
 * See: (USER_GUIDE.md#search-results)
 */
export type CalendarSource =
  | { kind: 'folder'; folder: string }
  | {
      kind: 'search';
      /** Folder the search ran in (for display). */
      folder: string;
      /** The search query, as displayed in SearchResultsView. */
      query: string;
      /** Saved search definition name, or '' when the search was ad hoc. */
      name: string;
      /** How many results the search returned, only some of which are calendar files. */
      totalResults: number;
    };

/**
 * A single event displayed on the calendar view (the renderer-side, `Date`-based
 * form of CalendarEventResult).
 *
 * See: (calendar_view.md#global-state)
 * See: (USER_GUIDE.md#calendar)
 */
export interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  /** Optional file path this event originated from */
  filePath?: string;
  /** First 5 lines (up to 400 chars) of body content after front matter */
  snippet?: string;
}

/**
 * A single entry in an AI conversation thread.
 * Designed for extensibility — future versions may include
 * image attachments or other artifacts alongside the markdown content.
 *
 * See: (ai_chat.md#how-the-thread-is-gathered)
 * See: (USER_GUIDE.md#chat-thread-view)
 */
export interface ThreadEntry {
  /** Role of this conversation turn */
  role: 'human' | 'ai';
  /** Absolute path to the H or A folder containing this turn */
  folderPath: string;
  /** Absolute path to the HUMAN.md or AI.md file */
  filePath: string;
  /** File name (HUMAN.md or AI.md) */
  fileName: string;
  /** Last modified timestamp in milliseconds since epoch */
  modifiedTime: number;
  /** Created timestamp in milliseconds since epoch */
  createdTime: number;
}

/**
 * A conversation branch folder ("A*" / "H*") where the ThreadView's gathered
 * thread stops: a fork (several branch folders) or a branch folder with no
 * turn file. They are listed as clickable choices for which branch to follow.
 *
 * See: (ai_chat.md#how-the-thread-is-gathered)
 * See: (USER_GUIDE.md#replying-in-a-thread)
 */
export interface ThreadChildFolder {
  /** Role implied by the folder name's first character (H=human, A=ai) */
  role: 'human' | 'ai';
  /** Folder name (e.g. "A", "A1", "H") */
  name: string;
  /** Absolute path to the folder */
  path: string;
  /**
   * Short preview snippet from the folder's HUMAN.md / AI.md, if any
   *
   * See: (USER_GUIDE.md#ai-conversation-hint-text)
   */
  aiHint?: string;
}

/**
 * Common image file extensions
 */
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.ico', '.tiff', '.tif', '.avif']);

function isImageFile(fileName: string): boolean {
  const ext = fileName.toLowerCase().slice(fileName.lastIndexOf('.'));
  return IMAGE_EXTENSIONS.has(ext);
}

/**
 * Options for a pending edit request (`setPendingEditFile`).
 *
 * See: (USER_GUIDE.md#journal)
 */
export interface PendingEditOptions {
  /**
   * Unsaved buffer to open the editor with instead of the file's saved content.
   * Ignored when the file is already being edited, so live edits are never replaced.
   */
  editContent?: string;
  /** 1-based line to put the cursor on, or GO_TO_DOC_END for the very end. */
  goToLine?: number;
}

/**
 * A `goToLine` value meaning "the very end of the document": any line past the
 * last one puts the editor's cursor after the final character (not at the start
 * of the last line). Used by the journal button.
 *
 * See: (USER_GUIDE.md#journal)
 */
export const GO_TO_DOC_END = Number.MAX_SAFE_INTEGER;

/**
 * Creates a new ItemData with default values
 */
export function createItemData(
  path: string,
  name: string,
  isDirectory: boolean,
  modifiedTime: number,
  createdTime: number = modifiedTime,
  aiHint?: string
): ItemData {
  const isMarkdownFile = !isDirectory && name.toLowerCase().endsWith('.md');
  const isImage = !isDirectory && isImageFile(name);

  return {
    path,
    name,
    isDirectory,
    modifiedTime,
    createdTime,
    isSelected: false,
    isCut: false,
    isExpanded: isMarkdownFile || isImage,
    aiHint,
  };
}
