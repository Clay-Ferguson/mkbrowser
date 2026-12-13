import { useRef, useState } from 'react';
import { Bars3Icon, TrashIcon, ArrowUpIcon, ArrowDownIcon, ArrowLeftEndOnRectangleIcon, ViewfinderCircleIcon } from '@heroicons/react/24/outline';
import { api } from '../../../renderer/api';
import { getParentPath, getFileName, joinPath } from '../../../renderer/pathUtil';
import { BUTTON_CLASS_NORMAL, BUTTON_CLASS_RED, BUTTON_CLASS_BLUE, HOVER_REVEAL, HOVER_REVEAL_PINNED } from '../../../renderer/styles';
import { toggleBookmark, addBookmark, useAS, revealInTree, setHighlightItem, setBrowseFile } from '../../../store';
import BookmarkDialog from '../../dialogs/BookmarkDialog';
import ConfirmDialog from '../../dialogs/ConfirmDialog';
import AlertDialog from '../../dialogs/AlertDialog';
import EntryPopupMenu from '../../menus/EntryPopupMenu';
import type { AttachMenuProps } from './types';
import { saveSettings } from '../../../renderer/config';
import { makeFolderForFileOp, removePropertiesFromFile } from '../../../renderer/fileOpsUtil';
import { openSymlinkTarget } from '../../../renderer/symlinkOps';
import { runOp } from '../../../renderer/runOp';
import { isMarkdownFile } from '../../../shared/fileTypes';

interface EntryActionBarProps {
  /** Full path of the entry */
  path: string;
  /** Whether the item is bookmarked */
  isBookmarked: boolean;
  /** Whether delete is in progress */
  deleting: boolean;
  /** Handler to show delete confirmation */
  onDeleteClick: (e?: React.MouseEvent) => void;
  /** Move up in .INDEX.yaml (only provided in indexed mode; undefined hides the button) */
  onMoveUp?: () => void;
  /** Move down in .INDEX.yaml (only provided in indexed mode; undefined hides the button) */
  onMoveDown?: () => void;
  /** Move to top of .INDEX.yaml (Ctrl+Move Up) */
  onMoveToTop?: () => void;
  /** Move to bottom of .INDEX.yaml (Ctrl+Move Down) */
  onMoveToBottom?: () => void;
  /** Extra className for the container */
  className?: string;
  /** When true, hides the "Reveal in folder tree" button */
  isAttachment?: boolean;
  /**
   * When provided (only in the AI Chat tab), shows a "Show in Browse View" button in
   * place of "Reveal in folder tree" — the two are too similar to be worth showing both
   */
  onShowInBrowseView?: () => void;
  /** When provided, adds a menu item that pastes clipboard content as an attachment */
  onPasteClipboardAsAttachment?: () => void;
  /** When provided, adds a menu item that attaches a file chosen with the OS file picker */
  onAttachFromFile?: () => void;
  /** When provided, adds a menu item that creates a new empty Markdown attachment and edits it */
  onCreateAttachment?: () => void;
  /** Whether this entry is a folder (affects bookmark default name) */
  isFolder?: boolean;
  /** A symbolic link's absolute target (FileEntry.linkTarget); when set, the menu gets "Open Symlink" */
  linkTarget?: string;
}

/**
 * Reusable action button bar rendered on hover over an entry. Shows icon
 * buttons for: delete, reveal in folder tree (replaced by "Show in Browse View"
 * when onShowInBrowseView is provided), and move up/down (only in
 * indexed/document mode, when the move handlers are provided), plus a trailing
 * hamburger button opening EntryPopupMenu — which holds the remaining actions
 * (open symlink for a link, open with OS app, view file, bookmark, make folder, remove properties
 * for a Markdown file, copy path, and the three "Attach:" items) as text items, so the hover bar doesn't grow unbounded.
 *
 * See: (file_attachments.md#entry-menu-the-three-attach-items-srccomponentsmenusentrypopupmenutsx)
 * See: (USER_GUIDE.md#delete)
 * See: (USER_GUIDE.md#editing-mode)
 * See: (popup_menus.md#menus-inside-clickable-rows)
 */
