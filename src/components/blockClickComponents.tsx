import { createContext, useContext } from 'react';
import type { Components, ExtraProps } from 'react-markdown';
import { LinkIcon } from '@heroicons/react/24/outline';
import { BUTTON_CLASS_HEADING_LINK } from '../renderer/styles';
import { pressStartedOnScrollbar } from '../renderer/scrollbarPress';
import { formatHeadingLink, getPathRelativeToDir } from '../renderer/linkUtil';
import { isPathInside } from '../renderer/pathUtil';
import { MarkdownEntryContext } from './markdownEntryContext';
import { setAppError, setAppMessage, useAS } from '../store';
import { logger } from '../shared/logUtil';

type EditClickHandler = (goToLine?: number) => void | Promise<void>;

/**
 * Supplies the edit-click handler and column line offset to the block-click
 * components. Passing these via context (rather than closing over them in a
 * per-render factory) keeps the component *types* module-stable, so React
 * reconciles block elements in place instead of remounting the whole subtree
 * on every render.
 */
export const BlockClickContext = createContext<{ onEditClick: EditClickHandler; lineOffset: number }>({
  onEditClick: () => {},
  lineOffset: 0,
});

type HeadingTag = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
type BlockTag = 'p' | HeadingTag | 'blockquote' | 'li';
type BlockProps<Tag extends BlockTag> = React.JSX.IntrinsicElements[Tag] & ExtraProps;

/**
 * Whether a mouseup on rendered content is a click-to-edit, applying the guards every
 * click-to-edit target shares (the block elements below, and the front-matter object card in
 * MarkdownEntry). Module-level, so it is a plain function the React Compiler leaves alone.
 */
export function isEditClick(e: React.MouseEvent): boolean {
  // Only the left button initiates editing; right-click must fall through
  // so the native context menu (Copy, etc.) can appear.
  if (e.button !== 0) return false;
  if ((e.target as HTMLElement).closest('a, button, input')) return false;

  // A scrollable descendant (e.g. an overflowing fenced code block inside a list item
  // or blockquote) bubbles its scrollbar presses up to here; using the scrollbar isn't
  // a click-to-edit. Deliberately not stopPropagation'd — the entry content area runs
  // the same check, so the press is ignored there too.
  if (pressStartedOnScrollbar()) return false;

  // this check for a selection is required to be able to allow the users to click and drag the mouse to
  // select a region of text to copy, because without this check it would immediately assume that if
  // you're even clicking to make a selection it would execute the click handler and we don't want that
  // if the user is trying to simply select some text
  return !window.getSelection()?.toString();
}

/**
 * Returns a mouseup handler that opens the editor at `line` (the source line within the current
 * column; the column's offset is added here). Shared by the block elements below and by fenced
 * code blocks (CustomPre), so every click-to-edit target applies the same guards (isEditClick).
 * `line` may instead be a function of the click, for blocks that resolve the exact line under
 * the mouse (a code block spans many source lines).
 */
export function useBlockEditClick(line: number | ((e: React.MouseEvent<HTMLElement>) => number)) {
  const { onEditClick, lineOffset } = useContext(BlockClickContext);

  return (e: React.MouseEvent<HTMLElement>) => {
    if (!isEditClick(e)) return;
    e.stopPropagation();
    void onEditClick((typeof line === 'function' ? line(e) : line) + lineOffset);
  };
}

/**
 * Renders `tag` with a mouseup handler that opens the editor at the block's
 * source line. The per-tag components below are thin top-level wrappers around
 * this (rather than products of a factory) so the React Compiler compiles them.
 */
function BlockElement<Tag extends BlockTag>({ tag, node, children, ...props }: BlockProps<Tag> & { tag: Tag }) {
  const Component = tag as React.ElementType;
  const handleMouseUp = useBlockEditClick(node?.position?.start.line ?? 0);
  return <Component {...props} onMouseUp={handleMouseUp}>{children}</Component>;
}

/**
 * Copies `link` to the clipboard and confirms it (or reports the failure) in App's
 * message dialog. Module-level, so it is a plain function the React Compiler leaves alone.
 *
 * See: (USER_GUIDE.md#inserting-links-to-other-files)
 */
