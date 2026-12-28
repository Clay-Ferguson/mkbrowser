import type { HashtagDefinition, TagCategory } from './tagUtil';

export type { HashtagDefinition, TagCategory };

export type FontSize = 'small' | 'medium' | 'large' | 'xlarge';
export type ImageSize = 'small' | 'medium' | 'large';
/** Default `AppSettings.imageSize`, also the fallback for an unrecognized persisted value. */
export const DEFAULT_IMAGE_SIZE: ImageSize = 'medium';
/**
 * Default `AppSettings.slideshowTimeout` (seconds per image in the fullscreen image
 * viewer's slideshow), also the fallback for a missing or invalid persisted value.
 */
export const DEFAULT_SLIDESHOW_TIMEOUT = 5;
/** Smallest accepted `AppSettings.slideshowTimeout`, in seconds. */
export const MIN_SLIDESHOW_TIMEOUT = 0.5;
export type SortOrder = 'alphabetical' | 'modified-chron' | 'modified-reverse';

/** Number of grid columns image entries are laid out in, in the folder listing. */
export type ImageCols = 1 | 2 | 3 | 4;
export type ContentWidth = 'narrow' | 'medium' | 'wide' | 'full';
/**
 * Folder tree sidebar visibility and width options. No UI sets 'hidden'; it can
 * only come from the config file.
 *
 * See: (index_tree.md#toolbar-and-width)
 */
export type IndexTreeWidth = 'hidden' | 'narrow' | 'medium' | 'wide';
/**
 * How the query is matched: plain text, `*` wildcards, or a JavaScript expression.
 *
 * See: (USER_GUIDE.md#using-search)
 */
export type SearchMatchType = 'literal' | 'wildcard' | 'advanced';
/**
 * The result order's "Sort By" choice. 'custom' orders by the value of
 * `SearchDefinition.sortExpression`, evaluated per file. 'best-date' orders by
 * each file's best date (`SearchResult.bestTime`): a date in its name, else in
 * its front matter, else its modified time. Only Tools → Timeline uses it so far.
 *
 * See: (USER_GUIDE.md#custom-sort-order)
 * See: (USER_GUIDE.md#best-date)
 */
export type SearchSortBy = 'modified-time' | 'file-name' | 'custom' | 'best-date';
export type SearchSortDirection = 'asc' | 'desc';
/**
 * One file's value under a custom sort expression: a number, a string, null
 * (no value — sorts last in either direction), or an array of those for a
 * multi-level sort, compared element by element.
 *
 * See: (USER_GUIDE.md#custom-sort-order)
 */
export type SortKeyScalar = number | string | null;
export type SortKey = SortKeyScalar | SortKeyScalar[];

/**
 * Canonical type for the file-I/O operations injected into the transactional
 * edit utilities (`splitFile`, `joinFiles`). Grouping these callbacks into one
 * object — instead of passing each as a separate positional parameter — keeps
 * call sites readable and guards against accidentally transposing two of the
 * similarly-typed `(path: string) => Promise<...>` callbacks.
 *
 * The signatures intentionally match the corresponding methods on
 * `ElectronAPI` (below), so the live `api` proxy is structurally assignable to
 * `FileOps` and can be passed directly.
 *
 * Functions that need only a subset use `Pick<FileOps, ...>` to keep their
 * required surface explicit while sharing this one canonical type.
 */
export interface FileOps {
  readFile: (path: string) => Promise<ReadFileResult>;
  writeFile: (path: string, content: string) => Promise<{ ok: boolean; content: string }>;
  createFile: (path: string, content: string) => Promise<{ success: boolean; error?: string }>;
  renameFile: (oldPath: string, newPath: string) => Promise<boolean>;
  pathExists: (path: string) => Promise<boolean>;
  deleteFile: (path: string) => Promise<boolean>;
}

/** A single EXIF group's tags, keyed by tag name. */
export type ExifSection = Record<string, string>;
/** EXIF metadata grouped by section (e.g. 'exif', 'gps'), keyed by group name. */
export type ExifData = Record<string, ExifSection>;

/**
 * Result of writeExif. ExifTool does not throw when it rejects a tag — it
 * reports the rejection as a warning and writes nothing — so `ok` reflects
 * whether ExifTool actually touched the file, and `warnings` carries any tags
 * it declined (a write can be partial: some tags applied, others warned).
 */
export interface ExifWriteResult {
  ok: boolean;
  /** Non-exceptional ExifTool warnings, e.g. "Can't convert IFD0:Orientation (not in PrintConv)". */
  warnings: string[];
}

/** An image's intrinsic pixel dimensions, as displayed (EXIF orientation already applied). */
export interface ImageDimensions {
  width: number;
  height: number;
}

/**
 * A saved search definition (persisted in `AppSettings.searchDefinitions`).
 *
 * See: (USER_GUIDE.md#saving-search-definitions)
 */
