// The app's tab bar. See: (application_tabs.md#tab-navigation)
import { useRef, useState } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, Bars3Icon, ClockIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { showTab, hideTab, setCurrentView, useAS, setCurrentPath, setHighlightItem, setPendingScrollToFile, setFolderGraph, setFolderAnalysis, clearSearchResults, goBack, goForward, canGoBack, canGoForward, type AppView } from '../store';
import { isAiThreadByEntries } from '../shared/ai/aiPatterns';
import { getParentPath, isPathInside } from '../renderer/pathUtil';
import { openJournal } from '../renderer/journal';
import appLogo from '../../public/icon-256.png';
import FilePopupMenu from './menus/FilePopupMenu';
import SystemPopupMenu from './menus/SystemPopupMenu';
import { BUTTON_CLASS_BAR_NEUTRAL, BUTTON_CLASS_TAB_CLOSE, BUTTON_CLASS_TB_NORMAL, BUTTON_CLASS_XS, TAB_BAR, TAB_BUTTON_ACTIVE, TAB_BUTTON_IDLE, TAB_LIST, TAB_SHELL_ACTIVE, TAB_SHELL_IDLE } from '../renderer/styles';

interface TabConfig {
  id: AppView;
  label: string;
  hasCloseButton?: boolean;
}

interface AppTabButtonsProps {
  onSelectFolder: () => void;
  onQuit: () => void;
  recentFolders: string[];
  onOpenRecentFolder: (folder: string) => void;
}

// Canonical tab order: Browse, Thread, Search, Analysis, Graph, Settings, AI Settings, AI Models, AI Personas, Types, Tags, Calendar, Help
// See: (application_tabs.md#which-tabs-are-shown)
// See: (USER_GUIDE.md#tab-bar)
const allTabs: TabConfig[] = [
  { id: 'browser', label: 'Browse', hasCloseButton: false },
  { id: 'thread', label: 'AI Chat', hasCloseButton: false },
  { id: 'search-results', label: 'Search' },
  { id: 'folder-analysis', label: 'Analysis' },
  { id: 'folder-graph', label: 'Graph' },
  { id: 'settings', label: 'Settings' },
  { id: 'ai-settings', label: 'AI Settings' },
  // Opened only by AI Settings' "Configure Models" button (no menu item). See: (USER_GUIDE.md#configuring-ai-models)
  { id: 'ai-models', label: 'AI Models' },
  // Opened only by AI Settings' "Configure Personas" button (no menu item). See: (USER_GUIDE.md#configuring-personas)
  { id: 'ai-personas', label: 'AI Personas' },
  { id: 'types-editor', label: 'Types' },
  { id: 'tags-editor', label: 'Tags' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'help', label: 'Help' },
];

/**
 * Top navigation bar showing the app logo (file menu), view tabs, the journal
 * button, system menu, Back/Forward buttons for the session's file-view history, and an "Up Level"
 * button when browsing below the root folder.
 *
 * Tab visibility is driven by store state. Some tabs are shown explicitly
 * (`visibleTabs`, via showTab/hideTab); the rest appear when their data is
 * available (search, analysis, graph, AI thread). Closing a tab clears whatever
 * keeps it visible. The AI Chat tab has no close button: it follows the folder
 * being browsed.
 *
 * See: (application_tabs.md#tab-navigation)
 * See: (application_tabs.md#which-tabs-are-shown)
 * See: (USER_GUIDE.md#tab-bar)
 * See: (USER_GUIDE.md#recent-folders)
 * See: (USER_GUIDE.md#up-level)
 * See: (USER_GUIDE.md#journal)
 */
