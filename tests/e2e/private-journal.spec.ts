import * as fs from 'fs';
import * as path from 'path';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures/electronApp';
import {
  takeScreenshot,
  demoClick,
  logScreenshotSummary,
  cleanupScreenshots,
  cleanupTestDataFiles,
  resetSettings,
} from './helpers/mediaUtils';

/**
 * Private E2E Test: the tab bar's journal button. See: (USER_GUIDE.md#journal)
 *
 *   1. From another tab, the button opens Browse and today's YYYY-MM-DD--Journal.md
 *      (created on the spot, holding just its `type: journal` front matter) in the
 *      editor, with a `hh:mm AM/PM: ` line and the cursor at the end — typing lands
 *      right after the time stamp, and no separator follows the front matter.
 *   2. A second click on a file with an entry adds a `---` separator above the new line.
 *   3. Clicking while the journal is already open leaves the unsaved buffer alone
 *      (no second time stamp) and keeps the cursor at the end.
 *   4. A Journal Folder that doesn't exist shows the error dialog.
 *
 * Runs with the expanded editor both off (the listing's pending-edit handler) and on
 * (BrowseFile's). This test is private (not part of the demo video set).
 */

const TIME = String.raw`\d{2}:\d{2} (?:AM|PM): `;

/** The front matter a new journal file is created with (date as M/D/YYYY, unpadded). */
function journalFrontMatter(): string {
  const d = new Date();
  return `---\ntype: journal\ndate: ${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}\n---\n`;
}

function journalFileName(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}--Journal.md`;
}

async function setJournalFolder(mainWindow: Page, folder: string): Promise<void> {
  await mainWindow.evaluate((f) => {
    const ts = (window as unknown as { __testStore: { setJournalFolder: (f: string) => void } }).__testStore;
    ts.setJournalFolder(f);
  }, folder);
}

for (const expandedEditor of [false, true]) {
  test.describe(`Private: journal button (expanded editor ${expandedEditor ? 'on' : 'off'})`, () => {
    test('opens today\'s journal with a time stamp and the cursor at the end', async ({ mainWindow, testDataPath }) => {
      const testName = `${path.basename(__filename, '.spec.ts')}-${expandedEditor ? 'expanded' : 'inline'}`;
      const screenshotDir = path.join(__dirname, '../../screenshots', testName);

      cleanupScreenshots(screenshotDir);
      cleanupTestDataFiles();
      await resetSettings(mainWindow, { expandedEditor });

      const folderPath = path.join(testDataPath, 'my-journal-folder');
      fs.rmSync(folderPath, { recursive: true, force: true });
      fs.mkdirSync(folderPath, { recursive: true });
      const filePath = path.join(folderPath, journalFileName());

      let step = 1;
      await mainWindow.waitForTimeout(2000);
      await setJournalFolder(mainWindow, folderPath);

      const journalButton = mainWindow.getByTestId('journal-button');
      const saveButton = mainWindow.getByTestId('entry-save-button');
      const readJournal = () => fs.readFileSync(filePath, 'utf8');

      // --- 1: from the Settings tab, a new journal file -----------------------
      await demoClick(mainWindow.getByTestId('system-menu-button'));
      await demoClick(mainWindow.getByTestId('menu-settings'));
      await expect(mainWindow.getByPlaceholder('/path/to/journal')).toBeVisible({ timeout: 5000 });
      await takeScreenshot(mainWindow, null, screenshotDir, step++, 'settings-journal-folder');

      await demoClick(journalButton);
      await expect(saveButton).toBeVisible({ timeout: 10000 });
      expect(fs.existsSync(filePath)).toBe(true);
      const frontMatter = journalFrontMatter();
      expect(readJournal()).toBe(frontMatter);
      // Front matter may be hidden in the editor, so only the end is pinned down.
      await expect(mainWindow.locator('.cm-content')).toHaveText(new RegExp(`${TIME}$`));
      await takeScreenshot(mainWindow, null, screenshotDir, step++, 'journal-opened');

      await mainWindow.keyboard.type('first note');
      await demoClick(saveButton);
      await expect(saveButton).toHaveCount(0, { timeout: 5000 });
      expect(readJournal().startsWith(frontMatter)).toBe(true);
      expect(readJournal().slice(frontMatter.length)).toMatch(new RegExp(`^${TIME}first note\\n?$`));

      // --- 2: a non-empty file gets a separator -------------------------------
      await demoClick(journalButton);
      await expect(saveButton).toBeVisible({ timeout: 10000 });
      await mainWindow.keyboard.type('second');

      // --- 3: clicking again while editing keeps the buffer, cursor at end ----
      await demoClick(journalButton);
      await expect(saveButton).toBeVisible({ timeout: 10000 });
      await mainWindow.waitForTimeout(500);
      await mainWindow.keyboard.type(' note');
      await takeScreenshot(mainWindow, null, screenshotDir, step++, 'second-entry');
      await demoClick(saveButton);
      await expect(saveButton).toHaveCount(0, { timeout: 5000 });
      expect(readJournal().startsWith(frontMatter)).toBe(true);
      expect(readJournal().slice(frontMatter.length)).toMatch(new RegExp(`^${TIME}first note\\n\\n---\\n${TIME}second note\\n?$`));

      // --- 4: a missing folder is an error ------------------------------------
      await setJournalFolder(mainWindow, path.join(folderPath, 'does-not-exist'));
      await demoClick(journalButton);
      const dialog = mainWindow.locator('dialog[open]');
      await expect(dialog).toContainText('does not exist', { timeout: 5000 });
      await takeScreenshot(mainWindow, null, screenshotDir, step++, 'missing-folder-error');
      await mainWindow.keyboard.press('Escape');

      await setJournalFolder(mainWindow, '');
      fs.rmSync(folderPath, { recursive: true, force: true });
      logScreenshotSummary(screenshotDir);
    });
  });
}
