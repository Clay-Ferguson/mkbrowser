// Document Mode demo walkthrough. See: (features/document_mode.md)

import * as fs from 'fs';
import * as path from 'path';
import { test as baseTest, expect } from './fixtures/electronApp';
import { takeScreenshot, writeNarration, demoClick, insertText, logScreenshotSummary, cleanupScreenshots, findActionBarByFileName, resetSettings } from './helpers/mediaUtils';

// Resolved from __dirname so the spec works on any clone, at any location.
const federalistPath = path.join(__dirname, '../../mkbrowser-test/federalist-papers');
const indexYamlPath = `${federalistPath}/.INDEX.yaml`;
const aboutFederalistPath = `${federalistPath}/about-federalist-papers.md`;

// Start the app browsing directly into the federalist-papers folder
const test = baseTest.extend({
  // eslint-disable-next-line no-empty-pattern
  testDataPath: async ({}, use) => {
    await use(federalistPath);
  },
});

test.describe('Document Mode Demo', () => {
  test('demonstrate enabling document mode', async ({ mainWindow }) => {
    const testName = path.basename(__filename, '.spec.ts');
    const screenshotDir = path.join(__dirname, '../../screenshots', testName);

    cleanupScreenshots(screenshotDir);
    await resetSettings(mainWindow);

    // Delete any existing .INDEX.yaml so the folder starts in non-document mode
    if (fs.existsSync(indexYamlPath)) {
      fs.unlinkSync(indexYamlPath);
    }
    if (fs.existsSync(aboutFederalistPath)) {
      fs.unlinkSync(aboutFederalistPath);
    }

    let step = 1;

    // Wait for initial load
    await mainWindow.waitForTimeout(2000);

    // Guard: confirm we landed in the right folder before proceeding
    await expect(mainWindow.getByText('The Federalist Papers')).toBeVisible({ timeout: 10000 });

    // Verify the sort button is visible (confirms we are in non-document mode)
    const sortMenuButton = mainWindow.getByTestId('sort-menu-button');
    await expect(sortMenuButton).toBeVisible({ timeout: 10000 });

    // The "Enable Document Mode" option lives at the bottom of the Edit menu
    const editMenuButton = mainWindow.getByTestId('edit-menu-button');
    await expect(editMenuButton).toBeVisible({ timeout: 10000 });

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'initial-view');
    writeNarration(
      screenshotDir,
      step++,
      `Welcome to this quick tour of MK Browser. In this demo we will be exploring the Document Mode feature using a folder that contains part of the Federalist Papers. The Federalist Papers are a collection of historical political essays.
       You can see the folder contents listed here, with each file and subfolder representing a section of the document.`
    );

    // Highlight the edit menu button and explain what it does
    await takeScreenshot(mainWindow, editMenuButton, screenshotDir, step++, 'edit-menu-button-highlighted');
    writeNarration(
      screenshotDir,
      step++,
      `At the top of the content area you can see the edit button.
      This menu gives us access to file level editing operations, and also a more powerful option at the bottom: enabling Document Mode. 
      We will click it to open the menu.`
    );

    await demoClick(editMenuButton);

    // Wait for the menu to appear, then highlight "Enable Document Mode"
    const enableDocumentModeItem = mainWindow.getByText('Enable Document Mode');
    await expect(enableDocumentModeItem).toBeVisible({ timeout: 5000 });

    await takeScreenshot(mainWindow, enableDocumentModeItem, screenshotDir, step++, 'enable-document-mode-highlighted');
    writeNarration(
      screenshotDir,
      step++,
      `At the bottom of the menu you can see the Enable Document Mode option. 
      Clicking this will switch this folder into Document Mode, giving us full control over the order in which entries appear. 
      We will click it now.`
    );

    await demoClick(enableDocumentModeItem);

    await mainWindow.waitForTimeout(1000);
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'document-mode-enabled');
    writeNarration(
      screenshotDir,
      step++,
      `Document Mode is now enabled for this folder. Notice that the sort button has disappeared from the toolbar. 
      That is because in Document Mode the order of entries is fixed and controlled by you, not by any automatic sort. 
      MK Browser has created a hidden file named index dot YAML in the folder to record and maintain the entry order.`
    );

    // Hover over federalist-00.md to reveal its action bar
    const federalist00Entry = mainWindow
      .getByTestId('browser-entry-markdown')
      .filter({ has: mainWindow.locator('text="federalist-00.md"') })
      .first();
    await federalist00Entry.hover();
    await mainWindow.waitForTimeout(500);

    // Find the Move Down button using the same technique as the reveal button pattern
    const actionBar00 = findActionBarByFileName(mainWindow, 'federalist-00.md');
    const moveDownButton = actionBar00.getByTestId('entry-move-down-button');

    await takeScreenshot(mainWindow, moveDownButton, screenshotDir, step++, 'move-down-button-highlighted');
    writeNarration(
      screenshotDir,
      step++,
      `Hovering over a file header reveals a row of action icons on the right hand side. 
      Here we can see the "Move Down" arrow button highlighted for the file federalist zero zero dot MD. 
      We will click it to move this file down one position in the document.`
    );

    await demoClick(moveDownButton, { force: true });
    await mainWindow.waitForTimeout(1000);

    const federalist00EntryMoved = mainWindow
      .getByTestId('browser-entry-markdown')
      .filter({ has: mainWindow.locator('text="federalist-00.md"') })
      .first();

    await takeScreenshot(mainWindow, federalist00EntryMoved, screenshotDir, step++, 'file-moved-down');
    writeNarration(
      screenshotDir,
      step++,
      `We can now see that the file has been moved down one position in the document. 
      The file order in Document Mode is entirely under your control. 
      Just click the arrow buttons to move files and folders.`
    );

    // Hover again to reveal action buttons for the move-up operation
    await federalist00EntryMoved.hover();
    await mainWindow.waitForTimeout(500);

    const actionBar00Again = findActionBarByFileName(mainWindow, 'federalist-00.md');
    const moveUpButton = actionBar00Again.getByTestId('entry-move-up-button');

    await takeScreenshot(mainWindow, moveUpButton, screenshotDir, step++, 'move-up-button-highlighted');
    writeNarration(
      screenshotDir,
      step++,
      `Now let's move it back up to where it was. 
      We can see the "Move Up" arrow button highlighted in the action bar. 
      We will click it to restore the file to its original position at the top of the document.`
    );

    await demoClick(moveUpButton, { force: true });
    await mainWindow.waitForTimeout(1000);

    const federalist00EntryRestored = mainWindow
      .getByTestId('browser-entry-markdown')
      .filter({ has: mainWindow.locator('text="federalist-00.md"') })
      .first();

    await takeScreenshot(mainWindow, federalist00EntryRestored, screenshotDir, step++, 'file-moved-back-up');
    writeNarration(
      screenshotDir,
      step++,
      `And there we have it. The file is back at the top where it started. 
      Document Mode gives you full, intuitive control over how your documents are ordered, by ordering individual files.`
    );

    // --- Phase 3: Insert a new file at a specific location ---

    // Find the second "Insert File" button (nth(1) = second instance)
    const insertFileButtons = mainWindow.getByTestId('insert-file-here');
    const secondInsertFileButton = insertFileButtons.nth(1);
    await expect(secondInsertFileButton).toBeVisible({ timeout: 5000 });

    await takeScreenshot(mainWindow, secondInsertFileButton, screenshotDir, step++, 'insert-file-button-highlighted');
    writeNarration(
      screenshotDir,
      step++,
      `You can see the "Insert File" buttons scattered throughout the document, one between each entry. 
      We will click the second one to insert a brand new file right here at this specific position in the document.`
    );

    await demoClick(secondInsertFileButton);

    // Name the file in the new-file dialog
    const filenameInput = mainWindow.getByTestId('create-file-dialog-input');
    await expect(filenameInput).toBeVisible({ timeout: 5000 });
    await insertText(mainWindow, 'about-federalist-papers', true, filenameInput);

    await takeScreenshot(mainWindow, filenameInput, screenshotDir, step++, 'filename-entered');
    writeNarration(
      screenshotDir,
      step++,
      `MK Browser asks us to name the new file. We have entered "about federalist papers", and now we will click the Create button.`
    );

    await demoClick(mainWindow.getByTestId('create-file-dialog-create-button'));
    await mainWindow.waitForTimeout(1000);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'file-editor-open');
    writeNarration(
      screenshotDir,
      step++,
      `The editor is now open. Notice the file was inserted exactly at the position we chose, and that it already has a heading made from its name. We will type some introductory content for this file.`
    );

    await insertText(mainWindow, `The Federalist Papers are a collection of 85 articles and essays written between 1787 and 1788 to promote the ratification of the United States Constitution. Authored by Alexander Hamilton, James Madison, and John Jay under the collective pseudonym "Publius," these documents served as a masterclass in political advocacy and constitutional theory. They were originally published in New York newspapers to convince skeptical citizens that a stronger central government was necessary to preserve the Union. Even today, the papers remain one of the most important sources for interpreting the original intent of the Framers and understanding the underlying logic of the American governing system. Because of their profound impact on legal and political thought, they are widely considered the most significant contribution to political science ever produced in the United States.
      `, true);

    const cmEditor = mainWindow.locator('.cm-editor').first();
    await takeScreenshot(mainWindow, cmEditor, screenshotDir, step++, 'content-typed');
    writeNarration(
      screenshotDir,
      step++,
      `We have entered our content into the editor.`
    );

    const saveButton = mainWindow.getByTestId('entry-save-button');
    await takeScreenshot(mainWindow, saveButton, screenshotDir, step++, 'about-to-save');
    writeNarration(
      screenshotDir,
      step++,
      `We will now click the Save button to write our content to disk and close the editor.`
    );

    await demoClick(saveButton);
    await mainWindow.waitForTimeout(1000);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'file-saved');
    writeNarration(
      screenshotDir,
      step++,
      `The file has been saved and is now part of the document at exactly the position we specified. 
      That brings us to the end of this Document Mode demo. 
      We have seen how to enable Document Mode, turn on Edit Mode, reorder files with the move buttons, and insert brand new files at precise locations within the document. 
      Document Mode in MK Browser gives you full editorial control over the structure and order of your content. 
      This makes it an ideal tool for managing long form documents, reference collections, or any set of Markdown files where order matters.`
    );

    logScreenshotSummary(screenshotDir);
  });
});
