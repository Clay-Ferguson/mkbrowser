import { describe, it, expect, beforeEach } from 'vitest';
import { useAS } from '../src/store/core';
import type { FileEntry } from '../src/shared/shared';
import {
  cutSingleItem,
  deleteItems,
  getCutItems,
  getCutPaths,
  getItem,
  isCacheValid,
  renameItem,
  clearAllCutItems,
  setItemContent,
  setItemEditContent,
  setItemExpanded,
  setItemSelected,
  syncDirectoryItems,
  upsertItems,
  applyDirectoryListing,
  setSymlinkSource,
  clearSymlinkSource,
} from '../src/store/items';
import { canPasteSymlinkInto, openSymlinkTarget } from '../src/renderer/symlinkOps';

const DIR = '/notes';
const NOTE = '/notes/note.md';

/** A listing entry as the directory loader supplies it. */
function entry(path: string, overrides: Partial<{ isDirectory: boolean; modifiedTime: number; createdTime: number; size: number }> = {}) {
  return {
    path,
    name: path.substring(path.lastIndexOf('/') + 1),
    isDirectory: false,
    modifiedTime: 1000,
    createdTime: 1000,
    ...overrides,
  };
}

/** Put a note in the store, cut it, and cache some content for it. */
function seedCutNote(createdTime = 1000): void {
  syncDirectoryItems(DIR, [entry(NOTE, { createdTime })]);
  setItemContent(NOTE, 'original body', 1000);
  setItemSelected(NOTE, true);
  useAS.getState().cutSelectedItems();
}

