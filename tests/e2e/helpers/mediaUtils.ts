import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { Page, Locator } from '@playwright/test';
import { screenshotWithHighlight, highlightElement, showHighlightOverlay } from './visual-indicators';
import { logger } from '../../../src/shared/logUtil';

/**
 * Media utilities for E2E tests - screenshot and video helpers.
 */

/**
 * Log a summary of generated screenshots and narration files in a directory.
 */
export function logScreenshotSummary(screenshotDir: string): void {
  const files = fs.readdirSync(screenshotDir);
  const pngCount = files.filter(f => f.endsWith('.png')).length;
  const txtCount = files.filter(f => f.endsWith('.txt')).length;
  logger.log(`\n✓ Created ${pngCount} screenshots and ${txtCount} narration files in ${screenshotDir}`);
}

/**
 * Files the app names by timestamp rather than by the `my-` test convention:
 * the ones Document Mode's insert bar creates (`generateTimestampFileName`) and
 * the ones a clipboard paste lands in. A spec that aborts before its own
 * cleanup leaves these behind, and the next run then sees content it did not
 * seed — which is how one failing spec cascades into several.
 */
const TIMESTAMP_FILE_RE = /^\d{4}-\d{2}-\d{2}--.*\.md$/;

/** AI Chat files (`HUMAN-001.md`, `AI-002.md`, `THINK-003.md`). */
const CHAT_FILE_RE = /^(HUMAN|AI|THINK)-\d{3,}\.md$/;

export function cleanupTestDataFiles(): void {
  const testDataDir = path.resolve(path.join(__dirname, '../../../mkbrowser-test'));
  logger.log('testDataDir:', testDataDir);
  cleanupTestDataFilesRecursive(testDataDir);
}

/**
 * Removes everything a previous e2e run may have created under mkbrowser-test,
 * so each spec starts from the checked-in fixture state. Nothing tracked by git
 * matches any of these patterns, so this can only delete generated files.
 *
 * Deleting whole `my-*` DIRECTORIES matters as much as the files: specs seed a
 * folder, work inside it, and remove it on the last line — so an abort leaves
 * the folder (often with a `*.attach` subfolder holding a stale paste) for the
 * next run to trip over.
 */
function cleanupTestDataFilesRecursive(dir: string): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      // 'my-*' are spec-seeded folders.
      if (entry.name.startsWith('my-')) {
        fs.rmSync(fullPath, { recursive: true, force: true });
      } else {
        cleanupTestDataFilesRecursive(fullPath);
      }
    } else if (
      /^my-.*\.md$/.test(entry.name) ||
      TIMESTAMP_FILE_RE.test(entry.name) ||
      CHAT_FILE_RE.test(entry.name)
    ) {
      fs.unlinkSync(fullPath);
    }
  }
}

// Checked-in seed config copied into each test's isolated user-data dir.
const SEED_CONFIG_FILE = path.join(__dirname, '../fixtures/seed-config.yaml');
// Checked-in seed hashtag library (tags.yaml lives next to config.yaml in the
// user-data dir, read from app.getPath('userData')/tags.yaml).
const SEED_TAGS_FILE = path.join(__dirname, '../fixtures/seed-tags.yaml');

/**
 * Create a fresh, throwaway Electron `userData` directory seeded with the e2e
 * `seed-config.yaml` (as config.yaml) and `seed-tags.yaml` (as tags.yaml), and
 * return its absolute path. The `electronApp` fixture
 * launches the app with `--user-data-dir=<this>` so the app reads/writes ONLY
 * this temp config — never the user's real `~/.config/mk-browser/config.yaml`
 * (nor the `~/.config/Electron/config.yaml` a raw-Electron launch would default
 * to). This is why tests can mutate settings freely without a backup/restore.
 *
 * Called automatically by the `electronApp` fixture before the app launches.
 */