export interface SearchDefinition {
  name: string;
  searchText: string;
  /** Whether to match the query against file contents ("File Contents" checkbox). */
  searchContents: boolean;
  /** Whether to match the query against file names ("File Names" checkbox). Alone,
   *  it also matches folder names; see searchFolderWithTotal for the combinations. */
  searchNames: boolean;
  matchType: SearchMatchType;
  sortBy: SearchSortBy;
  /** Ascending (oldest first) or descending (newest first). */
  sortDirection: SearchSortDirection;
  /**
   * The JavaScript expression whose per-file value orders the results; used
   * only when `sortBy` is 'custom'.
   *
   * See: (USER_GUIDE.md#custom-sort-order)
   */
  sortExpression?: string;
  /**
   * The heading of the Search Results view's sort-value column for a custom sort
   * (Sort By 'custom'), e.g. "Due", so the column says what it was sorted by.
   * Empty or missing falls back to "Custom".
   *
   * See: (USER_GUIDE.md#custom-sort-order)
   */
  sortTitle?: string;
  /**
   * Front matter tags the matching files must have, as typed in the Search
   * dialog's Tags field: a comma-delimited list such as `purchased, p1, !done`.
   * Every listed tag must be present and every `!`-prefixed one absent; case and
   * a leading `#` are ignored (see parseTagFilter). ANDed with the rest of the
   * search, in every match type. Applies only when `searchContents` is on.
   *
   * See: (USER_GUIDE.md#using-search)
   */
  tags?: string;
  /**
   * The object types the matching files may have, as typed in the Search
   * dialog's Types field: a comma-delimited list of type names (see
   * parseTypeFilter), ORed, each compared ignoring case and surrounding
   * whitespace with the root `type` property of a Markdown file's front matter
   * (see matchesTypeFilter). When set, only `.md` files are searched. ANDed with
   * the rest of the search; applies only when `searchContents` is on.
   *
   * See: (USER_GUIDE.md#using-search)
   */
  type?: string;
  /**
   * Tag category columns for the Search Results view, as typed in the Search
   * dialog's "Tag Category Columns" field: a comma-delimited list of tag
   * category names from tags.yaml (case-insensitive), e.g. `priority, all`.
   * Each name adds a column showing the result's front matter tags in that
   * category; `ALL` shows its tags that are in no other category. Display only:
   * it never filters or orders the results.
   *
   * See: (USER_GUIDE.md#tag-category-columns)
   */
  tagCategoryCols?: string;
  /**
   * Property columns for the Search Results view, as typed in the Search
   * dialog's "Properties" field: a comma-delimited list of front matter
   * property names (case-sensitive, like YAML keys; dotted paths such as
   * `author.name` reach nested values), e.g. `type, due`. Each name adds a
   * column showing that property's value. A lone `*` instead adds a column for
   * every top-level property found in any result (except `tags`, which the tag
   * category columns cover). Display only: it never filters or orders the results.
   *
   * See: (USER_GUIDE.md#property-columns)
   */
  propertyCols?: string;
  /** Whether to include image EXIF metadata in a content search. */
  searchImageExif?: boolean;
  /**
   * Whether to limit the search to the 500 most recently modified files.
   *
   * See: (USER_GUIDE.md#find-recent-edits)
   */
  mostRecent?: boolean;
  /**
   * Leave folders out of a names-only search (`searchNames` without
   * `searchContents`), which otherwise lists folders as well as files. Not
   * exposed in the Search dialog; set by Tools → Timeline.
   *
   * See: (USER_GUIDE.md#timeline)
   */
  excludeFolders?: boolean;
  /**
   * Built into the app (e.g. Tools → Timeline) rather than one of the
   * user's saved searches. Code that persists search definitions must refuse
   * one with this set, so it can never end up in the config file.
   *
   * See: (USER_GUIDE.md#timeline)
   */
  internal?: boolean;
}

// A bookmark in the Index Tree's Bookmarks menu. See: (USER_GUIDE.md#bookmarks)
export interface Bookmark {
  path: string;
  name: string;
  /**
   * Whether the bookmarked path is a folder, recorded when the bookmark is
   * created. Optional because bookmarks saved before this field existed lack
   * it; readers then resolve it by stat-ing the path (`api.isDirectory`).
   */
  isDirectory?: boolean;
}

/**
 * Application settings, persisted to `config.yaml` under `settings`. This is the
 * single definition — the renderer store's `settings` slice and `types.ts` both
 * use this exact type (types.ts re-exports it), so a field added here cannot be
 * silently dropped by code that rebuilds a settings object against an older,
 * narrower shape.
 *
 * See: (USER_GUIDE.md#settings)
 */
export interface AppSettings {
  // Settings → Appearance: fontSize, foldersOnTop, showToc, contentWidth, indexTreeWidth. See: (USER_GUIDE.md#appearance)
  fontSize: FontSize;
  sortOrder: SortOrder;
  /**
   * Columns for image entries in the folder listing: consecutive images flow
   * side by side, up to this many per row, while every other entry keeps its
   * full-width row. 1 is the plain single-column listing. Applies in Document
   * Mode too, and to the attachments shown under files.
   */
  imageCols: ImageCols;
  foldersOnTop: boolean;
  showToc: boolean;
  /**
   * Newline-separated list of folder/file names to skip (Settings → Files to Ignore):
   * honored by search, Replace in Files, Folder Analysis, the Folder Graph, the
   * calendar scan, link auto-repair, and the HTML folder export — not only search.
   *
   * See: (USER_GUIDE.md#files-to-ignore)
   */
  ignoredPaths: string;
  searchDefinitions: SearchDefinition[];
  contentWidth: ContentWidth;
  bookmarks: Bookmark[];
  /**
   * Folder path where new calendar item files are created.
   *
   * See: (calendar_view.md#calendarview-component)
   * See: (USER_GUIDE.md#calendar-folder)
   */
  calendarItemsFolder: string;
  /**
   * Folder holding the daily journal files (`YYYY-MM-DD--Journal.md`) opened by the tab
   * bar's journal button. Empty = not set.
   *
   * See: (USER_GUIDE.md#journal)
   */
  journalFolder: string;
  /**
   * Folder tree sidebar visibility and width.
   *
   * See: (index_tree.md#toolbar-and-width)
   */
  indexTreeWidth: IndexTreeWidth;
  /**
   * Whether to show front matter (Properties) in the editor.
   *
   * See: (USER_GUIDE.md#objects-and-custom-types)
   */
  showPropsInEditor: boolean;
  /**
   * When true, starting an edit in the folder listing opens the editor maximized:
   * it enters single-file mode (`browseFileMode: 'expanded-edit'`), so BrowseFile
   * hosts the editor with the whole pane.
   *
   * See: (single_file_browsing.md#entering-single-file-mode-expanded-editing)
   * See: (USER_GUIDE.md#expand-editor)
   */
  expandedEditor: boolean;
  /**
   * Display size of expanded inline images. See IMAGE_SIZE_CLASSES in ImageEntry
   * for the pixel heights.
   */
  imageSize: ImageSize;
  /**
   * Master switch for the cursor-driven synonym strip below the editor, toggled
   * from the editor's right-click menu and off by default. When false the strip
   * is not rendered at all (the editor keeps that height), and nothing upstream
   * of it runs either: the editor's idle plugin never arms its timer, so no work
   * happens while the user types.
   *
   * See: (thesaurus_view.md#the-onoff-switch-enablethesaurus)
   * See: (USER_GUIDE.md#thesaurus)
   */
  enableThesaurus: boolean;
  /**
   * Whether CodeMirror soft-wraps long lines (`EditorView.lineWrapping`). Toggled
   * from the editor's right-click menu ("Word Wrap") and on by default. Applies
   * to every editor instance, live, via a compartment reconfigure.
   */
  wordWrap: boolean;
  /**
   * Whether the editor's "Create & Paste File" saves into an `attachments` subfolder of the
   * edited file's folder rather than beside it — the last state of the name dialog's
   * "Save in Attachments Folder" checkbox, remembered for next time. Off by default.
   *
   * See: (USER_GUIDE.md#inserting-links-to-other-files)
   */
  pasteToAttachmentsFolder: boolean;
  /**
   * Whether the Search Results table shows its Content column: the first line of
   * text of each `.md`/`.txt` result (see contentPreviewLine). Toggled by the
   * Content checkbox in the results header; off by default.
   *
   * See: (USER_GUIDE.md#search-results)
   */
  showSearchContent: boolean;
  /**
   * Whether the Search Results table's Modified and Created columns show the
   * time as well as the date (`YYYY-MM-DD hh:mm AM/PM`); when off they show
   * just `YYYY-MM-DD`. Toggled by the Show File Times checkbox in the results
   * header; off by default.
   *
   * See: (USER_GUIDE.md#search-results)
   */
  showFileTimesInSearch: boolean;
  /**
   * Seconds each image is shown before the fullscreen image viewer's slideshow
   * (toggled with the S key) advances to the next one. At least
   * MIN_SLIDESHOW_TIMEOUT; set in Settings → Appearance.
   *
   * See: (USER_GUIDE.md#slideshow)
   */
  slideshowTimeout: number;
}

