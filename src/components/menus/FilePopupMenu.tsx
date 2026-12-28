import type { RefObject } from 'react';
import PopupMenu, { PopupMenuItem, PopupMenuDivider } from './base/PopupMenu';
import { useAS } from '../../store';
import { isPathInside, isSamePath } from '../../renderer/pathUtil';

interface FilePopupMenuProps {
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onSelectFolder: () => void;
  onQuit: () => void;
  /** Folders previously opened with "Open Folder" (most-recent first). */
  recentFolders: string[];
  onOpenRecentFolder: (folder: string) => void;
}

/**
 * Popup menu for the app logo (File menu) button in AppTabButtons. Shows "Open
 * Folder", the folders previously opened with that item, and "Quit". The folder
 * currently being browsed is listed too, disabled and marked with a "current" pill.
 *
 * See: (USER_GUIDE.md#recent-folders)
 * See: (popup_menus.md#2-specific-menu-components--srccomponentsmenus)
 * See: (popup_menus.md#styling-reference)
 */
export default function FilePopupMenu({
  anchorRef,
  onClose,
  onSelectFolder,
  onQuit,
  recentFolders,
  onOpenRecentFolder,
}: FilePopupMenuProps) {
  const rootPath = useAS(s => s.rootPath);
  const currentPath = useAS(s => s.currentPath);

  /**
   * Returns a display label for a recent folder: the root-relative path when the
   * folder is nested inside the current root, otherwise (including the root
   * itself) the full path.
   */
  const folderLabel = (folder: string) => {
    if (rootPath && isPathInside(rootPath, folder)) {
      const rel = folder.slice(rootPath.length).replace(/^[/\\]/, '');
      return rel || folder;
    }
    return folder;
  };

  // Every recent folder is listed, so the menu always shows the complete list. The
  // one being browsed is disabled and marked, since picking it would do nothing.
  const recentItems = recentFolders.map((folder) => ({
    folder,
    label: folderLabel(folder),
    isCurrent: isSamePath(folder, currentPath),
  }));

  return (
    // Recent-folder labels are full paths that can be very long. This menu always opens
    // against the window's left edge, so let it grow to 90% of the viewport (overriding
    // MENU_CONTAINER's max-w-xs) before falling back to a horizontal scrollbar.
    <PopupMenu anchorRef={anchorRef} onClose={onClose} style={{ maxWidth: '90vw' }}>
      <PopupMenuItem
        label="Open Folder"
        onClick={() => { onSelectFolder(); onClose(); }}
        data-testid="menu-open-folder"
      />
      {recentItems.length > 0 && (
        <>
          <PopupMenuDivider />
          {recentItems.map(({ folder, label, isCurrent }) => (
            <PopupMenuItem
              key={folder}
              label={label}
              disabled={isCurrent}
              pill={isCurrent ? 'current' : undefined}
              onClick={() => { onOpenRecentFolder(folder); onClose(); }}
            />
          ))}
          <PopupMenuDivider />
        </>
      )}
      {recentItems.length === 0 && <PopupMenuDivider />}
      <PopupMenuItem
        label="Quit"
        onClick={() => { onQuit(); onClose(); }}
      />
    </PopupMenu>
  );
}
