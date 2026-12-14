# AI Chat Feature

<!-- TOC -->

* [Overview](#overview)
* [Files of a Conversation](#files-of-a-conversation)
* [Starting a Conversation](#starting-a-conversation)
* [Editing a Prompt](#editing-a-prompt)
* [Asking the AI](#asking-the-ai)
  * [What gets sent to the model](#what-gets-sent-to-the-model)
  * [Where the response goes](#where-the-response-goes)
* [Continuing a Conversation](#continuing-a-conversation)
* [How a Conversation Is Displayed](#how-a-conversation-is-displayed)
* [Code Map](#code-map)

<!-- /TOC -->

## Overview

As mentioned in the `docs/user_guide/USER_GUIDE.md` this application lets users have conversational chats with AI agents. The file system is the storage format: a conversation is one [Document Mode](document_mode.md) folder, and each message is a numbered Markdown file in it. The human writes a prompt in a file named like `HUMAN-001.md`, and the AI's answer is saved as the next file, `AI-002.md`.

There is no separate chat view. Document Mode already shows a folder's files in a fixed order with their content rendered, so the Browse View of the folder *is* the conversation.

All of the AI chat buttons and menu items only appear when AI is turned on ("Enable AI" in AI Settings, the `aiEnabled` config field).

## Files of a Conversation

```
my-chat/.INDEX.yaml
my-chat/HUMAN-001.md     <- first prompt
my-chat/AI-002.md        <- first response
my-chat/THINK-003.md     <- its reasoning (optional, and only from models that return any)
my-chat/HUMAN-004.md     <- second prompt
my-chat/AI-005.md        <- second response
```

- **One number sequence is shared by all three kinds of file.** A new file takes the highest number in use plus one. Numbers are padded to three digits, and simply get longer past 999.
- **The number decides the order of the conversation.** It picks the next file's number, which prompt is the last one, and the history sent to the model. `.INDEX.yaml` only decides the order on screen. The two agree unless the user moves a file, and keeping them separate means that deleting and rebuilding the index can't scramble a conversation.
- **Other files are allowed** in the folder (images to ask about, notes, and so on). They aren't part of the conversation unless a prompt attaches them with `#file:`.
- **A `THINK` file is not a turn.** It is never sent to the model, and is ignored when deciding which turn is last.

The convention lives in `src/shared/ai/aiPatterns.ts`, as pure functions over file names that both processes use: `parseChatFileName`, `chatFileName`, `nextChatOrdinal`, `listChatTurns`, `lastChatTurn` and `isLastPrompt`. No other code spells out these names.

## Starting a Conversation

There are two ways to begin a new conversation:

1. **Tools menu → "New AI Chat"** in the Browse View toolbar. This calls `startAiChat()` (`src/renderer/aiChatOp.ts`), which asks the main process for a new prompt file (`startChatTurn()` in `src/main/ai/aiUtil.ts`, over the `start-chat-turn` IPC call) and opens it for editing. `startChatTurn()` switches the folder to Document Mode if it isn't a document yet, creates an empty `HUMAN-001.md`, and adds it to the end of the index. If the folder already holds a conversation (any `HUMAN` or `AI` file), or its `.INDEX.yaml` can't be read, it refuses with an error and creates nothing.
2. **Manually** create a file named `HUMAN-001.md` in any folder and edit it. The "Ask AI" button works the same way, and the folder becomes a document when the answer is saved.

## Editing a Prompt

A `HUMAN` file is always edited inline in the folder listing, even when the "Expanded Editor" setting is on, so the conversation stays visible around the prompt as it does in a chat app. Only the file name decides this (`isHumanFile()`), and it applies to answered prompts too. `AI` and `THINK` files follow the setting like any other file.

The rule is applied in two places: `enterExpandedEditPatch()` (`src/store/expandedEdit.ts`) keeps the edit in the listing, and `useEditorChrome` keeps the editor from taking the maximized layout there. The setting itself is never changed. The "Expanded Editor" menu item still toggles it while a prompt is being edited, but that only affects other files.

The exception is a prompt opened on its own with "View File" or from the index tree. There is no listing to edit it in, so the editor fills the pane, as it does for every file in that mode (see [Always-Expanded Editing](single_file_browsing.md#always-expanded-editing-alwaysexpandededitor)).

## Asking the AI

While the **last prompt** of a conversation is being edited, an **"Ask AI"** button appears in the editor toolbar (rendered by `MarkdownEntry.tsx`). The last prompt is a `HUMAN` file with no later `HUMAN` or `AI` file (`isLastPrompt()`). Earlier prompts can still be edited, but have no button: an answer is always added to the end, where it would be out of place. To redo a turn, the user deletes the files that come after the prompt. `handleAskAI()` checks this again against the disk.

Clicking the button saves the file and sends its content to the AI. The editor deliberately stays open while the response streams in and is closed only once the answer has arrived (and only if the save succeeded).

While the response is being generated, a streaming dialog shows the tokens (plus any thinking output and tool calls, in agentic mode) as they arrive, and lets the user cancel. On cancel, any partial response is still saved with an `*[Response interrupted by user]*` marker appended. Nothing is written until there is an answer, so a request that fails, or is cancelled before any text arrives, leaves the folder unchanged.

The request goes through the `ask-ai` IPC handler in `src/main.ts`, which calls `handleAskAI()` in `src/main/ai/aiUtil.ts`.

### When a request fails

A failure of any kind comes back as the result of the `ask-ai` call, and `runWithStreamingDialog()` (`useAiStreamingDialog.ts`) passes it to the streaming dialog, which stops waiting and shows it below whatever had already streamed in. There is deliberately no separate "stream error" event: some requests are rejected before any streaming starts (for example, an image sent to a model not marked as vision-capable), and an event sent that early could arrive before the dialog is listening. If the dialog isn't open, the error is shown in an alert instead. AI Rewrite works the same way.

`friendlyAIError()` (`src/main/ai/aiUtil.ts`) words the message. For a server error (5xx) it shows the explanation the server gave, because a local server also uses those codes for problems that waiting won't fix: llama.cpp answers 500 "image input is not supported" when it was started without the model's `mmproj` file.

Failed requests are retried before the error is shown, but only `MAX_RETRIES` times (`src/main/ai/aiModel.ts`), which takes a few seconds. LangChain's default keeps the user waiting for one to two minutes with no sign that anything is wrong.

### What gets sent to the model

- **The prompt** is the file's content after `preprocessPrompt()` (`src/main/ai/promptPreprocess.ts`) has expanded any `#file:<pattern>` directives. Each directive must be on its own line and is matched (with `*` wildcards) against the files in the same folder. Text files are appended to the prompt in an `<attached_files>` block, and image files are attached as images (which requires a vision-capable model — the request is rejected up front otherwise). The conversation's own files and `.INDEX.yaml` never match, because `#file:*` would otherwise send every earlier turn a second time.
- **The conversation history** comes from `gatherConversationHistory()`: every `HUMAN` and `AI` file in the folder numbered before the prompt, oldest first. Blank files are skipped. Earlier human turns are run through the same `#file:` preprocessing, but without images, so they aren't re-sent on every turn.
- **The persona** currently selected in AI Settings (the same setting used by AI Rewrite) is appended to the end of the system prompt, under a heading that tells the model it is the role to adopt (`PERSONA_HEADING` in `src/shared/ai/aiPrompts.ts`). With `[Default Agent]` selected there is no persona, so the heading is left out too.
- If **agentic mode** is enabled in AI Settings (`agenticMode`), the request runs through the deep agent (`src/main/ai/deepAgent.ts`), which can call tools; otherwise it is a plain LLM call (`src/main/ai/langGraph.ts`).

### Where the response goes

The response is written to the conversation's next `AI` file, and any thinking output can be saved to the `THINK` file after it (see [Saving the reasoning](#saving-the-reasoning)). Both are added to the end of `.INDEX.yaml` with `appendToIndexYaml()` (`src/main/indexUtil.ts`), and token usage is recorded by the usage tracker. The numbers are picked when the files are written, not when the request starts, and the files are created exclusively, so a file that appeared in the meantime (an agent's tools can write to the folder) is never overwritten.

The renderer then ends the edit, scrolls the listing to the answer and reloads it. The edit ends first so that the scroll to the answer is always the last one queued.

### Saving the reasoning

The streaming dialog has a **"Save Chain-of-Thought"** checkbox at the bottom left, which decides whether a `THINK` file is written. It is the `saveChainOfThought` config field, saved with `saveAiConfig()` like the other AI settings. It is on when the field is absent.

The checkbox can be changed until the dialog is closed, including after the answer has finished, so the choice can't be made where the answer is saved. Instead, `handleAskAI()` saves only the answer and returns the reasoning with it. Once the dialog has closed, `saveThinkingIfEnabled()` (`src/renderer/aiChatOp.ts`) reads the setting and, if it is on, sends the reasoning back through the `save-thinking` IPC call to `saveThinking()` in `src/main/ai/aiUtil.ts`. This happens before the listing is reloaded, so both files appear together. Until then the reasoning is only in memory: quitting the app with the dialog still open loses it, but not the answer.

AI Rewrite uses the same dialog without the checkbox, because it never saves its reasoning. `handleAskAi` in `MarkdownEntry.tsx` asks for the checkbox with the `offerSaveThinking` option.

## Continuing a Conversation

Below the listing of a folder that holds a conversation, the Browse View shows a **"Continue AI Chat..."** button (`ContinueChatButton.tsx`). It calls `continueAiChat()`, which goes through the same `startChatTurn()` to create the next `HUMAN` file and opens it for editing. If the last turn is a prompt that hasn't been answered, that file is opened instead of creating a second one.

The button is hidden while one of the conversation's prompts is being edited, since that prompt and its "Ask AI" button are the next step.

## How a Conversation Is Displayed

`MarkdownEntry` recognizes the files by name:

- `HUMAN` and `AI` files show an avatar (`ChatAvatar.tsx`) in a column to the left of their content, with a colored bar between the two: blue for human turns, green for AI turns. The avatar is part of the expanded body, so the header rows of all entries stay aligned, and it is left out while the file is being edited so the editor has the full width. Unlike the buttons, avatars don't depend on AI being enabled.
- `THINK` files start out collapsed (`createItemData` in `src/shared/types.ts`), unlike other Markdown files, so that the reasoning doesn't separate an answer from the next prompt.

The avatar artwork is defined once, as SVG symbols in `ChatAvatarDefs`, which `App.tsx` renders outside the views. Each avatar is only a small reference to it.

## Code Map

| Piece | Where |
|-------|-------|
| File naming convention | `src/shared/ai/aiPatterns.ts` |
| "New AI Chat" menu item | `src/components/menus/ToolsPopupMenu.tsx` → `startAiChat()` in `src/renderer/aiChatOp.ts` |
| "Continue AI Chat..." button | `src/components/views/ContinueChatButton.tsx` → `continueAiChat()` in `src/renderer/aiChatOp.ts` |
| "Ask AI" button | `src/components/entries/MarkdownEntry.tsx` |
| Avatars | `src/components/ChatAvatar.tsx` |
| "Save Chain-of-Thought" checkbox | `src/components/dialogs/StreamingDialog.tsx`, applied by `saveThinkingIfEnabled()` in `src/renderer/aiChatOp.ts` |
| IPC handlers (`ask-ai`, `save-thinking`, `start-chat-turn`, `ai-stream-*`) | `src/main.ts`, `src/preload.ts` |
| Ask / next prompt / history logic | `handleAskAI()`, `saveThinking()`, `startChatTurn()`, `gatherConversationHistory()` in `src/main/ai/aiUtil.ts` |
| Adding the files to the document | `appendToIndexYaml()` in `src/main/indexUtil.ts` |
| `#file:` directive and image handling | `src/main/ai/promptPreprocess.ts` |
