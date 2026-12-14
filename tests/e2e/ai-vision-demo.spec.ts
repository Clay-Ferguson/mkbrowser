import * as fs from 'fs';
import * as path from 'path';
import { test, expect } from './fixtures/electronApp';
import { takeScreenshot, writeNarration, demoClick, insertText, logScreenshotSummary, cleanupScreenshots, cleanupTestDataFiles, resetSettings, activeView } from './helpers/mediaUtils';

/**
 * E2E Demo Test — AI Vision Query
 *
 * Walks through an AI vision query on an image of Mont Saint-Michel,
 * using a scripted (mocked) AI answer so the demo is deterministic.
 * Captures screenshots and narration at every step for GIF/MP4 assembly.
 *
 * See: (ai_chat.md#what-gets-sent-to-the-model)
 */
test.describe('AI Vision Demo', () => {
  test('demonstrate an AI vision query on an image', async ({ mainWindow }) => {
    const testName = path.basename(__filename, '.spec.ts');
    const screenshotDir = path.join(__dirname, '../../screenshots', testName);

    cleanupScreenshots(screenshotDir);
    cleanupTestDataFiles();

    // An earlier run's chat left the demo folder in Document Mode; the chat files
    // themselves are removed by cleanupTestDataFiles.
    const visionDemoDir = path.join(__dirname, '../../mkbrowser-test/ai-vision-demo');
    const visionIndexFile = path.join(visionDemoDir, '.INDEX.yaml');
    fs.rmSync(visionIndexFile, { force: true });

    await resetSettings(mainWindow, { aiEnabled: true });

    const aiAnswer =
      `- What's in the image: Mont Saint-Michel—the iconic tidal island with a medieval abbey at the top and a village on the slopes. It's lit up, with water and marshes around that reflect the lights.

- Where it's located: Mont Saint-Michel, in Normandy, France (off the coast in the bay near Avranches, Manche). It's a famous UNESCO World Heritage site.`;

    let step = 1;

    // Wait for initial load
    await mainWindow.waitForTimeout(2000);

    // ── 1. Initial state ──────────────────────────────────────────────
    const mainContent = mainWindow.getByTestId('browser-main-content');
    await expect(mainContent.getByText('sample.md').first()).toBeVisible({ timeout: 10000 });
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'initial-view');
    writeNarration(
      screenshotDir,
      step++,
      `Welcome to this quick tour of MK Browser. 
      Today we'll demonstrate the AI Vision feature, which lets you ask an AI questions about images right from your file browser.`
    );

    // ── 2. Highlight and navigate into ai-vision-demo folder ──────────
    const visionFolder = mainContent.getByText('ai-vision-demo').first();
    await expect(visionFolder).toBeVisible({ timeout: 10000 });
    await takeScreenshot(mainWindow, visionFolder, screenshotDir, step++, 'highlight-vision-folder');
    writeNarration(
      screenshotDir,
      step++,
      `We can see the vision demo folder in our file list. 
      We will go into it to see the image we'll be asking about.`
    );

    await demoClick(visionFolder);
    await mainWindow.waitForTimeout(1500);

    // ── 3. Screenshot the image view ──────────────────────────────────
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'image-visible');
    writeNarration(
      screenshotDir,
      step++,
      `Here is the image we're going to ask the AI about. 
      Let's find out what this place is.`
    );

    // ── 4. Silent validation — ensure folder is clean ─────────────────
    const folderFiles = fs.readdirSync(visionDemoDir).filter(f => {
      return !fs.statSync(path.join(visionDemoDir, f)).isDirectory();
    });
    if (folderFiles.length !== 1 || folderFiles[0] !== 'mystery-location.png') {
      throw new Error(
        `The ai-vision-demo folder must contain only "mystery-location.png" for this test. ` +
        `Found: ${folderFiles.join(', ') || '(empty)'}`
      );
    }

    // ── 5. Open Tools menu ────────────────────────────────────────────
    const toolsMenuButton = mainWindow.getByTestId('tools-menu-button');
    await expect(toolsMenuButton).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, toolsMenuButton, screenshotDir, step++, 'highlight-tools-menu');
    writeNarration(
      screenshotDir,
      step++,
      `Next, let's click the Tools menu to start a new AI chat.`
    );

    await demoClick(toolsMenuButton);

    // ── 6. Click "New AI Chat" ────────────────────────────────────────
    const newAiChatItem = mainWindow.getByTestId('menu-new-ai-chat');
    await expect(newAiChatItem).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, newAiChatItem, screenshotDir, step++, 'highlight-new-ai-chat');
    writeNarration(
      screenshotDir,
      step++,
      `The Tools menu is open. 
      We will click "New AI Chat" to start our vision query.`
    );

    await demoClick(newAiChatItem);
    await mainWindow.waitForTimeout(2000);

    // ── 7. The prompt's editor is open ────────────────────────────────
    const cmEditor = mainWindow.locator('.cm-editor').first();
    await expect(cmEditor).toBeVisible({ timeout: 10000 });
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'prompt-editor-open');
    writeNarration(
      screenshotDir,
      step++,
      `The editor is open and ready. 
      This is where we'll enter our question about the image.`
    );

    // ── 8. Type the prompt ────────────────────────────────────────────
    const promptText = `What's in this image? Where is this located?\n\n#file:*`;
    await insertText(mainWindow, promptText, true);

    await takeScreenshot(mainWindow, cmEditor, screenshotDir, step++, 'prompt-entered');
    writeNarration(
      screenshotDir,
      step++,
      `We have entered our prompt asking what's in the image and where it's located. 
      Notice the special hash file colon star directive at the end. This is called a file directive, and the asterisk is a wildcard that tells the AI to include all files in the current folder, which means the image we just saw will be sent along with our question.`
    );

    // ── 9. Queue the scripted AI answer ───────────────────────────────
    await mainWindow.evaluate(
      (answer) => (window as unknown as { electronAPI: { queueScriptedAnswer: (a: string) => void } }).electronAPI.queueScriptedAnswer(answer),
      aiAnswer
    );

    // ── 10. Click "Ask AI" ────────────────────────────────────────────
    const askAiButton = activeView(mainWindow).getByTestId('ask-ai-button');
    await expect(askAiButton).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, askAiButton, screenshotDir, step++, 'highlight-ask-ai');
    writeNarration(
      screenshotDir,
      step++,
      `Now we'll click the "Ask AI" button to send the image along with our question.`
    );

    await demoClick(askAiButton);

    // ── 11. Wait for the AI response ──────────────────────────────────
    // Wait until the answer is actually rendered, so the screenshot below shows
    // the response the narration describes.
    await expect(activeView(mainWindow).getByText('the iconic tidal island').first()).toBeVisible({ timeout: 30000 });
    await mainWindow.waitForTimeout(1000);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'ai-response-visible');
    writeNarration(
      screenshotDir,
      step++,
      `And there's our answer. 
      The AI identified the image as Mont Saint Michel, the iconic tidal island in Normandy, France.`
    );

    // ── 12. Back to the top: image, question and answer in one folder ──
    const entries = mainContent.getByTestId('browser-entry-markdown');
    await expect(entries).toHaveCount(2);
    await expect(entries.nth(0)).toContainText('HUMAN-001.md');
    await expect(entries.nth(1)).toContainText('AI-002.md');
    await mainContent.evaluate((el) => { el.scrollTop = 0; });
    await mainWindow.waitForTimeout(1000);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'whole-conversation');
    writeNarration(
      screenshotDir,
      step++,
      `If we scroll back up, we can see that the image, our question, and the AI's answer are all together in this one folder. From here, we can continue the conversation whenever we like, with the "Continue AI Chat" button at the bottom.`
    );

    // Leave the checked-in folder as it was found.
    cleanupTestDataFiles();
    fs.rmSync(visionIndexFile, { force: true });

    logScreenshotSummary(screenshotDir);
  });
});
