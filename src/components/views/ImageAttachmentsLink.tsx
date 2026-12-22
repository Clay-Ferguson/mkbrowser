import { BUTTON_CLASS_LINK_AMBER } from '../../renderer/styles';

interface ImageAttachmentsLinkProps {
  /** The image's own `.attach` folder, which the image grid doesn't render. */
  attachPath: string;
  onNavigate: (path: string) => void;
}

/**
 * The "Attachments" link under an image in the image grid. A full-width
 * attach-folder row would break up the run of side-by-side images, so the grid
 * leaves an image's attach folder out and shows this link, which browses into
 * it, instead. Used by both the folder listing (BrowseEntryRow) and the
 * attachment listing (AttachFolderContents), each of which places it in the
 * image cell's footer row.
 *
 * See: (file_attachments.md#frontend-rendering-srccomponentsviewsbrowseviewtsx)
 */
function ImageAttachmentsLink({ attachPath, onNavigate }: ImageAttachmentsLinkProps) {
  return (
    <button
      type="button"
      onClick={() => onNavigate(attachPath)}
      className={`${BUTTON_CLASS_LINK_AMBER} text-xs`}
      title="Browse into this image's attachments folder"
    >
      Attachments
    </button>
  );
}

export default ImageAttachmentsLink;