describe('items store — stale entry reconciliation', () => {
  beforeEach(() => {
    useAS.setState({ items: new Map() });
  });

  describe('mergeItem: a different file at the same path', () => {
    it('drops isCut when createdTime shows the file was replaced', () => {
      seedCutNote(1000);
      expect(getCutItems().map(i => i.path)).toEqual([NOTE]);

      // Same path, different birth time: the original was deleted and something
      // else was created in its place (git checkout, sync client, terminal).
      syncDirectoryItems(DIR, [entry(NOTE, { modifiedTime: 5000, createdTime: 5000 })]);

      expect(getCutItems()).toEqual([]);
      expect(getItem(NOTE)?.isCut).toBe(false);
    });

    it('drops isSelected and cached content when the file was replaced', () => {
      syncDirectoryItems(DIR, [entry(NOTE)]);
      setItemContent(NOTE, 'original body', 1000);
      setItemSelected(NOTE, true);

      syncDirectoryItems(DIR, [entry(NOTE, { modifiedTime: 5000, createdTime: 5000 })]);

      const item = getItem(NOTE);
      expect(item?.isSelected).toBe(false);
      expect(item?.content).toBeUndefined();
      expect(item?.createdTime).toBe(5000);
    });

    it('treats a file/folder flip at the same path as a replacement', () => {
      seedCutNote();

      syncDirectoryItems(DIR, [entry(NOTE, { isDirectory: true })]);

      expect(getItem(NOTE)?.isCut).toBe(false);
      expect(getItem(NOTE)?.isDirectory).toBe(true);
    });

    it('keeps flags and cached content across an ordinary edit (same createdTime)', () => {
      seedCutNote(1000);

      // Touched, not replaced: mtime moves, birth time does not.
      syncDirectoryItems(DIR, [entry(NOTE, { modifiedTime: 5000, createdTime: 1000 })]);

      const item = getItem(NOTE);
      expect(item?.isCut).toBe(true);
      expect(item?.modifiedTime).toBe(5000);
      // Content cached before the change is still invalidated.
      expect(item?.content).toBeUndefined();
    });

    it('keeps flags when the caller supplies no createdTime at all', () => {
      seedCutNote(1000);

      upsertItems([{ path: NOTE, name: 'note.md', isDirectory: false, modifiedTime: 9000 }]);

      expect(getItem(NOTE)?.isCut).toBe(true);
    });
  });

  describe('setItemContent: adopting the post-save birthtime', () => {
    // The atomic save (temp file + rename) gives the file a new inode, so its
    // birthtime changes on every in-app save. The save flow passes the
    // post-write stat's birthtime into setItemContent; without adopting it,
    // the next directory refresh would see an unknown createdTime and wipe the
    // entry as "replaced" — blanking every saved file's content (and, because
    // nothing re-triggered the content loader, it stayed blank until restart).
    it('a refresh after an in-app save is not treated as a replacement', () => {
      seedCutNote(1000);

      // Save: post-write stat says mtime=2000, birthtime=2000 (new inode).
      setItemContent(NOTE, 'saved body', 2000, 10, 2000);
      expect(getItem(NOTE)?.createdTime).toBe(2000);
      expect(isCacheValid(NOTE)).toBe(true);

      // The refresh triggered after the save (or by creating another file)
      // reports the same post-save stat — an ordinary edit, not a replacement.
      syncDirectoryItems(DIR, [entry(NOTE, { modifiedTime: 2000, createdTime: 2000, size: 10 })]);

      const item = getItem(NOTE);
      expect(item?.content).toBe('saved body');
      expect(item?.isCut).toBe(true);
      expect(isCacheValid(NOTE)).toBe(true);
    });

    it('keeps the existing createdTime when none is supplied (plain read)', () => {
      seedCutNote(1000);

      setItemContent(NOTE, 'read body', 1000, 9);

      expect(getItem(NOTE)?.createdTime).toBe(1000);
    });
  });

  describe('syncDirectoryItems: pruning vanished entries', () => {
    it('removes cached entries the listing no longer contains', () => {
      seedCutNote();
      syncDirectoryItems(DIR, [entry('/notes/other.md')]);

      expect(getItem(NOTE)).toBeUndefined();
      expect(getCutItems()).toEqual([]);
      expect(getItem('/notes/other.md')).toBeDefined();
    });

    it('takes the cached subtree of a vanished folder with it', () => {
      syncDirectoryItems(DIR, [entry('/notes/sub', { isDirectory: true })]);
      syncDirectoryItems('/notes/sub', [entry('/notes/sub/deep.md')]);
      setItemSelected('/notes/sub/deep.md', true);

      // /notes/sub is gone from the listing of /notes.
      syncDirectoryItems(DIR, []);

      expect(getItem('/notes/sub')).toBeUndefined();
      expect(getItem('/notes/sub/deep.md')).toBeUndefined();
    });

    it('leaves entries from other folders alone', () => {
      syncDirectoryItems('/other', [entry('/other/keep.md')]);
      setItemSelected('/other/keep.md', true);

      syncDirectoryItems(DIR, [entry(NOTE)]);

      expect(getItem('/other/keep.md')?.isSelected).toBe(true);
    });

    it('does not prune non-child items passed alongside the listing (attachments)', () => {
      // applyDirectoryListing passes each .attach folder's pre-loaded attachments
      // in the same batch; they live under a subfolder, so they are not direct
      // children of the loaded dir.
      const attachment = entry('/notes/attachments/pic.png');
      syncDirectoryItems(DIR, [entry(NOTE), attachment]);

      expect(getItem('/notes/attachments/pic.png')).toBeDefined();

      // A second load of the same listing must not sweep the attachment away.
      syncDirectoryItems(DIR, [entry(NOTE), attachment]);
      expect(getItem('/notes/attachments/pic.png')).toBeDefined();
    });

    it('prunes children even when the listing is empty', () => {
      seedCutNote();

      syncDirectoryItems(DIR, []);

      expect(getItem(NOTE)).toBeUndefined();
    });

    it('upsertItems stays purely additive (its items are not a complete listing)', () => {
      seedCutNote();

      upsertItems([entry('/notes/other.md')]);

      expect(getItem(NOTE)?.isCut).toBe(true);
      expect(getItem('/notes/other.md')).toBeDefined();
    });
  });

  describe('content cache invalidation timestamps', () => {
    it('keeps the cache when mtime and size are unchanged', () => {
      syncDirectoryItems(DIR, [entry(NOTE, { size: 10 })]);
      setItemContent(NOTE, '0123456789', 1000, 10);

      syncDirectoryItems(DIR, [entry(NOTE, { size: 10 })]);

      expect(getItem(NOTE)?.content).toBe('0123456789');
      expect(isCacheValid(NOTE)).toBe(true);
    });

    it('invalidates an equal-mtime external overwrite when the size differs', () => {
      // Coarse-mtime filesystems (1–2s granularity) can report the same mtime
      // for an external edit; the size comparison still catches it.
      syncDirectoryItems(DIR, [entry(NOTE, { size: 10 })]);
      setItemContent(NOTE, '0123456789', 1000, 10);

      syncDirectoryItems(DIR, [entry(NOTE, { size: 12 })]);

      expect(getItem(NOTE)?.content).toBeUndefined();
      expect(isCacheValid(NOTE)).toBe(false);
    });

    it('invalidates when the mtime moves backward (restore from backup)', () => {
      syncDirectoryItems(DIR, [entry(NOTE, { modifiedTime: 5000 })]);
      setItemContent(NOTE, 'body', 5000);

      syncDirectoryItems(DIR, [entry(NOTE, { modifiedTime: 1000 })]);

      expect(getItem(NOTE)?.content).toBeUndefined();
    });

    it('invalidates a cache stamp that ran ahead of the real disk mtime', () => {
      // A stamp ahead of the disk mtime (e.g. a wall-clock guess) used to pass
      // the old `>` / `>=` checks forever, hiding every later external edit.
      syncDirectoryItems(DIR, [entry(NOTE)]);
      setItemContent(NOTE, 'body', 2000);

      syncDirectoryItems(DIR, [entry(NOTE, { modifiedTime: 1000 })]);

      expect(getItem(NOTE)?.content).toBeUndefined();
    });

    it('does not validate stale content committed after a refresh recorded a newer mtime', () => {
      syncDirectoryItems(DIR, [entry(NOTE)]);
      // A refresh lands with mtime 2000 while a read of the older content is
      // still in flight...
      syncDirectoryItems(DIR, [entry(NOTE, { modifiedTime: 2000 })]);
      // ...then the in-flight read commits, stamped with the mtime it read at.
      setItemContent(NOTE, 'stale body', 1000);

      // The newer metadata survives and the stale content is not cache-valid.
      expect(getItem(NOTE)?.modifiedTime).toBe(2000);
      expect(isCacheValid(NOTE)).toBe(false);
    });
  });

  describe('no-op refreshes keep object identity', () => {
    it('syncDirectoryItems keeps the items Map and every entry reference when nothing changed', () => {
      syncDirectoryItems(DIR, [entry(NOTE, { size: 10 }), entry('/notes/other.md')]);
      setItemContent(NOTE, '0123456789', 1000, 10);
      const itemsBefore = useAS.getState().items;
      const noteBefore = getItem(NOTE);
      const otherBefore = getItem('/notes/other.md');

      syncDirectoryItems(DIR, [entry(NOTE, { size: 10 }), entry('/notes/other.md')]);

      expect(useAS.getState().items).toBe(itemsBefore);
      expect(getItem(NOTE)).toBe(noteBefore);
      expect(getItem('/notes/other.md')).toBe(otherBefore);
    });

    it('upsertItems keeps the items Map when nothing changed', () => {
      upsertItems([entry(NOTE)]);
      const itemsBefore = useAS.getState().items;
      const noteBefore = getItem(NOTE);

      upsertItems([entry(NOTE)]);

      expect(useAS.getState().items).toBe(itemsBefore);
      expect(getItem(NOTE)).toBe(noteBefore);
    });

    it('replaces only the entry that changed', () => {
      syncDirectoryItems(DIR, [entry(NOTE), entry('/notes/other.md')]);
      const otherBefore = getItem('/notes/other.md');
      const noteBefore = getItem(NOTE);

      syncDirectoryItems(DIR, [entry(NOTE, { modifiedTime: 2000 }), entry('/notes/other.md')]);

      expect(getItem(NOTE)).not.toBe(noteBefore);
      expect(getItem(NOTE)?.modifiedTime).toBe(2000);
      expect(getItem('/notes/other.md')).toBe(otherBefore);
    });
  });
});