/** Command-line switch main passes to the renderer (via `additionalArguments`) when unpackaged; see ElectronAPI.testHooksEnabled. */
export const TEST_HOOKS_ARG = '--mkb-test-hooks';

/**
 * Supported AI API types. The provider picks which LangChain client is built
 * (each speaks a different wire protocol) and which API-key environment variable
 * it reads. A local server (llama.cpp, LM Studio) is just `OPENAI` with a
 * localhost Base URL. Single source of truth for both the {@link AIProvider}
 * union type and the AI Models tab's Provider dropdown.
 *
 * See: (USER_GUIDE.md#configuring-ai-models)
 */
export const AI_PROVIDERS = ['ANTHROPIC', 'OPENAI', 'GOOGLE'] as const;
export type AIProvider = typeof AI_PROVIDERS[number];

/** Display labels for the Provider dropdown. */
export const AI_PROVIDER_LABELS: Record<AIProvider, string> = {
  ANTHROPIC: 'Anthropic',
  OPENAI: 'OpenAI / OpenAI-compatible',
  GOOGLE: 'Google',
};

/** Each provider's standard endpoint, used when a model's Base URL is blank (shown as the field's placeholder). */
export const AI_PROVIDER_DEFAULT_URLS: Record<AIProvider, string> = {
  ANTHROPIC: 'https://api.anthropic.com',
  OPENAI: 'https://api.openai.com/v1',
  GOOGLE: 'https://generativelanguage.googleapis.com',
};

/** Example model IDs, shown as the Model ID field's placeholder. */
export const AI_PROVIDER_MODEL_EXAMPLES: Record<AIProvider, string> = {
  ANTHROPIC: 'e.g. claude-haiku-4-5',
  OPENAI: 'e.g. gpt-4.1-mini (or a local model name)',
  GOOGLE: 'e.g. gemini-2.5-flash',
};

/**
 * One user-defined AI model (AI Models tab). There are no built-in models: a
 * fresh install has none, and AI requests fail until the user adds one.
 *
 * See: (USER_GUIDE.md#configuring-ai-models)
 */
export interface AIModelConfig {
  /** User-chosen display name; unique (case-insensitive). The active model is referenced by this name. */
  name: string;
  provider: AIProvider;
  /** The provider's model identifier sent with each request. */
  model: string;
  /** Endpoint override (e.g. `http://localhost:8080/v1` for a local server). Absent = the provider's standard endpoint. */
  baseUrl?: string;
  /** USD per 1M input tokens */
  inputPer1M: number;
  /** USD per 1M output tokens */
  outputPer1M: number;
  /** Whether the model supports image/vision input. */
  vision: boolean;
}

// A named AI Persona (defined on the AI Personas tab). See: (USER_GUIDE.md#configuring-personas)
export interface AIRewritePromptDef {
  name: string;
  prompt: string;
}

/**
 * The fundamental kind of value a property holds. Every property value is stored
 * as a string; the type only selects how it is presented and interacted with
 * (e.g. a clickable link for `url`, a mailto for `email`).
 *
 * See: (USER_GUIDE.md#property-types)
 */
export const PROPERTY_TYPES = ['text', 'address', 'email', 'url', 'phone', 'date'] as const;
export type PropertyType = typeof PROPERTY_TYPES[number];
export const DEFAULT_PROPERTY_TYPE: PropertyType = 'text';

/**
 * One property of a user-defined object type. Keyed by property name in
 * `TypeDefinition.properties`; its attributes sit beneath the name so more
 * (e.g. a future domain/range) can be added. Unknown keys are preserved.
 *
 * See: (USER_GUIDE.md#adding-and-arranging-properties)
 */
export interface PropertyDefinition {
  description: string;
  type: PropertyType;
  [extra: string]: unknown;
}

/**
 * A user-defined object type, keyed by type name in `AppConfig.types`. Unknown keys are preserved.
 *
 * See: (USER_GUIDE.md#defining-your-own-types-types-editor)
 */
