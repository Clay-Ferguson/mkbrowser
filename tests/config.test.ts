import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/store', () => ({
  setSettings: vi.fn(),
  setCurrentPath: vi.fn(),
  setCalendarViewType: vi.fn(),
  setImageSize: vi.fn(),
  setAiConfig: vi.fn(),
  getAiConfig: vi.fn(),
  setTypeDefs: vi.fn(),
  defaultAiConfig: {
    aiEnabled: false,
    aiRewriteMode: false,
    aiRewritePrompt: '',
    aiRewritePrompts: [],
    tagsPanelVisible: false,
    fullDocContext: false,
    aiModels: [],
    aiModel: '',
    agenticMode: false,
    agenticAllowedFolders: '',
    saveChainOfThought: true,
  },
  defaultSettings: {
    fontSize: 'medium',
    sortOrder: 'alphabetical',
    foldersOnTop: true,
    showToc: true,
    ignoredPaths: '',
    searchDefinitions: [],
    contentWidth: 'medium',
    bookmarks: [],
    calendarItemsFolder: '',
    journalFolder: '',
    indexTreeWidth: 'narrow',
    showPropsInEditor: true,
  },
}));

vi.mock('../src/renderer/api', () => ({
  // No bridge: pathUtil's joinPath then uses '/' as the separator.
  getApi: () => undefined,
  api: {
    getConfig: vi.fn(),
    getHomeDir: vi.fn(),
    pathExists: vi.fn(),
    updateConfig: vi.fn(),
  },
}));

import { addRecentFolder, loadConfig, saveAiConfig } from '../src/renderer/config';
import { setCurrentPath, setSettings, setAiConfig, getAiConfig, setTypeDefs, defaultAiConfig, defaultSettings } from '../src/store';
import { api } from '../src/renderer/api';

describe('loadConfig — subfolder path validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not restore a curSubFolder that shares a name prefix but is not nested inside browseFolder', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({
      browseFolder: '/home/user/docs',
      curSubFolder: '/home/user/docs-backup/secret',
    } as never);
    vi.mocked(api.pathExists).mockResolvedValue(true);

    const result = await loadConfig();

    expect(result.rootPath).toBe('/home/user/docs');
    // Should fall back to browseFolder, not the bogus prefix-matching curSubFolder
    expect(setCurrentPath).toHaveBeenCalledWith('/home/user/docs');
    // pathExists called only once: for browseFolder; curSubFolder must be skipped
    expect(api.pathExists).toHaveBeenCalledTimes(1);
    expect(api.pathExists).toHaveBeenCalledWith('/home/user/docs');
  });

  it('restores a curSubFolder that is genuinely nested inside browseFolder', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({
      browseFolder: '/home/user/docs',
      curSubFolder: '/home/user/docs/2024/notes',
    } as never);
    vi.mocked(api.pathExists).mockResolvedValue(true);

    await loadConfig();

    expect(setCurrentPath).toHaveBeenCalledWith('/home/user/docs/2024/notes');
    expect(api.pathExists).toHaveBeenCalledTimes(2);
  });

  it('falls back to browseFolder when curSubFolder does not exist on disk', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({
      browseFolder: '/home/user/docs',
      curSubFolder: '/home/user/docs/deleted-sub',
    } as never);
    // browseFolder exists, curSubFolder does not
    vi.mocked(api.pathExists)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    await loadConfig();

    expect(setCurrentPath).toHaveBeenCalledWith('/home/user/docs');
  });

  it('treats curSubFolder equal to browseFolder as valid (same path)', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({
      browseFolder: '/home/user/docs',
      curSubFolder: '/home/user/docs',
    } as never);
    vi.mocked(api.pathExists).mockResolvedValue(true);

    await loadConfig();

    expect(setCurrentPath).toHaveBeenCalledWith('/home/user/docs');
    expect(api.pathExists).toHaveBeenCalledTimes(2);
  });
});

describe('loadConfig — error handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('logs the underlying error and returns the fallback result when api.getConfig throws', async () => {
    const cause = new Error('IPC channel closed');
    vi.mocked(api.getConfig).mockRejectedValue(cause);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await loadConfig();

    expect(spy).toHaveBeenCalledWith('[config] loadConfig failed', cause);
    expect(result).toEqual({
      rootPath: null,
      loaded: false,
      error: 'Failed to load configuration',
      lastExportFolder: '',
      recentFolders: [],
    });

    spy.mockRestore();
  });
});

