// Index Tree panel: the folder tree on the left of the Browse tab. See: (index_tree.md)
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MinusIcon, ChevronDoubleLeftIcon, ChevronDoubleRightIcon, ListBulletIcon, PaperClipIcon } from '@heroicons/react/24/outline';
import { FolderIcon, FolderOpenIcon } from '@heroicons/react/24/solid';
import { api } from '../../renderer/api';
import { saveSettings } from '../../renderer/config';
import { refreshDirectory } from '../../renderer/directoryLoader';
import { BUTTON_CLASS_TB_NORMAL, ENTRY_DROP_TARGET, ROW_HOVER } from '../../renderer/styles';
import { runOp } from '../../renderer/runOp';
import FileTypeIcon from '../FileTypeIcon';
import SymlinkBadge from '../SymlinkBadge';
import BrokenLinkBadge from '../BrokenLinkBadge';
import BookmarksPopupMenu from '../menus/BookmarksPopupMenu';
import IndexTreeContextMenu from '../menus/IndexTreeContextMenu';
import CreateFileDialog from '../dialogs/CreateFileDialog';
import CreateFolderDialog from '../dialogs/CreateFolderDialog';
import RenameDialog from '../dialogs/RenameDialog';
import ConfirmDialog from '../dialogs/ConfirmDialog';
import {
  useAS,
  getCutPaths,
  setIndexTreeRoot,
  expandIndexTreeNode,
  collapseIndexTreeNode,
  collapseAllIndexTreeNodes,
  clearPendingIndexTreeReveal,
  getIndexTreeRoot,
  getCutItems,
  cutSingleItem,
  deleteItems,
  renameItem,
  clearAllCutItems,
  navigateToBrowserPath,
  requestDirectoryRefresh,
  setAppError,
  setBrowseFile,
  setHighlightItem,
  setIndexTreeWidth,
  setSymlinkSource,
} from '../../store';
import type { FileNode } from '../../store';
import type { FileEntry } from '../../shared/shared';
import { pasteCutItems, runCutPasteExclusive } from '../../renderer/edit';
import { canPasteSymlinkInto, openSymlinkTarget, pasteSymlink } from '../../renderer/symlinkOps';
import {
  ENTRY_DND_MIME,
  parseDragPayload,
  canDropInto,
  completeEntryDrop,
  affectsBrowseListing,
  makeEntryDragStartHandler,
} from '../../renderer/dragAndDrop';
import {
  reloadExpandedTreeFolder,
  expandFileNode,
  makeTreeNodes as makeNodes,
  mergeTreeNodes as mergeNodes,
  findTreeNodeByPath as findNodeByPath,
} from '../../renderer/treeNodes';
import { createFileOp } from '../../renderer/fileOpsUtil';
import { ensureTrailingSep, getFileName, getParentPath, isPathInside, isSamePath, joinPath, splitPathSegments } from '../../renderer/pathUtil';
import { ATTACH_SUFFIX } from '../../shared/specialFiles';
import { withLinkFlyover } from '../../renderer/linkFlyover';
import { idSuffixLossMessage, idSuffixLost } from '../../shared/fileIdSuffix';

const INDENT_SIZE = 20;

// ── Type guards ──────────────────────────────────────────────────────────────

// `.sh` files get a Run item in the tree's context menu. See: (USER_GUIDE.md#running-shell-scripts)
// See: (index_tree.md#context-menu)
function isShellScript(node: FileNode): boolean {
  return !node.isDirectory && node.name.toLowerCase().endsWith('.sh');
}


// ── Helpers ──────────────────────────────────────────────────────────────────

// Enables the Collapse All button when any top-level node is expanded. See: (index_tree.md#toolbar-and-width)
function isAnyExpanded(nodes: FileNode[]): boolean {
  return nodes.some(n => n.isExpanded);
}

/**
 * Flattens the visible portion of the tree into a flat array of `{node, depth}`
 * pairs for rendering. Collapsed nodes are included but their
 * children are omitted; cut nodes are skipped entirely. Index-ordered (document
 * mode) nodes preserve their existing order; all other nodes are sorted
 * alphabetically with optional folders-on-top. This is the only place tree
 * order is decided; the node builders never sort.
 *
 * See: (file_attachments.md#building-the-children--srcrenderertreenodests)
 * See: (index_tree.md#rendering)
 */
