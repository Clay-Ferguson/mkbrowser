# File Attachments — Technical Notes

## Overview

The file attachments feature lets any file in MkBrowser have an associated set of files (images, PDFs, spreadsheets, etc.) by storing them in a sibling folder whose name is `<filename>.attach`. For example, `notes.md` may have an attachment folder named `notes.md.attach`. The full folder name, including the `.md` extension, becomes part of the attachment folder name; the `.attach` suffix is always appended to the complete filename.

This convention was chosen because it requires no database, no sidecar metadata file, and works naturally with any external tool (file manager, git, rsync) while remaining unambiguous in a directory listing.

---

## Naming Convention

| File | Attachment folder |
|------|------------------|
| `notes.md` | `notes.md.attach` |
| `report.txt` | `report.txt.attach` |
| `chapter-1.md` | `chapter-1.md.attach` |

The suffix string `.attach` is defined as the constant `ATTACH_SUFFIX = '.attach'` in `src/shared/specialFiles.ts` (that module has no imports, so both the main process and the renderer can use it) and is checked via `entry.name.endsWith(ATTACH_SUFFIX)` throughout the rendering code. Any directory whose name ends with `.attach` is treated as an attachment folder; there is no further validation.

---

## Data Model

### `FileEntry` interface (`src/shared/shared.ts`)

Two optional fields were added to the existing `FileEntry` interface to support attachments:

```ts
/** Contents of an associated .attach folder, pre-loaded by readDirectory */
attachments?: FileEntry[];

/** True when a sibling .attach folder exists for this file */
hasAttachFolder?: boolean;
```

`attachments` is populated on the `FileEntry` that represents the `.attach` **folder itself** (not on the parent Markdown file). This keeps the data model consistent: every `FileEntry` for a folder may optionally carry a pre-loaded snapshot of its children.

`hasAttachFolder` is set on the **owning file's** entry (any file type) so that the renderer can quickly decide whether to show the paperclip paste button without any extra I/O.

---

## Backend: File-System Scanning (`src/main/fileUtil.ts`)

The `readDirectory` function builds the `FileEntry[]` array used by the entire application. Two passes handle attachments:

**Pass 1 — pre-load attach folder contents**

When iterating directory entries, any folder whose name ends with `ATTACH_SUFFIX` has its children eagerly loaded:

```ts
if (isDirectory && !entry.isSymbolicLink() && entry.name.endsWith(ATTACH_SUFFIX)) {
  try {
    fileEntry.attachments = await readDirectory(fullPath, aiEnabled);
  } catch (err) {
    // Unreadable attach folder — leave attachments undefined
  }
}
```

This means the renderer never needs to make a second IPC call to read attachment contents; the data arrives fully assembled in the initial directory load. The recursion also pre-loads an attach folder nested inside another one.

- **Symlinks never recurse.** A link named `*.attach` that resolves to one of its own ancestors would make the recursion fan out and hang the main process. Attach folders the app creates are always real directories.
- **An unreadable attach folder** leaves `attachments` undefined instead of failing the whole listing.
- **Bounded fan-out.** Entries are processed through `mapWithConcurrency` with `READDIR_CONCURRENCY` (32), because the recursive pre-load holds file descriptors open and an unbounded `Promise.all` over a large folder could hit `EMFILE`.

**Pass 2 — mark files that already have an attach folder**

After building the full `fileEntries` array, a second scan marks files that have a sibling `.attach` folder:

```ts
const attachNames = new Set(fileEntries.filter(e => e.isDirectory && e.name.endsWith(ATTACH_SUFFIX)).map(e => e.name));
for (const entry of fileEntries) {
  if (!entry.isDirectory && attachNames.has(`${entry.name}${ATTACH_SUFFIX}`)) {
    entry.hasAttachFolder = true;
  }
}
```

This is O(n) and requires no filesystem access beyond what was already done.

---

