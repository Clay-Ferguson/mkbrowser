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
 * Private E2E Test: Attach Image from Clipboard
 *
 * See: (features/file_attachments.md#entry-menu-the-three-attach-items-srccomponentsmenusentrypopupmenutsx)
 *
 * The image-path sibling of private-clipboard-attachment.spec.ts (the text
 * path). Exercises the "Attach: Clipboard" feature when the OS
 * clipboard holds an image rather than text:
 *   1. Seeds a subfolder with a single markdown file that has no attachments.
 *   2. Places a real PNG image on the OS clipboard (via Electron's main-process
 *      clipboard + nativeImage modules), loaded from the checked-in fixture
 *      images in `mkbrowser-test/images/`.
 *   3. Picks "Attach: Clipboard" from the hamburger menu on the
 *      file's action bar, which creates a `<name>.md.attach/` folder and writes
 *      the clipboard image into a timestamp-named `.png` file inside it.
 *   4. Verifies the folder + PNG file on disk (magic bytes) and in the UI, and
 *      that the image renders inline when navigating into the attachments folder.
 *   5. Pastes a second image onto the same file and confirms it lands in the
 *      existing attachments folder alongside the first (two .png files total).
 *
 * The attachment filename is time-dependent, so it is always discovered with
 * fs.readdirSync + a regex rather than hardcoded. The image travels the OS
 * clipboard → Chromium Clipboard API → re-encode round-trip, so the bytes on
 * disk will NOT equal the source fixture image — we assert PNG magic bytes +
 * nonzero length instead of byte equality.
 *
 * This test is private (not part of the demo video set) — it still writes
 * screenshots/narration to follow the shared conventions, but its primary
 * purpose is automated verification of the clipboard-image-attachment feature.
 */

// Matches the timestamp filename produced by generateTimestampFilename('.png'):
// YYYY-MM-DD--HH-MM-SS-mmm.png
const TIMESTAMP_PNG_RE = /^\d{4}-\d{2}-\d{2}--\d{2}-\d{2}-\d{2}-\d{3}\.png$/;

// PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Real fixture images that live in `mkbrowser-test/images/` (the test data
// root). We seed the clipboard from these actual files — unlike a 1x1 pixel
// they render visibly, and the two distinct images make the two pastes easy to
// tell apart. The bytes written to disk won't match these (the clipboard
// round-trip re-encodes the image), so we only assert PNG magic bytes + size.
const FIXTURE_IMAGE_1 = 'Brave-logo.png';
const FIXTURE_IMAGE_2 = 'Firefox-logo.png';

/** True if the file at the given path begins with the PNG magic bytes and has content beyond them. */
function isValidPng(filePath: string): boolean {
  const buf = fs.readFileSync(filePath);
  return buf.length > 8 && buf.subarray(0, 8).equals(PNG_MAGIC);
}

/**
 * Puts the image at `imgPath` on the OS clipboard as a PNG, from Electron's main process
 * (which can load it from disk), and resolves to whether the clipboard then holds one.
 */
function seedClipboardImage(electronApp: ElectronApplication, imgPath: string): Promise<boolean> {
  return electronApp.evaluate(async ({ clipboard, ClipboardItem, nativeImage }, file) => {
    const png = new Uint8Array(nativeImage.createFromPath(file).toPNG());
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]);
    return clipboard.has('image/png');
  }, imgPath);
}

/**
 * Seeds the clipboard with the image and clicks `pasteItem` right away. Another program can
 * replace the shared OS clipboard at any moment, so nothing slow may come between the two.
 */
async function pasteClipboardImage(electronApp: ElectronApplication, pasteItem: Locator, imgPath: string): Promise<void> {
  await expect(async () => {
    expect(await seedClipboardImage(electronApp, imgPath)).toBe(true);
  }).toPass({ timeout: 5000 });
  await pasteItem.click();
  await pasteItem.page().waitForTimeout(1000);
}

