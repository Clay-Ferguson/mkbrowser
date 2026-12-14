import { useEffect, useRef, useState } from 'react';
import { api } from '../../renderer/api';
import { saveAiConfig } from '../../renderer/config';
import { runOp } from '../../renderer/runOp';
import { useAS } from '../../store';
import Dialog from './common/Dialog';
import CheckboxField from './common/CheckboxField';
import { BUTTON_CLASS_DLG_CANCEL, BUTTON_CLASS_DLG_RED } from '../../renderer/styles';

interface StreamingDialogProps {
  /** Dismiss (hide) the dialog. Does not touch the in-flight AI request — used
   *  once the response has finished, or after onCancel when stopping mid-stream. */
  onClose: () => void;
  /** Abort the in-flight AI stream on the backend (cancelAiStream). Does NOT
   *  close the dialog by itself; handleStop pairs it with onClose. */
  onCancel: () => void;
  /** Why the request failed, or null. Comes from the request's own result rather
   *  than a stream event, so that no failure can leave the dialog waiting. */
  error: string | null;
  /** Show the "Save Chain-of-Thought" checkbox. Off for AI Rewrite, which has
   *  no conversation to save the reasoning in. */
  offerSaveThinking: boolean;
}

/**
 * Live view of an in-flight AI request. On mount it subscribes to the AI stream
 * IPC events (content, thinking, tool-use, done) and renders the response
 * as it arrives, walking through pending → streaming → done/error
 * states that drive the title and footer button. While running, the footer shows
 * a "Stop" button (and ✕/Esc) that aborts the backend stream via onCancel before
 * closing; once finished those just close via onClose. For AI Chat the footer also
 * has the persistent "Save Chain-of-Thought" setting, which is applied when the
 * dialog closes, so it can be changed at any point until then. See appendText below for
 * why output is written to the DOM directly instead of through React state.
 *
 * See: (ai_chat.md#asking-the-ai)
 * See: (ai_chat.md#when-a-request-fails)
 * See: (ai_chat.md#saving-the-reasoning)
 * See: (USER_GUIDE.md#ai-chat)
 * See: (USER_GUIDE.md#saving-the-chain-of-thought)
 */
