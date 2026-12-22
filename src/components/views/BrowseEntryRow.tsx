import { memo } from 'react';
import type { FileEntry } from '../../global';
import FolderEntry from '../entries/FolderEntry';
import MarkdownEntry from '../entries/MarkdownEntry';
import GenericEntry from '../entries/GenericEntry';
import ImageEntry from '../entries/ImageEntry';
import TextEntry from '../entries/TextEntry';
import PDFEntry from '../entries/PDFEntry';
import BrokenLinkEntry from '../entries/BrokenLinkEntry';
import ErrorBoundary from '../ErrorBoundary';
import IndexInsertBar from '../IndexInsertBar';
import AttachFolderContents from './AttachFolderContents';
import { useAS } from '../../store';
import { isImageFile, isTextFile, isPdfFile } from '../../shared/fileTypes';
import { ATTACH_SUFFIX } from '../../shared/specialFiles';
import ImageAttachmentsLink from './ImageAttachmentsLink';
import { IMAGE_GRID_SPAN_FULL } from './imageGrid';

interface BrowseEntryRowProps {
  entry: FileEntry;
  /**
   * Position in the sorted listing the IndexInsertBar below this row inserts at:
   * just past this entry, or past its attach folder when the grid hides that
   * folder (`hiddenAttachPath`).
   */
  insertIndex: number;
  isFirst: boolean;
  isLast: boolean;
  /** Document Mode (the folder has an .INDEX.yaml): enables the move handlers. */
  hasIndexFile: boolean;
  /**
   * For an attach folder listed directly after the file that owns it, that
   * file's path: the folder is indented under it and shown only while the
   * owner is expanded. Null for every other row.
   *
   * See: (file_attachments.md#frontend-rendering-srccomponentsviewsbrowseviewtsx)
   */
  ownerPath: string | null;
  /**
   * Show an IndexInsertBar below this row (Document Mode, next row is not an attach folder).
   *
   * See: (file_attachments.md#frontend-rendering-srccomponentsviewsbrowseviewtsx)
   */
  showInsertBarAfter: boolean;
  /** Include the paste button in that IndexInsertBar (items are cut and can be pasted here). */
  showPasteHere: boolean;
  /** Image grid active and this is not an image: the row spans every grid column. */
  spanFull: boolean;
  /**
   * Image grid active and this is an image, so the row is one grid cell. Its
   * insert bar (Document Mode) and Attachments link then sit in flow,
   * right-justified below the image, instead of in the list's right gutter,
   * which here would overlap the next column.
   */
  gridCell: boolean;
  /**
   * Image grid active and this image owns an attach folder, which the grid
   * doesn't render: that folder's path, for the "Attachments" link below
   * the image that browses into it. Null for every other row.
   */
  hiddenAttachPath: string | null;
  allImages: FileEntry[];
  onNavigate: (path: string) => void;
  onRename: () => void;
  onDelete: () => void;
  onPasteIntoFolder: (folderPath: string) => void;
  onPasteAsAttachment: (filePath: string) => void;
  onPasteClipboardAsAttachment: (filePath: string) => void;
  onAttachFromFile: (filePath: string) => void;
  onCreateAttachment: (filePath: string) => void;
  onMoveEntry: (name: string, direction: 'up' | 'down') => void;
  onMoveEntryToEdge: (name: string, edge: 'top' | 'bottom') => void;
  onInsertFileAt: (insertIndex: number) => void;
  onInsertFolderAt: (insertIndex: number) => void;
  onPasteAt: (insertIndex: number) => void;
}

/**
 * One row of BrowseView's folder listing: the typed entry component for
 * `entry`, the attach-folder contents under an expanded owner, and (in
 * Document Mode) the IndexInsertBar that follows it.
 *
 * A module-level component, rather than inline JSX in BrowseView's `.map()`,
 * because the React Compiler doesn't memoize per `.map()` iteration: inlined,
 * every BrowseView render rebuilt every row's move/insert closures and
 * re-rendered every entry. Here each row builds its own handlers from stable
 * props, and memo() (below) skips rows whose props didn't change.
 *
 * See: (document_mode.md#insert-bars)
 * See: (file_attachments.md#frontend-rendering-srccomponentsviewsbrowseviewtsx)
 */