describe('loadConfig — default export folder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('defaults lastExportFolder to ~/exports when none is saved', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({} as never);
    vi.mocked(api.getHomeDir).mockResolvedValue('/home/clay');
    expect((await loadConfig()).lastExportFolder).toBe('/home/clay/exports');
  });

  it('keeps a saved lastExportFolder without asking for the home folder', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({ lastExportFolder: '/data/exports' } as never);
    expect((await loadConfig()).lastExportFolder).toBe('/data/exports');
    expect(api.getHomeDir).not.toHaveBeenCalled();
  });
});

describe('loadConfig — common result fields are consistent across branches', () => {
  const commonConfig = {
    lastExportFolder: '/exports',
    aiEnabled: true,
    recentFolders: ['/a', '/b'],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns common fields when browseFolder is absent', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({ ...commonConfig } as never);

    const result = await loadConfig();

    expect(result.loaded).toBe(true);
    expect(result.error).toBeNull();
    expect(result.rootPath).toBeNull();
    expect(result.lastExportFolder).toBe('/exports');
    expect(setAiConfig).toHaveBeenCalledWith(expect.objectContaining({ aiEnabled: true }));
    expect(result.recentFolders).toEqual(['/a', '/b']);
  });

  it('seeds the object types mirror from config, or with {} when there are none', async () => {
    const types = { person: { properties: { name: { description: '', type: 'text' } } } };
    vi.mocked(api.getConfig).mockResolvedValue({ ...commonConfig, types } as never);
    await loadConfig();
    expect(setTypeDefs).toHaveBeenCalledWith(types);

    vi.mocked(api.getConfig).mockResolvedValue({ ...commonConfig } as never);
    await loadConfig();
    expect(setTypeDefs).toHaveBeenLastCalledWith({});
  });

  it('returns common fields when browseFolder does not exist on disk', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({
      ...commonConfig,
      browseFolder: '/missing',
    } as never);
    vi.mocked(api.pathExists).mockResolvedValue(false);

    const result = await loadConfig();

    expect(result.rootPath).toBeNull();
    expect(result.lastExportFolder).toBe('/exports');
    expect(setAiConfig).toHaveBeenCalledWith(expect.objectContaining({ aiEnabled: true }));
    expect(result.recentFolders).toEqual(['/a', '/b']);
  });

  it('returns common fields when browseFolder is valid', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({
      ...commonConfig,
      browseFolder: '/home/user/docs',
    } as never);
    vi.mocked(api.pathExists).mockResolvedValue(true);

    const result = await loadConfig();

    expect(result.rootPath).toBe('/home/user/docs');
    expect(result.lastExportFolder).toBe('/exports');
    expect(setAiConfig).toHaveBeenCalledWith(expect.objectContaining({ aiEnabled: true }));
    expect(result.recentFolders).toEqual(['/a', '/b']);
  });
});

describe('loadConfig — settings seeding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.pathExists).mockResolvedValue(false);
  });

  it('seeds settings from store defaultSettings when config has no settings', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({ browseFolder: '/x' } as never);

    await loadConfig();

    expect(setSettings).not.toHaveBeenCalled();
  });

  it('seeds settings spreading store defaults first so store-only fields like indexTreeWidth are always present', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({
      browseFolder: '/x',
      settings: { fontSize: 'large', showPropsInEditor: true },
    } as never);

    await loadConfig();

    expect(vi.mocked(setSettings)).toHaveBeenCalledWith({
      ...defaultSettings,
      fontSize: 'large',
      showPropsInEditor: true,
    });
  });

  it('lets config settings override the store default for showPropsInEditor', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({
      browseFolder: '/x',
      settings: { showPropsInEditor: false },
    } as never);

    await loadConfig();

    const called = vi.mocked(setSettings).mock.calls[0][0];
    expect(called.showPropsInEditor).toBe(false);
  });

  it('provides indexTreeWidth from store defaults even though it is not persisted in the config', async () => {
    vi.mocked(api.getConfig).mockResolvedValue({
      browseFolder: '/x',
      settings: { fontSize: 'small' },
    } as never);

    await loadConfig();

    const called = vi.mocked(setSettings).mock.calls[0][0];
    expect(called.indexTreeWidth).toBe(defaultSettings.indexTreeWidth);
  });
});