describe('renameItem / deleteItems — path-holding slices stay in sync', () => {
  /** A calendar event originating from `filePath`. */
  function event(id: string, filePath?: string) {
    return { id, title: id, start: new Date(0), end: new Date(0), filePath };
  }

  beforeEach(() => {
    useAS.setState({ items: new Map() });
    useAS.setState({
      settings: { ...useAS.getState().settings, bookmarks: [] },
      calendarEvents: null,
    });
  });

  describe('renameItem: bookmarks', () => {
    it('remaps a bookmark to the renamed path itself and reports the change', () => {
      useAS.setState({
        settings: { ...useAS.getState().settings, bookmarks: [{ path: NOTE, name: 'note' }] },
      });

      expect(renameItem(NOTE, '/notes/renamed.md', 'renamed.md')).toBe(true);

      expect(useAS.getState().settings.bookmarks).toEqual([{ path: '/notes/renamed.md', name: 'note' }]);
    });

    it('remaps bookmarks to descendants of a renamed folder', () => {
      useAS.setState({
        settings: {
          ...useAS.getState().settings,
          bookmarks: [
            { path: '/notes/deep/a.md', name: 'a' },
            { path: '/notes-archive/b.md', name: 'sibling with the old name as a prefix' },
            { path: '/other/c.md', name: 'unrelated' },
          ],
        },
      });

      expect(renameItem(DIR, '/journal', 'journal')).toBe(true);

      expect(useAS.getState().settings.bookmarks).toEqual([
        { path: '/journal/deep/a.md', name: 'a' },
        { path: '/notes-archive/b.md', name: 'sibling with the old name as a prefix' },
        { path: '/other/c.md', name: 'unrelated' },
      ]);
    });

    it('collapses a collision when the renamed path already carries a stale bookmark', () => {
      useAS.setState({
        settings: {
          ...useAS.getState().settings,
          bookmarks: [
            { path: '/notes/renamed.md', name: 'stale, left behind by a delete' },
            { path: NOTE, name: 'note' },
          ],
        },
      });

      expect(renameItem(NOTE, '/notes/renamed.md', 'renamed.md')).toBe(true);

      expect(useAS.getState().settings.bookmarks).toEqual([{ path: '/notes/renamed.md', name: 'note' }]);
    });

    it('returns false and leaves settings untouched when no bookmark matches', () => {
      const before = useAS.getState().settings;

      expect(renameItem(NOTE, '/notes/renamed.md', 'renamed.md')).toBe(false);

      expect(useAS.getState().settings).toBe(before);
    });
  });

  describe('renameItem: calendar events', () => {
    it('remaps events whose files live under a renamed folder', () => {
      useAS.setState({
        calendarEvents: [event('in', '/notes/cal/meet.md'), event('out', '/other/x.md'), event('none')],
      });

      renameItem(DIR, '/journal', 'journal');

      expect(useAS.getState().calendarEvents?.map(e => e.filePath)).toEqual([
        '/journal/cal/meet.md',
        '/other/x.md',
        undefined,
      ]);
    });
  });

  describe('renameItem: items map', () => {
    it('still re-keys the entry and its cached descendants, preserving state', () => {
      syncDirectoryItems(DIR, [entry(NOTE)]);
      setItemContent(NOTE, 'body', 1000);
      setItemSelected(NOTE, true);

      renameItem(DIR, '/journal', 'journal');

      expect(getItem(NOTE)).toBeUndefined();
      const moved = getItem('/journal/note.md');
      expect(moved?.content).toBe('body');
      expect(moved?.isSelected).toBe(true);
    });

    it('remaps the other slices even when the renamed path is not cached', () => {
      useAS.setState({
        settings: { ...useAS.getState().settings, bookmarks: [{ path: '/uncached/a.md', name: 'a' }] },
      });

      renameItem('/uncached', '/moved', 'moved');

      expect(useAS.getState().settings.bookmarks).toEqual([{ path: '/moved/a.md', name: 'a' }]);
    });
  });

  describe('renameItem: navigation paths', () => {
    beforeEach(() => {
      useAS.setState({
        currentPath: '/root',
        browseFileName: null,
        highlightItem: null,
        pendingScrollToFile: null,
        pendingEditFile: null,
        pendingExpandFile: null,
        pendingIndexTreeReveal: null,
      });
    });

    it('moves currentPath when an ancestor of the browsed folder is renamed', () => {
      useAS.setState({
        currentPath: '/root/A/B',
        highlightItem: '/root/A/B/x.md',
        pendingScrollToFile: '/root/A/B/x.md',
        pendingEditFile: '/root/A/B/y.md',
      });

      renameItem('/root/A', '/root/A2', 'A2');

      const s = useAS.getState();
      expect(s.currentPath).toBe('/root/A2/B');
      expect(s.highlightItem).toBe('/root/A2/B/x.md');
      expect(s.pendingScrollToFile).toBe('/root/A2/B/x.md');
      expect(s.pendingEditFile).toBe('/root/A2/B/y.md');
    });

    it('moves currentPath when the browsed folder itself is renamed', () => {
      useAS.setState({ currentPath: '/root/A' });

      renameItem('/root/A', '/root/A2', 'A2');

      expect(useAS.getState().currentPath).toBe('/root/A2');
    });

    it('leaves currentPath alone for a sibling sharing the old name as a prefix', () => {
      useAS.setState({ currentPath: '/root/A-archive' });

      renameItem('/root/A', '/root/A2', 'A2');

      expect(useAS.getState().currentPath).toBe('/root/A-archive');
    });

    it('updates browseFileName when the single file being viewed is renamed', () => {
      useAS.setState({ currentPath: '/root', browseFileName: 'note.md' });

      renameItem('/root/note.md', '/root/renamed.md', 'renamed.md');

      expect(useAS.getState().currentPath).toBe('/root');
      expect(useAS.getState().browseFileName).toBe('renamed.md');
    });
  });
});

