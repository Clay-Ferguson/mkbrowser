/**
 * Orchestration-layer tests for splitSelectedFile / joinSelectedFiles /
 * createFileOp / createAttachmentFileOp / pasteIntoFolder / createPastedFileOp in fileOpsUtil.ts.
 *
 * The underlying algorithms (splitUtil.ts, joinUtil.ts) and the index
 * primitives (indexUtil.ts) are tested elsewhere; what lives here is the glue
 * that keeps .INDEX.yaml in sync with the disk after a split or join in a
 * Document Mode folder — the layer where the "join leaves a stale index" bug
 * lived: every building block worked, but nothing verified the ops actually
 * invoked the index-sync steps.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GO_TO_DOC_END, type ItemData } from '../src/shared/types';
import { TIMESTAMP_FILENAME_RE } from '../src/shared/timeUtil';

vi.mock('../src/store', () => ({
  deleteItems: vi.fn(),
  clearAllSelections: vi.fn(),
  clearAllCutItems: vi.fn(),
  setHighlightItem: vi.fn(),
  setPendingScrollToFile: vi.fn(),
  setPendingEditFile: vi.fn(),
  setPendingExpandFile: vi.fn(),
  setAppError: vi.fn(),
  getCurrentPath: vi.fn(() => '/docs'),
  getHasIndexFile: vi.fn(() => false),
}));

vi.mock('../src/renderer/directoryLoader', () => ({
  refreshDirectory: vi.fn(),
}));

vi.mock('../src/renderer/api', () => ({
  // pathUtil calls getApi() for the platform path separator; undefined makes it
  // fall back to '/', matching the POSIX-style paths used in these tests.
  getApi: () => undefined,
  api: {
    readFile: vi.fn(),
    writeFile: vi.fn(),
    createFile: vi.fn(),
    createFolder: vi.fn(),
    renameFile: vi.fn(),
    pathExists: vi.fn(),
    isDirectory: vi.fn(),
    copyFileExclusive: vi.fn(),
    deleteFile: vi.fn(),
    readIndexYaml: vi.fn(),
    insertIntoIndexYaml: vi.fn(),
    reconcileIndexedFiles: vi.fn(),
  },
}));

import { splitSelectedFile, joinSelectedFiles, createFileOp, createAttachmentFileOp, pasteIntoFolder, createPastedFileOp } from '../src/renderer/fileOpsUtil';
import type { FileEntry } from '../src/global';
import { clearAllSelections, clearAllCutItems, setPendingEditFile, setPendingScrollToFile, getCurrentPath, getHasIndexFile, setAppError } from '../src/store';
import { refreshDirectory } from '../src/renderer/directoryLoader';
import { api } from '../src/renderer/api';

function makeItem(path: string, name: string, isDirectory = false): ItemData {
  return { path, name, isDirectory } as ItemData;
}

/**
 * Backs the file-op api mocks with an in-memory filesystem so the real
 * splitFile/joinFiles logic runs end-to-end underneath the orchestration.
 * writeFile echoes back the bytes it stored, mirroring the IPC contract.
 */
function seedFs(initial: Record<string, string>) {
  const store: Record<string, string> = { ...initial };
  const deleted: string[] = [];
  vi.mocked(api.readFile).mockImplementation(async (p) => ({ ok: true as const, content: store[p] ?? '' }));
  vi.mocked(api.writeFile).mockImplementation(async (p, c) => {
    store[p] = c;
    return { ok: true, content: c, mtime: 1, size: c.length };
  });
  vi.mocked(api.createFile).mockImplementation(async (p, c) => {
    store[p] = c;
    return { success: true };
  });
  vi.mocked(api.renameFile).mockImplementation(async (oldPath, newPath) => {
    store[newPath] = store[oldPath]!;
    delete store[oldPath];
    return true;
  });
  vi.mocked(api.pathExists).mockImplementation(async (p) => p in store);
  vi.mocked(api.deleteFile).mockImplementation(async (p) => {
    delete store[p];
    deleted.push(p);
    return true;
  });
  return { store, deleted };
}