export function createSeededUserDataDir(): string {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mkbrowser-e2e-'));
  fs.copyFileSync(SEED_CONFIG_FILE, path.join(userDataDir, 'config.yaml'));
  fs.copyFileSync(SEED_TAGS_FILE, path.join(userDataDir, 'tags.yaml'));
  return userDataDir;
}

/**
 * Remove a user-data dir created by `createSeededUserDataDir`. Safe to call with
 * a missing dir. Called by the `electronApp` fixture after the app has closed.
 */
export function removeUserDataDir(userDataDir: string): void {
  if (userDataDir && fs.existsSync(userDataDir)) {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

/**
 * Resets the two persistent, user-toggled view settings to `false` so every
 * test starts from a known baseline regardless of what a previous run left in
 * the on-disk config:
 *   - `tagsPanelVisible`        (the "show tags" toggle / handleToggleTagsVisible)
 *   - `settings.showPropsInEditor` (the "show properties" toggle / handleToggleShowProps)
 *
 * The seed config disables AI by default so the non-AI demo screenshots stay
 * AI-free. Tests that exercise AI features opt in with `{ aiEnabled: true }`,
 * which flips the flag here (otherwise it stays whatever the seed config set).
 *
 * The Electron app is already running by the time tests call this, so we update
 * the main-process config (which persists to disk and stays in memory) and then
 * reload the renderer so it re-reads both values.
 *
 * @param mainWindow - The Playwright Page object for the app's main window
 * @param options.aiEnabled - When true, enable AI features for this test
 * @param options.expandedEditor - Edit in the maximized editor (default true);
 *   pass false for tests that exercise inline editing in the folder listing
 * @param options.seedModel - When true, define one (local, never-contacted) AI
 *   model and make it active. The app ships with no models, so demos that show
 *   the AI Settings view use this to avoid its "no models defined" notice.
 *   Scripted answers never reach a model, so it needn't be running.
 *
 * @example
 * await resetSettings(mainWindow);
 * await resetSettings(mainWindow, { aiEnabled: true });
 */
export async function resetSettings(
  mainWindow: Page,
  { aiEnabled = false, expandedEditor = true, seedModel = false }: { aiEnabled?: boolean; expandedEditor?: boolean; seedModel?: boolean } = {}
): Promise<void> {
  await mainWindow.evaluate(async ({ aiEnabled, expandedEditor, seedModel }) => {
    const api = (window as unknown as { electronAPI: {
      getConfig: () => Promise<{ settings?: Record<string, unknown> }>;
      updateConfig: (updates: Record<string, unknown>) => Promise<void>;
    } }).electronAPI;
    const config = await api.getConfig();
    await api.updateConfig({
      tagsPanelVisible: false,
      aiEnabled,
      settings: { ...(config.settings ?? {}), showPropsInEditor: false, expandedEditor },
      ...(seedModel ? {
        aiModels: [{
          name: 'Local Llama',
          provider: 'OPENAI',
          model: 'local',
          baseUrl: 'http://localhost:8080/v1',
          inputPer1M: 0,
          outputPer1M: 0,
          vision: true,
        }],
        aiModel: 'Local Llama',
      } : {}),
    });
  }, { aiEnabled, expandedEditor, seedModel });
  await mainWindow.reload();
  await mainWindow.waitForLoadState('domcontentloaded');
}

/**
 * Cleans up screenshot files in a directory, preserving any subdirectories.
 * Creates the directory if it does not yet exist.
 *
 * @param screenshotDir - Directory to clean screenshot files from
 *
 * @example
 * cleanupScreenshots(screenshotDir);
 */
export function cleanupScreenshots(screenshotDir: string): void {
  if (fs.existsSync(screenshotDir)) {
    for (const entry of fs.readdirSync(screenshotDir, { withFileTypes: true })) {
      if (entry.isFile()) {
        fs.unlinkSync(path.join(screenshotDir, entry.name));
      } else if (entry.isDirectory() && entry.name !== 'external') {
        fs.rmSync(path.join(screenshotDir, entry.name), { recursive: true });
      }
    }
  } else {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }
}

/**
 * Writes a narration text file with standardized naming.
 * 
 * @param screenshotDir - Directory where narration files are saved
 * @param step - Current step number
 * @param narrationText - The narration content to write
 * 
 * @example
 * writeNarration(screenshotDir, step++, `Welcome to MkBrowser...`);
 */
export function writeNarration(
  screenshotDir: string,
  step: number,
  narrationText: string
): void {
  const filePath = path.join(screenshotDir, `${String(step).padStart(3, '0')}-narration.txt`);
  fs.writeFileSync(filePath, narrationText);
}

/**
 * Copies an existing file from screenshotDir/<fileName> to screenshotDir/<step>-<filename> 
 * 
 * @param screenshotDir 
 * @param step 
 * @param fileName
 */
export function addExternalFile(
  screenshotDir: string,
  step: number,
  fileName: string
): void {
  const srcPath = path.join(screenshotDir, fileName);
  const baseName = path.basename(fileName);
  const destPath = path.join(screenshotDir, `${String(step).padStart(3, '0')}-${baseName}`);
  fs.copyFileSync(srcPath, destPath);
}

/**
 * Takes a screenshot with highlight and standardized naming.
 * 
 * @param mainWindow - The Playwright Page object
 * @param locator - The element to highlight in the screenshot
 * @param screenshotDir - Directory where screenshots are saved
 * @param step - Current step number
 * @param filenameSuffix - The descriptive suffix for the screenshot (e.g., 'filename-entered')
 * 
 * @example
 * await takeScreenshot(mainWindow, filenameInput, screenshotDir, step++, 'filename-entered');
 */
export async function takeScreenshot(
  mainWindow: Page,
  locator: Locator | null,
  screenshotDir: string,
  step: number,
  filenameSuffix: string
): Promise<void> {
  const filePath = path.join(screenshotDir, `${String(step).padStart(3, '0')}-${filenameSuffix}.png`);
  if (locator) {
    await screenshotWithHighlight(mainWindow, locator, filePath);
  } else {
    await mainWindow.screenshot({ path: filePath });
  }
}

/**
 * Bulk-inserts text into an element for demo recordings.
 *
 * @param mainWindow - The Playwright Page object
 * @param text - The text to insert
 * @param showHighlight - Whether to show visual highlight around the editor
 * @param focusTarget - Optional locator to focus before inserting text
 *
 * @example
 * await insertText(mainWindow, mermaidContent, true);
 * await insertText(mainWindow, 'my-file', true, filenameInput);
 */
export async function insertText(
  mainWindow: Page,
  text: string,
  showHighlight: boolean,
  focusTarget?: Locator,
  pauseBefore = 500,
): Promise<void> {
  const pauseAfter = 500;
  const highlightDuration = 15000;

  if (focusTarget) {
    await focusTarget.focus();

    // we have to select all, so that when we past it overwrites, because our system
    // is designed to write the entire content in one go, rather than character by character.
    await mainWindow.keyboard.press('Control+a');
  }

  if (showHighlight) {
    // With no locator, the overlay helper falls back to the CodeMirror
    // editor container / focused element
    await showHighlightOverlay(mainWindow, focusTarget ?? null, highlightDuration);
    await mainWindow.waitForTimeout(300);
  }

  await mainWindow.waitForTimeout(pauseBefore);

  // Bulk-insert text as a single input event (like a paste).
  // Unlike keyboard.type(), this doesn't fire individual key events,
  // so CodeMirror's auto-indent is never triggered.
  await mainWindow.keyboard.insertText(text);

  await mainWindow.waitForTimeout(pauseAfter);
}

/**
 * Locates the action bar for a specific file by name.
 *
 * Strategy: find the text node for `fileName`, walk up to the nearest
 * `[data-testid="browser-entry-markdown"]` ancestor, then find the
 * `[data-testid="entry-action-bar"]` inside it.
 *
 * @param scope - The Page or Locator to search within (e.g. mainContent)
 * @param fileName - The exact filename text visible in the entry header
 * @returns A Locator for the entry-action-bar of the matching file
 *
 * @example
 * const actionBar = findActionBarByFileName(mainContent, 'USER_GUIDE.md');
 * await actionBar.getByTestId('entry-reveal-button').click({ force: true });
 */
export function findActionBarByFileName(scope: Page | Locator, fileName: string): Locator {
  const page = 'page' in scope ? (scope as Locator).page() : (scope as Page);
  const markdownEntry = page
    .getByTestId('browser-entry-markdown')
    .filter({ has: page.locator(`text="${fileName}"`) })
    .first();
  return markdownEntry.getByTestId('entry-action-bar');
}

/**
 * The action-bar icons fade in on hover with a delay (EntryActionBar.tsx:
 * 400ms delay + 200ms opacity transition), so after every hover we must wait
 * for the fade to finish or screenshots capture invisible icons
 * (`toBeVisible()` passes even at opacity 0).
 */
export const ACTION_BAR_FADE_MS = 700;

/**
 * Opens an entry's hamburger ("More actions") popup menu, which holds the entry
 * actions that don't have their own icon button.
 *
 * Hovers the action bar, waits out the fade-in, then clicks the hamburger. The
 * returned Locator is resolved on the *page*, not inside `actionBar`: the menu
 * renders outside the action-bar subtree, in the browser's top layer. Only one
 * entry menu can be open at a time, so the page-level lookup is unambiguous.
 *
 * @param actionBar - The entry's `entry-action-bar` Locator
 * @returns A Locator for the open `entry-popup-menu`
 *
 * @example
 * const menu = await openEntryMenu(findActionBarByFileName(mainContent, 'notes.md'));
 * await demoClick(menu.getByTestId('menu-entry-view-file'));
 */
export async function openEntryMenu(actionBar: Locator): Promise<Locator> {
  const page = actionBar.page();

  // Nudge the pointer somewhere neutral before hovering. Chromium keeps a stale
  // :hover after a modal <dialog> closes (BookmarkDialog, ConfirmDialog, …) and
  // only recomputes it on a genuine pointer move — and hover() is a no-op move
  // as far as that recomputation is concerned. Without this, the action bar
  // stays at opacity 0 / pointer-events: none, so the click below silently hits
  // the faded-out wrapper and the menu never opens.
  await page.mouse.move(5, 5);

  await actionBar.hover();
  await page.waitForTimeout(ACTION_BAR_FADE_MS);
  await demoClick(actionBar.getByTestId('entry-menu-button'), { force: true });
  const menu = page.getByTestId('entry-popup-menu');
  await menu.waitFor({ state: 'visible', timeout: 10000 });
  return menu;
}

/**
 * Returns a Locator scoped to the currently-active tab/view.
 *
 * Every visited view stays mounted in the DOM (App.tsx toggles visibility with
 * `display`), so a bare `getByTestId(...)` can match the same control in more
 * than one tab and trip Playwright's strict mode. Each view wrapper carries a
 * `data-active-view` attribute only while it is the visible tab, so chaining a
 * lookup off `activeView(page)` keeps it scoped to whatever tab is currently
 * shown — and automatically follows along when the test switches tabs.
 *
 * @param mainWindow - The Playwright Page object for the app's main window
 * @returns A Locator for the active view container
 *
 * @example
 * await activeView(mainWindow).getByTestId('continue-ai-chat-button').click();
 *
 * See: (application_tabs.md#mounting-and-scroll-position-important)
 */
export function activeView(mainWindow: Page): Locator {
  return mainWindow.locator('[data-active-view="true"]');
}

/**
 * Demonstrates a click with standard demo timing for video recording.
 * Adds pauses before and after the click for visual clarity in demos.
 *
 * @param locator - The element to click
 *
 * @example
 * await demoClick(createButton);
 */
export async function demoClick(
  locator: Locator,
  options?: Parameters<Locator['click']>[0]
): Promise<void> {
  await locator.page().waitForTimeout(300);
  await locator.click(options);
  await locator.page().waitForTimeout(1000);
}

/**
 * Demonstrates a right-click with standard demo timing for video recording.
 * Adds pauses before and after the click for visual clarity in demos.
 *
 * @param locator - The element to right-click
 *
 * @example
 * await demoRightClick(fileNode);
 */
export async function demoRightClick(
  locator: Locator
): Promise<void> {
  await locator.page().waitForTimeout(300);
  await locator.click({ button: 'right' });
  await locator.page().waitForTimeout(1000);
}

/**
 * Refreshes the browse view (listing + index tree) by clicking the current
 * folder's breadcrumb — the rightmost segment, or the home icon at the root —
 * which is the app's Refresh control. Scoped to BrowseView's header so the
 * breadcrumbs of other views never match.
 *
 * @example
 * await demoRefresh(mainWindow);
 */
export async function demoRefresh(mainWindow: Page): Promise<void> {
  await demoClick(
    mainWindow.getByTestId('browser-header-breadcrumbs').locator('[aria-current="location"]')
  );
}

/**
 * Scrolls `scrollContainer` vertically so the top edge of `target` sits at the
 * top of the container (less `marginPx`), showing as much of `target` as
 * possible. The browser clamps the scroll, so near the end of the content the
 * target simply ends up as high as it can go.
 *
 * Unlike `scrollIntoViewIfNeeded()`, which stops as soon as any part of the
 * element is visible (leaving a tall element clipped at the bottom), this
 * always aligns the element's top with the container's top.
 *
 * @param scrollContainer - The scrolling element (e.g. `browser-main-content`)
 * @param target - The element to bring to the top of the container
 * @param marginPx - Gap to leave above the target
 *
 * @example
 * await scrollToTopOf(mainContent, mainContent.locator('.mermaid-diagram').first());
 */
export async function scrollToTopOf(
  scrollContainer: Locator,
  target: Locator,
  marginPx = 8
): Promise<void> {
  const containerBox = await scrollContainer.boundingBox();
  const targetBox = await target.boundingBox();
  if (!containerBox || !targetBox) {
    throw new Error('scrollToTopOf: container or target is not visible');
  }
  const delta = targetBox.y - containerBox.y - marginPx;
  await scrollContainer.evaluate((el, dy) => { el.scrollTop += dy; }, delta);
  await scrollContainer.page().waitForTimeout(500);
}

/**
 * Ensures a checkbox or radio button is in the specified checked state for demo recordings.
 * Highlights the element with a red border, then clicks it only if its current state
 * differs from the desired state. Works identically for both checkboxes and radio buttons.
 *
 * Note: unchecking a radio button via this function is a no-op if clicking it cannot
 * deselect it (standard HTML radio behaviour). Use it to turn radio buttons *on*.
 *
 * @param locator - The checkbox or radio button element
 * @param shouldBeChecked - true to ensure the element ends up checked, false to ensure unchecked
 *
 * @example
 * await setCheckbox(includeSubfolders, true);   // ensure checked
 * await setCheckbox(includeSubfolders, false);  // ensure unchecked
 * await setCheckbox(radioOption, true);         // select a radio button
 */
export async function setCheckbox(
  locator: Locator,
  shouldBeChecked: boolean
): Promise<void> {
  const page = locator.page();

  // Highlight the parent <label> if one exists, so the outline encompasses both
  // the checkbox/radio indicator and the label text. Fall back to the input itself.
  const parentLabel = locator.locator('xpath=ancestor::label[1]');
  const highlightTarget = (await parentLabel.count()) > 0 ? parentLabel : locator;
  await highlightElement(page, highlightTarget, 1000);

  const isCurrentlyChecked = await locator.isChecked();
  if (isCurrentlyChecked !== shouldBeChecked) {
    await locator.click();
  }

  await page.waitForTimeout(700);
}