export interface TypeDefinition {
  description?: string;
  /** Property definitions in display order (YAML key order). */
  properties: Record<string, PropertyDefinition>;
  [extra: string]: unknown;
}

/** All user-defined object types, keyed by type name. */
export type TypeDefinitions = Record<string, TypeDefinition>;

export interface AppConfig {
  browseFolder: string;
  curSubFolder?: string;
  settings?: AppSettings;
  lastExportFolder?: string;
  // "Enable AI": gates every AI Chat button and menu item. See: (ai_chat.md#overview)
  // See: (USER_GUIDE.md#enable-ai-features)
  aiEnabled?: boolean;
  // The user's model definitions (AI Models tab) and the active one's name. See: (USER_GUIDE.md#ai-model)
  aiModels?: AIModelConfig[];
  aiModel?: string;
  // Routes Ask AI through the deep agent instead of a plain LLM call. See: (ai_chat.md#what-gets-sent-to-the-model)
  // See: (USER_GUIDE.md#agentic-mode)
  agenticMode?: boolean;
  // Newline-separated folders the agent's file tools may touch. See: (USER_GUIDE.md#allowed-folders)
  agenticAllowedFolders?: string;
  /**
   * Whether AI Chat saves the model's reasoning as a THINK file. Absent means
   * true. Set by the checkbox in StreamingDialog.
   *
   * See: (ai_chat.md#saving-the-reasoning)
   * See: (USER_GUIDE.md#saving-the-chain-of-thought)
   */
  saveChainOfThought?: boolean;
  /**
   * The name of the currently selected rewrite prompt. This is also the persona
   * AI Chat uses.
   *
   * See: (USER_GUIDE.md#selecting-the-active-persona)
   */
  aiRewritePrompt?: string;
  /**
   * Named rewrite prompts available to the user.
   *
   * See: (USER_GUIDE.md#ai-personas)
   */
  aiRewritePrompts?: AIRewritePromptDef[];
  /**
   * Whether to include the full document as context when rewriting.
   *
   * See: (USER_GUIDE.md#full-document-context)
   */
  fullDocContext?: boolean;
  /**
   * Whether the Tags picker panel is expanded. Defaults to false (collapsed).
   *
   * See: (USER_GUIDE.md#tag-picker)
   */
  tagsPanelVisible?: boolean;
  /**
   * Whether the AI Rewrite button is shown in entry editors.
   *
   * See: (USER_GUIDE.md#enabling-ai-rewrite)
   */
  aiRewriteMode?: boolean;
  /**
   * Last selected calendar view type (month/week/work_week/day/agenda).
   *
   * See: (calendar_view.md#global-state)
   * See: (USER_GUIDE.md#navigating-the-calendar)
   */
  calendarViewType?: 'month' | 'week' | 'work_week' | 'day' | 'agenda';
  /**
   * Folders opened with the File menu's "Open Folder" item, most recent first, max 10.
   *
   * See: (USER_GUIDE.md#recent-folders)
   */
  recentFolders?: string[];
  /**
   * User-defined object types, managed in the Types Editor tab.
   *
   * See: (USER_GUIDE.md#objects-and-custom-types)
   */
  types?: TypeDefinitions;
}

export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  isMarkdown: boolean;
  /** Last modified timestamp in milliseconds since epoch */
  modifiedTime: number;
  /** Created timestamp in milliseconds since epoch */
  createdTime: number;
  /** File size in bytes (from the same stat as modifiedTime); undefined when stat failed */
  size?: number;
  content?: string;
  /**
   * Position from .INDEX.yaml; undefined means not listed (appears after indexed entries)
   *
   * See: (document_mode.md#the-indexyaml-file)
   * See: (USER_GUIDE.md#document-mode)
   */
  indexOrder?: number;
  /**
   * Contents of an associated .attach folder, pre-loaded by readDirectory
   *
   * See: (file_attachments.md#fileentry-interface-srcsharedsharedts)
   * See: (USER_GUIDE.md#file-attachments)
   */
  attachments?: FileEntry[];
  /**
   * True when a sibling .attach folder exists for this file
   *
   * See: (file_attachments.md#fileentry-interface-srcsharedsharedts)
   */
  hasAttachFolder?: boolean;
  /**
   * True when the entry itself is a symbolic link (to a file or a folder). The other
   * fields describe the link's target: `isDirectory`, times and size come from a
   * stat that follows the link, except for a broken link (see `isBrokenLink`).
   *
   * See: (USER_GUIDE.md#symbolic-links)
   */
  isSymlink?: boolean;
  /**
   * For a symbolic link, the absolute path it points to, shown in the row's
   * "Link to: …" flyover. Absent for anything that isn't a link.
   *
   * See: (USER_GUIDE.md#symbolic-links)
   */
  linkTarget?: string;
  /**
   * A symbolic link whose target can't be reached (`isSymlink` is also set, and
   * `linkTarget` names the missing target). Always listed as a non-Markdown file,
   * with the link's own times; the UI offers only Delete for it.
   *
   * See: (USER_GUIDE.md#broken-links)
   */
  isBrokenLink?: boolean;
}

/**
 * Result of `readFile` (the `read-file` IPC handler): a discriminated union so
 * callers can distinguish a file that could not be read (`ok: false`) from one
 * that was read successfully but happens to be empty (`ok: true, content: ''`).
 *
 * The handler previously swallowed read errors and returned `''`, collapsing
 * those two cases. That silently corrupted destructive callers like `joinFiles`:
 * an unreadable source looked identical to an empty one, so its content was
 * dropped from the join and the source then deleted. Not to be confused with
 * `FileReadResult` below, which additionally carries mtime/size from
 * `readFileWithMtime`.
 */
export type ReadFileResult =
  | { ok: true; content: string }
  | { ok: false; error: string };

/**
 * Result of readFileWithMtime: file content plus the mtime/size captured from
 * the same open file handle, so cache stamps always describe the content that
 * was actually read (never a wall-clock guess or a stale store value).
 */
