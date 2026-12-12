import { useEffect, useRef, useState } from 'react';
import type { ExtraProps } from 'react-markdown';
import { ClipboardDocumentIcon, ClipboardDocumentCheckIcon } from '@heroicons/react/24/outline';
import { logger } from '../shared/logUtil';
import { nodeToString } from '../renderer/reactUtil';
import { BUTTON_CLASS_CODE_COPY } from '../renderer/styles';
import { useBlockEditClick } from './blockClickComponents';

type Position = NonNullable<ExtraProps['node']>['position'];

/**
 * The source line of the code block's first content line. A fenced block's position spans its
 * ``` fences too, so its content starts one line below; an indented block has no fences, so
 * its position spans exactly its content lines.
 */
function firstContentLine(position: Position, codeText: string): number {
  if (!position) return 0;
  const spanLines = position.end.line - position.start.line + 1;
  const contentLines = codeText.split('\n').length;
  return spanLines > contentLines ? position.start.line + 1 : position.start.line;
}

/**
 * The 0-based line of the code block's content under the mouse: the number of line breaks in
 * the code's text before the clicked point. 0 when the point doesn't resolve into the code's
 * text (a Mermaid diagram is an SVG; the press may land on the block's padding).
 * Module-level, so it is a plain function the React Compiler leaves alone.
 */
function clickedLineWithinCode(container: HTMLElement, clientX: number, clientY: number): number {
  const code = container.querySelector('code');
  const caret = document.caretPositionFromPoint(clientX, clientY);
  if (!code || !caret || !code.contains(caret.offsetNode)) return 0;
  const range = document.createRange();
  range.setStart(code, 0);
  range.setEnd(caret.offsetNode, caret.offset);
  return range.toString().split('\n').length - 1;
}

/**
 * Custom <pre> renderer for react-markdown that adds a copy-to-clipboard button.
 *
 * For language-tagged blocks, CustomCode/SyntaxHighlighter already renders its own
 * container, so this component wraps it in a relative-positioned div and overlays
 * the copy button without duplicating the <pre> tag. Mermaid blocks suppress the
 * copy button since the diagram is an SVG, not copyable source text. Plain (untagged)
 * pre blocks get a normal <pre> with the copy button overlaid.
 *
 * Clicking the block opens the editor with the cursor on the source line that was clicked,
 * like the other block elements (blockClickComponents.tsx); stopping the mouseup there also
 * keeps an enclosing list item or blockquote from claiming the click with its own first line.
 */
// `node` is react-markdown's internal hast node; destructure it out so it isn't
// spread onto the DOM <pre> element (React warns on unknown DOM props).
export default function CustomPre({ children, node, ...props }: React.HTMLAttributes<HTMLPreElement> & ExtraProps) {
  const [copied, setCopied] = useState(false);
  // Pending "Copied!" reset, tracked so a repeat click restarts the 2s window (instead of
  // the earlier click's timer cutting it short) and so unmount cancels it.
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(copiedTimerRef.current), []);

  const codeElement = children as React.ReactElement;
  const codeProps = codeElement?.props as { className?: string; children?: React.ReactNode } | undefined;
  const languageMatch = /language-(\w+)/.exec(codeProps?.className || '');
  const language = languageMatch?.[1] ?? '';
  const hasLanguage = !!languageMatch;
  const isMermaid = language === 'mermaid';
  // The block's source text: what the copy button copies.
  const codeText = nodeToString(codeProps?.children).replace(/\n$/, '');

  const contentStartLine = firstContentLine(node?.position, codeText);
  const handleMouseUp = useBlockEditClick((e) =>
    contentStartLine + clickedLineWithinCode(e.currentTarget, e.clientX, e.clientY));

  // Writes the block's source text to the clipboard.
  // Stops propagation so the click doesn't bubble to the parent entry and trigger edit mode.
  const handleCopy = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    void (async () => {
      try {
        await navigator.clipboard.writeText(codeText);
        setCopied(true);
        clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        logger.error('Failed to copy:', err);
      }
    })();
  };

  const copyButton = (
    <button
      type="button"
      onClick={handleCopy}
      // The parent entry enters edit mode on mouseup (MarkdownEntry.tsx), not click,
      // so the copy button has to stop that event specifically.
      onMouseUp={(e) => e.stopPropagation()}
      className={BUTTON_CLASS_CODE_COPY}
      title={copied ? 'Copied!' : 'Copy code'}
    >
      {copied ? (
        <ClipboardDocumentCheckIcon className="w-4 h-4 text-green-400" />
      ) : (
        <ClipboardDocumentIcon className="w-4 h-4" />
      )}
    </button>
  );

  if (hasLanguage) {
    return (
      <div className="relative group/code not-prose mb-4" onMouseUp={handleMouseUp}>
        {children}
        {!isMermaid && copyButton}
      </div>
    );
  }

  return (
    <div className="relative group/code" onMouseUp={handleMouseUp}>
      <pre {...props}>{children}</pre>
      {copyButton}
    </div>
  );
}