function copyHeadingLink(link: string): void {
  navigator.clipboard.writeText(link)
    .then(() => setAppMessage({ title: 'Link Copied', message: `Copied to clipboard:\n\n${link}` }))
    .catch((err: unknown) => {
      logger.warn('[blockClickComponents] Failed to copy heading link:', err);
      setAppError('Failed to copy the link to the clipboard.');
    });
}

/**
 * A heading block that, besides click-to-edit, shows a chain-link icon on hover which copies
 * a Markdown link to the heading — `[Heading Text]( docs/file.md#heading-slug )`: the file's
 * path relative to the browsing root (the breadcrumb's Home folder) plus the heading's slug
 * (the id rehype-slug assigns). "Paste Link" in the editor turns it into a link relative to
 * the file it is pasted into. Files outside the root (e.g. the bundled User Guide in
 * HelpView) have no such path, so they render as plain block elements with no icon.
 *
 * See: (USER_GUIDE.md#inserting-links-to-other-files)
 */
function BlockHeading<Tag extends HeadingTag>({ tag, children, className, ...props }: BlockProps<Tag> & { tag: Tag }) {
  const entryPath = useContext(MarkdownEntryContext);
  const rootPath = useAS(s => s.rootPath);
  const slug = props.id;

  if (!slug || !entryPath || !rootPath || !isPathInside(rootPath, entryPath)) {
    return <BlockElement tag={tag} className={className} {...props}>{children}</BlockElement>;
  }

  const handleCopyClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    // The button holds only an SVG, so the heading's textContent is just the heading text.
    const headingText = (e.currentTarget.parentElement?.textContent ?? '').trim();
    copyHeadingLink(formatHeadingLink(headingText, getPathRelativeToDir(rootPath, entryPath), slug));
  };

  return (
    <BlockElement tag={tag} {...props} className={className ? `${className} group/heading` : 'group/heading'}>
      {children}
      <button
        type="button"
        className={BUTTON_CLASS_HEADING_LINK}
        title="Copy link to this heading"
        aria-label="Copy link to this heading"
        onClick={handleCopyClick}
        // The parent entry enters edit mode on mouseup (MarkdownEntry.tsx), not click,
        // so the button has to stop that event specifically.
        onMouseUp={(e) => e.stopPropagation()}
      >
        {/* em-sized so the icon scales with the heading level, but never below 18px */}
        <LinkIcon className="size-[max(0.75em,18px)]" />
      </button>
    </BlockElement>
  );
}

function BlockP(props: BlockProps<'p'>) { return <BlockElement tag="p" {...props} />; }
function BlockH1(props: BlockProps<'h1'>) { return <BlockHeading tag="h1" {...props} />; }
function BlockH2(props: BlockProps<'h2'>) { return <BlockHeading tag="h2" {...props} />; }
function BlockH3(props: BlockProps<'h3'>) { return <BlockHeading tag="h3" {...props} />; }
function BlockH4(props: BlockProps<'h4'>) { return <BlockHeading tag="h4" {...props} />; }
function BlockH5(props: BlockProps<'h5'>) { return <BlockHeading tag="h5" {...props} />; }
function BlockH6(props: BlockProps<'h6'>) { return <BlockHeading tag="h6" {...props} />; }
function BlockBlockquote(props: BlockProps<'blockquote'>) { return <BlockElement tag="blockquote" {...props} />; }
function BlockLi(props: BlockProps<'li'>) { return <BlockElement tag="li" {...props} />; }

/**
 * react-markdown custom components for block-level elements. Clicking any of
 * them calls the context's onEditClick with the source line number so
 * CodeMirror opens with the cursor already positioned at the clicked block.
 *
 * Clicks on links, buttons, or inputs are ignored so their default behaviour
 * is preserved. stopPropagation prevents the article-level double-click handler
 * from firing redundantly.
 */
export const blockClickComponents: Partial<Components> = {
  p: BlockP,
  h1: BlockH1,
  h2: BlockH2,
  h3: BlockH3,
  h4: BlockH4,
  h5: BlockH5,
  h6: BlockH6,
  blockquote: BlockBlockquote,
  li: BlockLi,
};
