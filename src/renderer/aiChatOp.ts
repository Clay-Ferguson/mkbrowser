// AI Chat: starting a conversation, the next prompt of one, and saving an answer's reasoning.
// See: (ai_chat.md#starting-a-conversation)
import { api, ipcErrorMessage } from './api';
import { runOp } from './runOp';
import { refreshDirectory } from './directoryLoader';
import { getAiConfig, navigateToBrowserPath, setAppError, setPendingEditFile } from '../store';
import type { ChatTurnMode } from '../shared/shared';

/**
 * Starts a new AI conversation in `folderPath` (the folder being browsed): the
 * Tools menu's "New AI Chat". The folder becomes a Document Mode one if it isn't
 * already, and its first `HUMAN-001.md` is opened for editing. Refused, with the
 * app-wide error dialog, when the folder already holds a conversation.
 *
 * See: (ai_chat.md#starting-a-conversation)
 * See: (USER_GUIDE.md#ai-chat)
 */
export function startAiChat(folderPath: string): void {
  openChatTurn(folderPath, 'new');
}

/**
 * Opens the next prompt of the conversation in `folderPath` for editing: the
 * "Continue AI Chat..." button. Creates the next `HUMAN-XXX.md`, or reopens the
 * last one if it hasn't been answered yet.
 *
 * See: (ai_chat.md#continuing-a-conversation)
 * See: (USER_GUIDE.md#continuing-a-chat)
 */
export function continueAiChat(folderPath: string): void {
  openChatTurn(folderPath, 'continue');
}

/**
 * Saves an answer's reasoning (if it has any) as a `THINK` file, unless the user
 * has turned that off. Call it once the streaming dialog has closed: its "Save
 * Chain-of-Thought" checkbox can be changed until then, so the setting is read here.
 *
 * Never rejects. A failure reaches the app-wide error dialog, and the caller can
 * go on to show the answer, which is already saved.
 *
 * See: (ai_chat.md#saving-the-reasoning)
 * See: (USER_GUIDE.md#saving-the-chain-of-thought)
 */
export async function saveThinkingIfEnabled(aiFilePath: string, thinking: string | undefined): Promise<void> {
  if (!thinking || !getAiConfig().saveChainOfThought) return;
  try {
    await api.saveThinking(aiFilePath, thinking);
  } catch (err) {
    setAppError('Failed to save the chain-of-thought: ' + ipcErrorMessage(err));
  }
}

/** Fire-and-forget: failures reach the app-wide error dialog. */
function openChatTurn(folderPath: string, mode: ChatTurnMode): void {
  runOp(async () => {
    const result = await api.startChatTurn(folderPath, mode);
    if ('error' in result) {
      setAppError(result.error);
      return;
    }
    navigateToBrowserPath(folderPath, result.filePath);
    setPendingEditFile(result.filePath);
    // The file is in the folder already being browsed, so currentPath doesn't
    // change and nothing else would reload the listing.
    refreshDirectory();
  }, 'Failed to open the AI chat prompt: ');
}
