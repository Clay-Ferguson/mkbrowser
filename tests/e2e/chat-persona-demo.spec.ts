import * as fs from 'fs';
import * as path from 'path';
import { test, expect } from './fixtures/electronApp';
import { takeScreenshot, writeNarration, demoClick, insertText, logScreenshotSummary, cleanupScreenshots, cleanupTestDataFiles, resetSettings, activeView } from './helpers/mediaUtils';

/**
 * E2E Demo Test — AI Chat with a Custom Persona
 *
 * Demonstrates how a user can give their AI agent a custom personality (a
 * "Persona") and then chat with that agent. This file is built up across
 * several phases; Phase 1 covers selecting a "Pirate" persona in AI Settings
 * and then starting a new AI chat from the Tools menu.
 *
 * NOTE: This is a work-in-progress demo. Narrations are written assuming more
 * of the demo follows — they should not sound like an ending.
 *
 * See: (USER_GUIDE.md#selecting-the-active-persona)
 */
test.describe('AI Chat Persona Demo', () => {
  test('define an AI persona and start a chat with it', async ({ mainWindow }) => {
    const testName = path.basename(__filename, '.spec.ts');
    const screenshotDir = path.join(__dirname, '../../screenshots', testName);

    cleanupScreenshots(screenshotDir);
    cleanupTestDataFiles();

    // A conversation takes over a folder (it becomes a Document Mode one), so the
    // demo gets its own rather than converting mkbrowser-test itself.
    fs.mkdirSync(path.join(__dirname, '../../mkbrowser-test/my-pirate-chat'), { recursive: true });

    await resetSettings(mainWindow, { aiEnabled: true, seedModel: true });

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
      `Welcome back to MK Browser.
      In this demo we're going to look at how you can give your AI agent a custom personality, which we call a Persona.
      A Persona is just a text block containing instructions telling the AI how to behave, or what to do, during conversations.`
    );

    // ── 2. Open the System popup menu ─────────────────────────────────
    const systemMenuButton = mainWindow.getByTestId('system-menu-button');
    await expect(systemMenuButton).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, systemMenuButton, screenshotDir, step++, 'highlight-system-menu');
    writeNarration(
      screenshotDir,
      step++,
      `Here in the top right corner is the System Menu button.
      We will click it to open the System popup menu.`
    );

    await demoClick(systemMenuButton);

    // ── 3. Click the "AI Settings" menu item ──────────────────────────
    const aiSettingsItem = mainWindow.getByTestId('menu-ai-settings');
    await expect(aiSettingsItem).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, aiSettingsItem, screenshotDir, step++, 'highlight-ai-settings');
    writeNarration(
      screenshotDir,
      step++,
      `We will click the "AI Settings" option, to open the AI Settings view.`
    );

    await demoClick(aiSettingsItem);

    //==========
    await mainWindow.waitForTimeout(500);
    await expect(mainWindow.getByTestId('ai-model-select')).toHaveValue('Local Llama');
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'ai-settings-view');
    writeNarration(
      screenshotDir,
      step++,
      `We are now in the AI Settings view. Up top is the AI Model we've chosen to chat with.
      We will scroll down to the Persona Section.`
    );

    //==========

    // ── 4. Locate the persona combobox and scroll it into view ────────
    const personaCombobox = mainWindow.getByTestId('ai-persona-combobox');
    await expect(personaCombobox).toBeVisible({ timeout: 5000 });
    await personaCombobox.scrollIntoViewIfNeeded();
    await mainWindow.waitForTimeout(500);

    await takeScreenshot(mainWindow, personaCombobox, screenshotDir, step++, 'highlight-persona-combobox');
    writeNarration(
      screenshotDir,
      step++,
      `Down here in the AI Persona section is where we select the active persona.
      Personas themselves are defined on the AI Personas tab, which the "Configure Personas" button opens.
      We can open the dropdown to see what personas are defined.`
    );

    // ── 5. Open the dropdown and select the "Pirate" persona ──────────
    await demoClick(personaCombobox);

    const pirateOption = mainWindow.getByRole('option', { name: 'Pirate', exact: true });
    await expect(pirateOption).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, pirateOption, screenshotDir, step++, 'highlight-pirate-option');
    writeNarration(
      screenshotDir,
      step++,
      `The dropdown is open, showing the personas we've defined.
      We will select the Pirate persona.`
    );

    await demoClick(pirateOption);
    await mainWindow.waitForTimeout(500);

    await takeScreenshot(mainWindow, personaCombobox, screenshotDir, step++, 'pirate-selected');
    writeNarration(
      screenshotDir,
      step++,
      `This persona tells the AI to behave like a pirate and to write like a pirate,
      so every answer it gives will be full of swashbuckling pirate talk. 
      You can give any arbitrary instructions you want, and it doesn't have to be limited to describing personalities or role playing like we're doing here.`
    );

    // ── 6. Switch back to the Browse view ─────────────────────────────
    const tabBar = mainWindow.getByTestId('app-tab-buttons');
    const browseTab = tabBar.getByTestId('tab-button-browser');
    await expect(browseTab).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, browseTab, screenshotDir, step++, 'highlight-browse-tab');
    writeNarration(
      screenshotDir,
      step++,
      `Now we'll click the "Browse" Tab to switch back to the Browse view.`
    );

    await demoClick(browseTab);
    await mainWindow.waitForTimeout(500);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'back-in-browse-view');
    writeNarration(
      screenshotDir,
      step++,
      `Now let's start a brand new chat conversation with our Pirate agent.`
    );

    // ── Enter the folder the conversation will live in ────────────────
    const chatFolder = mainContent.getByText('my-pirate-chat').first();
    await expect(chatFolder).toBeVisible({ timeout: 10000 });
    await takeScreenshot(mainWindow, chatFolder, screenshotDir, step++, 'highlight-chat-folder');
    writeNarration(
      screenshotDir,
      step++,
      `Each conversation lives in its own folder, and we have an empty one ready for this chat, so we'll go into it.`
    );

    await demoClick(chatFolder);
    await mainWindow.waitForTimeout(1000);

    // ── 7. Open the Tools menu ────────────────────────────────────────
    const toolsMenuButton = mainWindow.getByTestId('tools-menu-button');
    await expect(toolsMenuButton).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, toolsMenuButton, screenshotDir, step++, 'highlight-tools-menu');
    writeNarration(
      screenshotDir,
      step++,
      `We will next click the Tools menu, which is the easiest way to start a new AI chat, rooted in our current folder.`
    );

    await demoClick(toolsMenuButton);

    // ── 8. Click "New AI Chat" ────────────────────────────────────────
    const newAiChatItem = mainWindow.getByTestId('menu-new-ai-chat');
    await expect(newAiChatItem).toBeVisible({ timeout: 5000 });
    await takeScreenshot(mainWindow, newAiChatItem, screenshotDir, step++, 'highlight-new-ai-chat');
    writeNarration(
      screenshotDir,
      step++,
      `The Tools menu is now open.
      We can see a "New AI Chat" option.
      We will click it to begin a fresh conversation with our Pirate persona.`
    );

    await demoClick(newAiChatItem);
    await mainWindow.waitForTimeout(2000);

    // ── 9. The chat editor opens — get ready to type the first prompt ──
    const cmEditor = mainWindow.locator('.cm-editor').first();
    await expect(cmEditor).toBeVisible({ timeout: 10000 });
    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'chat-editor-open');
    writeNarration(
      screenshotDir,
      step++,
      `A new chat has started, and we have an editor ready for our message.
      We will enter a prompt to begin a conversation with the Agent.`
    );

    const firstPrompt = 'what do you usually do on a warm summer night?';
    await insertText(mainWindow, firstPrompt, true);

    await takeScreenshot(mainWindow, cmEditor, screenshotDir, step++, 'first-prompt-entered');
    writeNarration(
      screenshotDir,
      step++,
      `We have typed our question: "What do you usually do on a warm summer night?"`
    );

    // ── 10. Queue the scripted pirate answer, then click "Ask AI" ─────
    const pirateAnswer1 = `# Ahoy there, Matey! 🏴‍☠️

Shiver me timbers, ye be askin' a pirate about the fine rituals of a warm summer night? Pull up a barrel and lend an ear, for the stars be bright and the sea be calm!

When the sun dips below the horizon and the moon rises like a silver doubloon over the waves, a pirate's work never truly ends, but the rhythm changes. Here be what a salty dog like meself usually gets up to:

### 🌙 A Pirate's Summer Night Rituals

| Activity | Description |
| :--- | :--- |
| **Stargazin'** | Navigatin' the dark waters by lookin' at the constellations. The North Star be our truest guide! |
| **Sea Shanties** | Singin' loud and proud with the crew to keep the spirits high and the rum flowin'. |
| **Watchin' the Horizon** | Keepin' a weather eye open for any merchant ships`;

    await mainWindow.evaluate(
      (answer) => (window as unknown as { electronAPI: { queueScriptedAnswer: (a: string) => void } }).electronAPI.queueScriptedAnswer(answer),
      pirateAnswer1
    );

    const askAiButton = activeView(mainWindow).getByTestId('ask-ai-button');
    await takeScreenshot(mainWindow, askAiButton, screenshotDir, step++, 'highlight-ask-ai');
    writeNarration(
      screenshotDir,
      step++,
      `We will click "Ask AI" to send our question off to the Pirate.`
    );

    await demoClick(askAiButton);

    // ── 11. Wait for the pirate's first response to appear ────────────
    await expect(mainWindow.getByText('Shiver me timbers').first()).toBeVisible({ timeout: 30000 });
    await mainWindow.waitForTimeout(1000);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'first-pirate-response');
    writeNarration(
      screenshotDir,
      step++,
      `And there's our answer. It is written entirely in pirate speak.
       We have learned a little something about pirate nightlife.`
    );

    // ── 12. Click "Continue AI Chat..." ───────────────────────────────
    const continueButton = activeView(mainWindow).getByTestId('continue-ai-chat-button');
    await expect(continueButton).toBeVisible({ timeout: 5000 });
    await continueButton.scrollIntoViewIfNeeded();
    await mainWindow.waitForTimeout(500);
    await takeScreenshot(mainWindow, continueButton, screenshotDir, step++, 'highlight-continue');
    writeNarration(
      screenshotDir,
      step++,
      `Below the Pirate's answer there's a "Continue AI Chat" button.
      We will click it to ask a follow-up question.`
    );

    await demoClick(continueButton);
    await mainWindow.waitForTimeout(2000);

    // ── 13. Type the follow-up question ───────────────────────────────
    const followUpEditor = mainWindow.locator('.cm-editor').first();
    await expect(followUpEditor).toBeVisible({ timeout: 10000 });

    const secondPrompt =
      "Ahoy! I've heard there's a newfangled device sailors put on their ships nowadays to navigate better. Have you heard of it?";
    await insertText(mainWindow, secondPrompt, true);

    await takeScreenshot(mainWindow, followUpEditor, screenshotDir, step++, 'second-prompt-entered');
    writeNarration(
      screenshotDir,
      step++,
      `We have entered a question asking about navigation technology.`
    );

    // ── 14. Queue the second scripted answer, then click "Ask AI" ─────
    const pirateAnswer2 = `# Arr, a Fine Question, Ye Curious Soul! ⚓

Aye, I've caught wind o' these modern marvels — them "GPS" boxes that whisper yer position straight from the heavens! Magic in a tin, I tell ye, no readin' o' the stars required. But trust a contraption that begs for batteries? Bah, I'll have none of it!

### 🧭 What This Old Salt Still Swears By

| Tool | Why I Trust It |
| :--- | :--- |
| **The Sextant** | Me trusty brass companion! It measures the angle 'twixt a star and the horizon, and never once has it run dry of power. |
| **The Compass** | Points me north through fog, storm, and rum-soaked nights alike. |

So keep yer glowin' boxes, matey. I'll take me sextant and a sky full o' stars any night o' the week!`;

    await mainWindow.evaluate(
      (answer) => (window as unknown as { electronAPI: { queueScriptedAnswer: (a: string) => void } }).electronAPI.queueScriptedAnswer(answer),
      pirateAnswer2
    );

    const askAiButton2 = activeView(mainWindow).getByTestId('ask-ai-button');
    await takeScreenshot(mainWindow, askAiButton2, screenshotDir, step++, 'highlight-ask-ai-2');
    writeNarration(
      screenshotDir,
      step++,
      `We will click "Ask AI" once more to hear what our seafaring friend has to say.`
    );

    await demoClick(askAiButton2);

    // ── 15. Wait for the second response, scroll it into view ─────────
    await expect(mainWindow.getByText('Magic in a tin').first()).toBeVisible({ timeout: 30000 });
    await mainWindow.waitForTimeout(1000);

    // The answer is long, so scroll the folder listing to the bottom to be
    // sure the Pirate's full reply is visible on screen.
    await mainContent.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await mainWindow.waitForTimeout(1000);

    await takeScreenshot(mainWindow, null, screenshotDir, step++, 'second-pirate-response');
    writeNarration(
      screenshotDir,
      step++,
      `Looks like our Pirate knows about GPS, because we didn't include any mention of what historical period he's limited to, when we defined the Persona.`
    );

    logScreenshotSummary(screenshotDir);
  });
});