export interface FileReadResult {
  content: string;
  /** mtimeMs of the file at the moment the content was read */
  mtime: number;
  /** Size in bytes of the file at the moment the content was read */
  size: number;
}

/**
 * Result of ensureFrontMatterId: the file's front-matter id (null when it has none and
 * one couldn't be added), plus — only when the id was just added — the write result,
 * so the renderer can stamp its content cache exactly as after a normal save.
 */
export interface FrontMatterIdResult {
  id: string | null;
  written?: FileWriteResult;
}

/** Result of writeFile: the content actually written plus its on-disk mtime/size. */
export interface FileWriteResult {
  ok: boolean;
  /** The content actually written (after TOC/front-matter processing) */
  content: string;
  /** mtimeMs of the file after the write; 0 when ok is false */
  mtime: number;
  /** Size in bytes of the file after the write; undefined when the post-write stat failed */
  size?: number;
  /**
   * birthtimeMs of the file after the write; undefined when the post-write stat
   * failed. The atomic save (temp file + rename) gives the file a NEW inode, so
   * its birthtime changes on every save. Callers must adopt this into the
   * item's createdTime, or the next directory refresh sees a birthtime the
   * store doesn't know, concludes the file was replaced behind our back
   * (isReplacedFile), and wipes the item's cached content and volatile flags.
   */
  createdTime?: number;
  /** Why the write failed; set only when ok is false */
  error?: string;
}

export interface SearchResult {
  path: string;
  relativePath: string;
  matchCount: number;
  modifiedTime?: number;
  createdTime?: number;
  /** The file's best date (ms): a date in its name, else in its front matter,
   * else its modified time; set only by a `best-date` sort (see bestDateUtil.ts).
   *
   * See: (USER_GUIDE.md#best-date)
   */
  bestTime?: number;
  /** Set (in 'content' mode only) when the file matched on its NAME, so its
   * contents were never read — matchCount counts occurrences within the file name
   * rather than the body.
   */
  nameMatch?: boolean;
  /** Set when the result is a folder (only a names-only search returns folders). */
  isDirectory?: boolean;
  /** The file's value under a custom sort expression (custom sort only). */
  sortKey?: SortKey;
  /** `sortKey` formatted for the results' sort-value column, dates from `ts()` shown as dates (custom sort only).
   *
   * See: (USER_GUIDE.md#custom-sort-order)
   */
  sortLabel?: string;
  /** The file's front matter tags (`[]` when it has none or isn't a text file);
   * set only when the search has tag category columns (`tagCategoryCols`).
   *
   * See: (USER_GUIDE.md#tag-category-columns)
   */
  tags?: string[];
  /** The file's parsed front matter (`{}` when it has none or isn't a text
   * file); set only when the search has property columns (`propertyCols`).
   *
   * See: (USER_GUIDE.md#property-columns)
   */
  frontMatter?: Record<string, unknown>;
}

/** What a folder search returns over IPC: the results (capped, and ordered by
 * the requested sort) plus how many matched before the cap was applied.
 *
 * See: (USER_GUIDE.md#search-results)
 */
export interface SearchOutcome {
  results: SearchResult[];
  /** Total matches found; larger than `results.length` when the cap truncated. */
  totalMatches: number;
  /** True when this search was cancelled because a newer one started; the
   * results are then empty and must not be shown. */
  cancelled?: boolean;
}

// One file's outcome in Replace in Files. See: (USER_GUIDE.md#results-summary)
export interface ReplaceResult {
  path: string;
  relativePath: string;
  replacementCount: number;
  success: boolean;
  error?: string;
}

// Outcome of Tools → Export to File. See: (USER_GUIDE.md#exporting)
export interface ExportResult {
  success: boolean;
  outputPath?: string;
  error?: string;
}

/**
 * Options chosen in the "Export to Folder (HTML)" dialog.
 *
 * See: (USER_GUIDE.md#export-to-folder-html)
 */
export interface HtmlExportOptions {
  /** Generate an `_index.html` navigation page in every exported folder. */
  indexPages: boolean;
  /**
   * The user confirmed replacing an existing output folder: its contents are deleted
   * (recursively) before the export. Without it, an existing output folder is an error.
   */
  overwrite: boolean;
}

/**
 * "Export to Folder (HTML)" only writes below a folder named this (`…/exports/<output>`):
 * an opinionated guard so that an overwrite, which empties the output folder, can only
 * ever hit a folder deliberately set aside for exports.
 *
 * See: (USER_GUIDE.md#export-to-folder-html)
 */
export const EXPORTS_FOLDER_NAME = 'exports';

/** Why an HTML export output folder breaks the `exports` rule, for the dialog and the export itself. */
export const EXPORTS_FOLDER_ERROR =
  `The output folder must be inside a folder named "${EXPORTS_FOLDER_NAME}" (for example …/${EXPORTS_FOLDER_NAME}/my-notes).`;

/**
 * True when one of `p`'s parent folders is named `exports` (exact name, either path
 * separator). The output folder itself doesn't count: `…/exports` alone fails, since
 * overwriting it would empty every export kept there.
 */
export function isUnderExportsFolder(p: string): boolean {
  return p.split(/[\\/]+/).filter(Boolean).slice(0, -1).includes(EXPORTS_FOLDER_NAME);
}

/** Whether a folder can be an "Export to Folder (HTML)" output, checked before any overwrite warning. */
export interface HtmlExportTargetCheck {
  /** Why this folder can never be the output (e.g. it is or contains the source); null when it can. */
  error: string | null;
  /** The folder already exists, so exporting to it means replacing its contents. */
  exists: boolean;
}

/** Outcome of an "Export to Folder (HTML)" run. */
export interface HtmlExportResult {
  success: boolean;
  /** The created output folder. */
  outputPath?: string;
  /** The root `_index.html`, when index pages were generated. */
  entryPage?: string;
  /** Markdown files converted to HTML pages. */
  pageCount: number;
  /** Other files copied as is. */
  fileCount: number;
  /** Per-file problems that didn't stop the export. */
  warnings: string[];
  error?: string;
}