function BrowseEntryRow({
  entry, insertIndex, isFirst, isLast, hasIndexFile, ownerPath, showInsertBarAfter, showPasteHere, spanFull, gridCell, hiddenAttachPath, allImages,
  onNavigate, onRename, onDelete, onPasteIntoFolder,
  onPasteAsAttachment, onPasteClipboardAsAttachment, onAttachFromFile, onCreateAttachment,
  onMoveEntry, onMoveEntryToEdge, onInsertFileAt, onInsertFolderAt, onPasteAt,
}: BrowseEntryRowProps) {
  // Selected here rather than passed down, so expanding or collapsing a file
  // re-renders only the attach-folder row beneath it, not the whole listing.
  const parentExpanded = useAS(s => ownerPath === null || (s.items.get(ownerPath)?.isExpanded ?? false));

  // Document Mode Move Up/Down (and Ctrl+click to the top/bottom). See: (USER_GUIDE.md#editing-mode)
  const moveUp = hasIndexFile && !isFirst ? () => onMoveEntry(entry.name, 'up') : undefined;
  const moveDown = hasIndexFile && !isLast ? () => onMoveEntry(entry.name, 'down') : undefined;
  const moveToTop = hasIndexFile && !isFirst ? () => onMoveEntryToEdge(entry.name, 'top') : undefined;
  const moveToBottom = hasIndexFile && !isLast ? () => onMoveEntryToEdge(entry.name, 'bottom') : undefined;
  const isAttach = entry.name.endsWith(ATTACH_SUFFIX);
  const indentFolder = ownerPath !== null;
  // The three attach menu items are identical on every file type — the
  // `<file>.attach` convention is keyed off the whole filename, so an image or a
  // PDF owns attachments exactly as a Markdown file does. Spread as one group so
  // the listing can't drift into offering them on some rows but not others.
  // See: (file_attachments.md#one-set-of-handlers-every-file-type)
  const attachMenuHandlers = { onPasteClipboardAsAttachment, onAttachFromFile, onCreateAttachment };

  return (
    <div className={spanFull ? IMAGE_GRID_SPAN_FULL : undefined}>
      <ErrorBoundary label={entry.name} resetKeys={[entry.modifiedTime]}>
        {entry.isBrokenLink ? (
          <BrokenLinkEntry entry={entry} onDelete={onDelete} />
        ) : entry.isDirectory ? (
          <>
            {/* Folders are shown whenever their parent is expanded (attach folders included). */}
            {parentExpanded && (
              <FolderEntry entry={entry} onNavigate={onNavigate} onRename={onRename} onDelete={onDelete} onPasteIntoFolder={onPasteIntoFolder} onMoveUp={moveUp} onMoveDown={moveDown} onMoveToTop={moveToTop} onMoveToBottom={moveToBottom} isAttachFolder={isAttach} indentFolder={indentFolder} />
            )}
            {isAttach && entry.attachments && parentExpanded && (
              <AttachFolderContents
                entries={entry.attachments}
                level={1}
                onNavigate={onNavigate}
                onRename={onRename}
                onDelete={onDelete}
                onPasteIntoFolder={onPasteIntoFolder}
              />
            )}
          </>
        ) : entry.isMarkdown ? (
          <MarkdownEntry entry={entry} onRename={onRename} onDelete={onDelete} onMoveUp={moveUp} onMoveDown={moveDown} onMoveToTop={moveToTop} onMoveToBottom={moveToBottom} onPasteAsAttachment={onPasteAsAttachment} {...attachMenuHandlers} documentMode={hasIndexFile} />
        ) : isImageFile(entry.name) ? (
          <ImageEntry entry={entry} allImages={allImages} onRename={onRename} onDelete={onDelete} onMoveUp={moveUp} onMoveDown={moveDown} onMoveToTop={moveToTop} onMoveToBottom={moveToBottom} {...attachMenuHandlers} />
        ) : isTextFile(entry.name) ? (
          <TextEntry entry={entry} onRename={onRename} onDelete={onDelete} onMoveUp={moveUp} onMoveDown={moveDown} onMoveToTop={moveToTop} onMoveToBottom={moveToBottom} {...attachMenuHandlers} />
        ) : isPdfFile(entry.name) ? (
          <PDFEntry entry={entry} onRename={onRename} onDelete={onDelete} onMoveUp={moveUp} onMoveDown={moveDown} onMoveToTop={moveToTop} onMoveToBottom={moveToBottom} {...attachMenuHandlers} />
        ) : (
          <GenericEntry entry={entry} onRename={onRename} onDelete={onDelete} onMoveUp={moveUp} onMoveDown={moveDown} onMoveToTop={moveToTop} onMoveToBottom={moveToBottom} {...attachMenuHandlers} />
        )}
      </ErrorBoundary>
      {gridCell ? (
        (showInsertBarAfter || hiddenAttachPath !== null) && (
          <div className="flex justify-end items-center gap-2 px-1">
            {hiddenAttachPath !== null && <ImageAttachmentsLink attachPath={hiddenAttachPath} onNavigate={onNavigate} />}
            {showInsertBarAfter && (
              <IndexInsertBar
                inline
                onInsertFile={() => onInsertFileAt(insertIndex)}
                onInsertFolder={() => onInsertFolderAt(insertIndex)}
                onPaste={showPasteHere ? () => onPasteAt(insertIndex) : undefined}
              />
            )}
          </div>
        )
      ) : showInsertBarAfter && (
        <IndexInsertBar
          onInsertFile={() => onInsertFileAt(insertIndex)}
          onInsertFolder={() => onInsertFolderAt(insertIndex)}
          onPaste={showPasteHere ? () => onPasteAt(insertIndex) : undefined}
        />
      )}
    </div>
  );
}

// memo() is justified under the DEVELOPER_GUIDE rule (one per row of a large
// .map() list) because every prop is stable: `entry` keeps its identity until
// the listing reloads, the flags (including `spanFull`, `gridCell`, `insertIndex` and `hiddenAttachPath`) are primitives, `allImages` is a shared
// constant on every non-image row (see BrowseEntryList), and every handler is compiled in BrowseView/App on inputs that
// change only on navigation or a listing change. So a BrowseView render for
// anything else (selection summary, menus, dialogs) skips every row.
export default memo(BrowseEntryRow);