describe('symlinkSource — the pending "Copy Symlink" item', () => {
  beforeEach(() => {
    useAS.setState({ items: new Map(), symlinkSource: null });
  });

  it('is set by Copy Symlink and forgotten by clearSymlinkSource', () => {
    setSymlinkSource({ path: NOTE, name: 'note.md', isDirectory: false });
    expect(useAS.getState().symlinkSource).toEqual({ path: NOTE, name: 'note.md', isDirectory: false });

    clearSymlinkSource();
    expect(useAS.getState().symlinkSource).toBeNull();
  });

  it('follows a rename of the item itself, name included', () => {
    setSymlinkSource({ path: NOTE, name: 'note.md', isDirectory: false });

    renameItem(NOTE, '/notes/renamed.md', 'renamed.md');

    expect(useAS.getState().symlinkSource).toEqual({ path: '/notes/renamed.md', name: 'renamed.md', isDirectory: false });
  });

  it('follows a rename of a folder above the item, keeping its name', () => {
    setSymlinkSource({ path: NOTE, name: 'note.md', isDirectory: false });

    renameItem(DIR, '/journal', 'journal');

    expect(useAS.getState().symlinkSource).toEqual({ path: '/journal/note.md', name: 'note.md', isDirectory: false });
  });

  it('ignores a rename of an unrelated sibling sharing its name as a prefix', () => {
    setSymlinkSource({ path: DIR, name: 'notes', isDirectory: true });

    renameItem('/notes-archive', '/old', 'old');

    expect(useAS.getState().symlinkSource?.path).toBe(DIR);
  });

  it('is cleared when the item or a folder above it is deleted', () => {
    setSymlinkSource({ path: NOTE, name: 'note.md', isDirectory: false });
    deleteItems(['/notes/other.md']);
    expect(useAS.getState().symlinkSource?.path).toBe(NOTE);

    deleteItems([DIR]);
    expect(useAS.getState().symlinkSource).toBeNull();
  });
});