## Frontend: Rendering (`src/components/views/BrowseView.tsx`)

`BrowseView` renders its folder listing through `BrowseEntryList` (`src/components/views/BrowseEntryList.tsx`), which walks the sorted entries (cut entries hidden) and renders one `BrowseEntryRow` (`src/components/views/BrowseEntryRow.tsx`) per entry. Document Mode (`.INDEX.yaml`-ordered) and normal mode share this one code path.

**Owned attach folders.** `BrowseEntryList` treats an attach folder listed directly after the file that owns it as *owned*:

```ts
const isOwnedAttach = entry.name.endsWith(ATTACH_SUFFIX) && prevEntry?.name === entry.name.slice(0, -ATTACH_SUFFIX.length);
```

and passes the owner's path to that row as `ownerPath`. This is the normal case, because the listing keeps an attach folder right behind its file: by name order, or by `.INDEX.yaml` order, which `reorderAttachFolders` keeps adjacent (see Document Mode Ordering below). For an owned attach folder, `BrowseEntryRow`:

- Renders it only while the owning file is **expanded**. It reads the owner's `ItemData.isExpanded` with its own selector (`parentExpanded`), so expanding or collapsing a file re-renders only the attach row beneath it.
- Gives the `FolderEntry` both `isAttachFolder` and `indentFolder`:
  - `indentFolder` indents the row (`pl-8`) and replaces the folder name with an italic, dimmed `*.attach` label.
  - `isAttachFolder` hides Move Up / Down / Top / Bottom in Document Mode, since the folder's position in the index is tied to its file.
- Renders `entry.attachments` directly below the folder row with `AttachFolderContents` at `level={1}`.

An **orphaned** attach folder (its file is not directly above it, e.g. the file was moved away) gets `isAttachFolder` but not `indentFolder`. It shows its real name, is always visible, and still lists its contents below it.

**`AttachFolderContents`** (`src/components/views/AttachFolderContents.tsx`) renders an attach folder's pre-loaded contents, indented by `level * 32px`, skipping cut entries. Each file goes to the matching entry component with `isAttachment={true}` (which hides "Reveal in folder tree"). These rows get no move handlers and no attach callbacks. An attach folder nested inside is rendered recursively at `level + 1`. The component lives in its own file because both right-hand panes use it (see the next section).

**Image grid.** With `imageCols > 1` (outside Document Mode), images sit side by side in a CSS grid, and a full-width attach-folder row would break up the run of images. So an image's owned attach folder is not rendered in the grid. Instead the image row gets `hiddenAttachPath` and shows an **Attachments** link that browses into the folder.

The attachments honor the same setting. `AttachFolderContents` makes its own wrapper the same grid (same classes from `src/components/views/imageGrid.ts`), so the images under a file sit side by side in `imageCols` columns while every other attachment spans the full width (`IMAGE_GRID_SPAN_FULL`). Unlike the listing, the attachments use the grid **in Document Mode too**: the listing stays single-column there because of its insert bars and move gutter, and an attachment list has neither. An attached image that owns an attach folder of its own gets the same treatment as in the listing: the folder is left out of the grid and the image shows the **Attachments** link (`ImageAttachmentsLink`, shared with `BrowseEntryRow`). Because attachments are laid out by the setting too, the toolbar shows the Image Columns button whenever the listing *or any of its pre-loaded attachments* contains an image (`listingHasImages`). In Document Mode the menu's items are enabled only when the attachments hold images (`attachmentsHaveImages`), since those are the only images the setting lays out there.

**Insert bars (Document Mode).** An `IndexInsertBar`, which lets users insert new files or folders between entries, is never placed directly before an attach folder. `BrowseEntryList` skips the leading bar when the first entry is an attach folder, and otherwise tells each row whether to draw one after it:

```ts
showInsertBarAfter={hasIndexFile && !nextEntry?.name.endsWith(ATTACH_SUFFIX)}
```

