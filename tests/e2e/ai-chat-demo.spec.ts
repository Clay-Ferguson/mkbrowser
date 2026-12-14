import * as fs from 'fs';
import * as path from 'path';
import { test, expect } from './fixtures/electronApp';
import { takeScreenshot, writeNarration, demoClick, insertText, logScreenshotSummary, cleanupScreenshots, cleanupTestDataFiles, resetSettings, activeView } from './helpers/mediaUtils';

/**
 * E2E Demo Test — AI Chat Feature
 *
 * Walks through a two-turn AI conversation about a trip to Tokyo,
 * using scripted (mocked) AI answers so the demo is deterministic.
 * Captures screenshots and narration at every step for GIF/MP4 assembly.
 *
 * See: (ai_chat.md)
 */
test.describe('AI Chat Demo', () => {
  test('demonstrate a two-turn AI chat about Tokyo', async ({ mainWindow }) => {
    const testName = path.basename(__filename, '.spec.ts');
    const screenshotDir = path.join(__dirname, '../../screenshots', testName);

    cleanupScreenshots(screenshotDir);
    cleanupTestDataFiles();

    // A conversation takes over a folder (it becomes a Document Mode one), so the
    // demo gets its own rather than converting mkbrowser-test itself.
    const chatDir = path.join(__dirname, '../../mkbrowser-test/my-tokyo-trip');
    fs.mkdirSync(chatDir, { recursive: true });

    await resetSettings(mainWindow, { aiEnabled: true });

    // ── Chat transcript ───────────────────────────────────────────────
    const humanMessage1 =
      "I'm in Tokyo for one more night. It's raining, I'm tired of sushi, and I want to see something 'Cyberpunk.' Where should I go?";

    const aiAnswer1 =
      "Head to Akihabara and duck into an upper-floor retro arcade like 'Hirose Entertainment Yard.' The neon reflections on the wet pavement outside plus the 80s synth sounds inside is peak Cyberpunk—no raw fish required.";

    const humanMessage2 =
      'Perfect. Is there a quiet spot nearby to grab a drink afterward?';

    const aiAnswer2 =
      "Check out 'Bar Sekirei.' It's a hidden gem with a library-like atmosphere. It's the perfect 'calm after the storm' vibe to end your trip.";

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
      Today we're going to try out the AI Chat feature. 
      This lets you have a back and forth conversation with an AI, where each question and response is stored in it's own file.`
    );

    // ── Enter the folder the conversation will live in ────────────────
    const chatFolder = mainContent.getByText('my-tokyo-trip').first();
    await expect(chatFolder).toBeVisible({ timeout: 10000 });
    await takeScreenshot(mainWindow, chatFolder, screenshotDir, step++, 'highlight-chat-folder');
    writeNarration(
      screenshotDir,
      step++,
      `We have an empty folder here for planning a trip.
      An AI conversation lives in a single folder, so we'll go into this one to start ours.`
    );

    await demoClick(chatFolder);
    await mainWindow.waitForTimeout(1000);

    // ── 2. Open Tools menu ────────────────────────────────────────────
    const toolsMenuButton = mainWindow.getByTestId('tools-menu-button');
    await expect(toolsMenuButton).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, toolsMenuButton, screenshotDir, step++, 'highlight-tools-menu');
    writeNarration(
      screenshotDir,
      step++,
      `First, we'll open the Tools menu at the top of the window.`
    );

    await demoClick(toolsMenuButton);

    // ── 3. Click "New AI Chat" ────────────────────────────────────────
    const newAiChatItem = mainWindow.getByTestId('menu-new-ai-chat');
    await expect(newAiChatItem).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, newAiChatItem, screenshotDir, step++, 'highlight-new-ai-chat');
    writeNarration(
      screenshotDir,
      step++,
      `The Tools menu is open. 
      We can see a "New AI Chat" option. 
      We will click it to start a conversation.`
    );

    await demoClick(newAiChatItem);

    // Wait for the first prompt file to be created and the editor to open
    await mainWindow.waitForTimeout(2000);

    // ── 4. HUMAN-001.md is open in edit mode — type the first question ───
    const cmEditor = mainWindow.locator('.cm-editor').first();
    await expect(cmEditor).toBeVisible({ timeout: 10000 });
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'editor-open');
    writeNarration(
      screenshotDir,
      step++,
      `Our first prompt file has been created, named Human 001, and the editor is open and ready for our question.`
    );

    await insertText(mainWindow, humanMessage1, true);

    await takeScreenshot(mainWindow, cmEditor, screenshotDir, step++, 'first-question-entered');
    writeNarration(
      screenshotDir,
      step++,
      `We have typed our question: we're in Tokyo, it's raining, we're tired of sushi, and we want something Cyberpunk. 
      We will ask the AI for a recommendation.`
    );

    // ── 5. Queue scripted answer, then click "Ask AI" ─────────────────
    await mainWindow.evaluate(
      (answer) => (window as unknown as { electronAPI: { queueScriptedAnswer: (a: string) => void } }).electronAPI.queueScriptedAnswer(answer),
      aiAnswer1
    );

    const askAiButton = activeView(mainWindow).getByTestId('ask-ai-button');
    await takeScreenshot(mainWindow, askAiButton, screenshotDir, step++, 'highlight-ask-ai');
    writeNarration(
      screenshotDir,
      step++,
      `Now we'll click the "Ask AI" button to send our question.`
    );

    await demoClick(askAiButton);

    // ── 6. Wait for the AI response to appear ─────────────────────────
    await expect(mainWindow.getByText('Head to Akihabara').first()).toBeVisible({ timeout: 30000 });
    await mainWindow.waitForTimeout(1000);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'first-ai-response');
    writeNarration(
      screenshotDir,
      step++,
      `The AI has responded. 
      It suggests heading to Akihabara and visiting an upper floor retro arcade. 
      Neon reflections on wet pavement and eighties synth sounds. Sounds like peak Cyberpunk. 
      Now let's ask a follow up question.`
    );

    // ── 7. Click "Continue AI Chat..." ────────────────────────────────
    const continueButton = activeView(mainWindow).getByTestId('continue-ai-chat-button');
    await expect(continueButton).toBeVisible({ timeout: 5000 });
    await continueButton.scrollIntoViewIfNeeded();
    await takeScreenshot(mainWindow, continueButton, screenshotDir, step++, 'highlight-continue');
    writeNarration(
      screenshotDir,
      step++,
      `Below the conversation there's a "Continue AI Chat" button, so we'll click it to write our next message.`
    );

    await demoClick(continueButton);

    // Wait for the next prompt's editor to open
    await mainWindow.waitForTimeout(2000);

    // ── 8. Type the second question ───────────────────────────────────
    const followUpEditor = mainWindow.locator('.cm-editor').first();
    await expect(followUpEditor).toBeVisible({ timeout: 10000 });
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'follow-up-editor-open');
    writeNarration(
      screenshotDir,
      step++,
      `A new editor has opened for our follow up message. 
      We will ask about a place to grab a drink afterward.`
    );

    await insertText(mainWindow, humanMessage2, true);

    await takeScreenshot(mainWindow, followUpEditor, screenshotDir, step++, 'second-question-entered');
    writeNarration(
      screenshotDir,
      step++,
      `We have typed our follow up: is there a quiet spot nearby for a drink? 
      We will send this follow up question off to the AI.`
    );

    // ── 9. Queue second scripted answer, then click "Ask AI" ──────────
    await mainWindow.evaluate(
      (answer) => (window as unknown as { electronAPI: { queueScriptedAnswer: (a: string) => void } }).electronAPI.queueScriptedAnswer(answer),
      aiAnswer2
    );

    const askAiButton2 = activeView(mainWindow).getByTestId('ask-ai-button');
    await takeScreenshot(mainWindow, askAiButton2, screenshotDir, step++, 'highlight-ask-ai-2');
    writeNarration(
      screenshotDir,
      step++,
      `We will click "Ask AI" one more time.`
    );

    await demoClick(askAiButton2);

    // ── 10. Wait for the second AI response ───────────────────────────
    await expect(mainWindow.getByText("Check out 'Bar Sekirei.'").first()).toBeVisible({ timeout: 30000 });
    await mainWindow.waitForTimeout(1000);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'second-ai-response');
    writeNarration(
      screenshotDir,
      step++,
      `And there's our second answer.
      The AI recommends Bar Sekirei, a hidden gem with a library like atmosphere. It is the perfect calm after the storm to end the trip.
      As you can see, carrying on an ongoing conversation with the AI is quick and seamless.`
    );

    // ── 11. The whole conversation is this one folder ─────────────────
    const files = fs.readdirSync(chatDir).filter((name) => !name.startsWith('.')).sort();
    expect(files).toEqual(['AI-002.md', 'AI-004.md', 'HUMAN-001.md', 'HUMAN-003.md']);

    // Shown in conversation order, oldest first, each turn with its avatar.
    const entries = mainContent.getByTestId('browser-entry-markdown');
    await expect(entries).toHaveCount(4);
    for (const [i, name] of ['HUMAN-001.md', 'AI-002.md', 'HUMAN-003.md', 'AI-004.md'].entries()) {
      await expect(entries.nth(i)).toContainText(name);
      await expect(entries.nth(i).getByRole('img', { name: name.startsWith('HUMAN') ? 'Human' : 'AI', exact: true })).toBeVisible();
    }

    await mainContent.evaluate((el) => { el.scrollTop = 0; });
    await mainWindow.waitForTimeout(1000);
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'whole-conversation');
    writeNarration(
      screenshotDir,
      step++,
      `Scrolling back to the top, we can read the whole conversation from start to finish.
      Each message is a real, numbered file in this one folder, which you can browse, edit, search, back up, or share however you like.
      And you can add images, documents, or any other files alongside your chat, which makes MK Browser's file system based conversations uniquely powerful.`
    );

    logScreenshotSummary(screenshotDir);
  });
});