function AppTabButtons({ onSelectFolder, onQuit, recentFolders, onOpenRecentFolder }: AppTabButtonsProps) {
  const currentView = useAS(s => s.currentView);
  const hasFolderAnalysis = useAS(s => s.folderAnalysis !== null);
  // A non-null graph shows the Graph tab; its × clears it via setFolderGraph(null).
  // See: (folder_graph.md#renderer)
  const hasFolderGraph = useAS(s => s.folderGraph !== null);
  // Non-null from the moment any search runs until the tab is closed, so the
  // Search tab also shows a search that found nothing.
  // See: (application_tabs.md#which-tabs-are-shown)
  const hasSearched = useAS(s => s.lastSearchDefinition !== null);
  const currentPath = useAS(s => s.currentPath);
  const rootPath = useAS(s => s.rootPath);
  const backEnabled = useAS(canGoBack);
  const forwardEnabled = useAS(canGoForward);
  // Anchors and open flags for the File (app logo) and System (hamburger) menus. See: (popup_menus.md#step-2-add-the-trigger-button-and-menu-to-the-parent-component)
  const logoRef = useRef<HTMLButtonElement>(null);
  const systemMenuRef = useRef<HTMLButtonElement>(null);
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [showSystemMenu, setShowSystemMenu] = useState(false);

  // Navigate to the parent directory and highlight the folder we came from.
  // See: (application_tabs.md#tab-navigation)
  // See: (scroll_management.md#pendingscrolltofile)
  const navigateUp = () => {
    if (!currentPath || currentPath === rootPath) return;
    const parent = getParentPath(currentPath);
    if (isPathInside(rootPath, parent)) {
      setCurrentPath(parent);
      // A folder isn't a file view, so it stays out of Back/Forward history.
      setHighlightItem(currentPath, { history: false });
      setPendingScrollToFile(currentPath);
    }
  };

  const visibleTabs = useAS(s => s.visibleTabs);

  // Returns a click handler that clears a tab's data and falls back to Browse if that tab was active.
  // See: (application_tabs.md#closing-tabs)
  const makeCloseHandler = (tabId: AppView, close: () => void) => () => {
    close();
    if (currentView === tabId) setCurrentView('browser');
  };

  // The × handler per tab. The 'thread' entry is never used, since AI Chat has
  // hasCloseButton: false. See: (application_tabs.md#closing-tabs)
  const closeHandlers: Partial<Record<AppView, () => void>> = {
    'thread': makeCloseHandler('thread', () => hideTab('thread')),
    'search-results': makeCloseHandler('search-results', () => clearSearchResults()),
    'folder-analysis': makeCloseHandler('folder-analysis', () => setFolderAnalysis(null)),
    'folder-graph': makeCloseHandler('folder-graph', () => setFolderGraph(null)),
    'settings': makeCloseHandler('settings', () => hideTab('settings')),
    'ai-settings': makeCloseHandler('ai-settings', () => hideTab('ai-settings')),
    'ai-models': makeCloseHandler('ai-models', () => hideTab('ai-models')),
    'ai-personas': makeCloseHandler('ai-personas', () => hideTab('ai-personas')),
    'types-editor': makeCloseHandler('types-editor', () => hideTab('types-editor')),
    'tags-editor': makeCloseHandler('tags-editor', () => hideTab('tags-editor')),
    'calendar': makeCloseHandler('calendar', () => hideTab('calendar')),
    'help': makeCloseHandler('help', () => hideTab('help')),
  };

  // Determine whether the thread tab should be visible based on loaded entries
  // See: (ai_chat.md#when-the-tab-appears)
  // See: (application_tabs.md#which-tabs-are-shown)
  const isInAiThread = useAS(s => isAiThreadByEntries(s.currentEntries)) || currentView === 'thread';

  // Explicitly shown tabs plus the data-derived ones. See: (application_tabs.md#which-tabs-are-shown)
  const visibleIds = new Set<AppView>([
    ...visibleTabs,
    ...(hasSearched ? ['search-results' as AppView] : []),
    ...(hasFolderAnalysis ? ['folder-analysis' as AppView] : []),
    ...(hasFolderGraph ? ['folder-graph' as AppView] : []),
    ...(isInAiThread ? ['thread' as AppView] : []),
  ]);

  const tabs = allTabs.filter((tab) => visibleIds.has(tab.id));

  return (
    <nav data-testid="app-tab-buttons" className={TAB_BAR}>
      <button
        ref={logoRef}
        type="button"
        onClick={() => setShowFileMenu((prev) => !prev)}
        className={`${BUTTON_CLASS_XS} flex-shrink-0`}
        aria-label="File menu"
        title="File menu"
        data-testid="app-logo"
      >
        <img
          src={appLogo}
          alt="MkBrowser"
          className="w-10 h-10"
        />
      </button>
      {showFileMenu && (
        <FilePopupMenu
          anchorRef={logoRef}
          onClose={() => setShowFileMenu(false)}
          onSelectFolder={onSelectFolder}
          onQuit={onQuit}
          recentFolders={recentFolders}
          onOpenRecentFolder={onOpenRecentFolder}
        />
      )}
      {showSystemMenu && (
        <SystemPopupMenu
          anchorRef={systemMenuRef}
          onClose={() => setShowSystemMenu(false)}
          onSettings={() => {
            showTab('settings');
            setCurrentView('settings');
          }}
          onAiSettings={() => {
            showTab('ai-settings');
            setCurrentView('ai-settings');
          }}
          onTypesEditor={() => {
            showTab('types-editor');
            setCurrentView('types-editor');
          }}
          onTagsEditor={() => {
            showTab('tags-editor');
            setCurrentView('tags-editor');
          }}
          onHelp={() => {
            showTab('help');
            setCurrentView('help');
          }}
        />
      )}
      <div className={TAB_LIST}>
        {tabs.map((tab) => {
          const onClose = tab.hasCloseButton === false ? undefined : closeHandlers[tab.id];
          const isActive = currentView === tab.id;
          return (
            <div key={tab.id} className={isActive ? TAB_SHELL_ACTIVE : TAB_SHELL_IDLE}>
              <button
                data-testid={`tab-button-${tab.id}`}
                type="button"
                onClick={() => setCurrentView(tab.id)}
                className={isActive ? TAB_BUTTON_ACTIVE : TAB_BUTTON_IDLE}
              >
                {tab.label}
              </button>
              {onClose && (
                <button
                  type="button"
                  data-testid={`tab-close-${tab.id}`}
                  onClick={(e) => { e.stopPropagation(); onClose(); }}
                  className={BUTTON_CLASS_TAB_CLOSE}
                  aria-label={`Close ${tab.label} tab`}
                  title={`Close ${tab.label} tab`}
                >
                  <XMarkIcon className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {/* Opens today's journal with a new time-stamped line. See: (USER_GUIDE.md#journal) */}
        <button
          type="button"
          onClick={() => void openJournal()}
          className={BUTTON_CLASS_TB_NORMAL}
          aria-label="Journal"
          title="Journal: add a time-stamped entry to today's journal"
          data-testid="journal-button"
        >
          <ClockIcon className="w-5 h-5" />
        </button>
        <button
          ref={systemMenuRef}
          type="button"
          onClick={() => setShowSystemMenu((prev) => !prev)}
          className={BUTTON_CLASS_TB_NORMAL}
          aria-label="System menu"
          title="System menu"
          data-testid="system-menu-button"
        >
          <Bars3Icon className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={goBack}
          disabled={!backEnabled}
          className={BUTTON_CLASS_TB_NORMAL}
          aria-label="Back"
          title="Back"
          data-testid="nav-back-button"
        >
          <ArrowLeftIcon className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={goForward}
          disabled={!forwardEnabled}
          className={BUTTON_CLASS_TB_NORMAL}
          aria-label="Forward"
          title="Forward"
          data-testid="nav-forward-button"
        >
          <ArrowRightIcon className="w-5 h-5" />
        </button>
        {(currentView === 'browser' || currentView === 'thread') && currentPath !== rootPath && (
          <button
            type="button"
            onClick={navigateUp}
            className={BUTTON_CLASS_BAR_NEUTRAL}
            title="Go up one level"
            data-testid="navigate-up-button"
          >
            Up Level
          </button>
        )}
      </div>
    </nav>
  );
}

export default AppTabButtons;
