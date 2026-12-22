import type { FileEntry, ImageCols } from '../../shared/shared';
import { isImageEntry } from '../../shared/fileTypes';

// Container classes for the image grid (the `imageCols` setting), spelled out
// as static strings so Tailwind's scanner sees them. Non-image rows span the
// full width (`IMAGE_GRID_SPAN_FULL`), so CSS grid auto-placement starts every
// run of images at column 1 and gives every other entry its own row. Only
// adjacent full-width rows overlap by 1px (the single-column listing's border
// collapse); image cells are spaced by the column gap and their own vertical
// padding instead, so side-by-side cells stay aligned.
//
// Shared by BrowseView's folder listing (BrowseEntryList) and the attachment
// listing under a file (AttachFolderContents), so both lay images out alike.
// See: (file_attachments.md#frontend-rendering-srccomponentsviewsbrowseviewtsx)
const GRID_CLASS_BASE = 'grid items-start gap-x-2 [&>.col-span-full+.col-span-full]:-mt-px [&>div:not(.col-span-full)]:py-1';
const GRID_COLS_CLASS: Record<2 | 3 | 4, string> = {
  2: `${GRID_CLASS_BASE} grid-cols-2`,
  3: `${GRID_CLASS_BASE} grid-cols-3`,
  4: `${GRID_CLASS_BASE} grid-cols-4`,
};

/** Class for a grid cell that must take a whole row (every non-image entry). */
export const IMAGE_GRID_SPAN_FULL = 'col-span-full';

/**
 * Whether the folder listing lays images out in a grid: more than one column
 * is set, and the folder is not in Document Mode, which always keeps the
 * listing single-column (insert bars and the move gutter sit between every
 * row). Attachment lists (AttachFolderContents) use the grid whenever
 * `imageCols > 1`, Document Mode included, since they have neither.
 */
export function isImageGridActive(imageCols: ImageCols, hasIndexFile: boolean): boolean {
  return imageCols > 1 && !hasIndexFile;
}

/** The grid container's classes for `imageCols` (> 1) columns. */
export function imageGridClass(imageCols: ImageCols): string {
  return GRID_COLS_CLASS[imageCols as 2 | 3 | 4];
}

/**
 * Whether the Image Columns setting affects anything in this listing: any
 * image among `entries`, or inside the pre-loaded contents of an attach folder
 * (recursively), since those are laid out in the grid too.
 */
export function listingHasImages(entries: FileEntry[]): boolean {
  return entries.some(entry => isImageEntry(entry) || attachmentsHaveImages([entry]));
}

/**
 * Whether any pre-loaded attachments among `entries` (at any depth) contain an
 * image: the only images the Image Columns setting lays out in Document Mode.
 */
export function attachmentsHaveImages(entries: FileEntry[]): boolean {
  return entries.some(entry => entry.attachments !== undefined && listingHasImages(entry.attachments));
}