export function EntryActionBar({
  path,
  isBookmarked,
  deleting,
  onDeleteClick,
  onMoveUp,
  onMoveDown,
  onMoveToTop,
  onMoveToBottom,
  className = '',
  isAttachment = false,
  onShowInBrowseView,
  onPasteClipboardAsAttachment,
  onAttachFromFile,
  onCreateAttachment,
  isFolder = false,
  linkTarget,
}: EntryActionBarProps) {
  // The "Reveal in folder tree" button is hidden when the tree panel is. See: (index_tree.md#revealing-a-path)
  const indexTreeHidden = useAS(s => s.settings.indexTreeWidth === 'hidden');
  // In single-file browsing mode this exact file is already the one on screen,
  // so the "View File" button would be a no-op — hide it. Computed inside the
  // selector so only this row re-renders when the browsed file changes.
  // See: (single_file_browsing.md#why-browsefilemode)
  const isViewingThisFile = useAS(s => s.browseFileName !== null && joinPath(s.currentPath, s.browseFileName) === path);
  const [showBookmarkDialog, setShowBookmarkDialog] = useState(false);
  // Open flag and anchor for the hamburger "More actions" menu (EntryPopupMenu). See: (popup_menus.md#step-2-add-the-trigger-button-and-menu-to-the-parent-component)
  const [showMenu, setShowMenu] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  // The per-file "Remove Properties" flow: confirm, then an alert only if something
  // went wrong — the same dialogs BrowseView shows for the toolbar's selection-based version.
  const [showRemovePropsConfirm, setShowRemovePropsConfirm] = useState(false);
  const [removePropsResult, setRemovePropsResult] = useState<string | null>(null);

  // Removing a bookmark is immediate; adding one opens a dialog so the user can give it a name.
  // See: (USER_GUIDE.md#adding-a-bookmark)
  const handleBookmarkClick = () => {
    if (isBookmarked) {
      toggleBookmark(path);
      saveSettings();
    } else {
      setShowBookmarkDialog(true);
    }
  };

  const handleBookmarkSave = (name: string) => {
    setShowBookmarkDialog(false);
    addBookmark(path, name, isFolder);
    saveSettings();
  };

  const handleBookmarkCancel = () => {
    setShowBookmarkDialog(false);
  };

  const handleOpenExternal = () => {
    void api.openExternal(path);
  };

  // Switch to single-file browsing of this file — the same effect as clicking
  // the file's row in the index tree (see IndexTreeView's handleNodeClick).
  // See: (single_file_browsing.md#why-browsefilemode)
  const handleViewFile = () => {
    setHighlightItem(path);
    setBrowseFile(getParentPath(path), getFileName(path));
  };

  // Clears this one file's front matter (except id), ignoring the checkbox selection.
  const performRemoveProperties = () => {
    setShowRemovePropsConfirm(false);
    runOp(async () => {
      await removePropertiesFromFile(path, setRemovePropsResult);
    }, 'Failed to remove properties: ', setRemovePropsResult);
  };

  // "Open Symlink": opens the link's original in the browse view, as the tree's item does.
  // See: (USER_GUIDE.md#opening-a-links-original)
  const handleOpenSymlink = linkTarget
    ? () => openSymlinkTarget(getFileName(path), linkTarget, isFolder)
    : undefined;

  return (
    <>
    {showBookmarkDialog && (
      <BookmarkDialog
        path={path}
        isFolder={isFolder}
        onSave={handleBookmarkSave}
        onCancel={handleBookmarkCancel}
      />
    )}
    {/* Propagation stopped for the same reason as the popup menu below: these
        render inside the entry header, whose click handlers must not see them. */}
    {(showRemovePropsConfirm || removePropsResult !== null) && (
      <div
        className="contents"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
      >
        {showRemovePropsConfirm && (
          <ConfirmDialog
            message={`Remove all front matter properties (except id) from "${getFileName(path)}"?`}
            onConfirm={performRemoveProperties}
            onCancel={() => setShowRemovePropsConfirm(false)}
          />
        )}
        {removePropsResult !== null && (
          <AlertDialog
            preserveWhitespace
            title="Remove Properties"
            message={removePropsResult}
            onClose={() => setRemovePropsResult(null)}
          />
        )}
      </div>
    )}
    <div data-testid="entry-action-bar" className={`flex items-center gap-1 ${className}`}>
      {/* While the popup menu is open the bar stays visible even if the pointer
          leaves the entry — otherwise the menu's own anchor would fade out from
          under it. */}
      <div className={`${showMenu ? HOVER_REVEAL_PINNED : HOVER_REVEAL} flex items-center gap-1`}>
      <button
        type="button"
        onClick={onDeleteClick}
        disabled={deleting}
        className={BUTTON_CLASS_RED}
        title="Delete"
        data-testid="entry-delete-button"
      >
        <TrashIcon className="w-5 h-5" />
      </button>
      {onShowInBrowseView && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onShowInBrowseView();
          }}
          className={BUTTON_CLASS_BLUE}
          title="Show in Browse View"
          data-testid="show-in-browser-button"
        >
          <ArrowLeftEndOnRectangleIcon className="w-5 h-5" />
        </button>
      )}
      {!onShowInBrowseView && !isAttachment && !indexTreeHidden && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            revealInTree(path);
          }}
          className={BUTTON_CLASS_BLUE}
          title="Reveal in folder tree"
          data-testid="entry-reveal-button"
        >
          <ViewfinderCircleIcon className="w-5 h-5" />
        </button>
      )}
      {onMoveUp && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (e.ctrlKey && onMoveToTop) {
              onMoveToTop();
            } else {
              onMoveUp();
            }
          }}
          className={BUTTON_CLASS_NORMAL}
          title="Move up (Ctrl: move to top)"
          data-testid="entry-move-up-button"
        >
          <ArrowUpIcon className="w-5 h-5" />
        </button>
      )}
      {onMoveDown && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (e.ctrlKey && onMoveToBottom) {
              onMoveToBottom();
            } else {
              onMoveDown();
            }
          }}
          className={BUTTON_CLASS_NORMAL}
          title="Move down (Ctrl: move to bottom)"
          data-testid="entry-move-down-button"
        >
          <ArrowDownIcon className="w-5 h-5" />
        </button>
      )}
      {/* Always last: the overflow menu for actions without a dedicated icon. */}
      <button
        ref={menuButtonRef}
        type="button"
        onClick={(e) => { e.stopPropagation(); setShowMenu(prev => !prev); }}
        className={BUTTON_CLASS_NORMAL}
        title="More actions"
        aria-label="More actions"
        data-testid="entry-menu-button"
      >
        <Bars3Icon className="w-5 h-5" />
      </button>
      </div>
    </div>
    {/* Rendered outside the hover-fade wrapper (a display:contents pass-through,
        so it adds no layout) and with propagation stopped, so menu clicks don't
        reach the entry header's context-menu/expand handlers. */}
    {showMenu && (
      <div
        className="contents"
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
      >
        <EntryPopupMenu
          anchorRef={menuButtonRef}
          onClose={() => setShowMenu(false)}
          onOpenSymlink={handleOpenSymlink}
          onOpenExternal={handleOpenExternal}
          onViewFile={isFolder || isViewingThisFile ? undefined : handleViewFile}
          onPasteClipboardAsAttachment={onPasteClipboardAsAttachment}
          onAttachFromFile={onAttachFromFile}
          onCreateAttachment={onCreateAttachment}
          onMakeFolder={isFolder ? undefined : () => { void makeFolderForFileOp(path); }}
          onRemoveProperties={!isFolder && isMarkdownFile(getFileName(path)) ? () => setShowRemovePropsConfirm(true) : undefined}
          onCopyPath={() => void navigator.clipboard.writeText(path)}
          isBookmarked={isBookmarked}
          onToggleBookmark={handleBookmarkClick}
        />
      </div>
    )}
    </>
  );
}

/**
 * Binds an entry's {@link AttachMenuProps} — which take the owning file's path, since
 * one set of handlers (attachmentOp.ts, wired in by BrowseView) serves the whole listing — to the zero-argument
 * form EntryActionBar passes down to its menu. Every file entry spreads the result
 * into its EntryActionBar, so the three items behave identically on Markdown, image,
 * text, PDF and generic rows, and a handler left out by the caller stays undefined
 * (which hides that menu item).
 *
 * A plain module-level function rather than a hook: the React Compiler doesn't
 * compile these, and the entry components call it during render.
 *
 * See: (file_attachments.md#one-set-of-handlers-every-file-type)
 */
export function bindAttachMenu(
  path: string,
  { onPasteClipboardAsAttachment, onAttachFromFile, onCreateAttachment }: AttachMenuProps
) {
  return {
    onPasteClipboardAsAttachment: onPasteClipboardAsAttachment && (() => onPasteClipboardAsAttachment(path)),
    onAttachFromFile: onAttachFromFile && (() => onAttachFromFile(path)),
    onCreateAttachment: onCreateAttachment && (() => onCreateAttachment(path)),
  };
}