This prevents the user from inserting items between a file and its attachment folder.

---

## Single-File Mode (`src/components/views/BrowseFile.tsx`)

Clicking a file in the index tree replaces the folder listing with `BrowseFile`, which shows just that one file (see `single_file_browsing.md`). Without special handling the file's attachments would be invisible there, since the `.attach` folder is a separate listing entry rather than part of the file's own entry.

So when the browsed entry has `hasAttachFolder`, `BrowseFile` finds the sibling `<name>.attach` entry in the already-loaded listing and renders it below the file exactly as `BrowseView` does: a `FolderEntry` with `isAttachFolder` and `indentFolder` (the italic `*.attach` row), followed by `AttachFolderContents` at `level={1}`. No extra IPC is needed, because `readDirectory` has already pre-loaded the folder's `attachments`.

- **Hidden while editing**, since the maximized editor owns the whole pane then. Also hidden while the attach folder itself is cut, matching `BrowseView`'s filtering of cut rows.
- **Text/PDF files** fill the pane even in view mode. For those, the attachments block is capped at 40% of the height and scrolls on its own, so the entry keeps most of the pane.
- **Handlers**: rename/delete use `BrowseFile`'s reconcile-then-refresh handler. Clicking the folder row navigates into it (`setCurrentPath`, which also leaves single-file mode). Paste goes through `pasteIntoFolder`.
- The file entry itself still gets none of the attach-creation callbacks (`onPasteAsAttachment`, etc.); those remain listing-only.

---

## Paperclip Button (`src/components/entries/MarkdownEntry.tsx`)

The `PaperClipIcon` button appears on a `MarkdownEntry` row only when:

1. There are currently cut items waiting to be pasted (`hasAnyCutItems` over the store's items).
2. The `onPasteAsAttachment` callback prop is provided. Only the folder listing (`BrowseEntryRow`) passes it, so attachment rows and the single-file pane never show the button.
3. `entry.hasAttachFolder` is `false` (or absent). Once an attach folder exists, the user can use the normal Paste button on its `FolderEntry` directly.

```tsx
{hasCutItems && onPasteAsAttachment && !entry.hasAttachFolder && (
  <button
    type="button"
    onClick={(e) => { e.stopPropagation(); onPasteAsAttachment(entry.path); }}
    title="Paste cut items as attachments to this file"
  >
    <PaperClipIcon className="w-4 h-4 text-white" />
  </button>
)}
```

The handler is `pasteCutAsAttachment` in `src/renderer/attachmentOp.ts`, which `BrowseView` passes down as `onPasteAsAttachment`. It calls `ensureAttachFolder(filePath)` (below) and then the shared `pasteIntoFolder(attachFolderPath, items)` to move the cut items.

---

## Entry Menu: the Three "Attach:" Items (`src/components/menus/EntryPopupMenu.tsx`)

The hamburger menu on **any file entry's** row (Markdown, image, text, PDF or generic) ends with three attach items, separated from the other items by a divider. Their handlers are fire-and-forget workflows in `src/renderer/attachmentOp.ts`, run through `runOp` so failures reach the app-wide error dialog. `BrowseView` passes them down to the listing. All three create the attach folder on demand via `ensureAttachFolder`:

- **Attach: Clipboard** — `pasteClipboardAsAttachment` calls `ensureAttachFolder`, then `pasteFromClipboardOp(attachFolderPath)`. That writes the clipboard image or text as a timestamp-named file, reconciles the attach folder's index, and queues `setPendingScrollToFile` + `setPendingExpandFile` for the new file.
- **Attach: Existing File** — `attachFromFile` shows the OS file picker (`api.selectFile` → IPC `select-file`) **before** anything touches the disk, so cancelling leaves no empty attach folder behind. The chosen file is then **moved** (not copied) into the attach folder through the same path as a drag-and-drop attach:
  - `canDropAsAttachment` validates it. A refusal is reported as "it is this file itself, or is already attached to it".
  - `dropAsAttachment` (`src/renderer/dragAndDrop.ts`) creates the folder and performs the move with `completeEntryDrop`. That shares the drop's name-collision refusal, index reconciliation, store pruning and view refresh, so a file picked from the folder being browsed disappears from its old spot.
  - On success, the moved file is scrolled to and expanded (`setPendingScrollToFile` + `setPendingExpandFile`).
  - Because the move is a rename, it fails for a file on a different filesystem than the attach folder.
- **Attach: New Markdown** — `createAttachment` calls `createAttachmentFileOp` (`src/renderer/fileOpsUtil.ts`). That makes the attach folder and writes an **empty** `.md` file into it named by `generateTimestampFileName()`, the same convention as a new file inserted into a document, so no naming dialog is needed. It then reconciles the attach folder's index and queues `setPendingScrollToFile` + `setPendingEditFile` for the file. The user lands directly in the editor for a brand-new attachment and can rename it later. This is the only attach item that creates content rather than moving something that already exists.

All three end by reconciling the attach folder's index and refreshing the view.

### One set of handlers, every file type

Nothing about attachments is Markdown-specific — `<file>.attach` is keyed off the whole filename — so the three callbacks are declared once as **`AttachMenuProps`** (`src/components/entries/common/types.ts`) and mixed into every file entry's prop type (`MarkdownEntry`, `ImageEntry`, `TextEntry`, `PDFEntry`, `GenericEntry`). `FolderEntry` deliberately does not take them: a folder is already an attachment destination through its own Paste button.

Each callback takes the owning file's path, because one set of handlers (`attachmentOp.ts`, wired in by `BrowseView`) serves the whole listing. `BrowseEntryRow` groups the three into a single `attachMenuHandlers` object and spreads it into every file entry, so the listing can't drift into offering the items on some row types but not others. Each entry then spreads **`bindAttachMenu(entry.path, props)`** (`src/components/entries/common/EntryActionBar.tsx`) into its `EntryActionBar`, which converts the path-taking props into the zero-argument form the menu wants and leaves an omitted handler `undefined` (which hides that item). It's a plain module-level function, not a hook, so the React Compiler leaves it alone.

The **paperclip** button is the one attach affordance that is still Markdown-only (see above) — it is a `MarkdownEntry`-local button rather than a menu item.

### The pending-edit request has to survive an attachment path

`setPendingEditFile` is consumed by `usePendingBrowseIntents` (`src/components/views/usePendingBrowseIntents.ts`), BrowseView's hook for pending scroll/expand/edit requests. It waits for the new file's item to appear in the store, and **drops** the request once the file's folder can no longer show up in this listing. That test is `affectsBrowseListing(getParentPath(editFile), currentPath)`, not folder equality, precisely because of this feature. A new attachment's parent is the `.attach` folder, one level *below* `currentPath`, yet it is rendered as a row here. With a plain `isSamePath` check, the request would be dropped whenever the hook ran before the refreshed listing had added the new file to the store. The user would then be left staring at an unopened empty file.

---

## Creating the Folder: `ensureAttachFolder` (`src/renderer/fileOpsUtil.ts`)

The single place an attach folder comes into existence. Given a file path it:

1. Derives the attach folder path as `${filePath}${ATTACH_SUFFIX}`.
2. Returns it immediately if `api.pathExists` says it is already there.
3. Otherwise calls `api.createFolder`; on failure it reports via `setAppError` and returns `null`.
4. If the file lives in the folder currently being browsed **and** that folder is in Document Mode, calls `api.insertIntoIndexYaml(parentFolder, attachFolderName, fileName)` so the new folder lands immediately after its parent file rather than being appended to the end of the document by the next reconcile. The check is on the file's own parent folder, so a file nested inside another `.attach` folder does not wrongly consult the browsed folder's `hasIndexFile`.

Every attach path goes through it: the paperclip paste, the three "Attach:" menu items, and drag-and-drop (below).

---

## Drag-and-Drop: Dropping onto a File (`src/renderer/dragAndDrop.ts`)

Dragging any entry (by its icon handle, which is the `draggable` element) and dropping it **onto a file row** attaches it to that file — the folder is created on demand, so no prior cut is needed.

The drop target lives in **`EntryShell.tsx`**, the shared skeleton behind every file-type entry, so Markdown, Text, Image, PDF and Generic rows all accept attachment drops from one wiring. It uses the `useDropTarget` hook (`src/components/entries/common/useDropTarget.ts`), which owns the drag-over highlight (`ENTRY_DROP_TARGET`) and reads the `DataTransfer` synchronously — the payload must be parsed before any `await`, since the `DataTransfer` only lives for the duration of the event dispatch.

Two functions do the work:

- **`canDropAsAttachment(payload, filePath)`** — validation. Only the "file dropped onto itself" case is attachment-specific (without it, dragging a file onto its own row would create `<file>.attach` and move the file inside). Everything else is delegated to the existing `canDropInto(payload, filePath + ATTACH_SUFFIX)`, which already rejects a drop onto the payload itself (so `X.md.attach` cannot be dropped back onto `X.md`), a drop into the payload's current parent (so an item already attached to the file is refused), and a folder dropped into its own descendant.
- **`dropAsAttachment(payload, filePath)`** — calls `ensureAttachFolder`, then `completeEntryDrop`.

**`completeEntryDrop(payload, destFolder)`** is the routine shared by all four drop targets (browse-view folders, browse-view files, index-tree folders, breadcrumb segments), which therefore differ only in how they compute the destination folder. It performs the move via `moveEntryIntoFolder` → `pasteCutItems` (the same primitive as cut/paste, so the name-collision check and index reconciliation are not duplicated), reports any failure through `setAppError`, prunes the moved path from the item store, reloads both affected folders in the index tree, and refreshes the browse view (`refreshDirectory()`) when it is showing an affected folder.

"Showing an affected folder" is decided by **`affectsBrowseListing(folder, currentPath)`**, and attachments are exactly why it is not a simple `folder === currentPath`. Because `readDirectory` pre-loads `.attach` contents into the listing, attachment files are on screen as rows while living in a subfolder — so a folder below `currentPath` is visible precisely when every path segment between the two is itself an attachment folder (an ordinary subfolder's contents are not rendered). Getting this wrong is a stale-row bug in both directions: dragging an attachment *out* to an index-tree folder leaves the row behind, and a newly created `.attach` folder (which is neither the source nor the destination of the move) never appears.

Note the folder is created before the move is attempted. A name collision is impossible in a folder that was just created, so the only way this leaves an empty `.attach` behind is a genuine filesystem error during the rename.

---

## The Index Tree Shows Attach Folders Under Their File

In `IndexTreeView` a `<file>.attach` folder is **not** listed among its folder's children;
it appears as the **first child of its owning file**, labelled `*.attach` (the same label
`FolderEntry` uses with `indentFolder`; such nodes carry `isOwnedAttach`). It is an ordinary folder node otherwise: clicking
it expands it lazily via `readDirectory`, and it can be dropped onto, pasted into, renamed,
and so on. The node keeps its real name and path (`notes.md.attach`) — only the row's label
is rewritten (`TreeFileRow`), because drag, rename, cut and paste all need the real name.

Clicking any file in the tree still opens it in single-file mode, and now also **toggles the
file's expansion** — showing its attach folder. A file that owns an attach folder carries a small
amber paperclip after its name (`data-testid="tree-attach-indicator"`), so the user can tell which
files have attachments before expanding them.

### Where the data comes from — no extra I/O

`readDirectory` already sets `hasAttachFolder` on every owning file in one Set pass over the
listing (see Pass 2 above). `makeTreeNodes` copies that flag onto the file's `FileNode`, so
the tree knows which files own an attach folder without any lookup or filesystem call of its
own.

### Building the children — `src/renderer/treeNodes.ts`

All tree-children construction lives in this one module:

| Function | Role |
|----------|------|
| `makeTreeNodes` / `mergeTreeNodes` | A folder's children. An `.attach` folder whose owning file is in the listing is dropped here (it shows under the file); an **orphaned** one — its file was moved away or deleted — stays as an ordinary folder under its real name, so it never disappears from the tree. |
| `makeFileChildren(file)` | A file's children: `[attachNode]`, or `[]` without one. The one place they are assembled. |
| `expandFileNode(node)` | Expands a file on click or reveal: re-shows cached children, otherwise calls `makeFileChildren`. No I/O. |

A file's children are built **lazily, on its first expand**, not in `makeTreeNodes`: a file
node's `children === null` means "never expanded".

Keeping it in sync:

- **`mergeTreeNodes`** treats a flipped `hasAttachFolder` as a change. An already-loaded file
  gets its attach child added or removed (`syncAttachChild`) with its expansion kept, so deleting the attach folder from the tree, or creating one by drag-and-drop or the
  "Attach:" menu items, shows up under an expanded file on the next reload of its folder.
- **`refreshExpandedNodes`** also recurses into expanded *file* nodes, refreshing an expanded
  attach folder beneath them.
- **`findTreeNodeByPath`** already walks every `FileNode` child, so `reloadExpandedTreeFolder`
  on an attach folder path (e.g. from `completeEntryDrop`) finds it under its file.
- **Collapse All** collapses file nodes too, so attach folders under files fold away.
- **Reveal in tree** (`expandToPath` in `IndexTreeView`) expands the owning file when the next
  path segment is an attach folder, so revealing an attachment reaches it.

Every path that puts folder children into the tree still goes through the builder:

| Path | Builder |
|------|---------|
| Root load, lazy expand, reveal walk (`IndexTreeView.tsx`) | `makeTreeNodes` / `mergeTreeNodes` |
| `reloadExpandedTreeFolder` — drag-and-drop, cut/paste, rename, delete | `mergeTreeNodes` |
| `refreshExpandedNodes` (`src/renderer/treeNodes.ts`, called by `refreshIndexTree` in `src/renderer/directoryLoader.ts`) — full rebuild behind `refreshDirectory` | `mergeTreeNodes` |

Membership and display order are decided in one place each, which is what keeps the tree from
disagreeing with itself. The builders decide **which entries exist**; `flattenVisible`
(`IndexTreeView.tsx`) decides **what order rows appear in**, at render time — index-ordered
(Document Mode) sibling lists keep the order they were built with, and every other list is sorted there, with the
folders-on-top setting applied. So no builder sorts.

**Why it is written this way.** `refreshExpandedNodes` originally built its child nodes by hand,
and every difference from the shared builder was either a bug that appeared only after a
`refreshDirectory` and then healed on the next collapse/expand, or dead code — e.g. it had no
attach filter, so renaming an item from the tree made the browsed folder's attach folder pop into
the tree as a top-level folder. Any new tree refresh should call the builders; it does not
assemble `FileNode`s itself.

**Browse-view refresh from tree actions.** Since tree actions can now target an attach folder
(paste, new folder, rename, delete inside it), `IndexTreeView` decides whether to refresh the
browse view with `affectsBrowseListing` rather than `folder === currentPath`, the same rule
`completeEntryDrop` uses.

Cutting a file still leaves its attach folder behind, so `IndexTreeView` confirms that case
first (`cutOrphanAttachTarget`). The browse view does the same: its Cut button
(`handleCutClick` in `BrowseToolbar.tsx`) opens the `cutOrphanConfirm` dialog when a selected
file's attach folder is not also selected.

---

## Rename Synchronization (`src/main/fileUtil.ts`)

When the user renames a file (the inline rename input in the listing, or a rename from the index tree), the `rename-file` IPC handler (`api.renameFile`) calls `renameEntry` in `src/main/fileUtil.ts`, which renames the file, updates its `.INDEX.yaml` entry, and then automatically renames the sibling attach folder if one exists.

`renameEntry` never replaces anything at the destination: `fs.rename` silently overwrites its target, so before each rename (the file's, then the attach folder's) it checks the destination with `lstat` and refuses when a *different* entry is there — a file, a folder, or even a dangling symlink. The only occupant it allows is the source itself, reached by a case-only rename (`Readme.md` → `README.md`) on a case-insensitive filesystem. When the file's destination is taken the whole rename is refused (`renameFile` resolves to false); when only the attach folder's new name is taken, the file is renamed and the attach folder is left where it was under its old name.

This is done unconditionally in the main process, so the file and its attach folder are renamed together in one IPC round-trip. The index YAML entry for the attach folder is also updated via `renameInIndexYaml`.

The attach folder is only carried along **within the same directory**. A *move* through `renameFile`, such as cut/paste or drag-and-drop, leaves the attach folder behind, which is why cutting a file without its attach folder asks for confirmation. The one move that takes the attach folder along is **Make Folder** (`makeFolderForFileOp` in `src/renderer/fileOpsUtil.ts`), which wraps a file in a new folder and moves its `.attach` folder in explicitly.

---

## Document Mode Ordering (`src/main/indexUtil.ts`)

An attach folder can end up in the wrong position in `.INDEX.yaml` when entries are reordered (Move Up / Down / Top / Bottom, positional paste), and also when the folder itself (re)appears on disk — e.g. it was cut out of the document and pasted back, or moved back in with a file manager — since reconciliation appends new entries at the end. The invariant — every `<file>.attach` entry sits immediately after `<file>` — is restored by `reorderAttachFolders`, which **every** index writer that can change order folds into its own single write: `moveInIndexYaml`, `moveToEdgeInIndexYaml`, `insertIntoIndexYaml`, and `reconcileIndexedFiles`. Because reconcile runs on every navigation, an index that was already out of order is healed the next time the folder is opened.

**`reorderAttachFolders(files: IndexEntry[]): IndexEntry[]`** (private helper):

1. Partitions the `IndexEntry[]` into a `Map<string, IndexEntry>` of *owned* attach entries (`attMap` — those whose owning file is also listed) and a plain array of everything else.
2. Rebuilds the list by emitting each remaining entry followed by its attach sibling (looked up from `attMap`) if one exists, following the chain for an attach folder that itself has one (`x.md.attach.attach`).
3. An **orphaned** attach entry (its owning file is not listed — e.g. the file was moved away) is treated as an ordinary entry and keeps its position, rather than jumping to the end of the document on the next reconcile.
4. Detects whether any change occurred by comparing names position-by-position; returns the original array reference unchanged if nothing moved, so the caller can skip the file write.

It is deliberately *not* a separate exported pass. An earlier `validateAttachFolderLocation(dirPath)` did the reorder as a follow-up read-modify-write, but since it also took the per-directory index lock, calling it from an already-locked move would deadlock (see `document_mode.md` § Atomic, Serialized Index Updates). Folding the reorder into the move's existing write removes both the deadlock and a gratuitous second disk write.

---

## Global Store Interaction (`src/store/items.ts`)

When a directory listing is installed in the store (`applyDirectoryListing`), each `.attach` folder's pre-loaded contents are added to the items Map alongside the listing:

```ts
const incoming = entries.flatMap(file => [
  toIncomingItem(file),
  ...(file.attachments ?? []).map(toIncomingItem),
]);
```

So every attachment row has its own `ItemData` (expansion, editing, selection, cut state). The entry components and the bulk operations (select, cut, delete) work on attachments without any special-casing. `syncDirectoryItems` upserts these non-children but never prunes them, since pruning only looks at direct children of the loaded folder. On a rename, `remapEntry` remaps the paths of a listing entry's pre-loaded `attachments` along with the entry itself.

---

## Key Files Summary

| File | Role |
|------|------|
| `src/shared/specialFiles.ts` | The `ATTACH_SUFFIX` constant, shared by the main process and the renderer |
| `src/shared/shared.ts` | `FileEntry.attachments` and `FileEntry.hasAttachFolder` fields |
| `src/main/fileUtil.ts` | Pre-loads attach folder contents and sets `hasAttachFolder` during directory scan |
| `src/components/views/BrowseView.tsx` | Wires the attach handlers from `attachmentOp.ts` into the listing |
| `src/components/views/BrowseEntryList.tsx` | Detects owned attach folders; suppresses insert bars before them; image-grid handling |
| `src/components/views/BrowseEntryRow.tsx` | Renders an owned attach folder (and its contents) only while its file is expanded; `attachMenuHandlers` |
| `src/renderer/attachmentOp.ts` | `pasteCutAsAttachment`, `pasteClipboardAsAttachment`, `attachFromFile`, `createAttachment` — the per-file attach workflows |
| `src/components/views/usePendingBrowseIntents.ts` | Consumes the pending edit for a new attachment (uses `affectsBrowseListing`) |
| `src/components/views/AttachFolderContents.tsx` | Recursive renderer for an attach folder's contents, shared by both panes; lays images out in the image grid |
| `src/components/views/imageGrid.ts` | Image-grid classes and tests (`isImageGridActive`, `imageGridClass`, `listingHasImages`, `attachmentsHaveImages`), shared by the listing and the attachments |
| `src/components/views/ImageAttachmentsLink.tsx` | The "Attachments" link shown under an image whose attach folder the grid hides |
| `src/components/views/BrowseFile.tsx` | Shows the browsed file's attach folder and contents in single-file mode |
| `src/renderer/fileOpsUtil.ts` | `ensureAttachFolder` — the one place an `.attach` folder is created; `createAttachmentFileOp` — creates a new empty Markdown attachment and queues the edit |
| `src/renderer/dragAndDrop.ts` | `canDropAsAttachment`, `dropAsAttachment`, and the shared `completeEntryDrop` |
| `src/components/entries/common/EntryShell.tsx` | Makes every file-type entry a drop target for attachments |
| `src/components/entries/common/useDropTarget.ts` | Drag-over highlight state + drop handlers for a single row |
| `src/components/entries/MarkdownEntry.tsx` | Paperclip button (`PaperClipIcon`) shown when cut items exist and no attach folder yet |
| `src/components/entries/common/types.ts` | `AttachMenuProps` — the three attach callbacks every file entry accepts |
| `src/components/entries/common/EntryActionBar.tsx` | `bindAttachMenu` — binds those callbacks to the entry's path for the popup menu |
| `src/components/entries/FolderEntry.tsx` | `isAttachFolder` hides the move buttons in Document Mode; `indentFolder` indents the row and labels it `*.attach` |
| `src/main/indexUtil.ts` | `reorderAttachFolders` — keeps `.INDEX.yaml` ordering correct after moves |
| `src/main/fileUtil.ts` | `renameEntry` (behind the IPC `rename-file` handler) renames the sibling `.attach` folder and never overwrites an existing entry |
| `src/store/items.ts` | `applyDirectoryListing` adds each attach folder's contents to the items Map; `remapEntry` remaps them on rename |
| `src/renderer/treeNodes.ts` | `makeTreeNodes` / `mergeTreeNodes` / `makeFileChildren` / `expandFileNode` / `refreshExpandedNodes` — the only builders of index-tree children; attach folders become the first child of their owning file |