// Folder Analysis output: content hashtag and properties tag counts, and the number of files scanned. See: (USER_GUIDE.md#analysis-results)
export interface FolderAnalysisResult {
  /** `#foo` hashtags in body text (with the `#`), counted per occurrence. */
  hashtags: Array<{ tag: string; count: number }>;
  /** Names in front matter `tags` lists (no `#`), counted per file. */
  propertyTags: Array<{ tag: string; count: number }>;
  totalFiles: number;
}

// IPC wire form of a calendar event (epoch-ms times survive structured cloning).
// See: (calendar_view.md#file-scanning--srcmaincalendarloaderts)
// See: (USER_GUIDE.md#creating-calendar-entries)
export interface CalendarEventResult {
  id: string;
  title: string;
  /** Milliseconds since epoch */
  start: number;
  /** Milliseconds since epoch */
  end: number;
  filePath: string;
  /** First 5 lines (up to 400 chars) of body content after front matter */
  snippet: string;
}

// Result of the 'scan-folder-tree' IPC call (mirrors FolderGraphResult in src/main/folderGraph.ts).
// See: (folder_graph.md#ipc-surface)
// See: (USER_GUIDE.md#scan-limits)
export interface FolderGraphScanResult {
  folderPath: string;
  nodes: Array<{ id: string; name: string; isDirectory: boolean; depth: number }>;
  links: Array<{ source: string; target: string }>;
  truncated: boolean;
  /** True if the full scan exceeded the node cap and we fell back to folders-only. */
  foldersOnly: boolean;
}

/** Cumulative usage for one model. `cost` is accumulated at request time from the model's own prices. */
export interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
  requests: number;
  /** Estimated USD cost. */
  cost: number;
}

// Totals and per-model breakdown shown in AI Usage Statistics. See: (USER_GUIDE.md#ai-usage-statistics)
export interface AIUsageWithCosts {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalRequests: number;
  /** Estimated USD cost across all models. */
  totalCost: number;
  /** Keyed by model name at the time of the request. */
  byModel: Record<string, ModelUsage>;
}

/**
 * Result of a thesaurus lookup for the editor's synonym pane.
 *
 * The thesaurus is keyed by root words, so a lookup for an inflected word ("walked") is
 * answered from its root ("walk"). `lemma` reports which entry the synonyms actually came
 * from — the word as typed when it had its own entry, the root when it did not, and null
 * when nothing was found at all.
 *
 * See: (thesaurus_view.md#the-ipc-surface)
 * See: (USER_GUIDE.md#thesaurus)
 */
export interface ThesaurusLookup {
  lemma: string | null;
  /**
   * Synonyms for `lemma`. Empty when `lemma` is null.
   *
   * Ordered plain single words first, compound terms (anything with a space or a hyphen)
   * after, alphabetical within each group. There is no relevance ranking to order them by —
   * Moby publishes none — so this puts the drop-in-ready single words where the user is
   * looking. See `singleWordsFirst`.
   *
   * See: (thesaurus_view.md#ordering-single-words-first)
   */
  synonyms: string[];
}

/**
 * Why a chat prompt file is being started: `new` begins a conversation (and
 * refuses when the folder already holds one), `continue` adds to the folder's
 * conversation (or returns its unanswered prompt).
 *
 * See: (ai_chat.md#starting-a-conversation)
 * See: (ai_chat.md#continuing-a-conversation)
 */
export type ChatTurnMode = 'new' | 'continue';