describe('canPasteSymlinkInto', () => {
  const file = { path: '/notes/a/note.md', name: 'note.md', isDirectory: false };
  const folder = { path: '/notes/a', name: 'a', isDirectory: true };

  it('is false when nothing has been copied', () => {
    expect(canPasteSymlinkInto(null, '/notes/b')).toBe(false);
  });

  it("is false for the copied item's own folder", () => {
    expect(canPasteSymlinkInto(file, '/notes/a')).toBe(false);
    expect(canPasteSymlinkInto(folder, '/notes')).toBe(false);
  });

  it('is false for a copied folder itself or anything beneath it', () => {
    expect(canPasteSymlinkInto(folder, '/notes/a')).toBe(false);
    expect(canPasteSymlinkInto(folder, '/notes/a/sub')).toBe(false);
  });

  it('is true for any other folder', () => {
    expect(canPasteSymlinkInto(file, '/notes/b')).toBe(true);
    expect(canPasteSymlinkInto(file, '/notes/a/sub')).toBe(true);
    expect(canPasteSymlinkInto(folder, '/notes/a-archive')).toBe(true);
  });
});

describe('openSymlinkTarget — "Open Symlink"', () => {
  beforeEach(() => {
    useAS.setState({
      rootPath: '/notes',
      currentPath: '/notes/links',
      currentView: 'browser',
      browseFileName: null,
      highlightItem: null,
      appError: null,
    });
  });

  it("browses a folder link's original as a listing", () => {
    useAS.setState({ browseFileName: 'other.md' });

    openSymlinkTarget('docs', '/notes/projects/docs', true);

    const s = useAS.getState();
    expect(s.currentPath).toBe('/notes/projects/docs');
    expect(s.browseFileName).toBeNull();
  });

  it("opens a file link's original alone in single-file mode, highlighted", () => {
    openSymlinkTarget('plan.md', '/notes/projects/plan.md', false);

    const s = useAS.getState();
    expect(s.currentPath).toBe('/notes/projects');
    expect(s.browseFileName).toBe('plan.md');
    expect(s.highlightItem).toBe('/notes/projects/plan.md');
  });

  it('refuses an original outside the root folder, leaving the view where it was', () => {
    openSymlinkTarget('plan.md', '/elsewhere/plan.md', false);

    const s = useAS.getState();
    expect(s.currentPath).toBe('/notes/links');
    expect(s.browseFileName).toBeNull();
    expect(s.appError).toMatch(/outside the root folder/);
  });
});