test.describe('Private: Attach Image from Clipboard', () => {
  test('paste clipboard image as an attachment under a markdown file', async ({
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
    // folder itself (nor the .attach folder + .png files this test creates), so
    // remove and recreate the folder here for a clean slate.
    const demoFolderName = 'my-clip-image-demo';
    const demoFolderPath = path.join(testDataPath, demoFolderName);
    fs.rmSync(demoFolderPath, { recursive: true, force: true });
    fs.mkdirSync(demoFolderPath);

    const hostFileName = 'my-image-host.md';
    const attachFolderName = `${hostFileName}.attach`;
    const attachFolderPath = path.join(demoFolderPath, attachFolderName);
    fs.writeFileSync(
      path.join(demoFolderPath, hostFileName),
      `# Image Host\n\nThis file will receive clipboard image attachments.\n`
    );

    // The real fixture images to seed the clipboard from. These are assumed to
    // already exist under `mkbrowser-test/images/`.
    const imagesDir = path.join(testDataPath, 'images');
    const image1Path = path.join(imagesDir, FIXTURE_IMAGE_1);
    const image2Path = path.join(imagesDir, FIXTURE_IMAGE_2);
    expect(fs.existsSync(image1Path)).toBe(true);
    expect(fs.existsSync(image2Path)).toBe(true);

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
      `Welcome to this quick tour of MK Browser. Today we're looking at pasting images from your clipboard. Every markdown file can attach whatever image you've copied, stored right next to the file.
Here is a single markdown file with no attachments yet; imagine you've just taken a screenshot, and let's attach it straight from the clipboard.
We have placed an image on the system clipboard, as if we had just taken a screenshot.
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

    await pasteClipboardImage(electronApp, pasteItem, image1Path);

    // Verify the attachments folder was created with exactly one timestamped
    // .png file that is a valid PNG (magic bytes + nonzero content).
    await expect(async () => {
      expect(fs.existsSync(attachFolderPath)).toBe(true);
      const files = fs.readdirSync(attachFolderPath).filter((f) => TIMESTAMP_PNG_RE.test(f));
      expect(files).toHaveLength(1);
      expect(isValidPng(path.join(attachFolderPath, files[0]!))).toBe(true);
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
      `The clipboard image has been saved as an attachment.
Notice the new folder that appeared, named after the file with a "dot attach" suffix. The app automatically detected the clipboard held an image and saved it as a PNG image there.`
    );

    // Capture the first attachment's filename so we can identify the second
    // paste later by diffing the directory listing.
    const firstAttachName = fs
      .readdirSync(attachFolderPath)
      .filter((f) => TIMESTAMP_PNG_RE.test(f))[0]!;

    // Navigate into the attachments folder and confirm the pasted image renders.
    await demoClick(mainContent.getByText(attachFolderName, { exact: true }));

    await expect(mainContent.getByText(firstAttachName).first()).toBeVisible({ timeout: 10000 });
    // Image entries render an inline <img> (alt = the file name) only when
    // expanded. The paste flow may auto-expand it, but don't depend on that:
    // click the entry to expand if the img isn't present yet.
    const pastedImg = mainContent.locator(`img[alt="${firstAttachName}"]`);
    if (!(await pastedImg.count().then((c) => c > 0).catch(() => false))) {
      await demoClick(mainContent.getByText(firstAttachName).first());
    }
    await expect(pastedImg).toBeAttached({ timeout: 10000 });
    // Assert the element and its src rather than pixel-level appearance.
    await expect(pastedImg).toHaveAttribute('src', /.+/);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'inside-attach-folder');
    writeNarration(
      screenshotDir,
      step++,
      `Inside the attachments folder we find the pasted image, named with a timestamp.
It renders inline just like any other image in MK Browser. Here is the picture we copied from the clipboard.`
    );

    // Back up to the folder containing the host file.
    await demoClick(mainWindow.getByTestId('navigate-up-button'));
    await expect(mainContent.getByText(hostFileName).first()).toBeVisible({ timeout: 10000 });

    // Paste the second (different) fixture image onto the same file — it should
    // reuse the existing attachments folder.
    actionBar = findActionBarByFileName(mainContent, hostFileName);
    menu = await openEntryMenu(actionBar);
    pasteItem = menu.getByTestId('menu-entry-paste-clipboard-attachment');
    await expect(pasteItem).toBeVisible();

    await takeScreenshot(mainWindow, pasteItem, screenshotDir, step++, 'about-to-paste-second');
    writeNarration(
      screenshotDir,
      step++,
      `Now we place a second image on the clipboard and paste it under the same file.
This time the attachments folder already exists, so the new image simply joins the first one.`
    );

    await pasteClipboardImage(electronApp, pasteItem, image2Path);

    // Verify the attachments folder now holds two timestamped .png files, both
    // valid PNGs, and that the second is a newly-named file (not an overwrite).
    await expect(async () => {
      const files = fs.readdirSync(attachFolderPath).filter((f) => TIMESTAMP_PNG_RE.test(f));
      expect(files).toHaveLength(2);
      for (const f of files) {
        expect(isValidPng(path.join(attachFolderPath, f))).toBe(true);
      }
      // One of them is the original; the other is the new paste.
      expect(files.some((f) => f === firstAttachName)).toBe(true);
      expect(files.some((f) => f !== firstAttachName)).toBe(true);
    }).toPass({ timeout: 10000 });

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'second-attachment-added');
    writeNarration(
      screenshotDir,
      step++,
      `The second paste reused the existing attachments folder, which now holds both pasted images side by side.
That is how the "Attach: Clipboard" feature collects clipboard images under any file.`
    );

    // Cleanup: clear the clipboard so later tests aren't affected by our seeded
    // image, then remove the whole demo folder tree (including .attach + .png).
    await electronApp.evaluate(({ clipboard }) => clipboard.clear());
    fs.rmSync(demoFolderPath, { recursive: true, force: true });

    logScreenshotSummary(screenshotDir);
  });
});
