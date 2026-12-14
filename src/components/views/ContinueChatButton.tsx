import { useAS } from '../../store';
import { listChatTurns } from '../../shared/ai/aiPatterns';
import { continueAiChat } from '../../renderer/aiChatOp';
import { joinPath } from '../../renderer/pathUtil';
import { BUTTON_CLASS_SM_PURPLE } from '../../renderer/styles';

/**
 * The "Continue AI Chat..." button below BrowseView's listing, for writing the
 * conversation's next prompt. Shown when AI is enabled and the folder holds an
 * AI conversation, except while one of its prompts is being edited: that prompt
 * is the next step then, and has its own "Ask AI" button.
 *
 * See: (ai_chat.md#continuing-a-conversation)
 * See: (USER_GUIDE.md#continuing-a-chat)
 */
function ContinueChatButton() {
  const aiEnabled = useAS(s => s.aiConfig.aiEnabled);
  const currentPath = useAS(s => s.currentPath);
  const loading = useAS(s => s.entriesLoading);
  const entries = useAS(s => s.currentEntries);

  const turns = listChatTurns(entries.map((e) => e.name));
  const promptPaths = turns.filter((t) => t.role === 'human').map((t) => joinPath(currentPath, t.name));
  // A derived boolean, not the items Map, which is replaced on every debounced keystroke.
  const editingPrompt = useAS(s => promptPaths.some((p) => s.items.get(p)?.editing ?? false));

  if (!aiEnabled || loading || turns.length === 0 || editingPrompt) return null;

  return (
    <div className="mt-4 px-2">
      <button
        type="button"
        data-testid="continue-ai-chat-button"
        onClick={() => continueAiChat(currentPath)}
        className={BUTTON_CLASS_SM_PURPLE}
        title="Write the next prompt of this conversation"
      >
        Continue AI Chat...
      </button>
    </div>
  );
}

export default ContinueChatButton;