describe('currentEntries — the folder listing stays in step with the items Map', () => {
  const OTHER = '/notes/other.md';
  const ATTACH = '/notes/note.md.attach';
  const ATTACHED = '/notes/note.md.attach/pic.png';

  /** A full `FileEntry`, as `readDirectory` returns it. */
  function row(path: string, extra: Partial<FileEntry> = {}): FileEntry {
    return { ...entry(path), isMarkdown: path.endsWith('.md'), ...extra };
  }

  beforeEach(() => {
    useAS.setState({ items: new Map() });
    useAS.setState({ currentEntries: [] });
  });

  it('applyDirectoryListing installs the listing and its items (attachments included) together', () => {
    const listing = [
      row(NOTE, { attachments: [row(ATTACHED)] }),
      row(OTHER),
    ];
    const states: { entries: number; hasItems: boolean }[] = [];
    const unsubscribe = useAS.subscribe(s => {
      states.push({ entries: s.currentEntries.length, hasItems: s.items.has(NOTE) && s.items.has(ATTACHED) });
    });
    applyDirectoryListing(DIR, listing);
    unsubscribe();

    expect(useAS.getState().currentEntries).toBe(listing);
    // One atomic update: no subscriber ever saw the listing without its items.
    expect(states).toEqual([{ entries: 2, hasItems: true }]);
  });

  it('applyDirectoryListing prunes items for children missing from the new listing', () => {
    applyDirectoryListing(DIR, [row(NOTE), row(OTHER)]);
    applyDirectoryListing(DIR, [row(NOTE)]);

    expect(getItem(OTHER)).toBeUndefined();
    expect(useAS.getState().currentEntries.map(e => e.path)).toEqual([NOTE]);
  });

  it('deleteItems drops the deleted rows from the listing', () => {
    applyDirectoryListing(DIR, [row(NOTE), row(OTHER)]);

    deleteItems([OTHER]);

    expect(useAS.getState().currentEntries.map(e => e.path)).toEqual([NOTE]);
  });

  it('deleteItems leaves the listing array untouched when no row is affected', () => {
    applyDirectoryListing(DIR, [row(NOTE)]);
    const before = useAS.getState().currentEntries;

    deleteItems(['/elsewhere/x.md']);

    expect(useAS.getState().currentEntries).toBe(before);
  });

  it('renameItem keeps the renamed row in the listing under its new path and name', () => {
    applyDirectoryListing(DIR, [row(NOTE), row(OTHER)]);
    const otherRow = useAS.getState().currentEntries[1];

    renameItem(NOTE, '/notes/renamed.md', 'renamed.md');

    const rows = useAS.getState().currentEntries;
    expect(rows.map(e => [e.path, e.name])).toEqual([
      ['/notes/renamed.md', 'renamed.md'],
      [OTHER, 'other.md'],
    ]);
    // Unaffected rows keep their identity.
    expect(rows[1]).toBe(otherRow);
  });

  it('renameItem remaps pre-loaded attachments under a renamed folder', () => {
    applyDirectoryListing(DIR, [row(ATTACH, { isDirectory: true, attachments: [row(ATTACHED)] })]);

    renameItem(ATTACH, '/notes/new.md.attach', 'new.md.attach');

    const [folder] = useAS.getState().currentEntries;
    expect(folder.path).toBe('/notes/new.md.attach');
    expect(folder.name).toBe('new.md.attach');
    expect(folder.attachments?.map(a => a.path)).toEqual(['/notes/new.md.attach/pic.png']);
  });
});

