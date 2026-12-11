import { create } from 'zustand';
import type { AppState, AppSettings, AiConfigState } from '../shared/types';
import { DEFAULT_IMAGE_SIZE } from '../shared/shared';
import { createAiConfigSlice } from './aiConfig';
import type { AiConfigSlice } from './aiConfig';
import { createSearchSlice } from './search';
import type { SearchSlice } from './search';
import { createCalendarSlice } from './calendar';
import type { CalendarSlice } from './calendar';
import { createIndexTreeSlice } from './indexTree';
import type { IndexTreeSlice } from './indexTree';
import { createSettingsSlice } from './settings';
import type { SettingsSlice } from './settings';
import { createViewSlice } from './view';
import type { ViewSlice } from './view';
import { createItemsSlice } from './items';
import type { ItemsSlice } from './items';
import { createThesaurusSlice } from './thesaurus';
import type { ThesaurusSlice } from './thesaurus';
import { createHistorySlice } from './history';
import type { HistorySlice } from './history';
import { createObjectTypesSlice } from './objectTypes';
import type { ObjectTypesSlice } from './objectTypes';

/**
 * Full store state: the plain `AppState` fields plus the actions contributed
 * by each slice.
 */
export type StoreState = AppState & AiConfigSlice & SearchSlice & CalendarSlice &
  IndexTreeSlice & SettingsSlice & ViewSlice & ItemsSlice & ThesaurusSlice & HistorySlice & ObjectTypesSlice;

/**
 * The `set` signature handed to slice creators: a shallow-merging partial
 * patch (Zustand's default). Slices only patch state fields, never actions.
 */
export type StoreSet = (patch: Partial<StoreState>) => void;

/**
 * The `get` signature handed to slice creators that read current state.
 */
export type StoreGet = () => StoreState;

/**
 * Default settings
 *
 * See: (USER_GUIDE.md#settings)
 */
export const defaultSettings: AppSettings = {
  fontSize: 'medium',
  sortOrder: 'alphabetical',
  imageCols: 1,
  foldersOnTop: true,
  showToc: true,
  ignoredPaths: '',
  searchDefinitions: [],
  contentWidth: 'medium',
  bookmarks: [],
  calendarItemsFolder: '',
  journalFolder: '',
  indexTreeWidth: 'narrow',
  showPropsInEditor: true,
  expandedEditor: false,
  imageSize: DEFAULT_IMAGE_SIZE,
  // Off by default — see the note on the same field in `configSchema.ts`.
  // See: (thesaurus_view.md#the-onoff-switch-enablethesaurus)
  enableThesaurus: false,
  wordWrap: true,
  pasteToAttachmentsFolder: false,
  showSearchContent: false,
  showFileTimesInSearch: false,
};

/**
 * Default AI config mirror. Kept here (next to `defaultSettings`) so the store
 * core owns its own defaults without importing a slice. There are no default
 * AI models: the user defines them all in the AI Models tab.
 */
export const defaultAiConfig: AiConfigState = {
  aiEnabled: false,
  aiRewriteMode: false,
  aiRewritePrompt: '',
  aiRewritePrompts: [],
  tagsPanelVisible: false,
  fullDocContext: false,
  aiModels: [],
  aiModel: '',
  agenticMode: false,
  agenticAllowedFolders: '',
};

/**
 * Initial state
 */
const initialState: AppState = {
  items: new Map(),
  currentEntries: [],
  entriesLoading: true,
  // No "Copy Symlink" pending. See: (USER_GUIDE.md#creating-symbolic-links)
  symlinkSource: null,
  currentPath: '',
  currentView: 'browser', // the active tab (any AppView). See: (application_tabs.md#tab-navigation)
  // Starts in listing mode; setBrowseFile enters single-file mode. See: (single_file_browsing.md#the-deciding-state-browsefilename)
  browseFileName: null,
  browseFileMode: 'browse',
  // No scroll requests queued. See: (scroll_management.md#pending-scroll-requests)
  pendingScrollToFile: null,
  pendingScrollToHeadingSlug: null,
  searchQuery: '',
  searchFolder: '',
  searchName: '',
  searchResults: [],
  searchTotalMatches: 0,
  searchSortBy: 'modified-time',
  searchSortDirection: 'desc',
  searchColumnSort: null,
  lastSearchDefinition: null,
  settings: defaultSettings,
  highlightItem: null,
  pendingEditFile: null,
  pendingEditView: null,
  pendingEditOptions: null,
  pendingExpandFile: null,
  directoryRefreshNonce: 0,
  tagsRevision: 0,
  tagCategoryByTag: {},
  tagCategoryNames: [],
  tagCategories: [],
  appError: null,
  appMessage: null,
  linkIdMismatch: null,
  highlightedSearchResult: null,
  folderAnalysis: null,
  // Folder Graph: no graph, no file-link edges, Links toggle off. See: (folder_graph.md#store-and-types)
  folderGraph: null,
  folderGraphFileLinks: null,
  showGraphFileLinks: false,
  // See: (scroll_management.md#pendingthreadscrolltobottom)
  pendingThreadScrollToBottom: false,
  rootPath: '',
  // Explicitly shown tabs; AppTabButtons adds the data-derived ones. See: (application_tabs.md#which-tabs-are-shown)
  visibleTabs: new Set<AppState['currentView']>(['browser']),
  // Index Tree panel state. See: (index_tree.md#store-integration)
  indexTreeRoot: null,
  pendingIndexTreeReveal: null,
  pendingIndexTreeRevealExpandsFile: false,
  hasIndexFile: false,
  indexYaml: null,
  // Calendar view state. See: (calendar_view.md#global-state)
  calendarSource: null,
  calendarEvents: null,
  calendarLoading: false,
  calendarViewType: 'month',
  calendarViewTime: new Date(),
  calendarTargetDate: null,
  calendarWatcherWarning: null,
  aiConfig: defaultAiConfig,
  thesaurusWord: null,
  typeDefs: {},
  navHistory: [],
  navHistoryIndex: -1,
  navHistoryDetached: false,
};

/**
 * The single Zustand store, composed from `initialState` plus every slice's
 * actions. All mutations go through these actions.
 *
 * Components subscribe with direct selectors: `useAS(s => s.currentPath)`.
 * Selector results are compared with `Object.is`, so a selector that returns a
 * primitive or a value already stored in state (e.g. `s => s.items`) only
 * re-renders when that value actually changes. A selector that *derives* a
 * fresh object/array/tuple must be wrapped in `useShallow` from
 * `zustand/react/shallow` so results are compared shallowly instead of by
 * identity (see `useExpansionCounts` in `items.ts`).
 */
export const useAS = create<StoreState>()((set, get) => ({
  ...initialState,
  ...createAiConfigSlice(set, get),
  ...createSearchSlice(set, get),
  ...createCalendarSlice(set, get),
  ...createIndexTreeSlice(set, get),
  ...createSettingsSlice(set, get),
  ...createViewSlice(set, get),
  ...createItemsSlice(set, get),
  ...createThesaurusSlice(set),
  ...createHistorySlice(set, get),
  ...createObjectTypesSlice(set),
}));

/**
 * Read the current state snapshot (non-reactive). Includes the slices'
 * actions, so slice wrappers can call `getState().someAction(...)`.
 */
export function getState(): StoreState {
  return useAS.getState();
}
