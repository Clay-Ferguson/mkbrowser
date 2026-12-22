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
 * attachment listing (AttachFolderContents).
 *
 * See: (file_attachments.md#frontend-rendering-srccomponentsviewsbrowseviewtsx)
 */
function ImageAttachmentsLink({ attachPath, onNavigate }: ImageAttachmentsLinkProps) {
  return (
    <div className="flex justify-end px-1">
      <button
        type="button"
        onClick={() => onNavigate(attachPath)}
        className={`${BUTTON_CLASS_LINK_AMBER} text-xs`}
        title="Browse into this image's attachments folder"
      >
        Attachments
      </button>
    </div>
  );
}

export default ImageAttachmentsLink;