function StreamingDialog({ onClose, onCancel, error, offerSaveThinking }: StreamingDialogProps) {
  const saveChainOfThought = useAS(s => s.aiConfig.saveChainOfThought);
  const outputRef = useRef<HTMLPreElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [streamStatus, setStreamStatus] = useState<'pending' | 'streaming' | 'done'>('pending');
  const status = error === null ? streamStatus : 'error';
  const inThinkingRef = useRef(false);

  // Append streamed text by mutating the DOM directly rather than accumulating
  // it in React state. This is a deliberate exception to the declarative model:
  // AI responses arrive as many small, high-frequency chunks, and re-rendering a
  // continuously growing <pre> on every token causes noticeable jank. Appending a
  // text node (coalescing consecutive same-styled chunks into one span) keeps
  // streaming smooth. The trade-off is that this output lives outside React's
  // control, so nothing else should try to render into the same <pre>.
  const appendText = (text: string, className?: string) => {
    const output = outputRef.current;
    if (!output) return;

    // Get or create the current span
    const lastChild = output.lastElementChild as HTMLSpanElement | null;
    if (lastChild && lastChild.className === (className || '')) {
      lastChild.textContent += text;
    } else {
      const span = document.createElement('span');
      if (className) span.className = className;
      span.textContent = text;
      output.appendChild(span);
    }

    // Auto-scroll
    // See: (scroll_management.md#other-local-scrolls)
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  };

  // Subscribe to the AI stream IPC events exactly once, on mount. The handlers
  // only touch stable refs and state setters (and appendText, which itself only
  // reads refs), so there are no reactive dependencies — re-subscribing on every
  // render would tear down and re-add the IPC listeners and risk dropping chunks.
  useEffect(() => {
    const cleanups: (() => void)[] = [];

    cleanups.push(api.onAiStreamChunk((text) => {
      setStreamStatus((s) => s === 'pending' ? 'streaming' : s);
      if (inThinkingRef.current) {
        // Transition from thinking to content — add a visible gap
        inThinkingRef.current = false;
        const output = outputRef.current;
        if (output) {
          const divider = document.createElement('div');
          divider.className = 'my-4 border-t border-slate-600';
          output.appendChild(divider);
        }
      }
      appendText(text, 'text-green-300');
    }));

    cleanups.push(api.onAiStreamThinking((text) => {
      setStreamStatus((s) => s === 'pending' ? 'streaming' : s);
      if (!inThinkingRef.current) {
        // Add thinking header on first thinking chunk
        appendText('[Thinking]\n', 'text-slate-300 font-semibold');
        inThinkingRef.current = true;
      }
      appendText(text, 'text-slate-200');
    }));

    cleanups.push(api.onAiStreamTool((toolName, summary) => {
      const label = summary ? `🔧 ${toolName}: ${summary}\n` : `🔧 ${toolName}\n`;
      appendText(label, 'text-teal-400');
    }));

    cleanups.push(api.onAiStreamDone(() => {
      setStreamStatus('done');
    }));

    // Returns the useEffect cleanup (an unsubscribe): invokes each collected AI-stream unsubscribe fn to remove its IPC listener on unmount.
    return () => {
      cleanups.forEach((cleanup) => cleanup());
    };
  }, []);

  const handleSaveChainOfThoughtChange = (checked: boolean) => {
    runOp(() => saveAiConfig({ saveChainOfThought: checked }), 'Failed to save AI settings: ');
  };

  const handleStop = () => {
    onCancel();
    onClose();
  };

  // The header ✕ and Esc dismiss the dialog: once the response is finished they
  // simply close it; while it's still running they stop the stream first.
  const isFinished = status === 'done' || status === 'error';
  const handleDismiss = isFinished ? onClose : handleStop;

  return (
    <Dialog
      title={
        status === 'pending' ? 'Consulting the AI...' :
        status === 'streaming' ? 'Streaming AI Response...' :
        status === 'done' ? 'AI Answer' : 'Error'
      }
      onClose={handleDismiss}
      className="flex flex-col w-[80vw] h-[75vh] max-w-[900px] max-h-[85vh]"
    >
        {/* Content */}
        <div ref={containerRef} className="flex-1 overflow-y-auto p-4">
          {status === 'pending' && (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-slate-400">
              <svg role="img" aria-label="Loading" className="animate-spin w-10 h-10 text-teal-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
              <span className="text-sm">Sending your question to the AI — response will appear here shortly.</span>
            </div>
          )}
          {/* aria-live so screen readers announce text as it streams in. */}
          <pre ref={outputRef}
               aria-live="polite"
               aria-atomic="false"
               className="text-slate-200 text-sm font-mono whitespace-pre-wrap break-words leading-relaxed">
          </pre>
          {error !== null && (
            <p role="alert" data-testid="streaming-dialog-error" className="text-red-400 font-semibold mt-2">Error: {error}</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-4 py-3 border-t border-slate-700">
          {offerSaveThinking && (
            <div className="mr-auto">
              <CheckboxField
                label="Save Chain-of-Thought"
                checked={saveChainOfThought}
                onChange={handleSaveChainOfThoughtChange}
                testId="streaming-dialog-save-chain-of-thought"
              />
            </div>
          )}
          {status === 'streaming' || status === 'pending' ? (
            <button
              type="button"
              onClick={handleStop}
              className={BUTTON_CLASS_DLG_RED}
              data-testid="streaming-dialog-stop-button"
            >
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className={BUTTON_CLASS_DLG_CANCEL}
              data-testid="streaming-dialog-close-button"
            >
              Close
            </button>
          )}
        </div>
    </Dialog>
  );
}

export default StreamingDialog;
