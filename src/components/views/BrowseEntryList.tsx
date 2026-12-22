import { useShallow } from 'zustand/react/shallow';
import IndexInsertBar from '../IndexInsertBar';
import BrowseEntryRow from './BrowseEntryRow';
import EmptyFolderNotice from './EmptyFolderNotice';
import { useAS, getCutPaths } from '../../store';
import { isImageEntry } from '../../shared/fileTypes';
import { ATTACH_SUFFIX } from '../../shared/specialFiles';
import { listingTimes, sortListing } from './browseListing';
import { IMAGE_GRID_SPAN_FULL, imageGridClass, isImageGridActive } from './imageGrid';
import type { FileEntry } from '../../global';

// Shared by every non-image row: `allImages` is rebuilt whenever the sorted
// listing is (a cut/uncut, a saved file's new times), and handing that fresh
// array to every memo()'d BrowseEntryRow re-rendered the whole listing. Only
// image rows read it (for the fullscreen viewer's prev/next).
const NO_IMAGES: FileEntry[] = [];

interface BrowseEntryListProps {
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
 * BrowseView's folder listing: the loading and empty states, and otherwise
 * the current folder's entries — sorted by {@link sortListing}, cut entries
 * hidden — as one BrowseEntryRow each, plus the leading IndexInsertBar in
 * Document Mode. With `imageCols > 1` the list is a CSS grid in which images
 * sit side by side and every other entry is full-width; in Document Mode each
 * image cell then carries its own insert bar, right-justified below the image.
 *
 * See: (document_mode.md#insert-bars)
 * See: (file_attachments.md#frontend-rendering-srccomponentsviewsbrowseviewtsx)
 */
function BrowseEntryList({
  onNavigate, onRename, onDelete, onPasteIntoFolder,
  onPasteAsAttachment, onPasteClipboardAsAttachment, onAttachFromFile, onCreateAttachment,
  onMoveEntry, onMoveEntryToEdge, onInsertFileAt, onInsertFolderAt, onPasteAt,
}: BrowseEntryListProps) {
  // Deliberately no `useAS(s => s.items)`: the Map is replaced on every items
  // write (each debounced keystroke in an inline editor), and subscribing to it
  // re-rendered the whole listing. These are narrow derived values instead.
  const entries = useAS(s => s.currentEntries);
  const loading = useAS(s => s.entriesLoading);
  const hasIndexFile = useAS(s => s.hasIndexFile);
  const sortOrder = useAS(s => s.settings.sortOrder);
  const foldersOnTop = useAS(s => s.settings.foldersOnTop);
  const imageCols = useAS(s => s.settings.imageCols);
  const cutPaths = useAS(s => getCutPaths(s.items));
  const times = useAS(useShallow(s => listingTimes(s.items, entries)));

  const sortedEntries = sortListing(entries, times, cutPaths, hasIndexFile, sortOrder, foldersOnTop);
  const allImages = sortedEntries.filter(isImageEntry);
  // Offered whenever anything is cut — including items cut from this same
  // document, where the paste moves them to that position (a reorder).
  const showPasteHere = hasIndexFile && cutPaths.size > 0;
  const gridActive = isImageGridActive(imageCols);
  // Document Mode reserves a right-hand gutter for the full-width rows' insert
  // bars; it widens while the insert bars carry a third (paste) button.
  const gutterClass = hasIndexFile ? (showPasteHere ? 'pr-20' : 'pr-12') : '';

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-slate-400">Loading...</div>
      </div>
    );
  }

  if (sortedEntries.length === 0) {
    return <EmptyFolderNotice />;
  }

  // Note: The 'div+div' stuff below is: Adjacent sibling divs overlap by 1px so neighboring borders collapse into a single line.
  // A single unified branch is used (rather than a `hasIndexFile ? A : B` ternary) so the outer element stays a stable
  // <div> when hasIndexFile flips on load — that lets React reconcile the keyed children instead of unmounting/remounting
  // the whole entry list (the remount storm was tripping React's max-update-depth). Index-only bits (move handlers,
  // IndexInsertBars, attach-folder gating) are computed conditionally inside BrowseEntryRow.
  return (
    <div className={gridActive ? `${imageGridClass(imageCols)} ${gutterClass}` : hasIndexFile ? gutterClass : '[&>div+div]:-mt-px'}>
      {hasIndexFile && !sortedEntries[0]?.name.endsWith(ATTACH_SUFFIX) && (
        // In the grid the leading bar must take a whole row, not an image's cell.
        <div className={gridActive ? IMAGE_GRID_SPAN_FULL : undefined}>
          <IndexInsertBar
            onInsertFile={() => onInsertFileAt(0)}
            onInsertFolder={() => onInsertFolderAt(0)}
            onPaste={showPasteHere ? () => onPasteAt(0) : undefined}
          />
        </div>
      )}
      {sortedEntries.map((entry, idx) => {
        const prevEntry = sortedEntries[idx - 1];
        // An attach folder listed right after the file that owns it is
        // indented under that file and shown only while it is expanded.
        const isOwnedAttach = entry.name.endsWith(ATTACH_SUFFIX) && prevEntry?.name === entry.name.slice(0, -ATTACH_SUFFIX.length);
        const isImage = isImageEntry(entry);
        // In the grid, an image's attach folder would be a full-width row that
        // breaks the image run (and, even collapsed, an empty wrapper that still
        // takes a grid cell), so it isn't rendered; the image links to it instead.
        if (gridActive && isOwnedAttach && prevEntry && isImageEntry(prevEntry)) {
          return null;
        }
        const nextEntry = sortedEntries[idx + 1];
        const hiddenAttachPath = gridActive && isImage && nextEntry?.name === `${entry.name}${ATTACH_SUFFIX}` ? nextEntry.path : null;
        // The last listing position this row covers: an image whose attach
        // folder the grid hides stands in for that folder too, so its insert
        // bar inserts after the folder (never between a file and its folder).
        const lastIdx = hiddenAttachPath !== null ? idx + 1 : idx;
        const afterEntry = sortedEntries[lastIdx + 1];
        return (
          <BrowseEntryRow
            key={entry.path}
            entry={entry}
            insertIndex={lastIdx + 1}
            isFirst={idx === 0}
            isLast={idx === sortedEntries.length - 1}
            hasIndexFile={hasIndexFile}
            ownerPath={isOwnedAttach && prevEntry ? prevEntry.path : null}
            showInsertBarAfter={hasIndexFile && !afterEntry?.name.endsWith(ATTACH_SUFFIX)}
            showPasteHere={showPasteHere}
            spanFull={gridActive && !isImage}
            gridCell={gridActive && isImage}
            hiddenAttachPath={hiddenAttachPath}
            allImages={isImage ? allImages : NO_IMAGES}
            onNavigate={onNavigate}
            onRename={onRename}
            onDelete={onDelete}
            onPasteIntoFolder={onPasteIntoFolder}
            onPasteAsAttachment={onPasteAsAttachment}
            onPasteClipboardAsAttachment={onPasteClipboardAsAttachment}
            onAttachFromFile={onAttachFromFile}
            onCreateAttachment={onCreateAttachment}
            onMoveEntry={onMoveEntry}
            onMoveEntryToEdge={onMoveEntryToEdge}
            onInsertFileAt={onInsertFileAt}
            onInsertFolderAt={onInsertFolderAt}
            onPasteAt={onPasteAt}
          />
        );
      })}
    </div>
  );
}

export default BrowseEntryList;