function flattenVisible(
  nodes: FileNode[],
  cutPaths: ReadonlySet<string>,
  foldersOnTop: boolean,
  depth = 0
): Array<{ node: FileNode; depth: number }> {
  // Document Mode (indexed) nodes must preserve their existing order.
  // See: (document_mode.md#the-indexyaml-file)
  const hasIndexOrder = nodes.some(n => n.indexOrder !== undefined);
  const sorted = hasIndexOrder ? nodes : [...nodes].sort((a, b) => {
    if (foldersOnTop && a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  });
  const result: Array<{ node: FileNode; depth: number }> = [];
  for (const node of sorted) {
    if (cutPaths.has(node.path)) continue;
    result.push({ node, depth });
    if (node.isExpanded && node.children) {
      result.push(...flattenVisible(node.children, cutPaths, foldersOnTop, depth + 1));
    }
  }
  return result;
}

function isParentOf(candidatePath: string, currentPath: string): boolean {
  return currentPath.startsWith(ensureTrailingSep(candidatePath));
}

// ── Rows ─────────────────────────────────────────────────────────────────────
//
// Each visible tree row is its own module-level, memo()'d component so a tree
// render re-executes only the rows whose props changed. The compiler doesn't
// memoize per `.map()` iteration, so with the rows inlined every tree render
// (a highlight move, each dragover target change, a context-menu open) rebuilt
// every row's className chain and handlers. Rows select their own per-row
// booleans (highlighted, current/ancestor folder) so those global values never
// pass through the parent. memo() is justified under the DEVELOPER_GUIDE rule:
// large .map() list, and every prop is stable — `node` keeps its identity until
// that node changes, the flags are primitives, and the handlers are compiled
// in IndexTreeView on inputs that change only on navigation or a cut.
// See: (index_tree.md#rendering)

/**
 * How a directory row relates to the folder the browse view is showing.
 *
 * See: (index_tree.md#rendering)
 */
type FolderRelation = 'current' | 'ancestor' | 'none';

function folderRelation(node: FileNode, currentPath: string): FolderRelation {
  if (!node.isDirectory) return 'none';
  if (node.path === currentPath) return 'current';
  return isParentOf(node.path, currentPath) ? 'ancestor' : 'none';
}

interface TreeFileRowProps {
  node: FileNode;
  depth: number;
  isDragOver: boolean;
  isRunning: boolean;
  isContextTarget: boolean;
  onNodeClick: (node: FileNode, ctrlKey: boolean) => Promise<void>;
  onContextMenu: (node: FileNode, e: React.MouseEvent) => void;
  onDragOverFolder: (node: FileNode, e: React.DragEvent) => void;
  onDragLeaveFolder: (path: string) => void;
  onDropOnFolder: (node: FileNode, e: React.DragEvent) => void;
}

// One tree row: drag-handle icon, name, badges, and its highlight states. See: (index_tree.md#rendering)
function TreeFileRow({
  node, depth, isDragOver, isRunning, isContextTarget,
  onNodeClick, onContextMenu, onDragOverFolder, onDragLeaveFolder, onDropOnFolder,
}: TreeFileRowProps) {
  // Primitive per-row selectors: only the rows whose answer flips re-render
  // when the highlight moves or the browse view navigates.
  const isHighlighted = useAS(s => s.highlightItem === node.path);
  const relation = useAS(s => folderRelation(node, s.currentPath));
  // A link's flyover names its target relative to the root folder. See: (USER_GUIDE.md#symbolic-links)
  const rootPath = useAS(s => s.rootPath);

  const isSh = isShellScript(node);
  // Only an attachment folder shown under its file; an orphaned one is an ordinary folder.
  // See: (file_attachments.md#the-index-tree-shows-attach-folders-under-their-file)
  const isAttach = node.isOwnedAttach === true;

  // Two independent cues, so the tree reads at a glance: a solid purple
  // background marks the folder being browsed and its ancestors, and a 2px
  // purple border marks the highlighted item (file or folder) — the same
  // border the browse view uses. The browsed folder also gets a gray border
  // so it stands out from its ancestors, unless it is itself highlighted.
  const isCurrentFolder = relation === 'current';
  const isOnBrowsedPath = relation !== 'none';

  // The row carries text color, hover and the drop highlight; the name span
  // carries the purple background / borders above. Keeping those on the
  // name (not the full row width) leaves the indentation visible, so the
  // purple path reads as a hierarchy rather than a stack of bars.
  //
  // The drop highlight replaces the row's normal colors rather than being
  // appended to them: every branch below carries a `hover:bg-…`, and a variant
  // beats a plain `bg-…` of equal specificity, so an appended drop background
  // would always lose (the pointer is over the row it is dragging across).
  let className = 'flex items-center gap-1 py-0 border-l-2 border-transparent whitespace-nowrap select-none cursor-pointer';
  if (isDragOver) {
    className += ` text-white ${ENTRY_DROP_TARGET}`;
  } //
  else if (isHighlighted || isCurrentFolder) {
    className += ` text-white ${ROW_HOVER}`;
  } //
  else if (node.isDirectory) {
    className += ` text-folder ${ROW_HOVER}`;
  } //
  else if (isSh) {
    className += ` text-green-400 ${ROW_HOVER}`;
  } //
  else {
    className += ` text-slate-300 ${ROW_HOVER}`;
  }

  // Every name span has a 2px border (transparent unless it marks something),
  // standing in for the row's vertical padding, so all rows are the same
  // height and nothing shifts when the highlight or the current folder moves.
  // During a drag-over the row's drop highlight speaks for the row instead.
  let nameClassName = 'px-1 border-2';
  if (isOnBrowsedPath && !isDragOver) nameClassName += ' bg-purple-700/50';
  if (isDragOver) {
    nameClassName += ' border-transparent';
  } //
  else if (isHighlighted) {
    nameClassName += ' border-purple-500';
  } //
  else if (isCurrentFolder) {
    nameClassName += ' border-slate-400';
  } //
  else {
    nameClassName += ' border-transparent';
  }
  // An attachment folder reads as secondary to the file above it — italic and dimmed,
  // like the `*.attach` row in the browse view — unless the row is marked white.
  if (isAttach) {
    nameClassName += ' italic';
    if (!isDragOver && !isHighlighted && !isCurrentFolder) nameClassName += ' text-slate-400';
  }

  const rowStyle: React.CSSProperties = {
    paddingLeft: `${8 + depth * INDENT_SIZE}px`,
    ...(isRunning ? { animation: 'scriptRunFlash 3s ease-in forwards' } : {}),
    ...(isContextTarget ? { backgroundColor: '#1e40af' } : {}),
  };

  return (
    <div
      data-tree-path={node.path}
      className={className}
      style={rowStyle}
      onClick={e => void onNodeClick(node, e.ctrlKey)}
      onContextMenu={e => onContextMenu(node, e)}
      {...(node.isDirectory ? {
        onDragOver: (e: React.DragEvent) => onDragOverFolder(node, e),
        onDragLeave: () => onDragLeaveFolder(node.path),
        onDrop: (e: React.DragEvent) => onDropOnFolder(node, e),
      } : {})}
    >
      <span
        className="shrink-0 flex items-center mr-1 cursor-grab"
        draggable
        onDragStart={makeEntryDragStartHandler({ path: node.path, name: node.name, isDirectory: node.isDirectory })}
      >
        {node.isDirectory
          ? (node.isExpanded
              ? <FolderOpenIcon className="w-5 h-5 text-folder" />
              : <FolderIcon className="w-5 h-5 text-folder" />)
          : <FileTypeIcon fileName={node.name} />
        }
      </span>
      <span className={nameClassName} title={withLinkFlyover(undefined, node.linkTarget, rootPath)}>{isAttach ? `*${ATTACH_SUFFIX}` : node.name}</span>
      {node.isBrokenLink ? <BrokenLinkBadge /> : node.isSymlink && <SymlinkBadge />}
      {/* Marks a file that owns attachments, which a click reveals as its `*.attach`
          child. Folder-colored like the folder icons, tying it to that folder row. */}
      {node.hasAttachFolder && (
        <span className="shrink-0 flex items-center" title="Has attachments" data-testid="tree-attach-indicator">
          <PaperClipIcon className="w-3.5 h-3.5 text-folder/80" />
        </span>
      )}
    </div>
  );
}

const MemoTreeFileRow = memo(TreeFileRow);

// ── Component ────────────────────────────────────────────────────────────────

/**
 * Collapsible file-explorer sidebar showing the full folder tree rooted at the
 * app's root path. Supports expand/collapse (lazy-loading children on first
 * expand), drag-and-drop moves between folders, cut/paste, rename, delete,
 * bookmarks, and a right-click context menu. A file with an attachment folder
 * expands to reveal it. Clicking a file opens it in single-file browsing; a shell
 * script's context menu has a "Run" item.
 *
 * See: (index_tree.md)
 * See: (file_attachments.md#the-index-tree-shows-attach-folders-under-their-file)
 * See: (USER_GUIDE.md#bookmarks)
 * See: (USER_GUIDE.md#drag-and-drop)
 */
function IndexTreeView() {
  const rootPath = useAS(s => s.rootPath);
  const treeRoot = useAS(s => s.indexTreeRoot);
  const indexTreeWidth = useAS(s => s.settings.indexTreeWidth);
  const foldersOnTop = useAS(s => s.settings.foldersOnTop);
  const bookmarks = useAS(s => s.settings.bookmarks);
  const pendingReveal = useAS(s => s.pendingIndexTreeReveal);
  // A reveal waits for the tree of the current root to load (e.g. one queued at startup)
  const treeReady = !!rootPath && treeRoot?.path === rootPath;
  // Subscribing to the cut *paths* (not just "is anything cut") keeps the tree in
  // step when one pending cut replaces another: the boolean would stay true
  // across that swap and leave the newly cut node still on screen.
  // See: (index_tree.md#context-menu)
  const cutPaths = useAS(s => getCutPaths(s.items));
  const hasCutItems = cutPaths.size > 0;
  // The pending "Copy Symlink" item, kept in the store so any view can paste it. See: (USER_GUIDE.md#creating-symbolic-links)
  const symlinkSource = useAS(s => s.symlinkSource);
  const containerRef = useRef<HTMLDivElement>(null);
  const bookmarksButtonRef = useRef<HTMLButtonElement>(null);
  // Bumped per reveal, so an earlier reveal still awaiting a directory read
  // can't expand and scroll to its target after a newer reveal has started.
  // See: (index_tree.md#revealing-a-path)
  const revealTokenRef = useRef(0);
  // Pending timer, tracked so it can be cancelled when superseded or on unmount.
  const scriptFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showBookmarksMenu, setShowBookmarksMenu] = useState<boolean>(false);
  // Path whose row a reveal has expanded the tree to, awaiting its scroll.
  const [revealScrollTarget, setRevealScrollTarget] = useState<string | null>(null);
  const [runningScript, setRunningScript] = useState<string | null>(null);
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  // Right-click position plus the node's item callbacks, shown by IndexTreeContextMenu. See: (popup_menus.md#context-menus-mouse-position)
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    path: string;
    isDirectory: boolean;
    isSymlink: boolean;
    onBrowse?: (ctrlKey: boolean) => void;
    onOpenSymlink?: () => void;
    onRun?: () => void;
    onNewFile?: () => void;
    onNewFolder?: () => void;
    onRename?: () => void;
    onDelete?: () => void;
    onCut?: () => void;
    onPaste?: () => void;
    onCopyPath?: () => void;
    onCopySymlink?: () => void;
    onPasteSymlink?: () => void;
  } | null>(null);
  // Folder awaiting a name for a new file, and the Document Mode position to insert it at
  // (null in an ordinary folder, where the index isn't involved at all).
  const [createFileTarget, setCreateFileTarget] = useState<{ folderPath: string; insertAt: number | null } | null>(null);
  const [createFolderParent, setCreateFolderParent] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ path: string; name: string; isDirectory: boolean } | null>(null);
  // A rename that would drop a file's `--ID` (see shared/fileIdSuffix.ts), awaiting confirmation.
  const [pendingIdRename, setPendingIdRename] = useState<{ target: { path: string; name: string; isDirectory: boolean }; newName: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ path: string; name: string; isDirectory: boolean } | null>(null);
  // File whose cut would strand an attachments folder, held while the user confirms.
  // See: (file_attachments.md#building-the-children--srcrenderertreenodests)
  // See: (index_tree.md#context-menu)
  const [cutOrphanAttachTarget, setCutOrphanAttachTarget] = useState<FileEntry | null>(null);
  const widthClass = indexTreeWidth === 'wide' ? 'w-1/2' : indexTreeWidth === 'medium' ? 'w-1/3' : 'w-1/4';

  // Builds the root node (never drawn as a row) whenever rootPath changes. See: (index_tree.md#node-type)
  useEffect(() => {
    if (!rootPath) return;
    if (treeRoot?.path === rootPath) return;

    let ignore = false;
    const load = async () => {
      try {
        const entries = await api.readDirectory(rootPath);
        if (ignore) return;
        setIndexTreeRoot({
          path: rootPath,
          name: rootPath,
          isDirectory: true,
          isExpanded: true,
          isLoading: false,
          children: makeNodes(entries),
        });
      } catch {
        // leave tree null; a retry will happen on next rootPath change
      }
    };
    void load();
    // Returns the useEffect cleanup (an unsubscribe-style teardown): sets the ignore flag so the pending load() promise can't set state after unmount/re-run.
    return () => { ignore = true; };
  }, [rootPath, treeRoot?.path]);

  /**
   * Expands every ancestor folder from the root down to the pending-reveal
   * path, loading directory contents on demand for any node that hasn't been
   * opened yet, expands the target itself when it is a folder (or a file, when the
   * reveal asks for it), then scrolls the target node into the center of the tree panel.
   * Waits until the tree for the current root has loaded.
   * `expandToPath` lives inside the effect (its only caller) so it doesn't need
   * memoization to be a valid dependency.
   *
   * See: (index_tree.md#revealing-a-path)
   */
  useEffect(() => {
    if (!pendingReveal || !treeReady) return;
    const expandFile = useAS.getState().pendingIndexTreeRevealExpandsFile;
    clearPendingIndexTreeReveal();
    // Not an effect-cleanup `ignore` flag: clearing the pending reveal above
    // re-runs this effect, whose cleanup would cancel this very reveal.
    const token = ++revealTokenRef.current;

    const expandToPath = async (targetPath: string) => {
      if (!rootPath || !isPathInside(rootPath, targetPath)) return;

      const relative = targetPath.slice(rootPath.length).replace(/^[/\\]/, '');
      const segments = splitPathSegments(relative);

      // Expand each ancestor directory from root down to targetPath
      let ancestorPath = rootPath;
      for (const segment of segments) {
        const root = getIndexTreeRoot();
        if (!root) return;

        const node = findNodeByPath(root, ancestorPath);
        if (!node || !node.isDirectory) return;

        if (!node.isExpanded || node.children === null) {
          try {
            const entries = await api.readDirectory(ancestorPath);
            if (token !== revealTokenRef.current) return;
            expandIndexTreeNode(ancestorPath, mergeNodes(entries, node.children));
          } catch {
            return;
          }
        }

        // An attachment folder lives under its owning file, so open that file first.
        // See: (file_attachments.md#building-the-children--srcrenderertreenodests)
        // See: (index_tree.md#revealing-a-path)
        if (segment.endsWith(ATTACH_SUFFIX)) {
          const latest = getIndexTreeRoot();
          const owner = latest && findNodeByPath(latest, joinPath(ancestorPath, segment.slice(0, -ATTACH_SUFFIX.length)));
          if (owner && !owner.isDirectory && !owner.isExpanded) expandFileNode(owner);
        }

        ancestorPath = joinPath(ancestorPath, segment);
      }

      // A revealed folder is opened too, not just its ancestors.
      const latest = getIndexTreeRoot();
      const target = latest && findNodeByPath(latest, targetPath);
      if (target && target.isDirectory && (!target.isExpanded || target.children === null)) {
        try {
          const entries = await api.readDirectory(targetPath);
          if (token !== revealTokenRef.current) return;
          expandIndexTreeNode(targetPath, mergeNodes(entries, target.children));
        } catch {
          // Still scroll to the (collapsed) folder below.
        }
      } else if (expandFile && target && !target.isDirectory && !target.isExpanded) {
        // Show the file's attachment folder, as a click on it would.
        expandFileNode(target);
      }

      // Scroll once the expanded tree has rendered — see the layout effect below.
      setRevealScrollTarget(targetPath);
    };

    void expandToPath(pendingReveal);
  }, [pendingReveal, rootPath, treeReady]);

  // Scrolls the revealed node into view on the first commit that renders it.
  // Its row exists as soon as the last `expandIndexTreeNode` above has
  // committed, and `treeRoot` changing is what re-renders the tree, so keying
  // on it catches exactly that commit — before paint, with no guessed delay.
  // The target stays pending until its row appears; a newer reveal replaces it.
  // See: (index_tree.md#revealing-a-path)
  // See: (scroll_management.md#other-local-scrolls)
  useLayoutEffect(() => {
    if (!revealScrollTarget) return;
    const el = containerRef.current?.querySelector(`[data-tree-path="${CSS.escape(revealScrollTarget)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    setRevealScrollTarget(null);
  }, [revealScrollTarget, treeRoot]);

  // Cancel a still-pending timer on unmount.
  useEffect(() => () => {
    if (scriptFlashTimerRef.current) clearTimeout(scriptFlashTimerRef.current);
  }, []);

  /**
   * Handles a click on any tree row. Behavior depends on node type:
   * - Any file: opens it on its own in the right-hand pane (see BrowseFile),
   *   and toggles its attachment folder (if it has one) in the tree.
   * - Directory (including an attachment folder): toggles expansion; reads
   *   directory contents on first expand.
   * - Ctrl+click on a directory: browses to it, same as the context menu's
   *   "Browse", and leaves its expansion alone. Ctrl is ignored on files.
   *
   * See: (file_attachments.md#the-index-tree-shows-attach-folders-under-their-file)
   * See: (single_file_browsing.md#entering-single-file-mode-tree-click)
   * See: (index_tree.md#lazy-loading-and-child-building)
   */
  const handleNodeClick = async (node: FileNode, ctrlKey: boolean) => {
    // Every file — markdown or not — opens in single-file browsing, alongside
    // toggling its attachment folder in the tree.
    if (!node.isDirectory) {
      setHighlightItem(node.path);
      setBrowseFile(getParentPath(node.path), node.name);
      if (node.isExpanded) {
        collapseIndexTreeNode(node.path);
      } else {
        expandFileNode(node);
      }
      return;
    }

    if (ctrlKey) {
      navigateToBrowserPath(node.path);
      return;
    }

    if (node.isExpanded) {
      collapseIndexTreeNode(node.path);
      return;
    }

    try {
      const entries = await api.readDirectory(node.path);
      // mergeNodes, not makeNodes: a collapsed folder keeps its loaded children, so
      // re-expanding it restores whatever was open underneath instead of flattening it.
      expandIndexTreeNode(node.path, mergeNodes(entries, node.children));
    } catch {
      // leave node collapsed on error
    }
  };

  /**
   * Moves all cut items into `node`'s folder via rename. Applied partially on
   * disk failure — only the files that actually moved are removed from the store
   * and reconciled with .INDEX.yaml, so the UI never desyncs from disk. The cut
   * flag is cleared only when every item moved successfully, and any failure is
   * reported.
   *
   * See: (index_tree.md#context-menu)
   */
  // Fire-and-forget UI handler: sync signature with the async body run through
  // runOp so failures are reported instead of leaking an unhandled
  // rejection.
  const handlePasteIntoFolder = (node: FileNode) => {
    const cutItems = getCutItems();
    if (cutItems.length === 0) return;

    // Exclusive with every other cut-item paste: a second click while this one
    // is still moving the items is a no-op instead of a spurious failure.
    runOp(() => runCutPasteExclusive(async () => {
      const result = await pasteCutItems(
        cutItems,
        node.path,
        api.pathExists,
        api.renameFile
      );

      // The move is not atomic: reconcile the store/index with whatever
      // actually moved on disk (movedPaths), even on partial failure, so the
      // UI never desyncs. Items that failed to move stay cut at their source.
      const sourceFolder = getParentPath(cutItems[0]!.path); 
      if (result.movedPaths.length > 0) {
        deleteItems(result.movedPaths);
        await Promise.all([
          api.reconcileIndexedFiles(sourceFolder, false),
          api.reconcileIndexedFiles(node.path, false),
        ]);

        // If the browse view is currently showing this folder, refresh it. Read the
        // path now, not from the render that built the menu: the user can navigate
        // while the moves above are in flight.
        // See: (file_attachments.md#building-the-children--srcrenderertreenodests)
        if (affectsBrowseListing(node.path, useAS.getState().currentPath)) {
          refreshDirectory();
        }

        // Refresh both the destination and source folders if they are expanded.
        await reloadExpandedTreeFolder(node.path);
        await reloadExpandedTreeFolder(sourceFolder);
      }

      if (result.success) {
        clearAllCutItems();
        return;
      }

      // Rejected outright (pasting into the item's own folder or a subfolder of
      // itself, a name collision) or only partly applied — either way the reason
      // has to reach the user, who is otherwise left with a menu click that did
      // nothing. Items that failed to move stay cut at their source.
      setAppError(result.error || 'Failed to paste items');
    }), 'Failed to paste items into folder: ');
  };

  /**
   * Cuts the right-clicked node, arming the paste actions everywhere else in the
   * app. The tree has no multi-select, so this is always a single item and always
   * starts a fresh pending move (see cutSingleItem).
   *
   * The item is taken from its parent's directory listing rather than built from
   * the tree node, for two reasons: the store entry needs the file's real
   * mtime/birthtime (a placeholder would look like a different file to the next
   * directory load, which would drop the pending cut), and the tree node may not
   * be in the items Map at all when its folder was never browsed. The same
   * listing also reveals an attachments folder (the file's tree child may not be
   * loaded yet) that a cut would leave behind, which the user confirms first, as
   * BrowseView does.
   *
   * See: (file_attachments.md#building-the-children--srcrenderertreenodests)
   * See: (index_tree.md#context-menu)
   */
  // Fire-and-forget UI handler: sync signature with the async body run through
  // runOp so failures are reported instead of leaking an unhandled
  // rejection.
  // See: (USER_GUIDE.md#cut-and-paste)
  const handleCutNode = (node: FileNode) => {
    runOp(async () => {
      const parentPath = getParentPath(node.path);
      const entries = await api.readDirectory(parentPath);
      const entry = entries.find(e => isSamePath(e.path, node.path));
      if (!entry) {
        setAppError(`Cannot cut "${node.name}" because it no longer exists.`);
        return;
      }

      const attachName = `${node.name}${ATTACH_SUFFIX}`;
      if (!node.isDirectory && entries.some(e => e.isDirectory && e.name === attachName)) {
        setCutOrphanAttachTarget(entry);
        return;
      }

      cutSingleItem(entry);
    }, 'Failed to cut item: ');
  };

  /**
   * Creates a file in `folderPath` and leaves the browse view showing that folder
   * with the new file in it (opened for editing, courtesy of createFileOp).
   *
   * startNewFile normally navigated to the folder already, so `currentPath` doesn't
   * change here and nothing would reload the listing — hence the explicit reload
   * request. Navigating is still worth doing then: it drops single-file mode back to
   * the listing, so the new file is actually on screen. If the folder is no longer
   * the current one, the navigation itself makes App load it, after the file (and its
   * .INDEX.yaml entry) already exist.
   *
   * @param insertAtIndex - Document Mode position for the new file, or null in an
   *   ordinary folder (where the index isn't involved at all).
   *
   * See: (index_tree.md#context-menu)
   */
  const createFileInFolder = async (fileName: string, folderPath: string, insertAtIndex: number | null) => {
    await createFileOp(
      fileName,
      folderPath,
      insertAtIndex,
      // Only read when insertAtIndex > 0, to name the entry to insert after; we
      // only ever insert at the top, so there is no sibling to resolve.
      [],
      () => setCreateFileTarget(null),
      () => {
        // Read the path now (it may have changed during the create), before navigating.
        const alreadyCurrent = isSamePath(folderPath, useAS.getState().currentPath);
        navigateToBrowserPath(folderPath);
        if (alreadyCurrent) requestDirectoryRefresh();
      },
    );

    // Show the new file in the tree too, if its folder is expanded there.
    await reloadExpandedTreeFolder(folderPath);
  };

  /**
   * Backs the "New File" context-menu item: shows the same name prompt as BrowseView's
   * "Create File" button, navigating to the folder first so the dialog is confirmed
   * over the folder it writes into. In a Document Mode folder (one with an
   * .INDEX.yaml) the file is then spliced in at ordinal 0, as BrowseView's topmost
   * "Create File here" bar does.
   *
   * See: (document_mode.md#insert-bars)
   * See: (index_tree.md#context-menu)
   */
  const startNewFile = (folderPath: string) => {
    runOp(async () => {
      const indexYaml = await api.readIndexYaml(folderPath);
      navigateToBrowserPath(folderPath);
      setCreateFileTarget({ folderPath, insertAt: indexYaml ? 0 : null });
    }, 'Failed to create file: ');
  };

  const handleCreateFile = (fileName: string) => {
    const target = createFileTarget;
    if (!target) return;
    runOp(() =>
      createFileInFolder(fileName, target.folderPath, target.insertAt), 'Failed to create file: ');
  };

  // "New Folder": creates it, reconciles the index, and refreshes the browse view and tree. See: (index_tree.md#context-menu)
  const handleCreateFolder = (folderName: string) => {
    const parentPath = createFolderParent;
    if (!parentPath) return;

    runOp(async () => {
      const folderPath = joinPath(parentPath, folderName);
      const result = await api.createFolder(folderPath);
      setCreateFolderParent(null);
      if (!result.success) {
        setAppError(result.error || `Could not create folder "${folderName}".`);
        return;
      }

      await api.reconcileIndexedFiles(parentPath, false);

      // If the browse view is currently showing this folder, refresh it (read after the
      // awaits: the user may have navigated meanwhile).
      if (affectsBrowseListing(parentPath, useAS.getState().currentPath)) {
        refreshDirectory();
      }

      // Refresh the parent folder in the tree if it is expanded.
      await reloadExpandedTreeFolder(parentPath);
    }, 'Failed to create folder: ');
  };

  // The rename dialog's choice: asks first when the new name would lose the file's `--ID`.
  // See: (index_tree.md#context-menu)
  const handleRename = (newName: string) => {
    const target = renameTarget;
    setRenameTarget(null);
    if (!target) return;
    if (!target.isDirectory && idSuffixLost(target.name, newName)) {
      setPendingIdRename({ target, newName });
      return;
    }
    renameTreeItem(target, newName);
  };

  // Renames on disk, re-keys the store, then refreshes the browse view and tree. See: (index_tree.md#context-menu)
  const renameTreeItem = (target: { path: string; name: string; isDirectory: boolean }, newName: string) => {
    runOp(async () => {
      const parentPath = getParentPath(target.path);
      const newPath = joinPath(parentPath, newName);
      const success = await api.renameFile(target.path, newPath);
      if (!success) {
        setAppError(`Could not rename "${target.name}" to "${newName}". An item with that name may already exist.`);
        return;
      }

      // Re-key the cached item (and descendants) and remap the other slices
      // holding paths (bookmarks, calendar events, copied links); persist the
      // settings when a bookmark path changed.
      if (renameItem(target.path, newPath, newName)) {
        saveSettings();
      }

      // If the browse view is showing the renamed item's parent, refresh it. When
      // it is showing the renamed folder itself (or something inside it),
      // renameItem already moved currentPath, and App reloads the new path.
      if (affectsBrowseListing(parentPath, useAS.getState().currentPath)) {
        refreshDirectory();
      }

      // Refresh the parent folder in the tree if it is expanded.
      await reloadExpandedTreeFolder(parentPath);
    }, 'Failed to rename item: ');
  };

  // Deletes on disk, drops it from the store, reconciles the index, and refreshes. See: (index_tree.md#context-menu)
  const handleDelete = () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;

    runOp(async () => {
      const parentPath = getParentPath(target.path);
      const success = await api.deleteFile(target.path);
      if (!success) {
        setAppError(`Could not delete "${target.name}".`);
        return;
      }

      deleteItems([target.path]);
      await api.reconcileIndexedFiles(parentPath, false);

      // If the browse view is showing the deleted item or its parent, refresh it
      // (read after the awaits: the user may have navigated meanwhile).
      const viewedPath = useAS.getState().currentPath;
      if (target.path === viewedPath || affectsBrowseListing(parentPath, viewedPath) || isParentOf(target.path, viewedPath)) {
        refreshDirectory();
      }

      // Refresh the parent folder in the tree if it is expanded.
      await reloadExpandedTreeFolder(parentPath);
    }, 'Failed to delete item: ');
  };

  /**
   * Handles a drag-and-drop of a file or folder entry onto a directory node.
   * Validates the drop here, then hands the move and all the follow-up view
   * refreshes to the shared completeEntryDrop.
   *
   * See: (USER_GUIDE.md#drag-and-drop)
   * See: (index_tree.md#rendering)
   */
  const handleDropOnFolder = (node: FileNode, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverPath(null);

    // Read the drag payload synchronously — the DataTransfer is only valid
    // during the event dispatch, before any await.
    const payload = parseDragPayload(e.dataTransfer.getData(ENTRY_DND_MIME));
    if (!payload || !node.isDirectory) return;
    if (!canDropInto(payload, node.path)) return;

    runOp(async () => {
      await completeEntryDrop(payload, node.path);
    }, 'Failed to move item into folder: ');
  };

  // Only directory rows accept drops; marks the row for the drop highlight. See: (index_tree.md#rendering)
  const handleDragOverFolder = (node: FileNode, e: React.DragEvent) => {
    if (!node.isDirectory) return;
    if (!e.dataTransfer.types.includes(ENTRY_DND_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    // Unconditional (no `dragOverPath !== node.path` check): React skips the
    // re-render when the value is unchanged, and not reading dragOverPath keeps
    // this handler stable, so the memo'd rows don't all re-render while dragging.
    setDragOverPath(node.path);
  };

  const handleDragLeaveFolder = (path: string) => {
    setDragOverPath(prev => (prev === path ? null : prev));
  };

  // Run: launches the script (in a terminal unless it says # Terminal=false). See: (USER_GUIDE.md#running-shell-scripts)
  // See: (index_tree.md#context-menu)
  const handleRunScript = (node: FileNode) => {
    if (runningScript) return;
    setRunningScript(node.path);
    runOp(async () => {
      const result = await api.runShellScript(node.path);
      if (!result.success) setAppError('Failed to run script: ' + (result.error ?? 'Unknown error'));
    }, 'Failed to run script: ');
    scriptFlashTimerRef.current = setTimeout(() => {
      scriptFlashTimerRef.current = null;
      setRunningScript(null);
    }, 3000);
  };

  // The Bookmarks button at the top of the tree. See: (USER_GUIDE.md#navigating-with-bookmarks)
  // See: (index_tree.md#toolbar-and-width)
  // See: (popup_menus.md#step-2-add-the-trigger-button-and-menu-to-the-parent-component)
  const toggleBookmarksMenu = () => setShowBookmarksMenu(prev => !prev);
  const closeBookmarksMenu = () => setShowBookmarksMenu(false);
  // Narrow tree / Widen tree: step the panel width and persist it. See: (index_tree.md#toolbar-and-width)
  const saveTreeWidth = (width: typeof indexTreeWidth) => {
    setIndexTreeWidth(width);
    saveSettings();
  };
  const handleNarrowTree = () => saveTreeWidth(indexTreeWidth === 'wide' ? 'medium' : 'narrow');
  const handleWidenTree = () => saveTreeWidth(indexTreeWidth === 'narrow' ? 'medium' : 'wide');

  /**
   * Opens a bookmark. A bookmarked file opens in single-file browsing (same as
   * clicking it in the tree) — a bookmark names one specific document, so
   * showing it alone is what the click meant; no scroll-to-file is needed since
   * it is the only thing on screen. A bookmarked folder browses its listing.
   *
   * See: (single_file_browsing.md#entering-single-file-mode-tree-click)
   * See: (USER_GUIDE.md#navigating-with-bookmarks)
   * See: (index_tree.md#toolbar-and-width)
   */
  const handleBookmarkNavigate = (fullPath: string, isDirectory: boolean) => {
    if (isDirectory) {
      navigateToBrowserPath(fullPath);
    } else {
      setHighlightItem(fullPath);
      setBrowseFile(getParentPath(fullPath), getFileName(fullPath));
    }
  };

  /**
   * Shows the context menu for a file or directory row. Available actions depend
   * on node type: directories get Browse/New File/New Folder/Rename/Delete/Cut and (when cut
   * items exist) Paste into Folder; files get Browse/Rename/Delete/Cut. Shell scripts (`.sh`)
   * also get "Run". Both directories and files also get "Copy Path" (absolute), whose path the
   * editor's "Paste Link" turns into a relative Markdown link, and (except on Windows) "Copy
   * Symlink", greyed out on a node that is itself a link (no links to links); directories also
   * get "Paste Symlink", greyed out until something can be linked there. A link also gets
   * "Open Symlink", which opens its original in the browse view. A broken link gets only
   * Browse and Delete.
   *
   * "Browse" always lands in a folder listing, so it is also an exit from single-file mode.
   * The exception is Ctrl+click on a folder's "Browse", which opens the folder in the OS file
   * manager instead (same as the entry menu's "Open with OS App") and leaves the browse view
   * alone. Nothing in the UI hints at this, by design; only the user guide mentions it.
   * See: (USER_GUIDE.md#opening-a-folder-in-your-systems-file-manager)
   * See: (single_file_browsing.md#leaving-single-file-mode-the-index-tree)
   * See: (USER_GUIDE.md#creating-symbolic-links)
   * See: (USER_GUIDE.md#opening-a-links-original)
   * See: (index_tree.md#context-menu)
   * See: (popup_menus.md#context-menus-mouse-position)
   */
  const handleFileNodeContextMenu = (node: FileNode, e: React.MouseEvent) => {
    e.preventDefault();
    const linkTarget = node.linkTarget;
    const browse = (ctrlKey: boolean) => {
      if (node.isDirectory && ctrlKey) {
        void api.openExternal(node.path);
      } else if (node.isDirectory) {
        navigateToBrowserPath(node.path);
      } else {
        const folderPath = getParentPath(node.path);
        setHighlightItem(node.path);
        navigateToBrowserPath(folderPath, node.path);
      }
    };
    const startDelete = () => setDeleteTarget({ path: node.path, name: node.name, isDirectory: node.isDirectory });

    // A broken link's target is gone, so there is nothing to open, copy, cut or rename:
    // it offers only Browse (to see it in its folder) and Delete. See: (USER_GUIDE.md#broken-links)
    if (node.isBrokenLink) {
      setContextMenu({ x: e.clientX, y: e.clientY, path: node.path, isDirectory: false, isSymlink: true, onBrowse: browse, onDelete: startDelete });
      return;
    }

    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      path: node.path,
      isDirectory: node.isDirectory,
      isSymlink: !!node.isSymlink,
      onBrowse: browse,
      ...(linkTarget ? {
        onOpenSymlink: () => openSymlinkTarget(node.name, linkTarget, node.isDirectory),
      } : {}),
      ...(isShellScript(node) ? {
        onRun: () => handleRunScript(node),
      } : {}),
      onRename: () => setRenameTarget({ path: node.path, name: node.name, isDirectory: node.isDirectory }),
      onDelete: startDelete,
      ...(node.isDirectory ? {
        onNewFile: () => startNewFile(node.path),
        onNewFolder: () => setCreateFolderParent(node.path),
      } : {}),
      onCut: () => handleCutNode(node),
      ...(hasCutItems && node.isDirectory ? {
        onPaste: () => handlePasteIntoFolder(node),
      } : {}),
      onCopyPath: () => void navigator.clipboard.writeText(node.path),
      ...(api.canCreateSymlinks ? {
        onCopySymlink: () => setSymlinkSource({ path: node.path, name: node.name, isDirectory: node.isDirectory }),
        ...(node.isDirectory ? {
          onPasteSymlink: () => runOp(() => pasteSymlink(node.path), 'Failed to paste symlink: '),
        } : {}),
      } : {}),
    });
  };

  // "Loading…" placeholder until the root's children have loaded. See: (index_tree.md#rendering)
  if (!treeRoot?.children) {
    return (
      <div className={`flex flex-col ${widthClass} shrink-0 border-r border-slate-700 bg-slate-900 items-center justify-center`}>
        <span className="text-slate-500">Loading…</span>
      </div>
    );
  }

  const rows = flattenVisible(treeRoot.children, cutPaths, foldersOnTop);
  return (
    <div data-testid="file-explorer-tree" className={`flex flex-col ${widthClass} shrink-0 border-r border-slate-700 bg-slate-900`}>
      <div className="flex items-center justify-between gap-1 px-2 py-1 border-b border-slate-700 shrink-0">
        <button
          ref={bookmarksButtonRef}
          type="button"
          onClick={toggleBookmarksMenu}
          className={`${BUTTON_CLASS_TB_NORMAL} ml-1`}
          title="Bookmarks menu"
          data-testid="bookmarks-menu-button"
        >
          <ListBulletIcon className="w-6 h-6" />
        </button>
        <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={collapseAllIndexTreeNodes}
          disabled={!isAnyExpanded(treeRoot.children)}
          className={BUTTON_CLASS_TB_NORMAL}
          title="Collapse All"
          data-testid="file-explorer-tree-collapse"
        >
          <span className="flex items-center justify-center w-6 h-6 border border-current rounded-sm">
            <MinusIcon className="w-4 h-4" />
          </span>
        </button>
        {indexTreeWidth !== 'narrow' && (
          <button
            type="button"
            onClick={handleNarrowTree}
            className={BUTTON_CLASS_TB_NORMAL}
            title="Narrow tree"
            data-testid="file-explorer-tree-narrow"
          >
            <ChevronDoubleLeftIcon className="w-6 h-6" />
          </button>
        )}
        {indexTreeWidth !== 'wide' && (
          <button
            type="button"
            onClick={handleWidenTree}
            className={BUTTON_CLASS_TB_NORMAL}
            title="Widen tree"
            data-testid="file-explorer-tree-widen"
          >
            <ChevronDoubleRightIcon className="w-6 h-6" />
          </button>
        )}
        </div>
      </div>
      {showBookmarksMenu && (
        <BookmarksPopupMenu
          anchorRef={bookmarksButtonRef}
          onClose={closeBookmarksMenu}
          bookmarks={bookmarks}
          rootPath={rootPath}
          onNavigate={handleBookmarkNavigate}
        />
      )}
      {contextMenu && (
        <IndexTreeContextMenu
          mousePosition={{ x: contextMenu.x, y: contextMenu.y }}
          isDirectory={contextMenu.isDirectory}
          onClose={() => setContextMenu(null)}
          onBrowse={contextMenu.onBrowse}
          onOpenSymlink={contextMenu.onOpenSymlink}
          onRun={contextMenu.onRun}
          onNewFile={contextMenu.onNewFile}
          onNewFolder={contextMenu.onNewFolder}
          onRename={contextMenu.onRename}
          onDelete={contextMenu.onDelete}
          onCut={contextMenu.onCut}
          onPaste={contextMenu.onPaste}
          onCopyPath={contextMenu.onCopyPath}
          onCopySymlink={contextMenu.onCopySymlink}
          copySymlinkDisabled={contextMenu.isSymlink}
          onPasteSymlink={contextMenu.onPasteSymlink}
          pasteSymlinkDisabled={!canPasteSymlinkInto(symlinkSource, contextMenu.path)}
          symlinkSourceName={symlinkSource?.name}
        />
      )}
      {createFileTarget && (
        <CreateFileDialog
          onCreate={handleCreateFile}
          onCancel={() => setCreateFileTarget(null)}
        />
      )}
      {createFolderParent && (
        <CreateFolderDialog
          onCreate={handleCreateFolder}
          onCancel={() => setCreateFolderParent(null)}
        />
      )}
      {renameTarget && (
        <RenameDialog
          currentName={renameTarget.name}
          isDirectory={renameTarget.isDirectory}
          onRename={handleRename}
          onCancel={() => setRenameTarget(null)}
        />
      )}
      {pendingIdRename && (
        <ConfirmDialog
          title="Remove Link ID?"
          message={idSuffixLossMessage(pendingIdRename.target.name, pendingIdRename.newName)}
          confirmLabel="Rename"
          cancelLabel="Cancel"
          onConfirm={() => {
            setPendingIdRename(null);
            renameTreeItem(pendingIdRename.target, pendingIdRename.newName);
          }}
          onCancel={() => setPendingIdRename(null)}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          message={deleteTarget.isDirectory
            ? `Delete folder "${deleteTarget.name}" and all of its contents?`
            : `Delete file "${deleteTarget.name}"?`}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
      {cutOrphanAttachTarget && (
        <ConfirmDialog
          message={`"${cutOrphanAttachTarget.name}" has an attachments folder, which a cut leaves behind. Cut the file without its attachments?`}
          onConfirm={() => {
            const entry = cutOrphanAttachTarget;
            setCutOrphanAttachTarget(null);
            cutSingleItem(entry);
          }}
          onCancel={() => setCutOrphanAttachTarget(null)}
        />
      )}
      <div ref={containerRef} className="flex-1 overflow-auto pl-2 pr-2 pt-1.5">
      <div className="py-1 min-w-max">
        {rows.map(({ node, depth }) => (
          <MemoTreeFileRow
            key={node.path}
            node={node}
            depth={depth}
            isDragOver={node.isDirectory && dragOverPath === node.path}
            isRunning={runningScript === node.path}
            isContextTarget={contextMenu?.path === node.path}
            onNodeClick={handleNodeClick}
            onContextMenu={handleFileNodeContextMenu}
            onDragOverFolder={handleDragOverFolder}
            onDragLeaveFolder={handleDragLeaveFolder}
            onDropOnFolder={handleDropOnFolder}
          />
        ))}
      </div>
      </div>
    </div>
  );
}

export default IndexTreeView;