export interface ElectronAPI {
  /** Platform path separator: '\\' on Windows, '/' elsewhere. */
  pathSep: string;
  /**
   * True where the app offers Copy Symlink / Paste Symlink: Linux and macOS, not
   * Windows (where file symlinks need Developer Mode or admin rights).
   *
   * See: (USER_GUIDE.md#creating-symbolic-links)
   */
  canCreateSymlinks: boolean;
  /**
   * True when the app runs unpackaged (`npm start`, and the Playwright e2e tests, which launch
   * `.vite/build/main.cjs` directly). Gates test-only hooks such as `window.__testStore` so they
   * never ship in the packaged app.
   */
  testHooksEnabled: boolean;
  quit: () => Promise<void>;
  loadDictionary: () => Promise<{ affData: string; dicData: string }>;
  // Synonyms for the editor's thesaurus strip. See: (thesaurus_view.md#the-ipc-surface)
  // See: (USER_GUIDE.md#thesaurus)
  lookupThesaurus: (word: string) => Promise<ThesaurusLookup>;
  /** Title of the HTML page at an http(s) URL (read from at most its first 256 KB), or '' when there is none. Never rejects. */
  fetchUrlTitle: (url: string) => Promise<string>;
  getConfig: () => Promise<AppConfig>;
  /** The user's home folder on any OS (Electron's `app.getPath('home')`). */
  getHomeDir: () => Promise<string>;
  updateConfig: (updates: Partial<AppConfig>) => Promise<void>;
  selectFolder: () => Promise<string | null>;
  /**
   * The bundled Help documents folder (a copy of the repo's `docs/user_guide/`), or null if missing.
   *
   * See: (USER_GUIDE.md)
   */
  getHelpDocsPath: () => Promise<string | null>;
  /** Absolute path of the command-line file to open at startup, or null. */
  getStartupFile: () => Promise<string | null>;
  /** Shows the OS single-file picker; resolves to the chosen path, or null if cancelled. */
  selectFile: (title: string) => Promise<string | null>;  readDirectory: (dirPath: string) => Promise<FileEntry[]>;
  readFile: (filePath: string) => Promise<ReadFileResult>;
  readFileWithMtime: (filePath: string) => Promise<FileReadResult>;
  // EXIF dialog: read and write image metadata. See: (USER_GUIDE.md#image-viewer-and-exif-metadata)
  readExif: (filePath: string) => Promise<ExifData>;
  writeExif: (filePath: string, data: ExifData) => Promise<ExifWriteResult>;
  getImageDimensions: (filePath: string) => Promise<ImageDimensions | null>;
  pathExists: (checkPath: string) => Promise<boolean>;
  /** True when the path exists and is a directory; false otherwise (including when missing). */
  isDirectory: (checkPath: string) => Promise<boolean>;
  /**
   * The given paths that are themselves symbolic links, in input order; paths that
   * are missing or unreadable are left out.
   *
   * See: (USER_GUIDE.md#symbolic-links)
   */
  findSymlinks: (paths: string[]) => Promise<string[]>;
  /**
   * Creates, in `destFolder`, a symbolic link to `targetPath` (stored as an absolute
   * path) with the target's name. Refuses a target that is itself a link, the
   * target's own folder, a folder pasted into itself or beneath itself, and a name
   * already taken, each with an `error` for the user.
   *
   * See: (USER_GUIDE.md#creating-symbolic-links)
   */
  createSymlink: (targetPath: string, destFolder: string) => Promise<{ success: boolean; error?: string }>;
  /**
   * Finds the .md file whose front-matter `id` is `id`: first among the direct children
   * of `likelyDir`, then anywhere under `rootDir` (honoring ignored paths). The first
   * match wins; resolves to null when none is found.
   *
   * See: (USER_GUIDE.md#inserting-links-to-other-files)
   */
  findMarkdownById: (id: string, likelyDir: string, rootDir: string) => Promise<string | null>;
  /**
   * Finds the file whose name carries `id` before the extension `ext` (`report--3D6B20DDF.pdf`;
   * `ext` with its dot, or '' for none, compared ignoring case): first among the direct
   * children of `likelyDir`, then anywhere under `rootDir` (honoring ignored paths). Only
   * names are compared. The first match wins; resolves to null when none is found.
   *
   * See: (USER_GUIDE.md#inserting-links-to-other-files)
   */
  findFileByIdSuffix: (id: string, ext: string, likelyDir: string, rootDir: string) => Promise<string | null>;
  writeFile: (filePath: string, content: string) => Promise<FileWriteResult>;
  /**
   * Returns the front-matter id of a .md file, first adding a fresh one when it has
   * none (in any folder, not only Document Mode ones). Used by the editor's "Paste
   * Link" (after the user consents) so a link to a Markdown file carries an id for
   * auto-repair.
   *
   * See: (document_mode.md#stable-identity-via-front-matter-ids)
   * See: (USER_GUIDE.md#inserting-links-to-other-files)
   */
  ensureFrontMatterId: (filePath: string) => Promise<FrontMatterIdResult>;
  getFileSize: (filePath: string) => Promise<number>;
  getFileMtime: (filePath: string) => Promise<number>;
  writeFileBinary: (filePath: string, base64Data: string) => Promise<boolean>;
  createFile: (filePath: string, content: string) => Promise<{ success: boolean; error?: string }>;
  /**
   * Copies a file, refusing to overwrite an existing entry at `destPath`. Used by the
   * editor's "Create & Paste File". See: (USER_GUIDE.md#inserting-links-to-other-files)
   */
  copyFileExclusive: (srcPath: string, destPath: string) => Promise<{ success: boolean; error?: string }>;
  /**
   * The paths of the regular files copied to the clipboard in the OS file manager (empty
   * when there are none), for "Create & Paste File". Never rejects.
   * See: (USER_GUIDE.md#inserting-links-to-other-files)
   */
  readClipboardFilePaths: () => Promise<string[]>;
  // Also renames the file's sibling `.attach` folder, if any. See: (file_attachments.md#rename-synchronization-srcmainfileutilts)
  // See: (USER_GUIDE.md#renaming-1)
  renameFile: (oldPath: string, newPath: string) => Promise<boolean>;
  // Moves the file or folder to the OS trash. See: (USER_GUIDE.md#delete)
  deleteFile: (filePath: string) => Promise<boolean>;
  openExternal: (filePath: string) => Promise<boolean>;
  openExternalUrl: (url: string) => Promise<boolean>;
  createFolder: (folderPath: string) => Promise<{ success: boolean; error?: string }>;
  /** True when the folder holds nothing on disk beyond its own .INDEX.yaml — unfiltered, so any other hidden file counts. False if it can't be read. */
  isFolderEmpty: (folderPath: string) => Promise<boolean>;
  /** Permanently removes a folder only if it is empty on disk (deleting a lone .INDEX.yaml first); fails (never recurses) otherwise. */
  deleteEmptyFolder: (folderPath: string) => Promise<{ success: boolean; error?: string }>;
  // Runs a folder search (Search dialog, saved searches, hashtag clicks). See: (USER_GUIDE.md#using-search)
  searchFolder: (folderPath: string, definition: SearchDefinition) => Promise<SearchOutcome>;
  /**
   * V8's syntax-error message for an Advanced search query, or null if it parses. Only parses — never runs it.
   *
   * See: (USER_GUIDE.md#advanced-search-predicates)
   */
  checkAdvancedQuerySyntax: (query: string) => Promise<string | null>;
  // Edit → Replace in Files. See: (USER_GUIDE.md#replace-in-files-1)
  searchAndReplace: (folderPath: string, searchText: string, replaceText: string) => Promise<ReplaceResult[]>;
  // Tools → Folder Analysis. See: (USER_GUIDE.md#folder-analysis)
  analyzeFolderHashtags: (folderPath: string) => Promise<FolderAnalysisResult>;
  // Calendar: folder crawl (starts the watcher) and search-results list. See: (calendar_view.md#ipc-surface)
  // See: (USER_GUIDE.md#opening-the-calendar)
  loadCalendarEvents: (folderPath: string) => Promise<CalendarEventResult[]>;
  /**
   * Calendar events for an explicit file list (search results). Stops the folder watcher.
   *
   * See: (USER_GUIDE.md#search-results)
   */
  loadCalendarEventsForFiles: (filePaths: string[]) => Promise<CalendarEventResult[]>;
  /**
   * The Search Results Content column's text for each `.md`/`.txt` file among
   * `filePaths` (see contentPreviewLine), keyed by path. Files of other types,
   * files with no text, and unreadable files have no entry.
   *
   * See: (USER_GUIDE.md#search-results)
   */
  readContentPreviews: (filePaths: string[]) => Promise<Record<string, string>>;
  /**
   * Scans `folderPath` for the folder graph; `markdownOnly` limits files to `.md` and prunes folders without any.
   *
   * See: (folder_graph.md#ipc-surface)
   * See: (USER_GUIDE.md#launching-the-graph)
   */
  scanFolderTree: (folderPath: string, markdownOnly?: boolean) => Promise<FolderGraphScanResult>;
  /**
   * Reads the graph's Markdown files and returns their links to other graph nodes (source -> target).
   *
   * See: (folder_graph.md#file-to-file-links-overlay)
   * See: (USER_GUIDE.md#reading-the-graph)
   */
  scanFolderGraphLinks: (folderPath: string, nodeIds: string[]) => Promise<Array<{ source: string; target: string }>>;
  // Hashtag library (tags.yaml) for the tag picker and Tags Editor. See: (USER_GUIDE.md#managing-your-hashtag-library-tags-editor)
  loadTags: () => Promise<TagCategory[]>;
  saveTags: (yamlContent: string) => Promise<void>;
  setWindowTitle: (title: string) => Promise<void>;
  // Tools → Export to File (PDF or Markdown). See: (USER_GUIDE.md#exporting)
  selectExportFolder: () => Promise<string | null>;
  exportFolderContents: (sourceFolder: string, outputFolder: string, outputFileName: string, includeSubfolders: boolean, includeFilenames: boolean, includeDividers: boolean) => Promise<ExportResult>;
  exportToPdf: (markdownPath: string, pdfPath: string, sourceFolder?: string) => Promise<{ success: boolean; error?: string }>;
  // Tools → Export to Folder (HTML). See: (USER_GUIDE.md#export-to-folder-html)
  exportFolderToHtml: (sourceFolder: string, outputFolder: string, options: HtmlExportOptions) => Promise<HtmlExportResult>;
  /** Checks an HTML export output folder against the source, before the user is asked to overwrite it. */
  checkHtmlExportTarget: (sourceFolder: string, outputFolder: string) => Promise<HtmlExportTargetCheck>;
  // Runs a .sh file (the tree's Run menu item). See: (USER_GUIDE.md#running-shell-scripts)
  runShellScript: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  // AI Chat: Ask AI, and starting the next prompt. See: (ai_chat.md#code-map)
  // See: (USER_GUIDE.md#ai-chat)
  // `thinking` is the model's reasoning, which is not on disk yet: pass it to saveThinking to keep it.
  askAi: (prompt: string, humanFilePath: string) => Promise<{ outputPath: string; thinking?: string; usage?: { input_tokens: number; output_tokens: number; total_tokens: number } } | { error: string }>;
  /** Saves an answer's reasoning as the conversation's next THINK file. Rejects on failure. See: (ai_chat.md#saving-the-reasoning) */
  saveThinking: (aiFilePath: string, thinking: string) => Promise<void>;
  startChatTurn: (folderPath: string, mode: ChatTurnMode) => Promise<{ filePath: string } | { error: string }>;
  // AI Usage Statistics in AI Settings. See: (USER_GUIDE.md#ai-usage-statistics)
  getAiUsage: () => Promise<AIUsageWithCosts>;
  resetAiUsage: () => Promise<void>;
  /** Opens the AI log folder in the OS file manager, creating it first if needed. See: (USER_GUIDE.md#ai-logs) */
  openAiLogsFolder: () => Promise<void>;
  queueScriptedAnswer: (answer: string) => Promise<void>;
  // AI Rewrite of the whole file. See: (USER_GUIDE.md#how-to-use-rewrite)
  rewriteContent: (content: string, filePath: string, hasIndexFile: boolean) => Promise<{ rewrittenContent: string; usage?: { input_tokens: number; output_tokens: number; total_tokens: number } } | { error: string }>;
  // AI Rewrite Selection. See: (USER_GUIDE.md#rewriting-a-selection)
  rewriteContentSelection: (content: string, selectionFrom: number, selectionTo: number, filePath: string, hasIndexFile: boolean) => Promise<{ rewrittenContent: string; usage?: { input_tokens: number; output_tokens: number; total_tokens: number } } | { error: string }>;

