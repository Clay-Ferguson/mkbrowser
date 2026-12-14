// AI Chat: starting a conversation, and the next prompt of one. See: (ai_chat.md#starting-a-conversation)
import { api } from './api';
import { runOp } from './runOp';
import { refreshDirectory } from './directoryLoader';
import { navigateToBrowserPath, setAppError, setPendingEditFile } from '../store';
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