/** Benign defaults for the index APIs; individual tests override as needed. */
function seedIndexApiDefaults() {
  vi.mocked(api.readIndexYaml).mockResolvedValue(null);
  vi.mocked(api.insertIntoIndexYaml).mockResolvedValue({ success: true });
  vi.mocked(api.reconcileIndexedFiles).mockResolvedValue({ success: true });
}

beforeEach(() => {
  vi.resetAllMocks();
  seedIndexApiDefaults();
  // resetAllMocks clears the factory implementations of the store getters too.
  vi.mocked(getCurrentPath).mockReturnValue('/docs');
  vi.mocked(getHasIndexFile).mockReturnValue(false);
});

// ---------------------------------------------------------------------------
// splitSelectedFile — Document Mode index splicing
// ---------------------------------------------------------------------------

describe('splitSelectedFile (Document Mode index sync)', () => {
  // 'alpha|beta|gamma' splits into notes-00.md, notes-01.md, notes-02.md.
  const splitContent = 'alpha\n\n\nbeta\n\n\ngamma';
  const selected = [makeItem('/docs/notes.md', 'notes.md')];

  it("splices the new parts into the index directly after the original's entry, then reconciles", async () => {
    const { store } = seedFs({ '/docs/notes.md': splitContent });
    // splitFile deletes the original rather than renaming it, so the index still
    // lists the original name when the splice runs; the closing reconcile is what
    // re-points that entry to the new -00 file (via its front-matter id).
    vi.mocked(api.readIndexYaml).mockResolvedValue({
      files: [{ name: 'intro.md', id: 'A' }, { name: 'notes.md', id: 'B' }, { name: 'outro.md', id: 'C' }],
    });

    await splitSelectedFile('/docs', selected, true);

    // The split itself landed on "disk".
    expect(store['/docs/notes.md']).toBeUndefined();
    expect(store['/docs/notes-00.md']).toBe('alpha');
    expect(store['/docs/notes-01.md']).toBe('beta');
    expect(store['/docs/notes-02.md']).toBe('gamma');
    // Each part chains off the previous one so document order is preserved.
    expect(vi.mocked(api.insertIntoIndexYaml).mock.calls).toEqual([
      ['/docs', 'notes-01.md', 'notes.md'],
      ['/docs', 'notes-02.md', 'notes-01.md'],
    ]);
    // The reconcile that re-points the original's entry to -00 must run after
    // the inserts, or it would drop the original's entry (its file is gone)
    // before the inserts could anchor on it.
    expect(api.reconcileIndexedFiles).toHaveBeenCalledWith('/docs', false);
    expect(vi.mocked(api.reconcileIndexedFiles).mock.invocationCallOrder[0]).toBeGreaterThan(
      vi.mocked(api.insertIntoIndexYaml).mock.invocationCallOrder[1]!
    );
    expect(setAppError).not.toHaveBeenCalled();
    expect(clearAllSelections).toHaveBeenCalled();
    expect(refreshDirectory).toHaveBeenCalled();
  });

  it("anchors after the original entry's attach folder when one directly follows it", async () => {
    seedFs({ '/docs/notes.md': splitContent });
    vi.mocked(api.readIndexYaml).mockResolvedValue({
      files: [{ name: 'notes.md', id: 'B' }, { name: 'notes.md.attach' }, { name: 'outro.md' }],
    });

    await splitSelectedFile('/docs', selected, true);

    // An attach folder must stay glued to its file, so the first part goes after it.
    expect(vi.mocked(api.insertIntoIndexYaml).mock.calls).toEqual([
      ['/docs', 'notes-01.md', 'notes.md.attach'],
      ['/docs', 'notes-02.md', 'notes-01.md'],
    ]);
  });

  it("also splices -00 when the original's entry has no id (it can't be re-pointed)", async () => {
    seedFs({ '/docs/notes.md': splitContent });
    // Front-matter ids are optional: an id-less file's entry carries a fingerprint
    // instead, which the new -00 file won't match, so -00 needs its own entry.
    vi.mocked(api.readIndexYaml).mockResolvedValue({
      files: [{ name: 'intro.md' }, { name: 'notes.md' }, { name: 'outro.md' }],
    });

    await splitSelectedFile('/docs', selected, true);

    expect(vi.mocked(api.insertIntoIndexYaml).mock.calls).toEqual([
      ['/docs', 'notes-00.md', 'notes.md'],
      ['/docs', 'notes-01.md', 'notes-00.md'],
      ['/docs', 'notes-02.md', 'notes-01.md'],
    ]);
    expect(api.reconcileIndexedFiles).toHaveBeenCalledWith('/docs', false);
    expect(setAppError).not.toHaveBeenCalled();
  });

  it('skips the splice and just reconciles when the original has no index entry', async () => {
    seedFs({ '/docs/notes.md': splitContent });
    // e.g. the file was created but never reconciled into the index.
    vi.mocked(api.readIndexYaml).mockResolvedValue({ files: [{ name: 'other.md' }] });

    await splitSelectedFile('/docs', selected, true);

    expect(api.reconcileIndexedFiles).toHaveBeenCalledWith('/docs', false);
    expect(api.insertIntoIndexYaml).not.toHaveBeenCalled();
    expect(setAppError).not.toHaveBeenCalled();
    expect(refreshDirectory).toHaveBeenCalled();
  });

  it('does not touch the index when the folder is not in Document Mode', async () => {
    const { store } = seedFs({ '/docs/notes.md': splitContent });

    await splitSelectedFile('/docs', selected, false);

    expect(store['/docs/notes-01.md']).toBe('beta');
    // Crucially insertIntoIndexYaml is never called: it creates .INDEX.yaml when
    // absent, which would silently flip the folder into Document Mode.
    expect(api.readIndexYaml).not.toHaveBeenCalled();
    expect(api.insertIntoIndexYaml).not.toHaveBeenCalled();
    expect(api.reconcileIndexedFiles).not.toHaveBeenCalled();
  });

  it('surfaces an index-splice failure without suppressing the refresh', async () => {
    seedFs({ '/docs/notes.md': splitContent });
    vi.mocked(api.readIndexYaml).mockResolvedValue({ files: [{ name: 'notes.md', id: 'B' }] });
    vi.mocked(api.insertIntoIndexYaml).mockResolvedValue({ success: false, error: 'disk full' });

    await splitSelectedFile('/docs', selected, true);

    expect(setAppError).toHaveBeenCalledWith(expect.stringContaining('disk full'));
    // The split itself succeeded, so the view must still refresh (the next
    // reconcile heals the index).
    expect(refreshDirectory).toHaveBeenCalled();
    expect(clearAllSelections).toHaveBeenCalled();
  });

  it('reports a failed split and performs no index work or refresh', async () => {
    seedFs({ '/docs/a.md': 'x', '/docs/b.md': 'y' });

    // Two selected items is a validation failure inside performSplitFile.
    await splitSelectedFile(
      '/docs',
      [makeItem('/docs/a.md', 'a.md'), makeItem('/docs/b.md', 'b.md')],
      true
    );

    expect(setAppError).toHaveBeenCalledWith(expect.stringMatching(/one file/i));
    expect(refreshDirectory).not.toHaveBeenCalled();
    expect(api.readIndexYaml).not.toHaveBeenCalled();
    expect(api.insertIntoIndexYaml).not.toHaveBeenCalled();
    expect(api.reconcileIndexedFiles).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// joinSelectedFiles — Document Mode index sync
// ---------------------------------------------------------------------------

describe('joinSelectedFiles (Document Mode index sync)', () => {
  const selected = [makeItem('/docs/a.md', 'a.md'), makeItem('/docs/b.md', 'b.md')];

  it('reconciles the index after the sources are deleted on a successful join', async () => {
    const { store, deleted } = seedFs({ '/docs/a.md': 'alpha', '/docs/b.md': 'beta' });

    await joinSelectedFiles('/docs', selected, true);

    // The join itself landed on "disk".
    expect(store['/docs/a.md']).toBe('alpha\n\n\nbeta');
    expect(deleted).toEqual(['/docs/b.md']);
    expect(api.reconcileIndexedFiles).toHaveBeenCalledWith('/docs', false);
    // The reconcile must run after the deletes, or it would read the pre-join
    // disk state and leave the stale entries in place.
    expect(vi.mocked(api.reconcileIndexedFiles).mock.invocationCallOrder[0]).toBeGreaterThan(
      vi.mocked(api.deleteFile).mock.invocationCallOrder[0]!
    );
    expect(setAppError).not.toHaveBeenCalled();
    expect(clearAllSelections).toHaveBeenCalled();
    expect(refreshDirectory).toHaveBeenCalled();
  });

  it('skips the reconcile when the folder is not in Document Mode', async () => {
    seedFs({ '/docs/a.md': 'alpha', '/docs/b.md': 'beta' });

    await joinSelectedFiles('/docs', selected, false);

    expect(api.reconcileIndexedFiles).not.toHaveBeenCalled();
    expect(refreshDirectory).toHaveBeenCalled();
  });

  it('surfaces a reconcile rejection without suppressing the refresh', async () => {
    seedFs({ '/docs/a.md': 'alpha', '/docs/b.md': 'beta' });
    vi.mocked(api.reconcileIndexedFiles).mockRejectedValue(new Error('ipc down'));

    await joinSelectedFiles('/docs', selected, true);

    expect(setAppError).toHaveBeenCalledWith(expect.stringContaining('Failed to update index after join'));
    // The join itself succeeded, so the view must still refresh.
    expect(refreshDirectory).toHaveBeenCalled();
    expect(clearAllSelections).toHaveBeenCalled();
  });

  it('reports a failed join and does not reconcile or refresh', async () => {
    const { store } = seedFs({ '/docs/a.md': 'alpha', '/docs/b.md': 'beta' });
    // The write reports failure, so joinFiles aborts before deleting anything.
    vi.mocked(api.writeFile).mockResolvedValue({ ok: false, content: '', mtime: 0 });

    await joinSelectedFiles('/docs', selected, true);

    expect(setAppError).toHaveBeenCalledWith(expect.stringMatching(/failed to write/i));
    expect(store['/docs/b.md']).toBe('beta'); // sources preserved
    expect(api.reconcileIndexedFiles).not.toHaveBeenCalled();
    expect(refreshDirectory).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// createFileOp — the generated heading in new Markdown files
// See: (USER_GUIDE.md#automatic-heading-in-new-files)
// ---------------------------------------------------------------------------

describe('createFileOp', () => {
  it('starts a named Markdown file with its name as the heading, cursor at the end', async () => {
    const { store } = seedFs({});

    await createFileOp('AI Notes.md', '/docs', null, [], vi.fn());

    expect(store['/docs/AI Notes.md']).toBe('# AI Notes\n\n');
    expect(setPendingEditFile).toHaveBeenCalledWith('/docs/AI Notes.md', { editContent: '# AI Notes\n\n', goToLine: GO_TO_DOC_END });
  });

  it('inserts a named file at its Document Mode position, heading included', async () => {
    const { store } = seedFs({});
    const sorted = [{ name: 'intro.md' }, { name: 'outro.md' }] as FileEntry[];

    await createFileOp('AI Notes.md', '/docs', 1, sorted, vi.fn());

    expect(store['/docs/AI Notes.md']).toBe('# AI Notes\n\n');
    expect(api.insertIntoIndexYaml).toHaveBeenCalledWith('/docs', 'AI Notes.md', 'intro.md');
  });

  it('leaves a file with the default timestamp name blank', async () => {
    const { store } = seedFs({});

    await createFileOp('2026-12-22--03-22-02-PM.md', '/docs', null, [], vi.fn());

    expect(store['/docs/2026-12-22--03-22-02-PM.md']).toBe('');
    expect(setPendingEditFile).toHaveBeenCalledWith('/docs/2026-12-22--03-22-02-PM.md', undefined);
  });
});

// ---------------------------------------------------------------------------
// createAttachmentFileOp — new-attachment-from-scratch flow
// See: (features/file_attachments.md#entry-menu-the-three-attach-items-srccomponentsmenusentrypopupmenutsx)
// ---------------------------------------------------------------------------

describe('createAttachmentFileOp', () => {
  it('creates the attach folder and an empty timestamped .md inside it, then queues the edit', async () => {
    const { store } = seedFs({ '/docs/notes.md': 'body' });
    vi.mocked(api.createFolder).mockImplementation(async (p) => {
      store[p] = '';
      return { success: true };
    });
    vi.mocked(getHasIndexFile).mockReturnValue(true);

    await createAttachmentFileOp('/docs/notes.md');

    expect(api.createFolder).toHaveBeenCalledWith('/docs/notes.md.attach');
    // Document Mode: the folder is registered right after the file it belongs to.
    expect(api.insertIntoIndexYaml).toHaveBeenCalledWith('/docs', 'notes.md.attach', 'notes.md');

    const created = Object.keys(store).filter((p) => p.startsWith('/docs/notes.md.attach/'));
    expect(created).toHaveLength(1);
    expect(created[0]!.slice('/docs/notes.md.attach/'.length)).toMatch(TIMESTAMP_FILENAME_RE);
    expect(store[created[0]!]).toBe('');

    expect(api.reconcileIndexedFiles).toHaveBeenCalledWith('/docs/notes.md.attach', false);
    expect(setPendingScrollToFile).toHaveBeenCalledWith(created[0]);
    expect(setPendingEditFile).toHaveBeenCalledWith(created[0]);
    expect(refreshDirectory).toHaveBeenCalled();
    expect(setAppError).not.toHaveBeenCalled();
  });

  it('reuses an existing attach folder', async () => {
    seedFs({ '/docs/notes.md': 'body', '/docs/notes.md.attach': '' });

    await createAttachmentFileOp('/docs/notes.md');

    expect(api.createFolder).not.toHaveBeenCalled();
    expect(setPendingEditFile).toHaveBeenCalled();
    expect(refreshDirectory).toHaveBeenCalled();
  });

  it('reports a failed file creation and queues no edit', async () => {
    seedFs({ '/docs/notes.md': 'body', '/docs/notes.md.attach': '' });
    vi.mocked(api.createFile).mockResolvedValue({ success: false, error: 'disk full' });

    await createAttachmentFileOp('/docs/notes.md');

    expect(setAppError).toHaveBeenCalledWith('disk full');
    expect(setPendingEditFile).not.toHaveBeenCalled();
    expect(refreshDirectory).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// pasteIntoFolder — positional paste into a document (insert bar paste button)
// ---------------------------------------------------------------------------

describe('pasteIntoFolder (positional paste into a document)', () => {
  const cut = (path: string, name: string, isDirectory = false): [string, ItemData] =>
    [path, { ...makeItem(path, name, isDirectory), isCut: true }];
  const listing = (...names: string[]) => names.map((name) => ({ name, path: `/docs/${name}` }) as FileEntry);

  beforeEach(() => {
    seedFs({ '/src/b.md': 'B', '/src/a.md': 'A', '/src/a.md.attach': '' });
  });

  it('splices the moved items, in source document order, after the entry before the insert position', async () => {
    vi.mocked(api.readIndexYaml).mockResolvedValue({
      files: [{ name: 'a.md' }, { name: 'a.md.attach' }, { name: 'b.md' }],
    });
    const items = new Map([cut('/src/b.md', 'b.md'), cut('/src/a.md.attach', 'a.md.attach', true), cut('/src/a.md', 'a.md')]);

    await pasteIntoFolder('/docs', items, 1, listing('intro.md', 'end.md'));

    expect(api.readIndexYaml).toHaveBeenCalledWith('/src');
    expect(vi.mocked(api.insertIntoIndexYaml).mock.calls).toEqual([
      ['/docs', ['a.md', 'a.md.attach', 'b.md'], 'intro.md'],
    ]);
    // Destination reconcile runs only after the splice, or it would append the items at the end.
    const destReconcile = vi.mocked(api.reconcileIndexedFiles).mock.calls.findIndex(([dir]) => dir === '/docs');
    expect(vi.mocked(api.reconcileIndexedFiles).mock.invocationCallOrder[destReconcile]).toBeGreaterThan(
      vi.mocked(api.insertIntoIndexYaml).mock.invocationCallOrder[0]!
    );
    expect(api.reconcileIndexedFiles).toHaveBeenCalledWith('/src', false);
    expect(clearAllCutItems).toHaveBeenCalled();
    expect(refreshDirectory).toHaveBeenCalled();
  });

  it('inserts at the top of the document for position 0', async () => {
    const items = new Map([cut('/src/b.md', 'b.md')]);

    await pasteIntoFolder('/docs', items, 0, listing('intro.md'));

    expect(vi.mocked(api.insertIntoIndexYaml).mock.calls).toEqual([['/docs', ['b.md'], null]]);
  });

  it('leaves the index to the reconcile for a plain (non-positional) paste', async () => {
    const items = new Map([cut('/src/b.md', 'b.md')]);

    await pasteIntoFolder('/docs', items);

    expect(api.readIndexYaml).not.toHaveBeenCalled();
    expect(api.insertIntoIndexYaml).not.toHaveBeenCalled();
    expect(api.reconcileIndexedFiles).toHaveBeenCalledWith('/docs', false);
  });

  it('reorders items cut from the same document instead of moving them on disk', async () => {
    vi.mocked(api.readIndexYaml).mockResolvedValue({
      files: [{ name: 'x.md' }, { name: 'y.md' }, { name: 'intro.md' }, { name: 'end.md' }],
    });
    const items = new Map([cut('/docs/y.md', 'y.md'), cut('/docs/x.md', 'x.md')]);

    // The listing hides the cut items, so position 2 is after 'end.md'.
    await pasteIntoFolder('/docs', items, 2, listing('intro.md', 'end.md'));

    expect(api.renameFile).not.toHaveBeenCalled();
    expect(api.reconcileIndexedFiles).not.toHaveBeenCalled();
    expect(vi.mocked(api.insertIntoIndexYaml).mock.calls).toEqual([['/docs', ['x.md', 'y.md'], 'end.md']]);
    expect(setAppError).not.toHaveBeenCalledWith(expect.stringMatching(/./));
    expect(clearAllCutItems).toHaveBeenCalled();
    expect(refreshDirectory).toHaveBeenCalled();
  });

  it('keeps same-document items cut when the reorder fails', async () => {
    vi.mocked(api.insertIntoIndexYaml).mockResolvedValue({ success: false, error: 'disk full' });
    const items = new Map([cut('/docs/x.md', 'x.md')]);

    await pasteIntoFolder('/docs', items, 0, listing('intro.md'));

    expect(setAppError).toHaveBeenCalledWith('Failed to move items in the index: disk full');
    expect(clearAllCutItems).not.toHaveBeenCalled();
    expect(refreshDirectory).not.toHaveBeenCalled();
  });

  it('still refuses a plain (toolbar) paste back into the same folder', async () => {
    const items = new Map([cut('/docs/x.md', 'x.md')]);

    await pasteIntoFolder('/docs', items);

    expect(api.insertIntoIndexYaml).not.toHaveBeenCalled();
    expect(setAppError).toHaveBeenCalledWith('Cannot paste. Cut items are already in this folder.');
  });

  it('reports an index splice failure and keeps the items cut', async () => {
    vi.mocked(api.insertIntoIndexYaml).mockResolvedValue({ success: false, error: 'disk full' });
    const items = new Map([cut('/src/b.md', 'b.md')]);

    await pasteIntoFolder('/docs', items, 1, listing('intro.md'));

    expect(setAppError).toHaveBeenCalledWith('Failed to update index after paste: disk full');
    expect(clearAllCutItems).not.toHaveBeenCalled();
    expect(refreshDirectory).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// createPastedFileOp — the editor's "Create & Paste File", optionally into `attachments/`
// See: (USER_GUIDE.md#inserting-links-to-other-files)
// ---------------------------------------------------------------------------

describe('createPastedFileOp', () => {
  const COPIED = { kind: 'path' as const, sourcePath: '/elsewhere/diagram.png' };
  const ID_NAME = /^diagram--[0-9A-F]{9}\.png$/;

  /** seedFs plus the calls only this op makes; `folders` are the paths that are directories. */
  function seedPasteFs(initial: Record<string, string>, folders: string[] = []) {
    const fs = seedFs(initial);
    const dirs = new Set(folders);
    vi.mocked(api.isDirectory).mockImplementation(async (p) => dirs.has(p));
    vi.mocked(api.createFolder).mockImplementation(async (p) => {
      fs.store[p] = '';
      dirs.add(p);
      return { success: true };
    });
    vi.mocked(api.copyFileExclusive).mockImplementation(async (src, dest) => {
      if (dest in fs.store) return { success: false, error: 'A file/folder with this name already exists' };
      fs.store[dest] = fs.store[src] ?? '';
      return { success: true };
    });
    return fs;
  }

  it('saves beside the edited file by default', async () => {
    const { store } = seedPasteFs({ '/elsewhere/diagram.png': 'bytes' });

    const created = await createPastedFileOp('/docs', 'diagram.png', COPIED);

    expect(created?.path.startsWith('/docs/')).toBe(true);
    expect(created!.path.slice('/docs/'.length)).toMatch(ID_NAME);
    expect(store[created!.path]).toBe('bytes');
    expect(api.createFolder).not.toHaveBeenCalled();
    expect(api.reconcileIndexedFiles).toHaveBeenCalledTimes(1);
    expect(api.reconcileIndexedFiles).toHaveBeenCalledWith('/docs', false);
    expect(refreshDirectory).toHaveBeenCalled();
  });

  it('creates the attachments folder and saves into it', async () => {
    const { store } = seedPasteFs({ '/elsewhere/diagram.png': 'bytes' });

    const created = await createPastedFileOp('/docs', 'diagram.png', COPIED, true);

    expect(api.createFolder).toHaveBeenCalledWith('/docs/attachments');
    expect(created?.path.startsWith('/docs/attachments/')).toBe(true);
    expect(created!.path.slice('/docs/attachments/'.length)).toMatch(ID_NAME);
    expect(store[created!.path]).toBe('bytes');
    // Both the folder written to and its parent, which just gained `attachments`.
    expect(api.reconcileIndexedFiles).toHaveBeenCalledWith('/docs/attachments', false);
    expect(api.reconcileIndexedFiles).toHaveBeenCalledWith('/docs', false);
    expect(setAppError).not.toHaveBeenCalled();
  });

  it('reuses an existing attachments folder', async () => {
    seedPasteFs({ '/elsewhere/diagram.png': 'bytes', '/docs/attachments': '' }, ['/docs/attachments']);

    const created = await createPastedFileOp('/docs', 'diagram.png', COPIED, true);

    expect(api.createFolder).not.toHaveBeenCalled();
    expect(created?.path.startsWith('/docs/attachments/')).toBe(true);
  });

  it('finds the folder when another create won the race', async () => {
    const { store } = seedPasteFs({ '/elsewhere/diagram.png': 'bytes' }, ['/docs/attachments']);
    vi.mocked(api.createFolder).mockImplementation(async (p) => {
      store[p] = '';
      return { success: false, error: 'A file/folder with this name already exists' };
    });

    const created = await createPastedFileOp('/docs', 'diagram.png', COPIED, true);

    expect(created?.path.startsWith('/docs/attachments/')).toBe(true);
    expect(setAppError).not.toHaveBeenCalled();
  });

  it('refuses when `attachments` is a file', async () => {
    seedPasteFs({ '/elsewhere/diagram.png': 'bytes', '/docs/attachments': 'text' });

    const created = await createPastedFileOp('/docs', 'diagram.png', COPIED, true);

    expect(created).toBeNull();
    expect(setAppError).toHaveBeenCalledWith('Cannot save into "attachments": a file with that name already exists');
    expect(api.copyFileExclusive).not.toHaveBeenCalled();
    expect(refreshDirectory).not.toHaveBeenCalled();
  });

  it('reports a failed folder creation', async () => {
    seedPasteFs({ '/elsewhere/diagram.png': 'bytes' });
    vi.mocked(api.createFolder).mockResolvedValue({ success: false, error: 'Permission denied' });

    const created = await createPastedFileOp('/docs', 'diagram.png', COPIED, true);

    expect(created).toBeNull();
    expect(setAppError).toHaveBeenCalledWith('Failed to create the "attachments" folder: Permission denied');
    expect(api.copyFileExclusive).not.toHaveBeenCalled();
  });
});
