import * as fs from 'fs';
import * as path from 'path';
import type { ElectronApplication, Locator } from '@playwright/test';
import { test, expect } from './fixtures/electronApp';
import {
  takeScreenshot,
  writeNarration,
  demoClick,
  logScreenshotSummary,
  cleanupScreenshots,
  cleanupTestDataFiles,
  resetSettings,
  findActionBarByFileName,
  openEntryMenu,
  demoRefresh,
} from './helpers/mediaUtils';

/**
 * Private E2E Test: Attach: Clipboard
 *
 * See: (features/file_attachments.md#entry-menu-the-three-attach-items-srccomponentsmenusentrypopupmenutsx)
 *
 * Exercises the "Attach: Clipboard" feature on a markdown entry:
 *   1. Seeds a subfolder with a single markdown file that has no attachments.
 *   2. Places a known markdown string on the OS clipboard (via Electron's
 *      main-process clipboard module).
 *   3. Picks "Attach: Clipboard" from the hamburger menu on the
 *      file's action bar, which creates a `<name>.md.attach/` folder and writes
 *      the clipboard text into a timestamp-named `.md` file inside it.
 *   4. Verifies the folder + file on disk and in the UI, and that the pasted
 *      markdown renders when navigating into the attachments folder.
 *   5. Pastes a second clipboard text onto the same file and confirms it lands
 *      in the existing attachments folder alongside the first (two files total).
 *
 * The attachment filename is time-dependent, so it is always discovered with
 * fs.readdirSync + a regex rather than hardcoded.
 *
 * This test is private (not part of the demo video set) — it still writes
 * screenshots/narration to follow the shared conventions, but its primary
 * purpose is automated verification of the clipboard-attachment feature.
 */

// Matches the timestamp filename produced by generateTimestampFilename('.md'):
// YYYY-MM-DD--HH-MM-SS-mmm.md
const TIMESTAMP_MD_RE = /^\d{4}-\d{2}-\d{2}--\d{2}-\d{2}-\d{2}-\d{3}\.md$/;

/**
 * Puts `text` on the OS clipboard (via Electron's main process) and clicks `pasteItem` right
 * away. The clipboard is shared with every other program: a clipboard manager, or a virtual
 * machine's window that shares it with its guest, can replace the text moments after it is
 * written, so nothing slow (a menu, a screenshot) may come between the two.
 */
async function pasteClipboardText(electronApp: ElectronApplication, pasteItem: Locator, text: string): Promise<void> {
  await expect(async () => {
    const held = await electronApp.evaluate(async ({ clipboard }, t) => {
      await clipboard.writeText(t);
      return clipboard.readText();
    }, text);
    expect(held).toBe(text);
  }).toPass({ timeout: 5000 });
  await pasteItem.click();
  await pasteItem.page().waitForTimeout(1000);
}