// See: (index_tree.md#context-menu)
describe('cutSingleItem — cutting one item from the index tree', () => {
  beforeEach(() => {
    useAS.setState({ items: new Map() });
  });

  it('cuts an item that was never in the store', () => {
    const unvisited = '/notes/unvisited/deep.md';

    cutSingleItem(entry(unvisited));

    expect(getCutItems().map(i => i.path)).toEqual([unvisited]);
    expect(getItem(unvisited)?.name).toBe('deep.md');
  });

  it('replaces a pending cut rather than joining it', () => {
    seedCutNote();
    const other = '/other/elsewhere.md';

    cutSingleItem(entry(other));

    // Paste requires one shared source folder, so the earlier cut is released.
    expect(getCutItems().map(i => i.path)).toEqual([other]);
    expect(getItem(NOTE)?.isCut).toBe(false);
  });

  it('keeps the cut across a later load of the folder', () => {
    const file = '/notes/tree-only.md';
    cutSingleItem(entry(file, { createdTime: 2000 }));

    // The real stat data recorded at cut time means this load is a plain merge,
    // not the replaced-file path that would wipe the pending cut.
    syncDirectoryItems(DIR, [entry(file, { createdTime: 2000 })]);

    expect(getItem(file)?.isCut).toBe(true);
  });

  it('clears any selection on the item it cuts', () => {
    syncDirectoryItems(DIR, [entry(NOTE)]);
    setItemSelected(NOTE, true);

    cutSingleItem(entry(NOTE));

    expect(getItem(NOTE)?.isSelected).toBe(false);
    expect(getItem(NOTE)?.isCut).toBe(true);
  });
});

