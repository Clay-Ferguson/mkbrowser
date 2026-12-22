import type { FileEntry } from '../../global';
import FolderEntry from '../entries/FolderEntry';
import MarkdownEntry from '../entries/MarkdownEntry';
import GenericEntry from '../entries/GenericEntry';
import ImageEntry from '../entries/ImageEntry';
import TextEntry from '../entries/TextEntry';
import PDFEntry from '../entries/PDFEntry';
import BrokenLinkEntry from '../entries/BrokenLinkEntry';
import ErrorBoundary from '../ErrorBoundary';
import ImageAttachmentsLink from './ImageAttachmentsLink';
import { IMAGE_GRID_SPAN_FULL, imageGridClass } from './imageGrid';
import { getCutPaths, useAS } from '../../store';
import { isImageEntry, isImageFile, isTextFile, isPdfFile } from '../../shared/fileTypes';
import { ATTACH_SUFFIX } from '../../shared/specialFiles';

interface AttachFolderContentsProps {
  entries: FileEntry[];
  level: number;
  onNavigate: (path: string) => void;
  onRename: () => void;
  onDelete: () => void;
  onPasteIntoFolder?: (folderPath: string) => void;
}

/**
 * Recursively renders the contents of an attachment folder (a sibling folder
 * whose name ends with the ATTACH_SUFFIX convention). Entries are indented by
 * `level` so they visually nest under their parent file. Directories
 * inside the attachment folder are rendered recursively; files are dispatched
 * to the appropriate entry component by type.
 *
 * Shared by both right-hand panes: BrowseView (under each file in the folder
 * listing) and BrowseFile (under the one file shown in single-file mode).
 *
 * Images honor the Image Columns setting as the folder listing does: with
 * `imageCols > 1` they sit side by side and every other entry spans the full
 * width. This holds in Document Mode too, where the listing itself stays
 * single-column. An image's own attach
 * folder is then left out of the grid (it would break up the run of images)
 * and the image gets an "Attachments" link to it instead.
 *
 * See: (file_attachments.md#frontend-rendering-srccomponentsviewsbrowseviewtsx)
 * See: (USER_GUIDE.md#viewing-attachments)
 */
function AttachFolderContents({ entries, level, onNavigate, onRename, onDelete, onPasteIntoFolder }: AttachFolderContentsProps) {
  // Only the cut paths, not the whole items Map: the Map is replaced on every
  // items write (each debounced editor keystroke), while this Set stays stable.
  const cutPaths = useAS(s => getCutPaths(s.items));
  const imageCols = useAS(s => s.settings.imageCols);
  const visibleEntries = entries.filter((entry) => !cutPaths.has(entry.path));
  if (visibleEntries.length === 0) return null;
  const allImages = visibleEntries.filter(isImageEntry);
  // Unlike the folder listing, Document Mode doesn't turn the grid off here:
  // an attachment list has no insert bars or move gutter between its rows.
  const gridActive = imageCols > 1;
  // In the grid, an image's own attach folder isn't rendered: these map each
  // such image's name to that folder's path, for its "Attachments" link.
  const imageNames = new Set(allImages.map(image => image.name));
  const ownedByImage = (entry: FileEntry) => gridActive && entry.isDirectory && entry.name.endsWith(ATTACH_SUFFIX)
    && imageNames.has(entry.name.slice(0, -ATTACH_SUFFIX.length));
  const hiddenAttachPaths = new Map(visibleEntries.filter(ownedByImage).map(folder => [folder.name.slice(0, -ATTACH_SUFFIX.length), folder.path]));

  return (
    <div className={gridActive ? imageGridClass(imageCols) : undefined} style={{ paddingLeft: `${level * 32}px` }}>
      {visibleEntries.filter(entry => !ownedByImage(entry)).map(entry => (
        <div key={entry.path} className={gridActive && !isImageEntry(entry) ? IMAGE_GRID_SPAN_FULL : undefined}>
          <ErrorBoundary label={entry.name} resetKeys={[entry.modifiedTime]}>
            {entry.isBrokenLink ? (
              <BrokenLinkEntry entry={entry} onDelete={onDelete} />
            ) : entry.isDirectory ? (
              <>
                <FolderEntry entry={entry} onNavigate={onNavigate} onRename={onRename} onDelete={onDelete} onPasteIntoFolder={onPasteIntoFolder} isAttachFolder={entry.name.endsWith(ATTACH_SUFFIX)} />
                {entry.name.endsWith(ATTACH_SUFFIX) && entry.attachments && (
                  <AttachFolderContents
                    entries={entry.attachments}
                    level={level + 1}
                    onNavigate={onNavigate}
                    onRename={onRename}
                    onDelete={onDelete}
                    onPasteIntoFolder={onPasteIntoFolder}
                  />
                )}
              </>
            ) : entry.isMarkdown ? (
              <MarkdownEntry entry={entry} onRename={onRename} onDelete={onDelete} isAttachment={true} />
            ) : isImageFile(entry.name) ? (
              <>
                <ImageEntry entry={entry} allImages={allImages} onRename={onRename} onDelete={onDelete} isAttachment={true} />
                {hiddenAttachPaths.has(entry.name) && (
                  <ImageAttachmentsLink attachPath={hiddenAttachPaths.get(entry.name) as string} onNavigate={onNavigate} />
                )}
              </>
            ) : isTextFile(entry.name) ? (
              <TextEntry entry={entry} onRename={onRename} onDelete={onDelete} isAttachment={true} />
            ) : isPdfFile(entry.name) ? (
              <PDFEntry entry={entry} onRename={onRename} onDelete={onDelete} isAttachment={true} />
            ) : (
              <GenericEntry entry={entry} onRename={onRename} onDelete={onDelete} isAttachment={true} />
            )}
          </ErrorBoundary>
        </div>
      ))}
    </div>
  );
}

export default AttachFolderContents;