describe('saveAiConfig — optimistic mirror update', () => {
  // A tiny stand-in for the store's AI mirror, so rollback logic sees real values.
  let mirror: typeof defaultAiConfig;

  beforeEach(() => {
    vi.clearAllMocks();
    mirror = { ...defaultAiConfig };
    vi.mocked(getAiConfig).mockImplementation(() => mirror);
    vi.mocked(setAiConfig).mockImplementation((updates) => { mirror = { ...mirror, ...updates }; });
  });

  it('updates the store before the IPC round trip so a second action sees the first', async () => {
    const callOrder: string[] = [];
    vi.mocked(api.updateConfig).mockImplementation(async () => { callOrder.push('updateConfig'); });
    vi.mocked(setAiConfig).mockImplementation(() => { callOrder.push('setAiConfig'); });

    await saveAiConfig({ aiEnabled: true });

    expect(callOrder).toEqual(['setAiConfig', 'updateConfig']);
  });

  it('lets rapid toggles compose instead of reading a stale mirror', async () => {
    let resolveFirst!: () => void;
    vi.mocked(api.updateConfig)
      .mockImplementationOnce(() => new Promise<void>((r) => { resolveFirst = r; }))
      .mockResolvedValue(undefined as never);

    const first = saveAiConfig({ tagsPanelVisible: !mirror.tagsPanelVisible });
    const second = saveAiConfig({ tagsPanelVisible: !mirror.tagsPanelVisible });
    resolveFirst();
    await Promise.all([first, second]);

    expect(mirror.tagsPanelVisible).toBe(false);
    expect(vi.mocked(api.updateConfig).mock.calls.map((c) => c[0])).toEqual([
      { tagsPanelVisible: true },
      { tagsPanelVisible: false },
    ]);
  });

  it('rolls the store back when updateConfig rejects', async () => {
    vi.mocked(api.updateConfig).mockRejectedValue(new Error('IPC write error'));

    await expect(saveAiConfig({ aiEnabled: true, aiModel: 'llama3' })).rejects.toThrow('IPC write error');

    expect(mirror.aiEnabled).toBe(false);
    expect(mirror.aiModel).toBe('');
  });

  it('does not roll back a field a later save changed while the failed save was in flight', async () => {
    let rejectFirst!: (err: Error) => void;
    vi.mocked(api.updateConfig)
      .mockImplementationOnce(() => new Promise<void>((_, rej) => { rejectFirst = rej; }))
      .mockResolvedValue(undefined as never);

    const first = saveAiConfig({ aiModel: 'a', aiEnabled: true });
    await saveAiConfig({ aiModel: 'b' });
    rejectFirst(new Error('boom'));
    await expect(first).rejects.toThrow('boom');

    expect(mirror.aiModel).toBe('b');
    expect(mirror.aiEnabled).toBe(false);
  });

  it('logs the error and rethrows when updateConfig rejects', async () => {
    const cause = new Error('disk full');
    vi.mocked(api.updateConfig).mockRejectedValue(cause);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(saveAiConfig({ aiModel: 'gpt-4' })).rejects.toThrow('disk full');

    expect(spy).toHaveBeenCalledWith('[config] saveAiConfig failed', cause);
    spy.mockRestore();
  });

  it('updates the store with AI fields', async () => {
    vi.mocked(api.updateConfig).mockResolvedValue(undefined as never);

    await saveAiConfig({ aiEnabled: true, aiModel: 'llama3' });

    expect(setAiConfig).toHaveBeenCalledWith({ aiEnabled: true, aiModel: 'llama3' });
  });

  it('does not call setAiConfig when updates contain no AI fields', async () => {
    vi.mocked(api.updateConfig).mockResolvedValue(undefined as never);

    await saveAiConfig({ browseFolder: '/some/path' } as never);

    expect(setAiConfig).not.toHaveBeenCalled();
  });
});

describe('addRecentFolder', () => {
  it('puts a new folder at the head without mutating the original list', () => {
    const original = ['/a', '/b'];
    expect(addRecentFolder(original, '/c')).toEqual(['/c', '/a', '/b']);
    expect(original).toEqual(['/a', '/b']);
  });

  it('moves an already listed folder to the head instead of duplicating it', () => {
    expect(addRecentFolder(['/a', '/b', '/c'], '/b')).toEqual(['/b', '/a', '/c']);
  });

  it('keeps only the 10 most recent folders', () => {
    const full = Array.from({ length: 10 }, (_, i) => `/f${i}`);
    expect(addRecentFolder(full, '/new')).toEqual(['/new', ...full.slice(0, 9)]);
  });
});