test.describe('Private: Attach: Clipboard', () => {
  test('paste clipboard text as an attachment under a markdown file', async ({
    electronApp,
    mainWindow,
    testDataPath,
  }) => {
    // Create subfolder based on test file name
    const testName = path.basename(__filename, '.spec.ts');
    const screenshotDir = path.join(__dirname, '../../screenshots', testName);

    cleanupScreenshots(screenshotDir);
    cleanupTestDataFiles();
    await resetSettings(mainWindow);

    // Seed a dedicated subfolder with a single markdown file and no attachments.
    // cleanupTestDataFiles() removes my-*.md files recursively but not the
    // folder itself (nor the .attach folder this test creates), so remove and
    // recreate the folder here for a clean slate.
    const demoFolderName = 'my-clip-attach-demo';
    const demoFolderPath = path.join(testDataPath, demoFolderName);
    fs.rmSync(demoFolderPath, { recursive: true, force: true });
    fs.mkdirSync(demoFolderPath);

    const hostFileName = 'my-host-note.md';
    const attachFolderName = `${hostFileName}.attach`;
    const attachFolderPath = path.join(demoFolderPath, attachFolderName);
    fs.writeFileSync(
      path.join(demoFolderPath, hostFileName),
      `# Host Note\n\nThis file will receive clipboard attachments.\n`
    );

    // Two distinctive, greppable clipboard payloads.
    const clipText1 = '# Pasted Note One\n\nThis paragraph arrived from the clipboard.';
    const clipText2 =
      '# Pasted Note Two\n\nA second clipboard paste into the same attachments folder.';

    let step = 1;

    // Wait for initial load
    await mainWindow.waitForTimeout(2000);

    // The folder was written to disk after the app started reading the
    // directory, so refresh to make sure it shows up.
    await demoRefresh(mainWindow);

    const mainContent = mainWindow.getByTestId('browser-main-content');
    await expect(mainContent.getByText(demoFolderName, { exact: true })).toBeVisible({
      timeout: 10000,
    });

    // Navigate into the demo folder.
    await demoClick(mainContent.getByText(demoFolderName, { exact: true }));

    await expect(mainContent.getByText(hostFileName).first()).toBeVisible({ timeout: 10000 });
    // No attachments folder exists yet.
    expect(fs.existsSync(attachFolderPath)).toBe(false);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'initial-view');
    writeNarration(
      screenshotDir,
      step++,
      `Welcome to this quick tour of MK Browser. Today we're looking at clipboard attachments. Every markdown file has a shortcut to paste whatever is on your clipboard as an attachment stored right next to it.
Here is a single markdown file with no attachments yet; let's use it to attach some clipboard text.
We have placed a short piece of markdown text on the system clipboard.
Now we'll paste it as an attachment under our file.`
    );

    // Locate the file's hover-revealed action bar and open its hamburger menu,
    // where the paste-clipboard action now lives.
    let actionBar = findActionBarByFileName(mainContent, hostFileName);
    let menu = await openEntryMenu(actionBar);
    let pasteItem = menu.getByTestId('menu-entry-paste-clipboard-attachment');
    await expect(pasteItem).toBeVisible();

    await takeScreenshot(mainWindow, pasteItem, screenshotDir, step++, 'about-to-paste-first');
    writeNarration(
      screenshotDir,
      step++,
      `Hovering over the file reveals its action bar, and its hamburger button opens a menu of further actions.
"Attach: Clipboard" pastes whatever is on the clipboard as an attachment under this file, creating an attachments folder if one doesn't exist yet.`
    );

    await pasteClipboardText(electronApp, pasteItem, clipText1);

    // Verify the attachments folder was created with exactly one timestamped .md
    // file whose content is the pasted clipboard text.
    await expect(async () => {
      expect(fs.existsSync(attachFolderPath)).toBe(true);
      const files = fs.readdirSync(attachFolderPath).filter((f) => TIMESTAMP_MD_RE.test(f));
      expect(files).toHaveLength(1);
      const content = fs.readFileSync(path.join(attachFolderPath, files[0]!), 'utf-8');
      expect(content).toContain('Pasted Note One');
      expect(content).toContain('This paragraph arrived from the clipboard.');
    }).toPass({ timeout: 10000 });

    // The paste writes through the app which refreshes the directory; make sure
    // the new folder is shown (refresh to be safe) and visible in the list.
    await demoRefresh(mainWindow);
    await expect(mainContent.getByText(attachFolderName, { exact: true })).toBeVisible({
      timeout: 10000,
    });

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'attach-folder-created');
    writeNarration(
      screenshotDir,
      step++,
      `The clipboard text has been saved as an attachment.
Notice the new folder that appeared, named after the file with a "dot attach" suffix. That is where this file's attachments live.`
    );

    // Navigate into the attachments folder and confirm the pasted markdown renders.
    await demoClick(mainContent.getByText(attachFolderName, { exact: true }));

    const firstAttachName = fs
      .readdirSync(attachFolderPath)
      .filter((f) => TIMESTAMP_MD_RE.test(f))[0]!;
    await expect(mainContent.getByText(firstAttachName).first()).toBeVisible({ timeout: 10000 });
    // The paste flow auto-expands the new file, but don't depend on that: if the
    // rendered heading isn't visible, click the file name to expand it.
    const pastedHeading = mainContent.getByText('Pasted Note One').first();
    if (!(await pastedHeading.isVisible().catch(() => false))) {
      await demoClick(mainContent.getByText(firstAttachName).first());
    }
    await expect(pastedHeading).toBeVisible({ timeout: 10000 });

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'inside-attach-folder');
    writeNarration(
      screenshotDir,
      step++,
      `Inside the attachments folder we find the pasted file, named with a timestamp.
Its markdown renders just like any other file. Here is the "Pasted Note One" heading we copied from the clipboard.`
    );

    // Back up to the folder containing the host file.
    await demoClick(mainWindow.getByTestId('navigate-up-button'));
    await expect(mainContent.getByText(hostFileName).first()).toBeVisible({ timeout: 10000 });

    // Paste the second payload onto the same file — it should reuse the existing
    // attachments folder.
    actionBar = findActionBarByFileName(mainContent, hostFileName);
    menu = await openEntryMenu(actionBar);
    pasteItem = menu.getByTestId('menu-entry-paste-clipboard-attachment');
    await expect(pasteItem).toBeVisible();

    await takeScreenshot(mainWindow, pasteItem, screenshotDir, step++, 'about-to-paste-second');
    writeNarration(
      screenshotDir,
      step++,
      `Now we place a second, different piece of markdown on the clipboard and paste it under the same file.
This time the attachments folder already exists, so the new file simply joins the first one.`
    );

    await pasteClipboardText(electronApp, pasteItem, clipText2);

    // Verify the attachments folder now holds two timestamped .md files, one
    // with each payload's distinctive content.
    await expect(async () => {
      const files = fs.readdirSync(attachFolderPath).filter((f) => TIMESTAMP_MD_RE.test(f));
      expect(files).toHaveLength(2);
      const contents = files.map((f) => fs.readFileSync(path.join(attachFolderPath, f), 'utf-8'));
      expect(contents).toContainEqual(expect.stringContaining('Pasted Note One'));
      expect(contents).toContainEqual(expect.stringContaining('Pasted Note Two'));
    }).toPass({ timeout: 10000 });

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'second-attachment-added');
    writeNarration(
      screenshotDir,
      step++,
      `The second paste reused the existing attachments folder, which now holds both pasted notes side by side.
That is how the "Attach: Clipboard" feature collects clipboard content under any file.`
    );

    // Cleanup: clear the clipboard so later tests aren't affected by our seeded
    // content, then remove the whole demo folder tree (including .attach).
    await electronApp.evaluate(({ clipboard }) => clipboard.clear());
    fs.rmSync(demoFolderPath, { recursive: true, force: true });

    logScreenshotSummary(screenshotDir);
  });
});