describe('getCutPaths', () => {
  beforeEach(() => {
    useAS.setState({ items: new Map() });
  });

  it('reports which items are cut, not merely that some are', () => {
    seedCutNote();
    expect([...getCutPaths(useAS.getState().items)]).toEqual([NOTE]);

    cutSingleItem(entry('/notes/other.md'));
    expect([...getCutPaths(useAS.getState().items)]).toEqual(['/notes/other.md']);
  });

  it('returns a stable set for the same items map, so selectors do not thrash', () => {
    seedCutNote();
    const { items } = useAS.getState();
    expect(getCutPaths(items)).toBe(getCutPaths(items));
  });

  it('keeps the same set across unrelated items writes (a new Map each time)', () => {
    seedCutNote();
    syncDirectoryItems(DIR, [entry(NOTE), entry('/notes/other.md')]);
    const itemsBefore = useAS.getState().items;
    const before = getCutPaths(itemsBefore);

    setItemSelected('/notes/other.md', true);
    setItemExpanded(NOTE, true);
    setItemEditContent('/notes/other.md', 'typing...');
    const { items } = useAS.getState();

    expect(items).not.toBe(itemsBefore);
    expect(getCutPaths(items)).toBe(before);
  });

  it('returns a new set when the cut state actually changes', () => {
    seedCutNote();
    const before = getCutPaths(useAS.getState().items);

    clearAllCutItems();
    const after = getCutPaths(useAS.getState().items);
    expect(after).not.toBe(before);
    expect(after.size).toBe(0);
  });
});

describe('single-file mode — the shown file is expanded in the update that shows it', () => {
  // Plain-text files start collapsed (markdown and images start expanded).
  const TEXT = '/notes/log.txt';
  const OTHER = '/notes/other.txt';
  const ELSEWHERE_DIR = '/elsewhere';
  const ELSEWHERE = '/elsewhere/far.txt';

  function row(path: string): FileEntry {
    return { ...entry(path), isMarkdown: false };
  }

  beforeEach(() => {
    useAS.setState({ items: new Map(), currentEntries: [], currentPath: DIR, browseFileName: null });
  });

  it('setBrowseFile expands an already-loaded file in the same update', () => {
    applyDirectoryListing(DIR, [row(TEXT), row(OTHER)]);
    const seen: (boolean | undefined)[] = [];
    const unsubscribe = useAS.subscribe(s => {
      if (s.browseFileName !== null) seen.push(s.items.get(TEXT)?.isExpanded);
    });
    useAS.getState().setBrowseFile(DIR, 'log.txt');
    unsubscribe();

    // No subscriber ever saw single-file mode with its file collapsed.
    expect(seen).toEqual([true]);
    expect(getItem(OTHER)?.isExpanded).toBe(false);
  });

  it('a file in another folder is expanded by the listing update that first loads it', () => {
    useAS.getState().setBrowseFile(ELSEWHERE_DIR, 'far.txt');
    expect(getItem(ELSEWHERE)).toBeUndefined();

    const seen: (boolean | undefined)[] = [];
    const unsubscribe = useAS.subscribe(s => { seen.push(s.items.get(ELSEWHERE)?.isExpanded); });
    applyDirectoryListing(ELSEWHERE_DIR, [row(ELSEWHERE)]);
    unsubscribe();

    expect(seen).toEqual([true]);
  });

  it('a folder listing outside single-file mode expands nothing', () => {
    applyDirectoryListing(DIR, [row(TEXT), row(OTHER)]);

    expect(getItem(TEXT)?.isExpanded).toBe(false);
    expect(getItem(OTHER)?.isExpanded).toBe(false);
  });

  it('a no-op refresh of an already-expanded file keeps its identity', () => {
    applyDirectoryListing(DIR, [row(TEXT)]);
    useAS.getState().setBrowseFile(DIR, 'log.txt');
    const before = getItem(TEXT);

    applyDirectoryListing(DIR, [row(TEXT)]);

    expect(getItem(TEXT)).toBe(before);
  });
});