  // AI streaming events (drive the streaming dialog). See: (ai_chat.md#asking-the-ai)
  onAiStreamStart: (callback: () => void) => () => void;
  onAiStreamChunk: (callback: (text: string) => void) => () => void;
  onAiStreamThinking: (callback: (text: string) => void) => () => void;
  onAiStreamTool: (callback: (toolName: string, summary: string) => void) => () => void;
  onAiStreamDone: (callback: () => void) => () => void;
  cancelAiStream: () => void;

  // Calendar file-change and delete events
  // See: (calendar_view.md#ipc-surface)
  // See: (USER_GUIDE.md#opening-the-calendar)
  onCalendarFileChanged: (callback: (results: CalendarEventResult[], filePath: string) => void) => () => void;
  onCalendarFileDeleted: (callback: (deletedPath: string, isFolder: boolean) => void) => () => void;
  onCalendarWatcherError: (callback: (message: string) => void) => () => void;

  // Document Mode (.INDEX.yaml) operations. See: (document_mode.md#code-locations)
  // See: (USER_GUIDE.md#document-mode)
  insertIntoIndexYaml: (dirPath: string, newNames: string | string[], insertAfterName: string | null) => Promise<{ success: boolean; error?: string }>;
  moveInIndexYaml: (dirPath: string, name: string, direction: 'up' | 'down') => Promise<{ success: boolean; error?: string }>;
  moveToEdgeInIndexYaml: (dirPath: string, name: string, edge: 'top' | 'bottom') => Promise<{ success: boolean; error?: string }>;
  reconcileIndexedFiles: (dirPath: string, createIfMissing?: boolean) => Promise<{ success: boolean; error?: string }>;
  readIndexYaml: (dirPath: string) => Promise<{ version?: number; files?: { name: string; id?: string }[]; options?: Record<string, unknown> } | null>;
}
